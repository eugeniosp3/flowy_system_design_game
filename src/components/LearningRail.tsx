import { useEffect, useRef } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, PanelLeftClose, X } from 'lucide-react';
import type { MissionGuidedStep } from '../data/componentGuides';
import { getLessonGuide } from '../data/lessonGuides';
import type { LessonGuideBullet, MissionDefinition, NodeKind, SimulationState } from '../types/game';
import { PredictionCheck } from './PredictionCheck';

export interface LearningRailProps {
  inSolution: boolean;
  steps: MissionGuidedStep[];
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

function rich(text: string) {
  return text.split('**').map((part, index) => index % 2
    ? <strong key={index} className="font-semibold text-ink">{part}</strong>
    : part);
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
  const { mission, state, steps, inSolution, isOverlayMode, collapsed, onToggleCollapse } = props;
  const guide = getLessonGuide(mission.id);
  const lab = mission.act === 'sandbox';
  const minutes = mission.act === 'staff-boss' || lab ? 15 : mission.order <= 3 ? 5 : 10;
  const active = steps.findIndex(step => !step.passed);
  const step = steps[active];
  const cta = step?.cta;
  const terms = inSolution ? guide.calledOutTerms : guide.guideTerms;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!collapsed) heading.current?.focus({ preventScroll: true });
  }, [collapsed, inSolution]);

  function startStep() {
    if (cta?.action === 'place' && cta.kind) props.onPickNodeKind?.(cta.kind);
    if (cta?.action === 'wire') props.onSelectToolMode?.('connect');
    if (cta?.action === 'delete') props.onSelectToolMode?.('delete');
    if (cta?.action === 'ghost') props.onToggleGhostBlueprint();
    if (cta?.action === 'chaos') props.onTriggerQuickChaos?.();
    if (isOverlayMode) onToggleCollapse();
  }

  if (collapsed) return null;
  return (
    <aside aria-label={inSolution ? 'Worked solution' : 'Lesson'} className="lesson absolute inset-0 z-50 flex min-h-0 flex-col border-r border-line bg-panel text-[15px] leading-relaxed text-ink-body lg:static lg:w-[clamp(350px,29vw,440px)] lg:shrink-0">
      <div className="flex items-center justify-between gap-2 px-5 pt-3 text-sm font-medium text-ink-secondary">
        <button className="hover:text-volt-ink" onClick={props.onOpenCampaignModal}>
          {inSolution ? `Solution · ${mission.title}` : `${lab ? 'Final lab' : `Lesson ${props.lessonNumber} of ${props.totalLessons}`} · ~${minutes} min`}
          {!inSolution && props.completedMissionIds.includes(mission.id) && !lab && ' · Done'}
        </button>
        <button className="grid size-9 place-items-center rounded-lg hover:bg-hover" aria-label={isOverlayMode ? 'View city' : 'Hide lesson'} onClick={onToggleCollapse}>
          {isOverlayMode ? <X size={19} /> : <PanelLeftClose size={18} />}
        </button>
      </div>
      <div key={String(inSolution)} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 [overflow-wrap:anywhere]">
        <h1 ref={heading} tabIndex={-1} className="mb-2 font-display text-[25px] font-bold leading-tight tracking-tight text-ink outline-none">
          {inSolution ? guide.solutionHeadline : mission.title}
        </h1>
        <p>{rich(inSolution ? guide.solutionIntro : guide.guideIntro)}</p>
        {inSolution ? <>
          <div className="my-4 rounded-xl bg-cyan-surface p-3 text-sm">
            <strong className="block text-cyan">Explore the working example</strong>
            Change a wire or remove a building. Your own build stays untouched. Example changes disappear when you leave.
            {isOverlayMode && <button className="lesson-action mt-3" onClick={onToggleCollapse}>Explore the city <ArrowRight size={16} /></button>}
          </div>
          <h2 className="text-lg font-semibold text-ink">Why it works</h2>
          <Points points={guide.solutionPoints} />
          {guide.solutionParagraphs.map(text => <p key={text}>{rich(text)}</p>)}
          <button className="lesson-action mb-4" onClick={props.onToggleSolution}>Try it yourself <ArrowRight size={16} /></button>
        </> : <>
          <div className="my-4 rounded-xl border border-line bg-card p-4">
            {lab ? <>
              <h2 className="font-semibold text-ink">Can you serve a million daily users?</h2>
              <p className="my-2">Estimate peak traffic, apply it to your city, then take a server offline.</p>
              <button className="lesson-action" onClick={props.onOpenScaleLab}>Open scale lab</button>
            </> : state.missionComplete ? <>
              <h2 className="font-semibold text-ok">Lesson complete</h2>
              <p className="my-2">{rich(guide.whatsNextTeaser)}</p>
              <button className="lesson-action" onClick={props.onNextMission}>Next: {props.nextMissionTitle} <ArrowRight size={16}/></button>
            </> : <>
              <div className="mb-2 flex gap-1" aria-hidden="true">{steps.map(item => <span key={item.id} className={`h-1 flex-1 rounded-full ${item.passed ? 'bg-ok' : item === step ? 'bg-volt-ink' : 'bg-line-strong'}`} />)}</div>
              <div aria-live="polite">
                <span className="text-sm font-semibold text-volt-ink">{step ? `Step ${active + 1} of ${steps.length}` : 'Checking your city'}</span>
                <h2 className="mb-1 text-lg font-semibold leading-snug text-ink">{step?.title ?? `Meet all goals for ${mission.sustainSeconds} seconds`}</h2>
              </div>
              {step && <p>{rich(step.instruction)}</p>}
              {!state.running ? <button className="lesson-action mt-3" onClick={props.onToggleRunning}>Resume traffic</button> :
                (cta || isOverlayMode) && <button className="lesson-action mt-3" onClick={startStep}>{cta?.label.replace(/^\+ /, 'Place ') ?? 'View city'} <ArrowRight size={16}/></button>}
            </>}
          </div>
          <h2 className="mb-1 font-semibold text-ink">Your challenge</h2>
          <p className="mb-4">{rich(guide.challengeSummary)}</p>
          <details><summary>How it works</summary>
            <h2 className="font-semibold text-ink">{guide.guideHeadline}</h2>
            <Points points={guide.guidePoints} />
            {guide.guideParagraphs.map(text => <p key={text}>{rich(text)}</p>)}
          </details>
          <details><summary>All steps &amp; hints</summary>
            <ol className="list-decimal space-y-2 pl-5">{steps.map(item => <li key={item.id}>{item.title} {item.passed && <Check className="inline text-ok" size={16}/>}</li>)}</ol>
            {mission.hints.map(hint => <p className="mt-3" key={hint}>{rich(hint)}</p>)}
            <button className="my-3 font-semibold text-volt-ink" onClick={() => { props.onToggleGhostBlueprint(); if (isOverlayMode) onToggleCollapse(); }}>{props.showGhostBlueprint ? 'Hide' : 'Show'} building outlines</button>
          </details>
        </>}
        {mission.objectives.length > 0 && <details><summary>Live goals · ${mission.budgetPerHour}/hr budget</summary>
          {mission.objectives.map(goal => {
            const result = goal.evaluate(state);
            return <div key={goal.id} className="mb-3">
              <strong className={result.passed ? 'text-ok' : 'text-ink'}>{result.passed ? '✓ ' : ''}{goal.label}</strong>
              <p>{result.currentText} · Goal: {result.targetText}</p>
              {!result.passed && <p className="text-sm text-ink-secondary">{goal.detail}</p>}
            </div>;
          })}
        </details>}
        <details><summary>Key terms</summary>
          {terms.map(entry => <p className="mb-3" key={entry.term}><strong className="block text-ink">{entry.term}</strong>{rich(entry.plainMeaning)}</p>)}
        </details>
        {!lab && <details><summary>Quick quiz</summary><PredictionCheck missionId={mission.id} /></details>}
        <button className="block py-3 font-semibold text-volt-ink" onClick={props.onOpenDebrief}>System report &amp; interview practice →</button>
        <button className="py-2 text-sm text-ink-secondary hover:text-ink" onClick={props.onResetMission}>{inSolution ? 'Reset example' : 'Restart this build'}</button>
      </div>
      <nav aria-label="Lesson navigation" className="flex items-center justify-between gap-2 border-t border-line px-4 py-2 text-sm font-semibold">
        <button className="flex min-h-10 items-center disabled:opacity-40" disabled={!props.hasPrevMission} onClick={props.onPrevMission}><ChevronLeft size={16}/> Previous</button>
        {isOverlayMode && <button className="text-volt-ink" onClick={onToggleCollapse}>View city</button>}
        <button className="flex min-h-10 items-center" onClick={props.hasNextMission ? props.onNextMission : props.onOpenCampaignModal}>{props.hasNextMission ? 'Next lesson' : 'All lessons'} <ChevronRight size={16}/></button>
      </nav>
    </aside>
  );
}
