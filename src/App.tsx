import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';
import { ALL_MISSIONS, getMissionById } from './data/missions';
import { CLOUD_PROVIDERS, getNodeDisplayMeta } from './data/cloudProviders';
import { checkPlacementCap } from './data/componentGuides';
import { NODE_CATALOG } from './data/nodeCatalog';
import {
  createCityNode,
  createInitialSimulationState,
  getNodeHourlyCost,
  recalculateLiveMetrics,
  stepSimulation,
  triggerChaosEvent,
} from './engine/simulation';
import {
  APP_STORAGE_KEYS,
  clampGridDimensions,
  clearAllAppStorage,
  clearMissionDesign,
  computeMinGridForNodes,
  createRestoredSimulationState,
  DEFAULT_GRID_SIZE,
  hasAnySavedDesign,
  loadGridSize,
  loadMobileLessonSeen,
  MAX_GRID_COLS,
  MAX_GRID_ROWS,
  saveGridSize,
  saveMissionDesign,
  saveMobileLessonSeen,
  shouldStartLessonRailCollapsed,
  type GridDimensions,
} from './engine/designPersistence';
import { soundEngine } from './engine/sound';
import { createWorkedExample } from './engine/workedExample';
import { IsoCityCanvas } from './canvas/IsoCityCanvas';
import { canMoveBuilding } from './canvas/movement';
import { TelemetryBar } from './components/TelemetryBar';
import { TriangleRadar } from './components/TriangleRadar';
import { LearningRail } from './components/LearningRail';
import { BuildDock } from './components/BuildDock';
import { NodeInspector } from './components/NodeInspector';
import { ChaosDeck } from './components/ChaosDeck';
import { CampaignModal } from './components/CampaignModal';
import { IacModal } from './components/IacModal';
import { TrafficLegend } from './components/TrafficLegend';
import { InterviewDebriefModal } from './components/InterviewDebriefModal';
import type {
  ChaosEventType,
  CityEdge,
  CityNode,
  CloudProviderId,
  DockDragState,
  EditorTool,
  MissionDefinition,
  NodeConfig,
  NodeKind,
  SimulationState,
  ThemeMode,
  TrafficMix,
} from './types/game';

const STORAGE_KEYS = APP_STORAGE_KEYS;

const VALID_CLOUD_PROVIDERS: ReadonlySet<CloudProviderId> = new Set<CloudProviderId>([
  'generic',
  'aws',
  'gcp',
  'azure',
  'vercel-supabase',
]);

