import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Pause, Plus, Minus, Unplug, Trash2, Layers, X } from 'lucide-react';
import type {
  BlueprintNodeSpec,
  CityEdge,
  CityNode,
  EditorTool,
  MissionDefinition,
  NodeKind,
  SimulationState,
  ThemeMode,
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
  theme?: ThemeMode;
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
  mode: 'pan' | 'wire';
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

interface BeltPortPin {
  x: number;
  y: number;
  ux: number;
  uy: number;
  color: string;
  priority: number;
}

const MIN_ZOOM = 0.22;
const MAX_ZOOM = 2.5;
const NODE_W = 72;
const NODE_H = 62;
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
  chipBot: string;
  chipBorder: string;
  chipBorderHover: string;
  chipTrack: string;
  chipShadow: string;
  chipTopSheen: string;
  chipChamferSheen: string;
  sourceTop: string;
  sourceBot: string;
  sourceTopSheen: string;
  sourceSubTag: string;
  downTop: string;
  downBot: string;
  downLabelInk: string;
  downIconInk: string;
  iconInk: string;
  iconMuted: string;
  iconMutedDown: string;
  queueSlotFill: string;
  queueSlotStroke: string;
  cacheBoltFill: string;
  cacheBoltFillDown: string;
  idleDot: string;
  mutedText: string;
  portBody: string;
  portRim: string;

  uvAura: string;
  uvHaloGreen: string;
  uvSleeve: string;
  uvBody: string;
  uvCore: string;
  uvChevron: string;
  uvChevronOutline: string;
  uvHead: string;
  uvHeadOutline: string;

  greenSleeve: string;
  greenCore: string;
  greenChevron: string;
  greenChevronOutline: string;
  greenHeadOutline: string;

  yellowAura: string;
  yellowSleeve: string;
  yellowCore: string;
  yellowChevronOutline: string;
  yellowHeadOutline: string;

  redAura: string;
  redSleeve: string;
  redCore: string;
  redChevronOutline: string;
  redHeadOutline: string;
  severedCasing: string;

  pointerTextOnRed: string;
  pointerTextOnYellow: string;
  pointerTextOnGreen: string;

  hoverGuideFill: string;
  ghostWire: string;
  ghostLabel: string;
  placeValidFill: string;
  placeInvalidFill: string;
  selectTileHoverFill: string;
  wirePreviewCore: string;

  plaqueBg: string;
  plaqueBorder: string;
  plaqueInk: string;
  plaqueShadow: string;
}

// Bungie Marathon × Teenage Engineering × Linear Dark Hardware & UV Plasma Palette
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
  chipBot: '#13161E',
  chipBorder: '#2D3345',
  chipBorderHover: '#47516B',
  chipTrack: '#1F2433',
  chipShadow: 'rgba(6, 7, 10, 0.65)',
  chipTopSheen: 'rgba(255, 255, 255, 0.07)',
  chipChamferSheen: 'rgba(255, 255, 255, 0.045)',
  sourceTop: '#151A26',
  sourceBot: '#0E1118',
  sourceTopSheen: 'rgba(255, 255, 255, 0.08)',
  sourceSubTag: '#737E96',
  downTop: '#231218',
  downBot: '#1A0E12',
  downLabelInk: '#A8949B',
  downIconInk: '#697287',
  iconInk: '#F0F2F7',
  iconMuted: '#64708A',
  iconMutedDown: '#525A6E',
  queueSlotFill: '#282F42',
  queueSlotStroke: '#3E475E',
  cacheBoltFill: 'rgba(216, 255, 0, 0.18)',
  cacheBoltFillDown: 'rgba(105, 114, 135, 0.14)',
  idleDot: '#434C61',
  mutedText: '#5E6678',
  portBody: '#252B3B',
  portRim: '#3D4559',

  uvAura: '#6E42FF',
  uvHaloGreen: '#5E42FF',
  uvSleeve: '#7C52FF',
  uvBody: '#8B66FF',
  uvCore: '#E2D6FF',
  uvChevron: '#C7B4FF',
  uvChevronOutline: '#171030',
  uvHead: '#A588FF',
  uvHeadOutline: '#140D29',

  greenSleeve: '#19C37D',
  greenCore: '#D4FFEB',
  greenChevron: '#E8FFF4',
  greenChevronOutline: '#083320',
  greenHeadOutline: '#071E14',

  yellowAura: '#FFAA00',
  yellowSleeve: '#F5B800',
  yellowCore: '#FFF7CC',
  yellowChevronOutline: '#362700',
  yellowHeadOutline: '#1C1400',

  redAura: '#FF1E42',
  redSleeve: '#E62040',
  redCore: '#FFD0D8',
  redChevronOutline: '#2E060E',
  redHeadOutline: '#1A0408',
  severedCasing: '#1B1322',

  pointerTextOnRed: '#F4F6F9',
  pointerTextOnYellow: '#090A0D',
  pointerTextOnGreen: '#090A0D',

  hoverGuideFill: 'rgba(216, 255, 0, 0.018)',
  ghostWire: '#F0F1EC',
  ghostLabel: '#F0F1EC',
  placeValidFill: 'rgba(216, 255, 0, 0.06)',
  placeInvalidFill: 'rgba(255, 46, 76, 0.14)',
  selectTileHoverFill: 'rgba(240, 241, 236, 0.025)',
  wirePreviewCore: '#F4F6F9',

  plaqueBg: '#11141C',
  plaqueBorder: '#47516B',
  plaqueInk: '#F4F6F9',
  plaqueShadow: 'rgba(6, 7, 10, 0.72)',
};

