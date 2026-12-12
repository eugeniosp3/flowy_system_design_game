import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Circle,
  Compass,
  Flame,
  FlaskConical,
  RotateCcw,
  X,
} from 'lucide-react';
import type { MissionAct, MissionDefinition } from '../types/game';

export interface CampaignModalProps {
  missions: MissionDefinition[];
  currentMissionId: string;
  completedMissionIds: string[];
  onSelectMission: (missionId: string) => void;
  onResetAllAppState?: () => void;
  onClose: () => void;
}

type ScoredMissionAct = Exclude<MissionAct, 'sandbox'>;

interface ScoredSyllabusSection {
  act: ScoredMissionAct;
  stepNumber: number;
  label: string;
  shortLabel: string;
  summary: string;
}

const SCORED_SECTIONS: readonly ScoredSyllabusSection[] = [
  {
    act: 'foundations',
    stepNumber: 1,
    label: '1. The Basics',
    shortLabel: 'Basics',
    summary: 'Core request path, load balancing, caching, CDN & replicas',
  },
  {
    act: 'scale',
    stepNumber: 2,
    label: '2. Scaling Up',
    shortLabel: 'Scaling',
    summary: 'Async uploads, rate limits, sharding & crash recovery',
  },
  {
    act: 'staff-boss',
    stepNumber: 3,
    label: '3. Real-World Apps',
    shortLabel: 'Apps',
    summary: 'Apply foundations to YouTube, Meta, WhatsApp, Stripe & Netflix',
  },
];

const SECTION_BY_ACT: Readonly<Record<ScoredMissionAct, ScoredSyllabusSection>> = {
  foundations: SCORED_SECTIONS[0],
  scale: SCORED_SECTIONS[1],
  'staff-boss': SCORED_SECTIONS[2],
};

const CONCISE_TITLES: Record<string, string> = {
  L1: 'Your First Web App',
  L2: 'Handle Traffic Spikes',
  L3: 'Speed Up Slow Reads',
  L4: 'Fast Files Worldwide',
  L5: 'Scale Database Reads',
  L6: 'Handle Huge Uploads',
  L7: 'Block Bad Traffic',
  L8: 'Split a Huge Database',
  L9: 'Survive Server Crashes',
  B1: 'Build YouTube',
  B2: 'Build Meta News Feed',
  B3: 'Build WhatsApp',
  B4: 'Build Stripe',
  B5: 'Build Netflix',
  sandbox: 'Million-User Sandbox Lab',
};

const TOPIC_LABELS: Record<string, string> = {
  L1: 'Web Basics',
  L2: 'Splitting Traffic',
  L3: 'Fast Caching',
  L4: 'Global Files',
  L5: 'Database Copies',
  L6: 'Big Uploads',
  L7: 'Bot Protection',
  L8: 'DB Sharding',
  L9: 'Crash Recovery',
  B1: 'Video Uploads',
  B2: 'Viral Posts',
  B3: 'Live Chat',
  B4: 'Safe Payments',
  B5: 'Global Stream',
  sandbox: 'Optional Lab',
};

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getDisplayTitle(mission: MissionDefinition): string {
  return CONCISE_TITLES[mission.id] ?? CONCISE_TITLES[mission.code] ?? mission.title;
}

function getTopicLabel(mission: MissionDefinition): string {
  return TOPIC_LABELS[mission.id] ?? TOPIC_LABELS[mission.code] ?? '';
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      element.tabIndex >= 0 &&
      element.getAttribute('aria-hidden') !== 'true' &&
      element.closest('[aria-hidden="true"]') === null,
  );
}

