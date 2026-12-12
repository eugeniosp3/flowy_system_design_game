import { useId, useReducer, useRef, type KeyboardEvent } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import {
  getMissionPrediction,
  isCorrectPredictionOption,
} from '../data/predictions';

export interface PredictionCheckProps {
  missionId: string;
}

export interface PredictionCheckState {
  selectedByMission: Record<string, string | null>;
  collapsedByMission: Record<string, boolean>;
}

export type PredictionCheckAction =
  | { type: 'select'; missionId: string; optionId: string }
  | { type: 'retry'; missionId: string }
  | { type: 'toggle_collapse'; missionId: string };

export const INITIAL_PREDICTION_CHECK_STATE: PredictionCheckState = {
  selectedByMission: {},
  collapsedByMission: {},
};

const OPTION_LETTERS = ['A', 'B', 'C'] as const;

const FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-volt-ink';

export function predictionCheckReducer(
  state: PredictionCheckState,
  action: PredictionCheckAction,
): PredictionCheckState {
  switch (action.type) {
    case 'select':
      return {
        selectedByMission: {
          ...state.selectedByMission,
          [action.missionId]: action.optionId,
        },
        collapsedByMission: {
          ...state.collapsedByMission,
          [action.missionId]: false,
        },
      };

    case 'retry':
      return {
        ...state,
        selectedByMission: {
          ...state.selectedByMission,
          [action.missionId]: null,
        },
      };

    case 'toggle_collapse':
      return {
        ...state,
        collapsedByMission: {
          ...state.collapsedByMission,
          [action.missionId]: !(state.collapsedByMission[action.missionId] ?? false),
        },
      };
  }
}

