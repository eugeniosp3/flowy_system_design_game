import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Cloud,
  Compass,
  Cpu,
  GraduationCap,
  Layers,
  Lightbulb,
  Map as MapIcon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Sparkles,
  Terminal,
  Trophy,
  Wand2,
  X,
} from 'lucide-react';
import { CLOUD_PROVIDERS } from '../data/cloudProviders';
import { getMissionFleetPlan, getNextStepAdvice } from '../data/componentGuides';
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
  completedMissionIds: string[];
  showGhostBlueprint: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onToggleGhostBlueprint: () => void;
  onApplyBlueprint: () => void;
  onResetMission: () => void;
  onNextMission: () => void;
  hasNextMission: boolean;
  onOpenCampaignModal: () => void;
  onSelectMission: (missionId: string) => void;
  onPickNodeKind?: (kind: NodeKind) => void;
}

type RailTab = 'mission' | 'staff';

interface EvaluatedObjective {
  id: string;
  label: string;
  detail: string;
  passed: boolean;
  currentText: string;
  targetText: string;
}

const TOTAL_CAMPAIGN_LEVELS = 15;

function formatMissionBadge(mission: MissionDefinition): string {
  if (mission.act === 'staff-boss') {
    return mission.companyTag
      ? `${mission.code} · STAFF BOSS · ${mission.companyTag.toUpperCase()}`
      : `${mission.code} · STAFF BOSS`;
  }
  if (mission.act === 'sandbox') {
    return `${mission.code} · FREE SANDBOX`;
  }
  if (mission.companyTag) {
    return `${mission.code} · ${mission.tier.toUpperCase()} · ${mission.companyTag.toUpperCase()}`;
  }
  return `${mission.code} · ${mission.tier.toUpperCase()}`;
}

function getActBadgeClasses(act: MissionAct): string {
  switch (act) {
    case 'staff-boss':
      return 'border-[#F1AA1C] bg-[#F1AA1C] text-[#111216]';
    case 'scale':
      return 'border-[#F1AA1C] bg-[#241F15] text-[#F1AA1C]';
    case 'sandbox':
      return 'border-[#4FB26B] bg-[#16221B] text-[#4FB26B]';
    case 'foundations':
    default:
      return 'border-[#1FBAC4] bg-[#152328] text-[#1FBAC4]';
  }
}

