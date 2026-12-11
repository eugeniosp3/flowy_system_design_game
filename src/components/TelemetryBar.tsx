import React, { useId } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Flame,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CLOUD_PROVIDER_LIST } from '../data/cloudProviders';
import type {
  CloudProviderId,
  MissionAct,
  MissionDefinition,
  SimulationState,
  TelemetrySnapshot,
} from '../types/game';

export interface TelemetryBarProps {
  mission: MissionDefinition;
  state: SimulationState;
  soundEnabled: boolean;
  showTriangleOverlay: boolean;
  onToggleTriangleOverlay: () => void;
  onChangeCloud: (cloud: CloudProviderId) => void;
  onToggleRunning: () => void;
  onChangeSpeed: (speed: 1 | 2 | 4) => void;
  onToggleSound: () => void;
  onOpenCampaign: () => void;
}

type Grade = TelemetrySnapshot['overallGrade'];

const GRADE_PILL_STYLES: Record<
  Grade,
  { badge: string; stroke: string; text: string }
> = {
  S: {
    badge: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50',
    stroke: '#22d3ee',
    text: 'text-cyan-200',
  },
  A: {
    badge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
    stroke: '#34d399',
    text: 'text-emerald-300',
  },
  B: {
    badge: 'bg-sky-500/20 text-sky-200 border-sky-400/45',
    stroke: '#38bdf8',
    text: 'text-sky-300',
  },
  C: {
    badge: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
    stroke: '#fbbf24',
    text: 'text-amber-300',
  },
  D: {
    badge: 'bg-orange-500/20 text-orange-200 border-orange-400/50',
    stroke: '#fb923c',
    text: 'text-orange-300',
  },
  F: {
    badge: 'bg-rose-500/20 text-rose-200 border-rose-500/55',
    stroke: '#fb7185',
    text: 'text-rose-300',
  },
};

const MISSION_ACT_BADGE: Record<MissionAct, string> = {
  foundations: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/35',
  scale: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
  'staff-boss': 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  sandbox: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
};

const SPEEDS: ReadonlyArray<1 | 2 | 4> = [1, 2, 4];

function formatCompactQps(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (value >= 100_000) return `${(value / 1000).toFixed(0)}k`;
  if (value >= 1_000) return `${(value / 1000).toFixed(1)}k`;
  return `${Math.round(value)}`;
}

