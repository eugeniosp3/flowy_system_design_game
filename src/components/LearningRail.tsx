import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cable,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { CLOUD_PROVIDERS } from '../data/cloudProviders';
import {
  getMissionGuidedSteps,
  type MissionGuidedStep,
} from '../data/componentGuides';
import type {
  MissionAct,
  MissionDefinition,
  NodeKind,
  ObjectiveContext,
  SimulationState,
} from '../types/game';

export interface LearningRailProps {
  mission: MissionDefinition;
  state: SimulationState;
  lessonNumber: number;
  totalLessons: number;
  nextMissionTitle?: string;
  completedMissionIds: string[];
  showGhostBlueprint: boolean;
  collapsed: boolean;
  isOverlayMode?: boolean;
  onToggleCollapse: () => void;
  onToggleGhostBlueprint: () => void;
  onApplyBlueprint: () => void;
  onResetMission: () => void;
  onPrevMission: () => void;
  hasPrevMission: boolean;
  onNextMission: () => void;
  hasNextMission: boolean;
  onOpenCampaignModal: () => void;
  onOpenDebrief?: () => void;
  onPickNodeKind?: (kind: NodeKind) => void;
  onSelectToolMode?: (mode: 'select' | 'connect' | 'delete') => void;
  onTriggerQuickChaos?: () => void;
}

interface EvaluatedObjective {
  id: string;
  label: string;
  detail: string;
  passed: boolean;
  currentText: string;
  targetText: string;
}

interface CompactSlaPill {
  id: string;
  tag: string;
  value: string;
  passed: boolean;
  tooltip: string;
}

const TOPOLOGY_ONLY_OBJECTIVE_IDS: ReadonlySet<string> = new Set([
  'l1-topology',
  'l2-lb-pool',
  'l3-cache-path',
  'l4-cdn-edge',
  'l5-replicas',
  'l6-pipeline',
  'l7-gw-edge',
  'l8-sharded-db',
  'l9-monitor',
  'meta-hybrid',
  'wa-ws-fleet',
  'st-ha-outbox',
  'nf-planes',
]);

function formatSectionLabel(act: MissionAct): string {
  switch (act) {
    case 'foundations':
      return 'FOUNDATIONS';
    case 'scale':
      return 'SCALE & CHAOS';
    case 'staff-boss':
      return 'STAFF BOSS';
    case 'sandbox':
      return 'SANDBOX';
  }
}

function formatSecondsCompact(seconds: number): string {
  return Number.isInteger(seconds) ? `${seconds}s` : `${seconds.toFixed(1)}s`;
}

