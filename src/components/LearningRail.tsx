import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  GraduationCap,
  Layers,
  Lightbulb,
  Map as MapIcon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
} from 'lucide-react';
import { CLOUD_PROVIDERS } from '../data/cloudProviders';
import { getNextStepAdvice } from '../data/componentGuides';
import type {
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

function formatSerialStamp(mission: MissionDefinition): string {
  if (mission.act === 'sandbox') {
    return `${mission.code} // SANDBOX`;
  }
  if (mission.companyTag) {
    return `${mission.code} // ${mission.companyTag.toUpperCase()}`;
  }
  return `${mission.code} // ${mission.tier.toUpperCase()}`;
}

function formatSecondsCompact(seconds: number): string {
  return Number.isInteger(seconds) ? `${seconds}s` : `${seconds.toFixed(1)}s`;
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
  const [conceptExpanded, setConceptExpanded] = useState<boolean>(false);
  const [revealedHintCount, setRevealedHintCount] = useState<number>(0);
  const [expandedProbes, setExpandedProbes] = useState<Record<number, boolean>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hintsPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setRevealedHintCount(0);
    setExpandedProbes({});
    setConceptExpanded(false);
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
  const isCleared = completedMissionIds.includes(mission.id) || state.missionComplete;
  const totalHints = mission.hints.length;
  const activeCloud = CLOUD_PROVIDERS[state.cloudProvider];

  const nextStepAdvice = useMemo(
    () => getNextStepAdvice(mission, state.nodes, state.edges),
    [mission, state.nodes, state.edges],
  );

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

  const isSustaining =
    !state.missionComplete && allObjectivesPassed && mission.sustainSeconds > 0;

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
        className="relative z-20 flex h-full w-11 shrink-0 flex-col items-center justify-between border-r border-[#282D3A] bg-[#111318] py-3 select-none"
      >
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand Curriculum Rail"
            aria-label="Expand Curriculum Rail"
            className="flex h-7 w-7 items-center justify-center border border-[#282D3A] bg-[#181B22] text-[#9BA3B4] transition-colors hover:border-[#D8FF00] hover:text-[#D8FF00] cursor-pointer"
          >
            <PanelLeftOpen className="h-3.5 w-3.5" />
          </button>

          <div
            title={`${formatSerialStamp(mission)} — ${mission.title}`}
            className="flex flex-col items-center gap-1"
          >
            <span className="font-mono-tech text-[10px] font-semibold tracking-[0.08em] text-[#F4F6F9]">
              {mission.code}
            </span>
            {isCleared && (
              <span
                className="h-1.5 w-1.5 bg-[#22E584]"
                aria-label="Mission cleared"
              />
            )}
          </div>

          {totalObjectives > 0 && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={`Objectives: ${passedCount}/${totalObjectives} passing`}
              className={`font-mono-tech tabular-nums flex flex-col items-center gap-1 border-t border-[#202430] pt-2.5 text-[10px] font-medium transition-colors cursor-pointer ${
                state.missionComplete || allObjectivesPassed
                  ? 'text-[#22E584]'
                  : 'text-[#9BA3B4] hover:text-[#F4F6F9]'
              }`}
            >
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
            title={`Map · ${completedMissionIds.length}/${TOTAL_CAMPAIGN_LEVELS}`}
            aria-label="Open Campaign Map"
            className="flex h-7 w-7 items-center justify-center border border-[#282D3A] bg-[#181B22] text-[#9BA3B4] transition-colors hover:border-[#D8FF00] hover:text-[#D8FF00] cursor-pointer"
          >
            <MapIcon className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleOpenStaffFromCollapsed}
            title="Staff Q&A"
            aria-label="Open Staff Q&A"
            className="flex h-7 w-7 items-center justify-center border border-[#282D3A] bg-[#181B22] text-[#9BA3B4] transition-colors hover:border-[#D8FF00] hover:text-[#D8FF00] cursor-pointer"
          >
            <GraduationCap className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleGhostBlueprint}
            title={showGhostBlueprint ? 'Hide Ghost Blueprint' : 'Show Ghost Blueprint'}
            aria-label="Toggle Ghost Blueprint"
            aria-pressed={showGhostBlueprint}
            className={`flex h-7 w-7 items-center justify-center border transition-colors cursor-pointer ${
              showGhostBlueprint
                ? 'border-[#00E5FF] bg-[#181B22] text-[#00E5FF]'
                : 'border-[#282D3A] bg-[#181B22] text-[#9BA3B4] hover:border-[#00E5FF] hover:text-[#00E5FF]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
          </button>

          {state.missionComplete && hasNextMission && (
            <button
              type="button"
              onClick={onNextMission}
              title="Continue to Next Mission"
              aria-label="Continue to Next Mission"
              className="mt-1 flex h-8 w-8 items-center justify-center bg-[#D8FF00] text-[#090A0D] transition-colors hover:bg-[#E4FF4D] cursor-pointer"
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
      className="relative z-20 flex h-full w-[300px] shrink-0 flex-col border-r border-[#282D3A] bg-[#111318] text-[#F4F6F9]"
    >
      {/* Crisp 3-Row Swiss Header */}
      <header className="shrink-0 border-b border-[#282D3A] bg-[#111318] px-4 pt-3.5">
        {/* Row 1: Map link + Collapse */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenCampaignModal}
            className="font-mono-tech tabular-nums inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.1em] text-[#9BA3B4] transition-colors hover:text-[#D8FF00] cursor-pointer select-none"
          >
            <MapIcon className="h-3 w-3 shrink-0" />
            <span>
              Map · {completedMissionIds.length}/{TOTAL_CAMPAIGN_LEVELS}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse rail"
            aria-label="Collapse Curriculum Rail"
            className="flex h-6 w-6 items-center justify-center text-[#5E6678] transition-colors hover:text-[#F4F6F9] cursor-pointer"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Row 2: Serial micro-stamp + Title + 1-line Subtitle */}
        <div className="mt-2.5">
          <div className="flex items-center gap-2">
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.1em] text-[#5E6678]">
              {formatSerialStamp(mission)}
            </span>

            {isCleared && (
              <span className="font-mono-tech inline-flex items-center gap-1 text-[9.5px] uppercase tracking-[0.1em] text-[#22E584]">
                <span className="h-1.5 w-1.5 bg-[#22E584]" aria-hidden="true" />
                CLEARED
              </span>
            )}
          </div>

          <h1 className="font-display mt-1 text-[17px] font-bold leading-tight tracking-[-0.02em] text-[#F4F6F9]">
            {mission.title}
          </h1>

          <p
            title={mission.subtitle}
            className="mt-0.5 truncate text-[12px] leading-snug text-[#9BA3B4]"
          >
            {mission.subtitle}
          </p>
        </div>

        {/* Row 3: 2-Tab Underline Bar */}
        <div
          role="tablist"
          aria-label="Curriculum rail sections"
          className="mt-3 -mb-px flex items-center gap-5 select-none"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mission'}
            onClick={() => setActiveTab('mission')}
            className={`inline-flex items-baseline gap-1.5 border-b-2 pb-2.5 pt-0.5 text-[12px] font-medium transition-colors cursor-pointer ${
              activeTab === 'mission'
                ? 'border-[#D8FF00] text-[#F4F6F9]'
                : 'border-transparent text-[#5E6678] hover:text-[#9BA3B4]'
            }`}
          >
            <span>Tasks</span>
            {totalObjectives > 0 && (
              <span
                className={`font-mono-tech tabular-nums text-[10.5px] ${
                  state.missionComplete || allObjectivesPassed
                    ? 'text-[#22E584]'
                    : activeTab === 'mission'
                      ? 'text-[#9BA3B4]'
                      : 'text-[#5E6678]'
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
            className={`inline-flex items-baseline gap-1.5 border-b-2 pb-2.5 pt-0.5 text-[12px] font-medium transition-colors cursor-pointer ${
              activeTab === 'staff'
                ? 'border-[#D8FF00] text-[#F4F6F9]'
                : 'border-transparent text-[#5E6678] hover:text-[#9BA3B4]'
            }`}
          >
            <span>Staff Q&amp;A</span>
            <span
              className={`font-mono-tech tabular-nums text-[10.5px] ${
                activeTab === 'staff' ? 'text-[#9BA3B4]' : 'text-[#5E6678]'
              }`}
            >
              {mission.staffProbes.length}
            </span>
          </button>
        </div>
      </header>

      {/* Scrollable Body */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4"
      >
        {activeTab === 'mission' ? (
          <>
            {/* Collapsed-by-Default Concept & Rule */}
            <section className="border-l-2 border-[#D8FF00] pl-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.12em] text-[#5E6678]">
                  INTERVIEW RULE
                </span>

                <button
                  type="button"
                  onClick={() => setConceptExpanded((prev) => !prev)}
                  aria-expanded={conceptExpanded}
                  className="font-mono-tech text-[10.5px] text-[#00E5FF] transition-colors hover:text-[#D8FF00] cursor-pointer select-none"
                >
                  {conceptExpanded ? 'Hide Concept ▾' : 'Read Concept ▸'}
                </button>
              </div>

              <p className="mt-1 text-[12px] leading-relaxed text-[#F4F6F9]">
                {mission.interviewRule}
              </p>

              {conceptExpanded && (
                <div className="mt-2.5 space-y-2 border-t border-[#202430] pt-2.5">
                  <p className="text-[11.5px] leading-relaxed text-[#9BA3B4]">
                    {mission.conceptBrief}
                  </p>
                  <div className="font-mono-tech text-[10px] tracking-[0.04em] text-[#5E6678]">
                    {mission.ddiaReference}
                  </div>
                </div>
              )}
            </section>

            {/* Single-Line Live Next Step Coach */}
            {mission.act !== 'sandbox' && !nextStepAdvice.allFleetPlaced && (
              <div className="flex items-center justify-between gap-2 border-l-2 border-[#00E5FF] bg-[#181B22] px-2.5 py-2">
                <span className="min-w-0 flex-1 text-[11.5px] leading-snug text-[#F4F6F9]">
                  {nextStepAdvice.actionText}
                </span>

                {nextStepAdvice.targetKind && (
                  <button
                    type="button"
                    onClick={() => {
                      if (nextStepAdvice.targetKind) {
                        onPickNodeKind?.(nextStepAdvice.targetKind);
                      }
                    }}
                    className="font-mono-tech shrink-0 whitespace-nowrap border border-[#282D3A] bg-[#111318] px-2 py-1 text-[10.5px] font-medium text-[#00E5FF] transition-colors hover:border-[#D8FF00] hover:text-[#D8FF00] cursor-pointer select-none"
                  >
                    Place →
                  </button>
                )}
              </div>
            )}

            {/* Unboxed Hairline-Divided Objectives Checklist */}
            <section aria-label="Mission objectives">
              {totalObjectives === 0 ? (
                <p className="border-l-2 border-[#22E584] pl-3 text-[12px] leading-relaxed text-[#9BA3B4]">
                  Open-ended architecture lab. Sculpt traffic mixes, inject chaos faults, and
                  compare cloud providers freely.
                </p>
              ) : (
                <ul className="divide-y divide-[#202430]">
                  {evaluatedObjectives.map((objective) => (
                    <li key={objective.id} className="py-2.5 first:pt-0">
                      <div className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className={`mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center ${
                            objective.passed
                              ? 'bg-[#22E584] text-[#090A0D]'
                              : 'border border-[#3D4457] bg-transparent'
                          }`}
                        >
                          {objective.passed && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                        </span>

                        <div className="min-w-0 flex-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                          <span
                            className={`text-[12.5px] font-medium leading-snug ${
                              objective.passed ? 'text-[#8B93A5]' : 'text-[#F4F6F9]'
                            }`}
                          >
                            {objective.label}
                          </span>

                          <span
                            className={`font-mono-tech tabular-nums text-[10.5px] leading-snug ${
                              objective.passed ? 'text-[#22E584]' : 'text-[#9BA3B4]'
                            }`}
                          >
                            <span>{objective.currentText}</span>
                            <span className="mx-1 text-[#5E6678]">/</span>
                            <span
                              className={
                                objective.passed ? 'text-[#22E584]/80' : 'text-[#5E6678]'
                              }
                            >
                              {objective.targetText}
                            </span>
                          </span>
                        </div>
                      </div>

                      {!objective.passed && (
                        <p className="mt-0.5 pl-6 text-[11px] leading-snug text-[#8B93A5]">
                          {objective.detail}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Progressive Hints */}
            {revealedHintCount > 0 && totalHints > 0 && (
              <section
                ref={hintsPanelRef}
                aria-label="Progressive hints"
                className="space-y-2 border-t border-[#202430] pt-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech tabular-nums text-[9.5px] uppercase tracking-[0.12em] text-[#5E6678]">
                    HINTS // {revealedHintCount}/{totalHints}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRevealedHintCount(0)}
                    className="font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[#5E6678] transition-colors hover:text-[#F4F6F9] cursor-pointer"
                  >
                    Hide
                  </button>
                </div>

                <ol className="space-y-2">
                  {mission.hints.slice(0, revealedHintCount).map((hint, index) => (
                    <li
                      key={`${mission.id}-hint-${index}`}
                      className="flex items-start gap-2.5 border-l-2 border-[#D8FF00] bg-[#181B22] px-2.5 py-2 text-[11.5px] leading-relaxed text-[#F4F6F9]"
                    >
                      <span className="font-mono-tech tabular-nums shrink-0 pt-0.5 text-[10px] font-bold text-[#D8FF00]">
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
          /* Staff Q&A Tab */
          <>
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.12em] text-[#5E6678]">
                  STAFF REHEARSAL
                </span>

                {mission.staffProbes.length > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleAllProbes}
                    className="font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[#00E5FF] transition-colors hover:text-[#D8FF00] cursor-pointer select-none"
                  >
                    {allProbesExpanded ? 'Collapse all' : 'Reveal all'}
                  </button>
                )}
              </div>

              {mission.staffProbes.length === 0 ? (
                <p className="text-[12px] leading-relaxed text-[#9BA3B4]">
                  No interview probes attached to this sandbox session.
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
                          className="group w-full py-3 text-left cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="font-mono-tech tabular-nums shrink-0 text-[10.5px] font-bold text-[#D8FF00]">
                                Q{index + 1}
                              </span>
                              <span className="font-mono-tech truncate text-[9.5px] uppercase tracking-[0.06em] text-[#5E6678]">
                                {probe.ddiaTag}
                              </span>
                            </div>

                            <ChevronDown
                              className={`h-3.5 w-3.5 shrink-0 text-[#5E6678] transition-transform duration-150 group-hover:text-[#F4F6F9] ${
                                isOpen ? 'rotate-180 text-[#D8FF00]' : ''
                              }`}
                            />
                          </div>

                          <p className="mt-1.5 text-[12.5px] font-medium leading-snug text-[#F4F6F9]">
                            {probe.question}
                          </p>
                        </button>

                        {isOpen && (
                          <div className="mb-3 border-l-2 border-[#22E584] bg-[#181B22] px-3 py-2.5">
                            <span className="font-mono-tech block text-[9.5px] uppercase tracking-[0.1em] text-[#22E584]">
                              MODEL ANSWER
                            </span>
                            <p className="mt-1 text-[11.5px] leading-relaxed text-[#9BA3B4]">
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

            {/* Minimal Active Cloud Stack Footnote */}
            {activeCloud && (
              <section className="space-y-1.5 border-t border-[#202430] pt-3">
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

                <p className="text-[11.5px] leading-relaxed text-[#9BA3B4]">
                  {activeCloud.philosophy}
                </p>

                {activeCloud.caveat && (
                  <p className="text-[11px] leading-snug text-[#5E6678]">
                    <span className="font-mono-tech uppercase text-[#9BA3B4]">Trade-off: </span>
                    {activeCloud.caveat}
                  </p>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {/* Slim Calm Footer */}
      <footer className="shrink-0 space-y-2 border-t border-[#282D3A] bg-[#0D0F14] px-4 py-3 select-none">
        {(state.missionComplete || isSustaining) && (
          <div className="pb-0.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`font-mono-tech tabular-nums text-[10px] font-semibold uppercase tracking-[0.1em] ${
                  state.missionComplete ? 'text-[#22E584]' : 'text-[#D8FF00]'
                }`}
              >
                {state.missionComplete
                  ? 'SLA CLEARED'
                  : `SUSTAINING ${clampedSustainSec.toFixed(1)}s / ${formatSecondsCompact(mission.sustainSeconds)}`}
              </span>

              <span
                className={`font-mono-tech tabular-nums text-[10px] ${
                  state.missionComplete ? 'text-[#22E584]' : 'text-[#9BA3B4]'
                }`}
              >
                {Math.round(sustainPercent)}%
              </span>
            </div>

            <div className="mt-1.5 h-[2px] w-full bg-[#202430]">
              <div
                className={`h-full transition-all duration-150 ${
                  state.missionComplete ? 'bg-[#22E584]' : 'bg-[#D8FF00]'
                }`}
                style={{ width: `${sustainPercent}%` }}
              />
            </div>

            {state.missionComplete && (
              <button
                type="button"
                onClick={hasNextMission ? onNextMission : onOpenCampaignModal}
                className="font-mono-tech mt-2.5 flex h-9 w-full items-center justify-center bg-[#D8FF00] px-3 text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#090A0D] transition-colors hover:bg-[#E4FF4D] active:bg-[#C3E600] cursor-pointer"
              >
                {hasNextMission ? 'CONTINUE TO NEXT →' : 'CAMPAIGN COMPLETE · MAP →'}
              </button>
            )}
          </div>
        )}

        {/* Compact 1-Row Tools: Hint | Ghost | Reset */}
        <div className="grid grid-cols-[1.15fr_1fr_0.9fr] gap-1.5">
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
            className={`font-mono-tech tabular-nums flex h-8 items-center justify-center gap-1 border bg-[#181B22] px-2 text-[10.5px] transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-35 ${
              revealedHintCount > 0
                ? 'border-[#D8FF00]/60 text-[#D8FF00]'
                : 'border-[#282D3A] text-[#9BA3B4] hover:border-[#5E6678] hover:text-[#F4F6F9]'
            }`}
          >
            <Lightbulb className="h-3 w-3 shrink-0" />
            <span>
              Hint ({revealedHintCount}/{totalHints})
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleGhostBlueprint}
            title="Toggle Staff solution wireframe on canvas"
            aria-pressed={showGhostBlueprint}
            className={`font-mono-tech flex h-8 items-center justify-center gap-1.5 border bg-[#181B22] px-2 text-[10.5px] transition-colors cursor-pointer ${
              showGhostBlueprint
                ? 'border-[#00E5FF] text-[#00E5FF]'
                : 'border-[#282D3A] text-[#9BA3B4] hover:border-[#5E6678] hover:text-[#F4F6F9]'
            }`}
          >
            <Layers className="h-3 w-3 shrink-0" />
            <span>Ghost</span>
          </button>

          <button
            type="button"
            onClick={onResetMission}
            title="Reset Mission"
            className="font-mono-tech flex h-8 items-center justify-center gap-1 border border-[#282D3A] bg-[#181B22] px-2 text-[10.5px] text-[#9BA3B4] transition-colors hover:border-[#FF3B5C]/70 hover:text-[#FF3B5C] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3 shrink-0" />
            <span>Reset</span>
          </button>
        </div>

        {/* Calm Secondary Outline Auto-Build */}
        <button
          type="button"
          onClick={onApplyBlueprint}
          title="Deploy the Staff reference architecture onto the canvas"
          className="font-mono-tech flex h-7 w-full items-center justify-center border border-[#282D3A] bg-transparent text-[11px] text-[#9BA3B4] transition-colors hover:border-[#D8FF00] hover:text-[#F4F6F9] cursor-pointer"
        >
          Auto-Build Reference
        </button>
      </footer>
    </aside>
  );
}

export default LearningRail;
