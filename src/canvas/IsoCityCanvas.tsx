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
import { drawGlow, drawIsoFloorGlow } from './glowSprites';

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

const MIN_ZOOM = 0.42;
const MAX_ZOOM = 2.25;
const SLAB_THICKNESS_Z = 0.62;

const COLOR_CYAN = '#22D3EE';
const COLOR_AMBER = '#F59E0B';
const COLOR_CRIMSON = '#F43F5E';
const COLOR_EMERALD = '#34D399';
const COLOR_VIOLET = '#A855F7';
const COLOR_TEAL = '#2DD4BF';
const COLOR_MAGENTA = '#F472B6';
const COLOR_GOLD = '#FBBF24';
const COLOR_PAYMENT = '#FDE68A';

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
  return { r: 34, g: 211, b: 238 };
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

function hexWithAlpha(hex: string, alpha: number): string {
  const { r, g, b } = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function mixObsidian(accentHex: string, mixRatio: number, baseR: number, baseG: number, baseB: number): string {
  const acc = parseHexRgb(accentHex);
  return rgbToHex(
    baseR + (acc.r - baseR) * mixRatio,
    baseG + (acc.g - baseG) * mixRatio,
    baseB + (acc.b - baseB) * mixRatio,
  );
}

function getUtilizationColor(utilization: number): string {
  if (utilization <= 0.7) {
    return COLOR_CYAN;
  }
  if (utilization <= 0.92) {
    return lerpHex(COLOR_CYAN, COLOR_AMBER, (utilization - 0.7) / 0.22);
  }
  return lerpHex(COLOR_AMBER, COLOR_CRIMSON, Math.min(1, (utilization - 0.92) / 0.14));
}

function getLoadColor(loadRatio: number): string {
  if (loadRatio < 0.7) {
    return COLOR_CYAN;
  }
  if (loadRatio < 0.92) {
    return lerpHex(COLOR_CYAN, COLOR_AMBER, (loadRatio - 0.7) / 0.22);
  }
  return COLOR_CRIMSON;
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

interface IsoColors {
  top: string;
  left: string;
  right: string;
  rim: string;
  rimAlphaScale?: number;
  edgeLine: string;
}

function makeBuildingPalette(accentHex: string, isDownOrDegraded: boolean, isGhost: boolean): IsoColors {
  if (isGhost) {
    return {
      top: hexWithAlpha(accentHex, 0.24),
      left: hexWithAlpha(accentHex, 0.14),
      right: hexWithAlpha(accentHex, 0.09),
      rim: accentHex,
      rimAlphaScale: 0.82,
      edgeLine: hexWithAlpha(accentHex, 0.45),
    };
  }
  if (isDownOrDegraded) {
    return {
      top: '#181924',
      left: '#10121b',
      right: '#0a0b12',
      rim: COLOR_CRIMSON,
      rimAlphaScale: 0.72,
      edgeLine: 'rgba(148, 163, 184, 0.18)',
    };
  }
  return {
    top: mixObsidian(accentHex, 0.22, 18, 28, 48),
    left: mixObsidian(accentHex, 0.12, 12, 20, 36),
    right: mixObsidian(accentHex, 0.07, 8, 13, 25),
    rim: accentHex,
    rimAlphaScale: 1,
    edgeLine: hexWithAlpha(accentHex, 0.34),
  };
}

/**
 * Draws a crisp 3-face isometric rectangular prism centered at (gx, gy).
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
  colors: IsoColors,
  rimAlpha = 0.85,
): void {
  const { originX: ox, originY: oy, zoom } = cam;
  const tN = gridToScreen(gx - hx, gy - hy, z1, ox, oy, zoom);
  const tE = gridToScreen(gx + hx, gy - hy, z1, ox, oy, zoom);
  const tS = gridToScreen(gx + hx, gy + hy, z1, ox, oy, zoom);
  const tW = gridToScreen(gx - hx, gy + hy, z1, ox, oy, zoom);

  const bE = gridToScreen(gx + hx, gy - hy, z0, ox, oy, zoom);
  const bS = gridToScreen(gx + hx, gy + hy, z0, ox, oy, zoom);
  const bW = gridToScreen(gx - hx, gy + hy, z0, ox, oy, zoom);

  // Left-front face (SW)
  ctx.beginPath();
  ctx.moveTo(tW.x, tW.y);
  ctx.lineTo(tS.x, tS.y);
  ctx.lineTo(bS.x, bS.y);
  ctx.lineTo(bW.x, bW.y);
  ctx.closePath();
  ctx.fillStyle = colors.left;
  ctx.fill();

  // Right-front face (SE)
  ctx.beginPath();
  ctx.moveTo(tS.x, tS.y);
  ctx.lineTo(tE.x, tE.y);
  ctx.lineTo(bE.x, bE.y);
  ctx.lineTo(bS.x, bS.y);
  ctx.closePath();
  ctx.fillStyle = colors.right;
  ctx.fill();

  // Top glass roof
  ctx.beginPath();
  ctx.moveTo(tN.x, tN.y);
  ctx.lineTo(tE.x, tE.y);
  ctx.lineTo(tS.x, tS.y);
  ctx.lineTo(tW.x, tW.y);
  ctx.closePath();
  ctx.fillStyle = colors.top;
  ctx.fill();

  // Subtle architectural structural edges
  ctx.lineWidth = Math.max(0.75, 0.9 * zoom);
  ctx.strokeStyle = colors.edgeLine;
  ctx.beginPath();
  ctx.moveTo(tW.x, tW.y);
  ctx.lineTo(bW.x, bW.y);
  ctx.lineTo(bS.x, bS.y);
  ctx.lineTo(bE.x, bE.y);
  ctx.lineTo(tE.x, tE.y);
  ctx.moveTo(tS.x, tS.y);
  ctx.lineTo(bS.x, bS.y);
  ctx.stroke();

  // Precision 1px neon roof rim highlight
  ctx.lineWidth = Math.max(0.95, 1.15 * zoom);
  ctx.strokeStyle = hexWithAlpha(colors.rim, rimAlpha * (colors.rimAlphaScale ?? 1));
  ctx.beginPath();
  ctx.moveTo(tN.x, tN.y);
  ctx.lineTo(tE.x, tE.y);
  ctx.lineTo(tS.x, tS.y);
  ctx.lineTo(tW.x, tW.y);
  ctx.closePath();
  ctx.stroke();
}

/**
 * Draws an armored 8-sided isometric tower (used for SQL DB, Read Replicas, Shards, DNS base).
 */
function drawIsoOctagonTower(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  radius: number,
  z0: number,
  z1: number,
  cam: CameraTransform,
  colors: IsoColors,
  ringZLevels: number[],
  ringColor: string,
  ringAlpha: number,
): void {
  const { originX: ox, originY: oy, zoom } = cam;
  const topPts: ScreenPoint[] = [];
  const botPts: ScreenPoint[] = [];

  for (let k = 0; k < 8; k += 1) {
    const theta = (k * Math.PI) / 4 + Math.PI / 8;
    const vx = gx + Math.cos(theta) * radius;
    const vy = gy + Math.sin(theta) * radius;
    topPts.push(gridToScreen(vx, vy, z1, ox, oy, zoom));
    botPts.push(gridToScreen(vx, vy, z0, ox, oy, zoom));
  }

  // Front-facing facets are those where top[next].x < top[k].x
  for (let k = 0; k < 8; k += 1) {
    const next = (k + 1) % 8;
    if (topPts[next].x >= topPts[k].x) {
      continue;
    }
    const midX = (topPts[k].x + topPts[next].x) * 0.5;
    const centerS = gridToScreen(gx, gy, z1, ox, oy, zoom);
    const shade = midX < centerS.x - 1 ? colors.left : midX > centerS.x + 1 ? colors.right : colors.top;

    ctx.beginPath();
    ctx.moveTo(topPts[k].x, topPts[k].y);
    ctx.lineTo(topPts[next].x, topPts[next].y);
    ctx.lineTo(botPts[next].x, botPts[next].y);
    ctx.lineTo(botPts[k].x, botPts[k].y);
    ctx.closePath();
    ctx.fillStyle = shade;
    ctx.fill();

    ctx.lineWidth = Math.max(0.65, 0.8 * zoom);
    ctx.strokeStyle = colors.edgeLine;
    ctx.stroke();
  }

  // Glowing horizontal database platter rings across front facets
  if (ringZLevels.length > 0 && ringAlpha > 0.02) {
    ctx.lineWidth = Math.max(1.4, 2.2 * zoom);
    ctx.strokeStyle = hexWithAlpha(ringColor, ringAlpha);
    ctx.lineCap = 'round';
    for (let rIdx = 0; rIdx < ringZLevels.length; rIdx += 1) {
      const rz = ringZLevels[rIdx];
      ctx.beginPath();
      let started = false;
      for (let k = 0; k < 8; k += 1) {
        const next = (k + 1) % 8;
        if (topPts[next].x >= topPts[k].x) {
          continue;
        }
        const thA = (k * Math.PI) / 4 + Math.PI / 8;
        const thB = (next * Math.PI) / 4 + Math.PI / 8;
        const pA = gridToScreen(gx + Math.cos(thA) * (radius * 1.01), gy + Math.sin(thA) * (radius * 1.01), rz, ox, oy, zoom);
        const pB = gridToScreen(gx + Math.cos(thB) * (radius * 1.01), gy + Math.sin(thB) * (radius * 1.01), rz, ox, oy, zoom);
        if (!started) {
          ctx.moveTo(pA.x, pA.y);
          started = true;
        } else {
          ctx.lineTo(pA.x, pA.y);
        }
        ctx.lineTo(pB.x, pB.y);
      }
      ctx.stroke();
    }
  }

  // Top octagon cap
  ctx.beginPath();
  for (let k = 0; k < 8; k += 1) {
    if (k === 0) {
      ctx.moveTo(topPts[k].x, topPts[k].y);
    } else {
      ctx.lineTo(topPts[k].x, topPts[k].y);
    }
  }
  ctx.closePath();
  ctx.fillStyle = colors.top;
  ctx.fill();

  ctx.lineWidth = Math.max(0.95, 1.15 * zoom);
  ctx.strokeStyle = hexWithAlpha(colors.rim, 0.85 * (colors.rimAlphaScale ?? 1));
  ctx.stroke();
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
): void {
  const c = gridToScreen(gx, gy, gz, cam.originX, cam.originY, cam.zoom);
  const rx = radiusTiles * TILE_W * 0.5 * cam.zoom;
  const ry = radiusTiles * TILE_H * 0.5 * cam.zoom;
  if (rx <= 0.5 || ry <= 0.5) {
    return;
  }
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rx, ry, 0, startAngle, endAngle);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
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
    ctx.stroke();
  }
}

/**
 * Draws etched LED strata bars on both visible front faces of a prism from bottom to top.
 */
function drawFrontLedStrata(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  hx: number,
  hy: number,
  zBottom: number,
  zTop: number,
  bars: number,
  fillRatio: number,
  activeColor: string,
  cam: CameraTransform,
  isDown: boolean,
): void {
  const { originX: ox, originY: oy, zoom } = cam;
  const clampedFill = Math.max(0, Math.min(1, fillRatio));
  const litBars = isDown ? 0 : Math.max(clampedFill > 0.02 ? 1 : 0, Math.round(clampedFill * bars));
  const inset = 0.06;

  for (let i = 0; i < bars; i += 1) {
    const frac = (i + 0.5) / bars;
    const z = zBottom + frac * (zTop - zBottom);
    const isLit = i < litBars;

    // Color transitions up the strata (lower cool, top hot when near capacity)
    const barColor = !isLit
      ? 'rgba(148, 163, 184, 0.14)'
      : frac > 0.8 && clampedFill > 0.85
        ? COLOR_CRIMSON
        : frac > 0.65 && clampedFill > 0.72
          ? COLOR_AMBER
          : activeColor;

    // Left-front face bar (along +gx at gy + hy)
    const lA = gridToScreen(gx - hx + inset, gy + hy + 0.004, z, ox, oy, zoom);
    const lB = gridToScreen(gx + hx - inset, gy + hy + 0.004, z, ox, oy, zoom);

    // Right-front face bar (along -gy at gx + hx)
    const rA = gridToScreen(gx + hx + 0.004, gy + hy - inset, z, ox, oy, zoom);
    const rB = gridToScreen(gx + hx + 0.004, gy - hy + inset, z, ox, oy, zoom);

    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.3, 2.0 * zoom);
    ctx.strokeStyle = isLit ? hexWithAlpha(barColor, 0.92) : barColor;
    ctx.beginPath();
    ctx.moveTo(lA.x, lA.y);
    ctx.lineTo(lB.x, lB.y);
    ctx.stroke();

    ctx.strokeStyle = isLit ? hexWithAlpha(barColor, 0.62) : 'rgba(148, 163, 184, 0.09)';
    ctx.beginPath();
    ctx.moveTo(rA.x, rA.y);
    ctx.lineTo(rB.x, rB.y);
    ctx.stroke();
  }
}