function buildCompactSlaPill(
  objective: EvaluatedObjective,
  mission: MissionDefinition,
  state: SimulationState,
): CompactSlaPill {
  const { telemetry } = state;
  const hasTraffic = telemetry.totalCompleted > 0;
  const tooltip = `${objective.label}: ${objective.currentText} (target ${objective.targetText}) — ${objective.detail}`;

  if (objective.id.endsWith('-avail')) {
    return {
      id: objective.id,
      tag: 'AVAIL',
      value: hasTraffic ? `${telemetry.availabilityPct.toFixed(1)}%` : '--',
      passed: objective.passed,
      tooltip,
    };
  }

  if (
    objective.id.endsWith('-p99') ||
    objective.id === 'wa-latency' ||
    objective.id === 'yt-metadata'
  ) {
    return {
      id: objective.id,
      tag: 'P99',
      value: hasTraffic ? `${Math.round(telemetry.p99LatencyMs)}ms` : '--',
      passed: objective.passed,
      tooltip,
    };
  }

  if (objective.id.endsWith('-budget')) {
    return {
      id: objective.id,
      tag: 'COST',
      value: `$${Math.round(telemetry.costPerHour)}/$${mission.budgetPerHour}`,
      passed: objective.passed,
      tooltip,
    };
  }

  if (
    objective.id === 'l3-hit-rate' ||
    objective.id === 'l8-cache-active' ||
    objective.id === 'meta-cache'
  ) {
    return {
      id: objective.id,
      tag: 'CACHE',
      value: `${Math.round(telemetry.cacheHitRatePct)}%`,
      passed: objective.passed,
      tooltip,
    };
  }

  if (objective.id === 'l4-offload' || objective.id === 'yt-cdn') {
    return {
      id: objective.id,
      tag: 'CDN',
      value: `${Math.round(telemetry.cdnOffloadPct)}%`,
      passed: objective.passed,
      tooltip,
    };
  }

  if (
    objective.id === 'l6-chunked-pct' ||
    objective.id === 'yt-pipeline' ||
    objective.id === 'wa-media'
  ) {
    return {
      id: objective.id,
      tag: 'CHUNK',
      value: `${Math.round(telemetry.chunkedFreightPct)}%`,
      passed: objective.passed,
      tooltip,
    };
  }

  if (objective.id === 'l7-block-rate') {
    const pct = objective.currentText.replace(/\s*blocked$/i, '');
    return {
      id: objective.id,
      tag: 'WAF',
      value: pct,
      passed: objective.passed,
      tooltip,
    };
  }

  if (objective.id === 'st-waf') {
    const hasAttackFlow =
      telemetry.blockedAttackQps > 0 || telemetry.leakedAttackQps > 0;
    return {
      id: objective.id,
      tag: 'WAF',
      value: hasAttackFlow
        ? `${Math.round(telemetry.leakedAttackQps)}/s leak`
        : '--',
      passed: objective.passed,
      tooltip,
    };
  }

  if (objective.id === 'l9-zero-spof') {
    return {
      id: objective.id,
      tag: 'SPOF',
      value: `${telemetry.spofNodes.length}`,
      passed: objective.passed,
      tooltip,
    };
  }

  if (objective.id === 'l9-chaos' || objective.id === 'nf-chaos') {
    return {
      id: objective.id,
      tag: 'CHAOS',
      value: `${state.chaosSurvivedCount}/1`,
      passed: objective.passed,
      tooltip,
    };
  }

  if (objective.id === 'st-durability') {
    return {
      id: objective.id,
      tag: 'DURAB',
      value: `${telemetry.durabilityPct.toFixed(1)}%`,
      passed: objective.passed,
      tooltip,
    };
  }

  if (objective.id === 'nf-perf') {
    return {
      id: objective.id,
      tag: 'P99',
      value: hasTraffic
        ? `${Math.round(telemetry.p99LatencyMs)}ms · ${Math.round(telemetry.durabilityPct)}%`
        : '--',
      passed: objective.passed,
      tooltip,
    };
  }

  if (objective.id === 'sb-grade') {
    return {
      id: objective.id,
      tag: 'GRADE',
      value: telemetry.overallGrade,
      passed: objective.passed,
      tooltip,
    };
  }

  if (objective.id === 'sb-pillars') {
    return {
      id: objective.id,
      tag: 'PILLARS',
      value: `R${Math.round(telemetry.reliabilityScore)} S${Math.round(telemetry.scalabilityScore)}`,
      passed: objective.passed,
      tooltip,
    };
  }

  return {
    id: objective.id,
    tag: objective.label.split(' ')[0].toUpperCase().slice(0, 6),
    value: objective.currentText,
    passed: objective.passed,
    tooltip,
  };
}

