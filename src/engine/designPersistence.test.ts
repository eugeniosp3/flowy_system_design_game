import { describe, expect, it, vi } from 'vitest';
import { ALL_MISSIONS, getMissionById } from '../data/missions';
import {
  applyBlueprintToState,
  createCityNode,
  createInitialSimulationState,
  stepSimulation,
  triggerChaosEvent,
} from './simulation';
import {
  APP_STORAGE_KEYS,
  clampGridDimensions,
  clearAllAppStorage,
  clearAllSavedDesigns,
  clearMissionDesign,
  computeMinGridForNodes,
  createRestoredSimulationState,
  DEFAULT_GRID_SIZE,
  extractMissionDesign,
  hasAnySavedDesign,
  loadGridSize,
  loadMissionDesign,
  loadMobileLessonSeen,
  MOBILE_LESSON_SEEN_STORAGE_KEY,
  SAVED_DESIGNS_SCHEMA_VERSION,
  SAVED_DESIGNS_STORAGE_KEY,
  saveGridSize,
  saveMissionDesign,
  saveMobileLessonSeen,
  shouldStartLessonRailCollapsed,
  validateMissionDesign,
  type StorageLike,
} from './designPersistence';
import type { SimulationState, TrafficMix } from '../types/game';

class MemoryStorage implements StorageLike {
  private readonly store = new Map<string, string>();
  public setItemCalls = 0;

  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) ?? null) : null;
  }

  setItem(key: string, value: string): void {
    this.setItemCalls += 1;
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  raw(key: string): string | null {
    return this.getItem(key);
  }
}