export const CampaignModal: React.FC<CampaignModalProps> = ({
  missions,
  currentMissionId,
  completedMissionIds,
  onSelectMission,
  onResetAllAppState,
  onClose,
}) => {
  const [collapsedActs, setCollapsedActs] = useState<Record<ScoredMissionAct, boolean>>({
    foundations: false,
    scale: false,
    'staff-boss': false,
  });
  const [confirmingReset, setConfirmingReset] = useState<boolean>(false);

  const drawerRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const resetButtonRef = useRef<HTMLButtonElement | null>(null);
  const cancelResetButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const activeRowRef = useRef<HTMLButtonElement | null>(null);
  const sectionRefs = useRef<Record<ScoredMissionAct, HTMLElement | null>>({
    foundations: null,
    scale: null,
    'staff-boss': null,
  });
  const sandboxSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const closeBtn = closeButtonRef.current;
    if (closeBtn) {
      closeBtn.focus({ preventScroll: true });
    } else {
      drawerRef.current?.focus({ preventScroll: true });
    }

    return () => {
      const previous = previousFocusRef.current;
      if (previous && previous.isConnected) {
        previous.focus();
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const drawer = drawerRef.current;
      if (!drawer) {
        return;
      }

      const focusable = getFocusableElements(drawer);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !(active instanceof Node) || !drawer.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !(active instanceof Node) || !drawer.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (confirmingReset) {
      cancelResetButtonRef.current?.focus({ preventScroll: true });
    }
  }, [confirmingReset]);

  const handleCancelReset = useCallback((): void => {
    setConfirmingReset(false);
    queueMicrotask(() => {
      resetButtonRef.current?.focus({ preventScroll: true });
    });
  }, []);

  const handleConfirmReset = useCallback((): void => {
    setConfirmingReset(false);
    onResetAllAppState?.();
  }, [onResetAllAppState]);

  const completedSet = useMemo(
    () => new Set<string>(completedMissionIds),
    [completedMissionIds],
  );

  const sortedMissions = useMemo(
    () => [...missions].sort((a, b) => a.order - b.order),
    [missions],
  );

  const scoredMissions = useMemo(
    () => sortedMissions.filter((mission) => mission.act !== 'sandbox'),
    [sortedMissions],
  );

  const firstScoredId = scoredMissions[0]?.id;

  useEffect(() => {
    if (
      currentMissionId !== firstScoredId &&
      typeof activeRowRef.current?.scrollIntoView === 'function'
    ) {
      activeRowRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [currentMissionId, firstScoredId]);

  const sandboxMission = useMemo(
    () => sortedMissions.find((mission) => mission.act === 'sandbox') ?? null,
    [sortedMissions],
  );

  const completedScoredCount = useMemo(
    () =>
      scoredMissions.reduce(
        (total, mission) => total + (completedSet.has(mission.id) ? 1 : 0),
        0,
      ),
    [scoredMissions, completedSet],
  );

  const progressPct =
    scoredMissions.length > 0
      ? Math.round((completedScoredCount / scoredMissions.length) * 100)
      : 0;

  const allScoredComplete =
    scoredMissions.length > 0 && completedScoredCount === scoredMissions.length;

  const nextUnfinishedMission = useMemo(
    () => scoredMissions.find((mission) => !completedSet.has(mission.id)) ?? null,
    [scoredMissions, completedSet],
  );

  const recommendedPosition = useMemo(() => {
    if (!nextUnfinishedMission) {
      return 0;
    }
    return scoredMissions.findIndex((m) => m.id === nextUnfinishedMission.id) + 1;
  }, [nextUnfinishedMission, scoredMissions]);

  const groupedScoredMissions = useMemo<Record<ScoredMissionAct, MissionDefinition[]>>(() => {
    const groups: Record<ScoredMissionAct, MissionDefinition[]> = {
      foundations: [],
      scale: [],
      'staff-boss': [],
    };
    for (const mission of scoredMissions) {
      if (mission.act !== 'sandbox') {
        groups[mission.act].push(mission);
      }
    }
    return groups;
  }, [scoredMissions]);

  const foundationsTotal =
    groupedScoredMissions.foundations.length + groupedScoredMissions.scale.length;
  const productAppsTotal = groupedScoredMissions['staff-boss'].length;

  const isSandboxActive = sandboxMission !== null && currentMissionId === sandboxMission.id;
  const isSandboxPracticed = sandboxMission !== null && completedSet.has(sandboxMission.id);

  const toggleSection = useCallback((act: ScoredMissionAct): void => {
    setCollapsedActs((prev) => ({ ...prev, [act]: !prev[act] }));
  }, []);

  const handleOpenMission = useCallback(
    (missionId: string): void => {
      if (missionId !== currentMissionId) {
        onSelectMission(missionId);
      }
      onClose();
    },
    [currentMissionId, onClose, onSelectMission],
  );

  const jumpToStage = useCallback((act: ScoredMissionAct): void => {
    setCollapsedActs((prev) => (prev[act] ? { ...prev, [act]: false } : prev));
    const target = sectionRefs.current[act];
    if (typeof target?.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const jumpToSandbox = useCallback((): void => {
    const target = sandboxSectionRef.current;
    if (typeof target?.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const recommendedSection =
    nextUnfinishedMission && nextUnfinishedMission.act !== 'sandbox'
      ? SECTION_BY_ACT[nextUnfinishedMission.act]
      : null;

  const isRecommendedCurrent =
    nextUnfinishedMission !== null && nextUnfinishedMission.id === currentMissionId;

  const recommendedCtaText = nextUnfinishedMission
    ? isRecommendedCurrent
      ? completedScoredCount === 0
        ? `Start ${nextUnfinishedMission.code}`
        : `Continue ${nextUnfinishedMission.code}`
      : completedScoredCount === 0
        ? `Start ${nextUnfinishedMission.code}`
        : `Go to ${nextUnfinishedMission.code}`
    : isSandboxActive
      ? 'Continue in Sandbox Lab'
      : 'Open 1M-User Sandbox Lab';

  const currentMissionAct = useMemo<MissionAct | null>(() => {
    const current = sortedMissions.find((mission) => mission.id === currentMissionId);
    return current?.act ?? null;
  }, [sortedMissions, currentMissionId]);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start bg-[var(--t-scrim)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="syllabus-drawer-title"
      aria-describedby="syllabus-drawer-summary"
      onClick={onClose}
    >
      <aside
        ref={drawerRef}
        tabIndex={-1}
        className="w-[min(360px,90vw)] sm:w-[392px] xl:w-[416px] 2xl:w-[440px] h-full bg-panel border-r border-line-strong flex flex-col shadow-[var(--t-shadow-drawer)] focus:outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="h-[2px] w-full shrink-0 marathon-signal-bar" aria-hidden="true" />

        <header className="shrink-0 pr-3 sm:pr-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pl-[calc(0.75rem+env(safe-area-inset-left,0px))] sm:pl-[calc(1rem+env(safe-area-inset-left,0px))] border-b border-line">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2
                id="syllabus-drawer-title"
                className="font-display text-[15px] font-bold tracking-tight text-ink leading-tight"
              >
                Learning Path
              </h2>
              <p
                id="syllabus-drawer-summary"
                className="mt-0.5 text-[11.5px] leading-snug text-ink-secondary"
              >
                {foundationsTotal} foundations &rarr; {productAppsTotal} real-world apps &middot;
                Jump anywhere
              </p>
            </div>

            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              aria-label="Close learning path"
              className="inline-flex items-center justify-center w-9 h-9 lg:w-8 lg:h-8 shrink-0 rounded-[2px] text-ink-secondary hover:text-ink hover:bg-card border border-transparent hover:border-line transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="font-mono-tech text-[11px] text-ink-secondary tabular-nums">
              <strong className="font-semibold text-ink">{completedScoredCount}</strong> of{' '}
              <strong className="font-semibold text-ink">{scoredMissions.length}</strong> scored
              challenges
            </span>
            <span
              className={`font-mono-tech text-[11px] tabular-nums ${
                progressPct === 100 ? 'text-ok font-semibold' : 'text-ink-secondary'
              }`}
            >
              {progressPct}%
            </span>
          </div>

          <div
            className="mt-1.5 h-[3px] w-full bg-line overflow-hidden rounded-[1px]"
            role="progressbar"
            aria-valuenow={completedScoredCount}
            aria-valuemin={0}
            aria-valuemax={scoredMissions.length}
            aria-valuetext={`${completedScoredCount} of ${scoredMissions.length} scored challenges completed (${progressPct}%)`}
            aria-label="Scored challenge completion progress"
          >
            <div
              className="h-full bg-ok transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {sandboxMission && (
            <p className="mt-1.5 text-[10.5px] leading-snug text-ink-secondary">
              Sandbox lab is optional and excluded from course progress.
            </p>
          )}
        </header>

        <nav
          aria-label="Learning path and lessons"
          className={`flex-1 overflow-y-auto overscroll-contain pt-3 pl-[env(safe-area-inset-left,0px)] ${
            onResetAllAppState ? 'pb-4' : 'pb-[calc(1rem+env(safe-area-inset-bottom,0px))]'
          }`}
        >
          {/* Recommended Next CTA Card & Quick-Jump Path Overview */}
          {(nextUnfinishedMission || allScoredComplete || scoredMissions.length > 0 || sandboxMission) && (
            <div className="px-3 sm:px-4">
              {nextUnfinishedMission ? (
                <section
                  aria-label="Recommended next challenge"
                  className="rounded-[2px] border border-volt-ink/45 border-l-2 border-l-volt-ink bg-card p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.11em] text-volt-ink">
                      <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Recommended Next</span>
                    </span>
                    <span className="font-mono-tech text-[10px] text-ink-secondary tabular-nums">
                      {recommendedSection ? `${recommendedSection.shortLabel} · ` : ''}
                      {recommendedPosition}/{scoredMissions.length}
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-baseline gap-2 min-w-0">
                    <span className="font-mono-tech text-[11px] font-bold text-volt-ink shrink-0 tabular-nums">
                      {nextUnfinishedMission.code}
                    </span>
                    <h3 className="font-display text-[13.5px] font-bold tracking-tight text-ink truncate min-w-0">
                      {getDisplayTitle(nextUnfinishedMission)}
                    </h3>
                    {isRecommendedCurrent && (
                      <span className="ml-auto shrink-0 rounded-[2px] border border-line-strong bg-panel px-1.5 py-0.5 font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.06em] text-ink-secondary">
                        Active
                      </span>
                    )}
                  </div>

                  <p className="mt-1 text-[11.5px] leading-snug text-ink-secondary">
                    {nextUnfinishedMission.subtitle}
                  </p>

                  <button
                    type="button"
                    onClick={() => handleOpenMission(nextUnfinishedMission.id)}
                    aria-label={`${recommendedCtaText}: ${getDisplayTitle(nextUnfinishedMission)}`}
                    className="mt-2.5 inline-flex min-h-[38px] lg:min-h-[34px] w-full items-center justify-center gap-1.5 rounded-[2px] border border-volt-on/15 bg-volt px-3 py-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-[0.06em] text-volt-on transition-colors hover:bg-volt-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink focus-visible:ring-offset-1 focus-visible:ring-offset-card"
                  >
                    <span>{recommendedCtaText}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </section>
              ) : (
                allScoredComplete &&
                sandboxMission && (
                  <section
                    aria-label="Course complete recommendation"
                    className="rounded-[2px] border border-ok/50 border-l-2 border-l-ok bg-ok-surface p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.11em] text-ok">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>All {scoredMissions.length} Challenges Complete</span>
                      </span>
                    </div>

                    <h3 className="mt-1.5 font-display text-[13.5px] font-bold tracking-tight text-ink">
                      Take on the 1M-User Final Lab
                    </h3>

                    <p className="mt-1 text-[11.5px] leading-snug text-ink-secondary">
                      Test your own million-user photo feed in Sandbox, then open{' '}
                      <strong className="font-semibold text-ink">Stress Test</strong> to size
                      traffic and trigger failures.
                    </p>

                    <button
                      type="button"
                      onClick={() => handleOpenMission(sandboxMission.id)}
                      className="mt-2.5 inline-flex min-h-[38px] lg:min-h-[34px] w-full items-center justify-center gap-1.5 rounded-[2px] border border-volt-on/15 bg-volt px-3 py-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-[0.06em] text-volt-on transition-colors hover:bg-volt-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink focus-visible:ring-offset-1 focus-visible:ring-offset-ok-surface"
                    >
                      <span>{recommendedCtaText}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  </section>
                )
              )}

              {/* Compact 4-Stop Path Overview & Quick Jump */}
              {(scoredMissions.length > 0 || sandboxMission) && (
                <div
                  className="mt-2.5 grid grid-cols-2 min-[370px]:grid-cols-4 gap-1.5"
                  role="group"
                  aria-label="Jump to learning stage"
                >
                  {SCORED_SECTIONS.map((section) => {
                    const stageMissions = groupedScoredMissions[section.act];
                    if (stageMissions.length === 0) {
                      return null;
                    }
                    const stageDone = stageMissions.filter((m) => completedSet.has(m.id)).length;
                    const stageComplete = stageDone === stageMissions.length;
                    const isCurrentStage = currentMissionAct === section.act;

                    return (
                      <button
                        key={section.act}
                        type="button"
                        onClick={() => jumpToStage(section.act)}
                        aria-label={`Jump to ${section.label}: ${stageDone} of ${stageMissions.length} completed`}
                        className={`min-h-[42px] lg:min-h-[38px] rounded-[2px] border px-2 py-1 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink ${
                          isCurrentStage
                            ? 'border-volt-ink/60 bg-card text-ink'
                            : 'border-line bg-panel hover:bg-card text-ink-secondary hover:text-ink'
                        }`}
                      >
                        <span className="block font-display text-[10.5px] font-semibold leading-tight truncate">
                          {section.stepNumber}. {section.shortLabel}
                        </span>
                        <span
                          className={`mt-0.5 block font-mono-tech text-[10px] leading-tight tabular-nums ${
                            stageComplete ? 'text-ok font-semibold' : 'text-ink-secondary'
                          }`}
                        >
                          {stageDone}/{stageMissions.length}
                        </span>
                      </button>
                    );
                  })}

                  {sandboxMission && (
                    <button
                      type="button"
                      onClick={jumpToSandbox}
                      aria-label="Jump to optional Million-User Sandbox Lab"
                      className={`min-h-[42px] lg:min-h-[38px] rounded-[2px] border px-2 py-1 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink ${
                        isSandboxActive
                          ? 'border-volt-ink/70 bg-cyan-surface text-ink'
                          : 'border-cyan/45 bg-cyan-surface hover:border-cyan text-ink'
                      }`}
                    >
                      <span className="block font-display text-[10.5px] font-semibold leading-tight text-cyan truncate">
                        1M Lab
                      </span>
                      <span className="mt-0.5 block font-mono-tech text-[10px] leading-tight text-ink-secondary truncate">
                        Optional
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Scored Learning Path Stages (14 Scored Challenges) */}
          <div className="mt-3">
            {SCORED_SECTIONS.map((section) => {
              const actMissions = groupedScoredMissions[section.act];
              if (actMissions.length === 0) {
                return null;
              }
              const isCollapsed = collapsedActs[section.act];
              const actCompleted = actMissions.filter((m) => completedSet.has(m.id)).length;
              const isStageComplete = actCompleted === actMissions.length;
              const panelId = `syllabus-section-${section.act}`;

              return (
                <section
                  key={section.act}
                  ref={(node) => {
                    sectionRefs.current[section.act] = node;
                  }}
                  className="mt-2 pt-2 border-t border-line first:mt-0"
                >
                  <button
                    type="button"
                    onClick={() => toggleSection(section.act)}
                    aria-expanded={!isCollapsed}
                    aria-controls={panelId}
                    className="w-full px-3 sm:px-4 py-2 flex items-start justify-between gap-2 text-left text-ink-secondary hover:text-ink transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-volt-ink"
                  >
                    <span className="flex items-start gap-1.5 min-w-0">
                      <ChevronDown
                        className={`w-3.5 h-3.5 mt-0.5 shrink-0 text-ink-muted transition-transform duration-150 ${
                          isCollapsed ? '-rotate-90' : ''
                        }`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block font-display text-[12.5px] font-semibold tracking-tight text-ink truncate">
                          {section.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-ink-secondary">
                          {section.summary}
                        </span>
                      </span>
                    </span>

                    <span
                      className={`shrink-0 mt-0.5 font-mono-tech text-[11px] tabular-nums ${
                        isStageComplete ? 'text-ok font-semibold' : 'text-ink-secondary'
                      }`}
                    >
                      {actCompleted}/{actMissions.length}
                    </span>
                  </button>

                  <div
                    id={panelId}
                    aria-hidden={isCollapsed}
                    className={`grid transition-[grid-template-rows,opacity] duration-150 ease-out ${
                      isCollapsed
                        ? 'grid-rows-[0fr] opacity-0 invisible'
                        : 'grid-rows-[1fr] opacity-100 visible'
                    }`}
                  >
                    <div className="overflow-hidden">
                      {actMissions.map((mission) => {
                        const isActive = mission.id === currentMissionId;
                        const isCompleted = completedSet.has(mission.id);
                        const isRecommended = mission.id === nextUnfinishedMission?.id;
                        const displayTitle = getDisplayTitle(mission);
                        const topicLabel = getTopicLabel(mission);

                        const statusNotes: string[] = [];
                        if (isCompleted) statusNotes.push('completed');
                        if (isActive) statusNotes.push('current lesson');
                        if (isRecommended) statusNotes.push('recommended next');

                        return (
                          <button
                            key={mission.id}
                            ref={isActive ? activeRowRef : undefined}
                            type="button"
                            tabIndex={isCollapsed ? -1 : undefined}
                            onClick={() => handleOpenMission(mission.id)}
                            aria-current={isActive ? 'page' : undefined}
                            className={`min-h-[44px] lg:min-h-0 lg:h-10 w-full px-3 sm:px-4 py-1.5 lg:py-0 flex items-center gap-2.5 text-left transition-colors cursor-pointer border-l-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-volt-ink ${
                              isActive
                                ? 'border-l-volt-ink bg-card'
                                : isRecommended
                                  ? 'border-l-volt-ink/50 bg-card/45 hover:bg-hover'
                                  : 'border-l-transparent hover:bg-hover'
                            }`}
                          >
                            {isCompleted ? (
                              <CheckCircle2
                                className="w-4 h-4 shrink-0 text-ok"
                                aria-hidden="true"
                              />
                            ) : isActive ? (
                              <span
                                className="w-4 h-4 shrink-0 inline-flex items-center justify-center"
                                aria-hidden="true"
                              >
                                <span className="w-2 h-2 rounded-full bg-volt-ink" />
                              </span>
                            ) : isRecommended ? (
                              <span
                                className="w-4 h-4 shrink-0 inline-flex items-center justify-center"
                                aria-hidden="true"
                              >
                                <span className="w-2.5 h-2.5 rounded-full border-2 border-volt-ink" />
                              </span>
                            ) : (
                              <Circle
                                className="w-4 h-4 shrink-0 text-line-strong"
                                aria-hidden="true"
                              />
                            )}

                            <span
                              className={`font-mono-tech text-[11px] w-6 shrink-0 tabular-nums ${
                                isActive || isRecommended
                                  ? 'text-volt-ink font-bold'
                                  : 'text-ink-muted'
                              }`}
                            >
                              {mission.code}
                            </span>

                            <span
                              className={`text-[13px] truncate min-w-0 ${
                                isActive
                                  ? 'font-semibold text-ink'
                                  : isCompleted
                                    ? 'font-medium text-ink-secondary'
                                    : 'font-medium text-ink-body'
                              }`}
                            >
                              {displayTitle}
                            </span>

                            {statusNotes.length > 0 && (
                              <span className="sr-only"> ({statusNotes.join(', ')})</span>
                            )}

                            {isRecommended ? (
                              <span className="ml-auto shrink-0 rounded-[2px] border border-volt-ink/45 bg-panel px-1.5 py-0.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.06em] text-volt-ink">
                                Next
                              </span>
                            ) : (
                              topicLabel && (
                                <span className="hidden min-[400px]:inline ml-auto shrink-0 font-mono-tech text-[10px] text-ink-muted">
                                  {topicLabel}
                                </span>
                              )
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          {/* Highlighted Final Optional Million-User Sandbox Lab */}
          {sandboxMission && (
            <section
              ref={sandboxSectionRef}
              aria-labelledby="final-sandbox-lab-heading"
              className="mt-3 pt-3 px-3 sm:px-4 border-t border-line-strong"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <FlaskConical className="w-3.5 h-3.5 shrink-0 text-cyan" aria-hidden="true" />
                  <h3
                    id="final-sandbox-lab-heading"
                    className="font-display text-[12.5px] font-semibold tracking-tight text-ink truncate"
                  >
                    Final Lab &middot; Optional
                  </h3>
                </div>
                <span className="shrink-0 font-mono-tech text-[10px] uppercase tracking-[0.06em] text-ink-secondary">
                  Not Scored
                </span>
              </div>

              <div
                className={`rounded-[2px] border border-l-2 bg-cyan-surface p-3 ${
                  isSandboxActive
                    ? 'border-volt-ink/60 border-l-volt-ink'
                    : 'border-cyan/45 border-l-cyan'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.1em] text-cyan">
                    <span aria-hidden="true">{sandboxMission.code}</span>
                    <span>1M Daily Users</span>
                  </span>

                  <span
                    className={`shrink-0 rounded-[2px] border px-1.5 py-0.5 font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.06em] ${
                      isSandboxActive
                        ? 'border-volt-ink/50 bg-panel text-volt-ink'
                        : isSandboxPracticed
                          ? 'border-ok/40 bg-ok-surface text-ok'
                          : 'border-line bg-panel text-ink-secondary'
                    }`}
                  >
                    {isSandboxActive
                      ? 'Active'
                      : isSandboxPracticed
                        ? 'Practiced'
                        : 'Free Practice'}
                  </span>
                </div>

                <h4 className="mt-1.5 font-display text-[14px] font-bold tracking-tight text-ink">
                  {getDisplayTitle(sandboxMission)}
                </h4>

                <p className="mt-1 text-[11.5px] leading-relaxed text-ink-body">
                  Can your photo feed serve a million people a day? Try 20 requests per person,
                  then test a rush at five times the average: 1,158 requests per second.
                </p>

                <div className="mt-2.5 flex items-start gap-2 rounded-[2px] border border-line bg-panel px-2.5 py-2">
                  <Flame className="w-3.5 h-3.5 mt-0.5 shrink-0 text-danger" aria-hidden="true" />
                  <p className="text-[11px] leading-snug text-ink-secondary">
                    Inside Sandbox, open{' '}
                    <strong className="font-semibold text-ink">Stress Test</strong> to convert
                    daily users into req/s, apply peak load, and trigger a server failure.
                  </p>
                </div>

                <button
                  ref={isSandboxActive ? activeRowRef : undefined}
                  type="button"
                  onClick={() => handleOpenMission(sandboxMission.id)}
                  aria-current={isSandboxActive ? 'page' : undefined}
                  className={`mt-2.5 inline-flex min-h-[38px] lg:min-h-[34px] w-full items-center justify-center gap-1.5 rounded-[2px] border px-3 py-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-[0.06em] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink focus-visible:ring-offset-1 focus-visible:ring-offset-cyan-surface ${
                    isSandboxActive
                      ? 'border-volt-ink/60 bg-panel text-ink hover:bg-hover'
                      : 'border-cyan/60 bg-panel text-ink hover:border-cyan hover:bg-hover'
                  }`}
                >
                  <span>
                    {isSandboxActive ? 'Continue in Sandbox Lab' : 'Open 1M-User Sandbox Lab'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 text-cyan" aria-hidden="true" />
                </button>
              </div>
            </section>
          )}
        </nav>

        {onResetAllAppState && (
          <footer className="shrink-0 border-t border-line bg-panel pr-3 sm:pr-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pl-[calc(0.75rem+env(safe-area-inset-left,0px))] sm:pl-[calc(1rem+env(safe-area-inset-left,0px))]">
            {confirmingReset ? (
              <div
                role="alert"
                className="rounded-[2px] border border-danger/50 bg-danger-surface p-2.5"
              >
                <p className="text-[11.5px] font-medium leading-snug text-ink">
                  Reset all lessons, saved builds, and settings?
                </p>
                <p className="mt-0.5 text-[10.5px] leading-snug text-ink-secondary">
                  This clears all progress and returns to Lesson 1.
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    ref={cancelResetButtonRef}
                    type="button"
                    onClick={handleCancelReset}
                    className="inline-flex min-h-[36px] lg:min-h-[32px] flex-1 items-center justify-center rounded-[2px] border border-line-strong bg-panel px-2.5 py-1 font-mono-tech text-[11px] font-semibold uppercase tracking-[0.05em] text-ink transition-colors hover:bg-card cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmReset}
                    className="inline-flex min-h-[36px] lg:min-h-[32px] flex-1 items-center justify-center gap-1.5 rounded-[2px] border border-danger bg-danger px-2.5 py-1 font-mono-tech text-[11px] font-bold uppercase tracking-[0.05em] text-panel transition-opacity hover:opacity-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Reset All</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                ref={resetButtonRef}
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="inline-flex min-h-[40px] lg:min-h-[36px] w-full items-center justify-center gap-2 rounded-[2px] border border-line-strong bg-card px-3 py-1.5 font-mono-tech text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-secondary transition-colors hover:border-danger/60 hover:bg-danger-surface hover:text-danger cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Reset App State</span>
              </button>
            )}
          </footer>
        )}
      </aside>
    </div>
  );
};

export const SyllabusDrawer = CampaignModal;

export default CampaignModal;