function formatCost(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 10) / 10;
  return Math.abs(rounded - Math.round(rounded)) < 0.05
    ? `${Math.round(rounded)}`
    : rounded.toFixed(1);
}

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(34, 211, 238, ${alpha})`;
}

interface MiniTriangleGlyphProps {
  rel: number;
  avl: number;
  scl: number;
  stroke: string;
}

const MiniTriangleGlyph: React.FC<MiniTriangleGlyphProps> = ({
  rel,
  avl,
  scl,
  stroke,
}) => {
  const cx = 9;
  const cy = 10;
  const r = 7;

  const pt = (score: number, angleDeg: number) => {
    const clamped = Math.max(0.18, Math.min(1, (Number.isFinite(score) ? score : 0) / 100));
    const rad = (angleDeg * Math.PI) / 180;
    return `${(cx + r * clamped * Math.cos(rad)).toFixed(1)},${(
      cy +
      r * clamped * Math.sin(rad)
    ).toFixed(1)}`;
  };

  const outer = [
    `${cx},${(cy - r).toFixed(1)}`,
    `${(cx + r * 0.866).toFixed(1)},${(cy + r * 0.5).toFixed(1)}`,
    `${(cx - r * 0.866).toFixed(1)},${(cy + r * 0.5).toFixed(1)}`,
  ].join(' ');

  const inner = [pt(rel, -90), pt(avl, 30), pt(scl, 150)].join(' ');

  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      className="shrink-0"
      aria-hidden="true"
    >
      <polygon
        points={outer}
        fill="none"
        stroke="rgba(148, 163, 184, 0.35)"
        strokeWidth="1"
      />
      <polygon
        points={inner}
        fill={stroke}
        fillOpacity="0.32"
        stroke={stroke}
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
    </svg>
  );
};

const StrataLogoMark: React.FC = () => {
  const gradId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      className="shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>
      </defs>
      {/* Bottom isometric stratum */}
      <path
        d="M12 20.5L3 15.5L12 10.5L21 15.5L12 20.5Z"
        fill="#0ea5e9"
        fillOpacity="0.18"
        stroke="#38bdf8"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Middle stratum */}
      <path
        d="M12 16.5L3 11.5L12 6.5L21 11.5L12 16.5Z"
        fill="#22d3ee"
        fillOpacity="0.22"
        stroke="#22d3ee"
        strokeOpacity="0.8"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      {/* Top glowing stratum */}
      <path
        d="M12 12.5L3 7.5L12 2.5L21 7.5L12 12.5Z"
        fill={`url(#${gradId})`}
        fillOpacity="0.35"
        stroke={`url(#${gradId})`}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const TelemetryBar: React.FC<TelemetryBarProps> = ({
  mission,
  state,
  soundEnabled,
  showTriangleOverlay,
  onToggleTriangleOverlay,
  onChangeCloud,
  onToggleRunning,
  onChangeSpeed,
  onToggleSound,
  onOpenCampaign,
}) => {
  const { telemetry } = state;

  // Semantic colors for the 5 Golden Telemetry Pills
  const deliveryRatio =
    telemetry.incomingQps > 0 ? telemetry.deliveredQps / telemetry.incomingQps : 1;
  const qpsTone =
    deliveryRatio >= 0.95
      ? 'text-cyan-200'
      : deliveryRatio >= 0.8
        ? 'text-amber-300'
        : 'text-rose-400';

  const p99Tone =
    telemetry.p99LatencyMs <= 90
      ? 'text-emerald-300'
      : telemetry.p99LatencyMs <= 180
        ? 'text-cyan-300'
        : telemetry.p99LatencyMs <= 350
          ? 'text-amber-300'
          : 'text-rose-400';

  const availTone =
    telemetry.availabilityPct >= 99.9
      ? 'text-emerald-300'
      : telemetry.availabilityPct >= 99
        ? 'text-cyan-300'
        : telemetry.availabilityPct >= 95
          ? 'text-amber-300'
          : 'text-rose-400';

  const hasBudget = mission.budgetPerHour > 0;
  const budgetRatio = hasBudget ? telemetry.costPerHour / mission.budgetPerHour : 0;
  const overBudget = hasBudget && telemetry.costPerHour > mission.budgetPerHour;
  const costTone = overBudget
    ? 'text-rose-400'
    : budgetRatio > 0.85
      ? 'text-amber-300'
      : 'text-slate-100';

  const gradeStyle = GRADE_PILL_STYLES[telemetry.overallGrade];
  const spofCount = telemetry.spofNodes.length;
  const hasChaos = state.activeChaos.length > 0;

  const sustainPct =
    !state.missionComplete && mission.sustainSeconds > 0 && state.sustainProgressSec > 0
      ? Math.min(100, (state.sustainProgressSec / mission.sustainSeconds) * 100)
      : 0;

  return (
    <header className="h-14 bg-[#070C18]/90 backdrop-blur-xl border-b border-cyan-500/15 w-full px-2.5 2xl:px-3 flex items-center justify-between gap-1.5 2xl:gap-2 select-none shrink-0 relative z-30">
      {/* Left: STRATA Wordmark + Mission Selector */}
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-1.5 shrink-0" title="STRATA — System Design City">
          <StrataLogoMark />
          <span className="font-display font-bold tracking-[0.18em] text-[13px] bg-gradient-to-r from-white via-cyan-100 to-cyan-300 bg-clip-text text-transparent">
            STRATA
          </span>
        </div>

        <div className="h-5 w-px bg-slate-800/90 shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={onOpenCampaign}
          title={`${mission.code} ${mission.title} — ${mission.subtitle} (Click to switch campaign mission)`}
          className="group relative overflow-hidden h-8 px-2 rounded-lg bg-slate-900/80 hover:bg-slate-800/90 border border-slate-700/75 hover:border-cyan-400/45 flex items-center gap-1.5 transition-all cursor-pointer max-w-[180px] xl:max-w-[196px] 2xl:max-w-[235px]"
        >
          <span
            className={`font-mono-tech text-[10px] font-bold px-1.5 py-0.5 rounded border leading-none shrink-0 ${
              MISSION_ACT_BADGE[mission.act]
            }`}
          >
            {mission.code}
          </span>
          <span className="font-display text-xs font-semibold text-slate-100 truncate">
            {mission.title}
          </span>

          {state.missionComplete ? (
            <CheckCircle2
              className="w-3.5 h-3.5 text-emerald-400 shrink-0"
              aria-label="Mission complete"
            />
          ) : hasChaos ? (
            <Flame
              className="w-3.5 h-3.5 text-rose-400 animate-pulse shrink-0"
              aria-label="Active chaos event"
            />
          ) : null}

          <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-cyan-300 transition-colors shrink-0" />

          {sustainPct > 0 && (
            <span
              className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-cyan-400 to-emerald-400 transition-[width] duration-300"
              style={{ width: `${sustainPct}%` }}
              aria-hidden="true"
            />
          )}
        </button>
      </div>

      {/* Center: The 5 Golden Telemetry Pills */}
      <div
        className="flex items-center gap-1 2xl:gap-1.5 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Live golden telemetry signals"
      >
        {/* 1. QPS */}
        <div
          className="h-8 px-1.5 2xl:px-2 rounded-lg bg-slate-950/80 border border-slate-800/90 flex items-center gap-1 2xl:gap-1.5 shrink-0"
          title={`Delivered ${Math.round(telemetry.deliveredQps)} QPS / Incoming ${Math.round(
            telemetry.incomingQps
          )} QPS (${Math.round(telemetry.droppedQps)} dropped)`}
        >
          <span className="text-[9px] 2xl:text-[9.5px] font-semibold tracking-wider text-slate-500 uppercase">
            QPS
          </span>
          <span className={`font-mono-tech tabular-nums text-[11px] font-semibold ${qpsTone}`}>
            {formatCompactQps(telemetry.deliveredQps)}
            <span className="text-slate-600 mx-0.5">/</span>
            <span className="text-slate-400">{formatCompactQps(telemetry.incomingQps)}</span>
          </span>
        </div>

        {/* 2. P99 */}
        <div
          className="h-8 px-1.5 2xl:px-2 rounded-lg bg-slate-950/80 border border-slate-800/90 flex items-center gap-1 2xl:gap-1.5 shrink-0"
          title={`Latency P50: ${Math.round(telemetry.p50LatencyMs)} ms · P99: ${Math.round(
            telemetry.p99LatencyMs
          )} ms`}
        >
          <span className="text-[9px] 2xl:text-[9.5px] font-semibold tracking-wider text-slate-500 uppercase">
            P99
          </span>
          <span className={`font-mono-tech tabular-nums text-[11px] font-semibold ${p99Tone}`}>
            {Math.round(telemetry.p99LatencyMs)}
            <span className="text-[10px] font-normal text-slate-500 ml-0.5">ms</span>
          </span>
        </div>

        {/* 3. AVAIL */}
        <div
          className="h-8 px-1.5 2xl:px-2 rounded-lg bg-slate-950/80 border border-slate-800/90 flex items-center gap-1 2xl:gap-1.5 shrink-0"
          title={`Availability ${telemetry.availabilityPct.toFixed(3)}% (${telemetry.availabilityNines})`}
        >
          <span className="text-[9px] 2xl:text-[9.5px] font-semibold tracking-wider text-slate-500 uppercase">
            AVAIL
          </span>
          <span className={`font-mono-tech tabular-nums text-[11px] font-semibold ${availTone}`}>
            {telemetry.availabilityNines}
          </span>
        </div>

        {/* 4. COST */}
        <div
          className={`h-8 px-1.5 2xl:px-2 rounded-lg bg-slate-950/80 border flex items-center gap-1 2xl:gap-1.5 shrink-0 ${
            overBudget ? 'border-rose-500/45 bg-rose-950/20' : 'border-slate-800/90'
          }`}
          title={
            hasBudget
              ? `Infrastructure cost: $${telemetry.costPerHour.toFixed(2)}/hr (Budget: $${mission.budgetPerHour}/hr)`
              : `Infrastructure cost: $${telemetry.costPerHour.toFixed(2)}/hr`
          }
        >
          <span className="text-[9px] 2xl:text-[9.5px] font-semibold tracking-wider text-slate-500 uppercase">
            COST
          </span>
          <span className={`font-mono-tech tabular-nums text-[11px] font-semibold ${costTone}`}>
            ${formatCost(telemetry.costPerHour)}
            {hasBudget && (
              <>
                <span className="text-slate-600 mx-0.5">/</span>
                <span className="text-slate-400">${formatCost(mission.budgetPerHour)}</span>
              </>
            )}
            <span className="text-[9.5px] font-normal text-slate-500 ml-0.5">/hr</span>
          </span>
        </div>

        {/* 5. Interactive DDIA Triangle Grade Pill */}
        <button
          type="button"
          onClick={onToggleTriangleOverlay}
          aria-pressed={showTriangleOverlay}
          aria-expanded={showTriangleOverlay}
          title={`DDIA Triangle · Reliability ${Math.round(
            telemetry.reliabilityScore
          )} · Availability ${Math.round(telemetry.availabilityScore)} · Scalability ${Math.round(
            telemetry.scalabilityScore
          )} (Click to toggle radar)`}
          className={`relative h-8 px-2 2xl:px-2.5 rounded-lg border flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
            showTriangleOverlay
              ? 'bg-cyan-500/15 border-cyan-400/60 shadow-[0_0_16px_rgba(34,211,238,0.22)]'
              : 'bg-slate-950/85 border-slate-700/80 hover:border-cyan-400/45 hover:bg-slate-900/90'
          }`}
        >
          <MiniTriangleGlyph
            rel={telemetry.reliabilityScore}
            avl={telemetry.availabilityScore}
            scl={telemetry.scalabilityScore}
            stroke={gradeStyle.stroke}
          />

          <span
            className={`font-mono-tech tabular-nums text-[11px] font-bold tracking-tight ${gradeStyle.text}`}
          >
            Grade {telemetry.overallGrade}
          </span>

          {/* Compact Rel/Avl/Scl triad on 1280px-1535px (xl) */}
          <span className="hidden xl:inline-flex 2xl:hidden items-center gap-0.5 font-mono-tech tabular-nums text-[10px] text-slate-300">
            <span className="text-slate-600 mr-0.5">·</span>
            <span className="text-slate-200 font-semibold">
              {Math.round(telemetry.reliabilityScore)}
            </span>
            <span className="text-slate-600">/</span>
            <span className="text-slate-200 font-semibold">
              {Math.round(telemetry.availabilityScore)}
            </span>
            <span className="text-slate-600">/</span>
            <span className="text-slate-200 font-semibold">
              {Math.round(telemetry.scalabilityScore)}
            </span>
          </span>

          {/* Full labeled breakdown on 1536px+ (2xl) */}
          <span className="hidden 2xl:inline-flex items-center gap-1 font-mono-tech tabular-nums text-[10.5px] text-slate-300">
            <span className="text-slate-600">·</span>
            <span className="text-slate-500">Rel</span>
            <span className="text-slate-100 font-semibold">
              {Math.round(telemetry.reliabilityScore)}
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-500">Avl</span>
            <span className="text-slate-100 font-semibold">
              {Math.round(telemetry.availabilityScore)}
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-500">Scl</span>
            <span className="text-slate-100 font-semibold">
              {Math.round(telemetry.scalabilityScore)}
            </span>
          </span>

          {spofCount > 0 && (
            <span
              className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border border-[#070C18] shadow-[0_0_8px_#fbbf24] animate-pulse"
              aria-label={`${spofCount} single point of failure warnings`}
            />
          )}
        </button>
      </div>

      {/* Right: Cloud Stack Switcher + Simulation Transport Controls */}
      <div className="flex items-center gap-1.5 2xl:gap-2 shrink-0">
        {/* Cloud Stack Switcher */}
        <div
          role="group"
          aria-label="Cloud provider stack"
          className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-950/85 border border-slate-800/90"
        >
          {CLOUD_PROVIDER_LIST.map((provider) => {
            const active = provider.id === state.cloudProvider;
            return (
              <button
                key={provider.id}
                type="button"
                onClick={() => onChangeCloud(provider.id)}
                aria-pressed={active}
                title={`${provider.name} — ${provider.philosophy}`}
                style={
                  active
                    ? {
                        backgroundColor: hexToRgba(provider.accentHex, 0.18),
                        borderColor: hexToRgba(provider.accentHex, 0.58),
                        boxShadow: `0 0 12px ${hexToRgba(provider.accentHex, 0.24)}`,
                      }
                    : undefined
                }
                className={`h-7 px-1.5 2xl:px-2 rounded-md border text-[10.5px] font-semibold tracking-tight transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                  active
                    ? 'text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                {active && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: provider.accentHex,
                      boxShadow: `0 0 6px ${provider.accentHex}`,
                    }}
                    aria-hidden="true"
                  />
                )}
                <span>{provider.shortName}</span>
              </button>
            );
          })}
        </div>

        {/* Simulation Transport Controls */}
        <div
          role="group"
          aria-label="Simulation transport controls"
          className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-950/85 border border-slate-800/90"
        >
          {/* Pause / Play */}
          <button
            type="button"
            onClick={onToggleRunning}
            aria-label={state.running ? 'Pause simulation' : 'Play simulation'}
            title={state.running ? 'Pause simulation (Space)' : 'Resume simulation (Space)'}
            className={`h-7 w-7 rounded-md border flex items-center justify-center transition-all cursor-pointer ${
              state.running
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-amber-500/20 border-amber-400/50 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.22)] hover:bg-amber-500/30'
            }`}
          >
            {state.running ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
            )}
          </button>

          <div className="h-4 w-px bg-slate-800 mx-0.5" aria-hidden="true" />

          {/* Speed Buttons */}
          {SPEEDS.map((speed) => {
            const active = state.speed === speed;
            return (
              <button
                key={speed}
                type="button"
                onClick={() => onChangeSpeed(speed)}
                aria-pressed={active}
                title={`Set simulation speed to ${speed}x`}
                className={`h-7 px-1.5 rounded-md border font-mono-tech tabular-nums text-[10.5px] font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.2)]'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                {speed}x
              </button>
            );
          })}

          <div className="h-4 w-px bg-slate-800 mx-0.5" aria-hidden="true" />

          {/* Sound Mute Toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className={`h-7 w-7 rounded-md border flex items-center justify-center transition-all cursor-pointer ${
              soundEnabled
                ? 'border-transparent text-cyan-300 hover:bg-cyan-500/10'
                : 'border-transparent text-slate-500 hover:text-slate-300 hover:bg-slate-800/60'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};

export default TelemetryBar;
