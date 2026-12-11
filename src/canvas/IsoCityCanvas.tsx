import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Pause, Plus, Minus, Unplug, Trash2, Layers } from 'lucide-react';
import type {
  BlueprintNodeSpec,
  CityNode,
  EditorTool,
  MissionDefinition,
  NodeKind,
  SimulationState,
  TrafficPacket,
  VisualBurst,
} from '../types/game';
import { NODE_CATALOG } from '../data/nodeCatalog';
import { getNodeDisplayMeta } from '../data/cloudProviders';
import {
  TILE_H,
  TILE_W,
  UNIT_Z,
  computeAutoFitCamera,
  gridToScreen,
  isInsideGrid,
  screenToGrid,
  screenToTile,
  type CameraTransform,
  type GridPoint,
  type ScreenPoint,
} from './isoMath';
import { drawMatteShadow } from './glowSprites';

export interface IsoCityCanvasProps {
  state: SimulationState;
  mission: MissionDefinition;
  tool: EditorTool;
  selectedNodeId: string | null;
  showGhostBlueprint: boolean;
  onSelectNode: (nodeId: string | null) => void;
  onPlaceNode: (kind: NodeKind, gridX: number, gridY: number) => void;
  onConnectNodes: (fromId: string, toId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
  onRepairNode: (nodeId: string) => void;
  onCancelTool: () => void;
}

interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface NodeHitArea {
  nodeId: string;
  depth: number;
  box: RectBox;
  repairPill?: RectBox;
  wireHandle?: { x: number; y: number; r: number };
}

interface EdgeHitSegment {
  edgeId: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

interface DragState {
  active: boolean;
  mode: 'pan' | 'wire';
  button: number;
  startX: number;
  startY: number;
  startOriginX: number;
  startOriginY: number;
  wireFromId: string | null;
  moved: boolean;
}

interface HoverState {
  mouseX: number;
  mouseY: number;
  insideCanvas: boolean;
  tile: GridPoint | null;
  nodeId: string | null;
  edgeId: string | null;
  repairPillNodeId: string | null;
  wireHandleNodeId: string | null;
}

interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

interface MattePalette {
  top: string;
  left: string;
  right: string;
  outline: string;
  bevel?: string;
  isGhost?: boolean;
}

const MIN_ZOOM = 0.42;
const MAX_ZOOM = 2.25;
const SLAB_THICKNESS_Z = 0.68;

// ARC Raiders / Embark Studios Analog Industrial Matte Palette
const COLOR_BG = '#121317';
const COLOR_BG_VIGNETTE = '#0D0E12';
const COLOR_DECK_TOP = '#21232A';
const COLOR_DECK_LEFT = '#181A20';
const COLOR_DECK_RIGHT = '#111317';
const COLOR_DECK_RIM = '#343844';
const COLOR_GRID_LINE = '#2A2D37';
const COLOR_STONE_MUTED = '#6F6B63';
const COLOR_OUTLINE = '#111216';

const COLOR_CREAM_TEXT = '#ECE2D0';
const COLOR_CREAM_TOP = '#E4DAC8';
const COLOR_CREAM_LEFT = '#C9BFA9';
const COLOR_CREAM_RIGHT = '#A89E8A';

const COLOR_TAN_TOP = '#D0C0A4';
const COLOR_TAN_LEFT = '#B4A488';
const COLOR_TAN_RIGHT = '#93846C';

const COLOR_CHARCOAL_TOP = '#383C47';
const COLOR_CHARCOAL_LEFT = '#2B2E38';
const COLOR_CHARCOAL_RIGHT = '#1F222A';

const COLOR_SCORCH_TOP = '#262428';
const COLOR_SCORCH_LEFT = '#1B1A1E';
const COLOR_SCORCH_RIGHT = '#131216';

const COLOR_TEAL = '#1FBAC4';
const COLOR_ORANGE = '#E86A24';
const COLOR_GOLD = '#F1AA1C';
const COLOR_OCHRE_CAP = '#DDA228';
const COLOR_GREEN = '#4FB26B';
const COLOR_OLIVE = '#638C58';
const COLOR_COBALT = '#4E8EC9';
const COLOR_ROSE = '#D95574';
const COLOR_RED = '#DC3C32';

const COLOR_ROADBED = '#17191F';
const COLOR_IDLE_CONDUIT = '#4A5060';
const COLOR_PLAQUE_BG = '#14161B';
const COLOR_PLAQUE_BORDER = '#323642';

const ARC_SIGNAL_STRIPES = [COLOR_TEAL, COLOR_GREEN, COLOR_GOLD, COLOR_RED] as const;

const PALETTE_CREAM: MattePalette = {
  top: COLOR_CREAM_TOP,
  left: COLOR_CREAM_LEFT,
  right: COLOR_CREAM_RIGHT,
  outline: COLOR_OUTLINE,
  bevel: 'rgba(255, 250, 240, 0.36)',
};

const PALETTE_TAN: MattePalette = {
  top: COLOR_TAN_TOP,
  left: COLOR_TAN_LEFT,
  right: COLOR_TAN_RIGHT,
  outline: COLOR_OUTLINE,
  bevel: 'rgba(255, 246, 228, 0.24)',
};

const PALETTE_CHARCOAL: MattePalette = {
  top: COLOR_CHARCOAL_TOP,
  left: COLOR_CHARCOAL_LEFT,
  right: COLOR_CHARCOAL_RIGHT,
  outline: COLOR_OUTLINE,
  bevel: 'rgba(236, 226, 208, 0.14)',
};

const PALETTE_SCORCHED: MattePalette = {
  top: COLOR_SCORCH_TOP,
  left: COLOR_SCORCH_LEFT,
  right: COLOR_SCORCH_RIGHT,
  outline: '#0B0B0E',
  bevel: 'rgba(220, 60, 50, 0.2)',
};

function parseHexRgb(hex: string): RgbTuple {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0] + clean[0], 16);
    const g = Number.parseInt(clean[1] + clean[1], 16);
    const b = Number.parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  } else if (clean.length >= 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  return { r: 228, g: 218, b: 200 };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  return rgbToHex(
    a.r + (b.r - a.r) * clamped,
    a.g + (b.g - a.g) * clamped,
    a.b + (b.b - a.b) * clamped,
  );
}

function shadeHex(hex: string, factor: number): string {
  const { r, g, b } = parseHexRgb(hex);
  return rgbToHex(r * factor, g * factor, b * factor);
}

