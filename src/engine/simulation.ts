import {
  ActiveChaosEvent,
  BlueprintEdgeSpec,
  BlueprintNodeSpec,
  ChaosEventType,
  CityEdge,
  CityNode,
  CloudProviderId,
  ConsistencyPosture,
  MissionDefinition,
  NodeConfig,
  NodeKind,
  ObjectiveContext,
  PacketKind,
  SimulationState,
  TelemetryPoint,
  TelemetrySnapshot,
  TrafficMix,
  TrafficPacket,
  VisualBurst,
} from '../types/game';
import { NODE_CATALOG } from '../data/nodeCatalog';
import { CLOUD_PROVIDERS } from '../data/cloudProviders';

// ============================================================================
// Constants & Tuning Parameters
// ============================================================================

const TIER_CAPACITY_MULT: Record<1 | 2 | 3, number> = {
  1: 1.0,
  2: 1.75,
  3: 2.6,
};

const TIER_COST_MULT: Record<1 | 2 | 3, number> = {
  1: 1.0,
  2: 1.6,
  3: 2.3,
};

const TIER_LATENCY_MULT: Record<1 | 2 | 3, number> = {
  1: 1.0,
  2: 0.9,
  3: 0.8,
};

const SQL_LSM_WRITE_CAPACITY_MULT = 1.35;
const SQL_LSM_READ_LATENCY_MULT = 1.15;
const SQL_LSM_WRITE_LATENCY_MULT = 0.75;
const SQL_SYNC_WRITE_LATENCY_ADD_MS = 12;

const SHARD_LSM_WRITE_CAPACITY_MULT = 1.25;
const SHARD_LSM_READ_LATENCY_MULT = 1.15;
const SHARD_LSM_WRITE_LATENCY_MULT = 0.8;
const SHARD_KEY_RANGE_WRITE_CAPACITY_MULT = 0.9;
const SHARD_KEY_RANGE_READ_LATENCY_DELTA_MS = -3;

const MAX_HOPS = 10;
const MAX_LIVE_PACKETS = 220;
const HARD_PACKET_CAP = 240;
const MAX_BURSTS = 48;
const MAX_HISTORY_POINTS = 40;

const ALL_TRAFFIC_MIX_KEYS: ReadonlyArray<keyof TrafficMix> = [
  'read',
  'write',
  'static',
  'freight_truck',
  'realtime',
  'celebrity',
  'payment',
  'attack',
];

const ALL_NODE_KINDS: ReadonlyArray<NodeKind> = [
  'internet',
  'celebrity_source',
  'dns',
  'cdn',
  'gateway',
  'load_balancer',
  'app_server',
  'ws_gateway',
  'chunker',
  'transcoder',
  'fanout_worker',
  'queue',
  'cache',
  'sql_db',
  'read_replica',
  'shard_router',
  'sharded_db',
  'object_storage',
  'monitor',
];

interface PacketSpec {
  speed: number;
  payloadKb: number;
  cargoBlocks: number;
}

const PACKET_SPECS: Record<PacketKind, PacketSpec> = {
  read: { speed: 1.55, payloadKb: 24, cargoBlocks: 1 },
  write: { speed: 1.4, payloadKb: 48, cargoBlocks: 1 },
  static: { speed: 1.68, payloadKb: 180, cargoBlocks: 1 },
  freight_truck: { speed: 0.78, payloadKb: 4096, cargoBlocks: 4 },
  chunk: { speed: 2.15, payloadKb: 1024, cargoBlocks: 1 },
  realtime: { speed: 2.1, payloadKb: 12, cargoBlocks: 2 },
  celebrity: { speed: 1.82, payloadKb: 32, cargoBlocks: 1 },
  payment: { speed: 1.35, payloadKb: 16, cargoBlocks: 1 },
  attack: { speed: 2.25, payloadKb: 64, cargoBlocks: 1 },
};

const BURST_COLORS: Record<VisualBurst['kind'], string> = {
  split: '#FBBF24',
  drop: '#F43F5E',
  block: '#38BDF8',
  repair: '#34D399',
  fault: '#EF4444',
  cache_hit: '#22D3EE',
  complete: '#10B981',
};

