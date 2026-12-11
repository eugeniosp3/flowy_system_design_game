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
import type {
  MissionAct,
  MissionDefinition,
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
      return 'border-amber-400/35 bg-amber-500/12 text-amber-300';
    case 'scale':
      return 'border-indigo-400/35 bg-indigo-500/15 text-indigo-200';
    case 'sandbox':
      return 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300';
    case 'foundations':
    default:
      return 'border-cyan-400/30 bg-cyan-500/12 text-cyan-200';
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
        className="relative z-20 flex h-full w-12 shrink-0 flex-col items-center justify-between border-r border-cyan-500/15 bg-[#090F1E]/90 py-3 backdrop-blur-xl select-none"
      >
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand Curriculum Rail"
            aria-label="Expand Curriculum Rail"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/25 bg-cyan-500/10 text-cyan-200 transition hover:border-cyan-400/50 hover:bg-cyan-500/20 hover:text-white cursor-pointer"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>

          <div
            title={`${formatMissionBadge(mission)} — ${mission.title}`}
            className={`font-mono-tech flex h-7 w-8 items-center justify-center rounded-md border text-[10px] font-bold tracking-wider ${getActBadgeClasses(mission.act)}`}
          >
            {mission.code}
          </div>

          {totalObjectives > 0 && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={`Objectives: ${passedCount}/${totalObjectives} passing`}
              className={`font-mono-tech tabular-nums flex w-9 flex-col items-center gap-1 rounded-lg border px-1 py-1.5 text-[10px] font-semibold transition cursor-pointer ${
                state.missionComplete
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                  : allObjectivesPassed
                    ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200 animate-pulse-glow'
                    : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-cyan-500/30'
              }`}
            >
              {state.missionComplete ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <span
                  className={`h-2 w-2 rounded-full ${
                    allObjectivesPassed ? 'bg-cyan-400 animate-pulse' : 'bg-amber-400/80'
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
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/75 text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-200 cursor-pointer"
          >
            <MapIcon className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleOpenStaffFromCollapsed}
            title="Open Staff Interview Probes"
            aria-label="Open Staff Interview Probes"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/75 text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-200 cursor-pointer"
          >
            <GraduationCap className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleGhostBlueprint}
            title={showGhostBlueprint ? 'Hide Ghost Blueprint' : 'Show Ghost Blueprint'}
            aria-label="Toggle Ghost Blueprint"
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
              showGhostBlueprint
                ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200'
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
              className="mt-1 flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.35)] transition hover:bg-emerald-500/30 hover:text-white cursor-pointer"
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
      className="relative z-20 flex h-full w-[355px] shrink-0 flex-col border-r border-cyan-500/15 bg-[#090F1E]/90 text-slate-100 backdrop-blur-xl"
    >
      {/* Top Mission Header */}
      <header className="shrink-0 border-b border-cyan-500/15 px-3.5 pt-2.5 pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenCampaignModal}
            className="group inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/20 bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-cyan-400/45 hover:bg-cyan-500/10 hover:text-white cursor-pointer select-none"
          >
            <MapIcon className="h-3.5 w-3.5 text-cyan-400 transition group-hover:scale-105" />
            <span>Map / {TOTAL_CAMPAIGN_LEVELS} Levels</span>
            {completedMissionIds.length > 0 && (
              <span className="font-mono-tech tabular-nums ml-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                {completedMissionIds.length}/{TOTAL_CAMPAIGN_LEVELS}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse rail to expand canvas"
            aria-label="Collapse Curriculum Rail"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-800/90 bg-slate-900/70 text-slate-400 transition hover:border-cyan-500/35 hover:bg-slate-800/90 hover:text-cyan-200 cursor-pointer"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span
            className={`font-mono-tech inline-flex items-center rounded-md border px-2 py-0.5 text-[9.5px] font-semibold tracking-wider ${getActBadgeClasses(mission.act)}`}
          >
            {formatMissionBadge(mission)}
          </span>

          {(isAlreadyCompleted || state.missionComplete) && (
            <span className="font-mono-tech inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-500/12 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-emerald-300">
              <Check className="h-2.5 w-2.5" />
              Cleared
            </span>
          )}
        </div>

        <h1 className="font-display mt-1.5 text-[16px] font-bold leading-tight tracking-tight text-white">
          {mission.title}
        </h1>
        <p className="mt-0.5 text-[11.5px] leading-snug text-slate-400">{mission.subtitle}</p>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-md border border-cyan-500/20 bg-cyan-950/35 px-2 py-0.5 text-[10px] font-medium text-cyan-300/95">
            <BookOpen className="h-3 w-3 shrink-0 text-cyan-400" />
            <span>{mission.ddiaReference}</span>
          </span>
        </div>

        {/* Segmented Tab Switcher */}
        <div
          role="tablist"
          aria-label="Curriculum rail sections"
          className="mt-2.5 grid grid-cols-2 gap-1 rounded-lg border border-slate-800/90 bg-slate-950/80 p-1 select-none"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mission'}
            onClick={() => setActiveTab('mission')}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11.5px] font-semibold transition cursor-pointer ${
              activeTab === 'mission'
                ? 'bg-cyan-500/15 text-cyan-100 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.3)]'
                : 'text-slate-400 hover:bg-slate-900/70 hover:text-slate-200'
            }`}
          >
            <span>Brief &amp; Tasks</span>
            {totalObjectives > 0 && (
              <span
                className={`font-mono-tech tabular-nums rounded px-1.5 py-0.5 text-[10px] leading-none ${
                  state.missionComplete || allObjectivesPassed
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : activeTab === 'mission'
                      ? 'bg-cyan-400/15 text-cyan-200'
                      : 'bg-slate-800 text-slate-400'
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
            className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11.5px] font-semibold transition cursor-pointer ${
              activeTab === 'staff'
                ? 'bg-cyan-500/15 text-cyan-100 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.3)]'
                : 'text-slate-400 hover:bg-slate-900/70 hover:text-slate-200'
            }`}
          >
            <span>Staff Q&amp;A</span>
            <span
              className={`font-mono-tech tabular-nums rounded px-1.5 py-0.5 text-[10px] leading-none ${
                activeTab === 'staff'
                  ? 'bg-cyan-400/15 text-cyan-200'
                  : 'bg-slate-800 text-slate-400'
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
            {/* Concise Concept Card + SQLBolt-Style Interview Rule Callout */}
            <section className="rounded-xl border border-slate-800/90 bg-slate-900/50 p-2.5 space-y-2">
              <button
                type="button"
                onClick={() => setConceptExpanded((prev) => !prev)}
                aria-expanded={conceptExpanded}
                title={conceptExpanded ? 'Collapse concept brief to focus on tasks' : 'Expand concept brief'}
                className="flex w-full items-center justify-between gap-2 text-left cursor-pointer group"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Cpu className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <h2 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.1em] text-cyan-300 truncate">
                    {mission.conceptTitle}
                  </h2>
                </div>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 group-hover:text-cyan-300 ${
                    conceptExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {conceptExpanded && (
                <p className="text-[11.5px] leading-snug text-slate-200/95">
                  {mission.conceptBrief}
                </p>
              )}

              {/* SQLBolt-inspired highlighted Interview Rule box (always visible) */}
              <div className="rounded-lg border border-cyan-400/25 border-l-2 border-l-cyan-400 bg-cyan-950/35 px-2.5 py-2 shadow-[inset_0_1px_0_rgba(34,211,238,0.08)]">
                <div className="flex items-center gap-1.5 text-cyan-300">
                  <Terminal className="h-3 w-3 shrink-0" />
                  <span className="font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.12em]">
                    Interview Rule
                  </span>
                </div>
                <p className="mt-0.5 text-[11.5px] font-medium leading-snug text-cyan-50">
                  {mission.interviewRule}
                </p>
              </div>
            </section>

            {/* Live Objective Checklist */}
            <section className="space-y-1.5">
              <div className="flex items-center justify-between">
                <h2 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Live Objectives
                </h2>
                {totalObjectives > 0 && (
                  <span
                    className={`font-mono-tech tabular-nums rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${
                      allObjectivesPassed || state.missionComplete
                        ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                        : 'border-amber-400/25 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    {passedCount} / {totalObjectives} PASS
                  </span>
                )}
              </div>

              {mission.sqlBoltChecklistTip && (
                <div className="flex items-start gap-1.5 rounded-lg border border-slate-800/80 bg-slate-950/55 px-2.5 py-1.5 text-[10.5px] leading-snug text-slate-400">
                  <Compass className="mt-0.5 h-3 w-3 shrink-0 text-cyan-400/80" />
                  <span>{mission.sqlBoltChecklistTip}</span>
                </div>
              )}

              {totalObjectives === 0 ? (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/15 p-3 text-[12px] leading-relaxed text-slate-300">
                  Open-ended architecture lab. Sculpt traffic mixes, inject chaos faults, and
                  compare cloud providers freely.
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {evaluatedObjectives.map((objective) => (
                    <li
                      key={objective.id}
                      className={`rounded-xl border p-2 transition-colors ${
                        objective.passed
                          ? 'border-emerald-500/30 bg-emerald-950/20'
                          : 'border-slate-800/90 bg-slate-900/45'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <div className="mt-0.5 shrink-0">
                          {objective.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.45)]" />
                          ) : (
                            <Circle className="h-3.5 w-3.5 text-amber-400/75" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-[12px] font-semibold leading-snug ${
                              objective.passed ? 'text-emerald-200' : 'text-slate-100'
                            }`}
                          >
                            {objective.label}
                          </div>
                          <p className="mt-0.5 text-[10.5px] leading-snug text-slate-400">
                            {objective.detail}
                          </p>

                          <div className="font-mono-tech tabular-nums mt-1.5 flex items-center justify-between gap-2 rounded-md border border-slate-800/80 bg-slate-950/75 px-2 py-0.5 text-[10px]">
                            <span className="truncate">
                              <span className="mr-1 text-[9px] uppercase text-slate-500">
                                Now
                              </span>
                              <span
                                className={
                                  objective.passed
                                    ? 'font-semibold text-emerald-300'
                                    : 'font-semibold text-amber-300'
                                }
                              >
                                {objective.currentText}
                              </span>
                            </span>
                            <span className="shrink-0 text-slate-600">/</span>
                            <span className="truncate text-right">
                              <span className="mr-1 text-[9px] uppercase text-slate-500">
                                Goal
                              </span>
                              <span className="text-slate-300">{objective.targetText}</span>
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
                className="rounded-xl border border-amber-400/25 bg-amber-950/20 p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-amber-300">
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.1em]">
                      Architect Hints ({revealedHintCount}/{totalHints})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRevealedHintCount(0)}
                    title="Hide hints"
                    aria-label="Hide hints"
                    className="flex h-5 w-5 items-center justify-center rounded text-slate-400 transition hover:bg-slate-800/80 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <ol className="space-y-2">
                  {mission.hints.slice(0, revealedHintCount).map((hint, index) => (
                    <li
                      key={`${mission.id}-hint-${index}`}
                      className="flex items-start gap-2 rounded-lg border border-amber-400/15 bg-slate-950/60 p-2 text-[11.5px] leading-relaxed text-amber-50/95"
                    >
                      <span className="font-mono-tech tabular-nums mt-0.5 shrink-0 rounded bg-amber-400/15 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-300">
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
                  <GraduationCap className="h-3.5 w-3.5 text-cyan-400" />
                  <h2 className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.11em] text-slate-300">
                    Staff Probes · Rehearsal
                  </h2>
                </div>

                {mission.staffProbes.length > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleAllProbes}
                    className="font-mono-tech text-[10px] font-medium text-cyan-300/90 transition hover:text-cyan-200 cursor-pointer select-none"
                  >
                    {allProbesExpanded ? 'Collapse all' : 'Reveal all'}
                  </button>
                )}
              </div>

              <p className="text-[11.5px] leading-snug text-slate-400">
                Rehearse your Staff-level answer aloud before expanding each probe card.
              </p>

              {mission.staffProbes.length === 0 ? (
                <div className="rounded-xl border border-slate-800/90 bg-slate-900/45 p-3 text-[12px] text-slate-400">
                  No interview probes attached to this sandbox session.
                </div>
              ) : (
                <div className="space-y-2">
                  {mission.staffProbes.map((probe, index) => {
                    const isOpen = Boolean(expandedProbes[index]);
                    return (
                      <div
                        key={`${mission.id}-probe-${index}`}
                        className={`overflow-hidden rounded-xl border transition-colors ${
                          isOpen
                            ? 'border-cyan-400/35 bg-slate-900/75'
                            : 'border-slate-800/90 bg-slate-900/45 hover:border-cyan-500/30'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleProbe(index)}
                          aria-expanded={isOpen}
                          className="w-full p-3 text-left transition cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono-tech tabular-nums rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                                Q{index + 1}
                              </span>
                              <span className="font-mono-tech rounded border border-indigo-400/25 bg-indigo-500/12 px-1.5 py-0.5 text-[10px] font-medium text-indigo-200">
                                {probe.ddiaTag}
                              </span>
                            </div>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                                isOpen ? 'rotate-180 text-cyan-300' : ''
                              }`}
                            />
                          </div>

                          <p className="mt-2 text-[12.5px] font-medium leading-snug text-slate-100">
                            {probe.question}
                          </p>

                          {!isOpen && (
                            <span className="mt-1.5 inline-block text-[10.5px] font-medium text-cyan-400/80">
                              Reveal Staff model answer
                            </span>
                          )}
                        </button>

                        {isOpen && (
                          <div className="border-t border-cyan-500/15 bg-slate-950/60 px-3 pt-2.5 pb-3">
                            <div className="flex items-center gap-1.5 text-emerald-300">
                              <Award className="h-3.5 w-3.5 shrink-0" />
                              <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.11em]">
                                Staff Model Answer
                              </span>
                            </div>
                            <p className="mt-1.5 border-l-2 border-emerald-400/35 pl-2.5 text-[12px] leading-relaxed text-slate-200">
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
              <section className="rounded-xl border border-cyan-500/20 bg-slate-950/75 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Cloud className="h-3.5 w-3.5 text-cyan-400" />
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.11em] text-slate-400">
                      Active Cloud Stack
                    </span>
                  </div>
                  <span
                    className="font-mono-tech inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 text-[10.5px] font-semibold text-white"
                    style={{ borderColor: `${activeCloud.accentHex}55` }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: activeCloud.accentHex }}
                    />
                    {activeCloud.shortName}
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-[13.5px] font-semibold text-white">
                    {activeCloud.name}
                  </h3>
                  <p className="mt-1 text-[12px] leading-relaxed text-slate-300">
                    {activeCloud.philosophy}
                  </p>
                </div>

                {activeCloud.strengths.length > 0 && (
                  <ul className="space-y-1">
                    {activeCloud.strengths.map((strength) => (
                      <li
                        key={strength}
                        className="flex items-start gap-1.5 text-[11.5px] leading-snug text-slate-200/90"
                      >
                        <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />
                        <span>{strength}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {activeCloud.caveat && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-400/20 bg-amber-950/20 px-2.5 py-2 text-[11px] leading-snug text-amber-100/90">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>
                      <strong className="font-semibold text-amber-300">Trade-off: </strong>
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
        <div className="shrink-0 border-t border-emerald-400/30 bg-gradient-to-r from-emerald-950/80 via-teal-950/70 to-cyan-950/75 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-emerald-300">
              <Trophy className="h-4 w-4 shrink-0" />
              <span className="font-mono-tech text-[11px] font-bold uppercase tracking-wider">
                SLA Verified · Cleared
              </span>
            </div>
            <span className="font-mono-tech tabular-nums text-[10.5px] font-semibold text-emerald-300">
              100%
            </span>
          </div>

          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-950/80">
            <div className="h-full w-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-300 shadow-[0_0_12px_rgba(52,211,153,0.7)]" />
          </div>

          {hasNextMission ? (
            <button
              type="button"
              onClick={onNextMission}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-300/50 bg-gradient-to-r from-emerald-500 to-cyan-500 px-3 py-2 text-[12.5px] font-bold text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.4)] transition hover:brightness-110 active:scale-[0.99] cursor-pointer select-none"
            >
              <span>Continue to Next Mission</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenCampaignModal}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-3 py-2 text-[12px] font-semibold text-emerald-100 transition hover:bg-emerald-500/30 cursor-pointer select-none"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Campaign Complete · Open Map</span>
            </button>
          )}
        </div>
      ) : allObjectivesPassed && mission.sustainSeconds > 0 ? (
        <div className="shrink-0 border-t border-cyan-400/30 bg-cyan-950/40 px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_8px_rgba(34,211,238,0.85)]" />
              <span className="font-mono-tech text-[11px] font-semibold text-cyan-200">
                Sustaining SLA:
              </span>
            </div>
            <span className="font-mono-tech tabular-nums text-[11.5px] font-bold text-emerald-300">
              {clampedSustainSec.toFixed(1)}s / {mission.sustainSeconds.toFixed(1)}s
            </span>
          </div>

          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full border border-cyan-400/25 bg-slate-950/90">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-teal-300 to-emerald-400 shadow-[0_0_12px_rgba(34,211,238,0.75)] transition-all duration-150"
              style={{ width: `${sustainPercent}%` }}
            />
          </div>
        </div>
      ) : (
        mission.sustainSeconds > 0 &&
        totalObjectives > 0 && (
          <div className="font-mono-tech tabular-nums shrink-0 flex items-center justify-between border-t border-slate-800/80 bg-slate-950/55 px-4 py-1.5 text-[10.5px] text-slate-400">
            <span>Hold all objectives for {mission.sustainSeconds.toFixed(1)}s to certify</span>
            <span className="text-slate-300">
              {passedCount}/{totalObjectives}
            </span>
          </div>
        )
      )}

      {/* Non-Punitive Hint, Ghost Blueprint, Auto-Build & Reset Controls */}
      <footer className="shrink-0 border-t border-cyan-500/15 bg-[#070C18]/95 px-3.5 py-2.5 space-y-2 select-none">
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
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
              revealedHintCount > 0
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/20'
                : 'border-slate-700/90 bg-slate-900/85 text-slate-200 hover:border-amber-400/40 hover:text-amber-200'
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
            title="Project translucent Staff solution wireframe onto the 2.5D city floor"
            aria-pressed={showGhostBlueprint}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition cursor-pointer ${
              showGhostBlueprint
                ? 'border-cyan-400/55 bg-cyan-500/20 text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.25)]'
                : 'border-slate-700/90 bg-slate-900/85 text-slate-200 hover:border-cyan-400/45 hover:text-cyan-200'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Ghost Blueprint</span>
            {showGhostBlueprint && (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-300 animate-pulse" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onApplyBlueprint}
            title="Deploy the Staff reference architecture immediately and watch it handle live traffic"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-[11.5px] font-semibold text-indigo-100 transition hover:border-indigo-300/55 hover:bg-indigo-500/25 hover:text-white cursor-pointer"
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
            <span>Auto-Build Solution</span>
          </button>

          <button
            type="button"
            onClick={onResetMission}
            title="Reset Map"
            aria-label="Reset Map"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700/90 bg-slate-900/85 text-slate-300 transition hover:border-rose-400/45 hover:bg-rose-500/15 hover:text-rose-200 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </footer>
    </aside>
  );
}

export default LearningRail;
