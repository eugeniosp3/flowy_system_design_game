import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Pause, Plus, Minus, Unplug, Trash2, Layers } from 'lucide-react';
import type {
  BlueprintNodeSpec,
  CityEdge,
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
  TILE_SIZE,
  computeAutoFitCamera,
  gridToScreen,
  isInsideGrid,
  screenToGrid,
  screenToTile,
  type CameraTransform,
  type GridPoint,
  type ScreenPoint,
} from './isoMath';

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

interface BeltPolyline {
  points: ScreenPoint[];
  cumLens: number[];
  totalLen: number;
}

interface PolylineSample {
  x: number;
  y: number;
  ux: number;
  uy: number;
  angle: number;
  dist: number;
}

type BeltHealthLevel = 'idle' | 'green' | 'yellow' | 'red';

interface PointerArrowSpec {
  level: 'green' | 'yellow' | 'red';
  label: string | null;
  compact: boolean;
  isRepairButton: boolean;
  bobSpeed: number;
  bobAmp: number;
}

const MIN_ZOOM = 0.42;
const MAX_ZOOM = 2.25;
const CHASSIS_SIZE = 64;
const CHASSIS_HALF = CHASSIS_SIZE * 0.5;

// ARC Raiders × Factorio Opaque Matte Industrial Palette (ZERO neon blur, ZERO glass)
const COLOR_BG = '#121317';
const COLOR_BG_DOT = '#1B1E26';
const COLOR_FLOOR = '#1B1D24';
const COLOR_FLOOR_SHADOW = '#0A0B0F';
const COLOR_FRAME = '#323642';
const COLOR_GRID_LINE = '#252832';
const COLOR_GRID_RIVET = '#353A48';
const COLOR_RULER_BG = '#15171D';
const COLOR_RULER_BORDER = '#2B2F3B';
const COLOR_RULER_TEXT = '#76726A';
const COLOR_RULER_ACTIVE_BG = '#262116';
const COLOR_OUTLINE = '#111216';

const COLOR_CREAM_TEXT = '#ECE2D0';
const COLOR_CREAM_CHASSIS = '#E2D8C6';
const COLOR_CREAM_INSET = '#D4C9B4';
const COLOR_CREAM_BEVEL = '#B5AB97';

const COLOR_GUNMETAL_CHASSIS = '#2C303A';
const COLOR_GUNMETAL_INSET = '#20232B';
const COLOR_GUNMETAL_BEVEL = '#3C4150';

const COLOR_SCORCH_CHASSIS = '#232025';
const COLOR_SCORCH_INSET = '#18161A';

const COLOR_TEAL = '#1FBAC4';
const COLOR_WS_TEAL = '#28B8A8';
const COLOR_REPL_TEAL = '#38A3B8';
const COLOR_ORANGE = '#E86A24';
const COLOR_GOLD = '#F1AA1C';
const COLOR_GOLD_BRIGHT = '#FBC64B';
const COLOR_OCHRE = '#DDA228';
const COLOR_GREEN = '#4FB26B';
const COLOR_GREEN_RAIL = '#2F6642';
const COLOR_YELLOW_RAIL = '#85601A';
const COLOR_RED_RAIL = '#8C2924';
const COLOR_OLIVE = '#638C58';
const COLOR_COBALT = '#4E8EC9';
const COLOR_ROSE = '#D95574';
const COLOR_RED = '#DC3C32';
const COLOR_RED_BRIGHT = '#F2645B';

const COLOR_BELT_HOUSING = '#111318';
const COLOR_BELT_RAIL = '#2D313D';
const COLOR_BELT_BED = '#181A22';
const COLOR_BELT_IDLE = '#5B6275';

const COLOR_PLAQUE_BG = '#14161B';
const COLOR_PLAQUE_BORDER = '#323642';

const ARC_SIGNAL_STRIPES = [COLOR_TEAL, COLOR_GREEN, COLOR_GOLD, COLOR_RED] as const;

const CREAM_CHASSIS_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>([
  'app_server',
  'cdn',
  'cache',
  'object_storage',
  'chunker',
  'dns',
  'monitor',
]);

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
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
  return { r: 236, g: 226, b: 208 };
}

