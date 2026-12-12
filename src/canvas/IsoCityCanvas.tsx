import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Grid3X3, Maximize2, Pause, Plus, Minus, Unplug, Trash2, Layers, X } from 'lucide-react';
import type {
  BlueprintNodeSpec,
  CityEdge,
  CityNode,
  DockDragState,
  EditorTool,
  MissionDefinition,
  NodeKind,
  SimulationState,
  ThemeMode,
  TrafficPacket,
  VisualBurst,
} from '../types/game';
import { NODE_CATALOG } from '../data/nodeCatalog';
import { canMoveBuilding, resolveCanvasDropTile } from './movement';
import { BoardMenu, type BoardTarget } from './BoardMenu';
import { routeTraffic, trafficColors, type Flow } from './traffic';
import {
  computeDnsHandoffSignals,
  type DnsClientBadge,
  type DnsLookupBadge,
} from './dnsHandoff';
import {
  GRID_SIZE_PRESETS,
  MAX_GRID_COLS,
  MAX_GRID_ROWS,
  MIN_GRID_COLS,
  MIN_GRID_ROWS,
} from '../engine/designPersistence';
import { PLAIN_BUILDING_LABELS } from '../data/componentGuides';
import { getNodeDisplayMeta } from '../data/cloudProviders';
import {
  TILE_SIZE,
  computeSmartFitCamera,
  gridToScreen,
  isInsideGrid,
  preserveCameraOnContainerResize,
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
  theme?: ThemeMode;
  dockDrag?: DockDragState | null;
  minGridSize?: { cols: number; rows: number };
  onChangeGridSize?: (cols: number, rows: number) => void;
  dropTileResolverRef?: React.MutableRefObject<
    ((clientX: number, clientY: number) => { gx: number; gy: number } | null) | null
  >;
  onSelectNode: (nodeId: string | null) => void;
  onMoveNode: (nodeId: string, gridX: number, gridY: number) => void;
  onStartConnect: (nodeId: string) => void;
  onUpgradeNode: (nodeId: string) => void;
  onPlaceNode: (kind: NodeKind, gridX: number, gridY: number) => void;
  onConnectNodes: (fromId: string, toId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
  onRepairNode?: (nodeId: string) => void;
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
  cx: number;
  cy: number;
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

interface ActivePointer {
  x: number;
  y: number;
  pointerType: string;
}

interface PinchState {
  active: boolean;
  pointerIds: [number, number];
  startDist: number;
  startZoom: number;
  startWorldX: number;
  startWorldY: number;
}

interface DragState {
  active: boolean;
  mode: 'pan' | 'wire' | 'move';
  movingId?: string;
  button: number;
  pointerId: number;
  startX: number;
  startY: number;
  startOriginX: number;
  startOriginY: number;
  wireFromId: string | null;
  wireOrigin: 'handle' | 'connect' | null;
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
  clientBadgeDnsId: string | null;
}

interface ClientBadgeHitArea {
  dnsNodeId: string;
  badge: DnsClientBadge;
  box: RectBox;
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

interface PointerArrowSpec {
  level: 'green' | 'yellow' | 'red';
  label: string;
  isRepairButton: boolean;
}


const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2.5;
const NODE_W = 88;
const NODE_H = 84;
const NODE_HALF_W = NODE_W * 0.5;
const NODE_HALF_H = NODE_H * 0.5;

interface CanvasThemePalette {
  isLight: boolean;
  voidBg: string;
  floor: string;
  gridLine: string;
  boardBorder: string;
  axisText: string;
  groundShadow: string;
  outline: string;

  volt: string;
  voltSolid: string;
  voltOnSolid: string;
  cyan: string;
  orange: string;
  green: string;
  yellow: string;
  magenta: string;
  red: string;
  redHover: string;

  chalk: string;
  chalkInk: string;
  carbonInk: string;
  packetSpecular: string;
  packetRib: string;

  chipTop: string;
  chipBase: string;
  chipShadow: string;
  sourceTop: string;
  sourceSubTag: string;
  downTop: string;
  downIconInk: string;
  iconInk: string;
  iconMuted: string;
  iconMutedDown: string;
  queueSlotFill: string;
  cacheBoltFill: string;
  cacheBoltFillDown: string;
  mutedText: string;
  pointerTextOnRed: string;
  pointerTextOnYellow: string;
  pointerTextOnGreen: string;

  hoverGuideFill: string;
  ghostWire: string;
  placeValidFill: string;
  placeInvalidFill: string;
  selectTileHoverFill: string;
  wirePreviewCore: string;

  plaqueBg: string;
  plaqueBorder: string;
  plaqueInk: string;
  plaqueShadow: string;
}

const DARK_PALETTE: CanvasThemePalette = {
  isLight: false,
  voidBg: '#090A0D',
  floor: '#0F1117',
  gridLine: '#1B1F2A',
  boardBorder: '#282D3A',
  axisText: '#4B5263',
  groundShadow: '#050608',
  outline: '#090A0D',

  volt: '#D8FF00',
  voltSolid: '#D8FF00',
  voltOnSolid: '#090A0D',
  cyan: '#00E5FF',
  orange: '#FF6B1A',
  green: '#22E584',
  yellow: '#FFD000',
  magenta: '#FF3B9A',
  red: '#FF2E4C',
  redHover: '#FF546E',

  chalk: '#F0F1EC',
  chalkInk: '#111318',
  carbonInk: '#F4F6F9',
  packetSpecular: '#F0F1EC',
  packetRib: 'rgba(9, 10, 13, 0.35)',

  chipTop: '#1B1F2B',
  chipBase: '#151821',
  chipShadow: 'rgba(6, 7, 10, 0.65)',
  sourceTop: '#151A26',
  sourceSubTag: '#737E96',
  downTop: '#231218',
  downIconInk: '#697287',
  iconInk: '#F0F2F7',
  iconMuted: '#64708A',
  iconMutedDown: '#525A6E',
  queueSlotFill: '#282F42',
  cacheBoltFill: 'rgba(216, 255, 0, 0.18)',
  cacheBoltFillDown: 'rgba(105, 114, 135, 0.14)',
  mutedText: '#5E6678',
  pointerTextOnRed: '#F4F6F9',
  pointerTextOnYellow: '#090A0D',
  pointerTextOnGreen: '#090A0D',

  hoverGuideFill: 'rgba(216, 255, 0, 0.018)',
  ghostWire: '#F0F1EC',
  placeValidFill: 'rgba(216, 255, 0, 0.06)',
  placeInvalidFill: 'rgba(255, 46, 76, 0.14)',
  selectTileHoverFill: 'rgba(240, 241, 236, 0.025)',
  wirePreviewCore: '#F4F6F9',

  plaqueBg: '#11141C',
  plaqueBorder: '#47516B',
  plaqueInk: '#F4F6F9',
  plaqueShadow: 'rgba(6, 7, 10, 0.72)',
};

const LIGHT_PALETTE: CanvasThemePalette = {
  isLight: true,
  voidBg: '#E6ECF3',
  floor: '#F7F9FC',
  gridLine: '#DCE3ED',
  boardBorder: '#BAC6D6',
  axisText: '#64748B',
  groundShadow: '#CBD5E1',
  outline: '#FFFFFF',

  volt: '#6D28D9',
  voltSolid: '#D8FF00',
  voltOnSolid: '#0F172A',
  cyan: '#0284C7',
  orange: '#EA580C',
  green: '#059669',
  yellow: '#D97706',
  magenta: '#DB2777',
  red: '#DC2626',
  redHover: '#EF4444',

  chalk: '#0F172A',
  chalkInk: '#FFFFFF',
  carbonInk: '#0F172A',
  packetSpecular: '#FFFFFF',
  packetRib: 'rgba(15, 23, 42, 0.28)',

  chipTop: '#FFFFFF',
  chipBase: '#F8FAFC',
  chipShadow: 'rgba(148, 163, 184, 0.42)',
  sourceTop: '#EFF6FF',
  sourceSubTag: '#64748B',
  downTop: '#FEF2F2',
  downIconInk: '#94A3B8',
  iconInk: '#0F172A',
  iconMuted: '#64748B',
  iconMutedDown: '#94A3B8',
  queueSlotFill: '#E2E8F0',
  cacheBoltFill: 'rgba(5, 150, 105, 0.16)',
  cacheBoltFillDown: 'rgba(148, 163, 184, 0.16)',
  mutedText: '#64748B',
  pointerTextOnRed: '#FFFFFF',
  pointerTextOnYellow: '#FFFFFF',
  pointerTextOnGreen: '#FFFFFF',

  hoverGuideFill: 'rgba(109, 40, 217, 0.045)',
  ghostWire: '#6D28D9',
  placeValidFill: 'rgba(109, 40, 217, 0.08)',
  placeInvalidFill: 'rgba(220, 38, 38, 0.12)',
  selectTileHoverFill: 'rgba(15, 23, 42, 0.035)',
  wirePreviewCore: '#FFFFFF',

  plaqueBg: '#FFFFFF',
  plaqueBorder: '#CBD5E1',
  plaqueInk: '#0F172A',
  plaqueShadow: 'rgba(15, 23, 42, 0.14)',
};

// Synchronously refreshed at the top of renderFrame() on the main UI thread (zero per-frame GC).
let P: CanvasThemePalette = DARK_PALETTE;

// Maps dark-mode neon/pale catalog accents onto crisp high-contrast daylight hardware accents.
const LIGHT_ACCENT_MAP: Record<string, string> = {
  '#D8FF00': '#5A8F08',
  '#00E5FF': '#0284C7',
  '#38F2D6': '#0D9488',
  '#00E599': '#059669',
  '#FFD000': '#D97706',
  '#FF6B1A': '#EA580C',
  '#FF3B9A': '#DB2777',
  '#3B82F6': '#2563EB',
  '#7A5CFF': '#6D28D9',
  '#ECEFF4': '#475569',
};

function resolveChipAccent(rawAccent: string): string {
  if (!P.isLight) {
    return rawAccent;
  }
  return LIGHT_ACCENT_MAP[rawAccent.toUpperCase()] ?? rawAccent;
}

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
    return P.red;
  }
  if (loadRatio >= 0.65) {
    return P.yellow;
  }
  return P.green;
}

function getDefaultBurstLabel(kind: VisualBurst['kind']): string | null {
  switch (kind) {
    case 'split':
      return '4x SPLIT';
    case 'drop':
      return 'DROP';
    case 'block':
      return 'BLOCKED';
    case 'repair':
      return 'ONLINE';
    case 'fault':
      return 'CRASH!';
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
      return P.red;
    case 'repair':
    case 'cache_hit':
    case 'complete':
      return P.green;
    case 'split':
      return P.yellow;
    case 'block':
      return P.orange;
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

function expandRectToMinSize(box: RectBox, minW: number, minH: number): RectBox {
  const w = Math.max(box.w, minW);
  const h = Math.max(box.h, minH);
  const cx = box.x + box.w * 0.5;
  const cy = box.y + box.h * 0.5;
  return {
    x: cx - w * 0.5,
    y: cy - h * 0.5,
    w,
    h,
  };
}

function clampPlaquePos(
  rawX: number,
  rawY: number,
  pw: number,
  ph: number,
  viewW: number,
  viewH: number,
): { x: number; y: number } {
  const maxX = Math.max(8, viewW - pw - 8);
  const maxY = Math.max(52, viewH - 88 - ph);
  return {
    x: Math.max(8, Math.min(maxX, rawX)),
    y: Math.max(52, Math.min(maxY, rawY)),
  };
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

/**
 * Computes the port attachment point on the tile perimeter.
 */
function getEdgePortPoint(
  center: ScreenPoint,
  axis: 'x' | 'y',
  dir: 1 | -1,
  offsetPx: number,
  zoom: number,
): ScreenPoint {
  if (axis === 'x') {
    return {
      x: center.x + dir * NODE_HALF_W * zoom,
      y: center.y + offsetPx,
    };
  }
  return {
    x: center.x + offsetPx,
    y: center.y + dir * NODE_HALF_H * zoom,
  };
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

    const radius = Math.min(bevelPx, len1 * 0.48, len2 * 0.48);
    const startX = curr.x - (dx1 / len1) * radius;
    const startY = curr.y - (dy1 / len1) * radius;
    const endX = curr.x + (dx2 / len2) * radius;
    const endY = curr.y + (dy2 / len2) * radius;
    for (let sample = 0; sample <= 6; sample++) {
      const fraction = sample / 6;
      const remaining = 1 - fraction;
      out.push({
        x: remaining ** 2 * startX + 2 * remaining * fraction * curr.x + fraction ** 2 * endX,
        y: remaining ** 2 * startY + 2 * remaining * fraction * curr.y + fraction ** 2 * endY,
      });
    }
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
  const bevelPx = 24 * cam.zoom;

  const centeredSlot = laneCount > 1 ? laneSlot - (laneCount - 1) * 0.5 : 0;
  const portSpreadPx =
    reverseBias !== 0
      ? reverseBias * 7.5 * cam.zoom
      : Math.max(-10, Math.min(10, centeredSlot * 7)) * cam.zoom;

  // Case 1: Same horizontal row
  if (fy === ty) {
    const dirX: 1 | -1 = tx >= fx ? 1 : -1;
    const oppX: 1 | -1 = dirX === 1 ? -1 : 1;
    const minX = Math.min(fx, tx);
    const maxX = Math.max(fx, tx);
    let blocked = false;
    for (let x = minX + 1; x < maxX; x += 1) {
      if (occupiedTiles.has(`${x},${fy}`)) {
        blocked = true;
        break;
      }
    }

    const start = getEdgePortPoint(pA, 'x', dirX, portSpreadPx, cam.zoom);
    const end = getEdgePortPoint(pB, 'x', oppX, portSpreadPx, cam.zoom);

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
    const dirY: 1 | -1 = ty >= fy ? 1 : -1;
    const oppY: 1 | -1 = dirY === 1 ? -1 : 1;
    const minY = Math.min(fy, ty);
    const maxY = Math.max(fy, ty);
    let blocked = false;
    for (let y = minY + 1; y < maxY; y += 1) {
      if (occupiedTiles.has(`${fx},${y}`)) {
        blocked = true;
        break;
      }
    }

    const start = getEdgePortPoint(pA, 'y', dirY, portSpreadPx, cam.zoom);
    const end = getEdgePortPoint(pB, 'y', oppY, portSpreadPx, cam.zoom);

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
  const dirX: 1 | -1 = tx > fx ? 1 : -1;
  const oppX: 1 | -1 = dirX === 1 ? -1 : 1;
  const start = getEdgePortPoint(pA, 'x', dirX, portSpreadPx, cam.zoom);
  const end = getEdgePortPoint(pB, 'x', oppX, reverseBias * 7 * cam.zoom, cam.zoom);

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
  outlineColor = P.outline,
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
 * Draws 4 crisp tactical corner brackets framing a rectangular hardware module.
 */
function drawTileCornerBrackets(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  armLen: number,
  color: string,
  lineWidth: number,
): void {
  const x0 = cx - halfW;
  const x1 = cx + halfW;
  const y0 = cy - halfH;
  const y1 = cy + halfH;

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

function renderTrafficRoad(
  ctx: CanvasRenderingContext2D,
  poly: BeltPolyline,
  traffic: { road: Flow; arrival: Flow },
  isHoveredDelete: boolean,
  selected: boolean,
  zoom: number,
): void {
  const colors = P.isLight ? trafficColors.light : trafficColors.dark;
  const casing = P.isLight ? '#FFFFFF' : '#111722';
  const width = Math.max(3.5, Math.min(11, 6.5 * zoom)) + (selected ? 1.5 : 0);
  const broken = traffic.road === 'broken';
  const road = isHoveredDelete ? colors.slow : colors[traffic.road];
  const arrival = isHoveredDelete ? colors.slow : colors[traffic.arrival];
  const split = road !== arrival && poly.totalLen > width * 6;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  strokePolylinePath(ctx, poly.points);
  ctx.lineWidth = width + Math.max(2, width * 0.45);
  ctx.strokeStyle = selected ? P.volt : casing;
  ctx.stroke();
  ctx.lineWidth = width;
  ctx.strokeStyle = arrival;
  if (broken) ctx.setLineDash([width * 1.4, width * 1.75]);
  ctx.stroke();
  if (split) {
    ctx.strokeStyle = road;
    ctx.lineCap = 'butt';
    ctx.setLineDash([poly.totalLen - Math.min(70 * zoom, poly.totalLen * 0.35), poly.totalLen]);
    ctx.stroke();
  }
  ctx.restore();

  if (!broken && poly.totalLen > width * 2) {
    const head = samplePolylineAtDist(poly, poly.totalLen - width * 1.25);
    drawSolidArrowhead(ctx, head.x, head.y, head.angle, width * 1.25, arrival, casing);
  }
  if (isHoveredDelete) {
    const mid = samplePolyline(poly, 0.5);
    const badgeR = Math.max(7.5, 8.5 * zoom);
    ctx.beginPath();
    ctx.arc(mid.x, mid.y, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = P.plaqueBg;
    ctx.fill();
    ctx.strokeStyle = P.red;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const xR = Math.max(3, 3.5 * zoom);
    ctx.beginPath();
    ctx.moveTo(mid.x - xR, mid.y - xR);
    ctx.lineTo(mid.x + xR, mid.y + xR);
    ctx.moveTo(mid.x + xR, mid.y - xR);
    ctx.lineTo(mid.x - xR, mid.y + xR);
    ctx.strokeStyle = P.plaqueInk;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

/**
 * Draws a razor-sharp minimalist Client device (browser/screen + base stand) vector glyph
 * inside the post-DNS Client handoff pill.
 */
function renderClientDeviceIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  strokeColor: string,
): void {
  const sw = 10 * scale;
  const sh = 7 * scale;
  const sx = cx - sw * 0.5;
  const sy = cy - sh * 0.5 - 1.1 * scale;

  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = hexWithAlpha(strokeColor, P.isLight ? 0.14 : 0.2);
  ctx.lineWidth = Math.max(1.05, 1.25 * scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Screen frame
  drawRoundedRectPath(ctx, sx, sy, sw, sh, 1.5 * scale);
  ctx.fill();
  ctx.stroke();

  // Monitor stand + base
  ctx.beginPath();
  ctx.moveTo(cx, sy + sh);
  ctx.lineTo(cx, sy + sh + 2.2 * scale);
  ctx.moveTo(cx - 3.2 * scale, sy + sh + 2.2 * scale);
  ctx.lineTo(cx + 3.2 * scale, sy + sh + 2.2 * scale);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws the `⇄ IP` lookup cues before DNS nodes and the `CLIENT` / `CLIENT → IP`
 * handoff chips right after DNS nodes so the diagram clearly signals that the user's
 * browser/phone—not DNS itself—connects to the CDN, Gateway, Load Balancer, or App Server.
 */
function renderDnsHandoffBadges(
  ctx: CanvasRenderingContext2D,
  lookupBadges: readonly DnsLookupBadge[],
  clientBadges: readonly DnsClientBadge[],
  zoom: number,
  hoveredDeleteEdgeId: string | null,
  hoveredClientDnsId: string | null,
  selectedNodeId: string | null,
): ClientBadgeHitArea[] {
  const scale = Math.max(0.74, Math.min(1.12, zoom));
  const nextClientHits: ClientBadgeHitArea[] = [];

  // 1. Incoming `⇄ IP` lookup micro-pills on wires into DNS
  for (let i = 0; i < lookupBadges.length; i += 1) {
    const b = lookupBadges[i];
    if (hoveredDeleteEdgeId && b.edgeId === hoveredDeleteEdgeId) {
      continue;
    }
    const px = b.x - b.width * 0.5;
    const py = b.y - b.height * 0.5;
    const accent = b.isDown ? P.red : P.cyan;

    ctx.save();
    drawRoundedRectPath(ctx, px, py + 1.5, b.width, b.height, 3 * scale);
    ctx.fillStyle = P.plaqueShadow;
    ctx.fill();

    drawRoundedRectPath(ctx, px, py, b.width, b.height, 3 * scale);
    ctx.fillStyle = P.plaqueBg;
    ctx.fill();
    ctx.strokeStyle = hexWithAlpha(accent, P.isLight ? 0.72 : 0.65);
    ctx.lineWidth = Math.max(1, 1.15 * scale);
    ctx.stroke();

    ctx.font = `700 ${9 * scale}px "JetBrains Mono", monospace`;
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x, b.y + 0.5 * scale, b.width - 4 * scale);
    ctx.restore();
  }

  // 2. Post-DNS Client handoff chips (`CLIENT` / `CLIENT → IP`)
  for (let i = 0; i < clientBadges.length; i += 1) {
    const b = clientBadges[i];
    const isHovered = hoveredClientDnsId === b.dnsNodeId;
    const isDnsSelected = selectedNodeId === b.dnsNodeId;
    const accent = b.isDown ? P.red : isHovered || isDnsSelected ? P.volt : P.cyan;

    ctx.save();
    // Optional leader stem when lifted above/below a tight 1-tile adjacent gap
    if (b.anchorX !== undefined && b.anchorY !== undefined) {
      const stemStartY = b.y < b.anchorY ? b.y + b.height * 0.5 : b.y - b.height * 0.5;
      ctx.beginPath();
      ctx.moveTo(b.anchorX, stemStartY);
      ctx.lineTo(b.anchorX, b.anchorY);
      ctx.strokeStyle = hexWithAlpha(accent, 0.8);
      ctx.lineWidth = Math.max(1.1, 1.35 * scale);
      ctx.setLineDash([3 * scale, 2.5 * scale]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(b.anchorX, b.anchorY, Math.max(2.5, 3 * scale), 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
    }

    const px = b.x - b.width * 0.5;
    const py = b.y - b.height * 0.5;
    const radius = 4 * scale;

    // Grounded opaque drop shadow (zero shadowBlur)
    drawRoundedRectPath(ctx, px, py + 2, b.width, b.height, radius);
    ctx.fillStyle = P.plaqueShadow;
    ctx.fill();

    // Crisp opaque badge chassis
    drawRoundedRectPath(ctx, px, py, b.width, b.height, radius);
    ctx.fillStyle = P.plaqueBg;
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.1, (isHovered || isDnsSelected ? 1.65 : 1.25) * scale);
    ctx.stroke();

    // Tiny Client monitor glyph on the left
    const iconCenterX = px + 11 * scale;
    renderClientDeviceIcon(ctx, iconCenterX, b.y, scale, accent);

    // Label text
    ctx.font = `700 ${9.2 * scale}px "JetBrains Mono", monospace`;
    ctx.fillStyle = P.plaqueInk;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const textX = px + 19.5 * scale;
    ctx.fillText(b.label, textX, b.y + 0.5 * scale, Math.max(16, b.width - 24 * scale));
    ctx.restore();

    nextClientHits.push({
      dnsNodeId: b.dnsNodeId,
      badge: b,
      box: { x: px - 2, y: py - 2, w: b.width + 4, h: b.height + 4 },
    });
  }

  return nextClientHits;
}

/**
 * Draws a razor-sharp Lucide/Linear-grade minimalist vector icon inside a +/-8.5*zoom
 * coordinate box with rounded linecaps/linejoins and refined 1.5px technical linework.
 */
function renderMachineIcon(
  ctx: CanvasRenderingContext2D,
  kind: NodeKind,
  cx: number,
  cy: number,
  r: number,
  zoom: number,
  queueRatio: number,
  blockedCount: number,
  isDown: boolean,
  wallTime: number,
  isGhost: boolean,
): void {
  const catalog = NODE_CATALOG[kind];
  const u = r / 8.5;
  const primaryInk = isDown ? P.downIconInk : P.iconInk;
  const ink = isGhost ? hexWithAlpha(primaryInk, 0.9) : primaryInk;
  const rawAccent = isDown ? P.downIconInk : resolveChipAccent(catalog.accentColor);
  const accent = isGhost ? hexWithAlpha(rawAccent, 0.92) : rawAccent;
  const lw = Math.max(1.25, 1.5 * zoom);
  const thinLw = Math.max(1.05, 1.25 * zoom);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (kind) {
    case 'internet': {
      // Minimal wireframe globe (r = 7.5): outer circle + vertical meridian ellipse + equator
      const gr = 7.5 * u;
      ctx.strokeStyle = accent;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, gr, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = hexWithAlpha(ink, 0.88);
      ctx.lineWidth = thinLw;
      ctx.beginPath();
      ctx.ellipse(0, 0, gr * 0.44, gr, 0, 0, Math.PI * 2);
      ctx.moveTo(-gr, 0);
      ctx.lineTo(gr, 0);
      ctx.stroke();
      break;
    }

    case 'celebrity_source': {
      // Sleek 4-point thin concave sparkle/star (quadraticCurveTo) in #FF3B9A + bright core dot
      const tip = 7.8 * u;
      const ctrl = 1.25 * u;
      ctx.beginPath();
      ctx.moveTo(0, -tip);
      ctx.quadraticCurveTo(ctrl, -ctrl, tip, 0);
      ctx.quadraticCurveTo(ctrl, ctrl, 0, tip);
      ctx.quadraticCurveTo(-ctrl, ctrl, -tip, 0);
      ctx.quadraticCurveTo(-ctrl, -ctrl, 0, -tip);
      ctx.closePath();
      ctx.fillStyle = hexWithAlpha(rawAccent, isDown ? 0.1 : 0.2);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = lw;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 1.65 * u, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
      break;
    }

    case 'dns': {
      // Clean minimal compass/target reticle (outer ring + 4 outer ticks + centered #00E5FF diamond)
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, 5.4 * u, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = thinLw;
      ctx.beginPath();
      ctx.moveTo(0, -7.9 * u);
      ctx.lineTo(0, -4.4 * u);
      ctx.moveTo(0, 4.4 * u);
      ctx.lineTo(0, 7.9 * u);
      ctx.moveTo(-7.9 * u, 0);
      ctx.lineTo(-4.4 * u, 0);
      ctx.moveTo(4.4 * u, 0);
      ctx.lineTo(7.9 * u, 0);
      ctx.stroke();

      const dm = 2.3 * u;
      ctx.beginPath();
      ctx.moveTo(0, -dm);
      ctx.lineTo(dm, 0);
      ctx.lineTo(0, dm);
      ctx.lineTo(-dm, 0);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      break;
    }

    case 'cdn': {
      // Sleek edge node: center dot + 2 pairs of smooth curved signal wave arcs (( • ))
      ctx.lineWidth = lw;
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.arc(0, 0, 4.3 * u, -0.74, 0.74);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 4.3 * u, Math.PI - 0.74, Math.PI + 0.74);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.arc(0, 0, 7.4 * u, -0.8, 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 7.4 * u, Math.PI - 0.8, Math.PI + 0.8);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 1.8 * u, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      break;
    }

    case 'gateway': {
      // Refined minimal architectural shield outline (#FFD000) + inner keyhole/lock tick (#F4F6F9)
      ctx.beginPath();
      ctx.moveTo(0, -7.6 * u);
      ctx.lineTo(6.1 * u, -5.0 * u);
      ctx.lineTo(6.1 * u, 0.3 * u);
      ctx.quadraticCurveTo(6.1 * u, 5.1 * u, 0, 7.7 * u);
      ctx.quadraticCurveTo(-6.1 * u, 5.1 * u, -6.1 * u, 0.3 * u);
      ctx.lineTo(-6.1 * u, -5.0 * u);
      ctx.closePath();
      const blockFlash = !isDown && blockedCount > 0 && Math.sin(wallTime * 8) > 0.35;
      ctx.fillStyle = hexWithAlpha(rawAccent, blockFlash ? 0.28 : 0.09);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Inner keyhole lock tick
      ctx.beginPath();
      ctx.arc(0, -1.2 * u, 1.45 * u, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 0.1 * u);
      ctx.lineTo(0, 3.0 * u);
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.stroke();
      break;
    }

    case 'load_balancer': {
      // Ultra-clean Bezier split-flow glyph: 1 left entry dot -> 2 Bezier curves + center line -> 3 #00E5FF dots
      ctx.strokeStyle = hexWithAlpha(primaryInk, isGhost ? 0.82 : 0.88);
      ctx.lineWidth = thinLw;
      ctx.beginPath();
      // Center straight line
      ctx.moveTo(-5.2 * u, 0);
      ctx.lineTo(5.2 * u, 0);
      // Top Bezier curve
      ctx.moveTo(-5.2 * u, 0);
      ctx.bezierCurveTo(-0.4 * u, 0, 0.4 * u, -5.5 * u, 5.2 * u, -5.5 * u);
      // Bottom Bezier curve
      ctx.moveTo(-5.2 * u, 0);
      ctx.bezierCurveTo(-0.4 * u, 0, 0.4 * u, 5.5 * u, 5.2 * u, 5.5 * u);
      ctx.stroke();

      // Left entry dot
      ctx.beginPath();
      ctx.arc(-6.6 * u, 0, 1.6 * u, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();

      // 3 crisp terminal dots
      const yOuts = [-5.5 * u, 0, 5.5 * u];
      for (let i = 0; i < yOuts.length; i += 1) {
        ctx.beginPath();
        ctx.arc(6.5 * u, yOuts[i], 1.55 * u, 0, Math.PI * 2);
        ctx.fillStyle = accent;
        ctx.fill();
      }
      break;
    }

    case 'app_server': {
      // Sleek minimal twin stacked horizontal server rack drawers (14x4.5 rounded outlines + #D8FF00 LEDs)
      const dw = 14.0 * u;
      const dh = 4.6 * u;
      const dr = 1.4 * u;
      const yTop = -5.8 * u;
      const yBot = 1.2 * u;

      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      drawRoundedRectPath(ctx, -dw * 0.5, yTop, dw, dh, dr);
      ctx.stroke();
      drawRoundedRectPath(ctx, -dw * 0.5, yBot, dw, dh, dr);
      ctx.stroke();

      // Subtle vent ticks on right side of each drawer
      ctx.strokeStyle = hexWithAlpha(primaryInk, 0.42);
      ctx.lineWidth = thinLw;
      ctx.beginPath();
      ctx.moveTo(1.2 * u, yTop + dh * 0.5);
      ctx.lineTo(4.4 * u, yTop + dh * 0.5);
      ctx.moveTo(1.2 * u, yBot + dh * 0.5);
      ctx.lineTo(4.4 * u, yBot + dh * 0.5);
      ctx.stroke();

      // Tiny Acid Volt status LED dots on left
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(-4.2 * u, yTop + dh * 0.5, 1.05 * u, 0, Math.PI * 2);
      ctx.arc(-4.2 * u, yBot + dh * 0.5, 1.05 * u, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'ws_gateway': {
      // Crisp minimal bi-directional parallel arrow lines (-> top #38F2D6, <- bottom #F4F6F9)
      const yOff = 3.2 * u;
      const tipX = 6.8 * u;
      const chev = 2.8 * u;

      ctx.lineWidth = lw;
      // Top arrow -> right
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-tipX, -yOff);
      ctx.lineTo(tipX, -yOff);
      ctx.moveTo(tipX - chev, -yOff - chev);
      ctx.lineTo(tipX, -yOff);
      ctx.lineTo(tipX - chev, -yOff + chev);
      ctx.stroke();

      // Bottom arrow <- left
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(tipX, yOff);
      ctx.lineTo(-tipX, yOff);
      ctx.moveTo(-tipX + chev, yOff - chev);
      ctx.lineTo(-tipX, yOff);
      ctx.lineTo(-tipX + chev, yOff + chev);
      ctx.stroke();
      break;
    }

    case 'chunker': {
      // Left solid square + vertical #FFD000 dashed laser cut + 2x2 separated #FFD000 mini-squares
      drawRoundedRectPath(ctx, -7.8 * u, -3.1 * u, 5.4 * u, 6.2 * u, 1.2 * u);
      ctx.fillStyle = hexWithAlpha(primaryInk, isGhost ? 0.85 : 0.92);
      ctx.fill();

      // Vertical dashed laser cut line
      ctx.save();
      ctx.setLineDash([2.1 * u, 1.9 * u]);
      ctx.strokeStyle = accent;
      ctx.lineWidth = thinLw;
      ctx.beginPath();
      ctx.moveTo(-0.4 * u, -7.2 * u);
      ctx.lineTo(-0.4 * u, 7.2 * u);
      ctx.stroke();
      ctx.restore();

      // 2x2 crisp separated mini-squares on the right
      const sq = 2.6 * u;
      const xs = [1.8 * u, 5.3 * u];
      const ys = [-3.4 * u, 0.8 * u];
      ctx.fillStyle = accent;
      for (let ix = 0; ix < 2; ix += 1) {
        for (let iy = 0; iy < 2; iy += 1) {
          drawRoundedRectPath(ctx, xs[ix], ys[iy], sq, sq, 0.65 * u);
          ctx.fill();
        }
      }
      break;
    }

    case 'transcoder': {
      // Sleek rounded media frame (15x11 #F4F6F9) with crisp #FF6B1A play triangle centered inside
      drawRoundedRectPath(ctx, -7.5 * u, -5.5 * u, 15.0 * u, 11.0 * u, 2.2 * u);
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-1.8 * u, -2.9 * u);
      ctx.lineTo(3.4 * u, 0);
      ctx.lineTo(-1.8 * u, 2.9 * u);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(0.9, 1.0 * zoom);
      ctx.stroke();
      break;
    }

    case 'fanout_worker': {
      // Minimal broadcast hub: left #FF3B9A node -> 3 radial lines -> 3 sleek right endpoint circles
      const hubX = -5.4 * u;
      const endpoints: Array<[number, number]> = [
        [5.6 * u, -5.5 * u],
        [6.3 * u, 0],
        [5.6 * u, 5.5 * u],
      ];

      ctx.strokeStyle = hexWithAlpha(primaryInk, 0.8);
      ctx.lineWidth = thinLw;
      ctx.beginPath();
      for (let i = 0; i < endpoints.length; i += 1) {
        const [ex, ey] = endpoints[i];
        const dx = ex - hubX;
        const dy = ey;
        const len = Math.max(0.001, Math.hypot(dx, dy));
        const ux = dx / len;
        const uy = dy / len;
        ctx.moveTo(hubX + ux * 2.2 * u, uy * 2.2 * u);
        ctx.lineTo(ex - ux * 1.8 * u, ey - uy * 1.8 * u);
      }
      ctx.stroke();

      // Left hub node
      ctx.beginPath();
      ctx.arc(hubX, 0, 2.25 * u, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();

      // 3 sleek right endpoint circles
      ctx.strokeStyle = ink;
      ctx.lineWidth = thinLw;
      for (let i = 0; i < endpoints.length; i += 1) {
        const [ex, ey] = endpoints[i];
        ctx.beginPath();
        ctx.arc(ex, ey, 1.65 * u, 0, Math.PI * 2);
        ctx.fillStyle = P.chipBase;
        ctx.fill();
        ctx.stroke();
      }
      break;
    }

    case 'queue': {
      // Horizontal buffer pipe (top/bottom rails) + 4 vertical rounded message pills lighting up
      const railHalfW = 7.6 * u;
      const railY = 5.4 * u;
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(-railHalfW, -railY);
      ctx.lineTo(railHalfW, -railY);
      ctx.moveTo(-railHalfW, railY);
      ctx.lineTo(railHalfW, railY);
      ctx.stroke();

      const slots = 4;
      const pillW = 2.2 * u;
      const pillH = 6.6 * u;
      const gap = 1.45 * u;
      const totalW = slots * pillW + (slots - 1) * gap;
      const startX = -totalW * 0.5;
      const filled = isDown
        ? 0
        : queueRatio > 0.01
          ? Math.max(1, Math.min(slots, Math.ceil(queueRatio * slots)))
          : isGhost
            ? 2
            : 0;

      for (let i = 0; i < slots; i += 1) {
        const px = startX + i * (pillW + gap);
        const isActive = i < filled;
        drawRoundedRectPath(ctx, px, -pillH * 0.5, pillW, pillH, 1.0 * u);
        ctx.fillStyle = isActive ? accent : P.queueSlotFill;
        ctx.fill();
        if (!isActive) {
          ctx.strokeStyle = accent;
          ctx.lineWidth = Math.max(0.75, 0.85 * zoom);
          ctx.stroke();
        }
      }
      break;
    }

    case 'cache': {
      // Crisp minimal Lucide Zap lightning bolt
      ctx.beginPath();
      ctx.moveTo(1.2 * u, -7.7 * u);
      ctx.lineTo(-5.8 * u, 0.7 * u);
      ctx.lineTo(-0.3 * u, 0.7 * u);
      ctx.lineTo(-1.3 * u, 7.7 * u);
      ctx.lineTo(5.8 * u, -0.7 * u);
      ctx.lineTo(0.3 * u, -0.7 * u);
      ctx.closePath();
      ctx.fillStyle = isDown ? P.cacheBoltFillDown : P.cacheBoltFill;
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = lw;
      ctx.stroke();
      break;
    }

    case 'sql_db': {
      // Minimalist 3-tier Database Cylinder (Lucide Database precision) in #3B82F6 & #F4F6F9
      const rx = 6.1 * u;
      const ry = 2.1 * u;
      const topY = -5.1 * u;
      const midY = 0.1 * u;
      const botY = 5.1 * u;

      // Vertical sides + bottom curved arc
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(-rx, topY);
      ctx.lineTo(-rx, botY);
      ctx.ellipse(0, botY, rx, ry, 0, Math.PI, 0, true);
      ctx.lineTo(rx, topY);
      ctx.stroke();

      // Middle curved disc arc
      ctx.strokeStyle = hexWithAlpha(rawAccent, isDown ? 0.6 : 0.85);
      ctx.lineWidth = thinLw;
      ctx.beginPath();
      ctx.ellipse(0, midY, rx, ry, 0, 0, Math.PI, false);
      ctx.stroke();

      // Top ellipse cap
      ctx.beginPath();
      ctx.ellipse(0, topY, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = hexWithAlpha(rawAccent, isDown ? 0.1 : 0.2);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = lw;
      ctx.stroke();
      break;
    }

    case 'read_replica': {
      // Smaller primary cylinder outline (#64708A) + bright foreground #00E5FF twin copy + subtle sync arrow
      const backCx = -3.0 * u;
      const backRx = 3.9 * u;
      const backRy = 1.4 * u;
      const backTop = -5.3 * u;
      const backBot = 1.4 * u;

      ctx.strokeStyle = isDown ? P.iconMutedDown : P.iconMuted;
      ctx.lineWidth = thinLw;
      ctx.beginPath();
      ctx.moveTo(backCx - backRx, backTop);
      ctx.lineTo(backCx - backRx, backBot);
      ctx.ellipse(backCx, backBot, backRx, backRy, 0, Math.PI, 0, true);
      ctx.lineTo(backCx + backRx, backTop);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(backCx, backTop, backRx, backRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Foreground twin copy cylinder
      const fgCx = 2.6 * u;
      const fgRx = 4.2 * u;
      const fgRy = 1.5 * u;
      const fgTop = -1.2 * u;
      const fgBot = 5.4 * u;

      // Mask overlap behind foreground cylinder for razor-clean line separation
      ctx.beginPath();
      ctx.moveTo(fgCx - fgRx, fgTop);
      ctx.lineTo(fgCx - fgRx, fgBot);
      ctx.ellipse(fgCx, fgBot, fgRx, fgRy, 0, Math.PI, 0, true);
      ctx.lineTo(fgCx + fgRx, fgTop);
      ctx.closePath();
      ctx.fillStyle = P.chipBase;
      ctx.fill();

      ctx.strokeStyle = accent;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(fgCx - fgRx, fgTop);
      ctx.lineTo(fgCx - fgRx, fgBot);
      ctx.ellipse(fgCx, fgBot, fgRx, fgRy, 0, Math.PI, 0, true);
      ctx.lineTo(fgCx + fgRx, fgTop);
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(fgCx, fgTop, fgRx, fgRy, 0, 0, Math.PI * 2);
      ctx.fillStyle = hexWithAlpha(rawAccent, isDown ? 0.1 : 0.18);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Subtle sync arrow from primary to replica
      ctx.strokeStyle = ink;
      ctx.lineWidth = thinLw;
      ctx.beginPath();
      ctx.moveTo(2.4 * u, -5.6 * u);
      ctx.quadraticCurveTo(5.6 * u, -5.6 * u, 5.6 * u, -3.4 * u);
      ctx.moveTo(4.2 * u, -4.4 * u);
      ctx.lineTo(5.6 * u, -3.2 * u);
      ctx.lineTo(6.9 * u, -4.5 * u);
      ctx.stroke();
      break;
    }

    case 'shard_router': {
      // Partition-key router glyph: left input stem -> central hash diamond -> 3 shard target routes
      ctx.strokeStyle = accent;
      ctx.lineWidth = lw;
      // Input stem from left
      ctx.beginPath();
      ctx.moveTo(-7.2 * u, 0);
      ctx.lineTo(-3.6 * u, 0);
      ctx.stroke();

      // Central hash-key diamond
      ctx.beginPath();
      ctx.moveTo(-3.6 * u, 0);
      ctx.lineTo(0, -3.6 * u);
      ctx.lineTo(3.6 * u, 0);
      ctx.lineTo(0, 3.6 * u);
      ctx.closePath();
      ctx.fillStyle = hexWithAlpha(rawAccent, isDown ? 0.08 : 0.18);
      ctx.fill();
      ctx.stroke();

      // Three clean output branches to shard targets
      const branchYs = [-5.0 * u, 0, 5.0 * u];
      for (const by of branchYs) {
        ctx.beginPath();
        ctx.moveTo(3.6 * u, 0);
        ctx.lineTo(6.6 * u, by);
        ctx.strokeStyle = accent;
        ctx.lineWidth = thinLw;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(6.8 * u, by, 1.15 * u, 0, Math.PI * 2);
        ctx.fillStyle = hexWithAlpha(primaryInk, 0.9);
        ctx.fill();
      }
      break;
    }

    case 'sharded_db': {
      // 2x2 precision grid of 4 rounded #7A5CFF shard cells with subtle inner dot highlights
      const cell = 6.0 * u;
      const rad = 1.5 * u;
      const offsets = [-7.1 * u, 1.1 * u];
      for (let ix = 0; ix < 2; ix += 1) {
        for (let iy = 0; iy < 2; iy += 1) {
          const sx = offsets[ix];
          const sy = offsets[iy];
          drawRoundedRectPath(ctx, sx, sy, cell, cell, rad);
          ctx.fillStyle = hexWithAlpha(rawAccent, isDown ? 0.08 : 0.15);
          ctx.fill();
          ctx.strokeStyle = accent;
          ctx.lineWidth = lw;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(sx + cell * 0.5, sy + cell * 0.5, 0.9 * u, 0, Math.PI * 2);
          ctx.fillStyle = hexWithAlpha(primaryInk, 0.85);
          ctx.fill();
        }
      }
      break;
    }

    case 'object_storage': {
      // Minimalist stacked archive box (Package/Archive glyph in #F4F6F9 with lid seam & label notch)
      drawRoundedRectPath(ctx, -7.6 * u, -6.2 * u, 15.2 * u, 3.6 * u, 1.1 * u);
      ctx.fillStyle = hexWithAlpha(primaryInk, isDown ? 0.06 : 0.11);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Box body flush below lid seam
      drawRoundedRectPath(ctx, -6.1 * u, -2.6 * u, 12.2 * u, 8.8 * u, 1.3 * u);
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Subtle center label handle notch
      ctx.beginPath();
      ctx.moveTo(-2.3 * u, 1.3 * u);
      ctx.lineTo(2.3 * u, 1.3 * u);
      ctx.strokeStyle = hexWithAlpha(primaryInk, 0.82);
      ctx.lineWidth = Math.max(1.3, 1.65 * zoom);
      ctx.stroke();
      break;
    }

    case 'monitor': {
      // Minimalist oscilloscope heartbeat pulse (Activity ECG line in #00E599) inside crisp subtle frame
      drawRoundedRectPath(ctx, -7.6 * u, -6.1 * u, 15.2 * u, 12.2 * u, 2.0 * u);
      ctx.strokeStyle = hexWithAlpha(primaryInk, 0.34);
      ctx.lineWidth = thinLw;
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1.3, 1.6 * zoom);
      ctx.beginPath();
      ctx.moveTo(-5.8 * u, 0.5 * u);
      ctx.lineTo(-3.1 * u, 0.5 * u);
      ctx.lineTo(-1.5 * u, -3.9 * u);
      ctx.lineTo(1.1 * u, 4.0 * u);
      ctx.lineTo(2.8 * u, -0.9 * u);
      ctx.lineTo(4.2 * u, 0.5 * u);
      ctx.lineTo(5.8 * u, 0.5 * u);
      ctx.stroke();

      if (!isDown) {
        ctx.beginPath();
        ctx.arc(5.8 * u, 0.5 * u, 1.05 * u, 0, Math.PI * 2);
        ctx.fillStyle = ink;
        ctx.fill();
      }
      break;
    }
  }

  ctx.restore();
}

const compactNames: Record<NodeKind, string> = {
  internet: 'Web', celebrity_source: 'Viral', dns: 'DNS', cdn: 'CDN',
  gateway: 'API', load_balancer: 'Balance', app_server: 'App', ws_gateway: 'Socket',
  chunker: 'Split', transcoder: 'Encode', fanout_worker: 'Feed', queue: 'Queue',
  cache: 'Cache', sql_db: 'SQL', read_replica: 'Replica', shard_router: 'Router', sharded_db: 'Shards',
  object_storage: 'Files', monitor: 'Health',
};

function renderTileFace(
  ctx: CanvasRenderingContext2D,
  kind: NodeKind,
  centerX: number,
  centerY: number,
  zoom: number,
  wallTime: number,
  node?: CityNode,
): void {
  const catalog = NODE_CATALOG[kind];
  const down = node?.status === 'down' || node?.status === 'degraded';
  const compact = zoom < 0.54;
  const name = PLAIN_BUILDING_LABELS[kind];
  const lines = compact ? [compactNames[kind]] : kind === 'ws_gateway' ? ['Web', 'Socket'] : name.split(' ');
  const iconRadius = (compact ? 19 : 15) * zoom;
  const iconY = centerY - (compact ? 14 : 20) * zoom;
  const queueRatio = node && catalog.maxQueue ? Math.min(1, node.queueDepth / catalog.maxQueue) : 0;
  ctx.save();
  renderMachineIcon(ctx, kind, centerX, iconY, iconRadius, iconRadius / 8.5,
    queueRatio, node?.blockedCount ?? 0, down, wallTime, !node);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const fontSize = compact ? (lines[0].length > 5 ? 20 : 23) : 15.5;
  ctx.font = `600 ${fontSize * zoom}px "IBM Plex Sans", sans-serif`;
  ctx.fillStyle = P.iconInk;
  const firstY = compact ? 16 : lines.length === 1 ? 12 : 4;
  lines.forEach((line, index) => {
    ctx.fillText(line, centerX, centerY + (firstY + index * 16.5) * zoom);
  });
  ctx.restore();
}

function renderMachineTile(
  ctx: CanvasRenderingContext2D,
  kind: NodeKind,
  centerX: number,
  centerY: number,
  zoom: number,
  wallTime: number,
  outline: string | undefined,
  node?: CityNode,
): void {
  const catalog = NODE_CATALOG[kind];
  const down = node?.status === 'down' || node?.status === 'degraded';
  const repairing = node?.status === 'repairing';
  const accent = down ? P.red : resolveChipAccent(catalog.accentColor);
  const width = NODE_W * zoom;
  const height = NODE_H * zoom;
  const left = centerX - width / 2;
  const top = centerY - height / 2;
  const radius = 14 * zoom;
  ctx.save();
  drawRoundedRectPath(ctx, left, top + 3 * zoom, width, height, radius);
  ctx.fillStyle = P.chipShadow;
  ctx.fill();
  drawRoundedRectPath(ctx, left, top, width, height, radius);
  ctx.fillStyle = down ? P.downTop : catalog.isSource ? P.sourceTop : P.chipTop;
  ctx.fill();
  const wash = ctx.createLinearGradient(0, top, 0, centerY + 8 * zoom);
  wash.addColorStop(0, hexWithAlpha(accent, P.isLight ? 0.09 : 0.12));
  wash.addColorStop(1, hexWithAlpha(accent, 0));
  ctx.fillStyle = wash;
  ctx.fill();
  ctx.strokeStyle = outline ?? (down ? accent : hexWithAlpha(P.iconInk, P.isLight ? 0.18 : 0.23));
  ctx.lineWidth = Math.max(1, (outline ? 2.6 : 1.2) * zoom);
  ctx.stroke();

  renderTileFace(ctx, kind, centerX, centerY, zoom, wallTime, node);
  if (node && !catalog.isSource) {
    // Crisp corner micro-badges for upgraded level (L2/L3) and DB engine (LSM/B-T)
    if (zoom >= 0.44 && node.tier > 1) {
      const badgeText = `L${node.tier}`;
      const badgeW = 19 * zoom;
      const badgeH = 12.5 * zoom;
      const bx = left + width - badgeW - 4.5 * zoom;
      const by = top + 4.5 * zoom;
      drawRoundedRectPath(ctx, bx, by, badgeW, badgeH, 3.5 * zoom);
      ctx.fillStyle = P.voltSolid;
      ctx.fill();
      ctx.font = `800 ${8.2 * zoom}px "JetBrains Mono", monospace`;
      ctx.fillStyle = P.voltOnSolid;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, bx + badgeW * 0.5, by + badgeH * 0.5 + 0.4 * zoom);
    }

    if (zoom >= 0.5 && (kind === 'sql_db' || kind === 'sharded_db')) {
      const engine = node.config.storageEngine ?? (kind === 'sql_db' ? 'b-tree' : 'lsm-tree');
      const engineTag = engine === 'lsm-tree' ? 'LSM' : 'B-T';
      const tagW = 22 * zoom;
      const tagH = 12 * zoom;
      const tx = left + 4.5 * zoom;
      const ty = top + 4.5 * zoom;
      drawRoundedRectPath(ctx, tx, ty, tagW, tagH, 3.5 * zoom);
      ctx.fillStyle = hexWithAlpha(engine === 'lsm-tree' ? P.cyan : accent, P.isLight ? 0.16 : 0.24);
      ctx.fill();
      ctx.strokeStyle = hexWithAlpha(engine === 'lsm-tree' ? P.cyan : accent, 0.55);
      ctx.lineWidth = Math.max(0.75, 0.85 * zoom);
      ctx.stroke();
      ctx.font = `700 ${7.4 * zoom}px "JetBrains Mono", monospace`;
      ctx.fillStyle = P.iconInk;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(engineTag, tx + tagW * 0.5, ty + tagH * 0.5 + 0.3 * zoom);
    }

    const ratio = down ? 1 : repairing ? node.repairProgress : node.loadRatio;
    const barWidth = 46 * zoom;
    const barTop = top + height - 8 * zoom;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, 3 * zoom);
    ctx.beginPath();
    ctx.moveTo(centerX - barWidth / 2, barTop);
    ctx.lineTo(centerX + barWidth / 2, barTop);
    ctx.strokeStyle = hexWithAlpha(P.iconInk, 0.14);
    ctx.stroke();
    if (ratio > 0) {
      ctx.beginPath();
      ctx.moveTo(centerX - barWidth / 2, barTop);
      ctx.lineTo(centerX + (Math.min(1, ratio) - 0.5) * barWidth, barTop);
      ctx.strokeStyle = down ? P.red : repairing ? P.green : ratio < 0.65 ? accent : getTrafficSignalColor(ratio);
      ctx.stroke();
    }
  }
  ctx.restore();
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

  if (node.status === 'down') {
    return {
      level: 'red',
      label: 'DOWN',
      isRepairButton: false,
    };
  }

  if (node.status === 'degraded') {
    return {
      level: 'red',
      label: 'SLOW',
      isRepairButton: false,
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
        ? `WAIT ${Math.round(queueRatio * 100)}%`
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
  stacked: boolean,
): RectBox | undefined {
  const bob = spec.level === 'red' ? Math.abs(Math.sin(wallTime * 7.5)) * 2.4 : 0;

  const bgColor =
    spec.level === 'red'
      ? isRepairHovered
        ? P.redHover
        : P.red
      : spec.level === 'yellow'
        ? P.yellow
        : P.green;
  const textColor =
    spec.level === 'red'
      ? P.pointerTextOnRed
      : spec.level === 'yellow'
        ? P.pointerTextOnYellow
        : P.pointerTextOnGreen;

  ctx.font = '800 9px "JetBrains Mono", monospace';
  const textW = ctx.measureText(spec.label).width;
  const pillW = Math.min(66, Math.max(26, textW + 10));
  const pillH = 15;
  const arrowH = stacked ? 0 : 4.5;
  const arrowHalfW = 4;
  const gap = (TILE_SIZE - NODE_H) * zoom;
  const tipY = stacked ? chassisTopY + (pillH - gap) / 2 : chassisTopY - Math.max(3.5, 4.5 * zoom) - bob;

  const px = cx - pillW * 0.5;
  const py = tipY - arrowH - pillH;
  const r = 5;

  // Subtle ground offset shadow
  ctx.fillStyle = P.groundShadow;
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
  ctx.strokeStyle = isRepairHovered ? P.carbonInk : P.outline;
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
    // Articulated top-down freight truck: cab + 3 crisp Marathon orange/yellow containers
    const trailerStep = Math.max(7.5, 10.6 * zoom);
    const contL = Math.max(6.2, 8.8 * zoom);
    const contW = Math.max(4.8, 6.8 * zoom);
    const trailerColors = [P.orange, P.yellow, P.orange];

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
    ctx.strokeStyle = P.axisText;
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

      ctx.fillStyle = P.groundShadow;
      ctx.fillRect(-contL * 0.5 + 1.2, -contW * 0.5 + 1.4, contL, contW);

      ctx.fillStyle = trailerColors[t - 1];
      ctx.fillRect(-contL * 0.5, -contW * 0.5, contL, contW);

      ctx.strokeStyle = P.packetRib;
      ctx.lineWidth = Math.max(0.7, 0.9 * zoom);
      ctx.beginPath();
      ctx.moveTo(-contL * 0.16, -contW * 0.48);
      ctx.lineTo(-contL * 0.16, contW * 0.48);
      ctx.moveTo(contL * 0.16, -contW * 0.48);
      ctx.lineTo(contL * 0.16, contW * 0.48);
      ctx.stroke();

      ctx.strokeStyle = P.outline;
      ctx.lineWidth = Math.max(0.95, 1.15 * zoom);
      ctx.strokeRect(-contL * 0.5, -contW * 0.5, contL, contW);
      ctx.restore();
    }

    // Tractor cab at front
    const cabL = Math.max(6.8, 9.6 * zoom);
    const cabW = Math.max(5.2, 7.4 * zoom);
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(head.angle);

    ctx.fillStyle = P.groundShadow;
    ctx.fillRect(-cabL * 0.5 + 1.2, -cabW * 0.5 + 1.4, cabL, cabW);

    drawRoundedRectPath(ctx, -cabL * 0.5, -cabW * 0.5, cabL, cabW, 1.5 * zoom);
    ctx.fillStyle = P.chalk;
    ctx.fill();
    ctx.strokeStyle = P.outline;
    ctx.lineWidth = Math.max(1.0, 1.2 * zoom);
    ctx.stroke();

    // Windshield bar
    ctx.fillStyle = P.chalkInk;
    ctx.fillRect(cabL * 0.08, -cabW * 0.34, cabL * 0.24, cabW * 0.68);

    // Yellow nose headlights
    ctx.fillStyle = P.yellow;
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
      ctx.fillStyle = P.groundShadow;
      ctx.fillRect(-half + 1, -half + 1.2, sz, sz);
      ctx.fillStyle = P.cyan;
      ctx.fillRect(-half, -half, sz, sz);
      ctx.fillStyle = P.packetSpecular;
      ctx.fillRect(-half + 1.2, -half + 1.2, sz * 0.3, sz * 0.3);
      ctx.strokeStyle = P.outline;
      ctx.lineWidth = olw;
      ctx.strokeRect(-half, -half, sz, sz);
      break;
    }

    case 'write': {
      ctx.fillStyle = P.groundShadow;
      ctx.fillRect(-half + 1, -half + 1.2, sz, sz);
      ctx.fillStyle = P.orange;
      ctx.fillRect(-half, -half, sz, sz);
      ctx.fillStyle = P.chalkInk;
      ctx.fillRect(-sz * 0.16, -sz * 0.16, sz * 0.32, sz * 0.32);
      ctx.strokeStyle = P.outline;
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
      ctx.fillStyle = P.green;
      ctx.fill();
      ctx.strokeStyle = P.outline;
      ctx.lineWidth = olw;
      ctx.stroke();
      break;
    }

    case 'chunk': {
      const cs = Math.max(4.6, 6.4 * zoom);
      const ch = cs * 0.5;
      ctx.fillStyle = P.groundShadow;
      ctx.fillRect(-ch + 0.9, -ch + 1.1, cs, cs);
      ctx.fillStyle = P.yellow;
      ctx.fillRect(-ch, -ch, cs, cs);
      ctx.strokeStyle = P.outline;
      ctx.lineWidth = olw;
      ctx.strokeRect(-ch, -ch, cs, cs);
      break;
    }

    case 'realtime': {
      // Twin paired Cyan + Chalk crates
      const tw = Math.max(4.0, 5.4 * zoom);
      ctx.fillStyle = P.cyan;
      ctx.fillRect(-tw * 1.05, -tw * 0.5, tw, tw);
      ctx.strokeStyle = P.outline;
      ctx.lineWidth = Math.max(0.8, 1.0 * zoom);
      ctx.strokeRect(-tw * 1.05, -tw * 0.5, tw, tw);

      ctx.fillStyle = P.chalk;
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
      ctx.fillStyle = P.magenta;
      ctx.fill();
      ctx.strokeStyle = P.outline;
      ctx.lineWidth = olw;
      ctx.stroke();

      ctx.fillStyle = P.packetSpecular;
      ctx.fillRect(-1.3 * zoom, -1.3 * zoom, 2.6 * zoom, 2.6 * zoom);
      break;
    }

    case 'payment': {
      // Armored Chalk crate with crisp Yellow perimeter band
      const ps = Math.max(6.4, 8.6 * zoom);
      const ph = ps * 0.5;
      ctx.fillStyle = P.groundShadow;
      ctx.fillRect(-ph + 1, -ph + 1.2, ps, ps);

      ctx.fillStyle = P.yellow;
      ctx.fillRect(-ph, -ph, ps, ps);
      ctx.fillStyle = P.chalk;
      ctx.fillRect(-ph + 1.8 * zoom, -ph + 1.8 * zoom, ps - 3.6 * zoom, ps - 3.6 * zoom);
      ctx.strokeStyle = P.outline;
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
      ctx.fillStyle = P.red;
      ctx.fill();
      ctx.strokeStyle = P.outline;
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
  theme = 'dark',
  dockDrag = null,
  minGridSize,
  onChangeGridSize,
  dropTileResolverRef,
  onSelectNode,
  onMoveNode,
  onStartConnect,
  onUpgradeNode,
  onPlaceNode,
  onConnectNodes,
  onDeleteNode,
  onDeleteEdge,
  onRepairNode,
  onCancelTool,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [menu, setMenu] = useState<BoardTarget | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<ThemeMode>(theme);
  themeRef.current = theme;

  const propsRef = useRef({
    state,
    mission,
    tool,
    selectedNodeId,
    showGhostBlueprint,
    dockDrag,
    onSelectNode,
    onMoveNode,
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
    dockDrag,
    onSelectNode,
    onMoveNode,
    onPlaceNode,
    onConnectNodes,
    onDeleteNode,
    onDeleteEdge,
    onRepairNode,
    onCancelTool,
  };

  const sizeRef = useRef({ width: 0, height: 0, left: 0, top: 0 });
  const cameraRef = useRef<CameraTransform>({ originX: 80, originY: 88, zoom: 0.85 });
  const targetCameraRef = useRef<CameraTransform | null>(null);
  const hasAutoFitRef = useRef(false);

  const activePointersRef = useRef<Map<number, ActivePointer>>(new Map());
  const pinchRef = useRef<PinchState | null>(null);
  const suppressTapUntilIdleRef = useRef(false);
  const lastPointerTypeRef = useRef<string>('mouse');

  const hoverRef = useRef<HoverState>({
    mouseX: 0,
    mouseY: 0,
    insideCanvas: false,
    tile: null,
    nodeId: null,
    edgeId: null,
    repairPillNodeId: null,
    wireHandleNodeId: null,
    clientBadgeDnsId: null,
  });

  const dragRef = useRef<DragState>({
    active: false,
    mode: 'pan',
    button: 0,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startOriginX: 0,
    startOriginY: 0,
    wireFromId: null,
    wireOrigin: null,
    moved: false,
  });

  const nodeHitsRef = useRef<NodeHitArea[]>([]);
  const edgeHitsRef = useRef<EdgeHitSegment[]>([]);
  const clientBadgeHitsRef = useRef<ClientBadgeHitArea[]>([]);

  const [gridMenuOpen, setGridMenuOpen] = useState(false);
  const [draftCols, setDraftCols] = useState<string>(String(mission.gridCols));
  const [draftRows, setDraftRows] = useState<string>(String(mission.gridRows));
  const gridControlRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraftCols(String(mission.gridCols));
    setDraftRows(String(mission.gridRows));
  }, [mission.gridCols, mission.gridRows]);

  useEffect(() => {
    if (!gridMenuOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (
        gridControlRef.current &&
        event.target instanceof Node &&
        !gridControlRef.current.contains(event.target)
      ) {
        setGridMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setGridMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [gridMenuOpen]);

  const localConnectFromRef = useRef<string | null>(
    tool.mode === 'connect' ? tool.fromNodeId : null,
  );
  const [connectPromptFromId, setConnectPromptFromId] = useState<string | null>(
    tool.mode === 'connect' ? tool.fromNodeId : null,
  );
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [cursorStyle, setCursorStyle] = useState<string>('default');

  const clearHoverState = useCallback(() => {
    hoverRef.current.insideCanvas = false;
    hoverRef.current.tile = null;
    hoverRef.current.nodeId = null;
    hoverRef.current.edgeId = null;
    hoverRef.current.repairPillNodeId = null;
    hoverRef.current.wireHandleNodeId = null;
    hoverRef.current.clientBadgeDnsId = null;
  }, []);

  const resolveDropAtClient = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    if (
      typeof document !== 'undefined' &&
      typeof document.elementFromPoint === 'function' &&
      document.elementFromPoint(clientX, clientY) !== canvas
    ) {
      return null;
    }
    const rect = canvas.getBoundingClientRect();
    return resolveCanvasDropTile(
      clientX,
      clientY,
      rect,
      cameraRef.current,
      propsRef.current.mission,
    );
  }, []);

  useEffect(() => {
    if (!dropTileResolverRef) return;
    dropTileResolverRef.current = resolveDropAtClient;
    return () => {
      if (dropTileResolverRef.current === resolveDropAtClient) {
        dropTileResolverRef.current = null;
      }
    };
  }, [dropTileResolverRef, resolveDropAtClient]);

  const startPinchFromActivePointers = useCallback(() => {
    const entries = Array.from(activePointersRef.current.entries());
    if (entries.length < 2) {
      pinchRef.current = null;
      return;
    }
    const [id1, p1] = entries[0];
    const [id2, p2] = entries[1];
    const midX = (p1.x + p2.x) * 0.5;
    const midY = (p1.y + p2.y) * 0.5;
    const startDist = Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y));
    const cam = cameraRef.current;
    const startWorld = screenToGrid(midX, midY, cam.originX, cam.originY, cam.zoom);

    pinchRef.current = {
      active: true,
      pointerIds: [id1, id2],
      startDist,
      startZoom: cam.zoom,
      startWorldX: startWorld.gx,
      startWorldY: startWorld.gy,
    };
  }, []);

  useEffect(() => {
    if (tool.mode === 'connect') {
      localConnectFromRef.current = tool.fromNodeId;
      setConnectPromptFromId(tool.fromNodeId);
    } else {
      localConnectFromRef.current = null;
      setConnectPromptFromId(null);
    }
  }, [tool]);

  // Clear armed quick-wire/connect source if that node was deleted
  useEffect(() => {
    if (connectPromptFromId && !state.nodes.some((n) => n.id === connectPromptFromId)) {
      localConnectFromRef.current = null;
      setConnectPromptFromId(null);
    }
  }, [connectPromptFromId, state.nodes]);

  const fitCameraToMission = useCallback((instant: boolean) => {
    const { width, height } = sizeRef.current;
    if (width < 40 || height < 40) {
      return;
    }
    const { mission: curMission, state: curState } = propsRef.current;
    const isFoundation = curMission.act === 'foundations' || curMission.act === 'scale';
    const fitted = computeSmartFitCamera(
      curMission.gridCols,
      curMission.gridRows,
      curState.nodes,
      width,
      height,
      {
        minVisibleCols: isFoundation ? 12 : 14,
        minVisibleRows: isFoundation ? 8 : 9,
        minZoom: MIN_ZOOM,
      },
    );
    hasAutoFitRef.current = true;
    if (instant) {
      cameraRef.current = fitted;
      targetCameraRef.current = null;
      setZoomPercent(Math.round(fitted.zoom * 100));
    } else {
      targetCameraRef.current = fitted;
    }
  }, []);

  // Initial fit ONLY when switching to a different mission — never when resizing grid or editing
  useEffect(() => {
    hasAutoFitRef.current = false;
    fitCameraToMission(true);
  }, [mission.id, fitCameraToMission]);

  // High-DPI ResizeObserver: fit once on initial mount, then keep camera strictly under user control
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
      const liveRect = container.getBoundingClientRect();
      const nextLeft = liveRect.left;
      const nextTop = liveRect.top;
      const maxDpr = w * h > 1_100_000 ? 2 : 2.5;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const prev = sizeRef.current;
      const targetPixelW = Math.max(1, Math.round(w * dpr));
      const targetPixelH = Math.max(1, Math.round(h * dpr));

      if (
        hasAutoFitRef.current &&
        Math.abs(w - prev.width) < 0.5 &&
        Math.abs(h - prev.height) < 0.5 &&
        Math.abs(nextLeft - prev.left) < 0.5 &&
        Math.abs(nextTop - prev.top) < 0.5 &&
        canvas.width === targetPixelW &&
        canvas.height === targetPixelH
      ) {
        return;
      }

      const hadValidPrev = prev.width >= 40 && prev.height >= 40;
      sizeRef.current = { width: w, height: h, left: nextLeft, top: nextTop };

      if (canvas.width !== targetPixelW || canvas.height !== targetPixelH) {
        canvas.width = targetPixelW;
        canvas.height = targetPixelH;
      }

      if (!hasAutoFitRef.current || !hadValidPrev) {
        targetCameraRef.current = null;
        fitCameraToMission(true);
      } else {
        targetCameraRef.current = null;
        cameraRef.current = preserveCameraOnContainerResize(
          cameraRef.current,
          { left: prev.left, top: prev.top },
          { left: nextLeft, top: nextTop },
        );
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

  // Escape key & window blur clean up canvas-local wire/pinch/drag states
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (dragRef.current.active) {
        suppressTapUntilIdleRef.current = true;
        dragRef.current.active = false;
        dragRef.current.moved = false;
        dragRef.current.wireFromId = null;
        dragRef.current.wireOrigin = null;
        dragRef.current.pointerId = -1;
        return;
      }
      if (localConnectFromRef.current) {
        localConnectFromRef.current = null;
        setConnectPromptFromId(null);
      }
    };

    const handleWindowBlur = () => {
      activePointersRef.current.clear();
      pinchRef.current = null;
      suppressTapUntilIdleRef.current = false;
      dragRef.current.active = false;
      dragRef.current.moved = false;
      dragRef.current.wireFromId = null;
      dragRef.current.wireOrigin = null;
      dragRef.current.pointerId = -1;
      clearHoverState();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [clearHoverState]);

  // Compute live hit tests from pointer screen coordinates (touch-adaptive targets & tie-breaking)
  const updateHoverAt = useCallback((sx: number, sy: number, isTouch = false, includeWires = false) => {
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

    // 1. Repair pills (min 44x44px on touch; skipped in delete mode so edge corridors stay clear)
    if (curTool.mode !== 'delete') {
      let bestPillDistSq = Number.POSITIVE_INFINITY;
      for (let i = hits.length - 1; i >= 0; i -= 1) {
        const h = hits[i];
        if (!h.repairPill) {
          continue;
        }
        const pillBox = isTouch ? expandRectToMinSize(h.repairPill, 44, 44) : h.repairPill;
        if (pointInRect(sx, sy, pillBox)) {
          const pcx = h.repairPill.x + h.repairPill.w * 0.5;
          const pcy = h.repairPill.y + h.repairPill.h * 0.5;
          const distSq = (sx - pcx) * (sx - pcx) + (sy - pcy) * (sy - pcy);
          if (distSq < bestPillDistSq) {
            bestPillDistSq = distSq;
            repairPillNodeId = h.nodeId;
            nodeId = h.nodeId;
          }
        }
      }
    }

    // 2. Quick-wire '+' handle (expanded radius Math.max(22, r + 12) on touch)
    if (!nodeId) {
      let bestHandleDist = Number.POSITIVE_INFINITY;
      for (let i = hits.length - 1; i >= 0; i -= 1) {
        const h = hits[i];
        if (!h.wireHandle) {
          continue;
        }
        const handleRadius = isTouch ? Math.max(22, h.wireHandle.r + 12) : h.wireHandle.r + 4;
        const dist = Math.hypot(sx - h.wireHandle.x, sy - h.wireHandle.y);
        if (dist <= handleRadius && dist < bestHandleDist) {
          bestHandleDist = dist;
          wireHandleNodeId = h.nodeId;
          nodeId = h.nodeId;
        }
      }
    }

    // 3. Tight visual chip body hit with nearest-center tie-breaking
    if (!nodeId) {
      const tightHalfW = (NODE_HALF_W + (isTouch ? 1 : 3)) * cam.zoom;
      const tightHalfH = (NODE_HALF_H + (isTouch ? 1 : 3)) * cam.zoom;
      let bestNodeDistSq = Number.POSITIVE_INFINITY;
      for (let i = hits.length - 1; i >= 0; i -= 1) {
        const h = hits[i];
        if (Math.abs(sx - h.cx) <= tightHalfW && Math.abs(sy - h.cy) <= tightHalfH) {
          const distSq = (sx - h.cx) * (sx - h.cx) + (sy - h.cy) * (sy - h.cy);
          if (distSq < bestNodeDistSq) {
            bestNodeDistSq = distSq;
            nodeId = h.nodeId;
          }
        }
      }
    }

    // 4. Edge delete corridor (24px touch / 12px mouse — checked BEFORE expanded touch node fallback)
    if (!nodeId && (curTool.mode === 'delete' || includeWires)) {
      let bestDist = isTouch ? 24 : 12;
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

    // 5. Expanded node hit box fallback (hitHalfW >= 22, hitHalfH >= 22 on touch) with nearest-center tie-breaking
    if (!nodeId && !edgeId) {
      const expHalfW = Math.max(22, (NODE_HALF_W + 4) * cam.zoom);
      const expHalfH = Math.max(isTouch ? 22 : 19, (NODE_HALF_H + 4) * cam.zoom);
      let bestNodeDistSq = Number.POSITIVE_INFINITY;
      for (let i = hits.length - 1; i >= 0; i -= 1) {
        const h = hits[i];
        if (Math.abs(sx - h.cx) <= expHalfW && Math.abs(sy - h.cy) <= expHalfH) {
          const distSq = (sx - h.cx) * (sx - h.cx) + (sy - h.cy) * (sy - h.cy);
          if (distSq < bestNodeDistSq) {
            bestNodeDistSq = distSq;
            nodeId = h.nodeId;
          }
        }
      }
    }

    // 6. Full-tile occupant fallback
    if (!nodeId && !edgeId && tile) {
      const tileNode = curState.nodes.find((n) => n.gridX === tile.gx && n.gridY === tile.gy);
      if (tileNode) {
        nodeId = tileNode.id;
      }
    }

    let clientBadgeDnsId: string | null = null;
    if (!nodeId && !edgeId) {
      const clientHits = clientBadgeHitsRef.current;
      for (let i = clientHits.length - 1; i >= 0; i -= 1) {
        if (pointInRect(sx, sy, clientHits[i].box)) {
          clientBadgeDnsId = clientHits[i].dnsNodeId;
          break;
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
    hoverRef.current.clientBadgeDnsId = clientBadgeDnsId;

    let nextCursor = 'default';
    if (dragRef.current.active) {
      nextCursor = dragRef.current.mode === 'wire' ? 'crosshair' : 'grabbing';
    } else if (wireHandleNodeId) {
      nextCursor = 'crosshair';
    } else if (repairPillNodeId) {
      nextCursor = 'pointer';
    } else if (curTool.mode === 'place') {
      nextCursor = tile ? 'crosshair' : 'not-allowed';
    } else if (curTool.mode === 'connect' || localConnectFromRef.current) {
      nextCursor = nodeId ? 'pointer' : 'crosshair';
    } else if (curTool.mode === 'delete') {
      nextCursor = nodeId || edgeId ? 'pointer' : 'crosshair';
    } else if (nodeId) {
      nextCursor = 'grab';
    } else if (clientBadgeDnsId) {
      nextCursor = 'help';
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

  // Non-passive wheel & Safari gesture listeners for cursor-anchored / trackpad pinch zoom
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
      const base = event.ctrlKey ? 1.01 : 1.0014;
      const factor = Math.pow(base, -delta);
      applyZoomAround(factor, sx, sy);
      updateHoverAt(sx, sy, false);
    };
    const preventSafariGesture = (event: Event) => {
      event.preventDefault();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('gesturestart', preventSafariGesture, { passive: false });
    canvas.addEventListener('gesturechange', preventSafariGesture, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('gesturestart', preventSafariGesture);
      canvas.removeEventListener('gesturechange', preventSafariGesture);
    };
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
      const isTouch = event.pointerType === 'touch';
      lastPointerTypeRef.current = event.pointerType || 'mouse';

      activePointersRef.current.set(event.pointerId, {
        x: sx,
        y: sy,
        pointerType: event.pointerType || 'mouse',
      });

      if (isTouch) {
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Ignore if capture is rejected for synthetic pointers
        }
      }

      // 2+ active pointers -> enter pinch-to-zoom + 2-finger pan in ALL tool modes
      if (activePointersRef.current.size >= 2) {
        suppressTapUntilIdleRef.current = true;
        targetCameraRef.current = null;
        if (dragRef.current.active) {
          dragRef.current.active = false;
          dragRef.current.moved = false;
          dragRef.current.wireFromId = null;
          dragRef.current.wireOrigin = null;
          dragRef.current.pointerId = -1;
        }
        clearHoverState();
        startPinchFromActivePointers();
        return;
      }

      hoverRef.current.insideCanvas = true;
      updateHoverAt(sx, sy, isTouch);

      const { tool: curTool } = propsRef.current;
      const hover = hoverRef.current;
      const isPrimaryButton = event.button === 0 || (isTouch && event.button <= 0);

      // Quick-wire drag or tap-to-arm from selected node '+' handle
      if (isPrimaryButton && curTool.mode === 'select' && hover.wireHandleNodeId) {
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Ignore capture errors
        }
        dragRef.current = {
          active: true,
          mode: 'wire',
          button: event.button,
          pointerId: event.pointerId,
          startX: sx,
          startY: sy,
          startOriginX: cameraRef.current.originX,
          startOriginY: cameraRef.current.originY,
          wireFromId: hover.wireHandleNodeId,
          wireOrigin: 'handle',
          moved: false,
        };
        setCursorStyle('crosshair');
        return;
      }

      // Connect mode: press-and-drag A -> B wiring (falls back to 2-tap arming on release if !moved)
      if (
        isPrimaryButton &&
        curTool.mode === 'connect' &&
        !localConnectFromRef.current &&
        hover.nodeId
      ) {
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Ignore capture errors
        }
        dragRef.current = {
          active: true,
          mode: 'wire',
          button: event.button,
          pointerId: event.pointerId,
          startX: sx,
          startY: sy,
          startOriginX: cameraRef.current.originX,
          startOriginY: cameraRef.current.originY,
          wireFromId: hover.nodeId,
          wireOrigin: 'connect',
          moved: false,
        };
        setCursorStyle('crosshair');
        return;
      }

      const movingId = isPrimaryButton && curTool.mode === 'select' && !localConnectFromRef.current &&
        !hover.repairPillNodeId ? hover.nodeId : null;
      const allowLeftPan =
        isPrimaryButton &&
        curTool.mode === 'select' &&
        !hover.nodeId &&
        !hover.repairPillNodeId;

      if (event.button === 1 || event.button === 2 || allowLeftPan || movingId) {
        targetCameraRef.current = null;
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Ignore capture errors
        }
        dragRef.current = {
          active: true,
          mode: movingId ? 'move' : 'pan',
          movingId: movingId ?? undefined,
          button: event.button,
          pointerId: event.pointerId,
          startX: sx,
          startY: sy,
          startOriginX: cameraRef.current.originX,
          startOriginY: cameraRef.current.originY,
          wireFromId: null,
          wireOrigin: null,
          moved: false,
        };
      }
    },
    [clearHoverState, startPinchFromActivePointers, updateHoverAt],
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
      const isTouch = event.pointerType === 'touch';
      lastPointerTypeRef.current = event.pointerType || 'mouse';

      // Prune stale uncaptured mouse pointers if buttons were released outside canvas
      if (
        event.pointerType === 'mouse' &&
        event.buttons === 0 &&
        activePointersRef.current.has(event.pointerId)
      ) {
        activePointersRef.current.delete(event.pointerId);
      }

      if (activePointersRef.current.has(event.pointerId)) {
        activePointersRef.current.set(event.pointerId, {
          x: sx,
          y: sy,
          pointerType: event.pointerType || 'mouse',
        });
      } else if (isTouch) {
        // Ignore stray touch moves without an active touch contact
        return;
      }

      // Active 2-finger pinch-to-zoom + 2-finger pan
      const pinch = pinchRef.current;
      if (pinch && pinch.active) {
        const p1 = activePointersRef.current.get(pinch.pointerIds[0]);
        const p2 = activePointersRef.current.get(pinch.pointerIds[1]);
        if (p1 && p2) {
          const midX = (p1.x + p2.x) * 0.5;
          const midY = (p1.y + p2.y) * 0.5;
          const dist = Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y));
          const nextZoom = Math.max(
            MIN_ZOOM,
            Math.min(MAX_ZOOM, pinch.startZoom * (dist / pinch.startDist)),
          );
          const step = TILE_SIZE * nextZoom;
          const cam = cameraRef.current;
          cam.zoom = nextZoom;
          cam.originX = midX - (pinch.startWorldX + 0.5) * step;
          cam.originY = midY - (pinch.startWorldY + 0.5) * step;
          targetCameraRef.current = null;
          const nextPct = Math.round(nextZoom * 100);
          setZoomPercent((prev) => (prev === nextPct ? prev : nextPct));
        }
        return;
      }

      if (suppressTapUntilIdleRef.current) {
        return;
      }

      hoverRef.current.insideCanvas = true;

      const drag = dragRef.current;
      if (drag.active && (drag.pointerId === -1 || drag.pointerId === event.pointerId)) {
        const dx = sx - drag.startX;
        const dy = sy - drag.startY;
        const dragSlop = isTouch ? 10 : 4;
        if (Math.hypot(dx, dy) > dragSlop) {
          drag.moved = true;
        }
        if (drag.mode === 'pan' && drag.moved) {
          cameraRef.current.originX = drag.startOriginX + dx;
          cameraRef.current.originY = drag.startOriginY + dy;
          setCursorStyle('grabbing');
        }
      }

      updateHoverAt(sx, sy, isTouch);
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
      const isTouch = event.pointerType === 'touch';
      lastPointerTypeRef.current = event.pointerType || 'mouse';

      activePointersRef.current.delete(event.pointerId);
      if (canvas.hasPointerCapture(event.pointerId)) {
        try {
          canvas.releasePointerCapture(event.pointerId);
        } catch {
          // Ignore already-released capture
        }
      }

      // If lifting a finger during/after multi-touch pinch, never fire accidental taps or cancel tools
      if (
        pinchRef.current &&
        (pinchRef.current.pointerIds[0] === event.pointerId ||
          pinchRef.current.pointerIds[1] === event.pointerId)
      ) {
        pinchRef.current = null;
        if (activePointersRef.current.size >= 2) {
          startPinchFromActivePointers();
        }
      }

      if (suppressTapUntilIdleRef.current) {
        if (activePointersRef.current.size === 0) {
          suppressTapUntilIdleRef.current = false;
        }
        if (isTouch) {
          clearHoverState();
        }
        return;
      }

      updateHoverAt(sx, sy, isTouch, event.button === 2);

      const drag = dragRef.current;
      const matchesDrag = drag.active && (drag.pointerId === -1 || drag.pointerId === event.pointerId);
      const wasDragging = matchesDrag;
      const didMove = matchesDrag ? drag.moved : false;
      const dragMode = drag.mode;
      const wireFromId = drag.wireFromId;
      const wireOrigin = drag.wireOrigin;

      if (wasDragging) {
        drag.active = false;
        drag.moved = false;
        drag.wireFromId = null;
        drag.wireOrigin = null;
        drag.pointerId = -1;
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
        onCancelTool: cancelTool,
      } = propsRef.current;
      const hover = hoverRef.current;

      try {
        // Finish quick-wire / connect press-and-drag OR tap-to-arm
        if (wasDragging && dragMode === 'wire' && wireFromId) {
          if (didMove) {
            if (hover.nodeId && hover.nodeId !== wireFromId) {
              connectNodes(wireFromId, hover.nodeId);
            }
            localConnectFromRef.current = null;
            setConnectPromptFromId(null);
          } else if (wireOrigin === 'handle') {
            // Tapping '+' quick-wire handle without dragging arms 2-tap wiring (or toggles off)
            if (localConnectFromRef.current === wireFromId) {
              localConnectFromRef.current = null;
              setConnectPromptFromId(null);
            } else {
              localConnectFromRef.current = wireFromId;
              setConnectPromptFromId(wireFromId);
            }
          } else if (wireOrigin === 'connect') {
            // Tapping a node in connect mode arms it for 2-tap wiring
            const activeFrom = localConnectFromRef.current;
            if (!activeFrom) {
              localConnectFromRef.current = wireFromId;
              setConnectPromptFromId(wireFromId);
            } else if (activeFrom === wireFromId) {
              localConnectFromRef.current = null;
              setConnectPromptFromId(null);
            } else {
              connectNodes(activeFrom, wireFromId);
              localConnectFromRef.current = null;
              setConnectPromptFromId(null);
            }
          }
          if (!isTouch) {
            updateHoverAt(sx, sy, false);
          }
          return;
        }

        if (wasDragging && dragMode === 'move' && didMove && drag.movingId) {
          if (hover.tile && document.elementFromPoint(event.clientX, event.clientY) === canvas) {
            propsRef.current.onMoveNode(drag.movingId, hover.tile.gx, hover.tile.gy);
          }
          setCursorStyle('grab');
          return;
        }

        if (event.button === 2 && wasDragging && !didMove) {
          const nodeId = hover.nodeId ?? hover.wireHandleNodeId ?? hover.repairPillNodeId;
          if (nodeId || hover.edgeId) {
            setMenu({ x: sx, y: sy, nodeId, edgeId: nodeId ? null : hover.edgeId });
          }
          if (localConnectFromRef.current) {
            localConnectFromRef.current = null;
            setConnectPromptFromId(null);
          }
          if (curTool.mode !== 'select') {
            cancelTool();
          }
          if (!isTouch) {
            updateHoverAt(sx, sy, false);
          }
          return;
        }

        const isPrimaryAction = event.button === 0 || (isTouch && event.button <= 0);
        if (!isPrimaryAction || didMove) {
          if (!isTouch) {
            updateHoverAt(sx, sy, false);
          }
          return;
        }

        // Primary tap / click tool dispatch
        if (curTool.mode === 'place') {
          if (hover.nodeId && curState.nodes.some(node => node.id === hover.nodeId &&
            node.gridX === hover.tile?.gx && node.gridY === hover.tile.gy)) {
            cancelTool();
            selectNode(hover.nodeId);
            return;
          }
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
            if (target) {
              deleteNode(target.id);
              cancelTool();
            }
          } else if (hover.edgeId) {
            deleteEdge(hover.edgeId);
            cancelTool();
          }
          return;
        }

        // Select mode: complete or disarm 2-tap quick-wire if armed via '+' handle
        if (localConnectFromRef.current) {
          const armedFrom = localConnectFromRef.current;
          if (hover.nodeId && hover.nodeId !== armedFrom) {
            connectNodes(armedFrom, hover.nodeId);
          }
          localConnectFromRef.current = null;
          setConnectPromptFromId(null);
          return;
        }

        // Select mode
        if (hover.nodeId) {
          // Shift+click from an already selected node wires them immediately
          if (event.shiftKey && curSelectedId && curSelectedId !== hover.nodeId) {
            connectNodes(curSelectedId, hover.nodeId);
            return;
          }

          selectNode(hover.nodeId);
        } else {
          selectNode(null);
        }
      } finally {
        if (isTouch) {
          clearHoverState();
        }
      }
    },
    [clearHoverState, startPinchFromActivePointers, updateHoverAt],
  );

  const handlePointerCancel = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      activePointersRef.current.delete(event.pointerId);
      if (canvas && canvas.hasPointerCapture(event.pointerId)) {
        try {
          canvas.releasePointerCapture(event.pointerId);
        } catch {
          // Ignore already-released capture
        }
      }

      if (dragRef.current.active && (dragRef.current.pointerId === -1 || dragRef.current.pointerId === event.pointerId)) {
        dragRef.current.active = false;
        dragRef.current.moved = false;
        dragRef.current.wireFromId = null;
        dragRef.current.wireOrigin = null;
        dragRef.current.pointerId = -1;
      }

      if (
        pinchRef.current &&
        (pinchRef.current.pointerIds[0] === event.pointerId ||
          pinchRef.current.pointerIds[1] === event.pointerId)
      ) {
        pinchRef.current = null;
        if (activePointersRef.current.size >= 2) {
          startPinchFromActivePointers();
        }
      }

      if (activePointersRef.current.size === 0) {
        suppressTapUntilIdleRef.current = false;
        dragRef.current.active = false;
        dragRef.current.moved = false;
        dragRef.current.wireFromId = null;
        dragRef.current.wireOrigin = null;
        dragRef.current.pointerId = -1;
        pinchRef.current = null;
      }

      if (event.pointerType === 'touch') {
        clearHoverState();
      }
    },
    [clearHoverState, startPinchFromActivePointers],
  );

  const handleDoubleClick = useCallback((event: React.MouseEvent<HTMLCanvasElement>) => {
    event.preventDefault();
  }, []);

  const handlePointerLeave = useCallback(() => {
    clearHoverState();
  }, [clearHoverState]);

  // Main 60fps Canvas 2D requestAnimationFrame render loop
  useEffect(() => {
    let rafId = 0;
    let lastTimestamp = performance.now();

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

      // Sync active canvas palette synchronously before any draw pass (zero GC allocation)
      P = themeRef.current === 'light' ? LIGHT_PALETTE : DARK_PALETTE;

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

      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);

      // =========================================================================
      // LAYER 1: CALM MATTE VOID & SWISS DRAFTING FLOOR
      // =========================================================================
      ctx.fillStyle = P.voidBg;
      ctx.fillRect(0, 0, width, height);

      const cols = curMission.gridCols;
      const rows = curMission.gridRows;
      const tilePx = TILE_SIZE * cam.zoom;
      const boardX = cam.originX;
      const boardY = cam.originY;
      const boardW = cols * tilePx;
      const boardH = rows * tilePx;

      // Clean matte drafting floor (clipped to viewport for crisp 60fps on 100x40 boards)
      const visLeft = Math.max(0, boardX);
      const visTop = Math.max(0, boardY);
      const visRight = Math.min(width, boardX + boardW);
      const visBottom = Math.min(height, boardY + boardH);
      if (visRight > visLeft && visBottom > visTop) {
        ctx.fillStyle = P.floor;
        ctx.fillRect(visLeft, visTop, visRight - visLeft, visBottom - visTop);
      }

      // Whisper-quiet hovered column & row guide highlight
      if (hover.insideCanvas && hover.tile && visRight > visLeft && visBottom > visTop) {
        ctx.fillStyle = P.hoverGuideFill;
        ctx.fillRect(boardX + hover.tile.gx * tilePx, visTop, tilePx, visBottom - visTop);
        ctx.fillRect(visLeft, boardY + hover.tile.gy * tilePx, visRight - visLeft, tilePx);
      }

      // Viewport-culled 1px gridlines (draws only visible columns & rows)
      const visColStart = Math.max(1, Math.floor((0 - boardX) / tilePx));
      const visColEnd = Math.min(cols - 1, Math.ceil((width - boardX) / tilePx));
      const visRowStart = Math.max(1, Math.floor((0 - boardY) / tilePx));
      const visRowEnd = Math.min(rows - 1, Math.ceil((height - boardY) / tilePx));

      if (visRight > visLeft && visBottom > visTop) {
        ctx.strokeStyle = P.gridLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let c = visColStart; c <= visColEnd; c += 1) {
          const x = Math.round(boardX + c * tilePx) + 0.5;
          ctx.moveTo(x, visTop);
          ctx.lineTo(x, visBottom);
        }
        for (let r = visRowStart; r <= visRowEnd; r += 1) {
          const y = Math.round(boardY + r * tilePx) + 0.5;
          ctx.moveTo(visLeft, y);
          ctx.lineTo(visRight, y);
        }
        ctx.stroke();
      }

      // Razor-sharp 1px perimeter border (switches to volt highlight when paused)
      const xL = Math.round(boardX);
      const yT = Math.round(boardY);
      const xR = Math.round(boardX + boardW);
      const yB = Math.round(boardY + boardH);
      ctx.strokeStyle = !curState.running ? P.volt : P.boardBorder;
      ctx.lineWidth = 1;
      ctx.strokeRect(xL + 0.5, yT + 0.5, xR - xL, yB - yT);

      // Crisp 8px corner L-brackets at the 4 corners of the board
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
        ctx.strokeStyle = P.volt;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'square';
        ctx.lineJoin = 'miter';
        ctx.stroke();
      }

      // Borderless floating Swiss axis indices (viewport-culled, adaptive step when zoomed out,
      // and pinned neatly to top/left viewport edges when panned deep into the 100x40 floor)
      if (visRight > visLeft && visBottom > visTop) {
        ctx.font = '600 9px "JetBrains Mono", monospace';
        const labelStep = tilePx < 13 ? 5 : tilePx < 22 ? 2 : 1;
        const firstCol = Math.max(0, Math.floor((0 - boardX) / tilePx));
        const lastCol = Math.min(cols - 1, Math.ceil((width - boardX) / tilePx));
        const firstRow = Math.max(0, Math.floor((0 - boardY) / tilePx));
        const lastRow = Math.min(rows - 1, Math.ceil((height - boardY) / tilePx));
        const colLabelY = yT < 20 ? 15 : yT - 8;
        const rowLabelX = xL < 26 ? 20 : xL - 9;

        // Column indices
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        for (let c = firstCol; c <= lastCol; c += 1) {
          const isColHovered = hover.insideCanvas && hover.tile?.gx === c;
          if (!isColHovered && c % labelStep !== 0) continue;
          const cx = boardX + (c + 0.5) * tilePx;
          if (cx < 24 || cx > width - 12) continue;
          ctx.fillStyle = isColHovered ? P.volt : P.axisText;
          ctx.fillText(String(c).padStart(2, '0'), cx, colLabelY);
          if (isColHovered && yT >= 20) {
            ctx.fillStyle = P.volt;
            ctx.fillRect(Math.round(cx) - 1, yT - 4, 2, 4);
          }
        }

        // Row indices
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let r = firstRow; r <= lastRow; r += 1) {
          const isRowHovered = hover.insideCanvas && hover.tile?.gy === r;
          if (!isRowHovered && r % labelStep !== 0) continue;
          const ry = boardY + (r + 0.5) * tilePx;
          if (ry < 20 || ry > height - 12) continue;
          ctx.fillStyle = isRowHovered ? P.volt : P.axisText;
          ctx.fillText(String(r).padStart(2, '0'), rowLabelX, ry + 0.5);
          if (isRowHovered && xL >= 26) {
            ctx.fillStyle = P.volt;
            ctx.fillRect(xL - 4, Math.round(ry) - 1, 4, 2);
          }
        }
      }

      const movingId = drag.active && drag.moved && drag.mode === 'move' ? drag.movingId : null;
      const destination = movingId && hover.tile && canMoveBuilding(
        curState.nodes, curMission, movingId, hover.tile.gx, hover.tile.gy,
      ) ? hover.tile : null;
      const displayNodes = destination ? curState.nodes.map(node => node.id === movingId
        ? { ...node, gridX: destination.gx, gridY: destination.gy } : node) : curState.nodes;
      const nodeMap = new Map<string, CityNode>();
      const occupiedTiles = new Set<string>();
      for (const n of displayNodes) {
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
        ctx.strokeStyle = hexWithAlpha(P.ghostWire, P.isLight ? 0.36 : 0.32);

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
            hexWithAlpha(P.ghostWire, P.isLight ? 0.55 : 0.45),
            P.floor,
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
          const bw = NODE_W * cam.zoom;
          const bh = NODE_H * cam.zoom;
          const bx = pt.x - bw * 0.5;
          const by = pt.y - bh * 0.5;
          const wireHex = matched ? P.green : P.ghostWire;

          ctx.setLineDash([5 * cam.zoom, 3.5 * cam.zoom]);
          drawRoundedRectPath(ctx, bx, by, bw, bh, 14 * cam.zoom);
          ctx.fillStyle = hexWithAlpha(wireHex, matched ? 0.08 : P.isLight ? 0.06 : 0.05);
          ctx.fill();
          ctx.strokeStyle = hexWithAlpha(wireHex, matched ? (P.isLight ? 0.52 : 0.45) : 0.52);
          ctx.lineWidth = Math.max(1.1, 1.4 * cam.zoom);
          ctx.stroke();

          if (!existing) {
            ctx.save();
            ctx.setLineDash([]);
            ctx.globalAlpha *= 0.65;
            renderTileFace(ctx, bn.kind, pt.x, pt.y, cam.zoom, wallTime);
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // =========================================================================
      // HOVERED TILE GROUND INDICATOR (SELECT / PLACE / DOCK-DRAG PREVIEW)
      // =========================================================================
      const curDockDrag = propsRef.current.dockDrag;
      const dockDropTile = curDockDrag
        ? resolveDropAtClient(curDockDrag.clientX, curDockDrag.clientY)
        : null;
      const activePreviewTile = dockDropTile ?? (hover.insideCanvas ? hover.tile : null);
      const activePlaceKind: NodeKind | null = curDockDrag
        ? (dockDropTile ? curDockDrag.kind : null)
        : (curTool.mode === 'place' && hover.insideCanvas && hover.tile ? curTool.kind : null);

      if (activePreviewTile) {
        const occupant = curState.nodes.find(
          (n) => n.gridX === activePreviewTile.gx && n.gridY === activePreviewTile.gy,
        );
        const tCenter = gridToScreen(activePreviewTile.gx, activePreviewTile.gy, 0, cam.originX, cam.originY, cam.zoom);
        const tHalf = tilePx * 0.46;

        if (activePlaceKind !== null || movingId) {
          const valid = !occupant || occupant.id === movingId;
          ctx.save();
          ctx.fillStyle = valid ? P.placeValidFill : P.placeInvalidFill;
          ctx.fillRect(tCenter.x - tHalf, tCenter.y - tHalf, tHalf * 2, tHalf * 2);
          ctx.setLineDash([5 * cam.zoom, 3.5 * cam.zoom]);
          ctx.strokeStyle = valid ? P.volt : P.red;
          ctx.lineWidth = Math.max(1.4, 1.8 * cam.zoom);
          ctx.strokeRect(tCenter.x - tHalf, tCenter.y - tHalf, tHalf * 2, tHalf * 2);
          ctx.restore();
        } else if (curTool.mode === 'select' && !occupant) {
          ctx.fillStyle = P.selectTileHoverFill;
          ctx.fillRect(tCenter.x - tHalf, tCenter.y - tHalf, tHalf * 2, tHalf * 2);
          ctx.strokeStyle = P.boardBorder;
          ctx.lineWidth = 1;
          ctx.strokeRect(tCenter.x - tHalf, tCenter.y - tHalf, tHalf * 2, tHalf * 2);
        }
      }

      // =========================================================================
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
      const brokenRoutes = new Set<string>();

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

        const traffic = routeTraffic(edge, fromNode, toNode);
        if (traffic.road === 'broken') brokenRoutes.add(edge.id);
        const isHoveredDelete = curTool.mode === 'delete' && hover.edgeId === edge.id;
        const isConnectedToSelected =
          curSelectedId !== null && (edge.from === curSelectedId || edge.to === curSelectedId);

        renderTrafficRoad(ctx, poly, traffic, isHoveredDelete, isConnectedToSelected, cam.zoom);
      }
      edgeHitsRef.current = nextEdgeHits;

      // =========================================================================
      // CONNECT MODE / QUICK-WIRE RUBBER-BAND ORTHOGONAL BELT PREVIEW
      // =========================================================================
      const liveWireFromId =
        drag.active && drag.mode === 'wire'
          ? drag.wireFromId
          : curTool.mode === 'connect' || curTool.mode === 'select'
            ? localConnectFromRef.current
            : null;

      if (liveWireFromId) {
        const srcNode = nodeMap.get(liveWireFromId);
        if (srcNode) {
          const isTouchArmedIdle =
            lastPointerTypeRef.current === 'touch' &&
            !drag.active &&
            activePointersRef.current.size === 0;

          if (isTouchArmedIdle) {
            // Touch 2-tap armed state: pulsing cyan source halo + dashed cyan target rings
            const srcCenter = gridToScreen(
              srcNode.gridX,
              srcNode.gridY,
              0,
              cam.originX,
              cam.originY,
              cam.zoom,
            );
            const pulse = 0.5 + 0.5 * Math.sin(wallTime * 5.2);
            const outerPad = (9 + pulse * 4) * cam.zoom;
            const innerPad = 5 * cam.zoom;

            ctx.save();
            // Outer pulsing cyan aura frame (zero shadowBlur)
            drawRoundedRectPath(
              ctx,
              srcCenter.x - NODE_HALF_W * cam.zoom - outerPad,
              srcCenter.y - NODE_HALF_H * cam.zoom - outerPad,
              NODE_W * cam.zoom + outerPad * 2,
              NODE_H * cam.zoom + outerPad * 2,
              5 * cam.zoom,
            );
            ctx.strokeStyle = hexWithAlpha(P.cyan, 0.28 + pulse * 0.3);
            ctx.lineWidth = Math.max(2, 3.2 * cam.zoom);
            ctx.stroke();

            // Crisp cyan source corner brackets
            drawTileCornerBrackets(
              ctx,
              srcCenter.x,
              srcCenter.y,
              NODE_HALF_W * cam.zoom + innerPad,
              NODE_HALF_H * cam.zoom + innerPad,
              10 * cam.zoom,
              P.cyan,
              Math.max(1.6, 2.0 * cam.zoom),
            );

            // Subtle dashed cyan target rings on connectable nodes
            ctx.setLineDash([5 * cam.zoom, 4 * cam.zoom]);
            ctx.lineDashOffset = -wallTime * 18 * cam.zoom;
            ctx.strokeStyle = hexWithAlpha(P.cyan, 0.45 + pulse * 0.22);
            ctx.lineWidth = Math.max(1.25, 1.55 * cam.zoom);
            const targetPad = 6 * cam.zoom;
            for (let ni = 0; ni < curState.nodes.length; ni += 1) {
              const candidate = curState.nodes[ni];
              if (
                candidate.id === srcNode.id ||
                edgeKeySet.has(`${srcNode.id}->${candidate.id}`) ||
                NODE_CATALOG[candidate.kind].isSource
              ) {
                continue;
              }
              const tc = gridToScreen(
                candidate.gridX,
                candidate.gridY,
                0,
                cam.originX,
                cam.originY,
                cam.zoom,
              );
              drawRoundedRectPath(
                ctx,
                tc.x - NODE_HALF_W * cam.zoom - targetPad,
                tc.y - NODE_HALF_H * cam.zoom - targetPad,
                NODE_W * cam.zoom + targetPad * 2,
                NODE_H * cam.zoom + targetPad * 2,
                4 * cam.zoom,
              );
              ctx.stroke();
            }
            ctx.restore();
          } else {
            const hoveredTarget =
              hover.nodeId && hover.nodeId !== liveWireFromId ? nodeMap.get(hover.nodeId) : undefined;
            const wireColor = hoveredTarget ? P.green : P.cyan;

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
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            ctx.setLineDash([8 * cam.zoom, 5 * cam.zoom]);
            ctx.lineDashOffset = -wallTime * 34 * cam.zoom;
            strokePolylinePath(ctx, previewPoly.points);
            ctx.strokeStyle = wireColor;
            ctx.globalAlpha = 0.22;
            ctx.lineWidth = Math.max(6.5, 9 * cam.zoom);
            ctx.stroke();

            ctx.globalAlpha = 0.94;
            ctx.strokeStyle = wireColor;
            ctx.lineWidth = Math.max(2.2, 2.8 * cam.zoom);
            ctx.stroke();

            ctx.globalAlpha = 0.85;
            ctx.strokeStyle = P.wirePreviewCore;
            ctx.lineWidth = Math.max(0.9, 1.1 * cam.zoom);
            ctx.stroke();
            ctx.restore();

            const endS = samplePolylineAtDist(previewPoly, previewPoly.totalLen);
            drawSolidArrowhead(
              ctx,
              endS.x,
              endS.y,
              endS.angle,
              Math.max(6.5, 8.5 * cam.zoom),
              wireColor,
              P.outline,
            );

            if (hoveredTarget) {
              const tc = gridToScreen(hoveredTarget.gridX, hoveredTarget.gridY, 0, cam.originX, cam.originY, cam.zoom);
              drawTileCornerBrackets(
                ctx,
                tc.x,
                tc.y,
                (NODE_HALF_W + 6) * cam.zoom,
                (NODE_HALF_H + 6) * cam.zoom,
                11 * cam.zoom,
                P.green,
                Math.max(1.8, 2.2 * cam.zoom),
              );
            }
          }
        }
      }

      // =========================================================================
      // LAYER 5 (ON BELTS): OPAQUE FACTORIO CARGO SQUARES & ARTICULATED TRUCKS
      // =========================================================================
      const markerPositions = new Map<string, number[]>();
      const spacing = Math.max(19, 30 * cam.zoom);
      for (let i = 0; i < curState.packets.length; i += 1) {
        const pkt = curState.packets[i];
        if (brokenRoutes.has(pkt.edgeId)) continue;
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
        if (pkt.kind !== 'freight_truck') {
          const distance = pkt.progress * poly.totalLen;
          const positions = markerPositions.get(pkt.edgeId) ?? [];
          if (positions.some(position => Math.abs(position - distance) < spacing)) continue;
          positions.push(distance);
          markerPositions.set(pkt.edgeId, positions);
        }
        renderPacketOnBelt(ctx, pkt, poly, cam.zoom);
      }

      // =========================================================================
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

      for (const node of displayNodes) {
        const pos = gridToScreen(node.gridX, node.gridY, 0, cam.originX, cam.originY, cam.zoom);
        if (node.id === movingId) {
          pos.x = hover.mouseX;
          pos.y = hover.mouseY;
        }
        const isSelected = curSelectedId === node.id;
        const isHovered = hover.nodeId === node.id;
        const isConnectSource = liveWireFromId === node.id;
        const isDeleteHover = curTool.mode === 'delete' && isHovered;
        const isDown = node.status === 'down' || node.status === 'degraded';

        const pointerSpec = getPointerArrowSpec(node, curState);
        if (pointerSpec && (pointerSpec.level === 'red' || pointerSpec.level === 'yellow')) {
          tileHasAlertPointer.add(`${node.gridX},${node.gridY}`);
        }

        // Corner brackets ONLY for selected or critical red
        const bracketHalfW = (NODE_HALF_W + 5) * cam.zoom;
        const bracketHalfH = (NODE_HALF_H + 5) * cam.zoom;
        const bracketArm = 9 * cam.zoom;
        if (pointerSpec && pointerSpec.level === 'red') {
          drawTileCornerBrackets(
            ctx,
            pos.x,
            pos.y,
            bracketHalfW,
            bracketHalfH,
            bracketArm,
            P.red,
            Math.max(1.5, 1.9 * cam.zoom),
          );
        } else if (isSelected) {
          drawTileCornerBrackets(
            ctx,
            pos.x,
            pos.y,
            bracketHalfW,
            bracketHalfH,
            bracketArm,
            P.volt,
            Math.max(1.4, 1.8 * cam.zoom),
          );
        }

        const outline = node.id === movingId ? (destination || (hover.tile?.gx === node.gridX && hover.tile.gy === node.gridY) ? P.volt : P.red)
          : isDeleteHover ? (node.locked ? P.yellow : P.red)
          : isConnectSource ? P.cyan
          : isSelected ? P.volt
          : isHovered ? resolveChipAccent(NODE_CATALOG[node.kind].accentColor)
          : undefined;
        renderMachineTile(ctx, node.kind, pos.x, pos.y, cam.zoom, wallTime, outline, node);

        const hitHalfW = Math.max(22, (NODE_HALF_W + 4) * cam.zoom);
        const hitHalfH = Math.max(19, (NODE_HALF_H + 4) * cam.zoom);
        const hitBox: RectBox = {
          x: pos.x - hitHalfW,
          y: pos.y - hitHalfH,
          w: hitHalfW * 2,
          h: hitHalfH * 2,
        };

        let wireHandle: { x: number; y: number; r: number } | undefined;
        if (isSelected && curTool.mode === 'select' && !isDown) {
          wireHandle = {
            x: pos.x + (NODE_HALF_W + 7) * cam.zoom,
            y: pos.y,
            r: Math.max(7, 8.5 * Math.min(1.18, cam.zoom)),
          };
        }

        const hitIndex = nextNodeHits.length;
        nextNodeHits.push({
          nodeId: node.id,
          cx: pos.x,
          cy: pos.y,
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
      // PLACE & DOCK-DRAG GHOST MACHINE PREVIEW
      // =========================================================================
      if (activePlaceKind !== null && activePreviewTile) {
        const occupied = occupiedTiles.has(`${activePreviewTile.gx},${activePreviewTile.gy}`);
        const pt = gridToScreen(activePreviewTile.gx, activePreviewTile.gy, 0, cam.originX, cam.originY, cam.zoom);
        const pw = NODE_W * cam.zoom;
        const ph = NODE_H * cam.zoom;
        ctx.save();
        if (!occupied) {
          ctx.globalAlpha = 0.9;
          renderMachineTile(ctx, activePlaceKind, pt.x, pt.y, cam.zoom, wallTime, P.volt);
        } else {
          const xArm = Math.min(pw, ph) * 0.24;
          ctx.strokeStyle = P.red;
          ctx.lineWidth = Math.max(2.2, 2.8 * cam.zoom);
          ctx.lineCap = 'round';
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
      // DNS LOOKUP (`⇄ IP`) & POST-DNS CLIENT HANDOFF (`CLIENT` / `CLIENT → IP`)
      // =========================================================================
      const dnsSignals = computeDnsHandoffSignals(
        displayNodes,
        curState.edges,
        beltRoutes,
        cam,
        NODE_HALF_W,
        NODE_HALF_H,
      );
      const hoveredDeleteEdgeId = curTool.mode === 'delete' ? hover.edgeId : null;
      clientBadgeHitsRef.current = renderDnsHandoffBadges(
        ctx,
        dnsSignals.lookupBadges,
        dnsSignals.clientBadges,
        cam.zoom,
        hoveredDeleteEdgeId,
        hover.clientBadgeDnsId,
        curSelectedId,
      );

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

        const baseOffset = hasAlertBadge ? NODE_HALF_H + 30 : NODE_HALF_H + 12;
        const tagY = center.y - (baseOffset + easeOut * 18) * cam.zoom;
        ctx.save();
        ctx.globalAlpha = Math.min(1, fade * 1.2);
        ctx.font = '700 8.5px "JetBrains Mono", monospace';
        const textW = ctx.measureText(tagText).width;
        const pw = textW + 10;
        const ph = 14;
        const clampedTag = clampPlaquePos(
          center.x - pw * 0.5,
          tagY - ph * 0.5,
          pw,
          ph,
          width,
          height,
        );

        drawRoundedRectPath(ctx, clampedTag.x, clampedTag.y, pw, ph, 2);
        ctx.fillStyle = P.plaqueBg;
        ctx.fill();
        ctx.strokeStyle = burstColor;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = burstColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tagText, clampedTag.x + pw * 0.5, clampedTag.y + ph * 0.5 + 0.5);
        ctx.restore();
      });

      // =========================================================================
      // OVERLAY PASS A: QUICK-WIRE '+' HANDLE (labels integrated inside chips)
      // =========================================================================
      for (let i = 0; i < overlayQueue.length; i += 1) {
        const ov = overlayQueue[i];
        const { node, hitIndex } = ov;

        // Quick-wire '+' output handle on selected node
        const hitInfo = nextNodeHits[hitIndex];
        if (hitInfo?.wireHandle) {
          const { x: hx, y: hy, r: hr } = hitInfo.wireHandle;
          const handleHover = hover.wireHandleNodeId === node.id;
          ctx.beginPath();
          ctx.arc(hx, hy, hr, 0, Math.PI * 2);
          ctx.fillStyle = handleHover ? P.cyan : P.plaqueBg;
          ctx.fill();
          ctx.strokeStyle = handleHover ? P.outline : P.cyan;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          const plus = hr * 0.44;
          ctx.beginPath();
          ctx.moveTo(hx - plus, hy);
          ctx.lineTo(hx + plus, hy);
          ctx.moveTo(hx, hy - plus);
          ctx.lineTo(hx, hy + plus);
          ctx.strokeStyle = handleHover ? P.outline : P.plaqueInk;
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
        const chassisTopY = ov.cy - NODE_HALF_H * cam.zoom;
        const isRepairHovered = hover.repairPillNodeId === ov.node.id;
        const repairBox = renderPointerArrowBadge(
          ctx,
          ov.pointerSpec,
          ov.cx,
          chassisTopY,
          cam.zoom,
          wallTime,
          isRepairHovered,
          occupiedTiles.has(`${ov.node.gridX},${ov.node.gridY - 1}`),
        );
        if (repairBox) {
          nextNodeHits[ov.hitIndex].repairPill = repairBox;
        }
      }

      // =========================================================================
      // OVERLAY PASS C (FINAL TOP Z-PASS): HOVERED / SELECTED FULL TOOLTIP PLAQUES
      // =========================================================================
      const activePlaques = overlayQueue
        .filter((ov) => ov.isSelected || ov.isHovered)
        .sort((a, b) => (a.isHovered ? 1 : 0) - (b.isHovered ? 1 : 0));

      for (let i = 0; i < activePlaques.length; i += 1) {
        const { node, cx, cy, isSelected, isHovered } = activePlaques[i];
        const meta = getNodeDisplayMeta(node.kind, curState.cloudProvider);
        const isDown = node.status === 'down' || node.status === 'degraded';
        const chassisHalfH = NODE_HALF_H * cam.zoom;
        const plaqueY = cy + chassisHalfH + Math.max(16, 15 * cam.zoom);
        const loadPct = Math.round(node.loadRatio * 100);

        const role = PLAIN_BUILDING_LABELS[node.kind];
        const displayTitle = curState.cloudProvider !== 'generic' && !NODE_CATALOG[node.kind].isSource
          ? `${role} · ${meta.serviceName}` : node.label ?? role;
        const statusSuffix =
          node.status === 'down'
            ? 'DOWN'
            : node.status === 'degraded'
              ? 'STRUGGLING'
              : node.status === 'repairing'
                ? `Rebooting ${Math.round(node.repairProgress * 100)}%`
                : `${loadPct}%`;
        const tierSuffix = node.tier > 1 ? ` · Lv ${node.tier}` : '';
        const dnsHint = node.kind === 'dns' ? ' · Returns IP to Client' : '';
        const fullText = `${displayTitle}${tierSuffix}${dnsHint} · ${statusSuffix}`;

        ctx.font = '600 14px "IBM Plex Sans", sans-serif';
        const tw = ctx.measureText(fullText).width;
        const maxPlaqueW = Math.max(80, width - 16);
        const pw = Math.min(tw + 18, maxPlaqueW);
        const ph = 26;
        const clampedPlaque = clampPlaquePos(
          cx - pw * 0.5,
          plaqueY - ph * 0.5,
          pw,
          ph,
          width,
          height,
        );
        const px = clampedPlaque.x;
        const py = clampedPlaque.y;
        const clampedPlaqueCenterY = py + ph * 0.5;

        // Grounded shadow behind hovered/selected tooltip
        drawRoundedRectPath(ctx, px, py + 2.5, pw, ph, 2.5);
        ctx.fillStyle = P.plaqueShadow;
        ctx.fill();

        drawRoundedRectPath(ctx, px, py, pw, ph, 2.5);
        ctx.fillStyle = P.plaqueBg;
        ctx.fill();
        ctx.strokeStyle = isDown ? P.red : isSelected ? P.volt : P.plaqueBorder;
        ctx.lineWidth = 1.15;
        ctx.stroke();

        ctx.fillStyle = isDown ? P.red : resolveChipAccent(NODE_CATALOG[node.kind].accentColor);
        ctx.fillRect(px + 4, py + 3.5, 2.5, ph - 7);

        ctx.fillStyle = P.plaqueInk;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(fullText, px + 10.5, clampedPlaqueCenterY + 0.5, Math.max(20, pw - 15));

        if (curTool.mode === 'delete' && isHovered && node.locked) {
          ctx.font = '700 8.5px "JetBrains Mono", monospace';
          ctx.fillStyle = P.yellow;
          ctx.textAlign = 'center';
          ctx.fillText(
            'STARTING SOURCE',
            px + pw * 0.5,
            Math.min(height - 74, py + ph + 9),
          );
        }
      }

      if (hover.clientBadgeDnsId && !hover.nodeId) {
        const hit = clientBadgeHitsRef.current.find(
          (item) => item.dnsNodeId === hover.clientBadgeDnsId,
        );
        if (hit) {
          const tipText =
            hit.badge.targetCount > 1
              ? 'Client (Browser / Phone) · Uses IP from DNS to connect to each lane'
              : 'Client (Browser / Phone) · Connects directly using the IP returned by DNS';
          ctx.font = '600 12.5px "IBM Plex Sans", sans-serif';
          const tw = ctx.measureText(tipText).width;
          const maxPlaqueW = Math.max(120, width - 16);
          const pw = Math.min(tw + 20, maxPlaqueW);
          const ph = 25;
          const clampedTip = clampPlaquePos(
            hit.badge.x - pw * 0.5,
            hit.badge.y + hit.badge.height * 0.5 + 8,
            pw,
            ph,
            width,
            height,
          );
          drawRoundedRectPath(ctx, clampedTip.x, clampedTip.y + 2, pw, ph, 2.5);
          ctx.fillStyle = P.plaqueShadow;
          ctx.fill();

          drawRoundedRectPath(ctx, clampedTip.x, clampedTip.y, pw, ph, 2.5);
          ctx.fillStyle = P.plaqueBg;
          ctx.fill();
          ctx.strokeStyle = hit.badge.isDown ? P.red : P.cyan;
          ctx.lineWidth = 1.15;
          ctx.stroke();

          ctx.fillStyle = hit.badge.isDown ? P.red : P.cyan;
          ctx.fillRect(clampedTip.x + 4, clampedTip.y + 3.5, 2.5, ph - 7);

          ctx.fillStyle = P.plaqueInk;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(tipText, clampedTip.x + 11, clampedTip.y + ph * 0.5 + 0.5, Math.max(20, pw - 16));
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

  const handleCancelActiveTool = useCallback(() => {
    if (dragRef.current.active && dragRef.current.mode === 'wire') {
      dragRef.current.active = false;
      dragRef.current.moved = false;
      dragRef.current.wireFromId = null;
      dragRef.current.wireOrigin = null;
      dragRef.current.pointerId = -1;
    }
    localConnectFromRef.current = null;
    setConnectPromptFromId(null);
    propsRef.current.onCancelTool();
  }, []);

  const activeConnectName = (() => {
    if (!connectPromptFromId) {
      return null;
    }
    const src = state.nodes.find((n) => n.id === connectPromptFromId);
    if (!src) {
      return null;
    }
    return src.label ?? getNodeDisplayMeta(src.kind, state.cloudProvider).serviceName;
  })();

  const placeMeta =
    tool.mode === 'place' ? getNodeDisplayMeta(tool.kind, state.cloudProvider) : null;
  const dockDragMeta = dockDrag
    ? getNodeDisplayMeta(dockDrag.kind, state.cloudProvider)
    : null;

  return (
    <div
      ref={containerRef}
      className="@container relative h-full w-full overflow-hidden select-none bg-void"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerLeave}
        onDoubleClick={handleDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
        className="block h-full w-full touch-none"
        style={{ cursor: cursorStyle }}
      />
      {menu && (
        <BoardMenu target={menu} state={state} onClose={() => setMenu(null)}
          onSelectNode={onSelectNode} onStartConnect={onStartConnect} onUpgradeNode={onUpgradeNode}
          onDeleteNode={onDeleteNode} onDeleteEdge={onDeleteEdge} />
      )}

      {/* Top-Center Contextual Status Pill (container-query adaptive) */}
      <div className="pointer-events-none absolute top-[52px] left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1.5 @[860px]:top-3 @[860px]:max-w-[min(420px,calc(100%-24rem))]">
        {!state.running && (
          <div className="flex shrink-0 items-center gap-1.5 rounded-[2px] border border-volt-ink bg-panel px-2.5 py-1 shadow-[var(--t-shadow-panel)]">
            <Pause className="h-3 w-3 shrink-0 text-volt-ink" />
            <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-volt-ink whitespace-nowrap">
              PAUSED · EDIT MODE
            </span>
          </div>
        )}

        {dockDrag && dockDragMeta && (
          <div className="flex min-w-0 items-center gap-1.5 rounded-[2px] border border-volt-ink bg-panel px-2.5 py-1 shadow-[var(--t-shadow-panel)]">
            <Layers className="h-3 w-3 shrink-0 text-volt-ink" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-ink">
              Drop <strong className="text-volt-ink">{dockDragMeta.serviceName}</strong> on an open square · Esc cancels
            </span>
          </div>
        )}

        {!dockDrag && tool.mode === 'place' && placeMeta && (
          <div className="flex min-w-0 items-center gap-1.5 rounded-[2px] border border-volt-ink bg-panel py-0.5 pr-1 pl-2.5 shadow-[var(--t-shadow-panel)]">
            <Layers className="h-3 w-3 shrink-0 text-volt-ink" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-ink">
              Place <strong className="text-volt-ink">{placeMeta.serviceName}</strong> · Tap empty square
            </span>
            <button
              type="button"
              onClick={handleCancelActiveTool}
              aria-label="Cancel placement"
              title="Cancel"
              className="pointer-events-auto ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border border-line bg-card text-ink-secondary transition hover:border-volt-ink hover:text-volt-ink cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {(tool.mode === 'connect' || (tool.mode === 'select' && Boolean(activeConnectName))) && (
          <div className="flex min-w-0 items-center gap-1.5 rounded-[2px] border border-line bg-panel py-0.5 pr-1 pl-2.5 shadow-[var(--t-shadow-panel)]">
            <Unplug className="h-3 w-3 shrink-0 text-cyan" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-ink">
              {activeConnectName
                ? `${activeConnectName} → Tap a component to connect`
                : 'Wire · Tap or drag between two components'}
            </span>
            <button
              type="button"
              onClick={handleCancelActiveTool}
              aria-label="Cancel wiring"
              title="Cancel"
              className="pointer-events-auto ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border border-line bg-card text-ink-secondary transition hover:border-cyan hover:text-cyan cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {tool.mode === 'delete' && (
          <div className="flex min-w-0 items-center gap-1.5 rounded-[2px] border border-danger bg-panel py-0.5 pr-1 pl-2.5 shadow-[var(--t-shadow-panel)]">
            <Trash2 className="h-3 w-3 shrink-0 text-danger" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-ink">
              Delete · Tap a component or wire
            </span>
            <button
              type="button"
              onClick={handleCancelActiveTool}
              aria-label="Cancel delete mode"
              title="Cancel"
              className="pointer-events-auto ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border border-line bg-card text-ink-secondary transition hover:border-danger hover:text-danger cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Quiet Marathon Corner Grid Size + Zoom / Fit Controls (top-right, clear of TrafficLegend & NodeInspector) */}
      <div
        ref={gridControlRef}
        className="pointer-events-auto absolute top-2.5 right-3 z-20 flex h-9 items-center rounded-[2px] border border-line bg-panel px-0.5 shadow-[var(--t-shadow-panel)] 2xl:h-10"
      >
        {onChangeGridSize && (
          <>
            <button
              type="button"
              onClick={() => setGridMenuOpen((open) => !open)}
              aria-label="Change grid size"
              aria-expanded={gridMenuOpen}
              title={`Grid size: ${mission.gridCols} × ${mission.gridRows}`}
              className={`flex h-8 items-center justify-center gap-1 rounded-[2px] px-2 font-mono-tech text-[10px] font-semibold tracking-wider tabular-nums transition cursor-pointer 2xl:h-9 ${
                gridMenuOpen
                  ? 'bg-volt text-volt-on'
                  : 'text-ink-secondary hover:bg-hover hover:text-volt-ink'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5 shrink-0" />
              <span>
                {mission.gridCols}×{mission.gridRows}
              </span>
            </button>

            <div className="mx-0.5 h-4 border-l border-line" />
          </>
        )}

        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className="flex h-8 w-8 items-center justify-center rounded-[2px] text-ink-secondary transition hover:bg-hover hover:text-volt-ink cursor-pointer 2xl:h-9 2xl:w-9"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <span className="hidden min-w-[38px] text-center font-mono-tech text-[10px] font-semibold text-ink tabular-nums @[420px]:inline-block">
          {zoomPercent}%
        </span>

        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className="flex h-8 w-8 items-center justify-center rounded-[2px] text-ink-secondary transition hover:bg-hover hover:text-volt-ink cursor-pointer 2xl:h-9 2xl:w-9"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <div className="mx-0.5 h-4 border-l border-line" />

        <button
          type="button"
          onClick={handleResetView}
          aria-label="Fit diagram to screen"
          title="Fit diagram to screen"
          className="flex h-8 min-w-8 items-center justify-center gap-1 rounded-[2px] font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-ink-secondary transition hover:bg-hover hover:text-volt-ink cursor-pointer @[460px]:px-2 2xl:h-9 2xl:min-w-9"
        >
          <Maximize2 className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden @[460px]:inline">Fit</span>
        </button>

        {gridMenuOpen && onChangeGridSize && (
          <div
            role="dialog"
            aria-label="Grid size settings"
            className="absolute top-[calc(100%+6px)] right-0 z-30 w-[264px] max-w-[calc(100vw-1.5rem)] rounded-[2px] border border-line-strong bg-panel p-3 shadow-[var(--t-shadow-panel)]"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Grid3X3 className="h-3.5 w-3.5 text-volt-ink" />
                <span className="font-mono-tech text-[10.5px] font-bold uppercase tracking-[0.12em] text-ink">
                  Grid Size
                </span>
              </div>
              <button
                type="button"
                onClick={() => setGridMenuOpen(false)}
                aria-label="Close grid size menu"
                className="flex h-6 w-6 items-center justify-center rounded-[2px] text-ink-secondary transition hover:bg-hover hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {GRID_SIZE_PRESETS.map((preset) => {
                const isActive =
                  mission.gridCols === preset.cols && mission.gridRows === preset.rows;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      onChangeGridSize(preset.cols, preset.rows);
                      setGridMenuOpen(false);
                    }}
                    className={`flex flex-col items-start rounded-[2px] border px-2.5 py-1.5 text-left transition cursor-pointer ${
                      isActive
                        ? 'border-volt-ink bg-volt text-volt-on'
                        : 'border-line bg-card text-ink hover:border-volt-ink/60'
                    }`}
                  >
                    <span className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.08em]">
                      {preset.label}
                    </span>
                    <span
                      className={`font-mono-tech text-[11px] tabular-nums ${
                        isActive ? 'text-volt-on/90' : 'text-ink-secondary'
                      }`}
                    >
                      {preset.cols} × {preset.rows}
                    </span>
                  </button>
                );
              })}
            </div>

            <form
              className="mt-3 border-t border-line pt-2.5"
              onSubmit={(event) => {
                event.preventDefault();
                const parsedCols = Number.parseInt(draftCols, 10);
                const parsedRows = Number.parseInt(draftRows, 10);
                onChangeGridSize(
                  Number.isFinite(parsedCols) ? parsedCols : mission.gridCols,
                  Number.isFinite(parsedRows) ? parsedRows : mission.gridRows,
                );
                setGridMenuOpen(false);
              }}
            >
              <div className="mb-1.5 font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.1em] text-ink-secondary">
                Custom (Cols × Rows)
              </div>
              <div className="flex items-center gap-1.5">
                <label className="flex flex-1 flex-col gap-0.5">
                  <span className="sr-only">Columns</span>
                  <input
                    type="number"
                    min={minGridSize?.cols ?? MIN_GRID_COLS}
                    max={MAX_GRID_COLS}
                    value={draftCols}
                    onChange={(e) => setDraftCols(e.target.value)}
                    aria-label="Grid columns"
                    className="h-8 w-full rounded-[2px] border border-line bg-card px-2 font-mono-tech text-[11.5px] text-ink tabular-nums focus:border-volt-ink focus:outline-none"
                  />
                </label>
                <span className="font-mono-tech text-[11px] text-ink-secondary">×</span>
                <label className="flex flex-1 flex-col gap-0.5">
                  <span className="sr-only">Rows</span>
                  <input
                    type="number"
                    min={minGridSize?.rows ?? MIN_GRID_ROWS}
                    max={MAX_GRID_ROWS}
                    value={draftRows}
                    onChange={(e) => setDraftRows(e.target.value)}
                    aria-label="Grid rows"
                    className="h-8 w-full rounded-[2px] border border-line bg-card px-2 font-mono-tech text-[11.5px] text-ink tabular-nums focus:border-volt-ink focus:outline-none"
                  />
                </label>
                <button
                  type="submit"
                  className="h-8 shrink-0 rounded-[2px] bg-volt px-2.5 font-mono-tech text-[10.5px] font-bold uppercase tracking-[0.08em] text-volt-on transition hover:bg-volt-hover cursor-pointer"
                >
                  Apply
                </button>
              </div>
              <p className="mt-1.5 font-mono-tech text-[9.5px] text-ink-secondary tabular-nums">
                Range: {minGridSize?.cols ?? MIN_GRID_COLS}–{MAX_GRID_COLS} cols ·{' '}
                {minGridSize?.rows ?? MIN_GRID_ROWS}–{MAX_GRID_ROWS} rows
              </p>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default IsoCityCanvas;
