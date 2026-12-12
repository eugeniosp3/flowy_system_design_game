import { describe, expect, it } from 'vitest';
import {
  applyBlueprintToState,
  createCityNode,
  createInitialSimulationState,
  getEffectiveTrafficMix,
  getNodeEffectiveCapacity,
  getNodeEffectiveLatency,
  getNodeHourlyCost,
  getNodeMaxQueue,
  getNodePerformanceProfile,
  recalculateLiveMetrics,
  repairNode,
  stepSimulation,
  triggerChaosEvent,
} from './simulation';
import { ALL_MISSIONS, getMissionById } from '../data/missions';
import { NODE_CATALOG } from '../data/nodeCatalog';
import {
  checkPlacementCap,
  getMissionFleetPlan,
} from '../data/componentGuides';
import type {
  BlueprintEdgeSpec,
  BlueprintNodeSpec,
  ChaosEventType,
  CloudProviderId,
  MissionDefinition,
  ObjectiveContext,
  SimulationState,
  TrafficMix,
} from '../types/game';

const ALL_CLOUD_PROVIDERS: readonly CloudProviderId[] = [
  'generic',
  'aws',
  'gcp',
  'azure',
  'vercel-supabase',
];

const ZERO_TRAFFIC: TrafficMix = {
  read: 0,
  write: 0,
  static: 0,
  freight_truck: 0,
  realtime: 0,
  celebrity: 0,
  payment: 0,
  attack: 0,
};

function makeTestMission(params: {
  id?: string;
  traffic: Partial<TrafficMix>;
  nodes: BlueprintNodeSpec[];
  edges: BlueprintEdgeSpec[];
  sustainSeconds?: number;
  budgetPerHour?: number;
  act?: MissionDefinition['act'];
}): MissionDefinition {
  const traffic: TrafficMix = { ...ZERO_TRAFFIC, ...params.traffic };
  return {
    id: params.id ?? 'test-mission',
    code: 'T0',
    act: params.act ?? 'foundations',
    order: 99,
    tier: 'Senior',
    title: 'Physics Harness',
    subtitle: 'Isolated Simulation Test',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: params.budgetPerHour ?? 500,
    sustainSeconds: params.sustainSeconds ?? 10,
    conceptTitle: 'Test Concept',
    conceptBrief: 'Test Brief',
    ddiaReference: 'DDIA',
    interviewRule: 'Test Rule',
    sqlBoltChecklistTip: 'Test Tip',
    unlockedKinds: [],
    traffic,
    starterNodes: params.nodes,
    starterEdges: params.edges,
    referenceBlueprint: {
      nodes: params.nodes,
      edges: params.edges,
    },
    objectives: [],
    hints: ['hint'],
    staffProbes: [
      {
        question: 'q',
        staffAnswer: 'a',
        ddiaTag: 'DDIA',
      },
    ],
  };
}

function advance(
  initial: SimulationState,
  mission: MissionDefinition,
  seconds: number,
  dtSec = 0.1,
  onTick?: (state: SimulationState) => void
): SimulationState {
  let state = initial;
  const effectiveDt = Math.min(Math.max(dtSec, 0), 0.1) * state.speed;
  const steps = Math.max(1, Math.ceil(seconds / effectiveDt));
  for (let i = 0; i < steps; i += 1) {
    state = stepSimulation(state, mission, dtSec);
    onTick?.(state);
  }
  return state;
}

function assertFiniteState(state: SimulationState): void {
  const t = state.telemetry;
  const numericTelemetry: number[] = [
    t.elapsedSec,
    t.incomingQps,
    t.deliveredQps,
    t.droppedQps,
    t.blockedAttackQps,
    t.leakedAttackQps,
    t.p50LatencyMs,
    t.p99LatencyMs,
    t.errorRatePct,
    t.availabilityPct,
    t.cacheHitRatePct,
    t.cdnOffloadPct,
    t.chunkedFreightPct,
    t.replicationLagMs,
    t.durabilityPct,
    t.throughputMbps,
    t.costPerHour,
    t.reliabilityScore,
    t.availabilityScore,
    t.scalabilityScore,
    t.maintainabilityScore,
    t.activeFaults,
    t.repairedCount,
    t.totalCompleted,
    t.totalDropped,
    t.totalPaymentsDropped,
    t.totalAttacksLeaked,
    t.totalTrucksChunked,
    t.totalTrucksJammed,
  ];
  for (const val of numericTelemetry) {
    expect(Number.isFinite(val)).toBe(true);
  }
  for (const node of state.nodes) {
    expect(Number.isFinite(node.health)).toBe(true);
    expect(Number.isFinite(node.loadRatio)).toBe(true);
    expect(Number.isFinite(node.queueDepth)).toBe(true);
    expect(Number.isFinite(node.processedCount)).toBe(true);
    expect(Number.isFinite(node.droppedCount)).toBe(true);
    expect(Number.isFinite(node.repairProgress)).toBe(true);
  }
  for (const edge of state.edges) {
    expect(Number.isFinite(edge.utilization)).toBe(true);
    expect(Number.isFinite(edge.activePackets)).toBe(true);
  }
}

function evaluateObjectives(state: SimulationState, mission: MissionDefinition) {
  const ctx: ObjectiveContext = {
    nodes: state.nodes,
    edges: state.edges,
    telemetry: state.telemetry,
    chaosSurvivedCount: state.chaosSurvivedCount,
  };
  return mission.objectives.map((obj) => ({
    id: obj.id,
    label: obj.label,
    ...obj.evaluate(ctx),
  }));
}

// ============================================================================
// 1. Core Physics & Mechanics
// ============================================================================

