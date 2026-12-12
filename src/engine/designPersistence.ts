import { COMPONENT_GUIDES } from '../data/componentGuides';
import { NODE_CATALOG } from '../data/nodeCatalog';
import {
  applyBlueprintToState,
  createInitialSimulationState,
} from './simulation';
import { clearAllTutorCookies } from './openRouterChat';
import type {
  BlueprintEdgeSpec,
  BlueprintNodeSpec,
  CloudProviderId,
  MissionDefinition,
  NodeConfig,
  NodeKind,
  SimulationState,
  TrafficMix,
} from '../types/game';

export const SAVED_DESIGNS_STORAGE_KEY = 'strata.savedDesigns.v1';
export const SAVED_DESIGNS_SCHEMA_VERSION = 1 as const;
export const MOBILE_LESSON_SEEN_STORAGE_KEY = 'strata.mobileLessonSeen.v1';

export const APP_STORAGE_KEYS = {
  completedMissionIds: 'strata.completedMissionIds.v1',
  cloudProvider: 'strata.cloudProvider.v1',
  currentMissionId: 'strata.currentMissionId.v1',
  soundEnabled: 'strata.soundEnabled.v1',
  theme: 'strata.theme.v1',
  gridSize: 'strata.gridSize.v1',
} as const;

export interface GridDimensions {
  cols: number;
  rows: number;
}

export const DEFAULT_GRID_SIZE: GridDimensions = { cols: 50, rows: 20 };
export const MIN_GRID_COLS = 14;
export const MAX_GRID_COLS = 120;
export const MIN_GRID_ROWS = 8;
export const MAX_GRID_ROWS = 60;

export const GRID_SIZE_PRESETS: ReadonlyArray<{
  label: string;
  cols: number;
  rows: number;
}> = [
  { label: 'Compact', cols: 24, rows: 12 },
  { label: 'Standard', cols: 50, rows: 20 },
  { label: 'Large', cols: 75, rows: 30 },
  { label: 'Mega', cols: 100, rows: 40 },
];

const MAX_NODE_ID_LENGTH = 128;
const MAX_NODE_LABEL_LENGTH = 120;
const MAX_SANDBOX_CHANNEL_QPS = 1_000_000_000;
const MAX_RATE_LIMIT_RPS = 100_000;
const MIN_SHARD_COUNT = 1;
const MAX_SHARD_COUNT = 64;
const MIN_CHUNK_FACTOR = 1;
const MAX_CHUNK_FACTOR = 16;

const TRAFFIC_MIX_KEYS: ReadonlyArray<keyof TrafficMix> = [
  'read',
  'write',
  'static',
  'freight_truck',
  'realtime',
  'celebrity',
  'payment',
  'attack',
];

const VALID_CACHE_STRATEGIES = new Set<NonNullable<NodeConfig['cacheStrategy']>>([
  'cache-aside',
  'write-through',
  'read-through',
]);

const VALID_STORAGE_ENGINES = new Set<NonNullable<NodeConfig['storageEngine']>>([
  'b-tree',
  'lsm-tree',
]);

const VALID_REPLICATION_MODES = new Set<NonNullable<NodeConfig['replicationMode']>>([
  'async',
  'sync',
]);

const VALID_LB_MODES = new Set<NonNullable<NodeConfig['lbMode']>>([
  'l7-application',
  'l4-network',
]);

const VALID_QUEUE_MODES = new Set<NonNullable<NodeConfig['queueMode']>>([
  'task-queue',
  'event-log',
]);

const VALID_SHARD_MODES = new Set<NonNullable<NodeConfig['shardMode']>>([
  'consistent-hash',
  'key-range',
]);

const VALID_SHARD_ROUTER_MODES = new Set<NonNullable<NodeConfig['shardRouterMode']>>([
  'proxy-router',
  'smart-client',
]);

const VALID_GATEWAY_MODES = new Set<NonNullable<NodeConfig['gatewayMode']>>([
  'token-bucket',
  'sliding-window',
]);

const VALID_COMPUTE_MODES = new Set<NonNullable<NodeConfig['computeMode']>>([
  'containers',
  'serverless',
]);