const CHAOS_LABELS: Readonly<Record<ChaosEventType, string>> = {
  node_crash: 'Server Crash',
  celebrity_spike: 'Viral Traffic Spike (3x)',
  ddos_wave: 'Bot Attack Wave',
  freight_surge: 'Heavy Video Upload Surge',
  region_brownout: 'Region Slowdown',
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
  const fallback = ALL_MISSIONS[0]?.id ?? 'L1';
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

function loadTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.theme);
    if (raw === 'light' || raw === 'dark') return raw;
  } catch {
    // Ignore storage read failures
  }
  return 'dark';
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
  const [theme, setTheme] = useState<ThemeMode>(loadTheme);
  const [gridSize, setGridSize] = useState<GridDimensions>(loadGridSize);

  const baseMission: MissionDefinition = useMemo(
    () => getMissionById(currentMissionId),
    [currentMissionId]
  );

  // Core simulation state (mirrored in ref for glitch-free fixed-timestep RAF ticking)
  const [simState, setSimState] = useState<SimulationState>(() => {
    const restoreMission: MissionDefinition = {
      ...baseMission,
      gridCols: Math.max(baseMission.gridCols, gridSize.cols, MAX_GRID_COLS),
      gridRows: Math.max(baseMission.gridRows, gridSize.rows, MAX_GRID_ROWS),
    };
    return createRestoredSimulationState(restoreMission, cloudProvider).state;
  });

  const minGridSize = useMemo(
    () => computeMinGridForNodes(simState.nodes, baseMission),
    [simState.nodes, baseMission]
  );

  const effectiveGridSize = useMemo(
    () => clampGridDimensions(gridSize.cols, gridSize.rows, minGridSize),
    [gridSize.cols, gridSize.rows, minGridSize]
  );

  const currentMission: MissionDefinition = useMemo(
    () => ({
      ...baseMission,
      gridCols: effectiveGridSize.cols,
      gridRows: effectiveGridSize.rows,
    }),
    [baseMission, effectiveGridSize.cols, effectiveGridSize.rows]
  );

  const simStateRef = useRef<SimulationState>(simState);
  const missionRef = useRef<MissionDefinition>(currentMission);
  missionRef.current = currentMission;

  // Responsive viewport breakpoints (Galaxy Z Fold cover/unfolded, iPad Mini, iPad Ultra)
  const [isDesktopDock, setIsDesktopDock] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true
  );
  const [canDualRightPanels, setCanDualRightPanels] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 1280px)').matches
      : true
  );

  // UI & editor state
  const [tool, setTool] = useState<EditorTool>({ mode: 'select' });
  const [dockDrag, setDockDrag] = useState<DockDragState | null>(null);
  const dropTileResolverRef = useRef<
    ((clientX: number, clientY: number) => { gx: number; gy: number } | null) | null
  >(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showGhostBlueprint, setShowGhostBlueprint] = useState<boolean>(false);
  const [railCollapsed, setRailCollapsed] = useState<boolean>(() =>
    shouldStartLessonRailCollapsed({
      isDesktopDock,
      completedMissionCount: completedMissionIds.length,
      hasSavedDesign: hasAnySavedDesign(ALL_MISSIONS),
      mobileLessonSeen: loadMobileLessonSeen(),
    })
  );
  const [showTriangleOverlay, setShowTriangleOverlay] = useState<boolean>(false);
  const [chaosOpen, setChaosOpen] = useState<boolean>(false);
  const [campaignOpen, setCampaignOpen] = useState<boolean>(false);
  const [iacOpen, setIacOpen] = useState<boolean>(false);
  const [debriefOpen, setDebriefOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [capAlert, setCapAlert] = useState<CapAlertState | null>(null);

  // Sync breakpoints across live fold/unfold transitions and iPad orientation changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const lgQuery = window.matchMedia('(min-width: 1024px)');
    const xlQuery = window.matchMedia('(min-width: 1280px)');

    const syncBreakpoints = () => {
      const nextDesktop = lgQuery.matches;
      const nextDual = xlQuery.matches;
      setIsDesktopDock((prev) => {
        if (prev && !nextDesktop) {
          // Dropping from docked tablet/desktop into narrow/unfolded overlay tier: collapse drawer cleanly
          setRailCollapsed(true);
        }
        return nextDesktop;
      });
      setCanDualRightPanels((prev) => {
        if (prev && !nextDual) {
          setShowTriangleOverlay(false);
        }
        return nextDual;
      });
    };

    lgQuery.addEventListener('change', syncBreakpoints);
    xlQuery.addEventListener('change', syncBreakpoints);
    return () => {
      lgQuery.removeEventListener('change', syncBreakpoints);
      xlQuery.removeEventListener('change', syncBreakpoints);
    };
  }, []);

  // Remember once a mobile learner has dismissed the initial lesson drawer
  const wasMobileRailOpenRef = useRef<boolean>(!isDesktopDock && !railCollapsed);
  useEffect(() => {
    if (!isDesktopDock && !railCollapsed) {
      wasMobileRailOpenRef.current = true;
    } else if (!isDesktopDock && railCollapsed && wasMobileRailOpenRef.current) {
      saveMobileLessonSeen(true);
      wasMobileRailOpenRef.current = false;
    }
  }, [isDesktopDock, railCollapsed]);

  // Undo topology history stack (last 25 edits)
  const historyRef = useRef<TopologySnapshot[]>([]);
  const practiceRef = useRef<{
    state: SimulationState;
    history: TopologySnapshot[];
    ghost: boolean;
  } | null>(null);
  const [inSolution, setInSolution] = useState(false);
  const [resetEpoch, setResetEpoch] = useState(0);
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

  // Persist user-selected board grid size
  useEffect(() => {
    saveGridSize(gridSize);
  }, [gridSize]);

  // Sync theme attribute, meta theme-color, and localStorage
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = theme;
      document.documentElement.classList.toggle('dark', theme === 'dark');
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute('content', theme === 'light' ? '#FFFFFF' : '#090A0D');
      }
    }
    saveToStorage(STORAGE_KEYS.theme, theme);
  }, [theme]);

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

  // Persist static design edits only (never called on simulation ticks or transient chaos/repairs)
  const commitDesignState = useCallback(
    (updater: (prev: SimulationState) => SimulationState): SimulationState => {
      const prev = simStateRef.current;
      const next = commitSimState(updater);
      if (next !== prev && !practiceRef.current) {
        saveMissionDesign(missionRef.current, next);
      }
      return next;
    },
    [commitSimState]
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
          showToast(`Stress Test Active: ${ev.title}!`, 'danger');
        }
      }
      seenChaosIdsRef.current = nextChaosIds;

      // Celebrate first-time completion on this run
      if (!practiceRef.current && !current.missionComplete && working.missionComplete) {
        soundEngine.playMissionComplete();
        setCompletedMissionIds((prevIds) =>
          prevIds.includes(activeMission.id)
            ? prevIds
            : [...prevIds, activeMission.id]
        );
        showToast(
          `Lesson Complete! ${activeMission.code} — ${activeMission.title}`,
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
      const nextBaseMission = getMissionById(missionId);
      const restoreMission: MissionDefinition = {
        ...nextBaseMission,
        gridCols: Math.max(nextBaseMission.gridCols, gridSize.cols, MAX_GRID_COLS),
        gridRows: Math.max(nextBaseMission.gridRows, gridSize.rows, MAX_GRID_ROWS),
      };
      practiceRef.current = null;
      setInSolution(false);
      setShowTriangleOverlay(false);
      setCurrentMissionId(nextBaseMission.id);
      historyRef.current = [];
      setSelectedNodeId(null);
      setTool({ mode: 'select' });
      setDockDrag(null);
      setShowGhostBlueprint(false);
      setChaosOpen(nextBaseMission.act === 'sandbox');
      setRailCollapsed(!isDesktopDock && nextBaseMission.act === 'sandbox');
      setCampaignOpen(false);
      setIacOpen(false);
      setDebriefOpen(false);
      dismissCapAlert();

      const { state: nextState, restored } = createRestoredSimulationState(
        restoreMission,
        cloudProvider
      );
      const nextMin = computeMinGridForNodes(nextState.nodes, nextBaseMission);
      const nextDims = clampGridDimensions(gridSize.cols, gridSize.rows, nextMin);
      const nextMission: MissionDefinition = {
        ...nextBaseMission,
        gridCols: nextDims.cols,
        gridRows: nextDims.rows,
      };
      missionRef.current = nextMission;
      syncSeenTrackers(nextState);
      simStateRef.current = nextState;
      setSimState(nextState);

      showToast(
        restored
          ? `Restored Design: ${nextMission.code} · ${nextMission.title}`
          : `Lesson Loaded: ${nextMission.code} · ${nextMission.title}`,
        'info'
      );
    },
    [cloudProvider, dismissCapAlert, gridSize.cols, gridSize.rows, isDesktopDock, showToast, syncSeenTrackers]
  );

  const currentMissionIndex = useMemo(
    () => ALL_MISSIONS.findIndex((m) => m.id === currentMission.id),
    [currentMission.id]
  );

  const hasPrevMission = currentMissionIndex > 0;

  const handlePrevMission = useCallback(() => {
    if (!hasPrevMission) return;
    const prev = ALL_MISSIONS[currentMissionIndex - 1];
    if (prev) {
      handleSelectMission(prev.id);
    }
  }, [currentMissionIndex, handleSelectMission, hasPrevMission]);

  const hasNextMission =
    currentMissionIndex >= 0 && currentMissionIndex < ALL_MISSIONS.length - 1;

  const nextMission = hasNextMission
    ? ALL_MISSIONS[currentMissionIndex + 1] ?? null
    : null;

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
      commitSimState((prev) =>
        recalculateLiveMetrics(
          {
            ...prev,
            cloudProvider: nextCloud,
          },
          missionRef.current
        )
      );
      const profile = CLOUD_PROVIDERS[nextCloud];
      showToast(`Switched Cloud Platform → ${profile.name}`, 'info');
    },
    [commitSimState, showToast]
  );

  // Simulation playback controls
  const handleToggleRunning = useCallback(() => {
    commitSimState((prev) => ({
      ...prev,
      running: !prev.running,
    }));
  }, [commitSimState]);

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

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleChangeGridSize = useCallback(
    (cols: number, rows: number) => {
      const requested = clampGridDimensions(cols, rows);
      const clamped = clampGridDimensions(cols, rows, minGridSize);
      setGridSize(clamped);
      const wasClampedForNodes =
        clamped.cols > requested.cols || clamped.rows > requested.rows;
      showToast(
        wasClampedForNodes
          ? `Grid set to ${clamped.cols}×${clamped.rows} (expanded to keep placed nodes on board)`
          : `Grid size set to ${clamped.cols}×${clamped.rows}`,
        'info'
      );
    },
    [minGridSize, showToast]
  );

  // Topology editing handlers
  const handleMoveNode = useCallback((nodeId: string, gridX: number, gridY: number) => {
    const previous = simStateRef.current;
    if (!canMoveBuilding(previous.nodes, missionRef.current, nodeId, gridX, gridY)) return;
    pushUndoSnapshot(previous);
    commitDesignState(current => ({
      ...current,
      nodes: current.nodes.map(node => node.id === nodeId ? { ...node, gridX, gridY } : node),
    }));
  }, [commitDesignState, pushUndoSnapshot]);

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

      commitDesignState((cur) => {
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

      setTool({ mode: 'select' });
      setSelectedNodeId(null);
      if (kind === 'sql_db' || kind === 'sharded_db') {
        setSelectedNodeId(created.id);
        setChaosOpen(false);
        if (!canDualRightPanels) {
          setShowTriangleOverlay(false);
        }
        if (!isDesktopDock) {
          setRailCollapsed(true);
        }
      }
    },
    [
      canDualRightPanels,
      commitDesignState,
      dismissCapAlert,
      isDesktopDock,
      pushUndoSnapshot,
      triggerCapAlert,
    ]
  );

  const handleDockDrop = useCallback(
    (kind: NodeKind, clientX: number, clientY: number) => {
      const tile = dropTileResolverRef.current?.(clientX, clientY);
      if (!tile) return;
      handlePlaceNode(kind, tile.gx, tile.gy);
    },
    [handlePlaceNode]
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
        showToast('These two components are already wired together', 'warning');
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

      commitDesignState((cur) =>
        recalculateLiveMetrics(
          {
            ...cur,
            edges: [...cur.edges, newEdge],
          },
          missionRef.current
        )
      );

      setTool((currentTool) =>
        currentTool.mode === 'connect'
          ? { mode: 'select' }
          : currentTool
      );

      soundEngine.playConnect();
    },
    [commitDesignState, pushUndoSnapshot, showToast]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      const prev = simStateRef.current;
      const target = prev.nodes.find((n) => n.id === nodeId);
      if (!target) return;

      if (target.locked) {
        showToast('Starting traffic source cannot be deleted', 'warning');
        return;
      }

      pushUndoSnapshot(prev);

      const removedEdgeIds = new Set(
        prev.edges
          .filter((e) => e.from === nodeId || e.to === nodeId)
          .map((e) => e.id)
      );

      commitDesignState((cur) => {
        const nextNodes = cur.nodes.filter((n) => n.id !== nodeId);
        const nextEdges = cur.edges.filter(
          (e) => e.from !== nodeId && e.to !== nodeId
        );
        const nextPackets = cur.packets.filter(
          (p) => !removedEdgeIds.has(p.edgeId)
        );
        return recalculateLiveMetrics(
          {
            ...cur,
            nodes: nextNodes,
            edges: nextEdges,
            packets: nextPackets,
          },
          missionRef.current
        );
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
    [commitDesignState, pushUndoSnapshot, showToast]
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      const prev = simStateRef.current;
      if (!prev.edges.some((e) => e.id === edgeId)) {
        return;
      }

      pushUndoSnapshot(prev);

      commitDesignState((cur) =>
        recalculateLiveMetrics(
          {
            ...cur,
            edges: cur.edges.filter((e) => e.id !== edgeId),
            packets: cur.packets.filter((p) => p.edgeId !== edgeId),
          },
          missionRef.current
        )
      );

      soundEngine.playDelete();
    },
    [commitDesignState, pushUndoSnapshot]
  );

  const handleUpgradeNode = useCallback(
    (nodeId: string) => {
      const prev = simStateRef.current;
      const target = prev.nodes.find((n) => n.id === nodeId);
      if (!target) return;
      if (NODE_CATALOG[target.kind].isSource || target.tier >= 3) return;

      pushUndoSnapshot(prev);

      const nextTier: 1 | 2 | 3 = target.tier === 1 ? 2 : 3;
      commitDesignState((cur) => {
        const nextNodes = cur.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                tier: nextTier,
                pulseIntensity: 1,
              }
            : n
        );
        return recalculateLiveMetrics(
          {
            ...cur,
            nodes: nextNodes,
          },
          missionRef.current
        );
      });

      const meta = getNodeDisplayMeta(target.kind, prev.cloudProvider);
      soundEngine.playPlace();
      showToast(`Upgraded ${meta.serviceName} to Level ${nextTier}`, 'success');
    },
    [commitDesignState, pushUndoSnapshot, showToast]
  );

  const handleUpdateNodeConfig = useCallback(
    (nodeId: string, configPatch: Partial<NodeConfig>) => {
      const prev = simStateRef.current;
      if (!prev.nodes.some((n) => n.id === nodeId)) return;

      pushUndoSnapshot(prev);

      commitDesignState((cur) => {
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
        return recalculateLiveMetrics(
          {
            ...cur,
            nodes: nextNodes,
          },
          missionRef.current
        );
      });

      soundEngine.playPlace();
    },
    [commitDesignState, pushUndoSnapshot]
  );

  const handleTriggerChaos = useCallback(
    (type: ChaosEventType) => {
      const prevIds = new Set(simStateRef.current.activeChaos.map((c) => c.id));
      const updated = commitSimState((cur) => triggerChaosEvent(cur, type));
      syncSeenTrackers(updated);

      const createdEvent = updated.activeChaos.find((c) => !prevIds.has(c.id));
      const title = createdEvent?.title ?? CHAOS_LABELS[type];
      soundEngine.playFault();
      showToast(`Stress Test Started: ${title}!`, 'danger');
    },
    [commitSimState, showToast, syncSeenTrackers]
  );

  const handleUpdateSandboxTraffic = useCallback(
    (mix: TrafficMix) => {
      commitDesignState((cur) =>
        recalculateLiveMetrics(
          {
            ...cur,
            sandboxTraffic: { ...mix },
          },
          missionRef.current
        )
      );
    },
    [commitDesignState]
  );

  const handleToggleSolution = useCallback(() => {
    const practice = practiceRef.current;
    const current = simStateRef.current;
    if (!practice) {
      practiceRef.current = { state: current, history: historyRef.current, ghost: showGhostBlueprint };
    } else {
      practiceRef.current = null;
    }
    historyRef.current = practice?.history ?? [];
    const next = practice?.state ?? createWorkedExample(missionRef.current, current.cloudProvider);
    syncSeenTrackers(next);
    commitSimState(() => next);
    setInSolution(!practice);
    setRailCollapsed(false);
    setShowGhostBlueprint(practice?.ghost ?? false);
    setShowTriangleOverlay(false);
    setSelectedNodeId(null);
    setChaosOpen(false);
    setTool({ mode: 'select' });
    dismissToast();
    dismissCapAlert();
  }, [commitSimState, dismissCapAlert, dismissToast, showGhostBlueprint, syncSeenTrackers]);

  const handleResetMission = useCallback(() => {
    const activeMission = missionRef.current;
    const prev = simStateRef.current;
    pushUndoSnapshot(prev);
    if (!practiceRef.current) clearMissionDesign(activeMission.id);

    const fresh = practiceRef.current
      ? createWorkedExample(activeMission, prev.cloudProvider)
      : createInitialSimulationState(activeMission, prev.cloudProvider);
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
    showToast('Reset to starting setup', 'info');
  }, [dismissCapAlert, pushUndoSnapshot, showToast, syncSeenTrackers]);

  const handleResetAllAppState = useCallback(() => {
    clearAllAppStorage();

    const firstMission = ALL_MISSIONS[0] ?? getMissionById('L1');
    practiceRef.current = null;
    historyRef.current = [];
    nodeCounterRef.current = 1;
    missionRef.current = firstMission;

    const freshState = createInitialSimulationState(firstMission, 'generic', false);
    syncSeenTrackers(freshState);
    simStateRef.current = freshState;
    setSimState(freshState);

    setCompletedMissionIds([]);
    setCloudProvider('generic');
    setCurrentMissionId(firstMission.id);
    setSoundEnabled(true);
    soundEngine.setEnabled(true);
    setTheme('dark');
    setGridSize({ ...DEFAULT_GRID_SIZE });
    setInSolution(false);
    setTool({ mode: 'select' });
    setDockDrag(null);
    setSelectedNodeId(null);
    setShowGhostBlueprint(false);
    wasMobileRailOpenRef.current = !isDesktopDock;
    setRailCollapsed(false);
    setShowTriangleOverlay(false);
    setChaosOpen(false);
    setCampaignOpen(false);
    setIacOpen(false);
    setDebriefOpen(false);
    dismissCapAlert();
    setResetEpoch((epoch) => epoch + 1);

    if (typeof document !== 'undefined') {
      const openPopovers = document.querySelectorAll<HTMLElement>('header :popover-open');
      openPopovers.forEach((el) => {
        if (typeof el.hidePopover === 'function') {
          try {
            el.hidePopover();
          } catch {
            // Ignore popover hide errors
          }
        }
      });
    }

    soundEngine.playDelete();
    showToast('All app progress, builds, and settings reset', 'info');
  }, [dismissCapAlert, isDesktopDock, showToast, syncSeenTrackers]);

  const handleUndo = useCallback(() => {
    const snapshot = historyRef.current.pop();
    if (!snapshot) {
      showToast('Nothing to undo', 'info');
      return;
    }

    const restoredEdgeIds = new Set(snapshot.edges.map((e) => e.id));
    const restoredNodeIds = new Set(snapshot.nodes.map((n) => n.id));

    commitDesignState((cur) =>
      recalculateLiveMetrics(
        {
          ...cur,
          nodes: snapshot.nodes,
          edges: snapshot.edges,
          packets: cur.packets.filter((p) => restoredEdgeIds.has(p.edgeId)),
        },
        missionRef.current
      )
    );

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
    showToast('Undid last change', 'info');
  }, [commitDesignState, showToast]);

  const handleToggleGhostBlueprint = useCallback(() => {
    setShowGhostBlueprint((prev) => !prev);
  }, []);

  const handleCancelTool = useCallback(() => {
    setTool({ mode: 'select' });
  }, []);

  const handleStartConnectFromInspector = useCallback(
    (nodeId: string) => {
      setSelectedNodeId(null);
      setTool({ mode: 'connect', fromNodeId: nodeId });
      showToast('Tap or click another component to connect a wire', 'info');
    },
    [showToast]
  );

  // Coordinated overlay handlers so panels never collide across Fold, iPad Mini, and iPad Ultra
  const handleToggleLessonRail = useCallback(() => {
    setRailCollapsed((prev) => {
      const nextCollapsed = !prev;
      if (!nextCollapsed && !isDesktopDock) {
        setSelectedNodeId(null);
        setChaosOpen(false);
        setShowTriangleOverlay(false);
      }
      return nextCollapsed;
    });
  }, [isDesktopDock]);

  const handleSelectNode = useCallback(
    (nodeId: string | null) => {
      setSelectedNodeId(nodeId);
      if (nodeId !== null) {
        setChaosOpen(false);
        if (!canDualRightPanels) {
          setShowTriangleOverlay(false);
        }
        if (!isDesktopDock) {
          setRailCollapsed(true);
        }
      }
    },
    [canDualRightPanels, isDesktopDock]
  );

  const handleToggleChaos = useCallback(() => {
    setChaosOpen((prev) => {
      const next = !prev;
      if (next) {
        setSelectedNodeId(null);
        setShowTriangleOverlay(false);
        if (!isDesktopDock) {
          setRailCollapsed(true);
        }
      }
      return next;
    });
  }, [isDesktopDock]);

  const handleToggleTriangleOverlay = useCallback(() => {
    setShowTriangleOverlay((prev) => {
      const next = !prev;
      if (next) {
        setChaosOpen(false);
        if (!canDualRightPanels) {
          setSelectedNodeId(null);
        }
        if (!isDesktopDock) {
          setRailCollapsed(true);
        }
      }
      return next;
    });
  }, [canDualRightPanels, isDesktopDock]);

  // Global keyboard shortcuts (Space, V, W, X/Delete/Backspace, Escape, Ctrl/Cmd+Z, G)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key;
      const lower = key.toLowerCase();
      if (key === 'Escape' && document.querySelector('[data-lesson-tip]')) return;
      if (event.target instanceof Element && event.target.closest('[data-board-menu]')) return;
      if (document.querySelector('header :popover-open')) return;
      if (event.target instanceof Element && event.target.closest('button, summary, a') &&
          (key === 'Enter' || key === ' ')) return;

      // Escape works even when a modal or control is focused; capture phase prevents double-closing
      if (key === 'Escape') {
        if (campaignOpen) {
          event.stopPropagation();
          setCampaignOpen(false);
          return;
        }
        if (iacOpen) {
          event.stopPropagation();
          setIacOpen(false);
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
        if (!isDesktopDock && !railCollapsed) {
          setRailCollapsed(true);
          return;
        }
        return;
      }

      if (isEditableElement(event.target) || campaignOpen || iacOpen || debriefOpen) {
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

      if (key === '[') {
        if (hasPrevMission) {
          event.preventDefault();
          handlePrevMission();
        }
        return;
      }

      if (key === ']') {
        if (hasNextMission) {
          event.preventDefault();
          handleNextMission();
        }
        return;
      }

      if (key === 'Enter' && !practiceRef.current && simStateRef.current.missionComplete && hasNextMission) {
        event.preventDefault();
        handleNextMission();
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
            showToast('Starting traffic source cannot be deleted', 'warning');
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
    handleNextMission,
    handlePrevMission,
    handleToggleGhostBlueprint,
    handleToggleRunning,
    handleUndo,
    hasNextMission,
    hasPrevMission,
    iacOpen,
    isDesktopDock,
    railCollapsed,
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

  const showChaosInDock = useMemo(() => {
    return (
      Boolean(currentMission.autoChaos) ||
      currentMission.act === 'staff-boss' ||
      currentMission.act === 'sandbox' ||
      currentMission.order >= 9 ||
      simState.activeChaos.length > 0
    );
  }, [currentMission.act, currentMission.autoChaos, currentMission.order, simState.activeChaos.length]);

  const showTrafficLegend = useMemo(() => {
    if (currentMission.order > 3 || currentMission.act === 'sandbox') {
      return true;
    }
    const activeKindCount = Object.values(activeTraffic).filter(
      (qps) => qps > 0
    ).length;
    return activeKindCount > 2;
  }, [activeTraffic, currentMission.act, currentMission.order]);

  const toastToneStyle = (() => {
    if (!toast) return '';
    switch (toast.tone) {
      case 'success':
        return 'border-l-[2px] border-l-ok';
      case 'danger':
        return 'border-l-[2px] border-l-danger';
      case 'warning':
        return 'border-l-[2px] border-l-warn';
      case 'info':
      default:
        return 'border-l-[2px] border-l-cyan';
    }
  })();

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-void text-ink">
      {/* Top Telemetry Bar */}
      <TelemetryBar
        inSolution={inSolution}
        onToggleSolution={handleToggleSolution}
        onUndo={handleUndo}
        canUndo={historyRef.current.length > 0}
        mission={currentMission}
        state={simState}
        soundEnabled={soundEnabled}
        theme={theme}
        showTriangleOverlay={showTriangleOverlay}
        isSyllabusOpen={campaignOpen}
        isIacOpen={iacOpen}
        isLessonRailOpen={!railCollapsed}
        onToggleLessonRail={handleToggleLessonRail}
        onToggleTriangleOverlay={handleToggleTriangleOverlay}
        onChangeCloud={handleChangeCloud}
        onToggleRunning={handleToggleRunning}
        onChangeSpeed={handleChangeSpeed}
        onToggleSound={handleToggleSound}
        onToggleTheme={handleToggleTheme}
        onOpenCampaign={() => setCampaignOpen((prev) => !prev)}
        onOpenIac={() => setIacOpen((prev) => !prev)}
        onOpenDebrief={() => setDebriefOpen(true)}
        onToggleChaos={handleToggleChaos}
      />

      {/* Mobile / Tablet Lesson & Help Entry Strip (discoverable when overlay drawer is closed) */}
      {!isDesktopDock && railCollapsed && (
        <div
          role="region"
          aria-label="Lesson guide and help"
          className="lg:hidden shrink-0 border-b border-line bg-panel py-1.5 pl-[calc(0.625rem+env(safe-area-inset-left,0px))] pr-[calc(0.625rem+env(safe-area-inset-right,0px))] flex items-center justify-between gap-2"
        >
          <button
            type="button"
            onClick={handleToggleLessonRail}
            title={currentMission.title}
            aria-label={`Open lesson guide: ${currentMission.title}`}
            className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer group min-h-[32px]"
          >
            <span className="shrink-0 inline-flex h-5 items-center rounded-[2px] border border-line bg-card px-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.06em] text-volt-ink">
              {currentMission.code}
            </span>
            <span className="min-w-0 truncate text-[12px] font-medium text-ink transition-colors group-hover:text-volt-ink">
              {inSolution
                ? 'Solution · Temporary build'
                : simState.missionComplete
                  ? `${currentMission.title} · Complete`
                  : currentMission.title}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleLessonRail}
            aria-label="Open lesson guide and help"
            className="shrink-0 inline-flex min-h-[34px] items-center gap-1.5 rounded-[2px] border border-volt-ink/70 bg-card px-2.5 py-1 font-mono-tech text-[10.5px] font-bold uppercase tracking-[0.06em] text-volt-ink transition-colors hover:border-line-strong/40 hover:bg-volt hover:text-volt-on cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{inSolution ? 'Why it works' : 'Lesson'}</span>
          </button>
        </div>
      )}

      {/* Main Workspace Body */}
      <div className="flex-1 flex relative overflow-hidden min-h-0">
        {/* Left Pedagogical Learning Rail */}
        <LearningRail
          key={`${currentMission.id}-${resetEpoch}`}
          inSolution={inSolution}
          onToggleRunning={handleToggleRunning}
          mission={currentMission}
          state={simState}
          lessonNumber={currentMissionIndex + 1}
          totalLessons={ALL_MISSIONS.filter(mission => mission.act !== 'sandbox').length}
          onOpenScaleLab={() => { if (!chaosOpen) handleToggleChaos(); }}
          nextMissionTitle={nextMission?.title}
          completedMissionIds={completedMissionIds}
          showGhostBlueprint={showGhostBlueprint}
          collapsed={railCollapsed}
          isOverlayMode={!isDesktopDock}
          onToggleCollapse={handleToggleLessonRail}
          onToggleGhostBlueprint={handleToggleGhostBlueprint}
          onToggleSolution={handleToggleSolution}
          onResetMission={handleResetMission}
          onPrevMission={handlePrevMission}
          hasPrevMission={hasPrevMission}
          onNextMission={handleNextMission}
          hasNextMission={hasNextMission}
          onOpenCampaignModal={() => setCampaignOpen(true)}
          onOpenDebrief={() => setDebriefOpen(true)}
        />

        {/* Primary 2D Orthogonal Canvas & Floating HUD Layer */}
        <main inert={!isDesktopDock && !railCollapsed} className="flex-1 flex flex-col md:flex-row relative overflow-hidden min-w-0">
          <section aria-label="Design board" className="relative flex-1 min-w-0 min-h-0 overflow-hidden">
          <IsoCityCanvas
            key={`${currentMission.id}-${inSolution}-${resetEpoch}`}
            state={simState}
            mission={currentMission}
            tool={tool}
            selectedNodeId={selectedNodeId}
            showGhostBlueprint={showGhostBlueprint}
            theme={theme}
            dockDrag={dockDrag}
            minGridSize={minGridSize}
            onChangeGridSize={handleChangeGridSize}
            dropTileResolverRef={dropTileResolverRef}
            onSelectNode={handleSelectNode}
            onPlaceNode={handlePlaceNode}
            onMoveNode={handleMoveNode}
            onStartConnect={handleStartConnectFromInspector}
            onUpgradeNode={handleUpgradeNode}
            onConnectNodes={handleConnectNodes}
            onDeleteNode={handleDeleteNode}
            onDeleteEdge={handleDeleteEdge}
            onCancelTool={handleCancelTool}
          />

          {/* Floating Top-Left Collapsible Traffic Key (hidden on 2-packet beginner lessons) */}
          {showTrafficLegend && (
            <TrafficLegend
              key={resetEpoch}
              packets={simState.packets}
              traffic={activeTraffic}
              collapsed={true}
            />
          )}

          {/* Marathon Engineering Cap Guardrail Banner (top-center, 100% opaque) */}
          {capAlert && (
            <div className="pointer-events-none absolute top-2 sm:top-3 left-1/2 z-40 w-[min(496px,calc(100%-1rem))] sm:w-[min(496px,calc(100%-2rem))] -translate-x-1/2">
              <div
                role="alert"
                aria-live="assertive"
                className="pointer-events-auto relative max-h-[calc(100dvh-10rem)] overflow-y-auto overscroll-contain rounded-[2px] border border-line-strong bg-panel shadow-[var(--t-shadow-panel)]"
              >
                <div className="h-[2px] w-full bg-danger" aria-hidden="true" />
                <div className="p-3 sm:p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-danger" />
                      <span className="font-mono-tech tabular-nums inline-flex items-center rounded-[2px] bg-danger px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-panel">
                        Limit Reached ({capAlert.currentCount}/{capAlert.maxCount})
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={dismissCapAlert}
                      aria-label="Dismiss component limit warning"
                      className="font-mono-tech inline-flex min-h-[36px] sm:min-h-[30px] shrink-0 items-center gap-1 rounded-[2px] border border-line-strong bg-card px-3 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:border-volt-ink hover:text-volt-ink cursor-pointer"
                    >
                      <span>Got it</span>
                      <X className="h-3 w-3" />
                    </button>
                  </div>

                  <div>
                    <h3 className="font-display text-[14px] sm:text-[15px] font-bold uppercase leading-tight tracking-[0.01em] text-ink">
                      {capAlert.title}
                    </h3>
                    <p className="mt-1 text-[12px] leading-relaxed text-ink-secondary">
                      {capAlert.reason}
                    </p>
                  </div>

                  <div className="rounded-[2px] border border-line border-l-[2px] border-l-ok bg-card px-3 py-2 text-[12px] leading-snug text-ink">
                    <span className="font-mono-tech mr-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-ok">
                      Try instead:{' '}
                    </span>
                    <span>{capAlert.alternative}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Non-blocking Floating Completion Payoff Bar (above BuildDock + safe area) */}
          {!inSolution && railCollapsed && simState.missionComplete && !capAlert && (
            <div className="pointer-events-none absolute bottom-[calc(112px+env(safe-area-inset-bottom,0px))] sm:bottom-[calc(70px+env(safe-area-inset-bottom,0px))] left-1/2 z-30 flex w-[calc(100%-1rem)] sm:w-auto max-w-[min(560px,calc(100%-1rem))] -translate-x-1/2 justify-center">
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-auto flex w-full sm:w-auto flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3 rounded-[2px] border border-ok/60 bg-panel py-1.5 pl-3 pr-2 shadow-[var(--t-shadow-panel)]"
              >
                <span className="inline-flex min-w-0 items-center gap-1.5 font-mono-tech text-[11.5px] font-semibold text-ok">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    <span className="sm:hidden">{currentMission.code} Complete</span>
                    <span className="hidden sm:inline">
                      {currentMission.code} {currentMission.title} Complete
                    </span>
                  </span>
                </span>
                {hasNextMission && nextMission ? (
                  <button
                    type="button"
                    onClick={handleNextMission}
                    className="inline-flex min-h-[34px] sm:min-h-[28px] shrink-0 items-center gap-1.5 rounded-[2px] bg-volt px-2.5 py-1 font-mono-tech text-[11px] font-bold text-volt-on transition-colors hover:bg-volt-hover whitespace-nowrap cursor-pointer"
                  >
                    <span>
                      <span className="sm:hidden">Next Lesson</span>
                      <span className="hidden sm:inline">Next: {nextMission.title}</span>
                    </span>
                    <ArrowRight className="h-3 w-3 shrink-0" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCampaignOpen(true)}
                    className="inline-flex min-h-[34px] sm:min-h-[28px] shrink-0 items-center gap-1.5 rounded-[2px] border border-line-strong bg-card px-2.5 py-1 font-mono-tech text-[11px] font-bold text-ink transition-colors hover:border-volt-ink hover:text-volt-ink whitespace-nowrap cursor-pointer"
                  >
                    <span>All Lessons</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Calm Transient Toast (above BuildDock + safe area, hidden when completion bar is up) */}
          {toast && !capAlert && (inSolution || !simState.missionComplete) && (
            <div className="pointer-events-none absolute bottom-[calc(112px+env(safe-area-inset-bottom,0px))] sm:bottom-[calc(70px+env(safe-area-inset-bottom,0px))] left-1/2 z-40 flex w-[calc(100%-1rem)] sm:w-auto max-w-[min(540px,calc(100%-1rem))] -translate-x-1/2 justify-center">
              <div
                role="status"
                aria-live="polite"
                className={`pointer-events-auto flex max-w-full items-center gap-2 rounded-[2px] border border-line-strong bg-panel py-1.5 pl-3 pr-2 text-[11.5px] sm:text-[12px] text-ink shadow-[var(--t-shadow-panel)] transition-colors ${toastToneStyle}`}
              >
                {toast.tone === 'success' && (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ok" />
                )}
                {toast.tone === 'danger' && (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-danger" />
                )}
                {toast.tone === 'warning' && (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warn" />
                )}
                {toast.tone === 'info' && (
                  <Info className="h-3.5 w-3.5 shrink-0 text-cyan" />
                )}
                <span className="min-w-0 font-mono-tech text-[11.5px] sm:text-[12px] font-medium tracking-[0.01em] text-ink sm:whitespace-nowrap line-clamp-2">
                  {toast.text}
                </span>
                <button
                  type="button"
                  onClick={dismissToast}
                  aria-label="Dismiss notification"
                  className="-mr-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] text-ink-secondary transition-colors hover:bg-card hover:text-ink cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Floating DDIA Triangle Radar Popover (< md bottom sheet, md+ right panel, xl+ dual-panel offset) */}
          {showTriangleOverlay && (
            <div
              className="pointer-events-auto fixed inset-x-0 bottom-0 z-40 flex max-h-[72dvh] flex-col sm:inset-x-3 sm:bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:max-h-[62dvh] md:absolute md:inset-x-auto md:bottom-auto md:top-[56px] md:right-3 md:z-30 md:max-h-[calc(100%-7.75rem-env(safe-area-inset-bottom,0px))] transition-all duration-200"
            >
              <TriangleRadar
                telemetry={simState.telemetry}
                compact={Boolean(selectedNode) && canDualRightPanels}
                nodes={simState.nodes}
                theme={theme}
                onClose={() => setShowTriangleOverlay(false)}
              />
            </div>
          )}


          {/* Floating GameDay Chaos & Traffic Deck */}
          {(chaosOpen || currentMission.act === 'sandbox') && (
            <div hidden={!chaosOpen} key={`${currentMission.id}-${inSolution}-${resetEpoch}`}>
              <ChaosDeck
                mission={currentMission}
                state={simState}
                onTriggerChaos={handleTriggerChaos}
                onUpdateSandboxTraffic={handleUpdateSandboxTraffic}
                onClose={() => setChaosOpen(false)}
              />
            </div>
          )}

          {/* Floating Bottom Build Dock */}
          <BuildDock
            key={resetEpoch}
            mission={currentMission}
            nodes={simState.nodes}
            cloudProvider={simState.cloudProvider}
            tool={tool}
            chaosOpen={chaosOpen}
            showChaos={showChaosInDock}
            activeChaosCount={simState.activeChaos.length}
            dockDrag={dockDrag}
            onDockDragChange={setDockDrag}
            onDockDrop={handleDockDrop}
            onSetTool={setTool}
            onToggleChaos={handleToggleChaos}
            onCapBlocked={(kind) => triggerCapAlert(kind)}
          />
          </section>
          {selectedNode && (
            <NodeInspector
              node={selectedNode}
              mission={currentMission}
              allNodes={simState.nodes}
              cloudProvider={simState.cloudProvider}
              preferOverviewDefault={currentMission.order <= 1}
              onClose={() => setSelectedNodeId(null)}
              onUpgradeNode={handleUpgradeNode}
              onDeleteNode={handleDeleteNode}
              onStartConnect={handleStartConnectFromInspector}
              onUpdateConfig={handleUpdateNodeConfig}
            />
          )}
        </main>
      </div>

      {/* Full-Screen Campaign Map Modal */}
      {campaignOpen && (
        <CampaignModal
          missions={ALL_MISSIONS}
          currentMissionId={currentMission.id}
          completedMissionIds={completedMissionIds}
          onSelectMission={handleSelectMission}
          onResetAllAppState={handleResetAllAppState}
          onClose={() => setCampaignOpen(false)}
        />
      )}

      {/* Infrastructure as Code Viewer Modal */}
      {iacOpen && (
        <IacModal
          key={`${currentMission.id}-${resetEpoch}`}
          mission={currentMission}
          state={simState}
          inSolution={inSolution}
          onChangeCloud={handleChangeCloud}
          onClose={() => setIacOpen(false)}
        />
      )}

      {/* Full-Screen Staff Architecture & Capacity Debrief Modal */}
      {debriefOpen && (
        <InterviewDebriefModal
          key={resetEpoch}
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