/**
 * Draws procedural jagged crimson-white electric sparks crackling on a crashed/degraded node.
 */
function drawOutageSparks(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  heightZ: number,
  cam: CameraTransform,
  timeSec: number,
  seed: number,
): void {
  const { originX: ox, originY: oy, zoom } = cam;
  const top = gridToScreen(gx, gy, heightZ * 0.78, ox, oy, zoom);
  const flicker = Math.floor(timeSec * 14 + seed * 31);

  drawGlow(ctx, top.x, top.y, 26 * zoom, COLOR_CRIMSON, 0.35 + 0.2 * Math.sin(timeSec * 18 + seed * 9));

  for (let bolt = 0; bolt < 2; bolt += 1) {
    const phase = (flicker + bolt * 7) % 5;
    if (phase === 0) {
      continue;
    }
    const baseAngle = ((flicker * 1.7 + bolt * 2.9 + seed * 12) % (Math.PI * 2));
    let px = top.x + Math.cos(baseAngle) * 4 * zoom;
    let py = top.y + Math.sin(baseAngle) * 3 * zoom;

    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let seg = 1; seg <= 4; seg += 1) {
      const jitter = Math.sin(flicker * 9.3 + seg * 4.7 + bolt * 3.1) * 7 * zoom;
      const step = seg * 5.2 * zoom;
      px = top.x + Math.cos(baseAngle) * step + jitter;
      py = top.y + Math.sin(baseAngle) * step * 0.7 - seg * 2.5 * zoom + jitter * 0.4;
      ctx.lineTo(px, py);
    }
    ctx.lineWidth = Math.max(1.2, 1.8 * zoom);
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.9)';
    ctx.stroke();

    ctx.lineWidth = Math.max(0.7, 0.95 * zoom);
    ctx.strokeStyle = 'rgba(255, 241, 242, 0.95)';
    ctx.stroke();
  }
}

/**
 * Draws sweeping cyan/emerald laser repair arcs wrapping an actively repairing building.
 */
