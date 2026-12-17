import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileDown,
  MessageSquare,
  PanelLeftClose,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { MissionGuidedStep } from '../data/componentGuides';
import { getLessonGuide } from '../data/lessonGuides';
import { getLessonPlaybook, getLessonPlaybookPdfUrl } from '../data/lessonPlaybooks';
import {
  clearLessonChatCookie,
  loadLessonChatCookie,
  loadRailWidthCookie,
  loadTutorChatOpenCookie,
  saveLessonChatCookie,
  saveRailWidthCookie,
  saveTutorChatOpenCookie,
  type TutorChatMessage,
} from '../engine/openRouterChat';
import type { LessonGuideBullet, MissionDefinition, NodeKind, SimulationState } from '../types/game';
import { PredictionCheck } from './PredictionCheck';
import { LessonTerms, rich } from './LessonTerms';
import { LessonTutorChat } from './LessonTutorChat';

export const MIN_RAIL_WIDTH = 300;
export const MAX_RAIL_WIDTH_CAP = 820;

export function clampRailWidth(widthPx: number, viewportWidth: number): number {
  const safeViewport = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1280;
  const maxWidth = Math.max(
    MIN_RAIL_WIDTH + 120,
    Math.min(MAX_RAIL_WIDTH_CAP, Math.round(safeViewport * 0.65)),
  );
  const safeWidth = Number.isFinite(widthPx) ? Math.round(widthPx) : 390;
  return Math.max(MIN_RAIL_WIDTH, Math.min(maxWidth, safeWidth));
}