describe('Design Persistence', () => {
  it('saves and restores per-mission layout, wires, tiers, labels, and node configurations across switches and reloads', () => {
    const storage = new MemoryStorage();
    const l1 = getMissionById('L1');
    const l2 = getMissionById('L2');

    // Build custom L1 layout with upgraded tier + non-default SQL & App configs
    const l1State = createInitialSimulationState(l1, 'generic', false);
    const l1App = createCityNode({
      id: 'l1-custom-app',
      kind: 'app_server',
      gridX: 5,
      gridY: 4,
      tier: 2,
      label: 'Custom API',
      config: { computeMode: 'serverless' },
    });
    const l1Db = createCityNode({
      id: 'l1-custom-db',
      kind: 'sql_db',
      gridX: 9,
      gridY: 2,
      tier: 3,
      config: { storageEngine: 'lsm-tree', replicationMode: 'sync' },
    });
    const l1Edited: SimulationState = {
      ...l1State,
      nodes: [...l1State.nodes, l1App, l1Db],
      edges: [
        {
          id: 'edge-l1-net__l1-custom-app',
          from: 'l1-net',
          to: 'l1-custom-app',
          utilization: 0.7,
          activePackets: 9,
        },
        {
          id: 'edge-l1-custom-app__l1-custom-db',
          from: 'l1-custom-app',
          to: 'l1-custom-db',
          utilization: 0.5,
          activePackets: 4,
        },
      ],
    };

    expect(saveMissionDesign(l1, l1Edited, storage)).toBe(true);

    // Build independent L2 layout with L4 LB mode
    const l2Base = createInitialSimulationState(l2, 'aws', false);
    const l2Lb = createCityNode({
      id: 'l2-custom-lb',
      kind: 'load_balancer',
      gridX: 5,
      gridY: 2,
      tier: 2,
      config: { lbMode: 'l4-network' },
    });
    const l2Edited: SimulationState = {
      ...l2Base,
      nodes: [...l2Base.nodes, l2Lb],
      edges: [
        ...l2Base.edges,
        {
          id: 'edge-l2-net__l2-custom-lb',
          from: l2.starterNodes[0].id,
          to: 'l2-custom-lb',
          utilization: 0,
          activePackets: 0,
        },
      ],
    };
    expect(saveMissionDesign(l2, l2Edited, storage)).toBe(true);

    // Restore L1 under a different cloud provider (simulating reload/switch)
    const restoredL1 = createRestoredSimulationState(l1, 'aws', storage);
    expect(restoredL1.restored).toBe(true);
    expect(restoredL1.state.cloudProvider).toBe('aws');
    expect(restoredL1.state.nodes.map((n) => n.id)).toEqual([
      'l1-net',
      'l1-custom-app',
      'l1-custom-db',
    ]);

    const restoredApp = restoredL1.state.nodes.find((n) => n.id === 'l1-custom-app');
    expect(restoredApp).toMatchObject({
      kind: 'app_server',
      gridX: 5,
      gridY: 4,
      tier: 2,
      label: 'Custom API',
      health: 100,
      status: 'healthy',
      config: { computeMode: 'serverless' },
    });

    const restoredDb = restoredL1.state.nodes.find((n) => n.id === 'l1-custom-db');
    expect(restoredDb).toMatchObject({
      kind: 'sql_db',
      gridX: 9,
      gridY: 2,
      tier: 3,
      config: { storageEngine: 'lsm-tree', replicationMode: 'sync' },
    });

    expect(restoredL1.state.edges.map((e) => ({ from: e.from, to: e.to }))).toEqual([
      { from: 'l1-net', to: 'l1-custom-app' },
      { from: 'l1-custom-app', to: 'l1-custom-db' },
    ]);
    expect(restoredL1.state.telemetry.costPerHour).toBeGreaterThan(0);

    // L2 remained independently saved and restores its L4 LB config
    const restoredL2 = createRestoredSimulationState(l2, 'generic', storage);
    expect(restoredL2.restored).toBe(true);
    const restoredLb = restoredL2.state.nodes.find((n) => n.id === 'l2-custom-lb');
    expect(restoredLb?.config.lbMode).toBe('l4-network');
    expect(restoredLb?.tier).toBe(2);

    // Unedited mission falls back to starter layout with restored: false
    const l3 = getMissionById('L3');
    const restoredL3 = createRestoredSimulationState(l3, 'generic', storage);
    expect(restoredL3.restored).toBe(false);
    expect(restoredL3.state.nodes.map((n) => n.id)).toEqual(
      l3.starterNodes.map((n) => n.id)
    );
  });

  it('saves and restores every NodeConfig field and custom sandbox traffic mix (including high estimator QPS)', () => {
    const storage = new MemoryStorage();
    const sandbox = getMissionById('sandbox');
    const base = createInitialSimulationState(sandbox, 'generic', false);
    const bpState = applyBlueprintToState(base, sandbox.referenceBlueprint);

    // Customize multiple variant/config fields across different node kinds
    const customizedNodes = bpState.nodes.map((node) => {
      switch (node.kind) {
        case 'load_balancer':
          return { ...node, config: { ...node.config, lbMode: 'l4-network' as const } };
        case 'queue':
          return { ...node, config: { ...node.config, queueMode: 'event-log' as const } };
        case 'gateway':
          return {
            ...node,
            config: {
              ...node.config,
              gatewayMode: 'sliding-window' as const,
              rateLimitRps: 1200,
            },
          };
        case 'sharded_db':
          return {
            ...node,
            config: {
              ...node.config,
              shardMode: 'key-range' as const,
              shardCount: 16,
              storageEngine: 'lsm-tree' as const,
            },
          };
        case 'chunker':
          return {
            ...node,
            config: {
              ...node.config,
              chunkMode: 'gop-video' as const,
              chunkFactor: 6,
            },
          };
        case 'cache':
          return {
            ...node,
            config: { ...node.config, cacheStrategy: 'read-through' as const },
          };
        default:
          return node;
      }
    });

    // Includes 1M DAU graduation-exercise peak QPS (~1,158 req/s)
    const customMix: TrafficMix = {
      read: 1043,
      write: 115,
      static: 320,
      freight_truck: 18,
      realtime: 45,
      celebrity: 60,
      payment: 25,
      attack: 40,
    };

    const edited: SimulationState = {
      ...bpState,
      nodes: customizedNodes,
      sandboxTraffic: customMix,
    };

    expect(saveMissionDesign(sandbox, edited, storage)).toBe(true);

    const restored = createRestoredSimulationState(sandbox, 'gcp', storage);
    expect(restored.restored).toBe(true);
    expect(restored.state.sandboxTraffic).toEqual(customMix);

    expect(
      restored.state.nodes.find((n) => n.kind === 'load_balancer')?.config.lbMode
    ).toBe('l4-network');
    expect(
      restored.state.nodes.find((n) => n.kind === 'queue')?.config.queueMode
    ).toBe('event-log');
    expect(
      restored.state.nodes.find((n) => n.kind === 'gateway')?.config
    ).toMatchObject({
      gatewayMode: 'sliding-window',
      rateLimitRps: 1200,
    });
    expect(
      restored.state.nodes.find((n) => n.kind === 'sharded_db')?.config
    ).toMatchObject({
      shardMode: 'key-range',
      shardCount: 16,
      storageEngine: 'lsm-tree',
    });
    expect(
      restored.state.nodes.find((n) => n.kind === 'chunker')?.config
    ).toMatchObject({
      chunkMode: 'gop-video',
      chunkFactor: 6,
    });
    expect(
      restored.state.nodes.find((n) => n.kind === 'cache')?.config.cacheStrategy
    ).toBe('read-through');
  });

  it('does not persist sandboxTraffic for non-sandbox missions', () => {
    const storage = new MemoryStorage();
    const l1 = getMissionById('L1');
    const state = createInitialSimulationState(l1, 'generic', true);
    const mutated: SimulationState = {
      ...state,
      sandboxTraffic: { ...state.sandboxTraffic, read: 9999 },
    };

    expect(saveMissionDesign(l1, mutated, storage)).toBe(true);
    const loaded = loadMissionDesign(l1, storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.sandboxTraffic).toBeUndefined();

    const restored = createRestoredSimulationState(l1, 'generic', storage);
    expect(restored.state.sandboxTraffic).toEqual(l1.traffic);
  });

  it('strips transient simulation and chaos failure state on save and on load', () => {
    const storage = new MemoryStorage();
    const l9 = getMissionById('L9');
    let state = createInitialSimulationState(l9, 'generic', true);

    // Trigger live chaos + tick simulation to produce crashed nodes, severed wires, packets, bursts
    state = triggerChaosEvent(state, 'node_crash');
    state = triggerChaosEvent(state, 'region_brownout');
    state = triggerChaosEvent(state, 'ddos_wave');
    for (let i = 0; i < 15; i += 1) {
      state = stepSimulation(state, l9, 0.1);
    }

    // Explicitly mark a node down/repairing and an edge severed to guarantee coverage
    const failingState: SimulationState = {
      ...state,
      nodes: state.nodes.map((node, idx) =>
        idx === 1
          ? {
              ...node,
              health: 0,
              status: 'down',
              loadRatio: 1.9,
              queueDepth: 48,
              droppedCount: 250,
              repairProgress: 0.35,
              pulseIntensity: 1,
            }
          : node
      ),
      edges: state.edges.map((edge, idx) =>
        idx === 0
          ? { ...edge, severed: true, utilization: 0.98, activePackets: 22 }
          : edge
      ),
    };

    expect(saveMissionDesign(l9, failingState, storage)).toBe(true);

    // Stored JSON must contain zero transient failure keys
    const rawJson = storage.raw(SAVED_DESIGNS_STORAGE_KEY) ?? '';
    expect(rawJson).not.toContain('"status"');
    expect(rawJson).not.toContain('"health"');
    expect(rawJson).not.toContain('"severed"');
    expect(rawJson).not.toContain('"activeChaos"');
    expect(rawJson).not.toContain('"loadRatio"');
    expect(rawJson).not.toContain('"droppedCount"');
    expect(rawJson).not.toContain('"repairProgress"');

    // Even if tampered raw JSON re-introduces transient failure properties, restore ignores them
    const parsed = JSON.parse(rawJson);
    parsed.designs[l9.id].nodes[1].status = 'down';
    parsed.designs[l9.id].nodes[1].health = 0;
    parsed.designs[l9.id].edges[0].severed = true;
    parsed.designs[l9.id].activeChaos = [{ id: 'c1', type: 'node_crash' }];
    storage.setItem(SAVED_DESIGNS_STORAGE_KEY, JSON.stringify(parsed));

    const restored = createRestoredSimulationState(l9, 'generic', storage);
    expect(restored.restored).toBe(true);
    expect(restored.state.activeChaos).toEqual([]);
    expect(restored.state.packets).toEqual([]);
    expect(restored.state.bursts).toEqual([]);
    expect(restored.state.chaosSurvivedCount).toBe(0);
    expect(restored.state.sustainProgressSec).toBe(0);
    expect(restored.state.missionComplete).toBe(false);
    expect(restored.state.telemetry.activeFaults).toBe(0);

    for (const node of restored.state.nodes) {
      expect(node.status).toBe('healthy');
      expect(node.health).toBe(100);
      expect(node.loadRatio).toBe(0);
      expect(node.queueDepth).toBe(0);
      expect(node.droppedCount).toBe(0);
      expect(node.repairProgress).toBe(0);
    }
    for (const edge of restored.state.edges) {
      expect(edge.severed).toBe(false);
      expect(edge.utilization).toBe(0);
      expect(edge.activePackets).toBe(0);
    }
  });

  it('clears only the targeted mission design on explicit reset and restores starter defaults afterwards', () => {
    const storage = new MemoryStorage();
    const l1 = getMissionById('L1');
    const sandbox = getMissionById('sandbox');

    const l1Saved = createInitialSimulationState(l1, 'generic', true);
    const sbBase = createInitialSimulationState(sandbox, 'generic', true);
    const sbEdited: SimulationState = {
      ...sbBase,
      sandboxTraffic: { ...sbBase.sandboxTraffic, read: 777, attack: 99 },
    };

    expect(saveMissionDesign(l1, l1Saved, storage)).toBe(true);
    expect(saveMissionDesign(sandbox, sbEdited, storage)).toBe(true);
    expect(hasAnySavedDesign(ALL_MISSIONS, storage)).toBe(true);

    // Reset Sandbox only: L1 must stay saved
    expect(clearMissionDesign(sandbox.id, storage)).toBe(true);

    const sbAfterReset = createRestoredSimulationState(sandbox, 'generic', storage);
    expect(sbAfterReset.restored).toBe(false);
    expect(sbAfterReset.state.nodes.map((n) => n.id)).toEqual(
      sandbox.starterNodes.map((n) => n.id)
    );
    expect(sbAfterReset.state.sandboxTraffic).toEqual(sandbox.traffic);

    const l1StillSaved = createRestoredSimulationState(l1, 'generic', storage);
    expect(l1StillSaved.restored).toBe(true);
    expect(l1StillSaved.state.nodes.length).toBe(l1.referenceBlueprint.nodes.length);

    // Reset L1 too: storage key should be removed completely
    expect(clearMissionDesign(l1.id, storage)).toBe(true);
    expect(storage.raw(SAVED_DESIGNS_STORAGE_KEY)).toBeNull();
    expect(hasAnySavedDesign(ALL_MISSIONS, storage)).toBe(false);

    const l1AfterReset = createRestoredSimulationState(l1, 'generic', storage);
    expect(l1AfterReset.restored).toBe(false);
    expect(l1AfterReset.state.nodes.map((n) => n.id)).toEqual(
      l1.starterNodes.map((n) => n.id)
    );
  });

  it('round-trips starter and reference blueprints cleanly for every mission in ALL_MISSIONS', () => {
    for (const mission of ALL_MISSIONS) {
      const storage = new MemoryStorage();

      const starterState = createInitialSimulationState(mission, 'generic', false);
      expect(extractMissionDesign(mission, starterState)).not.toBeNull();
      expect(saveMissionDesign(mission, starterState, storage)).toBe(true);
      const restoredStarter = createRestoredSimulationState(
        mission,
        'generic',
        storage
      );
      expect(restoredStarter.restored).toBe(true);
      expect(restoredStarter.state.nodes.length).toBe(mission.starterNodes.length);
      expect(restoredStarter.state.edges.length).toBe(mission.starterEdges.length);

      const bpState = createInitialSimulationState(mission, 'generic', true);
      expect(extractMissionDesign(mission, bpState)).not.toBeNull();
      expect(saveMissionDesign(mission, bpState, storage)).toBe(true);
      const restoredBp = createRestoredSimulationState(mission, 'generic', storage);
      expect(restoredBp.restored).toBe(true);
      expect(restoredBp.state.nodes.length).toBe(
        mission.referenceBlueprint.nodes.length
      );
      expect(restoredBp.state.edges.length).toBe(
        mission.referenceBlueprint.edges.length
      );
    }
  });

  it('keeps a moved traffic source protected and connected after reload', () => {
    const mission = getMissionById('L1');
    const storage = new MemoryStorage();
    const state = createInitialSimulationState(mission, 'generic', false);
    const source = state.nodes[0];
    source.gridX += 1;
    state.nodes.push(createCityNode({ id: 'app', kind: 'app_server', gridX: 6, gridY: 3 }));
    state.edges.push({ id: 'link', from: source.id, to: 'app', utilization: 0, activePackets: 0 });
    expect(saveMissionDesign(mission, state, storage)).toBe(true);
    const restored = loadMissionDesign(mission, storage);
    expect(restored?.nodes[0]).toMatchObject({ id: source.id, gridX: source.gridX, locked: true });
    expect(restored?.edges[0]).toMatchObject({ from: source.id, to: 'app' });
  });

  it('guards against corrupt JSON, wrong versions, prototype pollution, and invalid mission saves', () => {
    const storage = new MemoryStorage();
    const l1 = getMissionById('L1');
    const l2 = getMissionById('L2');
    const sandbox = getMissionById('sandbox');

    // Corrupt JSON
    storage.setItem(SAVED_DESIGNS_STORAGE_KEY, '{invalid-json');
    expect(loadMissionDesign(l1, storage)).toBeNull();
    expect(createRestoredSimulationState(l1, 'generic', storage).restored).toBe(false);

    // Unsupported version
    storage.setItem(
      SAVED_DESIGNS_STORAGE_KEY,
      JSON.stringify({ version: 99, designs: { [l1.id]: { nodes: [], edges: [] } } })
    );
    expect(loadMissionDesign(l1, storage)).toBeNull();

    // Prototype pollution keys do not break reads
    storage.setItem(
      SAVED_DESIGNS_STORAGE_KEY,
      '{"version":1,"designs":{"__proto__":{"polluted":true},"constructor":{}}}'
    );
    expect(loadMissionDesign(l1, storage)).toBeNull();
    expect(hasAnySavedDesign(ALL_MISSIONS, storage)).toBe(false);

    const validL1 = extractMissionDesign(
      l1,
      createInitialSimulationState(l1, 'generic', true)
    )!;

    // Collection of invalid L1 payloads
    const invalidL1Cases: Array<{ name: string; payload: unknown }> = [
      { name: 'empty nodes', payload: { nodes: [], edges: [] } },
      {
        name: 'missing locked starter node',
        payload: {
          nodes: [{ id: 'app-1', kind: 'app_server', gridX: 4, gridY: 3, tier: 1 }],
          edges: [],
        },
      },
      {
        name: 'locked starter unlocked',
        payload: {
          nodes: [{ ...l1.starterNodes[0], locked: false }],
          edges: [],
        },
      },
      {
        name: 'non-starter node claiming locked',
        payload: {
          nodes: [
            l1.starterNodes[0],
            { id: 'app-1', kind: 'app_server', gridX: 5, gridY: 3, locked: true },
          ],
          edges: [],
        },
      },
      {
        name: 'out-of-bounds coordinates',
        payload: {
          nodes: [
            l1.starterNodes[0],
            { id: 'app-1', kind: 'app_server', gridX: l1.gridCols, gridY: 3 },
          ],
          edges: [],
        },
      },
      {
        name: 'fractional coordinates',
        payload: {
          nodes: [
            l1.starterNodes[0],
            { id: 'app-1', kind: 'app_server', gridX: 3.5, gridY: 3 },
          ],
          edges: [],
        },
      },
      {
        name: 'overlapping cell coordinates',
        payload: {
          nodes: [
            l1.starterNodes[0],
            { id: 'app-1', kind: 'app_server', gridX: 5, gridY: 3 },
            { id: 'db-1', kind: 'sql_db', gridX: 5, gridY: 3 },
          ],
          edges: [],
        },
      },
      {
        name: 'duplicate node IDs',
        payload: {
          nodes: [
            l1.starterNodes[0],
            { id: 'dup', kind: 'app_server', gridX: 5, gridY: 3 },
            { id: 'dup', kind: 'sql_db', gridX: 6, gridY: 3 },
          ],
          edges: [],
        },
      },
      {
        name: 'unknown node kind',
        payload: {
          nodes: [
            l1.starterNodes[0],
            { id: 'x', kind: 'toString', gridX: 5, gridY: 3 },
          ],
          edges: [],
        },
      },
      {
        name: 'disallowed node kind for L1',
        payload: {
          nodes: [
            l1.starterNodes[0],
            { id: 'x', kind: 'sharded_db', gridX: 5, gridY: 3 },
          ],
          edges: [],
        },
      },
      {
        name: 'placement cap exceeded (3 DNS when max is 2)',
        payload: {
          nodes: [
            l1.starterNodes[0],
            { id: 'd1', kind: 'dns', gridX: 2, gridY: 1 },
            { id: 'd2', kind: 'dns', gridX: 3, gridY: 1 },
            { id: 'd3', kind: 'dns', gridX: 4, gridY: 1 },
          ],
          edges: [],
        },
      },
      {
        name: 'invalid tier',
        payload: {
          nodes: [
            l1.starterNodes[0],
            { id: 'app-1', kind: 'app_server', gridX: 5, gridY: 3, tier: 4 },
          ],
          edges: [],
        },
      },
      {
        name: 'source node with tier > 1',
        payload: {
          nodes: [{ ...l1.starterNodes[0], tier: 2 }],
          edges: [],
        },
      },
      {
        name: 'invalid node config enum',
        payload: {
          nodes: [
            l1.starterNodes[0],
            {
              id: 'db-1',
              kind: 'sql_db',
              gridX: 5,
              gridY: 3,
              config: { storageEngine: 'quantum-tree' },
            },
          ],
          edges: [],
        },
      },
      {
        name: 'invalid node config numeric field',
        payload: {
          nodes: [
            l1.starterNodes[0],
            {
              id: 'db-1',
              kind: 'sql_db',
              gridX: 5,
              gridY: 3,
              config: { shardCount: -2 },
            },
          ],
          edges: [],
        },
      },
      {
        name: 'dangling edge',
        payload: {
          nodes: validL1.nodes,
          edges: [{ from: 'l1-net', to: 'non-existent-node' }],
        },
      },
      {
        name: 'self-loop edge',
        payload: {
          nodes: validL1.nodes,
          edges: [{ from: 'l1-net', to: 'l1-net' }],
        },
      },
      {
        name: 'duplicate edge',
        payload: {
          nodes: validL1.nodes,
          edges: [
            { from: 'l1-net', to: 'l1-dns' },
            { from: 'l1-net', to: 'l1-dns' },
          ],
        },
      },
    ];

    for (const testCase of invalidL1Cases) {
      expect(validateMissionDesign(testCase.payload, l1), testCase.name).toBeNull();
    }

    // Invalid sandbox traffic mixes
    const validSb = extractMissionDesign(
      sandbox,
      createInitialSimulationState(sandbox, 'generic', false)
    )!;
    expect(
      validateMissionDesign(
        {
          ...validSb,
          sandboxTraffic: { ...sandbox.traffic, read: -10 },
        },
        sandbox
      )
    ).toBeNull();
    expect(
      validateMissionDesign(
        {
          ...validSb,
          sandboxTraffic: { ...sandbox.traffic, write: Number.NaN },
        },
        sandbox
      )
    ).toBeNull();
    expect(
      validateMissionDesign(
        {
          ...validSb,
          sandboxTraffic: { read: 50 }, // missing channels
        },
        sandbox
      )
    ).toBeNull();

    // Corrupt entry for L2 must NOT break restoring valid L1
    storage.setItem(
      SAVED_DESIGNS_STORAGE_KEY,
      JSON.stringify({
        version: SAVED_DESIGNS_SCHEMA_VERSION,
        designs: {
          [l1.id]: validL1,
          [l2.id]: { nodes: [{ id: 'bad', kind: 'unknown', gridX: -1, gridY: 0 }], edges: [] },
        },
      })
    );
    expect(createRestoredSimulationState(l1, 'generic', storage).restored).toBe(true);
    expect(createRestoredSimulationState(l2, 'generic', storage).restored).toBe(false);

    // Attempting to save an invalid design returns false and does not overwrite valid save
    const callsBeforeInvalidSave = storage.setItemCalls;
    const invalidState: SimulationState = {
      ...createInitialSimulationState(l1, 'generic', false),
      nodes: [], // missing locked internet source
    };
    expect(saveMissionDesign(l1, invalidState, storage)).toBe(false);
    expect(storage.setItemCalls).toBe(callsBeforeInvalidSave);
    expect(loadMissionDesign(l1, storage)).not.toBeNull();
  });

  it('handles storage exceptions gracefully without throwing and never writes during read/restore or ticks', () => {
    const l1 = getMissionById('L1');
    const throwingStorage: StorageLike = {
      getItem: vi.fn(() => {
        throw new Error('SecurityError');
      }),
      setItem: vi.fn(() => {
        throw new Error('QuotaExceededError');
      }),
      removeItem: vi.fn(() => {
        throw new Error('SecurityError');
      }),
    };

    expect(loadMissionDesign(l1, throwingStorage)).toBeNull();
    expect(
      saveMissionDesign(
        l1,
        createInitialSimulationState(l1, 'generic', false),
        throwingStorage
      )
    ).toBe(false);
    expect(clearMissionDesign(l1.id, throwingStorage)).toBe(false);
    expect(createRestoredSimulationState(l1, 'generic', throwingStorage).restored).toBe(
      false
    );

    // Reading/restoring + running simulation ticks performs zero storage writes
    const cleanStorage = new MemoryStorage();
    const initial = createRestoredSimulationState(l1, 'generic', cleanStorage);
    let working = initial.state;
    for (let i = 0; i < 50; i += 1) {
      working = stepSimulation(working, l1, 0.04);
    }
    expect(cleanStorage.setItemCalls).toBe(0);
    expect(working.telemetry.elapsedSec).toBeGreaterThan(0);
  });

  it('opens the lesson rail initially on first-time small screens and collapses for returning mobile learners', () => {
    const storage = new MemoryStorage();

    // First-time small screen: rail MUST start open (collapsed = false)
    expect(loadMobileLessonSeen(storage)).toBe(false);
    expect(
      shouldStartLessonRailCollapsed({
        isDesktopDock: false,
        completedMissionCount: 0,
        hasSavedDesign: false,
        mobileLessonSeen: loadMobileLessonSeen(storage),
      })
    ).toBe(false);

    // After closing drawer on mobile, subsequent loads start collapsed on canvas
    saveMobileLessonSeen(true, storage);
    expect(storage.raw(MOBILE_LESSON_SEEN_STORAGE_KEY)).toBe('true');
    expect(loadMobileLessonSeen(storage)).toBe(true);
    expect(
      shouldStartLessonRailCollapsed({
        isDesktopDock: false,
        completedMissionCount: 0,
        hasSavedDesign: false,
        mobileLessonSeen: loadMobileLessonSeen(storage),
      })
    ).toBe(true);

    // Returning mobile learner with a saved design or completed lesson starts collapsed
    expect(
      shouldStartLessonRailCollapsed({
        isDesktopDock: false,
        completedMissionCount: 0,
        hasSavedDesign: true,
        mobileLessonSeen: false,
      })
    ).toBe(true);
    expect(
      shouldStartLessonRailCollapsed({
        isDesktopDock: false,
        completedMissionCount: 1,
        hasSavedDesign: false,
        mobileLessonSeen: false,
      })
    ).toBe(true);

    // Desktop always starts open
    expect(
      shouldStartLessonRailCollapsed({
        isDesktopDock: true,
        completedMissionCount: 5,
        hasSavedDesign: true,
        mobileLessonSeen: true,
      })
    ).toBe(false);

    // Clearing seen flag works cleanly
    saveMobileLessonSeen(false, storage);
    expect(loadMobileLessonSeen(storage)).toBe(false);
  });

  it('clears all persisted app state, saved designs, and legacy strata.* keys without touching unrelated storage', () => {
    const map = new Map<string, string>();
    const enumerableStorage: StorageLike & { readonly length: number; key(index: number): string | null } = {
      get length() {
        return map.size;
      },
      key(index: number) {
        return Array.from(map.keys())[index] ?? null;
      },
      getItem(key: string) {
        return map.has(key) ? (map.get(key) ?? null) : null;
      },
      setItem(key: string, value: string) {
        map.set(key, value);
      },
      removeItem(key: string) {
        map.delete(key);
      },
    };

    const l1 = getMissionById('L1');
    const l2 = getMissionById('L2');
    saveMissionDesign(l1, createInitialSimulationState(l1, 'aws', false), enumerableStorage);
    saveMissionDesign(l2, createInitialSimulationState(l2, 'aws', false), enumerableStorage);
    saveMobileLessonSeen(true, enumerableStorage);
    enumerableStorage.setItem(APP_STORAGE_KEYS.completedMissionIds, JSON.stringify(['L1', 'L2']));
    enumerableStorage.setItem(APP_STORAGE_KEYS.cloudProvider, 'aws');
    enumerableStorage.setItem(APP_STORAGE_KEYS.currentMissionId, 'L2');
    enumerableStorage.setItem(APP_STORAGE_KEYS.soundEnabled, 'false');
    enumerableStorage.setItem(APP_STORAGE_KEYS.theme, 'light');
    enumerableStorage.setItem('strata.legacyFlag.v0', '1');
    enumerableStorage.setItem('unrelated.preference', 'keep-me');

    expect(hasAnySavedDesign(ALL_MISSIONS, enumerableStorage)).toBe(true);
    expect(clearAllSavedDesigns(enumerableStorage)).toBe(true);
    expect(hasAnySavedDesign(ALL_MISSIONS, enumerableStorage)).toBe(false);
    expect(enumerableStorage.getItem(APP_STORAGE_KEYS.cloudProvider)).toBe('aws');

    // Re-save a design and verify clearAllAppStorage wipes every strata.* entry
    saveMissionDesign(l1, createInitialSimulationState(l1, 'aws', false), enumerableStorage);
    expect(clearAllAppStorage(enumerableStorage)).toBe(true);

    for (const key of [
      ...Object.values(APP_STORAGE_KEYS),
      SAVED_DESIGNS_STORAGE_KEY,
      MOBILE_LESSON_SEEN_STORAGE_KEY,
      'strata.legacyFlag.v0',
    ]) {
      expect(enumerableStorage.getItem(key)).toBeNull();
    }
    expect(enumerableStorage.getItem('unrelated.preference')).toBe('keep-me');
    expect(hasAnySavedDesign(ALL_MISSIONS, enumerableStorage)).toBe(false);
    expect(loadMobileLessonSeen(enumerableStorage)).toBe(false);
    expect(
      shouldStartLessonRailCollapsed({
        isDesktopDock: false,
        completedMissionCount: 0,
        hasSavedDesign: hasAnySavedDesign(ALL_MISSIONS, enumerableStorage),
        mobileLessonSeen: loadMobileLessonSeen(enumerableStorage),
      })
    ).toBe(false);
  });

  it('persists, clamps, and resets user-selected grid dimensions safely around placed nodes', () => {
    const storage = new MemoryStorage();
    expect(loadGridSize(storage)).toEqual(DEFAULT_GRID_SIZE);
    expect(DEFAULT_GRID_SIZE).toEqual({ cols: 50, rows: 20 });

    saveGridSize({ cols: 75, rows: 30 }, storage);
    expect(loadGridSize(storage)).toEqual({ cols: 75, rows: 30 });

    // Clamps extreme inputs into valid ranges
    expect(clampGridDimensions(5, 2)).toEqual({ cols: 14, rows: 8 });
    expect(clampGridDimensions(500, 200)).toEqual({ cols: 120, rows: 60 });

    // Respects minimum bounds required by existing nodes on the board
    const minForPlaced = computeMinGridForNodes([
      { gridX: 1, gridY: 3 },
      { gridX: 31, gridY: 14 },
    ]);
    expect(minForPlaced).toEqual({ cols: 32, rows: 15 });
    expect(clampGridDimensions(24, 12, minForPlaced)).toEqual({ cols: 32, rows: 15 });

    // Full app reset clears saved grid size back to 50x20 default
    clearAllAppStorage(storage);
    expect(loadGridSize(storage)).toEqual({ cols: 50, rows: 20 });
  });
});
