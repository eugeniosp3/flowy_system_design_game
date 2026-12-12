import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  ServerCrash,
  TrendingUp,
} from 'lucide-react';
import type {
  ChaosEventType,
  SimulationState,
  TrafficMix,
} from '../types/game';
import {
  DEFAULT_SCALE_INPUT,
  SCALE_INPUT_BOUNDS,
  SCALE_PRESETS,
  computeScaleEstimate,
  createDraftFromScaleInput,
  diagnoseScaleLabState,
  formatCompactNumber,
  formatHourlyCost,
  formatInt,
  formatQpsDecimal,
  isValidTrafficMix,
  trafficMixesEqual,
  validateScaleDraft,
  type ScaleFieldKey,
  type ScaleInputDraft,
  type ScaleWorkloadProfile,
} from '../utils/scaleEstimate';

export interface ScaleLabProps {
  state: SimulationState;
  onApplyTraffic: (mix: TrafficMix) => void;
  onTriggerChaos: (type: ChaosEventType) => void;
}

interface BaselineSnapshot {
  label: string;
  availabilityPct: number;
  p99LatencyMs: number;
  costPerHour: number;
  incomingQps: number;
}

function getToneBorderClass(tone: 'info' | 'ok' | 'warn' | 'danger'): string {
  switch (tone) {
    case 'ok':
      return 'border-l-ok bg-ok-surface';
    case 'warn':
      return 'border-l-warn bg-warn-surface';
    case 'danger':
      return 'border-l-danger bg-danger-surface';
    case 'info':
    default:
      return 'border-l-cyan bg-cyan-surface';
  }
}

function getToneTextClass(tone: 'info' | 'ok' | 'warn' | 'danger'): string {
  switch (tone) {
    case 'ok':
      return 'text-ok';
    case 'warn':
      return 'text-warn';
    case 'danger':
      return 'text-danger';
    case 'info':
    default:
      return 'text-cyan';
  }
}

