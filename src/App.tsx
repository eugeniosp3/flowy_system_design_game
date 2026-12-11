import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cable,
  CheckCircle2,
  ClipboardList,
  Info,
  Sparkles,
  X,
} from 'lucide-react';
import { ALL_MISSIONS, getMissionById } from './data/missions';
import { CLOUD_PROVIDERS, getNodeDisplayMeta } from './data/cloudProviders';
import { COMPONENT_GUIDES, checkPlacementCap } from './data/componentGuides';
import { NODE_CATALOG } from './data/nodeCatalog';
import {
  applyBlueprintToState,
  createCityNode,
  createInitialSimulationState,
  getNodeHourlyCost,
  repairNode,
  stepSimulation,
  triggerChaosEvent,
} from './engine/simulation';
import { soundEngine } from './engine/sound';
import { IsoCityCanvas } from './canvas/IsoCityCanvas';
import { TelemetryBar } from './components/TelemetryBar';
import { TriangleRadar } from './components/TriangleRadar';
import { LearningRail } from './components/LearningRail';
import { BuildDock } from './components/BuildDock';
import { NodeInspector } from './components/NodeInspector';
import { ChaosDeck } from './components/ChaosDeck';
import { CampaignModal } from './components/CampaignModal';
import { TrafficLegend } from './components/TrafficLegend';
import { InterviewDebriefModal } from './components/InterviewDebriefModal';
import type {
  ChaosEventType,
  CityEdge,
  CityNode,
  CloudProviderId,
  EditorTool,
  MissionDefinition,
  NodeConfig,
  NodeKind,
  SimulationState,
  TrafficMix,
} from './types/game';

const STORAGE_KEYS = {
  completedMissionIds: 'strata.completedMissionIds.v1',
  cloudProvider: 'strata.cloudProvider.v1',
  currentMissionId: 'strata.currentMissionId.v1',
  soundEnabled: 'strata.soundEnabled.v1',
} as const;

const VALID_CLOUD_PROVIDERS: ReadonlySet<CloudProviderId> = new Set<CloudProviderId>([
  'generic',
  'aws',
  'gcp',
  'azure',
  'vercel-supabase',
]);

const CHAOS_LABELS: Readonly<Record<ChaosEventType, string>> = {
  node_crash: 'Node Crash',
  celebrity_spike: 'Celebrity 3x Spike',
  ddos_wave: 'DDoS Attack Wave',
  freight_surge: '4K Freight Truck Surge',
  region_brownout: 'Region Brownout',
};

const MAX_UNDO_HISTORY = 25;
const FIXED_STEP_SEC = 1 / 25; // 25 Hz fixed simulation timestep
const MAX_FRAME_DELTA_SEC = 0.12;
const MAX_SUBSTEPS_PER_FRAME = 2;
const TOAST_DURATION_MS = 3200;
const CAP_ALERT_DURATION_MS = 8000;

interface TopologySnapshot {
  nodes: CityNode[];
  edges: CityEdge[];
}

type ToastTone = 'success' | 'danger' | 'warning' | 'info';

interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

interface CapAlertState {
  kind: NodeKind;
  title: string;
  reason: string;
  alternative: string;
  currentCount: number;
  maxCount: number;
}

function isCloudProviderId(value: unknown): value is CloudProviderId {
  return (
    typeof value === 'string' &&
    VALID_CLOUD_PROVIDERS.has(value as CloudProviderId)
  );
}

function loadCompletedMissionIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.completedMissionIds);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set(ALL_MISSIONS.map((m) => m.id));
    return Array.from(
      new Set(
        parsed.filter(
          (item): item is string => typeof item === 'string' && validIds.has(item)
        )
      )
    );
  } catch {
    return [];
  }
}

function loadCloudProvider(): CloudProviderId {
  if (typeof window === 'undefined') return 'generic';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.cloudProvider);
    if (isCloudProviderId(raw)) {
      return raw;
    }
  } catch {
    // Ignore storage read failures
  }
  return 'generic';
}

function loadCurrentMissionId(): string {
  const fallback = ALL_MISSIONS[0]?.id ?? 'm01-first-city';
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.currentMissionId);
    if (raw && ALL_MISSIONS.some((m) => m.id === raw)) {
      return raw;
    }
  } catch {
    // Ignore storage read failures
  }
  return fallback;
}

function loadSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.soundEnabled);
    if (raw === 'false') return false;
    if (raw === 'true') return true;
  } catch {
    // Ignore storage read failures
  }
  return true;
}

function saveToStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Gracefully ignore quota or private-mode errors
  }
}

function cloneTopology(nodes: CityNode[], edges: CityEdge[]): TopologySnapshot {
  return {
    nodes: nodes.map((n) => ({
      ...n,
      config: { ...n.config },
    })),
    edges: edges.map((e) => ({ ...e })),
  };
}

function computeTotalHourlyCost(
  nodes: CityNode[],
  cloudProvider: CloudProviderId
): number {
  let total = 0;
  for (let i = 0; i < nodes.length; i += 1) {
    total += getNodeHourlyCost(nodes[i], cloudProvider);
  }
  return Math.round(total * 100) / 100;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  return target.isContentEditable;
}