const VALID_CHUNK_MODES = new Set<NonNullable<NodeConfig['chunkMode']>>([
  'multipart-tus',
  'gop-video',
]);

const UNSAFE_OBJECT_KEYS = new Set<string>([
  '__proto__',
  'constructor',
  'prototype',
]);

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PersistedMissionDesign {
  nodes: BlueprintNodeSpec[];
  edges: BlueprintEdgeSpec[];
  sandboxTraffic?: TrafficMix;
}

export interface SavedDesignsPayload {
  version: typeof SAVED_DESIGNS_SCHEMA_VERSION;
  designs: Record<string, PersistedMissionDesign>;
}

export interface RestoredSimulationResult {
  state: SimulationState;
  restored: boolean;
}

export type DesignStateSource = Pick<
  SimulationState,
  'nodes' | 'edges' | 'sandboxTraffic'
>;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidNodeKind(value: unknown): value is NodeKind {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(NODE_CATALOG, value)
  );
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) {
    return storage;
  }
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function validateNodeConfig(raw: unknown): NodeConfig | null {
  if (raw === undefined) {
    return {};
  }
  if (!isPlainRecord(raw)) {
    return null;
  }

  const clean: NodeConfig = {};

  if (raw.cacheStrategy !== undefined) {
    if (
      typeof raw.cacheStrategy !== 'string' ||
      !VALID_CACHE_STRATEGIES.has(
        raw.cacheStrategy as NonNullable<NodeConfig['cacheStrategy']>
      )
    ) {
      return null;
    }
    clean.cacheStrategy = raw.cacheStrategy as NonNullable<
      NodeConfig['cacheStrategy']
    >;
  }

  if (raw.storageEngine !== undefined) {
    if (
      typeof raw.storageEngine !== 'string' ||
      !VALID_STORAGE_ENGINES.has(
        raw.storageEngine as NonNullable<NodeConfig['storageEngine']>
      )
    ) {
      return null;
    }
    clean.storageEngine = raw.storageEngine as NonNullable<
      NodeConfig['storageEngine']
    >;
  }

  if (raw.rateLimitRps !== undefined) {
    if (
      typeof raw.rateLimitRps !== 'number' ||
      !Number.isFinite(raw.rateLimitRps) ||
      raw.rateLimitRps <= 0 ||
      raw.rateLimitRps > MAX_RATE_LIMIT_RPS
    ) {
      return null;
    }
    clean.rateLimitRps = raw.rateLimitRps;
  }

  if (raw.shardCount !== undefined) {
    if (
      typeof raw.shardCount !== 'number' ||
      !Number.isInteger(raw.shardCount) ||
      raw.shardCount < MIN_SHARD_COUNT ||
      raw.shardCount > MAX_SHARD_COUNT
    ) {
      return null;
    }
    clean.shardCount = raw.shardCount;
  }

  if (raw.replicationMode !== undefined) {
    if (
      typeof raw.replicationMode !== 'string' ||
      !VALID_REPLICATION_MODES.has(
        raw.replicationMode as NonNullable<NodeConfig['replicationMode']>
      )
    ) {
      return null;
    }
    clean.replicationMode = raw.replicationMode as NonNullable<
      NodeConfig['replicationMode']
    >;
  }

  if (raw.chunkFactor !== undefined) {
    if (
      typeof raw.chunkFactor !== 'number' ||
      !Number.isInteger(raw.chunkFactor) ||
      raw.chunkFactor < MIN_CHUNK_FACTOR ||
      raw.chunkFactor > MAX_CHUNK_FACTOR
    ) {
      return null;
    }
    clean.chunkFactor = raw.chunkFactor;
  }

  if (raw.lbMode !== undefined) {
    if (
      typeof raw.lbMode !== 'string' ||
      !VALID_LB_MODES.has(raw.lbMode as NonNullable<NodeConfig['lbMode']>)
    ) {
      return null;
    }
    clean.lbMode = raw.lbMode as NonNullable<NodeConfig['lbMode']>;
  }

  if (raw.queueMode !== undefined) {
    if (
      typeof raw.queueMode !== 'string' ||
      !VALID_QUEUE_MODES.has(
        raw.queueMode as NonNullable<NodeConfig['queueMode']>
      )
    ) {
      return null;
    }
    clean.queueMode = raw.queueMode as NonNullable<NodeConfig['queueMode']>;
  }

  if (raw.shardMode !== undefined) {
    if (
      typeof raw.shardMode !== 'string' ||
      !VALID_SHARD_MODES.has(
        raw.shardMode as NonNullable<NodeConfig['shardMode']>
      )
    ) {
      return null;
    }
    clean.shardMode = raw.shardMode as NonNullable<NodeConfig['shardMode']>;
  }

  if (raw.shardRouterMode !== undefined) {
    if (
      typeof raw.shardRouterMode !== 'string' ||
      !VALID_SHARD_ROUTER_MODES.has(
        raw.shardRouterMode as NonNullable<NodeConfig['shardRouterMode']>
      )
    ) {
      return null;
    }
    clean.shardRouterMode = raw.shardRouterMode as NonNullable<
      NodeConfig['shardRouterMode']
    >;
  }

  if (raw.gatewayMode !== undefined) {
    if (
      typeof raw.gatewayMode !== 'string' ||
      !VALID_GATEWAY_MODES.has(
        raw.gatewayMode as NonNullable<NodeConfig['gatewayMode']>
      )
    ) {
      return null;
    }
    clean.gatewayMode = raw.gatewayMode as NonNullable<
      NodeConfig['gatewayMode']
    >;
  }

  if (raw.computeMode !== undefined) {
    if (
      typeof raw.computeMode !== 'string' ||
      !VALID_COMPUTE_MODES.has(
        raw.computeMode as NonNullable<NodeConfig['computeMode']>
      )
    ) {
      return null;
    }
    clean.computeMode = raw.computeMode as NonNullable<
      NodeConfig['computeMode']
    >;
  }

  if (raw.chunkMode !== undefined) {
    if (
      typeof raw.chunkMode !== 'string' ||
      !VALID_CHUNK_MODES.has(
        raw.chunkMode as NonNullable<NodeConfig['chunkMode']>
      )
    ) {
      return null;
    }
    clean.chunkMode = raw.chunkMode as NonNullable<NodeConfig['chunkMode']>;
  }

  return clean;
}