export function ScaleLab({
  state,
  onApplyTraffic,
  onTriggerChaos,
}: ScaleLabProps) {
  const [draft, setDraft] = useState<ScaleInputDraft>(() =>
    createDraftFromScaleInput(DEFAULT_SCALE_INPUT)
  );
  const [profile, setProfile] = useState<ScaleWorkloadProfile>(
    DEFAULT_SCALE_INPUT.profile
  );
  const [baseline, setBaseline] = useState<BaselineSnapshot | null>(null);
  const [hasAppliedPeak, setHasAppliedPeak] = useState<boolean>(false);
  const [hasRunFailure, setHasRunFailure] = useState<boolean>(false);
  const [hasTestedDouble, setHasTestedDouble] = useState<boolean>(false);
  const [showStudyNotes, setShowStudyNotes] = useState<boolean>(false);

  const validation = useMemo(
    () => validateScaleDraft(draft, profile),
    [draft, profile]
  );

  const estimate = useMemo(
    () => (validation.isValid && validation.values ? computeScaleEstimate(validation.values) : null),
    [validation]
  );

  const appliedMode: 'peak' | 'average' | null = useMemo(() => {
    if (!estimate) return null;
    if (trafficMixesEqual(state.sandboxTraffic, estimate.peakTrafficMix)) {
      return 'peak';
    }
    if (trafficMixesEqual(state.sandboxTraffic, estimate.averageTrafficMix)) {
      return 'average';
    }
    return null;
  }, [estimate, state.sandboxTraffic]);

  const liveFeedback = useMemo(
    () => diagnoseScaleLabState(state, estimate, appliedMode),
    [appliedMode, estimate, state]
  );

  const activeCrash =
    state.activeChaos.find((ev) => ev.type === 'node_crash') ?? null;
  const isCrashLive = activeCrash !== null;
  const canDoubleDemand = Boolean(
    validation.isValid &&
      validation.values &&
      validation.values.dailyUsers * 2 <= SCALE_INPUT_BOUNDS.dailyUsers.max
  );

  const handleFieldChange = (field: ScaleFieldKey, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = SCALE_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    setDraft(createDraftFromScaleInput(preset.input));
  };

  const handleApplyMix = (mode: 'peak' | 'average') => {
    if (!estimate) return;
    const mix = mode === 'peak' ? estimate.peakTrafficMix : estimate.averageTrafficMix;
    if (!isValidTrafficMix(mix)) return;
    onApplyTraffic({ ...mix });
    if (mode === 'peak') {
      setHasAppliedPeak(true);
    }
  };

  const handleRecordBaseline = () => {
    const label =
      appliedMode === 'peak' && estimate
        ? `${formatInt(estimate.peakQps)}/s peak`
        : appliedMode === 'average' && estimate
          ? `${formatInt(estimate.averageQpsRounded)}/s avg`
          : `${formatInt(state.telemetry.incomingQps)}/s live`;
    setBaseline({
      label,
      availabilityPct: state.telemetry.availabilityPct,
      p99LatencyMs: state.telemetry.p99LatencyMs,
      costPerHour: state.telemetry.costPerHour,
      incomingQps: state.telemetry.incomingQps,
    });
  };

  const handleTriggerFailureExercise = () => {
    if (!baseline && state.edges.length > 0) {
      handleRecordBaseline();
    }
    setHasRunFailure(true);
    onTriggerChaos('node_crash');
  };

  const handleApplyDoubleDemand = () => {
    if (!validation.isValid || !validation.values) return;
    const doubledUsers = validation.values.dailyUsers * 2;
    if (doubledUsers > SCALE_INPUT_BOUNDS.dailyUsers.max) return;
    const nextInput = {
      ...validation.values,
      dailyUsers: doubledUsers,
      profile,
    };
    const nextEstimate = computeScaleEstimate(nextInput);
    if (!isValidTrafficMix(nextEstimate.peakTrafficMix)) return;
    setDraft(createDraftFromScaleInput(nextInput));
    onApplyTraffic({ ...nextEstimate.peakTrafficMix });
    setHasAppliedPeak(true);
    setHasTestedDouble(true);
  };

  const { telemetry } = state;
  const uptimeColor =
    telemetry.availabilityPct >= 99
      ? 'text-ok'
      : telemetry.availabilityPct >= 95
        ? 'text-warn'
        : 'text-danger';
  const p99Color =
    telemetry.p99LatencyMs <= 150
      ? 'text-ok'
      : telemetry.p99LatencyMs <= 240
        ? 'text-warn'
        : 'text-danger';

  const availabilityDelta = baseline
    ? telemetry.availabilityPct - baseline.availabilityPct
    : null;
  const p99Delta = baseline
    ? Math.round(telemetry.p99LatencyMs - baseline.p99LatencyMs)
    : null;

  const exerciseSteps = [
    {
      id: 'peak',
      label: 'Peak',
      done: hasAppliedPeak || appliedMode === 'peak',
    },
    {
      id: 'record',
      label: 'Record',
      done: baseline !== null,
    },
    {
      id: 'crash',
      label: 'Crash',
      done: hasRunFailure || isCrashLive || state.chaosSurvivedCount > 0,
    },
    {
      id: 'double',
      label: '2× Load',
      done:
        hasTestedDouble ||
        Boolean(
          validation.values &&
            validation.values.dailyUsers >= DEFAULT_SCALE_INPUT.dailyUsers * 2 &&
            appliedMode === 'peak'
        ),
    },
  ];

  const writePercentLabel = validation.values
    ? `${Number((100 - validation.values.readPercent).toFixed(1))}% W`
    : 'Write %';

  return (
    <section
      aria-labelledby="scale-lab-heading"
      className="space-y-2.5 rounded-[2px] border border-line-strong bg-card/60 p-2.5 sm:p-3"
    >
      {/* Header + Workload Model Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Calculator className="h-3.5 w-3.5 shrink-0 text-volt-ink" aria-hidden="true" />
          <h3
            id="scale-lab-heading"
            className="truncate font-display text-[13px] font-bold tracking-tight text-ink"
          >
            1M-User Scale Lab
          </h3>
        </div>

        <div
          role="group"
          aria-label="Traffic workload model"
          className="inline-flex shrink-0 rounded-[2px] border border-line bg-panel p-0.5"
        >
          <button
            type="button"
            aria-pressed={profile === 'photo-feed'}
            onClick={() => setProfile('photo-feed')}
            className={`rounded-[1px] px-2 py-1 font-mono-tech text-[9.5px] font-bold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-volt-ink cursor-pointer ${
              profile === 'photo-feed'
                ? 'bg-volt text-volt-on'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Photo Feed
          </button>
          <button
            type="button"
            aria-pressed={profile === 'api-only'}
            onClick={() => setProfile('api-only')}
            className={`rounded-[1px] px-2 py-1 font-mono-tech text-[9.5px] font-bold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-volt-ink cursor-pointer ${
              profile === 'api-only'
                ? 'bg-volt text-volt-on'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            API Only
          </button>
        </div>
      </div>

      {/* Quick Scenario Presets */}
      <div
        role="group"
        aria-label="Scale scenario presets"
        className="grid grid-cols-3 gap-1.5"
      >
        {SCALE_PRESETS.map((preset) => {
          const isMatch = Boolean(
            validation.values &&
              validation.values.dailyUsers === preset.input.dailyUsers &&
              validation.values.requestsPerUserPerDay ===
                preset.input.requestsPerUserPerDay &&
              validation.values.peakMultiplier === preset.input.peakMultiplier &&
              validation.values.readPercent === preset.input.readPercent
          );
          return (
            <button
              key={preset.id}
              type="button"
              title={preset.description}
              aria-pressed={isMatch}
              onClick={() => handleSelectPreset(preset.id)}
              className={`min-h-[32px] lg:min-h-[28px] rounded-[2px] border px-1.5 py-1 font-mono-tech text-[9.5px] font-bold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-volt-ink cursor-pointer ${
                isMatch
                  ? 'border-volt-ink bg-panel text-volt-ink'
                  : 'border-line bg-panel text-ink-secondary hover:border-line-strong hover:text-ink'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Editable Scale Inputs (2x2 compact grid) */}
      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-1">
            <label
              htmlFor="scale-lab-daily-users"
              className="truncate font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.08em] text-ink-secondary"
            >
              Daily Users
            </label>
            {validation.values && (
              <span className="shrink-0 font-mono-tech text-[9px] text-ink-muted tabular-nums">
                {formatCompactNumber(validation.values.dailyUsers)}
              </span>
            )}
          </div>
          <input
            id="scale-lab-daily-users"
            name="dailyUsers"
            type="number"
            inputMode="numeric"
            min={SCALE_INPUT_BOUNDS.dailyUsers.min}
            max={SCALE_INPUT_BOUNDS.dailyUsers.max}
            step="1"
            value={draft.dailyUsers}
            aria-invalid={Boolean(validation.errors.dailyUsers)}
            aria-describedby={
              validation.errors.dailyUsers
                ? 'scale-lab-error'
                : 'scale-lab-math-summary'
            }
            onChange={(e) => handleFieldChange('dailyUsers', e.target.value)}
            className={`mt-1 min-h-[36px] md:min-h-[32px] w-full rounded-[2px] border bg-panel px-2 py-1 font-mono-tech text-[12px] font-semibold text-ink tabular-nums focus:outline-none focus:ring-1 focus:ring-volt-ink ${
              validation.errors.dailyUsers
                ? 'border-danger'
                : 'border-line focus:border-volt-ink'
            }`}
          />
        </div>

        <div className="min-w-0">
          <label
            htmlFor="scale-lab-req-per-user"
            className="block truncate font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.08em] text-ink-secondary"
          >
            Req / User / Day
          </label>
          <input
            id="scale-lab-req-per-user"
            name="requestsPerUserPerDay"
            type="number"
            inputMode="decimal"
            min={SCALE_INPUT_BOUNDS.requestsPerUserPerDay.min}
            max={SCALE_INPUT_BOUNDS.requestsPerUserPerDay.max}
            step="any"
            value={draft.requestsPerUserPerDay}
            aria-invalid={Boolean(validation.errors.requestsPerUserPerDay)}
            aria-describedby={
              validation.errors.requestsPerUserPerDay
                ? 'scale-lab-error'
                : 'scale-lab-math-summary'
            }
            onChange={(e) =>
              handleFieldChange('requestsPerUserPerDay', e.target.value)
            }
            className={`mt-1 min-h-[36px] md:min-h-[32px] w-full rounded-[2px] border bg-panel px-2 py-1 font-mono-tech text-[12px] font-semibold text-ink tabular-nums focus:outline-none focus:ring-1 focus:ring-volt-ink ${
              validation.errors.requestsPerUserPerDay
                ? 'border-danger'
                : 'border-line focus:border-volt-ink'
            }`}
          />
        </div>

        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-1">
            <label
              htmlFor="scale-lab-peak-mult"
              className="truncate font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.08em] text-ink-secondary"
            >
              Peak Multiplier
            </label>
            <span className="shrink-0 font-mono-tech text-[9px] text-ink-muted">
              × avg
            </span>
          </div>
          <input
            id="scale-lab-peak-mult"
            name="peakMultiplier"
            type="number"
            inputMode="decimal"
            min={SCALE_INPUT_BOUNDS.peakMultiplier.min}
            max={SCALE_INPUT_BOUNDS.peakMultiplier.max}
            step="any"
            value={draft.peakMultiplier}
            aria-invalid={Boolean(validation.errors.peakMultiplier)}
            aria-describedby={
              validation.errors.peakMultiplier
                ? 'scale-lab-error'
                : 'scale-lab-math-summary'
            }
            onChange={(e) => handleFieldChange('peakMultiplier', e.target.value)}
            className={`mt-1 min-h-[36px] md:min-h-[32px] w-full rounded-[2px] border bg-panel px-2 py-1 font-mono-tech text-[12px] font-semibold text-ink tabular-nums focus:outline-none focus:ring-1 focus:ring-volt-ink ${
              validation.errors.peakMultiplier
                ? 'border-danger'
                : 'border-line focus:border-volt-ink'
            }`}
          />
        </div>

        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-1">
            <label
              htmlFor="scale-lab-read-pct"
              className="truncate font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.08em] text-ink-secondary"
            >
              Read %
            </label>
            <span className="shrink-0 font-mono-tech text-[9px] text-ink-muted tabular-nums">
              {writePercentLabel}
            </span>
          </div>
          <input
            id="scale-lab-read-pct"
            name="readPercent"
            type="number"
            inputMode="decimal"
            min={SCALE_INPUT_BOUNDS.readPercent.min}
            max={SCALE_INPUT_BOUNDS.readPercent.max}
            step="any"
            value={draft.readPercent}
            aria-invalid={Boolean(validation.errors.readPercent)}
            aria-describedby={
              validation.errors.readPercent
                ? 'scale-lab-error'
                : 'scale-lab-math-summary'
            }
            onChange={(e) => handleFieldChange('readPercent', e.target.value)}
            className={`mt-1 min-h-[36px] md:min-h-[32px] w-full rounded-[2px] border bg-panel px-2 py-1 font-mono-tech text-[12px] font-semibold text-ink tabular-nums focus:outline-none focus:ring-1 focus:ring-volt-ink ${
              validation.errors.readPercent
                ? 'border-danger'
                : 'border-line focus:border-volt-ink'
            }`}
          />
        </div>
      </div>

      {/* Validation Alert */}
      {validation.firstError && (
        <div
          id="scale-lab-error"
          role="alert"
          className="flex items-start gap-1.5 rounded-[2px] border border-danger bg-danger-surface px-2.5 py-1.5 text-[11px] leading-snug text-danger"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{validation.firstError}</span>
        </div>
      )}

      {/* Step-by-Step Derived Math Card */}
      <div
        id="scale-lab-math-summary"
        className="space-y-2 rounded-[2px] border border-line bg-panel p-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Derived Traffic Math
          </span>
          <span
            className={`rounded-[2px] px-1.5 py-0.5 font-mono-tech text-[8.5px] font-bold uppercase tracking-wider ${
              appliedMode !== null
                ? 'bg-ok-surface text-ok border border-ok/40'
                : estimate
                  ? 'border border-line bg-card text-ink-secondary'
                  : 'border border-danger/50 bg-danger-surface text-danger'
            }`}
          >
            {appliedMode === 'peak'
              ? 'Peak Live'
              : appliedMode === 'average'
                ? 'Avg Live'
                : estimate
                  ? 'Ready'
                  : 'Invalid'}
          </span>
        </div>

        {estimate ? (
          <>
            <p className="font-mono-tech text-[10.5px] leading-snug text-ink-secondary tabular-nums">
              {formatInt(estimate.input.dailyUsers)} ×{' '}
              {estimate.input.requestsPerUserPerDay} ={' '}
              <span className="font-semibold text-ink">
                {formatCompactNumber(estimate.requestsPerDay)}
              </span>{' '}
              req/day ÷ 86,400s
            </p>

            <div className="grid grid-cols-2 gap-1.5">
              <div className="rounded-[2px] border border-line bg-card px-2 py-1.5">
                <div className="font-mono-tech text-[8.5px] uppercase tracking-[0.08em] text-ink-muted">
                  Average
                </div>
                <div className="mt-0.5 font-mono-tech text-[12px] font-bold text-ink tabular-nums">
                  {formatQpsDecimal(estimate.averageQps)}{' '}
                  <span className="text-[9.5px] font-normal text-ink-muted">
                    req/s
                  </span>
                </div>
                <div className="mt-0.5 font-mono-tech text-[9.5px] text-ink-secondary tabular-nums">
                  {formatQpsDecimal(estimate.averageReadQps)} R ·{' '}
                  {formatQpsDecimal(estimate.averageWriteQps)} W
                </div>
              </div>

              <div className="rounded-[2px] border border-volt-ink/50 bg-card px-2 py-1.5">
                <div className="font-mono-tech text-[8.5px] uppercase tracking-[0.08em] text-volt-ink">
                  Peak ({estimate.input.peakMultiplier}×, ceil)
                </div>
                <div className="mt-0.5 font-mono-tech text-[12px] font-bold text-ink tabular-nums">
                  {formatInt(estimate.peakQps)}{' '}
                  <span className="text-[9.5px] font-normal text-ink-muted">
                    req/s
                  </span>
                </div>
                <div className="mt-0.5 font-mono-tech text-[9.5px] text-ink-secondary tabular-nums">
                  {formatInt(estimate.peakReadQps)} R ·{' '}
                  {formatInt(estimate.peakWriteQps)} W
                </div>
              </div>
            </div>

            {/* Explicit Workload Split Breakdown */}
            <div className="rounded-[2px] border border-line-subtle bg-card px-2 py-1.5 font-mono-tech text-[10px] leading-snug text-ink-secondary tabular-nums">
              {profile === 'photo-feed' ? (
                <>
                  <span className="font-semibold text-ink">Peak split:</span>{' '}
                  <span className="text-ok">
                    {formatInt(estimate.peakTrafficMix.static)} media
                  </span>{' '}
                  ·{' '}
                  <span className="text-cyan">
                    {formatInt(estimate.peakTrafficMix.read)} API R
                  </span>{' '}
                  ·{' '}
                  <span className="text-orange">
                    {formatInt(estimate.peakTrafficMix.write)} writes
                  </span>{' '}
                  ·{' '}
                  <span className="text-warn">
                    {formatInt(estimate.peakTrafficMix.freight_truck)} uploads
                  </span>
                </>
              ) : (
                <>
                  <span className="font-semibold text-ink">Peak split:</span>{' '}
                  <span className="text-cyan">
                    {formatInt(estimate.peakTrafficMix.read)} API reads
                  </span>{' '}
                  ·{' '}
                  <span className="text-orange">
                    {formatInt(estimate.peakTrafficMix.write)} API writes
                  </span>
                </>
              )}
            </div>

            <p className="text-[10.5px] leading-snug text-ink-secondary">
              Daily users ≠ concurrent users. Sandbox rates teach bottlenecks,
              not real cloud benchmarks.
            </p>
          </>
        ) : (
          <p className="text-[11px] leading-snug text-ink-secondary">
            Enter valid assumptions above to compute daily volume, average req/s,
            and rounded peak traffic.
          </p>
        )}

        {/* Apply Peak / Avg Callbacks */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 pt-0.5">
          <button
            type="button"
            disabled={!estimate}
            onClick={() => handleApplyMix('peak')}
            className="inline-flex min-h-[36px] md:min-h-[32px] items-center justify-center gap-1.5 rounded-[2px] bg-volt px-2.5 py-1.5 font-mono-tech text-[10.5px] font-bold uppercase tracking-wider text-volt-on transition-colors hover:bg-volt-hover disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-volt-ink cursor-pointer"
          >
            {appliedMode === 'peak' && (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">
              {estimate
                ? `Apply Peak (${formatInt(estimate.peakQps)}/s)`
                : 'Apply Peak'}
            </span>
          </button>

          <button
            type="button"
            disabled={!estimate}
            onClick={() => handleApplyMix('average')}
            className={`inline-flex min-h-[36px] md:min-h-[32px] items-center justify-center gap-1 rounded-[2px] border px-2.5 py-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider transition-colors disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-volt-ink cursor-pointer ${
              appliedMode === 'average'
                ? 'border-volt-ink bg-card text-volt-ink'
                : 'border-line bg-card text-ink-body hover:border-volt-ink hover:text-ink'
            }`}
          >
            {appliedMode === 'average' && (
              <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            <span>
              {estimate ? `Avg (${formatInt(estimate.averageQpsRounded)}/s)` : 'Avg'}
            </span>
          </button>
        </div>
      </div>

      {/* Live Feedback + Baseline Snapshot */}
      <div className="space-y-2 rounded-[2px] border border-line bg-panel p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Live Sandbox Results
          </span>
          <div className="flex items-center gap-1.5">
            {baseline && (
              <button
                type="button"
                onClick={() => setBaseline(null)}
                className="rounded-[2px] px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-volt-ink cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={handleRecordBaseline}
              className="inline-flex items-center gap-1 rounded-[2px] border border-line bg-card px-2 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider text-ink-body transition-colors hover:border-volt-ink hover:text-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-volt-ink cursor-pointer"
            >
              <Bookmark className="h-2.5 w-2.5 shrink-0 text-cyan" aria-hidden="true" />
              <span>{baseline ? 'Update' : 'Record'}</span>
            </button>
          </div>
        </div>

        {/* 4 compact live telemetry readouts */}
        <dl className="grid grid-cols-2 min-[340px]:grid-cols-4 gap-1.5 font-mono-tech tabular-nums">
          <div className="rounded-[2px] border border-line bg-card px-1.5 py-1">
            <dt className="text-[8px] uppercase tracking-[0.06em] text-ink-muted">
              Success
            </dt>
            <dd className={`mt-0.5 text-[11px] font-bold ${uptimeColor}`}>
              {telemetry.availabilityPct.toFixed(1)}%
            </dd>
          </div>
          <div className="rounded-[2px] border border-line bg-card px-1.5 py-1">
            <dt className="text-[8px] uppercase tracking-[0.06em] text-ink-muted">
              Slow p99
            </dt>
            <dd className={`mt-0.5 text-[11px] font-bold ${p99Color}`}>
              {Math.round(telemetry.p99LatencyMs)}ms
            </dd>
          </div>
          <div className="rounded-[2px] border border-line bg-card px-1.5 py-1">
            <dt className="text-[8px] uppercase tracking-[0.06em] text-ink-muted">
              Cost
            </dt>
            <dd className="mt-0.5 text-[11px] font-bold text-ink">
              {formatHourlyCost(telemetry.costPerHour)}/h
            </dd>
          </div>
          <div className="rounded-[2px] border border-line bg-card px-1.5 py-1">
            <dt className="text-[8px] uppercase tracking-[0.06em] text-ink-muted">
              Live
            </dt>
            <dd className="mt-0.5 truncate text-[11px] font-bold text-ink">
              {formatInt(telemetry.incomingQps)}/s
            </dd>
          </div>
        </dl>

        {/* Recorded Baseline Delta */}
        {baseline && availabilityDelta !== null && p99Delta !== null && (
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-[2px] border border-line-subtle bg-card px-2 py-1 font-mono-tech text-[9.5px] text-ink-secondary tabular-nums">
            <span>
              Baseline ({baseline.label}): {baseline.availabilityPct.toFixed(1)}% ·{' '}
              {Math.round(baseline.p99LatencyMs)}ms ·{' '}
              {formatHourlyCost(baseline.costPerHour)}/h
            </span>
            <span
              className={
                availabilityDelta < -0.5 || p99Delta > 25
                  ? 'font-semibold text-danger'
                  : availabilityDelta > 0.5 || p99Delta < -15
                    ? 'font-semibold text-ok'
                    : 'text-ink-muted'
              }
            >
              Delta {availabilityDelta >= 0 ? '+' : ''}
              {availabilityDelta.toFixed(1)}% · {p99Delta >= 0 ? '+' : ''}
              {p99Delta}ms
            </span>
          </div>
        )}

        {/* Actionable Live Diagnosis (aria-live polite on discrete diagnosis text only) */}
        <div
          role="status"
          aria-live="polite"
          className={`rounded-[2px] border border-line border-l-2 px-2.5 py-1.5 ${getToneBorderClass(
            liveFeedback.tone
          )}`}
        >
          <div
            className={`font-mono-tech text-[10px] font-bold uppercase tracking-[0.06em] ${getToneTextClass(
              liveFeedback.tone
            )}`}
          >
            {liveFeedback.headline}
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-ink-body">
            {liveFeedback.action}
          </p>
        </div>
      </div>

      {/* Failure & 2× Demand Graduation Exercise */}
      <div className="space-y-2 rounded-[2px] border border-line bg-panel p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Failure & 2× Exercise
          </span>
          <span className="font-mono-tech text-[9px] text-ink-muted">
            No sample needed
          </span>
        </div>

        {/* Non-gating 4-step progress strip */}
        <ol
          aria-label="Scale lab exercise steps"
          className="grid grid-cols-4 gap-1 font-mono-tech text-[9px]"
        >
          {exerciseSteps.map((step, index) => (
            <li
              key={step.id}
              className={`flex items-center justify-center gap-1 rounded-[2px] border px-1 py-1 text-center ${
                step.done
                  ? 'border-ok/50 bg-ok-surface text-ok font-bold'
                  : 'border-line bg-card text-ink-muted'
              }`}
            >
              {step.done ? (
                <CheckCircle2 className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              ) : (
                <span>{index + 1}.</span>
              )}
              <span className="truncate">{step.label}</span>
            </li>
          ))}
        </ol>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={handleTriggerFailureExercise}
            className={`inline-flex min-h-[36px] md:min-h-[32px] items-center justify-center gap-1.5 rounded-[2px] border px-2 py-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-volt-ink cursor-pointer ${
              isCrashLive
                ? 'border-danger bg-danger text-panel'
                : 'border-danger/60 bg-danger-surface text-danger hover:border-danger hover:bg-danger hover:text-panel'
            }`}
          >
            <ServerCrash className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate tabular-nums">
              {activeCrash
                ? `Down · ${Math.max(0, activeCrash.remainingSeconds).toFixed(0)}s`
                : 'Lose a Server'}
            </span>
          </button>

          <button
            type="button"
            disabled={!canDoubleDemand}
            onClick={handleApplyDoubleDemand}
            className="inline-flex min-h-[36px] md:min-h-[32px] items-center justify-center gap-1.5 rounded-[2px] border border-line bg-card px-2 py-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-ink transition-colors hover:border-volt-ink hover:text-volt-ink disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-volt-ink cursor-pointer"
          >
            <TrendingUp className="h-3.5 w-3.5 shrink-0 text-volt-ink" aria-hidden="true" />
            <span className="truncate">Apply 2× Peak</span>
          </button>
        </div>

        {/* Collapsible Assumptions & Defense Prompts */}
        <div className="border-t border-line pt-1.5">
          <button
            type="button"
            aria-expanded={showStudyNotes}
            aria-controls="scale-lab-study-notes"
            onClick={() => setShowStudyNotes((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 rounded-[2px] px-1 py-1 text-left font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.08em] text-ink-secondary transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-volt-ink cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Info className="h-3 w-3 shrink-0 text-cyan" aria-hidden="true" />
              <span>Assumptions & Defense Checklist</span>
            </span>
            {showStudyNotes ? (
              <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
          </button>

          {showStudyNotes && (
            <div
              id="scale-lab-study-notes"
              className="mt-1.5 space-y-1.5 rounded-[2px] border border-line-subtle bg-card p-2 text-[11px] leading-snug text-ink-secondary"
            >
              <p>
                <span className="font-semibold text-ink">
                  Users vs. concurrency vs. traffic:
                </span>{' '}
                DAU counts unique people per day; traffic is requests/s (λ);
                concurrency is in-flight requests at once (L = λ × W).
              </p>
              <p>
                <span className="font-semibold text-ink">
                  Images vs. metadata:
                </span>{' '}
                Static photos belong on Edge CDN + Object Storage; feed rows hit
                App + Cache + DB. Most writes are likes/metadata, not raw uploads.
              </p>
              <p>
                <span className="font-semibold text-ink">
                  Defend your trade-offs:
                </span>{' '}
                Explain how you handle stale reads, duplicate uploads (idempotency
                keys), one page-worthy alert, and what to defer until 2×–10× load.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default ScaleLab;