export function LearningRail({
  mission,
  state,
  lessonNumber,
  totalLessons,
  nextMissionTitle,
  completedMissionIds,
  showGhostBlueprint,
  collapsed,
  isOverlayMode,
  onToggleCollapse,
  onToggleGhostBlueprint,
  onApplyBlueprint,
  onResetMission,
  onPrevMission,
  hasPrevMission,
  onNextMission,
  hasNextMission,
  onOpenCampaignModal,
  onOpenDebrief,
  onPickNodeKind,
  onSelectToolMode,
  onTriggerQuickChaos,
}: LearningRailProps) {
  const [conceptExpanded, setConceptExpanded] = useState<boolean>(false);
  const [stuckOpen, setStuckOpen] = useState<boolean>(false);
  const [qaOpen, setQaOpen] = useState<boolean>(false);
  const [revealedHintCount, setRevealedHintCount] = useState<number>(0);
  const [expandedProbes, setExpandedProbes] = useState<Record<number, boolean>>({});

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const qaSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setConceptExpanded(false);
    setStuckOpen(false);
    setQaOpen(false);
    setRevealedHintCount(0);
    setExpandedProbes({});
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0 });
    }
  }, [mission.id]);

  const objectiveContext = useMemo<ObjectiveContext>(
    () => ({
      nodes: state.nodes,
      edges: state.edges,
      telemetry: state.telemetry,
      chaosSurvivedCount: state.chaosSurvivedCount,
    }),
    [state.nodes, state.edges, state.telemetry, state.chaosSurvivedCount],
  );

  const evaluatedObjectives = useMemo<EvaluatedObjective[]>(
    () =>
      mission.objectives.map((objective) => {
        const result = objective.evaluate(objectiveContext);
        return {
          id: objective.id,
          label: objective.label,
          detail: objective.detail,
          passed: result.passed,
          currentText: result.currentText,
          targetText: result.targetText,
        };
      }),
    [mission.objectives, objectiveContext],
  );

  const guidedSteps = useMemo<MissionGuidedStep[]>(
    () => getMissionGuidedSteps(mission, state, state.cloudProvider),
    [mission, state],
  );

  const completedStepCount = useMemo(
    () => guidedSteps.filter((step) => step.passed).length,
    [guidedSteps],
  );

  const activeStepIndex = useMemo(
    () => guidedSteps.findIndex((step) => !step.passed),
    [guidedSteps],
  );

  const allStepsPassed =
    guidedSteps.length > 0 && completedStepCount === guidedSteps.length;

  const passedObjectivesCount = useMemo(
    () => evaluatedObjectives.filter((objective) => objective.passed).length,
    [evaluatedObjectives],
  );

  const totalObjectives = evaluatedObjectives.length;
  const allObjectivesPassed =
    totalObjectives > 0 && passedObjectivesCount === totalObjectives;

  const firstFailingObjective = useMemo(
    () => evaluatedObjectives.find((objective) => !objective.passed) ?? null,
    [evaluatedObjectives],
  );

  const slaPills = useMemo<CompactSlaPill[]>(
    () =>
      evaluatedObjectives
        .filter((objective) => !TOPOLOGY_ONLY_OBJECTIVE_IDS.has(objective.id))
        .map((objective) => buildCompactSlaPill(objective, mission, state)),
    [evaluatedObjectives, mission, state],
  );

  const isCleared =
    completedMissionIds.includes(mission.id) || state.missionComplete;
  const totalHints = mission.hints.length;
  const activeCloud = CLOUD_PROVIDERS[state.cloudProvider];
  const showCloudNotes =
    state.cloudProvider !== 'generic' || mission.act !== 'foundations';

  const clampedSustainSec =
    mission.sustainSeconds > 0
      ? Math.min(state.sustainProgressSec, mission.sustainSeconds)
      : 0;
  const sustainPercent =
    mission.sustainSeconds > 0
      ? Math.min(
          100,
          Math.max(0, (clampedSustainSec / mission.sustainSeconds) * 100),
        )
      : state.missionComplete
        ? 100
        : 0;

  const isVerifying =
    !state.missionComplete && allObjectivesPassed && mission.sustainSeconds > 0;

  const handleToggleStuck = () => {
    setStuckOpen((prev) => {
      const next = !prev;
      if (next && revealedHintCount === 0 && totalHints > 0) {
        setRevealedHintCount(1);
      }
      return next;
    });
  };

  const handleRevealNextHint = () => {
    if (totalHints === 0) return;
    setRevealedHintCount((prev) => Math.min(totalHints, prev + 1));
  };

  const handleToggleProbe = (index: number) => {
    setExpandedProbes((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const handleJumpToInterviewQa = () => {
    setQaOpen(true);
    window.requestAnimationFrame(() => {
      qaSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  const handleStepCta = (cta: NonNullable<MissionGuidedStep['cta']>) => {
    switch (cta.action) {
      case 'place':
        if (cta.kind) {
          onPickNodeKind?.(cta.kind);
        }
        break;
      case 'wire':
        onSelectToolMode?.('connect');
        break;
      case 'delete':
        onSelectToolMode?.('delete');
        break;
      case 'chaos':
        onTriggerQuickChaos?.();
        break;
      case 'ghost':
        onToggleGhostBlueprint();
        break;
    }

    if (
      isOverlayMode ||
      (typeof window !== 'undefined' && window.innerWidth < 1024)
    ) {
      onToggleCollapse();
    }
  };

  if (collapsed) {
    return (
      <aside
        aria-label="Collapsed lesson rail"
        className="relative z-20 hidden lg:flex h-full w-12 shrink-0 flex-col items-center justify-between border-r border-[#282D3A] bg-[#111318] py-3 select-none"
      >
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand Lesson Pane"
            aria-label="Expand Lesson Pane"
            className="flex h-9 w-9 items-center justify-center border border-[#282D3A] bg-[#181B22] text-[#9BA3B4] transition-colors hover:border-[#D8FF00] hover:text-[#D8FF00] cursor-pointer"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenCampaignModal}
            title={`Lesson ${lessonNumber} of ${totalLessons} · Open Syllabus`}
            aria-label="Open Lesson Syllabus"
            className="flex h-9 w-9 items-center justify-center border border-[#282D3A] bg-[#181B22] text-[#9BA3B4] transition-colors hover:border-[#D8FF00] hover:text-[#D8FF00] cursor-pointer"
          >
            <List className="h-4 w-4" />
          </button>

          <div
            title={`Lesson ${lessonNumber}/${totalLessons}: ${mission.title}`}
            className="flex flex-col items-center gap-1 pt-0.5"
          >
            <span className="font-mono-tech tabular-nums text-[10px] font-semibold text-[#F4F6F9]">
              {lessonNumber}/{totalLessons}
            </span>
            {isCleared && (
              <span
                aria-label="Lesson cleared"
                className="flex h-4 w-4 items-center justify-center bg-[#22E584] text-[#090A0D]"
              >
                <Check className="h-2.5 w-2.5 stroke-[3]" />
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={onPrevMission}
            disabled={!hasPrevMission}
            title="Previous Lesson"
            aria-label="Previous Lesson"
            className="flex h-9 w-9 items-center justify-center border border-[#282D3A] bg-[#181B22] text-[#9BA3B4] transition-colors hover:border-[#5E6678] hover:text-[#F4F6F9] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onNextMission}
            disabled={!hasNextMission}
            title="Next Lesson"
            aria-label="Next Lesson"
            className={`flex h-9 w-9 items-center justify-center border transition-colors disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer ${
              state.missionComplete && hasNextMission
                ? 'border-[#D8FF00] bg-[#D8FF00] text-[#090A0D] hover:bg-[#E4FF4D]'
                : 'border-[#282D3A] bg-[#181B22] text-[#9BA3B4] hover:border-[#5E6678] hover:text-[#F4F6F9]'
            }`}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex lg:static lg:inset-auto lg:z-20 lg:h-full lg:shrink-0">
      {/* Dark matte click-outside scrim for < lg overlay mode */}
      <div
        aria-hidden="true"
        onClick={onToggleCollapse}
        className="fixed inset-0 bg-black/65 lg:hidden"
      />

      <aside
        aria-label="Lesson instructions and tasks"
        className="relative z-10 flex h-full w-[min(340px,88vw)] sm:w-[368px] lg:w-[296px] xl:w-[320px] 2xl:w-[356px] shrink-0 flex-col border-r border-[#3D4457] lg:border-[#282D3A] bg-[#111318] text-[#F4F6F9] shadow-[16px_0_48px_rgba(0,0,0,0.72)] lg:shadow-none pl-[env(safe-area-inset-left,0px)]"
      >
        {/* 1. Calm Header */}
        <header className="shrink-0 border-b border-[#282D3A] bg-[#111318] px-4 2xl:px-5 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] lg:pt-3 pb-3 2xl:pb-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="font-mono-tech tabular-nums truncate text-[10px] 2xl:text-[10.5px] uppercase tracking-[0.09em] text-[#5E6678]">
                LESSON {lessonNumber} OF {totalLessons} · {formatSectionLabel(mission.act)}
              </span>

              {isCleared && (
                <span className="font-mono-tech inline-flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-[#22E584]">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                  Cleared
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleCollapse}
              title={isOverlayMode ? 'Close lesson pane' : 'Collapse lesson pane'}
              aria-label={isOverlayMode ? 'Close lesson pane' : 'Collapse lesson pane'}
              className="flex h-9 w-9 lg:h-7 lg:w-7 shrink-0 items-center justify-center border border-[#282D3A] lg:border-transparent bg-[#181B22] lg:bg-transparent text-[#9BA3B4] lg:text-[#5E6678] transition-colors hover:border-[#D8FF00] lg:hover:border-transparent hover:text-[#D8FF00] lg:hover:text-[#F4F6F9] cursor-pointer"
            >
              <X className="h-4 w-4 lg:hidden" />
              <PanelLeftClose className="hidden lg:block h-3.5 w-3.5" />
            </button>
          </div>

          <h1 className="font-display mt-1.5 text-[17px] 2xl:text-[19px] font-bold leading-snug tracking-[-0.015em] text-[#F4F6F9]">
            {mission.title}
          </h1>

          <p className="mt-0.5 text-[12px] 2xl:text-[13px] leading-snug text-[#9BA3B4]">
            {mission.subtitle}
          </p>
        </header>

        {/* 2. Scrollable Lesson Body */}
        <div
          ref={scrollContainerRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3.5 2xl:px-5 2xl:py-4 space-y-4"
        >
          {/* A. SQLBolt Short Concept */}
          <section aria-label="Key architectural idea">
            <span className="font-mono-tech block text-[9.5px] 2xl:text-[10px] uppercase tracking-[0.12em] text-[#5E6678]">
              KEY IDEA
            </span>

            <p className="mt-1 text-[12.5px] 2xl:text-[13.5px] leading-relaxed text-[#F4F6F9]">
              {mission.interviewRule}
            </p>

            <button
              type="button"
              onClick={() => setConceptExpanded((prev) => !prev)}
              aria-expanded={conceptExpanded}
              className="mt-1 lg:mt-1.5 inline-flex min-h-[36px] lg:min-h-0 items-center gap-1 text-[11.5px] 2xl:text-[12.5px] font-medium text-[#9BA3B4] transition-colors hover:text-[#D8FF00] cursor-pointer select-none"
            >
              <span>{conceptExpanded ? 'Hide full concept' : 'Read full concept'}</span>
              <ChevronDown
                className={`h-3 w-3 transition-transform duration-150 ${
                  conceptExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            {conceptExpanded && (
              <div className="mt-2 space-y-2 border-l-2 border-[#282D3A] pl-3">
                <p className="text-[12px] 2xl:text-[13px] leading-relaxed text-[#9BA3B4]">
                  {mission.conceptBrief}
                </p>
                <div className="font-mono-tech text-[10px] 2xl:text-[10.5px] tracking-[0.03em] text-[#5E6678]">
                  {mission.ddiaReference}
                </div>
              </div>
            )}
          </section>

          {/* B. Codecademy Numbered 1-2-3 Tasks */}
          <section aria-label="Lesson tasks" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-tech tabular-nums text-[10px] 2xl:text-[10.5px] uppercase tracking-[0.1em] text-[#5E6678]">
                TASKS ·{' '}
                <span
                  className={
                    allStepsPassed ? 'text-[#22E584]' : 'text-[#9BA3B4]'
                  }
                >
                  {completedStepCount}/{guidedSteps.length}
                </span>
              </span>

              {mission.act === 'staff-boss' && (
                <button
                  type="button"
                  onClick={onToggleGhostBlueprint}
                  aria-pressed={showGhostBlueprint}
                  className={`font-mono-tech inline-flex min-h-[32px] lg:min-h-0 items-center gap-1 border px-2 py-1 lg:px-1.5 lg:py-0.5 text-[10px] transition-colors cursor-pointer select-none ${
                    showGhostBlueprint
                      ? 'border-[#00E5FF] bg-[#181B22] text-[#00E5FF]'
                      : 'border-[#282D3A] bg-transparent text-[#9BA3B4] hover:border-[#00E5FF]/70 hover:text-[#00E5FF]'
                  }`}
                >
                  <Layers className="h-2.5 w-2.5 shrink-0" />
                  <span>{showGhostBlueprint ? 'Blueprint On' : 'Blueprint'}</span>
                </button>
              )}
            </div>

            <ol className="space-y-2">
              {guidedSteps.map((step, index) => {
                const isActive = index === activeStepIndex;

                if (step.passed) {
                  return (
                    <li
                      key={step.id}
                      className="flex items-center gap-2.5 py-0.5"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-[18px] w-[18px] shrink-0 items-center justify-center bg-[#22E584] text-[#090A0D]"
                      >
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                      <span className="text-[12.5px] 2xl:text-[13.5px] leading-snug text-[#7C8599]">
                        {step.title}
                      </span>
                    </li>
                  );
                }

                if (isActive) {
                  const ctaLabel =
                    step.cta?.action === 'ghost' && showGhostBlueprint
                      ? 'Hide Blueprint'
                      : step.cta?.label;

                  return (
                    <li
                      key={step.id}
                      className="border border-[#282D3A] border-l-2 border-l-[#D8FF00] bg-[#181B22] px-3 py-2.5"
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="font-mono-tech tabular-nums mt-[1px] flex h-[18px] w-[18px] shrink-0 items-center justify-center bg-[#D8FF00] text-[10.5px] font-bold text-[#090A0D]"
                        >
                          {index + 1}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                            <span className="text-[12.5px] 2xl:text-[13.5px] font-semibold leading-snug text-[#F4F6F9]">
                              {step.title}
                            </span>
                            {step.progressText && (
                              <span className="font-mono-tech tabular-nums text-[10px] font-medium text-[#D8FF00]">
                                {step.progressText}
                              </span>
                            )}
                          </div>

                          <p className="mt-1.5 text-[12px] 2xl:text-[13px] leading-relaxed text-[#9BA3B4]">
                            {step.instruction}
                          </p>

                          {step.cta && ctaLabel && (
                            <button
                              type="button"
                              onClick={() => {
                                if (step.cta) {
                                  handleStepCta(step.cta);
                                }
                              }}
                              className="font-mono-tech mt-2 inline-flex min-h-[38px] lg:h-8 lg:min-h-0 items-center gap-1.5 border border-[#D8FF00]/70 bg-[#111318] px-3 text-[11px] 2xl:text-[11.5px] font-semibold text-[#D8FF00] transition-colors hover:bg-[#D8FF00] hover:text-[#090A0D] cursor-pointer select-none"
                            >
                              {step.cta.action === 'wire' && (
                                <Cable className="h-3 w-3 shrink-0" />
                              )}
                              {step.cta.action === 'delete' && (
                                <Trash2 className="h-3 w-3 shrink-0" />
                              )}
                              {step.cta.action === 'chaos' && (
                                <Zap className="h-3 w-3 shrink-0" />
                              )}
                              {step.cta.action === 'ghost' && (
                                <Layers className="h-3 w-3 shrink-0" />
                              )}
                              <span>{ctaLabel}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                }

                return (
                  <li
                    key={step.id}
                    className="flex items-center gap-2.5 py-0.5 opacity-60"
                  >
                    <span
                      aria-hidden="true"
                      className="font-mono-tech tabular-nums flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-[#3D4457] text-[10px] text-[#9BA3B4]"
                    >
                      {index + 1}
                    </span>
                    <span className="text-[12px] 2xl:text-[13px] leading-snug text-[#9BA3B4]">
                      {step.title}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

        {/* C. Compact Live SLA Strip + Smart Bottleneck Nudge */}
        {slaPills.length > 0 && (
          <section aria-label="Live SLA targets" className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {slaPills.map((pill) => (
                <div
                  key={pill.id}
                  title={pill.tooltip}
                  className={`font-mono-tech tabular-nums inline-flex items-center gap-1 border px-2 py-1 text-[10.5px] leading-none ${
                    pill.passed
                      ? 'border-[#22E584]/45 bg-[#121D19] text-[#22E584]'
                      : 'border-[#282D3A] bg-[#181B22] text-[#9BA3B4]'
                  }`}
                >
                  <span className="text-[9.5px] tracking-[0.04em] opacity-80">
                    {pill.tag}
                  </span>
                  <span
                    className={
                      pill.passed
                        ? 'font-semibold text-[#22E584]'
                        : 'font-semibold text-[#F4F6F9]'
                    }
                  >
                    {pill.value}
                  </span>
                  {pill.passed && (
                    <Check
                      className="h-2.5 w-2.5 shrink-0 stroke-[3] text-[#22E584]"
                      aria-hidden="true"
                    />
                  )}
                </div>
              ))}
            </div>

            {/* Smart Bottleneck Nudge: only when all build/wire steps pass yet an SLA still fails */}
            {allStepsPassed &&
              !allObjectivesPassed &&
              !state.missionComplete &&
              firstFailingObjective && (
                <div
                  role="status"
                  className="border border-[#FFD000]/35 border-l-2 border-l-[#FFD000] bg-[#1A1812] px-2.5 py-2"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FFD000]" />
                    <div className="min-w-0 flex-1 text-[11.5px] leading-snug">
                      <span className="font-mono-tech tabular-nums mr-1.5 font-semibold text-[#FFD000]">
                        {firstFailingObjective.currentText} /{' '}
                        {firstFailingObjective.targetText}
                      </span>
                      <span className="text-[#E2E6EE]">
                        {firstFailingObjective.detail}
                      </span>
                    </div>
                  </div>
                </div>
              )}
          </section>
        )}

        {/* D. Verifying Bar OR SQLBolt Completion Payoff */}
        {isVerifying && (
          <section
            aria-label="Architecture verification progress"
            className="border border-[#282D3A] bg-[#181B22] px-3 py-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-medium text-[#F4F6F9]">
                Verifying architecture…
              </span>
              <span className="font-mono-tech tabular-nums text-[11px] font-semibold text-[#D8FF00]">
                {clampedSustainSec.toFixed(1)}s /{' '}
                {formatSecondsCompact(mission.sustainSeconds)}
              </span>
            </div>
            <div className="mt-2 h-1 w-full bg-[#282D3A]">
              <div
                className="h-full bg-[#D8FF00] transition-all duration-150"
                style={{ width: `${sustainPercent}%` }}
              />
            </div>
          </section>
        )}

        {state.missionComplete && (
          <section
            aria-label="Lesson completed"
            className="border border-[#22E584]/60 bg-[#121D19] p-3 space-y-2.5"
          >
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#22E584]">
              <Check className="h-3.5 w-3.5 stroke-[3]" />
              <span>Lesson Complete</span>
            </div>

            <button
              type="button"
              onClick={hasNextMission ? onNextMission : onOpenCampaignModal}
              className="font-mono-tech flex min-h-9 w-full items-center justify-center bg-[#D8FF00] px-3 py-1.5 text-center text-[11.5px] font-bold text-[#090A0D] transition-colors hover:bg-[#E4FF4D] active:bg-[#C3E600] cursor-pointer"
            >
              {hasNextMission
                ? `Next: ${nextMissionTitle ?? 'Next Lesson'} →`
                : 'Open Syllabus →'}
            </button>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              {onOpenDebrief && (
                <button
                  type="button"
                  onClick={onOpenDebrief}
                  className="inline-flex min-h-[34px] lg:min-h-0 items-center text-[11.5px] 2xl:text-[12.5px] font-medium text-[#9BA3B4] transition-colors hover:text-[#F4F6F9] cursor-pointer"
                >
                  View Report
                </button>
              )}

              {mission.staffProbes.length > 0 && (
                <button
                  type="button"
                  onClick={handleJumpToInterviewQa}
                  className="inline-flex min-h-[34px] lg:min-h-0 items-center text-[11.5px] 2xl:text-[12.5px] font-medium text-[#9BA3B4] transition-colors hover:text-[#F4F6F9] cursor-pointer"
                >
                  Interview Q&amp;A
                </button>
              )}
            </div>
          </section>
        )}

        {/* E. Codecademy "Stuck? Get a hint" Accordion */}
        <section
          aria-label="Hints and troubleshooting tools"
          className="border-t border-[#202430] pt-3"
        >
          <button
            type="button"
            onClick={handleToggleStuck}
            aria-expanded={stuckOpen}
            className="flex w-full min-h-[36px] lg:min-h-0 items-center gap-1.5 text-left text-[12px] 2xl:text-[13px] font-medium text-[#9BA3B4] transition-colors hover:text-[#F4F6F9] cursor-pointer select-none"
          >
            <ChevronRight
              className={`h-3.5 w-3.5 shrink-0 text-[#5E6678] transition-transform duration-150 ${
                stuckOpen ? 'rotate-90 text-[#D8FF00]' : ''
              }`}
            />
            <span>Stuck? Get a hint</span>
          </button>

          {stuckOpen && (
            <div className="mt-2.5 space-y-2.5">
              {totalHints > 0 && revealedHintCount > 0 && (
                <div className="space-y-2">
                  <ol className="space-y-1.5">
                    {mission.hints
                      .slice(0, revealedHintCount)
                      .map((hint, index) => (
                        <li
                          key={`${mission.id}-hint-${index}`}
                          className="flex items-start gap-2 border-l-2 border-[#D8FF00] bg-[#181B22] px-2.5 py-2 text-[11.5px] 2xl:text-[12.5px] leading-relaxed text-[#E2E6EE]"
                        >
                          <span className="font-mono-tech tabular-nums shrink-0 pt-0.5 text-[10px] font-bold text-[#D8FF00]">
                            {index + 1}.
                          </span>
                          <span>{hint}</span>
                        </li>
                      ))}
                  </ol>

                  {revealedHintCount < totalHints && (
                    <button
                      type="button"
                      onClick={handleRevealNextHint}
                      className="font-mono-tech tabular-nums inline-flex min-h-[38px] lg:h-7 lg:min-h-0 items-center border border-[#282D3A] bg-[#181B22] px-3 lg:px-2.5 text-[10.5px] font-medium text-[#D8FF00] transition-colors hover:border-[#D8FF00] cursor-pointer select-none"
                    >
                      Next hint ({revealedHintCount}/{totalHints})
                    </button>
                  )}
                </div>
              )}

              <div className="space-y-1.5 pt-1">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleGhostBlueprint}
                    aria-pressed={showGhostBlueprint}
                    className={`font-mono-tech flex min-h-[38px] lg:h-7 lg:min-h-0 items-center justify-center gap-1.5 border bg-[#181B22] px-2 text-[10.5px] transition-colors cursor-pointer select-none ${
                      showGhostBlueprint
                        ? 'border-[#00E5FF] text-[#00E5FF]'
                        : 'border-[#282D3A] text-[#9BA3B4] hover:border-[#5E6678] hover:text-[#F4F6F9]'
                    }`}
                  >
                    <Layers className="h-3 w-3 shrink-0" />
                    <span>Blueprint Overlay</span>
                  </button>

                  <button
                    type="button"
                    onClick={onResetMission}
                    className="font-mono-tech flex min-h-[38px] lg:h-7 lg:min-h-0 items-center justify-center gap-1.5 border border-[#282D3A] bg-[#181B22] px-2 text-[10.5px] text-[#9BA3B4] transition-colors hover:border-[#FF3B5C]/70 hover:text-[#FF3B5C] cursor-pointer select-none"
                  >
                    <RotateCcw className="h-3 w-3 shrink-0" />
                    <span>Reset Lesson</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onApplyBlueprint}
                  className="font-mono-tech flex min-h-[38px] lg:h-7 lg:min-h-0 w-full items-center justify-center border border-[#282D3A] bg-transparent text-[10.5px] text-[#9BA3B4] transition-colors hover:border-[#D8FF00] hover:text-[#F4F6F9] cursor-pointer select-none"
                >
                  Auto-Build Solution
                </button>
              </div>
            </div>
          )}
        </section>

        {/* F. Quiet "Interview Q&A" Accordion */}
        <section
          ref={qaSectionRef}
          aria-label="Staff interview questions and answers"
          className="border-t border-[#202430] pt-3 pb-1"
        >
          <button
            type="button"
            onClick={() => setQaOpen((prev) => !prev)}
            aria-expanded={qaOpen}
            className="flex w-full min-h-[36px] lg:min-h-0 items-center justify-between gap-2 text-left text-[12px] 2xl:text-[13px] font-medium text-[#9BA3B4] transition-colors hover:text-[#F4F6F9] cursor-pointer select-none"
          >
            <span className="inline-flex items-center gap-1.5">
              <ChevronRight
                className={`h-3.5 w-3.5 shrink-0 text-[#5E6678] transition-transform duration-150 ${
                  qaOpen ? 'rotate-90 text-[#D8FF00]' : ''
                }`}
              />
              <span>Interview Q&amp;A ({mission.staffProbes.length})</span>
            </span>
          </button>

          {qaOpen && (
            <div className="mt-2.5 space-y-3">
              {mission.staffProbes.length === 0 ? (
                <p className="text-[12px] 2xl:text-[13px] leading-relaxed text-[#9BA3B4]">
                  No interview questions attached to this session.
                </p>
              ) : (
                <div className="divide-y divide-[#202430] border-t border-[#202430]">
                  {mission.staffProbes.map((probe, index) => {
                    const isOpen = Boolean(expandedProbes[index]);
                    return (
                      <div key={`${mission.id}-probe-${index}`}>
                        <button
                          type="button"
                          onClick={() => handleToggleProbe(index)}
                          aria-expanded={isOpen}
                          className="group w-full py-2.5 text-left cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="font-mono-tech tabular-nums shrink-0 text-[10.5px] font-bold text-[#D8FF00]">
                                Q{index + 1}
                              </span>
                              <span className="font-mono-tech truncate text-[9.5px] uppercase tracking-[0.05em] text-[#5E6678]">
                                {probe.ddiaTag}
                              </span>
                            </div>

                            <ChevronDown
                              className={`h-3.5 w-3.5 shrink-0 text-[#5E6678] transition-transform duration-150 group-hover:text-[#F4F6F9] ${
                                isOpen ? 'rotate-180 text-[#D8FF00]' : ''
                              }`}
                            />
                          </div>

                          <p className="mt-1 text-[12px] 2xl:text-[13px] font-medium leading-snug text-[#F4F6F9]">
                            {probe.question}
                          </p>
                        </button>

                        {isOpen && (
                          <div className="mb-2.5 border-l-2 border-[#22E584] bg-[#181B22] px-3 py-2">
                            <span className="font-mono-tech block text-[9.5px] uppercase tracking-[0.1em] text-[#22E584]">
                              STAFF MODEL ANSWER
                            </span>
                            <p className="mt-1 text-[11.5px] 2xl:text-[12.5px] leading-relaxed text-[#9BA3B4]">
                              {probe.staffAnswer}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {showCloudNotes && activeCloud && (
                <div className="space-y-1.5 border-t border-[#202430] pt-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.12em] text-[#5E6678]">
                      ACTIVE CLOUD STACK
                    </span>
                    <span className="font-mono-tech inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#F4F6F9]">
                      <span
                        className="h-1.5 w-1.5 shrink-0"
                        style={{ backgroundColor: activeCloud.accentHex }}
                        aria-hidden="true"
                      />
                      {activeCloud.shortName}
                    </span>
                  </div>

                  <p className="text-[11.5px] 2xl:text-[12.5px] leading-relaxed text-[#9BA3B4]">
                    {activeCloud.philosophy}
                  </p>

                  {activeCloud.caveat && (
                    <p className="text-[11px] 2xl:text-[12px] leading-snug text-[#5E6678]">
                      <span className="font-mono-tech uppercase text-[#9BA3B4]">
                        Trade-off:{' '}
                      </span>
                      {activeCloud.caveat}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

        {/* 3. Pinned Codecademy Bottom Progression Bar */}
        <footer className="flex min-h-[48px] lg:min-h-11 shrink-0 items-center justify-between gap-1 border-t border-[#282D3A] bg-[#0B0D11] px-2 2xl:px-3 pt-1.5 lg:pt-0 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))] lg:pb-[env(safe-area-inset-bottom,0px)] select-none">
        <button
          type="button"
          onClick={onPrevMission}
          disabled={!hasPrevMission}
          className="font-mono-tech inline-flex h-9 lg:h-7 items-center gap-1 border border-transparent px-2.5 text-[11px] text-[#9BA3B4] transition-colors hover:border-[#282D3A] hover:bg-[#181B22] hover:text-[#F4F6F9] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
          <span>Prev</span>
        </button>

        <button
          type="button"
          onClick={onOpenCampaignModal}
          title="Open Lesson Syllabus"
          className="font-mono-tech tabular-nums inline-flex h-9 lg:h-7 items-center gap-1.5 border border-[#282D3A] bg-[#181B22] px-2.5 text-[11px] font-medium text-[#F4F6F9] transition-colors hover:border-[#D8FF00] hover:text-[#D8FF00] cursor-pointer"
        >
          <List className="h-3 w-3 shrink-0 text-[#9BA3B4]" />
          <span>
            {lessonNumber} / {totalLessons}
          </span>
        </button>

        <button
          type="button"
          onClick={onNextMission}
          disabled={!hasNextMission}
          className={`font-mono-tech inline-flex h-9 lg:h-7 items-center gap-1 border px-2.5 text-[11px] transition-colors disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer ${
            state.missionComplete && hasNextMission
              ? 'border-[#D8FF00] bg-[#181B22] font-semibold text-[#D8FF00] hover:bg-[#D8FF00] hover:text-[#090A0D]'
              : 'border-transparent text-[#9BA3B4] hover:border-[#282D3A] hover:bg-[#181B22] hover:text-[#F4F6F9]'
          }`}
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        </button>
      </footer>
      </aside>
    </div>
  );
}

export default LearningRail;