export function LearningRail({
  mission,
  state,
  completedMissionIds,
  showGhostBlueprint,
  collapsed,
  onToggleCollapse,
  onToggleGhostBlueprint,
  onApplyBlueprint,
  onResetMission,
  onNextMission,
  hasNextMission,
  onOpenCampaignModal,
  onPickNodeKind,
}: LearningRailProps) {
  const [activeTab, setActiveTab] = useState<RailTab>('mission');
  const [conceptExpanded, setConceptExpanded] = useState<boolean>(true);
  const [revealedHintCount, setRevealedHintCount] = useState<number>(0);
  const [expandedProbes, setExpandedProbes] = useState<Record<number, boolean>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hintsPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setRevealedHintCount(0);
    setExpandedProbes({});
    setConceptExpanded(true);
    setActiveTab('mission');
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

  const passedCount = useMemo(
    () => evaluatedObjectives.filter((objective) => objective.passed).length,
    [evaluatedObjectives],
  );

  const totalObjectives = evaluatedObjectives.length;
  const allObjectivesPassed = totalObjectives > 0 && passedCount === totalObjectives;
  const isAlreadyCompleted = completedMissionIds.includes(mission.id);
  const totalHints = mission.hints.length;
  const activeCloud = CLOUD_PROVIDERS[state.cloudProvider];

  const fleetPlan = useMemo(
    () => getMissionFleetPlan(mission, state.nodes),
    [mission, state.nodes],
  );

  const nextStepAdvice = useMemo(
    () => getNextStepAdvice(mission, state.nodes, state.edges),
    [mission, state.nodes, state.edges],
  );

  const nextStepTargetName = useMemo(() => {
    if (!nextStepAdvice.targetKind) return null;
    return fleetPlan.find((item) => item.kind === nextStepAdvice.targetKind)?.name ?? null;
  }, [fleetPlan, nextStepAdvice.targetKind]);

  const clampedSustainSec =
    mission.sustainSeconds > 0
      ? Math.min(state.sustainProgressSec, mission.sustainSeconds)
      : 0;
  const sustainPercent =
    mission.sustainSeconds > 0
      ? Math.min(100, Math.max(0, (clampedSustainSec / mission.sustainSeconds) * 100))
      : state.missionComplete
        ? 100
        : 0;

  const allProbesExpanded =
    mission.staffProbes.length > 0 &&
    mission.staffProbes.every((_, index) => Boolean(expandedProbes[index]));

  const handleRevealNextHint = () => {
    if (totalHints === 0) {
      return;
    }
    if (activeTab !== 'mission') {
      setActiveTab('mission');
    }
    if (revealedHintCount >= totalHints) {
      setRevealedHintCount(0);
      return;
    }
    setRevealedHintCount((prev) => Math.min(totalHints, prev + 1));
    window.requestAnimationFrame(() => {
      hintsPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const handleToggleProbe = (index: number) => {
    setExpandedProbes((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const handleToggleAllProbes = () => {
    if (allProbesExpanded) {
      setExpandedProbes({});
      return;
    }
    const nextState: Record<number, boolean> = {};
    mission.staffProbes.forEach((_, index) => {
      nextState[index] = true;
    });
    setExpandedProbes(nextState);
  };

  const handleOpenStaffFromCollapsed = () => {
    setActiveTab('staff');
    onToggleCollapse();
  };

  if (collapsed) {
    return (
      <aside
        aria-label="Collapsed curriculum rail"
        className="relative z-20 flex h-full w-12 shrink-0 flex-col items-center justify-between border-r border-[#2B2F3A] bg-[#14161B] py-3 select-none"
      >
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand Curriculum Rail"
            aria-label="Expand Curriculum Rail"
            className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#323643] bg-[#1C1F27] text-[#ECE2D0] transition-colors hover:border-[#F1AA1C] hover:text-[#F1AA1C] cursor-pointer"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>

          <div
            title={`${formatMissionBadge(mission)} — ${mission.title}`}
            className={`font-mono-tech flex h-7 w-8 items-center justify-center rounded-[2px] border text-[10px] font-bold tracking-wider ${getActBadgeClasses(mission.act)}`}
          >
            {mission.code}
          </div>

          {totalObjectives > 0 && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={`Objectives: ${passedCount}/${totalObjectives} passing`}
              className={`font-mono-tech tabular-nums flex w-9 flex-col items-center gap-1 rounded-[3px] border px-1 py-1.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                state.missionComplete
                  ? 'border-[#4FB26B] bg-[#16221B] text-[#4FB26B]'
                  : allObjectivesPassed
                    ? 'border-[#1FBAC4] bg-[#152328] text-[#1FBAC4]'
                    : 'border-[#303542] bg-[#1C1F27] text-[#ECE2D0] hover:border-[#F1AA1C]'
              }`}
            >
              {state.missionComplete ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#4FB26B]" />
              ) : (
                <span
                  className={`h-2 w-2 rounded-[1px] ${
                    allObjectivesPassed ? 'bg-[#1FBAC4]' : 'bg-[#F1AA1C]'
                  }`}
                />
              )}
              <span>
                {passedCount}/{totalObjectives}
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onOpenCampaignModal}
            title={`Campaign Map (${completedMissionIds.length}/${TOTAL_CAMPAIGN_LEVELS} cleared)`}
            aria-label="Open Campaign Map"
            className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#303542] bg-[#1C1F27] text-[#C8C1B4] transition-colors hover:border-[#F1AA1C] hover:text-[#ECE2D0] cursor-pointer"
          >
            <MapIcon className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleOpenStaffFromCollapsed}
            title="Open Staff Interview Probes"
            aria-label="Open Staff Interview Probes"
            className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#303542] bg-[#1C1F27] text-[#C8C1B4] transition-colors hover:border-[#F1AA1C] hover:text-[#ECE2D0] cursor-pointer"
          >
            <GraduationCap className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleGhostBlueprint}
            title={showGhostBlueprint ? 'Hide Ghost Blueprint' : 'Show Ghost Blueprint'}
            aria-label="Toggle Ghost Blueprint"
            className={`flex h-8 w-8 items-center justify-center rounded-[3px] border transition-colors cursor-pointer ${
              showGhostBlueprint
                ? 'border-[#1FBAC4] bg-[#152328] text-[#1FBAC4]'
                : 'border-[#303542] bg-[#1C1F27] text-[#C8C1B4] hover:border-[#1FBAC4] hover:text-[#ECE2D0]'
            }`}
          >
            <Layers className="h-4 w-4" />
          </button>

          {state.missionComplete && hasNextMission && (
            <button
              type="button"
              onClick={onNextMission}
              title="Continue to Next Mission"
              aria-label="Continue to Next Mission"
              className="mt-1 flex h-9 w-9 items-center justify-center rounded-[3px] bg-[#F1AA1C] text-[#111216] transition-colors hover:bg-[#F5BC42] cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Mission curriculum and Staff interview rail"
      className="relative z-20 flex h-full w-[355px] shrink-0 flex-col border-r border-[#2B2F3A] bg-[#14161B] text-[#ECE2D0]"
    >
      {/* Top Mission Header — Speranza Field Manual Dossier */}
      <header className="shrink-0 border-b border-[#2B2F3A] bg-[#14161B] px-3.5 pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenCampaignModal}
            className="group inline-flex items-center gap-1.5 rounded-[3px] border border-[#323643] bg-[#1C1F27] px-2.5 py-1 text-[11px] font-medium text-[#ECE2D0] transition-colors hover:border-[#F1AA1C] cursor-pointer select-none"
          >
            <MapIcon className="h-3.5 w-3.5 text-[#F1AA1C]" />
            <span>Map / {TOTAL_CAMPAIGN_LEVELS} Levels</span>
            {completedMissionIds.length > 0 && (
              <span className="font-mono-tech tabular-nums ml-0.5 rounded-[2px] bg-[#16221B] border border-[#4FB26B] px-1.5 py-0.5 text-[9.5px] font-semibold leading-none text-[#4FB26B]">
                {completedMissionIds.length}/{TOTAL_CAMPAIGN_LEVELS}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse rail to expand canvas"
            aria-label="Collapse Curriculum Rail"
            className="flex h-7 w-7 items-center justify-center rounded-[3px] border border-[#323643] bg-[#1C1F27] text-[#9A958A] transition-colors hover:border-[#F1AA1C] hover:text-[#ECE2D0] cursor-pointer"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span
            className={`font-mono-tech inline-flex items-center rounded-[2px] border px-2 py-0.5 text-[9.5px] font-bold tracking-[0.08em] ${getActBadgeClasses(mission.act)}`}
          >
            {formatMissionBadge(mission)}
          </span>

          {(isAlreadyCompleted || state.missionComplete) && (
            <span className="font-mono-tech inline-flex items-center gap-1 rounded-[2px] border border-[#4FB26B] bg-[#16221B] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#4FB26B]">
              <Check className="h-2.5 w-2.5" />
              Cleared
            </span>
          )}
        </div>

        <h1 className="font-display mt-1.5 text-[15.5px] font-bold uppercase leading-tight tracking-[0.02em] text-[#ECE2D0]">
          {mission.title}
        </h1>
        <p className="mt-0.5 text-[11.5px] leading-snug text-[#9A958A]">{mission.subtitle}</p>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-[2px] border border-[#2B2F3A] bg-[#1A1D24] px-2 py-0.5 text-[10px] font-medium text-[#C8C1B4]">
            <BookOpen className="h-3 w-3 shrink-0 text-[#1FBAC4]" />
            <span>{mission.ddiaReference}</span>
          </span>
        </div>

        {/* Clean Flat Underline Tab Switcher with Gold Active Indicator */}
        <div
          role="tablist"
          aria-label="Curriculum rail sections"
          className="mt-2.5 grid grid-cols-2 border-t border-[#262A34] -mx-3.5 px-3.5 select-none"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mission'}
            onClick={() => setActiveTab('mission')}
            className={`relative flex items-center justify-center gap-1.5 py-2 text-[11.5px] font-semibold tracking-[0.02em] border-b-2 transition-colors cursor-pointer ${
              activeTab === 'mission'
                ? 'border-[#F1AA1C] text-[#ECE2D0]'
                : 'border-transparent text-[#8C887E] hover:text-[#ECE2D0]'
            }`}
          >
            <span>Brief &amp; Tasks</span>
            {totalObjectives > 0 && (
              <span
                className={`font-mono-tech tabular-nums rounded-[2px] px-1.5 py-0.5 text-[9.5px] font-bold leading-none ${
                  state.missionComplete || allObjectivesPassed
                    ? 'bg-[#16221B] text-[#4FB26B]'
                    : activeTab === 'mission'
                      ? 'bg-[#262218] text-[#F1AA1C]'
                      : 'bg-[#1C1F27] text-[#8C887E]'
                }`}
              >
                {passedCount}/{totalObjectives}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'staff'}
            onClick={() => setActiveTab('staff')}
            className={`relative flex items-center justify-center gap-1.5 py-2 text-[11.5px] font-semibold tracking-[0.02em] border-b-2 transition-colors cursor-pointer ${
              activeTab === 'staff'
                ? 'border-[#F1AA1C] text-[#ECE2D0]'
                : 'border-transparent text-[#8C887E] hover:text-[#ECE2D0]'
            }`}
          >
            <span>Staff Q&amp;A</span>
            <span
              className={`font-mono-tech tabular-nums rounded-[2px] px-1.5 py-0.5 text-[9.5px] font-bold leading-none ${
                activeTab === 'staff'
                  ? 'bg-[#262218] text-[#F1AA1C]'
                  : 'bg-[#1C1F27] text-[#8C887E]'
              }`}
            >
              {mission.staffProbes.length}
            </span>
          </button>
        </div>
      </header>

      {/* Scrollable Main Curriculum Body */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 space-y-2.5"
      >
        {activeTab === 'mission' ? (
          <>
            {/* Concise Concept Brief + ARC Raiders Speranza Dossier Interview Rule */}
            <section className="rounded-[3px] border border-[#2B2F3A] bg-[#1A1D24] p-2.5 space-y-2">
              <button
                type="button"
                onClick={() => setConceptExpanded((prev) => !prev)}
                aria-expanded={conceptExpanded}
                title={
                  conceptExpanded
                    ? 'Collapse concept brief to focus on tasks'
                    : 'Expand concept brief'
                }
                className="flex w-full items-center justify-between gap-2 text-left cursor-pointer group"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Cpu className="h-3.5 w-3.5 shrink-0 text-[#1FBAC4]" />
                  <h2 className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.1em] text-[#ECE2D0] truncate">
                    {mission.conceptTitle}
                  </h2>
                </div>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-[#8C887E] transition-transform duration-200 group-hover:text-[#F1AA1C] ${
                    conceptExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {conceptExpanded && (
                <p className="text-[11.5px] leading-snug text-[#C8C1B4]">
                  {mission.conceptBrief}
                </p>
              )}

              {/* Warm Dark-Sand Field Manual Inset — Interview Rule (always visible) */}
              <div className="rounded-[2px] border border-[#353023] border-l-[3px] border-l-[#F1AA1C] bg-[#1F1D18] px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-[#F1AA1C]">
                  <Terminal className="h-3 w-3 shrink-0" />
                  <span className="font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.12em]">
                    Interview Rule
                  </span>
                </div>
                <p className="mt-0.5 text-[11.5px] font-medium leading-snug text-[#ECE2D0]">
                  {mission.interviewRule}
                </p>
              </div>
            </section>

            {/* Step-by-Step Build Plan & Expected Fleet Coach */}
            {mission.act !== 'sandbox' && fleetPlan.length > 0 && (
              <section
                aria-label="Build plan and expected fleet"
                className="rounded-[3px] border border-[#2C303C] bg-[#181B22] p-2 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Layers className="h-3 w-3 shrink-0 text-[#F1AA1C]" />
                    <h2 className="font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.11em] text-[#ECE2D0] truncate">
                      Build Plan · Expected Fleet
                    </h2>
                  </div>
                  <span
                    className={`font-mono-tech tabular-nums shrink-0 rounded-[2px] border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                      nextStepAdvice.allFleetPlaced
                        ? 'border-[#4FB26B] bg-[#16221B] text-[#4FB26B]'
                        : 'border-[#3B3322] bg-[#241F15] text-[#F1AA1C]'
                    }`}
                  >
                    {nextStepAdvice.stepLabel}
                  </span>
                </div>

                {/* Live Next Step Coach */}
                <div className="flex items-center justify-between gap-2 rounded-[2px] border border-[#2A2E3A] border-l-[3px] border-l-[#F1AA1C] bg-[#13151B] px-2 py-1.5">
                  <div className="min-w-0 flex-1 text-[11px] leading-snug text-[#ECE2D0]">
                    <span className="font-mono-tech mr-1 text-[9.5px] font-bold uppercase tracking-wider text-[#F1AA1C]">
                      NEXT STEP →
                    </span>
                    <span className="text-[#DDD6C7]">{nextStepAdvice.actionText}</span>
                  </div>
                  {nextStepAdvice.targetKind && onPickNodeKind && (
                    <button
                      type="button"
                      onClick={() => {
                        if (nextStepAdvice.targetKind) {
                          onPickNodeKind(nextStepAdvice.targetKind);
                        }
                      }}
                      title={
                        nextStepTargetName
                          ? `Select ${nextStepTargetName} to drop onto the grid`
                          : 'Select recommended component'
                      }
                      className="font-mono-tech shrink-0 rounded-[2px] bg-[#F1AA1C] px-2 py-1 text-[9.5px] font-bold uppercase tracking-wider text-[#111216] transition-colors hover:bg-[#F5BC42] active:bg-[#E09B12] cursor-pointer select-none"
                    >
                      Select
                    </button>
                  )}
                </div>

                {/* Clickable Expected Fleet Pills */}
                <div className="flex flex-wrap gap-1">
                  {fleetPlan.map((item) => {
                    const isNeeded = item.status === 'needed';
                    const isMet = item.status === 'met';
                    const isCapped = item.status === 'capped';
                    const isOver = item.status === 'over';
                    const canPick = Boolean(onPickNodeKind) && !isCapped;
                    const countLabel =
                      item.expectedCount > 0
                        ? `${item.currentCount}/${item.expectedCount}`
                        : `${item.currentCount}`;

                    const pillTone = isCapped
                      ? 'border-[#DC3C32] bg-[#251819] text-[#F28C85]'
                      : isNeeded
                        ? 'border-[#3E3726] bg-[#211E17] text-[#ECE2D0] hover:border-[#F1AA1C] hover:bg-[#2A251B]'
                        : isOver
                          ? 'border-[#4A3B23] bg-[#201C16] text-[#F1AA1C] hover:border-[#F1AA1C]'
                          : 'border-[#274231] bg-[#15211B] text-[#4FB26B] hover:border-[#4FB26B]';

                    return (
                      <button
                        key={item.kind}
                        type="button"
                        disabled={!canPick}
                        onClick={() => {
                          if (canPick && onPickNodeKind) {
                            onPickNodeKind(item.kind);
                          }
                        }}
                        title={
                          isCapped
                            ? `${item.name}: at engineering cap (${item.currentCount}/${item.maxCount} max)`
                            : item.expectedCount > 0
                              ? `Click to place ${item.name} (${item.currentCount}/${item.expectedCount} expected · sweet spot ${item.sweetSpot} · max ${item.maxCount})`
                              : `${item.name}: ${item.currentCount} placed (max ${item.maxCount})`
                        }
                        className={`font-mono-tech tabular-nums inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide transition-colors select-none ${pillTone} ${
                          canPick ? 'cursor-pointer' : 'cursor-not-allowed opacity-85'
                        }`}
                      >
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-[1px]"
                          style={{ backgroundColor: item.accentColor }}
                          aria-hidden="true"
                        />
                        <span>{item.shortName}</span>
                        <span
                          className={
                            isNeeded
                              ? 'text-[#F1AA1C]'
                              : isCapped
                                ? 'text-[#F28C85]'
                                : isOver
                                  ? 'text-[#F1AA1C]'
                                  : 'text-[#4FB26B]'
                          }
                        >
                          {countLabel}
                        </span>
                        {isMet && item.expectedCount > 0 && (
                          <Check className="h-2.5 w-2.5 shrink-0 text-[#4FB26B]" />
                        )}
                        {isCapped && (
                          <span className="text-[8.5px] uppercase text-[#DC3C32]">
                            MAX
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Live Objective Checklist */}
            <section className="space-y-1.5">
              <div className="flex items-center justify-between">
                <h2 className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.12em] text-[#8C887E]">
                  Live Objectives
                </h2>
                {totalObjectives > 0 && (
                  <span
                    className={`font-mono-tech tabular-nums rounded-[2px] border px-2 py-0.5 text-[9.5px] font-bold ${
                      allObjectivesPassed || state.missionComplete
                        ? 'border-[#4FB26B] bg-[#16221B] text-[#4FB26B]'
                        : 'border-[#323643] bg-[#1C1F27] text-[#C8C1B4]'
                    }`}
                  >
                    {passedCount} / {totalObjectives} PASS
                  </span>
                )}
              </div>

              {mission.sqlBoltChecklistTip && (
                <div className="flex items-start gap-1.5 rounded-[3px] border border-[#2A2E38] bg-[#181B21] px-2.5 py-1.5 text-[10.5px] leading-snug text-[#9A958A]">
                  <Compass className="mt-0.5 h-3 w-3 shrink-0 text-[#1FBAC4]" />
                  <span>{mission.sqlBoltChecklistTip}</span>
                </div>
              )}

              {totalObjectives === 0 ? (
                <div className="rounded-[3px] border border-[#2A2E38] border-l-[3px] border-l-[#4FB26B] bg-[#1A1D24] p-3 text-[12px] leading-relaxed text-[#C8C1B4]">
                  Open-ended architecture lab. Sculpt traffic mixes, inject chaos faults, and
                  compare cloud providers freely.
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {evaluatedObjectives.map((objective) => (
                    <li
                      key={objective.id}
                      className={`rounded-[3px] border border-[#2A2E38] bg-[#1A1D24] p-2 transition-colors ${
                        objective.passed ? 'border-l-[3px] border-l-[#4FB26B]' : ''
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <div className="mt-0.5 shrink-0">
                          {objective.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#4FB26B]" />
                          ) : (
                            <Circle className="h-3.5 w-3.5 text-[#6E7382]" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-semibold leading-snug text-[#ECE2D0]">
                            {objective.label}
                          </div>
                          <p className="mt-0.5 text-[10.5px] leading-snug text-[#9A958A]">
                            {objective.detail}
                          </p>

                          <div className="font-mono-tech tabular-nums mt-1.5 flex items-center justify-between gap-2 rounded-[2px] border border-[#262A34] bg-[#121419] px-2 py-0.5 text-[10px]">
                            <span className="truncate">
                              <span className="mr-1 text-[9px] uppercase text-[#78756D]">
                                Now
                              </span>
                              <span
                                className={
                                  objective.passed
                                    ? 'font-semibold text-[#4FB26B]'
                                    : 'font-semibold text-[#F1AA1C]'
                                }
                              >
                                {objective.currentText}
                              </span>
                            </span>
                            <span className="shrink-0 text-[#454A58]">/</span>
                            <span className="truncate text-right">
                              <span className="mr-1 text-[9px] uppercase text-[#78756D]">
                                Goal
                              </span>
                              <span className="text-[#C8C1B4]">{objective.targetText}</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Tiered Hints Drawer (when revealed) */}
            {revealedHintCount > 0 && totalHints > 0 && (
              <section
                ref={hintsPanelRef}
                className="rounded-[3px] border border-[#363124] border-l-[3px] border-l-[#F1AA1C] bg-[#1F1D18] p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[#F1AA1C]">
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.1em]">
                      Architect Hints ({revealedHintCount}/{totalHints})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRevealedHintCount(0)}
                    title="Hide hints"
                    aria-label="Hide hints"
                    className="flex h-5 w-5 items-center justify-center rounded-[2px] text-[#9A958A] transition-colors hover:bg-[#2B271D] hover:text-[#ECE2D0] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <ol className="space-y-1.5">
                  {mission.hints.slice(0, revealedHintCount).map((hint, index) => (
                    <li
                      key={`${mission.id}-hint-${index}`}
                      className="flex items-start gap-2 rounded-[2px] border border-[#2F2B21] bg-[#14161B] p-2 text-[11.5px] leading-relaxed text-[#ECE2D0]"
                    >
                      <span className="font-mono-tech tabular-nums mt-0.5 shrink-0 rounded-[2px] bg-[#F1AA1C] px-1.5 py-0.5 text-[9.5px] font-bold text-[#111216]">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span>{hint}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        ) : (
          /* Tab 2 — Staff Probes & Active Cloud Stack Philosophy */
          <>
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <GraduationCap className="h-3.5 w-3.5 text-[#F1AA1C]" />
                  <h2 className="font-mono-tech text-[10.5px] font-bold uppercase tracking-[0.11em] text-[#ECE2D0]">
                    Staff Probes · Rehearsal
                  </h2>
                </div>

                {mission.staffProbes.length > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleAllProbes}
                    className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.06em] text-[#F1AA1C] transition-colors hover:text-[#F5BC42] cursor-pointer select-none"
                  >
                    {allProbesExpanded ? 'Collapse all' : 'Reveal all'}
                  </button>
                )}
              </div>

              <p className="text-[11.5px] leading-snug text-[#9A958A]">
                Rehearse your Staff-level answer aloud before expanding each probe card.
              </p>

              {mission.staffProbes.length === 0 ? (
                <div className="rounded-[3px] border border-[#2B2F3A] bg-[#1A1D24] p-3 text-[12px] text-[#9A958A]">
                  No interview probes attached to this sandbox session.
                </div>
              ) : (
                <div className="space-y-2">
                  {mission.staffProbes.map((probe, index) => {
                    const isOpen = Boolean(expandedProbes[index]);
                    return (
                      <div
                        key={`${mission.id}-probe-${index}`}
                        className={`overflow-hidden rounded-[3px] border bg-[#1A1D24] transition-colors ${
                          isOpen
                            ? 'border-[#3B404E] border-l-[3px] border-l-[#F1AA1C]'
                            : 'border-[#2B2F3A] hover:border-[#3F4554]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleProbe(index)}
                          aria-expanded={isOpen}
                          className="w-full p-3 text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono-tech tabular-nums rounded-[2px] bg-[#F1AA1C] px-1.5 py-0.5 text-[10px] font-bold text-[#111216]">
                                Q{index + 1}
                              </span>
                              <span className="font-mono-tech rounded-[2px] border border-[#323643] bg-[#14161B] px-1.5 py-0.5 text-[10px] font-medium text-[#1FBAC4]">
                                {probe.ddiaTag}
                              </span>
                            </div>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-[#8C887E] transition-transform duration-200 ${
                                isOpen ? 'rotate-180 text-[#F1AA1C]' : ''
                              }`}
                            />
                          </div>

                          <p className="mt-2 text-[12.5px] font-medium leading-snug text-[#ECE2D0]">
                            {probe.question}
                          </p>

                          {!isOpen && (
                            <span className="mt-1.5 inline-block font-mono-tech text-[10px] font-semibold uppercase tracking-[0.06em] text-[#F1AA1C]">
                              Reveal Staff model answer
                            </span>
                          )}
                        </button>

                        {isOpen && (
                          <div className="border-t border-[#2B2F3A] bg-[#14161B] px-3 pt-2.5 pb-3">
                            <div className="flex items-center gap-1.5 text-[#4FB26B]">
                              <Award className="h-3.5 w-3.5 shrink-0" />
                              <span className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.11em]">
                                Staff Model Answer
                              </span>
                            </div>
                            <p className="mt-1.5 border-l-2 border-[#4FB26B] pl-2.5 text-[12px] leading-relaxed text-[#C8C1B4]">
                              {probe.staffAnswer}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Active Cloud Stack Philosophy Summary */}
            {activeCloud && (
              <section className="rounded-[3px] border border-[#2B2F3A] bg-[#1A1D24] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Cloud className="h-3.5 w-3.5 text-[#1FBAC4]" />
                    <span className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.11em] text-[#8C887E]">
                      Active Cloud Stack
                    </span>
                  </div>
                  <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-[2px] border border-[#323643] bg-[#14161B] px-2 py-0.5 text-[10.5px] font-bold text-[#ECE2D0]">
                    <span
                      className="h-2 w-2 rounded-[1px]"
                      style={{ backgroundColor: activeCloud.accentHex }}
                    />
                    {activeCloud.shortName}
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-[13.5px] font-bold uppercase tracking-[0.02em] text-[#ECE2D0]">
                    {activeCloud.name}
                  </h3>
                  <p className="mt-1 text-[12px] leading-relaxed text-[#C8C1B4]">
                    {activeCloud.philosophy}
                  </p>
                </div>

                {activeCloud.strengths.length > 0 && (
                  <ul className="space-y-1">
                    {activeCloud.strengths.map((strength) => (
                      <li
                        key={strength}
                        className="flex items-start gap-1.5 text-[11.5px] leading-snug text-[#ECE2D0]"
                      >
                        <Check className="mt-0.5 h-3 w-3 shrink-0 text-[#4FB26B]" />
                        <span>{strength}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {activeCloud.caveat && (
                  <div className="flex items-start gap-2 rounded-[2px] border border-[#353023] border-l-[3px] border-l-[#F1AA1C] bg-[#1F1D18] px-2.5 py-2 text-[11px] leading-snug text-[#ECE2D0]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F1AA1C]" />
                    <span>
                      <strong className="font-semibold text-[#F1AA1C]">Trade-off: </strong>
                      {activeCloud.caveat}
                    </span>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {/* Pinned Stability Sustain Progress Bar & Mission Complete CTA (never pauses canvas) */}
      {state.missionComplete ? (
        <div className="shrink-0 border-t border-[#4FB26B] bg-[#161F1A] px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[#4FB26B]">
              <Trophy className="h-4 w-4 shrink-0" />
              <span className="font-mono-tech text-[11px] font-bold uppercase tracking-[0.08em]">
                SLA Verified · Cleared
              </span>
            </div>
            <span className="font-mono-tech tabular-nums text-[10.5px] font-bold text-[#4FB26B]">
              100%
            </span>
          </div>

          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-[2px] border border-[#2A2E38] bg-[#101216]">
            <div className="h-full w-full bg-[#4FB26B]" />
          </div>

          {hasNextMission ? (
            <button
              type="button"
              onClick={onNextMission}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-[3px] bg-[#F1AA1C] px-3 py-2 text-[12.5px] font-bold text-[#111216] transition-colors hover:bg-[#F5BC42] active:bg-[#E09B12] cursor-pointer select-none"
            >
              <span>Continue to Next Mission</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenCampaignModal}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-[3px] bg-[#F1AA1C] px-3 py-2 text-[12px] font-bold text-[#111216] transition-colors hover:bg-[#F5BC42] cursor-pointer select-none"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Campaign Complete · Open Map</span>
            </button>
          )}
        </div>
      ) : allObjectivesPassed && mission.sustainSeconds > 0 ? (
        <div className="shrink-0 border-t border-[#1FBAC4] bg-[#151D21] px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-[1px] bg-[#1FBAC4]" />
              <span className="font-mono-tech text-[11px] font-bold uppercase tracking-[0.06em] text-[#ECE2D0]">
                Sustaining SLA:
              </span>
            </div>
            <span className="font-mono-tech tabular-nums text-[11.5px] font-bold text-[#1FBAC4]">
              {clampedSustainSec.toFixed(1)}s / {mission.sustainSeconds.toFixed(1)}s
            </span>
          </div>

          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-[2px] border border-[#2A2E38] bg-[#101216]">
            <div
              className="h-full bg-[#1FBAC4] transition-all duration-150"
              style={{ width: `${sustainPercent}%` }}
            />
          </div>
        </div>
      ) : (
        mission.sustainSeconds > 0 &&
        totalObjectives > 0 && (
          <div className="font-mono-tech tabular-nums shrink-0 flex items-center justify-between border-t border-[#2B2F3A] bg-[#111318] px-3.5 py-1.5 text-[10.5px] text-[#8C887E]">
            <span>Hold all objectives for {mission.sustainSeconds.toFixed(1)}s to certify</span>
            <span className="font-semibold text-[#ECE2D0]">
              {passedCount}/{totalObjectives}
            </span>
          </div>
        )
      )}

      {/* Non-Punitive Hint, Ghost Blueprint, Auto-Build & Reset Controls */}
      <footer className="shrink-0 border-t border-[#2B2F3A] bg-[#111318] px-3.5 py-2.5 space-y-2 select-none">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleRevealNextHint}
            disabled={totalHints === 0}
            title={
              totalHints === 0
                ? 'No hints for this sandbox'
                : revealedHintCount >= totalHints
                  ? 'All hints revealed — click to hide'
                  : `Reveal hint ${revealedHintCount + 1} of ${totalHints}`
            }
            className={`flex items-center justify-center gap-1.5 rounded-[3px] border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
              revealedHintCount > 0
                ? 'border-[#F1AA1C] bg-[#241F15] text-[#F1AA1C] hover:bg-[#2C261A]'
                : 'border-[#303542] bg-[#1C1F27] text-[#ECE2D0] hover:border-[#F1AA1C] hover:text-[#F1AA1C]'
            }`}
          >
            <Lightbulb className="h-3.5 w-3.5 shrink-0" />
            <span className="font-mono-tech tabular-nums">
              Hint ({revealedHintCount}/{totalHints})
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleGhostBlueprint}
            title="Project Staff solution wireframe onto the 2.5D city floor"
            aria-pressed={showGhostBlueprint}
            className={`flex items-center justify-center gap-1.5 rounded-[3px] border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors cursor-pointer ${
              showGhostBlueprint
                ? 'border-[#1FBAC4] bg-[#152328] text-[#1FBAC4]'
                : 'border-[#303542] bg-[#1C1F27] text-[#ECE2D0] hover:border-[#1FBAC4] hover:text-[#1FBAC4]'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Ghost Blueprint</span>
            {showGhostBlueprint && (
              <span className="h-1.5 w-1.5 shrink-0 rounded-[1px] bg-[#1FBAC4]" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onApplyBlueprint}
            title="Deploy the Staff reference architecture immediately and watch it handle live traffic"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-[3px] bg-[#F1AA1C] px-3 py-1.5 text-[11.5px] font-bold text-[#111216] transition-colors hover:bg-[#F5BC42] active:bg-[#E09B12] cursor-pointer"
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0 text-[#111216]" />
            <span>Auto-Build Solution</span>
          </button>

          <button
            type="button"
            onClick={onResetMission}
            title="Reset Map"
            aria-label="Reset Map"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-[#303542] bg-[#1C1F27] text-[#ECE2D0] transition-colors hover:border-[#D9534F] hover:bg-[#26191A] hover:text-[#E87A76] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </footer>
    </aside>
  );
}

export default LearningRail;