export function PredictionCheck({ missionId }: PredictionCheckProps) {
  const baseId = useId();
  const [state, dispatch] = useReducer(
    predictionCheckReducer,
    INITIAL_PREDICTION_CHECK_STATE,
  );
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const prediction = getMissionPrediction(missionId);
  if (!prediction) {
    return null;
  }

  const headingId = `${baseId}-heading`;
  const promptId = `${baseId}-prompt`;
  const bodyId = `${baseId}-body`;

  const selectedOptionId = state.selectedByMission[missionId] ?? null;
  const isCollapsed = state.collapsedByMission[missionId] ?? false;

  const selectedOption = selectedOptionId
    ? (prediction.options.find((option) => option.id === selectedOptionId) ?? null)
    : null;
  const isSelectedCorrect = selectedOption
    ? isCorrectPredictionOption(prediction, selectedOption.id)
    : false;

  const handleSelectOption = (optionId: string) => {
    dispatch({ type: 'select', missionId, optionId });
  };

  const handleRetry = () => {
    dispatch({ type: 'retry', missionId });
    optionRefs.current[0]?.focus();
  };

  const handleToggleCollapse = () => {
    dispatch({ type: 'toggle_collapse', missionId });
  };

  const handleOptionKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const count = prediction.options.length;
    let nextIndex: number | null = null;

    if (event.key === 'ArrowDown') {
      nextIndex = (index + 1) % count;
    } else if (event.key === 'ArrowUp') {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = count - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      optionRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <section
      aria-labelledby={headingId}
      className="border border-line border-l-2 border-l-cyan bg-card p-2.5 2xl:p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span
            id={headingId}
            className="font-mono-tech text-[9.5px] 2xl:text-[10px] font-semibold uppercase tracking-[0.12em] text-cyan"
          >
            PREDICT FIRST
          </span>

          {selectedOption && isSelectedCorrect ? (
            <span className="font-mono-tech inline-flex shrink-0 items-center gap-0.5 border border-ok/45 bg-ok-surface px-1.5 py-[1px] text-[9px] font-semibold uppercase tracking-[0.06em] text-ok">
              <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
              <span>Correct</span>
            </span>
          ) : (
            <span className="font-mono-tech shrink-0 border border-line bg-panel px-1.5 py-[1px] text-[9px] uppercase tracking-[0.06em] text-ink-secondary">
              Optional
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleToggleCollapse}
          aria-expanded={!isCollapsed}
          aria-controls={bodyId}
          aria-label={isCollapsed ? 'Show prediction check' : 'Hide prediction check'}
          title={isCollapsed ? 'Show prediction check' : 'Hide prediction check'}
          className={`flex h-7 w-7 lg:h-6 lg:w-6 shrink-0 items-center justify-center border border-transparent text-ink-secondary transition-colors hover:border-line hover:bg-panel hover:text-ink cursor-pointer ${FOCUS_RING_CLASS}`}
        >
          <ChevronRight
            className={`h-3.5 w-3.5 transition-transform duration-150 ${
              isCollapsed ? '' : 'rotate-90 text-cyan'
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      {!isCollapsed && (
        <div id={bodyId} className="mt-2">
          <p
            id={promptId}
            className="text-[12px] 2xl:text-[12.5px] font-medium leading-snug text-ink"
          >
            {prediction.prompt}
          </p>

          <div
            role="group"
            aria-labelledby={promptId}
            className="mt-2 space-y-1.5"
          >
            {prediction.options.map((option, index) => {
              const isSelected = selectedOption?.id === option.id;
              const isCorrectChoice =
                isSelected && isCorrectPredictionOption(prediction, option.id);
              const isWrongChoice = isSelected && !isCorrectChoice;

              const buttonStateClass = isCorrectChoice
                ? 'border-ok/60 bg-ok-surface text-ink'
                : isWrongChoice
                  ? 'border-warn/60 bg-warn-surface text-ink'
                  : 'border-line bg-panel text-ink-body hover:border-volt-ink hover:bg-hover hover:text-ink';

              const badgeStateClass = isCorrectChoice
                ? 'bg-ok text-panel'
                : isWrongChoice
                  ? 'bg-warn text-panel'
                  : 'border border-line-strong bg-card text-ink-secondary';

              return (
                <button
                  key={option.id}
                  ref={(el) => {
                    optionRefs.current[index] = el;
                  }}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectOption(option.id)}
                  onKeyDown={(event) => handleOptionKeyDown(event, index)}
                  className={`flex w-full min-h-[36px] lg:min-h-[30px] items-start gap-2 border px-2 py-1.5 text-left transition-colors cursor-pointer ${FOCUS_RING_CLASS} ${buttonStateClass}`}
                >
                  <span
                    aria-hidden="true"
                    className={`font-mono-tech mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center text-[9.5px] font-bold ${badgeStateClass}`}
                  >
                    {isCorrectChoice ? (
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    ) : isWrongChoice ? (
                      <AlertTriangle className="h-2.5 w-2.5 stroke-[2.5]" />
                    ) : (
                      OPTION_LETTERS[index]
                    )}
                  </span>

                  <span className="min-w-0 flex-1 text-[11.5px] 2xl:text-[12px] leading-snug">
                    {option.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            className={
              selectedOption
                ? `mt-2 border border-l-2 px-2.5 py-2 space-y-1.5 ${
                    isSelectedCorrect
                      ? 'border-ok/45 border-l-ok bg-ok-surface'
                      : 'border-warn/45 border-l-warn bg-warn-surface'
                  }`
                : undefined
            }
          >
            <div role="status" aria-live="polite" aria-atomic="true">
              {selectedOption && (
                <div className="space-y-1">
                  <span
                    className={`font-mono-tech inline-flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-[0.08em] ${
                      isSelectedCorrect ? 'text-ok' : 'text-warn'
                    }`}
                  >
                    {isSelectedCorrect ? (
                      <Check
                        className="h-3 w-3 shrink-0 stroke-[3]"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="h-3 w-3 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span>{isSelectedCorrect ? 'Good call' : 'Not quite'}</span>
                  </span>

                  <p className="text-[11.5px] 2xl:text-[12px] leading-relaxed text-ink-body">
                    {selectedOption.feedback}
                  </p>
                </div>
              )}
            </div>

            {selectedOption && (
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={handleRetry}
                  className={`font-mono-tech inline-flex min-h-[28px] lg:min-h-0 items-center gap-1 border border-line bg-panel px-2 py-0.5 text-[10px] font-medium text-ink-secondary transition-colors hover:border-volt-ink hover:text-ink cursor-pointer ${FOCUS_RING_CLASS}`}
                >
                  <RotateCcw className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default PredictionCheck;