describe('STRATA Core Physics & Mechanics', () => {
  it('jams Freight Trucks routed straight to app_server vs splits them into golden chunks via chunker', () => {
    const jammedMission = makeTestMission({
      id: 'freight-jam',
      traffic: { freight_truck: 50, read: 40 },
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
        { id: 'app', kind: 'app_server', gridX: 4, gridY: 3, tier: 1 },
        { id: 'db', kind: 'sql_db', gridX: 8, gridY: 3, tier: 1 },
      ],
      edges: [
        { from: 'net', to: 'app' },
        { from: 'app', to: 'db' },
      ],
    });

    const chunkedMission = makeTestMission({
      id: 'freight-chunk',
      traffic: { freight_truck: 50, read: 40 },
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
        { id: 'lb', kind: 'load_balancer', gridX: 2, gridY: 3, tier: 1 },
        { id: 'app', kind: 'app_server', gridX: 5, gridY: 1, tier: 1 },
        { id: 'db', kind: 'sql_db', gridX: 9, gridY: 1, tier: 1 },
        {
          id: 'chunk',
          kind: 'chunker',
          gridX: 5,
          gridY: 5,
          tier: 1,
          config: { chunkFactor: 4 },
        },
        { id: 'q', kind: 'queue', gridX: 7, gridY: 5, tier: 1 },
        { id: 'trans', kind: 'transcoder', gridX: 9, gridY: 5, tier: 1 },
        { id: 'blob', kind: 'object_storage', gridX: 11, gridY: 5, tier: 1 },
      ],
      edges: [
        { from: 'net', to: 'lb' },
        { from: 'lb', to: 'app' },
        { from: 'app', to: 'db' },
        { from: 'lb', to: 'chunk' },
        { from: 'chunk', to: 'q' },
        { from: 'q', to: 'trans' },
        { from: 'trans', to: 'blob' },
      ],
    });

    const jammedState = advance(
      createInitialSimulationState(jammedMission, 'generic'),
      jammedMission,
      5,
      0.1
    );

    let sawChunkPacket = false;
    let sawSplitBurst = false;
    const chunkedState = advance(
      createInitialSimulationState(chunkedMission, 'generic'),
      chunkedMission,
      6,
      0.1,
      (s) => {
        if (
          s.packets.some(
            (p) =>
              p.kind === 'chunk' &&
              p.chunked === true &&
              p.originKind === 'freight_truck'
          )
        ) {
          sawChunkPacket = true;
        }
        if (s.bursts.some((b) => b.kind === 'split' && b.color === '#FBBF24')) {
          sawSplitBurst = true;
        }
      }
    );

    // Jamming assertions
    expect(jammedState.telemetry.totalTrucksJammed).toBeGreaterThan(50);
    expect(jammedState.telemetry.totalTrucksChunked).toBe(0);
    expect(jammedState.telemetry.chunkedFreightPct).toBe(0);
    expect(jammedState.telemetry.p99LatencyMs).toBeGreaterThan(300);

    // Chunking assertions
    expect(sawChunkPacket).toBe(true);
    expect(sawSplitBurst).toBe(true);
    expect(chunkedState.telemetry.totalTrucksChunked).toBeGreaterThan(200);
    expect(chunkedState.telemetry.totalTrucksJammed).toBe(0);
    expect(chunkedState.telemetry.chunkedFreightPct).toBeGreaterThanOrEqual(95);
    expect(chunkedState.telemetry.p99LatencyMs).toBeLessThan(
      jammedState.telemetry.p99LatencyMs * 0.6
    );

    const chunkerNode = chunkedState.nodes.find((n) => n.id === 'chunk');
    expect(chunkerNode?.chunksCreated).toBeGreaterThan(800);
  });

  it('accelerates read-heavy workloads with Cache-Aside, cutting DB load and p99 latency', () => {
    const baseNodes: BlueprintNodeSpec[] = [
      { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
      { id: 'lb', kind: 'load_balancer', gridX: 2, gridY: 3, tier: 1 },
      { id: 'app1', kind: 'app_server', gridX: 5, gridY: 1, tier: 1 },
      { id: 'app2', kind: 'app_server', gridX: 5, gridY: 3, tier: 1 },
      { id: 'app3', kind: 'app_server', gridX: 5, gridY: 5, tier: 1 },
      { id: 'db', kind: 'sql_db', gridX: 10, gridY: 3, tier: 1 },
    ];
    const baseEdges: BlueprintEdgeSpec[] = [
      { from: 'net', to: 'lb' },
      { from: 'lb', to: 'app1' },
      { from: 'lb', to: 'app2' },
      { from: 'lb', to: 'app3' },
      { from: 'app1', to: 'db' },
      { from: 'app2', to: 'db' },
      { from: 'app3', to: 'db' },
    ];

    const noCacheMission = makeTestMission({
      id: 'no-cache',
      traffic: { read: 280, write: 30 },
      nodes: baseNodes,
      edges: baseEdges,
    });

    const cacheAsideMission = makeTestMission({
      id: 'cache-aside',
      traffic: { read: 280, write: 30 },
      nodes: [
        ...baseNodes,
        {
          id: 'cache',
          kind: 'cache',
          gridX: 8,
          gridY: 2,
          tier: 2,
          config: { cacheStrategy: 'cache-aside' },
        },
      ],
      edges: [
        ...baseEdges,
        { from: 'app1', to: 'cache' },
        { from: 'app2', to: 'cache' },
        { from: 'app3', to: 'cache' },
      ],
    });

    const noCacheState = advance(
      createInitialSimulationState(noCacheMission, 'generic'),
      noCacheMission,
      4,
      0.1
    );
    const cacheAsideState = advance(
      createInitialSimulationState(cacheAsideMission, 'generic'),
      cacheAsideMission,
      4,
      0.1
    );

    const dbNoCache = noCacheState.nodes.find((n) => n.id === 'db')!;
    const dbCached = cacheAsideState.nodes.find((n) => n.id === 'db')!;
    const cacheNode = cacheAsideState.nodes.find((n) => n.id === 'cache')!;

    expect(noCacheState.telemetry.cacheHitRatePct).toBe(0);
    expect(cacheAsideState.telemetry.cacheHitRatePct).toBeGreaterThan(75);
    expect(cacheNode.cacheHits).toBeGreaterThan(0);
    expect(cacheNode.cacheMisses).toBeGreaterThan(0);

    expect(dbNoCache.loadRatio).toBeGreaterThan(1.5);
    expect(dbCached.loadRatio).toBeLessThan(0.8);
    expect(cacheAsideState.telemetry.p99LatencyMs).toBeLessThan(
      noCacheState.telemetry.p99LatencyMs * 0.4
    );
    expect(cacheAsideState.telemetry.availabilityPct).toBeGreaterThan(99);
    expect(noCacheState.telemetry.availabilityPct).toBeLessThan(65);
  });

  it('offloads static media via Edge CDN and reduces origin load', () => {
    const originNodes: BlueprintNodeSpec[] = [
      { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
      { id: 'dns', kind: 'dns', gridX: 2, gridY: 3, tier: 1 },
      { id: 'lb', kind: 'load_balancer', gridX: 4, gridY: 4, tier: 1 },
      { id: 'app1', kind: 'app_server', gridX: 7, gridY: 3, tier: 1 },
      { id: 'app2', kind: 'app_server', gridX: 7, gridY: 5, tier: 1 },
      { id: 'db', kind: 'sql_db', gridX: 10, gridY: 4, tier: 2 },
    ];
    const originEdges: BlueprintEdgeSpec[] = [
      { from: 'net', to: 'dns' },
      { from: 'dns', to: 'lb' },
      { from: 'lb', to: 'app1' },
      { from: 'lb', to: 'app2' },
      { from: 'app1', to: 'db' },
      { from: 'app2', to: 'db' },
    ];

    const noCdnMission = makeTestMission({
      id: 'no-cdn',
      traffic: { read: 140, static: 260 },
      nodes: originNodes,
      edges: originEdges,
    });

    const withCdnMission = makeTestMission({
      id: 'with-cdn',
      traffic: { read: 140, static: 260 },
      nodes: [
        ...originNodes,
        { id: 'cdn', kind: 'cdn', gridX: 4, gridY: 1, tier: 1 },
        { id: 'obj', kind: 'object_storage', gridX: 8, gridY: 1, tier: 1 },
      ],
      edges: [
        ...originEdges,
        { from: 'dns', to: 'cdn' },
        { from: 'cdn', to: 'obj' },
      ],
    });

    const noCdnState = advance(
      createInitialSimulationState(noCdnMission, 'generic'),
      noCdnMission,
      4,
      0.1
    );
    const withCdnState = advance(
      createInitialSimulationState(withCdnMission, 'generic'),
      withCdnMission,
      4,
      0.1
    );

    const originAppNoCdn = noCdnState.nodes.find((n) => n.id === 'app1')!;
    const originAppWithCdn = withCdnState.nodes.find((n) => n.id === 'app1')!;

    expect(noCdnState.telemetry.cdnOffloadPct).toBe(0);
    expect(withCdnState.telemetry.cdnOffloadPct).toBeGreaterThanOrEqual(80);
    expect(originAppNoCdn.loadRatio).toBeGreaterThan(1.1);
    expect(originAppWithCdn.loadRatio).toBeLessThan(0.6);
    expect(withCdnState.telemetry.availabilityPct).toBeGreaterThan(99);
    expect(withCdnState.telemetry.p99LatencyMs).toBeLessThan(
      noCdnState.telemetry.p99LatencyMs
    );
  });

  it('blocks attacks at API Gateway / WAF with zero leaked attacks vs exposed origin', () => {
    const exposedMission = makeTestMission({
      id: 'waf-exposed',
      traffic: { read: 150, attack: 180 },
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
        { id: 'lb', kind: 'load_balancer', gridX: 4, gridY: 3, tier: 1 },
        { id: 'app1', kind: 'app_server', gridX: 7, gridY: 2, tier: 1 },
        { id: 'app2', kind: 'app_server', gridX: 7, gridY: 4, tier: 1 },
        { id: 'db', kind: 'sql_db', gridX: 10, gridY: 3, tier: 2 },
      ],
      edges: [
        { from: 'net', to: 'lb' },
        { from: 'lb', to: 'app1' },
        { from: 'lb', to: 'app2' },
        { from: 'app1', to: 'db' },
        { from: 'app2', to: 'db' },
      ],
    });

    const protectedMission = makeTestMission({
      id: 'waf-protected',
      traffic: { read: 150, attack: 180 },
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
        {
          id: 'gw',
          kind: 'gateway',
          gridX: 2,
          gridY: 3,
          tier: 1,
          config: { rateLimitRps: 750 },
        },
        { id: 'lb', kind: 'load_balancer', gridX: 4, gridY: 3, tier: 1 },
        { id: 'app1', kind: 'app_server', gridX: 7, gridY: 2, tier: 1 },
        { id: 'app2', kind: 'app_server', gridX: 7, gridY: 4, tier: 1 },
        { id: 'db', kind: 'sql_db', gridX: 10, gridY: 3, tier: 2 },
      ],
      edges: [
        { from: 'net', to: 'gw' },
        { from: 'gw', to: 'lb' },
        { from: 'lb', to: 'app1' },
        { from: 'lb', to: 'app2' },
        { from: 'app1', to: 'db' },
        { from: 'app2', to: 'db' },
      ],
    });

    const exposedState = advance(
      createInitialSimulationState(exposedMission, 'generic'),
      exposedMission,
      4,
      0.1
    );
    const protectedState = advance(
      createInitialSimulationState(protectedMission, 'generic'),
      protectedMission,
      4,
      0.1
    );

    const gwNode = protectedState.nodes.find((n) => n.id === 'gw')!;

    expect(exposedState.telemetry.blockedAttackQps).toBe(0);
    expect(exposedState.telemetry.leakedAttackQps).toBeGreaterThan(100);
    expect(exposedState.telemetry.totalAttacksLeaked).toBeGreaterThan(200);
    expect(exposedState.telemetry.availabilityPct).toBeLessThan(80);

    expect(protectedState.telemetry.blockedAttackQps).toBeCloseTo(180, 0);
    expect(protectedState.telemetry.leakedAttackQps).toBe(0);
    expect(protectedState.telemetry.totalAttacksLeaked).toBe(0);
    expect(gwNode.blockedCount).toBeGreaterThan(600);
    expect(protectedState.telemetry.availabilityPct).toBeGreaterThanOrEqual(99.5);
  });

  it('drops writes sent directly to a read_replica while serving reads cleanly (DDIA Ch. 5)', () => {
    const replicaNodes: BlueprintNodeSpec[] = [
      { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
      { id: 'app', kind: 'app_server', gridX: 4, gridY: 3, tier: 1 },
      { id: 'rep', kind: 'read_replica', gridX: 8, gridY: 3, tier: 1 },
    ];
    const replicaEdges: BlueprintEdgeSpec[] = [
      { from: 'net', to: 'app' },
      { from: 'app', to: 'rep' },
    ];

    const writeOnlyMission = makeTestMission({
      id: 'replica-writes',
      traffic: { write: 60 },
      nodes: replicaNodes,
      edges: replicaEdges,
    });
    const readOnlyMission = makeTestMission({
      id: 'replica-reads',
      traffic: { read: 60 },
      nodes: replicaNodes,
      edges: replicaEdges,
    });

    const writeState = advance(
      createInitialSimulationState(writeOnlyMission, 'generic'),
      writeOnlyMission,
      3,
      0.1
    );
    const readState = advance(
      createInitialSimulationState(readOnlyMission, 'generic'),
      readOnlyMission,
      3,
      0.1
    );

    const repWrite = writeState.nodes.find((n) => n.id === 'rep')!;
    const repRead = readState.nodes.find((n) => n.id === 'rep')!;

    expect(repWrite.droppedCount).toBeGreaterThan(150);
    expect(writeState.telemetry.totalDropped).toBeGreaterThan(150);
    expect(writeState.telemetry.deliveredQps).toBe(0);
    expect(writeState.telemetry.availabilityPct).toBeLessThan(5);

    expect(repRead.droppedCount).toBe(0);
    expect(readState.telemetry.deliveredQps).toBeCloseTo(60, 0);
    expect(readState.telemetry.availabilityPct).toBe(100);
  });

  it('boosts write capacity with lsm-tree over b-tree and eliminates lag + boosts durability with sync replication', () => {
    const buildWriteMission = (storageEngine: 'b-tree' | 'lsm-tree') =>
      makeTestMission({
        id: `engine-${storageEngine}`,
        traffic: { write: 160 },
        nodes: [
          { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
          { id: 'lb', kind: 'load_balancer', gridX: 2, gridY: 3, tier: 1 },
          { id: 'app1', kind: 'app_server', gridX: 5, gridY: 2, tier: 1 },
          { id: 'app2', kind: 'app_server', gridX: 5, gridY: 4, tier: 1 },
          {
            id: 'db',
            kind: 'sql_db',
            gridX: 9,
            gridY: 3,
            tier: 1,
            config: { storageEngine, replicationMode: 'async' },
          },
        ],
        edges: [
          { from: 'net', to: 'lb' },
          { from: 'lb', to: 'app1' },
          { from: 'lb', to: 'app2' },
          { from: 'app1', to: 'db' },
          { from: 'app2', to: 'db' },
        ],
      });

    const btreeMission = buildWriteMission('b-tree');
    const lsmMission = buildWriteMission('lsm-tree');

    const btreeState = advance(
      createInitialSimulationState(btreeMission, 'generic'),
      btreeMission,
      4,
      0.1
    );
    const lsmState = advance(
      createInitialSimulationState(lsmMission, 'generic'),
      lsmMission,
      4,
      0.1
    );

    const btreeDb = btreeState.nodes.find((n) => n.id === 'db')!;
    const lsmDb = lsmState.nodes.find((n) => n.id === 'db')!;

    // 160 writes exceeds tier-1 B-Tree (130 QPS), but fits LSM-Tree (+35% => ~175.5 QPS)
    expect(btreeDb.loadRatio).toBeGreaterThan(1.15);
    expect(lsmDb.loadRatio).toBeLessThan(0.95);
    expect(lsmState.telemetry.deliveredQps).toBeGreaterThan(
      btreeState.telemetry.deliveredQps + 20
    );
    expect(lsmState.telemetry.availabilityPct).toBeGreaterThan(99);
    expect(btreeState.telemetry.availabilityPct).toBeLessThan(90);

    // Replication config comparison: sync vs async
    const buildReplMission = (replicationMode: 'async' | 'sync') =>
      makeTestMission({
        id: `repl-${replicationMode}`,
        traffic: { read: 60, write: 50 },
        nodes: [
          { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
          { id: 'app', kind: 'app_server', gridX: 4, gridY: 3, tier: 1 },
          {
            id: 'db',
            kind: 'sql_db',
            gridX: 8,
            gridY: 3,
            tier: 1,
            config: { storageEngine: 'b-tree', replicationMode },
          },
          { id: 'rep', kind: 'read_replica', gridX: 11, gridY: 3, tier: 1 },
        ],
        edges: [
          { from: 'net', to: 'app' },
          { from: 'app', to: 'db' },
          { from: 'app', to: 'rep' },
          { from: 'db', to: 'rep' },
        ],
      });

    const asyncMission = buildReplMission('async');
    const syncMission = buildReplMission('sync');

    const asyncState = advance(
      createInitialSimulationState(asyncMission, 'generic'),
      asyncMission,
      4,
      0.1
    );
    const syncState = advance(
      createInitialSimulationState(syncMission, 'generic'),
      syncMission,
      4,
      0.1
    );

    expect(asyncState.telemetry.replicationLagMs).toBeGreaterThan(25);
    expect(syncState.telemetry.replicationLagMs).toBe(0);
    expect(syncState.telemetry.durabilityPct).toBeGreaterThan(
      asyncState.telemetry.durabilityPct + 1.0
    );
    expect(syncState.telemetry.durabilityPct).toBeGreaterThanOrEqual(99.9);
    // Sync replication pays synchronous commit RTT on writes
    expect(syncState.telemetry.p99LatencyMs).toBeGreaterThan(
      asyncState.telemetry.p99LatencyMs
    );
  });

  it('auto-heals crashed nodes with monitor + redundant failover and accelerates recovery via manual repairNode', () => {
    const haMission = makeTestMission({
      id: 'ha-autorepair',
      traffic: { read: 180, write: 20 },
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
        { id: 'lb', kind: 'load_balancer', gridX: 2, gridY: 3, tier: 1 },
        { id: 'app1', kind: 'app_server', gridX: 5, gridY: 1, tier: 1 },
        { id: 'app2', kind: 'app_server', gridX: 5, gridY: 3, tier: 1 },
        { id: 'app3', kind: 'app_server', gridX: 5, gridY: 5, tier: 1 },
        { id: 'db', kind: 'sql_db', gridX: 9, gridY: 3, tier: 2 },
        { id: 'mon', kind: 'monitor', gridX: 9, gridY: 6, tier: 1 },
      ],
      edges: [
        { from: 'net', to: 'lb' },
        { from: 'lb', to: 'app1' },
        { from: 'lb', to: 'app2' },
        { from: 'lb', to: 'app3' },
        { from: 'app1', to: 'db' },
        { from: 'app2', to: 'db' },
        { from: 'app3', to: 'db' },
      ],
    });

    const baseState = advance(
      createInitialSimulationState(haMission, 'generic'),
      haMission,
      1.0,
      0.1
    );
    const crashed = triggerChaosEvent(baseState, 'node_crash');
    const crashEv = crashed.activeChaos.find((c) => c.type === 'node_crash');
    expect(crashEv?.targetNodeId).toBeDefined();
    const victimId = crashEv!.targetNodeId!;

    const victimAfterCrash = crashed.nodes.find((n) => n.id === victimId)!;
    expect(victimAfterCrash.status).toBe('down');
    expect(victimAfterCrash.health).toBe(0);
    expect(getNodeEffectiveCapacity(victimAfterCrash)).toBe(0);

    // Path A: Monitor auto-repair only
    let autoState = crashed;
    let sawRepairing = false;
    let minAvailDuringFailover = 100;
    let autoHealTimeSec = 0;

    for (let i = 0; i < 80; i += 1) {
      autoState = stepSimulation(autoState, haMission, 0.1);
      minAvailDuringFailover = Math.min(
        minAvailDuringFailover,
        autoState.telemetry.availabilityPct
      );
      const v = autoState.nodes.find((n) => n.id === victimId)!;
      if (v.status === 'repairing') sawRepairing = true;
      if (v.status === 'healthy' && autoHealTimeSec === 0) {
        autoHealTimeSec = autoState.telemetry.elapsedSec - crashed.telemetry.elapsedSec;
      }
    }

    const healedVictim = autoState.nodes.find((n) => n.id === victimId)!;
    expect(sawRepairing).toBe(true);
    expect(healedVictim.status).toBe('healthy');
    expect(healedVictim.health).toBe(100);
    expect(autoState.telemetry.repairedCount).toBeGreaterThanOrEqual(1);
    expect(minAvailDuringFailover).toBeGreaterThanOrEqual(98.5);
    expect(autoHealTimeSec).toBeGreaterThan(2.5);
    expect(autoHealTimeSec).toBeLessThan(5.0);

    // Path B: Manual repairNode accelerates recovery dramatically
    let manualState = repairNode(crashed, victimId);
    const victimAfterClick1 = manualState.nodes.find((n) => n.id === victimId)!;
    expect(victimAfterClick1.status).toBe('repairing');
    expect(victimAfterClick1.repairProgress).toBeGreaterThanOrEqual(0.25);

    manualState = repairNode(manualState, victimId);
    let manualHealTimeSec = 0;
    for (let i = 0; i < 60; i += 1) {
      manualState = stepSimulation(manualState, haMission, 0.1);
      const v = manualState.nodes.find((n) => n.id === victimId)!;
      if (v.status === 'healthy') {
        manualHealTimeSec =
          manualState.telemetry.elapsedSec - crashed.telemetry.elapsedSec;
        break;
      }
    }

    expect(manualHealTimeSec).toBeGreaterThan(0);
    expect(manualHealTimeSec).toBeLessThan(autoHealTimeSec * 0.65);

    // Repeated manual repairNode clicks can finish repair immediately even without a monitor
    let clickState = crashed;
    for (let i = 0; i < 4; i += 1) {
      clickState = repairNode(clickState, victimId);
    }
    const instantRepaired = clickState.nodes.find((n) => n.id === victimId)!;
    expect(instantRepaired.status).toBe('healthy');
    expect(instantRepaired.health).toBe(100);
    expect(clickState.telemetry.repairedCount).toBe(
      crashed.telemetry.repairedCount + 1
    );
  });

  it('mutates and expires all 5 Chaos events cleanly', () => {
    const chaosMission = makeTestMission({
      id: 'chaos-all-5',
      traffic: {
        read: 120,
        write: 30,
        static: 60,
        freight_truck: 20,
        celebrity: 40,
        attack: 30,
      },
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
        { id: 'vip', kind: 'celebrity_source', gridX: 0, gridY: 5, locked: true },
        { id: 'cdn', kind: 'cdn', gridX: 3, gridY: 1, tier: 1 },
        { id: 'obj', kind: 'object_storage', gridX: 10, gridY: 1, tier: 1 },
        { id: 'gw', kind: 'gateway', gridX: 3, gridY: 4, tier: 1 },
        { id: 'chunk', kind: 'chunker', gridX: 6, gridY: 1, tier: 1 },
        { id: 'lb1', kind: 'load_balancer', gridX: 5, gridY: 3, tier: 1 },
        { id: 'lb2', kind: 'load_balancer', gridX: 5, gridY: 5, tier: 1 },
        { id: 'app1', kind: 'app_server', gridX: 8, gridY: 2, tier: 2 },
        { id: 'app2', kind: 'app_server', gridX: 8, gridY: 4, tier: 2 },
        { id: 'app3', kind: 'app_server', gridX: 8, gridY: 6, tier: 2 },
        { id: 'cache', kind: 'cache', gridX: 10, gridY: 4, tier: 2 },
        { id: 'db', kind: 'sql_db', gridX: 12, gridY: 4, tier: 2 },
        { id: 'mon', kind: 'monitor', gridX: 12, gridY: 7, tier: 1 },
      ],
      edges: [
        { from: 'net', to: 'cdn' },
        { from: 'cdn', to: 'obj' },
        { from: 'net', to: 'gw' },
        { from: 'vip', to: 'gw' },
        { from: 'gw', to: 'chunk' },
        { from: 'chunk', to: 'obj' },
        { from: 'gw', to: 'lb1' },
        { from: 'gw', to: 'lb2' },
        { from: 'lb1', to: 'app1' },
        { from: 'lb1', to: 'app2' },
        { from: 'lb1', to: 'app3' },
        { from: 'lb2', to: 'app1' },
        { from: 'lb2', to: 'app2' },
        { from: 'lb2', to: 'app3' },
        { from: 'app1', to: 'cache' },
        { from: 'app2', to: 'cache' },
        { from: 'app3', to: 'cache' },
        { from: 'app1', to: 'db' },
        { from: 'app2', to: 'db' },
        { from: 'app3', to: 'db' },
        { from: 'cache', to: 'db' },
      ],
    });

    const warmBase = advance(
      createInitialSimulationState(chaosMission, 'generic'),
      chaosMission,
      2,
      0.1
    );
    const baseMix = getEffectiveTrafficMix(warmBase, chaosMission);

    const chaosTypes: ChaosEventType[] = [
      'node_crash',
      'celebrity_spike',
      'ddos_wave',
      'freight_surge',
      'region_brownout',
    ];

    for (const chaosType of chaosTypes) {
      const triggered = triggerChaosEvent(warmBase, chaosType);
      expect(triggered.activeChaos).toHaveLength(1);
      expect(triggered.activeChaos[0].type).toBe(chaosType);

      const activeMix = getEffectiveTrafficMix(triggered, chaosMission);

      switch (chaosType) {
        case 'node_crash': {
          const targetId = triggered.activeChaos[0].targetNodeId;
          expect(targetId).toBeDefined();
          const victim = triggered.nodes.find((n) => n.id === targetId)!;
          expect(victim.status).toBe('down');
          expect(victim.health).toBe(0);
          break;
        }
        case 'celebrity_spike': {
          expect(activeMix.celebrity).toBeCloseTo(baseMix.celebrity * 2.2, 5);
          expect(activeMix.read).toBeCloseTo(baseMix.read * 2.2, 5);
          break;
        }
        case 'ddos_wave': {
          expect(activeMix.attack).toBeCloseTo(baseMix.attack + 180, 5);
          break;
        }
        case 'freight_surge': {
          expect(activeMix.freight_truck).toBeCloseTo(baseMix.freight_truck + 70, 5);
          break;
        }
        case 'region_brownout': {
          expect(triggered.edges.some((e) => e.severed)).toBe(true);
          const degradedId = triggered.activeChaos[0].targetNodeId;
          expect(degradedId).toBeDefined();
          const degraded = triggered.nodes.find((n) => n.id === degradedId)!;
          expect(degraded.health).toBe(45);
          expect(degraded.status).toBe('stressed');
          break;
        }
      }

      // Advance past full chaos duration (all events are 10-12s)
      const afterExpiry = advance(
        { ...triggered, speed: 4 },
        chaosMission,
        14,
        0.1
      );
      assertFiniteState(afterExpiry);
      expect(afterExpiry.activeChaos).toHaveLength(0);
      expect(afterExpiry.chaosSurvivedCount).toBe(warmBase.chaosSurvivedCount + 1);
      expect(getEffectiveTrafficMix(afterExpiry, chaosMission)).toEqual(baseMix);

      if (chaosType === 'region_brownout') {
        expect(afterExpiry.edges.every((e) => !e.severed)).toBe(true);
        const degradedId = triggered.activeChaos[0].targetNodeId!;
        expect(afterExpiry.nodes.find((n) => n.id === degradedId)!.health).toBeGreaterThan(
          45
        );
      }
      if (chaosType === 'node_crash') {
        const targetId = triggered.activeChaos[0].targetNodeId!;
        expect(afterExpiry.nodes.find((n) => n.id === targetId)?.status).toBe(
          'healthy'
        );
      }
    }
  });

  it('handles graph cycles (A -> B -> A) safely without hanging or producing NaN', () => {
    const cyclicMission = makeTestMission({
      id: 'cycle-safety',
      traffic: { read: 100, write: 40, freight_truck: 15, attack: 20 },
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
        { id: 'a', kind: 'app_server', gridX: 4, gridY: 2, tier: 1 },
        { id: 'b', kind: 'app_server', gridX: 7, gridY: 2, tier: 1 },
        { id: 'c', kind: 'load_balancer', gridX: 4, gridY: 5, tier: 1 },
        { id: 'd', kind: 'load_balancer', gridX: 7, gridY: 5, tier: 1 },
      ],
      edges: [
        { from: 'net', to: 'a' },
        { from: 'a', to: 'b' },
        { from: 'b', to: 'a' },
        { from: 'net', to: 'c' },
        { from: 'c', to: 'd' },
        { from: 'd', to: 'c' },
      ],
    });

    const startMs = performance.now();
    const finalState = advance(
      createInitialSimulationState(cyclicMission, 'generic'),
      cyclicMission,
      5,
      0.1
    );
    const elapsedMs = performance.now() - startMs;

    expect(elapsedMs).toBeLessThan(500);
    assertFiniteState(finalState);
    expect(finalState.telemetry.elapsedSec).toBeCloseTo(5, 1);
    expect(finalState.packets.every((p) => p.hops <= 10)).toBe(true);
  });

  it('computes deterministic node costs, blueprints, and helper invariants', () => {
    const db = createCityNode({
      id: 'cost-db',
      kind: 'sql_db',
      gridX: 4,
      gridY: 4,
      tier: 2,
    });
    expect(getNodeHourlyCost(db, 'generic')).toBeGreaterThan(0);
    expect(getNodeHourlyCost(db, 'gcp')).toBeGreaterThan(
      getNodeHourlyCost(db, 'generic')
    );

    const l1 = getMissionById('L1');
    const starter = createInitialSimulationState(l1, 'generic', false);
    const applied = applyBlueprintToState(starter, l1.referenceBlueprint);
    expect(applied.nodes.length).toBe(l1.referenceBlueprint.nodes.length);
    expect(applied.edges.length).toBe(l1.referenceBlueprint.edges.length);
    expect(applied.missionComplete).toBe(false);
    expect(applied.telemetry.elapsedSec).toBe(0);
  });
});