function drawRepairLasers(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  heightZ: number,
  repairProgress: number,
  cam: CameraTransform,
  timeSec: number,
): void {
  const sweepFrac = 0.5 + 0.5 * Math.sin(timeSec * 5.5);
  const scanZ = 0.15 + sweepFrac * Math.max(0.8, heightZ);
  const scanCenter = gridToScreen(gx, gy, scanZ, cam.originX, cam.originY, cam.zoom);

  drawIsoEllipse(
    ctx,
    gx,
    gy,
    scanZ,
    0.5,
    cam,
    hexWithAlpha(COLOR_CYAN, 0.85),
    Math.max(1.4, 2.0 * cam.zoom),
  );
  drawIsoEllipse(
    ctx,
    gx,
    gy,
    Math.max(0.08, scanZ - 0.12),
    0.52,
    cam,
    hexWithAlpha(COLOR_EMERALD, 0.5),
    Math.max(1.0, 1.3 * cam.zoom),
  );
  drawIsoFloorGlow(ctx, scanCenter.x, scanCenter.y, 26 * cam.zoom, 13 * cam.zoom, COLOR_EMERALD, 0.45);

  // Floor circular progress ring
  const floorC = gridToScreen(gx, gy, 0.05, cam.originX, cam.originY, cam.zoom);
  const rx = 0.56 * TILE_W * 0.5 * cam.zoom;
  const ry = 0.56 * TILE_H * 0.5 * cam.zoom;

  ctx.beginPath();
  ctx.ellipse(floorC.x, floorC.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
  ctx.lineWidth = Math.max(1.8, 2.6 * cam.zoom);
  ctx.stroke();

  const clamped = Math.max(0.05, Math.min(1, repairProgress));
  ctx.beginPath();
  ctx.ellipse(floorC.x, floorC.y, rx, ry, 0, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * clamped);
  ctx.strokeStyle = COLOR_EMERALD;
  ctx.lineWidth = Math.max(2.2, 3.0 * cam.zoom);
  ctx.stroke();
}

/**
 * Renders one of the 18 distinct 2.5D architectural silhouettes (real node or ghost preview).
 * Returns the approximate visual roof height in Z-units for hitboxes, sparks, and badges.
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
  pulseIntensity: number,
  cam: CameraTransform,
  timeSec: number,
  isGhost: boolean,
  ghostColorOverride?: string,
): number {
  const { originX: ox, originY: oy, zoom } = cam;
  const catalog = NODE_CATALOG[kind];
  const baseAccent = ghostColorOverride ?? catalog.accentColor;
  const isDown = status === 'down' || status === 'degraded';
  const tierBoost = (tier - 1) * 0.4;
  const palette = makeBuildingPalette(baseAccent, isDown, isGhost);
  const glowScale = isGhost ? 0.35 : isDown ? 0.12 : 1;
  const activeColor = isDown ? COLOR_CRIMSON : baseAccent;
  const pulseAdd = isGhost || isDown ? 0 : Math.min(0.4, pulseIntensity * 0.35);

  let topHeightZ = catalog.heightUnits + tierBoost;

  switch (kind) {
    case 'internet': {
      topHeightZ = 1.45;
      // Sleek octagonal orbital ingress pad
      drawIsoOctagonTower(ctx, gx, gy, 0.44, 0, 0.24, cam, palette, [0.12], COLOR_CYAN, 0.8 * glowScale);

      // Animated concentric chevron / orbital rings
      if (!isDown) {
        const wave1 = (timeSec * 0.7) % 1;
        const wave2 = (timeSec * 0.7 + 0.5) % 1;
        drawIsoEllipse(ctx, gx, gy, 0.28 + wave1 * 0.42, 0.22 + wave1 * 0.26, cam, hexWithAlpha(COLOR_CYAN, (1 - wave1) * 0.85 * glowScale), Math.max(1.1, 1.5 * zoom));
        drawIsoEllipse(ctx, gx, gy, 0.28 + wave2 * 0.42, 0.22 + wave2 * 0.26, cam, hexWithAlpha(COLOR_CYAN, (1 - wave2) * 0.85 * glowScale), Math.max(1.1, 1.5 * zoom));
      }

      // Hovering holographic portal crystal core
      const bob = Math.sin(timeSec * 2.8) * 0.08;
      const coreC = gridToScreen(gx, gy, 0.96 + bob, ox, oy, zoom);
      const rCore = 9.5 * zoom;
      ctx.beginPath();
      ctx.moveTo(coreC.x, coreC.y - rCore * 1.25);
      ctx.lineTo(coreC.x + rCore, coreC.y);
      ctx.lineTo(coreC.x, coreC.y + rCore * 1.1);
      ctx.lineTo(coreC.x - rCore, coreC.y);
      ctx.closePath();
      ctx.fillStyle = hexWithAlpha(COLOR_CYAN, isGhost ? 0.3 : 0.34);
      ctx.fill();
      ctx.strokeStyle = hexWithAlpha('#E0F2FE', 0.9 * glowScale);
      ctx.lineWidth = Math.max(1, 1.25 * zoom);
      ctx.stroke();

      drawGlow(ctx, coreC.x, coreC.y, 28 * zoom, COLOR_CYAN, (0.52 + pulseAdd) * glowScale);
      break;
    }

    case 'celebrity_source': {
      topHeightZ = 1.75;
      drawIsoOctagonTower(ctx, gx, gy, 0.45, 0, 0.3, cam, palette, [0.15], COLOR_MAGENTA, 0.9 * glowScale);

      // Pulsing magenta star waves
      const pulse = (timeSec * 1.05) % 1;
      drawIsoDiamond(
        ctx,
        gx,
        gy,
        0.34 + pulse * 0.32,
        0.22 + pulse * 0.3,
        cam,
        undefined,
        hexWithAlpha(COLOR_MAGENTA, (1 - pulse) * 0.9 * glowScale),
        Math.max(1.2, 1.7 * zoom),
      );

      // Floating luminous 4-point star beacon
      const bob = Math.sin(timeSec * 3.8) * 0.1;
      const starC = gridToScreen(gx, gy, 1.18 + bob, ox, oy, zoom);
      const outerR = 13 * zoom;
      const innerR = 4.6 * zoom;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const ang = (i * Math.PI) / 4 + timeSec * 0.9;
        const rad = i % 2 === 0 ? outerR : innerR;
        const px = starC.x + Math.cos(ang) * rad;
        const py = starC.y + Math.sin(ang) * rad;
        if (i === 0) {
          ctx.moveTo(px, py);
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.closePath();
      ctx.fillStyle = hexWithAlpha(COLOR_MAGENTA, isGhost ? 0.35 : 0.85);
      ctx.fill();
      ctx.strokeStyle = '#FDF2F8';
      ctx.lineWidth = Math.max(0.9, 1.15 * zoom);
      ctx.stroke();

      drawGlow(ctx, starC.x, starC.y, 34 * zoom, COLOR_MAGENTA, (0.65 + pulseAdd) * glowScale);
      break;
    }

    case 'dns': {
      topHeightZ = 2.1 + tierBoost;
      // Octagonal base
      drawIsoOctagonTower(ctx, gx, gy, 0.38, 0, 0.42, cam, palette, [0.22], activeColor, 0.85 * glowScale);
      // Floating orbital emitter ring
      drawIsoEllipse(ctx, gx, gy, 0.62, 0.28, cam, hexWithAlpha(activeColor, 0.6 * glowScale), Math.max(1, 1.3 * zoom));

      // Levitating faceted diamond spire
      const bob = Math.sin(timeSec * 2.4 + gx) * 0.09;
      const zBot = 0.86 + bob;
      const zMid = 1.45 + tierBoost * 0.6 + bob;
      const zTip = 2.08 + tierBoost + bob;

      const tip = gridToScreen(gx, gy, zTip, ox, oy, zoom);
      const bot = gridToScreen(gx, gy, zBot, ox, oy, zoom);
      const mE = gridToScreen(gx + 0.19, gy - 0.19, zMid, ox, oy, zoom);
      const mS = gridToScreen(gx + 0.19, gy + 0.19, zMid, ox, oy, zoom);
      const mW = gridToScreen(gx - 0.19, gy + 0.19, zMid, ox, oy, zoom);

      // Vertical projection beam from base
      if (!isDown) {
        const baseTop = gridToScreen(gx, gy, 0.42, ox, oy, zoom);
        ctx.beginPath();
        ctx.moveTo(baseTop.x, baseTop.y);
        ctx.lineTo(bot.x, bot.y);
        ctx.strokeStyle = hexWithAlpha(activeColor, 0.55 * glowScale);
        ctx.lineWidth = Math.max(1.2, 1.8 * zoom);
        ctx.stroke();
      }

      // Left upper & lower facets
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(mS.x, mS.y);
      ctx.lineTo(mW.x, mW.y);
      ctx.closePath();
      ctx.fillStyle = palette.top;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(bot.x, bot.y);
      ctx.lineTo(mS.x, mS.y);
      ctx.lineTo(mW.x, mW.y);
      ctx.closePath();
      ctx.fillStyle = palette.left;
      ctx.fill();

      // Right upper & lower facets
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(mE.x, mE.y);
      ctx.lineTo(mS.x, mS.y);
      ctx.closePath();
      ctx.fillStyle = palette.left;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(bot.x, bot.y);
      ctx.lineTo(mE.x, mE.y);
      ctx.lineTo(mS.x, mS.y);
      ctx.closePath();
      ctx.fillStyle = palette.right;
      ctx.fill();

      // Neon wireframe ridges
      ctx.strokeStyle = hexWithAlpha(activeColor, 0.9 * glowScale);
      ctx.lineWidth = Math.max(0.9, 1.15 * zoom);
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(mW.x, mW.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.lineTo(mE.x, mE.y);
      ctx.closePath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(mS.x, mS.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.moveTo(mW.x, mW.y);
      ctx.lineTo(mS.x, mS.y);
      ctx.lineTo(mE.x, mE.y);
      ctx.stroke();

      drawGlow(ctx, tip.x, tip.y, 24 * zoom, activeColor, (0.55 + pulseAdd) * glowScale);
      break;
    }

    case 'cdn': {
      topHeightZ = 0.72 + tierBoost * 0.5;
      // Wide sleek edge wafer prism
      drawIsoPrism(ctx, gx, gy, 0.42, 0.42, 0, 0.48 + tierBoost * 0.35, cam, palette, 0.9);
      // Inner elevated glass cap
      drawIsoPrism(ctx, gx, gy, 0.25, 0.25, 0.48 + tierBoost * 0.35, 0.64 + tierBoost * 0.45, cam, palette, 0.95);

      // Glowing emerald/cyan perimeter halo hovering around eaves
      const haloZ = 0.34 + tierBoost * 0.2;
      drawIsoDiamond(
        ctx,
        gx,
        gy,
        haloZ,
        0.49,
        cam,
        undefined,
        hexWithAlpha(isDown ? COLOR_CRIMSON : COLOR_EMERALD, (0.6 + 0.22 * Math.sin(timeSec * 3.2)) * glowScale),
        Math.max(1.2, 1.7 * zoom),
      );

      // Edge node telemetry dots on roof
      if (!isDown && !isGhost) {
        const roofZ = 0.66 + tierBoost * 0.45;
        const cTop = gridToScreen(gx, gy, roofZ, ox, oy, zoom);
        drawIsoFloorGlow(ctx, cTop.x, cTop.y, 26 * zoom, 13 * zoom, COLOR_CYAN, 0.42 + pulseAdd);
      }
      break;
    }

    case 'gateway': {
      topHeightZ = 1.65 + tierBoost * 0.65;
      const pylonZ = 1.48 + tierBoost * 0.55;
      // Base plinth plate
      drawIsoPrism(ctx, gx, gy, 0.42, 0.42, 0, 0.18, cam, palette, 0.75);

      // Twin armored pylons across the diagonal (NW-ish and SE-ish so energy barrier is wide and unmistakable!)
      drawIsoPrism(ctx, gx - 0.24, gy - 0.22, 0.13, 0.13, 0.18, pylonZ, cam, palette, 0.9);
      drawIsoPrism(ctx, gx + 0.24, gy + 0.22, 0.13, 0.13, 0.18, pylonZ, cam, palette, 0.9);

      // Translucent shimmering energy barrier field between the two pylons
      if (!isDown) {
        const bL1 = gridToScreen(gx - 0.16, gy - 0.14, 0.24, ox, oy, zoom);
        const bR1 = gridToScreen(gx + 0.16, gy + 0.14, 0.24, ox, oy, zoom);
        const bR2 = gridToScreen(gx + 0.16, gy + 0.14, pylonZ - 0.14, ox, oy, zoom);
        const bL2 = gridToScreen(gx - 0.16, gy - 0.14, pylonZ - 0.14, ox, oy, zoom);

        const shieldColor = blockedCount > 0 && Math.sin(timeSec * 9) > 0.3 ? COLOR_CYAN : '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(bL1.x, bL1.y);
        ctx.lineTo(bR1.x, bR1.y);
        ctx.lineTo(bR2.x, bR2.y);
        ctx.lineTo(bL2.x, bL2.y);
        ctx.closePath();
        ctx.fillStyle = hexWithAlpha(shieldColor, (0.22 + 0.1 * Math.sin(timeSec * 5)) * glowScale);
        ctx.fill();

        // Horizontal laser barrier bars
        for (let b = 0; b < 3; b += 1) {
          const bz = 0.45 + b * ((pylonZ - 0.65) / 2);
          const pA = gridToScreen(gx - 0.16, gy - 0.14, bz, ox, oy, zoom);
          const pB = gridToScreen(gx + 0.16, gy + 0.14, bz, ox, oy, zoom);
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.lineTo(pB.x, pB.y);
          ctx.strokeStyle = hexWithAlpha('#7DD3FC', 0.85 * glowScale);
          ctx.lineWidth = Math.max(1.1, 1.5 * zoom);
          ctx.stroke();
        }
      }

      // Arch bridge crowning the twin pylons
      drawIsoPrism(ctx, gx, gy, 0.38, 0.14, pylonZ - 0.14, pylonZ + 0.12, cam, palette, 0.95);
      const archCenter = gridToScreen(gx, gy, pylonZ + 0.08, ox, oy, zoom);
      drawGlow(ctx, archCenter.x, archCenter.y, 24 * zoom, activeColor, (0.45 + pulseAdd) * glowScale);
      break;
    }

    case 'load_balancer': {
      topHeightZ = 0.86 + tierBoost * 0.4;
      const bodyZ = 0.64 + tierBoost * 0.35;
      drawIsoPrism(ctx, gx, gy, 0.4, 0.4, 0, bodyZ, cam, palette, 0.92);

      // Animated splitting laser lanes etched across roof (1 ingress -> 3 fanned outlets)
      const zRoof = bodyZ + 0.03;
      const inlet = gridToScreen(gx - 0.32, gy, zRoof, ox, oy, zoom);
      const hub = gridToScreen(gx - 0.04, gy, zRoof, ox, oy, zoom);
      const outA = gridToScreen(gx + 0.32, gy - 0.25, zRoof, ox, oy, zoom);
      const outB = gridToScreen(gx + 0.32, gy, zRoof, ox, oy, zoom);
      const outC = gridToScreen(gx + 0.32, gy + 0.25, zRoof, ox, oy, zoom);

      if (!isDown) {
        const laneColor = getLoadColor(loadRatio);
        ctx.lineWidth = Math.max(1.3, 1.9 * zoom);
        ctx.lineCap = 'round';
        ctx.strokeStyle = hexWithAlpha(laneColor, 0.88 * glowScale);
        ctx.beginPath();
        ctx.moveTo(inlet.x, inlet.y);
        ctx.lineTo(hub.x, hub.y);
        ctx.lineTo(outA.x, outA.y);
        ctx.moveTo(hub.x, hub.y);
        ctx.lineTo(outB.x, outB.y);
        ctx.moveTo(hub.x, hub.y);
        ctx.lineTo(outC.x, outC.y);
        ctx.stroke();

        // Moving photon pulses along splitting lanes
        const p = (timeSec * 1.9) % 1;
        const targets = [outA, outB, outC];
        for (let i = 0; i < targets.length; i += 1) {
          const tp = (p + i * 0.33) % 1;
          const sx = hub.x + (targets[i].x - hub.x) * tp;
          const sy = hub.y + (targets[i].y - hub.y) * tp;
          drawGlow(ctx, sx, sy, 8 * zoom, laneColor, 0.75 * glowScale);
        }
        drawGlow(ctx, hub.x, hub.y, 16 * zoom, COLOR_CYAN, (0.55 + pulseAdd) * glowScale);
      }
      break;
    }

    case 'app_server': {
      const h = 1.65 + (tier - 1) * 0.58;
      topHeightZ = h + 0.2;
      // Sleek tall server blade monolith (stacks noticeably taller at Tier 2 / Tier 3!)
      drawIsoPrism(ctx, gx, gy, 0.33, 0.33, 0, h, cam, palette, 0.9);

      // Horizontal stacked LED strata lighting bottom-to-top with loadRatio
      const strataCount = 5 + (tier - 1) * 2;
      drawFrontLedStrata(
        ctx,
        gx,
        gy,
        0.33,
        0.33,
        0.18,
        h - 0.16,
        strataCount,
        Math.min(1, loadRatio),
        isDown ? COLOR_CRIMSON : activeColor,
        cam,
        isDown,
      );

      // Tier accent crown collars on Tier 2 / 3
      if (tier >= 2) {
        drawIsoDiamond(ctx, gx, gy, h * 0.52, 0.36, cam, undefined, hexWithAlpha(activeColor, 0.72 * glowScale), Math.max(1, 1.3 * zoom));
      }
      if (tier >= 3) {
        drawIsoDiamond(ctx, gx, gy, h * 0.78, 0.36, cam, undefined, hexWithAlpha('#C7D2FE', 0.85 * glowScale), Math.max(1.1, 1.4 * zoom));
      }

      // Roof blade cap + top beacon glow
      drawIsoPrism(ctx, gx, gy, 0.2, 0.2, h, h + 0.16, cam, palette, 0.95);
      const topC = gridToScreen(gx, gy, h + 0.16, ox, oy, zoom);
      drawGlow(ctx, topC.x, topC.y, 22 * zoom, getLoadColor(loadRatio), (0.45 + pulseAdd) * glowScale);
      break;
    }

    case 'ws_gateway': {
      const baseH = 0.92 + tierBoost * 0.45;
      const mastTop = baseH + 1.15;
      topHeightZ = mastTop + 0.15;

      drawIsoPrism(ctx, gx, gy, 0.35, 0.35, 0, baseH, cam, palette, 0.9);
      drawFrontLedStrata(ctx, gx, gy, 0.35, 0.35, 0.18, baseH - 0.14, 3, Math.min(1, loadRatio), COLOR_TEAL, cam, isDown);

      // Twin slender glowing antennas
      const antCoords: Array<[number, number]> = [
        [gx - 0.14, gy - 0.1],
        [gx + 0.14, gy + 0.1],
      ];
      for (let i = 0; i < antCoords.length; i += 1) {
        const [ax, ay] = antCoords[i];
        const aBot = gridToScreen(ax, ay, baseH, ox, oy, zoom);
        const aTop = gridToScreen(ax, ay, mastTop - i * 0.18, ox, oy, zoom);
        ctx.beginPath();
        ctx.moveTo(aBot.x, aBot.y);
        ctx.lineTo(aTop.x, aTop.y);
        ctx.strokeStyle = hexWithAlpha(COLOR_TEAL, 0.95 * glowScale);
        ctx.lineWidth = Math.max(1.4, 2.1 * zoom);
        ctx.stroke();

        if (!isDown) {
          drawGlow(ctx, aTop.x, aTop.y, 14 * zoom, COLOR_TEAL, (0.65 + pulseAdd) * glowScale);
          // Oscillating teal signal rings
          const ringP = (timeSec * 1.15 + i * 0.5) % 1;
          drawIsoEllipse(
            ctx,
            ax,
            ay,
            mastTop - i * 0.18 - 0.08,
            0.09 + ringP * 0.36,
            cam,
            hexWithAlpha(COLOR_TEAL, (1 - ringP) * 0.82 * glowScale),
            Math.max(0.95, 1.3 * zoom),
          );
        }
      }
      break;
    }

    case 'chunker': {
      const bayH = 0.88 + tierBoost * 0.4;
      topHeightZ = bayH + 0.35;
      // Signature twin-bay slicer prism separated cleanly by a central laser channel
      drawIsoPrism(ctx, gx, gy, 0.43, 0.43, 0, 0.16, cam, palette, 0.8);
      drawIsoPrism(ctx, gx - 0.21, gy, 0.17, 0.39, 0.16, bayH, cam, palette, 0.9);
      drawIsoPrism(ctx, gx + 0.21, gy, 0.17, 0.39, 0.16, bayH, cam, palette, 0.9);

      // Overhead slicer gantry rails
      const gantryZ = bayH + 0.14;
      const gStart = gridToScreen(gx - 0.2, gy - 0.32, gantryZ, ox, oy, zoom);
      const gEnd = gridToScreen(gx + 0.2, gy - 0.32, gantryZ, ox, oy, zoom);
      ctx.beginPath();
      ctx.moveTo(gStart.x, gStart.y);
      ctx.lineTo(gEnd.x, gEnd.y);
      ctx.strokeStyle = hexWithAlpha(COLOR_GOLD, 0.75 * glowScale);
      ctx.lineWidth = Math.max(1.2, 1.8 * zoom);
      ctx.stroke();

      // Bright animated golden laser slicing seam oscillating along the twin-bay center channel!
      if (!isDown) {
        const seamStart = gridToScreen(gx, gy - 0.38, bayH + 0.04, ox, oy, zoom);
        const seamEnd = gridToScreen(gx, gy + 0.38, bayH + 0.04, ox, oy, zoom);
        const laserSweep = 0.5 + 0.46 * Math.sin(timeSec * 5.2);
        const emitter = {
          x: seamStart.x + (seamEnd.x - seamStart.x) * laserSweep,
          y: seamStart.y + (seamEnd.y - seamStart.y) * laserSweep,
        };

        // Golden slicing beam groove
        ctx.beginPath();
        ctx.moveTo(seamStart.x, seamStart.y);
        ctx.lineTo(seamEnd.x, seamEnd.y);
        ctx.strokeStyle = hexWithAlpha(COLOR_GOLD, 0.95 * glowScale);
        ctx.lineWidth = Math.max(2.0, 3.0 * zoom);
        ctx.stroke();

        // White-hot laser filament core
        ctx.beginPath();
        ctx.moveTo(seamStart.x, seamStart.y);
        ctx.lineTo(seamEnd.x, seamEnd.y);
        ctx.strokeStyle = hexWithAlpha('#FEF9C3', 0.95 * glowScale);
        ctx.lineWidth = Math.max(0.9, 1.2 * zoom);
        ctx.stroke();

        // Moving cutter head spark glow
        drawGlow(ctx, emitter.x, emitter.y, 24 * zoom, COLOR_GOLD, (0.78 + pulseAdd) * glowScale);
      }
      break;
    }

    case 'transcoder': {
      const h1 = 0.55;
      const h2 = 1.05 + tierBoost * 0.35;
      const h3 = 1.5 + tierBoost * 0.65;
      topHeightZ = h3 + 0.2;

      // Multi-tier stepped dark factory core
      drawIsoPrism(ctx, gx, gy, 0.42, 0.42, 0, h1, cam, palette, 0.85);
      drawIsoPrism(ctx, gx, gy, 0.32, 0.32, h1, h2, cam, palette, 0.9);
      drawIsoPrism(ctx, gx, gy, 0.21, 0.21, h2, h3, cam, palette, 0.95);

      // Animated rotating neon violet processing bands around tiers
      if (!isDown) {
        const bandTiers: Array<{ z: number; r: number; dir: number }> = [
          { z: h1 * 0.65, r: 0.46, dir: 1 },
          { z: h1 + (h2 - h1) * 0.55, r: 0.36, dir: -1.4 },
          { z: h2 + (h3 - h2) * 0.55, r: 0.25, dir: 2.0 },
        ];
        for (let i = 0; i < bandTiers.length; i += 1) {
          const b = bandTiers[i];
          const a0 = timeSec * 1.8 * b.dir + i * 1.4;
          drawIsoEllipse(
            ctx,
            gx,
            gy,
            b.z,
            b.r,
            cam,
            hexWithAlpha('#C084FC', 0.9 * glowScale),
            Math.max(1.5, 2.2 * zoom),
            a0,
            a0 + Math.PI * 1.15,
          );
        }
        const topC = gridToScreen(gx, gy, h3 + 0.05, ox, oy, zoom);
        drawGlow(ctx, topC.x, topC.y, 24 * zoom, '#C084FC', (0.55 + pulseAdd) * glowScale);
      }
      break;
    }

    case 'fanout_worker': {
      const hubH = 1.02 + tierBoost * 0.5;
      topHeightZ = hubH + 0.25;
      drawIsoOctagonTower(ctx, gx, gy, 0.41, 0, hubH, cam, palette, [hubH * 0.35, hubH * 0.7], COLOR_MAGENTA, 0.8 * glowScale);

      // Radiant geometric magenta fan-out vectors etched onto top deck
      const zTop = hubH + 0.03;
      const hubC = gridToScreen(gx, gy, zTop, ox, oy, zoom);
      if (!isDown) {
        const rays = 6;
        const pulseP = (timeSec * 1.7) % 1;
        for (let i = 0; i < rays; i += 1) {
          const ang = (i * Math.PI * 2) / rays + Math.PI / 6;
          const endPt = gridToScreen(gx + Math.cos(ang) * 0.36, gy + Math.sin(ang) * 0.36, zTop, ox, oy, zoom);
          ctx.beginPath();
          ctx.moveTo(hubC.x, hubC.y);
          ctx.lineTo(endPt.x, endPt.y);
          ctx.strokeStyle = hexWithAlpha(COLOR_MAGENTA, 0.85 * glowScale);
          ctx.lineWidth = Math.max(1.1, 1.5 * zoom);
          ctx.stroke();

          const dotX = hubC.x + (endPt.x - hubC.x) * pulseP;
          const dotY = hubC.y + (endPt.y - hubC.y) * pulseP;
          ctx.beginPath();
          ctx.arc(dotX, dotY, Math.max(1.5, 2.2 * zoom), 0, Math.PI * 2);
          ctx.fillStyle = '#FDF2F8';
          ctx.fill();
        }
        drawGlow(ctx, hubC.x, hubC.y, 24 * zoom, COLOR_MAGENTA, (0.62 + pulseAdd) * glowScale);
      }
      break;
    }

    case 'queue': {
      const bayH = 0.62 + tierBoost * 0.25;
      topHeightZ = bayH + 0.25;
      // Elongated horizontal buffer bay along X axis
      drawIsoPrism(ctx, gx, gy, 0.45, 0.3, 0, 0.2, cam, palette, 0.85);
      // Side containment walls (back wall + front low rail)
      drawIsoPrism(ctx, gx, gy - 0.24, 0.45, 0.06, 0.2, bayH, cam, palette, 0.9);
      drawIsoPrism(ctx, gx, gy + 0.24, 0.45, 0.05, 0.2, bayH * 0.62, cam, palette, 0.75);

      // Tiny stacked violet request blocks filling proportionally to queueDepth!
      const maxSlots = 6;
      const effectiveFill = isGhost ? 0.5 : Math.max(queueRatio, loadRatio * 0.55);
      const visibleBlocks = isDown ? 0 : Math.min(maxSlots, Math.max(effectiveFill > 0.03 ? 1 : 0, Math.ceil(effectiveFill * maxSlots)));
      const blockColor = effectiveFill > 0.85 ? COLOR_CRIMSON : effectiveFill > 0.65 ? COLOR_AMBER : COLOR_VIOLET;
      const blockPalette = makeBuildingPalette(blockColor, false, isGhost);

      for (let i = 0; i < visibleBlocks; i += 1) {
        const bx = gx - 0.34 + i * 0.132;
        const blockH = 0.24 + 0.08 * Math.sin(timeSec * 4 + i * 0.9);
        drawIsoPrism(ctx, bx, gy, 0.048, 0.14, 0.21, 0.21 + blockH, cam, blockPalette, 0.95);
      }

      if (!isDown && visibleBlocks > 0) {
        const qC = gridToScreen(gx, gy, bayH * 0.85, ox, oy, zoom);
        drawGlow(ctx, qC.x, qC.y, 24 * zoom, blockColor, (0.38 + pulseAdd) * glowScale);
      }
      break;
    }

    case 'cache': {
      const slabH = 0.74 + tierBoost * 0.4;
      topHeightZ = slabH + 0.3;
      // Wide translucent emerald crystal slab
      const crystalPalette: IsoColors = isDown || isGhost
        ? palette
        : {
            top: 'rgba(16, 185, 129, 0.32)',
            left: 'rgba(6, 95, 70, 0.62)',
            right: 'rgba(4, 47, 46, 0.78)',
            rim: COLOR_EMERALD,
            edgeLine: 'rgba(52, 211, 153, 0.45)',
          };
      drawIsoPrism(ctx, gx, gy, 0.41, 0.41, 0, slabH, cam, crystalPalette, 0.95);
      // Inner crystalline core cube
      drawIsoPrism(ctx, gx, gy, 0.2, 0.2, 0.14, slabH - 0.1, cam, makeBuildingPalette(COLOR_EMERALD, isDown, isGhost), 0.9);

      // Spinning orbital hit-rate arc on roof!
      if (!isDown) {
        const arcZ = slabH + 0.09;
        const hitSpan = Math.max(0.28, Math.min(0.95, cacheHitRatio > 0 ? cacheHitRatio : 0.78));
        const rot = timeSec * 1.9;
        // Background track ring
        drawIsoEllipse(ctx, gx, gy, arcZ, 0.34, cam, 'rgba(52, 211, 153, 0.22)', Math.max(1.2, 1.8 * zoom));
        // Active spinning hit-rate arc
        drawIsoEllipse(
          ctx,
          gx,
          gy,
          arcZ,
          0.34,
          cam,
          hexWithAlpha('#6EE7B7', 0.95 * glowScale),
          Math.max(1.8, 2.6 * zoom),
          rot,
          rot + Math.PI * 2 * hitSpan,
        );
        const topC = gridToScreen(gx, gy, arcZ, ox, oy, zoom);
        drawGlow(ctx, topC.x, topC.y, 26 * zoom, COLOR_EMERALD, (0.48 + pulseAdd) * glowScale);
      }
      break;
    }

    case 'sql_db': {
      const vaultH = 1.62 + tierBoost * 0.55;
      topHeightZ = vaultH + 0.22;
      // Heavy armored octagonal vault tower with stacked glowing blue database platter rings
      const rings = [vaultH * 0.24, vaultH * 0.5, vaultH * 0.76];
      drawIsoOctagonTower(ctx, gx, gy, 0.4, 0, vaultH, cam, palette, rings, isDown ? COLOR_CRIMSON : '#60A5FA', 0.92 * glowScale);
      // Heavy armored top cap disk
      drawIsoOctagonTower(ctx, gx, gy, 0.28, vaultH, vaultH + 0.16, cam, palette, [], '#93C5FD', 0);

      if (!isDown) {
        const capC = gridToScreen(gx, gy, vaultH + 0.16, ox, oy, zoom);
        drawGlow(ctx, capC.x, capC.y, 26 * zoom, '#60A5FA', (0.5 + pulseAdd) * glowScale);
      }
      break;
    }

    case 'read_replica': {
      const vaultH = 1.32 + tierBoost * 0.48;
      topHeightZ = vaultH + 0.25;
      // Sleeker cyan-tinted octagonal replica vault tower
      const rings = [vaultH * 0.28, vaultH * 0.62];
      drawIsoOctagonTower(ctx, gx, gy, 0.35, 0, vaultH, cam, palette, rings, isDown ? COLOR_CRIMSON : COLOR_CYAN, 0.9 * glowScale);

      // Rotating replication sync ring on roof
      if (!isDown) {
        const rot = -timeSec * 2.1;
        drawIsoEllipse(ctx, gx, gy, vaultH + 0.08, 0.26, cam, hexWithAlpha('#38BDF8', 0.9 * glowScale), Math.max(1.5, 2.0 * zoom), rot, rot + Math.PI * 1.2);
        const capC = gridToScreen(gx, gy, vaultH + 0.1, ox, oy, zoom);
        drawGlow(ctx, capC.x, capC.y, 22 * zoom, '#38BDF8', (0.45 + pulseAdd) * glowScale);
      }
      break;
    }

    case 'sharded_db': {
      const shardH = 1.38 + tierBoost * 0.5;
      topHeightZ = shardH + 0.22;
      // Pad base with fiber-optic cross bus
      drawIsoPrism(ctx, gx, gy, 0.44, 0.44, 0, 0.16, cam, palette, 0.85);
      if (!isDown) {
        const pA = gridToScreen(gx - 0.22, gy - 0.22, 0.18, ox, oy, zoom);
        const pB = gridToScreen(gx + 0.22, gy + 0.22, 0.18, ox, oy, zoom);
        const pC = gridToScreen(gx + 0.22, gy - 0.22, 0.18, ox, oy, zoom);
        const pD = gridToScreen(gx - 0.22, gy + 0.22, 0.18, ox, oy, zoom);
        ctx.strokeStyle = hexWithAlpha('#60A5FA', 0.7 * glowScale);
        ctx.lineWidth = Math.max(1, 1.4 * zoom);
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.moveTo(pC.x, pC.y);
        ctx.lineTo(pD.x, pD.y);
        ctx.stroke();
      }

      // Cluster of 4 synchronized mini-vault pillars painted back-to-front!
      const offsets: Array<[number, number, number]> = [
        [-0.21, -0.21, 0],
        [0.21, -0.21, 1],
        [-0.21, 0.21, 2],
        [0.21, 0.21, 3],
      ];
      for (let i = 0; i < offsets.length; i += 1) {
        const [dx, dy, idx] = offsets[i];
        const pulseZ = 0.06 * Math.sin(timeSec * 3.2 + idx * 1.3);
        const ph = shardH + pulseZ;
        drawIsoOctagonTower(
          ctx,
          gx + dx,
          gy + dy,
          0.16,
          0.16,
          ph,
          cam,
          palette,
          [0.45, ph * 0.72],
          isDown ? COLOR_CRIMSON : '#3B82F6',
          0.92 * glowScale,
        );
      }

      if (!isDown) {
        const topC = gridToScreen(gx, gy, shardH + 0.1, ox, oy, zoom);
        drawGlow(ctx, topC.x, topC.y, 28 * zoom, '#3B82F6', (0.48 + pulseAdd) * glowScale);
      }
      break;
    }

    case 'object_storage': {
      const layers = 4 + (tier - 1);
      const layerStep = 0.3;
      topHeightZ = layers * layerStep + 0.2;
      // Sleek cantilevered flat-stack archive monolith with golden trim seams
      for (let i = 0; i < layers; i += 1) {
        const z0 = i * layerStep;
        const z1 = z0 + 0.22;
        const inset = i % 2 === 0 ? 0.4 : 0.37;
        drawIsoPrism(ctx, gx, gy, inset, inset, z0, z1, cam, palette, 0.9);
        if (i < layers - 1 && !isDown) {
          drawIsoDiamond(ctx, gx, gy, z1 + 0.03, 0.34, cam, undefined, hexWithAlpha(COLOR_GOLD, 0.72 * glowScale), Math.max(1.1, 1.5 * zoom));
        }
      }
      if (!isDown) {
        const topC = gridToScreen(gx, gy, layers * layerStep, ox, oy, zoom);
        drawGlow(ctx, topC.x, topC.y, 24 * zoom, COLOR_GOLD, (0.44 + pulseAdd) * glowScale);
      }
      break;
    }

    case 'monitor': {
      const spireH = 1.48 + tierBoost * 0.4;
      topHeightZ = spireH + 0.55;
      // Base + slender sensor tower
      drawIsoOctagonTower(ctx, gx, gy, 0.36, 0, 0.42, cam, palette, [0.22], COLOR_EMERALD, 0.85 * glowScale);
      drawIsoPrism(ctx, gx, gy, 0.16, 0.16, 0.42, spireH, cam, palette, 0.92);

      // Holographic emerald radar emitter dish + sweeping beam
      const dishC = gridToScreen(gx, gy, spireH + 0.18, ox, oy, zoom);
      if (!isDown) {
        // Wide translucent floor healing sweep ring
        const sweepP = (timeSec * 0.55) % 1;
        drawIsoEllipse(
          ctx,
          gx,
          gy,
          0.07,
          0.5 + sweepP * 1.9,
          cam,
          hexWithAlpha(COLOR_EMERALD, (1 - sweepP) * 0.45 * glowScale),
          Math.max(1.2, 1.8 * zoom),
        );

        // Rotating radar wedge on elevated holographic plane
        const sweepAng = timeSec * 2.2;
        const wedgeRx = 0.55 * TILE_W * 0.5 * zoom;
        const wedgeRy = 0.55 * TILE_H * 0.5 * zoom;
        ctx.beginPath();
        ctx.moveTo(dishC.x, dishC.y);
        ctx.ellipse(dishC.x, dishC.y, wedgeRx, wedgeRy, 0, sweepAng, sweepAng + 0.85);
        ctx.closePath();
        ctx.fillStyle = hexWithAlpha(COLOR_EMERALD, 0.24 * glowScale);
        ctx.fill();

        drawIsoEllipse(ctx, gx, gy, spireH + 0.18, 0.55, cam, hexWithAlpha(COLOR_EMERALD, 0.65 * glowScale), Math.max(1, 1.35 * zoom));
        drawGlow(ctx, dishC.x, dishC.y, 24 * zoom, COLOR_EMERALD, (0.62 + pulseAdd) * glowScale);
      }
      break;
    }
  }

  return topHeightZ;
}

/**
 * Draws a single traffic packet entity along its conduit with directional alignment.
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

  switch (packet.kind) {
    case 'read': {
      const sz = 4.2 * zoom;
      drawGlow(ctx, pos.x, pos.y, 12 * zoom, COLOR_CYAN, 0.65);
      ctx.fillStyle = COLOR_CYAN;
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = Math.max(0.8, 1.0 * zoom);
      ctx.fillRect(pos.x - sz, pos.y - sz, sz * 2, sz * 2);
      ctx.strokeRect(pos.x - sz, pos.y - sz, sz * 2, sz * 2);
      ctx.fillStyle = '#ECFEFF';
      ctx.fillRect(pos.x - sz * 0.42, pos.y - sz * 0.42, sz * 0.84, sz * 0.84);
      break;
    }

    case 'write': {
      const sz = 4.4 * zoom;
      drawGlow(ctx, pos.x, pos.y, 12 * zoom, COLOR_VIOLET, 0.68);
      ctx.fillStyle = COLOR_VIOLET;
      ctx.strokeStyle = '#EDE9FE';
      ctx.lineWidth = Math.max(0.8, 1.0 * zoom);
      ctx.fillRect(pos.x - sz, pos.y - sz, sz * 2, sz * 2);
      ctx.strokeRect(pos.x - sz, pos.y - sz, sz * 2, sz * 2);
      ctx.fillStyle = '#F5F3FF';
      ctx.fillRect(pos.x - sz * 0.4, pos.y - sz * 0.4, sz * 0.8, sz * 0.8);
      break;
    }

    case 'static': {
      const r = 5.4 * zoom;
      drawGlow(ctx, pos.x, pos.y, 12 * zoom, COLOR_EMERALD, 0.65);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y - r);
      ctx.lineTo(pos.x + r, pos.y);
      ctx.lineTo(pos.x, pos.y + r);
      ctx.lineTo(pos.x - r, pos.y);
      ctx.closePath();
      ctx.fillStyle = COLOR_EMERALD;
      ctx.fill();
      ctx.strokeStyle = '#D1FAE5';
      ctx.lineWidth = Math.max(0.85, 1.05 * zoom);
      ctx.stroke();
      break;
    }

    case 'freight_truck': {
      // Unmistakable Heavy Articulated Amber Freight Truck:
      // Forward tractor cab + 3 to 4 stacked glowing cargo crates linked by bright hitches!
      const crateCount = Math.max(3, Math.min(4, packet.cargoBlocks || 4));
      const crateSpacing = 7.8 * zoom;
      const halfW = 3.8 * zoom;
      const halfL = 3.1 * zoom;
      const elevH = 4.0 * zoom;

      // Ground glow under convoy
      const midX = pos.x - dirX * (crateSpacing * crateCount * 0.45);
      const midY = pos.y - dirY * (crateSpacing * crateCount * 0.45);
      drawGlow(ctx, midX, midY, 24 * zoom, COLOR_AMBER, 0.55);

      // Draw bright glowing hitch couplers from rear crate to tractor
      const rearX = pos.x - dirX * (crateSpacing * crateCount);
      const rearY = pos.y - dirY * (crateSpacing * crateCount);
      ctx.beginPath();
      ctx.moveTo(rearX, rearY);
      ctx.lineTo(pos.x + dirX * 3 * zoom, pos.y + dirY * 3 * zoom);
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = Math.max(1.5, 2.1 * zoom);
      ctx.stroke();

      // Draw crates back-to-front along convoy direction
      for (let i = crateCount; i >= 1; i -= 1) {
        const cx = pos.x - dirX * (crateSpacing * i);
        const cy = pos.y - dirY * (crateSpacing * i);

        // Oriented 2.5D cargo crate footprint
        const fL = { x: cx + dirX * halfL + perpX * halfW, y: cy + dirY * halfL + perpY * halfW };
        const fR = { x: cx + dirX * halfL - perpX * halfW, y: cy + dirY * halfL - perpY * halfW };
        const bR = { x: cx - dirX * halfL - perpX * halfW, y: cy - dirY * halfL - perpY * halfW };
        const bL = { x: cx - dirX * halfL + perpX * halfW, y: cy - dirY * halfL + perpY * halfW };

        // Shaded chassis side
        ctx.beginPath();
        ctx.moveTo(fL.x, fL.y);
        ctx.lineTo(fR.x, fR.y);
        ctx.lineTo(bR.x, bR.y);
        ctx.lineTo(bL.x, bL.y);
        ctx.closePath();
        ctx.fillStyle = '#B45309';
        ctx.fill();

        // Extruded vertical body volume
        ctx.beginPath();
        ctx.moveTo(fL.x, fL.y - elevH);
        ctx.lineTo(fR.x, fR.y - elevH);
        ctx.lineTo(fR.x, fR.y);
        ctx.lineTo(fL.x, fL.y);
        ctx.closePath();
        ctx.fillStyle = '#D97706';
        ctx.fill();

        // Bright glowing top deck of cargo crate
        ctx.beginPath();
        ctx.moveTo(fL.x, fL.y - elevH);
        ctx.lineTo(fR.x, fR.y - elevH);
        ctx.lineTo(bR.x, bR.y - elevH);
        ctx.lineTo(bL.x, bL.y - elevH);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? COLOR_AMBER : '#FB923C';
        ctx.fill();
        ctx.strokeStyle = '#FEF3C7';
        ctx.lineWidth = Math.max(0.75, 0.95 * zoom);
        ctx.stroke();

        // Subtle crate center rib highlight
        ctx.beginPath();
        ctx.moveTo(cx + perpX * (halfW * 0.7), cy + perpY * (halfW * 0.7) - elevH);
        ctx.lineTo(cx - perpX * (halfW * 0.7), cy - perpY * (halfW * 0.7) - elevH);
        ctx.strokeStyle = 'rgba(255, 251, 235, 0.65)';
        ctx.lineWidth = Math.max(0.65, 0.85 * zoom);
        ctx.stroke();
      }

      // Forward sleek armored tractor cab at (pos.x, pos.y)
      const cabLen = 4.6 * zoom;
      const cabW = 4.3 * zoom;
      const cabH = 4.8 * zoom;
      const noseX = pos.x + dirX * (cabLen * 1.25);
      const noseY = pos.y + dirY * (cabLen * 1.25);
      const cFL = { x: pos.x + dirX * (cabLen * 0.5) + perpX * cabW, y: pos.y + dirY * (cabLen * 0.5) + perpY * cabW };
      const cFR = { x: pos.x + dirX * (cabLen * 0.5) - perpX * cabW, y: pos.y + dirY * (cabLen * 0.5) - perpY * cabW };
      const cBR = { x: pos.x - dirX * (cabLen * 0.75) - perpX * cabW, y: pos.y - dirY * (cabLen * 0.75) - perpY * cabW };
      const cBL = { x: pos.x - dirX * (cabLen * 0.75) + perpX * cabW, y: pos.y - dirY * (cabLen * 0.75) + perpY * cabW };

      // Cab lower body
      ctx.beginPath();
      ctx.moveTo(noseX, noseY);
      ctx.lineTo(cFR.x, cFR.y);
      ctx.lineTo(cBR.x, cBR.y);
      ctx.lineTo(cBL.x, cBL.y);
      ctx.lineTo(cFL.x, cFL.y);
      ctx.closePath();
      ctx.fillStyle = '#92400E';
      ctx.fill();

      // Cab top glowing canopy
      ctx.beginPath();
      ctx.moveTo(noseX, noseY - cabH * 0.65);
      ctx.lineTo(cFR.x, cFR.y - cabH);
      ctx.lineTo(cBR.x, cBR.y - cabH);
      ctx.lineTo(cBL.x, cBL.y - cabH);
      ctx.lineTo(cFL.x, cFL.y - cabH);
      ctx.closePath();
      ctx.fillStyle = COLOR_GOLD;
      ctx.fill();
      ctx.strokeStyle = '#FFFBEB';
      ctx.lineWidth = Math.max(0.9, 1.15 * zoom);
      ctx.stroke();

      // Bright headlight beam flare at tractor nose
      drawGlow(ctx, noseX, noseY - cabH * 0.35, 13 * zoom, '#FEF3C7', 0.85);
      break;
    }

    case 'chunk': {
      // Nimble golden mini-squares darting in parallel micro-lanes out of the chunker
      const laneOffset = (seed - 0.5) * 11 * zoom;
      const cx = pos.x + perpX * laneOffset;
      const cy = pos.y + perpY * laneOffset;
      const sz = 2.8 * zoom;

      drawGlow(ctx, cx, cy, 9 * zoom, COLOR_GOLD, 0.65);
      ctx.fillStyle = COLOR_GOLD;
      ctx.strokeStyle = '#FEF9C3';
      ctx.lineWidth = Math.max(0.7, 0.9 * zoom);
      ctx.fillRect(cx - sz, cy - sz, sz * 2, sz * 2);
      ctx.strokeRect(cx - sz, cy - sz, sz * 2, sz * 2);
      break;
    }

    case 'realtime': {
      // Pulsing electric-teal twin micro-squares oscillating side-by-side
      const spread = (3.4 + 1.0 * Math.sin(timeSec * 12 + seed * 10)) * zoom;
      const sz = 2.6 * zoom;
      const aX = pos.x + perpX * spread;
      const aY = pos.y + perpY * spread;
      const bX = pos.x - perpX * spread;
      const bY = pos.y - perpY * spread;

      drawGlow(ctx, pos.x, pos.y, 13 * zoom, COLOR_TEAL, 0.62);
      ctx.beginPath();
      ctx.moveTo(aX, aY);
      ctx.lineTo(bX, bY);
      ctx.strokeStyle = 'rgba(153, 246, 228, 0.8)';
      ctx.lineWidth = Math.max(0.8, 1.0 * zoom);
      ctx.stroke();

      ctx.fillStyle = COLOR_TEAL;
      ctx.strokeStyle = '#CCFBF1';
      ctx.fillRect(aX - sz, aY - sz, sz * 2, sz * 2);
      ctx.strokeRect(aX - sz, aY - sz, sz * 2, sz * 2);
      ctx.fillRect(bX - sz, bY - sz, sz * 2, sz * 2);
      ctx.strokeRect(bX - sz, bY - sz, sz * 2, sz * 2);
      break;
    }

    case 'celebrity': {
      // Luminous magenta diamond-star square with glow sprite
      const outer = 6.8 * zoom;
      const inner = 2.7 * zoom;
      drawGlow(ctx, pos.x, pos.y, 18 * zoom, COLOR_MAGENTA, 0.85);
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const ang = (i * Math.PI) / 4 + timeSec * 4;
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
      ctx.fillStyle = COLOR_MAGENTA;
      ctx.fill();
      ctx.strokeStyle = '#FDF2F8';
      ctx.lineWidth = Math.max(0.85, 1.05 * zoom);
      ctx.stroke();
      break;
    }

    case 'payment': {
      // Crisp gold-white precision square inside a thin ACID diamond guard
      const sz = 4.3 * zoom;
      const guard = 7.0 * zoom;
      drawGlow(ctx, pos.x, pos.y, 15 * zoom, COLOR_PAYMENT, 0.78);

      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y - guard);
      ctx.lineTo(pos.x + guard, pos.y);
      ctx.lineTo(pos.x, pos.y + guard);
      ctx.lineTo(pos.x - guard, pos.y);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = Math.max(0.9, 1.15 * zoom);
      ctx.stroke();

      ctx.fillStyle = COLOR_PAYMENT;
      ctx.strokeStyle = '#FFFFFF';
      ctx.fillRect(pos.x - sz, pos.y - sz, sz * 2, sz * 2);
      ctx.strokeRect(pos.x - sz, pos.y - sz, sz * 2, sz * 2);
      break;
    }

    case 'attack': {
      // Jagged crimson diamond-spike oriented forward along conduit
      const tip = 7.4 * zoom;
      const wing = 4.8 * zoom;
      const notch = 2.0 * zoom;
      drawGlow(ctx, pos.x, pos.y, 16 * zoom, COLOR_CRIMSON, 0.82);

      ctx.beginPath();
      ctx.moveTo(pos.x + dirX * tip, pos.y + dirY * tip);
      ctx.lineTo(pos.x - dirX * (wing * 0.75) + perpX * wing, pos.y - dirY * (wing * 0.75) + perpY * wing);
      ctx.lineTo(pos.x - dirX * notch, pos.y - dirY * notch);
      ctx.lineTo(pos.x - dirX * (wing * 0.75) - perpX * wing, pos.y - dirY * (wing * 0.75) - perpY * wing);
      ctx.closePath();
      ctx.fillStyle = COLOR_CRIMSON;
      ctx.fill();
      ctx.strokeStyle = '#FFE4E6';
      ctx.lineWidth = Math.max(0.9, 1.15 * zoom);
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

      // 1. DEEP OBSIDIAN BACKDROP & ATMOSPHERIC HORIZON VIGNETTE
      ctx.fillStyle = '#050811';
      ctx.fillRect(0, 0, width, height);

      const horizonGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.44,
        24,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72,
      );
      if (!curState.running) {
        horizonGrad.addColorStop(0, 'rgba(14, 42, 74, 0.48)');
        horizonGrad.addColorStop(0.52, 'rgba(8, 17, 36, 0.32)');
        horizonGrad.addColorStop(1, 'rgba(5, 8, 17, 0)');
      } else if (curState.activeChaos.length > 0) {
        const chaosPulse = 0.08 + 0.04 * Math.sin(wallTime * 5);
        horizonGrad.addColorStop(0, 'rgba(18, 28, 56, 0.42)');
        horizonGrad.addColorStop(0.55, `rgba(60, 14, 34, ${chaosPulse.toFixed(3)})`);
        horizonGrad.addColorStop(1, 'rgba(5, 8, 17, 0)');
      } else {
        horizonGrad.addColorStop(0, 'rgba(14, 28, 56, 0.44)');
        horizonGrad.addColorStop(0.54, 'rgba(7, 13, 28, 0.24)');
        horizonGrad.addColorStop(1, 'rgba(5, 8, 17, 0)');
      }
      ctx.fillStyle = horizonGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. FLOATING ISOMETRIC PLATFORM PLINTH
      const cols = curMission.gridCols;
      const rows = curMission.gridRows;
      const pN = gridToScreen(-0.5, -0.5, 0, cam.originX, cam.originY, cam.zoom);
      const pE = gridToScreen(cols - 0.5, -0.5, 0, cam.originX, cam.originY, cam.zoom);
      const pS = gridToScreen(cols - 0.5, rows - 0.5, 0, cam.originX, cam.originY, cam.zoom);
      const pW = gridToScreen(-0.5, rows - 0.5, 0, cam.originX, cam.originY, cam.zoom);

      const slabPx = SLAB_THICKNESS_Z * UNIT_Z * cam.zoom;
      const shadowOffsetY = slabPx + 18 * cam.zoom;

      // Ambient shadow beneath floating slab
      ctx.beginPath();
      ctx.moveTo(pN.x, pN.y + shadowOffsetY);
      ctx.lineTo(pE.x, pE.y + shadowOffsetY);
      ctx.lineTo(pS.x, pS.y + shadowOffsetY);
      ctx.lineTo(pW.x, pW.y + shadowOffsetY);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
      ctx.fill();

      // Subtle under-plinth photonic glow
      const boardCenter = gridToScreen((cols - 1) * 0.5, (rows - 1) * 0.5, 0, cam.originX, cam.originY, cam.zoom);
      drawIsoFloorGlow(
        ctx,
        boardCenter.x,
        boardCenter.y + slabPx * 0.9,
        (cols + rows) * TILE_W * 0.24 * cam.zoom,
        (cols + rows) * TILE_H * 0.24 * cam.zoom,
        !curState.running ? COLOR_CYAN : '#0EA5E9',
        !curState.running ? 0.16 : 0.1,
      );

      // Plinth Left-Front Bevel (West -> South)
      const leftGrad = ctx.createLinearGradient(pW.x, pW.y, pW.x, pS.y + slabPx);
      leftGrad.addColorStop(0, '#0d1629');
      leftGrad.addColorStop(1, '#050914');
      ctx.beginPath();
      ctx.moveTo(pW.x, pW.y);
      ctx.lineTo(pS.x, pS.y);
      ctx.lineTo(pS.x, pS.y + slabPx);
      ctx.lineTo(pW.x, pW.y + slabPx);
      ctx.closePath();
      ctx.fillStyle = leftGrad;
      ctx.fill();

      // Plinth Right-Front Bevel (South -> East)
      const rightGrad = ctx.createLinearGradient(pS.x, pS.y, pE.x, pE.y + slabPx);
      rightGrad.addColorStop(0, '#080e1c');
      rightGrad.addColorStop(1, '#03060d');
      ctx.beginPath();
      ctx.moveTo(pS.x, pS.y);
      ctx.lineTo(pE.x, pE.y);
      ctx.lineTo(pE.x, pE.y + slabPx);
      ctx.lineTo(pS.x, pS.y + slabPx);
      ctx.closePath();
      ctx.fillStyle = rightGrad;
      ctx.fill();

      // Recessed neon trim strip along plinth bevel
      const trimY = slabPx * 0.52;
      ctx.beginPath();
      ctx.moveTo(pW.x, pW.y + trimY);
      ctx.lineTo(pS.x, pS.y + trimY);
      ctx.strokeStyle = !curState.running ? 'rgba(34, 211, 238, 0.55)' : 'rgba(56, 189, 248, 0.34)';
      ctx.lineWidth = Math.max(1, 1.3 * cam.zoom);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(pS.x, pS.y + trimY);
      ctx.lineTo(pE.x, pE.y + trimY);
      ctx.strokeStyle = !curState.running ? 'rgba(34, 211, 238, 0.35)' : 'rgba(56, 189, 248, 0.2)';
      ctx.lineWidth = Math.max(1, 1.3 * cam.zoom);
      ctx.stroke();

      // Plinth Top Deck Surface
      const deckGrad = ctx.createLinearGradient(pN.x, pN.y, pS.x, pS.y);
      if (!curState.running) {
        deckGrad.addColorStop(0, '#0c1a31');
        deckGrad.addColorStop(1, '#071226');
      } else {
        deckGrad.addColorStop(0, '#0b1324');
        deckGrad.addColorStop(1, '#070d1b');
      }
      ctx.beginPath();
      ctx.moveTo(pN.x, pN.y);
      ctx.lineTo(pE.x, pE.y);
      ctx.lineTo(pS.x, pS.y);
      ctx.lineTo(pW.x, pW.y);
      ctx.closePath();
      ctx.fillStyle = deckGrad;
      ctx.fill();

      // Crisp Hairline Isometric Tile Grid
      ctx.lineWidth = Math.max(0.7, 0.85 * cam.zoom);
      ctx.strokeStyle = !curState.running
        ? 'rgba(34, 211, 238, 0.14)'
        : 'rgba(56, 189, 248, 0.08)';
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

      // Subtle micro-crosshair ticks at inner tile corners
      if (cam.zoom >= 0.65) {
        ctx.fillStyle = !curState.running
          ? 'rgba(34, 211, 238, 0.28)'
          : 'rgba(56, 189, 248, 0.16)';
        const dotSize = Math.max(1.2, 1.5 * cam.zoom);
        for (let c = 1; c < cols; c += 1) {
          for (let r = 1; r < rows; r += 1) {
            const pt = gridToScreen(c - 0.5, r - 0.5, 0, cam.originX, cam.originY, cam.zoom);
            ctx.fillRect(pt.x - dotSize * 0.5, pt.y - dotSize * 0.5, dotSize, dotSize);
          }
        }
      }

      // Precision Cyan Perimeter Rim & Corner Coordinate Beacons
      ctx.lineWidth = Math.max(1.0, 1.35 * cam.zoom);
      ctx.strokeStyle = !curState.running
        ? 'rgba(34, 211, 238, 0.52)'
        : 'rgba(56, 189, 248, 0.34)';
      ctx.beginPath();
      ctx.moveTo(pN.x, pN.y);
      ctx.lineTo(pE.x, pE.y);
      ctx.lineTo(pS.x, pS.y);
      ctx.lineTo(pW.x, pW.y);
      ctx.closePath();
      ctx.stroke();

      const beacons: Array<{ pt: ScreenPoint; label: string; dx: number; dy: number }> = [
        { pt: pN, label: '0,0', dx: 0, dy: -10 },
        { pt: pE, label: `${cols - 1},0`, dx: 14, dy: 0 },
        { pt: pS, label: `${cols - 1},${rows - 1}`, dx: 0, dy: slabPx + 14 },
        { pt: pW, label: `0,${rows - 1}`, dx: -14, dy: 0 },
      ];
      for (let i = 0; i < beacons.length; i += 1) {
        const b = beacons[i];
        drawGlow(ctx, b.pt.x, b.pt.y, 10 * cam.zoom, COLOR_CYAN, 0.45);
        ctx.fillStyle = '#7DD3FC';
        ctx.beginPath();
        ctx.arc(b.pt.x, b.pt.y, Math.max(1.6, 2.2 * cam.zoom), 0, Math.PI * 2);
        ctx.fill();

        if (cam.zoom >= 0.72) {
          ctx.font = `600 ${Math.round(9 * Math.min(1.15, cam.zoom))}px "JetBrains Mono", monospace`;
          ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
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

      // 3. GHOST BLUEPRINT OVERLAY (when showGhostBlueprint is true)
      if (curShowGhost && curMission.referenceBlueprint) {
        const bpNodes = curMission.referenceBlueprint.nodes;
        const bpEdges = curMission.referenceBlueprint.edges;
        const bpMap = new Map<string, BlueprintNodeSpec>();
        for (let i = 0; i < bpNodes.length; i += 1) {
          bpMap.set(bpNodes[i].id, bpNodes[i]);
        }

        ctx.save();
        // Blueprint dashed isometric connector paths on floor
        ctx.setLineDash([6 * cam.zoom, 5 * cam.zoom]);
        ctx.lineDashOffset = -wallTime * 14 * cam.zoom;
        ctx.lineWidth = Math.max(1.1, 1.5 * cam.zoom);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.3)';
        for (let i = 0; i < bpEdges.length; i += 1) {
          const be = bpEdges[i];
          const f = bpMap.get(be.from);
          const t = bpMap.get(be.to);
          if (!f || !t) {
            continue;
          }
          const a = gridToScreen(f.gridX, f.gridY, 0.04, cam.originX, cam.originY, cam.zoom);
          const b = gridToScreen(t.gridX, t.gridY, 0.04, cam.originX, cam.originY, cam.zoom);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }

        // Blueprint dashed cyan wireframe outlines for reference buildings
        for (let i = 0; i < bpNodes.length; i += 1) {
          const bn = bpNodes[i];
          const existing = curState.nodes.find(
            (n) => n.gridX === bn.gridX && n.gridY === bn.gridY,
          );
          const matched = existing?.kind === bn.kind;
          const wireColor = matched ? COLOR_EMERALD : COLOR_CYAN;
          const wireAlpha = matched ? 0.22 : 0.48;
          const hZ = Math.min(1.1, NODE_CATALOG[bn.kind].heightUnits * 0.5);

          ctx.setLineDash([4 * cam.zoom, 3 * cam.zoom]);
          ctx.lineDashOffset = 0;
          drawIsoDiamond(
            ctx,
            bn.gridX,
            bn.gridY,
            0.03,
            0.42,
            cam,
            hexWithAlpha(wireColor, matched ? 0.05 : 0.09),
            hexWithAlpha(wireColor, wireAlpha),
            Math.max(1.0, 1.2 * cam.zoom),
          );

          if (!existing) {
            // Wireframe elevated roof outline + vertical corner posts
            drawIsoDiamond(
              ctx,
              bn.gridX,
              bn.gridY,
              hZ,
              0.34,
              cam,
              hexWithAlpha(COLOR_CYAN, 0.06),
              hexWithAlpha(COLOR_CYAN, 0.46),
              Math.max(0.9, 1.1 * cam.zoom),
            );
            const corners: Array<[number, number]> = [
              [-0.34, 0.34],
              [0.34, 0.34],
              [0.34, -0.34],
            ];
            ctx.strokeStyle = hexWithAlpha(COLOR_CYAN, 0.35);
            ctx.beginPath();
            for (let c = 0; c < corners.length; c += 1) {
              const [dx, dy] = corners[c];
              const p0 = gridToScreen(bn.gridX + dx, bn.gridY + dy, 0.03, cam.originX, cam.originY, cam.zoom);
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
            ctx.fillStyle = 'rgba(103, 232, 249, 0.78)';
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
          drawIsoDiamond(
            ctx,
            hover.tile.gx,
            hover.tile.gy,
            0.03,
            0.47,
            cam,
            valid ? 'rgba(34, 211, 238, 0.18)' : 'rgba(244, 63, 94, 0.22)',
            valid ? 'rgba(34, 211, 238, 0.85)' : 'rgba(244, 63, 94, 0.9)',
            Math.max(1.3, 1.8 * cam.zoom),
          );
        } else if (curTool.mode === 'select' && !occupant) {
          drawIsoDiamond(
            ctx,
            hover.tile.gx,
            hover.tile.gy,
            0.02,
            0.46,
            cam,
            'rgba(56, 189, 248, 0.05)',
            'rgba(56, 189, 248, 0.24)',
            Math.max(0.9, 1.1 * cam.zoom),
          );
        }
      }

      // 5. DATA CONDUITS (EDGES)
      const nextEdgeHits: EdgeHitSegment[] = [];
      for (let i = 0; i < curState.edges.length; i += 1) {
        const edge = curState.edges[i];
        const fromNode = nodeMap.get(edge.from);
        const toNode = nodeMap.get(edge.to);
        if (!fromNode || !toNode) {
          continue;
        }

        const pA = gridToScreen(fromNode.gridX, fromNode.gridY, 0.08, cam.originX, cam.originY, cam.zoom);
        const pB = gridToScreen(toNode.gridX, toNode.gridY, 0.08, cam.originX, cam.originY, cam.zoom);
        const dx = pB.x - pA.x;
        const dy = pB.y - pA.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / len;
        const uy = dy / len;

        // Trim endpoints slightly so conduits cleanly connect to plinth bases
        const trim = Math.min(len * 0.22, 16 * cam.zoom);
        const ax = pA.x + ux * trim;
        const ay = pA.y + uy * trim;
        const bx = pB.x - ux * trim;
        const by = pB.y - uy * trim;

        nextEdgeHits.push({ edgeId: edge.id, ax, ay, bx, by });

        const isHoveredDelete = curTool.mode === 'delete' && hover.edgeId === edge.id;
        const isConnectedToSelected =
          curSelectedId !== null && (edge.from === curSelectedId || edge.to === curSelectedId);

        if (edge.severed) {
          // Severed conduit: jagged flickering crimson dashed arc
          const flicker = 0.65 + 0.35 * Math.sin(wallTime * 22 + i * 3);
          const midX = (ax + bx) * 0.5;
          const midY = (ay + by) * 0.5;

          ctx.save();
          ctx.setLineDash([5 * cam.zoom, 5 * cam.zoom]);
          ctx.strokeStyle = hexWithAlpha(COLOR_CRIMSON, flicker);
          ctx.lineWidth = Math.max(1.6, 2.2 * cam.zoom);

          const steps = 6;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          for (let s = 1; s < steps; s += 1) {
            const frac = s / steps;
            const jag = Math.sin(wallTime * 26 + s * 5 + i) * 4.5 * cam.zoom;
            ctx.lineTo(ax + (bx - ax) * frac - uy * jag, ay + (by - ay) * frac + ux * jag);
          }
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.restore();

          drawGlow(ctx, midX, midY, 16 * cam.zoom, COLOR_CRIMSON, 0.55 * flicker);
          continue;
        }

        const edgeColor = isHoveredDelete
          ? COLOR_CRIMSON
          : getUtilizationColor(edge.utilization);

        // Recessed obsidian lane groove
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.88)';
        ctx.lineWidth = Math.max(4.0, 5.8 * cam.zoom);
        ctx.lineCap = 'round';
        ctx.stroke();

        // Outer neon rail aura
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = hexWithAlpha(edgeColor, isHoveredDelete ? 0.52 : isConnectedToSelected ? 0.36 : 0.22);
        ctx.lineWidth = Math.max(3.0, 4.2 * cam.zoom);
        ctx.stroke();

        // Crisp core conduit line
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = hexWithAlpha(edgeColor, isHoveredDelete ? 0.98 : isConnectedToSelected ? 0.92 : 0.68);
        ctx.lineWidth = Math.max(1.25, 1.65 * cam.zoom);
        ctx.stroke();

        // Animated directional light dashes flowing from -> to
        const flowSpeed = 24 + edge.utilization * 48;
        ctx.save();
        ctx.setLineDash([7 * cam.zoom, 11 * cam.zoom]);
        ctx.lineDashOffset = -(simVisualTime * flowSpeed) * cam.zoom;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = isHoveredDelete ? '#FFE4E6' : hexWithAlpha('#E0F2FE', 0.82);
        ctx.lineWidth = Math.max(1.0, 1.35 * cam.zoom);
        ctx.stroke();
        ctx.restore();

        // Crisp directional chevron(s) along conduit
        const chevPositions = len > 115 * cam.zoom ? [0.36, 0.64] : [0.5];
        const chevSize = 4.2 * cam.zoom;
        ctx.strokeStyle = isHoveredDelete ? '#FFE4E6' : edgeColor;
        ctx.lineWidth = Math.max(1.2, 1.55 * cam.zoom);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let c = 0; c < chevPositions.length; c += 1) {
          const t = chevPositions[c];
          const cx = ax + (bx - ax) * t;
          const cy = ay + (by - ay) * t;
          ctx.beginPath();
          ctx.moveTo(cx - ux * chevSize - uy * chevSize * 0.72, cy - uy * chevSize + ux * chevSize * 0.72);
          ctx.lineTo(cx + ux * chevSize * 0.55, cy + uy * chevSize * 0.55);
          ctx.lineTo(cx - ux * chevSize + uy * chevSize * 0.72, cy - uy * chevSize - ux * chevSize * 0.72);
          ctx.stroke();
        }

        // Delete-edge visual badge on hover
        if (isHoveredDelete) {
          const midX = (ax + bx) * 0.5;
          const midY = (ay + by) * 0.5;
          drawGlow(ctx, midX, midY, 16 * cam.zoom, COLOR_CRIMSON, 0.7);
          ctx.beginPath();
          ctx.arc(midX, midY, 8 * cam.zoom, 0, Math.PI * 2);
          ctx.fillStyle = '#4C0519';
          ctx.fill();
          ctx.strokeStyle = COLOR_CRIMSON;
          ctx.lineWidth = 1.4;
          ctx.stroke();

          ctx.beginPath();
          const xR = 3.2 * cam.zoom;
          ctx.moveTo(midX - xR, midY - xR);
          ctx.lineTo(midX + xR, midY + xR);
          ctx.moveTo(midX + xR, midY - xR);
          ctx.lineTo(midX - xR, midY + xR);
          ctx.strokeStyle = '#FFE4E6';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      edgeHitsRef.current = nextEdgeHits;

      // 6. CONNECT MODE / QUICK-WIRE LIVE RUBBER-BAND CONDUIT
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

          const wireColor = hoveredTarget ? COLOR_EMERALD : COLOR_CYAN;
          ctx.save();
          ctx.setLineDash([7 * cam.zoom, 6 * cam.zoom]);
          ctx.lineDashOffset = -wallTime * 36 * cam.zoom;
          ctx.beginPath();
          ctx.moveTo(srcPt.x, srcPt.y);
          ctx.lineTo(dstPt.x, dstPt.y);
          ctx.strokeStyle = hexWithAlpha(wireColor, 0.92);
          ctx.lineWidth = Math.max(2.0, 2.6 * cam.zoom);
          ctx.stroke();
          ctx.restore();

          drawGlow(ctx, dstPt.x, dstPt.y, 18 * cam.zoom, wireColor, 0.72);
          if (hoveredTarget) {
            drawIsoEllipse(
              ctx,
              hoveredTarget.gridX,
              hoveredTarget.gridY,
              0.08,
              0.56,
              cam,
              COLOR_EMERALD,
              Math.max(1.8, 2.4 * cam.zoom),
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
            item.valid ? COLOR_CYAN : COLOR_CRIMSON,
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

        // Soft floor contact shadow
        drawIsoDiamond(ctx, node.gridX, node.gridY, 0.01, 0.46, cam, 'rgba(2, 6, 23, 0.55)');

        // Bottleneck Heat Rings on floor
        if (!isDown && node.loadRatio > 0.95) {
          const radarP = (wallTime * 1.9) % 1;
          drawIsoFloorGlow(ctx, baseScreen.x, baseScreen.y, 44 * cam.zoom, 22 * cam.zoom, COLOR_CRIMSON, 0.42);
          drawIsoEllipse(
            ctx,
            node.gridX,
            node.gridY,
            0.03,
            0.5 + radarP * 0.48,
            cam,
            hexWithAlpha(COLOR_CRIMSON, (1 - radarP) * 0.95),
            Math.max(1.6, 2.2 * cam.zoom),
          );
          drawIsoEllipse(
            ctx,
            node.gridX,
            node.gridY,
            0.03,
            0.52,
            cam,
            hexWithAlpha(COLOR_CRIMSON, 0.65 + 0.3 * Math.sin(wallTime * 10)),
            Math.max(1.5, 2.0 * cam.zoom),
          );
        } else if (!isDown && node.loadRatio > 0.75) {
          const pulseA = 0.52 + 0.32 * Math.sin(wallTime * 5.2);
          drawIsoFloorGlow(ctx, baseScreen.x, baseScreen.y, 38 * cam.zoom, 19 * cam.zoom, COLOR_AMBER, 0.28);
          drawIsoEllipse(
            ctx,
            node.gridX,
            node.gridY,
            0.03,
            0.53,
            cam,
            hexWithAlpha(COLOR_AMBER, pulseA),
            Math.max(1.4, 1.9 * cam.zoom),
          );
        }

        // Selection / Hover / Connect-source / Delete CAD reticle on deck
        if (isSelected || isHovered || isConnectSource) {
          const ringColor = isDeleteHover
            ? node.locked
              ? COLOR_AMBER
              : COLOR_CRIMSON
            : isConnectSource
              ? COLOR_CYAN
              : isSelected
                ? '#38BDF8'
                : catalog.accentColor;
          drawIsoDiamond(
            ctx,
            node.gridX,
            node.gridY,
            0.03,
            0.5,
            cam,
            hexWithAlpha(ringColor, isSelected ? 0.14 : 0.08),
            hexWithAlpha(ringColor, isSelected || isConnectSource || isDeleteHover ? 0.95 : 0.78),
            Math.max(1.3, (isSelected || isConnectSource ? 2.0 : 1.35) * cam.zoom),
          );
          if (isSelected || isConnectSource) {
            drawIsoFloorGlow(ctx, baseScreen.x, baseScreen.y, 38 * cam.zoom, 19 * cam.zoom, ringColor, 0.34);
          }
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

        // Outage electric sparks or Active Repair lasers
        if (isDown) {
          drawOutageSparks(ctx, node.gridX, node.gridY, roofZ, cam, wallTime, hashString(node.id));
        } else if (node.status === 'repairing') {
          drawRepairLasers(ctx, node.gridX, node.gridY, roofZ, node.repairProgress, cam, wallTime);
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

      // 8. VISUAL BURSTS (Expanding rings + rising floating micro-tags)
      for (let i = 0; i < curState.bursts.length; i += 1) {
        const burst = curState.bursts[i];
        const maxAge = Math.max(0.1, burst.maxAge);
        const progress = Math.max(0, Math.min(1, burst.age / maxAge));
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const fade = Math.pow(1 - progress, 1.35);
        if (fade <= 0.02) {
          continue;
        }

        const ringRadius = 0.25 + easeOut * (burst.kind === 'fault' || burst.kind === 'repair' ? 1.15 : 0.78);
        drawIsoEllipse(
          ctx,
          burst.gridX,
          burst.gridY,
          0.16,
          ringRadius,
          cam,
          hexWithAlpha(burst.color, fade * 0.92),
          Math.max(1.2, (2.5 - progress * 1.4) * cam.zoom),
        );

        const burstFloor = gridToScreen(burst.gridX, burst.gridY, 0.25, cam.originX, cam.originY, cam.zoom);
        drawGlow(ctx, burstFloor.x, burstFloor.y, (18 + easeOut * 16) * cam.zoom, burst.color, fade * 0.55);

        const tagText = burst.label ?? getDefaultBurstLabel(burst.kind);
        if (tagText) {
          const riseZ = 1.65 + easeOut * 1.25;
          const tagPt = gridToScreen(burst.gridX, burst.gridY, riseZ, cam.originX, cam.originY, cam.zoom);
          const fontSize = Math.max(9.5, Math.round(10.5 * Math.min(1.18, cam.zoom)));
          ctx.save();
          ctx.globalAlpha = Math.min(1, fade * 1.25);
          ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
          const textW = ctx.measureText(tagText).width;
          const pw = textW + 12;
          const ph = fontSize + 7;

          drawRoundedRectPath(ctx, tagPt.x - pw * 0.5, tagPt.y - ph * 0.5, pw, ph, 5);
          ctx.fillStyle = 'rgba(5, 8, 17, 0.86)';
          ctx.fill();
          ctx.strokeStyle = hexWithAlpha(burst.color, 0.85);
          ctx.lineWidth = 1.1;
          ctx.stroke();

          ctx.fillStyle = burst.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tagText, tagPt.x, tagPt.y + 0.5);
          ctx.restore();
        }
      }

      // 9. DIEGETIC MICRO-LABELS, QUICK-WIRE HANDLE & CLICKABLE REPAIR PILLS
      for (let i = 0; i < floatingOverlays.length; i += 1) {
        const ov = floatingOverlays[i];
        const { node, baseScreen, isSelected, isHovered, repairPill } = ov;
        const catalog = NODE_CATALOG[node.kind];
        const meta = getNodeDisplayMeta(node.kind, curState.cloudProvider);
        const isDown = node.status === 'down' || node.status === 'degraded';

        // Compact floating tag beneath node (expanded only when hovered/selected!)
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

          ctx.font = '600 10.5px "Space Grotesk", "Inter", sans-serif';
          const tw = ctx.measureText(fullText).width;
          const pw = tw + 18;
          const ph = 20;

          drawRoundedRectPath(ctx, baseScreen.x - pw * 0.5, tagY - ph * 0.5, pw, ph, 6);
          ctx.fillStyle = 'rgba(7, 13, 29, 0.94)';
          ctx.fill();
          ctx.strokeStyle = hexWithAlpha(isDown ? COLOR_CRIMSON : catalog.accentColor, 0.72);
          ctx.lineWidth = 1.1;
          ctx.stroke();

          // Accent status dot
          ctx.beginPath();
          ctx.arc(baseScreen.x - pw * 0.5 + 8, tagY, 2.6, 0, Math.PI * 2);
          ctx.fillStyle = isDown ? COLOR_CRIMSON : getLoadColor(node.loadRatio);
          ctx.fill();

          ctx.fillStyle = '#F1F5F9';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(fullText, baseScreen.x - pw * 0.5 + 14, tagY + 0.5);

          if (curTool.mode === 'delete' && isHovered && node.locked) {
            ctx.font = '700 9px "JetBrains Mono", monospace';
            ctx.fillStyle = COLOR_AMBER;
            ctx.textAlign = 'center';
            ctx.fillText('LOCKED SOURCE', baseScreen.x, tagY + 17);
          }
        } else if (cam.zoom >= 0.62) {
          // Restrained ultra-clean short badge so the city reads instantly without clutter
          const shortText = node.tier > 1 ? `${meta.shortLabel}·T${node.tier}` : meta.shortLabel;
          ctx.font = '600 9.5px "JetBrains Mono", monospace';
          const tw = ctx.measureText(shortText).width;
          const pw = tw + 12;
          const ph = 15;

          drawRoundedRectPath(ctx, baseScreen.x - pw * 0.5, tagY - ph * 0.5, pw, ph, 4);
          ctx.fillStyle = 'rgba(5, 10, 22, 0.76)';
          ctx.fill();
          ctx.strokeStyle = hexWithAlpha(isDown ? COLOR_CRIMSON : catalog.accentColor, 0.32);
          ctx.lineWidth = 0.85;
          ctx.stroke();

          ctx.fillStyle = isDown ? '#FDA4AF' : 'rgba(226, 232, 240, 0.84)';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(shortText, baseScreen.x, tagY + 0.5);
        }

        // Quick-wire handle on selected node
        const hitInfo = nextNodeHits[i];
        if (hitInfo?.wireHandle) {
          const { x: hx, y: hy, r: hr } = hitInfo.wireHandle;
          const handleHover = hover.wireHandleNodeId === node.id;
          drawGlow(ctx, hx, hy, hr * 2.1, COLOR_CYAN, handleHover ? 0.9 : 0.52);
          ctx.beginPath();
          ctx.arc(hx, hy, hr, 0, Math.PI * 2);
          ctx.fillStyle = handleHover ? '#0E7490' : '#082F49';
          ctx.fill();
          ctx.strokeStyle = COLOR_CYAN;
          ctx.lineWidth = 1.4;
          ctx.stroke();

          const plus = hr * 0.45;
          ctx.beginPath();
          ctx.moveTo(hx - plus, hy);
          ctx.lineTo(hx + plus, hy);
          ctx.moveTo(hx, hy - plus);
          ctx.lineTo(hx, hy + plus);
          ctx.strokeStyle = '#ECFEFF';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // Pulsing clickable REPAIR pill above crashed/degraded nodes
        if (repairPill) {
          const pillHover = hover.repairPillNodeId === node.id;
          const pulse = 0.72 + 0.28 * Math.sin(wallTime * 7);
          const cx = repairPill.x + repairPill.w * 0.5;
          const cy = repairPill.y + repairPill.h * 0.5;

          drawGlow(ctx, cx, cy, repairPill.w * 0.55, COLOR_CRIMSON, 0.45 * pulse);
          drawRoundedRectPath(ctx, repairPill.x, repairPill.y, repairPill.w, repairPill.h, 999);
          ctx.fillStyle = pillHover ? 'rgba(225, 29, 72, 0.96)' : 'rgba(136, 19, 55, 0.92)';
          ctx.fill();
          ctx.strokeStyle = pillHover ? '#FFE4E6' : hexWithAlpha('#FDA4AF', pulse);
          ctx.lineWidth = pillHover ? 1.6 : 1.25;
          ctx.stroke();

          ctx.font = '700 9.5px "JetBrains Mono", monospace';
          ctx.fillStyle = '#FFF1F2';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('⚡ REPAIR', cx, cy + 0.5);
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
      className="relative h-full w-full overflow-hidden select-none bg-[#050811]"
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

      {/* Top-Center Contextual Status Pill (clear of TrafficLegend top-left & Staff Debrief/Zoom top-right) */}
      <div className="pointer-events-none absolute top-3 left-1/2 z-20 flex max-w-[min(336px,calc(100%-34rem))] -translate-x-1/2 items-center gap-1.5">
        {!state.running && (
          <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-cyan-400/40 bg-[#071429]/88 px-2.5 py-1 backdrop-blur-md shadow-[0_0_18px_rgba(34,211,238,0.18)]">
            <Pause className="h-3 w-3 shrink-0 text-cyan-300" />
            <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-200 whitespace-nowrap">
              Paused
            </span>
          </div>
        )}

        {tool.mode === 'place' && placeMeta && (
          <div className="flex min-w-0 items-center gap-1.5 rounded-full border border-cyan-400/50 bg-[#071226]/90 px-2.5 py-1 backdrop-blur-md">
            <Layers className="h-3 w-3 shrink-0 text-cyan-300" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-cyan-100">
              Place <strong className="text-cyan-300">{placeMeta.shortLabel}</strong> · Click tile · Esc cancels
            </span>
          </div>
        )}

        {tool.mode === 'connect' && (
          <div className="flex min-w-0 items-center gap-1.5 rounded-full border border-emerald-400/50 bg-[#071a1f]/90 px-2.5 py-1 backdrop-blur-md">
            <Unplug className="h-3 w-3 shrink-0 text-emerald-300" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-emerald-100">
              {activeConnectName
                ? `${activeConnectName} → Click target node`
                : 'Wire · Click source, then target'}
            </span>
          </div>
        )}

        {tool.mode === 'delete' && (
          <div className="flex min-w-0 items-center gap-1.5 rounded-full border border-rose-500/50 bg-[#1f0a14]/90 px-2.5 py-1 backdrop-blur-md">
            <Trash2 className="h-3 w-3 shrink-0 text-rose-400" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-rose-100">
              Delete · Click node or conduit · Esc
            </span>
          </div>
        )}
      </div>

      {/* Minimal Floating Zoom / Reset Camera Controls (top-right, clear of ChaosDeck & dock) */}
      <div className="pointer-events-auto absolute top-3 right-3 z-20 flex items-center gap-1 rounded-xl border border-slate-700/65 bg-[#070d1d]/86 p-1 backdrop-blur-md shadow-[0_10px_28px_rgba(0,0,0,0.55)]">
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800/80 hover:text-cyan-300 cursor-pointer"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <span className="min-w-[40px] text-center font-mono-tech text-[10px] font-semibold text-slate-300 tabular-nums">
          {zoomPercent}%
        </span>

        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800/80 hover:text-cyan-300 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <div className="mx-0.5 h-4 w-px bg-slate-700/70" />

        <button
          type="button"
          onClick={handleResetView}
          aria-label="Reset camera view"
          title="Fit city to viewport"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800/80 hover:text-cyan-300 cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export default IsoCityCanvas;
