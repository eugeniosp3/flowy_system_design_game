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
  label: string;
  isRepairButton: boolean;
}

const MIN_ZOOM = 0.42;
const MAX_ZOOM = 2.25;
const CHASSIS_SIZE = 56;
const CHASSIS_HALF = CHASSIS_SIZE * 0.5;

// Bungie Marathon "Graphic Realism" × Vivid Factorio Signal Palette
const COLOR_VOID = '#090A0D';
const COLOR_FLOOR = '#0F1117';
const COLOR_GRID_LINE = '#1B1F2A';
const COLOR_BOARD_BORDER = '#282D3A';
const COLOR_AXIS_TEXT = '#4B5263';
const COLOR_GROUND_SHADOW = '#050608';
const COLOR_OUTLINE = '#090A0D';

const COLOR_VOLT = '#D8FF00';
const COLOR_CYAN = '#00E5FF';
const COLOR_MINT = '#00E5C3';
const COLOR_SKY = '#0EA5E9';
const COLOR_BLUE = '#3B82F6';
const COLOR_REPL_CYAN = '#06B6D4';
const COLOR_ORANGE = '#FF6B1A';
const COLOR_GREEN = '#22E584';
const COLOR_YELLOW = '#FFD000';
const COLOR_MAGENTA = '#FF3B9A';
const COLOR_RED = '#FF2E4C';
const COLOR_RED_HOVER = '#FF546E';

const COLOR_CHALK = '#F0F1EC';
const COLOR_CHALK_INK = '#111318';
const COLOR_CARBON = '#181B22';
const COLOR_CARBON_INK = '#F4F6F9';
const COLOR_CARBON_RIM = '#353C4D';
const COLOR_DOWN_FILL = '#1C1115';

const COLOR_BELT_HOUSING = '#090A0D';
const COLOR_BELT_BED = '#11131A';
const COLOR_BELT_IDLE_RAIL = '#242934';
const COLOR_BELT_IDLE_CHEV = '#464E61';
const COLOR_GREEN_RAIL = '#14452F';
const COLOR_GREEN_RAIL_ACTIVE = '#1E6E49';
const COLOR_YELLOW_RAIL = '#57480B';
const COLOR_RED_RAIL = '#5C1422';

const COLOR_PLAQUE_BG = '#0E1015';
const COLOR_PLAQUE_BORDER = '#242936';

const CHALK_CHASSIS_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>([
  'dns',
  'cdn',
  'load_balancer',
  'app_server',
  'chunker',
  'cache',
  'object_storage',
  'monitor',
]);

const MARATHON_ACCENTS: Record<NodeKind, string> = {
  internet: COLOR_CYAN,
  celebrity_source: COLOR_MAGENTA,
  dns: COLOR_CYAN,
  cdn: COLOR_GREEN,
  gateway: COLOR_YELLOW,
  load_balancer: COLOR_SKY,
  app_server: COLOR_CHALK_INK,
  ws_gateway: COLOR_MINT,
  chunker: COLOR_YELLOW,
  transcoder: COLOR_ORANGE,
  fanout_worker: COLOR_MAGENTA,
  queue: COLOR_ORANGE,
  cache: COLOR_GREEN,
  sql_db: COLOR_BLUE,
  read_replica: COLOR_REPL_CYAN,
  sharded_db: COLOR_YELLOW,
  object_storage: COLOR_ORANGE,
  monitor: COLOR_GREEN,
};

const BURST_PRIORITY: Record<VisualBurst['kind'], number> = {
  fault: 5,
  drop: 5,
  repair: 4,
  split: 4,
  block: 3,
  cache_hit: 2,
  complete: 1,
};

const ROUTINE_BURST_TAGS: ReadonlySet<string> = new Set(['HIT', 'STORED', 'FAN-OUT']);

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
  return { r: 240, g: 241, b: 236 };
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
    return COLOR_YELLOW;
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
      return 'BLOCK';
    case 'repair':
      return 'ONLINE';
    case 'fault':
      return 'FAULT';
    case 'cache_hit':
      return 'HIT';
    case 'complete':
      return null;
  }
}