export function App() {
  // Persisted progression & cloud selection
  const [completedMissionIds, setCompletedMissionIds] = useState<string[]>(
    loadCompletedMissionIds
  );
  const [cloudProvider, setCloudProvider] = useState<CloudProviderId>(loadCloudProvider);
  const [currentMissionId, setCurrentMissionId] = useState<string>(loadCurrentMissionId);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(loadSoundEnabled);

  const currentMission: MissionDefinition = useMemo(
    () => getMissionById(currentMissionId),
    [currentMissionId]
  );

  // Core simulation state (mirrored in ref for glitch-free fixed-timestep RAF ticking)
  const [simState, setSimState] = useState<SimulationState>(() =>
    createInitialSimulationState(currentMission, cloudProvider, false)
  );
  const simStateRef = useRef<SimulationState>(simState);
  const missionRef = useRef<MissionDefinition>(currentMission);
  missionRef.current = currentMission;

  // UI & editor state
  const [tool, setTool] = useState<EditorTool>({ mode: 'select' });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showGhostBlueprint, setShowGhostBlueprint] = useState<boolean>(false);
  const [railCollapsed, setRailCollapsed] = useState<boolean>(false);
  const [showTriangleOverlay, setShowTriangleOverlay] = useState<boolean>(false);
  const [chaosOpen, setChaosOpen] = useState<boolean>(false);
  const [campaignOpen, setCampaignOpen] = useState<boolean>(false);
  const [debriefOpen, setDebriefOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [capAlert, setCapAlert] = useState<CapAlertState | null>(null);

  // Undo topology history stack (last 25 edits)
  const historyRef = useRef<TopologySnapshot[]>([]);
  const nodeCounterRef = useRef<number>(1);
  const toastCounterRef = useRef<number>(1);
  const toastTimerRef = useRef<number | null>(null);
  const capAlertTimerRef = useRef<number | null>(null);

  // Track already-processed burst/chaos IDs so sound effects & auto-chaos toasts trigger once
  const seenBurstIdsRef = useRef<Set<string>>(new Set());
  const seenChaosIdsRef = useRef<Set<string>>(new Set());

  // Sync sound engine with persisted sound preference
  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
    saveToStorage(STORAGE_KEYS.soundEnabled, String(soundEnabled));
  }, [soundEnabled]);

  useEffect(() => {
    saveToStorage(
      STORAGE_KEYS.completedMissionIds,
      JSON.stringify(completedMissionIds)
    );
  }, [completedMissionIds]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.cloudProvider, cloudProvider);
  }, [cloudProvider]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.currentMissionId, currentMissionId);
  }, [currentMissionId]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (capAlertTimerRef.current !== null) {
        window.clearTimeout(capAlertTimerRef.current);
      }
    };
  }, []);

  const dismissCapAlert = useCallback(() => {
    if (capAlertTimerRef.current !== null) {
      window.clearTimeout(capAlertTimerRef.current);
      capAlertTimerRef.current = null;
    }
    setCapAlert(null);
  }, []);

  const triggerCapAlert = useCallback(
    (kind: NodeKind, nodesSnapshot?: CityNode[]) => {
      const cap = checkPlacementCap(
        kind,
        nodesSnapshot ?? simStateRef.current.nodes
      );
      soundEngine.playFault();
      setCapAlert({
        kind,
        title: cap.guide.capTitle,
        reason: cap.guide.capReason,
        alternative: cap.guide.recommendedAlternative,
        currentCount: cap.currentCount,
        maxCount: cap.maxCount,
      });
      if (capAlertTimerRef.current !== null) {
        window.clearTimeout(capAlertTimerRef.current);
      }
      capAlertTimerRef.current = window.setTimeout(() => {
        setCapAlert(null);
        capAlertTimerRef.current = null;
      }, CAP_ALERT_DURATION_MS);
    },
    []
  );

  const showToast = useCallback((text: string, tone: ToastTone = 'info') => {
    toastCounterRef.current += 1;
    const id = toastCounterRef.current;
    setToast({ id, text, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((current) => (current && current.id === id ? null : current));
      toastTimerRef.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const commitSimState = useCallback(
    (updater: (prev: SimulationState) => SimulationState): SimulationState => {
      const prev = simStateRef.current;
      const next = updater(prev);
      if (next === prev) {
        return prev;
      }
      simStateRef.current = next;
      setSimState(next);
      return next;
    },
    []
  );

  const pushUndoSnapshot = useCallback((state: SimulationState) => {
    const snapshot = cloneTopology(state.nodes, state.edges);
    historyRef.current.push(snapshot);
    if (historyRef.current.length > MAX_UNDO_HISTORY) {
      historyRef.current.shift();
    }
  }, []);

  const syncSeenTrackers = useCallback((state: SimulationState) => {
    const burstIds = new Set<string>();
    for (let i = 0; i < state.bursts.length; i += 1) {
      burstIds.add(state.bursts[i].id);
    }
    seenBurstIdsRef.current = burstIds;

    const chaosIds = new Set<string>();
    for (let i = 0; i < state.activeChaos.length; i += 1) {
      chaosIds.add(state.activeChaos[i].id);
    }
    seenChaosIdsRef.current = chaosIds;
  }, []);

  // Fixed-timestep simulation loop (~25 Hz via requestAnimationFrame)
  useEffect(() => {
    let rafId = 0;
    let lastTimestamp = performance.now();
    let accumulator = 0;

    const tickFrame = (now: number) => {
      rafId = window.requestAnimationFrame(tickFrame);

      const rawDelta = Math.max(0, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      const current = simStateRef.current;
      if (!current.running) {
        accumulator = 0;
        return;
      }

      const clampedDelta = Math.min(rawDelta, MAX_FRAME_DELTA_SEC);
      accumulator += clampedDelta;

      if (accumulator < FIXED_STEP_SEC) {
        return;
      }

      let steps = 0;
      let working = current;
      const activeMission = missionRef.current;

      while (accumulator >= FIXED_STEP_SEC && steps < MAX_SUBSTEPS_PER_FRAME) {
        working = stepSimulation(working, activeMission, FIXED_STEP_SEC);
        accumulator -= FIXED_STEP_SEC;
        steps += 1;
      }

      if (accumulator >= FIXED_STEP_SEC * 2) {
        accumulator = 0;
      }

      if (working === current) {
        return;
      }

      // Trigger subtle generative audio cues for newly spawned simulation events
      let sawSplit = false;
      let sawRepair = false;
      let sawFault = false;
      const nextBurstIds = new Set<string>();

      for (let i = 0; i < working.bursts.length; i += 1) {
        const burst = working.bursts[i];
        nextBurstIds.add(burst.id);
        if (!seenBurstIdsRef.current.has(burst.id)) {
          if (burst.kind === 'split') sawSplit = true;
          else if (burst.kind === 'repair') sawRepair = true;
          else if (burst.kind === 'fault') sawFault = true;
        }
      }
      seenBurstIdsRef.current = nextBurstIds;

      if (sawFault) {
        soundEngine.playFault();
      } else if (sawRepair) {
        soundEngine.playRepair();
      } else if (sawSplit) {
        soundEngine.playSplit();
      }

      // Notify on auto-chaos events scheduled by Boss missions
      const nextChaosIds = new Set<string>();
      for (let i = 0; i < working.activeChaos.length; i += 1) {
        const ev = working.activeChaos[i];
        nextChaosIds.add(ev.id);
        if (!seenChaosIdsRef.current.has(ev.id)) {
          soundEngine.playFault();
          showToast(`Chaos Injected: ${ev.title}!`, 'danger');
        }
      }
      seenChaosIdsRef.current = nextChaosIds;

      // Celebrate first-time completion on this run
      if (!current.missionComplete && working.missionComplete) {
        soundEngine.playMissionComplete();
        setCompletedMissionIds((prevIds) =>
          prevIds.includes(activeMission.id)
            ? prevIds
            : [...prevIds, activeMission.id]
        );
        showToast(
          `Mission Complete! ${activeMission.code} — ${activeMission.title}`,
          'success'
        );
      }

      simStateRef.current = working;
      setSimState(working);
    };

    rafId = window.requestAnimationFrame(tickFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [showToast]);

  // Mission switching
  const handleSelectMission = useCallback(
    (missionId: string) => {
      const nextMission = getMissionById(missionId);
      missionRef.current = nextMission;
      setCurrentMissionId(nextMission.id);
      historyRef.current = [];
      setSelectedNodeId(null);
      setTool({ mode: 'select' });
      setShowGhostBlueprint(false);
      setChaosOpen(false);
      setCampaignOpen(false);
      setDebriefOpen(false);
      dismissCapAlert();

      const fresh = createInitialSimulationState(nextMission, cloudProvider, false);
      syncSeenTrackers(fresh);
      simStateRef.current = fresh;
      setSimState(fresh);

      showToast(`Mission Loaded: ${nextMission.code} · ${nextMission.title}`, 'info');
    },
    [cloudProvider, dismissCapAlert, showToast, syncSeenTrackers]
  );

  const currentMissionIndex = useMemo(
    () => ALL_MISSIONS.findIndex((m) => m.id === currentMission.id),
    [currentMission.id]
  );

  const hasNextMission =
    currentMissionIndex >= 0 && currentMissionIndex < ALL_MISSIONS.length - 1;

  const handleNextMission = useCallback(() => {
    if (!hasNextMission) return;
    const next = ALL_MISSIONS[currentMissionIndex + 1];
    if (next) {
      handleSelectMission(next.id);
    }
  }, [currentMissionIndex, handleSelectMission, hasNextMission]);

  // Cloud stack switching
  const handleChangeCloud = useCallback(
    (nextCloud: CloudProviderId) => {
      setCloudProvider(nextCloud);
      commitSimState((prev) => ({
        ...prev,
        cloudProvider: nextCloud,
        telemetry: {
          ...prev.telemetry,
          costPerHour: computeTotalHourlyCost(prev.nodes, nextCloud),
        },
      }));
      const profile = CLOUD_PROVIDERS[nextCloud];
      showToast(`Switched Cloud Stack → ${profile.name}`, 'info');
    },
    [commitSimState, showToast]
  );

  // Simulation playback controls
  const handleToggleRunning = useCallback(() => {
    const nextState = commitSimState((prev) => ({
      ...prev,
      running: !prev.running,
    }));
    showToast(
      nextState.running ? 'Simulation Resumed' : 'Simulation Paused (Blueprint Mode)',
      'info'
    );
  }, [commitSimState, showToast]);

  const handleChangeSpeed = useCallback(
    (speed: 1 | 2 | 4) => {
      commitSimState((prev) => ({
        ...prev,
        speed,
      }));
    },
    [commitSimState]
  );

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEngine.setEnabled(next);
      if (next) {
        soundEngine.playPlace();
      }
      return next;
    });
  }, []);

  // Topology editing handlers
  const handlePlaceNode = useCallback(
    (kind: NodeKind, gridX: number, gridY: number) => {
      const activeMission = missionRef.current;
      if (
        gridX < 0 ||
        gridY < 0 ||
        gridX >= activeMission.gridCols ||
        gridY >= activeMission.gridRows
      ) {
        return;
      }

      const prev = simStateRef.current;
      const cap = checkPlacementCap(kind, prev.nodes);
      if (!cap.allowed) {
        triggerCapAlert(kind, prev.nodes);
        return;
      }

      const occupied = prev.nodes.some(
        (n) => n.gridX === gridX && n.gridY === gridY
      );
      if (occupied) {
        return;
      }

      dismissCapAlert();
      pushUndoSnapshot(prev);

      nodeCounterRef.current += 1;
      const newId = `${kind}-${Date.now().toString(36)}-${nodeCounterRef.current}`;
      const created = createCityNode({
        id: newId,
        kind,
        gridX,
        gridY,
      });

      const updatedState = commitSimState((cur) => {
        const nextNodes = [...cur.nodes, created];
        return {
          ...cur,
          nodes: nextNodes,
          telemetry: {
            ...cur.telemetry,
            costPerHour: computeTotalHourlyCost(nextNodes, cur.cloudProvider),
          },
        };
      });

      soundEngine.playPlace();

      // Instant Learn-On-Drop: open Node Inspector immediately for components with
      // configurable variants (e.g. L4 Network vs L7 Application LB) or first placement of a kind
      const guide = COMPONENT_GUIDES[kind];
      const hasConfigurableVariants = Boolean(guide.variants?.length);
      const isFirstOfKind = cap.currentCount === 0;
      if (hasConfigurableVariants || isFirstOfKind) {
        setSelectedNodeId(created.id);
        setChaosOpen(false);
      }

      // Gentle Lesson 01 onboarding prompt right when both core buildings are placed
      if (
        activeMission.id === 'L1' &&
        updatedState.edges.length === 0 &&
        (kind === 'app_server' || kind === 'sql_db')
      ) {
        const hasApp = updatedState.nodes.some((n) => n.kind === 'app_server');
        const hasSql = updatedState.nodes.some((n) => n.kind === 'sql_db');
        if (hasApp && hasSql) {
          showToast(
            'Nice! Click Wire (W) below to connect INET → APP → SQL',
            'info'
          );
        }
      }
      // Deliberately keep `place` tool active smoothly so multi-drop remains effortless
    },
    [
      commitSimState,
      dismissCapAlert,
      pushUndoSnapshot,
      showToast,
      triggerCapAlert,
    ]
  );

  const handleConnectNodes = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) {
        return;
      }

      const prev = simStateRef.current;
      const fromNode = prev.nodes.find((n) => n.id === fromId);
      const toNode = prev.nodes.find((n) => n.id === toId);
      if (!fromNode || !toNode) {
        return;
      }

      const duplicate = prev.edges.some(
        (e) => e.from === fromId && e.to === toId
      );
      if (duplicate) {
        showToast('Conduit already connected between these nodes', 'warning');
        setTool((currentTool) =>
          currentTool.mode === 'connect' && currentTool.fromNodeId !== null
            ? { mode: 'connect', fromNodeId: null }
            : currentTool
        );
        return;
      }

      pushUndoSnapshot(prev);

      const newEdge: CityEdge = {
        id: `edge-${fromId}__${toId}`,
        from: fromId,
        to: toId,
        utilization: 0,
        activePackets: 0,
      };

      commitSimState((cur) => ({
        ...cur,
        edges: [...cur.edges, newEdge],
      }));

      setTool((currentTool) =>
        currentTool.mode === 'connect' && currentTool.fromNodeId !== null
          ? { mode: 'connect', fromNodeId: null }
          : currentTool
      );

      soundEngine.playConnect();
    },
    [commitSimState, pushUndoSnapshot, showToast]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      const prev = simStateRef.current;
      const target = prev.nodes.find((n) => n.id === nodeId);
      if (!target) return;

      if (target.locked) {
        showToast('Locked ingress source cannot be deleted', 'warning');
        return;
      }

      pushUndoSnapshot(prev);

      const removedEdgeIds = new Set(
        prev.edges
          .filter((e) => e.from === nodeId || e.to === nodeId)
          .map((e) => e.id)
      );

      commitSimState((cur) => {
        const nextNodes = cur.nodes.filter((n) => n.id !== nodeId);
        const nextEdges = cur.edges.filter(
          (e) => e.from !== nodeId && e.to !== nodeId
        );
        const nextPackets = cur.packets.filter(
          (p) => !removedEdgeIds.has(p.edgeId)
        );
        return {
          ...cur,
          nodes: nextNodes,
          edges: nextEdges,
          packets: nextPackets,
          telemetry: {
            ...cur.telemetry,
            costPerHour: computeTotalHourlyCost(nextNodes, cur.cloudProvider),
          },
        };
      });

      setSelectedNodeId((curSelected) =>
        curSelected === nodeId ? null : curSelected
      );
      setTool((curTool) =>
        curTool.mode === 'connect' && curTool.fromNodeId === nodeId
          ? { mode: 'connect', fromNodeId: null }
          : curTool
      );
      soundEngine.playDelete();
    },
    [commitSimState, pushUndoSnapshot, showToast]
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      const prev = simStateRef.current;
      if (!prev.edges.some((e) => e.id === edgeId)) {
        return;
      }

      pushUndoSnapshot(prev);

      commitSimState((cur) => ({
        ...cur,
        edges: cur.edges.filter((e) => e.id !== edgeId),
        packets: cur.packets.filter((p) => p.edgeId !== edgeId),
      }));

      soundEngine.playDelete();
    },
    [commitSimState, pushUndoSnapshot]
  );

  const handleUpgradeNode = useCallback(
    (nodeId: string) => {
      const prev = simStateRef.current;
      const target = prev.nodes.find((n) => n.id === nodeId);
      if (!target) return;
      if (NODE_CATALOG[target.kind].isSource || target.tier >= 3) return;

      pushUndoSnapshot(prev);

      const nextTier: 1 | 2 | 3 = target.tier === 1 ? 2 : 3;
      commitSimState((cur) => {
        const nextNodes = cur.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                tier: nextTier,
                pulseIntensity: 1,
              }
            : n
        );
        return {
          ...cur,
          nodes: nextNodes,
          telemetry: {
            ...cur.telemetry,
            costPerHour: computeTotalHourlyCost(nextNodes, cur.cloudProvider),
          },
        };
      });

      const meta = getNodeDisplayMeta(target.kind, prev.cloudProvider);
      soundEngine.playPlace();
      showToast(`Upgraded ${meta.shortLabel} → Tier ${nextTier}`, 'success');
    },
    [commitSimState, pushUndoSnapshot, showToast]
  );

  const handleUpdateNodeConfig = useCallback(
    (nodeId: string, configPatch: Partial<NodeConfig>) => {
      const prev = simStateRef.current;
      if (!prev.nodes.some((n) => n.id === nodeId)) return;

      pushUndoSnapshot(prev);

      commitSimState((cur) => {
        const nextNodes = cur.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                config: {
                  ...n.config,
                  ...configPatch,
                },
                pulseIntensity: 0.75,
              }
            : n
        );
        return {
          ...cur,
          nodes: nextNodes,
          telemetry: {
            ...cur.telemetry,
            costPerHour: computeTotalHourlyCost(nextNodes, cur.cloudProvider),
          },
        };
      });

      soundEngine.playPlace();
    },
    [commitSimState, pushUndoSnapshot]
  );

  const handleRepairNode = useCallback(
    (nodeId: string) => {
      const prev = simStateRef.current;
      const before = prev.nodes.find((n) => n.id === nodeId);
      if (!before) return;

      const updated = commitSimState((cur) => repairNode(cur, nodeId));
      syncSeenTrackers(updated);

      const after = updated.nodes.find((n) => n.id === nodeId);
      soundEngine.playRepair();
      if (after && after.status === 'healthy' && before.status !== 'healthy') {
        const meta = getNodeDisplayMeta(after.kind, updated.cloudProvider);
        showToast(`${meta.serviceName} Restored Online!`, 'success');
      } else if (after && before.status === 'repairing' && after.status === 'repairing') {
        showToast(
          `Repair Boosted — ${Math.round(after.repairProgress * 100)}%`,
          'success'
        );
      } else {
        showToast('Repair Engaged', 'success');
      }
    },
    [commitSimState, showToast, syncSeenTrackers]
  );

  const handleTriggerChaos = useCallback(
    (type: ChaosEventType) => {
      const prevIds = new Set(simStateRef.current.activeChaos.map((c) => c.id));
      const updated = commitSimState((cur) => triggerChaosEvent(cur, type));
      syncSeenTrackers(updated);

      const createdEvent = updated.activeChaos.find((c) => !prevIds.has(c.id));
      const title = createdEvent?.title ?? CHAOS_LABELS[type];
      soundEngine.playFault();
      showToast(`Chaos Injected: ${title}!`, 'danger');
    },
    [commitSimState, showToast, syncSeenTrackers]
  );

  const handleUpdateSandboxTraffic = useCallback(
    (mix: TrafficMix) => {
      commitSimState((cur) => ({
        ...cur,
        sandboxTraffic: { ...mix },
      }));
    },
    [commitSimState]
  );

  const handleApplyBlueprint = useCallback(() => {
    const activeMission = missionRef.current;
    pushUndoSnapshot(simStateRef.current);

    const updated = commitSimState((cur) => ({
      ...applyBlueprintToState(cur, activeMission.referenceBlueprint),
      running: true,
    }));
    syncSeenTrackers(updated);

    setSelectedNodeId(null);
    setChaosOpen(false);
    setTool({ mode: 'select' });
    setShowGhostBlueprint(false);
    soundEngine.playConnect();
    showToast(`Blueprint Loaded — ${activeMission.code} Reference Architecture`, 'success');
  }, [commitSimState, pushUndoSnapshot, showToast, syncSeenTrackers]);

  const handleResetMission = useCallback(() => {
    const activeMission = missionRef.current;
    const prev = simStateRef.current;
    pushUndoSnapshot(prev);

    const fresh = createInitialSimulationState(
      activeMission,
      prev.cloudProvider,
      false
    );
    const preserved: SimulationState = {
      ...fresh,
      running: true,
      speed: prev.speed,
    };
    syncSeenTrackers(preserved);
    simStateRef.current = preserved;
    setSimState(preserved);

    setSelectedNodeId(null);
    setTool({ mode: 'select' });
    dismissCapAlert();
    soundEngine.playDelete();
    showToast('Map Reset to Starter Topology', 'info');
  }, [dismissCapAlert, pushUndoSnapshot, showToast, syncSeenTrackers]);

  const handleUndo = useCallback(() => {
    const snapshot = historyRef.current.pop();
    if (!snapshot) {
      showToast('Nothing to undo', 'info');
      return;
    }

    const restoredEdgeIds = new Set(snapshot.edges.map((e) => e.id));
    const restoredNodeIds = new Set(snapshot.nodes.map((n) => n.id));

    commitSimState((cur) => ({
      ...cur,
      nodes: snapshot.nodes,
      edges: snapshot.edges,
      packets: cur.packets.filter((p) => restoredEdgeIds.has(p.edgeId)),
      telemetry: {
        ...cur.telemetry,
        costPerHour: computeTotalHourlyCost(snapshot.nodes, cur.cloudProvider),
      },
    }));

    setSelectedNodeId((curSelected) =>
      curSelected && restoredNodeIds.has(curSelected) ? curSelected : null
    );
    setTool((curTool) =>
      curTool.mode === 'connect' &&
      curTool.fromNodeId &&
      !restoredNodeIds.has(curTool.fromNodeId)
        ? { mode: 'connect', fromNodeId: null }
        : curTool
    );

    soundEngine.playDelete();
    showToast('Undo Applied', 'info');
  }, [commitSimState, showToast]);

  const handleToggleGhostBlueprint = useCallback(() => {
    setShowGhostBlueprint((prev) => {
      const next = !prev;
      showToast(
        next ? 'Ghost Blueprint Overlay Enabled' : 'Ghost Blueprint Overlay Hidden',
        'info'
      );
      return next;
    });
  }, [showToast]);

  const handleCancelTool = useCallback(() => {
    setTool({ mode: 'select' });
  }, []);

  const handleStartConnectFromInspector = useCallback(
    (nodeId: string) => {
      setSelectedNodeId(null);
      setTool({ mode: 'connect', fromNodeId: nodeId });
      showToast('Click any target node on the grid to wire conduit', 'info');
    },
    [showToast]
  );

  // Coordinated right-side overlay handlers so NodeInspector, ChaosDeck & TriangleRadar never stack
  const handleSelectNode = useCallback((nodeId: string | null) => {
    setSelectedNodeId(nodeId);
    if (nodeId !== null) {
      setChaosOpen(false);
    }
  }, []);

  const handleToggleChaos = useCallback(() => {
    setChaosOpen((prev) => {
      const next = !prev;
      if (next) {
        setSelectedNodeId(null);
        setShowTriangleOverlay(false);
      }
      return next;
    });
  }, []);

  const handleToggleTriangleOverlay = useCallback(() => {
    setShowTriangleOverlay((prev) => {
      const next = !prev;
      if (next) {
        setChaosOpen(false);
      }
      return next;
    });
  }, []);

  // Global keyboard shortcuts (Space, V, W, X/Delete/Backspace, Escape, Ctrl/Cmd+Z, G)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key;
      const lower = key.toLowerCase();

      // Escape works even when a modal or control is focused; capture phase prevents double-closing
      if (key === 'Escape') {
        if (campaignOpen) {
          event.stopPropagation();
          setCampaignOpen(false);
          return;
        }
        if (debriefOpen) {
          event.stopPropagation();
          setDebriefOpen(false);
          return;
        }
        if (capAlert !== null) {
          dismissCapAlert();
          return;
        }
        if (tool.mode !== 'select') {
          setTool({ mode: 'select' });
          return;
        }
        if (selectedNodeId !== null) {
          setSelectedNodeId(null);
          return;
        }
        if (chaosOpen) {
          setChaosOpen(false);
          return;
        }
        if (showTriangleOverlay) {
          setShowTriangleOverlay(false);
          return;
        }
        return;
      }

      if (isEditableElement(event.target) || campaignOpen || debriefOpen) {
        return;
      }

      // Ctrl+Z / Cmd+Z: Undo last topology edit
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && lower === 'z') {
        event.preventDefault();
        handleUndo();
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (event.code === 'Space' || key === ' ') {
        event.preventDefault();
        handleToggleRunning();
        return;
      }

      if (lower === 'v') {
        setTool({ mode: 'select' });
        return;
      }

      if (lower === 'w') {
        setTool({ mode: 'connect', fromNodeId: null });
        return;
      }

      if (lower === 'g') {
        handleToggleGhostBlueprint();
        return;
      }

      if (lower === 'x' || key === 'Delete' || key === 'Backspace') {
        if (selectedNodeId !== null) {
          const selected = simStateRef.current.nodes.find(
            (n) => n.id === selectedNodeId
          );
          if (selected && !selected.locked) {
            event.preventDefault();
            handleDeleteNode(selectedNodeId);
            return;
          }
          if (selected && selected.locked && lower !== 'x') {
            event.preventDefault();
            showToast('Locked ingress source cannot be deleted', 'warning');
            return;
          }
        }
        if (lower === 'x') {
          setTool((prev) =>
            prev.mode === 'delete' ? { mode: 'select' } : { mode: 'delete' }
          );
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [
    campaignOpen,
    capAlert,
    chaosOpen,
    debriefOpen,
    dismissCapAlert,
    handleDeleteNode,
    handleToggleGhostBlueprint,
    handleToggleRunning,
    handleUndo,
    selectedNodeId,
    showToast,
    showTriangleOverlay,
    tool.mode,
  ]);

  const selectedNode = useMemo(
    () =>
      selectedNodeId
        ? simState.nodes.find((n) => n.id === selectedNodeId) ?? null
        : null,
    [selectedNodeId, simState.nodes]
  );

  const activeTraffic: TrafficMix =
    currentMission.act === 'sandbox'
      ? simState.sandboxTraffic
      : currentMission.traffic;

  // First-run Lesson 01 interactive onboarding cue (self-dismisses once wired)
  const l1Guide = useMemo(() => {
    if (currentMission.id !== 'L1' || simState.missionComplete) {
      return null;
    }
    const hasApp = simState.nodes.some((n) => n.kind === 'app_server');
    const hasSql = simState.nodes.some((n) => n.kind === 'sql_db');
    const missingKinds: NodeKind[] = [];
    if (!hasApp) missingKinds.push('app_server');
    if (!hasSql) missingKinds.push('sql_db');

    if (missingKinds.length > 0) {
      return {
        step: 'place' as const,
        missingKinds,
        needsWiring: false,
      };
    }

    const topologyObj = currentMission.objectives[0];
    const wired = topologyObj
      ? topologyObj.evaluate({
          nodes: simState.nodes,
          edges: simState.edges,
          telemetry: simState.telemetry,
          chaosSurvivedCount: simState.chaosSurvivedCount,
        }).passed
      : simState.edges.length >= 2;

    if (!wired) {
      return {
        step: 'wire' as const,
        missingKinds: [] as NodeKind[],
        needsWiring: true,
      };
    }

    return null;
  }, [
    currentMission.id,
    currentMission.objectives,
    simState.chaosSurvivedCount,
    simState.edges,
    simState.missionComplete,
    simState.nodes,
    simState.telemetry,
  ]);

  const toastToneStyle = (() => {
    if (!toast) return '';
    switch (toast.tone) {
      case 'success':
        return 'border-l-[3px] border-l-[#4FB26B]';
      case 'danger':
        return 'border-l-[3px] border-l-[#DC3C32]';
      case 'warning':
        return 'border-l-[3px] border-l-[#F1AA1C]';
      case 'info':
      default:
        return 'border-l-[3px] border-l-[#1FBAC4]';
    }
  })();

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#121317] text-[#ECE2D0]">
      {/* Top Telemetry Bar */}
      <TelemetryBar
        mission={currentMission}
        state={simState}
        soundEnabled={soundEnabled}
        showTriangleOverlay={showTriangleOverlay}
        onToggleTriangleOverlay={handleToggleTriangleOverlay}
        onChangeCloud={handleChangeCloud}
        onToggleRunning={handleToggleRunning}
        onChangeSpeed={handleChangeSpeed}
        onToggleSound={handleToggleSound}
        onOpenCampaign={() => setCampaignOpen(true)}
      />

      {/* Main Workspace Body */}
      <div className="flex-1 flex relative overflow-hidden min-h-0">
        {/* Left Pedagogical Learning Rail */}
        <LearningRail
          mission={currentMission}
          state={simState}
          completedMissionIds={completedMissionIds}
          showGhostBlueprint={showGhostBlueprint}
          collapsed={railCollapsed}
          onToggleCollapse={() => setRailCollapsed((prev) => !prev)}
          onToggleGhostBlueprint={handleToggleGhostBlueprint}
          onApplyBlueprint={handleApplyBlueprint}
          onResetMission={handleResetMission}
          onNextMission={handleNextMission}
          hasNextMission={hasNextMission}
          onOpenCampaignModal={() => setCampaignOpen(true)}
          onSelectMission={handleSelectMission}
          onPickNodeKind={(kind) => setTool({ mode: 'place', kind })}
        />

        {/* Primary 2.5D Isometric Canvas & Floating HUD Layer */}
        <main className="flex-1 relative overflow-hidden min-w-0">
          <IsoCityCanvas
            state={simState}
            mission={currentMission}
            tool={tool}
            selectedNodeId={selectedNodeId}
            showGhostBlueprint={showGhostBlueprint}
            onSelectNode={handleSelectNode}
            onPlaceNode={handlePlaceNode}
            onConnectNodes={handleConnectNodes}
            onDeleteNode={handleDeleteNode}
            onDeleteEdge={handleDeleteEdge}
            onRepairNode={handleRepairNode}
            onCancelTool={handleCancelTool}
          />

          {/* Floating Top-Left Collapsible Traffic Key */}
          <TrafficLegend packets={simState.packets} traffic={activeTraffic} />

          {/* ARC Raiders Engineering Cap Guardrail Banner (top-center, 100% solid opaque matte) */}
          {capAlert && (
            <div className="pointer-events-none absolute top-3 left-1/2 z-40 w-[min(496px,calc(100%-2rem))] -translate-x-1/2">
              <div
                role="alert"
                aria-live="assertive"
                className="pointer-events-auto relative overflow-hidden rounded-[4px] border border-[#472A2A] border-l-[3px] border-l-[#DC3C32] bg-[#1A1718] shadow-[0_16px_34px_rgba(0,0,0,0.82)]"
              >
                <div className="arc-stripes h-[3px] w-full" aria-hidden="true" />
                <div className="p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#F1AA1C]" />
                      <span className="font-mono-tech tabular-nums inline-flex items-center rounded-[2px] border border-[#F1AA1C] bg-[#F1AA1C] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#111216]">
                        ENGINEERING CAP · {capAlert.currentCount}/{capAlert.maxCount} MAX
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={dismissCapAlert}
                      aria-label="Dismiss engineering cap warning"
                      className="font-mono-tech inline-flex shrink-0 items-center gap-1 rounded-[3px] border border-[#3B3940] bg-[#242124] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#ECE2D0] transition-colors hover:border-[#F1AA1C] hover:text-[#F1AA1C] cursor-pointer"
                    >
                      <span>Got it</span>
                      <X className="h-3 w-3" />
                    </button>
                  </div>

                  <div>
                    <h3 className="font-display text-[14.5px] font-bold uppercase leading-tight tracking-[0.02em] text-[#ECE2D0]">
                      {capAlert.title}
                    </h3>
                    <p className="mt-1 text-[12px] leading-snug text-[#D6CFC2]">
                      {capAlert.reason}
                    </p>
                  </div>

                  <div className="rounded-[3px] border border-[#283F30] border-l-[3px] border-l-[#4FB26B] bg-[#131C17] px-2.5 py-1.5 text-[11.5px] leading-snug text-[#ECE2D0]">
                    <span className="font-mono-tech mr-1 text-[10px] font-bold uppercase tracking-wider text-[#4FB26B]">
                      Try instead:
                    </span>
                    <span>{capAlert.alternative}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* First-Run Lesson 01 Quickstart Pill (self-dismisses once wired; only shown when top-center slot is free) */}
          {!capAlert && l1Guide && tool.mode === 'select' && simState.running && (
            <div className="pointer-events-none absolute top-3 left-1/2 z-20 max-w-[min(336px,calc(100%-34rem))] -translate-x-1/2">
              {l1Guide.step === 'place' ? (
                <div className="flex items-center gap-2 rounded-[3px] border border-[#F1AA1C] bg-[#17191F] px-2.5 py-1.5 text-[#ECE2D0]">
                  <span className="shrink-0 rounded-[2px] bg-[#F1AA1C] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold tracking-wider text-[#111216]">
                    1/2
                  </span>
                  <span className="truncate font-mono-tech text-[10px] font-medium text-[#ECE2D0]">
                    Pick <strong className="font-semibold text-[#F1AA1C]">App Server</strong> &amp; <strong className="font-semibold text-[#F1AA1C]">SQL DB</strong> below
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setTool({ mode: 'connect', fromNodeId: null })}
                  className="pointer-events-auto flex items-center gap-2 rounded-[3px] border border-[#F1AA1C] bg-[#17191F] px-2.5 py-1.5 text-[#ECE2D0] transition-colors hover:bg-[#1F222B] cursor-pointer"
                >
                  <span className="flex shrink-0 items-center gap-1 rounded-[2px] bg-[#F1AA1C] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold tracking-wider text-[#111216]">
                    <Cable className="h-2.5 w-2.5 shrink-0" />
                    2/2
                  </span>
                  <span className="truncate font-mono-tech text-[10px] font-medium text-[#ECE2D0]">
                    Click <strong className="font-semibold text-[#F1AA1C]">Wire (W)</strong>: INET → APP → SQL
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Top-Right Staff Debrief Launcher (cleanly beside Zoom controls, never touches BuildDock) */}
          <div className="pointer-events-auto absolute top-3 right-[172px] z-20">
            <button
              type="button"
              onClick={() => setDebriefOpen(true)}
              title="Open Staff System Design Interview Debrief & Capacity Estimator"
              className={`group flex h-[38px] items-center gap-1.5 rounded-[3px] border bg-[#17191F] px-2.5 text-[#ECE2D0] transition-colors hover:bg-[#1F222B] hover:border-[#F1AA1C] cursor-pointer ${
                simState.missionComplete
                  ? 'border-[#4FB26B]'
                  : 'border-[#303440]'
              }`}
            >
              {simState.missionComplete ? (
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#4FB26B]" />
              ) : (
                <ClipboardList className="h-3.5 w-3.5 shrink-0 text-[#F1AA1C]" />
              )}
              <span className="font-display text-[11px] font-semibold tracking-wide whitespace-nowrap">
                Staff Debrief
              </span>
            </button>
          </div>

          {/* Interactive Toast Banner (clear of canvas top-center pill) */}
          {toast && !capAlert && (
            <div className="pointer-events-none absolute top-14 left-1/2 z-40 -translate-x-1/2 px-3">
              <div
                role="status"
                aria-live="polite"
                className={`pointer-events-auto flex items-center gap-2 rounded-[3px] border border-[#303440] bg-[#17191F] px-3 py-1.5 text-[#ECE2D0] transition-colors ${toastToneStyle}`}
              >
                {toast.tone === 'success' && (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#4FB26B]" />
                )}
                {toast.tone === 'danger' && (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#DC3C32]" />
                )}
                {toast.tone === 'warning' && (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#F1AA1C]" />
                )}
                {toast.tone === 'info' && (
                  <Info className="h-3.5 w-3.5 shrink-0 text-[#1FBAC4]" />
                )}
                <span className="whitespace-nowrap font-mono-tech text-[11px] font-medium tracking-wide text-[#ECE2D0]">
                  {toast.text}
                </span>
                <button
                  type="button"
                  onClick={dismissToast}
                  aria-label="Dismiss notification"
                  className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-[2px] text-[#ECE2D0]/60 transition-colors hover:bg-[#1F222B] hover:text-[#ECE2D0] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}

          {/* Floating DDIA Triangle Radar Popover */}
          {showTriangleOverlay && (
            <div
              className={`pointer-events-auto absolute top-14 z-30 flex max-h-[calc(100%-9.5rem)] flex-col transition-all duration-200 ${
                selectedNode ? 'right-[368px]' : 'right-3'
              }`}
            >
              <TriangleRadar
                telemetry={simState.telemetry}
                compact={Boolean(selectedNode)}
                nodes={simState.nodes}
                onClose={() => setShowTriangleOverlay(false)}
              />
            </div>
          )}

          {/* Floating Right-Side Node Inspector */}
          {selectedNode && (
            <NodeInspector
              node={selectedNode}
              mission={currentMission}
              allNodes={simState.nodes}
              cloudProvider={simState.cloudProvider}
              onClose={() => setSelectedNodeId(null)}
              onUpgradeNode={handleUpgradeNode}
              onRepairNode={handleRepairNode}
              onDeleteNode={handleDeleteNode}
              onStartConnect={handleStartConnectFromInspector}
              onUpdateConfig={handleUpdateNodeConfig}
            />
          )}

          {/* Floating GameDay Chaos & Traffic Deck */}
          {chaosOpen && (
            <ChaosDeck
              mission={currentMission}
              state={simState}
              onTriggerChaos={handleTriggerChaos}
              onUpdateSandboxTraffic={handleUpdateSandboxTraffic}
              onClose={() => setChaosOpen(false)}
            />
          )}

          {/* Floating Bottom Build Dock */}
          <BuildDock
            mission={currentMission}
            nodes={simState.nodes}
            cloudProvider={simState.cloudProvider}
            tool={tool}
            chaosOpen={chaosOpen}
            activeChaosCount={simState.activeChaos.length}
            highlightKinds={l1Guide?.missingKinds}
            highlightWire={Boolean(l1Guide?.needsWiring)}
            onSetTool={setTool}
            onToggleChaos={handleToggleChaos}
            onCapBlocked={(kind) => triggerCapAlert(kind)}
          />
        </main>
      </div>

      {/* Full-Screen Campaign Map Modal */}
      {campaignOpen && (
        <CampaignModal
          missions={ALL_MISSIONS}
          currentMissionId={currentMission.id}
          completedMissionIds={completedMissionIds}
          onSelectMission={handleSelectMission}
          onClose={() => setCampaignOpen(false)}
        />
      )}

      {/* Full-Screen Staff Architecture & Capacity Debrief Modal */}
      {debriefOpen && (
        <InterviewDebriefModal
          mission={currentMission}
          state={simState}
          onClose={() => setDebriefOpen(false)}
          onChangeCloud={handleChangeCloud}
        />
      )}
    </div>
  );
}

export default App;