function hexWithAlpha(hex: string, alpha: number): string {
  const { r, g, b } = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function makeGhostPalette(strokeHex: string): MattePalette {
  return {
    top: hexWithAlpha(strokeHex, 0.14),
    left: hexWithAlpha(strokeHex, 0.08),
    right: hexWithAlpha(strokeHex, 0.05),
    outline: hexWithAlpha(strokeHex, 0.62),
    isGhost: true,
  };
}

function makePaintedPalette(
  hex: string,
  isDown: boolean,
  isGhost: boolean,
  ghostStroke = COLOR_CREAM_TEXT,
): MattePalette {
  if (isGhost) {
    return makeGhostPalette(ghostStroke);
  }
  const base = isDown ? lerpHex(hex, '#1A191D', 0.72) : hex;
  return {
    top: base,
    left: shadeHex(base, 0.83),
    right: shadeHex(base, 0.66),
    outline: COLOR_OUTLINE,
    bevel: isDown ? undefined : 'rgba(255, 250, 240, 0.22)',
  };
}

function getConduitSignalColor(utilization: number, activePackets: number): string {
  if (utilization < 0.04 && activePackets === 0) {
    return COLOR_IDLE_CONDUIT;
  }
  if (utilization <= 0.7) {
    return COLOR_TEAL;
  }
  if (utilization <= 0.92) {
    return COLOR_GOLD;
  }
  return COLOR_RED;
}

function getLoadColor(loadRatio: number): string {
  if (loadRatio < 0.7) {
    return COLOR_TEAL;
  }
  if (loadRatio < 0.92) {
    return COLOR_GOLD;
  }
  return COLOR_RED;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.001) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function pointInRect(px: number, py: number, box: RectBox): boolean {
  return px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Projects and fills/strokes an arbitrary 3D isometric polygon.
 */
function drawIsoPoly3D(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number, number]>,
  cam: CameraTransform,
  fillStyle?: string,
  strokeStyle?: string,
  lineWidth = 1,
): void {
  if (pts.length < 3) {
    return;
  }
  const { originX: ox, originY: oy, zoom } = cam;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 1) {
    const p = gridToScreen(pts[i][0], pts[i][1], pts[i][2], ox, oy, zoom);
    if (i === 0) {
      ctx.moveTo(p.x, p.y);
    } else {
      ctx.lineTo(p.x, p.y);
    }
  }
  ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

/**
 * Draws an opaque chunky matte 3-face isometric rectangular prism centered at (gx, gy)
 * with crisp dark 1px structural outlines.
 */
function drawIsoPrism(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  hx: number,
  hy: number,
  z0: number,
  z1: number,
  cam: CameraTransform,
  pal: MattePalette,
): void {
  const { originX: ox, originY: oy, zoom } = cam;
  const tN = gridToScreen(gx - hx, gy - hy, z1, ox, oy, zoom);
  const tE = gridToScreen(gx + hx, gy - hy, z1, ox, oy, zoom);
  const tS = gridToScreen(gx + hx, gy + hy, z1, ox, oy, zoom);
  const tW = gridToScreen(gx - hx, gy + hy, z1, ox, oy, zoom);

  const bE = gridToScreen(gx + hx, gy - hy, z0, ox, oy, zoom);
  const bS = gridToScreen(gx + hx, gy + hy, z0, ox, oy, zoom);
  const bW = gridToScreen(gx - hx, gy + hy, z0, ox, oy, zoom);

  if (pal.isGhost) {
    ctx.save();
    ctx.setLineDash([4 * zoom, 3 * zoom]);
  }

  // Left-front face (SW)
  ctx.beginPath();
  ctx.moveTo(tW.x, tW.y);
  ctx.lineTo(tS.x, tS.y);
  ctx.lineTo(bS.x, bS.y);
  ctx.lineTo(bW.x, bW.y);
  ctx.closePath();
  ctx.fillStyle = pal.left;
  ctx.fill();

  // Right-front face (SE)
  ctx.beginPath();
  ctx.moveTo(tS.x, tS.y);
  ctx.lineTo(tE.x, tE.y);
  ctx.lineTo(bE.x, bE.y);
  ctx.lineTo(bS.x, bS.y);
  ctx.closePath();
  ctx.fillStyle = pal.right;
  ctx.fill();

  // Top matte roof
  ctx.beginPath();
  ctx.moveTo(tN.x, tN.y);
  ctx.lineTo(tE.x, tE.y);
  ctx.lineTo(tS.x, tS.y);
  ctx.lineTo(tW.x, tW.y);
  ctx.closePath();
  ctx.fillStyle = pal.top;
  ctx.fill();

  // Subtle matte machined top-front catch edge
  if (!pal.isGhost && pal.bevel) {
    ctx.beginPath();
    ctx.moveTo(tW.x, tW.y);
    ctx.lineTo(tS.x, tS.y);
    ctx.lineTo(tE.x, tE.y);
    ctx.strokeStyle = pal.bevel;
    ctx.lineWidth = Math.max(0.85, 1.0 * zoom);
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // Crisp dark 1px architectural outline + interior creases
  ctx.lineWidth = Math.max(0.95, 1.08 * zoom);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = pal.outline;
  ctx.beginPath();
  ctx.moveTo(tN.x, tN.y);
  ctx.lineTo(tE.x, tE.y);
  ctx.lineTo(bE.x, bE.y);
  ctx.lineTo(bS.x, bS.y);
  ctx.lineTo(bW.x, bW.y);
  ctx.lineTo(tW.x, tW.y);
  ctx.closePath();
  ctx.moveTo(tW.x, tW.y);
  ctx.lineTo(tS.x, tS.y);
  ctx.lineTo(tE.x, tE.y);
  ctx.moveTo(tS.x, tS.y);
  ctx.lineTo(bS.x, bS.y);
  ctx.stroke();

  if (pal.isGhost) {
    ctx.restore();
  }
}

interface OctagonSteelBand {
  z0: number;
  z1: number;
  color: string;
}

/**
 * Draws a solid opaque 8-sided matte industrial vault cylinder/tower with painted steel bands.
 */
function drawIsoOctagonTower(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  radius: number,
  z0: number,
  z1: number,
  cam: CameraTransform,
  pal: MattePalette,
  bands: OctagonSteelBand[] = [],
  isDown = false,
): void {
  const { originX: ox, originY: oy, zoom } = cam;
  const topPts: ScreenPoint[] = [];
  const botPts: ScreenPoint[] = [];
  const angles: number[] = [];

  for (let k = 0; k < 8; k += 1) {
    const theta = (k * Math.PI) / 4 + Math.PI / 8;
    angles.push(theta);
    const vx = gx + Math.cos(theta) * radius;
    const vy = gy + Math.sin(theta) * radius;
    topPts.push(gridToScreen(vx, vy, z1, ox, oy, zoom));
    botPts.push(gridToScreen(vx, vy, z0, ox, oy, zoom));
  }

  const centerS = gridToScreen(gx, gy, z1, ox, oy, zoom);

  // Determine front-facing facets (ordered East-to-West where top[next].x < top[k].x)
  const frontFacets: Array<{ k: number; next: number; shadeRatio: number }> = [];
  for (let k = 0; k < 8; k += 1) {
    const next = (k + 1) % 8;
    if (topPts[next].x >= topPts[k].x) {
      continue;
    }
    const midX = (topPts[k].x + topPts[next].x) * 0.5;
    const normX = (midX - centerS.x) / Math.max(1, radius * TILE_W * 0.5 * zoom);
    // -1 = screen-left (brightest), +1 = screen-right (darkest)
    const shadeRatio = Math.max(0, Math.min(1, (normX + 1) * 0.5));
    frontFacets.push({ k, next, shadeRatio });
  }

  if (pal.isGhost) {
    ctx.save();
    ctx.setLineDash([4 * zoom, 3 * zoom]);
  }

  const lineW = Math.max(0.9, 1.05 * zoom);

  // Side matte facets
  for (let f = 0; f < frontFacets.length; f += 1) {
    const { k, next, shadeRatio } = frontFacets[f];
    const fill = pal.isGhost
      ? pal.left
      : shadeRatio < 0.35
        ? lerpHex(pal.top, pal.left, 0.55)
        : shadeRatio < 0.65
          ? pal.left
          : lerpHex(pal.left, pal.right, (shadeRatio - 0.5) * 2);

    ctx.beginPath();
    ctx.moveTo(topPts[k].x, topPts[k].y);
    ctx.lineTo(topPts[next].x, topPts[next].y);
    ctx.lineTo(botPts[next].x, botPts[next].y);
    ctx.lineTo(botPts[k].x, botPts[k].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = Math.max(0.75, 0.85 * zoom);
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // Solid painted steel bands across the front facets
  if (!pal.isGhost && bands.length > 0) {
    for (let bIdx = 0; bIdx < bands.length; bIdx += 1) {
      const band = bands[bIdx];
      const bandColor = isDown ? lerpHex(band.color, '#1A191D', 0.72) : band.color;
      const bandLeft = shadeHex(bandColor, 0.88);
      const bandRight = shadeHex(bandColor, 0.66);

      for (let f = 0; f < frontFacets.length; f += 1) {
        const { k, next, shadeRatio } = frontFacets[f];
        const thA = angles[k];
        const thB = angles[next];
        const rBand = radius * 1.012;
        const aTop = gridToScreen(gx + Math.cos(thA) * rBand, gy + Math.sin(thA) * rBand, band.z1, ox, oy, zoom);
        const bTop = gridToScreen(gx + Math.cos(thB) * rBand, gy + Math.sin(thB) * rBand, band.z1, ox, oy, zoom);
        const bBot = gridToScreen(gx + Math.cos(thB) * rBand, gy + Math.sin(thB) * rBand, band.z0, ox, oy, zoom);
        const aBot = gridToScreen(gx + Math.cos(thA) * rBand, gy + Math.sin(thA) * rBand, band.z0, ox, oy, zoom);

        ctx.beginPath();
        ctx.moveTo(aTop.x, aTop.y);
        ctx.lineTo(bTop.x, bTop.y);
        ctx.lineTo(bBot.x, bBot.y);
        ctx.lineTo(aBot.x, aBot.y);
        ctx.closePath();
        ctx.fillStyle = shadeRatio < 0.35 ? bandColor : shadeRatio < 0.65 ? bandLeft : bandRight;
        ctx.fill();

        ctx.strokeStyle = COLOR_OUTLINE;
        ctx.lineWidth = Math.max(0.7, 0.8 * zoom);
        ctx.stroke();
      }
    }
  }

  // Top matte octagon cap
  ctx.beginPath();
  for (let k = 0; k < 8; k += 1) {
    if (k === 0) {
      ctx.moveTo(topPts[k].x, topPts[k].y);
    } else {
      ctx.lineTo(topPts[k].x, topPts[k].y);
    }
  }
  ctx.closePath();
  ctx.fillStyle = pal.top;
  ctx.fill();

  ctx.lineWidth = lineW;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = pal.outline;
  ctx.stroke();

  if (pal.isGhost) {
    ctx.restore();
  }
}

/**
 * Draws an isometric horizontal ellipse ring on the grid plane at elevation gz.
 */
function drawIsoEllipse(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gz: number,
  radiusTiles: number,
  cam: CameraTransform,
  strokeStyle: string,
  lineWidth: number,
  startAngle = 0,
  endAngle = Math.PI * 2,
  fillStyle?: string,
): void {
  const c = gridToScreen(gx, gy, gz, cam.originX, cam.originY, cam.zoom);
  const rx = radiusTiles * TILE_W * 0.5 * cam.zoom;
  const ry = radiusTiles * TILE_H * 0.5 * cam.zoom;
  if (rx <= 0.5 || ry <= 0.5) {
    return;
  }
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rx, ry, 0, startAngle, endAngle);
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle && lineWidth > 0) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/**
 * Draws an isometric diamond on the grid plane at elevation gz.
 */
function drawIsoDiamond(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gz: number,
  halfSpan: number,
  cam: CameraTransform,
  fillStyle?: string,
  strokeStyle?: string,
  lineWidth = 1,
): void {
  const { originX: ox, originY: oy, zoom } = cam;
  const pN = gridToScreen(gx - halfSpan, gy - halfSpan, gz, ox, oy, zoom);
  const pE = gridToScreen(gx + halfSpan, gy - halfSpan, gz, ox, oy, zoom);
  const pS = gridToScreen(gx + halfSpan, gy + halfSpan, gz, ox, oy, zoom);
  const pW = gridToScreen(gx - halfSpan, gy + halfSpan, gz, ox, oy, zoom);

  ctx.beginPath();
  ctx.moveTo(pN.x, pN.y);
  ctx.lineTo(pE.x, pE.y);
  ctx.lineTo(pS.x, pS.y);
  ctx.lineTo(pW.x, pW.y);
  ctx.closePath();

  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

/**
 * Draws only the two front-facing horizontal seam edges (W -> S -> E) of an isometric prism
 * so tier dividers wrap cleanly around opaque solid hulls without back-face X-ray bleed.
 */
function drawIsoFrontSeam(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  hx: number,
  hy: number,
  gz: number,
  cam: CameraTransform,
  strokeStyle: string,
  lineWidth: number,
): void {
  const { originX: ox, originY: oy, zoom } = cam;
  const pW = gridToScreen(gx - hx, gy + hy, gz, ox, oy, zoom);
  const pS = gridToScreen(gx + hx, gy + hy, gz, ox, oy, zoom);
  const pE = gridToScreen(gx + hx, gy - hy, gz, ox, oy, zoom);
  ctx.beginPath();
  ctx.moveTo(pW.x, pW.y);
  ctx.lineTo(pS.x, pS.y);
  ctx.lineTo(pE.x, pE.y);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/**
 * Draws a crisp painted chevron arrow pointing along +gx on a flat horizontal roof plane.
 */
function drawIsoChevronOnRoof(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gz: number,
  scale: number,
  cam: CameraTransform,
  fillColor: string,
  outlineColor = COLOR_OUTLINE,
): void {
  const pts: Array<[number, number, number]> = [
    [gx - 0.55 * scale, gy - 0.65 * scale, gz],
    [gx - 0.05 * scale, gy - 0.65 * scale, gz],
    [gx + 0.62 * scale, gy, gz],
    [gx - 0.05 * scale, gy + 0.65 * scale, gz],
    [gx - 0.55 * scale, gy + 0.65 * scale, gz],
    [gx + 0.08 * scale, gy, gz],
  ];
  drawIsoPoly3D(ctx, pts, cam, fillColor, outlineColor, Math.max(0.85, 1.0 * cam.zoom));
}

/**
 * Estimates footprint and height for hard ground cast shadow projection.
 */
function getBuildingShadowSpec(kind: NodeKind, tier: 1 | 2 | 3): { hx: number; hy: number; h: number } {
  const tierBoost = (tier - 1) * 0.36;
  switch (kind) {
    case 'internet':
    case 'celebrity_source':
      return { hx: 0.44, hy: 0.44, h: 0.35 };
    case 'dns':
      return { hx: 0.38, hy: 0.38, h: 1.35 + tierBoost };
    case 'cdn':
      return { hx: 0.44, hy: 0.44, h: 0.48 + tierBoost * 0.5 };
    case 'gateway':
      return { hx: 0.43, hy: 0.43, h: 1.3 + tierBoost };
    case 'load_balancer':
      return { hx: 0.42, hy: 0.42, h: 0.58 + tierBoost * 0.6 };
    case 'app_server':
      return { hx: 0.35, hy: 0.35, h: 1.55 + (tier - 1) * 0.52 };
    case 'ws_gateway':
      return { hx: 0.36, hy: 0.36, h: 1.25 + tierBoost };
    case 'chunker':
      return { hx: 0.44, hy: 0.42, h: 0.92 + tierBoost * 0.7 };
    case 'transcoder':
      return { hx: 0.42, hy: 0.42, h: 1.38 + tierBoost };
    case 'fanout_worker':
      return { hx: 0.4, hy: 0.4, h: 0.95 + tierBoost * 0.8 };
    case 'queue':
      return { hx: 0.45, hy: 0.32, h: 0.68 + tierBoost * 0.6 };
    case 'cache':
      return { hx: 0.42, hy: 0.42, h: 0.68 + tierBoost * 0.65 };
    case 'sql_db':
      return { hx: 0.39, hy: 0.39, h: 1.58 + tierBoost };
    case 'read_replica':
      return { hx: 0.35, hy: 0.35, h: 1.28 + tierBoost * 0.85 };
    case 'sharded_db':
      return { hx: 0.44, hy: 0.44, h: 1.32 + tierBoost * 0.9 };
    case 'object_storage':
      return { hx: 0.42, hy: 0.42, h: 1.18 + (tier - 1) * 0.3 };
    case 'monitor':
      return { hx: 0.38, hy: 0.38, h: 1.15 + tierBoost * 0.7 };
  }
}

/**
 * Draws a crisp solid hard isometric cast shadow on the board deck plane (gz = 0.004).
 * Light comes from upper-left; shadow casts cleanly toward screen-right (+gx, -gy).
 */
function drawIsoCastShadow(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  hx: number,
  hy: number,
  heightZ: number,
  cam: CameraTransform,
): void {
  const { originX: ox, originY: oy, zoom } = cam;
  const sdx = Math.min(0.46, 0.13 + heightZ * 0.145);
  const sdy = -Math.min(0.16, 0.03 + heightZ * 0.045);

  const pW = gridToScreen(gx - hx, gy + hy, 0.004, ox, oy, zoom);
  const pN = gridToScreen(gx - hx, gy - hy, 0.004, ox, oy, zoom);
  const pN2 = gridToScreen(gx - hx + sdx, gy - hy + sdy, 0.004, ox, oy, zoom);
  const pE2 = gridToScreen(gx + hx + sdx, gy - hy + sdy, 0.004, ox, oy, zoom);
  const pS2 = gridToScreen(gx + hx + sdx, gy + hy + sdy, 0.004, ox, oy, zoom);
  const pS = gridToScreen(gx + hx, gy + hy, 0.004, ox, oy, zoom);

  ctx.beginPath();
  ctx.moveTo(pW.x, pW.y);
  ctx.lineTo(pN.x, pN.y);
  ctx.lineTo(pN2.x, pN2.y);
  ctx.lineTo(pE2.x, pE2.y);
  ctx.lineTo(pS2.x, pS2.y);
  ctx.lineTo(pS.x, pS.y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(10, 11, 15, 0.56)';
  ctx.fill();

  // Tight grounded contact skirt right beneath footprint
  drawIsoDiamond(ctx, gx, gy, 0.005, Math.max(hx, hy) + 0.02, cam, 'rgba(9, 10, 14, 0.72)');
}

/**
 * Draws a crisp painted yellow/red hazard X overlay across a downed/degraded building.
 */
function drawDownedHazardX(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  heightZ: number,
  cam: CameraTransform,
  timeSec: number,
): void {
  const center = gridToScreen(gx, gy, heightZ * 0.62, cam.originX, cam.originY, cam.zoom);
  const arm = Math.max(8, 12.5 * cam.zoom);
  const blink = Math.floor(timeSec * 3.5) % 2 === 0;

  ctx.save();
  ctx.lineCap = 'square';

  // Crisp dark backing stroke for contrast
  ctx.beginPath();
  ctx.moveTo(center.x - arm, center.y - arm * 0.78);
  ctx.lineTo(center.x + arm, center.y + arm * 0.78);
  ctx.moveTo(center.x + arm, center.y - arm * 0.78);
  ctx.lineTo(center.x - arm, center.y + arm * 0.78);
  ctx.strokeStyle = COLOR_OUTLINE;
  ctx.lineWidth = Math.max(5.5, 7.2 * cam.zoom);
  ctx.stroke();

  // Bold vermilion red hazard stroke
  ctx.strokeStyle = COLOR_RED;
  ctx.lineWidth = Math.max(3.6, 4.8 * cam.zoom);
  ctx.stroke();

  // Crisp safety-gold inner stripe core
  ctx.strokeStyle = blink ? COLOR_GOLD : '#E8B84B';
  ctx.lineWidth = Math.max(1.5, 2.0 * cam.zoom);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a crisp solid Field Green repair progress ring and clean geometric laser sweep line.
 */
function drawRepairOverlay(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  heightZ: number,
  repairProgress: number,
  cam: CameraTransform,
  timeSec: number,
): void {
  const { originX: ox, originY: oy, zoom } = cam;

  // Floor solid Field Green progress ring
  const floorC = gridToScreen(gx, gy, 0.04, ox, oy, zoom);
  const rx = 0.56 * TILE_W * 0.5 * zoom;
  const ry = 0.56 * TILE_H * 0.5 * zoom;

  ctx.beginPath();
  ctx.ellipse(floorC.x, floorC.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = COLOR_OUTLINE;
  ctx.lineWidth = Math.max(3.4, 4.6 * zoom);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(floorC.x, floorC.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#2E323D';
  ctx.lineWidth = Math.max(2.0, 2.6 * zoom);
  ctx.stroke();

  const clamped = Math.max(0.05, Math.min(1, repairProgress));
  ctx.beginPath();
  ctx.ellipse(floorC.x, floorC.y, rx, ry, 0, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * clamped);
  ctx.strokeStyle = COLOR_GREEN;
  ctx.lineWidth = Math.max(2.4, 3.2 * zoom);
  ctx.stroke();

  // Simple crisp geometric laser sweep line rising & falling across the hull
  const sweepFrac = 0.5 + 0.5 * Math.sin(timeSec * 4.6);
  const scanZ = 0.14 + sweepFrac * Math.max(0.75, heightZ - 0.1);
  const pW = gridToScreen(gx - 0.44, gy + 0.44, scanZ, ox, oy, zoom);
  const pS = gridToScreen(gx + 0.44, gy + 0.44, scanZ, ox, oy, zoom);
  const pE = gridToScreen(gx + 0.44, gy - 0.44, scanZ, ox, oy, zoom);

  ctx.beginPath();
  ctx.moveTo(pW.x, pW.y);
  ctx.lineTo(pS.x, pS.y);
  ctx.lineTo(pE.x, pE.y);
  ctx.strokeStyle = COLOR_OUTLINE;
  ctx.lineWidth = Math.max(2.8, 3.8 * zoom);
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(pW.x, pW.y);
  ctx.lineTo(pS.x, pS.y);
  ctx.lineTo(pE.x, pE.y);
  ctx.strokeStyle = COLOR_GREEN;
  ctx.lineWidth = Math.max(1.5, 2.1 * zoom);
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/**
 * Renders one of the 18 chunky, solid opaque matte 2.5D hardware silhouettes (real or ghost preview).
 * Returns the visual roof height in Z-units for hitboxes, hazard X, and repair pills.
 */
function renderArchitecture(
  ctx: CanvasRenderingContext2D,
  kind: NodeKind,
  gx: number,
  gy: number,
  tier: 1 | 2 | 3,
  loadRatio: number,
  queueRatio: number,
  cacheHitRatio: number,
  blockedCount: number,
  status: CityNode['status'],
  _pulseIntensity: number,
  cam: CameraTransform,
  timeSec: number,
  isGhost: boolean,
  ghostColorOverride?: string,
): number {
  const { originX: ox, originY: oy, zoom } = cam;
  const catalog = NODE_CATALOG[kind];
  const ghostStroke = ghostColorOverride ?? COLOR_CREAM_TEXT;
  const isDown = status === 'down' || status === 'degraded';
  const tierBoost = (tier - 1) * 0.36;

  const creamHull: MattePalette = isGhost
    ? makeGhostPalette(ghostStroke)
    : isDown
      ? PALETTE_SCORCHED
      : PALETTE_CREAM;

  const tanHull: MattePalette = isGhost
    ? makeGhostPalette(ghostStroke)
    : isDown
      ? PALETTE_SCORCHED
      : PALETTE_TAN;

  const charcoalHull: MattePalette = isGhost
    ? makeGhostPalette(ghostStroke)
    : isDown
      ? PALETTE_SCORCHED
      : PALETTE_CHARCOAL;

  const accentHex = catalog.accentColor;
  const accentPal = makePaintedPalette(accentHex, isDown, isGhost, ghostStroke);

  let topHeightZ = catalog.heightUnits + tierBoost;

  switch (kind) {
    case 'internet': {
      topHeightZ = 0.56;
      // Solid flat industrial charcoal helipad plate
      drawIsoPrism(ctx, gx, gy, 0.44, 0.44, 0, 0.2, cam, charcoalHull);
      // Matte cream inset ingress deck
      drawIsoPrism(ctx, gx, gy, 0.36, 0.36, 0.2, 0.27, cam, creamHull);
      // Bold painted Signal Teal accent trim edge on front-left side
      if (!isGhost) {
        drawIsoPoly3D(
          ctx,
          [
            [gx - 0.44, gy + 0.44, 0.14],
            [gx + 0.44, gy + 0.44, 0.14],
            [gx + 0.44, gy + 0.44, 0.06],
            [gx - 0.44, gy + 0.44, 0.06],
          ],
          cam,
          isDown ? shadeHex(COLOR_TEAL, 0.35) : COLOR_TEAL,
          COLOR_OUTLINE,
          Math.max(0.7, 0.85 * zoom),
        );
        // Bold painted Signal Teal center chevron
        drawIsoChevronOnRoof(ctx, gx, gy, 0.275, 0.34, cam, isDown ? '#4A5060' : COLOR_TEAL);
        // Subtle crisp secondary stepping bar when active
        if (!isDown) {
          const stepOffset = ((timeSec * 0.9) % 1) * 0.12 - 0.06;
          drawIsoChevronOnRoof(
            ctx,
            gx - 0.2 + stepOffset,
            gy,
            0.278,
            0.16,
            cam,
            COLOR_CHARCOAL_TOP,
            COLOR_OUTLINE,
          );
        }
      }
      break;
    }

    case 'celebrity_source': {
      topHeightZ = 0.72;
      // Solid flat charcoal VIP ingress helipad
      drawIsoPrism(ctx, gx, gy, 0.44, 0.44, 0, 0.22, cam, charcoalHull);
      // Inset matte cream deck
      drawIsoPrism(ctx, gx, gy, 0.36, 0.36, 0.22, 0.29, cam, creamHull);
      // Twin chunky Signal Rose corner bollards at back edge
      const rosePal = makePaintedPalette(COLOR_ROSE, isDown, isGhost, ghostStroke);
      drawIsoPrism(ctx, gx - 0.3, gy - 0.3, 0.07, 0.07, 0.29, 0.56, cam, rosePal);
      drawIsoPrism(ctx, gx + 0.3, gy - 0.3, 0.07, 0.07, 0.29, 0.56, cam, rosePal);

      if (!isGhost) {
        // Painted Signal Rose front bevel bar
        drawIsoPoly3D(
          ctx,
          [
            [gx - 0.44, gy + 0.44, 0.16],
            [gx + 0.44, gy + 0.44, 0.16],
            [gx + 0.44, gy + 0.44, 0.07],
            [gx - 0.44, gy + 0.44, 0.07],
          ],
          cam,
          isDown ? shadeHex(COLOR_ROSE, 0.35) : COLOR_ROSE,
          COLOR_OUTLINE,
          Math.max(0.7, 0.85 * zoom),
        );
        // Bold painted Signal Rose center chevron
        drawIsoChevronOnRoof(ctx, gx + 0.03, gy, 0.295, 0.36, cam, isDown ? '#4A5060' : COLOR_ROSE);
      }
      break;
    }

    case 'dns': {
      const pedH = 0.52 + tierBoost * 0.22;
      const mastTop = pedH + 1.02 + tierBoost * 0.4;
      topHeightZ = mastTop + 0.2;

      // Thin charcoal base footing
      drawIsoPrism(ctx, gx, gy, 0.4, 0.4, 0, 0.1, cam, charcoalHull);
      // Solid cream square pedestal
      drawIsoPrism(ctx, gx, gy, 0.37, 0.37, 0.1, pedH, cam, creamHull);
      // Bold painted collar band around pedestal waist
      drawIsoPrism(ctx, gx, gy, 0.385, 0.385, pedH - 0.16, pedH - 0.04, cam, accentPal);
      // Dark mounting hub on pedestal roof
      drawIsoPrism(ctx, gx, gy, 0.16, 0.16, pedH, pedH + 0.14, cam, charcoalHull);
      // Chunky painted teal antenna mast
      const tealPal = makePaintedPalette(COLOR_TEAL, isDown, isGhost, ghostStroke);
      drawIsoPrism(ctx, gx, gy, 0.065, 0.065, pedH + 0.14, mastTop, cam, tealPal);
      // Simple solid transceiver top cap
      drawIsoPrism(ctx, gx, gy, 0.17, 0.17, mastTop, mastTop + 0.16, cam, creamHull);
      drawIsoPrism(ctx, gx, gy, 0.11, 0.11, mastTop + 0.16, mastTop + 0.22, cam, tealPal);
      break;
    }

    case 'cdn': {
      const padH = 0.4 + tierBoost * 0.2;
      topHeightZ = padH + 0.14;

      // Grounded charcoal base plinth
      drawIsoPrism(ctx, gx, gy, 0.44, 0.44, 0, 0.1, cam, charcoalHull);
      // Wide flat matte cream edge pad
      drawIsoPrism(ctx, gx, gy, 0.43, 0.43, 0.1, padH, cam, creamHull);
      // Crisp solid Field Green top ring (raised solid green frame + clean cream center plate)
      const greenPal = makePaintedPalette(COLOR_GREEN, isDown, isGhost, ghostStroke);
      drawIsoPrism(ctx, gx, gy, 0.36, 0.36, padH, padH + 0.08, cam, greenPal);
      if (!isGhost) {
        drawIsoDiamond(
          ctx,
          gx,
          gy,
          padH + 0.085,
          0.22,
          cam,
          isDown ? COLOR_SCORCH_TOP : COLOR_CREAM_TOP,
          COLOR_OUTLINE,
          Math.max(0.85, 1.0 * zoom),
        );
        // Subtle painted catalog accent tab on front-left skirt
        drawIsoPoly3D(
          ctx,
          [
            [gx - 0.24, gy + 0.432, 0.28],
            [gx + 0.24, gy + 0.432, 0.28],
            [gx + 0.24, gy + 0.432, 0.18],
            [gx - 0.24, gy + 0.432, 0.18],
          ],
          cam,
          isDown ? shadeHex(accentHex, 0.35) : accentHex,
          COLOR_OUTLINE,
          Math.max(0.7, 0.85 * zoom),
        );
      }
      break;
    }

    case 'gateway': {
      const pylonZ = 1.18 + tierBoost * 0.35;
      topHeightZ = pylonZ + 0.24;

      // Heavy charcoal security base deck
      drawIsoPrism(ctx, gx, gy, 0.43, 0.43, 0, 0.14, cam, charcoalHull);
      // Back-left gate pier aligned cleanly under crossbar left end
      drawIsoPrism(ctx, gx - 0.27, gy, 0.12, 0.15, 0.14, pylonZ, cam, charcoalHull);
      // Solid mechanical barrier arm spanning between the piers
      if (!isGhost) {
        const armPal = makePaintedPalette(
          blockedCount > 0 ? COLOR_RED : COLOR_GOLD,
          isDown,
          false,
        );
        drawIsoPrism(ctx, gx, gy, 0.16, 0.04, 0.44, 0.54, cam, armPal);
      }
      // Front-right gate pier aligned cleanly under crossbar right end
      drawIsoPrism(ctx, gx + 0.27, gy, 0.12, 0.15, 0.14, pylonZ, cam, charcoalHull);

      // Heavy overhead security crossbar beam resting flush on both piers
      const barZ0 = pylonZ - 0.2;
      const barZ1 = pylonZ + 0.12;
      drawIsoPrism(ctx, gx, gy, 0.41, 0.16, barZ0, barZ1, cam, charcoalHull);

      // Bold safety-gold & black hazard stripes cleanly painted on the front crossbar face!
      if (!isGhost) {
        const stripeCount = 6;
        const xStart = gx - 0.4;
        const xSpan = 0.8;
        const yFront = gy + 0.162;
        const step = xSpan / stripeCount;
        const slant = step * 0.36;
        for (let s = 0; s < stripeCount; s += 1) {
          const sx0 = xStart + s * step;
          const sx1 = Math.min(gx + 0.4, sx0 + step);
          const bx0 = Math.max(xStart, sx0 - slant);
          const bx1 = Math.min(gx + 0.4, sx1 - slant);
          const isGold = s % 2 === 0;
          drawIsoPoly3D(
            ctx,
            [
              [sx0, yFront, barZ1 - 0.03],
              [sx1, yFront, barZ1 - 0.03],
              [bx1, yFront, barZ0 + 0.03],
              [bx0, yFront, barZ0 + 0.03],
            ],
            cam,
            isGold ? (isDown ? '#54431E' : COLOR_GOLD) : '#14161B',
            COLOR_OUTLINE,
            Math.max(0.65, 0.75 * zoom),
          );
        }
      }

      // Bold painted accent cap strip crowning the crossbar
      drawIsoPrism(ctx, gx, gy, 0.35, 0.1, barZ1, barZ1 + 0.08, cam, accentPal);
      break;
    }

    case 'load_balancer': {
      const bodyZ = 0.56 + tierBoost * 0.24;
      topHeightZ = bodyZ + 0.14;

      // Sleek low matte charcoal splitter block
      drawIsoPrism(ctx, gx, gy, 0.42, 0.42, 0, bodyZ, cam, charcoalHull);
      // Painted catalog accent side collar band
      drawIsoPrism(ctx, gx, gy, 0.432, 0.432, 0.14, 0.24, cam, accentPal);

      // 3 crisp painted Signal Teal directional bars on the flat roof!
      if (!isGhost) {
        const zRoof = bodyZ + 0.015;
        const laneOffsets = [-0.22, 0, 0.22];
        const barFill = isDown ? '#3D424F' : COLOR_TEAL;
        const pipPhase = (timeSec * 1.4) % 1;

        for (let i = 0; i < laneOffsets.length; i += 1) {
          const ly = gy + laneOffsets[i];
          drawIsoPoly3D(
            ctx,
            [
              [gx - 0.32, ly - 0.055, zRoof],
              [gx + 0.26, ly - 0.055, zRoof],
              [gx + 0.34, ly, zRoof],
              [gx + 0.26, ly + 0.055, zRoof],
              [gx - 0.32, ly + 0.055, zRoof],
            ],
            cam,
            barFill,
            COLOR_OUTLINE,
            Math.max(0.75, 0.9 * zoom),
          );

          // Crisp sliding cream signal pip when active
          if (!isDown) {
            const p = (pipPhase + i * 0.33) % 1;
            const px = gx - 0.26 + p * 0.5;
            drawIsoPoly3D(
              ctx,
              [
                [px - 0.04, ly - 0.03, zRoof + 0.005],
                [px + 0.04, ly - 0.03, zRoof + 0.005],
                [px + 0.04, ly + 0.03, zRoof + 0.005],
                [px - 0.04, ly + 0.03, zRoof + 0.005],
              ],
              cam,
              COLOR_CREAM_TEXT,
            );
          }
        }
      }
      break;
    }

    case 'app_server': {
      const h = 1.48 + (tier - 1) * 0.54;
      topHeightZ = h + 0.22;

      // Grounded charcoal foundation plinth
      drawIsoPrism(ctx, gx, gy, 0.36, 0.36, 0, 0.14, cam, charcoalHull);
      // Clean solid matte putty-cream rectangular server tower (taller for Tier 2/3)
      drawIsoPrism(ctx, gx, gy, 0.34, 0.34, 0.14, h, cam, creamHull);

      // Clean Tier seam grooves on Tier 2 / 3 (front-facing edges only — zero X-ray bleed)
      if (!isGhost) {
        if (tier >= 2) {
          drawIsoFrontSeam(ctx, gx, gy, 0.342, 0.342, h * 0.5, cam, COLOR_OUTLINE, Math.max(1.0, 1.15 * zoom));
        }
        if (tier >= 3) {
          drawIsoFrontSeam(ctx, gx, gy, 0.342, 0.342, h * 0.74, cam, COLOR_OUTLINE, Math.max(1.0, 1.15 * zoom));
        }

        // Dark horizontal louver vents on the right-front face (SE face: gx + 0.34)
        const ventCount = 4 + (tier - 1) * 2;
        const ventZ0 = 0.32;
        const ventZ1 = h - 0.2;
        for (let v = 0; v < ventCount; v += 1) {
          const vz = ventZ0 + ((v + 0.5) / ventCount) * (ventZ1 - ventZ0);
          const pA = gridToScreen(gx + 0.342, gy - 0.23, vz, ox, oy, zoom);
          const pB = gridToScreen(gx + 0.342, gy + 0.23, vz, ox, oy, zoom);
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.lineTo(pB.x, pB.y);
          ctx.strokeStyle = '#1B1E25';
          ctx.lineWidth = Math.max(1.5, 2.2 * zoom);
          ctx.lineCap = 'butt';
          ctx.stroke();
        }

        // Single crisp vertical painted load bar recessed on the front-left face (SW face: gy + 0.34)
        const barZ0 = 0.26;
        const barZ1 = h - 0.18;
        const slotX0 = gx - 0.08;
        const slotX1 = gx + 0.08;
        const faceY = gy + 0.342;

        // Recessed dark channel
        drawIsoPoly3D(
          ctx,
          [
            [slotX0, faceY, barZ1],
            [slotX1, faceY, barZ1],
            [slotX1, faceY, barZ0],
            [slotX0, faceY, barZ0],
          ],
          cam,
          '#17191F',
          COLOR_OUTLINE,
          Math.max(0.85, 1.0 * zoom),
        );

        // Filled solid painted load column
        const clampedLoad = isDown ? 0 : Math.max(0.08, Math.min(1, loadRatio));
        if (clampedLoad > 0) {
          const fillTop = barZ0 + 0.03 + (barZ1 - barZ0 - 0.06) * clampedLoad;
          drawIsoPoly3D(
            ctx,
            [
              [slotX0 + 0.02, faceY + 0.002, fillTop],
              [slotX1 - 0.02, faceY + 0.002, fillTop],
              [slotX1 - 0.02, faceY + 0.002, barZ0 + 0.03],
              [slotX0 + 0.02, faceY + 0.002, barZ0 + 0.03],
            ],
            cam,
            getLoadColor(loadRatio),
          );
        }
      }

      // Bold painted roof plate / collar using NODE_CATALOG[node.kind].accentColor
      drawIsoPrism(ctx, gx, gy, 0.3, 0.3, h, h + 0.14, cam, accentPal);
      break;
    }

    case 'ws_gateway': {
      const baseH = 0.84 + tierBoost * 0.32;
      const mastTop = baseH + 0.92;
      topHeightZ = mastTop + 0.14;

      // Matte charcoal transceiver block
      drawIsoPrism(ctx, gx, gy, 0.36, 0.36, 0, baseH, cam, charcoalHull);
      // Bold painted collar stripe using catalog accentColor
      drawIsoPrism(ctx, gx, gy, 0.372, 0.372, 0.16, 0.28, cam, accentPal);

      // Matte cream equipment access hatch on SW front face
      if (!isGhost) {
        drawIsoPoly3D(
          ctx,
          [
            [gx - 0.22, gy + 0.362, baseH - 0.14],
            [gx + 0.22, gy + 0.362, baseH - 0.14],
            [gx + 0.22, gy + 0.362, 0.34],
            [gx - 0.22, gy + 0.362, 0.34],
          ],
          cam,
          isDown ? COLOR_SCORCH_LEFT : COLOR_CREAM_LEFT,
          COLOR_OUTLINE,
          Math.max(0.8, 0.95 * zoom),
        );
      }

      // Twin solid vertical transceiver antennas (back-left & back-right, drawn before front roof bar)
      const tealPal = makePaintedPalette(COLOR_TEAL, isDown, isGhost, ghostStroke);
      const antOffsets: Array<[number, number, number]> = [
        [-0.17, -0.14, mastTop],
        [0.17, -0.14, mastTop - 0.16],
      ];
      for (let i = 0; i < antOffsets.length; i += 1) {
        const [dx, dy, topZ] = antOffsets[i];
        drawIsoPrism(ctx, gx + dx, gy + dy, 0.045, 0.045, baseH, topZ - 0.12, cam, charcoalHull);
        drawIsoPrism(ctx, gx + dx, gy + dy, 0.065, 0.065, topZ - 0.12, topZ, cam, tealPal);
      }

      // Bright solid Signal Teal top indicator bar along roof front edge
      drawIsoPrism(ctx, gx, gy + 0.2, 0.31, 0.09, baseH, baseH + 0.11, cam, tealPal);
      break;
    }

    case 'chunker': {
      const bayH = 0.86 + tierBoost * 0.3;
      topHeightZ = bayH + 0.24;

      // Heavy charcoal splitter deck base
      drawIsoPrism(ctx, gx, gy, 0.44, 0.44, 0, 0.18, cam, charcoalHull);

      // Twin chunky Safety-Gold & matte cream industrial splitter bays
      const goldPal = makePaintedPalette(COLOR_GOLD, isDown, isGhost, ghostStroke);
      const orangePal = makePaintedPalette(COLOR_ORANGE, isDown, isGhost, ghostStroke);

      // Left-back bay (-gx)
      drawIsoPrism(ctx, gx - 0.22, gy, 0.16, 0.38, 0.18, bayH - 0.14, cam, creamHull);
      drawIsoPrism(ctx, gx - 0.22, gy, 0.17, 0.39, bayH - 0.14, bayH, cam, goldPal);

      // Bold painted Industrial Orange slicer line & shuttle track down the center channel!
      if (!isGhost) {
        drawIsoPoly3D(
          ctx,
          [
            [gx - 0.055, gy - 0.38, 0.2],
            [gx + 0.055, gy - 0.38, 0.2],
            [gx + 0.055, gy + 0.38, 0.2],
            [gx - 0.055, gy + 0.38, 0.2],
          ],
          cam,
          isDown ? '#3D2A20' : COLOR_ORANGE,
          COLOR_OUTLINE,
          Math.max(0.8, 0.95 * zoom),
        );
      }

      // Right-front bay (+gx)
      drawIsoPrism(ctx, gx + 0.22, gy, 0.16, 0.38, 0.18, bayH - 0.14, cam, creamHull);
      drawIsoPrism(ctx, gx + 0.22, gy, 0.17, 0.39, bayH - 0.14, bayH, cam, goldPal);

      // Crisp painted orange slicer stripe running across top seam before overhead gantry shuttle
      if (!isGhost) {
        const sA = gridToScreen(gx, gy - 0.39, bayH + 0.02, ox, oy, zoom);
        const sB = gridToScreen(gx, gy + 0.39, bayH + 0.02, ox, oy, zoom);
        ctx.beginPath();
        ctx.moveTo(sA.x, sA.y);
        ctx.lineTo(sB.x, sB.y);
        ctx.strokeStyle = COLOR_OUTLINE;
        ctx.lineWidth = Math.max(3.2, 4.4 * zoom);
        ctx.stroke();
        ctx.strokeStyle = isDown ? '#5A3420' : COLOR_ORANGE;
        ctx.lineWidth = Math.max(1.8, 2.5 * zoom);
        ctx.stroke();
      }

      // Overhead mechanical gantry bridge + bold Industrial Orange slicing cutter shuttle!
      const shuttleOffset = isDown ? 0 : Math.sin(timeSec * 3.8) * 0.22;
      drawIsoPrism(ctx, gx, gy + shuttleOffset, 0.36, 0.06, bayH, bayH + 0.12, cam, charcoalHull);
      drawIsoPrism(ctx, gx, gy + shuttleOffset, 0.09, 0.1, bayH + 0.02, bayH + 0.17, cam, orangePal);
      break;
    }

    case 'transcoder': {
      const bodyH = 1.02 + tierBoost * 0.36;
      const stackH = bodyH + 0.48;
      topHeightZ = stackH + 0.14;

      // Heavy matte charcoal industrial factory block
      drawIsoPrism(ctx, gx, gy, 0.42, 0.42, 0, bodyH, cam, charcoalHull);

      // Bold Industrial Orange corner stripes wrapping front corner + accent collar
      if (!isGhost) {
        const orangeFill = isDown ? shadeHex(COLOR_ORANGE, 0.35) : COLOR_ORANGE;
        // SW corner vertical orange stripe
        drawIsoPoly3D(
          ctx,
          [
            [gx + 0.24, gy + 0.422, bodyH - 0.08],
            [gx + 0.42, gy + 0.422, bodyH - 0.08],
            [gx + 0.42, gy + 0.422, 0.14],
            [gx + 0.24, gy + 0.422, 0.14],
          ],
          cam,
          orangeFill,
          COLOR_OUTLINE,
          Math.max(0.75, 0.9 * zoom),
        );
        // SE corner vertical shaded orange stripe
        drawIsoPoly3D(
          ctx,
          [
            [gx + 0.422, gy + 0.42, bodyH - 0.08],
            [gx + 0.422, gy + 0.24, bodyH - 0.08],
            [gx + 0.422, gy + 0.24, 0.14],
            [gx + 0.422, gy + 0.42, 0.14],
          ],
          cam,
          shadeHex(orangeFill, 0.78),
          COLOR_OUTLINE,
          Math.max(0.75, 0.9 * zoom),
        );
        // Horizontal lower stripe in catalog accentColor
        drawIsoPoly3D(
          ctx,
          [
            [gx - 0.42, gy + 0.422, 0.32],
            [gx + 0.24, gy + 0.422, 0.32],
            [gx + 0.24, gy + 0.422, 0.18],
            [gx - 0.42, gy + 0.422, 0.18],
          ],
          cam,
          isDown ? shadeHex(accentHex, 0.35) : accentHex,
          COLOR_OUTLINE,
          Math.max(0.7, 0.85 * zoom),
        );
      }

      // Twin chunky matte charcoal roof exhaust stacks with painted Industrial Orange collars
      const orangePal = makePaintedPalette(COLOR_ORANGE, isDown, isGhost, ghostStroke);
      const stacks: Array<[number, number]> = [
        [-0.17, -0.14],
        [0.17, -0.14],
      ];
      for (let i = 0; i < stacks.length; i += 1) {
        const [sx, sy] = stacks[i];
        drawIsoPrism(ctx, gx + sx, gy + sy, 0.1, 0.1, bodyH, stackH - 0.1, cam, charcoalHull);
        drawIsoPrism(ctx, gx + sx, gy + sy, 0.11, 0.11, stackH - 0.1, stackH, cam, orangePal);
      }
      // Front matte cream condenser box on roof
      drawIsoPrism(ctx, gx, gy + 0.16, 0.26, 0.12, bodyH, bodyH + 0.18, cam, creamHull);
      break;
    }

    case 'fanout_worker': {
      const hubH = 0.9 + tierBoost * 0.34;
      topHeightZ = hubH + 0.18;

      // Solid matte charcoal hub block
      drawIsoPrism(ctx, gx, gy, 0.4, 0.4, 0, hubH, cam, charcoalHull);
      // Bold painted Signal Rose / catalog accent collar
      drawIsoPrism(ctx, gx, gy, 0.412, 0.412, 0.18, 0.3, cam, accentPal);
      // Flat cream inset top cap deck
      drawIsoPrism(ctx, gx, gy, 0.33, 0.33, hubH, hubH + 0.08, cam, creamHull);

      // Bold painted Signal Rose & cream geometric fan chevron on the flat top cap!
      if (!isGhost) {
        const zTop = hubH + 0.085;
        const roseFill = isDown ? '#4F353C' : COLOR_ROSE;
        // 3 crisp fanned geometric chevron blades radiating from center-back
        drawIsoChevronOnRoof(ctx, gx + 0.04, gy, zTop, 0.34, cam, roseFill);
        drawIsoPoly3D(
          ctx,
          [
            [gx - 0.24, gy - 0.24, zTop + 0.002],
            [gx - 0.04, gy - 0.24, zTop + 0.002],
            [gx - 0.04, gy - 0.08, zTop + 0.002],
            [gx - 0.24, gy - 0.08, zTop + 0.002],
          ],
          cam,
          COLOR_CHARCOAL_TOP,
          COLOR_OUTLINE,
          Math.max(0.7, 0.85 * zoom),
        );
        drawIsoPoly3D(
          ctx,
          [
            [gx - 0.24, gy + 0.08, zTop + 0.002],
            [gx - 0.04, gy + 0.08, zTop + 0.002],
            [gx - 0.04, gy + 0.24, zTop + 0.002],
            [gx - 0.24, gy + 0.24, zTop + 0.002],
          ],
          cam,
          COLOR_CHARCOAL_TOP,
          COLOR_OUTLINE,
          Math.max(0.7, 0.85 * zoom),
        );
      }
      break;
    }

    case 'queue': {
      const bayH = 0.64 + tierBoost * 0.22;
      topHeightZ = bayH + 0.2;

      // Elongated matte charcoal buffer trough base
      drawIsoPrism(ctx, gx, gy, 0.45, 0.32, 0, 0.18, cam, charcoalHull);
      // Raised solid charcoal back wall + painted catalog accent top rail
      drawIsoPrism(ctx, gx, gy - 0.25, 0.45, 0.065, 0.18, bayH, cam, charcoalHull);
      drawIsoPrism(ctx, gx, gy - 0.25, 0.45, 0.065, bayH, bayH + 0.07, cam, accentPal);

      // Opaque solid painted Industrial Orange & Cream stacked cargo blocks matching queueDepth!
      const maxSlots = 6;
      const effectiveFill = isGhost ? 0.55 : Math.max(queueRatio, loadRatio * 0.55);
      const visibleBlocks = isDown
        ? 0
        : Math.min(maxSlots, Math.max(effectiveFill > 0.03 ? 1 : 0, Math.ceil(effectiveFill * maxSlots)));
      const orangeBlockPal = makePaintedPalette(
        effectiveFill > 0.85 ? COLOR_RED : COLOR_ORANGE,
        false,
        isGhost,
        ghostStroke,
      );

      for (let i = 0; i < visibleBlocks; i += 1) {
        const bx = gx - 0.35 + i * 0.136;
        const blockH = 0.28 + (i % 2 === 0 ? 0.06 : 0);
        const pal = i % 3 === 1 && effectiveFill <= 0.85 ? creamHull : orangeBlockPal;
        drawIsoPrism(ctx, bx, gy, 0.052, 0.15, 0.19, 0.19 + blockH, cam, pal);
      }

      // Low solid charcoal front retaining lip (drawn in front of cargo!)
      drawIsoPrism(ctx, gx, gy + 0.26, 0.45, 0.055, 0.18, 0.35, cam, charcoalHull);
      break;
    }

    case 'cache': {
      const slabH = 0.64 + tierBoost * 0.28;
      topHeightZ = slabH + 0.16;

      // Grounded charcoal plinth
      drawIsoPrism(ctx, gx, gy, 0.42, 0.42, 0, 0.1, cam, charcoalHull);
      // Low wide solid matte putty-cream cartridge deck (100% opaque ceramic!)
      drawIsoPrism(ctx, gx, gy, 0.41, 0.41, 0.1, slabH, cam, creamHull);
      // Crisp Field Green solid accent band around waist
      const greenPal = makePaintedPalette(COLOR_GREEN, isDown, isGhost, ghostStroke);
      drawIsoPrism(ctx, gx, gy, 0.422, 0.422, 0.24, 0.38, cam, greenPal);

      // Clean recessed dark gauge plate + tiny crisp solid Field Green load / hit-rate arc on roof
      if (!isGhost) {
        const zRoof = slabH + 0.012;
        drawIsoEllipse(
          ctx,
          gx,
          gy,
          zRoof,
          0.31,
          cam,
          COLOR_OUTLINE,
          Math.max(1.0, 1.2 * zoom),
          0,
          Math.PI * 2,
          '#181A20',
        );
        // Track ring
        drawIsoEllipse(ctx, gx, gy, zRoof + 0.005, 0.23, cam, '#323642', Math.max(1.8, 2.4 * zoom));
        if (!isDown) {
          const hitSpan = Math.max(0.25, Math.min(0.96, cacheHitRatio > 0 ? cacheHitRatio : 0.78));
          const startAng = -Math.PI * 0.5 + timeSec * 0.6;
          drawIsoEllipse(
            ctx,
            gx,
            gy,
            zRoof + 0.008,
            0.23,
            cam,
            COLOR_GREEN,
            Math.max(2.0, 2.8 * zoom),
            startAng,
            startAng + Math.PI * 2 * hitSpan,
          );
        }
      }
      break;
    }

    case 'sql_db': {
      const vaultH = 1.48 + tierBoost * 0.44;
      topHeightZ = vaultH + 0.22;

      // Solid matte charcoal industrial vault cylinder/octagon with painted Analog Cobalt steel bands
      const bands: OctagonSteelBand[] = [
        { z0: vaultH * 0.18, z1: vaultH * 0.29, color: COLOR_COBALT },
        { z0: vaultH * 0.45, z1: vaultH * 0.56, color: COLOR_COBALT },
        { z0: vaultH * 0.72, z1: vaultH * 0.83, color: COLOR_COBALT },
      ];
      drawIsoOctagonTower(ctx, gx, gy, 0.4, 0, vaultH, cam, charcoalHull, bands, isDown);

      // Armored cobalt-rimmed vault cap
      const cobaltPal = makePaintedPalette(COLOR_COBALT, isDown, isGhost, ghostStroke);
      drawIsoOctagonTower(ctx, gx, gy, 0.3, vaultH, vaultH + 0.1, cam, cobaltPal, [], isDown);
      drawIsoOctagonTower(ctx, gx, gy, 0.21, vaultH + 0.1, vaultH + 0.17, cam, charcoalHull, [], isDown);
      break;
    }

    case 'read_replica': {
      const vaultH = 1.22 + tierBoost * 0.38;
      topHeightZ = vaultH + 0.2;

      // Solid matte charcoal replica vault octagon with painted Signal Teal steel bands
      const bands: OctagonSteelBand[] = [
        { z0: vaultH * 0.24, z1: vaultH * 0.37, color: COLOR_TEAL },
        { z0: vaultH * 0.58, z1: vaultH * 0.71, color: COLOR_TEAL },
      ];
      drawIsoOctagonTower(ctx, gx, gy, 0.35, 0, vaultH, cam, charcoalHull, bands, isDown);

      // Flat teal-accented cap plate
      const tealPal = makePaintedPalette(COLOR_TEAL, isDown, isGhost, ghostStroke);
      drawIsoOctagonTower(ctx, gx, gy, 0.25, vaultH, vaultH + 0.1, cam, tealPal, [], isDown);
      if (!isGhost && !isDown) {
        const rot = -timeSec * 1.4;
        drawIsoEllipse(
          ctx,
          gx,
          gy,
          vaultH + 0.11,
          0.18,
          cam,
          COLOR_CREAM_TEXT,
          Math.max(1.5, 2.0 * zoom),
          rot,
          rot + Math.PI * 1.15,
        );
      }
      break;
    }

    case 'sharded_db': {
      const shardH = 1.22 + tierBoost * 0.42;
      topHeightZ = shardH + 0.22;

      // Solid matte charcoal platform base with catalog accent front stripe
      drawIsoPrism(ctx, gx, gy, 0.44, 0.44, 0, 0.18, cam, charcoalHull);
      if (!isGhost) {
        drawIsoPoly3D(
          ctx,
          [
            [gx - 0.38, gy + 0.442, 0.14],
            [gx + 0.38, gy + 0.442, 0.14],
            [gx + 0.38, gy + 0.442, 0.05],
            [gx - 0.38, gy + 0.442, 0.05],
          ],
          cam,
          isDown ? shadeHex(accentHex, 0.35) : accentHex,
          COLOR_OUTLINE,
          Math.max(0.7, 0.85 * zoom),
        );
      }

      // Clean 2x2 cluster of 4 chunky solid matte charcoal mini-silos with painted ochre-gold caps!
      const capPal = makePaintedPalette(COLOR_OCHRE_CAP, isDown, isGhost, ghostStroke);
      const offsets: Array<[number, number]> = [
        [-0.21, -0.21],
        [0.21, -0.21],
        [-0.21, 0.21],
        [0.21, 0.21],
      ];
      for (let i = 0; i < offsets.length; i += 1) {
        const [dx, dy] = offsets[i];
        drawIsoOctagonTower(ctx, gx + dx, gy + dy, 0.16, 0.18, shardH, cam, charcoalHull, [], isDown);
        drawIsoOctagonTower(ctx, gx + dx, gy + dy, 0.168, shardH, shardH + 0.12, cam, capPal, [], isDown);
      }
      break;
    }

    case 'object_storage': {
      const layers = 3 + (tier - 1);
      const step = 0.33;
      topHeightZ = 0.12 + layers * step + 0.14;

      // Heavy charcoal warehouse pad
      drawIsoPrism(ctx, gx, gy, 0.43, 0.43, 0, 0.12, cam, charcoalHull);

      // Clean stacked matte cream & tan shipping containers
      for (let i = 0; i < layers; i += 1) {
        const z0 = 0.12 + i * step;
        const z1 = z0 + step - 0.02;
        const containerPal = i % 2 === 0 ? creamHull : tanHull;
        drawIsoPrism(ctx, gx, gy, 0.4, 0.36, z0, z1, cam, containerPal);

        // Crisp vertical corrugated container rib lines on SW face
        if (!isGhost) {
          for (let r = -2; r <= 2; r += 1) {
            const rx = gx + r * 0.13;
            const pTop = gridToScreen(rx, gy + 0.362, z1 - 0.04, ox, oy, zoom);
            const pBot = gridToScreen(rx, gy + 0.362, z0 + 0.04, ox, oy, zoom);
            ctx.beginPath();
            ctx.moveTo(pTop.x, pTop.y);
            ctx.lineTo(pBot.x, pBot.y);
            ctx.strokeStyle = 'rgba(17, 18, 22, 0.35)';
            ctx.lineWidth = Math.max(0.8, 1.0 * zoom);
            ctx.stroke();
          }
        }
      }

      // Bold painted roof accent stripe plate
      const topZ = 0.12 + layers * step - 0.02;
      drawIsoPrism(ctx, gx, gy, 0.34, 0.14, topZ, topZ + 0.09, cam, accentPal);
      break;
    }

    case 'monitor': {
      const cabinH = 0.96 + tierBoost * 0.26;
      const dishZ = cabinH + 0.12;
      topHeightZ = dishZ + 0.3;

      // Sturdy charcoal base pedestal
      drawIsoPrism(ctx, gx, gy, 0.38, 0.38, 0, 0.3, cam, charcoalHull);
      // Solid matte cream radar outpost cabin
      drawIsoPrism(ctx, gx, gy, 0.31, 0.31, 0.3, cabinH, cam, creamHull);
      // Painted olive-green waist collar band
      const olivePal = makePaintedPalette(COLOR_OLIVE, isDown, isGhost, ghostStroke);
      drawIsoPrism(ctx, gx, gy, 0.322, 0.322, 0.46, 0.6, cam, olivePal);

      // Dark charcoal observation slit on SW face
      if (!isGhost) {
        drawIsoPoly3D(
          ctx,
          [
            [gx - 0.2, gy + 0.312, cabinH - 0.1],
            [gx + 0.2, gy + 0.312, cabinH - 0.1],
            [gx + 0.2, gy + 0.312, cabinH - 0.22],
            [gx - 0.2, gy + 0.312, cabinH - 0.22],
          ],
          cam,
          '#181A20',
          COLOR_OUTLINE,
          Math.max(0.75, 0.9 * zoom),
        );
      }

      // Solid matte dark-olive radar deck + crisp rotating olive-green sweep line (zero fuzzy glow!)
      drawIsoOctagonTower(ctx, gx, gy, 0.34, cabinH, dishZ, cam, olivePal, [], isDown);
      if (!isGhost) {
        const dishC = gridToScreen(gx, gy, dishZ + 0.015, ox, oy, zoom);
        const rx = 0.3 * TILE_W * 0.5 * zoom;
        const ry = 0.3 * TILE_H * 0.5 * zoom;

        // Solid dark olive radar face
        ctx.beginPath();
        ctx.ellipse(dishC.x, dishC.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = isDown ? '#1A1C1A' : '#1E2920';
        ctx.fill();
        ctx.strokeStyle = COLOR_OUTLINE;
        ctx.lineWidth = Math.max(0.9, 1.1 * zoom);
        ctx.stroke();

        // Crisp concentric range ring
        ctx.beginPath();
        ctx.ellipse(dishC.x, dishC.y, rx * 0.55, ry * 0.55, 0, 0, Math.PI * 2);
        ctx.strokeStyle = isDown ? '#2F332F' : '#3C5941';
        ctx.lineWidth = Math.max(0.75, 0.9 * zoom);
        ctx.stroke();

        // Crisp rotating solid olive-green radar sweep line
        if (!isDown) {
          const ang = timeSec * 2.1;
          const tipX = dishC.x + Math.cos(ang) * rx * 0.92;
          const tipY = dishC.y + Math.sin(ang) * ry * 0.92;
          ctx.beginPath();
          ctx.moveTo(dishC.x, dishC.y);
          ctx.lineTo(tipX, tipY);
          ctx.strokeStyle = COLOR_GREEN;
          ctx.lineWidth = Math.max(1.6, 2.2 * zoom);
          ctx.lineCap = 'round';
          ctx.stroke();

          // Solid center pivot pin
          ctx.beginPath();
          ctx.arc(dishC.x, dishC.y, Math.max(1.5, 2.0 * zoom), 0, Math.PI * 2);
          ctx.fillStyle = COLOR_CREAM_TEXT;
          ctx.fill();
        }
      }
      break;
    }
  }

  return topHeightZ;
}

/**
 * Draws a single opaque, crisp geometric traffic packet along its conduit with 1px dark outlines.
 * ZERO neon halos or additive glows.
 */
function renderPacket(
  ctx: CanvasRenderingContext2D,
  packet: TrafficPacket,
  fromNode: CityNode,
  toNode: CityNode,
  cam: CameraTransform,
  timeSec: number,
): void {
  const { originX: ox, originY: oy, zoom } = cam;
  const p = 0.08 + Math.max(0, Math.min(1, packet.progress)) * 0.84;
  const gx = fromNode.gridX + (toNode.gridX - fromNode.gridX) * p;
  const gy = fromNode.gridY + (toNode.gridY - fromNode.gridY) * p;

  const pFrom = gridToScreen(fromNode.gridX, fromNode.gridY, 0.22, ox, oy, zoom);
  const pTo = gridToScreen(toNode.gridX, toNode.gridY, 0.22, ox, oy, zoom);
  const segLen = Math.max(0.001, Math.hypot(pTo.x - pFrom.x, pTo.y - pFrom.y));
  const dirX = (pTo.x - pFrom.x) / segLen;
  const dirY = (pTo.y - pFrom.y) / segLen;
  const perpX = -dirY;
  const perpY = dirX;

  const pos = gridToScreen(gx, gy, 0.22, ox, oy, zoom);
  const seed = hashString(packet.id);
  const outlineW = Math.max(0.95, 1.15 * zoom);

  switch (packet.kind) {
    case 'read': {
      // Solid crisp Signal Teal square (#1FBAC4)
      const sz = 4.2 * zoom;
      ctx.fillStyle = COLOR_TEAL;
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = outlineW;
      ctx.fillRect(pos.x - sz, pos.y - sz, sz * 2, sz * 2);
      ctx.strokeRect(pos.x - sz, pos.y - sz, sz * 2, sz * 2);
      break;
    }

    case 'write': {
      // Solid crisp Industrial Orange square (#E86A24)
      const sz = 4.3 * zoom;
      ctx.fillStyle = COLOR_ORANGE;
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = outlineW;
      ctx.fillRect(pos.x - sz, pos.y - sz, sz * 2, sz * 2);
      ctx.strokeRect(pos.x - sz, pos.y - sz, sz * 2, sz * 2);
      break;
    }

    case 'static': {
      // Solid crisp Field Green diamond (#4FB26B)
      const r = 5.4 * zoom;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y - r);
      ctx.lineTo(pos.x + r, pos.y);
      ctx.lineTo(pos.x, pos.y + r);
      ctx.lineTo(pos.x - r, pos.y);
      ctx.closePath();
      ctx.fillStyle = COLOR_GREEN;
      ctx.fill();
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = outlineW;
      ctx.lineJoin = 'round';
      ctx.stroke();
      break;
    }

    case 'freight_truck': {
      // Chunky opaque industrial Freight Truck:
      // Matte cream/gold tractor cab pulling 3 crisp solid Industrial Orange & Safety-Gold shipping containers!
      const crateCount = 3;
      const crateSpacing = 8.4 * zoom;
      const halfW = 3.9 * zoom;
      const halfL = 3.2 * zoom;
      const elevH = 4.2 * zoom;

      // Ground shadow strip directly under convoy
      const rearX = pos.x - dirX * (crateSpacing * crateCount + halfL);
      const rearY = pos.y - dirY * (crateSpacing * crateCount + halfL);
      ctx.beginPath();
      ctx.moveTo(rearX + 1.5 * zoom, rearY + 2.2 * zoom);
      ctx.lineTo(pos.x + dirX * 5 * zoom + 1.5 * zoom, pos.y + dirY * 5 * zoom + 2.2 * zoom);
      ctx.strokeStyle = 'rgba(10, 11, 15, 0.65)';
      ctx.lineWidth = Math.max(5.5, 8.2 * zoom);
      ctx.lineCap = 'butt';
      ctx.stroke();

      // Solid dark charcoal hitch coupler bar linking containers to tractor
      ctx.beginPath();
      ctx.moveTo(pos.x - dirX * (crateSpacing * crateCount), pos.y - dirY * (crateSpacing * crateCount));
      ctx.lineTo(pos.x + dirX * 2 * zoom, pos.y + dirY * 2 * zoom);
      ctx.strokeStyle = '#181A20';
      ctx.lineWidth = Math.max(2.2, 3.0 * zoom);
      ctx.stroke();
      ctx.strokeStyle = '#6E7382';
      ctx.lineWidth = Math.max(0.85, 1.1 * zoom);
      ctx.stroke();

      // 3 crisp solid shipping containers back-to-front (Industrial Orange & Safety-Gold)
      for (let i = crateCount; i >= 1; i -= 1) {
        const cx = pos.x - dirX * (crateSpacing * i);
        const cy = pos.y - dirY * (crateSpacing * i);

        const quad = [
          { x: cx + dirX * halfL + perpX * halfW, y: cy + dirY * halfL + perpY * halfW },
          { x: cx + dirX * halfL - perpX * halfW, y: cy + dirY * halfL - perpY * halfW },
          { x: cx - dirX * halfL - perpX * halfW, y: cy - dirY * halfL - perpY * halfW },
          { x: cx - dirX * halfL + perpX * halfW, y: cy - dirY * halfL + perpY * halfW },
        ];

        const topFill = i === 2 ? COLOR_GOLD : COLOR_ORANGE;
        const leftWallFill = shadeHex(topFill, 0.78);
        const rightWallFill = shadeHex(topFill, 0.58);

        // Draw all forward/lower vertical container side walls cleanly from any compass heading
        for (let e = 0; e < 4; e += 1) {
          const a = quad[e];
          const b = quad[(e + 1) % 4];
          const midY = (a.y + b.y) * 0.5;
          if (midY < cy - 0.05) {
            continue;
          }
          const midX = (a.x + b.x) * 0.5;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y - elevH);
          ctx.lineTo(b.x, b.y - elevH);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(a.x, a.y);
          ctx.closePath();
          ctx.fillStyle = midX < cx ? leftWallFill : rightWallFill;
          ctx.fill();
          ctx.strokeStyle = COLOR_OUTLINE;
          ctx.lineWidth = outlineW;
          ctx.lineJoin = 'round';
          ctx.stroke();
        }

        // Solid opaque container roof
        ctx.beginPath();
        ctx.moveTo(quad[0].x, quad[0].y - elevH);
        ctx.lineTo(quad[1].x, quad[1].y - elevH);
        ctx.lineTo(quad[2].x, quad[2].y - elevH);
        ctx.lineTo(quad[3].x, quad[3].y - elevH);
        ctx.closePath();
        ctx.fillStyle = topFill;
        ctx.fill();
        ctx.strokeStyle = COLOR_OUTLINE;
        ctx.lineWidth = outlineW;
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Crisp matte container rib line across top
        ctx.beginPath();
        ctx.moveTo(cx + perpX * (halfW * 0.78), cy + perpY * (halfW * 0.78) - elevH);
        ctx.lineTo(cx - perpX * (halfW * 0.78), cy - perpY * (halfW * 0.78) - elevH);
        ctx.strokeStyle = 'rgba(17, 18, 22, 0.35)';
        ctx.lineWidth = Math.max(0.7, 0.9 * zoom);
        ctx.stroke();
      }

      // Chunky matte cream & safety-gold tractor cab at (pos.x, pos.y)
      const cabLen = 4.6 * zoom;
      const cabW = 4.4 * zoom;
      const cabH = 4.8 * zoom;
      const nose = { x: pos.x + dirX * (cabLen * 1.18), y: pos.y + dirY * (cabLen * 1.18) };
      const cFL = { x: pos.x + dirX * (cabLen * 0.45) + perpX * cabW, y: pos.y + dirY * (cabLen * 0.45) + perpY * cabW };
      const cFR = { x: pos.x + dirX * (cabLen * 0.45) - perpX * cabW, y: pos.y + dirY * (cabLen * 0.45) - perpY * cabW };
      const cBR = { x: pos.x - dirX * (cabLen * 0.75) - perpX * cabW, y: pos.y - dirY * (cabLen * 0.75) - perpY * cabW };
      const cBL = { x: pos.x - dirX * (cabLen * 0.75) + perpX * cabW, y: pos.y - dirY * (cabLen * 0.75) + perpY * cabW };
      const cabBase = [nose, cFR, cBR, cBL, cFL];
      const cabTop = [
        { x: nose.x, y: nose.y - cabH * 0.65 },
        { x: cFR.x, y: cFR.y - cabH },
        { x: cBR.x, y: cBR.y - cabH },
        { x: cBL.x, y: cBL.y - cabH },
        { x: cFL.x, y: cFL.y - cabH },
      ];

      // Draw forward/lower vertical walls of tractor cab
      for (let e = 0; e < cabBase.length; e += 1) {
        const next = (e + 1) % cabBase.length;
        const midY = (cabBase[e].y + cabBase[next].y) * 0.5;
        if (midY < pos.y - 0.5) {
          continue;
        }
        const midX = (cabBase[e].x + cabBase[next].x) * 0.5;
        ctx.beginPath();
        ctx.moveTo(cabTop[e].x, cabTop[e].y);
        ctx.lineTo(cabTop[next].x, cabTop[next].y);
        ctx.lineTo(cabBase[next].x, cabBase[next].y);
        ctx.lineTo(cabBase[e].x, cabBase[e].y);
        ctx.closePath();
        ctx.fillStyle = midX < pos.x ? COLOR_CREAM_LEFT : COLOR_CHARCOAL_LEFT;
        ctx.fill();
        ctx.strokeStyle = COLOR_OUTLINE;
        ctx.lineWidth = outlineW;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }

      // Matte cream upper tractor cab roof
      ctx.beginPath();
      ctx.moveTo(cabTop[0].x, cabTop[0].y);
      for (let k = 1; k < cabTop.length; k += 1) {
        ctx.lineTo(cabTop[k].x, cabTop[k].y);
      }
      ctx.closePath();
      ctx.fillStyle = COLOR_CREAM_TOP;
      ctx.fill();
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = outlineW;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Crisp safety-gold cab roof stripe + dark windshield slit
      ctx.beginPath();
      ctx.moveTo(cFL.x * 0.55 + cBL.x * 0.45, cFL.y * 0.55 + cBL.y * 0.45 - cabH);
      ctx.lineTo(cFR.x * 0.55 + cBR.x * 0.45, cFR.y * 0.55 + cBR.y * 0.45 - cabH);
      ctx.strokeStyle = COLOR_GOLD;
      ctx.lineWidth = Math.max(1.8, 2.3 * zoom);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cFL.x * 0.8 + nose.x * 0.2, cFL.y * 0.8 + nose.y * 0.2 - cabH * 0.82);
      ctx.lineTo(cFR.x * 0.8 + nose.x * 0.2, cFR.y * 0.8 + nose.y * 0.2 - cabH * 0.82);
      ctx.strokeStyle = '#14161B';
      ctx.lineWidth = Math.max(1.2, 1.6 * zoom);
      ctx.stroke();
      break;
    }

    case 'chunk': {
      // Crisp solid Safety-Gold mini cargo squares (#F1AA1C) breaking off in micro-lanes
      const laneOffset = (seed - 0.5) * 11 * zoom;
      const cx = pos.x + perpX * laneOffset;
      const cy = pos.y + perpY * laneOffset;
      const sz = 3.0 * zoom;

      ctx.fillStyle = COLOR_GOLD;
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = Math.max(0.85, 1.0 * zoom);
      ctx.fillRect(cx - sz, cy - sz, sz * 2, sz * 2);
      ctx.strokeRect(cx - sz, cy - sz, sz * 2, sz * 2);
      break;
    }

    case 'realtime': {
      // Solid Signal Teal + Cream twin squares
      const spread = (3.6 + 0.7 * Math.sin(timeSec * 10 + seed * 10)) * zoom;
      const sz = 2.8 * zoom;
      const aX = pos.x + perpX * spread;
      const aY = pos.y + perpY * spread;
      const bX = pos.x - perpX * spread;
      const bY = pos.y - perpY * spread;

      ctx.beginPath();
      ctx.moveTo(aX, aY);
      ctx.lineTo(bX, bY);
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = Math.max(1.4, 1.8 * zoom);
      ctx.stroke();

      ctx.lineWidth = Math.max(0.85, 1.0 * zoom);
      ctx.strokeStyle = COLOR_OUTLINE;

      ctx.fillStyle = COLOR_TEAL;
      ctx.fillRect(aX - sz, aY - sz, sz * 2, sz * 2);
      ctx.strokeRect(aX - sz, aY - sz, sz * 2, sz * 2);

      ctx.fillStyle = COLOR_CREAM_TOP;
      ctx.fillRect(bX - sz, bY - sz, sz * 2, sz * 2);
      ctx.strokeRect(bX - sz, bY - sz, sz * 2, sz * 2);
      break;
    }

    case 'celebrity': {
      // Solid Signal Rose star-square (#D95574)
      const outer = 6.6 * zoom;
      const inner = 3.0 * zoom;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const ang = (i * Math.PI) / 4 + Math.PI / 8;
        const rad = i % 2 === 0 ? outer : inner;
        const px = pos.x + Math.cos(ang) * rad;
        const py = pos.y + Math.sin(ang) * rad;
        if (i === 0) {
          ctx.moveTo(px, py);
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.closePath();
      ctx.fillStyle = COLOR_ROSE;
      ctx.fill();
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = outlineW;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Tiny crisp cream center square
      const cSz = 1.6 * zoom;
      ctx.fillStyle = COLOR_CREAM_TEXT;
      ctx.fillRect(pos.x - cSz, pos.y - cSz, cSz * 2, cSz * 2);
      break;
    }

    case 'payment': {
      // Solid Cream square (#ECE2D0) with thick Safety-Gold border (#F1AA1C) + dark 1px outline
      const outer = 5.4 * zoom;
      const inner = 3.2 * zoom;

      ctx.fillStyle = COLOR_GOLD;
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = outlineW;
      ctx.fillRect(pos.x - outer, pos.y - outer, outer * 2, outer * 2);
      ctx.strokeRect(pos.x - outer, pos.y - outer, outer * 2, outer * 2);

      ctx.fillStyle = COLOR_CREAM_TEXT;
      ctx.fillRect(pos.x - inner, pos.y - inner, inner * 2, inner * 2);
      break;
    }

    case 'attack': {
      // Sharp solid Vermilion red triangle (#DC3C32) oriented forward along conduit
      const tip = 7.4 * zoom;
      const back = 4.6 * zoom;
      const wing = 5.0 * zoom;

      ctx.beginPath();
      ctx.moveTo(pos.x + dirX * tip, pos.y + dirY * tip);
      ctx.lineTo(pos.x - dirX * back + perpX * wing, pos.y - dirY * back + perpY * wing);
      ctx.lineTo(pos.x - dirX * back - perpX * wing, pos.y - dirY * back - perpY * wing);
      ctx.closePath();
      ctx.fillStyle = COLOR_RED;
      ctx.fill();
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = outlineW;
      ctx.lineJoin = 'round';
      ctx.stroke();
      break;
    }
  }
}

function getDefaultBurstLabel(kind: VisualBurst['kind']): string | null {
  switch (kind) {
    case 'split':
      return '4x CHUNK';
    case 'block':
      return 'BLOCKED';
    case 'repair':
      return 'REPAIRED';
    case 'fault':
      return 'FAULT!';
    case 'drop':
      return 'DROP';
    case 'cache_hit':
      return 'HIT';
    case 'complete':
      return null;
  }
}

export const IsoCityCanvas: React.FC<IsoCityCanvasProps> = ({
  state,
  mission,
  tool,
  selectedNodeId,
  showGhostBlueprint,
  onSelectNode,
  onPlaceNode,
  onConnectNodes,
  onDeleteNode,
  onDeleteEdge,
  onRepairNode,
  onCancelTool,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Sync latest props into ref so the 60fps rAF loop stays decoupled from React renders
  const propsRef = useRef({
    state,
    mission,
    tool,
    selectedNodeId,
    showGhostBlueprint,
    onSelectNode,
    onPlaceNode,
    onConnectNodes,
    onDeleteNode,
    onDeleteEdge,
    onRepairNode,
    onCancelTool,
  });
  propsRef.current = {
    state,
    mission,
    tool,
    selectedNodeId,
    showGhostBlueprint,
    onSelectNode,
    onPlaceNode,
    onConnectNodes,
    onDeleteNode,
    onDeleteEdge,
    onRepairNode,
    onCancelTool,
  };

  const sizeRef = useRef({ width: 960, height: 640 });
  const cameraRef = useRef<CameraTransform>({ originX: 480, originY: 220, zoom: 1 });
  const targetCameraRef = useRef<CameraTransform | null>(null);
  const hasAutoFitRef = useRef(false);

  const hoverRef = useRef<HoverState>({
    mouseX: 0,
    mouseY: 0,
    insideCanvas: false,
    tile: null,
    nodeId: null,
    edgeId: null,
    repairPillNodeId: null,
    wireHandleNodeId: null,
  });

  const dragRef = useRef<DragState>({
    active: false,
    mode: 'pan',
    button: 0,
    startX: 0,
    startY: 0,
    startOriginX: 0,
    startOriginY: 0,
    wireFromId: null,
    moved: false,
  });

  // Hit caches refreshed each frame for crisp 2.5D clicking/hovering
  const nodeHitsRef = useRef<NodeHitArea[]>([]);
  const edgeHitsRef = useRef<EdgeHitSegment[]>([]);

  // Local connect source so connect tool works seamlessly whether parent passes fromNodeId or null
  const localConnectFromRef = useRef<string | null>(
    tool.mode === 'connect' ? tool.fromNodeId : null,
  );
  const [connectPromptFromId, setConnectPromptFromId] = useState<string | null>(
    tool.mode === 'connect' ? tool.fromNodeId : null,
  );
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [cursorStyle, setCursorStyle] = useState<string>('default');

  useEffect(() => {
    if (tool.mode === 'connect') {
      localConnectFromRef.current = tool.fromNodeId;
      setConnectPromptFromId(tool.fromNodeId);
    } else {
      localConnectFromRef.current = null;
      setConnectPromptFromId(null);
    }
  }, [tool]);

  const fitCameraToMission = useCallback((instant: boolean) => {
    const { width, height } = sizeRef.current;
    if (width < 40 || height < 40) {
      return;
    }
    const { gridCols, gridRows } = propsRef.current.mission;
    const fitted = computeAutoFitCamera(gridCols, gridRows, width, height);
    if (instant) {
      cameraRef.current = fitted;
      targetCameraRef.current = null;
      setZoomPercent(Math.round(fitted.zoom * 100));
    } else {
      targetCameraRef.current = fitted;
    }
  }, []);

  // Auto-fit when switching mission or grid dimensions
  useEffect(() => {
    hasAutoFitRef.current = true;
    fitCameraToMission(true);
  }, [mission.id, mission.gridCols, mission.gridRows, fitCameraToMission]);

  // High-DPI ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return;
    }

    const applySize = (w: number, h: number) => {
      if (w < 2 || h < 2) {
        return;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const prevW = sizeRef.current.width;
      const prevH = sizeRef.current.height;
      sizeRef.current = { width: w, height: h };

      const targetPixelW = Math.round(w * dpr);
      const targetPixelH = Math.round(h * dpr);
      if (canvas.width !== targetPixelW || canvas.height !== targetPixelH) {
        canvas.width = targetPixelW;
        canvas.height = targetPixelH;
      }

      if (!hasAutoFitRef.current || prevW <= 2 || prevH <= 2) {
        hasAutoFitRef.current = true;
        fitCameraToMission(true);
      } else {
        // Keep viewport centered proportionally on resize
        cameraRef.current.originX += (w - prevW) * 0.5;
        cameraRef.current.originY += (h - prevH) * 0.5;
      }
    };

    const rect = container.getBoundingClientRect();
    applySize(rect.width, rect.height);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        applySize(entry.contentRect.width, entry.contentRect.height);
      }
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
    };
  }, [fitCameraToMission]);

  // Escape key clears canvas-local wire drag or connect anchor (App handles tool/modal priority)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (dragRef.current.active && dragRef.current.mode === 'wire') {
        dragRef.current.active = false;
        dragRef.current.wireFromId = null;
        return;
      }
      if (localConnectFromRef.current) {
        localConnectFromRef.current = null;
        setConnectPromptFromId(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Compute live hit tests from pointer screen coordinates
  const updateHoverAt = useCallback((sx: number, sy: number) => {
    const cam = cameraRef.current;
    const { mission: curMission, state: curState, tool: curTool } = propsRef.current;
    const rawTile = screenToTile(sx, sy, cam.originX, cam.originY, cam.zoom);
    const tile = isInsideGrid(rawTile.gx, rawTile.gy, curMission.gridCols, curMission.gridRows)
      ? rawTile
      : null;

    let repairPillNodeId: string | null = null;
    let wireHandleNodeId: string | null = null;
    let nodeId: string | null = null;
    let edgeId: string | null = null;

    const hits = nodeHitsRef.current;
    // Check front-to-back (highest depth first!)
    for (let i = hits.length - 1; i >= 0; i -= 1) {
      const h = hits[i];
      if (h.repairPill && pointInRect(sx, sy, h.repairPill)) {
        repairPillNodeId = h.nodeId;
        nodeId = h.nodeId;
        break;
      }
      if (h.wireHandle && Math.hypot(sx - h.wireHandle.x, sy - h.wireHandle.y) <= h.wireHandle.r + 3) {
        wireHandleNodeId = h.nodeId;
        nodeId = h.nodeId;
        break;
      }
    }

    if (!nodeId) {
      for (let i = hits.length - 1; i >= 0; i -= 1) {
        if (pointInRect(sx, sy, hits[i].box)) {
          nodeId = hits[i].nodeId;
          break;
        }
      }
    }

    // Fallback to exact tile match if pointer is on base tile corners
    if (!nodeId && tile) {
      const tileNode = curState.nodes.find((n) => n.gridX === tile.gx && n.gridY === tile.gy);
      if (tileNode) {
        nodeId = tileNode.id;
      }
    }

    // Edge hit test for delete mode (or fallback when not over a node)
    if (!nodeId && curTool.mode === 'delete') {
      let bestDist = 12;
      const segs = edgeHitsRef.current;
      for (let i = 0; i < segs.length; i += 1) {
        const seg = segs[i];
        const d = pointToSegmentDistance(sx, sy, seg.ax, seg.ay, seg.bx, seg.by);
        if (d < bestDist) {
          bestDist = d;
          edgeId = seg.edgeId;
        }
      }
    }

    hoverRef.current.mouseX = sx;
    hoverRef.current.mouseY = sy;
    hoverRef.current.tile = tile;
    hoverRef.current.nodeId = nodeId;
    hoverRef.current.edgeId = edgeId;
    hoverRef.current.repairPillNodeId = repairPillNodeId;
    hoverRef.current.wireHandleNodeId = wireHandleNodeId;

    // Update cursor cleanly
    let nextCursor = 'default';
    if (dragRef.current.active) {
      nextCursor = dragRef.current.mode === 'wire' ? 'crosshair' : 'grabbing';
    } else if (wireHandleNodeId) {
      nextCursor = 'crosshair';
    } else if (repairPillNodeId) {
      nextCursor = 'pointer';
    } else if (curTool.mode === 'place') {
      nextCursor = tile ? 'crosshair' : 'not-allowed';
    } else if (curTool.mode === 'connect') {
      nextCursor = nodeId ? 'pointer' : 'crosshair';
    } else if (curTool.mode === 'delete') {
      nextCursor = nodeId || edgeId ? 'pointer' : 'crosshair';
    } else if (nodeId) {
      nextCursor = 'pointer';
    } else {
      nextCursor = 'grab';
    }
    setCursorStyle((prev) => (prev === nextCursor ? prev : nextCursor));
  }, []);

  // Zoom anchored around an arbitrary screen coordinate
  const applyZoomAround = useCallback((factor: number, anchorX: number, anchorY: number) => {
    targetCameraRef.current = null;
    const cam = cameraRef.current;
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.zoom * factor));
    if (Math.abs(nextZoom - cam.zoom) < 0.0005) {
      return;
    }
    const worldBefore = screenToGrid(anchorX, anchorY, cam.originX, cam.originY, cam.zoom);
    const screenAfter = gridToScreen(worldBefore.gx, worldBefore.gy, 0, cam.originX, cam.originY, nextZoom);
    cam.originX += anchorX - screenAfter.x;
    cam.originY += anchorY - screenAfter.y;
    cam.zoom = nextZoom;
    setZoomPercent(Math.round(nextZoom * 100));
  }, []);

  // Non-passive wheel listener so preventDefault stops page scroll
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const delta = Math.max(-120, Math.min(120, event.deltaY));
      const factor = Math.pow(1.0014, -delta);
      applyZoomAround(factor, sx, sy);
      updateHoverAt(sx, sy);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [applyZoomAround, updateHoverAt]);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      hoverRef.current.insideCanvas = true;
      updateHoverAt(sx, sy);

      const { tool: curTool } = propsRef.current;
      const hover = hoverRef.current;

      // Quick-wire drag from selected node handle
      if (event.button === 0 && curTool.mode === 'select' && hover.wireHandleNodeId) {
        canvas.setPointerCapture(event.pointerId);
        dragRef.current = {
          active: true,
          mode: 'wire',
          button: 0,
          startX: sx,
          startY: sy,
          startOriginX: cameraRef.current.originX,
          startOriginY: cameraRef.current.originY,
          wireFromId: hover.wireHandleNodeId,
          moved: false,
        };
        setCursorStyle('crosshair');
        return;
      }

      // Pan starts on right-drag, middle-drag, or empty-canvas left-drag in select mode
      const allowLeftPan =
        event.button === 0 &&
        curTool.mode === 'select' &&
        !hover.nodeId &&
        !hover.repairPillNodeId;

      if (event.button === 1 || event.button === 2 || allowLeftPan) {
        targetCameraRef.current = null;
        canvas.setPointerCapture(event.pointerId);
        dragRef.current = {
          active: true,
          mode: 'pan',
          button: event.button,
          startX: sx,
          startY: sy,
          startOriginX: cameraRef.current.originX,
          startOriginY: cameraRef.current.originY,
          wireFromId: null,
          moved: false,
        };
        return;
      }
    },
    [updateHoverAt],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      hoverRef.current.insideCanvas = true;

      const drag = dragRef.current;
      if (drag.active) {
        const dx = sx - drag.startX;
        const dy = sy - drag.startY;
        if (Math.hypot(dx, dy) > 4) {
          drag.moved = true;
        }
        if (drag.mode === 'pan' && drag.moved) {
          cameraRef.current.originX = drag.startOriginX + dx;
          cameraRef.current.originY = drag.startOriginY + dy;
          setCursorStyle('grabbing');
        }
      }

      updateHoverAt(sx, sy);
    },
    [updateHoverAt],
  );

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      updateHoverAt(sx, sy);

      const drag = dragRef.current;
      const wasDragging = drag.active;
      const didMove = drag.moved;
      const dragMode = drag.mode;
      const wireFromId = drag.wireFromId;

      if (wasDragging) {
        drag.active = false;
        drag.moved = false;
        drag.wireFromId = null;
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
      }

      const {
        state: curState,
        tool: curTool,
        selectedNodeId: curSelectedId,
        onSelectNode: selectNode,
        onPlaceNode: placeNode,
        onConnectNodes: connectNodes,
        onDeleteNode: deleteNode,
        onDeleteEdge: deleteEdge,
        onRepairNode: repairNode,
        onCancelTool: cancelTool,
      } = propsRef.current;
      const hover = hoverRef.current;

      // Finish quick-wire drag
      if (wasDragging && dragMode === 'wire' && wireFromId) {
        if (hover.nodeId && hover.nodeId !== wireFromId) {
          connectNodes(wireFromId, hover.nodeId);
        }
        updateHoverAt(sx, sy);
        return;
      }

      // Right-click without dragging cancels active tool (place/connect/delete)
      if (event.button === 2 && !didMove) {
        if (localConnectFromRef.current) {
          localConnectFromRef.current = null;
          setConnectPromptFromId(null);
        }
        if (curTool.mode !== 'select') {
          cancelTool();
        }
        updateHoverAt(sx, sy);
        return;
      }

      // Ignore left-up after an actual pan drag or middle-click
      if (event.button !== 0 || didMove) {
        updateHoverAt(sx, sy);
        return;
      }

      // Left-click tool dispatch
      if (curTool.mode === 'place') {
        if (hover.tile) {
          const occupied = curState.nodes.some(
            (n) => n.gridX === hover.tile!.gx && n.gridY === hover.tile!.gy,
          );
          if (!occupied) {
            placeNode(curTool.kind, hover.tile.gx, hover.tile.gy);
          }
        }
        return;
      }

      if (curTool.mode === 'connect') {
        const activeFrom = localConnectFromRef.current;
        if (hover.nodeId) {
          if (!activeFrom) {
            localConnectFromRef.current = hover.nodeId;
            setConnectPromptFromId(hover.nodeId);
          } else if (activeFrom === hover.nodeId) {
            localConnectFromRef.current = null;
            setConnectPromptFromId(null);
          } else {
            connectNodes(activeFrom, hover.nodeId);
            localConnectFromRef.current = null;
            setConnectPromptFromId(null);
          }
        } else {
          localConnectFromRef.current = null;
          setConnectPromptFromId(null);
        }
        return;
      }

      if (curTool.mode === 'delete') {
        if (hover.nodeId) {
          const target = curState.nodes.find((n) => n.id === hover.nodeId);
          if (target && !target.locked) {
            deleteNode(target.id);
          }
        } else if (hover.edgeId) {
          deleteEdge(hover.edgeId);
        }
        return;
      }

      // Select mode
      if (hover.repairPillNodeId) {
        selectNode(hover.repairPillNodeId);
        repairNode(hover.repairPillNodeId);
        return;
      }

      if (hover.nodeId) {
        // Shift+click from an already selected node quickly wires them!
        if (event.shiftKey && curSelectedId && curSelectedId !== hover.nodeId) {
          connectNodes(curSelectedId, hover.nodeId);
          return;
        }

        const clicked = curState.nodes.find((n) => n.id === hover.nodeId);
        if (clicked && (clicked.status === 'down' || clicked.status === 'degraded')) {
          selectNode(clicked.id);
          repairNode(clicked.id);
          return;
        }
        if (clicked && clicked.status === 'repairing' && curSelectedId === clicked.id) {
          repairNode(clicked.id);
          return;
        }

        selectNode(hover.nodeId);
      } else {
        selectNode(null);
      }
    },
    [updateHoverAt],
  );

  const handleDoubleClick = useCallback((event: React.MouseEvent<HTMLCanvasElement>) => {
    // Single-click already triggers repair on down/degraded nodes and boosts on repairing nodes;
    // prevent browser text selection on rapid clicks without firing a duplicate repair call.
    event.preventDefault();
  }, []);

  const handlePointerLeave = useCallback(() => {
    hoverRef.current.insideCanvas = false;
    hoverRef.current.tile = null;
    hoverRef.current.nodeId = null;
    hoverRef.current.edgeId = null;
    hoverRef.current.repairPillNodeId = null;
    hoverRef.current.wireHandleNodeId = null;
  }, []);

  // Main locked-60fps Canvas 2D requestAnimationFrame render loop
  useEffect(() => {
    let rafId = 0;
    let lastTimestamp = performance.now();
    let simVisualTime = 0;

    const renderFrame = (now: number) => {
      rafId = window.requestAnimationFrame(renderFrame);

      const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return;
      }

      const { width, height } = sizeRef.current;
      if (width < 2 || height < 2) {
        return;
      }

      // Smooth camera interpolation (e.g., reset view button)
      if (targetCameraRef.current) {
        const cam = cameraRef.current;
        const tgt = targetCameraRef.current;
        const ease = 1 - Math.exp(-10 * dt);
        cam.originX += (tgt.originX - cam.originX) * ease;
        cam.originY += (tgt.originY - cam.originY) * ease;
        cam.zoom += (tgt.zoom - cam.zoom) * ease;
        if (
          Math.abs(tgt.originX - cam.originX) < 0.35 &&
          Math.abs(tgt.originY - cam.originY) < 0.35 &&
          Math.abs(tgt.zoom - cam.zoom) < 0.002
        ) {
          cameraRef.current = { ...tgt };
          targetCameraRef.current = null;
          setZoomPercent(Math.round(tgt.zoom * 100));
        }
      }

      const {
        state: curState,
        mission: curMission,
        tool: curTool,
        selectedNodeId: curSelectedId,
        showGhostBlueprint: curShowGhost,
      } = propsRef.current;
      const cam = cameraRef.current;
      const hover = hoverRef.current;
      const drag = dragRef.current;
      const wallTime = now * 0.001;
      const speedMult = curState.running ? curState.speed : 0.22;
      simVisualTime += dt * speedMult;

      const dpr = canvas.width / width;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. SOLID MATTE WARM DARK SLATE BACKDROP + SUBTLE WARM VIGNETTE (NO SCI-FI GLOW)
      ctx.fillStyle = COLOR_BG;
      ctx.fillRect(0, 0, width, height);

      const vignette = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        Math.min(width, height) * 0.24,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78,
      );
      vignette.addColorStop(0, 'rgba(22, 23, 28, 0.18)');
      vignette.addColorStop(0.7, 'rgba(15, 16, 20, 0.42)');
      vignette.addColorStop(1, COLOR_BG_VIGNETTE);
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      // 2. GROUNDED MATTE TACTICAL BOARD SLAB (SIMON STÅLENHAG × EMBARK SPERANZA TABLE)
      const cols = curMission.gridCols;
      const rows = curMission.gridRows;
      const pN = gridToScreen(-0.5, -0.5, 0, cam.originX, cam.originY, cam.zoom);
      const pE = gridToScreen(cols - 0.5, -0.5, 0, cam.originX, cam.originY, cam.zoom);
      const pS = gridToScreen(cols - 0.5, rows - 0.5, 0, cam.originX, cam.originY, cam.zoom);
      const pW = gridToScreen(-0.5, rows - 0.5, 0, cam.originX, cam.originY, cam.zoom);

      const slabPx = SLAB_THICKNESS_Z * UNIT_Z * cam.zoom;
      const boardCenter = gridToScreen((cols - 1) * 0.5, (rows - 1) * 0.5, 0, cam.originX, cam.originY, cam.zoom);

      // Soft dark ambient occlusion shadow beneath the chunky table slab
      drawMatteShadow(
        ctx,
        boardCenter.x + 8 * cam.zoom,
        boardCenter.y + slabPx + 14 * cam.zoom,
        (cols + rows) * TILE_W * 0.28 * cam.zoom,
        (cols + rows) * TILE_H * 0.28 * cam.zoom,
        0.55,
      );

      // Crisp dropped slab shadow footprint
      const dropX = 6 * cam.zoom;
      const dropY = slabPx + 12 * cam.zoom;
      ctx.beginPath();
      ctx.moveTo(pN.x + dropX, pN.y + dropY);
      ctx.lineTo(pE.x + dropX, pE.y + dropY);
      ctx.lineTo(pS.x + dropX, pS.y + dropY);
      ctx.lineTo(pW.x + dropX, pW.y + dropY);
      ctx.closePath();
      ctx.fillStyle = 'rgba(7, 8, 11, 0.58)';
      ctx.fill();

      // Solid Chunky Matte Left-Front Slab Bevel (West -> South)
      ctx.beginPath();
      ctx.moveTo(pW.x, pW.y);
      ctx.lineTo(pS.x, pS.y);
      ctx.lineTo(pS.x, pS.y + slabPx);
      ctx.lineTo(pW.x, pW.y + slabPx);
      ctx.closePath();
      ctx.fillStyle = COLOR_DECK_LEFT;
      ctx.fill();

      // Solid Chunky Matte Right-Front Slab Bevel (South -> East)
      ctx.beginPath();
      ctx.moveTo(pS.x, pS.y);
      ctx.lineTo(pE.x, pE.y);
      ctx.lineTo(pE.x, pE.y + slabPx);
      ctx.lineTo(pS.x, pS.y + slabPx);
      ctx.closePath();
      ctx.fillStyle = COLOR_DECK_RIGHT;
      ctx.fill();

      // Recessed dark machined bevel panel seam line
      const seamY = slabPx * 0.56;
      ctx.beginPath();
      ctx.moveTo(pW.x, pW.y + seamY);
      ctx.lineTo(pS.x, pS.y + seamY);
      ctx.lineTo(pE.x, pE.y + seamY);
      ctx.strokeStyle = '#0D0E12';
      ctx.lineWidth = Math.max(1.0, 1.2 * cam.zoom);
      ctx.stroke();

      // Iconic tiny painted 4-color ARC Raiders signal stripe tab inlaid on the front-left bevel edge!
      {
        const tabT0 = 0.74;
        const tabT1 = 0.91;
        const tabPadTop = slabPx * 0.16;
        const tabPadBot = slabPx * 0.84;

        const lerpWS = (t: number, yOff: number): ScreenPoint => ({
          x: pW.x + (pS.x - pW.x) * t,
          y: pW.y + (pS.y - pW.y) * t + yOff,
        });

        // Recessed dark badge housing on the bevel
        const h0 = lerpWS(tabT0 - 0.012, tabPadTop - 1.2 * cam.zoom);
        const h1 = lerpWS(tabT1 + 0.012, tabPadTop - 1.2 * cam.zoom);
        const h2 = lerpWS(tabT1 + 0.012, tabPadBot + 1.2 * cam.zoom);
        const h3 = lerpWS(tabT0 - 0.012, tabPadBot + 1.2 * cam.zoom);
        ctx.beginPath();
        ctx.moveTo(h0.x, h0.y);
        ctx.lineTo(h1.x, h1.y);
        ctx.lineTo(h2.x, h2.y);
        ctx.lineTo(h3.x, h3.y);
        ctx.closePath();
        ctx.fillStyle = '#0E1014';
        ctx.fill();

        // 4 crisp painted signal stripe bands side-by-side
        const stripeSpan = (tabT1 - tabT0) / ARC_SIGNAL_STRIPES.length;
        for (let s = 0; s < ARC_SIGNAL_STRIPES.length; s += 1) {
          const st0 = tabT0 + s * stripeSpan;
          const st1 = st0 + stripeSpan;
          const a = lerpWS(st0, tabPadTop);
          const b = lerpWS(st1, tabPadTop);
          const c = lerpWS(st1, tabPadBot);
          const d = lerpWS(st0, tabPadBot);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(c.x, c.y);
          ctx.lineTo(d.x, d.y);
          ctx.closePath();
          ctx.fillStyle = ARC_SIGNAL_STRIPES[s];
          ctx.fill();
        }
      }

      // Crisp dark outer bevel outlines & vertical corner seams
      ctx.beginPath();
      ctx.moveTo(pW.x, pW.y);
      ctx.lineTo(pW.x, pW.y + slabPx);
      ctx.lineTo(pS.x, pS.y + slabPx);
      ctx.lineTo(pE.x, pE.y + slabPx);
      ctx.lineTo(pE.x, pE.y);
      ctx.moveTo(pS.x, pS.y);
      ctx.lineTo(pS.x, pS.y + slabPx);
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = Math.max(1.0, 1.25 * cam.zoom);
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Solid Chunky Matte Industrial Concrete/Slate Top Deck (#21232A)
      ctx.beginPath();
      ctx.moveTo(pN.x, pN.y);
      ctx.lineTo(pE.x, pE.y);
      ctx.lineTo(pS.x, pS.y);
      ctx.lineTo(pW.x, pW.y);
      ctx.closePath();
      ctx.fillStyle = COLOR_DECK_TOP;
      ctx.fill();

      // Clean Subtle Solid Hairline Isometric Grid (#2A2D37)
      ctx.lineWidth = Math.max(0.8, 1.0 * cam.zoom);
      ctx.strokeStyle = COLOR_GRID_LINE;
      ctx.beginPath();
      for (let c = 0; c <= cols; c += 1) {
        const a = gridToScreen(c - 0.5, -0.5, 0, cam.originX, cam.originY, cam.zoom);
        const b = gridToScreen(c - 0.5, rows - 0.5, 0, cam.originX, cam.originY, cam.zoom);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      for (let r = 0; r <= rows; r += 1) {
        const a = gridToScreen(-0.5, r - 0.5, 0, cam.originX, cam.originY, cam.zoom);
        const b = gridToScreen(cols - 0.5, r - 0.5, 0, cam.originX, cam.originY, cam.zoom);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();

      // Crisp 1.5px Top Rim (#343844 normal; Safety Gold #F1AA1C when paused — no glow!)
      ctx.lineWidth = Math.max(1.5, (!curState.running ? 2.0 : 1.5) * cam.zoom);
      ctx.strokeStyle = !curState.running ? COLOR_GOLD : COLOR_DECK_RIM;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pN.x, pN.y);
      ctx.lineTo(pE.x, pE.y);
      ctx.lineTo(pS.x, pS.y);
      ctx.lineTo(pW.x, pW.y);
      ctx.closePath();
      ctx.stroke();

      // Simple Crisp Corner Coordinates in muted stone (#6F6B63)
      const cornerCoords: Array<{ pt: ScreenPoint; label: string; dx: number; dy: number }> = [
        { pt: pN, label: '0,0', dx: 0, dy: -11 },
        { pt: pE, label: `${cols - 1},0`, dx: 16, dy: 0 },
        { pt: pS, label: `${cols - 1},${rows - 1}`, dx: 0, dy: slabPx + 14 },
        { pt: pW, label: `0,${rows - 1}`, dx: -16, dy: 0 },
      ];
      for (let i = 0; i < cornerCoords.length; i += 1) {
        const b = cornerCoords[i];
        const pinSz = Math.max(2.2, 2.8 * cam.zoom);
        ctx.fillStyle = !curState.running ? COLOR_GOLD : '#4A4F5E';
        ctx.fillRect(b.pt.x - pinSz * 0.5, b.pt.y - pinSz * 0.5, pinSz, pinSz);

        if (cam.zoom >= 0.7) {
          ctx.font = `600 ${Math.round(9 * Math.min(1.12, cam.zoom))}px "JetBrains Mono", monospace`;
          ctx.fillStyle = !curState.running ? COLOR_GOLD : COLOR_STONE_MUTED;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(b.label, b.pt.x + b.dx, b.pt.y + b.dy);
        }
      }

      // Build node lookup map for fast edge/packet indexing
      const nodeMap = new Map<string, CityNode>();
      for (let i = 0; i < curState.nodes.length; i += 1) {
        const n = curState.nodes[i];
        nodeMap.set(n.id, n);
      }

      // 3. GHOST BLUEPRINT OVERLAY (Crisp dashed warm-cream footprint outlines — NO neon blur)
      if (curShowGhost && curMission.referenceBlueprint) {
        const bpNodes = curMission.referenceBlueprint.nodes;
        const bpEdges = curMission.referenceBlueprint.edges;
        const bpMap = new Map<string, BlueprintNodeSpec>();
        for (let i = 0; i < bpNodes.length; i += 1) {
          bpMap.set(bpNodes[i].id, bpNodes[i]);
        }

        ctx.save();
        // Blueprint dashed warm-cream connector paths on floor
        ctx.setLineDash([5 * cam.zoom, 4 * cam.zoom]);
        ctx.lineWidth = Math.max(1.1, 1.4 * cam.zoom);
        ctx.strokeStyle = hexWithAlpha(COLOR_CREAM_TEXT, 0.34);
        for (let i = 0; i < bpEdges.length; i += 1) {
          const be = bpEdges[i];
          const f = bpMap.get(be.from);
          const t = bpMap.get(be.to);
          if (!f || !t) {
            continue;
          }
          const a = gridToScreen(f.gridX, f.gridY, 0.03, cam.originX, cam.originY, cam.zoom);
          const b = gridToScreen(t.gridX, t.gridY, 0.03, cam.originX, cam.originY, cam.zoom);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }

        // Blueprint dashed warm-cream isometric footprint outlines
        for (let i = 0; i < bpNodes.length; i += 1) {
          const bn = bpNodes[i];
          const existing = curState.nodes.find(
            (n) => n.gridX === bn.gridX && n.gridY === bn.gridY,
          );
          const matched = existing?.kind === bn.kind;
          const wireHex = matched ? COLOR_GREEN : COLOR_CREAM_TEXT;
          const wireAlpha = matched ? 0.35 : 0.45;
          const hZ = Math.min(1.0, NODE_CATALOG[bn.kind].heightUnits * 0.46);

          ctx.setLineDash([4 * cam.zoom, 3 * cam.zoom]);
          drawIsoDiamond(
            ctx,
            bn.gridX,
            bn.gridY,
            0.025,
            0.42,
            cam,
            hexWithAlpha(wireHex, matched ? 0.06 : 0.05),
            hexWithAlpha(wireHex, wireAlpha),
            Math.max(1.0, 1.25 * cam.zoom),
          );

          if (!existing) {
            // Simple clean dashed warm-cream roof guide + corner uprights
            drawIsoDiamond(
              ctx,
              bn.gridX,
              bn.gridY,
              hZ,
              0.34,
              cam,
              undefined,
              hexWithAlpha(COLOR_CREAM_TEXT, 0.45),
              Math.max(0.9, 1.1 * cam.zoom),
            );
            const corners: Array<[number, number]> = [
              [-0.34, 0.34],
              [0.34, 0.34],
              [0.34, -0.34],
            ];
            ctx.strokeStyle = hexWithAlpha(COLOR_CREAM_TEXT, 0.32);
            ctx.beginPath();
            for (let c = 0; c < corners.length; c += 1) {
              const [dx, dy] = corners[c];
              const p0 = gridToScreen(bn.gridX + dx, bn.gridY + dy, 0.025, cam.originX, cam.originY, cam.zoom);
              const p1 = gridToScreen(bn.gridX + dx, bn.gridY + dy, hZ, cam.originX, cam.originY, cam.zoom);
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
            }
            ctx.stroke();

            // Crisp blueprint ghost tag
            const tagPos = gridToScreen(bn.gridX, bn.gridY, hZ + 0.16, cam.originX, cam.originY, cam.zoom);
            const ghostMeta = getNodeDisplayMeta(bn.kind, curState.cloudProvider);
            ctx.setLineDash([]);
            ctx.font = `600 ${Math.round(9.5 * Math.min(1.15, Math.max(0.85, cam.zoom)))}px "JetBrains Mono", monospace`;
            ctx.fillStyle = hexWithAlpha(COLOR_CREAM_TEXT, 0.76);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(ghostMeta.shortLabel, tagPos.x, tagPos.y);
          }
        }
        ctx.restore();
      }

      // 4. HOVERED TILE GROUND INDICATOR
      if (hover.insideCanvas && hover.tile) {
        const occupant = curState.nodes.find(
          (n) => n.gridX === hover.tile!.gx && n.gridY === hover.tile!.gy,
        );
        if (curTool.mode === 'place') {
          const valid = !occupant;
          ctx.save();
          ctx.setLineDash([4 * cam.zoom, 3 * cam.zoom]);
          drawIsoDiamond(
            ctx,
            hover.tile.gx,
            hover.tile.gy,
            0.025,
            0.46,
            cam,
            valid ? hexWithAlpha(COLOR_CREAM_TEXT, 0.1) : hexWithAlpha(COLOR_RED, 0.18),
            valid ? hexWithAlpha(COLOR_CREAM_TEXT, 0.65) : COLOR_RED,
            Math.max(1.3, 1.7 * cam.zoom),
          );
          ctx.restore();
        } else if (curTool.mode === 'select' && !occupant) {
          drawIsoDiamond(
            ctx,
            hover.tile.gx,
            hover.tile.gy,
            0.02,
            0.46,
            cam,
            'rgba(236, 226, 208, 0.04)',
            '#3C414E',
            Math.max(0.95, 1.1 * cam.zoom),
          );
        }
      }

      // 4.5. DEDICATED HARD ISOMETRIC CAST SHADOW PASS ON DECK (clipped strictly to slab top)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pN.x, pN.y);
      ctx.lineTo(pE.x, pE.y);
      ctx.lineTo(pS.x, pS.y);
      ctx.lineTo(pW.x, pW.y);
      ctx.closePath();
      ctx.clip();
      for (let i = 0; i < curState.nodes.length; i += 1) {
        const n = curState.nodes[i];
        const spec = getBuildingShadowSpec(n.kind, n.tier);
        drawIsoCastShadow(ctx, n.gridX, n.gridY, spec.hx, spec.hy, spec.h, cam);
      }
      ctx.restore();

      // 5. SIMPLE SOLID MATTE DATA CONDUITS (EDGES)
      const nextEdgeHits: EdgeHitSegment[] = [];
      for (let i = 0; i < curState.edges.length; i += 1) {
        const edge = curState.edges[i];
        const fromNode = nodeMap.get(edge.from);
        const toNode = nodeMap.get(edge.to);
        if (!fromNode || !toNode) {
          continue;
        }

        const pA = gridToScreen(fromNode.gridX, fromNode.gridY, 0.06, cam.originX, cam.originY, cam.zoom);
        const pB = gridToScreen(toNode.gridX, toNode.gridY, 0.06, cam.originX, cam.originY, cam.zoom);
        const dx = pB.x - pA.x;
        const dy = pB.y - pA.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / len;
        const uy = dy / len;

        // Trim endpoints slightly so conduits cleanly connect to building bases
        const trim = Math.min(len * 0.22, 16 * cam.zoom);
        const ax = pA.x + ux * trim;
        const ay = pA.y + uy * trim;
        const bx = pB.x - ux * trim;
        const by = pB.y - uy * trim;
        const segLen = Math.max(1, Math.hypot(bx - ax, by - ay));

        nextEdgeHits.push({ edgeId: edge.id, ax, ay, bx, by });

        const isHoveredDelete = curTool.mode === 'delete' && hover.edgeId === edge.id;
        const isConnectedToSelected =
          curSelectedId !== null && (edge.from === curSelectedId || edge.to === curSelectedId);

        // Recessed flat matte roadbed curb (#2B2F3B outer lip + #17191F flat roadbed, ~8px width)
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = isConnectedToSelected ? '#3D4250' : '#2A2E38';
        ctx.lineWidth = Math.max(6.8, 9.6 * cam.zoom);
        ctx.lineCap = 'butt';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = COLOR_ROADBED;
        ctx.lineWidth = Math.max(5.5, 8.0 * cam.zoom);
        ctx.lineCap = 'butt';
        ctx.stroke();

        if (edge.severed) {
          // Severed conduit: crisp dashed Vermilion Red (#DC3C32) hazard line
          ctx.save();
          ctx.setLineDash([6 * cam.zoom, 5 * cam.zoom]);
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.strokeStyle = COLOR_RED;
          ctx.lineWidth = Math.max(2.0, 2.6 * cam.zoom);
          ctx.stroke();
          ctx.restore();

          // Crisp solid hazard severance mark at midpoint
          const midX = (ax + bx) * 0.5;
          const midY = (ay + by) * 0.5;
          const mR = Math.max(5.5, 7 * cam.zoom);
          ctx.fillStyle = COLOR_PLAQUE_BG;
          ctx.strokeStyle = COLOR_RED;
          ctx.lineWidth = 1.4;
          ctx.fillRect(midX - mR, midY - mR, mR * 2, mR * 2);
          ctx.strokeRect(midX - mR, midY - mR, mR * 2, mR * 2);

          const xArm = mR * 0.52;
          ctx.beginPath();
          ctx.moveTo(midX - xArm, midY - xArm);
          ctx.lineTo(midX + xArm, midY + xArm);
          ctx.moveTo(midX + xArm, midY - xArm);
          ctx.lineTo(midX - xArm, midY + xArm);
          ctx.strokeStyle = COLOR_RED;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          continue;
        }

        const signalColor = isHoveredDelete
          ? COLOR_RED
          : getConduitSignalColor(edge.utilization, edge.activePackets);

        // Crisp painted 2.5px solid signal centerline
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = signalColor;
        ctx.lineWidth = Math.max(2.0, 2.5 * cam.zoom);
        ctx.lineCap = 'butt';
        ctx.stroke();

        // Simple moving warm cream chevron ticks gliding from -> to along the lane
        const spacing = Math.max(22, 30 * cam.zoom);
        const tickCount = Math.max(1, Math.floor(segLen / spacing));
        const flowRate = 0.55 + edge.utilization * 1.15;
        const phase = (simVisualTime * flowRate) % 1;
        const chevSize = Math.max(2.8, 3.6 * cam.zoom);

        ctx.strokeStyle = isHoveredDelete ? '#ECE2D0' : COLOR_CREAM_TEXT;
        ctx.lineWidth = Math.max(1.25, 1.55 * cam.zoom);
        ctx.lineCap = 'square';
        ctx.lineJoin = 'miter';

        for (let c = 0; c < tickCount; c += 1) {
          const t = (c + phase) / tickCount;
          if (t < 0.08 || t > 0.92) {
            continue;
          }
          const cx = ax + (bx - ax) * t;
          const cy = ay + (by - ay) * t;
          ctx.beginPath();
          ctx.moveTo(cx - ux * chevSize - uy * chevSize * 0.72, cy - uy * chevSize + ux * chevSize * 0.72);
          ctx.lineTo(cx + ux * chevSize * 0.45, cy + uy * chevSize * 0.45);
          ctx.lineTo(cx - ux * chevSize + uy * chevSize * 0.72, cy - uy * chevSize - ux * chevSize * 0.72);
          ctx.stroke();
        }

        // Delete-edge solid matte badge on hover
        if (isHoveredDelete) {
          const midX = (ax + bx) * 0.5;
          const midY = (ay + by) * 0.5;
          const badgeR = Math.max(7.5, 8.5 * cam.zoom);
          ctx.beginPath();
          ctx.arc(midX, midY, badgeR, 0, Math.PI * 2);
          ctx.fillStyle = COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = COLOR_RED;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.beginPath();
          const xR = 3.2 * cam.zoom;
          ctx.moveTo(midX - xR, midY - xR);
          ctx.lineTo(midX + xR, midY + xR);
          ctx.moveTo(midX + xR, midY - xR);
          ctx.lineTo(midX - xR, midY + xR);
          ctx.strokeStyle = COLOR_CREAM_TEXT;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }
      edgeHitsRef.current = nextEdgeHits;

      // 6. CONNECT MODE / QUICK-WIRE LIVE RUBBER-BAND CONDUIT (CRISP SOLID DASHED, NO GLOW)
      const liveWireFromId =
        drag.active && drag.mode === 'wire'
          ? drag.wireFromId
          : curTool.mode === 'connect'
            ? localConnectFromRef.current
            : null;

      if (liveWireFromId) {
        const srcNode = nodeMap.get(liveWireFromId);
        if (srcNode) {
          const srcPt = gridToScreen(srcNode.gridX, srcNode.gridY, 0.35, cam.originX, cam.originY, cam.zoom);
          const hoveredTarget =
            hover.nodeId && hover.nodeId !== liveWireFromId ? nodeMap.get(hover.nodeId) : undefined;
          const dstPt = hoveredTarget
            ? gridToScreen(hoveredTarget.gridX, hoveredTarget.gridY, 0.35, cam.originX, cam.originY, cam.zoom)
            : { x: hover.mouseX, y: hover.mouseY };

          const wireColor = hoveredTarget ? COLOR_GREEN : COLOR_GOLD;
          ctx.save();
          ctx.setLineDash([7 * cam.zoom, 5 * cam.zoom]);
          ctx.lineDashOffset = -wallTime * 30 * cam.zoom;
          ctx.beginPath();
          ctx.moveTo(srcPt.x, srcPt.y);
          ctx.lineTo(dstPt.x, dstPt.y);
          ctx.strokeStyle = COLOR_OUTLINE;
          ctx.lineWidth = Math.max(3.6, 4.4 * cam.zoom);
          ctx.stroke();

          ctx.strokeStyle = wireColor;
          ctx.lineWidth = Math.max(2.0, 2.5 * cam.zoom);
          ctx.stroke();
          ctx.restore();

          // Crisp solid target dot
          ctx.beginPath();
          ctx.arc(dstPt.x, dstPt.y, Math.max(3.5, 4.5 * cam.zoom), 0, Math.PI * 2);
          ctx.fillStyle = wireColor;
          ctx.fill();
          ctx.strokeStyle = COLOR_OUTLINE;
          ctx.lineWidth = 1.2;
          ctx.stroke();

          if (hoveredTarget) {
            drawIsoDiamond(
              ctx,
              hoveredTarget.gridX,
              hoveredTarget.gridY,
              0.04,
              0.52,
              cam,
              undefined,
              COLOR_GREEN,
              Math.max(1.8, 2.3 * cam.zoom),
            );
          }
        }
      }

      // 7. DEPTH-SORTED PAINTER'S PASS: BUILDINGS + TRAFFIC PACKETS + PLACE GHOST
      type DepthRenderItem =
        | { kind: 'node'; depth: number; tie: number; node: CityNode }
        | { kind: 'packet'; depth: number; tie: number; packet: TrafficPacket; from: CityNode; to: CityNode }
        | { kind: 'place_ghost'; depth: number; tie: number; tile: GridPoint; nodeKind: NodeKind; valid: boolean };

      const depthQueue: DepthRenderItem[] = [];

      for (let i = 0; i < curState.nodes.length; i += 1) {
        const n = curState.nodes[i];
        depthQueue.push({
          kind: 'node',
          depth: n.gridX + n.gridY,
          tie: n.gridX,
          node: n,
        });
      }

      for (let i = 0; i < curState.packets.length; i += 1) {
        const pkt = curState.packets[i];
        const f = nodeMap.get(pkt.fromNodeId);
        const t = nodeMap.get(pkt.toNodeId);
        if (!f || !t) {
          continue;
        }
        const p = 0.08 + Math.max(0, Math.min(1, pkt.progress)) * 0.84;
        const gx = f.gridX + (t.gridX - f.gridX) * p;
        const gy = f.gridY + (t.gridY - f.gridY) * p;
        depthQueue.push({
          kind: 'packet',
          depth: gx + gy + 0.04,
          tie: gx,
          packet: pkt,
          from: f,
          to: t,
        });
      }

      if (curTool.mode === 'place' && hover.insideCanvas && hover.tile) {
        const occupied = curState.nodes.some(
          (n) => n.gridX === hover.tile!.gx && n.gridY === hover.tile!.gy,
        );
        depthQueue.push({
          kind: 'place_ghost',
          depth: hover.tile.gx + hover.tile.gy + 0.01,
          tie: hover.tile.gx,
          tile: hover.tile,
          nodeKind: curTool.kind,
          valid: !occupied,
        });
      }

      depthQueue.sort((a, b) => {
        if (Math.abs(a.depth - b.depth) > 0.0001) {
          return a.depth - b.depth;
        }
        return a.tie - b.tie;
      });

      const nextNodeHits: NodeHitArea[] = [];
      const floatingOverlays: Array<{
        node: CityNode;
        topScreen: ScreenPoint;
        baseScreen: ScreenPoint;
        isSelected: boolean;
        isHovered: boolean;
        isConnectSource: boolean;
        repairPill?: RectBox;
      }> = [];

      for (let i = 0; i < depthQueue.length; i += 1) {
        const item = depthQueue[i];

        if (item.kind === 'packet') {
          renderPacket(ctx, item.packet, item.from, item.to, cam, wallTime);
          continue;
        }

        if (item.kind === 'place_ghost') {
          renderArchitecture(
            ctx,
            item.nodeKind,
            item.tile.gx,
            item.tile.gy,
            1,
            0.35,
            0.4,
            0.8,
            0,
            'healthy',
            0,
            cam,
            wallTime,
            true,
            item.valid ? COLOR_CREAM_TEXT : COLOR_RED,
          );
          continue;
        }

        const node = item.node;
        const catalog = NODE_CATALOG[node.kind];
        const isSelected = curSelectedId === node.id;
        const isHovered = hover.nodeId === node.id;
        const isConnectSource = liveWireFromId === node.id;
        const isDeleteHover = curTool.mode === 'delete' && isHovered;
        const isDown = node.status === 'down' || node.status === 'degraded';

        const baseScreen = gridToScreen(node.gridX, node.gridY, 0, cam.originX, cam.originY, cam.zoom);

        // Clean Matte Floor Load Warning Ring (Solid/Dashed, NO neon bloom!)
        if (!isDown && node.loadRatio > 0.95) {
          drawIsoEllipse(
            ctx,
            node.gridX,
            node.gridY,
            0.03,
            0.53,
            cam,
            COLOR_RED,
            Math.max(1.8, 2.4 * cam.zoom),
          );
          const radarP = (wallTime * 1.5) % 1;
          drawIsoEllipse(
            ctx,
            node.gridX,
            node.gridY,
            0.03,
            0.53 + radarP * 0.34,
            cam,
            hexWithAlpha(COLOR_RED, (1 - radarP) * 0.85),
            Math.max(1.2, 1.5 * cam.zoom),
          );
        } else if (!isDown && node.loadRatio > 0.75) {
          ctx.save();
          ctx.setLineDash([5 * cam.zoom, 4 * cam.zoom]);
          drawIsoEllipse(
            ctx,
            node.gridX,
            node.gridY,
            0.03,
            0.53,
            cam,
            COLOR_GOLD,
            Math.max(1.6, 2.1 * cam.zoom),
          );
          ctx.restore();
        } else if (isDown) {
          ctx.save();
          ctx.setLineDash([4 * cam.zoom, 3 * cam.zoom]);
          drawIsoDiamond(
            ctx,
            node.gridX,
            node.gridY,
            0.025,
            0.49,
            cam,
            undefined,
            COLOR_RED,
            Math.max(1.5, 1.9 * cam.zoom),
          );
          ctx.restore();
        }

        // Crisp Selection / Hover / Connect-source / Delete Floor Reticle (NO glow!)
        if (isSelected || isHovered || isConnectSource) {
          const ringColor = isDeleteHover
            ? node.locked
              ? COLOR_GOLD
              : COLOR_RED
            : isConnectSource
              ? COLOR_TEAL
              : isSelected
                ? COLOR_GOLD
                : COLOR_CREAM_TEXT;
          drawIsoDiamond(
            ctx,
            node.gridX,
            node.gridY,
            0.032,
            0.5,
            cam,
            hexWithAlpha(ringColor, isSelected ? 0.1 : 0.05),
            ringColor,
            Math.max(1.4, (isSelected || isConnectSource || isDeleteHover ? 2.1 : 1.4) * cam.zoom),
          );
        }

        const queueRatio = catalog.maxQueue > 0 ? Math.min(1, node.queueDepth / catalog.maxQueue) : 0;
        const totalCacheReqs = node.cacheHits + node.cacheMisses;
        const cacheHitRatio = totalCacheReqs > 0 ? node.cacheHits / totalCacheReqs : 0.8;

        const roofZ = renderArchitecture(
          ctx,
          node.kind,
          node.gridX,
          node.gridY,
          node.tier,
          node.loadRatio,
          queueRatio,
          cacheHitRatio,
          node.blockedCount,
          node.status,
          node.pulseIntensity,
          cam,
          wallTime,
          false,
        );

        // Downed painted yellow/red hazard X OR Active Repair solid green ring + sweep line
        if (isDown) {
          drawDownedHazardX(ctx, node.gridX, node.gridY, roofZ, cam, wallTime);
        } else if (node.status === 'repairing') {
          drawRepairOverlay(ctx, node.gridX, node.gridY, roofZ, node.repairProgress, cam, wallTime);
        }

        const topScreen = gridToScreen(node.gridX, node.gridY, roofZ, cam.originX, cam.originY, cam.zoom);

        // Compute clickable 2.5D hit box & optional quick-wire handle + repair pill box
        const hitW = TILE_W * 0.72 * cam.zoom;
        const hitTop = topScreen.y - 12 * cam.zoom;
        const hitBot = baseScreen.y + TILE_H * 0.44 * cam.zoom;
        const hitBox: RectBox = {
          x: baseScreen.x - hitW * 0.5,
          y: hitTop,
          w: hitW,
          h: Math.max(24 * cam.zoom, hitBot - hitTop),
        };

        let repairPill: RectBox | undefined;
        if (isDown) {
          const pillW = Math.max(58, 66 * Math.min(1.15, cam.zoom));
          const pillH = Math.max(20, 22 * Math.min(1.15, cam.zoom));
          repairPill = {
            x: topScreen.x - pillW * 0.5,
            y: topScreen.y - pillH - 10 * cam.zoom,
            w: pillW,
            h: pillH,
          };
        }

        let wireHandle: { x: number; y: number; r: number } | undefined;
        if (isSelected && curTool.mode === 'select' && !isDown) {
          const handlePos = gridToScreen(node.gridX + 0.52, node.gridY - 0.15, 0.42, cam.originX, cam.originY, cam.zoom);
          wireHandle = {
            x: handlePos.x,
            y: handlePos.y,
            r: Math.max(7.5, 9 * Math.min(1.2, cam.zoom)),
          };
        }

        nextNodeHits.push({
          nodeId: node.id,
          depth: node.gridX + node.gridY,
          box: hitBox,
          repairPill,
          wireHandle,
        });

        floatingOverlays.push({
          node,
          topScreen,
          baseScreen,
          isSelected,
          isHovered,
          isConnectSource,
          repairPill,
        });
      }

      nodeHitsRef.current = nextNodeHits;

      // 8. VISUAL BURSTS (Crisp expanding geometric rings + solid matte floating micro-tags)
      for (let i = 0; i < curState.bursts.length; i += 1) {
        const burst = curState.bursts[i];
        const maxAge = Math.max(0.1, burst.maxAge);
        const progress = Math.max(0, Math.min(1, burst.age / maxAge));
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const fade = Math.pow(1 - progress, 1.35);
        if (fade <= 0.02) {
          continue;
        }

        const ringRadius = 0.25 + easeOut * (burst.kind === 'fault' || burst.kind === 'repair' ? 1.05 : 0.72);
        drawIsoEllipse(
          ctx,
          burst.gridX,
          burst.gridY,
          0.12,
          ringRadius,
          cam,
          hexWithAlpha(burst.color, fade * 0.9),
          Math.max(1.2, (2.2 - progress * 1.1) * cam.zoom),
        );

        const tagText = burst.label ?? getDefaultBurstLabel(burst.kind);
        if (tagText) {
          const riseZ = 1.6 + easeOut * 1.15;
          const tagPt = gridToScreen(burst.gridX, burst.gridY, riseZ, cam.originX, cam.originY, cam.zoom);
          const fontSize = Math.max(9.5, Math.round(10.5 * Math.min(1.18, cam.zoom)));
          ctx.save();
          ctx.globalAlpha = Math.min(1, fade * 1.25);
          ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
          const textW = ctx.measureText(tagText).width;
          const pw = textW + 12;
          const ph = fontSize + 7;

          drawRoundedRectPath(ctx, tagPt.x - pw * 0.5, tagPt.y - ph * 0.5, pw, ph, 3);
          ctx.fillStyle = COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = burst.color;
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.fillStyle = burst.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tagText, tagPt.x, tagPt.y + 0.5);
          ctx.restore();
        }
      }

      // 9. SOLID MATTE BUILDING PLAQUES, QUICK-WIRE HANDLE & OPAQUE SAFETY-GOLD REPAIR BADGES
      for (let i = 0; i < floatingOverlays.length; i += 1) {
        const ov = floatingOverlays[i];
        const { node, baseScreen, isSelected, isHovered, repairPill } = ov;
        const catalog = NODE_CATALOG[node.kind];
        const meta = getNodeDisplayMeta(node.kind, curState.cloudProvider);
        const isDown = node.status === 'down' || node.status === 'degraded';

        // Crisp 100% opaque dark charcoal plaque (#14161B + #323642 1px border + #ECE2D0 JetBrains Mono text)
        const tagY = baseScreen.y + TILE_H * 0.52 * cam.zoom + 8;
        if (isHovered || isSelected) {
          const displayTitle = node.label ?? meta.serviceName;
          const loadPct = Math.round(node.loadRatio * 100);
          const statusSuffix = isDown
            ? node.status.toUpperCase()
            : node.status === 'repairing'
              ? `FIX ${Math.round(node.repairProgress * 100)}%`
              : `${loadPct}%`;
          const tierSuffix = node.tier > 1 ? ` T${node.tier}` : '';
          const fullText = `${displayTitle}${tierSuffix} · ${statusSuffix}`;

          ctx.font = '600 10px "JetBrains Mono", monospace';
          const tw = ctx.measureText(fullText).width;
          const pw = tw + 18;
          const ph = 20;
          const px = baseScreen.x - pw * 0.5;
          const py = tagY - ph * 0.5;

          drawRoundedRectPath(ctx, px, py, pw, ph, 3);
          ctx.fillStyle = COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = isDown ? COLOR_RED : isSelected ? COLOR_GOLD : COLOR_PLAQUE_BORDER;
          ctx.lineWidth = 1.25;
          ctx.stroke();

          // Crisp vertical status bar inside plaque
          ctx.fillStyle = isDown ? COLOR_RED : getLoadColor(node.loadRatio);
          ctx.fillRect(px + 5, py + 4, 3, ph - 8);

          ctx.fillStyle = COLOR_CREAM_TEXT;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(fullText, px + 12, tagY + 0.5);

          if (curTool.mode === 'delete' && isHovered && node.locked) {
            ctx.font = '700 9px "JetBrains Mono", monospace';
            ctx.fillStyle = COLOR_GOLD;
            ctx.textAlign = 'center';
            ctx.fillText('LOCKED SOURCE', baseScreen.x, tagY + 17);
          }
        } else if (cam.zoom >= 0.6) {
          const shortText = node.tier > 1 ? `${meta.shortLabel}·T${node.tier}` : meta.shortLabel;
          ctx.font = '600 9.5px "JetBrains Mono", monospace';
          const tw = ctx.measureText(shortText).width;
          const pw = tw + 14;
          const ph = 16;
          const px = baseScreen.x - pw * 0.5;
          const py = tagY - ph * 0.5;

          drawRoundedRectPath(ctx, px, py, pw, ph, 2.5);
          ctx.fillStyle = COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = isDown ? COLOR_RED : COLOR_PLAQUE_BORDER;
          ctx.lineWidth = 1;
          ctx.stroke();

          // Crisp 2.5px painted unit color swatch tab on left edge of plaque
          ctx.fillStyle = isDown ? COLOR_RED : catalog.accentColor;
          ctx.fillRect(px + 3, py + 3, 2.5, ph - 6);

          ctx.fillStyle = isDown ? '#F2A39E' : COLOR_CREAM_TEXT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(shortText, baseScreen.x + 2, tagY + 0.5);
        }

        // Crisp matte quick-wire handle on selected node (NO glow)
        const hitInfo = nextNodeHits[i];
        if (hitInfo?.wireHandle) {
          const { x: hx, y: hy, r: hr } = hitInfo.wireHandle;
          const handleHover = hover.wireHandleNodeId === node.id;
          ctx.beginPath();
          ctx.arc(hx, hy, hr, 0, Math.PI * 2);
          ctx.fillStyle = handleHover ? COLOR_TEAL : COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = handleHover ? COLOR_OUTLINE : COLOR_TEAL;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          const plus = hr * 0.46;
          ctx.beginPath();
          ctx.moveTo(hx - plus, hy);
          ctx.lineTo(hx + plus, hy);
          ctx.moveTo(hx, hy - plus);
          ctx.lineTo(hx, hy + plus);
          ctx.strokeStyle = handleHover ? COLOR_OUTLINE : COLOR_CREAM_TEXT;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        // Opaque Safety-Gold REPAIR button badge above crashed/degraded nodes (NO glow)
        if (repairPill) {
          const pillHover = hover.repairPillNodeId === node.id;
          const cx = repairPill.x + repairPill.w * 0.5;
          const cy = repairPill.y + repairPill.h * 0.5;

          // Hard drop shadow under tactile button badge
          drawRoundedRectPath(ctx, repairPill.x + 1.5, repairPill.y + 2, repairPill.w, repairPill.h, 3);
          ctx.fillStyle = COLOR_OUTLINE;
          ctx.fill();

          drawRoundedRectPath(ctx, repairPill.x, repairPill.y, repairPill.w, repairPill.h, 3);
          ctx.fillStyle = pillHover ? '#FBC348' : COLOR_GOLD;
          ctx.fill();
          ctx.strokeStyle = pillHover ? COLOR_CREAM_TEXT : COLOR_OUTLINE;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.font = '800 9.5px "JetBrains Mono", monospace';
          ctx.fillStyle = '#121317';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('REPAIR', cx, cy + 0.5);
        }
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handleZoomIn = useCallback(() => {
    const { width, height } = sizeRef.current;
    applyZoomAround(1.2, width * 0.5, height * 0.5);
  }, [applyZoomAround]);

  const handleZoomOut = useCallback(() => {
    const { width, height } = sizeRef.current;
    applyZoomAround(1 / 1.2, width * 0.5, height * 0.5);
  }, [applyZoomAround]);

  const handleResetView = useCallback(() => {
    fitCameraToMission(false);
  }, [fitCameraToMission]);

  const activeConnectName = (() => {
    if (tool.mode !== 'connect' || !connectPromptFromId) {
      return null;
    }
    const src = state.nodes.find((n) => n.id === connectPromptFromId);
    if (!src) {
      return null;
    }
    return src.label ?? getNodeDisplayMeta(src.kind, state.cloudProvider).shortLabel;
  })();

  const placeMeta =
    tool.mode === 'place' ? getNodeDisplayMeta(tool.kind, state.cloudProvider) : null;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden select-none bg-[#121317]"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onDoubleClick={handleDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
        className="block h-full w-full touch-none"
        style={{ cursor: cursorStyle }}
      />

      {/* Top-Center Contextual Status Pill (100% Solid Matte, ZERO backdrop-blur) */}
      <div className="pointer-events-none absolute top-3 left-1/2 z-20 flex max-w-[min(360px,calc(100%-34rem))] -translate-x-1/2 items-center gap-1.5">
        {!state.running && (
          <div className="flex shrink-0 items-center gap-1.5 rounded border border-[#F1AA1C] bg-[#17191F] px-2.5 py-1">
            <Pause className="h-3 w-3 shrink-0 text-[#F1AA1C]" />
            <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F1AA1C] whitespace-nowrap">
              PAUSED · BLUEPRINT
            </span>
          </div>
        )}

        {tool.mode === 'place' && placeMeta && (
          <div className="flex min-w-0 items-center gap-1.5 rounded border border-[#2D313B] bg-[#17191F] px-2.5 py-1">
            <Layers className="h-3 w-3 shrink-0 text-[#1FBAC4]" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-[#ECE2D0]">
              Place <strong className="text-[#F1AA1C]">{placeMeta.shortLabel}</strong> · Click tile · Esc cancels
            </span>
          </div>
        )}

        {tool.mode === 'connect' && (
          <div className="flex min-w-0 items-center gap-1.5 rounded border border-[#2D313B] bg-[#17191F] px-2.5 py-1">
            <Unplug className="h-3 w-3 shrink-0 text-[#4FB26B]" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-[#ECE2D0]">
              {activeConnectName
                ? `${activeConnectName} → Click target node`
                : 'Wire · Click source, then target'}
            </span>
          </div>
        )}

        {tool.mode === 'delete' && (
          <div className="flex min-w-0 items-center gap-1.5 rounded border border-[#DC3C32] bg-[#17191F] px-2.5 py-1">
            <Trash2 className="h-3 w-3 shrink-0 text-[#DC3C32]" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-[#ECE2D0]">
              Delete · Click node or conduit · Esc
            </span>
          </div>
        )}
      </div>

      {/* Minimal Floating Solid Matte Zoom / Reset Camera Controls (ZERO backdrop-blur) */}
      <div className="pointer-events-auto absolute top-3 right-3 z-20 flex items-center gap-1 rounded border border-[#2D313B] bg-[#17191F] p-1">
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className="flex h-7 w-7 items-center justify-center rounded-sm text-[#ECE2D0] transition hover:bg-[#252832] hover:text-[#F1AA1C] cursor-pointer"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <span className="min-w-[40px] text-center font-mono-tech text-[10px] font-semibold text-[#ECE2D0] tabular-nums">
          {zoomPercent}%
        </span>

        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className="flex h-7 w-7 items-center justify-center rounded-sm text-[#ECE2D0] transition hover:bg-[#252832] hover:text-[#F1AA1C] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <div className="mx-0.5 h-4 w-px bg-[#2D313B]" />

        <button
          type="button"
          onClick={handleResetView}
          aria-label="Reset camera view"
          title="Fit city to viewport"
          className="flex h-7 w-7 items-center justify-center rounded-sm text-[#ECE2D0] transition hover:bg-[#252832] hover:text-[#F1AA1C] cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export default IsoCityCanvas;