function validateTrafficMix(raw: unknown): TrafficMix | null {
  if (!isPlainRecord(raw)) {
    return null;
  }

  const mix: TrafficMix = {
    read: 0,
    write: 0,
    static: 0,
    freight_truck: 0,
    realtime: 0,
    celebrity: 0,
    payment: 0,
    attack: 0,
  };

  for (const key of TRAFFIC_MIX_KEYS) {
    const val = raw[key];
    if (
      typeof val !== 'number' ||
      !Number.isFinite(val) ||
      val < 0 ||
      val > MAX_SANDBOX_CHANNEL_QPS
    ) {
      return null;
    }
    mix[key] = val;
  }

  return mix;
}

function countKinds(specs: readonly BlueprintNodeSpec[]): Map<NodeKind, number> {
  const counts = new Map<NodeKind, number>();
  for (const spec of specs) {
    counts.set(spec.kind, (counts.get(spec.kind) ?? 0) + 1);
  }
  return counts;
}

/**
 * Validates and normalizes a raw persisted design against the mission's rules,
 * stripping any transient runtime/failure properties (health, status, severed, etc.).
 * Returns null if the save is malformed, out of bounds, missing locked sources,
 * exceeds placement limits, or contains invalid wires/configs/traffic.
 */
export function validateMissionDesign(
  raw: unknown,
  mission: MissionDefinition
): PersistedMissionDesign | null {
  if (!isPlainRecord(raw)) {
    return null;
  }
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) {
    return null;
  }
  const maxCells = mission.gridCols * mission.gridRows;
  if (raw.nodes.length === 0 || raw.nodes.length > maxCells) {
    return null;
  }

  const allowedKinds = new Set<NodeKind>([
    ...mission.unlockedKinds,
    ...mission.starterNodes.map((n) => n.kind),
    ...mission.referenceBlueprint.nodes.map((n) => n.kind),
  ]);

  const starterKindCounts = countKinds(mission.starterNodes);
  const blueprintKindCounts = countKinds(mission.referenceBlueprint.nodes);
  const lockedStarterIds = new Set(
    mission.starterNodes.filter((n) => n.locked).map((n) => n.id)
  );

  const seenIds = new Set<string>();
  const seenCells = new Set<string>();
  const kindCounts = new Map<NodeKind, number>();
  const nodesById = new Map<string, BlueprintNodeSpec>();
  const cleanNodes: BlueprintNodeSpec[] = [];

  for (const entry of raw.nodes) {
    if (!isPlainRecord(entry)) {
      return null;
    }

    if (
      typeof entry.id !== 'string' ||
      entry.id.trim().length === 0 ||
      entry.id.length > MAX_NODE_ID_LENGTH ||
      seenIds.has(entry.id)
    ) {
      return null;
    }

    if (!isValidNodeKind(entry.kind) || !allowedKinds.has(entry.kind)) {
      return null;
    }

    const kind = entry.kind;
    const gridX = entry.gridX;
    const gridY = entry.gridY;
    if (
      typeof gridX !== 'number' ||
      typeof gridY !== 'number' ||
      !Number.isInteger(gridX) ||
      !Number.isInteger(gridY) ||
      gridX < 0 ||
      gridX >= mission.gridCols ||
      gridY < 0 ||
      gridY >= mission.gridRows
    ) {
      return null;
    }

    const cellKey = `${gridX},${gridY}`;
    if (seenCells.has(cellKey)) {
      return null;
    }

    let tier: 1 | 2 | 3 = 1;
    if (entry.tier !== undefined) {
      if (entry.tier !== 1 && entry.tier !== 2 && entry.tier !== 3) {
        return null;
      }
      tier = entry.tier;
    }
    if (NODE_CATALOG[kind].isSource && tier !== 1) {
      return null;
    }

    if (entry.locked !== undefined && typeof entry.locked !== 'boolean') {
      return null;
    }
    if (entry.locked === true && !lockedStarterIds.has(entry.id)) {
      return null;
    }

    let label: string | undefined;
    if (entry.label !== undefined) {
      if (
        typeof entry.label !== 'string' ||
        entry.label.length > MAX_NODE_LABEL_LENGTH
      ) {
        return null;
      }
      if (entry.label.length > 0) {
        label = entry.kind === 'internet' && entry.label === 'Global Internet'
          ? 'Public Internet' : entry.label;
      }
    }

    const cleanConfig = validateNodeConfig(entry.config);
    if (cleanConfig === null) {
      return null;
    }

    const nextCount = (kindCounts.get(kind) ?? 0) + 1;
    const maxAllowed = Math.max(
      COMPONENT_GUIDES[kind].maxCount,
      starterKindCounts.get(kind) ?? 0,
      blueprintKindCounts.get(kind) ?? 0
    );
    if (nextCount > maxAllowed) {
      return null;
    }
    kindCounts.set(kind, nextCount);

    seenIds.add(entry.id);
    seenCells.add(cellKey);

    const spec: BlueprintNodeSpec = {
      id: entry.id,
      kind,
      gridX,
      gridY,
      tier,
    };
    if (entry.locked === true) {
      spec.locked = true;
    }
    if (label !== undefined) {
      spec.label = label;
    }
    if (Object.keys(cleanConfig).length > 0) {
      spec.config = cleanConfig;
    }

    cleanNodes.push(spec);
    nodesById.set(spec.id, spec);
  }

  // Ensure every locked starter source node is preserved intact
  for (const starter of mission.starterNodes) {
    if (!starter.locked) continue;
    const match = nodesById.get(starter.id);
    if (
      !match ||
      match.kind !== starter.kind ||
      match.locked !== true
    ) {
      return null;
    }
  }

  const seenEdges = new Set<string>();
  const cleanEdges: BlueprintEdgeSpec[] = [];

  for (const entry of raw.edges) {
    if (!isPlainRecord(entry)) {
      return null;
    }
    if (
      typeof entry.from !== 'string' ||
      typeof entry.to !== 'string' ||
      entry.from.length === 0 ||
      entry.to.length === 0
    ) {
      return null;
    }
    if (entry.from === entry.to) {
      return null;
    }
    if (!seenIds.has(entry.from) || !seenIds.has(entry.to)) {
      return null;
    }
    const edgeKey = `${entry.from}__${entry.to}`;
    if (seenEdges.has(edgeKey)) {
      return null;
    }
    seenEdges.add(edgeKey);
    cleanEdges.push({ from: entry.from, to: entry.to });
  }

  let sandboxTraffic: TrafficMix | undefined;
  if (mission.act === 'sandbox' && raw.sandboxTraffic !== undefined) {
    const validMix = validateTrafficMix(raw.sandboxTraffic);
    if (!validMix) {
      return null;
    }
    sandboxTraffic = validMix;
  }

  return sandboxTraffic
    ? { nodes: cleanNodes, edges: cleanEdges, sandboxTraffic }
    : { nodes: cleanNodes, edges: cleanEdges };
}