function getMarathonBurstColor(burst: VisualBurst): string {
  switch (burst.kind) {
    case 'fault':
    case 'drop':
      return COLOR_RED;
    case 'repair':
    case 'cache_hit':
    case 'complete':
      return COLOR_GREEN;
    case 'split':
      return COLOR_YELLOW;
    case 'block':
      return COLOR_ORANGE;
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
  const portInset = CHASSIS_HALF * cam.zoom;
  const bevelPx = 8.5 * cam.zoom;

  const centeredSlot = laneCount > 1 ? laneSlot - (laneCount - 1) * 0.5 : 0;
  const portSpreadPx =
    reverseBias !== 0
      ? reverseBias * 7.5 * cam.zoom
      : Math.max(-10, Math.min(10, centeredSlot * 7)) * cam.zoom;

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
 * Draws a crisp filled directional chevron polygon (>>) with a 1px contrast outline.
 */
function drawFilledChevron(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  fillColor: string,
  outlineColor = COLOR_OUTLINE,
  alpha = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (alpha < 0.999) {
    ctx.globalAlpha = alpha;
  }
  ctx.beginPath();
  ctx.moveTo(size * 0.58, 0);
  ctx.lineTo(-size * 0.12, -size * 0.62);
  ctx.lineTo(-size * 0.56, -size * 0.62);
  ctx.lineTo(size * 0.1, 0);
  ctx.lineTo(-size * 0.56, size * 0.62);
  ctx.lineTo(-size * 0.12, size * 0.62);
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 1;
  ctx.lineJoin = 'miter';
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a precision slim Marathon × Factorio conveyor belt with vivid filled
 * Green / Yellow / Red directional chevron polygons and a bold solid entry arrowhead.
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
  const housingW = Math.max(8, 12 * zoom);
  const railW = Math.max(6.5, 10 * zoom);
  const bedW = Math.max(4.8, 7.5 * zoom);

  let railColor = isConnectedToSelected ? COLOR_CARBON_RIM : COLOR_BELT_IDLE_RAIL;
  let chevronColor = COLOR_BELT_IDLE_CHEV;
  let chevronAlpha = 1;
  let headColor = COLOR_BELT_IDLE_CHEV;
  let flowPxPerSec = 5 * zoom;

  if (isHoveredDelete) {
    railColor = COLOR_RED;
    chevronColor = COLOR_RED;
    headColor = COLOR_RED;
    flowPxPerSec = 0;
  } else if (health === 'red') {
    railColor = COLOR_RED_RAIL;
    chevronColor = COLOR_RED;
    chevronAlpha = 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(wallTime * 8.5));
    headColor = COLOR_RED;
    flowPxPerSec = edge.severed ? 0 : 8 * zoom;
  } else if (health === 'yellow') {
    railColor = COLOR_YELLOW_RAIL;
    chevronColor = COLOR_YELLOW;
    headColor = COLOR_YELLOW;
    flowPxPerSec = 20 * zoom;
  } else if (health === 'green') {
    railColor = isConnectedToSelected ? COLOR_GREEN_RAIL_ACTIVE : COLOR_GREEN_RAIL;
    chevronColor = COLOR_GREEN;
    headColor = COLOR_GREEN;
    flowPxPerSec = (30 + Math.min(1, edge.utilization) * 18) * zoom;
  }

  // 1. Precision outer housing
  ctx.save();
  ctx.lineJoin = 'bevel';
  ctx.lineCap = 'butt';
  strokePolylinePath(ctx, poly.points);
  ctx.strokeStyle = COLOR_BELT_HOUSING;
  ctx.lineWidth = housingW;
  ctx.stroke();

  // 2. Signal-tinted side rails
  strokePolylinePath(ctx, poly.points);
  ctx.strokeStyle = railColor;
  ctx.lineWidth = railW;
  ctx.stroke();

  // 3. Recessed matte track bed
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
    ctx.lineWidth = Math.max(2, 2.5 * zoom);
    ctx.stroke();
    ctx.restore();

    const mid = samplePolyline(poly, 0.5);
    const mR = Math.max(6, 7.5 * zoom);
    ctx.fillStyle = COLOR_PLAQUE_BG;
    ctx.strokeStyle = COLOR_RED;
    ctx.lineWidth = 1.5;
    ctx.fillRect(mid.x - mR, mid.y - mR, mR * 2, mR * 2);
    ctx.strokeRect(mid.x - mR, mid.y - mR, mR * 2, mR * 2);

    const xArm = mR * 0.5;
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

  // 4. Crisp filled directional chevron polygons sliding along the belt
  const spacing = Math.max(13, 18 * zoom);
  const phasePx = flowPxPerSec > 0 ? (simVisualTime * flowPxPerSec) % spacing : spacing * 0.5;
  const chevSize = Math.max(5.0, 6.8 * zoom);
  const endMargin = Math.max(13, 17 * zoom);

  for (let d = Math.max(6 * zoom, phasePx); d < poly.totalLen - endMargin; d += spacing) {
    const s = samplePolylineAtDist(poly, d);
    drawFilledChevron(
      ctx,
      s.x,
      s.y,
      s.angle,
      chevSize,
      chevronColor,
      COLOR_OUTLINE,
      chevronAlpha,
    );
  }

  // 5. Bold solid directional entry arrowhead near target port
  const headDist = Math.max(poly.totalLen * 0.5, poly.totalLen - Math.max(8, 10.5 * zoom));
  const headSample = samplePolylineAtDist(poly, headDist);
  drawSolidArrowhead(
    ctx,
    headSample.x,
    headSample.y,
    headSample.angle,
    Math.max(7.2, 9.5 * zoom),
    headColor,
    COLOR_OUTLINE,
  );

  // 6. Delete-edge matte X badge when hovered in delete mode
  if (isHoveredDelete) {
    const mid = samplePolyline(poly, 0.5);
    const badgeR = Math.max(7.5, 8.5 * zoom);
    ctx.beginPath();
    ctx.arc(mid.x, mid.y, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = COLOR_PLAQUE_BG;
    ctx.fill();
    ctx.strokeStyle = COLOR_RED;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const xR = Math.max(3, 3.5 * zoom);
    ctx.beginPath();
    ctx.moveTo(mid.x - xR, mid.y - xR);
    ctx.lineTo(mid.x + xR, mid.y + xR);
    ctx.moveTo(mid.x + xR, mid.y - xR);
    ctx.lineTo(mid.x - xR, mid.y + xR);
    ctx.strokeStyle = COLOR_CARBON_INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

/**
 * Draws a crisp 3-5 primitive Swiss graphic-realism geometric icon
 * engineered to read clearly down to 60% zoom on Chalk-White or Matte Carbon blocks.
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
  const isChalk = CHALK_CHASSIS_KINDS.has(kind) && !isDown;
  const baseInk = isDown ? '#5A6273' : isChalk ? COLOR_CHALK_INK : COLOR_CARBON_INK;
  const ink = isGhost ? hexWithAlpha(baseInk, 0.85) : baseInk;
  const accent = isDown ? '#5A6273' : MARATHON_ACCENTS[kind];
  const strokeW = Math.max(1.4, 1.9 * zoom);

  ctx.save();
  ctx.translate(cx, cy);

  switch (kind) {
    case 'internet': {
      // Globe circle + meridian + equator + right ingress triangle (4 primitives)
      const gr = r * 0.72;
      const gx = -r * 0.16;
      ctx.strokeStyle = accent;
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(gx, 0, gr, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = hexWithAlpha(ink, 0.65);
      ctx.lineWidth = Math.max(1.1, 1.4 * zoom);
      ctx.beginPath();
      ctx.ellipse(gx, 0, gr * 0.44, gr, 0, 0, Math.PI * 2);
      ctx.moveTo(gx - gr, 0);
      ctx.lineTo(gx + gr, 0);
      ctx.stroke();

      drawSolidArrowhead(ctx, r * 0.72, 0, 0, r * 0.56, accent, COLOR_OUTLINE);
      break;
    }

    case 'celebrity_source': {
      // Bold 4-point Swiss star polygon + center dot (2 primitives)
      const outer = r * 0.94;
      const inner = r * 0.34;
      const spin = isDown ? 0 : wallTime * 0.4;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4 + spin;
        const rad = i % 2 === 0 ? outer : inner;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
      break;
    }

    case 'dns': {
      // Swiss compass ring + crosshair + rotated cyan diamond needle (4 primitives)
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = hexWithAlpha(ink, 0.35);
      ctx.lineWidth = Math.max(1.0, 1.3 * zoom);
      ctx.beginPath();
      ctx.moveTo(-r * 0.82, 0);
      ctx.lineTo(r * 0.82, 0);
      ctx.moveTo(0, -r * 0.82);
      ctx.lineTo(0, r * 0.82);
      ctx.stroke();

      const spin = isDown ? 0.5 : wallTime * 0.85;
      ctx.save();
      ctx.rotate(spin);
      ctx.beginPath();
      ctx.moveTo(r * 0.7, 0);
      ctx.lineTo(0, -r * 0.24);
      ctx.lineTo(-r * 0.7, 0);
      ctx.lineTo(0, r * 0.24);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.0, 1.2 * zoom);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'cdn': {
      // Bold edge ring + 3 broadcast spokes + solid green core hub (5 primitives)
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.5, 2.0 * zoom);
      ctx.beginPath();
      for (let k = 0; k < 3; k += 1) {
        const a = (k * Math.PI * 2) / 3 - Math.PI / 6;
        ctx.moveTo(Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36);
        ctx.lineTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
      }
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.1, 1.4 * zoom);
      ctx.stroke();
      break;
    }

    case 'gateway': {
      // Flanking gate rails + bold WAF shield + horizontal lock slit (4 primitives)
      const railX = r * 0.78;
      ctx.fillStyle = hexWithAlpha(accent, 0.75);
      ctx.fillRect(-railX - r * 0.14, -r * 0.68, r * 0.14, r * 1.36);
      ctx.fillRect(railX, -r * 0.68, r * 0.14, r * 1.36);

      ctx.beginPath();
      ctx.moveTo(0, -r * 0.78);
      ctx.lineTo(r * 0.6, -r * 0.48);
      ctx.lineTo(r * 0.52, r * 0.24);
      ctx.lineTo(0, r * 0.8);
      ctx.lineTo(-r * 0.52, r * 0.24);
      ctx.lineTo(-r * 0.6, -r * 0.48);
      ctx.closePath();
      const blockFlash = !isDown && blockedCount > 0 && Math.sin(wallTime * 8) > 0.35;
      ctx.fillStyle = blockFlash ? accent : '#222632';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1.6, 2.1 * zoom);
      ctx.stroke();

      ctx.fillStyle = blockFlash ? COLOR_OUTLINE : ink;
      ctx.fillRect(-r * 0.26, -r * 0.1, r * 0.52, r * 0.2);
      break;
    }

    case 'load_balancer': {
      // Clean 1-to-3 geometric fork + left input square + 3 output nodes (5 primitives)
      const yOuts = [-r * 0.58, 0, r * 0.58];
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.6, 2.2 * zoom);
      ctx.lineCap = 'square';
      ctx.beginPath();
      for (let i = 0; i < yOuts.length; i += 1) {
        ctx.moveTo(-r * 0.58, 0);
        ctx.lineTo(-r * 0.1, 0);
        ctx.lineTo(r * 0.28, yOuts[i]);
        ctx.lineTo(r * 0.64, yOuts[i]);
      }
      ctx.stroke();

      // Input node
      const inSz = r * 0.42;
      ctx.fillStyle = accent;
      ctx.fillRect(-r * 0.82, -inSz * 0.5, inSz, inSz);

      // Output nodes with animated active leg
      const activeIdx = Math.floor(wallTime * (2.4 + loadRatio * 4)) % 3;
      const dotR = Math.max(2.1, r * 0.2);
      for (let i = 0; i < yOuts.length; i += 1) {
        ctx.beginPath();
        ctx.arc(r * 0.72, yOuts[i], dotR, 0, Math.PI * 2);
        ctx.fillStyle = !isDown && i === activeIdx ? accent : ink;
        ctx.fill();
      }
      break;
    }

    case 'app_server': {
      // Twin bold Swiss monolith rack bars + crisp status indicator slits (4 primitives, ZERO tiny louvers)
      const barW = r * 0.62;
      const barH = r * 1.48;
      const gap = r * 0.26;
      const ledColor = isDown ? COLOR_RED : getTrafficSignalColor(loadRatio);

      for (let b = 0; b < 2; b += 1) {
        const bx = b === 0 ? -gap * 0.5 - barW : gap * 0.5;
        const by = -barH * 0.5;
        ctx.fillStyle = ink;
        ctx.fillRect(bx, by, barW, barH);

        // Single crisp status bar near bottom of monolith
        ctx.fillStyle = ledColor;
        ctx.fillRect(bx + barW * 0.2, by + barH * 0.72, barW * 0.6, Math.max(2.2, r * 0.22));
      }

      if (tier >= 2 && !isDown) {
        ctx.fillStyle = tier === 3 ? COLOR_YELLOW : COLOR_CYAN;
        ctx.fillRect(-gap * 0.28, -barH * 0.35, gap * 0.56, barH * 0.7);
      }
      break;
    }

    case 'ws_gateway': {
      // Twin bold opposite bi-directional arrows (4 primitives)
      const yOff = r * 0.38;
      ctx.lineWidth = Math.max(2.0, 2.7 * zoom);
      ctx.lineCap = 'butt';

      // Top arrow -> right
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-r * 0.78, -yOff);
      ctx.lineTo(r * 0.36, -yOff);
      ctx.stroke();
      drawSolidArrowhead(ctx, r * 0.62, -yOff, 0, r * 0.44, accent, COLOR_OUTLINE);

      // Bottom arrow <- left
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(r * 0.78, yOff);
      ctx.lineTo(-r * 0.36, yOff);
      ctx.stroke();
      drawSolidArrowhead(ctx, -r * 0.62, yOff, Math.PI, r * 0.44, ink, COLOR_OUTLINE);
      break;
    }

    case 'chunker': {
      // Left solid input monolith + crisp vertical slicer blade + 3 separated output chunks (5 primitives)
      ctx.fillStyle = ink;
      ctx.fillRect(-r * 0.86, -r * 0.42, r * 0.62, r * 0.84);

      // Reciprocating crisp orange slicer bar
      ctx.fillStyle = isDown ? '#5A6273' : COLOR_ORANGE;
      ctx.fillRect(-r * 0.08, -r * 0.82, r * 0.18, r * 1.64);

      // 3 crisp output blocks
      const chunkH = r * 0.36;
      const chunkW = r * 0.56;
      const ys = [-r * 0.6, 0, r * 0.6];
      const pulseIdx = Math.floor(wallTime * (2.5 + loadRatio * 4)) % 3;
      for (let i = 0; i < 3; i += 1) {
        ctx.fillStyle = !isDown && i === pulseIdx ? COLOR_ORANGE : ink;
        ctx.fillRect(r * 0.28, ys[i] - chunkH * 0.5, chunkW, chunkH);
      }
      break;
    }

    case 'transcoder': {
      // Rotating dual-arc ring framing a bold solid Marathon Orange play triangle (3 primitives, ZERO 28-vertex gears)
      const spin = isDown ? 0 : wallTime * (1.5 + loadRatio * 2.8);
      const ringR = r * 0.82;
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.8, 2.3 * zoom);
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(0, 0, ringR, spin, spin + Math.PI * 0.72);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, ringR, spin + Math.PI, spin + Math.PI * 1.72);
      ctx.stroke();

      // Solid play triangle
      ctx.beginPath();
      ctx.moveTo(r * 0.54, 0);
      ctx.lineTo(-r * 0.36, -r * 0.48);
      ctx.lineTo(-r * 0.36, r * 0.48);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      break;
    }

    case 'fanout_worker': {
      // Left hub circle radiating 3 bold fanned arrows (4 primitives)
      const dirs = [-0.56, 0, 0.56];
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1.7, 2.2 * zoom);
      for (let i = 0; i < dirs.length; i += 1) {
        const a = dirs[i];
        const ex = -r * 0.36 + Math.cos(a) * r * 1.04;
        const ey = Math.sin(a) * r * 1.04;
        ctx.beginPath();
        ctx.moveTo(-r * 0.36, 0);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        drawSolidArrowhead(
          ctx,
          ex + Math.cos(a) * r * 0.14,
          ey + Math.sin(a) * r * 0.14,
          a,
          r * 0.34,
          accent,
          COLOR_OUTLINE,
        );
      }

      ctx.beginPath();
      ctx.arc(-r * 0.44, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
      break;
    }

    case 'queue': {
      // Crisp outer frame + 4 bold vertical log partition bars filled by queueRatio (5 primitives)
      const bw = r * 1.66;
      const bh = r * 1.24;
      ctx.strokeStyle = hexWithAlpha(ink, 0.45);
      ctx.lineWidth = Math.max(1.3, 1.6 * zoom);
      ctx.strokeRect(-bw * 0.5, -bh * 0.5, bw, bh);

      const slots = 4;
      const filled = Math.max(queueRatio > 0.01 ? 1 : 0, Math.round(queueRatio * slots));
      const pad = r * 0.14;
      const barW = (bw - pad * (slots + 1)) / slots;
      const barH = bh - pad * 2;
      for (let i = 0; i < slots; i += 1) {
        const sx = -bw * 0.5 + pad + i * (barW + pad);
        ctx.fillStyle = i < filled ? accent : '#262B38';
        ctx.fillRect(sx, -barH * 0.5, barW, barH);
      }
      break;
    }

    case 'cache': {
      // Rotating emerald hit-rate arc + crisp solid lightning bolt (2 primitives)
      const spin = isDown ? 0 : wallTime * (2.4 + loadRatio * 3.2);
      const arcSpan = Math.PI * (0.7 + Math.min(1, Math.max(0.2, cacheHitRatio)) * 0.9);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, spin, spin + arcSpan);
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(2.0, 2.6 * zoom);
      ctx.lineCap = 'butt';
      ctx.stroke();

      // Solid Swiss lightning bolt
      ctx.beginPath();
      ctx.moveTo(r * 0.12, -r * 0.66);
      ctx.lineTo(-r * 0.44, r * 0.08);
      ctx.lineTo(r * 0.02, r * 0.08);
      ctx.lineTo(-r * 0.14, r * 0.66);
      ctx.lineTo(r * 0.44, -r * 0.08);
      ctx.lineTo(-r * 0.02, -r * 0.08);
      ctx.closePath();
      ctx.fillStyle = ink;
      ctx.fill();
      break;
    }

    case 'sql_db': {
      // Bold architectural database cylinder: top cobalt cap + clean side walls + 2 tier dividers (4 primitives)
      const rx = r * 0.72;
      const ry = r * 0.25;
      const topY = -r * 0.54;
      const botY = r * 0.56;

      // Cylinder body outline
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-rx, topY);
      ctx.lineTo(-rx, botY);
      ctx.ellipse(0, botY, rx, ry, 0, Math.PI, 0, true);
      ctx.lineTo(rx, topY);
      ctx.stroke();

      // Mid disc divider
      ctx.beginPath();
      ctx.ellipse(0, 0.04 * r, rx, ry, 0, 0, Math.PI, false);
      ctx.stroke();

      // Top painted cobalt cap
      ctx.beginPath();
      ctx.ellipse(0, topY, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.2, 1.5 * zoom);
      ctx.stroke();
      break;
    }

    case 'read_replica': {
      // Bold teal database disc + crisp circular follower sync arc with arrowhead (3 primitives)
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();

      const arcR = r * 0.78;
      const spin = isDown ? -0.4 : wallTime * 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, arcR, spin, spin + Math.PI * 1.38);
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.8, 2.3 * zoom);
      ctx.lineCap = 'butt';
      ctx.stroke();

      const tipA = spin + Math.PI * 1.38;
      drawSolidArrowhead(
        ctx,
        Math.cos(tipA) * arcR,
        Math.sin(tipA) * arcR,
        tipA + Math.PI * 0.5,
        r * 0.36,
        ink,
        COLOR_OUTLINE,
      );
      break;
    }

    case 'sharded_db': {
      // Crisp 2x2 Swiss quadrant grid of 4 shard blocks (4 primitives)
      const gap = r * 0.22;
      const cell = r * 0.68;
      const coords: Array<[number, number, boolean]> = [
        [-gap * 0.5 - cell, -gap * 0.5 - cell, true],
        [gap * 0.5, -gap * 0.5 - cell, false],
        [-gap * 0.5 - cell, gap * 0.5, false],
        [gap * 0.5, gap * 0.5, true],
      ];
      for (let i = 0; i < coords.length; i += 1) {
        const [sx, sy, isAcc] = coords[i];
        ctx.fillStyle = isAcc ? accent : ink;
        ctx.fillRect(sx, sy, cell, cell);
      }
      break;
    }

    case 'object_storage': {
      // 3 bold clean stacked horizontal vault slabs (3 primitives, ZERO corrugation ribs)
      const cw = r * 1.56;
      const ch = r * 0.36;
      const ys = [-r * 0.54, 0, r * 0.54];
      for (let i = 0; i < 3; i += 1) {
        ctx.fillStyle = i === 0 ? accent : ink;
        ctx.fillRect(-cw * 0.5, ys[i] - ch * 0.5, cw, ch);
      }
      break;
    }

    case 'monitor': {
      // Dark radar disc + inner ring + rotating green sweep arm + blip dot (4 primitives)
      const rr = r * 0.84;
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.fillStyle = COLOR_CHALK_INK;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, rr * 0.52, 0, Math.PI * 2);
      ctx.strokeStyle = '#253A2E';
      ctx.lineWidth = Math.max(1.0, 1.2 * zoom);
      ctx.stroke();

      const sweepAngle = isDown ? -0.6 : wallTime * 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(sweepAngle) * rr * 0.88, Math.sin(sweepAngle) * rr * 0.88);
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1.6, 2.2 * zoom);
      ctx.stroke();

      if (!isDown) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(rr * 0.34, -rr * 0.28, Math.max(1.8, 2.2 * zoom), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }

  ctx.restore();
}

/**
 * Draws a crisp Marathon graphic-realism architectural machine block
 * (Chalk-White #F0F1EC or Matte Carbon #181B22) with flush 3.5px top identity stripe,
 * bold Swiss geometric icon, and single 3.5px bottom status bar.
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
  const isChalk = CHALK_CHASSIS_KINDS.has(node.kind);

  const size = CHASSIS_SIZE * zoom;
  const half = size * 0.5;
  const x = cx - half;
  const y = cy - half;
  const rad = Math.max(1.5, 2 * zoom);

  // 1. Subtle 1.5px ground offset shadow
  const sh = Math.max(1, 1.5 * zoom);
  drawRoundedRectPath(ctx, x + sh, y + sh, size, size, rad);
  ctx.fillStyle = COLOR_GROUND_SHADOW;
  ctx.fill();

  // 2. Main architectural block body (Chalk-White / Matte Carbon / Downed)
  const baseFill = isDown ? COLOR_DOWN_FILL : isChalk ? COLOR_CHALK : COLOR_CARBON;
  drawRoundedRectPath(ctx, x, y, size, size, rad);
  ctx.fillStyle = baseFill;
  ctx.fill();

  // 3. Flush 3.5px top identity color stripe + single 3.5px bottom status bar
  const stripeH = Math.max(2.5, 3.5 * zoom);
  const barH = Math.max(2.5, 3.5 * zoom);

  ctx.save();
  drawRoundedRectPath(ctx, x, y, size, size, rad);
  ctx.clip();

  // Top Marathon identity stripe
  ctx.fillStyle = isDown ? COLOR_RED : MARATHON_ACCENTS[node.kind];
  ctx.fillRect(x, y, size, stripeH);

  // Minimal tier notches ONLY when tier > 1 (non-source nodes)
  if (!catalog.isSource && node.tier > 1) {
    const notchW = Math.max(2.5, 3.2 * zoom);
    const notchH = Math.max(1.5, 2.0 * zoom);
    const notchGap = Math.max(1.5, 2.0 * zoom);
    const notchY = y + stripeH + Math.max(2, 2.5 * zoom);
    const notchColor = isDown ? COLOR_RED : isChalk ? COLOR_CHALK_INK : COLOR_VOLT;
    ctx.fillStyle = notchColor;
    for (let t = 0; t < node.tier; t += 1) {
      const nx = x + size - Math.max(3, 4 * zoom) - (node.tier - t) * (notchW + notchGap) + notchGap;
      ctx.fillRect(nx, notchY, notchW, notchH);
    }
  }

  // Single crisp 3.5px bottom status bar (ZERO VU tick dividers)
  const barY = y + size - barH;
  ctx.fillStyle = '#0B0D12';
  ctx.fillRect(x, barY, size, barH);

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
    ctx.fillRect(x, barY, Math.max(2, size * fillRatio), barH);
  }

  ctx.restore();

  // 4. Crisp structural border / rim
  let outlineColor = isChalk ? COLOR_OUTLINE : COLOR_CARBON_RIM;
  let outlineWidth = isChalk ? Math.max(1, 1.15 * zoom) : Math.max(1.25, 1.5 * zoom);
  if (isDeleteHover) {
    outlineColor = node.locked ? COLOR_YELLOW : COLOR_RED;
    outlineWidth = Math.max(1.8, 2.2 * zoom);
  } else if (isConnectSource) {
    outlineColor = COLOR_CYAN;
    outlineWidth = Math.max(1.8, 2.2 * zoom);
  } else if (isSelected) {
    outlineColor = COLOR_VOLT;
    outlineWidth = Math.max(1.8, 2.2 * zoom);
  } else if (isDown) {
    outlineColor = COLOR_RED;
    outlineWidth = Math.max(1.5, 1.8 * zoom);
  } else if (isHovered) {
    outlineColor = COLOR_CARBON_INK;
    outlineWidth = Math.max(1.4, 1.8 * zoom);
  }

  drawRoundedRectPath(ctx, x, y, size, size, rad);
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();

  // 5. Bold geometric Swiss icon centered cleanly between top stripe and bottom bar
  const innerH = size - stripeH - barH;
  const iconCenterY = y + stripeH + innerH * 0.5;
  const iconR = innerH * 0.36;
  const queueRatio = catalog.maxQueue > 0 ? Math.min(1, node.queueDepth / catalog.maxQueue) : 0;
  const totalCache = node.cacheHits + node.cacheMisses;
  const cacheHitRatio = totalCache > 0 ? node.cacheHits / totalCache : 0.8;

  renderMachineIcon(
    ctx,
    node.kind,
    cx,
    iconCenterY,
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

  // 6. Downed bold red X OR Repairing green progress ring
  if (isDown) {
    const xPad = half * 0.48;
    ctx.save();
    ctx.lineCap = 'square';
    ctx.strokeStyle = COLOR_OUTLINE;
    ctx.lineWidth = Math.max(4.0, 5.2 * zoom);
    ctx.beginPath();
    ctx.moveTo(cx - xPad, iconCenterY - xPad * 0.85);
    ctx.lineTo(cx + xPad, iconCenterY + xPad * 0.85);
    ctx.moveTo(cx + xPad, iconCenterY - xPad * 0.85);
    ctx.lineTo(cx - xPad, iconCenterY + xPad * 0.85);
    ctx.stroke();

    ctx.strokeStyle = COLOR_RED;
    ctx.lineWidth = Math.max(2.2, 3.0 * zoom);
    ctx.stroke();
    ctx.restore();
  } else if (isRepairing) {
    ctx.save();
    const ringR = iconR * 1.04;
    ctx.beginPath();
    ctx.arc(
      cx,
      iconCenterY,
      ringR,
      -Math.PI * 0.5,
      -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.05, node.repairProgress),
    );
    ctx.strokeStyle = COLOR_GREEN;
    ctx.lineWidth = Math.max(2.2, 3.0 * zoom);
    ctx.lineCap = 'butt';
    ctx.stroke();
    ctx.restore();
  }

  // Delete mode crimson wash on hover
  if (isDeleteHover && !node.locked) {
    drawRoundedRectPath(ctx, x, y, size, size, rad);
    ctx.fillStyle = 'rgba(255, 46, 76, 0.22)';
    ctx.fill();
  }
}

/**
 * Determines the floating pointer alert badge for a node.
 * Returns null for normal healthy machines (loadRatio < 0.65) to eliminate visual crowding;
 * only surfaces Red (FIX / JAM / overload%), Yellow (busy% / Q%), or Repairing (%).
 */
function getPointerArrowSpec(
  node: CityNode,
  state: SimulationState,
): PointerArrowSpec | null {
  const catalog = NODE_CATALOG[node.kind];
  const pct = Math.round(node.loadRatio * 100);
  const queueRatio = catalog.maxQueue > 0 ? Math.min(1, node.queueDepth / catalog.maxQueue) : 0;

  if (node.status === 'down' || node.status === 'degraded') {
    return {
      level: 'red',
      label: 'FIX',
      isRepairButton: true,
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
      label: 'JAM',
      isRepairButton: false,
    };
  }

  if (node.loadRatio >= 0.9 || (isPrimaryBottleneck && node.loadRatio >= 0.78)) {
    return {
      level: 'red',
      label: `${pct}%`,
      isRepairButton: false,
    };
  }

  if (node.status === 'repairing') {
    return {
      level: 'green',
      label: `${Math.round(node.repairProgress * 100)}%`,
      isRepairButton: false,
    };
  }

  if (node.loadRatio >= 0.65 || queueRatio >= 0.65) {
    const label =
      queueRatio >= 0.65 && node.loadRatio < 0.72
        ? `Q${Math.round(queueRatio * 100)}%`
        : `${pct}%`;
    return {
      level: 'yellow',
      label,
      isRepairButton: false,
    };
  }

  return null;
}

/**
 * Draws an ultra-terse, compact floating downward pointer pill (max 54px wide, 15px tall)
 * with subtle bob for Red alerts only, returning its clickable hit box when interactive.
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
  const bob = spec.level === 'red' ? Math.abs(Math.sin(wallTime * 7.5)) * 2.4 : 0;
  const tipY = chassisTopY - Math.max(3.5, 4.5 * zoom) - bob;

  const bgColor =
    spec.level === 'red'
      ? isRepairHovered
        ? COLOR_RED_HOVER
        : COLOR_RED
      : spec.level === 'yellow'
        ? COLOR_YELLOW
        : COLOR_GREEN;
  const textColor = spec.level === 'red' ? COLOR_CARBON_INK : COLOR_VOID;

  ctx.font = '800 9px "JetBrains Mono", monospace';
  const textW = ctx.measureText(spec.label).width;
  const pillW = Math.min(54, Math.max(26, textW + 10));
  const pillH = 15;
  const arrowH = 4.5;
  const arrowHalfW = 4;

  const px = cx - pillW * 0.5;
  const py = tipY - arrowH - pillH;
  const r = 2;

  // Subtle ground offset shadow
  ctx.fillStyle = COLOR_GROUND_SHADOW;
  drawRoundedRectPath(ctx, px + 1.5, py + 1.5, pillW, pillH, r);
  ctx.fill();

  // Unified compact pill + downward triangle pointer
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
  ctx.strokeStyle = isRepairHovered ? COLOR_CARBON_INK : COLOR_OUTLINE;
  ctx.lineWidth = 1.15;
  ctx.lineJoin = 'miter';
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.label, cx, py + pillH * 0.5 + 0.5, pillW - 4);

  if (spec.isRepairButton) {
    return {
      x: px - 4,
      y: py - 3,
      w: pillW + 8,
      h: pillH + arrowH + 6,
    };
  }
  return undefined;
}

/**
 * Draws a Marathon-palette cargo packet or articulated multi-container top-down freight truck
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
    // Articulated top-down freight truck: Chalk-White cab + 3 crisp Marathon orange/yellow containers
    const trailerStep = Math.max(7.5, 10.6 * zoom);
    const contL = Math.max(6.2, 8.8 * zoom);
    const contW = Math.max(4.8, 6.8 * zoom);
    const trailerColors = [COLOR_ORANGE, COLOR_YELLOW, COLOR_ORANGE];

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

    // Steel articulated coupler bar
    ctx.strokeStyle = COLOR_AXIS_TEXT;
    ctx.lineWidth = Math.max(1.5, 2.0 * zoom);
    ctx.beginPath();
    for (let i = 0; i < samples.length - 1; i += 1) {
      ctx.moveTo(samples[i].x, samples[i].y);
      ctx.lineTo(samples[i + 1].x, samples[i + 1].y);
    }
    ctx.stroke();

    // 3 shipping containers trailing behind cab
    for (let t = 3; t >= 1; t -= 1) {
      const s = samples[t];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);

      ctx.fillStyle = COLOR_GROUND_SHADOW;
      ctx.fillRect(-contL * 0.5 + 1.2, -contW * 0.5 + 1.4, contL, contW);

      ctx.fillStyle = trailerColors[t - 1];
      ctx.fillRect(-contL * 0.5, -contW * 0.5, contL, contW);

      ctx.strokeStyle = 'rgba(9, 10, 13, 0.35)';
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

    // Chalk-White tractor cab at front
    const cabL = Math.max(6.8, 9.6 * zoom);
    const cabW = Math.max(5.2, 7.4 * zoom);
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(head.angle);

    ctx.fillStyle = COLOR_GROUND_SHADOW;
    ctx.fillRect(-cabL * 0.5 + 1.2, -cabW * 0.5 + 1.4, cabL, cabW);

    drawRoundedRectPath(ctx, -cabL * 0.5, -cabW * 0.5, cabL, cabW, 1.5 * zoom);
    ctx.fillStyle = COLOR_CHALK;
    ctx.fill();
    ctx.strokeStyle = COLOR_OUTLINE;
    ctx.lineWidth = Math.max(1.0, 1.2 * zoom);
    ctx.stroke();

    // Dark windshield bar
    ctx.fillStyle = COLOR_CHALK_INK;
    ctx.fillRect(cabL * 0.08, -cabW * 0.34, cabL * 0.24, cabW * 0.68);

    // Yellow nose headlights
    ctx.fillStyle = COLOR_YELLOW;
    ctx.fillRect(cabL * 0.42, -cabW * 0.36, Math.max(1.2, 1.5 * zoom), Math.max(1.4, 1.8 * zoom));
    ctx.fillRect(
      cabL * 0.42,
      cabW * 0.36 - Math.max(1.4, 1.8 * zoom),
      Math.max(1.2, 1.5 * zoom),
      Math.max(1.4, 1.8 * zoom),
    );
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(head.angle);

  const sz = Math.max(5.6, 8.0 * zoom);
  const half = sz * 0.5;
  const olw = Math.max(0.9, 1.15 * zoom);

  switch (packet.kind) {
    case 'read': {
      ctx.fillStyle = COLOR_GROUND_SHADOW;
      ctx.fillRect(-half + 1, -half + 1.2, sz, sz);
      ctx.fillStyle = COLOR_CYAN;
      ctx.fillRect(-half, -half, sz, sz);
      ctx.fillStyle = COLOR_CHALK;
      ctx.fillRect(-half + 1.2, -half + 1.2, sz * 0.3, sz * 0.3);
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = olw;
      ctx.strokeRect(-half, -half, sz, sz);
      break;
    }

    case 'write': {
      ctx.fillStyle = COLOR_GROUND_SHADOW;
      ctx.fillRect(-half + 1, -half + 1.2, sz, sz);
      ctx.fillStyle = COLOR_ORANGE;
      ctx.fillRect(-half, -half, sz, sz);
      ctx.fillStyle = COLOR_CHALK_INK;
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
      ctx.fillStyle = COLOR_GROUND_SHADOW;
      ctx.fillRect(-ch + 0.9, -ch + 1.1, cs, cs);
      ctx.fillStyle = COLOR_YELLOW;
      ctx.fillRect(-ch, -ch, cs, cs);
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = olw;
      ctx.strokeRect(-ch, -ch, cs, cs);
      break;
    }

    case 'realtime': {
      // Twin paired Cyan + Chalk crates
      const tw = Math.max(4.0, 5.4 * zoom);
      ctx.fillStyle = COLOR_CYAN;
      ctx.fillRect(-tw * 1.05, -tw * 0.5, tw, tw);
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = Math.max(0.8, 1.0 * zoom);
      ctx.strokeRect(-tw * 1.05, -tw * 0.5, tw, tw);

      ctx.fillStyle = COLOR_CHALK;
      ctx.fillRect(tw * 0.08, -tw * 0.5, tw, tw);
      ctx.strokeRect(tw * 0.08, -tw * 0.5, tw, tw);
      break;
    }

    case 'celebrity': {
      // Marathon Magenta 4-point star crate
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
      ctx.fillStyle = COLOR_MAGENTA;
      ctx.fill();
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = olw;
      ctx.stroke();

      ctx.fillStyle = COLOR_CHALK;
      ctx.fillRect(-1.3 * zoom, -1.3 * zoom, 2.6 * zoom, 2.6 * zoom);
      break;
    }

    case 'payment': {
      // Armored Chalk crate with crisp Yellow perimeter band
      const ps = Math.max(6.4, 8.6 * zoom);
      const ph = ps * 0.5;
      ctx.fillStyle = COLOR_GROUND_SHADOW;
      ctx.fillRect(-ph + 1, -ph + 1.2, ps, ps);

      ctx.fillStyle = COLOR_YELLOW;
      ctx.fillRect(-ph, -ph, ps, ps);
      ctx.fillStyle = COLOR_CHALK;
      ctx.fillRect(-ph + 1.8 * zoom, -ph + 1.8 * zoom, ps - 3.6 * zoom, ps - 3.6 * zoom);
      ctx.strokeStyle = COLOR_OUTLINE;
      ctx.lineWidth = olw;
      ctx.strokeRect(-ph, -ph, ps, ps);
      break;
    }

    case 'attack': {
      // Sharp solid Marathon Red hazard arrowhead triangle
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

    // Edge hit test for delete mode (run before full-tile fallback so short belts in 48px corridors hit cleanly)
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

    if (!nodeId && !edgeId && tile) {
      const tileNode = curState.nodes.find((n) => n.gridX === tile.gx && n.gridY === tile.gy);
      if (tileNode) {
        nodeId = tileNode.id;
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
      // LAYER 1: CALM MATTE VOID & SWISS DRAFTING FLOOR
      // =========================================================================
      ctx.fillStyle = COLOR_VOID;
      ctx.fillRect(0, 0, width, height);

      const cols = curMission.gridCols;
      const rows = curMission.gridRows;
      const tilePx = TILE_SIZE * cam.zoom;
      const boardX = cam.originX;
      const boardY = cam.originY;
      const boardW = cols * tilePx;
      const boardH = rows * tilePx;

      // Clean matte obsidian floor (#0F1117)
      ctx.fillStyle = COLOR_FLOOR;
      ctx.fillRect(boardX, boardY, boardW, boardH);

      // Whisper-quiet hovered column & row guide highlight
      if (hover.insideCanvas && hover.tile) {
        ctx.fillStyle = 'rgba(216, 255, 0, 0.018)';
        ctx.fillRect(boardX + hover.tile.gx * tilePx, boardY, tilePx, boardH);
        ctx.fillRect(boardX, boardY + hover.tile.gy * tilePx, boardW, tilePx);
      }

      // Whisper-quiet 1px gridlines (#1B1F2A)
      ctx.strokeStyle = COLOR_GRID_LINE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 1; c < cols; c += 1) {
        const x = Math.round(boardX + c * tilePx) + 0.5;
        ctx.moveTo(x, boardY);
        ctx.lineTo(x, boardY + boardH);
      }
      for (let r = 1; r < rows; r += 1) {
        const y = Math.round(boardY + r * tilePx) + 0.5;
        ctx.moveTo(boardX, y);
        ctx.lineTo(boardX + boardW, y);
      }
      ctx.stroke();

      // Razor-sharp 1px perimeter border (#282D3A, switches to #D8FF00 Acid Volt when paused)
      const xL = Math.round(boardX);
      const yT = Math.round(boardY);
      const xR = Math.round(boardX + boardW);
      const yB = Math.round(boardY + boardH);
      ctx.strokeStyle = !curState.running ? COLOR_VOLT : COLOR_BOARD_BORDER;
      ctx.lineWidth = 1;
      ctx.strokeRect(xL + 0.5, yT + 0.5, xR - xL, yB - yT);

      // Crisp 8px #D8FF00 Acid Volt corner L-brackets at the 4 corners of the board
      {
        const arm = 8;
        ctx.beginPath();
        // Top-left
        ctx.moveTo(xL, yT + arm);
        ctx.lineTo(xL, yT);
        ctx.lineTo(xL + arm, yT);
        // Top-right
        ctx.moveTo(xR - arm, yT);
        ctx.lineTo(xR, yT);
        ctx.lineTo(xR, yT + arm);
        // Bottom-right
        ctx.moveTo(xR, yB - arm);
        ctx.lineTo(xR, yB);
        ctx.lineTo(xR - arm, yB);
        // Bottom-left
        ctx.moveTo(xL + arm, yB);
        ctx.lineTo(xL, yB);
        ctx.lineTo(xL, yB - arm);
        ctx.strokeStyle = COLOR_VOLT;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'square';
        ctx.lineJoin = 'miter';
        ctx.stroke();
      }

      // Borderless floating Swiss axis indices (00..cols-1 above top rim, 00..rows-1 left of left rim)
      {
        ctx.font = '600 9px "JetBrains Mono", monospace';

        // Column indices above top rim
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        for (let c = 0; c < cols; c += 1) {
          const cx = boardX + (c + 0.5) * tilePx;
          const isColHovered = hover.insideCanvas && hover.tile?.gx === c;
          ctx.fillStyle = isColHovered ? COLOR_VOLT : COLOR_AXIS_TEXT;
          ctx.fillText(String(c).padStart(2, '0'), cx, yT - 8);
          if (isColHovered) {
            ctx.fillStyle = COLOR_VOLT;
            ctx.fillRect(Math.round(cx) - 1, yT - 4, 2, 4);
          }
        }

        // Row indices left of left rim
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let r = 0; r < rows; r += 1) {
          const ry = boardY + (r + 0.5) * tilePx;
          const isRowHovered = hover.insideCanvas && hover.tile?.gy === r;
          ctx.fillStyle = isRowHovered ? COLOR_VOLT : COLOR_AXIS_TEXT;
          ctx.fillText(String(r).padStart(2, '0'), xL - 9, ry + 0.5);
          if (isRowHovered) {
            ctx.fillStyle = COLOR_VOLT;
            ctx.fillRect(xL - 4, Math.round(ry) - 1, 4, 2);
          }
        }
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
      // GHOST BLUEPRINT OVERLAY (Crisp dashed chalk footprints + orthogonal paths)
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
        ctx.setLineDash([5 * cam.zoom, 4 * cam.zoom]);
        ctx.lineWidth = Math.max(1.2, 1.6 * cam.zoom);
        ctx.strokeStyle = hexWithAlpha(COLOR_CHALK, 0.32);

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
            hexWithAlpha(COLOR_CHALK, 0.45),
            COLOR_FLOOR,
          );
          ctx.restore();
        }

        for (let i = 0; i < bpNodes.length; i += 1) {
          const bn = bpNodes[i];
          const existing = curState.nodes.find(
            (n) => n.gridX === bn.gridX && n.gridY === bn.gridY,
          );
          const matched = existing?.kind === bn.kind;
          const pt = gridToScreen(bn.gridX, bn.gridY, 0, cam.originX, cam.originY, cam.zoom);
          const half = CHASSIS_HALF * cam.zoom;
          const wireHex = matched ? COLOR_GREEN : COLOR_CHALK;

          ctx.setLineDash([5 * cam.zoom, 3.5 * cam.zoom]);
          drawRoundedRectPath(ctx, pt.x - half, pt.y - half, half * 2, half * 2, 2 * cam.zoom);
          ctx.fillStyle = hexWithAlpha(wireHex, matched ? 0.08 : 0.05);
          ctx.fill();
          ctx.strokeStyle = hexWithAlpha(wireHex, matched ? 0.45 : 0.52);
          ctx.lineWidth = Math.max(1.1, 1.4 * cam.zoom);
          ctx.stroke();

          if (!existing) {
            const ghostMeta = getNodeDisplayMeta(bn.kind, curState.cloudProvider);
            ctx.setLineDash([]);
            ctx.font = `700 ${Math.max(8.5, Math.round(9.5 * Math.min(1.15, Math.max(0.85, cam.zoom))))}px "JetBrains Mono", monospace`;
            ctx.fillStyle = hexWithAlpha(COLOR_CHALK, 0.8);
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
        const tHalf = tilePx * 0.46;

        if (curTool.mode === 'place') {
          const valid = !occupant;
          ctx.save();
          ctx.fillStyle = valid ? 'rgba(216, 255, 0, 0.06)' : 'rgba(255, 46, 76, 0.14)';
          ctx.fillRect(tCenter.x - tHalf, tCenter.y - tHalf, tHalf * 2, tHalf * 2);
          ctx.setLineDash([5 * cam.zoom, 3.5 * cam.zoom]);
          ctx.strokeStyle = valid ? COLOR_VOLT : COLOR_RED;
          ctx.lineWidth = Math.max(1.4, 1.8 * cam.zoom);
          ctx.strokeRect(tCenter.x - tHalf, tCenter.y - tHalf, tHalf * 2, tHalf * 2);
          ctx.restore();
        } else if (curTool.mode === 'select' && !occupant) {
          ctx.fillStyle = 'rgba(240, 241, 236, 0.025)';
          ctx.fillRect(tCenter.x - tHalf, tCenter.y - tHalf, tHalf * 2, tHalf * 2);
          ctx.strokeStyle = COLOR_BOARD_BORDER;
          ctx.lineWidth = 1;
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
          const wireColor = hoveredTarget ? COLOR_GREEN : COLOR_CYAN;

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
      // LAYER 4: MARATHON CHALK-WHITE & MATTE CARBON MACHINE BLOCKS
      // =========================================================================
      const nextNodeHits: NodeHitArea[] = [];
      const tileHasAlertPointer = new Set<string>();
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

        const pointerSpec = getPointerArrowSpec(node, curState);
        if (pointerSpec && (pointerSpec.level === 'red' || pointerSpec.level === 'yellow')) {
          tileHasAlertPointer.add(`${node.gridX},${node.gridY}`);
        }

        // Corner brackets ONLY for selected (#D8FF00) or critical red (#FF2E4C)
        const bracketHalf = (CHASSIS_HALF + 6) * cam.zoom;
        const bracketArm = 9 * cam.zoom;
        if (pointerSpec && pointerSpec.level === 'red') {
          drawTileCornerBrackets(
            ctx,
            pos.x,
            pos.y,
            bracketHalf,
            bracketArm,
            COLOR_RED,
            Math.max(1.6, 2.0 * cam.zoom),
          );
        } else if (isSelected) {
          drawTileCornerBrackets(
            ctx,
            pos.x,
            pos.y,
            bracketHalf,
            bracketArm,
            COLOR_VOLT,
            Math.max(1.5, 1.9 * cam.zoom),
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

        const hitHalf = Math.max(20, (CHASSIS_HALF + 4) * cam.zoom);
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
            r: Math.max(7, 8.5 * Math.min(1.18, cam.zoom)),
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
        const size = half * 2;
        const rad = Math.max(1.5, 2 * cam.zoom);
        const placeMeta = getNodeDisplayMeta(curTool.kind, curState.cloudProvider);

        ctx.save();
        if (!occupied) {
          ctx.globalAlpha = 0.84;
          drawRoundedRectPath(ctx, pt.x - half, pt.y - half, size, size, rad);
          ctx.fillStyle = CHALK_CHASSIS_KINDS.has(curTool.kind) ? COLOR_CHALK : COLOR_CARBON;
          ctx.fill();

          // Flush 3.5px top identity stripe
          ctx.save();
          drawRoundedRectPath(ctx, pt.x - half, pt.y - half, size, size, rad);
          ctx.clip();
          ctx.fillStyle = MARATHON_ACCENTS[curTool.kind];
          ctx.fillRect(pt.x - half, pt.y - half, size, Math.max(2.5, 3.5 * cam.zoom));
          ctx.restore();

          drawRoundedRectPath(ctx, pt.x - half, pt.y - half, size, size, rad);
          ctx.strokeStyle = COLOR_VOLT;
          ctx.lineWidth = Math.max(1.6, 2.0 * cam.zoom);
          ctx.stroke();

          renderMachineIcon(
            ctx,
            curTool.kind,
            pt.x,
            pt.y,
            size * 0.31,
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
          ctx.font = '700 9px "JetBrains Mono", monospace';
          const lbl = `${placeMeta.shortLabel} (${hover.tile.gx},${hover.tile.gy})`;
          const lw = ctx.measureText(lbl).width + 10;
          const ly = pt.y + half + 10;
          drawRoundedRectPath(ctx, pt.x - lw * 0.5, ly - 7.5, lw, 15, 2);
          ctx.fillStyle = COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = COLOR_VOLT;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = COLOR_VOLT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(lbl, pt.x, ly + 0.5);
        } else {
          const xArm = half * 0.45;
          ctx.strokeStyle = COLOR_RED;
          ctx.lineWidth = Math.max(2.4, 3.0 * cam.zoom);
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
      // VISUAL BURSTS — Coalesced to MAX 1 burst per tile by priority,
      // suppressing routine text tags on tiles with Red/Yellow alert pointer badges
      // =========================================================================
      const coalescedBursts = new Map<string, VisualBurst>();
      for (let i = 0; i < curState.bursts.length; i += 1) {
        const burst = curState.bursts[i];
        const maxAge = Math.max(0.1, burst.maxAge);
        const progress = Math.max(0, Math.min(1, burst.age / maxAge));
        const fade = Math.pow(1 - progress, 1.35);
        if (fade <= 0.02) {
          continue;
        }
        const key = `${burst.gridX},${burst.gridY}`;
        const existing = coalescedBursts.get(key);
        if (!existing) {
          coalescedBursts.set(key, burst);
        } else {
          const nextPrio = BURST_PRIORITY[burst.kind];
          const prevPrio = BURST_PRIORITY[existing.kind];
          if (nextPrio > prevPrio || (nextPrio === prevPrio && burst.age < existing.age)) {
            coalescedBursts.set(key, burst);
          }
        }
      }

      coalescedBursts.forEach((burst, tileKey) => {
        const maxAge = Math.max(0.1, burst.maxAge);
        const progress = Math.max(0, Math.min(1, burst.age / maxAge));
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const fade = Math.pow(1 - progress, 1.35);
        const burstColor = getMarathonBurstColor(burst);

        const center = gridToScreen(burst.gridX, burst.gridY, 0, cam.originX, cam.originY, cam.zoom);
        const ringR =
          (16 + easeOut * (burst.kind === 'fault' || burst.kind === 'repair' ? 40 : 26)) * cam.zoom;
        ctx.beginPath();
        ctx.arc(center.x, center.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = hexWithAlpha(burstColor, fade * 0.85);
        ctx.lineWidth = Math.max(1.1, (2.0 - progress * 1.0) * cam.zoom);
        ctx.stroke();

        const rawTag = burst.label ?? getDefaultBurstLabel(burst.kind);
        const tagText = rawTag === 'EDGE HIT' ? 'HIT' : rawTag;
        if (!tagText) {
          return;
        }

        const hasAlertBadge = tileHasAlertPointer.has(tileKey);
        const isRoutineTag =
          ROUTINE_BURST_TAGS.has(tagText) ||
          burst.kind === 'cache_hit' ||
          burst.kind === 'complete';
        if (hasAlertBadge && isRoutineTag) {
          return;
        }

        const baseOffset = hasAlertBadge ? CHASSIS_HALF + 30 : CHASSIS_HALF + 12;
        const tagY = center.y - (baseOffset + easeOut * 18) * cam.zoom;
        ctx.save();
        ctx.globalAlpha = Math.min(1, fade * 1.2);
        ctx.font = '700 8.5px "JetBrains Mono", monospace';
        const textW = ctx.measureText(tagText).width;
        const pw = textW + 10;
        const ph = 14;

        drawRoundedRectPath(ctx, center.x - pw * 0.5, tagY - ph * 0.5, pw, ph, 2);
        ctx.fillStyle = COLOR_PLAQUE_BG;
        ctx.fill();
        ctx.strokeStyle = burstColor;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = burstColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tagText, center.x, tagY + 0.5);
        ctx.restore();
      });

      // =========================================================================
      // OVERLAY PASS A: COMPACT 13px RESTING PLAQUES & QUICK-WIRE '+' HANDLE
      // =========================================================================
      for (let i = 0; i < overlayQueue.length; i += 1) {
        const ov = overlayQueue[i];
        const { node, cx, cy, isSelected, isHovered, pointerSpec, hitIndex } = ov;
        const catalog = NODE_CATALOG[node.kind];
        const meta = getNodeDisplayMeta(node.kind, curState.cloudProvider);
        const isDown = node.status === 'down' || node.status === 'degraded';
        const chassisHalfPx = CHASSIS_HALF * cam.zoom;
        const plaqueY = cy + chassisHalfPx + Math.max(8, 9.5 * cam.zoom);
        const loadPct = Math.round(node.loadRatio * 100);

        // Resting compact 13px pill (hovered / selected render in Pass C on top of everything)
        if (!isHovered && !isSelected && cam.zoom >= 0.46) {
          const shortBase = node.tier > 1 ? `${meta.shortLabel}·${node.tier}` : meta.shortLabel;
          // Omit % whenever a pointer arrow badge is already showing load/status
          const showPct = pointerSpec === null && !catalog.isSource && loadPct > 0;
          const pctText = `${loadPct}%`;

          ctx.font = '600 8.5px "JetBrains Mono", monospace';
          const baseW = ctx.measureText(shortBase).width;
          const pctW = showPct ? ctx.measureText(pctText).width + 4 : 0;
          const pw = baseW + pctW + 12;
          const ph = 13;
          const px = cx - pw * 0.5;
          const py = plaqueY - ph * 0.5;

          drawRoundedRectPath(ctx, px, py, pw, ph, 2);
          ctx.fillStyle = COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = isDown ? COLOR_RED : COLOR_PLAQUE_BORDER;
          ctx.lineWidth = 1;
          ctx.stroke();

          // Tiny 2px left identity tab
          ctx.fillStyle = isDown
            ? COLOR_RED
            : node.kind === 'app_server'
              ? COLOR_CHALK
              : MARATHON_ACCENTS[node.kind];
          ctx.fillRect(px + 2.5, py + 2.5, 2, ph - 5);

          ctx.fillStyle = isDown ? '#FF8A9B' : COLOR_CHALK;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(shortBase, px + 7, plaqueY + 0.5);

          if (showPct) {
            ctx.fillStyle = COLOR_GREEN;
            ctx.fillText(pctText, px + 7 + baseW + 4, plaqueY + 0.5);
          }
        }

        // Quick-wire '+' output handle on selected node
        const hitInfo = nextNodeHits[hitIndex];
        if (hitInfo?.wireHandle) {
          const { x: hx, y: hy, r: hr } = hitInfo.wireHandle;
          const handleHover = hover.wireHandleNodeId === node.id;
          ctx.beginPath();
          ctx.arc(hx, hy, hr, 0, Math.PI * 2);
          ctx.fillStyle = handleHover ? COLOR_CYAN : COLOR_PLAQUE_BG;
          ctx.fill();
          ctx.strokeStyle = handleHover ? COLOR_OUTLINE : COLOR_CYAN;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          const plus = hr * 0.44;
          ctx.beginPath();
          ctx.moveTo(hx - plus, hy);
          ctx.lineTo(hx + plus, hy);
          ctx.moveTo(hx, hy - plus);
          ctx.lineTo(hx, hy + plus);
          ctx.strokeStyle = handleHover ? COLOR_OUTLINE : COLOR_CARBON_INK;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }

      // =========================================================================
      // OVERLAY PASS B: FLOATING RED / YELLOW / REPAIRING POINTER ARROWS
      // =========================================================================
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

      // =========================================================================
      // OVERLAY PASS C (FINAL TOP Z-PASS): HOVERED / SELECTED FULL PLAQUES
      // =========================================================================
      const activePlaques = overlayQueue
        .filter((ov) => ov.isSelected || ov.isHovered)
        .sort((a, b) => (a.isHovered ? 1 : 0) - (b.isHovered ? 1 : 0));

      for (let i = 0; i < activePlaques.length; i += 1) {
        const { node, cx, cy, isSelected, isHovered } = activePlaques[i];
        const meta = getNodeDisplayMeta(node.kind, curState.cloudProvider);
        const isDown = node.status === 'down' || node.status === 'degraded';
        const chassisHalfPx = CHASSIS_HALF * cam.zoom;
        const plaqueY = cy + chassisHalfPx + Math.max(9.5, 11 * cam.zoom);
        const loadPct = Math.round(node.loadRatio * 100);

        const displayTitle = node.label ?? meta.serviceName;
        const statusSuffix = isDown
          ? node.status.toUpperCase()
          : node.status === 'repairing'
            ? `FIX ${Math.round(node.repairProgress * 100)}%`
            : `${loadPct}%`;
        const tierSuffix = node.tier > 1 ? ` ·${node.tier}` : '';
        const fullText = `${displayTitle}${tierSuffix} · ${statusSuffix}`;

        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        const tw = ctx.measureText(fullText).width;
        const pw = tw + 18;
        const ph = 18;
        const px = cx - pw * 0.5;
        const py = plaqueY - ph * 0.5;

        drawRoundedRectPath(ctx, px, py, pw, ph, 2);
        ctx.fillStyle = COLOR_PLAQUE_BG;
        ctx.fill();
        ctx.strokeStyle = isDown ? COLOR_RED : isSelected ? COLOR_VOLT : COLOR_AXIS_TEXT;
        ctx.lineWidth = 1.15;
        ctx.stroke();

        ctx.fillStyle = isDown ? COLOR_RED : getTrafficSignalColor(node.loadRatio);
        ctx.fillRect(px + 4, py + 3.5, 2.5, ph - 7);

        ctx.fillStyle = COLOR_CARBON_INK;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(fullText, px + 10.5, plaqueY + 0.5);

        if (curTool.mode === 'delete' && isHovered && node.locked) {
          ctx.font = '700 8.5px "JetBrains Mono", monospace';
          ctx.fillStyle = COLOR_YELLOW;
          ctx.textAlign = 'center';
          ctx.fillText('LOCKED SOURCE', cx, plaqueY + 15);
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
      className="relative h-full w-full overflow-hidden select-none bg-[#090A0D]"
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

      {/* Top-Center Contextual Status Pill (Solid Marathon #111318, #D8FF00 accent when paused/placing) */}
      <div className="pointer-events-none absolute top-3 left-1/2 z-20 flex max-w-[min(360px,calc(100%-34rem))] -translate-x-1/2 items-center gap-1.5">
        {!state.running && (
          <div className="flex shrink-0 items-center gap-1.5 rounded-[2px] border border-[#D8FF00] bg-[#111318] px-2.5 py-1">
            <Pause className="h-3 w-3 shrink-0 text-[#D8FF00]" />
            <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#D8FF00] whitespace-nowrap">
              PAUSED · BLUEPRINT
            </span>
          </div>
        )}

        {tool.mode === 'place' && placeMeta && (
          <div className="flex min-w-0 items-center gap-1.5 rounded-[2px] border border-[#D8FF00] bg-[#111318] px-2.5 py-1">
            <Layers className="h-3 w-3 shrink-0 text-[#D8FF00]" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-[#F4F6F9]">
              Place <strong className="text-[#D8FF00]">{placeMeta.shortLabel}</strong> · Click tile · Esc cancels
            </span>
          </div>
        )}

        {tool.mode === 'connect' && (
          <div className="flex min-w-0 items-center gap-1.5 rounded-[2px] border border-[#282D3A] bg-[#111318] px-2.5 py-1">
            <Unplug className="h-3 w-3 shrink-0 text-[#00E5FF]" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-[#F4F6F9]">
              {activeConnectName
                ? `${activeConnectName} → Click target node`
                : 'Wire · Click source, then target'}
            </span>
          </div>
        )}

        {tool.mode === 'delete' && (
          <div className="flex min-w-0 items-center gap-1.5 rounded-[2px] border border-[#FF2E4C] bg-[#111318] px-2.5 py-1">
            <Trash2 className="h-3 w-3 shrink-0 text-[#FF2E4C]" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-[#F4F6F9]">
              Delete · Click node or belt · Esc
            </span>
          </div>
        )}
      </div>

      {/* Quiet Marathon Corner Zoom / Fit Controls (top-right, always clear of BuildDock & NodeInspector) */}
      <div className="pointer-events-auto absolute top-3 right-3 z-20 flex h-8 items-center rounded-[2px] border border-[#282D3A] bg-[#111318] px-0.5">
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className="flex h-7 w-7 items-center justify-center rounded-[2px] text-[#9DA5B4] transition hover:bg-[#1B1F2A] hover:text-[#D8FF00] cursor-pointer"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <span className="min-w-[38px] text-center font-mono-tech text-[10px] font-semibold text-[#F0F1EC] tabular-nums">
          {zoomPercent}%
        </span>

        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className="flex h-7 w-7 items-center justify-center rounded-[2px] text-[#9DA5B4] transition hover:bg-[#1B1F2A] hover:text-[#D8FF00] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <div className="mx-0.5 h-4 w-px bg-[#282D3A]" />

        <button
          type="button"
          onClick={handleResetView}
          aria-label="Reset camera view"
          title="Fit factory floor to viewport"
          className="flex h-7 items-center gap-1 rounded-[2px] px-2 font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#9DA5B4] transition hover:bg-[#1B1F2A] hover:text-[#D8FF00] cursor-pointer"
        >
          <Maximize2 className="h-3 w-3" />
          <span>Fit</span>
        </button>
      </div>
    </div>
  );
};

export default IsoCityCanvas;