function makeFreshSessionId(missionId: string): string {
  return `strata-${missionId}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface LearningRailProps {
  inSolution: boolean;
  steps?: MissionGuidedStep[];
  onToggleSolution: () => void;
  onToggleRunning: () => void;
  mission: MissionDefinition;
  state: SimulationState;
  lessonNumber: number;
  totalLessons: number;
  onOpenScaleLab: () => void;
  nextMissionTitle?: string;
  completedMissionIds: string[];
  showGhostBlueprint: boolean;
  collapsed: boolean;
  isOverlayMode?: boolean;
  onToggleCollapse: () => void;
  onToggleGhostBlueprint: () => void;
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

function Points({ points }: { points: LessonGuideBullet[] }) {
  return points.map(({ lead, details }) => (
    <section key={lead} className="my-4">
      <h3 className="font-semibold text-ink">{rich(lead)}</h3>
      <ul className="mt-1 list-disc space-y-1.5 pl-5 marker:text-volt-ink">
        {details?.map(detail => <li key={detail}>{rich(detail)}</li>)}
      </ul>
    </section>
  ));
}

export function LearningRail(props: LearningRailProps) {
  const { mission, state, inSolution, isOverlayMode, collapsed, onToggleCollapse } = props;
  const guide = getLessonGuide(mission.id);
  const playbook = getLessonPlaybook(mission.id);
  const playbookPdfUrl = getLessonPlaybookPdfUrl(mission.id);
  const lab = mission.act === 'sandbox';
  const minutes = mission.act === 'staff-boss' || lab ? 15 : mission.order <= 3 ? 5 : 10;
  const terms = inSolution ? guide.calledOutTerms : guide.guideTerms;
  const objectiveResults = mission.objectives.map(goal => ({
    goal,
    result: goal.evaluate(state),
  }));
  const passedObjectives = objectiveResults.filter(item => item.result.passed).length;
  const hasBudgetLimit = !lab && mission.budgetPerHour > 0 && mission.budgetPerHour < 9000;
  const [chatOpen, setChatOpen] = useState<boolean>(() => loadTutorChatOpenCookie());
  const [chatMessages, setChatMessages] = useState<TutorChatMessage[]>(
    () => loadLessonChatCookie(mission.id)?.messages ?? [],
  );
  const [chatSessionId, setChatSessionId] = useState<string>(
    () => loadLessonChatCookie(mission.id)?.sessionId ?? makeFreshSessionId(mission.id),
  );
  const [railWidth, setRailWidth] = useState<number | null>(() => loadRailWidthCookie());
  const [resizingRail, setResizingRail] = useState(false);
  const asideRef = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const latestChatRef = useRef({
    missionId: mission.id,
    sessionId: chatSessionId,
    messages: chatMessages,
  });
  latestChatRef.current = {
    missionId: mission.id,
    sessionId: chatSessionId,
    messages: chatMessages,
  };

  // Restore per-lesson chat history from cookies when switching missions
  const prevMissionIdRef = useRef(mission.id);
  useEffect(() => {
    if (prevMissionIdRef.current === mission.id) return;
    prevMissionIdRef.current = mission.id;
    const restored = loadLessonChatCookie(mission.id);
    if (restored) {
      setChatMessages(restored.messages);
      setChatSessionId(restored.sessionId);
    } else {
      setChatMessages([]);
      setChatSessionId(makeFreshSessionId(mission.id));
    }
  }, [mission.id]);

  // Persist chat-open toggle in cookies so refreshing mid-chat lands right back in chat
  useEffect(() => {
    saveTutorChatOpenCookie(chatOpen);
  }, [chatOpen]);

  // Persist lesson chat messages into chunked cookies (debounced during streaming + immediate on clear/unload)
  useEffect(() => {
    if (chatMessages.length === 0) {
      clearLessonChatCookie(mission.id);
      return;
    }
    const timer = window.setTimeout(() => {
      saveLessonChatCookie(mission.id, chatSessionId, chatMessages);
    }, 180);
    return () => {
      window.clearTimeout(timer);
    };
  }, [mission.id, chatSessionId, chatMessages]);

  useEffect(() => {
    const flushNow = () => {
      const cur = latestChatRef.current;
      if (cur.messages.length > 0) {
        saveLessonChatCookie(cur.missionId, cur.sessionId, cur.messages);
      }
    };
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      flushNow();
    };
  }, []);

  // Re-clamp persisted desktop rail width if the viewport shrinks
  useEffect(() => {
    if (typeof window === 'undefined' || railWidth === null) return;
    const handleResize = () => {
      setRailWidth((prev) => (prev === null ? null : clampRailWidth(prev, window.innerWidth)));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [railWidth]);

  const handleResizePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    const asideEl = asideRef.current;
    if (!asideEl) return;

    const startX = event.clientX;
    const startWidth = asideEl.getBoundingClientRect().width;
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    setResizingRail(true);

    let lastWidth = startWidth;
    const onMove = (moveEvent: PointerEvent) => {
      const nextWidth = clampRailWidth(
        startWidth + (moveEvent.clientX - startX),
        window.innerWidth,
      );
      lastWidth = nextWidth;
      setRailWidth(nextWidth);
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      setResizingRail(false);
    };
    const onUp = () => {
      cleanup();
      saveRailWidthCookie(lastWidth);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }, []);

  const handleResizeKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home') {
      return;
    }
    event.preventDefault();
    if (event.key === 'Home') {
      setRailWidth(null);
      saveRailWidthCookie(null);
      return;
    }
    const current = asideRef.current?.getBoundingClientRect().width ?? 390;
    const delta = event.key === 'ArrowRight' ? 28 : -28;
    const next = clampRailWidth(current + delta, window.innerWidth);
    setRailWidth(next);
    saveRailWidthCookie(next);
  }, []);

  useEffect(() => {
    if (!collapsed && !chatOpen) heading.current?.focus({ preventScroll: true });
  }, [collapsed, inSolution, chatOpen]);

  if (collapsed) return null;
  const effectiveDesktopWidth =
    !isOverlayMode && railWidth !== null
      ? clampRailWidth(railWidth, typeof window !== 'undefined' ? window.innerWidth : 1280)
      : undefined;

  return (
    <aside
      ref={asideRef}
      aria-label={chatOpen ? 'Lesson AI chat' : inSolution ? 'Worked solution' : 'Lesson'}
      style={effectiveDesktopWidth !== undefined ? { width: `${effectiveDesktopWidth}px` } : undefined}
      className="lesson absolute inset-0 z-50 flex min-h-0 flex-col border-r border-line bg-panel text-[15px] leading-relaxed text-ink-body lg:relative lg:inset-auto lg:z-20 lg:w-[clamp(350px,29vw,440px)] lg:shrink-0"
    >
      <div className="flex items-center justify-between gap-2 px-5 pt-3 text-sm font-medium text-ink-secondary">
        <button className="hover:text-volt-ink cursor-pointer" onClick={props.onOpenCampaignModal}>
          {inSolution ? `Solution · ${mission.title}` : `${lab ? 'Final lab' : `Lesson ${props.lessonNumber} of ${props.totalLessons}`} · ~${minutes} min`}
          {!inSolution && props.completedMissionIds.includes(mission.id) && !lab && ' · Done'}
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={`grid size-9 place-items-center rounded-lg transition-colors cursor-pointer ${
              chatOpen
                ? 'bg-volt text-volt-on hover:bg-volt-hover'
                : 'text-ink-secondary hover:bg-hover hover:text-volt-ink'
            }`}
            aria-label={chatOpen ? 'Back to lesson guide' : 'Ask AI tutor about this lesson'}
            aria-pressed={chatOpen}
            title={chatOpen ? 'Back to lesson guide' : 'Ask AI tutor about this lesson'}
            onClick={() => setChatOpen((open) => !open)}
          >
            {chatOpen ? <BookOpen size={18} /> : <MessageSquare size={18} />}
          </button>
          <button className="grid size-9 place-items-center rounded-lg hover:bg-hover cursor-pointer" aria-label={isOverlayMode ? 'View diagram' : 'Hide lesson'} onClick={onToggleCollapse}>
            {isOverlayMode ? <X size={19} /> : <PanelLeftClose size={18} />}
          </button>
        </div>
      </div>
      {chatOpen ? (
        <LessonTutorChat
          mission={mission}
          state={state}
          inSolution={inSolution}
          messages={chatMessages}
          sessionId={chatSessionId}
          onMessagesChange={setChatMessages}
        />
      ) : (
      <LessonTerms key={`${mission.id}-${inSolution}`}>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 [overflow-wrap:anywhere]">
        <h1 ref={heading} tabIndex={-1} className="mb-2 font-display text-[25px] font-bold leading-tight tracking-tight text-ink outline-none">
          {inSolution ? guide.solutionHeadline : mission.title}
        </h1>
        <p>{rich(inSolution ? guide.solutionIntro : guide.guideIntro)}</p>
        <div className="mt-3 mb-1 flex flex-wrap items-center gap-2">
          <a
            href={playbookPdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 font-mono-tech text-xs font-semibold text-ink transition hover:border-volt-ink hover:text-volt-ink"
          >
            <ExternalLink size={13} className="shrink-0 text-cyan" aria-hidden="true" />
            <span>Read 3-page study PDF</span>
          </a>
          <a
            href={playbookPdfUrl}
            download={playbook.pdfFilename}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1.5 font-mono-tech text-xs font-semibold text-ink-secondary transition hover:border-volt-ink hover:text-volt-ink"
            aria-label={`Download ${playbook.title} 3-page study playbook PDF`}
          >
            <FileDown size={13} className="shrink-0 text-cyan" aria-hidden="true" />
            <span>Download</span>
          </a>
        </div>
        {inSolution ? <>
          <div className="my-4 rounded-xl bg-cyan-surface p-3 text-sm">
            <strong className="block text-cyan">Explore the working example</strong>
            Change a wire or remove a component. Your own build stays untouched. Example changes disappear when you leave.
            {isOverlayMode && <button className="lesson-action mt-3" onClick={onToggleCollapse}>Explore the diagram <ArrowRight size={16} /></button>}
          </div>
          <h2 className="text-lg font-semibold text-ink">Why it works</h2>
          <Points points={guide.solutionPoints} />
          {guide.solutionParagraphs.map(text => <p key={text}>{rich(text)}</p>)}
          <button className="lesson-action mb-4" onClick={props.onToggleSolution}>Try it yourself <ArrowRight size={16} /></button>
        </> : <>
          {state.missionComplete && !lab && (
            <div className="my-4 rounded-xl border border-ok/50 bg-ok-surface p-4">
              <h2 className="font-semibold text-ok">Lab complete</h2>
              <p className="my-2">{rich(guide.whatsNextTeaser)}</p>
              {props.hasNextMission && (
                <button className="lesson-action" onClick={props.onNextMission}>
                  Next: {props.nextMissionTitle} <ArrowRight size={16} />
                </button>
              )}
            </div>
          )}

          {!state.running && (
            <div className="my-4 rounded-xl border border-warn/50 bg-warn-surface p-3.5 text-sm">
              <strong className="block text-ink">Traffic is paused</strong>
              <p className="mt-1 text-ink-secondary">Resume the simulation to observe live traffic and check your architecture.</p>
              <button className="lesson-action mt-2.5" onClick={props.onToggleRunning}>Resume traffic</button>
            </div>
          )}

          {lab && (
            <div className="my-4 rounded-xl border border-cyan/40 bg-cyan-surface p-4">
              <h2 className="font-semibold text-ink">1M-User Scale Lab</h2>
              <p className="my-2 text-sm">Estimate peak traffic, apply it to your board, and run live stress tests.</p>
              <button className="lesson-action" onClick={props.onOpenScaleLab}>Open scale lab</button>
            </div>
          )}

          <section className="my-4" aria-label="Lab objective">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h2 className="font-semibold text-ink">Objective</h2>
              {hasBudgetLimit && (
                <span className="rounded border border-line bg-card px-2 py-0.5 font-mono-tech text-xs font-semibold tabular-nums text-ink-secondary">
                  ${mission.budgetPerHour}/hr budget
                </span>
              )}
            </div>
            <p>{rich(guide.challengeSummary)}</p>
          </section>

          <section aria-label="Lab procedure" className="my-4 rounded-xl border border-line bg-card p-4">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
              <ClipboardList size={17} className="shrink-0 text-volt-ink" aria-hidden="true" />
              <span>Lab procedure</span>
            </h2>
            <ol className="mt-3 space-y-2.5 text-[14.5px]">
              {guide.labProcedure.map((stepText, idx) => (
                <li key={stepText} className="flex items-start gap-2.5">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line-strong bg-panel font-mono-tech text-[11px] font-bold text-volt-ink tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="min-w-0">{rich(stepText)}</span>
                </li>
              ))}
            </ol>
            {isOverlayMode && (
              <button className="lesson-action mt-3.5" onClick={onToggleCollapse}>
                Open diagram <ArrowRight size={16} />
              </button>
            )}
          </section>

          {guide.configConsiderations.length > 0 && (
            <section aria-label="Config settings to think about" className="my-4 rounded-xl border border-line bg-panel p-4">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                <SlidersHorizontal size={16} className="shrink-0 text-cyan" aria-hidden="true" />
                <span>Config settings to think about</span>
              </h2>
              <p className="mt-1 text-xs text-ink-secondary">
                Click any component on the grid to inspect and test these settings live.
              </p>
              <ul className="mt-3 space-y-3 text-[14px]">
                {guide.configConsiderations.map(item => (
                  <li key={item.setting} className="border-l-2 border-cyan/50 pl-3">
                    <strong className="block font-semibold text-ink">{item.setting}</strong>
                    <span className="mt-0.5 block text-ink-body">{rich(item.consideration)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <details><summary>How it works</summary>
            <h2 className="font-semibold text-ink">{guide.guideHeadline}</h2>
            <Points points={guide.guidePoints} />
            {guide.guideParagraphs.map(text => <p key={text}>{rich(text)}</p>)}
          </details>
          <details><summary>Hints &amp; outline</summary>
            {mission.hints.map(hint => <p className="mt-3 first:mt-1" key={hint}>{rich(hint)}</p>)}
            <button className="my-3 font-semibold text-volt-ink" onClick={() => { props.onToggleGhostBlueprint(); if (isOverlayMode) onToggleCollapse(); }}>{props.showGhostBlueprint ? 'Hide' : 'Show'} solution outline</button>
          </details>
        </>}
        {objectiveResults.length > 0 && <details><summary>Live checks · {passedObjectives}/{objectiveResults.length} passing{hasBudgetLimit ? ` · $${mission.budgetPerHour}/hr` : ''}</summary>
          {objectiveResults.map(({ goal, result }) => (
            <div key={goal.id} className="mb-3">
              <strong className={result.passed ? 'text-ok' : 'text-ink'}>{result.passed ? '✓ ' : ''}{goal.label}</strong>
              <p>{result.currentText} · Goal: {result.targetText}</p>
              {!result.passed && <p className="text-sm text-ink-secondary">{rich(goal.detail)}</p>}
            </div>
          ))}
        </details>}
        <details><summary>Key terms</summary>
          {terms.map(entry => <p className="mb-3" key={entry.term}><strong className="block text-ink">{rich(entry.term)}</strong>{rich(entry.plainMeaning)}</p>)}
        </details>
        {!lab && <details><summary>Quick quiz</summary><PredictionCheck missionId={mission.id} /></details>}
        <button className="block py-3 font-semibold text-volt-ink" onClick={props.onOpenDebrief}>System report &amp; interview practice →</button>
        <button className="py-2 text-sm text-ink-secondary hover:text-ink" onClick={props.onResetMission}>{inSolution ? 'Reset example' : 'Restart this build'}</button>
      </div>
      </LessonTerms>
      )}
      <nav aria-label="Lesson navigation" className="flex items-center justify-between gap-2 border-t border-line px-4 py-2 text-sm font-semibold">
        <button className="flex min-h-10 items-center disabled:opacity-40" disabled={!props.hasPrevMission} onClick={props.onPrevMission}><ChevronLeft size={16}/> Previous</button>
        {isOverlayMode && <button className="text-volt-ink" onClick={onToggleCollapse}>View diagram</button>}
        <button className="flex min-h-10 items-center" onClick={props.hasNextMission ? props.onNextMission : props.onOpenCampaignModal}>{props.hasNextMission ? 'Next lesson' : 'All lessons'} <ChevronRight size={16}/></button>
      </nav>

      {/* Desktop Drag-to-Resize Handle on Right Border */}
      {!isOverlayMode && (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label="Resize lesson panel"
          aria-valuemin={MIN_RAIL_WIDTH}
          aria-valuemax={MAX_RAIL_WIDTH_CAP}
          aria-valuenow={effectiveDesktopWidth ?? 390}
          title="Drag to resize · Double-click to reset width"
          onPointerDown={handleResizePointerDown}
          onKeyDown={handleResizeKeyDown}
          onDoubleClick={() => {
            setRailWidth(null);
            saveRailWidthCookie(null);
          }}
          className={`group hidden lg:flex absolute top-0 -right-1.5 bottom-0 z-40 w-3 cursor-col-resize items-center justify-center touch-none focus-visible:outline-none ${
            resizingRail ? 'bg-volt/15' : ''
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-[3px] rounded-full transition-all ${
              resizingRail
                ? 'h-20 bg-volt-ink'
                : 'h-10 bg-line-strong/65 group-hover:h-16 group-hover:bg-volt-ink group-focus-visible:h-16 group-focus-visible:bg-volt-ink'
            }`}
          />
        </div>
      )}
    </aside>
  );
}