function hexWithAlpha(hex: string, alpha: number): string {
  const { r, g, b } = parseHexRgb(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped.toFixed(3)})`;
}

function getTrafficSignalColor(loadRatio: number): string {
  if (loadRatio >= 0.9) {
    return COLOR_RED;
  }
  if (loadRatio >= 0.65) {
    return COLOR_GOLD;
  }
  return COLOR_GREEN;
}

function evaluateBeltHealth(
  edge: CityEdge,
  sourceNode: CityNode,
  targetNode: CityNode,
): BeltHealthLevel {
  const targetDown = targetNode.status === 'down' || targetNode.status === 'degraded';
  const sourceDown = sourceNode.status === 'down';
  if (
    edge.severed ||
    targetDown ||
    sourceDown ||
    targetNode.loadRatio >= 0.9 ||
    edge.utilization >= 0.88
  ) {
    return 'red';
  }
  if (targetNode.loadRatio >= 0.65 || edge.utilization >= 0.65) {
    return 'yellow';
  }
  if (edge.activePackets > 0 || edge.utilization > 0.02) {
    return 'green';
  }
  return 'idle';
}

function getDefaultBurstLabel(kind: VisualBurst['kind']): string | null {
  switch (kind) {
    case 'split':
      return '4x CHUNK';
    case 'drop':
      return 'DROP';
    case 'block':
      return 'BLOCKED';
    case 'repair':
      return 'ONLINE';
    case 'fault':
      return 'FAULT';
    case 'cache_hit':
      return 'EDGE HIT';
    case 'complete':
      return null;
  }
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
  const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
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

function createPolyline(rawPoints: ScreenPoint[]): BeltPolyline {
  const points: ScreenPoint[] = [];
  for (let i = 0; i < rawPoints.length; i += 1) {
    const pt = rawPoints[i];
    if (points.length === 0) {
      points.push(pt);
    } else {
      const prev = points[points.length - 1];
      if (Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.5) {
        points.push(pt);
      }
    }
  }
  if (points.length === 1) {
    points.push({ x: points[0].x + 1, y: points[0].y });
  }

  const cumLens: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    cumLens.push(total);
  }
  return {
    points,
    cumLens,
    totalLen: Math.max(1, total),
  };
}

function bevelPolylineCorners(pts: ScreenPoint[], bevelPx: number): ScreenPoint[] {
  if (pts.length < 3 || bevelPx <= 0.5) {
    return pts;
  }
  const out: ScreenPoint[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const len1 = Math.hypot(dx1, dy1);

    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const len2 = Math.hypot(dx2, dy2);

    if (len1 < 1 || len2 < 1) {
      out.push(curr);
      continue;
    }

    const b = Math.min(bevelPx, len1 * 0.36, len2 * 0.36);
    out.push({
      x: curr.x - (dx1 / len1) * b,
      y: curr.y - (dy1 / len1) * b,
    });
    out.push({
      x: curr.x + (dx2 / len2) * b,
      y: curr.y + (dy2 / len2) * b,
    });
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function samplePolylineAtDist(poly: BeltPolyline, dist: number): PolylineSample {
  const clamped = Math.max(0, Math.min(poly.totalLen, dist));
  const { points, cumLens } = poly;

  let segIdx = 0;
  for (let i = 1; i < cumLens.length; i += 1) {
    if (clamped <= cumLens[i] || i === cumLens.length - 1) {
      segIdx = i - 1;
      break;
    }
  }

  const p0 = points[segIdx];
  const p1 = points[Math.min(points.length - 1, segIdx + 1)];
  const segStart = cumLens[segIdx];
  const segLen = Math.max(0.001, cumLens[segIdx + 1] - segStart);
  const localT = Math.max(0, Math.min(1, (clamped - segStart) / segLen));

  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const d = Math.max(0.001, Math.hypot(dx, dy));
  const ux = dx / d;
  const uy = dy / d;

  return {
    x: p0.x + dx * localT,
    y: p0.y + dy * localT,
    ux,
    uy,
    angle: Math.atan2(uy, ux),
    dist: clamped,
  };
}

function samplePolyline(poly: BeltPolyline, t: number): PolylineSample {
  const clampedT = Math.max(0, Math.min(1, t));
  return samplePolylineAtDist(poly, clampedT * poly.totalLen);
}

function strokePolylinePath(ctx: CanvasRenderingContext2D, points: ScreenPoint[]): void {
  if (points.length < 2) {
    return;
  }
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    ctx.lineTo(points[i].x, points[i].y);
  }
}

/**
 * Builds a crisp orthogonal Factorio conveyor belt path between two grid nodes,
 * dodging obstacles on collinear rows/columns and staggering parallel bus lanes.
 */
function buildOrthogonalBeltRoute(
  fx: number,
  fy: number,
  tx: number,
  ty: number,
  cam: CameraTransform,
  occupiedTiles: ReadonlySet<string>,
  rows: number,
  cols: number,
  laneSlot: number,
  laneCount: number,
  reverseBias: number,
): BeltPolyline {
  const pA = gridToScreen(fx, fy, 0, cam.originX, cam.originY, cam.zoom);
  const pB = gridToScreen(tx, ty, 0, cam.originX, cam.originY, cam.zoom);
  const tilePx = TILE_SIZE * cam.zoom;
  const portInset = (CHASSIS_HALF - 1) * cam.zoom;
  const bevelPx = 9.5 * cam.zoom;

  const centeredSlot = laneCount > 1 ? laneSlot - (laneCount - 1) * 0.5 : 0;
  const portSpreadPx =
    reverseBias !== 0
      ? reverseBias * 8 * cam.zoom
      : Math.max(-11, Math.min(11, centeredSlot * 7)) * cam.zoom;

  // Case 1: Same horizontal row
  if (fy === ty) {
    const dirX = tx >= fx ? 1 : -1;
    const minX = Math.min(fx, tx);
    const maxX = Math.max(fx, tx);
    let blocked = false;
    for (let x = minX + 1; x < maxX; x += 1) {
      if (occupiedTiles.has(`${x},${fy}`)) {
        blocked = true;
        break;
      }
    }

    const start: ScreenPoint = { x: pA.x + dirX * portInset, y: pA.y + portSpreadPx };
    const end: ScreenPoint = { x: pB.x - dirX * portInset, y: pB.y + portSpreadPx };

    if (!blocked) {
      return createPolyline([start, end]);
    }

    // Route neatly around blocking machine via nearest horizontal inter-row corridor
    const detourDir = fy > 0 ? -1 : rows > 1 ? 1 : -1;
    const corridorY = pA.y + detourDir * (tilePx * 0.5 + (reverseBias !== 0 ? reverseBias * 5 * cam.zoom : 0));
    const exitX = pA.x + dirX * (tilePx * 0.48);
    const entryX = pB.x - dirX * (tilePx * 0.48);
    return createPolyline(
      bevelPolylineCorners(
        [
          start,
          { x: exitX, y: start.y },
          { x: exitX, y: corridorY },
          { x: entryX, y: corridorY },
          { x: entryX, y: end.y },
          end,
        ],
        bevelPx,
      ),
    );
  }

  // Case 2: Same vertical column
  if (fx === tx) {
    const dirY = ty >= fy ? 1 : -1;
    const minY = Math.min(fy, ty);
    const maxY = Math.max(fy, ty);
    let blocked = false;
    for (let y = minY + 1; y < maxY; y += 1) {
      if (occupiedTiles.has(`${fx},${y}`)) {
        blocked = true;
        break;
      }
    }

    const start: ScreenPoint = { x: pA.x + portSpreadPx, y: pA.y + dirY * portInset };
    const end: ScreenPoint = { x: pB.x + portSpreadPx, y: pB.y - dirY * portInset };

    if (!blocked) {
      return createPolyline([start, end]);
    }

    const detourDir = fx < cols - 1 ? 1 : -1;
    const corridorX = pA.x + detourDir * (tilePx * 0.5 + (reverseBias !== 0 ? reverseBias * 5 * cam.zoom : 0));
    const exitY = pA.y + dirY * (tilePx * 0.48);
    const entryY = pB.y - dirY * (tilePx * 0.48);
    return createPolyline(
      bevelPolylineCorners(
        [
          start,
          { x: start.x, y: exitY },
          { x: corridorX, y: exitY },
          { x: corridorX, y: entryY },
          { x: end.x, y: entryY },
          end,
        ],
        bevelPx,
      ),
    );
  }

  // Case 3: Different X and Y — Factorio 2-bend orthogonal Z-belt (HVH)
  const dirX = tx > fx ? 1 : -1;
  const start: ScreenPoint = { x: pA.x + dirX * portInset, y: pA.y + portSpreadPx };
  const end: ScreenPoint = { x: pB.x - dirX * portInset, y: pB.y + reverseBias * 7 * cam.zoom };

  // Compute clean bus column for vertical spine, dodging machines when spanning >=2 cols
  const laneSpreadTiles =
    reverseBias !== 0
      ? reverseBias * 0.12
      : Math.max(-0.22, Math.min(0.22, centeredSlot * 0.11));
  let midGx = (fx + tx) * 0.5 + laneSpreadTiles;

  const spanX = Math.abs(tx - fx);
  if (spanX >= 2) {
    const nearestCol = Math.round(midGx);
    const minY = Math.min(fy, ty);
    const maxY = Math.max(fy, ty);
    let colBlocked = false;
    if (nearestCol > Math.min(fx, tx) && nearestCol < Math.max(fx, tx)) {
      for (let y = minY; y <= maxY; y += 1) {
        if (occupiedTiles.has(`${nearestCol},${y}`)) {
          colBlocked = true;
          break;
        }
      }
    }
    if (colBlocked && Math.abs(midGx - nearestCol) < 0.38) {
      const candidateA = nearestCol - 0.5;
      const candidateB = nearestCol + 0.5;
      const minBound = Math.min(fx, tx) + 0.45;
      const maxBound = Math.max(fx, tx) - 0.45;
      if (candidateA >= minBound && candidateA <= maxBound) {
        midGx = candidateA;
      } else if (candidateB >= minBound && candidateB <= maxBound) {
        midGx = candidateB;
      }
    }
  }

  const rawMidX = cam.originX + (midGx + 0.5) * tilePx;
  const minScreenX = Math.min(start.x, end.x) + 4 * cam.zoom;
  const maxScreenX = Math.max(start.x, end.x) - 4 * cam.zoom;
  const midX =
    minScreenX < maxScreenX
      ? Math.max(minScreenX, Math.min(maxScreenX, rawMidX))
      : (start.x + end.x) * 0.5;

  const rawPts: ScreenPoint[] = [
    start,
    { x: midX, y: start.y },
    { x: midX, y: end.y },
    end,
  ];
  return createPolyline(bevelPolylineCorners(rawPts, bevelPx));
}

/**
 * Draws a crisp solid filled triangular arrowhead at (x, y) pointing along `angle`.
 */
function drawSolidArrowhead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  fillColor: string,
  outlineColor = COLOR_OUTLINE,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(size * 0.72, 0);
  ctx.lineTo(-size * 0.58, -size * 0.62);
  ctx.lineTo(-size * 0.32, 0);
  ctx.lineTo(-size * 0.58, size * 0.62);
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = Math.max(1.0, size * 0.14);
  ctx.lineJoin = 'miter';
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws 4 crisp tactical corner brackets framing a tile (used for bottlenecks & warnings).
 */
function drawTileCornerBrackets(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfSpan: number,
  armLen: number,
  color: string,
  lineWidth: number,
): void {
  const x0 = cx - halfSpan;
  const x1 = cx + halfSpan;
  const y0 = cy - halfSpan;
  const y1 = cy + halfSpan;

  ctx.beginPath();
  // Top-left
  ctx.moveTo(x0, y0 + armLen);
  ctx.lineTo(x0, y0);
  ctx.lineTo(x0 + armLen, y0);
  // Top-right
  ctx.moveTo(x1 - armLen, y0);
  ctx.lineTo(x1, y0);
  ctx.lineTo(x1, y0 + armLen);
  // Bottom-right
  ctx.moveTo(x1, y1 - armLen);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x1 - armLen, y1);
  // Bottom-left
  ctx.moveTo(x0 + armLen, y1);
  ctx.lineTo(x0, y1);
  ctx.lineTo(x0, y1 - armLen);

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.stroke();
}

/**
 * Draws a Factorio × ARC Raiders conveyor belt with metallic side rails,
 * animated repeating Green/Yellow/Red chevron arrows, and solid entry arrowhead.
 */
function renderConveyorBelt(
  ctx: CanvasRenderingContext2D,
  edge: CityEdge,
  poly: BeltPolyline,
  health: BeltHealthLevel,
  isHoveredDelete: boolean,
  isConnectedToSelected: boolean,
  zoom: number,
  simVisualTime: number,
  wallTime: number,
): void {
  const housingW = Math.max(9, 15.5 * zoom);
  const railW = Math.max(7.2, 12.6 * zoom);
  const bedW = Math.max(5.2, 9.4 * zoom);

  let railColor = isConnectedToSelected ? '#454B5C' : COLOR_BELT_RAIL;
  let chevronColor = COLOR_BELT_IDLE;
  let headColor = '#6B7285';
  let flowPxPerSec = 5 * zoom;

  if (isHoveredDelete) {
    railColor = COLOR_RED;
    chevronColor = COLOR_RED_BRIGHT;
    headColor = COLOR_RED;
    flowPxPerSec = 0;
  } else if (health === 'red') {
    const flash = Math.sin(wallTime * 9.5) > 0;
    railColor = COLOR_RED_RAIL;
    chevronColor = flash ? COLOR_RED_BRIGHT : COLOR_RED;
    headColor = COLOR_RED;
    flowPxPerSec = edge.severed ? 0 : 7.5 * zoom;
  } else if (health === 'yellow') {
    const pulse = Math.sin(wallTime * 5.2) > 0.25;
    railColor = COLOR_YELLOW_RAIL;
    chevronColor = pulse ? COLOR_GOLD_BRIGHT : COLOR_GOLD;
    headColor = COLOR_GOLD;
    flowPxPerSec = 19 * zoom;
  } else if (health === 'green') {
    railColor = isConnectedToSelected ? COLOR_GREEN : COLOR_GREEN_RAIL;
    chevronColor = COLOR_GREEN;
    headColor = COLOR_GREEN;
    flowPxPerSec = (28 + Math.min(1, edge.utilization) * 18) * zoom;
  }

  // Port flange sockets at start & end
  const startSample = samplePolylineAtDist(poly, 0);
  const endSample = samplePolylineAtDist(poly, poly.totalLen);
  const drawPortSocket = (s: PolylineSample) => {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    const pw = Math.max(4, 6 * zoom);
    const ph = housingW + 2.5 * zoom;
    ctx.fillStyle = '#252933';
    ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
    ctx.strokeStyle = COLOR_OUTLINE;
    ctx.lineWidth = Math.max(1, 1.2 * zoom);
    ctx.strokeRect(-pw * 0.5, -ph * 0.5, pw, ph);
    ctx.restore();
  };
  drawPortSocket(startSample);
  drawPortSocket(endSample);

  // 1. Outer steel housing
  ctx.save();
  ctx.lineJoin = 'bevel';
  ctx.lineCap = 'butt';
  strokePolylinePath(ctx, poly.points);
  ctx.strokeStyle = COLOR_BELT_HOUSING;
  ctx.lineWidth = housingW;
  ctx.stroke();

  // 2. Painted metallic side rails
  strokePolylinePath(ctx, poly.points);
  ctx.strokeStyle = railColor;
  ctx.lineWidth = railW;
  ctx.stroke();

  // 3. Recessed matte rubber belt bed
  strokePolylinePath(ctx, poly.points);
  ctx.strokeStyle = COLOR_BELT_BED;
  ctx.lineWidth = bedW;
  ctx.stroke();
  ctx.restore();

  // Severed conduit special overlay
  if (edge.severed) {
    ctx.save();
    ctx.setLineDash([6 * zoom, 5 * zoom]);
    strokePolylinePath(ctx, poly.points);
    ctx.strokeStyle = COLOR_RED;
    ctx.lineWidth = Math.max(2.2, 2.8 * zoom);
    ctx.stroke();
    ctx.restore();

    const mid = samplePolyline(poly, 0.5);
    const mR = Math.max(6.5, 8 * zoom);
    ctx.fillStyle = COLOR_PLAQUE_BG;
    ctx.strokeStyle = COLOR_RED;
    ctx.lineWidth = 1.6;
    ctx.fillRect(mid.x - mR, mid.y - mR, mR * 2, mR * 2);
    ctx.strokeRect(mid.x - mR, mid.y - mR, mR * 2, mR * 2);

    const xArm = mR * 0.52;
    ctx.beginPath();
    ctx.moveTo(mid.x - xArm, mid.y - xArm);
    ctx.lineTo(mid.x + xArm, mid.y + xArm);
    ctx.moveTo(mid.x + xArm, mid.y - xArm);
    ctx.lineTo(mid.x - xArm, mid.y + xArm);
    ctx.strokeStyle = COLOR_RED;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    return;
  }

  // 4. Bold animated directional chevron arrows (>>>) sliding along the belt
  const spacing = Math.max(13, 18.5 * zoom);
  const phasePx = flowPxPerSec > 0 ? (simVisualTime * flowPxPerSec) % spacing : spacing * 0.5;
  const chevLen = Math.max(3.2, 4.4 * zoom);
  const chevWing = Math.max(2.8, 3.8 * zoom);
  const endMargin = Math.max(10, 14 * zoom);

  ctx.strokeStyle = chevronColor;
  ctx.lineWidth = Math.max(1.75, 2.35 * zoom);
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';

  for (let d = Math.max(5 * zoom, phasePx); d < poly.totalLen - endMargin; d += spacing) {
    const s = samplePolylineAtDist(poly, d);
    const px = -s.uy;
    const py = s.ux;
    ctx.beginPath();
    ctx.moveTo(s.x - s.ux * chevLen + px * chevWing, s.y - s.uy * chevLen + py * chevWing);
    ctx.lineTo(s.x + s.ux * (chevLen * 0.35), s.y + s.uy * (chevLen * 0.35));
    ctx.lineTo(s.x - s.ux * chevLen - px * chevWing, s.y - s.uy * chevLen - py * chevWing);
    ctx.stroke();
  }

  // 5. Bold solid directional arrowhead near target entry port
  const headDist = Math.max(poly.totalLen * 0.5, poly.totalLen - Math.max(7, 9.5 * zoom));
  const headSample = samplePolylineAtDist(poly, headDist);
  drawSolidArrowhead(
    ctx,
    headSample.x,
    headSample.y,
    headSample.angle,
    Math.max(6.2, 8.2 * zoom),
    headColor,
    COLOR_OUTLINE,
  );

  // 6. Delete-edge matte X badge when hovered in delete mode
  if (isHoveredDelete) {
    const mid = samplePolyline(poly, 0.5);
    const badgeR = Math.max(8, 9 * zoom);
    ctx.beginPath();
    ctx.arc(mid.x, mid.y, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = COLOR_PLAQUE_BG;
    ctx.fill();
    ctx.strokeStyle = COLOR_RED;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    const xR = Math.max(3, 3.6 * zoom);
    ctx.beginPath();
    ctx.moveTo(mid.x - xR, mid.y - xR);
    ctx.lineTo(mid.x + xR, mid.y + xR);
    ctx.moveTo(mid.x + xR, mid.y - xR);
    ctx.lineTo(mid.x - xR, mid.y + xR);
    ctx.strokeStyle = COLOR_CREAM_TEXT;
    ctx.lineWidth = 1.7;
    ctx.stroke();
  }
}

/**
 * Draws the distinct top-down mechanical icon inside a Factorio × ARC Raiders machine chassis.
 */
function renderMachineIcon(
  ctx: CanvasRenderingContext2D,
  kind: NodeKind,
  cx: number,
  cy: number,
  r: number,
  zoom: number,
  tier: 1 | 2 | 3,
  loadRatio: number,
  queueRatio: number,
  cacheHitRatio: number,
  blockedCount: number,
  isDown: boolean,
  wallTime: number,
  isGhost: boolean,
): void {
  const lw = Math.max(1.0, 1.45 * zoom);
  const ink = isGhost ? hexWithAlpha(COLOR_CREAM_TEXT, 0.72) : COLOR_OUTLINE;

  ctx.save();
  ctx.translate(cx, cy);

  switch (kind) {
    case 'internet': {
      // Bold Teal globe wireframe + crisp right-pointing ingress arrow
      const gr = r * 0.78;
      ctx.beginPath();
      ctx.arc(-r * 0.14, 0, gr, 0, Math.PI * 2);
      ctx.fillStyle = isDown ? '#1E2128' : '#16282C';
      ctx.fill();
      ctx.strokeStyle = isDown ? '#555A66' : COLOR_TEAL;
      ctx.lineWidth = Math.max(1.4, 1.8 * zoom);
      ctx.stroke();

      // Meridian & equator lines
      ctx.beginPath();
      ctx.ellipse(-r * 0.14, 0, gr * 0.44, gr, 0, 0, Math.PI * 2);
      ctx.moveTo(-r * 0.14 - gr, 0);
      ctx.lineTo(-r * 0.14 + gr, 0);
      ctx.moveTo(-r * 0.14 - gr * 0.85, -gr * 0.48);
      ctx.lineTo(-r * 0.14 + gr * 0.85, -gr * 0.48);
      ctx.moveTo(-r * 0.14 - gr * 0.85, gr * 0.48);
      ctx.lineTo(-r * 0.14 + gr * 0.85, gr * 0.48);
      ctx.strokeStyle = isDown ? '#474C57' : hexWithAlpha(COLOR_TEAL, 0.65);
      ctx.lineWidth = Math.max(0.9, 1.15 * zoom);
      ctx.stroke();

      // Ingress arrow block on right
      drawSolidArrowhead(ctx, r * 0.72, 0, 0, r * 0.56, isDown ? '#6A6E78' : COLOR_TEAL, ink);
      break;
    }

    case 'celebrity_source': {
      // Bold Rose 8-point starburst emitter pad
      const outer = r * 0.92;
      const inner = r * 0.42;
      ctx.beginPath();
      for (let i = 0; i < 16; i += 1) {
        const a = (i * Math.PI) / 8 + wallTime * (isDown ? 0 : 0.45);
        const rad = i % 2 === 0 ? outer : inner;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = isDown ? '#4B3A40' : COLOR_ROSE;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = COLOR_CREAM_TEXT;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.stroke();
      break;
    }

    case 'dns': {
      // Crisp Anycast compass crosshair dish
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
      ctx.fillStyle = '#1E222B';
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Crosshairs + inner ring
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
      ctx.moveTo(-r * 0.84, 0);
      ctx.lineTo(r * 0.84, 0);
      ctx.moveTo(0, -r * 0.84);
      ctx.lineTo(0, r * 0.84);
      ctx.strokeStyle = isDown ? '#4D525E' : COLOR_TEAL;
      ctx.lineWidth = Math.max(1.0, 1.3 * zoom);
      ctx.stroke();

      // Compass pointer diamond
      const spin = isDown ? 0.5 : wallTime * 0.9;
      ctx.save();
      ctx.rotate(spin);
      ctx.beginPath();
      ctx.moveTo(r * 0.68, 0);
      ctx.lineTo(0, -r * 0.22);
      ctx.lineTo(-r * 0.68, 0);
      ctx.lineTo(0, r * 0.22);
      ctx.closePath();
      ctx.fillStyle = isDown ? '#636875' : COLOR_TEAL;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(0.85, 1.0 * zoom);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'cdn': {
      // Concentric Field-Green edge broadcast rings + satellite hub
      const rings = [0.88, 0.58, 0.3];
      for (let i = 0; i < rings.length; i += 1) {
        ctx.beginPath();
        ctx.arc(0, 0, r * rings[i], 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? '#1F2A23' : i === 1 ? '#293D30' : (isDown ? '#5A615C' : COLOR_GREEN);
        ctx.fill();
        ctx.strokeStyle = i === 2 ? ink : (isDown ? '#505753' : COLOR_GREEN);
        ctx.lineWidth = Math.max(1.1, 1.5 * zoom);
        ctx.stroke();
      }
      // 3 directional broadcast spokes
      for (let k = 0; k < 3; k += 1) {
        const a = (k * Math.PI * 2) / 3 - Math.PI / 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32);
        ctx.lineTo(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88);
        ctx.strokeStyle = isDown ? '#505753' : COLOR_GREEN;
        ctx.lineWidth = Math.max(1.2, 1.6 * zoom);
        ctx.stroke();
      }
      break;
    }

    case 'gateway': {
      // Bold Safety-Gold & Black diagonal hazard blast-gate flanking armored WAF shield
      const bw = r * 1.72;
      const bh = r * 1.38;
      ctx.save();
      drawRoundedRectPath(ctx, -bw * 0.5, -bh * 0.5, bw, bh, 3 * zoom);
      ctx.fillStyle = '#181A22';
      ctx.fill();
      ctx.clip();

      // Diagonal Safety-Gold hazard stripes on left & right blast doors
      ctx.strokeStyle = isDown ? '#554B34' : COLOR_GOLD;
      ctx.lineWidth = Math.max(2.6, 3.6 * zoom);
      for (let s = -bw; s <= bw; s += 7.5 * zoom) {
        ctx.beginPath();
        ctx.moveTo(s, -bh);
        ctx.lineTo(s + bh, bh);
        ctx.stroke();
      }
      ctx.restore();

      drawRoundedRectPath(ctx, -bw * 0.5, -bh * 0.5, bw, bh, 3 * zoom);
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Central armored WAF shield plate
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.66);
      ctx.lineTo(r * 0.56, -r * 0.42);
      ctx.lineTo(r * 0.48, r * 0.22);
      ctx.lineTo(0, r * 0.68);
      ctx.lineTo(-r * 0.48, r * 0.22);
      ctx.lineTo(-r * 0.56, -r * 0.42);
      ctx.closePath();
      ctx.fillStyle = isDown ? '#2A2C34' : blockedCount > 0 && Math.sin(wallTime * 8) > 0.3 ? COLOR_GOLD : '#232732';
      ctx.fill();
      ctx.strokeStyle = isDown ? '#555A66' : COLOR_GOLD;
      ctx.lineWidth = Math.max(1.4, 1.8 * zoom);
      ctx.stroke();

      // Inner shield bar
      ctx.fillStyle = isDown ? '#555A66' : COLOR_CREAM_TEXT;
      ctx.fillRect(-r * 0.22, -r * 0.08, r * 0.44, r * 0.16);
      break;
    }

    case 'load_balancer': {
      // 1-to-3 crisp Teal distributor splitter tracks
      const trackColor = isDown ? '#555C66' : '#3BA4B8';
      ctx.strokeStyle = trackColor;
      ctx.lineWidth = Math.max(2.0, 2.8 * zoom);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const yOuts = [-r * 0.56, 0, r * 0.56];
      for (let i = 0; i < yOuts.length; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.82, 0);
        ctx.lineTo(-r * 0.18, 0);
        ctx.lineTo(r * 0.22, yOuts[i]);
        ctx.lineTo(r * 0.74, yOuts[i]);
        ctx.stroke();

        // Crisp mini exit arrows
        drawSolidArrowhead(ctx, r * 0.78, yOuts[i], 0, r * 0.28, trackColor, ink);
      }

      // Central splitter gate box
      const gb = r * 0.38;
      ctx.fillStyle = '#181B22';
      ctx.fillRect(-gb * 0.85, -gb * 0.65, gb * 1.4, gb * 1.3);
      ctx.strokeStyle = trackColor;
      ctx.lineWidth = Math.max(1.2, 1.5 * zoom);
      ctx.strokeRect(-gb * 0.85, -gb * 0.65, gb * 1.4, gb * 1.3);

      // Animated switcher dot
      const activeIdx = Math.floor(wallTime * (2.5 + loadRatio * 4)) % 3;
      ctx.fillStyle = isDown ? '#555A66' : COLOR_CREAM_TEXT;
      ctx.beginPath();
      ctx.arc(-gb * 0.15, (activeIdx - 1) * r * 0.18, Math.max(1.6, 2.2 * zoom), 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'app_server': {
      // Twin vertical server rack blades + horizontal vent louvers + status LEDs
      const bladeW = r * 0.66;
      const bladeH = r * 1.48;
      const gap = r * 0.22;
      const ledColor = isDown ? COLOR_RED : getTrafficSignalColor(loadRatio);

      for (let b = 0; b < 2; b += 1) {
        const bx = b === 0 ? -gap * 0.5 - bladeW : gap * 0.5;
        const by = -bladeH * 0.5;

        drawRoundedRectPath(ctx, bx, by, bladeW, bladeH, 2 * zoom);
        ctx.fillStyle = '#252933';
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = lw;
        ctx.stroke();

        // Horizontal rack blade vent slots
        ctx.strokeStyle = '#3F4554';
        ctx.lineWidth = Math.max(1.0, 1.3 * zoom);
        for (let slot = 0; slot < 4; slot += 1) {
          const sy = by + bladeH * (0.2 + slot * 0.17);
          ctx.beginPath();
          ctx.moveTo(bx + bladeW * 0.18, sy);
          ctx.lineTo(bx + bladeW * 0.82, sy);
          ctx.stroke();
        }

        // Crisp status LED dot on bottom of each blade
        ctx.fillStyle = ledColor;
        ctx.fillRect(bx + bladeW * 0.22, by + bladeH * 0.82, bladeW * 0.56, Math.max(2, 2.8 * zoom));
      }

      // Extra center rack blade badge for Tier 2/3
      if (tier >= 2) {
        ctx.fillStyle = tier === 3 ? COLOR_GOLD : COLOR_TEAL;
        ctx.fillRect(-gap * 0.35, -bladeH * 0.32, gap * 0.7, bladeH * 0.64);
      }
      break;
    }

    case 'ws_gateway': {
      // Twin parallel bi-directional Teal socket rails (⇄)
      const railCol = isDown ? '#555A66' : COLOR_WS_TEAL;
      const yOff = r * 0.38;

      // Top rail -> right
      ctx.strokeStyle = railCol;
      ctx.lineWidth = Math.max(2.1, 2.8 * zoom);
      ctx.beginPath();
      ctx.moveTo(-r * 0.75, -yOff);
      ctx.lineTo(r * 0.55, -yOff);
      ctx.stroke();
      drawSolidArrowhead(ctx, r * 0.7, -yOff, 0, r * 0.38, railCol, ink);

      // Bottom rail <- left
      ctx.beginPath();
      ctx.moveTo(r * 0.75, yOff);
      ctx.lineTo(-r * 0.55, yOff);
      ctx.stroke();
      drawSolidArrowhead(ctx, -r * 0.7, yOff, Math.PI, r * 0.38, COLOR_CREAM_TEXT, ink);

      // Center socket hub bar
      ctx.fillStyle = '#181B22';
      ctx.fillRect(-r * 0.22, -r * 0.68, r * 0.44, r * 1.36);
      ctx.strokeStyle = railCol;
      ctx.lineWidth = Math.max(1.2, 1.5 * zoom);
      ctx.strokeRect(-r * 0.22, -r * 0.68, r * 0.44, r * 1.36);
      break;
    }

    case 'chunker': {
      // Signature Safety-Gold Industrial Slicer / Splitter Bay!
      // Dark input conveyor throat on left
      ctx.fillStyle = '#1A1C24';
      ctx.fillRect(-r * 0.9, -r * 0.36, r * 0.78, r * 0.72);
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.strokeRect(-r * 0.9, -r * 0.36, r * 0.78, r * 0.72);

      // 3 parallel output mini-chutes on right
      const chuteYs = [-r * 0.56, 0, r * 0.56];
      for (let i = 0; i < chuteYs.length; i += 1) {
        ctx.fillStyle = '#1A1C24';
        ctx.fillRect(r * 0.14, chuteYs[i] - r * 0.18, r * 0.78, r * 0.36);
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(0.9, 1.15 * zoom);
        ctx.strokeRect(r * 0.14, chuteYs[i] - r * 0.18, r * 0.78, r * 0.36);

        // Mini gold sliced chunk gliding out
        const slide = ((wallTime * (1.2 + loadRatio * 2) + i * 0.33) % 1) * r * 0.48;
        ctx.fillStyle = isDown ? '#5A5344' : COLOR_GOLD;
        ctx.fillRect(r * 0.22 + slide, chuteYs[i] - r * 0.1, r * 0.2, r * 0.2);
      }

      // Vertical Safety-Gold Slicer Gantry Bridge across center
      ctx.fillStyle = isDown ? '#4E4638' : COLOR_GOLD;
      ctx.fillRect(-r * 0.22, -r * 0.84, r * 0.44, r * 1.68);
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.strokeRect(-r * 0.22, -r * 0.84, r * 0.44, r * 1.68);

      // Animated reciprocating orange/red laser cutter blade across the center slot
      const bladeY = isDown ? 0 : Math.sin(wallTime * (5 + loadRatio * 6)) * r * 0.58;
      ctx.strokeStyle = isDown ? '#444' : COLOR_ORANGE;
      ctx.lineWidth = Math.max(2.0, 2.8 * zoom);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.74);
      ctx.lineTo(0, r * 0.74);
      ctx.stroke();

      ctx.fillStyle = isDown ? '#555' : COLOR_CREAM_TEXT;
      ctx.fillRect(-r * 0.16, bladeY - r * 0.12, r * 0.32, r * 0.24);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.strokeRect(-r * 0.16, bladeY - r * 0.12, r * 0.32, r * 0.24);
      break;
    }

    case 'transcoder': {
      // Heavy charcoal DAG processor with interlocking rotating Orange & Cream gears/turbines
      const drawGear = (gx: number, gy: number, gr: number, teeth: number, angle: number, fill: string) => {
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(angle);
        ctx.beginPath();
        for (let i = 0; i < teeth * 2; i += 1) {
          const a = (i * Math.PI) / teeth;
          const rad = i % 2 === 0 ? gr : gr * 0.72;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(0.95, 1.2 * zoom);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, gr * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = '#181A22';
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };

      const spin = isDown ? 0 : wallTime * (1.2 + loadRatio * 3.0);
      drawGear(-r * 0.34, -r * 0.14, r * 0.56, 8, spin, isDown ? '#53453E' : COLOR_ORANGE);
      drawGear(r * 0.4, r * 0.24, r * 0.44, 6, -spin * 1.33 + 0.3, isDown ? '#5A5650' : COLOR_CREAM_CHASSIS);
      break;
    }

    case 'fanout_worker': {
      // Bold Rose central hub radiating 4 directional fan-out arrow chutes
      const roseCol = isDown ? '#5E454C' : COLOR_ROSE;
      const dirs = [-0.65, -0.22, 0.22, 0.65];
      ctx.strokeStyle = roseCol;
      ctx.lineWidth = Math.max(1.8, 2.3 * zoom);
      for (let i = 0; i < dirs.length; i += 1) {
        const a = dirs[i];
        const ex = Math.cos(a) * r * 0.72;
        const ey = Math.sin(a) * r * 0.72;
        ctx.beginPath();
        ctx.moveTo(-r * 0.35, 0);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        drawSolidArrowhead(ctx, ex + Math.cos(a) * r * 0.14, ey + Math.sin(a) * r * 0.14, a, r * 0.26, roseCol, ink);
      }

      // Hub rotor
      ctx.beginPath();
      ctx.arc(-r * 0.35, 0, r * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = '#1C1E27';
      ctx.fill();
      ctx.strokeStyle = roseCol;
      ctx.lineWidth = Math.max(1.4, 1.8 * zoom);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-r * 0.35, 0, r * 0.14, 0, Math.PI * 2);
      ctx.fillStyle = COLOR_CREAM_TEXT;
      ctx.fill();
      break;
    }

    case 'queue': {
      // Recessed Factorio buffer chest physically showing stacked solid orange/cream cargo squares
      const bw = r * 1.72;
      const bh = r * 1.34;
      ctx.fillStyle = '#15171F';
      ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.strokeRect(-bw * 0.5, -bh * 0.5, bw, bh);

      const cols = 4;
      const rows = 3;
      const totalSlots = cols * rows;
      const filled = Math.max(queueRatio > 0.01 ? 1 : 0, Math.round(queueRatio * totalSlots));
      const pad = 3 * zoom;
      const cellW = (bw - pad * (cols + 1)) / cols;
      const cellH = (bh - pad * (rows + 1)) / rows;

      for (let idx = 0; idx < totalSlots; idx += 1) {
        const c = idx % cols;
        const row = Math.floor(idx / cols);
        const sx = -bw * 0.5 + pad + c * (cellW + pad);
        const sy = -bh * 0.5 + pad + row * (cellH + pad);
        const isFilled = idx < filled;

        ctx.fillStyle = isFilled
          ? isDown
            ? '#52443C'
            : idx % 3 === 0
              ? COLOR_CREAM_CHASSIS
              : COLOR_ORANGE
          : '#232733';
        ctx.fillRect(sx, sy, cellW, cellH);
        if (isFilled) {
          ctx.strokeStyle = ink;
          ctx.lineWidth = Math.max(0.75, 0.9 * zoom);
          ctx.strokeRect(sx, sy, cellW, cellH);
        }
      }
      break;
    }

    case 'cache': {
      // Field-Green RAM memory banks + fast spinning solid hit-rate arc
      const barW = r * 0.24;
      const barH = r * 1.18;
      for (let i = 0; i < 4; i += 1) {
        const bx = -r * 0.72 + i * r * 0.4;
        ctx.fillStyle = '#202624';
        ctx.fillRect(bx, -barH * 0.5, barW, barH);
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(0.9, 1.1 * zoom);
        ctx.strokeRect(bx, -barH * 0.5, barW, barH);

        // Filled green memory bar proportional to hit rate
        const fillH = barH * Math.max(0.25, Math.min(1, cacheHitRatio));
        ctx.fillStyle = isDown ? '#48544B' : COLOR_GREEN;
        ctx.fillRect(bx + 1, barH * 0.5 - fillH + 1, Math.max(1, barW - 2), Math.max(1, fillH - 2));
      }

      // Fast spinning solid arc overlay
      const spin = isDown ? 0 : wallTime * (2.6 + loadRatio * 3.5);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, spin, spin + Math.PI * 1.15);
      ctx.strokeStyle = isDown ? '#505952' : COLOR_GREEN;
      ctx.lineWidth = Math.max(2.0, 2.6 * zoom);
      ctx.lineCap = 'butt';
      ctx.stroke();
      break;
    }

    case 'sql_db':
    case 'read_replica': {
      // Heavy bolted circular steel storage silo tank with painted Cobalt / Teal pressure ring
      const tankCol = isDown ? '#49525E' : kind === 'sql_db' ? COLOR_COBALT : COLOR_REPL_TEAL;

      // Outer heavy steel drum
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.fillStyle = '#222630';
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.3, 1.6 * zoom);
      ctx.stroke();

      // Painted pressure ring
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
      ctx.strokeStyle = tankCol;
      ctx.lineWidth = Math.max(3.2, 4.4 * zoom);
      ctx.stroke();

      // 8 perimeter steel bolt dots
      ctx.fillStyle = '#737A8B';
      for (let b = 0; b < 8; b += 1) {
        const a = (b * Math.PI) / 4;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, Math.max(1.1, 1.45 * zoom), 0, Math.PI * 2);
        ctx.fill();
      }

      // Inner hatch cap + valve cross
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = '#181B22';
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.stroke();

      ctx.strokeStyle = COLOR_CREAM_CHASSIS;
      ctx.lineWidth = Math.max(1.2, 1.5 * zoom);
      ctx.beginPath();
      ctx.moveTo(-r * 0.24, 0);
      ctx.lineTo(r * 0.24, 0);
      ctx.moveTo(0, -r * 0.24);
      ctx.lineTo(0, r * 0.24);
      ctx.stroke();

      if (kind === 'read_replica') {
        // Small follower sync arc indicator
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.47, -Math.PI * 0.7, Math.PI * 0.2);
        ctx.strokeStyle = COLOR_CREAM_TEXT;
        ctx.lineWidth = Math.max(1.1, 1.35 * zoom);
        ctx.stroke();
      }
      break;
    }

    case 'sharded_db': {
      // Crisp 2x2 grid of 4 bolted mini-vault drums with Ochre-Gold caps
      const off = r * 0.44;
      const dr = r * 0.36;

      // Cross bus manifold beneath drums
      ctx.strokeStyle = '#595F6E';
      ctx.lineWidth = Math.max(2.2, 3.0 * zoom);
      ctx.beginPath();
      ctx.moveTo(-off, -off);
      ctx.lineTo(off, off);
      ctx.moveTo(off, -off);
      ctx.lineTo(-off, off);
      ctx.stroke();

      const positions: Array<[number, number]> = [
        [-off, -off],
        [off, -off],
        [-off, off],
        [off, off],
      ];
      for (let i = 0; i < positions.length; i += 1) {
        const [px, py] = positions[i];
        ctx.beginPath();
        ctx.arc(px, py, dr, 0, Math.PI * 2);
        ctx.fillStyle = '#1B1E26';
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = lw;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, dr * 0.62, 0, Math.PI * 2);
        ctx.fillStyle = isDown ? '#594C35' : COLOR_OCHRE;
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(0.85, 1.0 * zoom);
        ctx.stroke();
      }
      break;
    }

    case 'object_storage': {
      // Neat 3-bay cream/tan stacked corrugated shipping-container depot
      const cw = r * 1.68;
      const ch = r * 0.42;
      const ys = [-r * 0.54, 0, r * 0.54];
      const colors = ['#C8A878', '#B89768', '#C8A878'];

      for (let i = 0; i < 3; i += 1) {
        const y = ys[i] - ch * 0.5;
        ctx.fillStyle = isDown ? '#48423A' : colors[i];
        ctx.fillRect(-cw * 0.5, y, cw, ch);
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(1.0, 1.2 * zoom);
        ctx.strokeRect(-cw * 0.5, y, cw, ch);

        // Corrugation ribs
        ctx.strokeStyle = isDown ? '#35312C' : '#8C724D';
        ctx.lineWidth = Math.max(0.8, 1.0 * zoom);
        for (let rx = -cw * 0.34; rx <= cw * 0.35; rx += cw * 0.17) {
          ctx.beginPath();
          ctx.moveTo(rx, y + 1.5);
          ctx.lineTo(rx, y + ch - 1.5);
          ctx.stroke();
        }
      }
      break;
    }

    case 'monitor': {
      // Olive-bezel radar scope with rotating solid Field-Green sweep arm
      const rr = r * 0.86;
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.fillStyle = isDown ? '#2A2F2B' : COLOR_OLIVE;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Dark radar screen
      const sr = rr * 0.78;
      ctx.beginPath();
      ctx.arc(0, 0, sr, 0, Math.PI * 2);
      ctx.fillStyle = '#121B15';
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(0.9, 1.1 * zoom);
      ctx.stroke();

      // Range ring + crosshairs
      ctx.strokeStyle = '#25422E';
      ctx.lineWidth = Math.max(0.8, 1.0 * zoom);
      ctx.beginPath();
      ctx.arc(0, 0, sr * 0.52, 0, Math.PI * 2);
      ctx.moveTo(-sr, 0);
      ctx.lineTo(sr, 0);
      ctx.moveTo(0, -sr);
      ctx.lineTo(0, sr);
      ctx.stroke();

      // Solid rotating Field-Green sweep wedge & arm
      const sweepAngle = isDown ? -0.6 : wallTime * 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, sr * 0.94, sweepAngle - 0.55, sweepAngle);
      ctx.closePath();
      ctx.fillStyle = isDown ? 'rgba(90, 96, 92, 0.25)' : 'rgba(79, 178, 107, 0.28)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(sweepAngle) * sr * 0.94, Math.sin(sweepAngle) * sr * 0.94);
      ctx.strokeStyle = isDown ? '#5B645E' : COLOR_GREEN;
      ctx.lineWidth = Math.max(1.5, 2.0 * zoom);
      ctx.stroke();

      // Blip dot
      if (!isDown) {
        ctx.fillStyle = COLOR_GREEN;
        ctx.beginPath();
        ctx.arc(sr * 0.36, -sr * 0.28, Math.max(1.5, 2.0 * zoom), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }

  ctx.restore();
}

/**
 * Draws a chunky, 100% opaque matte top-down Factorio × ARC Raiders machine tile.
 */
function renderMachineTile(
  ctx: CanvasRenderingContext2D,
  node: CityNode,
  cx: number,
  cy: number,
  zoom: number,
  wallTime: number,
  isSelected: boolean,
  isHovered: boolean,
  isConnectSource: boolean,
  isDeleteHover: boolean,
): void {
  const catalog = NODE_CATALOG[node.kind];
  const isDown = node.status === 'down' || node.status === 'degraded';
  const isRepairing = node.status === 'repairing';
  const isCream = CREAM_CHASSIS_KINDS.has(node.kind);

  const size = CHASSIS_SIZE * zoom;
  const half = size * 0.5;
  const x = cx - half;
  const y = cy - half;
  const rad = Math.max(3, 5 * zoom);

  // 1. Crisp hard cast drop shadow (opaque matte, ZERO blur)
  const shX = Math.max(2, 3.5 * zoom);
  const shY = Math.max(2.5, 4.5 * zoom);
  drawRoundedRectPath(ctx, x + shX, y + shY, size, size, rad);
  ctx.fillStyle = COLOR_FLOOR_SHADOW;
  ctx.fill();

  // 2. Main opaque industrial chassis body
  const baseFill = isDown
    ? COLOR_SCORCH_CHASSIS
    : isCream
      ? COLOR_CREAM_CHASSIS
      : COLOR_GUNMETAL_CHASSIS;
  const insetFill = isDown
    ? COLOR_SCORCH_INSET
    : isCream
      ? COLOR_CREAM_INSET
      : COLOR_GUNMETAL_INSET;
  const bevelCol = isDown
    ? '#2E2A30'
    : isCream
      ? COLOR_CREAM_BEVEL
      : COLOR_GUNMETAL_BEVEL;

  drawRoundedRectPath(ctx, x, y, size, size, rad);
  ctx.fillStyle = baseFill;
  ctx.fill();

  // Bottom machined bevel lip inside chassis
  ctx.save();
  drawRoundedRectPath(ctx, x, y, size, size, rad);
  ctx.clip();

  ctx.fillStyle = bevelCol;
  ctx.fillRect(x, y + size - Math.max(2.5, 3.5 * zoom), size, Math.max(2.5, 3.5 * zoom));

  // 3. Top painted livery stripe (5.5px tall in catalog.accentColor)
  const stripeH = Math.max(4.5, 6.2 * zoom);
  ctx.fillStyle = isDown ? '#4B3A3C' : catalog.accentColor;
  ctx.fillRect(x, y, size, stripeH);
  ctx.fillStyle = COLOR_OUTLINE;
  ctx.fillRect(x, y + stripeH, size, Math.max(1, 1.25 * zoom));

  // Subtle recessed central mechanical bay
  const bayMarginX = 5.5 * zoom;
  const bayTop = y + stripeH + 4 * zoom;
  const gaugeH = Math.max(4.2, 5.5 * zoom);
  const bayBot = y + size - gaugeH - 5.5 * zoom;
  const bayW = size - bayMarginX * 2;
  const bayH = Math.max(12, bayBot - bayTop);

  drawRoundedRectPath(ctx, x + bayMarginX, bayTop, bayW, bayH, 2.5 * zoom);
  ctx.fillStyle = insetFill;
  ctx.fill();
  ctx.strokeStyle = isCream ? '#AEA491' : '#16181F';
  ctx.lineWidth = Math.max(0.8, 1.0 * zoom);
  ctx.stroke();

  // 4. Built-in Bottom Health / Load Gauge Strip
  const gaugeX = x + 5.5 * zoom;
  const gaugeY = y + size - gaugeH - 3 * zoom;
  const gaugeW = size - 11 * zoom;
  ctx.fillStyle = '#111318';
  ctx.fillRect(gaugeX, gaugeY, gaugeW, gaugeH);

  let fillRatio = Math.min(1, Math.max(0, node.loadRatio));
  let fillColor = getTrafficSignalColor(node.loadRatio);
  if (isDown) {
    fillRatio = 1;
    fillColor = COLOR_RED;
  } else if (isRepairing) {
    fillRatio = Math.max(0.08, Math.min(1, node.repairProgress));
    fillColor = COLOR_GREEN;
  }

  if (fillRatio > 0.01) {
    ctx.fillStyle = fillColor;
    ctx.fillRect(gaugeX + 0.75, gaugeY + 0.75, Math.max(1.5, (gaugeW - 1.5) * fillRatio), gaugeH - 1.5);
  }

  // Subtle analog VU meter divider ticks (25%, 50%, 75%)
  ctx.fillStyle = '#111318';
  for (let tick = 1; tick <= 3; tick += 1) {
    ctx.fillRect(gaugeX + gaugeW * (tick * 0.25) - 0.5, gaugeY, 1, gaugeH);
  }

  ctx.restore();

  // 5. Crisp outer structural outline (accented on select / delete / connect / tier-3)
  let outlineColor = COLOR_OUTLINE;
  let outlineWidth = Math.max(1.3, 1.65 * zoom);
  if (isDeleteHover) {
    outlineColor = node.locked ? COLOR_GOLD : COLOR_RED;
    outlineWidth = Math.max(2.0, 2.5 * zoom);
  } else if (isConnectSource) {
    outlineColor = COLOR_TEAL;
    outlineWidth = Math.max(2.0, 2.5 * zoom);
  } else if (isSelected) {
    outlineColor = COLOR_GOLD;
    outlineWidth = Math.max(2.0, 2.4 * zoom);
  } else if (isHovered) {
    outlineColor = COLOR_CREAM_TEXT;
    outlineWidth = Math.max(1.6, 2.0 * zoom);
  }

  drawRoundedRectPath(ctx, x, y, size, size, rad);
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();

  // 6. 4 Tiny Crisp Corner Industrial Rivets
  const rivetOff = 3.2 * zoom;
  const rivetR = Math.max(0.9, 1.25 * zoom);
  ctx.fillStyle = isCream ? '#7C7466' : '#505666';
  const rivets: Array<[number, number]> = [
    [x + rivetOff, y + stripeH + rivetOff],
    [x + size - rivetOff, y + stripeH + rivetOff],
    [x + rivetOff, y + size - gaugeH - 5 * zoom],
    [x + size - rivetOff, y + size - gaugeH - 5 * zoom],
  ];
  for (let i = 0; i < rivets.length; i += 1) {
    ctx.beginPath();
    ctx.arc(rivets[i][0], rivets[i][1], rivetR, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7. Tier Indicator Pips on top-right of livery stripe (non-source nodes)
  if (!catalog.isSource) {
    const pipSz = Math.max(2.4, 3.2 * zoom);
    const pipGap = Math.max(1.4, 2.0 * zoom);
    const pipY = y + (stripeH - pipSz) * 0.5;
    for (let t = 0; t < 3; t += 1) {
      const pipX = x + size - 4 * zoom - (3 - t) * (pipSz + pipGap);
      ctx.fillStyle = t < node.tier ? (node.tier === 3 ? COLOR_GOLD_BRIGHT : COLOR_CREAM_TEXT) : 'rgba(17, 18, 22, 0.45)';
      ctx.fillRect(pipX, pipY, pipSz, pipSz);
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = 0.7;
      ctx.strokeRect(pipX, pipY, pipSz, pipSz);
    }
  }

  // 8. Mechanical Top-Down Icon inside recessed bay
  const bayCenterY = bayTop + bayH * 0.5;
  const iconR = Math.min(bayW, bayH) * 0.44;
  const queueRatio = catalog.maxQueue > 0 ? Math.min(1, node.queueDepth / catalog.maxQueue) : 0;
  const totalCache = node.cacheHits + node.cacheMisses;
  const cacheHitRatio = totalCache > 0 ? node.cacheHits / totalCache : 0.8;

  renderMachineIcon(
    ctx,
    node.kind,
    cx,
    bayCenterY,
    iconR,
    zoom,
    node.tier,
    node.loadRatio,
    queueRatio,
    cacheHitRatio,
    node.blockedCount,
    isDown,
    wallTime,
    false,
  );

  // 9. Downed Hazard X OR Repairing Green Ring Overlay
  if (isDown) {
    const xPad = half * 0.56;
    const pulse = Math.sin(wallTime * 8) > 0;
    ctx.save();
    ctx.lineCap = 'square';
    // Dark outline behind X
    ctx.strokeStyle = COLOR_OUTLINE;
    ctx.lineWidth = Math.max(4.5, 6.2 * zoom);
    ctx.beginPath();
    ctx.moveTo(cx - xPad, bayCenterY - xPad * 0.8);
    ctx.lineTo(cx + xPad, bayCenterY + xPad * 0.8);
    ctx.moveTo(cx + xPad, bayCenterY - xPad * 0.8);
    ctx.lineTo(cx - xPad, bayCenterY + xPad * 0.8);
    ctx.stroke();

    // Vermilion Red / Gold X
    ctx.strokeStyle = pulse ? COLOR_RED : COLOR_GOLD;
    ctx.lineWidth = Math.max(2.4, 3.4 * zoom);
    ctx.stroke();
    ctx.restore();
  } else if (isRepairing) {
    ctx.save();
    const ringR = iconR * 1.02;
    ctx.beginPath();
    ctx.arc(cx, bayCenterY, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.05, node.repairProgress));
    ctx.strokeStyle = COLOR_GREEN;
    ctx.lineWidth = Math.max(2.4, 3.4 * zoom);
    ctx.lineCap = 'butt';
    ctx.stroke();
    ctx.restore();
  }

  // Delete mode crimson wash on hover
  if (isDeleteHover && !node.locked) {
    drawRoundedRectPath(ctx, x, y, size, size, rad);
    ctx.fillStyle = 'rgba(220, 60, 50, 0.24)';
    ctx.fill();
  }
}

/**
 * Determines the floating Green / Yellow / Red downward pointer arrow state for a node.
 */
function getPointerArrowSpec(
  node: CityNode,
  state: SimulationState,
  isSelected: boolean,
  isHovered: boolean,
): PointerArrowSpec | null {
  const catalog = NODE_CATALOG[node.kind];
  const pct = Math.round(node.loadRatio * 100);
  const queueRatio = catalog.maxQueue > 0 ? Math.min(1, node.queueDepth / catalog.maxQueue) : 0;

  if (node.status === 'down') {
    return {
      level: 'red',
      label: 'DOWN · REPAIR',
      compact: false,
      isRepairButton: true,
      bobSpeed: 7.5,
      bobAmp: 3.4,
    };
  }
  if (node.status === 'degraded') {
    return {
      level: 'red',
      label: 'DEGRADED · FIX',
      compact: false,
      isRepairButton: true,
      bobSpeed: 6.5,
      bobAmp: 3.0,
    };
  }

  const isPrimaryBottleneck = state.telemetry.bottleneckNodeId === node.id;
  const isTruckJam =
    node.kind === 'app_server' &&
    state.telemetry.totalTrucksJammed > 0 &&
    node.droppedCount > 0 &&
    node.loadRatio >= 0.72;

  if (isTruckJam) {
    return {
      level: 'red',
      label: `JAMMED ${pct}%`,
      compact: false,
      isRepairButton: false,
      bobSpeed: 8.5,
      bobAmp: 3.6,
    };
  }

  if (node.loadRatio >= 0.9 || (isPrimaryBottleneck && node.loadRatio >= 0.78)) {
    return {
      level: 'red',
      label: isPrimaryBottleneck ? `BOTTLENECK ${pct}%` : `OVERLOAD ${pct}%`,
      compact: false,
      isRepairButton: false,
      bobSpeed: 8.0,
      bobAmp: 3.4,
    };
  }

  if (node.status === 'repairing') {
    return {
      level: 'green',
      label: `REPAIR ${Math.round(node.repairProgress * 100)}%`,
      compact: false,
      isRepairButton: false,
      bobSpeed: 4.0,
      bobAmp: 2.0,
    };
  }

  if (node.loadRatio >= 0.65 || queueRatio >= 0.65) {
    const label =
      queueRatio >= 0.65 && node.loadRatio < 0.72
        ? `QUEUE ${Math.round(queueRatio * 100)}%`
        : `BUSY ${pct}%`;
    return {
      level: 'yellow',
      label,
      compact: false,
      isRepairButton: false,
      bobSpeed: 4.8,
      bobAmp: 2.2,
    };
  }

  // Healthy active machines get a crisp Signal-Green pointer arrow (compact chevron normally, pill when hovered/selected)
  if (!catalog.isSource && (node.loadRatio >= 0.04 || node.processedCount > 0)) {
    if (isSelected || isHovered) {
      return {
        level: 'green',
        label: `OK ${pct}%`,
        compact: false,
        isRepairButton: false,
        bobSpeed: 3.0,
        bobAmp: 1.4,
      };
    }
    return {
      level: 'green',
      label: null,
      compact: true,
      isRepairButton: false,
      bobSpeed: 2.8,
      bobAmp: 1.4,
    };
  }

  return null;
}

/**
 * Draws the crisp floating Green / Yellow / Red downward pointer arrow badge above a machine,
 * returning its screen bounding box when interactive (e.g., clickable repair badge).
 */
function renderPointerArrowBadge(
  ctx: CanvasRenderingContext2D,
  spec: PointerArrowSpec,
  cx: number,
  chassisTopY: number,
  zoom: number,
  wallTime: number,
  isRepairHovered: boolean,
): RectBox | undefined {
  const bob = Math.sin(wallTime * spec.bobSpeed) * spec.bobAmp * Math.min(1.2, Math.max(0.7, zoom));
  const tipY = chassisTopY - Math.max(4, 5 * zoom) - Math.abs(bob);

  const bgColor =
    spec.level === 'red'
      ? isRepairHovered
        ? COLOR_RED_BRIGHT
        : COLOR_RED
      : spec.level === 'yellow'
        ? COLOR_GOLD
        : COLOR_GREEN;
  const textColor = spec.level === 'red' ? COLOR_CREAM_TEXT : '#111216';

  // Compact green downward chevron arrow for healthy running machines (keeps factory floor super clean!)
  if (spec.compact || !spec.label) {
    const w = Math.max(9.5, 11.5 * Math.min(1.2, zoom));
    const h = Math.max(6.5, 7.5 * Math.min(1.2, zoom));

    // Hard drop shadow
    ctx.beginPath();
    ctx.moveTo(cx + 1.5, tipY + 1.5);
    ctx.lineTo(cx - w * 0.5 + 1.5, tipY - h + 1.5);
    ctx.lineTo(cx + w * 0.5 + 1.5, tipY - h + 1.5);
    ctx.closePath();
    ctx.fillStyle = COLOR_FLOOR_SHADOW;
    ctx.fill();

    // Solid green downward triangle pointer
    ctx.beginPath();
    ctx.moveTo(cx, tipY);
    ctx.lineTo(cx - w * 0.5, tipY - h);
    ctx.lineTo(cx + w * 0.5, tipY - h);
    ctx.closePath();
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.strokeStyle = COLOR_OUTLINE;
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'miter';
    ctx.stroke();
    return undefined;
  }

  // Full industrial pointer badge + integrated downward triangle arrow (▼)
  const fontSize = Math.max(8.5, Math.round(9.5 * Math.min(1.12, Math.max(0.85, zoom))));
  ctx.font = `800 ${fontSize}px "JetBrains Mono", monospace`;
  const textW = ctx.measureText(spec.label).width;
  const padX = Math.max(6, 7.5 * Math.min(1.1, zoom));
  const pillW = textW + padX * 2;
  const pillH = Math.max(17, fontSize + 8);
  const arrowH = Math.max(6, 7 * Math.min(1.15, zoom));
  const arrowHalfW = Math.max(5, 6 * Math.min(1.15, zoom));

  const px = cx - pillW * 0.5;
  const py = tipY - arrowH - pillH;

  // Hard offset drop shadow (zero blur)
  ctx.fillStyle = COLOR_FLOOR_SHADOW;
  drawRoundedRectPath(ctx, px + 2, py + 2.5, pillW, pillH, 2.5);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 2, tipY + 2.5);
  ctx.lineTo(cx - arrowHalfW + 2, py + pillH + 2.5);
  ctx.lineTo(cx + arrowHalfW + 2, py + pillH + 2.5);
  ctx.closePath();
  ctx.fill();

  // Unified pointer badge shape (pill + downward triangle pointer)
  const r = 2.5;
  ctx.beginPath();
  ctx.moveTo(px + r, py);
  ctx.lineTo(px + pillW - r, py);
  ctx.quadraticCurveTo(px + pillW, py, px + pillW, py + r);
  ctx.lineTo(px + pillW, py + pillH - r);
  ctx.quadraticCurveTo(px + pillW, py + pillH, px + pillW - r, py + pillH);
  ctx.lineTo(cx + arrowHalfW, py + pillH);
  ctx.lineTo(cx, tipY);
  ctx.lineTo(cx - arrowHalfW, py + pillH);
  ctx.lineTo(px + r, py + pillH);
  ctx.quadraticCurveTo(px, py + pillH, px, py + pillH - r);
  ctx.lineTo(px, py + r);
  ctx.quadraticCurveTo(px, py, px + r, py);
  ctx.closePath();

  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.strokeStyle = isRepairHovered ? COLOR_CREAM_TEXT : COLOR_OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.label, cx, py + pillH * 0.5 + 0.5);

  if (spec.isRepairButton) {
    return {
      x: px - 2,
      y: py - 2,
      w: pillW + 4,
      h: pillH + arrowH + 4,
    };
  }
  return undefined;
}

/**
 * Draws an opaque Factorio cargo crate or top-down articulated multi-container freight truck
 * riding dead-center along its orthogonal conveyor belt polyline.
 */
function renderPacketOnBelt(
  ctx: CanvasRenderingContext2D,
  packet: TrafficPacket,
  poly: BeltPolyline,
  zoom: number,
): void {
  const p = 0.05 + Math.max(0, Math.min(1, packet.progress)) * 0.9;
  const head = samplePolyline(poly, p);

  if (packet.kind === 'freight_truck') {
    // Articulated top-down flatbed freight truck: matte putty-cream tractor cab + 3 solid orange/gold containers!
    const trailerStep = Math.max(7.5, 10.6 * zoom);
    const contL = Math.max(6.2, 8.8 * zoom);
    const contW = Math.max(4.8, 6.8 * zoom);
    const trailerColors = [COLOR_ORANGE, COLOR_GOLD, COLOR_ORANGE];

    // Sample cab + 3 trailing containers; smoothly extrapolate behind start port while emerging from bay
    const startS = samplePolylineAtDist(poly, 0);
    const samples: PolylineSample[] = [head];
    for (let t = 1; t <= 3; t += 1) {
      const targetDist = head.dist - t * trailerStep;
      if (targetDist >= 0) {
        samples.push(samplePolylineAtDist(poly, targetDist));
      } else {
        samples.push({
          x: startS.x + startS.ux * targetDist,
          y: startS.y + startS.uy * targetDist,
          ux: startS.ux,
          uy: startS.uy,
          angle: startS.angle,
          dist: targetDist,
        });
      }
    }

    // Steel articulated coupler bars connecting cab -> trailers
    ctx.strokeStyle = '#3D4250';
    ctx.lineWidth = Math.max(1.5, 2.1 * zoom);
    ctx.beginPath();
    for (let i = 0; i < samples.length - 1; i += 1) {
      ctx.moveTo(samples[i].x, samples[i].y);
      ctx.lineTo(samples[i + 1].x, samples[i + 1].y);
    }
    ctx.stroke();

    // 3 ribbed shipping containers trailing behind the cab
    for (let t = 3; t >= 1; t -= 1) {
      const s = samples[t];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);

      // Hard drop shadow
      ctx.fillStyle = COLOR_FLOOR_SHADOW;
      ctx.fillRect(-contL * 0.5 + 1.2, -contW * 0.5 + 1.5, contL, contW);

      // Matte container body
      ctx.fillStyle = trailerColors[t - 1];
      ctx.fillRect(-contL * 0.5, -contW * 0.5, contL, contW);

      // Rib lines
      ctx.strokeStyle = 'rgba(17, 18, 22, 0.35)';
      ctx.lineWidth = Math.max(0.7, 0.9 * zoom);
      ctx.beginPath();
      ctx.moveTo(-contL * 0.16, -contW * 0.48);
      ctx.lineTo(-contL * 0.16, contW * 0.48);
      ctx.moveTo(contL * 0.16, -contW * 0.48);
      ctx.lineTo(contL * 0.16, contW * 0.48);
      ctx.stroke();

      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = Math.max(0.95, 1.15 * zoom);
      ctx.strokeRect(-contL * 0.5, -contW * 0.5, contL, contW);
      ctx.restore();
    }

    // Putty-cream tractor cab at front
    const cabL = Math.max(6.8, 9.6 * zoom);
    const cabW = Math.max(5.2, 7.4 * zoom);
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(head.angle);

    ctx.fillStyle = COLOR_FLOOR_SHADOW;
    ctx.fillRect(-cabL * 0.5 + 1.2, -cabW * 0.5 + 1.5, cabL, cabW);

    drawRoundedRectPath(ctx, -cabL * 0.5, -cabW * 0.5, cabL, cabW, 1.8 * zoom);
    ctx.fillStyle = COLOR_CREAM_CHASSIS;
    ctx.fill();
    ctx.strokeStyle = COLOR_OUTLINE;
    ctx.lineWidth = Math.max(1.0, 1.2 * zoom);
    ctx.stroke();

    // Dark windshield bar on cab front
    ctx.fillStyle = '#181B22';
    ctx.fillRect(cabL * 0.08, -cabW * 0.34, cabL * 0.24, cabW * 0.68);

    // Crisp cream headlights on nose
    ctx.fillStyle = COLOR_GOLD_BRIGHT;
    ctx.fillRect(cabL * 0.42, -cabW * 0.36, Math.max(1.2, 1.5 * zoom), Math.max(1.4, 1.8 * zoom));
    ctx.fillRect(cabL * 0.42, cabW * 0.36 - Math.max(1.4, 1.8 * zoom), Math.max(1.2, 1.5 * zoom), Math.max(1.4, 1.8 * zoom));
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(head.angle);

  const sz = Math.max(5.8, 8.2 * zoom);
  const half = sz * 0.5;
  const olw = Math.max(0.9, 1.15 * zoom);

  switch (packet.kind) {
    case 'read': {
      ctx.fillStyle = COLOR_FLOOR_SHADOW;
      ctx.fillRect(-half + 1, -half + 1.2, sz, sz);
      ctx.fillStyle = COLOR_TEAL;
      ctx.fillRect(-half, -half, sz, sz);
      ctx.fillStyle = COLOR_CREAM_TEXT;
      ctx.fillRect(-half + 1.2, -half + 1.2, sz * 0.32, sz * 0.32);
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = olw;
      ctx.strokeRect(-half, -half, sz, sz);
      break;
    }

    case 'write': {
      ctx.fillStyle = COLOR_FLOOR_SHADOW;
      ctx.fillRect(-half + 1, -half + 1.2, sz, sz);
      ctx.fillStyle = COLOR_ORANGE;
      ctx.fillRect(-half, -half, sz, sz);
      ctx.fillStyle = '#181A22';
      ctx.fillRect(-sz * 0.16, -sz * 0.16, sz * 0.32, sz * 0.32);
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = olw;
      ctx.strokeRect(-half, -half, sz, sz);
      break;
    }

    case 'static': {
      const d = sz * 0.64;
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(0, d);
      ctx.lineTo(-d, 0);
      ctx.lineTo(0, -d);
      ctx.closePath();
      ctx.fillStyle = COLOR_GREEN;
      ctx.fill();
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = olw;
      ctx.stroke();
      break;
    }

    case 'chunk': {
      const cs = Math.max(4.6, 6.4 * zoom);
      const ch = cs * 0.5;
      ctx.fillStyle = COLOR_FLOOR_SHADOW;
      ctx.fillRect(-ch + 0.9, -ch + 1.1, cs, cs);
      ctx.fillStyle = COLOR_GOLD;
      ctx.fillRect(-ch, -ch, cs, cs);
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = olw;
      ctx.strokeRect(-ch, -ch, cs, cs);
      break;
    }

    case 'realtime': {
      // Twin paired Teal + Cream crates
      const tw = Math.max(4.0, 5.4 * zoom);
      ctx.fillStyle = COLOR_WS_TEAL;
      ctx.fillRect(-tw * 1.05, -tw * 0.5, tw, tw);
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = Math.max(0.8, 1.0 * zoom);
      ctx.strokeRect(-tw * 1.05, -tw * 0.5, tw, tw);

      ctx.fillStyle = COLOR_CREAM_TEXT;
      ctx.fillRect(tw * 0.08, -tw * 0.5, tw, tw);
      ctx.strokeRect(tw * 0.08, -tw * 0.5, tw, tw);
      break;
    }

    case 'celebrity': {
      // Signal Rose star-crate
      const rOut = sz * 0.72;
      const rIn = sz * 0.34;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4;
        const rad = i % 2 === 0 ? rOut : rIn;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fillStyle = COLOR_ROSE;
      ctx.fill();
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = olw;
      ctx.stroke();

      ctx.fillStyle = COLOR_CREAM_TEXT;
      ctx.fillRect(-1.3 * zoom, -1.3 * zoom, 2.6 * zoom, 2.6 * zoom);
      break;
    }

    case 'payment': {
      // Armored Cream crate with thick Safety-Gold trim band
      const ps = Math.max(6.4, 8.8 * zoom);
      const ph = ps * 0.5;
      ctx.fillStyle = COLOR_FLOOR_SHADOW;
      ctx.fillRect(-ph + 1, -ph + 1.2, ps, ps);

      ctx.fillStyle = COLOR_GOLD;
      ctx.fillRect(-ph, -ph, ps, ps);
      ctx.fillStyle = COLOR_CREAM_TEXT;
      ctx.fillRect(-ph + 1.8 * zoom, -ph + 1.8 * zoom, ps - 3.6 * zoom, ps - 3.6 * zoom);
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = olw;
      ctx.strokeRect(-ph, -ph, ps, ps);
      break;
    }

    case 'attack': {
      // Sharp solid Vermilion-Red hazard arrowhead triangle
      const as = sz * 0.8;
      ctx.beginPath();
      ctx.moveTo(as * 0.85, 0);
      ctx.lineTo(-as * 0.65, -as * 0.68);
      ctx.lineTo(-as * 0.35, 0);
      ctx.lineTo(-as * 0.65, as * 0.68);
      ctx.closePath();
      ctx.fillStyle = COLOR_RED;
      ctx.fill();
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = olw;
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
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
  const cameraRef = useRef<CameraTransform>({ originX: 80, originY: 88, zoom: 0.85 });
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

  const nodeHitsRef = useRef<NodeHitArea[]>([]);
  const edgeHitsRef = useRef<EdgeHitSegment[]>([]);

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

  // Escape key clears canvas-local wire drag or connect anchor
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
    for (let i = hits.length - 1; i >= 0; i -= 1) {
      const h = hits[i];
      if (h.repairPill && pointInRect(sx, sy, h.repairPill)) {
        repairPillNodeId = h.nodeId;
        nodeId = h.nodeId;
        break;
      }
      if (h.wireHandle && Math.hypot(sx - h.wireHandle.x, sy - h.wireHandle.y) <= h.wireHandle.r + 4) {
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

    if (!nodeId && tile) {
      const tileNode = curState.nodes.find((n) => n.gridX === tile.gx && n.gridY === tile.gy);
      if (tileNode) {
        nodeId = tileNode.id;
      }
    }

    // Edge hit test for delete mode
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

  // Cursor-anchored zoom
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

  // Non-passive wheel listener for cursor-anchored zoom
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

      // Right-click without dragging cancels active tool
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
        // Shift+click from an already selected node wires them immediately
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

  // Main 60fps Canvas 2D requestAnimationFrame render loop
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

      // Smooth camera interpolation for Reset View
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
      const speedMult = curState.running ? curState.speed : 0.16;
      simVisualTime += dt * speedMult;

      const dpr = canvas.width / width;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // =========================================================================
      // LAYER 1: MATTE TACTICAL FACTORY FLOOR WITH EXPLICIT X & Y AXIS RULERS
      // =========================================================================
      ctx.fillStyle = COLOR_BG;
      ctx.fillRect(0, 0, width, height);

      // Subtle technical drafting dot matrix in outer void
      const dotSpacing = Math.max(24, Math.round(32 * cam.zoom));
      const dotOffX = ((cam.originX % dotSpacing) + dotSpacing) % dotSpacing;
      const dotOffY = ((cam.originY % dotSpacing) + dotSpacing) % dotSpacing;
      ctx.fillStyle = COLOR_BG_DOT;
      for (let gx = dotOffX; gx < width; gx += dotSpacing) {
        for (let gy = dotOffY; gy < height; gy += dotSpacing) {
          ctx.fillRect(gx - 0.75, gy - 0.75, 1.5, 1.5);
        }
      }

      const cols = curMission.gridCols;
      const rows = curMission.gridRows;
      const tilePx = TILE_SIZE * cam.zoom;
      const boardX = cam.originX;
      const boardY = cam.originY;
      const boardW = cols * tilePx;
      const boardH = rows * tilePx;

      const rulerH = Math.max(19, Math.min(26, 23 * cam.zoom));
      const rulerW = Math.max(24, Math.min(34, 30 * cam.zoom));
      const plateX = boardX - rulerW;
      const plateY = boardY - rulerH;
      const plateW = boardW + rulerW;
      const plateH = boardH + rulerH;

      // Hard solid outer drop shadow beneath factory deck plate (ZERO blur)
      ctx.fillStyle = COLOR_FLOOR_SHADOW;
      ctx.fillRect(plateX + 7 * cam.zoom, plateY + 9 * cam.zoom, plateW, plateH);

      // Matte industrial factory floor plate
      ctx.fillStyle = COLOR_FLOOR;
      ctx.fillRect(boardX, boardY, boardW, boardH);

      // Subtle hovered column & row guide highlight across the factory floor
      if (hover.insideCanvas && hover.tile) {
        ctx.fillStyle = 'rgba(241, 170, 28, 0.035)';
        ctx.fillRect(boardX + hover.tile.gx * tilePx, boardY, tilePx, boardH);
        ctx.fillRect(boardX, boardY + hover.tile.gy * tilePx, boardW, tilePx);
      }

      // Clean orthogonal square grid lines (#252832)
      ctx.strokeStyle = COLOR_GRID_LINE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 0; c <= cols; c += 1) {
        const x = Math.round(boardX + c * tilePx) + 0.5;
        ctx.moveTo(x, boardY);
        ctx.lineTo(x, boardY + boardH);
      }
      for (let r = 0; r <= rows; r += 1) {
        const y = Math.round(boardY + r * tilePx) + 0.5;
        ctx.moveTo(boardX, y);
        ctx.lineTo(boardX + boardW, y);
      }
      ctx.stroke();

      // Subtle machined '+' crosshair rivets at interior grid intersections
      if (cam.zoom >= 0.52) {
        const arm = Math.max(2.2, 3.2 * cam.zoom);
        ctx.strokeStyle = COLOR_GRID_RIVET;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let c = 1; c < cols; c += 1) {
          const ix = boardX + c * tilePx;
          for (let r = 1; r < rows; r += 1) {
            const iy = boardY + r * tilePx;
            ctx.moveTo(ix - arm, iy);
            ctx.lineTo(ix + arm, iy);
            ctx.moveTo(ix, iy - arm);
            ctx.lineTo(ix, iy + arm);
          }
        }
        ctx.stroke();
      }

      // X-Axis Ruler Bar (Top edge: X 00, 01, 02, ...)
      ctx.fillStyle = COLOR_RULER_BG;
      ctx.fillRect(boardX, plateY, boardW, rulerH);
      // Y-Axis Ruler Bar (Left edge: Y 00, 01, ...)
      ctx.fillRect(plateX, boardY, rulerW, boardH);
      // Top-left Origin Corner Block (X/Y)
      ctx.fillStyle = '#12141A';
      ctx.fillRect(plateX, plateY, rulerW, rulerH);

      const rulerFontPx = Math.max(8, Math.min(10.5, Math.round(9.5 * Math.min(1.1, Math.max(0.82, cam.zoom)))));
      ctx.font = `700 ${rulerFontPx}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Origin corner label
      ctx.fillStyle = !curState.running ? COLOR_GOLD : '#8A857C';
      ctx.fillText('X/Y', plateX + rulerW * 0.5, plateY + rulerH * 0.5 + 0.5);

      // X-Axis Column Coordinates
      for (let c = 0; c < cols; c += 1) {
        const cx = boardX + c * tilePx;
        const isColHovered = hover.insideCanvas && hover.tile?.gx === c;

        if (isColHovered) {
          ctx.fillStyle = COLOR_RULER_ACTIVE_BG;
          ctx.fillRect(cx, plateY, tilePx, rulerH);
          ctx.fillStyle = COLOR_GOLD;
          ctx.fillRect(cx, boardY - 2, tilePx, 2);
        }

        // Ruler divider tick
        ctx.fillStyle = COLOR_RULER_BORDER;
        ctx.fillRect(Math.round(cx), plateY, 1, rulerH);

        const colStr = c === 0 ? 'X 00' : String(c).padStart(2, '0');
        ctx.fillStyle = isColHovered ? COLOR_GOLD : COLOR_RULER_TEXT;
        ctx.fillText(colStr, cx + tilePx * 0.5, plateY + rulerH * 0.5 + 0.5);
      }

      // Y-Axis Row Coordinates
      for (let r = 0; r < rows; r += 1) {
        const ry = boardY + r * tilePx;
        const isRowHovered = hover.insideCanvas && hover.tile?.gy === r;

        if (isRowHovered) {
          ctx.fillStyle = COLOR_RULER_ACTIVE_BG;
          ctx.fillRect(plateX, ry, rulerW, tilePx);
          ctx.fillStyle = COLOR_GOLD;
          ctx.fillRect(boardX - 2, ry, 2, tilePx);
        }

        ctx.fillStyle = COLOR_RULER_BORDER;
        ctx.fillRect(plateX, Math.round(ry), rulerW, 1);

        const rowStr = r === 0 ? 'Y00' : String(r).padStart(2, '0');
        ctx.fillStyle = isRowHovered ? COLOR_GOLD : COLOR_RULER_TEXT;
        ctx.fillText(rowStr, plateX + rulerW * 0.5, ry + tilePx * 0.5 + 0.5);
      }

      // Inner separator between rulers and floor
      ctx.strokeStyle = COLOR_RULER_BORDER;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plateX, boardY + 0.5);
      ctx.lineTo(boardX + boardW, boardY + 0.5);
      ctx.moveTo(boardX + 0.5, plateY);
      ctx.lineTo(boardX + 0.5, boardY + boardH);
      ctx.stroke();

      // Crisp 2px outer steel frame (switches to Safety Gold #F1AA1C when paused)
      ctx.strokeStyle = !curState.running ? COLOR_GOLD : COLOR_FRAME;
      ctx.lineWidth = 2;
      ctx.strokeRect(plateX, plateY, plateW, plateH);

      // Iconic ARC Raiders 4-Color Cassette Stripe Bar inlaid cleanly along top-left border rim!
      {
        const stripeW = Math.max(10, 14 * Math.min(1.15, cam.zoom));
        const stripeH = Math.max(4, 5 * Math.min(1.15, cam.zoom));
        const tabW = stripeW * ARC_SIGNAL_STRIPES.length + 4;
        const tabH = stripeH + 4;
        const tabX = plateX + 2;
        const tabY = plateY - tabH - 2;

        ctx.fillStyle = '#0E1015';
        ctx.fillRect(tabX, tabY, tabW, tabH);
        ctx.strokeStyle = COLOR_FRAME;
        ctx.lineWidth = 1;
        ctx.strokeRect(tabX, tabY, tabW, tabH);

        for (let s = 0; s < ARC_SIGNAL_STRIPES.length; s += 1) {
          ctx.fillStyle = ARC_SIGNAL_STRIPES[s];
          ctx.fillRect(tabX + 2 + s * stripeW, tabY + 2, stripeW, stripeH);
        }

        // Subtle industrial sector coordinate stamp on top-right rim
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.fillStyle = !curState.running ? COLOR_GOLD : '#5E5B54';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        const coordText =
          hover.insideCanvas && hover.tile
            ? `CURSOR X:${String(hover.tile.gx).padStart(2, '0')} Y:${String(hover.tile.gy).padStart(2, '0')}  ·  FLOOR ${cols}×${rows}`
            : `FACTORY FLOOR · ${cols}×${rows} GRID`;
        ctx.fillText(coordText, plateX + plateW - 2, plateY - 4);
      }

      // Build node lookup & occupied tile set
      const nodeMap = new Map<string, CityNode>();
      const occupiedTiles = new Set<string>();
      for (let i = 0; i < curState.nodes.length; i += 1) {
        const n = curState.nodes[i];
        nodeMap.set(n.id, n);
        occupiedTiles.add(`${n.gridX},${n.gridY}`);
      }

      // =========================================================================
      // GHOST BLUEPRINT OVERLAY (Crisp dashed warm-cream footprints + orthogonal paths)
      // =========================================================================
      if (curShowGhost && curMission.referenceBlueprint) {
        const bpNodes = curMission.referenceBlueprint.nodes;
        const bpEdges = curMission.referenceBlueprint.edges;
        const bpMap = new Map<string, BlueprintNodeSpec>();
        const bpOccupied = new Set<string>();
        for (let i = 0; i < bpNodes.length; i += 1) {
          bpMap.set(bpNodes[i].id, bpNodes[i]);
          bpOccupied.add(`${bpNodes[i].gridX},${bpNodes[i].gridY}`);
        }

        ctx.save();
        // Dashed orthogonal belt routes
        ctx.setLineDash([5 * cam.zoom, 4 * cam.zoom]);
        ctx.lineWidth = Math.max(1.3, 1.8 * cam.zoom);
        ctx.strokeStyle = hexWithAlpha(COLOR_CREAM_TEXT, 0.36);

        for (let i = 0; i < bpEdges.length; i += 1) {
          const be = bpEdges[i];
          const f = bpMap.get(be.from);
          const t = bpMap.get(be.to);
          if (!f || !t) {
            continue;
          }
          const bpPoly = buildOrthogonalBeltRoute(
            f.gridX,
            f.gridY,
            t.gridX,
            t.gridY,
            cam,
            bpOccupied,
            rows,
            cols,
            0,
            1,
            0,
          );
          strokePolylinePath(ctx, bpPoly.points);
          ctx.stroke();

          const midS = samplePolyline(bpPoly, 0.55);
          ctx.save();
          ctx.setLineDash([]);
          drawSolidArrowhead(
            ctx,
            midS.x,
            midS.y,
            midS.angle,
            Math.max(4.5, 5.5 * cam.zoom),
            hexWithAlpha(COLOR_CREAM_TEXT, 0.45),
            COLOR_FLOOR,
          );
          ctx.restore();
        }

        // Dashed warm-cream square machine footprints
        for (let i = 0; i < bpNodes.length; i += 1) {
          const bn = bpNodes[i];
          const existing = curState.nodes.find(
            (n) => n.gridX === bn.gridX && n.gridY === bn.gridY,
          );
          const matched = existing?.kind === bn.kind;
          const pt = gridToScreen(bn.gridX, bn.gridY, 0, cam.originX, cam.originY, cam.zoom);
          const half = CHASSIS_HALF * cam.zoom;
          const wireHex = matched ? COLOR_GREEN : COLOR_CREAM_TEXT;

          ctx.setLineDash([5 * cam.zoom, 3.5 * cam.zoom]);
          drawRoundedRectPath(ctx, pt.x - half, pt.y - half, half * 2, half * 2, 4 * cam.zoom);
          ctx.fillStyle = hexWithAlpha(wireHex, matched ? 0.08 : 0.06);
          ctx.fill();
          ctx.strokeStyle = hexWithAlpha(wireHex, matched ? 0.42 : 0.56);
          ctx.lineWidth = Math.max(1.2, 1.6 * cam.zoom);
          ctx.stroke();

          if (!existing) {
            const ghostMeta = getNodeDisplayMeta(bn.kind, curState.cloudProvider);
            ctx.setLineDash([]);
            ctx.font = `700 ${Math.max(8.5, Math.round(10 * Math.min(1.15, Math.max(0.85, cam.zoom))))}px "JetBrains Mono", monospace`;
            ctx.fillStyle = hexWithAlpha(COLOR_CREAM_TEXT, 0.82);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(ghostMeta.shortLabel, pt.x, pt.y);
          }
        }
        ctx.restore();
      }

      // =========================================================================
      // HOVERED TILE GROUND INDICATOR (SELECT / PLACE PREVIEW)
      // =========================================================================
      if (hover.insideCanvas && hover.tile) {
        const occupant = curState.nodes.find(
          (n) => n.gridX === hover.tile!.gx && n.gridY === hover.tile!.gy,
        );
        const tCenter = gridToScreen(hover.tile.gx, hover.tile.gy, 0, cam.originX, cam.originY, cam.zoom);
        const tHalf = tilePx * 0.47;

        if (curTool.mode === 'place') {
          const valid = !occupant;
          ctx.save();
          ctx.fillStyle = valid ? 'rgba(79, 178, 107, 0.09)' : 'rgba(220, 60, 50, 0.16)';
          ctx.fillRect(tCenter.x - tHalf, tCenter.y - tHalf, tHalf * 2, tHalf * 2);
          ctx.setLineDash([5 * cam.zoom, 3.5 * cam.zoom]);
          ctx.strokeStyle = valid ? COLOR_GOLD : COLOR_RED;
          ctx.lineWidth = Math.max(1.6, 2.0 * cam.zoom);
          ctx.strokeRect(tCenter.x - tHalf, tCenter.y - tHalf, tHalf * 2, tHalf * 2);
          ctx.restore();
        } else if (curTool.mode === 'select' && !occupant) {
          ctx.fillStyle = 'rgba(236, 226, 208, 0.035)';
          ctx.fillRect(tCenter.x - tHalf, tCenter.y - tHalf, tHalf * 2, tHalf * 2);
          ctx.strokeStyle = '#3C414E';
          ctx.lineWidth = 1.1;
          ctx.strokeRect(tCenter.x - tHalf, tCenter.y - tHalf, tHalf * 2, tHalf * 2);
        }
      }

      // =========================================================================
      // LAYER 2: FACTORIO ORTHOGONAL CONVEYOR BELTS WITH GREEN/YELLOW/RED ARROWS
      // =========================================================================
      // Pre-group outgoing edges per source node for crisp staggered parallel lanes
      const outgoingByNode = new Map<string, CityEdge[]>();
      const edgeKeySet = new Set<string>();
      for (let i = 0; i < curState.edges.length; i += 1) {
        const e = curState.edges[i];
        edgeKeySet.add(`${e.from}->${e.to}`);
        const list = outgoingByNode.get(e.from);
        if (list) {
          list.push(e);
        } else {
          outgoingByNode.set(e.from, [e]);
        }
      }

      // Sort sibling outgoing edges deterministically by target Y so belts never cross unnecessarily!
      outgoingByNode.forEach((list) => {
        list.sort((a, b) => {
          const na = nodeMap.get(a.to);
          const nb = nodeMap.get(b.to);
          const ay = na ? na.gridY : 0;
          const by = nb ? nb.gridY : 0;
          if (ay !== by) return ay - by;
          const ax = na ? na.gridX : 0;
          const bx = nb ? nb.gridX : 0;
          return ax - bx;
        });
      });

      const beltRoutes = new Map<string, BeltPolyline>();
      const nextEdgeHits: EdgeHitSegment[] = [];

      for (let i = 0; i < curState.edges.length; i += 1) {
        const edge = curState.edges[i];
        const fromNode = nodeMap.get(edge.from);
        const toNode = nodeMap.get(edge.to);
        if (!fromNode || !toNode) {
          continue;
        }

        const siblings = outgoingByNode.get(edge.from) ?? [edge];
        const laneSlot = siblings.indexOf(edge);
        const hasReverse = edgeKeySet.has(`${edge.to}->${edge.from}`);
        const reverseBias = hasReverse ? (edge.from < edge.to ? -1 : 1) : 0;

        const poly = buildOrthogonalBeltRoute(
          fromNode.gridX,
          fromNode.gridY,
          toNode.gridX,
          toNode.gridY,
          cam,
          occupiedTiles,
          rows,
          cols,
          laneSlot >= 0 ? laneSlot : 0,
          siblings.length,
          reverseBias,
        );
        beltRoutes.set(edge.id, poly);

        for (let s = 0; s < poly.points.length - 1; s += 1) {
          nextEdgeHits.push({
            edgeId: edge.id,
            ax: poly.points[s].x,
            ay: poly.points[s].y,
            bx: poly.points[s + 1].x,
            by: poly.points[s + 1].y,
          });
        }

        const health = evaluateBeltHealth(edge, fromNode, toNode);
        const isHoveredDelete = curTool.mode === 'delete' && hover.edgeId === edge.id;
        const isConnectedToSelected =
          curSelectedId !== null && (edge.from === curSelectedId || edge.to === curSelectedId);

        renderConveyorBelt(
          ctx,
          edge,
          poly,
          health,
          isHoveredDelete,
          isConnectedToSelected,
          cam.zoom,
          simVisualTime,
          wallTime,
        );
      }
      edgeHitsRef.current = nextEdgeHits;

      // =========================================================================
      // CONNECT MODE / QUICK-WIRE RUBBER-BAND ORTHOGONAL BELT PREVIEW
      // =========================================================================
      const liveWireFromId =
        drag.active && drag.mode === 'wire'
          ? drag.wireFromId
          : curTool.mode === 'connect'
            ? localConnectFromRef.current
            : null;

      if (liveWireFromId) {
        const srcNode = nodeMap.get(liveWireFromId);
        if (srcNode) {
          const hoveredTarget =
            hover.nodeId && hover.nodeId !== liveWireFromId ? nodeMap.get(hover.nodeId) : undefined;
          const wireColor = hoveredTarget ? COLOR_GREEN : COLOR_GOLD;

          let previewPoly: BeltPolyline;
          if (hoveredTarget) {
            previewPoly = buildOrthogonalBeltRoute(
              srcNode.gridX,
              srcNode.gridY,
              hoveredTarget.gridX,
              hoveredTarget.gridY,
              cam,
              occupiedTiles,
              rows,
              cols,
              0,
              1,
              0,
            );
          } else {
            const srcCenter = gridToScreen(srcNode.gridX, srcNode.gridY, 0, cam.originX, cam.originY, cam.zoom);
            const dstX = hover.mouseX;
            const dstY = hover.mouseY;
            const midX = (srcCenter.x + dstX) * 0.5;
            const pts =
              Math.abs(dstY - srcCenter.y) < 12 * cam.zoom
                ? [srcCenter, { x: dstX, y: dstY }]
                : bevelPolylineCorners(
                    [srcCenter, { x: midX, y: srcCenter.y }, { x: midX, y: dstY }, { x: dstX, y: dstY }],
                    8 * cam.zoom,
                  );
            previewPoly = createPolyline(pts);
          }

          ctx.save();
          ctx.setLineDash([7 * cam.zoom, 5 * cam.zoom]);
          ctx.lineDashOffset = -wallTime * 34 * cam.zoom;
          ctx.lineJoin = 'bevel';
          strokePolylinePath(ctx, previewPoly.points);
          ctx.strokeStyle = COLOR_OUTLINE;
          ctx.lineWidth = Math.max(4.2, 5.2 * cam.zoom);
          ctx.stroke();

          ctx.strokeStyle = wireColor;
          ctx.lineWidth = Math.max(2.2, 2.8 * cam.zoom);
          ctx.stroke();
          ctx.restore();

          const endS = samplePolylineAtDist(previewPoly, previewPoly.totalLen);
          drawSolidArrowhead(
            ctx,
            endS.x,
            endS.y,
            endS.angle,
            Math.max(7, 9 * cam.zoom),
            wireColor,
            COLOR_OUTLINE,
          );

          if (hoveredTarget) {
            const tc = gridToScreen(hoveredTarget.gridX, hoveredTarget.gridY, 0, cam.originX, cam.originY, cam.zoom);
            drawTileCornerBrackets(
              ctx,
              tc.x,
              tc.y,
              (CHASSIS_HALF + 8) * cam.zoom,
              12 * cam.zoom,
              COLOR_GREEN,
              Math.max(2.0, 2.5 * cam.zoom),
            );
          }
        }
      }

      // =========================================================================
      // LAYER 5 (ON BELTS): OPAQUE FACTORIO CARGO SQUARES & ARTICULATED TRUCKS
      // =========================================================================
      for (let i = 0; i < curState.packets.length; i += 1) {
        const pkt = curState.packets[i];
        let poly = beltRoutes.get(pkt.edgeId);
        if (!poly) {
          const f = nodeMap.get(pkt.fromNodeId);
          const t = nodeMap.get(pkt.toNodeId);
          if (!f || !t) {
            continue;
          }
          const pA = gridToScreen(f.gridX, f.gridY, 0, cam.originX, cam.originY, cam.zoom);
          const pB = gridToScreen(t.gridX, t.gridY, 0, cam.originX, cam.originY, cam.zoom);
          poly = createPolyline([pA, pB]);
        }
        renderPacketOnBelt(ctx, pkt, poly, cam.zoom);
      }

      // =========================================================================
      // LAYER 3: CHUNKY TOP-DOWN FACTORIO × ARC RAIDERS MACHINES
      // =========================================================================
      const nextNodeHits: NodeHitArea[] = [];
      const overlayQueue: Array<{
        node: CityNode;
        cx: number;
        cy: number;
        isSelected: boolean;
        isHovered: boolean;
        pointerSpec: PointerArrowSpec | null;
        hitIndex: number;
      }> = [];

      for (let i = 0; i < curState.nodes.length; i += 1) {
        const node = curState.nodes[i];
        const pos = gridToScreen(node.gridX, node.gridY, 0, cam.originX, cam.originY, cam.zoom);
        const isSelected = curSelectedId === node.id;
        const isHovered = hover.nodeId === node.id;
        const isConnectSource = liveWireFromId === node.id;
        const isDeleteHover = curTool.mode === 'delete' && isHovered;
        const isDown = node.status === 'down' || node.status === 'degraded';

        const pointerSpec = getPointerArrowSpec(node, curState, isSelected, isHovered);

        // Tactical corner brackets around bottleneck / warning / selected tiles
        const bracketHalf = (CHASSIS_HALF + 6.5) * cam.zoom;
        const bracketArm = 11 * cam.zoom;
        if (pointerSpec && pointerSpec.level === 'red') {
          drawTileCornerBrackets(
            ctx,
            pos.x,
            pos.y,
            bracketHalf,
            bracketArm,
            COLOR_RED,
            Math.max(1.8, 2.4 * cam.zoom),
          );
        } else if (pointerSpec && pointerSpec.level === 'yellow') {
          drawTileCornerBrackets(
            ctx,
            pos.x,
            pos.y,
            bracketHalf,
            bracketArm,
            COLOR_GOLD,
            Math.max(1.5, 2.0 * cam.zoom),
          );
        } else if (isSelected) {
          drawTileCornerBrackets(
            ctx,
            pos.x,
            pos.y,
            bracketHalf,
            bracketArm,
            COLOR_GOLD,
            Math.max(1.6, 2.0 * cam.zoom),
          );
        }

        renderMachineTile(
          ctx,
          node,
          pos.x,
          pos.y,
          cam.zoom,
          wallTime,
          isSelected,
          isHovered,
          isConnectSource,
          isDeleteHover,
        );

        const hitHalf = Math.max(22, (CHASSIS_HALF + 4) * cam.zoom);
        const hitBox: RectBox = {
          x: pos.x - hitHalf,
          y: pos.y - hitHalf,
          w: hitHalf * 2,
          h: hitHalf * 2,
        };

        let wireHandle: { x: number; y: number; r: number } | undefined;
        if (isSelected && curTool.mode === 'select' && !isDown) {
          wireHandle = {
            x: pos.x + (CHASSIS_HALF + 7) * cam.zoom,
            y: pos.y,
            r: Math.max(7.5, 9 * Math.min(1.18, cam.zoom)),
          };
        }

        const hitIndex = nextNodeHits.length;
        nextNodeHits.push({
          nodeId: node.id,
          box: hitBox,
          wireHandle,
        });

        overlayQueue.push({
          node,
          cx: pos.x,
          cy: pos.y,
          isSelected,
          isHovered,
          pointerSpec,
          hitIndex,
        });
      }

      // =========================================================================
      // PLACE MODE GHOST MACHINE PREVIEW
      // =========================================================================
      if (curTool.mode === 'place' && hover.insideCanvas && hover.tile) {
        const occupied = occupiedTiles.has(`${hover.tile.gx},${hover.tile.gy}`);
        const pt = gridToScreen(hover.tile.gx, hover.tile.gy, 0, cam.originX, cam.originY, cam.zoom);
        const half = CHASSIS_HALF * cam.zoom;
        const placeMeta = getNodeDisplayMeta(curTool.kind, curState.cloudProvider);

        ctx.save();
        if (!occupied) {
          ctx.globalAlpha = 0.78;
          drawRoundedRectPath(ctx, pt.x - half, pt.y - half, half * 2, half * 2, 5 * cam.zoom);
          ctx.fillStyle = CREAM_CHASSIS_KINDS.has(curTool.kind)
            ? COLOR_CREAM_CHASSIS
            : COLOR_GUNMETAL_CHASSIS;
          ctx.fill();
          ctx.strokeStyle = COLOR_GOLD;
          ctx.lineWidth = Math.max(1.8, 2.2 * cam.zoom);
          ctx.stroke();

          // Top accent livery bar
          ctx.fillStyle = NODE_CATALOG[curTool.kind].accentColor;
          ctx.fillRect(pt.x - half + 1, pt.y - half + 1, half * 2 - 2, Math.max(4, 5.5 * cam.zoom));

          renderMachineIcon(
            ctx,
            curTool.kind,
            pt.x,
            pt.y + 1 * cam.zoom,
            half * 0.54,
            cam.zoom,
            1,
            0.25,
            0.35,
            0.85,
            0,
            false,
            wallTime,
            true,
          );

          ctx.globalAlpha = 1;
          ctx.font = '700 9.5px "JetBrains Mono", monospace';
          const lbl = `${placeMeta.shortLabel} (${hover.tile.gx},${hover.tile.gy})`;
          const lw = ctx.measureText(lbl).width + 12;
          const ly = pt.y + half + 11;
          drawRoundedRectPath(ctx, pt.x - lw * 0.5, ly - 8, lw, 16, 2.5);
          ctx.fillStyle = COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = COLOR_GOLD;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = COLOR_GOLD;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(lbl, pt.x, ly + 0.5);
        } else {
          const xArm = half * 0.45;
          ctx.strokeStyle = COLOR_RED;
          ctx.lineWidth = Math.max(2.6, 3.2 * cam.zoom);
          ctx.beginPath();
          ctx.moveTo(pt.x - xArm, pt.y - xArm);
          ctx.lineTo(pt.x + xArm, pt.y + xArm);
          ctx.moveTo(pt.x + xArm, pt.y - xArm);
          ctx.lineTo(pt.x - xArm, pt.y + xArm);
          ctx.stroke();
        }
        ctx.restore();
      }

      // =========================================================================
      // VISUAL BURSTS (CRISP GEOMETRIC RINGS + SOLID MATTE MICRO-TAGS)
      // =========================================================================
      for (let i = 0; i < curState.bursts.length; i += 1) {
        const burst = curState.bursts[i];
        const maxAge = Math.max(0.1, burst.maxAge);
        const progress = Math.max(0, Math.min(1, burst.age / maxAge));
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const fade = Math.pow(1 - progress, 1.35);
        if (fade <= 0.02) {
          continue;
        }

        const center = gridToScreen(burst.gridX, burst.gridY, 0, cam.originX, cam.originY, cam.zoom);
        const ringR = (18 + easeOut * (burst.kind === 'fault' || burst.kind === 'repair' ? 46 : 30)) * cam.zoom;
        ctx.beginPath();
        ctx.arc(center.x, center.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = hexWithAlpha(burst.color, fade * 0.9);
        ctx.lineWidth = Math.max(1.2, (2.4 - progress * 1.2) * cam.zoom);
        ctx.stroke();

        const tagText = burst.label ?? getDefaultBurstLabel(burst.kind);
        if (tagText) {
          const tagY = center.y - (CHASSIS_HALF + 14 + easeOut * 26) * cam.zoom;
          const fontSize = Math.max(9, Math.round(10 * Math.min(1.15, cam.zoom)));
          ctx.save();
          ctx.globalAlpha = Math.min(1, fade * 1.25);
          ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
          const textW = ctx.measureText(tagText).width;
          const pw = textW + 12;
          const ph = fontSize + 7;

          drawRoundedRectPath(ctx, center.x - pw * 0.5, tagY - ph * 0.5, pw, ph, 2.5);
          ctx.fillStyle = COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = burst.color;
          ctx.lineWidth = 1.3;
          ctx.stroke();

          ctx.fillStyle = burst.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tagText, center.x, tagY + 0.5);
          ctx.restore();
        }
      }

      // =========================================================================
      // LAYER 4 + PLAQUES: GREEN/YELLOW/RED POINTER ARROWS, PLAQUES & QUICK-WIRE
      // =========================================================================
      // Pass A: plaques & quick-wire ports
      for (let i = 0; i < overlayQueue.length; i += 1) {
        const ov = overlayQueue[i];
        const { node, cx, cy, isSelected, isHovered, hitIndex } = ov;
        const catalog = NODE_CATALOG[node.kind];
        const meta = getNodeDisplayMeta(node.kind, curState.cloudProvider);
        const isDown = node.status === 'down' || node.status === 'degraded';
        const chassisHalfPx = CHASSIS_HALF * cam.zoom;

        const plaqueY = cy + chassisHalfPx + Math.max(9, 10.5 * cam.zoom);
        const loadPct = Math.round(node.loadRatio * 100);

        if (isHovered || isSelected) {
          const displayTitle = node.label ?? meta.serviceName;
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
          const ph = 19;
          const px = cx - pw * 0.5;
          const py = plaqueY - ph * 0.5;

          drawRoundedRectPath(ctx, px, py, pw, ph, 2.5);
          ctx.fillStyle = COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = isDown ? COLOR_RED : isSelected ? COLOR_GOLD : COLOR_PLAQUE_BORDER;
          ctx.lineWidth = 1.3;
          ctx.stroke();

          ctx.fillStyle = isDown ? COLOR_RED : getTrafficSignalColor(node.loadRatio);
          ctx.fillRect(px + 4, py + 3.5, 3, ph - 7);

          ctx.fillStyle = COLOR_CREAM_TEXT;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(fullText, px + 11, plaqueY + 0.5);

          if (curTool.mode === 'delete' && isHovered && node.locked) {
            ctx.font = '700 9px "JetBrains Mono", monospace';
            ctx.fillStyle = COLOR_GOLD;
            ctx.textAlign = 'center';
            ctx.fillText('LOCKED SOURCE', cx, plaqueY + 16);
          }
        } else if (cam.zoom >= 0.48) {
          const shortBase = node.tier > 1 ? `${meta.shortLabel}·T${node.tier}` : meta.shortLabel;
          const showPct = !catalog.isSource && (loadPct > 0 || isDown);
          const pctText = isDown ? 'ERR' : `${loadPct}%`;

          ctx.font = '700 9px "JetBrains Mono", monospace';
          const baseW = ctx.measureText(shortBase).width;
          const pctW = showPct ? ctx.measureText(pctText).width + 6 : 0;
          const pw = baseW + pctW + 13;
          const ph = 15.5;
          const px = cx - pw * 0.5;
          const py = plaqueY - ph * 0.5;

          drawRoundedRectPath(ctx, px, py, pw, ph, 2);
          ctx.fillStyle = COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = isDown
            ? COLOR_RED
            : node.loadRatio >= 0.9
              ? COLOR_RED
              : node.loadRatio >= 0.65
                ? COLOR_GOLD
                : COLOR_PLAQUE_BORDER;
          ctx.lineWidth = 1;
          ctx.stroke();

          // Left painted unit accent tab
          ctx.fillStyle = isDown ? COLOR_RED : catalog.accentColor;
          ctx.fillRect(px + 2.5, py + 2.5, 2.5, ph - 5);

          ctx.fillStyle = isDown ? '#F2A39E' : COLOR_CREAM_TEXT;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(shortBase, px + 7.5, plaqueY + 0.5);

          if (showPct) {
            ctx.fillStyle = isDown ? COLOR_RED : getTrafficSignalColor(node.loadRatio);
            ctx.fillText(pctText, px + 7.5 + baseW + 5, plaqueY + 0.5);
          }
        }

        // Quick-wire '+' output handle on selected node
        const hitInfo = nextNodeHits[hitIndex];
        if (hitInfo?.wireHandle) {
          const { x: hx, y: hy, r: hr } = hitInfo.wireHandle;
          const handleHover = hover.wireHandleNodeId === node.id;
          ctx.beginPath();
          ctx.arc(hx, hy, hr, 0, Math.PI * 2);
          ctx.fillStyle = handleHover ? COLOR_TEAL : COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = handleHover ? COLOR_OUTLINE : COLOR_TEAL;
          ctx.lineWidth = 1.7;
          ctx.stroke();

          const plus = hr * 0.45;
          ctx.beginPath();
          ctx.moveTo(hx - plus, hy);
          ctx.lineTo(hx + plus, hy);
          ctx.moveTo(hx, hy - plus);
          ctx.lineTo(hx, hy + plus);
          ctx.strokeStyle = handleHover ? COLOR_OUTLINE : COLOR_CREAM_TEXT;
          ctx.lineWidth = 1.7;
          ctx.stroke();
        }
      }

      // Pass B: Floating Green / Yellow / Red Bottleneck Pointer Arrows (sorted so RED is always on top!)
      const pointerPriority: Record<'green' | 'yellow' | 'red', number> = {
        green: 0,
        yellow: 1,
        red: 2,
      };
      const sortedPointers = overlayQueue
        .filter((ov) => ov.pointerSpec !== null)
        .sort((a, b) => pointerPriority[a.pointerSpec!.level] - pointerPriority[b.pointerSpec!.level]);

      for (let i = 0; i < sortedPointers.length; i += 1) {
        const ov = sortedPointers[i];
        if (!ov.pointerSpec) {
          continue;
        }
        const chassisTopY = ov.cy - CHASSIS_HALF * cam.zoom;
        const isRepairHovered = hover.repairPillNodeId === ov.node.id;
        const repairBox = renderPointerArrowBadge(
          ctx,
          ov.pointerSpec,
          ov.cx,
          chassisTopY,
          cam.zoom,
          wallTime,
          isRepairHovered,
        );
        if (repairBox) {
          nextNodeHits[ov.hitIndex].repairPill = repairBox;
        }
      }

      nodeHitsRef.current = nextNodeHits;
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
              Delete · Click node or belt · Esc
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
          title="Fit factory floor to viewport"
          className="flex h-7 w-7 items-center justify-center rounded-sm text-[#ECE2D0] transition hover:bg-[#252832] hover:text-[#F1AA1C] cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export default IsoCityCanvas;