/**
 * Extracts a clean, transient-free persisted design snapshot from live simulation state.
 * Strips all live metrics, health/failure status, severed wire flags, and active chaos.
 */
export function extractMissionDesign(
  mission: MissionDefinition,
  state: DesignStateSource
): PersistedMissionDesign | null {
  const candidate: Record<string, unknown> = {
    nodes: state.nodes.map((node) => ({
      id: node.id,
      kind: node.kind,
      gridX: node.gridX,
      gridY: node.gridY,
      tier: node.tier,
      ...(node.locked ? { locked: true } : {}),
      ...(node.label !== undefined ? { label: node.label } : {}),
      config: { ...node.config },
    })),
    edges: state.edges.map((edge) => ({
      from: edge.from,
      to: edge.to,
    })),
  };

  if (mission.act === 'sandbox') {
    candidate.sandboxTraffic = { ...state.sandboxTraffic };
  }

  return validateMissionDesign(candidate, mission);
}

function readRawDesignsMapWithStatus(storage: StorageLike): {
  readable: boolean;
  map: Record<string, unknown>;
} {
  let raw: string | null;
  try {
    raw = storage.getItem(SAVED_DESIGNS_STORAGE_KEY);
  } catch {
    return { readable: false, map: {} };
  }

  if (!raw) {
    return { readable: true, map: {} };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      !isPlainRecord(parsed) ||
      parsed.version !== SAVED_DESIGNS_SCHEMA_VERSION ||
      !isPlainRecord(parsed.designs)
    ) {
      return { readable: true, map: {} };
    }
    const safeMap: Record<string, unknown> = {};
    for (const key of Object.keys(parsed.designs)) {
      if (UNSAFE_OBJECT_KEYS.has(key)) continue;
      safeMap[key] = parsed.designs[key];
    }
    return { readable: true, map: safeMap };
  } catch {
    return { readable: true, map: {} };
  }
}