// ============================================================================
// 1b. Architectural Variant Physics (L4/L7, Event-Log, Sliding-Window, etc.)
// ============================================================================

describe('STRATA NodeConfig Variant Physics', () => {
  it('gives load_balancer l4-network strictly higher capacity, lower latency (clamped >= 1ms), and lower cost than l7-application', () => {
    const l7 = createCityNode({
      id: 'lb-l7',
      kind: 'load_balancer',
      gridX: 2,
      gridY: 3,
      tier: 1,
      config: { lbMode: 'l7-application' },
    });
    const l4 = createCityNode({
      id: 'lb-l4',
      kind: 'load_balancer',
      gridX: 2,
      gridY: 4,
      tier: 1,
      config: { lbMode: 'l4-network' },
    });

    expect(getNodeEffectiveCapacity(l4)).toBeGreaterThan(getNodeEffectiveCapacity(l7));
    expect(getNodeEffectiveCapacity(l4)).toBeCloseTo(
      getNodeEffectiveCapacity(l7) * 1.55,
      5
    );
    expect(getNodeEffectiveLatency(l4, 'generic')).toBeLessThan(
      getNodeEffectiveLatency(l7, 'generic')
    );
    expect(getNodeEffectiveLatency(l4, 'generic')).toBe(
      getNodeEffectiveLatency(l7, 'generic') - 3
    );
    expect(getNodeHourlyCost(l4, 'generic')).toBeCloseTo(
      getNodeHourlyCost(l7, 'generic') * 0.9,
      5
    );

    // Clamped >= 1ms even at tier 3 across all cloud providers
    const l4Tier3 = createCityNode({
      id: 'lb-l4-t3',
      kind: 'load_balancer',
      gridX: 2,
      gridY: 5,
      tier: 3,
      config: { lbMode: 'l4-network' },
    });
    for (const provider of ALL_CLOUD_PROVIDERS) {
      expect(getNodeEffectiveLatency(l4Tier3, provider)).toBeGreaterThanOrEqual(1);
    }

    // End-to-end simulation check: L4 handles high WebSocket/TCP load with lower LB load & latency
    const buildLbMission = (lbMode: 'l7-application' | 'l4-network') =>
      makeTestMission({
        id: `lb-${lbMode}`,
        traffic: { realtime: 600 },
        nodes: [
          { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
          { id: 'lb', kind: 'load_balancer', gridX: 3, gridY: 3, tier: 1, config: { lbMode } },
          { id: 'ws1', kind: 'ws_gateway', gridX: 7, gridY: 2, tier: 2 },
          { id: 'ws2', kind: 'ws_gateway', gridX: 7, gridY: 4, tier: 2 },
        ],
        edges: [
          { from: 'net', to: 'lb' },
          { from: 'lb', to: 'ws1' },
          { from: 'lb', to: 'ws2' },
        ],
      });

    const l7State = advance(
      createInitialSimulationState(buildLbMission('l7-application'), 'generic'),
      buildLbMission('l7-application'),
      3,
      0.1
    );
    const l4State = advance(
      createInitialSimulationState(buildLbMission('l4-network'), 'generic'),
      buildLbMission('l4-network'),
      3,
      0.1
    );

    expect(l4State.nodes.find((n) => n.id === 'lb')!.loadRatio).toBeLessThan(
      l7State.nodes.find((n) => n.id === 'lb')!.loadRatio
    );
    expect(l4State.telemetry.p50LatencyMs).toBeLessThan(l7State.telemetry.p50LatencyMs);
  });

  it('increases queue effective capacity (1.30x), buffer depth (1.40x), and append latency (+2ms) for event-log vs task-queue', () => {
    const taskQueue = createCityNode({
      id: 'q-task',
      kind: 'queue',
      gridX: 4,
      gridY: 3,
      tier: 1,
      config: { queueMode: 'task-queue' },
    });
    const eventLog = createCityNode({
      id: 'q-log',
      kind: 'queue',
      gridX: 4,
      gridY: 4,
      tier: 1,
      config: { queueMode: 'event-log' },
    });

    expect(getNodeEffectiveCapacity(eventLog)).toBeGreaterThan(
      getNodeEffectiveCapacity(taskQueue)
    );
    expect(getNodeEffectiveCapacity(eventLog)).toBeCloseTo(
      getNodeEffectiveCapacity(taskQueue) * 1.3,
      5
    );
    expect(getNodeMaxQueue(eventLog)).toBe(Math.round(getNodeMaxQueue(taskQueue) * 1.4));
    expect(getNodeEffectiveLatency(eventLog, 'generic')).toBe(
      getNodeEffectiveLatency(taskQueue, 'generic') + 2
    );
  });

  it('applies gateway sliding-window durability bonus & +2ms latency, sharded_db key-range read speed vs write skew, app_server serverless tradeoffs, and chunker gop-video efficiency', () => {
    // 1. Gateway: sliding-window (+2ms latency, +15% strict rate-limit/idempotency durability bonus)
    const gwBucket = createCityNode({
      id: 'gw-tb',
      kind: 'gateway',
      gridX: 2,
      gridY: 2,
      tier: 1,
      config: { gatewayMode: 'token-bucket' },
    });
    const gwSliding = createCityNode({
      id: 'gw-sw',
      kind: 'gateway',
      gridX: 2,
      gridY: 4,
      tier: 1,
      config: { gatewayMode: 'sliding-window' },
    });
    expect(getNodeEffectiveLatency(gwSliding, 'generic')).toBe(
      getNodeEffectiveLatency(gwBucket, 'generic') + 2
    );

    const buildGwMission = (gatewayMode: 'token-bucket' | 'sliding-window') =>
      makeTestMission({
        id: `gw-${gatewayMode}`,
        traffic: { payment: 60, attack: 120 },
        nodes: [
          { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
          { id: 'gw', kind: 'gateway', gridX: 2, gridY: 3, tier: 1, config: { gatewayMode } },
          { id: 'app', kind: 'app_server', gridX: 5, gridY: 3, tier: 1 },
          { id: 'db', kind: 'sql_db', gridX: 9, gridY: 3, tier: 1 },
        ],
        edges: [
          { from: 'net', to: 'gw' },
          { from: 'gw', to: 'app' },
          { from: 'app', to: 'db' },
        ],
      });

    const tbState = advance(
      createInitialSimulationState(buildGwMission('token-bucket'), 'generic'),
      buildGwMission('token-bucket'),
      3,
      0.1
    );
    const swState = advance(
      createInitialSimulationState(buildGwMission('sliding-window'), 'generic'),
      buildGwMission('sliding-window'),
      3,
      0.1
    );
    expect(swState.telemetry.durabilityPct).toBeGreaterThan(
      tbState.telemetry.durabilityPct
    );
    expect(swState.telemetry.p50LatencyMs).toBeGreaterThan(tbState.telemetry.p50LatencyMs);

    // 2. Sharded DB: key-range (-3ms read latency, -10% write capacity)
    const buildShardMission = (
      shardMode: 'consistent-hash' | 'key-range',
      traffic: Partial<TrafficMix>
    ) =>
      makeTestMission({
        id: `shard-${shardMode}`,
        traffic,
        nodes: [
          { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
          { id: 'app', kind: 'app_server', gridX: 4, gridY: 3, tier: 2 },
          {
            id: 'sh',
            kind: 'sharded_db',
            gridX: 8,
            gridY: 3,
            tier: 1,
            config: { shardMode, storageEngine: 'b-tree', shardCount: 4 },
          },
        ],
        edges: [
          { from: 'net', to: 'app' },
          { from: 'app', to: 'sh' },
        ],
      });

    const hashRead = advance(
      createInitialSimulationState(buildShardMission('consistent-hash', { read: 120 }), 'generic'),
      buildShardMission('consistent-hash', { read: 120 }),
      3,
      0.1
    );
    const rangeRead = advance(
      createInitialSimulationState(buildShardMission('key-range', { read: 120 }), 'generic'),
      buildShardMission('key-range', { read: 120 }),
      3,
      0.1
    );
    expect(rangeRead.telemetry.p50LatencyMs).toBeLessThan(hashRead.telemetry.p50LatencyMs);

    const hashWrite = advance(
      createInitialSimulationState(buildShardMission('consistent-hash', { write: 180 }), 'generic'),
      buildShardMission('consistent-hash', { write: 180 }),
      3,
      0.1
    );
    const rangeWrite = advance(
      createInitialSimulationState(buildShardMission('key-range', { write: 180 }), 'generic'),
      buildShardMission('key-range', { write: 180 }),
      3,
      0.1
    );
    expect(rangeWrite.nodes.find((n) => n.id === 'sh')!.loadRatio).toBeGreaterThan(
      hashWrite.nodes.find((n) => n.id === 'sh')!.loadRatio
    );

    // 3. App Server: serverless (+12% capacity, -10% cost, +5ms cold-start tail latency)
    const appContainers = createCityNode({
      id: 'app-c',
      kind: 'app_server',
      gridX: 4,
      gridY: 2,
      tier: 1,
      config: { computeMode: 'containers' },
    });
    const appServerless = createCityNode({
      id: 'app-s',
      kind: 'app_server',
      gridX: 4,
      gridY: 4,
      tier: 1,
      config: { computeMode: 'serverless' },
    });
    expect(getNodeEffectiveCapacity(appServerless)).toBeCloseTo(
      getNodeEffectiveCapacity(appContainers) * 1.12,
      5
    );
    expect(getNodeHourlyCost(appServerless, 'generic')).toBeCloseTo(
      getNodeHourlyCost(appContainers, 'generic') * 0.9,
      5
    );

    const buildAppMission = (computeMode: 'containers' | 'serverless') =>
      makeTestMission({
        id: `app-${computeMode}`,
        traffic: { read: 60 },
        nodes: [
          { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
          { id: 'app', kind: 'app_server', gridX: 4, gridY: 3, tier: 1, config: { computeMode } },
          { id: 'db', kind: 'sql_db', gridX: 8, gridY: 3, tier: 1 },
        ],
        edges: [
          { from: 'net', to: 'app' },
          { from: 'app', to: 'db' },
        ],
      });
    const containersState = advance(
      createInitialSimulationState(buildAppMission('containers'), 'generic'),
      buildAppMission('containers'),
      3,
      0.1
    );
    const serverlessState = advance(
      createInitialSimulationState(buildAppMission('serverless'), 'generic'),
      buildAppMission('serverless'),
      3,
      0.1
    );
    expect(serverlessState.telemetry.p99LatencyMs).toBeGreaterThan(
      containersState.telemetry.p99LatencyMs + 3
    );

    // 4. Chunker: gop-video (+20% chunker throughput & faster downstream transcode efficiency)
    const chunkTus = createCityNode({
      id: 'ch-tus',
      kind: 'chunker',
      gridX: 4,
      gridY: 2,
      tier: 1,
      config: { chunkMode: 'multipart-tus' },
    });
    const chunkGop = createCityNode({
      id: 'ch-gop',
      kind: 'chunker',
      gridX: 4,
      gridY: 4,
      tier: 1,
      config: { chunkMode: 'gop-video' },
    });
    expect(getNodeEffectiveCapacity(chunkGop)).toBeCloseTo(
      getNodeEffectiveCapacity(chunkTus) * 1.2,
      5
    );

    const buildChunkMission = (chunkMode: 'multipart-tus' | 'gop-video') =>
      makeTestMission({
        id: `chunk-${chunkMode}`,
        traffic: { freight_truck: 80 },
        nodes: [
          { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
          { id: 'ch', kind: 'chunker', gridX: 3, gridY: 3, tier: 1, config: { chunkMode } },
          { id: 'q', kind: 'queue', gridX: 6, gridY: 3, tier: 1 },
          { id: 'xc', kind: 'transcoder', gridX: 9, gridY: 3, tier: 1 },
          { id: 'blob', kind: 'object_storage', gridX: 12, gridY: 3, tier: 1 },
        ],
        edges: [
          { from: 'net', to: 'ch' },
          { from: 'ch', to: 'q' },
          { from: 'q', to: 'xc' },
          { from: 'xc', to: 'blob' },
        ],
      });
    const tusState = advance(
      createInitialSimulationState(buildChunkMission('multipart-tus'), 'generic'),
      buildChunkMission('multipart-tus'),
      3,
      0.1
    );
    const gopState = advance(
      createInitialSimulationState(buildChunkMission('gop-video'), 'generic'),
      buildChunkMission('gop-video'),
      3,
      0.1
    );
    expect(gopState.nodes.find((n) => n.id === 'xc')!.loadRatio).toBeLessThan(
      tusState.nodes.find((n) => n.id === 'xc')!.loadRatio
    );
    expect(gopState.telemetry.p50LatencyMs).toBeLessThan(tusState.telemetry.p50LatencyMs);
  });
});

// ============================================================================
// 1c. Architectural Placement Caps & Mission Fleet Planner
// ============================================================================

describe('STRATA Placement Caps & Mission Fleet Plans', () => {
  it('allows up to 8 read_replicas and blocks the 9th with educational capReason, and enforces caps for load_balancer (3), sql_db (2), dns (2)', () => {
    const replicas: ReturnType<typeof createCityNode>[] = [];
    for (let i = 0; i < 8; i += 1) {
      const check = checkPlacementCap('read_replica', replicas);
      expect(check.allowed).toBe(true);
      expect(check.currentCount).toBe(i);
      expect(check.maxCount).toBe(8);
      replicas.push(
        createCityNode({
          id: `rep-${i + 1}`,
          kind: 'read_replica',
          gridX: i % 8,
          gridY: 4,
        })
      );
    }

    // 9th read_replica MUST be blocked with an educational capReason
    const blockedReplica = checkPlacementCap('read_replica', replicas);
    expect(blockedReplica.allowed).toBe(false);
    expect(blockedReplica.currentCount).toBe(8);
    expect(blockedReplica.maxCount).toBe(8);
    expect(blockedReplica.guide.capReason.trim().length).toBeGreaterThan(20);
    expect(blockedReplica.guide.capReason.toLowerCase()).toMatch(/wal|binlog|replica|lag/);

    // Verify hard caps for load_balancer (3), sql_db (2), dns (2)
    const capCases: Array<{ kind: 'load_balancer' | 'sql_db' | 'dns'; max: number }> = [
      { kind: 'load_balancer', max: 3 },
      { kind: 'sql_db', max: 2 },
      { kind: 'dns', max: 2 },
    ];

    for (const { kind, max } of capCases) {
      const nodes: ReturnType<typeof createCityNode>[] = [];
      for (let i = 0; i < max; i += 1) {
        const res = checkPlacementCap(kind, nodes);
        expect(res.allowed).toBe(true);
        expect(res.maxCount).toBe(max);
        nodes.push(
          createCityNode({
            id: `${kind}-${i + 1}`,
            kind,
            gridX: i,
            gridY: 2,
          })
        );
      }

      const blocked = checkPlacementCap(kind, nodes);
      expect(blocked.allowed).toBe(false);
      expect(blocked.currentCount).toBe(max);
      expect(blocked.maxCount).toBe(max);
      expect(blocked.guide.capReason.trim().length).toBeGreaterThan(20);
    }
  });

  it('returns valid getMissionFleetPlan recommendations across all 15 missions with every expectedCount <= maxCount', () => {
    expect(ALL_MISSIONS).toHaveLength(15);

    for (const mission of ALL_MISSIONS) {
      const starterNodes = mission.starterNodes.map(createCityNode);
      const starterPlan = getMissionFleetPlan(mission, starterNodes);

      expect(
        starterPlan.length,
        `${mission.id} fleet plan should not be empty`
      ).toBeGreaterThan(0);

      for (const item of starterPlan) {
        expect(item.expectedCount).toBeGreaterThanOrEqual(0);
        expect(item.maxCount).toBeGreaterThan(0);
        expect(
          item.expectedCount,
          `${mission.id} expectedCount (${item.expectedCount}) for ${item.kind} exceeds maxCount (${item.maxCount})`
        ).toBeLessThanOrEqual(item.maxCount);
      }

      // With the referenceBlueprint placed, every expected item must satisfy currentCount >= expectedCount
      const refNodes = mission.referenceBlueprint.nodes.map(createCityNode);
      const refPlan = getMissionFleetPlan(mission, refNodes);
      for (const item of refPlan) {
        expect(item.expectedCount).toBeLessThanOrEqual(item.maxCount);
        if (item.expectedCount > 0) {
          expect(
            item.currentCount,
            `${mission.id} referenceBlueprint should meet expectedCount for ${item.kind}`
          ).toBeGreaterThanOrEqual(item.expectedCount);
        }
      }
    }
  });
});

// ============================================================================
// 2. Full Campaign & Big Tech Boss Integrity Matrix
// ============================================================================

describe('STRATA Full Campaign & Big Tech Boss Integrity Matrix', () => {
  it('validates coordinates, non-overlapping tiles, edge endpoints, hints, and staffProbes across all 15 missions', () => {
    expect(ALL_MISSIONS).toHaveLength(15);

    const missionIds = new Set<string>();
    for (const mission of ALL_MISSIONS) {
      expect(missionIds.has(mission.id)).toBe(false);
      missionIds.add(mission.id);

      expect(mission.objectives.length).toBeGreaterThan(0);
      expect(mission.hints.length).toBeGreaterThan(0);
      for (const hint of mission.hints) {
        expect(hint.trim().length).toBeGreaterThan(0);
      }

      expect(mission.staffProbes.length).toBeGreaterThan(0);
      for (const probe of mission.staffProbes) {
        expect(probe.question.trim().length).toBeGreaterThan(0);
        expect(probe.staffAnswer.trim().length).toBeGreaterThan(0);
        expect(probe.ddiaTag.trim().length).toBeGreaterThan(0);
      }

      const blueprints: Array<{
        name: string;
        nodes: BlueprintNodeSpec[];
        edges: BlueprintEdgeSpec[];
      }> = [
        {
          name: 'starter',
          nodes: mission.starterNodes,
          edges: mission.starterEdges,
        },
        {
          name: 'referenceBlueprint',
          nodes: mission.referenceBlueprint.nodes,
          edges: mission.referenceBlueprint.edges,
        },
      ];

      for (const bp of blueprints) {
        const nodeIds = new Set<string>();
        const occupiedTiles = new Set<string>();

        for (const node of bp.nodes) {
          // Valid bounds within gridCols x gridRows
          expect(
            Number.isInteger(node.gridX) &&
              node.gridX >= 0 &&
              node.gridX < mission.gridCols,
            `${mission.id} (${bp.name}) node ${node.id} gridX=${node.gridX} out of [0, ${mission.gridCols})`
          ).toBe(true);
          expect(
            Number.isInteger(node.gridY) &&
              node.gridY >= 0 &&
              node.gridY < mission.gridRows,
            `${mission.id} (${bp.name}) node ${node.id} gridY=${node.gridY} out of [0, ${mission.gridRows})`
          ).toBe(true);

          // Unique node IDs
          expect(
            nodeIds.has(node.id),
            `${mission.id} (${bp.name}) duplicate node id ${node.id}`
          ).toBe(false);
          nodeIds.add(node.id);

          // Zero overlapping tiles
          const tileKey = `${node.gridX},${node.gridY}`;
          expect(
            occupiedTiles.has(tileKey),
            `${mission.id} (${bp.name}) overlapping tile (${tileKey}) for node ${node.id}`
          ).toBe(false);
          occupiedTiles.add(tileKey);

          // Reference blueprint non-source nodes should be unlocked for that mission
          if (
            bp.name === 'referenceBlueprint' &&
            !NODE_CATALOG[node.kind].isSource
          ) {
            expect(
              mission.unlockedKinds.includes(node.kind),
              `${mission.id} referenceBlueprint uses locked kind ${node.kind}`
            ).toBe(true);
          }
        }

        // Valid edge endpoints & no self-loops
        for (const edge of bp.edges) {
          expect(
            nodeIds.has(edge.from),
            `${mission.id} (${bp.name}) invalid edge.from=${edge.from}`
          ).toBe(true);
          expect(
            nodeIds.has(edge.to),
            `${mission.id} (${bp.name}) invalid edge.to=${edge.to}`
          ).toBe(true);
          expect(
            edge.from !== edge.to,
            `${mission.id} (${bp.name}) self-loop on ${edge.from}`
          ).toBe(true);
        }
      }
    }
  });

  it('surfaces real bottlenecks on all 14 campaign starter maps and never auto-completes them', () => {
    const campaignMissions = ALL_MISSIONS.filter((m) => m.act !== 'sandbox');
    expect(campaignMissions).toHaveLength(14);

    for (const mission of campaignMissions) {
      let state = createInitialSimulationState(mission, 'generic', false);
      state = { ...state, speed: 4 };
      const simDuration = Math.max(mission.sustainSeconds + 6, 22);
      state = advance(state, mission, simDuration, 0.1);

      assertFiniteState(state);
      expect(
        state.missionComplete,
        `${mission.id} starter map unexpectedly auto-completed!`
      ).toBe(false);

      const results = evaluateObjectives(state, mission);
      const failedObjectives = results.filter((r) => !r.passed);
      expect(
        failedObjectives.length,
        `${mission.id} starter map should fail at least one objective`
      ).toBeGreaterThan(0);

      // Every starter map must surface a tangible architectural bottleneck or failure
      const surfacedBottleneck =
        state.telemetry.bottleneckNodeId !== null ||
        state.telemetry.totalDropped > 0 ||
        state.telemetry.totalAttacksLeaked > 0 ||
        state.telemetry.totalTrucksJammed > 0 ||
        state.telemetry.spofNodes.length > 0 ||
        state.telemetry.availabilityPct < 98;

      expect(
        surfacedBottleneck,
        `${mission.id} starter map did not surface a measurable bottleneck`
      ).toBe(true);
    }
  });

  const solverMatrix: Array<[string, CloudProviderId]> = ALL_MISSIONS.flatMap(
    (mission) =>
      ALL_CLOUD_PROVIDERS.map(
        (provider): [string, CloudProviderId] => [mission.id, provider]
      )
  );

  it(`verifies the 15 x 5 = 75 mission/provider matrix size`, () => {
    expect(solverMatrix).toHaveLength(75);
  });

  it.each(solverMatrix)(
    'solves mission %s on cloud provider %s with referenceBlueprint (all objectives pass & missionComplete === true)',
    (missionId, provider) => {
      const mission = getMissionById(missionId);
      let state = createInitialSimulationState(mission, provider, true);
      state = { ...state, speed: 4 };

      // Generous horizon for sustain + auto-chaos missions (e.g., L9, B4, B5)
      const maxSeconds = mission.autoChaos
        ? Math.max(65, mission.autoChaos.intervalSec * 2 + mission.sustainSeconds + 20)
        : mission.sustainSeconds + 15;
      const dtSec = 0.1;
      const stepDt = dtSec * state.speed;
      const maxSteps = Math.ceil(maxSeconds / stepDt);

      for (let i = 0; i < maxSteps && !state.missionComplete; i += 1) {
        state = stepSimulation(state, mission, dtSec);
      }

      assertFiniteState(state);

      const results = evaluateObjectives(state, mission);
      const failures = results.filter((r) => !r.passed);

      expect(
        failures,
        `${mission.id} [${provider}] failed objectives: ${failures
          .map((f) => `${f.id} (${f.currentText} vs ${f.targetText})`)
          .join(', ')}`
      ).toHaveLength(0);

      expect(
        state.missionComplete,
        `${mission.id} [${provider}] did not reach missionComplete (sustain ${state.sustainProgressSec.toFixed(1)}/${mission.sustainSeconds}s, chaosSurvived=${state.chaosSurvivedCount})`
      ).toBe(true);
    }
  );

  it('passes L7 promptly (< 10s simulated after wiring Gateway) even after running unshielded starter for 20s', () => {
    const l7 = getMissionById('L7');
    let state = createInitialSimulationState(l7, 'generic', false);
    state = advance(state, l7, 20, 0.1);

    assertFiniteState(state);
    expect(state.missionComplete).toBe(false);
    expect(state.telemetry.totalAttacksLeaked).toBeGreaterThan(2000);
    expect(state.telemetry.leakedAttackQps).toBeGreaterThan(100);

    const beforeBlockObj = evaluateObjectives(state, l7).find(
      (o) => o.id === 'l7-block-rate'
    );
    expect(beforeBlockObj?.passed).toBe(false);

    // Manually insert API Gateway & WAF in-place without resetting telemetry
    const gwNode = createCityNode({
      id: 'l7-gw',
      kind: 'gateway',
      gridX: 4,
      gridY: 4,
      tier: 1,
      label: 'API Gateway & WAF',
      config: { rateLimitRps: 750 },
    });
    const nextEdges = [
      ...state.edges.filter((e) => !(e.from === 'l7-dns' && e.to === 'l7-lb')),
      {
        id: 'edge-l7-dns__l7-gw',
        from: 'l7-dns',
        to: 'l7-gw',
        utilization: 0,
        activePackets: 0,
        severed: false,
      },
      {
        id: 'edge-l7-gw__l7-lb',
        from: 'l7-gw',
        to: 'l7-lb',
        utilization: 0,
        activePackets: 0,
        severed: false,
      },
    ];

    state = {
      ...state,
      nodes: [...state.nodes, gwNode],
      edges: nextEdges,
    };

    const wiredAtSec = state.telemetry.elapsedSec;
    const dtSec = 0.1;
    for (let i = 0; i < 100 && !state.missionComplete; i += 1) {
      state = stepSimulation(state, l7, dtSec);
    }

    const timeAfterWiringSec = state.telemetry.elapsedSec - wiredAtSec;
    assertFiniteState(state);
    expect(state.missionComplete).toBe(true);
    expect(timeAfterWiringSec).toBeLessThan(10);

    const afterBlockObj = evaluateObjectives(state, l7).find(
      (o) => o.id === 'l7-block-rate'
    );
    expect(afterBlockObj?.passed).toBe(true);
    expect(state.telemetry.leakedAttackQps).toBeLessThan(1);
  });

  it('passes B4 promptly even after sitting idle on the blank starter map for 5s before building, and pauses auto-chaos while unwired', () => {
    const b4 = getMissionById('boss-stripe');
    let state = createInitialSimulationState(b4, 'generic', false);
    state = advance(state, b4, 5, 0.1);

    assertFiniteState(state);
    expect(state.missionComplete).toBe(false);
    expect(state.activeChaos).toHaveLength(0);
    expect(state.autoChaosElapsedSec).toBe(0);
    // Cumulative attacks leaked far exceed the old <= 5 threshold after 5s idle
    expect(state.telemetry.totalAttacksLeaked).toBeGreaterThan(500);
    expect(state.telemetry.leakedAttackQps).toBeGreaterThan(100);

    // Also verify auto-chaos remains paused even past intervalSec while edges.length === 0
    const idlePastInterval = advance(state, b4, (b4.autoChaos?.intervalSec ?? 9) + 3, 0.1);
    expect(idlePastInterval.activeChaos).toHaveLength(0);
    expect(idlePastInterval.autoChaosElapsedSec).toBe(0);

    // Simulate manual construction by swapping in the B4 architecture while preserving accumulated telemetry
    const builtNodes = b4.referenceBlueprint.nodes.map(createCityNode);
    const builtEdges = b4.referenceBlueprint.edges.map((e) => ({
      id: `edge-${e.from}__${e.to}`,
      from: e.from,
      to: e.to,
      utilization: 0,
      activePackets: 0,
      severed: false,
    }));

    state = {
      ...state,
      nodes: builtNodes,
      edges: builtEdges,
    };

    const wiredAtSec = state.telemetry.elapsedSec;
    const dtSec = 0.1;
    for (let i = 0; i < 100 && !state.missionComplete; i += 1) {
      state = stepSimulation(state, b4, dtSec);
    }

    const timeAfterWiringSec = state.telemetry.elapsedSec - wiredAtSec;
    assertFiniteState(state);
    expect(state.missionComplete).toBe(true);
    expect(timeAfterWiringSec).toBeLessThan(10);

    const results = evaluateObjectives(state, b4);
    const wafObj = results.find((o) => o.id === 'st-waf');
    expect(wafObj?.passed).toBe(true);
    expect(wafObj?.targetText).toBe('<= 5/s leaked');
    expect(results.every((r) => r.passed)).toBe(true);
  });

  it('allows L3 beginners to pass cleanly with a Tier 1 Cache', () => {
    const l3 = getMissionById('L3');
    let state = createInitialSimulationState(l3, 'generic', false);
    const tier1Cache = createCityNode({
      id: 'l3-cache',
      kind: 'cache',
      gridX: 8,
      gridY: 3,
      tier: 1,
      config: { cacheStrategy: 'cache-aside' },
    });
    const extraEdges = [
      { from: 'l3-app1', to: 'l3-cache' },
      { from: 'l3-app2', to: 'l3-cache' },
      { from: 'l3-app3', to: 'l3-cache' },
      { from: 'l3-app4', to: 'l3-cache' },
      { from: 'l3-cache', to: 'l3-db' },
    ].map((e) => ({
      id: `edge-${e.from}__${e.to}`,
      from: e.from,
      to: e.to,
      utilization: 0,
      activePackets: 0,
      severed: false,
    }));

    state = {
      ...state,
      nodes: [...state.nodes, tier1Cache],
      edges: [...state.edges, ...extraEdges],
    };

    state = advance(state, l3, 6, 0.1);
    assertFiniteState(state);
    expect(state.missionComplete).toBe(true);
    const results = evaluateObjectives(state, l3);
    expect(results.every((r) => r.passed)).toBe(true);
  });
});

describe('Database Level Upgrades & B-Tree vs LSM-Tree Live Numbers', () => {
  it('computes distinct read/write capacity, read/write speed, and hourly cost across Lv 1-3 and B-Tree vs LSM-Tree', () => {
    const sqlLv1Btree = createCityNode({
      id: 'sql1b',
      kind: 'sql_db',
      gridX: 6,
      gridY: 3,
      tier: 1,
      config: { storageEngine: 'b-tree', replicationMode: 'async' },
    });
    const sqlLv1Lsm = createCityNode({
      id: 'sql1l',
      kind: 'sql_db',
      gridX: 6,
      gridY: 3,
      tier: 1,
      config: { storageEngine: 'lsm-tree', replicationMode: 'async' },
    });
    const sqlLv1Sync = createCityNode({
      id: 'sql1s',
      kind: 'sql_db',
      gridX: 6,
      gridY: 3,
      tier: 1,
      config: { storageEngine: 'b-tree', replicationMode: 'sync' },
    });
    const sqlLv2Btree = createCityNode({
      id: 'sql2b',
      kind: 'sql_db',
      gridX: 6,
      gridY: 3,
      tier: 2,
      config: { storageEngine: 'b-tree', replicationMode: 'async' },
    });
    const sqlLv3Lsm = createCityNode({
      id: 'sql3l',
      kind: 'sql_db',
      gridX: 6,
      gridY: 3,
      tier: 3,
      config: { storageEngine: 'lsm-tree', replicationMode: 'async' },
    });

    const p1b = getNodePerformanceProfile(sqlLv1Btree, 'generic');
    const p1l = getNodePerformanceProfile(sqlLv1Lsm, 'generic');
    const p1s = getNodePerformanceProfile(sqlLv1Sync, 'generic');
    const p2b = getNodePerformanceProfile(sqlLv2Btree, 'generic');
    const p3l = getNodePerformanceProfile(sqlLv3Lsm, 'generic');

    // SQL Lv 1 B-tree baseline
    expect(Math.round(p1b.readCapacityQps)).toBe(130);
    expect(Math.round(p1b.writeCapacityQps)).toBe(130);
    expect(Math.round(p1b.readLatencyMs)).toBe(32);
    expect(Math.round(p1b.writeLatencyMs)).toBe(32);
    expect(p1b.hourlyCost).toBeCloseTo(18, 2);

    // SQL Lv 1 LSM-tree: +35% write capacity, -25% write latency, +15% read latency
    expect(Math.round(p1l.readCapacityQps)).toBe(130);
    expect(Math.round(p1l.writeCapacityQps)).toBe(176);
    expect(Math.round(p1l.readLatencyMs)).toBe(37);
    expect(Math.round(p1l.writeLatencyMs)).toBe(24);
    expect(p1l.writeCapacityQps).toBeGreaterThan(p1b.writeCapacityQps);
    expect(p1l.writeLatencyMs).toBeLessThan(p1b.writeLatencyMs);
    expect(p1l.readLatencyMs).toBeGreaterThan(p1b.readLatencyMs);

    // Sync replication adds +12ms to write speed while read speed stays 32ms
    expect(Math.round(p1s.readLatencyMs)).toBe(32);
    expect(Math.round(p1s.writeLatencyMs)).toBe(44);

    // Upgrading Lv 1 -> Lv 2 -> Lv 3 increases capacity & cost and lowers latency
    expect(Math.round(p2b.readCapacityQps)).toBe(228);
    expect(p2b.readLatencyMs).toBeLessThan(p1b.readLatencyMs);
    expect(p2b.hourlyCost).toBeGreaterThan(p1b.hourlyCost);

    expect(Math.round(p3l.readCapacityQps)).toBe(338);
    expect(Math.round(p3l.writeCapacityQps)).toBe(456);
    expect(p3l.writeLatencyMs).toBeLessThan(p1l.writeLatencyMs);
    expect(p3l.hourlyCost).toBeGreaterThan(p2b.hourlyCost);

    // Sharded DB B-tree vs LSM-tree (+25% write capacity, -20% write latency, +15% read latency)
    const shBtree = createCityNode({
      id: 'sh-b',
      kind: 'sharded_db',
      gridX: 8,
      gridY: 3,
      tier: 1,
      config: { storageEngine: 'b-tree', shardMode: 'consistent-hash', shardCount: 4 },
    });
    const shLsm = createCityNode({
      id: 'sh-l',
      kind: 'sharded_db',
      gridX: 8,
      gridY: 3,
      tier: 1,
      config: { storageEngine: 'lsm-tree', shardMode: 'consistent-hash', shardCount: 4 },
    });
    const psb = getNodePerformanceProfile(shBtree, 'generic');
    const psl = getNodePerformanceProfile(shLsm, 'generic');

    expect(Math.round(psb.readCapacityQps)).toBe(650);
    expect(Math.round(psb.writeCapacityQps)).toBe(650);
    expect(Math.round(psl.readCapacityQps)).toBe(650);
    expect(Math.round(psl.writeCapacityQps)).toBe(813);
    expect(psl.writeLatencyMs).toBeLessThan(psb.writeLatencyMs);
    expect(psl.readLatencyMs).toBeGreaterThan(psb.readLatencyMs);
  });

  it('immediately updates load, speed, throughput, uptime, and cost on DB upgrade even when simulation is paused', () => {
    const overloadedMission = makeTestMission({
      id: 'db-upgrade-paused',
      traffic: { read: 110, write: 70 }, // 180 req/s > Lv 1 SQL (130 req/s), fits Lv 2 (227.5 req/s)
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
        { id: 'lb', kind: 'load_balancer', gridX: 2, gridY: 3, tier: 1 },
        { id: 'app1', kind: 'app_server', gridX: 5, gridY: 2, tier: 1 },
        { id: 'app2', kind: 'app_server', gridX: 5, gridY: 4, tier: 1 },
        {
          id: 'db',
          kind: 'sql_db',
          gridX: 9,
          gridY: 3,
          tier: 1,
          config: { storageEngine: 'b-tree', replicationMode: 'async' },
        },
      ],
      edges: [
        { from: 'net', to: 'lb' },
        { from: 'lb', to: 'app1' },
        { from: 'lb', to: 'app2' },
        { from: 'app1', to: 'db' },
        { from: 'app2', to: 'db' },
      ],
    });

    // Run briefly so traffic is flowing, then PAUSE
    let state = advance(
      createInitialSimulationState(overloadedMission, 'generic'),
      overloadedMission,
      2,
      0.1
    );
    state = { ...state, running: false };

    const beforeDb = state.nodes.find((n) => n.id === 'db')!;
    const beforeLoad = beforeDb.loadRatio;
    const beforeDelivered = state.telemetry.deliveredQps;
    const beforeAvail = state.telemetry.availabilityPct;
    const beforeP99 = state.telemetry.p99LatencyMs;
    const beforeCost = state.telemetry.costPerHour;
    const beforeElapsed = state.telemetry.elapsedSec;

    expect(beforeLoad).toBeGreaterThan(1.3);
    expect(beforeAvail).toBeLessThan(85);

    // Upgrade DB Lv 1 -> Lv 2 while PAUSED
    const lv2State = recalculateLiveMetrics(
      {
        ...state,
        nodes: state.nodes.map((n) => (n.id === 'db' ? { ...n, tier: 2 as const } : n)),
      },
      overloadedMission
    );
    const lv2Db = lv2State.nodes.find((n) => n.id === 'db')!;

    expect(lv2State.telemetry.elapsedSec).toBe(beforeElapsed); // paused clock did not advance
    expect(lv2Db.loadRatio).toBeLessThan(beforeLoad - 0.5);
    expect(lv2Db.loadRatio).toBeLessThan(0.85);
    expect(lv2Db.status).toBe('healthy');
    expect(lv2State.telemetry.deliveredQps).toBeGreaterThan(beforeDelivered + 35);
    expect(lv2State.telemetry.availabilityPct).toBeGreaterThan(99);
    expect(lv2State.telemetry.p99LatencyMs).toBeLessThan(beforeP99);
    expect(lv2State.telemetry.costPerHour).toBeGreaterThan(beforeCost);

    // Upgrade DB Lv 2 -> Lv 3 while PAUSED
    const lv3State = recalculateLiveMetrics(
      {
        ...lv2State,
        nodes: lv2State.nodes.map((n) => (n.id === 'db' ? { ...n, tier: 3 as const } : n)),
      },
      overloadedMission
    );
    const lv3Db = lv3State.nodes.find((n) => n.id === 'db')!;

    expect(lv3Db.loadRatio).toBeLessThan(lv2Db.loadRatio);
    expect(lv3State.telemetry.p99LatencyMs).toBeLessThan(lv2State.telemetry.p99LatencyMs);
    expect(lv3State.telemetry.costPerHour).toBeGreaterThan(lv2State.telemetry.costPerHour);
  });

  it('immediately changes live latency and load when toggling B-Tree vs LSM-Tree on both SQL and Sharded DBs', () => {
    // 1. Read-heavy SQL DB: B-tree is faster than LSM-tree
    const readSqlMission = makeTestMission({
      id: 'sql-read-compare',
      traffic: { read: 90 },
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
        { id: 'app', kind: 'app_server', gridX: 4, gridY: 3, tier: 1 },
        { id: 'db', kind: 'sql_db', gridX: 8, gridY: 3, tier: 1, config: { storageEngine: 'b-tree' } },
      ],
      edges: [
        { from: 'net', to: 'app' },
        { from: 'app', to: 'db' },
      ],
    });
    const sqlReadBtree = recalculateLiveMetrics(
      createInitialSimulationState(readSqlMission, 'generic'),
      readSqlMission
    );
    const sqlReadLsm = recalculateLiveMetrics(
      {
        ...sqlReadBtree,
        nodes: sqlReadBtree.nodes.map((n) =>
          n.id === 'db' ? { ...n, config: { ...n.config, storageEngine: 'lsm-tree' } } : n
        ),
      },
      readSqlMission
    );
    expect(sqlReadLsm.telemetry.p50LatencyMs).toBeGreaterThan(sqlReadBtree.telemetry.p50LatencyMs);
    expect(sqlReadLsm.telemetry.p99LatencyMs).toBeGreaterThan(sqlReadBtree.telemetry.p99LatencyMs);

    // 2. Write-heavy SQL DB: LSM-tree is faster AND lower load than B-tree
    const writeSqlMission = makeTestMission({
      id: 'sql-write-compare',
      traffic: { write: 100 },
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
        { id: 'app', kind: 'app_server', gridX: 4, gridY: 3, tier: 1 },
        { id: 'db', kind: 'sql_db', gridX: 8, gridY: 3, tier: 1, config: { storageEngine: 'b-tree' } },
      ],
      edges: [
        { from: 'net', to: 'app' },
        { from: 'app', to: 'db' },
      ],
    });
    const sqlWriteBtree = recalculateLiveMetrics(
      createInitialSimulationState(writeSqlMission, 'generic'),
      writeSqlMission
    );
    const sqlWriteLsm = recalculateLiveMetrics(
      {
        ...sqlWriteBtree,
        nodes: sqlWriteBtree.nodes.map((n) =>
          n.id === 'db' ? { ...n, config: { ...n.config, storageEngine: 'lsm-tree' } } : n
        ),
      },
      writeSqlMission
    );
    expect(sqlWriteLsm.nodes.find((n) => n.id === 'db')!.loadRatio).toBeLessThan(
      sqlWriteBtree.nodes.find((n) => n.id === 'db')!.loadRatio
    );
    expect(sqlWriteLsm.telemetry.p50LatencyMs).toBeLessThan(sqlWriteBtree.telemetry.p50LatencyMs);
    expect(sqlWriteLsm.telemetry.p99LatencyMs).toBeLessThan(sqlWriteBtree.telemetry.p99LatencyMs);

    // 3. Sharded DB (write + payment): LSM-tree lowers load & latency vs B-tree; reads faster on B-tree
    const writeShardMission = makeTestMission({
      id: 'shard-write-compare',
      traffic: { write: 200, payment: 120 },
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
        { id: 'app', kind: 'app_server', gridX: 4, gridY: 3, tier: 3 },
        {
          id: 'sh',
          kind: 'sharded_db',
          gridX: 8,
          gridY: 3,
          tier: 1,
          config: { storageEngine: 'b-tree', shardMode: 'consistent-hash', shardCount: 4 },
        },
      ],
      edges: [
        { from: 'net', to: 'app' },
        { from: 'app', to: 'sh' },
      ],
    });
    const shWriteBtree = recalculateLiveMetrics(
      createInitialSimulationState(writeShardMission, 'generic'),
      writeShardMission
    );
    const shWriteLsm = recalculateLiveMetrics(
      {
        ...shWriteBtree,
        nodes: shWriteBtree.nodes.map((n) =>
          n.id === 'sh' ? { ...n, config: { ...n.config, storageEngine: 'lsm-tree' } } : n
        ),
      },
      writeShardMission
    );
    expect(shWriteLsm.nodes.find((n) => n.id === 'sh')!.loadRatio).toBeLessThan(
      shWriteBtree.nodes.find((n) => n.id === 'sh')!.loadRatio
    );
    expect(shWriteLsm.telemetry.p50LatencyMs).toBeLessThan(shWriteBtree.telemetry.p50LatencyMs);
    expect(shWriteLsm.telemetry.p99LatencyMs).toBeLessThan(shWriteBtree.telemetry.p99LatencyMs);

    const readShardMission = makeTestMission({
      id: 'shard-read-compare',
      traffic: { read: 200 },
      nodes: writeShardMission.starterNodes,
      edges: writeShardMission.starterEdges,
    });
    const shReadBtree = recalculateLiveMetrics(
      createInitialSimulationState(readShardMission, 'generic'),
      readShardMission
    );
    const shReadLsm = recalculateLiveMetrics(
      {
        ...shReadBtree,
        nodes: shReadBtree.nodes.map((n) =>
          n.id === 'sh' ? { ...n, config: { ...n.config, storageEngine: 'lsm-tree' } } : n
        ),
      },
      readShardMission
    );
    expect(shReadLsm.telemetry.p50LatencyMs).toBeGreaterThan(shReadBtree.telemetry.p50LatencyMs);
  });

  it('never permanently bricks overloaded components and auto-reboots crashed nodes without manual Fix Now clicks', () => {
    const overloadMission = makeTestMission({
      id: 'no-manual-fix',
      traffic: { read: 260, write: 40 }, // 300 req/s > 140 req/s App Server capacity
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 3, locked: true },
        { id: 'app', kind: 'app_server', gridX: 4, gridY: 3, tier: 1 },
        { id: 'db', kind: 'sql_db', gridX: 8, gridY: 3, tier: 3 },
      ],
      edges: [
        { from: 'net', to: 'app' },
        { from: 'app', to: 'db' },
      ],
    });

    // Sustain heavy overload for 20s without a Health Monitor
    const stressed = advance(
      createInitialSimulationState(overloadMission, 'generic'),
      overloadMission,
      20,
      0.1
    );
    const overloadedApp = stressed.nodes.find((n) => n.id === 'app')!;
    expect(overloadedApp.status).toBe('stressed');
    expect(overloadedApp.health).toBeGreaterThanOrEqual(40);

    // Relieve load by upgrading App Server to Lv 3 (capacity 336 req/s > 300 req/s) — recovers automatically!
    const relieved = advance(
      {
        ...stressed,
        nodes: stressed.nodes.map((n) => (n.id === 'app' ? { ...n, tier: 3 as const } : n)),
      },
      overloadMission,
      8,
      0.1
    );
    const recoveredApp = relieved.nodes.find((n) => n.id === 'app')!;
    expect(recoveredApp.status).toBe('healthy');
    expect(recoveredApp.health).toBe(100);

    // Trigger a live node_crash without any Health Monitor — still auto-reboots cleanly
    const crashed = triggerChaosEvent(relieved, 'node_crash');
    const victimId = crashed.activeChaos[0]?.targetNodeId!;
    expect(crashed.nodes.find((n) => n.id === victimId)?.status).toBe('down');

    const rebooted = advance(crashed, overloadMission, 10, 0.1);
    const afterReboot = rebooted.nodes.find((n) => n.id === victimId)!;
    expect(afterReboot.status).toBe('healthy');
    expect(afterReboot.health).toBe(100);
  });

  it('routes reads and writes cleanly through Shard Router and honors proxy-router vs smart-client trade-offs', () => {
    const routerMission = makeTestMission({
      id: 'shard-router-test',
      traffic: { read: 240, write: 260 },
      nodes: [
        { id: 'net', kind: 'internet', gridX: 0, gridY: 4, locked: true },
        { id: 'lb', kind: 'load_balancer', gridX: 2, gridY: 4, tier: 1 },
        { id: 'app1', kind: 'app_server', gridX: 4, gridY: 2, tier: 2 },
        { id: 'app2', kind: 'app_server', gridX: 4, gridY: 6, tier: 2 },
        { id: 'cache', kind: 'cache', gridX: 6, gridY: 2, tier: 1 },
        {
          id: 'router',
          kind: 'shard_router',
          gridX: 8,
          gridY: 4,
          tier: 1,
          config: { shardRouterMode: 'proxy-router' },
        },
        { id: 's1', kind: 'sharded_db', gridX: 10, gridY: 2, tier: 1 },
        { id: 's2', kind: 'sharded_db', gridX: 10, gridY: 6, tier: 1 },
      ],
      edges: [
        { from: 'net', to: 'lb' },
        { from: 'lb', to: 'app1' },
        { from: 'lb', to: 'app2' },
        { from: 'app1', to: 'cache' },
        { from: 'app2', to: 'cache' },
        { from: 'app1', to: 'router' },
        { from: 'app2', to: 'router' },
        { from: 'cache', to: 'router' },
        { from: 'router', to: 's1' },
        { from: 'router', to: 's2' },
      ],
    });

    const proxyState = advance(
      createInitialSimulationState(routerMission, 'generic'),
      routerMission,
      4,
      0.1
    );
    const proxyRouter = proxyState.nodes.find((n) => n.id === 'router')!;
    const shard1 = proxyState.nodes.find((n) => n.id === 's1')!;
    const shard2 = proxyState.nodes.find((n) => n.id === 's2')!;

    expect(proxyState.telemetry.availabilityPct).toBeGreaterThanOrEqual(99);
    expect(proxyRouter.loadRatio).toBeGreaterThan(0.15);
    expect(shard1.loadRatio).toBeGreaterThan(0.1);
    expect(shard2.loadRatio).toBeGreaterThan(0.1);

    const smartState = advance(
      {
        ...createInitialSimulationState(routerMission, 'generic'),
        nodes: createInitialSimulationState(routerMission, 'generic').nodes.map((n) =>
          n.id === 'router'
            ? { ...n, config: { ...n.config, shardRouterMode: 'smart-client' as const } }
            : n
        ),
      },
      routerMission,
      4,
      0.1
    );

    expect(smartState.telemetry.costPerHour).toBeLessThan(proxyState.telemetry.costPerHour);
    expect(smartState.telemetry.p50LatencyMs).toBeLessThan(proxyState.telemetry.p50LatencyMs);
    expect(smartState.nodes.find((n) => n.id === 'router')!.loadRatio).toBeLessThan(
      proxyRouter.loadRatio
    );
  });
});
