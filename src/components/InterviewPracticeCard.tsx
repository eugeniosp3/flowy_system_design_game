import { useEffect, useId, useRef, useState } from 'react';
import { Compass, Eye, EyeOff, RotateCcw } from 'lucide-react';
import {
  TOTAL_PRACTICE_CHALLENGES,
  type InterviewPracticeDrill,
} from '../data/interviewPractice';

export interface InterviewPracticeCardProps {
  drill: InterviewPracticeDrill;
  totalSteps?: number;
  defaultRevealed?: boolean;
  onNoteChange?: (note: string) => void;
}

function formatStepBadge(stepNumber: number | undefined, totalSteps: number): string {
  if (typeof stepNumber !== 'number' || !Number.isFinite(stepNumber) || stepNumber <= 0) {
    return 'LAB';
  }
  const padded = String(stepNumber).padStart(2, '0');
  const paddedTotal = String(totalSteps).padStart(2, '0');
  return `${padded}/${paddedTotal}`;
}

export function InterviewPracticeCard({
  drill,
  totalSteps = TOTAL_PRACTICE_CHALLENGES,
  defaultRevealed = false,
  onNoteChange,
}: InterviewPracticeCardProps) {
  const [revealed, setRevealed] = useState<boolean>(defaultRevealed);
  const [note, setNote] = useState<string>('');
  const onNoteChangeRef = useRef(onNoteChange);
  onNoteChangeRef.current = onNoteChange;

  const headingId = useId();
  const noteId = useId();
  const answerId = useId();

  useEffect(() => {
    setRevealed(defaultRevealed);
    setNote('');
    onNoteChangeRef.current?.('');
  }, [drill.missionId, defaultRevealed]);

  const handleNoteChange = (nextValue: string) => {
    setNote(nextValue);
    onNoteChangeRef.current?.(nextValue);
  };

  const handleClearNote = () => {
    setNote('');
    onNoteChangeRef.current?.('');
  };

  const hasNote = note.trim().length > 0;
  const stepBadge = formatStepBadge(drill.stepNumber, totalSteps);

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-[2px] border border-line border-l-[2px] border-l-volt-ink bg-card p-3.5 sm:p-5"
    >
      {/* Compact Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-line">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border border-line bg-panel text-volt-ink">
            <Compass className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3
              id={headingId}
              className="font-display text-base font-bold uppercase tracking-[-0.01em] text-ink leading-none"
            >
              Think-Before-Reveal Drill
            </h3>
            <p className="mt-1 font-mono-tech text-[10px] uppercase tracking-[0.12em] text-ink-muted">
              Defend one design decision &amp; trade-off first
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <span className="rounded-[2px] border border-line bg-panel px-2 py-0.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.1em] text-cyan">
            {drill.focusLabel}
          </span>
          <span className="rounded-[2px] border border-line bg-void px-2 py-0.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.1em] text-volt-ink tabular-nums">
            {stepBadge}
          </span>
        </div>
      </div>

      {/* Product Action + Prompt */}
      <div className="mt-3 space-y-3">
        <div className="rounded-[2px] border border-line bg-panel px-3 py-2">
          <div className="font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-muted">
            Product Action
          </div>
          <p className="mt-0.5 text-[11.5px] sm:text-xs leading-snug text-ink-secondary break-words">
            {drill.productAction}
          </p>
        </div>

        <p className="text-xs sm:text-[13px] font-semibold leading-relaxed text-ink break-words">
          {drill.prompt}
        </p>

        {/* Optional Think-First Scratchpad (No Gate) */}
        <div>
          <label
            htmlFor={noteId}
            className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.1em] text-ink-muted"
          >
            <span>Your quick stance (optional)</span>
            <span className={hasNote ? 'text-ok' : 'text-ink-muted'}>
              {hasNote ? 'Ready to compare' : 'Pause 30s, then reveal'}
            </span>
          </label>
          <textarea
            id={noteId}
            rows={2}
            value={note}
            onChange={(event) => handleNoteChange(event.target.value)}
            placeholder={drill.thinkingPrompt}
            className="mt-1.5 block w-full resize-y rounded-[2px] border border-line bg-panel px-3 py-2 text-xs leading-relaxed text-ink placeholder:text-ink-muted transition-colors focus:border-volt-ink focus:outline-none"
          />
        </div>

        {/* Reveal / Hide Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setRevealed((prev) => !prev)}
            aria-expanded={revealed}
            aria-controls={answerId}
            className={`inline-flex min-h-[40px] sm:min-h-[34px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-[2px] border px-3.5 py-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-[0.06em] transition-colors duration-150 cursor-pointer active:scale-[0.99] ${
              revealed
                ? 'border-line-strong bg-panel text-ink hover:border-volt-ink hover:text-volt-ink'
                : 'border-volt bg-volt text-volt-on hover:border-volt-hover hover:bg-volt-hover'
            }`}
          >
            {revealed ? (
              <>
                <EyeOff className="h-3.5 w-3.5 shrink-0" />
                <span>Hide Worked Answer</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5 shrink-0" />
                <span>Reveal Worked Answer</span>
              </>
            )}
          </button>

          {note.length > 0 && (
            <button
              type="button"
              onClick={handleClearNote}
              className="inline-flex min-h-[36px] sm:min-h-[34px] items-center justify-center gap-1 rounded-[2px] border border-line bg-panel px-2.5 py-1 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-secondary transition-colors hover:border-line-strong hover:text-ink cursor-pointer"
            >
              <RotateCcw className="h-3 w-3 shrink-0" />
              <span>Clear Note</span>
            </button>
          )}
        </div>

        {/* Worked Answer + Concrete Spec + Explicit Trade-Off (Hidden Until Revealed) */}
        {revealed && (
          <div
            id={answerId}
            className="rounded-[2px] border border-line border-l-[2px] border-l-ok bg-panel p-3 sm:p-3.5 space-y-2.5"
          >
            <div className="rounded-[2px] border border-line bg-void px-2.5 py-2 overflow-x-auto">
              <code className="block font-mono-tech text-[10.5px] sm:text-[11px] leading-snug text-cyan break-words">
                {drill.concreteSpec}
              </code>
            </div>

            <div>
              <div className="font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.12em] text-ok">
                Worked Answer
              </div>
              <p className="mt-1 text-xs leading-relaxed text-ink-body break-words">
                {drill.workedAnswer}
              </p>
            </div>

            <div className="border-t border-line pt-2">
              <div className="font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.12em] text-warn">
                Key Trade-Off
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary break-words">
                {drill.tradeoff}
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default InterviewPracticeCard;