let entityIdCounter = 1;
function nextEntityId(prefix: string): string {
  entityIdCounter += 1;
  return `${prefix}-${entityIdCounter}`;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function createSeededRng(seedInput: number): () => number {
  let state = (seedInput | 0) ^ 0x6d2b79f5;
  return () => {
    state = Math.imul(state ^ (state >>> 15), state | 1);
    state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
    return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// Node Config, Cost, Capacity & Latency Helpers
// ============================================================================

function getDefaultNodeConfig(kind: NodeKind): NodeConfig {
  switch (kind) {
    case 'sql_db':
      return {
        storageEngine: 'b-tree',
        replicationMode: 'async',
      };
    case 'shard_router':
      return {
        shardRouterMode: 'proxy-router',
      };
    case 'sharded_db':
      return {
        storageEngine: 'lsm-tree',
        shardCount: 4,
        replicationMode: 'async',
        shardMode: 'consistent-hash',
      };
    case 'cache':
      return {
        cacheStrategy: 'cache-aside',
      };
    case 'chunker':
      return {
        chunkFactor: 4,
        chunkMode: 'multipart-tus',
      };
    case 'load_balancer':
      return {
        lbMode: 'l7-application',
      };
    case 'queue':
      return {
        queueMode: 'task-queue',
      };
    case 'gateway':
      return {
        gatewayMode: 'token-bucket',
      };
    case 'app_server':
      return {
        computeMode: 'containers',
      };
    default:
      return {};
  }
}

export function getNodeHourlyCost(
  node: CityNode,
  cloudProvider: CloudProviderId
): number {
  const catalog = NODE_CATALOG[node.kind];
  if (catalog.isSource || catalog.costPerHour <= 0) return 0;

  const provider = CLOUD_PROVIDERS[cloudProvider];
  const service = provider?.services[node.kind];
  const cloudMult = service ? service.costMultiplier : 1.0;

  let shardMult = 1.0;
  if (node.kind === 'sharded_db' && node.config.shardCount && node.config.shardCount > 4) {
    shardMult = 1 + Math.min(0.6, (node.config.shardCount - 4) * 0.04);
  }

  let variantCostMult = 1.0;
  if (node.kind === 'load_balancer' && node.config.lbMode === 'l4-network') {
    variantCostMult = 0.9;
  } else if (node.kind === 'app_server' && node.config.computeMode === 'serverless') {
    variantCostMult = 0.9;
  } else if (node.kind === 'shard_router' && node.config.shardRouterMode === 'smart-client') {
    variantCostMult = 0.85;
  }

  return (
    catalog.costPerHour *
    TIER_COST_MULT[node.tier] *
    cloudMult *
    shardMult *
    variantCostMult
  );
}

export function getNodeEffectiveCapacity(node: CityNode): number {
  const catalog = NODE_CATALOG[node.kind];
  if (catalog.isSource) return catalog.baseCapacityQps;
  if (node.status === 'down') return 0;

  let cap = catalog.baseCapacityQps * TIER_CAPACITY_MULT[node.tier];

  if (node.kind === 'load_balancer' && node.config.lbMode === 'l4-network') {
    cap *= 1.55;
  } else if (node.kind === 'queue' && node.config.queueMode === 'event-log') {
    cap *= 1.3;
  } else if (node.kind === 'app_server' && node.config.computeMode === 'serverless') {
    cap *= 1.12;
  } else if (node.kind === 'chunker' && node.config.chunkMode === 'gop-video') {
    cap *= 1.2;
  } else if (node.kind === 'shard_router' && node.config.shardRouterMode === 'smart-client') {
    cap *= 1.1;
  }

  if (node.kind === 'sharded_db' && node.config.shardCount) {
    const shards = clamp(node.config.shardCount, 2, 16);
    cap *= 1 + (shards - 4) * 0.075;
  }

  if (node.kind === 'gateway' && node.config.rateLimitRps && node.config.rateLimitRps > 0) {
    cap = Math.min(cap, Math.max(node.config.rateLimitRps, catalog.baseCapacityQps * 0.5));
  }

  if (node.status === 'degraded') {
    cap *= 0.5;
  } else if (node.status === 'repairing') {
    cap *= node.health >= 40 ? 0.45 : 0.2;
  }

  return Math.max(0, cap);
}

export function getNodeEffectiveLatency(
  node: CityNode,
  cloudProvider: CloudProviderId = 'generic'
): number {
  const catalog = NODE_CATALOG[node.kind];
  if (catalog.isSource || node.kind === 'monitor') return 0;

  const provider = CLOUD_PROVIDERS[cloudProvider];
  const service = provider?.services[node.kind];
  const bonus = service ? service.latencyBonusMs : 0;

  let raw = catalog.baseLatencyMs * TIER_LATENCY_MULT[node.tier] + bonus;

  if (node.kind === 'load_balancer' && node.config.lbMode === 'l4-network') {
    raw -= 3;
  } else if (node.kind === 'queue' && node.config.queueMode === 'event-log') {
    raw += 2;
  } else if (node.kind === 'gateway' && node.config.gatewayMode === 'sliding-window') {
    raw += 2;
  } else if (node.kind === 'shard_router' && node.config.shardRouterMode === 'smart-client') {
    raw -= 2;
  }

  return Math.max(1, raw);
}

export function getNodeMaxQueue(node: CityNode): number {
  const baseMax = NODE_CATALOG[node.kind].maxQueue;
  if (node.kind === 'queue' && node.config.queueMode === 'event-log') {
    return Math.round(baseMax * 1.4);
  }
  return baseMax;
}

export interface NodePerformanceProfile {
  readCapacityQps: number;
  writeCapacityQps: number;
  readLatencyMs: number;
  writeLatencyMs: number;
  hourlyCost: number;
}

/**
 * Single source of truth for a node's effective read/write capacity, read/write
 * latency, and hourly cost given its tier, storage engine, replication mode,
 * shard mode, and cloud provider. Mirrors solveTrafficFlow's exact multipliers.
 */
export function getNodePerformanceProfile(
  node: CityNode,
  cloudProvider: CloudProviderId = 'generic'
): NodePerformanceProfile {
  const baseCap = getNodeEffectiveCapacity(node);
  const baseLat = getNodeEffectiveLatency(node, cloudProvider);
  const hourlyCost = getNodeHourlyCost(node, cloudProvider);

  let readCapacityQps = baseCap;
  let writeCapacityQps = baseCap;
  let readLatencyMs = baseLat;
  let writeLatencyMs = baseLat;

  if (node.kind === 'sql_db') {
    const engine = node.config.storageEngine ?? 'b-tree';
    if (engine === 'lsm-tree') {
      writeCapacityQps = baseCap * SQL_LSM_WRITE_CAPACITY_MULT;
      readLatencyMs = baseLat * SQL_LSM_READ_LATENCY_MULT;
      writeLatencyMs = Math.max(1, baseLat * SQL_LSM_WRITE_LATENCY_MULT);
    }
    if (node.config.replicationMode === 'sync') {
      writeLatencyMs += SQL_SYNC_WRITE_LATENCY_ADD_MS;
    }
  } else if (node.kind === 'sharded_db') {
    const engine = node.config.storageEngine ?? 'lsm-tree';
    if (engine === 'lsm-tree') {
      writeCapacityQps *= SHARD_LSM_WRITE_CAPACITY_MULT;
      readLatencyMs = baseLat * SHARD_LSM_READ_LATENCY_MULT;
      writeLatencyMs = Math.max(1, baseLat * SHARD_LSM_WRITE_LATENCY_MULT);
    }
    if (node.config.shardMode === 'key-range') {
      writeCapacityQps *= SHARD_KEY_RANGE_WRITE_CAPACITY_MULT;
      readLatencyMs = Math.max(1, readLatencyMs + SHARD_KEY_RANGE_READ_LATENCY_DELTA_MS);
    }
  } else if (node.kind === 'cache' && node.config.cacheStrategy === 'write-through') {
    writeLatencyMs = baseLat + 3;
  }

  return {
    readCapacityQps,
    writeCapacityQps,
    readLatencyMs,
    writeLatencyMs,
    hourlyCost,
  };
}

function getCacheHitRate(node: CityNode, loadRatio: number): number {
  const baseByTier: Record<1 | 2 | 3, number> = {
    1: 0.76,
    2: 0.81,
    3: 0.85,
  };
  let hit = baseByTier[node.tier];
  if (node.config.cacheStrategy === 'read-through') hit += 0.015;
  if (node.config.cacheStrategy === 'write-through') hit += 0.01;
  if (loadRatio > 1.0) {
    // Eviction pressure degrades cache hit ratio under overload
    hit -= Math.min(0.28, (loadRatio - 1.0) * 0.22);
  }
  return clamp(hit, 0.35, 0.9);
}

function getCdnHitRate(node: CityNode, loadRatio: number): number {
  const baseByTier: Record<1 | 2 | 3, number> = {
    1: 0.86,
    2: 0.89,
    3: 0.92,
  };
  let hit = baseByTier[node.tier];
  if (loadRatio > 1.0) {
    hit -= Math.min(0.2, (loadRatio - 1.0) * 0.16);
  }
  return clamp(hit, 0.5, 0.94);
}

function getChunkFactor(node: CityNode): number {
  return Math.round(clamp(node.config.chunkFactor ?? 4, 2, 6));
}

export function getEffectiveTrafficMix(
  state: Pick<SimulationState, 'activeChaos' | 'sandboxTraffic'>,
  mission: MissionDefinition
): TrafficMix {
  const base = mission.act === 'sandbox' ? state.sandboxTraffic : mission.traffic;
  const mix: TrafficMix = {
    read: Math.max(0, base.read),
    write: Math.max(0, base.write),
    static: Math.max(0, base.static),
    freight_truck: Math.max(0, base.freight_truck),
    realtime: Math.max(0, base.realtime),
    celebrity: Math.max(0, base.celebrity),
    payment: Math.max(0, base.payment),
    attack: Math.max(0, base.attack),
  };

  for (const chaos of state.activeChaos) {
    if (chaos.remainingSeconds <= 0) continue;
    switch (chaos.type) {
      case 'celebrity_spike':
        mix.celebrity *= 2.2;
        mix.read *= 2.2;
        break;
      case 'ddos_wave':
        mix.attack += 180;
        break;
      case 'freight_surge':
        mix.freight_truck += 70;
        break;
      case 'node_crash':
      case 'region_brownout':
        break;
    }
  }

  return mix;
}

function formatAvailabilityNines(availabilityPct: number): string {
  const pct = clamp(availabilityPct, 0, 100);
  if (pct >= 99.99) return '99.99%';
  if (pct >= 99.9) return '99.9%';
  if (pct >= 99.5) return '99.5%';
  if (pct >= 99.0) return '99.0%';
  return `${pct.toFixed(1)}%`;
}

// ============================================================================
// Public Creation & Blueprint Helpers
// ============================================================================

export function createCityNode(spec: BlueprintNodeSpec): CityNode {
  const defaults = getDefaultNodeConfig(spec.kind);
  return {
    id: spec.id,
    kind: spec.kind,
    gridX: spec.gridX,
    gridY: spec.gridY,
    label: spec.label,
    tier: spec.tier ?? 1,
    locked: spec.locked,
    health: 100,
    status: 'healthy',
    loadRatio: 0,
    queueDepth: 0,
    processedCount: 0,
    droppedCount: 0,
    blockedCount: 0,
    cacheHits: 0,
    cacheMisses: 0,
    chunksCreated: 0,
    repairProgress: 0,
    pulseIntensity: 0,
    config: {
      ...defaults,
      ...(spec.config ?? {}),
    },
  };
}

function buildCityEdges(
  specs: BlueprintEdgeSpec[],
  validNodeIds: Set<string>
): CityEdge[] {
  const seen = new Set<string>();
  const edges: CityEdge[] = [];
  for (const spec of specs) {
    if (!validNodeIds.has(spec.from) || !validNodeIds.has(spec.to)) continue;
    if (spec.from === spec.to) continue;
    const key = `${spec.from}__${spec.to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({
      id: `edge-${key}`,
      from: spec.from,
      to: spec.to,
      utilization: 0,
      activePackets: 0,
      severed: false,
    });
  }
  return edges;
}

function inferConsistencyPosture(
  nodes: CityNode[],
  activeFaults: number,
  availabilityPct: number
): ConsistencyPosture {
  if (activeFaults > 0 || availabilityPct < 90) {
    return 'Degraded';
  }
  const activeNodes = nodes.filter((n) => n.status !== 'down');
  const hasSql = activeNodes.some((n) => n.kind === 'sql_db');
  const hasSyncSql = activeNodes.some(
    (n) => n.kind === 'sql_db' && n.config.replicationMode === 'sync'
  );
  const hasEdgeOrEventual = activeNodes.some(
    (n) =>
      n.kind === 'cache' ||
      n.kind === 'cdn' ||
      n.kind === 'read_replica' ||
      n.kind === 'queue' ||
      n.kind === 'sharded_db'
  );
  const hasApStore = activeNodes.some(
    (n) =>
      n.kind === 'sharded_db' ||
      n.kind === 'cache' ||
      n.kind === 'object_storage' ||
      n.kind === 'cdn'
  );

  if (hasSyncSql && hasEdgeOrEventual) return 'Hybrid (ACID + Edge)';
  if (hasSql && hasEdgeOrEventual) return 'Hybrid (ACID + Edge)';
  if (hasSql) return 'CP (Strong ACID)';
  if (hasApStore) return 'AP (Eventual)';
  return 'Degraded';
}

function createFreshTelemetry(
  nodes: CityNode[],
  cloudProvider: CloudProviderId
): TelemetrySnapshot {
  const costPerHour = nodes.reduce(
    (sum, n) => sum + getNodeHourlyCost(n, cloudProvider),
    0
  );
  return {
    elapsedSec: 0,
    incomingQps: 0,
    deliveredQps: 0,
    droppedQps: 0,
    blockedAttackQps: 0,
    leakedAttackQps: 0,
    p50LatencyMs: 0,
    p99LatencyMs: 0,
    errorRatePct: 0,
    availabilityPct: 100,
    availabilityNines: '99.99%',
    cacheHitRatePct: 0,
    cdnOffloadPct: 0,
    chunkedFreightPct: 0,
    replicationLagMs: 0,
    durabilityPct: 99.0,
    throughputMbps: 0,
    costPerHour: Number(costPerHour.toFixed(2)),
    reliabilityScore: 80,
    availabilityScore: 80,
    scalabilityScore: 80,
    maintainabilityScore: 80,
    overallGrade: 'B',
    consistencyPosture: inferConsistencyPosture(nodes, 0, 100),
    spofNodes: [],
    activeFaults: 0,
    repairedCount: 0,
    totalCompleted: 0,
    totalDropped: 0,
    totalPaymentsDropped: 0,
    totalAttacksLeaked: 0,
    totalTrucksChunked: 0,
    totalTrucksJammed: 0,
    bottleneckNodeId: null,
    history: [],
  };
}

export function createInitialSimulationState(
  mission: MissionDefinition,
  cloudProvider: CloudProviderId,
  useReferenceBlueprint = false
): SimulationState {
  const nodeSpecs = useReferenceBlueprint
    ? mission.referenceBlueprint.nodes
    : mission.starterNodes;
  const edgeSpecs = useReferenceBlueprint
    ? mission.referenceBlueprint.edges
    : mission.starterEdges;

  const nodes = nodeSpecs.map(createCityNode);
  const validIds = new Set(nodes.map((n) => n.id));
  const edges = buildCityEdges(edgeSpecs, validIds);

  return {
    missionId: mission.id,
    cloudProvider,
    nodes,
    edges,
    packets: [],
    bursts: [],
    telemetry: createFreshTelemetry(nodes, cloudProvider),
    activeChaos: [],
    chaosSurvivedCount: 0,
    autoChaosElapsedSec: 0,
    running: true,
    speed: 1,
    sustainProgressSec: 0,
    missionComplete: false,
    sandboxTraffic: { ...mission.traffic },
  };
}

export function applyBlueprintToState(
  state: SimulationState,
  blueprint: { nodes: BlueprintNodeSpec[]; edges: BlueprintEdgeSpec[] }
): SimulationState {
  const nodes = blueprint.nodes.map(createCityNode);
  const validIds = new Set(nodes.map((n) => n.id));
  const edges = buildCityEdges(blueprint.edges, validIds);

  return {
    ...state,
    nodes,
    edges,
    packets: [],
    bursts: [],
    telemetry: createFreshTelemetry(nodes, state.cloudProvider),
    activeChaos: [],
    chaosSurvivedCount: 0,
    autoChaosElapsedSec: 0,
    sustainProgressSec: 0,
    missionComplete: false,
  };
}

// ============================================================================
// Chaos Injection & Manual Repair
// ============================================================================

function pushBurst(
  bursts: VisualBurst[],
  gridX: number,
  gridY: number,
  kind: VisualBurst['kind'],
  label?: string,
  maxAge = 1.05,
  colorOverride?: string
): void {
  if (bursts.length >= MAX_BURSTS) {
    bursts.shift();
  }
  bursts.push({
    id: nextEntityId('burst'),
    gridX,
    gridY,
    kind,
    color: colorOverride ?? BURST_COLORS[kind],
    age: 0,
    maxAge,
    label,
  });
}

export function triggerChaosEvent(
  state: SimulationState,
  type: ChaosEventType
): SimulationState {
  const nodes = state.nodes.map((n) => ({ ...n, config: { ...n.config } }));
  const edges = state.edges.map((e) => ({ ...e }));
  const bursts = state.bursts.map((b) => ({ ...b }));
  let activeChaos = state.activeChaos.map((c) => ({ ...c }));

  const findSourceNode = (preferred: NodeKind): CityNode | undefined =>
    nodes.find((n) => n.kind === preferred) ??
    nodes.find((n) => NODE_CATALOG[n.kind].isSource) ??
    nodes[0];

  switch (type) {
    case 'node_crash': {
      const preferredOrder: NodeKind[] = ['app_server', 'cache', 'sql_db', 'transcoder'];
      const isEligible = (n: CityNode): boolean =>
        !NODE_CATALOG[n.kind].isSource &&
        n.kind !== 'monitor' &&
        (n.status === 'healthy' || n.status === 'stressed');

      const preferredCandidates = nodes.filter(
        (n) => isEligible(n) && preferredOrder.includes(n.kind)
      );
      const fallbackCandidates = nodes.filter(isEligible);
      const degradedFallback = nodes.filter(
        (n) =>
          !NODE_CATALOG[n.kind].isSource &&
          n.kind !== 'monitor' &&
          n.status !== 'down'
      );

      const pool =
        preferredCandidates.length > 0
          ? preferredCandidates
          : fallbackCandidates.length > 0
            ? fallbackCandidates
            : degradedFallback;

      if (pool.length === 0) {
        return state;
      }

      // Deterministic rotation across crashes so repeated triggers hit varied targets
      pool.sort((a, b) => {
        const pa = preferredOrder.indexOf(a.kind);
        const pb = preferredOrder.indexOf(b.kind);
        const rankA = pa === -1 ? 99 : pa;
        const rankB = pb === -1 ? 99 : pb;
        if (rankA !== rankB) return rankA - rankB;
        return a.id.localeCompare(b.id);
      });

      const pickIdx =
        Math.abs(Math.floor(state.telemetry.elapsedSec) + state.chaosSurvivedCount + activeChaos.length) %
        pool.length;
      const victim = pool[pickIdx];

      victim.health = 0;
      victim.status = 'down';
      victim.loadRatio = 0;
      victim.repairProgress = 0;
      victim.pulseIntensity = 1;

      pushBurst(bursts, victim.gridX, victim.gridY, 'fault', 'CRASH!', 1.6);

      const victimName = victim.label ?? NODE_CATALOG[victim.kind].name;
      activeChaos.push({
        id: nextEntityId('chaos'),
        type: 'node_crash',
        title: `Server Crash: ${victimName}`,
        description: `${victimName} went offline unexpectedly. Click it to fix it, or let backup servers take over!`,
        remainingSeconds: 10,
        durationSeconds: 10,
        targetNodeId: victim.id,
      });
      break;
    }

    case 'celebrity_spike': {
      activeChaos = activeChaos.filter((c) => c.type !== 'celebrity_spike');
      activeChaos.push({
        id: nextEntityId('chaos'),
        type: 'celebrity_spike',
        title: 'Viral Traffic Spike',
        description: 'A viral post is sending 2.2x normal traffic straight to your servers and caches.',
        remainingSeconds: 12,
        durationSeconds: 12,
      });
      const src = findSourceNode('celebrity_source');
      if (src) {
        pushBurst(bursts, src.gridX, src.gridY, 'fault', '2.2x VIRAL', 1.4, '#F472B6');
      }
      break;
    }

    case 'ddos_wave': {
      activeChaos = activeChaos.filter((c) => c.type !== 'ddos_wave');
      activeChaos.push({
        id: nextEntityId('chaos'),
        type: 'ddos_wave',
        title: 'Bot Attack Wave',
        description: '+180 req/s of fake bot traffic flooding in. Block it with an API Gateway before it reaches your servers.',
        remainingSeconds: 12,
        durationSeconds: 12,
      });
      const src = findSourceNode('internet');
      if (src) {
        pushBurst(bursts, src.gridX, src.gridY, 'fault', 'ATTACK +180', 1.4, '#F43F5E');
      }
      break;
    }

    case 'freight_surge': {
      activeChaos = activeChaos.filter((c) => c.type !== 'freight_surge');
      activeChaos.push({
        id: nextEntityId('chaos'),
        type: 'freight_surge',
        title: 'Heavy Video Upload Surge',
        description: '+70 req/s of huge video uploads arriving. Split them with a File Chunker so your servers do not jam.',
        remainingSeconds: 12,
        durationSeconds: 12,
      });
      const src = findSourceNode('internet');
      if (src) {
        pushBurst(bursts, src.gridX, src.gridY, 'fault', 'UPLOADS +70', 1.4, '#F59E0B');
      }
      break;
    }

    case 'region_brownout': {
      activeChaos = activeChaos.filter((c) => c.type !== 'region_brownout');

      const nodeMap = new Map<string, CityNode>();
      for (const n of nodes) nodeMap.set(n.id, n);

      // Count outgoing edges per source so we prefer severing redundant links first
      const outDegree = new Map<string, number>();
      for (const e of edges) {
        if (!e.severed) {
          outDegree.set(e.from, (outDegree.get(e.from) ?? 0) + 1);
        }
      }

      const activeEdges = edges.filter((e) => !e.severed);
      const redundantEdges = activeEdges.filter((e) => {
        const fromNode = nodeMap.get(e.from);
        const toNode = nodeMap.get(e.to);
        return (
          fromNode !== undefined &&
          toNode !== undefined &&
          toNode.kind !== 'monitor' &&
          (outDegree.get(e.from) ?? 0) >= 2
        );
      });

      const severPool = redundantEdges.length > 0 ? redundantEdges : activeEdges;
      const maxToSever = activeEdges.length >= 4 ? 2 : activeEdges.length >= 2 ? 1 : 0;
      let severedCount = 0;

      for (let i = 0; i < severPool.length && severedCount < maxToSever; i++) {
        const edge = severPool[i];
        // Never sever the last outgoing edge of a node if redundant edges exist
        if (redundantEdges.length > 0 && (outDegree.get(edge.from) ?? 0) <= 1) {
          continue;
        }
        edge.severed = true;
        edge.utilization = 0;
        outDegree.set(edge.from, Math.max(0, (outDegree.get(edge.from) ?? 1) - 1));
        severedCount += 1;

        const targetNode = nodeMap.get(edge.to);
        if (targetNode) {
          pushBurst(
            bursts,
            targetNode.gridX,
            targetNode.gridY,
            'fault',
            'WIRE LOST',
            1.4,
            '#FACC15'
          );
        }
      }

      // Also degrade 1 healthy non-source node to 45% health
      const healthyNodes = nodes.filter(
        (n) =>
          !NODE_CATALOG[n.kind].isSource &&
          n.kind !== 'monitor' &&
          n.status !== 'down' &&
          n.health > 45
      );
      let brownoutNodeId: string | undefined;
      if (healthyNodes.length > 0) {
        const idx =
          Math.abs(Math.floor(state.telemetry.elapsedSec) + state.chaosSurvivedCount) %
          healthyNodes.length;
        const target = healthyNodes[idx];
        target.health = 45;
        target.status = 'stressed';
        target.pulseIntensity = 1;
        brownoutNodeId = target.id;
        pushBurst(bursts, target.gridX, target.gridY, 'fault', 'SLOWDOWN 45%', 1.5, '#FACC15');
      }

      activeChaos.push({
        id: nextEntityId('chaos'),
        type: 'region_brownout',
        title: 'Region Slowdown',
        description:
          severedCount > 0
            ? `${severedCount} wire${severedCount > 1 ? 's' : ''} went down and a server slowed to 45% health.`
            : 'Network slowdown hit your region — a server dropped to 45% health.',
        remainingSeconds: 12,
        durationSeconds: 12,
        targetNodeId: brownoutNodeId,
      });
      break;
    }
  }

  return {
    ...state,
    nodes,
    edges,
    bursts,
    activeChaos,
  };
}

export function repairNode(
  state: SimulationState,
  nodeId: string
): SimulationState {
  const idx = state.nodes.findIndex((n) => n.id === nodeId);
  if (idx === -1) return state;

  const target = state.nodes[idx];
  if (NODE_CATALOG[target.kind].isSource) return state;

  const nodes = state.nodes.map((n) => ({ ...n, config: { ...n.config } }));
  const bursts = state.bursts.map((b) => ({ ...b }));
  const updated = nodes[idx];

  const boostedProgress =
    updated.status === 'repairing'
      ? Math.min(1, updated.repairProgress + 0.3)
      : Math.max(updated.repairProgress, 0.25);

  let repairedIncrement = 0;

  if (boostedProgress >= 1 || (updated.status === 'healthy' && updated.health >= 95)) {
    updated.status = 'healthy';
    updated.health = 100;
    updated.repairProgress = 0;
    updated.pulseIntensity = 1;
    if (target.status !== 'healthy') {
      repairedIncrement = 1;
    }
    pushBurst(bursts, updated.gridX, updated.gridY, 'repair', 'ONLINE', 1.2);
  } else {
    updated.status = 'repairing';
    updated.repairProgress = boostedProgress;
    updated.health = Math.max(updated.health, Math.round(20 + boostedProgress * 65));
    updated.pulseIntensity = 1;
    pushBurst(bursts, updated.gridX, updated.gridY, 'repair', 'FIXING', 1.0);
  }

  return {
    ...state,
    nodes,
    bursts,
    telemetry: {
      ...state.telemetry,
      repairedCount: state.telemetry.repairedCount + repairedIncrement,
    },
  };
}

// ============================================================================
// Graph Reachability (Reverse BFS) & Unified Smart L7 Router
// ============================================================================

interface GraphContext {
  nodeMap: Map<string, CityNode>;
  outgoingEdges: Map<string, CityEdge[]>;
  /** Shortest hops from nodeId to a non-down node of NodeKind */
  hopsToKind: Map<string, Map<NodeKind, number>>;
  /** Shortest hops strictly through healthy/stressed nodes */
  healthyHopsToKind: Map<string, Map<NodeKind, number>>;
  /** Direct non-down neighbor kinds for quick pattern checks */
  directTargets: Map<string, Array<{ edge: CityEdge; target: CityNode }>>;
  hasActiveMonitor: boolean;
  healthyMonitorCount: number;
}

function computeReverseBfsHops(
  nodes: CityNode[],
  edges: CityEdge[],
  allowDegraded: boolean
): Map<string, Map<NodeKind, number>> {
  const usableIds = new Set<string>();
  const kindById = new Map<string, NodeKind>();

  for (const n of nodes) {
    kindById.set(n.id, n.kind);
    if (n.kind === 'monitor') continue;
    const ok = allowDegraded
      ? n.status !== 'down'
      : n.status === 'healthy' || n.status === 'stressed';
    if (ok || NODE_CATALOG[n.kind].isSource) {
      usableIds.add(n.id);
    }
  }

  // Reverse adjacency list
  const revAdj = new Map<string, string[]>();
  for (const e of edges) {
    if (e.severed) continue;
    if (!usableIds.has(e.from) || !usableIds.has(e.to)) continue;
    const list = revAdj.get(e.to);
    if (list) {
      list.push(e.from);
    } else {
      revAdj.set(e.to, [e.from]);
    }
  }

  const result = new Map<string, Map<NodeKind, number>>();
  for (const n of nodes) {
    result.set(n.id, new Map<NodeKind, number>());
  }

  for (const kind of ALL_NODE_KINDS) {
    if (kind === 'monitor' || kind === 'internet' || kind === 'celebrity_source') continue;

    const queue: string[] = [];
    const dist = new Map<string, number>();

    for (const n of nodes) {
      if (n.kind === kind && usableIds.has(n.id)) {
        dist.set(n.id, 0);
        queue.push(n.id);
      }
    }

    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      const currDist = dist.get(curr) ?? 0;
      result.get(curr)?.set(kind, currDist);
      if (currDist >= MAX_HOPS) continue;

      const preds = revAdj.get(curr);
      if (!preds) continue;
      for (const prev of preds) {
        if (!dist.has(prev)) {
          dist.set(prev, currDist + 1);
          queue.push(prev);
        }
      }
    }
  }

  return result;
}

function buildGraphContext(nodes: CityNode[], edges: CityEdge[]): GraphContext {
  const nodeMap = new Map<string, CityNode>();
  const outgoingEdges = new Map<string, CityEdge[]>();
  const directTargets = new Map<string, Array<{ edge: CityEdge; target: CityNode }>>();

  let healthyMonitorCount = 0;

  for (const n of nodes) {
    nodeMap.set(n.id, n);
    outgoingEdges.set(n.id, []);
    directTargets.set(n.id, []);
    if (n.kind === 'monitor' && (n.status === 'healthy' || n.status === 'stressed')) {
      healthyMonitorCount += 1;
    }
  }

  for (const e of edges) {
    const out = outgoingEdges.get(e.from);
    if (out) out.push(e);

    if (e.severed) continue;
    const target = nodeMap.get(e.to);
    if (!target) continue;
    if (target.status === 'down') continue;
    if (target.kind === 'monitor' || NODE_CATALOG[target.kind].isSource) continue;

    directTargets.get(e.from)?.push({ edge: e, target });
  }

  return {
    nodeMap,
    outgoingEdges,
    hopsToKind: computeReverseBfsHops(nodes, edges, true),
    healthyHopsToKind: computeReverseBfsHops(nodes, edges, false),
    directTargets,
    hasActiveMonitor: healthyMonitorCount > 0,
    healthyMonitorCount,
  };
}

function minHops(
  ctx: GraphContext,
  nodeId: string,
  kinds: ReadonlyArray<NodeKind>,
  healthyOnly = false
): number {
  const map = healthyOnly
    ? ctx.healthyHopsToKind.get(nodeId)
    : ctx.hopsToKind.get(nodeId);
  if (!map) return Infinity;
  let best = Infinity;
  for (const k of kinds) {
    const d = map.get(k);
    if (d !== undefined && d < best) best = d;
  }
  return best;
}

function canReachAny(
  ctx: GraphContext,
  nodeId: string,
  kinds: ReadonlyArray<NodeKind>,
  healthyOnly = false
): boolean {
  return minHops(ctx, nodeId, kinds, healthyOnly) < Infinity;
}

interface RouteFlags {
  passedGateway: boolean;
  passedSlidingWindowGateway?: boolean;
  mitigatedHotKey: boolean;
  passedWsGateway: boolean;
  fromChunker: boolean;
  gopChunked?: boolean;
  transcoded: boolean;
  /** Used to avoid pinging immediately back to predecessor */
  prevNodeId: string | null;
}

interface WeightedRoute {
  edge: CityEdge;
  target: CityNode;
  weight: number;
  /** If true, this edge represents a Cache-Aside miss taking the sibling DB edge */
  isCacheAsideMiss?: boolean;
  /** If true, this edge represents a leaf cache hit already pre-filtered by parent */
  isCacheAsideHit?: boolean;
  /** If true, this edge represents a leaf CDN hit already pre-filtered by parent */
  isCdnParallelHit?: boolean;
  /** Optional cache node id to credit cache misses on Cache-Aside pattern */
  cacheAsideCacheNodeId?: string;
}

function filterHealthyFailover(
  candidates: Array<{ edge: CityEdge; target: CityNode }>
): Array<{ edge: CityEdge; target: CityNode }> {
  const healthy = candidates.filter(
    (c) => c.target.status === 'healthy' || c.target.status === 'stressed'
  );
  return healthy.length > 0 ? healthy : candidates;
}

function weightByCapacity(
  candidates: Array<{ edge: CityEdge; target: CityNode }>,
  extraMult?: (target: CityNode) => number
): WeightedRoute[] {
  const filtered = filterHealthyFailover(candidates);
  return filtered.map((c) => {
    const cap = Math.max(20, getNodeEffectiveCapacity(c.target));
    const mult = extraMult ? extraMult(c.target) : 1;
    return {
      edge: c.edge,
      target: c.target,
      weight: cap * mult,
    };
  });
}

function isLeafForKinds(
  ctx: GraphContext,
  nodeId: string,
  downstreamKinds: ReadonlyArray<NodeKind>
): boolean {
  const children = ctx.directTargets.get(nodeId) ?? [];
  for (const ch of children) {
    if (canReachAny(ctx, ch.target.id, downstreamKinds, false)) {
      return false;
    }
  }
  return true;
}

const READ_DB_KINDS: ReadonlyArray<NodeKind> = ['read_replica', 'sharded_db', 'sql_db'];
const WRITE_DB_KINDS: ReadonlyArray<NodeKind> = ['sql_db', 'sharded_db'];
const STATIC_ORIGIN_KINDS: ReadonlyArray<NodeKind> = [
  'object_storage',
  'app_server',
  'sql_db',
  'sharded_db',
];

function selectOutgoingRoutes(
  node: CityNode,
  packetKind: PacketKind,
  ctx: GraphContext,
  flags: RouteFlags,
  nodeLoadHints?: Map<string, number>
): WeightedRoute[] {
  const rawTargets = ctx.directTargets.get(node.id) ?? [];
  if (rawTargets.length === 0) return [];

  // Avoid immediately bouncing back to previous node if another route exists
  const nonBacktrack = rawTargets.filter((c) => c.target.id !== flags.prevNodeId);
  const candidates = nonBacktrack.length > 0 ? nonBacktrack : rawTargets;

  const pickShortestTo = (
    pool: Array<{ edge: CityEdge; target: CityNode }>,
    kinds: ReadonlyArray<NodeKind>,
    healthyOnly: boolean
  ): Array<{ edge: CityEdge; target: CityNode }> => {
    let bestDist = Infinity;
    for (const c of pool) {
      const d = minHops(ctx, c.target.id, kinds, healthyOnly);
      if (d < bestDist) bestDist = d;
    }
    if (bestDist === Infinity) return [];
    return pool.filter((c) => minHops(ctx, c.target.id, kinds, healthyOnly) === bestDist);
  };

  const pickByReachability = (
    priorityGroups: ReadonlyArray<ReadonlyArray<NodeKind>>,
    pool: Array<{ edge: CityEdge; target: CityNode }> = candidates
  ): Array<{ edge: CityEdge; target: CityNode }> => {
    for (const group of priorityGroups) {
      // First prefer strictly healthy shortest paths
      const healthyMatches = pickShortestTo(pool, group, true);
      if (healthyMatches.length > 0) return healthyMatches;

      const anyMatches = pickShortestTo(pool, group, false);
      if (anyMatches.length > 0) return anyMatches;
    }
    return [];
  };

  switch (packetKind) {
    case 'attack': {
      // If gateway is directly connected or reachable cleanly without exposing unprotected compute
      const toGateway = candidates.filter(
        (c) =>
          c.target.kind === 'gateway' ||
          (c.target.kind === 'dns' && canReachAny(ctx, c.target.id, ['gateway'])) ||
          (c.target.kind === 'cdn' && canReachAny(ctx, c.target.id, ['gateway']))
      );

      // Expose direct unprotected bypass wires (e.g. internet -> app_server alongside internet -> gateway)
      const directBypass = candidates.filter(
        (c) =>
          c.target.kind === 'load_balancer' ||
          c.target.kind === 'app_server' ||
          c.target.kind === 'sql_db' ||
          c.target.kind === 'sharded_db'
      );

      if (toGateway.length > 0 && directBypass.length > 0) {
        return [
          ...weightByCapacity(toGateway),
          ...weightByCapacity(directBypass),
        ];
      }
      if (toGateway.length > 0) {
        return weightByCapacity(toGateway);
      }

      const fallback = pickByReachability([
        ['gateway'],
        ['load_balancer', 'app_server'],
        ['sql_db', 'sharded_db', 'cache', 'object_storage'],
      ]);
      return weightByCapacity(fallback.length > 0 ? fallback : candidates);
    }

    case 'static': {
      // Check parallel CDN leaf pattern: parent connects directly to leaf CDN AND to origin path
      const directCdn = candidates.filter((c) => c.target.kind === 'cdn');
      const originCandidates = candidates.filter(
        (c) =>
          c.target.kind !== 'cdn' &&
          canReachAny(ctx, c.target.id, STATIC_ORIGIN_KINDS)
      );

      if (directCdn.length > 0 && originCandidates.length > 0) {
        const leafCdns = directCdn.filter((c) =>
          isLeafForKinds(ctx, c.target.id, STATIC_ORIGIN_KINDS)
        );
        if (leafCdns.length === directCdn.length) {
          const healthyCdns = filterHealthyFailover(leafCdns);
          const avgLoad =
            healthyCdns.reduce(
              (acc, c) => acc + (nodeLoadHints?.get(c.target.id) ?? c.target.loadRatio),
              0
            ) / healthyCdns.length;
          const hitRate = getCdnHitRate(healthyCdns[0].target, avgLoad);

          const cdnRoutes = weightByCapacity(healthyCdns);
          const cdnTotalW = cdnRoutes.reduce((s, r) => s + r.weight, 0) || 1;
          const origRoutes = weightByCapacity(originCandidates);
          const origTotalW = origRoutes.reduce((s, r) => s + r.weight, 0) || 1;

          return [
            ...cdnRoutes.map((r) => ({
              ...r,
              weight: (r.weight / cdnTotalW) * hitRate,
              isCdnParallelHit: true,
            })),
            ...origRoutes.map((r) => ({
              ...r,
              weight: (r.weight / origTotalW) * (1 - hitRate),
            })),
          ];
        }
      }

      // Otherwise prefer path reaching CDN -> object_storage -> app_server -> db
      const matched = pickByReachability([
        ['cdn'],
        ['object_storage'],
        ['app_server'],
        ['sql_db', 'sharded_db', 'cache'],
      ]);
      return weightByCapacity(matched.length > 0 ? matched : candidates);
    }

    case 'freight_truck': {
      // Strongly prefer shortest paths reaching chunker WITHOUT going through app_server first
      const nonComputePool = candidates.filter(
        (c) => c.target.kind !== 'app_server' && c.target.kind !== 'sql_db'
      );
      const cleanChunkerPaths = pickByReachability([['chunker']], nonComputePool);
      if (cleanChunkerPaths.length > 0) {
        return weightByCapacity(cleanChunkerPaths);
      }

      const matched = pickByReachability([
        ['chunker'],
        ['object_storage'],
        ['transcoder', 'queue'],
        ['gateway', 'load_balancer', 'app_server'],
        ['sql_db', 'sharded_db'],
      ]);
      return weightByCapacity(matched.length > 0 ? matched : candidates);
    }

    case 'chunk': {
      if (node.kind === 'chunker') {
        // When wired to BOTH queue (DAG transcoding) and object_storage (raw vault),
        // route 80% through DAG queue and 20% straight to raw object_storage so both lanes light up!
        const directQueue = candidates.filter((c) => c.target.kind === 'queue');
        const directObj = candidates.filter((c) => c.target.kind === 'object_storage');
        if (directQueue.length > 0 && directObj.length > 0) {
          return [
            ...weightByCapacity(directQueue, () => 4.0),
            ...weightByCapacity(directObj, () => 1.0),
          ];
        }
        const matched = pickByReachability([
          ['queue'],
          ['transcoder'],
          ['object_storage'],
          ['cdn', 'sharded_db', 'sql_db', 'app_server'],
        ]);
        return weightByCapacity(matched.length > 0 ? matched : candidates);
      }
      if (node.kind === 'queue') {
        const matched = pickByReachability([
          ['transcoder'],
          ['object_storage'],
          ['cdn', 'app_server', 'sharded_db', 'sql_db'],
        ]);
        return weightByCapacity(matched.length > 0 ? matched : candidates);
      }
      if (node.kind === 'object_storage' && !flags.transcoded) {
        // S3-triggered YouTube pipeline: object_storage -> queue -> transcoder
        const toPipeline = candidates.filter(
          (c) =>
            (c.target.kind === 'queue' && canReachAny(ctx, c.target.id, ['transcoder'])) ||
            c.target.kind === 'transcoder'
        );
        return weightByCapacity(toPipeline);
      }
      if (node.kind === 'transcoder') {
        const matched = pickByReachability([
          ['object_storage'],
          ['cdn'],
          ['sharded_db', 'sql_db'],
        ]);
        return weightByCapacity(matched.length > 0 ? matched : candidates);
      }

      const matched = pickByReachability([
        ['transcoder'],
        ['object_storage'],
        ['cdn'],
        ['sharded_db', 'sql_db'],
      ]);
      return weightByCapacity(matched.length > 0 ? matched : candidates);
    }

    case 'realtime': {
      // Never route realtime traffic into media transcoders or upload chunkers
      const rtPool = candidates.filter(
        (c) => c.target.kind !== 'transcoder' && c.target.kind !== 'chunker'
      );
      const activePool = rtPool.length > 0 ? rtPool : candidates;

      if (!flags.passedWsGateway) {
        const nonAppPool = activePool.filter((c) => c.target.kind !== 'app_server');
        const cleanWs = pickByReachability([['ws_gateway']], nonAppPool);
        if (cleanWs.length > 0) {
          return weightByCapacity(cleanWs);
        }
        const anyWs = pickByReachability([['ws_gateway']], activePool);
        if (anyWs.length > 0) {
          return weightByCapacity(anyWs);
        }
      }

      // Past ws_gateway (or fallback without ws_gateway):
      // Only route to a queue if it leads to a realtime-compatible data store (NOT a video transcoder!)
      const realtimeCompatiblePool = activePool.filter((c) => {
        if (c.target.kind !== 'queue') return true;
        const qChildren = ctx.directTargets.get(c.target.id) ?? [];
        if (qChildren.length === 0) return true; // pub/sub leaf broker
        return qChildren.some(
          (qc) =>
            qc.target.kind !== 'transcoder' &&
            qc.target.kind !== 'chunker'
        );
      });

      const searchPool =
        realtimeCompatiblePool.length > 0 ? realtimeCompatiblePool : activePool;
      const matched = pickByReachability(
        [
          ['queue'],
          ['sharded_db', 'cache', 'fanout_worker'],
          ['app_server'],
          ['sql_db', 'read_replica'],
        ],
        searchPool
      );
      // Don't loop back into another ws_gateway if already passed
      const filtered = flags.passedWsGateway
        ? matched.filter((c) => c.target.kind !== 'ws_gateway')
        : matched;
      return weightByCapacity(filtered.length > 0 ? filtered : searchPool);
    }

    case 'celebrity': {
      const celebPool = candidates.filter(
        (c) => c.target.kind !== 'chunker' && c.target.kind !== 'transcoder' && c.target.kind !== 'ws_gateway'
      );
      const activePool = celebPool.length > 0 ? celebPool : candidates;

      if (!flags.mitigatedHotKey) {
        // Shortest path to fanout_worker (so LB -> fanout_worker beats LB -> app -> queue -> fanout_worker!)
        if (node.kind !== 'fanout_worker') {
          const toFanout = pickByReachability([['fanout_worker']], activePool);
          if (toFanout.length > 0) {
            return weightByCapacity(toFanout);
          }
        }

        const directCaches = activePool.filter((c) => c.target.kind === 'cache');
        const dbCandidates = activePool.filter(
          (c) =>
            c.target.kind !== 'cache' &&
            canReachAny(ctx, c.target.id, READ_DB_KINDS)
        );
        if (directCaches.length > 0 && dbCandidates.length > 0) {
          const leafCaches = directCaches.filter((c) =>
            isLeafForKinds(ctx, c.target.id, READ_DB_KINDS)
          );
          if (leafCaches.length === directCaches.length) {
            const healthyCaches = filterHealthyFailover(leafCaches);
            const avgLoad =
              healthyCaches.reduce(
                (acc, c) => acc + (nodeLoadHints?.get(c.target.id) ?? c.target.loadRatio),
                0
              ) / healthyCaches.length;
            const hitRate = Math.min(0.88, getCacheHitRate(healthyCaches[0].target, avgLoad) + 0.04);

            const cacheRoutes = weightByCapacity(healthyCaches);
            const cacheW = cacheRoutes.reduce((s, r) => s + r.weight, 0) || 1;
            const dbRoutes = weightByCapacity(dbCandidates, (t) =>
              t.kind === 'read_replica' ? 2.5 : 1.0
            );
            const dbW = dbRoutes.reduce((s, r) => s + r.weight, 0) || 1;

            return [
              ...cacheRoutes.map((r) => ({
                ...r,
                weight: (r.weight / cacheW) * hitRate,
                isCacheAsideHit: true,
              })),
              ...dbRoutes.map((r) => ({
                ...r,
                weight: (r.weight / dbW) * (1 - hitRate),
                isCacheAsideMiss: true,
                cacheAsideCacheNodeId: healthyCaches[0].target.id,
              })),
            ];
          }
        }

        if (node.kind !== 'cache') {
          const toCache = pickByReachability([['cache']], activePool);
          if (toCache.length > 0) {
            return weightByCapacity(toCache);
          }
        }
      }

      // Already mitigated or no fanout/cache available
      const matched = pickByReachability(
        [
          ['cache'],
          ['read_replica', 'sharded_db'],
          ['queue', 'app_server'],
          ['sql_db'],
        ],
        activePool
      );
      const filtered = matched.filter((c) => c.target.kind !== node.kind);
      const finalSet = filtered.length > 0 ? filtered : matched.length > 0 ? matched : activePool;
      return weightByCapacity(finalSet, (t) => (t.kind === 'read_replica' ? 2.2 : 1.0));
    }

    case 'payment': {
      // Must pass durable path: gateway -> LB/app -> sql_db (or queue -> sql_db, or sharded_db)
      if (!flags.passedGateway && node.kind !== 'app_server' && node.kind !== 'sql_db') {
        const gwPool = candidates.filter(
          (c) =>
            c.target.kind === 'gateway' ||
            (c.target.kind !== 'app_server' && c.target.kind !== 'sql_db')
        );
        const toGw = pickByReachability([['gateway']], gwPool);
        if (toGw.length > 0) {
          return weightByCapacity(toGw);
        }
      }

      if (node.kind === 'app_server') {
        // Never pick leaf cache or read_replica if primary sql_db is reachable
        const toSql = candidates.filter(
          (c) =>
            c.target.kind !== 'read_replica' &&
            c.target.kind !== 'cdn' &&
            !(c.target.kind === 'cache' && isLeafForKinds(ctx, c.target.id, ['sql_db'])) &&
            canReachAny(ctx, c.target.id, ['sql_db'])
        );
        if (toSql.length > 0) {
          // Prefer direct sql_db over detouring through cache
          const directSql = toSql.filter((c) => c.target.kind === 'sql_db');
          if (directSql.length > 0) return weightByCapacity(directSql);
          const viaQueue = toSql.filter((c) => c.target.kind === 'queue');
          if (viaQueue.length > 0) return weightByCapacity(viaQueue);
          return weightByCapacity(toSql);
        }
      }

      const durable = pickByReachability([
        ['sql_db'],
        ['sharded_db'],
        ['app_server'],
        ['load_balancer', 'gateway'],
      ]);
      // Exclude non-durable sinks unless literally nothing else exists
      const safeDurable = durable.filter(
        (c) =>
          c.target.kind !== 'read_replica' &&
          c.target.kind !== 'cdn' &&
          c.target.kind !== 'chunker' &&
          c.target.kind !== 'ws_gateway'
      );
      if (safeDurable.length > 0) {
        return weightByCapacity(safeDurable);
      }
      return weightByCapacity(durable.length > 0 ? durable : candidates);
    }

    case 'write': {
      // Never route writes to read_replica or leaf cache if durable store is reachable
      if (node.kind === 'app_server') {
        const durableRoutes = candidates.filter(
          (c) =>
            c.target.kind !== 'read_replica' &&
            c.target.kind !== 'cdn' &&
            !(c.target.kind === 'cache' && isLeafForKinds(ctx, c.target.id, WRITE_DB_KINDS)) &&
            canReachAny(ctx, c.target.id, WRITE_DB_KINDS)
        );
        if (durableRoutes.length > 0) {
          // Prefer queue / fanout_worker if they lead to durable DB, else direct sharded_db / sql_db
          const asyncToDb = durableRoutes.filter(
            (c) => c.target.kind === 'queue' || c.target.kind === 'fanout_worker'
          );
          const directDb = durableRoutes.filter(
            (c) =>
              c.target.kind === 'shard_router' ||
              c.target.kind === 'sharded_db' ||
              c.target.kind === 'sql_db'
          );
          if (asyncToDb.length > 0 && directDb.length === 0) {
            return weightByCapacity(asyncToDb);
          }
          if (asyncToDb.length > 0 && directDb.length > 0) {
            // Mix: queue buffers 65%, direct DB takes 35%
            const aW = weightByCapacity(asyncToDb, () => 1.5);
            const dW = weightByCapacity(directDb, () => 0.8);
            return [...aW, ...dW];
          }
          if (directDb.length > 0) {
            // Prefer shard_router (Vitess/Citus/ProxySQL) when present, else direct sharded_db over single sql_db
            const viaRouter = directDb.filter((c) => c.target.kind === 'shard_router');
            if (viaRouter.length > 0) {
              return weightByCapacity(viaRouter);
            }
            const directSharded = directDb.filter((c) => c.target.kind === 'sharded_db');
            if (directSharded.length > 0) {
              return weightByCapacity(directSharded);
            }
            return weightByCapacity(directDb);
          }
          return weightByCapacity(durableRoutes);
        }
      }

      const matched = pickByReachability([
        ['sharded_db', 'sql_db'],
        ['queue', 'fanout_worker'],
        ['app_server'],
        ['load_balancer', 'gateway'],
        ['object_storage'],
      ]);
      const nonReplica = matched.filter(
        (c) =>
          c.target.kind !== 'read_replica' &&
          c.target.kind !== 'cdn' &&
          c.target.kind !== 'chunker' &&
          c.target.kind !== 'ws_gateway'
      );
      if (nonReplica.length > 0) {
        return weightByCapacity(nonReplica);
      }
      // If only read_replica is wired, route to it so writes visibly drop!
      return weightByCapacity(matched.length > 0 ? matched : candidates);
    }

    case 'read':
    default: {
      // Cache-Aside side-branch check at app_server (or compute/edge node with direct cache + DB)
      if (node.kind === 'app_server' || node.kind === 'load_balancer') {
        const directCaches = candidates.filter((c) => c.target.kind === 'cache');
        const dbCandidates = candidates.filter(
          (c) =>
            c.target.kind !== 'cache' &&
            canReachAny(ctx, c.target.id, READ_DB_KINDS)
        );

        if (directCaches.length > 0 && dbCandidates.length > 0) {
          const leafCaches = directCaches.filter((c) =>
            isLeafForKinds(ctx, c.target.id, READ_DB_KINDS)
          );
          if (leafCaches.length === directCaches.length) {
            const healthyCaches = filterHealthyFailover(leafCaches);
            const avgLoad =
              healthyCaches.reduce(
                (acc, c) => acc + (nodeLoadHints?.get(c.target.id) ?? c.target.loadRatio),
                0
              ) / healthyCaches.length;
            const hitRate = getCacheHitRate(healthyCaches[0].target, avgLoad);

            const cacheRoutes = weightByCapacity(healthyCaches);
            const cacheW = cacheRoutes.reduce((s, r) => s + r.weight, 0) || 1;
            const dbRoutes = weightByCapacity(dbCandidates, (t) =>
              t.kind === 'read_replica'
                ? 3.2
                : t.kind === 'sharded_db' || t.kind === 'shard_router'
                  ? 1.8
                  : 1.0
            );
            const dbW = dbRoutes.reduce((s, r) => s + r.weight, 0) || 1;

            return [
              ...cacheRoutes.map((r) => ({
                ...r,
                weight: (r.weight / cacheW) * hitRate,
                isCacheAsideHit: true,
              })),
              ...dbRoutes.map((r) => ({
                ...r,
                weight: (r.weight / dbW) * (1 - hitRate),
                isCacheAsideMiss: true,
                cacheAsideCacheNodeId: healthyCaches[0].target.id,
              })),
            ];
          }
        }

        // Inline cache: route 100% of reads to cache first!
        if (directCaches.length > 0) {
          return weightByCapacity(directCaches);
        }

        // Direct DB routing: strongly prefer read_replica over primary sql_db
        if (dbCandidates.length > 0) {
          return weightByCapacity(dbCandidates, (t) =>
            t.kind === 'read_replica'
              ? 6.0
              : t.kind === 'sharded_db' || t.kind === 'shard_router'
                ? 2.8
                : 1.0
          );
        }
      }

      // From cache (cache miss path): prefer read_replica -> shard_router/sharded_db -> sql_db
      if (node.kind === 'cache') {
        const dbs = candidates.filter((c) =>
          canReachAny(ctx, c.target.id, READ_DB_KINDS)
        );
        if (dbs.length > 0) {
          return weightByCapacity(dbs, (t) =>
            t.kind === 'read_replica'
              ? 3.2
              : t.kind === 'sharded_db' || t.kind === 'shard_router'
                ? 1.8
                : 1.0
          );
        }
      }

      // From edge layers: follow standard edge -> compute -> data path, avoiding pure media/ws branches
      const computeOrData = candidates.filter(
        (c) =>
          c.target.kind !== 'chunker' &&
          c.target.kind !== 'transcoder' &&
          c.target.kind !== 'ws_gateway' &&
          !(c.target.kind === 'cdn' && isLeafForKinds(ctx, c.target.id, ['gateway', 'load_balancer', 'app_server', 'cache', ...READ_DB_KINDS])) &&
          canReachAny(ctx, c.target.id, ['app_server', 'cache', ...READ_DB_KINDS])
      );

      if (computeOrData.length > 0) {
        // Prefer direct next-tier hop (e.g. dns -> gateway -> lb -> app) over skipping if both exist
        const hasGateway = computeOrData.filter((c) => c.target.kind === 'gateway');
        const hasLb = computeOrData.filter((c) => c.target.kind === 'load_balancer');
        const hasApp = computeOrData.filter((c) => c.target.kind === 'app_server');

        if (node.kind === 'internet' || node.kind === 'dns') {
          const hasDns = computeOrData.filter((c) => c.target.kind === 'dns');
          if (node.kind === 'internet' && hasDns.length > 0) {
            return weightByCapacity(hasDns);
          }
          if (hasGateway.length > 0) return weightByCapacity(hasGateway);
          if (hasLb.length > 0) return weightByCapacity(hasLb);
          if (hasApp.length > 0) return weightByCapacity(hasApp);
        }
        if (node.kind === 'gateway') {
          if (hasLb.length > 0) return weightByCapacity(hasLb);
          if (hasApp.length > 0) return weightByCapacity(hasApp);
        }
        if (node.kind === 'load_balancer') {
          if (hasApp.length > 0) return weightByCapacity(hasApp);
        }

        return weightByCapacity(computeOrData, (t) =>
          t.kind === 'read_replica' ? 3.0 : 1.0
        );
      }

      const fallback = pickByReachability([
        ['cache'],
        ['read_replica', 'sharded_db', 'sql_db'],
        ['app_server'],
        ['object_storage'],
      ]);
      return weightByCapacity(fallback.length > 0 ? fallback : candidates);
    }
  }
}

// ============================================================================
// Two-Pass Analytical Flow Solver
// ============================================================================

interface FlowBundle {
  nodeId: string;
  packetKind: PacketKind;
  /** Logical request-equivalents per second */
  qps: number;
  latencyMs: number;
  tailPenaltyMs: number;
  maxPathLoad: number;
  payloadKb: number;
  passedGateway: boolean;
  passedSlidingWindowGateway: boolean;
  mitigatedHotKey: boolean;
  passedWsGateway: boolean;
  fromChunker: boolean;
  gopChunked: boolean;
  transcoded: boolean;
  isCacheAsideHit: boolean;
  isCdnParallelHit: boolean;
  prevNodeId: string | null;
  hops: number;
}

interface LatencyBucket {
  weight: number;
  latencyMs: number;
}

interface NodeFlowStats {
  offeredQps: number;
  weightedDemandQps: number;
  loadRatio: number;
  acceptRatio: number;
  effectiveLatencyMs: number;
  processedQps: number;
  droppedQps: number;
  blockedQps: number;
  cacheHitQps: number;
  cacheMissQps: number;
  chunksCreatedQps: number;
  writeLoadRatio: number;
  nextQueueDepth: number;
}

interface FlowSolveResult {
  nodeStats: Map<string, NodeFlowStats>;
  edgeQps: Map<string, number>;
  legitIncomingQps: number;
  attackIncomingQps: number;
  deliveredQps: number;
  legitDroppedQps: number;
  blockedAttackQps: number;
  leakedAttackQps: number;
  paymentsIncomingQps: number;
  paymentsDroppedQps: number;
  paymentsPassedGatewayQps: number;
  paymentsPassedSlidingGatewayQps: number;
  writesIncomingQps: number;
  writesDroppedQps: number;
  totalCacheHitQps: number;
  totalCacheMissQps: number;
  totalReadAndCelebQps: number;
  cdnEdgeServedStaticQps: number;
  staticIncomingQps: number;
  chunkedTruckQps: number;
  jammedTruckQps: number;
  freightIncomingQps: number;
  throughputMbps: number;
  p50LatencyMs: number;
  p99LatencyMs: number;
}

function hasDirectTargetKind(
  ctx: GraphContext,
  nodeId: string,
  kind: NodeKind
): boolean {
  const children = ctx.directTargets.get(nodeId);
  if (!children) return false;
  return children.some((c) => c.target.kind === kind);
}

function getCapacityWeightForPacket(
  node: CityNode,
  bundle: FlowBundle,
  ctx: GraphContext
): number {
  const { packetKind } = bundle;

  switch (node.kind) {
    case 'gateway':
      // WAF drops attacks cheaply at the edge; sliding-window adds +15% strict rate-limit efficiency
      if (packetKind === 'attack') {
        return node.config.gatewayMode === 'sliding-window' ? 0.42 / 1.15 : 0.42;
      }
      if (packetKind === 'freight_truck') return 0.9;
      return 1.0;

    case 'cdn':
      // Static edge delivery is normal weight; proxying dynamic calls is light pass-through
      if (packetKind === 'static') return 1.0;
      if (packetKind === 'chunk') return 0.5;
      return 0.18;

    case 'dns':
      return 0.85;

    case 'load_balancer':
      if (packetKind === 'attack') return 1.5;
      if (packetKind === 'freight_truck') return 1.05;
      if (packetKind === 'realtime' && node.config.lbMode === 'l4-network') return 0.8;
      return 1.0;

    case 'app_server': {
      if (packetKind === 'freight_truck') return 4.0; // Severe unchunked upload jam!
      if (packetKind === 'realtime' && !bundle.passedWsGateway) return 2.0; // HTTP polling overhead!
      if (packetKind === 'attack') return 1.5;

      // Little's Law thread-hold efficiency:
      // Edge TLS/auth offload at gateway + fast downstream cache/replica/queue/sharded_db
      // drastically shrink worker thread hold time compared to raw app -> sql_db!
      let w = bundle.passedGateway ? 0.8 : 1.0;
      const hasCache = hasDirectTargetKind(ctx, node.id, 'cache');
      const hasReplica = hasDirectTargetKind(ctx, node.id, 'read_replica');
      const hasQueue = hasDirectTargetKind(ctx, node.id, 'queue');
      const hasShard =
        hasDirectTargetKind(ctx, node.id, 'sharded_db') ||
        hasDirectTargetKind(ctx, node.id, 'shard_router');

      if (packetKind === 'read' || packetKind === 'celebrity') {
        if (hasCache) w *= 0.46;
        else if (hasReplica) w *= 0.58;
        else if (hasShard) w *= 0.72;
      } else if (packetKind === 'write') {
        if (hasQueue) w *= 0.56;
        else if (hasShard) w *= 0.65;
      } else if (packetKind === 'payment') {
        if (hasQueue) w *= 0.76;
      }
      return w;
    }

    case 'sql_db': {
      let w = 1.0;
      if (packetKind === 'freight_truck') return 4.0;
      if (packetKind === 'attack') return 1.5;
      if (packetKind === 'celebrity' && !bundle.mitigatedHotKey) return 3.0; // Hot-key skew!
      if (packetKind === 'static') return 1.6;
      if (packetKind === 'write' || packetKind === 'payment') {
        if (node.config.storageEngine === 'lsm-tree') {
          w *= 1 / SQL_LSM_WRITE_CAPACITY_MULT; // +35% write capacity for LSM-tree!
        }
        if (packetKind === 'payment' && bundle.passedGateway) {
          // Gateway idempotency deduplication & pre-validation reduces primary lock contention
          w *= bundle.passedSlidingWindowGateway ? 0.82 / 1.15 : 0.82;
        }
      }
      return w;
    }

    case 'shard_router':
      if (packetKind === 'freight_truck') return 2.5;
      if (packetKind === 'attack') return 1.4;
      return 1.0;

    case 'sharded_db': {
      let w = 1.0;
      if (packetKind === 'freight_truck') return 3.5;
      if (packetKind === 'attack') return 1.5;
      if (packetKind === 'celebrity' && !bundle.mitigatedHotKey) return 3.0; // Hot-partition skew!
      if (
        (packetKind === 'write' || packetKind === 'payment') &&
        node.config.storageEngine === 'lsm-tree'
      ) {
        w *= 1 / SHARD_LSM_WRITE_CAPACITY_MULT; // +25% write capacity for LSM-tree!
      }
      if (
        (packetKind === 'write' || packetKind === 'payment') &&
        node.config.shardMode === 'key-range'
      ) {
        // -10% write capacity due to hot-range skew risk
        w *= 1 / SHARD_KEY_RANGE_WRITE_CAPACITY_MULT;
      }
      return w;
    }

    case 'read_replica':
      if (packetKind === 'freight_truck') return 4.0;
      if (packetKind === 'celebrity' && !bundle.mitigatedHotKey) return 2.4;
      if (packetKind === 'attack') return 1.5;
      return 1.0;

    case 'cache':
      if (packetKind === 'freight_truck') return 3.5;
      if (packetKind === 'attack') return 1.4;
      return 1.0;

    case 'transcoder':
      if (packetKind === 'chunk') {
        return bundle.gopChunked ? 0.92 : 1.15;
      }
      return 1.0;

    case 'queue':
      if (packetKind === 'chunk') return 0.85;
      return 0.95;

    case 'object_storage':
      if (packetKind === 'freight_truck') return 2.4; // Unchunked monolithic blob
      if (packetKind === 'chunk') return 0.8;
      return 1.0;

    case 'ws_gateway':
      if (packetKind === 'realtime') return 1.0;
      if (packetKind === 'attack') return 1.5;
      return 1.1;

    case 'fanout_worker':
      if (packetKind === 'celebrity') return 1.0;
      return 1.0;

    case 'chunker':
      if (packetKind === 'freight_truck') return 1.0;
      return 1.0;

    default:
      return 1.0;
  }
}

function getNodeHopLatencyMs(
  node: CityNode,
  bundle: FlowBundle,
  cloudProvider: CloudProviderId,
  loadRatio: number,
  hasRegionBrownout: boolean
): { hopLatencyMs: number; extraTailPenaltyMs: number } {
  const base = getNodeEffectiveLatency(node, cloudProvider);
  let hop = base;
  let tail = 0;

  if (node.kind === 'cdn' && bundle.packetKind !== 'static' && bundle.packetKind !== 'chunk') {
    // Transparent edge proxy latency
    hop = Math.max(2, base * 0.35);
  }

  if (node.kind === 'sql_db') {
    if (node.config.storageEngine === 'lsm-tree') {
      if (bundle.packetKind === 'read' || bundle.packetKind === 'celebrity') {
        hop *= SQL_LSM_READ_LATENCY_MULT; // +15% read latency for LSM-tree SSTable lookup
      } else if (bundle.packetKind === 'write' || bundle.packetKind === 'payment') {
        hop = Math.max(1, hop * SQL_LSM_WRITE_LATENCY_MULT); // -25% write latency for append-only LSM-tree
      }
    }
    if (
      node.config.replicationMode === 'sync' &&
      (bundle.packetKind === 'write' || bundle.packetKind === 'payment')
    ) {
      hop += SQL_SYNC_WRITE_LATENCY_ADD_MS; // +12ms synchronous replication commit RTT
    }
  }

  if (node.kind === 'sharded_db') {
    if (node.config.storageEngine === 'lsm-tree') {
      if (bundle.packetKind === 'read' || bundle.packetKind === 'celebrity') {
        hop *= SHARD_LSM_READ_LATENCY_MULT; // +15% read latency for LSM-tree SSTable lookup
      } else if (bundle.packetKind === 'write' || bundle.packetKind === 'payment') {
        hop = Math.max(1, hop * SHARD_LSM_WRITE_LATENCY_MULT); // -20% write latency for append-only LSM-tree
      }
    }
    if (
      node.config.shardMode === 'key-range' &&
      (bundle.packetKind === 'read' || bundle.packetKind === 'celebrity')
    ) {
      hop = Math.max(1, hop + SHARD_KEY_RANGE_READ_LATENCY_DELTA_MS); // Fast ordered range scans (-3ms read latency)
    }
  }

  if (node.kind === 'app_server' && node.config.computeMode === 'serverless') {
    tail += 5; // +5ms cold-start tail latency
  }

  if (node.kind === 'transcoder' && bundle.packetKind === 'chunk' && bundle.gopChunked) {
    hop = Math.max(1, hop * 0.85); // Faster GOP-aligned parallel transcoding
  }

  if (node.kind === 'cache' && node.config.cacheStrategy === 'write-through') {
    hop += 3;
  }

  if (bundle.passedWsGateway && bundle.packetKind === 'realtime') {
    if (node.kind === 'queue' || node.kind === 'sharded_db') {
      hop = Math.max(3, hop * 0.65);
    }
  }

  // Architectural anti-pattern penalties
  if (
    bundle.packetKind === 'freight_truck' &&
    (node.kind === 'app_server' ||
      node.kind === 'sql_db' ||
      node.kind === 'sharded_db' ||
      node.kind === 'cache' ||
      node.kind === 'read_replica')
  ) {
    hop += 45;
    tail += 260;
  } else if (bundle.packetKind === 'freight_truck' && node.kind === 'object_storage') {
    hop += 30;
    tail += 150;
  }

  if (
    bundle.packetKind === 'celebrity' &&
    !bundle.mitigatedHotKey &&
    (node.kind === 'sql_db' || node.kind === 'sharded_db')
  ) {
    hop += 35;
    tail += 140;
  }

  if (
    bundle.packetKind === 'realtime' &&
    !bundle.passedWsGateway &&
    node.kind === 'app_server'
  ) {
    hop += 85;
    tail += 65;
  }

  // Queuing delay curve: flat when healthy (<=0.85), gentle near saturation, steep above 1.0
  if (loadRatio > 0.85) {
    const excess = Math.min(2.0, loadRatio - 0.85);
    const overOne = Math.max(0, loadRatio - 1.0);
    hop += base * excess * excess * 2.4 + overOne * 28;
    tail += excess * 42 + overOne * 115;
  }

  // Health / brownout penalties
  if (node.status === 'degraded' || node.status === 'repairing') {
    hop += 35;
    tail += 80;
  } else if (hasRegionBrownout && node.health <= 50) {
    hop += 28;
    tail += 55;
  }

  return { hopLatencyMs: hop, extraTailPenaltyMs: tail };
}

function buildSourceBundles(
  nodes: CityNode[],
  mix: TrafficMix
): FlowBundle[] {
  const internetSources = nodes.filter((n) => n.kind === 'internet');
  const celebSources = nodes.filter((n) => n.kind === 'celebrity_source');
  const allSources = nodes.filter((n) => NODE_CATALOG[n.kind].isSource);

  if (allSources.length === 0) return [];

  const bundles: FlowBundle[] = [];

  for (const key of ALL_TRAFFIC_MIX_KEYS) {
    const totalQps = mix[key];
    if (totalQps <= 0) continue;

    let emitters: CityNode[];
    if (key === 'celebrity' && celebSources.length > 0) {
      emitters = celebSources;
    } else if (internetSources.length > 0) {
      emitters = internetSources;
    } else {
      emitters = allSources;
    }

    const perEmitterQps = totalQps / emitters.length;
    const spec = PACKET_SPECS[key];

    for (const src of emitters) {
      bundles.push({
        nodeId: src.id,
        packetKind: key,
        qps: perEmitterQps,
        latencyMs: 0,
        tailPenaltyMs: 0,
        maxPathLoad: 0,
        payloadKb: spec.payloadKb,
        passedGateway: false,
        passedSlidingWindowGateway: false,
        mitigatedHotKey: false,
        passedWsGateway: false,
        fromChunker: false,
        gopChunked: false,
        transcoded: false,
        isCacheAsideHit: false,
        isCdnParallelHit: false,
        prevNodeId: null,
        hops: 0,
      });
    }
  }

  return bundles;
}

function computeWeightedPercentiles(
  buckets: LatencyBucket[]
): { p50: number; p99: number } {
  if (buckets.length === 0) return { p50: 0, p99: 0 };

  const sorted = [...buckets].sort((a, b) => a.latencyMs - b.latencyMs);
  let totalWeight = 0;
  for (const b of sorted) totalWeight += b.weight;
  if (totalWeight <= 0) return { p50: 0, p99: 0 };

  const target50 = totalWeight * 0.5;
  const target99 = totalWeight * 0.99;

  let p50 = sorted[0].latencyMs;
  let p99 = sorted[sorted.length - 1].latencyMs;
  let found50 = false;
  let found99 = false;

  let acc = 0;
  for (const b of sorted) {
    acc += b.weight;
    if (!found50 && acc >= target50) {
      p50 = b.latencyMs;
      found50 = true;
    }
    if (!found99 && acc >= target99) {
      p99 = b.latencyMs;
      found99 = true;
      break;
    }
  }

  return { p50, p99: Math.max(p50, p99) };
}

function solveTrafficFlow(
  nodes: CityNode[],
  edges: CityEdge[],
  ctx: GraphContext,
  mix: TrafficMix,
  cloudProvider: CloudProviderId,
  hasRegionBrownout: boolean,
  dt: number
): FlowSolveResult {
  const nodeStats = new Map<string, NodeFlowStats>();
  const edgeQps = new Map<string, number>();

  for (const n of nodes) {
    nodeStats.set(n.id, {
      offeredQps: 0,
      weightedDemandQps: 0,
      loadRatio: 0,
      acceptRatio: n.status === 'down' ? 0 : 1,
      effectiveLatencyMs: getNodeEffectiveLatency(n, cloudProvider),
      processedQps: 0,
      droppedQps: 0,
      blockedQps: 0,
      cacheHitQps: 0,
      cacheMissQps: 0,
      chunksCreatedQps: 0,
      writeLoadRatio: 0,
      nextQueueDepth: n.queueDepth,
    });
  }
  for (const e of edges) {
    edgeQps.set(e.id, 0);
  }

  const initialBundles = buildSourceBundles(nodes, mix);

  // --------------------------------------------------------------------------
  // PASS 1: Propagate unclipped offered demand to compute exact node loads
  // --------------------------------------------------------------------------
  const demandWriteQps = new Map<string, number>();

  const propagate = (
    pass: 'demand' | 'actual',
    loadHints?: Map<string, number>
  ): {
    deliveredQps: number;
    legitDroppedQps: number;
    blockedAttackQps: number;
    leakedAttackQps: number;
    paymentsDroppedQps: number;
    paymentsPassedGatewayQps: number;
    paymentsPassedSlidingGatewayQps: number;
    writesDroppedQps: number;
    totalCacheHitQps: number;
    totalCacheMissQps: number;
    cdnEdgeServedStaticQps: number;
    chunkedTruckQps: number;
    jammedTruckQps: number;
    throughputMbps: number;
    latencyBuckets: LatencyBucket[];
  } => {
    let deliveredQps = 0;
    let legitDroppedQps = 0;
    let blockedAttackQps = 0;
    let leakedAttackQps = 0;
    let paymentsDroppedQps = 0;
    let paymentsPassedGatewayQps = 0;
    let paymentsPassedSlidingGatewayQps = 0;
    let writesDroppedQps = 0;
    let totalCacheHitQps = 0;
    let totalCacheMissQps = 0;
    let cdnEdgeServedStaticQps = 0;
    let chunkedTruckQps = 0;
    let jammedTruckQps = 0;
    let throughputMbps = 0;
    const latencyBuckets: LatencyBucket[] = [];

    const recordComplete = (
      qps: number,
      latencyMs: number,
      tailPenaltyMs: number,
      maxPathLoad: number,
      payloadKb: number,
      packetKind: PacketKind,
      passedGateway: boolean,
      passedSlidingWindowGateway = false
    ) => {
      if (pass !== 'actual' || qps <= 0) return;
      deliveredQps += qps;
      throughputMbps += (qps * payloadKb * 8) / 1000;
      if (packetKind === 'payment' && passedGateway) {
        paymentsPassedGatewayQps += qps;
        if (passedSlidingWindowGateway) {
          paymentsPassedSlidingGatewayQps += qps;
        }
      }
      const tailMult = 1.12 + Math.max(0, maxPathLoad - 0.65) * 0.9;
      latencyBuckets.push({ weight: qps * 0.85, latencyMs });
      latencyBuckets.push({
        weight: qps * 0.15,
        latencyMs: latencyMs * tailMult + tailPenaltyMs,
      });
    };

    const recordDrop = (
      node: CityNode,
      qps: number,
      packetKind: PacketKind,
      currentLatencyMs: number,
      isMildLoadShed = false
    ) => {
      if (pass !== 'actual' || qps <= 0) return;
      const st = nodeStats.get(node.id);
      if (st) st.droppedQps += qps;

      if (packetKind === 'attack') {
        leakedAttackQps += qps;
        return;
      }
      legitDroppedQps += qps;
      if (packetKind === 'payment') paymentsDroppedQps += qps;
      if (packetKind === 'write') writesDroppedQps += qps;
      // Fast-fail 503 load-shedding under mild overload (<1.25x) fails fast;
      // hard outages, dead-ends, jams, and severe overload hit full timeout tail latency.
      const dropLat = isMildLoadShed
        ? currentLatencyMs + 95
        : Math.max(450, currentLatencyMs + 350);
      latencyBuckets.push({
        weight: qps,
        latencyMs: dropLat,
      });
    };

    const queue: FlowBundle[] = [...initialBundles];
    let head = 0;

    while (head < queue.length) {
      const b = queue[head++];
      if (b.qps <= 1e-6) continue;

      const node = ctx.nodeMap.get(b.nodeId);
      if (!node) continue;
      const st = nodeStats.get(node.id);
      if (!st) continue;

      const isSource = Boolean(NODE_CATALOG[node.kind].isSource);

      if (b.hops > MAX_HOPS) {
        recordDrop(node, b.qps, b.packetKind, b.latencyMs);
        continue;
      }

      if (!isSource) {
        const capWeight = getCapacityWeightForPacket(node, b, ctx);

        if (pass === 'demand') {
          st.offeredQps += b.qps;
          st.weightedDemandQps += b.qps * capWeight;
          if (b.packetKind === 'write' || b.packetKind === 'payment') {
            demandWriteQps.set(node.id, (demandWriteQps.get(node.id) ?? 0) + b.qps * capWeight);
          }
        }

        // Check node availability & capacity survival in pass 2
        let survivingQps = b.qps;
        if (pass === 'actual') {
          if (node.status === 'down') {
            recordDrop(node, b.qps, b.packetKind, b.latencyMs);
            continue;
          }
          const accepted = b.qps * st.acceptRatio;
          const overloadDropped = b.qps - accepted;
          if (overloadDropped > 1e-6) {
            const isMild = st.loadRatio <= 1.25 && b.packetKind !== 'freight_truck';
            recordDrop(node, overloadDropped, b.packetKind, b.latencyMs + 60, isMild);
          }
          survivingQps = accepted;
          if (survivingQps <= 1e-6) continue;
          st.processedQps += survivingQps;
        }

        const nodeLoad = loadHints?.get(node.id) ?? st.loadRatio;
        const { hopLatencyMs, extraTailPenaltyMs } = getNodeHopLatencyMs(
          node,
          b,
          cloudProvider,
          nodeLoad,
          hasRegionBrownout
        );

        const nextLat = b.latencyMs + hopLatencyMs;
        const nextTail = b.tailPenaltyMs + extraTailPenaltyMs;
        const nextMaxLoad = Math.max(b.maxPathLoad, nodeLoad);

        const nextFlags: RouteFlags & {
          passedSlidingWindowGateway: boolean;
          gopChunked: boolean;
        } = {
          passedGateway: b.passedGateway || node.kind === 'gateway',
          passedSlidingWindowGateway:
            b.passedSlidingWindowGateway ||
            (node.kind === 'gateway' && node.config.gatewayMode === 'sliding-window'),
          mitigatedHotKey:
            b.mitigatedHotKey ||
            node.kind === 'fanout_worker' ||
            node.kind === 'cache',
          passedWsGateway: b.passedWsGateway || node.kind === 'ws_gateway',
          fromChunker: b.fromChunker || node.kind === 'chunker',
          gopChunked:
            b.gopChunked ||
            (node.kind === 'chunker' && node.config.chunkMode === 'gop-video'),
          transcoded: b.transcoded || node.kind === 'transcoder',
          prevNodeId: node.id,
        };

        // --------------------------------------------------------------------
        // Node-Specific Terminal, Split, Block & Offload Mechanics
        // --------------------------------------------------------------------

        // 1. ATTACK handling
        if (b.packetKind === 'attack') {
          if (node.kind === 'gateway') {
            if (pass === 'actual') {
              st.blockedQps += survivingQps;
              blockedAttackQps += survivingQps;
            }
            continue;
          }
          // Attacks hitting compute/data leak & cause damage
          if (
            node.kind === 'load_balancer' ||
            node.kind === 'app_server' ||
            node.kind === 'sql_db' ||
            node.kind === 'sharded_db' ||
            node.kind === 'cache' ||
            node.kind === 'read_replica' ||
            node.kind === 'object_storage'
          ) {
            // Count leak once at the first unprotected internal node or terminal
            const routes = selectOutgoingRoutes(node, 'attack', ctx, nextFlags, loadHints);
            if (
              routes.length === 0 ||
              node.kind === 'sql_db' ||
              node.kind === 'sharded_db' ||
              node.kind === 'cache' ||
              node.kind === 'read_replica' ||
              node.kind === 'object_storage'
            ) {
              if (pass === 'actual') {
                leakedAttackQps += survivingQps;
                st.droppedQps += survivingQps;
              }
              continue;
            }
            // Forward attack deeper into the stack so downstream DB also feels the pain!
            const totalW = routes.reduce((s, r) => s + r.weight, 0) || 1;
            for (const r of routes) {
              const part = survivingQps * (r.weight / totalW);
              if (pass === 'actual') {
                edgeQps.set(r.edge.id, (edgeQps.get(r.edge.id) ?? 0) + part);
              }
              queue.push({
                ...b,
                ...nextFlags,
                nodeId: r.target.id,
                qps: part,
                latencyMs: nextLat,
                tailPenaltyMs: nextTail,
                maxPathLoad: nextMaxLoad,
                hops: b.hops + 1,
              });
            }
            continue;
          }
        }

        // 2. FREIGHT TRUCK handling (Split at chunker, Jam at compute/DB)
        if (b.packetKind === 'freight_truck') {
          if (node.kind === 'chunker') {
            const factor = getChunkFactor(node);
            if (pass === 'actual') {
              chunkedTruckQps += survivingQps;
              st.chunksCreatedQps += survivingQps * factor;
            }
            const chunkRoutes = selectOutgoingRoutes(
              node,
              'chunk',
              ctx,
              nextFlags,
              loadHints
            );
            if (chunkRoutes.length === 0) {
              recordDrop(node, survivingQps, 'chunk', nextLat);
              continue;
            }
            const totalW = chunkRoutes.reduce((s, r) => s + r.weight, 0) || 1;
            for (const r of chunkRoutes) {
              const part = survivingQps * (r.weight / totalW);
              if (pass === 'actual') {
                edgeQps.set(r.edge.id, (edgeQps.get(r.edge.id) ?? 0) + part * 1.4);
              }
              queue.push({
                ...b,
                ...nextFlags,
                packetKind: 'chunk',
                nodeId: r.target.id,
                qps: part,
                latencyMs: nextLat,
                tailPenaltyMs: nextTail,
                maxPathLoad: nextMaxLoad,
                hops: b.hops + 1,
              });
            }
            continue;
          }

          if (
            node.kind === 'app_server' ||
            node.kind === 'sql_db' ||
            node.kind === 'sharded_db' ||
            node.kind === 'cache' ||
            node.kind === 'read_replica'
          ) {
            if (pass === 'actual') {
              jammedTruckQps += survivingQps;
            }
            if (
              node.kind === 'sql_db' ||
              node.kind === 'sharded_db' ||
              node.kind === 'cache' ||
              node.kind === 'read_replica'
            ) {
              // Unchunked trucks hitting cache/replica jam and drop heavily
              if (node.kind === 'cache' || node.kind === 'read_replica') {
                recordDrop(node, survivingQps, 'freight_truck', nextLat);
              } else {
                // SQL/Sharded completes surviving slice with huge jam penalty
                recordComplete(
                  survivingQps,
                  nextLat,
                  nextTail,
                  nextMaxLoad,
                  b.payloadKb,
                  'freight_truck',
                  nextFlags.passedGateway
                );
              }
              continue;
            }
            // At app_server: forward downstream if possible, else jam & drop 50%
            const routes = selectOutgoingRoutes(
              node,
              'freight_truck',
              ctx,
              nextFlags,
              loadHints
            );
            if (routes.length === 0) {
              recordDrop(node, survivingQps * 0.6, 'freight_truck', nextLat);
              recordComplete(
                survivingQps * 0.4,
                nextLat,
                nextTail,
                nextMaxLoad,
                b.payloadKb,
                'freight_truck',
                nextFlags.passedGateway
              );
              continue;
            }
            const totalW = routes.reduce((s, r) => s + r.weight, 0) || 1;
            for (const r of routes) {
              const part = survivingQps * (r.weight / totalW);
              if (pass === 'actual') {
                edgeQps.set(r.edge.id, (edgeQps.get(r.edge.id) ?? 0) + part * 2.0);
              }
              queue.push({
                ...b,
                ...nextFlags,
                nodeId: r.target.id,
                qps: part,
                latencyMs: nextLat,
                tailPenaltyMs: nextTail,
                maxPathLoad: nextMaxLoad,
                hops: b.hops + 1,
              });
            }
            continue;
          }

          if (node.kind === 'object_storage') {
            if (pass === 'actual') {
              jammedTruckQps += survivingQps * 0.5;
            }
            recordComplete(
              survivingQps,
              nextLat,
              nextTail,
              nextMaxLoad,
              b.payloadKb,
              'freight_truck',
              nextFlags.passedGateway
            );
            continue;
          }
        }

        // 3. CHUNK handling (chunker -> queue -> transcoder -> object_storage)
        if (b.packetKind === 'chunk') {
          if (node.kind === 'object_storage') {
            // Support S3-triggered pipeline (object_storage -> queue -> transcoder) if not yet transcoded
            if (!b.transcoded) {
              const pipeRoutes = selectOutgoingRoutes(
                node,
                'chunk',
                ctx,
                nextFlags,
                loadHints
              );
              if (pipeRoutes.length > 0) {
                const totalW = pipeRoutes.reduce((s, r) => s + r.weight, 0) || 1;
                for (const r of pipeRoutes) {
                  const part = survivingQps * (r.weight / totalW);
                  if (pass === 'actual') {
                    edgeQps.set(r.edge.id, (edgeQps.get(r.edge.id) ?? 0) + part);
                  }
                  queue.push({
                    ...b,
                    ...nextFlags,
                    nodeId: r.target.id,
                    qps: part,
                    latencyMs: nextLat,
                    tailPenaltyMs: nextTail,
                    maxPathLoad: nextMaxLoad,
                    hops: b.hops + 1,
                  });
                }
                continue;
              }
            }

            // Durable blob completion!
            recordComplete(
              survivingQps,
              nextLat,
              nextTail,
              nextMaxLoad,
              b.payloadKb,
              'chunk',
              nextFlags.passedGateway
            );
            // Gently illuminate object_storage -> cdn edge if wired (CDN warming)
            if (pass === 'actual') {
              const cdnEdges = (ctx.directTargets.get(node.id) ?? []).filter(
                (t) => t.target.kind === 'cdn'
              );
              for (const ce of cdnEdges) {
                edgeQps.set(ce.edge.id, (edgeQps.get(ce.edge.id) ?? 0) + survivingQps * 0.6);
              }
            }
            continue;
          }

          if (node.kind === 'cdn' || node.kind === 'sharded_db' || node.kind === 'sql_db') {
            recordComplete(
              survivingQps,
              nextLat,
              nextTail,
              nextMaxLoad,
              b.payloadKb,
              'chunk',
              nextFlags.passedGateway
            );
            continue;
          }

          if (node.kind === 'transcoder') {
            const routes = selectOutgoingRoutes(node, 'chunk', ctx, nextFlags, loadHints);
            if (routes.length === 0) {
              // Complete transcoded stream even if leaf, though object_storage is preferred
              recordComplete(
                survivingQps,
                nextLat,
                nextTail,
                nextMaxLoad,
                b.payloadKb,
                'chunk',
                nextFlags.passedGateway
              );
              continue;
            }
            const totalW = routes.reduce((s, r) => s + r.weight, 0) || 1;
            for (const r of routes) {
              const part = survivingQps * (r.weight / totalW);
              if (pass === 'actual') {
                edgeQps.set(r.edge.id, (edgeQps.get(r.edge.id) ?? 0) + part);
              }
              queue.push({
                ...b,
                ...nextFlags,
                nodeId: r.target.id,
                qps: part,
                latencyMs: nextLat,
                tailPenaltyMs: nextTail,
                maxPathLoad: nextMaxLoad,
                hops: b.hops + 1,
              });
            }
            continue;
          }
        }

        // 4. STATIC handling (CDN edge hit vs origin)
        if (b.packetKind === 'static') {
          if (node.kind === 'cdn') {
            if (b.isCdnParallelHit) {
              // Parent already split hitRate to leaf CDN and (1-hitRate) to origin
              if (pass === 'actual') {
                st.cacheHitQps += survivingQps;
                cdnEdgeServedStaticQps += survivingQps;
              }
              recordComplete(
                survivingQps,
                nextLat,
                nextTail,
                nextMaxLoad,
                b.payloadKb,
                'static',
                nextFlags.passedGateway
              );
              continue;
            }

            const hitRate = getCdnHitRate(node, nodeLoad);
            const hitQps = survivingQps * hitRate;
            const missQps = survivingQps - hitQps;

            if (pass === 'actual') {
              st.cacheHitQps += hitQps;
              st.cacheMissQps += missQps;
              cdnEdgeServedStaticQps += hitQps;
            }
            recordComplete(
              hitQps,
              nextLat,
              nextTail,
              nextMaxLoad,
              b.payloadKb,
              'static',
              nextFlags.passedGateway
            );

            if (missQps > 1e-6) {
              const origRoutes = selectOutgoingRoutes(
                node,
                'static',
                ctx,
                nextFlags,
                loadHints
              );
              if (origRoutes.length === 0) {
                // Leaf CDN with no origin anywhere still serves misses slowly or drops
                recordDrop(node, missQps, 'static', nextLat + 80);
              } else {
                const totalW = origRoutes.reduce((s, r) => s + r.weight, 0) || 1;
                for (const r of origRoutes) {
                  const part = missQps * (r.weight / totalW);
                  if (pass === 'actual') {
                    edgeQps.set(r.edge.id, (edgeQps.get(r.edge.id) ?? 0) + part);
                  }
                  queue.push({
                    ...b,
                    ...nextFlags,
                    isCdnParallelHit: false,
                    nodeId: r.target.id,
                    qps: part,
                    latencyMs: nextLat,
                    tailPenaltyMs: nextTail,
                    maxPathLoad: nextMaxLoad,
                    hops: b.hops + 1,
                  });
                }
              }
            }
            continue;
          }

          if (
            node.kind === 'object_storage' ||
            node.kind === 'sql_db' ||
            node.kind === 'sharded_db'
          ) {
            recordComplete(
              survivingQps,
              nextLat,
              nextTail,
              nextMaxLoad,
              b.payloadKb,
              'static',
              nextFlags.passedGateway
            );
            continue;
          }

          if (node.kind === 'app_server') {
            const routes = selectOutgoingRoutes(node, 'static', ctx, nextFlags, loadHints);
            if (routes.length === 0) {
              recordComplete(
                survivingQps,
                nextLat + 12,
                nextTail,
                nextMaxLoad,
                b.payloadKb,
                'static',
                nextFlags.passedGateway
              );
              continue;
            }
          }
        }

        // 5. CACHE handling (Reads & Celebrity hits; Writes/Payments pass through only)
        if (node.kind === 'cache') {
          if (b.packetKind === 'read' || b.packetKind === 'celebrity') {
            if (b.isCacheAsideHit) {
              if (pass === 'actual') {
                st.cacheHitQps += survivingQps;
                totalCacheHitQps += survivingQps;
              }
              recordComplete(
                survivingQps,
                nextLat,
                nextTail,
                nextMaxLoad,
                b.payloadKb,
                b.packetKind,
                nextFlags.passedGateway
              );
              continue;
            }

            const hitRate =
              b.packetKind === 'celebrity'
                ? Math.min(0.88, getCacheHitRate(node, nodeLoad) + 0.04)
                : getCacheHitRate(node, nodeLoad);
            const hitQps = survivingQps * hitRate;
            const missQps = survivingQps - hitQps;

            if (pass === 'actual') {
              st.cacheHitQps += hitQps;
              st.cacheMissQps += missQps;
              totalCacheHitQps += hitQps;
              totalCacheMissQps += missQps;
            }
            recordComplete(
              hitQps,
              nextLat,
              nextTail,
              nextMaxLoad,
              b.payloadKb,
              b.packetKind,
              nextFlags.passedGateway
            );

            if (missQps > 1e-6) {
              const dbRoutes = selectOutgoingRoutes(
                node,
                b.packetKind,
                ctx,
                nextFlags,
                loadHints
              );
              if (dbRoutes.length === 0) {
                recordDrop(node, missQps, b.packetKind, nextLat + 60);
              } else {
                const totalW = dbRoutes.reduce((s, r) => s + r.weight, 0) || 1;
                for (const r of dbRoutes) {
                  const part = missQps * (r.weight / totalW);
                  if (pass === 'actual') {
                    edgeQps.set(r.edge.id, (edgeQps.get(r.edge.id) ?? 0) + part);
                  }
                  queue.push({
                    ...b,
                    ...nextFlags,
                    isCacheAsideHit: false,
                    nodeId: r.target.id,
                    qps: part,
                    latencyMs: nextLat,
                    tailPenaltyMs: nextTail,
                    maxPathLoad: nextMaxLoad,
                    hops: b.hops + 1,
                  });
                }
              }
            }
            continue;
          }

          if (b.packetKind === 'realtime') {
            recordComplete(
              survivingQps,
              nextLat,
              nextTail,
              nextMaxLoad,
              b.payloadKb,
              'realtime',
              nextFlags.passedGateway
            );
            continue;
          }

          // Writes & payments NEVER terminate at cache
          const passRoutes = selectOutgoingRoutes(
            node,
            b.packetKind,
            ctx,
            nextFlags,
            loadHints
          );
          if (passRoutes.length === 0) {
            recordDrop(node, survivingQps, b.packetKind, nextLat);
            continue;
          }
          const totalW = passRoutes.reduce((s, r) => s + r.weight, 0) || 1;
          for (const r of passRoutes) {
            const part = survivingQps * (r.weight / totalW);
            if (pass === 'actual') {
              edgeQps.set(r.edge.id, (edgeQps.get(r.edge.id) ?? 0) + part);
            }
            queue.push({
              ...b,
              ...nextFlags,
              nodeId: r.target.id,
              qps: part,
              latencyMs: nextLat + 4,
              tailPenaltyMs: nextTail,
              maxPathLoad: nextMaxLoad,
              hops: b.hops + 1,
            });
          }
          continue;
        }

        // 6. FAN-OUT WORKER handling (Celebrity mitigation & feed assembly)
        if (node.kind === 'fanout_worker' && b.packetKind === 'celebrity') {
          const routes = selectOutgoingRoutes(
            node,
            'celebrity',
            ctx,
            nextFlags,
            loadHints
          );
          if (routes.length === 0) {
            recordComplete(
              survivingQps,
              nextLat,
              nextTail,
              nextMaxLoad,
              b.payloadKb,
              'celebrity',
              nextFlags.passedGateway
            );
            continue;
          }
          // If wired to a downstream cache (TAO / Hot-Key Shield), push 62% into cache
          // so celebrity reads benefit from pre-materialized cache hits!
          const cacheRoutes = routes.filter((r) => r.target.kind === 'cache');
          const hasDownstreamCache = cacheRoutes.length > 0;
          const absorbed = survivingQps * (hasDownstreamCache ? 0.38 : 0.72);
          const forwarded = survivingQps - absorbed;
          recordComplete(
            absorbed,
            nextLat,
            nextTail,
            nextMaxLoad,
            b.payloadKb,
            'celebrity',
            nextFlags.passedGateway
          );
          const activeRoutes = hasDownstreamCache ? cacheRoutes : routes;
          const totalW = activeRoutes.reduce((s, r) => s + r.weight, 0) || 1;
          for (const r of activeRoutes) {
            const part = forwarded * (r.weight / totalW);
            if (pass === 'actual') {
              edgeQps.set(r.edge.id, (edgeQps.get(r.edge.id) ?? 0) + part);
            }
            queue.push({
              ...b,
              ...nextFlags,
              nodeId: r.target.id,
              qps: part,
              latencyMs: nextLat,
              tailPenaltyMs: nextTail,
              maxPathLoad: nextMaxLoad,
              hops: b.hops + 1,
            });
          }
          continue;
        }

        // 7. READ REPLICA handling (Accepts reads/celebrity; REJECTS writes/payments!)
        if (node.kind === 'read_replica') {
          if (b.packetKind === 'write' || b.packetKind === 'payment') {
            recordDrop(node, survivingQps, b.packetKind, nextLat);
            continue;
          }
          recordComplete(
            survivingQps,
            nextLat,
            nextTail,
            nextMaxLoad,
            b.payloadKb,
            b.packetKind,
            nextFlags.passedGateway
          );
          continue;
        }

        // 8. SQL_DB & SHARDED_DB handling (Primary durable terminals)
        if (node.kind === 'sql_db' || node.kind === 'sharded_db') {
          // Support `sql_db -> read_replica` read offloading when player wired replica downstream of primary
          if (
            node.kind === 'sql_db' &&
            (b.packetKind === 'read' || b.packetKind === 'celebrity')
          ) {
            const replicas = (ctx.directTargets.get(node.id) ?? []).filter(
              (c) => c.target.kind === 'read_replica'
            );
            if (replicas.length > 0) {
              const healthyReplicas = filterHealthyFailover(replicas);
              const offload = survivingQps * 0.7;
              const local = survivingQps - offload;
              recordComplete(
                local,
                nextLat,
                nextTail,
                nextMaxLoad,
                b.payloadKb,
                b.packetKind,
                nextFlags.passedGateway
              );
              const repRoutes = weightByCapacity(healthyReplicas);
              const repW = repRoutes.reduce((s, r) => s + r.weight, 0) || 1;
              for (const r of repRoutes) {
                const part = offload * (r.weight / repW);
                if (pass === 'actual') {
                  edgeQps.set(r.edge.id, (edgeQps.get(r.edge.id) ?? 0) + part);
                }
                queue.push({
                  ...b,
                  ...nextFlags,
                  nodeId: r.target.id,
                  qps: part,
                  latencyMs: nextLat,
                  tailPenaltyMs: nextTail,
                  maxPathLoad: nextMaxLoad,
                  hops: b.hops + 1,
                });
              }
              continue;
            }
          }

          // Durable completion at primary/sharded DB!
          recordComplete(
            survivingQps,
            nextLat,
            nextTail,
            nextMaxLoad,
            b.payloadKb,
            b.packetKind,
            nextFlags.passedGateway,
            nextFlags.passedSlidingWindowGateway
          );

          // Animate WAL replication (sql_db -> read_replica) and CDC/outbox (db -> queue) edges
          if (
            pass === 'actual' &&
            (b.packetKind === 'write' || b.packetKind === 'payment')
          ) {
            for (const ch of ctx.directTargets.get(node.id) ?? []) {
              if (ch.target.kind === 'read_replica' || ch.target.kind === 'queue') {
                edgeQps.set(
                  ch.edge.id,
                  (edgeQps.get(ch.edge.id) ?? 0) + survivingQps * 0.6
                );
              }
            }
          }
          continue;
        }

        // 9. WS_GATEWAY & QUEUE realtime leaf completion
        if (b.packetKind === 'realtime') {
          if (node.kind === 'ws_gateway') {
            const routes = selectOutgoingRoutes(
              node,
              'realtime',
              ctx,
              nextFlags,
              loadHints
            );
            if (routes.length === 0) {
              recordComplete(
                survivingQps,
                nextLat,
                nextTail,
                nextMaxLoad,
                b.payloadKb,
                'realtime',
                nextFlags.passedGateway
              );
              continue;
            }
          } else if (node.kind === 'queue') {
            const routes = selectOutgoingRoutes(
              node,
              'realtime',
              ctx,
              nextFlags,
              loadHints
            );
            if (routes.length === 0 && nextFlags.passedWsGateway) {
              // Pub/sub broker broadcast completion
              recordComplete(
                survivingQps,
                nextLat,
                nextTail,
                nextMaxLoad,
                b.payloadKb,
                'realtime',
                nextFlags.passedGateway
              );
              continue;
            }
          } else if (node.kind === 'fanout_worker') {
            const routes = selectOutgoingRoutes(
              node,
              'realtime',
              ctx,
              nextFlags,
              loadHints
            );
            if (routes.length === 0) {
              recordComplete(
                survivingQps,
                nextLat,
                nextTail,
                nextMaxLoad,
                b.payloadKb,
                'realtime',
                nextFlags.passedGateway
              );
              continue;
            }
          }
        }

        // 10. OBJECT_STORAGE fallback completion for write/read if wired as terminal
        if (node.kind === 'object_storage') {
          if (b.packetKind === 'payment') {
            // Payments require transactional SQL/Sharded DB, not blob storage
            recordDrop(node, survivingQps, 'payment', nextLat);
          } else {
            recordComplete(
              survivingQps,
              nextLat,
              nextTail,
              nextMaxLoad,
              b.payloadKb,
              b.packetKind,
              nextFlags.passedGateway
            );
          }
          continue;
        }

        // 11. Generic Forwarding along smart routes
        const routes = selectOutgoingRoutes(
          node,
          b.packetKind,
          ctx,
          nextFlags,
          loadHints
        );

        if (routes.length === 0) {
          // Dead end!
          recordDrop(node, survivingQps, b.packetKind, nextLat);
          continue;
        }

        const totalW = routes.reduce((s, r) => s + r.weight, 0) || 1;
        // Gently animate side-branch Transactional Outbox queues on app_server
        if (
          pass === 'actual' &&
          node.kind === 'app_server' &&
          (b.packetKind === 'payment' || b.packetKind === 'write')
        ) {
          for (const ch of ctx.directTargets.get(node.id) ?? []) {
            if (
              ch.target.kind === 'queue' &&
              isLeafForKinds(ctx, ch.target.id, WRITE_DB_KINDS)
            ) {
              edgeQps.set(
                ch.edge.id,
                (edgeQps.get(ch.edge.id) ?? 0) + survivingQps * 0.45
              );
            }
          }
        }
        // Gently animate ws_gateway -> media/event bus queue when realtime routes directly to sharded_db
        if (pass === 'actual' && node.kind === 'ws_gateway' && b.packetKind === 'realtime') {
          for (const ch of ctx.directTargets.get(node.id) ?? []) {
            if (ch.target.kind === 'queue' && !routes.some((r) => r.edge.id === ch.edge.id)) {
              edgeQps.set(
                ch.edge.id,
                (edgeQps.get(ch.edge.id) ?? 0) + survivingQps * 0.4
              );
            }
          }
        }
        for (const r of routes) {
          const part = survivingQps * (r.weight / totalW);
          if (pass === 'actual') {
            edgeQps.set(r.edge.id, (edgeQps.get(r.edge.id) ?? 0) + part);
            // Credit Cache-Aside misses on the sibling cache node!
            if (r.isCacheAsideMiss && r.cacheAsideCacheNodeId) {
              const cacheStat = nodeStats.get(r.cacheAsideCacheNodeId);
              if (cacheStat) cacheStat.cacheMissQps += part;
              totalCacheMissQps += part;
            }
          }
          queue.push({
            ...b,
            ...nextFlags,
            isCacheAsideHit: Boolean(r.isCacheAsideHit),
            isCdnParallelHit: Boolean(r.isCdnParallelHit),
            nodeId: r.target.id,
            qps: part,
            latencyMs: nextLat,
            tailPenaltyMs: nextTail,
            maxPathLoad: nextMaxLoad,
            hops: b.hops + 1,
          });
        }
      } else {
        // Source node: route directly to outgoing edges
        const sourceFlags: RouteFlags = {
          passedGateway: false,
          mitigatedHotKey: false,
          passedWsGateway: false,
          fromChunker: false,
          transcoded: false,
          prevNodeId: node.id,
        };
        const routes = selectOutgoingRoutes(
          node,
          b.packetKind,
          ctx,
          sourceFlags,
          loadHints
        );

        if (routes.length === 0) {
          recordDrop(node, b.qps, b.packetKind, 0);
          continue;
        }

        if (pass === 'actual') {
          st.processedQps += b.qps;
        }

        const totalW = routes.reduce((s, r) => s + r.weight, 0) || 1;
        for (const r of routes) {
          const part = b.qps * (r.weight / totalW);
          if (pass === 'actual') {
            edgeQps.set(r.edge.id, (edgeQps.get(r.edge.id) ?? 0) + part);
          }
          queue.push({
            ...b,
            isCacheAsideHit: Boolean(r.isCacheAsideHit),
            isCdnParallelHit: Boolean(r.isCdnParallelHit),
            prevNodeId: node.id,
            nodeId: r.target.id,
            qps: part,
            hops: b.hops + 1,
          });
        }
      }
    }

    return {
      deliveredQps,
      legitDroppedQps,
      blockedAttackQps,
      leakedAttackQps,
      paymentsDroppedQps,
      paymentsPassedGatewayQps,
      paymentsPassedSlidingGatewayQps,
      writesDroppedQps,
      totalCacheHitQps,
      totalCacheMissQps,
      cdnEdgeServedStaticQps,
      chunkedTruckQps,
      jammedTruckQps,
      throughputMbps,
      latencyBuckets,
    };
  };

  // Run Pass 1 (Demand)
  propagate('demand');

  // Compute exact loadRatio, queue buffering, and acceptRatio for every node
  const loadHints = new Map<string, number>();
  for (const n of nodes) {
    const st = nodeStats.get(n.id);
    if (!st) continue;
    const catalog = NODE_CATALOG[n.kind];

    if (catalog.isSource) {
      st.loadRatio = 0;
      st.acceptRatio = 1;
      st.nextQueueDepth = 0;
      loadHints.set(n.id, 0);
      continue;
    }

    if (n.kind === 'monitor') {
      const monitoredRatio = clamp(nodes.length / 24, 0.08, 0.65);
      st.loadRatio = n.status === 'down' ? 0 : monitoredRatio;
      st.acceptRatio = n.status === 'down' ? 0 : 1;
      st.nextQueueDepth = 0;
      loadHints.set(n.id, st.loadRatio);
      continue;
    }

    const effCap = getNodeEffectiveCapacity(n);
    if (effCap <= 0) {
      st.loadRatio = st.weightedDemandQps > 0 ? 2.0 : 0;
      st.acceptRatio = 0;
      st.nextQueueDepth = 0;
      loadHints.set(n.id, st.loadRatio);
      continue;
    }

    const rawLoad = st.weightedDemandQps / effCap;
    st.loadRatio = clamp(rawLoad, 0, 2.0);
    st.writeLoadRatio = clamp((demandWriteQps.get(n.id) ?? 0) / effCap, 0, 2.0);
    loadHints.set(n.id, st.loadRatio);

    const maxQueue = getNodeMaxQueue(n);
    if (rawLoad <= 1.0) {
      st.acceptRatio = 1.0;
      // Drain existing queue depth smoothly
      const drainRate = Math.max(15, (effCap - st.weightedDemandQps) * 0.8);
      st.nextQueueDepth = Math.max(0, n.queueDepth - drainRate * dt);
    } else if (n.kind === 'queue' && n.queueDepth < maxQueue) {
      // Message Queue absorbs temporary spikes up to maxQueue!
      const overflowQps = st.weightedDemandQps - effCap;
      const room = Math.max(0, maxQueue - n.queueDepth);
      const absorbMult = n.config.queueMode === 'event-log' ? 0.45 : 0.35;
      const absorbedQps = Math.min(overflowQps, effCap * absorbMult, room / Math.max(dt, 0.016));
      st.nextQueueDepth = Math.min(maxQueue, n.queueDepth + absorbedQps * dt);
      st.acceptRatio = clamp((effCap + absorbedQps) / st.weightedDemandQps, 0.05, 1.0);
    } else {
      const overflowQps = st.weightedDemandQps - effCap;
      st.nextQueueDepth = Math.min(maxQueue, n.queueDepth + overflowQps * dt * 0.45);
      st.acceptRatio = clamp(1 / rawLoad, 0.02, 1.0);
    }
  }

  // Run Pass 2 (Actual Flow, Latency, Drops, Edge Utilization)
  const actual = propagate('actual', loadHints);

  // Gently illuminate decorative telemetry edges pointing to monitor nodes
  for (const e of edges) {
    if (e.severed) continue;
    const toNode = ctx.nodeMap.get(e.to);
    const fromNode = ctx.nodeMap.get(e.from);
    if (
      toNode &&
      toNode.kind === 'monitor' &&
      toNode.status !== 'down' &&
      fromNode &&
      fromNode.status !== 'down'
    ) {
      edgeQps.set(e.id, Math.max(edgeQps.get(e.id) ?? 0, 25));
    }
  }

  const legitIncomingQps =
    mix.read +
    mix.write +
    mix.static +
    mix.freight_truck +
    mix.realtime +
    mix.celebrity +
    mix.payment;
  const attackIncomingQps = mix.attack;

  const { p50, p99 } = computeWeightedPercentiles(actual.latencyBuckets);

  return {
    nodeStats,
    edgeQps,
    legitIncomingQps,
    attackIncomingQps,
    deliveredQps: actual.deliveredQps,
    legitDroppedQps: actual.legitDroppedQps,
    blockedAttackQps: actual.blockedAttackQps,
    leakedAttackQps: actual.leakedAttackQps,
    paymentsIncomingQps: mix.payment,
    paymentsDroppedQps: actual.paymentsDroppedQps,
    paymentsPassedGatewayQps: actual.paymentsPassedGatewayQps,
    paymentsPassedSlidingGatewayQps: actual.paymentsPassedSlidingGatewayQps,
    writesIncomingQps: mix.write,
    writesDroppedQps: actual.writesDroppedQps,
    totalCacheHitQps: actual.totalCacheHitQps,
    totalCacheMissQps: actual.totalCacheMissQps,
    totalReadAndCelebQps: mix.read + mix.celebrity,
    cdnEdgeServedStaticQps: actual.cdnEdgeServedStaticQps,
    staticIncomingQps: mix.static,
    chunkedTruckQps: actual.chunkedTruckQps,
    jammedTruckQps: actual.jammedTruckQps,
    freightIncomingQps: mix.freight_truck,
    throughputMbps: actual.throughputMbps,
    p50LatencyMs: p50,
    p99LatencyMs: p99,
  };
}

// ============================================================================
// Health Degradation, Self-Healing Monitor & Manual Repair Progression
// ============================================================================

function stepNodeHealthAndCounters(
  nodes: CityNode[],
  flow: FlowSolveResult,
  hasHealthyMonitor: boolean,
  healthyMonitorCount: number,
  dt: number,
  bursts: VisualBurst[]
): { nodes: CityNode[]; newlyRepairedCount: number } {
  let newlyRepairedCount = 0;

  const updatedNodes = nodes.map((orig) => {
    const node: CityNode = { ...orig, config: { ...orig.config } };
    const st = flow.nodeStats.get(node.id);
    const catalog = NODE_CATALOG[node.kind];

    // Smooth visual pulse decay
    node.pulseIntensity = Math.max(0, node.pulseIntensity - dt * 2.6);

    if (st) {
      node.loadRatio = Number(st.loadRatio.toFixed(3));
      node.queueDepth = Math.round(st.nextQueueDepth);
      node.processedCount += st.processedQps * dt;
      node.droppedCount += st.droppedQps * dt;
      node.blockedCount += st.blockedQps * dt;
      node.cacheHits += st.cacheHitQps * dt;
      node.cacheMisses += st.cacheMissQps * dt;
      node.chunksCreated += st.chunksCreatedQps * dt;
    }

    if (catalog.isSource) {
      node.health = 100;
      node.status = 'healthy';
      node.repairProgress = 0;
      return node;
    }

    // 1. Currently recovering (auto-reboot after crash or monitor auto-heal)
    if (node.status === 'repairing') {
      // Monitor auto-heal: ~0.28/sec (+0.06 per extra monitor); unmonitored auto-reboot: ~0.15/sec
      const rate = hasHealthyMonitor
        ? 0.28 + Math.min(0.12, (healthyMonitorCount - 1) * 0.06)
        : 0.15;
      node.repairProgress = Math.min(1, node.repairProgress + rate * dt);
      node.health = Math.max(node.health, Math.round(node.repairProgress * 100));

      if (node.repairProgress >= 1) {
        node.status = 'healthy';
        node.health = 100;
        node.repairProgress = 0;
        node.pulseIntensity = 1;
        newlyRepairedCount += 1;
        pushBurst(bursts, node.gridX, node.gridY, 'repair', 'ONLINE', 1.25);
      }
      return node;
    }

    // 2. Currently down (e.g. from a live node_crash stress test) -> begin automatic recovery
    if (node.status === 'down' || node.health <= 0) {
      node.health = 0;
      node.loadRatio = 0;
      node.status = 'repairing';
      if (hasHealthyMonitor && node.kind !== 'monitor') {
        node.repairProgress = 0.05;
        node.pulseIntensity = 0.85;
        pushBurst(bursts, node.gridX, node.gridY, 'repair', 'AUTO-HEAL', 1.15);
      } else {
        node.repairProgress = 0.02;
        node.pulseIntensity = 0.65;
        pushBurst(bursts, node.gridX, node.gridY, 'repair', 'REBOOTING', 1.15);
      }
      return node;
    }

    // 3. Active node: overload degrades health down to a stressed floor (never bricks permanently)
    //    and recovers automatically as soon as load drops below capacity.
    const load = node.loadRatio;
    if (load > 1.15) {
      const excess = Math.min(1.5, load - 1.15);
      const heatShield = hasHealthyMonitor ? 0.58 : 1.0;
      const damagePerSec = (4.2 + excess * 10.5) * heatShield;
      node.health = Math.max(40, node.health - damagePerSec * dt);
    } else if (load <= 1.0 && node.health < 100) {
      const coolRate = hasHealthyMonitor ? 14.0 : 8.5;
      node.health = Math.min(100, node.health + coolRate * dt);
    }

    // Transition status from health & load
    if (load > 1.15) {
      node.status = 'stressed';
    } else if (node.health < 35) {
      node.status = 'degraded';
    } else {
      node.status = 'healthy';
    }

    return node;
  });

  return { nodes: updatedNodes, newlyRepairedCount };
}

// ============================================================================
// Visual Packet Physics Engine (Synchronized with Smart Router)
// ============================================================================

function pickWeightedRoute(
  routes: WeightedRoute[],
  rng: () => number
): WeightedRoute | null {
  if (routes.length === 0) return null;
  if (routes.length === 1) return routes[0];
  let total = 0;
  for (const r of routes) total += r.weight;
  if (total <= 0) return routes[0];
  let roll = rng() * total;
  for (const r of routes) {
    roll -= r.weight;
    if (roll <= 0) return r;
  }
  return routes[routes.length - 1];
}

function stepVisualPackets(
  prevPackets: TrafficPacket[],
  nodes: CityNode[],
  edges: CityEdge[],
  ctx: GraphContext,
  flow: FlowSolveResult,
  mix: TrafficMix,
  dt: number,
  rng: () => number,
  bursts: VisualBurst[]
): { packets: TrafficPacket[]; edges: CityEdge[] } {
  const edgeMap = new Map<string, CityEdge>();
  const nextEdges = edges.map((e) => {
    const qps = flow.edgeQps.get(e.id) ?? 0;
    const toNode = ctx.nodeMap.get(e.to);
    const nominalEdgeCap = toNode
      ? Math.max(80, getNodeEffectiveCapacity(toNode) * 0.9)
      : 180;
    const copy: CityEdge = {
      ...e,
      utilization: e.severed ? 0 : Number(clamp(qps / nominalEdgeCap, 0, 1).toFixed(3)),
      activePackets: 0,
    };
    edgeMap.set(copy.id, copy);
    return copy;
  });

  const loadHints = new Map<string, number>();
  for (const n of nodes) {
    loadHints.set(n.id, n.loadRatio);
  }

  const nextPackets: TrafficPacket[] = [];
  const burstBudget = new Map<string, number>();

  const tryBurst = (
    node: CityNode,
    kind: VisualBurst['kind'],
    label?: string,
    chance = 0.5,
    maxAge = 0.95
  ) => {
    const key = `${node.id}:${kind}`;
    const used = burstBudget.get(key) ?? 0;
    if (used >= 1) return;
    if (rng() > chance) return;
    burstBudget.set(key, used + 1);
    pushBurst(bursts, node.gridX, node.gridY, kind, label, maxAge);
  };

  // 1. Advance existing visual packets along their edges
  for (const pkt of prevPackets) {
    const edge = edgeMap.get(pkt.edgeId);
    const toNode = ctx.nodeMap.get(pkt.toNodeId);
    if (!edge || edge.severed || !toNode) {
      // Link severed or node deleted mid-flight -> visual drop burst
      const fromNode = ctx.nodeMap.get(pkt.fromNodeId);
      if (fromNode) {
        tryBurst(fromNode, 'drop', 'WIRE LOST', 0.35, 0.8);
      }
      continue;
    }

    // Slow visual packets slightly when approaching a congested building (rush-hour effect!)
    const destLoad = toNode.loadRatio;
    const congestionSlow =
      destLoad > 0.85 ? 1 / (1 + Math.min(1.8, destLoad - 0.85) * 0.75) : 1.0;

    const nextProgress = pkt.progress + pkt.speed * congestionSlow * dt;

    if (nextProgress < 1.0) {
      nextPackets.push({
        ...pkt,
        progress: nextProgress,
        latencyMs: pkt.latencyMs + dt * 1000 * 0.08,
      });
      continue;
    }

    // Packet arrived at `toNode`!
    toNode.pulseIntensity = Math.min(1, toNode.pulseIntensity + 0.32);

    if (toNode.status === 'down') {
      tryBurst(toNode, 'drop', 'DOWN', 0.65, 0.9);
      continue;
    }

    // Check stochastic overload drop synchronized with node's analytical acceptRatio
    const st = flow.nodeStats.get(toNode.id);
    const acceptRatio = st ? st.acceptRatio : 1;
    if (acceptRatio < 0.999 && rng() > acceptRatio) {
      const dropLabel = pkt.kind === 'freight_truck' ? 'JAM!' : 'DROP';
      tryBurst(toNode, 'drop', dropLabel, 0.55, 0.9);
      continue;
    }

    if (pkt.hops >= MAX_HOPS) {
      continue;
    }

    const flags: RouteFlags = {
      passedGateway: pkt.originKind === 'payment' ? true : toNode.kind === 'gateway',
      mitigatedHotKey:
        Boolean(pkt.cached) ||
        toNode.kind === 'fanout_worker' ||
        toNode.kind === 'cache',
      passedWsGateway: toNode.kind === 'ws_gateway',
      fromChunker: Boolean(pkt.chunked) || toNode.kind === 'chunker',
      transcoded: Boolean(pkt.completed) || toNode.kind === 'transcoder',
      prevNodeId: pkt.fromNodeId,
    };

    // --- Arrival behaviors by PacketKind & NodeKind ---

    // Attack at Gateway -> BLOCKED!
    if (pkt.kind === 'attack' && toNode.kind === 'gateway') {
      tryBurst(toNode, 'block', 'BLOCKED', 0.48, 0.85);
      continue;
    }

    // Attack at internal DB/cache -> leaked drop!
    if (
      pkt.kind === 'attack' &&
      (toNode.kind === 'sql_db' ||
        toNode.kind === 'sharded_db' ||
        toNode.kind === 'cache' ||
        toNode.kind === 'read_replica' ||
        toNode.kind === 'object_storage')
    ) {
      tryBurst(toNode, 'drop', 'LEAKED!', 0.45, 0.9);
      continue;
    }

    // Freight Truck at Chunker -> MAGIC SPLIT into 3-4 fast golden chunks!
    if (pkt.kind === 'freight_truck' && toNode.kind === 'chunker') {
      const factor = getChunkFactor(toNode);
      tryBurst(toNode, 'split', `${factor}x SPLIT`, 0.9, 1.1);
      const chunkRoutes = selectOutgoingRoutes(toNode, 'chunk', ctx, flags, loadHints);
      if (chunkRoutes.length === 0) {
        tryBurst(toNode, 'drop', 'NO STORAGE', 0.7, 0.9);
        continue;
      }
      const spawnCount = Math.min(factor, Math.max(1, HARD_PACKET_CAP - nextPackets.length));
      for (let i = 0; i < spawnCount; i++) {
        const chosen = pickWeightedRoute(chunkRoutes, rng);
        if (!chosen) break;
        const spec = PACKET_SPECS.chunk;
        nextPackets.push({
          id: nextEntityId('pkt'),
          kind: 'chunk',
          edgeId: chosen.edge.id,
          fromNodeId: toNode.id,
          toNodeId: chosen.target.id,
          // Stagger spawned chunks nicely along the conduit so they fan out visibly!
          progress: Math.min(0.28, i * 0.08),
          speed: spec.speed * (0.94 + rng() * 0.14),
          payloadKb: Math.round(pkt.payloadKb / factor),
          cargoBlocks: 1,
          latencyMs: pkt.latencyMs + 15,
          hops: pkt.hops + 1,
          chunked: true,
          originKind: 'freight_truck',
        });
      }
      continue;
    }

    // Freight Truck hitting App Server / DB unchunked -> JAM!
    if (
      pkt.kind === 'freight_truck' &&
      (toNode.kind === 'app_server' ||
        toNode.kind === 'sql_db' ||
        toNode.kind === 'sharded_db' ||
        toNode.kind === 'cache' ||
        toNode.kind === 'read_replica')
    ) {
      tryBurst(toNode, 'drop', 'JAM!', 0.7, 1.0);
      if (toNode.kind !== 'app_server') {
        continue;
      }
    }

    // CDN handling for static
    if (pkt.kind === 'static' && toNode.kind === 'cdn') {
      const hitRate = getCdnHitRate(toNode, toNode.loadRatio);
      if (pkt.cached || rng() < hitRate) {
        tryBurst(toNode, 'cache_hit', 'EDGE HIT', 0.25, 0.8);
        continue;
      }
    }

    // Cache handling for read & celebrity
    if (
      toNode.kind === 'cache' &&
      (pkt.kind === 'read' || pkt.kind === 'celebrity')
    ) {
      const hitRate = getCacheHitRate(toNode, toNode.loadRatio);
      if (pkt.cached || rng() < hitRate) {
        tryBurst(toNode, 'cache_hit', 'HIT', 0.24, 0.75);
        continue;
      }
    }

    // Fan-out worker absorption for celebrity
    if (toNode.kind === 'fanout_worker' && pkt.kind === 'celebrity') {
      if (rng() < 0.7) {
        tryBurst(toNode, 'complete', 'FAN-OUT', 0.22, 0.8);
        continue;
      }
    }

    // Read replica rejects writes/payments!
    if (toNode.kind === 'read_replica') {
      if (pkt.kind === 'write' || pkt.kind === 'payment') {
        tryBurst(toNode, 'drop', 'READ ONLY', 0.8, 0.95);
      } else {
        tryBurst(toNode, 'complete', undefined, 0.08, 0.6);
      }
      continue;
    }

    // Primary / Sharded DB terminal completion (with optional sql_db -> read_replica read offload)
    if (toNode.kind === 'sql_db' || toNode.kind === 'sharded_db') {
      if (
        toNode.kind === 'sql_db' &&
        (pkt.kind === 'read' || pkt.kind === 'celebrity')
      ) {
        const replicas = (ctx.directTargets.get(toNode.id) ?? []).filter(
          (c) => c.target.kind === 'read_replica'
        );
        if (replicas.length > 0 && rng() < 0.7) {
          const chosen = pickWeightedRoute(weightByCapacity(replicas), rng);
          if (chosen) {
            nextPackets.push({
              ...pkt,
              edgeId: chosen.edge.id,
              fromNodeId: toNode.id,
              toNodeId: chosen.target.id,
              progress: 0,
              hops: pkt.hops + 1,
            });
            continue;
          }
        }
      }
      tryBurst(toNode, 'complete', undefined, 0.08, 0.6);
      continue;
    }

    // Object Storage completion (unless chunk needs downstream transcoding)
    if (toNode.kind === 'object_storage') {
      if (pkt.kind === 'chunk' && !pkt.completed) {
        const pipeRoutes = selectOutgoingRoutes(toNode, 'chunk', ctx, flags, loadHints);
        if (pipeRoutes.length > 0) {
          const chosen = pickWeightedRoute(pipeRoutes, rng);
          if (chosen) {
            nextPackets.push({
              ...pkt,
              edgeId: chosen.edge.id,
              fromNodeId: toNode.id,
              toNodeId: chosen.target.id,
              progress: 0,
              hops: pkt.hops + 1,
            });
            continue;
          }
        }
      }
      if (pkt.kind === 'payment') {
        tryBurst(toNode, 'drop', 'UNSAFE DB', 0.75, 0.95);
      } else {
        tryBurst(toNode, 'complete', pkt.kind === 'chunk' ? 'STORED' : undefined, 0.2, 0.75);
      }
      continue;
    }

    // Chunk at CDN completes cleanly
    if (pkt.kind === 'chunk' && toNode.kind === 'cdn') {
      tryBurst(toNode, 'complete', 'STREAM', 0.25, 0.8);
      continue;
    }

    // Realtime at cache completes cleanly
    if (pkt.kind === 'realtime' && toNode.kind === 'cache') {
      tryBurst(toNode, 'complete', undefined, 0.1, 0.6);
      continue;
    }

    // Forward packet along unified smart router
    const routes = selectOutgoingRoutes(toNode, pkt.kind, ctx, flags, loadHints);
    if (routes.length === 0) {
      // Leaf completion for ws_gateway/queue realtime or transcoder
      if (
        (pkt.kind === 'realtime' &&
          (toNode.kind === 'ws_gateway' ||
            toNode.kind === 'queue' ||
            toNode.kind === 'fanout_worker')) ||
        (pkt.kind === 'chunk' && toNode.kind === 'transcoder') ||
        (pkt.kind === 'static' && toNode.kind === 'app_server') ||
        (pkt.kind === 'celebrity' && toNode.kind === 'fanout_worker')
      ) {
        tryBurst(toNode, 'complete', undefined, 0.12, 0.65);
      } else {
        tryBurst(toNode, 'drop', 'DROP', 0.5, 0.85);
      }
      continue;
    }

    const chosen = pickWeightedRoute(routes, rng);
    if (!chosen) continue;

    nextPackets.push({
      ...pkt,
      edgeId: chosen.edge.id,
      fromNodeId: toNode.id,
      toNodeId: chosen.target.id,
      progress: 0,
      hops: pkt.hops + 1,
      cached:
        Boolean(pkt.cached) ||
        Boolean(chosen.isCacheAsideHit) ||
        Boolean(chosen.isCdnParallelHit),
      completed: Boolean(pkt.completed) || toNode.kind === 'transcoder',
    });
  }

  // 2. Spawn new visual packets from traffic sources proportionally to effective traffic
  const totalQps = ALL_TRAFFIC_MIX_KEYS.reduce((s, k) => s + mix[k], 0);
  if (totalQps > 0 && nextPackets.length < MAX_LIVE_PACKETS) {
    const targetVisualRate = Math.min(62, 6 + Math.pow(totalQps, 0.56) * 0.95);
    const expectedSpawns = targetVisualRate * dt;
    const guaranteedSpawns = Math.floor(expectedSpawns);
    const extraSpawn = rng() < expectedSpawns - guaranteedSpawns ? 1 : 0;
    const totalSpawns = Math.min(
      guaranteedSpawns + extraSpawn,
      MAX_LIVE_PACKETS - nextPackets.length
    );

    if (totalSpawns > 0) {
      // Mild power curve keeps distinct low-QPS payloads (e.g. freight trucks, payments) clearly visible!
      const kindWeights: Array<{ kind: keyof TrafficMix; weight: number }> = [];
      let sumKindWeight = 0;
      for (const k of ALL_TRAFFIC_MIX_KEYS) {
        if (mix[k] <= 0) continue;
        const boost = k === 'freight_truck' || k === 'payment' ? 1.25 : 1.0;
        const w = Math.pow(mix[k], 0.74) * boost;
        kindWeights.push({ kind: k, weight: w });
        sumKindWeight += w;
      }

      const internetSources = nodes.filter((n) => n.kind === 'internet');
      const celebSources = nodes.filter((n) => n.kind === 'celebrity_source');
      const allSources = nodes.filter((n) => NODE_CATALOG[n.kind].isSource);

      for (let i = 0; i < totalSpawns; i++) {
        let roll = rng() * sumKindWeight;
        let chosenKind: keyof TrafficMix = kindWeights[0].kind;
        for (const kw of kindWeights) {
          roll -= kw.weight;
          if (roll <= 0) {
            chosenKind = kw.kind;
            break;
          }
        }

        const emitters =
          chosenKind === 'celebrity' && celebSources.length > 0
            ? celebSources
            : internetSources.length > 0
              ? internetSources
              : allSources;
        if (emitters.length === 0) break;

        const src = emitters[Math.floor(rng() * emitters.length)];
        const routes = selectOutgoingRoutes(
          src,
          chosenKind,
          ctx,
          {
            passedGateway: false,
            mitigatedHotKey: false,
            passedWsGateway: false,
            fromChunker: false,
            transcoded: false,
            prevNodeId: src.id,
          },
          loadHints
        );

        const chosen = pickWeightedRoute(routes, rng);
        if (!chosen) continue;

        src.pulseIntensity = Math.min(1, src.pulseIntensity + 0.2);
        const spec = PACKET_SPECS[chosenKind];

        nextPackets.push({
          id: nextEntityId('pkt'),
          kind: chosenKind,
          edgeId: chosen.edge.id,
          fromNodeId: src.id,
          toNodeId: chosen.target.id,
          progress: rng() * 0.06,
          speed: spec.speed * (0.92 + rng() * 0.16),
          payloadKb: spec.payloadKb,
          cargoBlocks: spec.cargoBlocks,
          latencyMs: 0,
          hops: 1,
          cached: Boolean(chosen.isCacheAsideHit) || Boolean(chosen.isCdnParallelHit),
          originKind: chosenKind,
        });
      }
    }
  }

  // 3. Recount activePackets on every edge from live visual packets
  for (const pkt of nextPackets) {
    const edge = edgeMap.get(pkt.edgeId);
    if (edge) edge.activePackets += 1;
  }

  return { packets: nextPackets, edges: nextEdges };
}

// ============================================================================
// SPOF Detection, DDIA Triangle Scoring & Telemetry Snapshot
// ============================================================================

function detectSpofNodes(
  nodes: CityNode[],
  flow: FlowSolveResult
): string[] {
  const spofs: string[] = [];
  const totalLegit = flow.legitIncomingQps;
  if (totalLegit <= 0) return spofs;

  const thresholdQps = totalLegit * 0.3;

  const nonDownByKind = (kind: NodeKind): CityNode[] =>
    nodes.filter((n) => n.kind === kind && n.status !== 'down');

  const appServers = nonDownByKind('app_server');
  const loadBalancers = nonDownByKind('load_balancer');
  const sqlDbs = nonDownByKind('sql_db');
  const hasReplicaOrShard =
    nonDownByKind('read_replica').length > 0 || nonDownByKind('sharded_db').length > 0;

  if (appServers.length === 1) {
    const sole = appServers[0];
    if ((flow.nodeStats.get(sole.id)?.offeredQps ?? 0) > thresholdQps) {
      spofs.push(sole.id);
    }
  }

  if (loadBalancers.length === 1) {
    const sole = loadBalancers[0];
    if ((flow.nodeStats.get(sole.id)?.offeredQps ?? 0) > thresholdQps) {
      spofs.push(sole.id);
    }
  }

  if (sqlDbs.length === 1 && !hasReplicaOrShard) {
    const sole = sqlDbs[0];
    if ((flow.nodeStats.get(sole.id)?.offeredQps ?? 0) > thresholdQps) {
      spofs.push(sole.id);
    }
  }

  return spofs;
}

function findBottleneckNodeId(nodes: CityNode[]): string | null {
  let worst: CityNode | null = null;
  let worstScore = 0;

  for (const n of nodes) {
    if (NODE_CATALOG[n.kind].isSource || n.kind === 'monitor') continue;
    let score = n.loadRatio;
    if (n.status === 'down') score = 5.0;
    else if (n.status === 'degraded') score = Math.max(score, 3.0);
    else if (n.status === 'repairing') score = Math.max(score, 2.2);

    if (score > worstScore && score >= 0.78) {
      worstScore = score;
      worst = n;
    }
  }

  return worst ? worst.id : null;
}

function computeTelemetrySnapshot(
  prev: TelemetrySnapshot,
  nodes: CityNode[],
  flow: FlowSolveResult,
  mission: MissionDefinition,
  cloudProvider: CloudProviderId,
  hasHealthyMonitor: boolean,
  newlyRepairedCount: number,
  dt: number,
  snapImmediate = false
): TelemetrySnapshot {
  const isFirstTick = prev.elapsedSec <= 0;
  const elapsedSec = prev.elapsedSec + dt;
  const instant = isFirstTick || snapImmediate;
  const smoothAlpha = instant ? 1 : 1 - Math.exp(-dt * 6);
  const blend = (prevVal: number, nextVal: number): number =>
    instant ? nextVal : prevVal + (nextVal - prevVal) * smoothAlpha;

  const incomingQps = flow.legitIncomingQps + flow.attackIncomingQps;
  const deliveredQps = flow.deliveredQps;
  const droppedQps = flow.legitDroppedQps + flow.leakedAttackQps * 0.5;
  const blockedAttackQps = flow.blockedAttackQps;
  const rawSmoothedLeakedAttackQps = blend(prev.leakedAttackQps, flow.leakedAttackQps);
  const leakedAttackQps =
    flow.leakedAttackQps === 0 && rawSmoothedLeakedAttackQps < 0.02
      ? 0
      : Number(rawSmoothedLeakedAttackQps.toFixed(3));

  // Live request error & availability rates
  let rawErrorRatePct = 0;
  if (flow.legitIncomingQps > 0 || flow.attackIncomingQps > 0) {
    const denom = Math.max(flow.legitIncomingQps, 0.001);
    const legitDropRatio = flow.legitDroppedQps / denom;
    const attackLeakPenalty =
      flow.leakedAttackQps > 0
        ? Math.min(
            0.45,
            (flow.leakedAttackQps / (denom + flow.leakedAttackQps)) * 0.85
          )
        : 0;
    rawErrorRatePct = clamp((legitDropRatio + attackLeakPenalty) * 100, 0, 100);
  }
  const rawAvailabilityPct = clamp(100 - rawErrorRatePct, 0, 100);

  const errorRatePct = Number(blend(prev.errorRatePct, rawErrorRatePct).toFixed(2));
  const availabilityPct = Number(
    clamp(blend(prev.availabilityPct, rawAvailabilityPct), 0, 100).toFixed(2)
  );

  const p50LatencyMs = Number(blend(prev.p50LatencyMs, flow.p50LatencyMs).toFixed(1));
  const p99LatencyMs = Number(blend(prev.p99LatencyMs, flow.p99LatencyMs).toFixed(1));

  // Specialized architecture ratios
  const rawCacheHitRatePct =
    flow.totalReadAndCelebQps > 0
      ? clamp(
          (flow.totalCacheHitQps /
            Math.max(flow.totalReadAndCelebQps, flow.totalCacheHitQps + flow.totalCacheMissQps, 0.001)) *
            100,
          0,
          100
        )
      : 0;
  const cacheHitRatePct = Number(
    blend(prev.cacheHitRatePct, rawCacheHitRatePct).toFixed(1)
  );

  const rawCdnOffloadPct =
    flow.staticIncomingQps > 0
      ? clamp((flow.cdnEdgeServedStaticQps / flow.staticIncomingQps) * 100, 0, 100)
      : 0;
  const cdnOffloadPct = Number(blend(prev.cdnOffloadPct, rawCdnOffloadPct).toFixed(1));

  const rawChunkedFreightPct =
    flow.freightIncomingQps > 0
      ? clamp((flow.chunkedTruckQps / flow.freightIncomingQps) * 100, 0, 100)
      : 0;
  const chunkedFreightPct = Number(
    blend(prev.chunkedFreightPct, rawChunkedFreightPct).toFixed(1)
  );

  // Replication lag (async sql_db + read_replica => ~25-65ms; sync => 0ms)
  const activeSqlDbs = nodes.filter((n) => n.kind === 'sql_db' && n.status !== 'down');
  const activeReplicas = nodes.filter(
    (n) => n.kind === 'read_replica' && n.status !== 'down'
  );
  let rawReplicationLagMs = 0;
  if (activeReplicas.length > 0 && activeSqlDbs.length > 0) {
    const allSync = activeSqlDbs.every((db) => db.config.replicationMode === 'sync');
    if (!allSync) {
      const maxWriteLoad = activeSqlDbs.reduce(
        (m, db) => Math.max(m, flow.nodeStats.get(db.id)?.writeLoadRatio ?? 0),
        0
      );
      rawReplicationLagMs = 25 + Math.min(40, maxWriteLoad * 35);
    }
  }
  const replicationLagMs = Number(
    blend(prev.replicationLagMs, rawReplicationLagMs).toFixed(1)
  );

  // Durability computation
  const activeDataNodes = nodes.filter(
    (n) =>
      (n.kind === 'sql_db' || n.kind === 'sharded_db' || n.kind === 'object_storage') &&
      n.status !== 'down'
  );
  const downedDataNodes = nodes.filter(
    (n) =>
      (n.kind === 'sql_db' || n.kind === 'sharded_db' || n.kind === 'object_storage') &&
      n.status === 'down'
  ).length;
  const hasSyncSql = activeSqlDbs.some((db) => db.config.replicationMode === 'sync');
  const hasDurableReplicaOrShard =
    activeReplicas.length > 0 ||
    nodes.some((n) => n.kind === 'sharded_db' && n.status !== 'down');
  const hasQueue = nodes.some((n) => n.kind === 'queue' && n.status !== 'down');
  const hasSlidingWindowGateway = nodes.some(
    (n) =>
      n.kind === 'gateway' &&
      n.status !== 'down' &&
      n.config.gatewayMode === 'sliding-window'
  );

  let rawDurability = activeDataNodes.length > 0 ? 98.2 : 55.0;
  if (hasSyncSql) rawDurability += 1.5; // Exact +1.5% durability bonus from prompt!
  if (hasDurableReplicaOrShard) rawDurability += 0.5;
  if (hasQueue) rawDurability += 0.25;
  if (hasSlidingWindowGateway) rawDurability += 0.15;
  if (flow.paymentsIncomingQps > 0 && flow.paymentsPassedGatewayQps > 0) {
    const idempRatio = clamp(
      flow.paymentsPassedGatewayQps / flow.paymentsIncomingQps,
      0,
      1
    );
    const slidingRatio = clamp(
      flow.paymentsPassedSlidingGatewayQps / flow.paymentsIncomingQps,
      0,
      1
    );
    rawDurability += idempRatio * 0.45 * (1 + 0.15 * slidingRatio);
  }

  if (flow.writesIncomingQps > 0) {
    rawDurability -= (flow.writesDroppedQps / flow.writesIncomingQps) * 20;
  }
  if (flow.paymentsIncomingQps > 0) {
    rawDurability -= (flow.paymentsDroppedQps / flow.paymentsIncomingQps) * 35;
  }
  rawDurability -= downedDataNodes * 3.0;
  rawDurability = clamp(rawDurability, 0, 99.99);

  const durabilityPct = Number(blend(prev.durabilityPct, rawDurability).toFixed(2));

  // Cost & Throughput
  const costPerHour = Number(
    nodes.reduce((sum, n) => sum + getNodeHourlyCost(n, cloudProvider), 0).toFixed(2)
  );
  const throughputMbps = Number(
    blend(prev.throughputMbps, flow.throughputMbps).toFixed(1)
  );

  // SPOFs, Faults & Bottleneck
  const spofNodes = detectSpofNodes(nodes, flow);
  const activeFaults = nodes.filter(
    (n) => n.status === 'down' || n.status === 'degraded'
  ).length;
  const bottleneckNodeId = findBottleneckNodeId(nodes);

  // DDIA Triangle Scores (0 - 100)
  const nonSourceNodes = nodes.filter(
    (n) => !NODE_CATALOG[n.kind].isSource && n.kind !== 'monitor'
  );
  const maxLoadRatio = nonSourceNodes.reduce(
    (m, n) => Math.max(m, n.loadRatio),
    0
  );

  // 1. Availability Score
  let availBase = 100;
  if (availabilityPct >= 99.5) {
    availBase = 92 + ((availabilityPct - 99.5) / 0.5) * 8;
  } else if (availabilityPct >= 95) {
    availBase = 68 + ((availabilityPct - 95) / 4.5) * 24;
  } else {
    availBase = (availabilityPct / 95) * 68;
  }
  const availabilityScore = Math.round(
    clamp(
      availBase -
        activeFaults * 12 -
        Math.min(20, spofNodes.length * 7) +
        (hasHealthyMonitor ? 5 : 0),
      0,
      100
    )
  );

  // 2. Reliability Score
  const attackLeakRatio =
    flow.attackIncomingQps > 0
      ? flow.leakedAttackQps / flow.attackIncomingQps
      : 0;
  const paymentDropRatio =
    flow.paymentsIncomingQps > 0
      ? flow.paymentsDroppedQps / flow.paymentsIncomingQps
      : 0;
  const reliabilityScore = Math.round(
    clamp(
      durabilityPct * 0.6 +
        availabilityPct * 0.35 +
        (hasHealthyMonitor ? 6 : 0) -
        attackLeakRatio * 35 -
        paymentDropRatio * 45 -
        Math.min(16, spofNodes.length * 5) -
        activeFaults * 10,
      0,
      100
    )
  );

  // 3. Scalability Score
  const headroomScore =
    maxLoadRatio <= 0.78
      ? 55
      : maxLoadRatio <= 1.0
        ? 55 - ((maxLoadRatio - 0.78) / 0.22) * 15
        : Math.max(0, 40 - (maxLoadRatio - 1.0) * 45);
  const latencyScore =
    p99LatencyMs <= 65
      ? 45
      : p99LatencyMs <= 160
        ? 45 - ((p99LatencyMs - 65) / 95) * 20
        : Math.max(0, 25 - ((p99LatencyMs - 160) / 250) * 25);
  const jamPenalty =
    flow.freightIncomingQps > 0
      ? (flow.jammedTruckQps / flow.freightIncomingQps) * 22
      : 0;
  const scalabilityScore = Math.round(
    clamp(headroomScore + latencyScore - jamPenalty, 0, 100)
  );

  // 4. Maintainability Score
  const hasGateway = nodes.some((n) => n.kind === 'gateway' && n.status !== 'down');
  const hasLb = nodes.some((n) => n.kind === 'load_balancer' && n.status !== 'down');
  const budgetPenalty =
    mission.budgetPerHour > 0 && costPerHour > mission.budgetPerHour
      ? Math.min(35, ((costPerHour - mission.budgetPerHour) / mission.budgetPerHour) * 40)
      : 0;
  const stressedCount = nodes.filter((n) => n.status === 'stressed').length;
  const maintainabilityScore = Math.round(
    clamp(
      62 +
        (hasHealthyMonitor ? 18 : 0) +
        (hasGateway ? 7 : 0) +
        (hasLb ? 7 : 0) +
        (hasQueue ? 6 : 0) -
        budgetPenalty -
        stressedCount * 6 -
        activeFaults * 14,
      0,
      100
    )
  );

  // Overall Grade
  const avgScore =
    (reliabilityScore + availabilityScore + scalabilityScore + maintainabilityScore) / 4;
  let overallGrade: TelemetrySnapshot['overallGrade'];
  if (avgScore >= 91 && availabilityPct >= 99.5 && activeFaults === 0) {
    overallGrade = 'S';
  } else if (avgScore >= 82 && availabilityPct >= 98) {
    overallGrade = 'A';
  } else if (avgScore >= 70 && availabilityPct >= 94) {
    overallGrade = 'B';
  } else if (avgScore >= 56) {
    overallGrade = 'C';
  } else if (avgScore >= 40) {
    overallGrade = 'D';
  } else {
    overallGrade = 'F';
  }

  // Rolling 1-second history (40 samples)
  let history: TelemetryPoint[] = prev.history;
  const shouldSample =
    prev.history.length === 0 ||
    Math.floor(elapsedSec) > Math.floor(prev.elapsedSec);
  if (shouldSample) {
    const point: TelemetryPoint = {
      timeSec: Math.round(elapsedSec),
      qps: Math.round(incomingQps),
      p99Ms: Math.round(p99LatencyMs),
      availability: Number(availabilityPct.toFixed(2)),
      errorRate: Number(errorRatePct.toFixed(2)),
    };
    const nextHistory = [...prev.history, point];
    history =
      nextHistory.length > MAX_HISTORY_POINTS
        ? nextHistory.slice(nextHistory.length - MAX_HISTORY_POINTS)
        : nextHistory;
  } else if (snapImmediate && prev.history.length > 0) {
    const updatedLatest: TelemetryPoint = {
      timeSec: prev.history[prev.history.length - 1].timeSec,
      qps: Math.round(incomingQps),
      p99Ms: Math.round(p99LatencyMs),
      availability: Number(availabilityPct.toFixed(2)),
      errorRate: Number(errorRatePct.toFixed(2)),
    };
    history = [...prev.history.slice(0, -1), updatedLatest];
  }

  return {
    elapsedSec,
    incomingQps: Number(incomingQps.toFixed(1)),
    deliveredQps: Number(deliveredQps.toFixed(1)),
    droppedQps: Number(droppedQps.toFixed(1)),
    blockedAttackQps: Number(blockedAttackQps.toFixed(1)),
    leakedAttackQps,
    p50LatencyMs,
    p99LatencyMs,
    errorRatePct,
    availabilityPct,
    availabilityNines: formatAvailabilityNines(availabilityPct),
    cacheHitRatePct,
    cdnOffloadPct,
    chunkedFreightPct,
    replicationLagMs,
    durabilityPct,
    throughputMbps,
    costPerHour,
    reliabilityScore,
    availabilityScore,
    scalabilityScore,
    maintainabilityScore,
    overallGrade,
    consistencyPosture: inferConsistencyPosture(nodes, activeFaults, availabilityPct),
    spofNodes,
    activeFaults,
    repairedCount: prev.repairedCount + newlyRepairedCount,
    totalCompleted: prev.totalCompleted + deliveredQps * dt,
    totalDropped: prev.totalDropped + flow.legitDroppedQps * dt,
    totalPaymentsDropped: prev.totalPaymentsDropped + flow.paymentsDroppedQps * dt,
    totalAttacksLeaked: prev.totalAttacksLeaked + flow.leakedAttackQps * dt,
    totalTrucksChunked: prev.totalTrucksChunked + flow.chunkedTruckQps * dt,
    totalTrucksJammed: prev.totalTrucksJammed + flow.jammedTruckQps * dt,
    bottleneckNodeId,
    history,
  };
}

// ============================================================================
// Main Simulation Step Function
// ============================================================================

export function stepSimulation(
  state: SimulationState,
  mission: MissionDefinition,
  dtSec: number
): SimulationState {
  if (!state.running) return state;

  const dt = Math.min(Math.max(dtSec, 0), 0.1) * state.speed;
  if (dt <= 0) return state;

  // 1. Check Mission Auto-Chaos Schedule (for Boss / Chaos missions)
  // Pause countdown and triggers while no edges are wired so blank-canvas bosses don't spam alerts.
  let workingState = state;
  const prevAutoChaosSec = state.autoChaosElapsedSec ?? 0;
  let nextAutoChaosSec = prevAutoChaosSec;
  if (
    state.edges.length > 0 &&
    mission.autoChaos &&
    mission.autoChaos.intervalSec > 0 &&
    mission.autoChaos.types.length > 0
  ) {
    const interval = mission.autoChaos.intervalSec;
    nextAutoChaosSec = prevAutoChaosSec + dt;
    const prevBucket = Math.floor(prevAutoChaosSec / interval);
    const nextBucket = Math.floor(nextAutoChaosSec / interval);
    if (nextBucket > prevBucket && nextBucket >= 1 && state.activeChaos.length === 0) {
      const chaosType =
        mission.autoChaos.types[(nextBucket - 1) % mission.autoChaos.types.length];
      workingState = triggerChaosEvent(state, chaosType);
    }
  }

  // 2. Advance & Expire Active Chaos Events
  let chaosSurvivedCount = workingState.chaosSurvivedCount;
  let restoredBrownoutEdges = false;
  const nextActiveChaos: ActiveChaosEvent[] = [];

  for (const ev of workingState.activeChaos) {
    const remaining = ev.remainingSeconds - dt;
    const elapsedEv = ev.durationSeconds - remaining;
    const targetRepaired =
      ev.type === 'node_crash' &&
      ev.targetNodeId !== undefined &&
      workingState.nodes.some(
        (n) => n.id === ev.targetNodeId && n.status === 'healthy'
      );

    // Resolve node_crash early once the crashed node has been fully repaired (after >= 2.5s visibility)
    if (remaining > 0 && !(targetRepaired && elapsedEv >= 2.5)) {
      nextActiveChaos.push({ ...ev, remainingSeconds: remaining });
    } else {
      // Chaos event ended!
      if (ev.type === 'region_brownout') {
        restoredBrownoutEdges = true;
      }
      if (workingState.telemetry.availabilityPct >= 80 || targetRepaired) {
        chaosSurvivedCount += 1;
      }
    }
  }

  const hasRegionBrownout = nextActiveChaos.some((c) => c.type === 'region_brownout');

  // Restore severed edges once all region_brownout events expire
  const workingEdges = restoredBrownoutEdges && !hasRegionBrownout
    ? workingState.edges.map((e) => (e.severed ? { ...e, severed: false } : { ...e }))
    : workingState.edges.map((e) => ({ ...e }));

  // 3. Age & prune existing VisualBursts
  const nextBursts: VisualBurst[] = [];
  for (const b of workingState.bursts) {
    const nextAge = b.age + dt;
    if (nextAge < b.maxAge) {
      nextBursts.push({ ...b, age: nextAge });
    }
  }

  // 4. Compute Effective Traffic Mix (Mission/Sandbox + Active Chaos)
  const effectiveMix = getEffectiveTrafficMix(
    { activeChaos: nextActiveChaos, sandboxTraffic: workingState.sandboxTraffic },
    mission
  );

  // 5. Build Graph Reachability & Solve Exact Analytical Flow
  const graphCtx = buildGraphContext(workingState.nodes, workingEdges);
  const flow = solveTrafficFlow(
    workingState.nodes,
    workingEdges,
    graphCtx,
    effectiveMix,
    workingState.cloudProvider,
    hasRegionBrownout,
    dt
  );

  // 6. Step Node Health, Overload Heat, Monitor Self-Healing & Manual Repair
  const { nodes: nextNodes, newlyRepairedCount } = stepNodeHealthAndCounters(
    workingState.nodes,
    flow,
    graphCtx.hasActiveMonitor,
    graphCtx.healthyMonitorCount,
    dt,
    nextBursts
  );

  // Rebuild node map pointers for visual packet stepping (so pulseIntensity writes to nextNodes)
  const nextGraphCtx = buildGraphContext(nextNodes, workingEdges);

  // 7. Step Visual Packets & Edge Active Packet Counts (Synchronized!)
  const rngSeed =
    Math.floor((workingState.telemetry.elapsedSec + dt) * 100000) ^
    (workingState.packets.length * 2654435761) ^
    (nextNodes.length * 40503);
  const rng = createSeededRng(rngSeed);

  const { packets: nextPackets, edges: nextEdges } = stepVisualPackets(
    workingState.packets,
    nextNodes,
    workingEdges,
    nextGraphCtx,
    flow,
    effectiveMix,
    dt,
    rng,
    nextBursts
  );

  // 8. Compute Full Telemetry Snapshot (DDIA Triangle, SPOFs, History)
  const nextTelemetry = computeTelemetrySnapshot(
    workingState.telemetry,
    nextNodes,
    flow,
    mission,
    workingState.cloudProvider,
    graphCtx.hasActiveMonitor,
    newlyRepairedCount,
    dt
  );

  // 9. Evaluate Mission Objectives & Rolling Sustain Progress
  let sustainProgressSec = workingState.sustainProgressSec;
  let missionComplete = workingState.missionComplete;

  if (mission.objectives.length > 0 && mission.sustainSeconds > 0) {
    const objCtx: ObjectiveContext = {
      nodes: nextNodes,
      edges: nextEdges,
      telemetry: nextTelemetry,
      chaosSurvivedCount,
    };

    const allPassed = mission.objectives.every((obj) => obj.evaluate(objCtx).passed);

    if (allPassed) {
      sustainProgressSec = Math.min(
        mission.sustainSeconds,
        sustainProgressSec + dt
      );
      if (sustainProgressSec >= mission.sustainSeconds) {
        missionComplete = true;
      }
    } else if (!missionComplete) {
      sustainProgressSec = Math.max(0, sustainProgressSec - dt * 0.75);
    }
  }

  return {
    ...workingState,
    nodes: nextNodes,
    edges: nextEdges,
    packets: nextPackets,
    bursts: nextBursts,
    telemetry: nextTelemetry,
    activeChaos: nextActiveChaos,
    chaosSurvivedCount,
    autoChaosElapsedSec: nextAutoChaosSec,
    sustainProgressSec,
    missionComplete,
  };
}

/**
 * Instantly re-solves steady-state analytical flow, node load ratios, edge utilization,
 * and live telemetry after a configuration/tier/cloud edit — without advancing time,
 * packets, or cumulative counters. Works even when the simulation is paused.
 */
export function recalculateLiveMetrics(
  state: SimulationState,
  mission: MissionDefinition
): SimulationState {
  const hasRegionBrownout = state.activeChaos.some((c) => c.type === 'region_brownout');
  const effectiveMix = getEffectiveTrafficMix(
    { activeChaos: state.activeChaos, sandboxTraffic: state.sandboxTraffic },
    mission
  );

  const graphCtx = buildGraphContext(state.nodes, state.edges);
  const flow = solveTrafficFlow(
    state.nodes,
    state.edges,
    graphCtx,
    effectiveMix,
    state.cloudProvider,
    hasRegionBrownout,
    0
  );

  const nextNodes = state.nodes.map((orig) => {
    const st = flow.nodeStats.get(orig.id);
    if (!st) return orig;
    const nextLoadRatio = Number(st.loadRatio.toFixed(3));
    let nextStatus = orig.status;
    if (orig.status === 'healthy' || orig.status === 'stressed') {
      nextStatus = nextLoadRatio >= 0.85 ? 'stressed' : 'healthy';
    }
    return {
      ...orig,
      loadRatio: nextLoadRatio,
      status: nextStatus,
    };
  });

  const nextGraphCtx = buildGraphContext(nextNodes, state.edges);
  const nextEdges = state.edges.map((e) => {
    const qps = flow.edgeQps.get(e.id) ?? 0;
    const toNode = nextGraphCtx.nodeMap.get(e.to);
    const nominalEdgeCap = toNode
      ? Math.max(80, getNodeEffectiveCapacity(toNode) * 0.9)
      : 180;
    return {
      ...e,
      utilization: e.severed ? 0 : Number(clamp(qps / nominalEdgeCap, 0, 1).toFixed(3)),
    };
  });

  const nextTelemetry = computeTelemetrySnapshot(
    state.telemetry,
    nextNodes,
    flow,
    mission,
    state.cloudProvider,
    graphCtx.hasActiveMonitor,
    0,
    0,
    true
  );

  return {
    ...state,
    nodes: nextNodes,
    edges: nextEdges,
    telemetry: nextTelemetry,
  };
}