// Daylight Swiss Drafting Board × Porcelain Hardware × Vivid UV Plasma Palette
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
  chipBot: '#EEF2F7',
  chipBorder: '#C7D2E0',
  chipBorderHover: '#64748B',
  chipTrack: '#E2E8F0',
  chipShadow: 'rgba(148, 163, 184, 0.42)',
  chipTopSheen: 'rgba(15, 23, 42, 0.065)',
  chipChamferSheen: 'rgba(15, 23, 42, 0.045)',
  sourceTop: '#EFF6FF',
  sourceBot: '#E2EBF6',
  sourceTopSheen: 'rgba(15, 23, 42, 0.065)',
  sourceSubTag: '#64748B',
  downTop: '#FEF2F2',
  downBot: '#FEE2E2',
  downLabelInk: '#991B1B',
  downIconInk: '#94A3B8',
  iconInk: '#0F172A',
  iconMuted: '#64748B',
  iconMutedDown: '#94A3B8',
  queueSlotFill: '#E2E8F0',
  queueSlotStroke: '#CBD5E1',
  cacheBoltFill: 'rgba(5, 150, 105, 0.16)',
  cacheBoltFillDown: 'rgba(148, 163, 184, 0.16)',
  idleDot: '#94A3B8',
  mutedText: '#64748B',
  portBody: '#E2E8F0',
  portRim: '#94A3B8',

  uvAura: '#7C3AED',
  uvHaloGreen: '#6D28D9',
  uvSleeve: '#6D28D9',
  uvBody: '#7C3AED',
  uvCore: '#F5F3FF',
  uvChevron: '#F5F3FF',
  uvChevronOutline: '#3B0764',
  uvHead: '#6D28D9',
  uvHeadOutline: '#FFFFFF',

  greenSleeve: '#059669',
  greenCore: '#ECFDF5',
  greenChevron: '#ECFDF5',
  greenChevronOutline: '#064E3B',
  greenHeadOutline: '#FFFFFF',

  yellowAura: '#D97706',
  yellowSleeve: '#D97706',
  yellowCore: '#FFFBEB',
  yellowChevronOutline: '#78350F',
  yellowHeadOutline: '#FFFFFF',

  redAura: '#DC2626',
  redSleeve: '#DC2626',
  redCore: '#FEF2F2',
  redChevronOutline: '#7F1D1D',
  redHeadOutline: '#FFFFFF',
  severedCasing: '#E2D8E8',

  pointerTextOnRed: '#FFFFFF',
  pointerTextOnYellow: '#FFFFFF',
  pointerTextOnGreen: '#FFFFFF',

  hoverGuideFill: 'rgba(109, 40, 217, 0.045)',
  ghostWire: '#6D28D9',
  ghostLabel: '#475569',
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
 * Signature Marathon single-corner architectural chamfer:
 * crisp 45° chamfer cut on top-right corner, precision radius on the other 3 corners.
 */
function drawChamferedChipPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cut: number,
  r: number,
): void {
  const c = Math.max(0, Math.min(cut, w * 0.35, h * 0.35));
  const rad = Math.max(0, Math.min(r, w * 0.25, h * 0.25));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Double-chamfered dark obsidian terminal silhouette for traffic source nodes
 * (internet, celebrity_source).
 */
function drawSourceTerminalPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cut: number,
): void {
  const c = Math.max(0, Math.min(cut, w * 0.32, h * 0.32));
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

/**
 * Computes the exact port attachment point on the outer perimeter of a 72x62 hardware chip.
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
  const bevelPx = 8.5 * cam.zoom;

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
  outlineColor = P.outline,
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

function getBeltSignalColor(
  health: BeltHealthLevel,
  isHoveredDelete: boolean,
  isSevered: boolean,
): { color: string; priority: number } {
  if (isHoveredDelete || isSevered || health === 'red') {
    return { color: P.red, priority: 3 };
  }
  if (health === 'yellow') {
    return { color: P.yellow, priority: 2 };
  }
  if (health === 'green') {
    return { color: P.green, priority: 1 };
  }
  return { color: P.uvBody, priority: 0 };
}

/**
 * Draws a sleek recessed machined optical coupler port pin where a UV plasma tube
 * plugs into a hardware chip's perimeter.
 */
function renderBeltPortPin(
  ctx: CanvasRenderingContext2D,
  pin: BeltPortPin,
  zoom: number,
): void {
  const isHoriz = Math.abs(pin.ux) >= Math.abs(pin.uy);
  const bodyW = isHoriz ? Math.max(2.6, 3.4 * zoom) : Math.max(6.0, 8.0 * zoom);
  const bodyH = isHoriz ? Math.max(6.0, 8.0 * zoom) : Math.max(2.6, 3.4 * zoom);
  const lensW = isHoriz ? Math.max(1.5, 1.9 * zoom) : Math.max(3.2, 4.4 * zoom);
  const lensH = isHoriz ? Math.max(3.2, 4.4 * zoom) : Math.max(1.5, 1.9 * zoom);
  const rad = Math.max(0.8, 1.1 * zoom);

  // Subtle optical lens halo (zero shadowBlur)
  ctx.save();
  ctx.beginPath();
  ctx.arc(pin.x, pin.y, Math.max(3.4, 4.6 * zoom), 0, Math.PI * 2);
  ctx.fillStyle = hexWithAlpha(pin.color, 0.22);
  ctx.fill();

  // Machined metallic coupler collar
  drawRoundedRectPath(ctx, pin.x - bodyW * 0.5, pin.y - bodyH * 0.5, bodyW, bodyH, rad);
  ctx.fillStyle = P.portBody;
  ctx.fill();
  ctx.strokeStyle = P.portRim;
  ctx.lineWidth = Math.max(0.9, 1.05 * zoom);
  ctx.stroke();

  // Glowing UV / signal optical emitter lens
  drawRoundedRectPath(ctx, pin.x - lensW * 0.5, pin.y - lensH * 0.5, lensW, lensH, rad * 0.65);
  ctx.fillStyle = pin.color;
  ctx.fill();

  // Hot white specular optical filament pinpoint
  const dotR = Math.max(0.65, 0.85 * zoom);
  ctx.beginPath();
  ctx.arc(pin.x, pin.y, dotR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a solid, luminous ultraviolet-style glass-fiber plasma beam between nodes
 * using 4 concentric multi-pass rounded strokes (zero shadowBlur, locked 60fps)
 * while preserving instant Green / Yellow / Red bottleneck readability.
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
  const pulse = 0.5 + 0.5 * Math.sin(wallTime * 8.5);
  const auraW = Math.max(7.5, (health === 'red' && !isHoveredDelete ? 11 + pulse * 3.0 : 11) * zoom);
  const sleeveW = Math.max(4.4, 6.2 * zoom);
  const bodyW = Math.max(2.3, 3.2 * zoom);
  const coreW = Math.max(0.95, 1.15 * zoom);

  // Severed chaos conduit: broken flickering crimson plasma arcs with bright spark gaps
  if (edge.severed) {
    const flicker = 0.5 + 0.5 * Math.sin(wallTime * 21 + poly.totalLen * 0.05);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Dead dark glass tube casing
    strokePolylinePath(ctx, poly.points);
    ctx.strokeStyle = P.severedCasing;
    ctx.lineWidth = Math.max(3.6, 4.8 * zoom);
    ctx.stroke();

    // Flickering outer crimson aura dashes
    ctx.setLineDash([10 * zoom, 9 * zoom]);
    ctx.lineDashOffset = -wallTime * 18 * zoom;
    strokePolylinePath(ctx, poly.points);
    ctx.strokeStyle = P.redAura;
    ctx.globalAlpha = 0.2 + 0.1 * flicker;
    ctx.lineWidth = Math.max(6.5, 8.8 * zoom);
    ctx.stroke();

    // Broken crimson plasma beam dashes
    ctx.setLineDash([8.5 * zoom, 10.5 * zoom]);
    strokePolylinePath(ctx, poly.points);
    ctx.strokeStyle = isHoveredDelete ? P.redHover : P.red;
    ctx.globalAlpha = 0.94;
    ctx.lineWidth = Math.max(2.2, 2.9 * zoom);
    ctx.stroke();

    // Hot flickering core arc filaments
    ctx.setLineDash([4 * zoom, 15 * zoom]);
    ctx.lineDashOffset = -wallTime * 34 * zoom;
    strokePolylinePath(ctx, poly.points);
    ctx.strokeStyle = P.redCore;
    ctx.globalAlpha = 0.5 + 0.45 * flicker;
    ctx.lineWidth = coreW;
    ctx.stroke();
    ctx.restore();

    // Midpoint spark gap + crisp red X severance badge
    const mid = samplePolyline(poly, 0.5);
    ctx.save();
    const sparkR = Math.max(8, 11 * zoom);
    ctx.strokeStyle = P.isLight
      ? hexWithAlpha(P.red, 0.7 + 0.3 * flicker)
      : hexWithAlpha(P.redCore, 0.55 + 0.4 * flicker);
    ctx.lineWidth = Math.max(1.0, 1.2 * zoom);
    ctx.lineCap = 'round';
    for (let k = 0; k < 4; k += 1) {
      const a = mid.angle + Math.PI * 0.25 + k * Math.PI * 0.5 + Math.sin(wallTime * 14 + k) * 0.22;
      ctx.beginPath();
      ctx.moveTo(mid.x + Math.cos(a) * sparkR * 0.55, mid.y + Math.sin(a) * sparkR * 0.55);
      ctx.lineTo(mid.x + Math.cos(a) * sparkR, mid.y + Math.sin(a) * sparkR);
      ctx.stroke();
    }

    const mR = Math.max(6, 7.2 * zoom);
    drawRoundedRectPath(ctx, mid.x - mR, mid.y - mR, mR * 2, mR * 2, 2 * zoom);
    ctx.fillStyle = P.plaqueBg;
    ctx.fill();
    ctx.strokeStyle = P.red;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const xArm = mR * 0.48;
    ctx.beginPath();
    ctx.moveTo(mid.x - xArm, mid.y - xArm);
    ctx.lineTo(mid.x + xArm, mid.y + xArm);
    ctx.moveTo(mid.x + xArm, mid.y - xArm);
    ctx.lineTo(mid.x - xArm, mid.y + xArm);
    ctx.strokeStyle = P.red;
    ctx.lineWidth = 1.75;
    ctx.stroke();
    ctx.restore();
    return;
  }

  let auraColor = P.uvAura;
  let auraAlpha = isConnectedToSelected ? 0.2 : 0.14;
  let secondaryAuraColor: string | null = null;
  let secondaryAuraAlpha = 0;
  let sleeveColor = P.uvSleeve;
  let sleeveAlpha = isConnectedToSelected ? 0.42 : 0.34;
  let bodyColor = P.uvBody;
  let bodyAlpha = isConnectedToSelected ? 0.98 : 0.92;
  let coreColor = P.uvCore;
  let coreAlpha = isConnectedToSelected ? 0.9 : 0.82;
  let chevronColor = P.uvChevron;
  let chevronOutline = P.uvChevronOutline;
  let chevronAlpha = 0.78;
  let headColor = P.uvHead;
  let headOutline = P.uvHeadOutline;
  let flowPxPerSec = 7 * zoom;

  if (isHoveredDelete) {
    auraColor = P.redAura;
    auraAlpha = 0.26;
    sleeveColor = P.red;
    sleeveAlpha = 0.48;
    bodyColor = P.red;
    bodyAlpha = 0.98;
    coreColor = P.redCore;
    coreAlpha = 0.9;
    chevronColor = P.redCore;
    chevronOutline = P.redChevronOutline;
    chevronAlpha = 0.95;
    headColor = P.red;
    headOutline = P.redHeadOutline;
    flowPxPerSec = 0;
  } else if (health === 'red') {
    auraColor = P.redAura;
    auraAlpha = 0.14 + pulse * 0.12;
    sleeveColor = P.redSleeve;
    sleeveAlpha = 0.36 + pulse * 0.1;
    bodyColor = P.red;
    bodyAlpha = 0.96;
    coreColor = P.redCore;
    coreAlpha = 0.86;
    chevronColor = P.redCore;
    chevronOutline = P.redChevronOutline;
    chevronAlpha = 0.8 + 0.2 * pulse;
    headColor = P.red;
    headOutline = P.redHeadOutline;
    flowPxPerSec = 9 * zoom;
  } else if (health === 'yellow') {
    auraColor = P.yellowAura;
    auraAlpha = isConnectedToSelected ? 0.2 : 0.15;
    sleeveColor = P.yellowSleeve;
    sleeveAlpha = isConnectedToSelected ? 0.42 : 0.34;
    bodyColor = P.yellow;
    bodyAlpha = 0.96;
    coreColor = P.yellowCore;
    coreAlpha = 0.88;
    chevronColor = P.yellowCore;
    chevronOutline = P.yellowChevronOutline;
    chevronAlpha = 0.95;
    headColor = P.yellow;
    headOutline = P.yellowHeadOutline;
    flowPxPerSec = 21 * zoom;
  } else if (health === 'green') {
    // Luminous Ultraviolet-Emerald tube: subtle UV outer halo + charged emerald plasma
    auraColor = P.uvHaloGreen;
    auraAlpha = isConnectedToSelected ? 0.15 : 0.11;
    secondaryAuraColor = P.greenSleeve;
    secondaryAuraAlpha = isConnectedToSelected ? 0.14 : 0.1;
    sleeveColor = P.greenSleeve;
    sleeveAlpha = isConnectedToSelected ? 0.42 : 0.34;
    bodyColor = P.green;
    bodyAlpha = 0.96;
    coreColor = P.greenCore;
    coreAlpha = 0.85;
    chevronColor = P.greenChevron;
    chevronOutline = P.greenChevronOutline;
    chevronAlpha = 0.96;
    headColor = P.green;
    headOutline = P.greenHeadOutline;
    flowPxPerSec = (30 + Math.min(1, edge.utilization) * 18) * zoom;
  }

  // 4-pass concentric luminous glass-fiber plasma tube (ZERO shadowBlur)
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Pass 1: Soft outer ambient ultraviolet / signal tube aura
  strokePolylinePath(ctx, poly.points);
  ctx.strokeStyle = auraColor;
  ctx.globalAlpha = auraAlpha;
  ctx.lineWidth = auraW;
  ctx.stroke();

  if (secondaryAuraColor) {
    strokePolylinePath(ctx, poly.points);
    ctx.strokeStyle = secondaryAuraColor;
    ctx.globalAlpha = secondaryAuraAlpha;
    ctx.lineWidth = Math.max(6.2, 8.6 * zoom);
    ctx.stroke();
  }

  // Pass 2: Mid plasma glass sleeve
  strokePolylinePath(ctx, poly.points);
  ctx.strokeStyle = sleeveColor;
  ctx.globalAlpha = sleeveAlpha;
  ctx.lineWidth = sleeveW;
  ctx.stroke();

  // Pass 3: Solid vivid beam body
  strokePolylinePath(ctx, poly.points);
  ctx.strokeStyle = bodyColor;
  ctx.globalAlpha = bodyAlpha;
  ctx.lineWidth = bodyW;
  ctx.stroke();

  // Pass 4: Hot optical specular core filament
  strokePolylinePath(ctx, poly.points);
  ctx.strokeStyle = coreColor;
  ctx.globalAlpha = coreAlpha;
  ctx.lineWidth = coreW;
  ctx.stroke();
  ctx.restore();

  // Flowing directional energy chevrons sliding along the plasma tube
  const spacing = Math.max(17, 23 * zoom);
  const phasePx = flowPxPerSec > 0 ? (simVisualTime * flowPxPerSec) % spacing : spacing * 0.5;
  const chevSize = Math.max(4.4, 5.8 * zoom);
  const endMargin = Math.max(13, 17 * zoom);

  for (let d = Math.max(7 * zoom, phasePx); d < poly.totalLen - endMargin; d += spacing) {
    const s = samplePolylineAtDist(poly, d);
    drawFilledChevron(
      ctx,
      s.x,
      s.y,
      s.angle,
      chevSize,
      chevronColor,
      chevronOutline,
      chevronAlpha,
    );
  }

  // Crisp solid directional entry arrowhead near target optical coupler
  const headDist = Math.max(poly.totalLen * 0.5, poly.totalLen - Math.max(7.5, 9.5 * zoom));
  const headSample = samplePolylineAtDist(poly, headDist);
  drawSolidArrowhead(
    ctx,
    headSample.x,
    headSample.y,
    headSample.angle,
    Math.max(6.2, 8.0 * zoom),
    headColor,
    headOutline,
  );

  // Delete-edge matte X badge when hovered in delete mode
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
  _tier: 1 | 2 | 3,
  _loadRatio: number,
  queueRatio: number,
  _cacheHitRatio: number,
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
      ctx.strokeStyle = isDown ? P.iconMutedDown : P.iconMuted;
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
          ctx.strokeStyle = P.queueSlotStroke;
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

/**
 * Draws a precision dark anodized hardware module (72x62) with Marathon top-right chamfer,
 * left-edge category signal stripe, integrated Swiss typography, tonal center icon well,
 * and flush bottom live load bar (or double-chamfered dark obsidian terminal for sources).
 */
function renderMachineTile(
  ctx: CanvasRenderingContext2D,
  node: CityNode,
  shortLabel: string,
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
  const isSource = catalog.isSource === true;
  const isDown = node.status === 'down' || node.status === 'degraded';
  const isRepairing = node.status === 'repairing';
  const accent = resolveChipAccent(catalog.accentColor);

  const w = NODE_W * zoom;
  const h = NODE_H * zoom;
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;
  const shadowY = 3 * zoom;

  const queueRatio = catalog.maxQueue > 0 ? Math.min(1, node.queueDepth / catalog.maxQueue) : 0;
  const totalCache = node.cacheHits + node.cacheMisses;
  const cacheHitRatio = totalCache > 0 ? node.cacheHits / totalCache : 0.8;
  const loadPct = Math.round(node.loadRatio * 100);

  // =========================================================================
  // SPECIAL SILHOUETTE: TRAFFIC SOURCE TERMINALS (internet, celebrity_source)
  // =========================================================================
  if (isSource) {
    const srcCut = 8 * zoom;

    // 1. Grounded cast shadow (no shadowBlur)
    drawSourceTerminalPath(ctx, x, y + shadowY, w, h, srcCut);
    ctx.fillStyle = P.chipShadow;
    ctx.fill();

    // 2. Machined source terminal fill
    const bgGrad = ctx.createLinearGradient(x, y, x, y + h);
    if (isDown) {
      bgGrad.addColorStop(0, P.downTop);
      bgGrad.addColorStop(1, P.downBot);
    } else {
      bgGrad.addColorStop(0, P.sourceTop);
      bgGrad.addColorStop(1, P.sourceBot);
    }
    drawSourceTerminalPath(ctx, x, y, w, h, srcCut);
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // 3. Clipped inner specular rim + subtle bottom accent edge
    ctx.save();
    drawSourceTerminalPath(ctx, x, y, w, h, srcCut);
    ctx.clip();

    ctx.beginPath();
    ctx.moveTo(x + srcCut, y + 0.9);
    ctx.lineTo(x + w - srcCut, y + 0.9);
    ctx.strokeStyle = P.sourceTopSheen;
    ctx.lineWidth = 1;
    ctx.stroke();

    const footH = Math.max(1.8, 2.2 * zoom);
    ctx.fillStyle = hexWithAlpha(isDown ? P.red : accent, 0.45);
    ctx.fillRect(x, y + h - footH, w, footH);
    ctx.restore();

    // 4. Vibrant accent perimeter border
    let borderColor = hexWithAlpha(accent, 0.86);
    let borderWidth = Math.max(1.15, 1.35 * zoom);
    if (isDeleteHover) {
      borderColor = node.locked ? P.yellow : P.red;
      borderWidth = Math.max(1.5, 1.65 * zoom);
    } else if (isConnectSource) {
      borderColor = P.cyan;
      borderWidth = Math.max(1.5, 1.65 * zoom);
    } else if (isSelected) {
      borderColor = P.volt;
      borderWidth = Math.max(1.5, 1.65 * zoom);
    } else if (isDown) {
      borderColor = P.red;
      borderWidth = Math.max(1.5, 1.65 * zoom);
    } else if (isHovered) {
      borderColor = accent;
      borderWidth = Math.max(1.35, 1.5 * zoom);
    }

    drawSourceTerminalPath(ctx, x, y, w, h, srcCut);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.stroke();

    // 5. Crisp INET / VIP top header with tiny live signal dot (guarded at low zoom)
    if (zoom >= 0.36) {
      const headerY = y + 9.5 * zoom;
      const headerFontPx = Math.max(6.4, 8.2 * zoom);
      ctx.font = `700 ${headerFontPx}px "JetBrains Mono", monospace`;
      const labelW = ctx.measureText(shortLabel).width;
      const dotR = Math.max(1.6, 2.0 * zoom);
      const dotGap = Math.max(3, 4.2 * zoom);
      const groupW = dotR * 2 + dotGap + labelW;
      const groupX = cx - groupW * 0.5;

      const pulseAlpha = 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(wallTime * 5));
      ctx.beginPath();
      ctx.arc(groupX + dotR, headerY, dotR, 0, Math.PI * 2);
      ctx.fillStyle = hexWithAlpha(accent, pulseAlpha);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(shortLabel, groupX + dotR * 2 + dotGap, headerY + 0.4);
    }

    // 6. Glowing subtle 12% tonal center well + crisp icon
    const wellCy = cy + 1.5 * zoom;
    const wellR = 12 * zoom;
    ctx.beginPath();
    ctx.arc(cx, wellCy, wellR + 2 * zoom, 0, Math.PI * 2);
    ctx.fillStyle = hexWithAlpha(accent, 0.05);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, wellCy, wellR, 0, Math.PI * 2);
    ctx.fillStyle = hexWithAlpha(accent, 0.12);
    ctx.fill();
    ctx.strokeStyle = hexWithAlpha(accent, 0.3);
    ctx.lineWidth = 1;
    ctx.stroke();

    renderMachineIcon(
      ctx,
      node.kind,
      cx,
      wellCy,
      8.0 * zoom,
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

    // 7. Quiet bottom telemetry tag
    if (zoom >= 0.55) {
      const subTag = node.kind === 'celebrity_source' ? 'VIRAL' : 'INCOMING';
      ctx.font = `600 ${Math.max(5.5, 6.6 * zoom)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = P.sourceSubTag;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(subTag, cx, y + h - 8.5 * zoom, w - 16 * zoom);
    }
    return;
  }

  // =========================================================================
  // STANDARD MACHINED HARDWARE CHIP (72 x 62, top-right 45° chamfer)
  // =========================================================================
  const cut = 7 * zoom;
  const rad = 2.5 * zoom;

  // 1. Clean grounded cast shadow (offsetY = 3*zoom, no shadowBlur)
  drawChamferedChipPath(ctx, x, y + shadowY, w, h, cut, rad);
  ctx.fillStyle = P.chipShadow;
  ctx.fill();

  // 2. Machined hardware chip surface
  const chipGrad = ctx.createLinearGradient(x, y, x, y + h);
  if (isDown) {
    chipGrad.addColorStop(0, P.downTop);
    chipGrad.addColorStop(1, P.downBot);
  } else {
    chipGrad.addColorStop(0, P.chipTop);
    chipGrad.addColorStop(1, P.chipBot);
  }
  drawChamferedChipPath(ctx, x, y, w, h, cut, rad);
  ctx.fillStyle = chipGrad;
  ctx.fill();

  // 3. Clipped internal machined details: down hatch, top specular rim, flush bottom load bar
  const barH = Math.max(2, 2.5 * zoom);
  ctx.save();
  drawChamferedChipPath(ctx, x, y, w, h, cut, rad);
  ctx.clip();

  // Downed 45° diagonal danger hatch at 14% opacity
  if (isDown) {
    const hatchStep = Math.max(5.5, 7.5 * zoom);
    ctx.strokeStyle = hexWithAlpha(P.red, 0.14);
    ctx.lineWidth = Math.max(1, 1.15 * zoom);
    ctx.beginPath();
    for (let d = -h; d < w + h; d += hatchStep) {
      ctx.moveTo(x + d, y);
      ctx.lineTo(x + d - h, y + h);
    }
    ctx.stroke();
  }

  // Subtle 1px inner top sheen/bevel along machined top edge & chamfer
  ctx.beginPath();
  ctx.moveTo(x + rad, y + 0.9);
  ctx.lineTo(x + w - cut, y + 0.9);
  ctx.strokeStyle = P.chipTopSheen;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + w - cut, y + 0.9);
  ctx.lineTo(x + w - 0.9, y + cut);
  ctx.strokeStyle = P.chipChamferSheen;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Flush 2.5px edge-to-edge bottom live load bar
  const barY = y + h - barH;
  ctx.fillStyle = P.chipTrack;
  ctx.fillRect(x, barY, w, barH);

  let fillRatio = Math.min(1, Math.max(0, node.loadRatio));
  let fillColor = getTrafficSignalColor(node.loadRatio);
  if (isDown) {
    fillRatio = 1;
    fillColor = P.red;
  } else if (isRepairing) {
    fillRatio = Math.max(0.08, Math.min(1, node.repairProgress));
    fillColor = P.green;
  }
  if (fillRatio > 0.01) {
    ctx.fillStyle = fillColor;
    ctx.fillRect(x, barY, Math.max(2, w * fillRatio), barH);
  }
  ctx.restore();

  // 4. Left-edge category signal stripe (inset inside left rim, y+6 to y+h-8)
  const stripeW = Math.max(2.0, 2.5 * zoom);
  const stripeX = x + Math.max(2.6, 3.2 * zoom);
  const stripeY = y + 6 * zoom;
  const stripeH = Math.max(4, h - 14 * zoom);
  drawRoundedRectPath(ctx, stripeX, stripeY, stripeW, stripeH, stripeW * 0.5);
  ctx.fillStyle = isDown ? P.red : accent;
  ctx.fill();

  // 5. Crisp outer structural border
  let outlineColor = P.chipBorder;
  let outlineWidth = 1;
  if (isDeleteHover) {
    outlineColor = node.locked ? P.yellow : P.red;
    outlineWidth = Math.max(1.4, 1.6 * zoom);
  } else if (isConnectSource) {
    outlineColor = P.cyan;
    outlineWidth = Math.max(1.4, 1.6 * zoom);
  } else if (isSelected) {
    outlineColor = P.volt;
    outlineWidth = Math.max(1.4, 1.6 * zoom);
  } else if (isDown) {
    outlineColor = P.red;
    outlineWidth = Math.max(1.4, 1.6 * zoom);
  } else if (isHovered) {
    outlineColor = P.chipBorderHover;
    outlineWidth = Math.max(1.15, 1.25 * zoom);
  }

  drawChamferedChipPath(ctx, x, y, w, h, cut, rad);
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();

  // 6. ZONE 1: TOP MICRO-STRIP (y + 5 to y + 15) — guarded below zoom 0.36 for Fold cover overview
  if (zoom >= 0.36) {
    const topMidY = y + 9.5 * zoom;
    const leftTextX = x + 9.5 * zoom;
    if (node.tier > 1) {
      const tierFontPx = Math.max(6.0, 7.6 * zoom);
      ctx.font = `700 ${tierFontPx}px "JetBrains Mono", monospace`;
      ctx.fillStyle = isDown ? P.red : P.volt;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`L${node.tier}`, leftTextX, topMidY + 0.3);
    } else {
      // Tiny crisp 6px-class status indicator dot for T1
      const dotR = Math.max(1.8, 2.5 * zoom);
      const dotColor = isDown
        ? P.red
        : isRepairing
          ? P.green
          : loadPct > 0
            ? getTrafficSignalColor(node.loadRatio)
            : P.idleDot;
      ctx.beginPath();
      ctx.arc(leftTextX + dotR, topMidY, dotR, 0, Math.PI * 2);
      ctx.fillStyle = dotColor;
      ctx.fill();
    }

    // Right-aligned tabular load % (clear of 7*zoom top-right chamfer)
    if (zoom >= 0.48) {
      const pctFontPx = Math.max(6.2, 8.5 * zoom);
      ctx.font = `600 ${pctFontPx}px "JetBrains Mono", monospace`;
      let pctText = `${loadPct}%`;
      let pctColor = loadPct === 0 ? P.mutedText : getTrafficSignalColor(node.loadRatio);
      if (isDown) {
        pctText = 'DOWN';
        pctColor = P.red;
      } else if (isRepairing) {
        pctText = `${Math.round(node.repairProgress * 100)}%`;
        pctColor = P.green;
      }
      ctx.fillStyle = pctColor;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(pctText, x + w - 8.5 * zoom, topMidY + 0.3, w * 0.46);
    }
  }

  // 7. ZONE 2: CENTER ICON WELL (cx, cy - 3) — 24x24 tonal recess + 1.5px Lucide-grade icon
  const contentCx = cx + 1.2 * zoom;
  const wellCy = cy - 3 * zoom;
  const wellSz = 24 * zoom;
  const wellR = 5 * zoom;
  const wellAccent = isDown ? P.red : accent;

  drawRoundedRectPath(ctx, contentCx - wellSz * 0.5, wellCy - wellSz * 0.5, wellSz, wellSz, wellR);
  ctx.fillStyle = hexWithAlpha(wellAccent, P.isLight ? 0.09 : 0.11);
  ctx.fill();
  ctx.strokeStyle = hexWithAlpha(wellAccent, P.isLight ? 0.22 : 0.24);
  ctx.lineWidth = 1;
  ctx.stroke();

  renderMachineIcon(
    ctx,
    node.kind,
    contentCx,
    wellCy,
    8.5 * zoom,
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

  // Subtle green progress ring around the icon well during active repair
  if (isRepairing) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(
      contentCx,
      wellCy,
      wellSz * 0.56,
      -Math.PI * 0.5,
      -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.06, node.repairProgress),
    );
    ctx.strokeStyle = P.green;
    ctx.lineWidth = Math.max(1.5, 1.9 * zoom);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // 8. ZONE 3: INTEGRATED SHORT CLOUD LABEL (9.5px 700 JetBrains Mono, guarded below zoom 0.32)
  if (zoom >= 0.32) {
    const labelFontPx = Math.max(6.8, 9.5 * zoom);
    ctx.font = `700 ${labelFontPx}px "JetBrains Mono", monospace`;
    ctx.fillStyle = isDown ? P.downLabelInk : P.carbonInk;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(shortLabel, contentCx, y + h - 11.5 * zoom, w - 16 * zoom);
  }

  // Delete mode subtle crimson hover wash
  if (isDeleteHover && !node.locked) {
    drawChamferedChipPath(ctx, x, y, w, h, cut, rad);
    ctx.fillStyle = hexWithAlpha(P.red, 0.2);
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
): RectBox | undefined {
  const bob = spec.level === 'red' ? Math.abs(Math.sin(wallTime * 7.5)) * 2.4 : 0;
  const tipY = chassisTopY - Math.max(3.5, 4.5 * zoom) - bob;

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
  const arrowH = 4.5;
  const arrowHalfW = 4;

  const px = cx - pillW * 0.5;
  const py = tipY - arrowH - pillH;
  const r = 2;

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
  const themeRef = useRef<ThemeMode>(theme);
  themeRef.current = theme;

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

  const sizeRef = useRef({ width: 0, height: 0 });
  const cameraRef = useRef<CameraTransform>({ originX: 80, originY: 88, zoom: 0.85 });
  const targetCameraRef = useRef<CameraTransform | null>(null);
  const hasAutoFitRef = useRef(false);
  const userModifiedCameraRef = useRef(false);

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
  }, []);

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
    const { gridCols, gridRows } = propsRef.current.mission;
    const fitted = computeAutoFitCamera(gridCols, gridRows, width, height);
    hasAutoFitRef.current = true;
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
    userModifiedCameraRef.current = false;
    hasAutoFitRef.current = false;
    fitCameraToMission(true);
  }, [mission.id, mission.gridCols, mission.gridRows, fitCameraToMission]);

  // High-DPI ResizeObserver with adaptive DPR cap and Fold/rotation camera re-fit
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
      const maxDpr = w * h > 1_100_000 ? 2 : 2.5;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const prevW = sizeRef.current.width;
      const prevH = sizeRef.current.height;
      const targetPixelW = Math.max(1, Math.round(w * dpr));
      const targetPixelH = Math.max(1, Math.round(h * dpr));

      if (
        hasAutoFitRef.current &&
        Math.abs(w - prevW) < 0.5 &&
        Math.abs(h - prevH) < 0.5 &&
        canvas.width === targetPixelW &&
        canvas.height === targetPixelH
      ) {
        return;
      }

      sizeRef.current = { width: w, height: h };

      if (canvas.width !== targetPixelW || canvas.height !== targetPixelH) {
        canvas.width = targetPixelW;
        canvas.height = targetPixelH;
      }

      const hadValidPrev = prevW >= 40 && prevH >= 40;
      const aspectFlipped = hadValidPrev && (prevW > prevH) !== (w > h);
      const deltaW = Math.abs(w - prevW);
      const deltaH = Math.abs(h - prevH);
      const relDeltaW = hadValidPrev ? deltaW / prevW : 1;
      const relDeltaH = hadValidPrev ? deltaH / prevH : 1;
      const isFoldOrLayoutJump =
        hadValidPrev &&
        (aspectFlipped || deltaW > 120 || deltaH > 120 || relDeltaW > 0.22 || relDeltaH > 0.22);

      if (
        !hasAutoFitRef.current ||
        !hadValidPrev ||
        !userModifiedCameraRef.current ||
        isFoldOrLayoutJump
      ) {
        if (isFoldOrLayoutJump) {
          userModifiedCameraRef.current = false;
        }
        targetCameraRef.current = null;
        fitCameraToMission(true);
      } else {
        targetCameraRef.current = null;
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

  // Escape key & window blur clean up canvas-local wire/pinch/drag states
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (dragRef.current.active && dragRef.current.mode === 'wire') {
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
  const updateHoverAt = useCallback((sx: number, sy: number, isTouch = false) => {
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
    if (!nodeId && curTool.mode === 'delete') {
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
    } else if (curTool.mode === 'connect' || localConnectFromRef.current) {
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
    userModifiedCameraRef.current = true;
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

      // Pan starts on right-drag, middle-drag, or empty-canvas primary-drag in select mode
      const allowLeftPan =
        isPrimaryButton &&
        curTool.mode === 'select' &&
        !hover.nodeId &&
        !hover.repairPillNodeId;

      if (event.button === 1 || event.button === 2 || allowLeftPan) {
        targetCameraRef.current = null;
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Ignore capture errors
        }
        dragRef.current = {
          active: true,
          mode: 'pan',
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
          userModifiedCameraRef.current = true;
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
          userModifiedCameraRef.current = true;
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

      updateHoverAt(sx, sy, isTouch);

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
        onRepairNode: repairNode,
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

        // Right-click without dragging cancels active tool
        if (event.button === 2 && !didMove) {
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
      const speedMult = curState.running ? curState.speed : 0.16;
      simVisualTime += dt * speedMult;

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

      // Clean matte drafting floor
      ctx.fillStyle = P.floor;
      ctx.fillRect(boardX, boardY, boardW, boardH);

      // Whisper-quiet hovered column & row guide highlight
      if (hover.insideCanvas && hover.tile) {
        ctx.fillStyle = P.hoverGuideFill;
        ctx.fillRect(boardX + hover.tile.gx * tilePx, boardY, tilePx, boardH);
        ctx.fillRect(boardX, boardY + hover.tile.gy * tilePx, boardW, tilePx);
      }

      // Whisper-quiet 1px gridlines
      ctx.strokeStyle = P.gridLine;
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

      // Borderless floating Swiss axis indices (00..cols-1 above top rim, 00..rows-1 left of left rim)
      {
        ctx.font = '600 9px "JetBrains Mono", monospace';

        // Column indices above top rim
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        for (let c = 0; c < cols; c += 1) {
          const cx = boardX + (c + 0.5) * tilePx;
          const isColHovered = hover.insideCanvas && hover.tile?.gx === c;
          ctx.fillStyle = isColHovered ? P.volt : P.axisText;
          ctx.fillText(String(c).padStart(2, '0'), cx, yT - 8);
          if (isColHovered) {
            ctx.fillStyle = P.volt;
            ctx.fillRect(Math.round(cx) - 1, yT - 4, 2, 4);
          }
        }

        // Row indices left of left rim
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let r = 0; r < rows; r += 1) {
          const ry = boardY + (r + 0.5) * tilePx;
          const isRowHovered = hover.insideCanvas && hover.tile?.gy === r;
          ctx.fillStyle = isRowHovered ? P.volt : P.axisText;
          ctx.fillText(String(r).padStart(2, '0'), xL - 9, ry + 0.5);
          if (isRowHovered) {
            ctx.fillStyle = P.volt;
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
          const isSrc = NODE_CATALOG[bn.kind].isSource === true;
          const wireHex = matched ? P.green : P.ghostWire;

          ctx.setLineDash([5 * cam.zoom, 3.5 * cam.zoom]);
          if (isSrc) {
            drawSourceTerminalPath(ctx, bx, by, bw, bh, 8 * cam.zoom);
          } else {
            drawChamferedChipPath(ctx, bx, by, bw, bh, 7 * cam.zoom, 2.5 * cam.zoom);
          }
          ctx.fillStyle = hexWithAlpha(wireHex, matched ? 0.08 : P.isLight ? 0.06 : 0.05);
          ctx.fill();
          ctx.strokeStyle = hexWithAlpha(wireHex, matched ? (P.isLight ? 0.52 : 0.45) : 0.52);
          ctx.lineWidth = Math.max(1.1, 1.4 * cam.zoom);
          ctx.stroke();

          if (!existing && cam.zoom >= 0.32) {
            const ghostMeta = getNodeDisplayMeta(bn.kind, curState.cloudProvider);
            ctx.setLineDash([]);
            ctx.font = `700 ${Math.max(8.5, Math.round(9.5 * Math.min(1.15, Math.max(0.85, cam.zoom))))}px "JetBrains Mono", monospace`;
            ctx.fillStyle = hexWithAlpha(P.ghostLabel, 0.8);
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
      const beltPortPins: BeltPortPin[] = [];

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

        // Record exact optical coupler port pins at tube start & end
        if (poly.points.length >= 2) {
          const pinSignal = getBeltSignalColor(health, isHoveredDelete, Boolean(edge.severed));
          const p0 = poly.points[0];
          const p1 = poly.points[1];
          const d0 = Math.max(0.001, Math.hypot(p1.x - p0.x, p1.y - p0.y));
          beltPortPins.push({
            x: p0.x,
            y: p0.y,
            ux: (p1.x - p0.x) / d0,
            uy: (p1.y - p0.y) / d0,
            color: pinSignal.color,
            priority: pinSignal.priority,
          });

          const pn = poly.points[poly.points.length - 1];
          const pnPrev = poly.points[poly.points.length - 2];
          const dn = Math.max(0.001, Math.hypot(pn.x - pnPrev.x, pn.y - pnPrev.y));
          beltPortPins.push({
            x: pn.x,
            y: pn.y,
            ux: (pn.x - pnPrev.x) / dn,
            uy: (pn.y - pnPrev.y) / dn,
            color: pinSignal.color,
            priority: pinSignal.priority,
          });
        }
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
      // LAYER 4: DARK ANODIZED HARDWARE CHIPS & OPTICAL COUPLER PORT PINS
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
        const nodeMeta = getNodeDisplayMeta(node.kind, curState.cloudProvider);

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

        renderMachineTile(
          ctx,
          node,
          nodeMeta.shortLabel,
          pos.x,
          pos.y,
          cam.zoom,
          wallTime,
          isSelected,
          isHovered,
          isConnectSource,
          isDeleteHover,
        );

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

      // Draw crisp glowing UV/signal optical couplers on chip perimeters (highest severity on top)
      beltPortPins.sort((a, b) => a.priority - b.priority);
      for (let i = 0; i < beltPortPins.length; i += 1) {
        renderBeltPortPin(ctx, beltPortPins[i], cam.zoom);
      }

      // =========================================================================
      // PLACE MODE GHOST MACHINE PREVIEW
      // =========================================================================
      if (curTool.mode === 'place' && hover.insideCanvas && hover.tile) {
        const occupied = occupiedTiles.has(`${hover.tile.gx},${hover.tile.gy}`);
        const pt = gridToScreen(hover.tile.gx, hover.tile.gy, 0, cam.originX, cam.originY, cam.zoom);
        const pw = NODE_W * cam.zoom;
        const ph = NODE_H * cam.zoom;
        const px = pt.x - pw * 0.5;
        const py = pt.y - ph * 0.5;
        const cut = 7 * cam.zoom;
        const rad = 2.5 * cam.zoom;
        const placeCatalog = NODE_CATALOG[curTool.kind];
        const placeMeta = getNodeDisplayMeta(curTool.kind, curState.cloudProvider);
        const placeAccent = resolveChipAccent(placeCatalog.accentColor);

        ctx.save();
        if (!occupied) {
          ctx.globalAlpha = 0.88;
          const ghostGrad = ctx.createLinearGradient(px, py, px, py + ph);
          ghostGrad.addColorStop(0, P.chipTop);
          ghostGrad.addColorStop(1, P.chipBot);
          if (placeCatalog.isSource) {
            drawSourceTerminalPath(ctx, px, py, pw, ph, 8 * cam.zoom);
          } else {
            drawChamferedChipPath(ctx, px, py, pw, ph, cut, rad);
          }
          ctx.fillStyle = ghostGrad;
          ctx.fill();

          if (!placeCatalog.isSource) {
            const stripeW = Math.max(2.0, 2.5 * cam.zoom);
            drawRoundedRectPath(
              ctx,
              px + Math.max(2.6, 3.2 * cam.zoom),
              py + 6 * cam.zoom,
              stripeW,
              Math.max(4, ph - 14 * cam.zoom),
              stripeW * 0.5,
            );
            ctx.fillStyle = placeAccent;
            ctx.fill();
          }

          if (placeCatalog.isSource) {
            drawSourceTerminalPath(ctx, px, py, pw, ph, 8 * cam.zoom);
          } else {
            drawChamferedChipPath(ctx, px, py, pw, ph, cut, rad);
          }
          ctx.strokeStyle = P.volt;
          ctx.lineWidth = Math.max(1.4, 1.6 * cam.zoom);
          ctx.stroke();

          // Tonal center icon well + precision vector icon
          const wellCx = pt.x + (placeCatalog.isSource ? 0 : 1.2 * cam.zoom);
          const wellCy = pt.y - 3 * cam.zoom;
          const wellSz = 24 * cam.zoom;
          drawRoundedRectPath(
            ctx,
            wellCx - wellSz * 0.5,
            wellCy - wellSz * 0.5,
            wellSz,
            wellSz,
            5 * cam.zoom,
          );
          ctx.fillStyle = hexWithAlpha(placeAccent, P.isLight ? 0.09 : 0.11);
          ctx.fill();
          ctx.strokeStyle = hexWithAlpha(placeAccent, P.isLight ? 0.22 : 0.24);
          ctx.lineWidth = 1;
          ctx.stroke();

          renderMachineIcon(
            ctx,
            curTool.kind,
            wellCx,
            wellCy,
            8.5 * cam.zoom,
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

          // Integrated short label inside preview chip (guarded at low zoom)
          if (cam.zoom >= 0.32) {
            ctx.font = `700 ${Math.max(6.8, 9.5 * cam.zoom)}px "JetBrains Mono", monospace`;
            ctx.fillStyle = P.carbonInk;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(placeMeta.shortLabel, wellCx, py + ph - 11.5 * cam.zoom, pw - 16 * cam.zoom);
          }

          // Compact coordinate pill below chip (clamped inside safe viewport bounds)
          ctx.globalAlpha = 1;
          ctx.font = '700 8.5px "JetBrains Mono", monospace';
          const lbl = `(${hover.tile.gx}, ${hover.tile.gy})`;
          const pillW = ctx.measureText(lbl).width + 10;
          const pillH = 14;
          const clampedCoord = clampPlaquePos(
            pt.x - pillW * 0.5,
            pt.y + NODE_HALF_H * cam.zoom + 3,
            pillW,
            pillH,
            width,
            height,
          );
          drawRoundedRectPath(ctx, clampedCoord.x, clampedCoord.y, pillW, pillH, 2);
          ctx.fillStyle = P.plaqueBg;
          ctx.fill();
          ctx.strokeStyle = P.volt;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = P.volt;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(lbl, clampedCoord.x + pillW * 0.5, clampedCoord.y + pillH * 0.5 + 0.5);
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
        const plaqueY = cy + chassisHalfH + Math.max(10.5, 12 * cam.zoom);
        const loadPct = Math.round(node.loadRatio * 100);

        const displayTitle = node.label ?? meta.serviceName;
        const statusSuffix =
          node.status === 'down'
            ? 'DOWN'
            : node.status === 'degraded'
              ? 'STRUGGLING'
              : node.status === 'repairing'
                ? `Fixing ${Math.round(node.repairProgress * 100)}%`
                : `${loadPct}%`;
        const tierSuffix = node.tier > 1 ? ` · Lv ${node.tier}` : '';
        const fullText = `${displayTitle}${tierSuffix} · ${statusSuffix}`;

        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        const tw = ctx.measureText(fullText).width;
        const maxPlaqueW = Math.max(80, width - 16);
        const pw = Math.min(tw + 18, maxPlaqueW);
        const ph = 18;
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
    userModifiedCameraRef.current = false;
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

        {tool.mode === 'place' && placeMeta && (
          <div className="flex min-w-0 items-center gap-1.5 rounded-[2px] border border-volt-ink bg-panel py-0.5 pr-1 pl-2.5 shadow-[var(--t-shadow-panel)]">
            <Layers className="h-3 w-3 shrink-0 text-volt-ink" />
            <span className="truncate font-mono-tech text-[10px] font-medium text-ink">
              Place <strong className="text-volt-ink">{placeMeta.serviceName}</strong> · Tap empty tile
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
                ? `${activeConnectName} → Tap building to connect`
                : 'Wire · Tap or drag between two buildings'}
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
              Delete · Tap a building or wire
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

      {/* Quiet Marathon Corner Zoom / Fit Controls (top-right, clear of TrafficLegend & NodeInspector) */}
      <div className="pointer-events-auto absolute top-2.5 right-3 z-20 flex h-9 items-center rounded-[2px] border border-line bg-panel px-0.5 shadow-[var(--t-shadow-panel)] 2xl:h-10">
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
          aria-label="Fit map to screen"
          title="Fit map to screen"
          className="flex h-8 min-w-8 items-center justify-center gap-1 rounded-[2px] font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-ink-secondary transition hover:bg-hover hover:text-volt-ink cursor-pointer @[460px]:px-2 2xl:h-9 2xl:min-w-9"
        >
          <Maximize2 className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden @[460px]:inline">Fit</span>
        </button>
      </div>
    </div>
  );
};

export default IsoCityCanvas;
