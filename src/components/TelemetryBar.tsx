import React from 'react';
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

const GRADE_PILL_STYLES: Record<Grade, { stroke: string; text: string }> = {
  S: {
    stroke: '#1FBAC4',
    text: 'text-[#1FBAC4]',
  },
  A: {
    stroke: '#4FB26B',
    text: 'text-[#4FB26B]',
  },
  B: {
    stroke: '#ECE2D0',
    text: 'text-[#ECE2D0]',
  },
  C: {
    stroke: '#F1AA1C',
    text: 'text-[#F1AA1C]',
  },
  D: {
    stroke: '#E86A24',
    text: 'text-[#E86A24]',
  },
  F: {
    stroke: '#DC3C32',
    text: 'text-[#DC3C32]',
  },
};

const MISSION_ACT_BADGE: Record<MissionAct, string> = {
  foundations: 'bg-[#262A34] text-[#ECE2D0] border-[#3C4252]',
  scale: 'bg-[#262116] text-[#F1AA1C] border-[#524322]',
  'staff-boss': 'bg-[#F1AA1C] text-[#111216] border-[#F1AA1C]',
  sandbox: 'bg-[#17251D] text-[#4FB26B] border-[#2E4D3B]',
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
    const clamped = Math.max(
      0.18,
      Math.min(1, (Number.isFinite(score) ? score : 0) / 100)
    );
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
        fill="#111318"
        stroke="#3A3F4E"
        strokeWidth="1"
      />
      <polygon
        points={inner}
        fill={stroke}
        fillOpacity="0.24"
        stroke={stroke}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Clean minimal ARC Raiders 4-stripe retro cassette strata emblem */
const StrataLogoMark: React.FC = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 20 20"
    fill="none"
    className="shrink-0"
    aria-hidden="true"
  >
    <rect
      x="0.5"
      y="0.5"
      width="19"
      height="19"
      rx="2"
      fill="#1B1E25"
      stroke="#303542"
      strokeWidth="1"
    />
    <rect x="3" y="3.5" width="14" height="2.4" fill="#1FBAC4" />
    <rect x="3" y="7.2" width="12.2" height="2.4" fill="#F1AA1C" />
    <rect x="3" y="10.9" width="10.4" height="2.4" fill="#E86A24" />
    <rect x="3" y="14.6" width="8.6" height="2.4" fill="#DC3C32" />
  </svg>
);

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

  // Semantic signal colors for the 5 Golden Telemetry readouts
  const deliveryRatio =
    telemetry.incomingQps > 0
      ? telemetry.deliveredQps / telemetry.incomingQps
      : 1;
  const qpsTone =
    deliveryRatio >= 0.95
      ? 'text-[#ECE2D0]'
      : deliveryRatio >= 0.8
        ? 'text-[#F1AA1C]'
        : 'text-[#DC3C32]';

  const p99Tone =
    telemetry.p99LatencyMs <= 90
      ? 'text-[#4FB26B]'
      : telemetry.p99LatencyMs <= 180
        ? 'text-[#ECE2D0]'
        : telemetry.p99LatencyMs <= 350
          ? 'text-[#F1AA1C]'
          : 'text-[#DC3C32]';

  const availTone =
    telemetry.availabilityPct >= 99.9
      ? 'text-[#4FB26B]'
      : telemetry.availabilityPct >= 99
        ? 'text-[#ECE2D0]'
        : telemetry.availabilityPct >= 95
          ? 'text-[#F1AA1C]'
          : 'text-[#DC3C32]';

  const hasBudget = mission.budgetPerHour > 0;
  const budgetRatio = hasBudget
    ? telemetry.costPerHour / mission.budgetPerHour
    : 0;
  const overBudget = hasBudget && telemetry.costPerHour > mission.budgetPerHour;
  const costTone = overBudget
    ? 'text-[#DC3C32]'
    : budgetRatio > 0.85
      ? 'text-[#F1AA1C]'
      : 'text-[#ECE2D0]';

  const gradeStyle = GRADE_PILL_STYLES[telemetry.overallGrade];
  const spofCount = telemetry.spofNodes.length;
  const hasChaos = state.activeChaos.length > 0;

  const sustainPct =
    !state.missionComplete &&
    mission.sustainSeconds > 0 &&
    state.sustainProgressSec > 0
      ? Math.min(100, (state.sustainProgressSec / mission.sustainSeconds) * 100)
      : 0;

  return (
    <header className="h-14 bg-[#14161B] border-b border-[#2B2F3A] w-full px-2.5 2xl:px-3 flex items-center justify-between gap-1.5 2xl:gap-2 select-none shrink-0 relative z-30">
      {/* Razor-thin 2px ARC Raiders 4-color retro cassette signal stripe */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] arc-stripes"
        aria-hidden="true"
      />

      {/* Left: STRATA Wordmark + Mission Selector */}
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        <div
          className="flex items-center gap-1.5 shrink-0"
          title="STRATA — System Design City"
        >
          <StrataLogoMark />
          <span className="font-display font-bold uppercase tracking-[0.18em] text-[14px] text-[#ECE2D0] leading-none">
            STRATA
          </span>
        </div>

        <div className="h-5 w-px bg-[#2B2F3A] shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={onOpenCampaign}
          title={`${mission.code} ${mission.title} — ${mission.subtitle} (Click to switch campaign mission)`}
          className="group relative overflow-hidden h-8 px-2 rounded-[3px] bg-[#1C1F27] hover:bg-[#232732] border border-[#303542] hover:border-[#F1AA1C]/70 flex items-center gap-1.5 transition-colors cursor-pointer max-w-[176px] xl:max-w-[192px] 2xl:max-w-[235px]"
        >
          <span
            className={`font-mono-tech text-[10px] font-bold px-1.5 py-0.5 rounded-[2px] border leading-none shrink-0 ${
              MISSION_ACT_BADGE[mission.act]
            }`}
          >
            {mission.code}
          </span>
          <span className="font-display text-[13px] font-semibold tracking-wide text-[#ECE2D0] truncate">
            {mission.title}
          </span>

          {state.missionComplete ? (
            <CheckCircle2
              className="w-3.5 h-3.5 text-[#4FB26B] shrink-0"
              aria-label="Mission complete"
            />
          ) : hasChaos ? (
            <Flame
              className="w-3.5 h-3.5 text-[#DC3C32] shrink-0"
              aria-label="Active chaos event"
            />
          ) : null}

          <ChevronDown className="w-3.5 h-3.5 text-[#8B867B] group-hover:text-[#F1AA1C] transition-colors shrink-0" />

          {sustainPct > 0 && (
            <span
              className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-[#F1AA1C] transition-[width] duration-300"
              style={{ width: `${sustainPct}%` }}
              aria-hidden="true"
            />
          )}
        </button>
      </div>

      {/* Center: The 5 Golden Telemetry Instrument Blocks */}
      <div
        className="flex items-center gap-1 2xl:gap-1.5 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Live golden telemetry signals"
      >
        {/* 1. QPS */}
        <div
          className="h-8 px-1.5 2xl:px-2 rounded-[3px] bg-[#1A1D24] border border-[#2B2F3A] flex items-center gap-1 2xl:gap-1.5 shrink-0"
          title={`Delivered ${Math.round(telemetry.deliveredQps)} QPS / Incoming ${Math.round(
            telemetry.incomingQps
          )} QPS (${Math.round(telemetry.droppedQps)} dropped)`}
        >
          <span className="text-[9px] 2xl:text-[9.5px] font-semibold tracking-[0.08em] text-[#8B867B] uppercase">
            QPS
          </span>
          <span
            className={`font-mono-tech tabular-nums text-[11px] font-semibold ${qpsTone}`}
          >
            {formatCompactQps(telemetry.deliveredQps)}
            <span className="text-[#595750] mx-0.5">/</span>
            <span className="text-[#8B867B]">
              {formatCompactQps(telemetry.incomingQps)}
            </span>
          </span>
        </div>

        {/* 2. P99 */}
        <div
          className="h-8 px-1.5 2xl:px-2 rounded-[3px] bg-[#1A1D24] border border-[#2B2F3A] flex items-center gap-1 2xl:gap-1.5 shrink-0"
          title={`Latency P50: ${Math.round(telemetry.p50LatencyMs)} ms · P99: ${Math.round(
            telemetry.p99LatencyMs
          )} ms`}
        >
          <span className="text-[9px] 2xl:text-[9.5px] font-semibold tracking-[0.08em] text-[#8B867B] uppercase">
            P99
          </span>
          <span
            className={`font-mono-tech tabular-nums text-[11px] font-semibold ${p99Tone}`}
          >
            {Math.round(telemetry.p99LatencyMs)}
            <span className="text-[10px] font-normal text-[#8B867B] ml-0.5">
              ms
            </span>
          </span>
        </div>

        {/* 3. AVAIL */}
        <div
          className="h-8 px-1.5 2xl:px-2 rounded-[3px] bg-[#1A1D24] border border-[#2B2F3A] flex items-center gap-1 2xl:gap-1.5 shrink-0"
          title={`Availability ${telemetry.availabilityPct.toFixed(3)}% (${telemetry.availabilityNines})`}
        >
          <span className="text-[9px] 2xl:text-[9.5px] font-semibold tracking-[0.08em] text-[#8B867B] uppercase">
            AVAIL
          </span>
          <span
            className={`font-mono-tech tabular-nums text-[11px] font-semibold ${availTone}`}
          >
            {telemetry.availabilityNines}
          </span>
        </div>

        {/* 4. COST */}
        <div
          className={`h-8 px-1.5 2xl:px-2 rounded-[3px] border flex items-center gap-1 2xl:gap-1.5 shrink-0 ${
            overBudget
              ? 'bg-[#251618] border-[#DC3C32]'
              : 'bg-[#1A1D24] border-[#2B2F3A]'
          }`}
          title={
            hasBudget
              ? `Infrastructure cost: $${telemetry.costPerHour.toFixed(2)}/hr (Budget: $${mission.budgetPerHour}/hr)`
              : `Infrastructure cost: $${telemetry.costPerHour.toFixed(2)}/hr`
          }
        >
          <span className="text-[9px] 2xl:text-[9.5px] font-semibold tracking-[0.08em] text-[#8B867B] uppercase">
            COST
          </span>
          <span
            className={`font-mono-tech tabular-nums text-[11px] font-semibold ${costTone}`}
          >
            ${formatCost(telemetry.costPerHour)}
            {hasBudget && (
              <>
                <span className="text-[#595750] mx-0.5">/</span>
                <span className="text-[#8B867B]">
                  ${formatCost(mission.budgetPerHour)}
                </span>
              </>
            )}
            <span className="text-[9.5px] font-normal text-[#8B867B] ml-0.5">
              /hr
            </span>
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
          className={`relative h-8 px-2 2xl:px-2.5 rounded-[3px] border flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
            showTriangleOverlay
              ? 'bg-[#242119] border-[#F1AA1C]'
              : 'bg-[#1A1D24] border-[#2B2F3A] hover:border-[#494F60] hover:bg-[#20242E]'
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
          <span className="hidden xl:inline-flex 2xl:hidden items-center gap-0.5 font-mono-tech tabular-nums text-[10px] text-[#B8B0A2]">
            <span className="text-[#595750] mr-0.5">·</span>
            <span className="text-[#ECE2D0] font-semibold">
              {Math.round(telemetry.reliabilityScore)}
            </span>
            <span className="text-[#595750]">/</span>
            <span className="text-[#ECE2D0] font-semibold">
              {Math.round(telemetry.availabilityScore)}
            </span>
            <span className="text-[#595750]">/</span>
            <span className="text-[#ECE2D0] font-semibold">
              {Math.round(telemetry.scalabilityScore)}
            </span>
          </span>

          {/* Full labeled breakdown on 1536px+ (2xl) */}
          <span className="hidden 2xl:inline-flex items-center gap-1 font-mono-tech tabular-nums text-[10.5px] text-[#B8B0A2]">
            <span className="text-[#595750]">·</span>
            <span className="text-[#8B867B]">Rel</span>
            <span className="text-[#ECE2D0] font-semibold">
              {Math.round(telemetry.reliabilityScore)}
            </span>
            <span className="text-[#595750]">·</span>
            <span className="text-[#8B867B]">Avl</span>
            <span className="text-[#ECE2D0] font-semibold">
              {Math.round(telemetry.availabilityScore)}
            </span>
            <span className="text-[#595750]">·</span>
            <span className="text-[#8B867B]">Scl</span>
            <span className="text-[#ECE2D0] font-semibold">
              {Math.round(telemetry.scalabilityScore)}
            </span>
          </span>

          {spofCount > 0 && (
            <span
              className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#F1AA1C] border border-[#14161B]"
              aria-label={`${spofCount} single point of failure warnings`}
            />
          )}
        </button>
      </div>

      {/* Right: Cloud Stack Switcher + Simulation Transport Controls */}
      <div className="flex items-center gap-1.5 2xl:gap-2 shrink-0">
        {/* Cloud Stack Switcher: Solid Hardware Segmented Strip */}
        <div
          role="group"
          aria-label="Cloud provider stack"
          className="flex items-center gap-0.5 p-0.5 rounded-[3px] bg-[#101216] border border-[#2B2F3A]"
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
                className={`h-7 px-1.5 2xl:px-2 rounded-[2px] border font-mono-tech text-[10.5px] tracking-tight transition-colors cursor-pointer whitespace-nowrap flex items-center ${
                  active
                    ? 'bg-[#F1AA1C] border-[#F1AA1C] text-[#111216] font-bold'
                    : 'border-transparent text-[#8B867B] font-semibold hover:text-[#ECE2D0] hover:bg-[#1C1F27]'
                }`}
              >
                <span>{provider.shortName}</span>
              </button>
            );
          })}
        </div>

        {/* Simulation Transport Controls */}
        <div
          role="group"
          aria-label="Simulation transport controls"
          className="flex items-center gap-0.5 p-0.5 rounded-[3px] bg-[#101216] border border-[#2B2F3A]"
        >
          {/* Pause / Play */}
          <button
            type="button"
            onClick={onToggleRunning}
            aria-label={state.running ? 'Pause simulation' : 'Play simulation'}
            title={
              state.running
                ? 'Pause simulation (Space)'
                : 'Resume simulation (Space)'
            }
            className={`h-7 w-7 rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
              state.running
                ? 'bg-[#1B1E25] border-[#2E3340] text-[#4FB26B] hover:bg-[#232732] hover:border-[#4FB26B]/60'
                : 'bg-[#F1AA1C] border-[#F1AA1C] text-[#111216] hover:bg-[#F5B93B]'
            }`}
          >
            {state.running ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
            )}
          </button>

          <div className="h-4 w-px bg-[#2B2F3A] mx-0.5" aria-hidden="true" />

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
                className={`h-7 px-1.5 rounded-[2px] border font-mono-tech tabular-nums text-[10.5px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#ECE2D0] border-[#ECE2D0] text-[#111216] font-bold'
                    : 'border-transparent text-[#8B867B] font-semibold hover:text-[#ECE2D0] hover:bg-[#1C1F27]'
                }`}
              >
                {speed}x
              </button>
            );
          })}

          <div className="h-4 w-px bg-[#2B2F3A] mx-0.5" aria-hidden="true" />

          {/* Sound Mute Toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={
              soundEnabled ? 'Mute sound effects' : 'Enable sound effects'
            }
            title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className={`h-7 w-7 rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
              soundEnabled
                ? 'border-transparent text-[#ECE2D0] hover:bg-[#1C1F27]'
                : 'border-transparent text-[#66635B] hover:text-[#B8B0A2] hover:bg-[#1C1F27]'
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