function readRawDesignsMap(storage: StorageLike): Record<string, unknown> {
  return readRawDesignsMapWithStatus(storage).map;
}

export function loadMissionDesign(
  mission: MissionDefinition,
  storage?: StorageLike | null
): PersistedMissionDesign | null {
  const target = resolveStorage(storage);
  if (!target) {
    return null;
  }
  const rawMap = readRawDesignsMap(target);
  if (!Object.prototype.hasOwnProperty.call(rawMap, mission.id)) {
    return null;
  }
  return validateMissionDesign(rawMap[mission.id], mission);
}

export function saveMissionDesign(
  mission: MissionDefinition,
  state: DesignStateSource,
  storage?: StorageLike | null
): boolean {
  const target = resolveStorage(storage);
  if (!target) {
    return false;
  }

  const design = extractMissionDesign(mission, state);
  if (!design) {
    return false;
  }

  const existing = readRawDesignsMap(target);
  const nextDesigns: Record<string, unknown> = {
    ...existing,
    [mission.id]: design,
  };

  const payload = {
    version: SAVED_DESIGNS_SCHEMA_VERSION,
    designs: nextDesigns,
  };

  try {
    target.setItem(SAVED_DESIGNS_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearMissionDesign(
  missionId: string,
  storage?: StorageLike | null
): boolean {
  const target = resolveStorage(storage);
  if (!target || UNSAFE_OBJECT_KEYS.has(missionId)) {
    return false;
  }

  const { readable, map: existing } = readRawDesignsMapWithStatus(target);
  if (!readable) {
    return false;
  }
  if (!Object.prototype.hasOwnProperty.call(existing, missionId)) {
    return true;
  }

  const nextDesigns: Record<string, unknown> = {};
  for (const key of Object.keys(existing)) {
    if (key === missionId || UNSAFE_OBJECT_KEYS.has(key)) continue;
    nextDesigns[key] = existing[key];
  }

  try {
    if (Object.keys(nextDesigns).length === 0) {
      target.removeItem(SAVED_DESIGNS_STORAGE_KEY);
    } else {
      target.setItem(
        SAVED_DESIGNS_STORAGE_KEY,
        JSON.stringify({
          version: SAVED_DESIGNS_SCHEMA_VERSION,
          designs: nextDesigns,
        })
      );
    }
    return true;
  } catch {
    return false;
  }
}

export function clearAllSavedDesigns(storage?: StorageLike | null): boolean {
  const target = resolveStorage(storage);
  if (!target) {
    return false;
  }
  try {
    target.removeItem(SAVED_DESIGNS_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function clearAllAppStorage(storage?: StorageLike | null): boolean {
  const target = resolveStorage(storage);
  if (!target) {
    return false;
  }
  const knownKeys = [
    ...Object.values(APP_STORAGE_KEYS),
    SAVED_DESIGNS_STORAGE_KEY,
    MOBILE_LESSON_SEEN_STORAGE_KEY,
  ];
  try {
    for (const key of knownKeys) {
      target.removeItem(key);
    }
    const enumerable = target as Partial<Storage>;
    if (typeof enumerable.length === 'number' && typeof enumerable.key === 'function') {
      const extraKeys: string[] = [];
      for (let i = 0; i < enumerable.length; i += 1) {
        const key = enumerable.key(i);
        if (key && key.startsWith('strata.')) {
          extraKeys.push(key);
        }
      }
      for (const key of extraKeys) {
        target.removeItem(key);
      }
    }
    clearAllTutorCookies();
    return true;
  } catch {
    return false;
  }
}

export function hasAnySavedDesign(
  missions: readonly MissionDefinition[],
  storage?: StorageLike | null
): boolean {
  const target = resolveStorage(storage);
  if (!target) {
    return false;
  }
  const rawMap = readRawDesignsMap(target);
  for (const mission of missions) {
    if (!Object.prototype.hasOwnProperty.call(rawMap, mission.id)) {
      continue;
    }
    if (validateMissionDesign(rawMap[mission.id], mission) !== null) {
      return true;
    }
  }
  return false;
}

/**
 * Creates a fresh SimulationState for the given mission, restoring any valid
 * persisted layout, wires, configurations, and (for sandbox) custom traffic mix.
 * Transient simulation and failure states are always reset to clean healthy defaults.
 */
export function createRestoredSimulationState(
  mission: MissionDefinition,
  cloudProvider: CloudProviderId,
  storage?: StorageLike | null
): RestoredSimulationResult {
  const base = createInitialSimulationState(mission, cloudProvider, false);
  const saved = loadMissionDesign(mission, storage);
  if (!saved) {
    return { state: base, restored: false };
  }

  const applied = applyBlueprintToState(base, {
    nodes: saved.nodes,
    edges: saved.edges,
  });

  if (mission.act === 'sandbox' && saved.sandboxTraffic) {
    return {
      state: {
        ...applied,
        sandboxTraffic: { ...saved.sandboxTraffic },
      },
      restored: true,
    };
  }

  return { state: applied, restored: true };
}

export function computeMinGridForNodes(
  nodes: ReadonlyArray<{ gridX: number; gridY: number }>,
  mission?: Pick<MissionDefinition, 'starterNodes' | 'referenceBlueprint'>,
): GridDimensions {
  let maxX = MIN_GRID_COLS - 1;
  let maxY = MIN_GRID_ROWS - 1;

  for (let i = 0; i < nodes.length; i += 1) {
    if (nodes[i].gridX > maxX) maxX = nodes[i].gridX;
    if (nodes[i].gridY > maxY) maxY = nodes[i].gridY;
  }
  if (mission) {
    for (let i = 0; i < mission.starterNodes.length; i += 1) {
      if (mission.starterNodes[i].gridX > maxX) maxX = mission.starterNodes[i].gridX;
      if (mission.starterNodes[i].gridY > maxY) maxY = mission.starterNodes[i].gridY;
    }
    for (let i = 0; i < mission.referenceBlueprint.nodes.length; i += 1) {
      if (mission.referenceBlueprint.nodes[i].gridX > maxX) {
        maxX = mission.referenceBlueprint.nodes[i].gridX;
      }
      if (mission.referenceBlueprint.nodes[i].gridY > maxY) {
        maxY = mission.referenceBlueprint.nodes[i].gridY;
      }
    }
  }

  return {
    cols: Math.min(MAX_GRID_COLS, Math.max(MIN_GRID_COLS, maxX + 1)),
    rows: Math.min(MAX_GRID_ROWS, Math.max(MIN_GRID_ROWS, maxY + 1)),
  };
}

export function clampGridDimensions(
  cols: number,
  rows: number,
  minBounds?: Partial<GridDimensions>,
): GridDimensions {
  const minCols = Math.max(MIN_GRID_COLS, Math.floor(minBounds?.cols ?? MIN_GRID_COLS));
  const minRows = Math.max(MIN_GRID_ROWS, Math.floor(minBounds?.rows ?? MIN_GRID_ROWS));
  const safeCols = Number.isFinite(cols) ? Math.round(cols) : DEFAULT_GRID_SIZE.cols;
  const safeRows = Number.isFinite(rows) ? Math.round(rows) : DEFAULT_GRID_SIZE.rows;
  return {
    cols: Math.max(minCols, Math.min(MAX_GRID_COLS, safeCols)),
    rows: Math.max(minRows, Math.min(MAX_GRID_ROWS, safeRows)),
  };
}

export function loadGridSize(storage?: StorageLike | null): GridDimensions {
  const target = resolveStorage(storage);
  if (!target) {
    return { ...DEFAULT_GRID_SIZE };
  }
  try {
    const raw = target.getItem(APP_STORAGE_KEYS.gridSize);
    if (!raw) {
      return { ...DEFAULT_GRID_SIZE };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) {
      return { ...DEFAULT_GRID_SIZE };
    }
    if (typeof parsed.cols !== 'number' || typeof parsed.rows !== 'number') {
      return { ...DEFAULT_GRID_SIZE };
    }
    return clampGridDimensions(parsed.cols, parsed.rows);
  } catch {
    return { ...DEFAULT_GRID_SIZE };
  }
}

export function saveGridSize(
  size: GridDimensions,
  storage?: StorageLike | null,
): void {
  const target = resolveStorage(storage);
  if (!target) {
    return;
  }
  try {
    const clean = clampGridDimensions(size.cols, size.rows);
    target.setItem(APP_STORAGE_KEYS.gridSize, JSON.stringify(clean));
  } catch {
    // Gracefully ignore storage failures
  }
}

export function loadMobileLessonSeen(storage?: StorageLike | null): boolean {
  const target = resolveStorage(storage);
  if (!target) {
    return false;
  }
  try {
    return target.getItem(MOBILE_LESSON_SEEN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveMobileLessonSeen(
  seen: boolean,
  storage?: StorageLike | null
): void {
  const target = resolveStorage(storage);
  if (!target) {
    return;
  }
  try {
    if (seen) {
      target.setItem(MOBILE_LESSON_SEEN_STORAGE_KEY, 'true');
    } else {
      target.removeItem(MOBILE_LESSON_SEEN_STORAGE_KEY);
    }
  } catch {
    // Gracefully ignore storage failures
  }
}

/**
 * Small screens start with the lesson rail OPEN for first-time learners (no completed
 * lessons, no saved designs, and drawer not yet dismissed). Returning mobile learners
 * start on the canvas with the mobile lesson/help bar available to re-open guidance.
 */
export function shouldStartLessonRailCollapsed(options: {
  isDesktopDock: boolean;
  completedMissionCount: number;
  hasSavedDesign: boolean;
  mobileLessonSeen: boolean;
}): boolean {
  if (options.isDesktopDock) {
    return false;
  }
  return (
    options.completedMissionCount > 0 ||
    options.hasSavedDesign ||
    options.mobileLessonSeen
  );
}
