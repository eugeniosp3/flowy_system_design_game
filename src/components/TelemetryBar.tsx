import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Flame,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CLOUD_PROVIDERS, CLOUD_PROVIDER_LIST } from '../data/cloudProviders';
import type {
  CloudProviderId,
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
  onOpenDebrief?: () => void;
}

type Grade = TelemetrySnapshot['overallGrade'];

const GRADE_STYLES: Record<Grade, { stroke: string; text: string }> = {
  S: {
    stroke: '#D8FF00',
    text: 'text-[#D8FF00]',
  },
  A: {
    stroke: '#22E584',
    text: 'text-[#22E584]',
  },
  B: {
    stroke: '#00E5FF',
    text: 'text-[#00E5FF]',
  },
  C: {
    stroke: '#FFD000',
    text: 'text-[#FFD000]',
  },
  D: {
    stroke: '#FF7A00',
    text: 'text-[#FF7A00]',
  },
  F: {
    stroke: '#FF2E4C',
    text: 'text-[#FF2E4C]',
  },
};

const CLOUD_SWATCH: Record<CloudProviderId, string> = {
  generic: '#F4F6F9',
  aws: '#FF9900',
  gcp: '#00E5FF',
  azure: '#3B9BFF',
  'vercel-supabase': '#22E584',
};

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
  active: boolean;
}

const MiniTriangleGlyph: React.FC<MiniTriangleGlyphProps> = ({
  rel,
  avl,
  scl,
  stroke,
  active,
}) => {
  const cx = 8;
  const cy = 9;
  const r = 6.5;

  const pt = (score: number, angleDeg: number) => {
    const clamped = Math.max(
      0.2,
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
  const activeStroke = active ? '#090A0D' : stroke;

  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      className="shrink-0"
      aria-hidden="true"
    >
      <polygon
        points={outer}
        fill={active ? 'none' : '#090A0D'}
        stroke={active ? '#090A0D' : '#3D4457'}
        strokeOpacity={active ? '0.4' : '1'}
        strokeWidth="1"
      />
      <polygon
        points={inner}
        fill={activeStroke}
        fillOpacity={active ? '0.28' : '0.22'}
        stroke={activeStroke}
        strokeWidth="1.35"
        strokeLinejoin="miter"
      />
    </svg>
  );
};

/** Minimalist Marathon-inspired geometric STRATA emblem */
const MarathonLogoMark: React.FC = () => (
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
      fill="#090A0D"
      stroke="#282D3A"
      strokeWidth="1"
    />
    {/* Upper Acid Volt strata block */}
    <rect x="3" y="3.5" width="14" height="3" fill="#D8FF00" />
    {/* Mid optical white split bar */}
    <rect x="3" y="8.5" width="9.5" height="3" fill="#F4F6F9" />
    <rect x="14" y="8.5" width="3" height="3" fill="#00E5FF" />
    {/* Base geometric datum bar */}
    <rect x="3" y="13.5" width="6" height="3" fill="#F4F6F9" />
    <rect x="10.5" y="13.5" width="6.5" height="3" fill="#282D3A" />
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
  onOpenDebrief,
}) => {
  const [cloudMenuOpen, setCloudMenuOpen] = useState(false);
  const cloudDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!cloudMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        cloudDropdownRef.current &&
        !cloudDropdownRef.current.contains(event.target as Node)
      ) {
        setCloudMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setCloudMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [cloudMenuOpen]);

  const { telemetry } = state;

  // Semantic signal colors for the Golden Telemetry Strip
  const deliveryRatio =
    telemetry.incomingQps > 0
      ? telemetry.deliveredQps / telemetry.incomingQps
      : 1;
  const qpsTone =
    deliveryRatio >= 0.95
      ? 'text-[#F4F6F9]'
      : deliveryRatio >= 0.8
        ? 'text-[#FFD000]'
        : 'text-[#FF2E4C]';

  const p99Tone =
    telemetry.p99LatencyMs <= 90
      ? 'text-[#22E584]'
      : telemetry.p99LatencyMs <= 180
        ? 'text-[#F4F6F9]'
        : telemetry.p99LatencyMs <= 350
          ? 'text-[#FFD000]'
          : 'text-[#FF2E4C]';

  const availTone =
    telemetry.availabilityPct >= 99.9
      ? 'text-[#22E584]'
      : telemetry.availabilityPct >= 99
        ? 'text-[#F4F6F9]'
        : telemetry.availabilityPct >= 95
          ? 'text-[#FFD000]'
          : 'text-[#FF2E4C]';

  const hasBudget = mission.budgetPerHour > 0;
  const budgetRatio = hasBudget
    ? telemetry.costPerHour / mission.budgetPerHour
    : 0;
  const overBudget = hasBudget && telemetry.costPerHour > mission.budgetPerHour;
  const costTone = overBudget
    ? 'text-[#FF2E4C]'
    : budgetRatio > 0.85
      ? 'text-[#FFD000]'
      : 'text-[#F4F6F9]';

  const gradeStyle = GRADE_STYLES[telemetry.overallGrade];
  const spofCount = telemetry.spofNodes.length;
  const hasChaos = state.activeChaos.length > 0;

  const sustainPct =
    !state.missionComplete &&
    mission.sustainSeconds > 0 &&
    state.sustainProgressSec > 0
      ? Math.min(100, (state.sustainProgressSec / mission.sustainSeconds) * 100)
      : 0;

  const activeProvider = CLOUD_PROVIDERS[state.cloudProvider];
  const activeCloudColor = CLOUD_SWATCH[state.cloudProvider];

  const handleCycleSpeed = () => {
    const nextSpeed: 1 | 2 | 4 =
      state.speed === 1 ? 2 : state.speed === 2 ? 4 : 1;
    onChangeSpeed(nextSpeed);
  };

  return (
    <header className="h-12 bg-[#111318] border-b border-[#282D3A] w-full px-3 2xl:px-4 flex items-center justify-between gap-3 select-none shrink-0 relative z-30">
      {/* Crisp 2px Marathon graphic signal bar */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] marathon-signal-bar"
        aria-hidden="true"
      />

      {/* Left Zone: Geometric Logo + STRATA | Rule | Mission Picker */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <div
          className="flex items-center gap-2 shrink-0"
          title="STRATA — System Design City"
        >
          <MarathonLogoMark />
          <span
            className="font-display font-bold uppercase tracking-[0.22em] text-[13.5px] text-[#F4F6F9] leading-none"
            style={{
              fontFamily: "'Space Grotesk', var(--font-display), sans-serif",
            }}
          >
            STRATA
          </span>
        </div>

        <div className="h-4 w-px bg-[#282D3A] shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={onOpenCampaign}
          title={`${mission.code} ${mission.title} — ${mission.subtitle} (Click to switch mission)`}
          className="group relative overflow-hidden h-8 px-2.5 rounded-[2px] bg-[#181B22] hover:bg-[#1F232C] border border-[#282D3A] hover:border-[#D8FF00] flex items-center gap-2 transition-colors cursor-pointer max-w-[162px] xl:max-w-[208px] 2xl:max-w-[250px]"
        >
          <span className="font-mono-tech text-[10.5px] font-bold tracking-[0.1em] text-[#D8FF00] leading-none shrink-0">
            {mission.code}
          </span>

          <span className="font-display text-[12.5px] font-semibold tracking-[0.02em] text-[#F4F6F9] truncate">
            {mission.title}
          </span>

          {state.missionComplete ? (
            <CheckCircle2
              className="w-3.5 h-3.5 text-[#22E584] shrink-0"
              aria-label="Mission complete"
            />
          ) : hasChaos ? (
            <Flame
              className="w-3.5 h-3.5 text-[#FF2E4C] shrink-0"
              aria-label="Active chaos event"
            />
          ) : null}

          <ChevronDown className="w-3.5 h-3.5 text-[#5E6678] group-hover:text-[#D8FF00] transition-colors shrink-0 ml-auto" />

          {/* Subtle 2px bottom sustain bar */}
          {sustainPct > 0 ? (
            <span
              className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-[#D8FF00] transition-[width] duration-300"
              style={{ width: `${sustainPct}%` }}
              aria-hidden="true"
            />
          ) : state.missionComplete ? (
            <span
              className="pointer-events-none absolute bottom-0 inset-x-0 h-[2px] bg-[#22E584]/80"
              aria-hidden="true"
            />
          ) : null}
        </button>
      </div>

      {/* Center Zone: Unboxed Swiss Telemetry Strip + Compact DDIA Grade Trigger */}
      <div
        className="flex items-center gap-2 xl:gap-3.5 2xl:gap-5 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Live golden telemetry signals"
      >
        {/* QPS */}
        <div
          className="flex items-baseline gap-1.5 shrink-0"
          title={`Delivered ${Math.round(telemetry.deliveredQps)} QPS / Incoming ${Math.round(
            telemetry.incomingQps
          )} QPS (${Math.round(telemetry.droppedQps)} dropped)`}
        >
          <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-[#5E6678]">
            QPS
          </span>
          <span
            className={`font-mono-tech tabular-nums text-[12px] font-semibold leading-none ${qpsTone}`}
          >
            {formatCompactQps(telemetry.deliveredQps)}
            <span className="text-[#5E6678] mx-0.5 font-normal">/</span>
            <span className="text-[#9BA3B5] font-medium">
              {formatCompactQps(telemetry.incomingQps)}
            </span>
          </span>
        </div>

        <div className="h-4 w-px bg-[#282D3A] shrink-0" aria-hidden="true" />

        {/* P99 */}
        <div
          className="flex items-baseline gap-1.5 shrink-0"
          title={`Latency P50: ${Math.round(telemetry.p50LatencyMs)} ms · P99: ${Math.round(
            telemetry.p99LatencyMs
          )} ms`}
        >
          <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-[#5E6678]">
            P99
          </span>
          <span
            className={`font-mono-tech tabular-nums text-[12px] font-semibold leading-none ${p99Tone}`}
          >
            {Math.round(telemetry.p99LatencyMs)}
            <span className="text-[10px] font-normal text-[#5E6678] ml-0.5">
              ms
            </span>
          </span>
        </div>

        <div className="h-4 w-px bg-[#282D3A] shrink-0" aria-hidden="true" />

        {/* AVAIL */}
        <div
          className="flex items-baseline gap-1.5 shrink-0"
          title={`Availability ${telemetry.availabilityPct.toFixed(3)}% (${telemetry.availabilityNines})`}
        >
          <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-[#5E6678]">
            AVAIL
          </span>
          <span
            className={`font-mono-tech tabular-nums text-[12px] font-semibold leading-none ${availTone}`}
          >
            {telemetry.availabilityNines}
          </span>
        </div>

        <div className="h-4 w-px bg-[#282D3A] shrink-0" aria-hidden="true" />

        {/* COST */}
        <div
          className="flex items-baseline gap-1.5 shrink-0"
          title={
            hasBudget
              ? `Infrastructure cost: $${telemetry.costPerHour.toFixed(2)}/hr (Budget: $${mission.budgetPerHour}/hr)`
              : `Infrastructure cost: $${telemetry.costPerHour.toFixed(2)}/hr`
          }
        >
          <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-[#5E6678]">
            COST
          </span>
          <span
            className={`font-mono-tech tabular-nums text-[12px] font-semibold leading-none ${costTone}`}
          >
            ${formatCost(telemetry.costPerHour)}
            {hasBudget && (
              <>
                <span className="text-[#5E6678] mx-0.5 font-normal">/</span>
                <span className="text-[#9BA3B5] font-medium">
                  ${formatCost(mission.budgetPerHour)}
                </span>
              </>
            )}
          </span>
        </div>

        <div className="h-4 w-px bg-[#282D3A] shrink-0" aria-hidden="true" />

        {/* Compact DDIA Grade Trigger */}
        <button
          type="button"
          onClick={onToggleTriangleOverlay}
          aria-pressed={showTriangleOverlay}
          aria-expanded={showTriangleOverlay}
          title={`DDIA Triangle · Reliability ${Math.round(
            telemetry.reliabilityScore
          )} · Availability ${Math.round(
            telemetry.availabilityScore
          )} · Scalability ${Math.round(
            telemetry.scalabilityScore
          )}${spofCount > 0 ? ` · ${spofCount} SPOF warning${spofCount > 1 ? 's' : ''}` : ''} (Click to toggle radar)`}
          className={`relative h-8 px-2.5 rounded-[2px] border flex items-center gap-2 transition-colors cursor-pointer shrink-0 ${
            showTriangleOverlay
              ? 'bg-[#D8FF00] border-[#D8FF00] text-[#090A0D]'
              : 'bg-[#181B22] border-[#282D3A] hover:border-[#D8FF00] hover:bg-[#1F232C]'
          }`}
        >
          <MiniTriangleGlyph
            rel={telemetry.reliabilityScore}
            avl={telemetry.availabilityScore}
            scl={telemetry.scalabilityScore}
            stroke={gradeStyle.stroke}
            active={showTriangleOverlay}
          />

          <span
            className={`font-mono-tech tabular-nums text-[11px] font-bold uppercase tracking-[0.08em] leading-none ${
              showTriangleOverlay ? 'text-[#090A0D]' : gradeStyle.text
            }`}
          >
            GRADE {telemetry.overallGrade}
          </span>

          {spofCount > 0 && (
            <span
              className={`w-1.5 h-1.5 rounded-full bg-[#FFD000] shrink-0 ${
                showTriangleOverlay ? 'ring-1 ring-[#090A0D]' : ''
              }`}
              aria-label={`${spofCount} single point of failure warnings`}
            />
          )}
        </button>
      </div>

      {/* Right Zone: Cloud Dropdown + Docked Debrief + Compact Transport */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Single Cloud Stack Dropdown */}
        <div ref={cloudDropdownRef} className="relative">
          <button
            type="button"
            onClick={() => setCloudMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={cloudMenuOpen}
            title={`Active Cloud Stack: ${activeProvider.name} — Click to switch`}
            className={`h-8 px-2.5 rounded-[2px] bg-[#181B22] hover:bg-[#1F232C] border flex items-center gap-2 transition-colors cursor-pointer ${
              cloudMenuOpen
                ? 'border-[#D8FF00]'
                : 'border-[#282D3A] hover:border-[#3D4457]'
            }`}
          >
            <span
              className="w-1.5 h-1.5 rounded-[1px] shrink-0"
              style={{ backgroundColor: activeCloudColor }}
              aria-hidden="true"
            />
            <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F4F6F9] leading-none whitespace-nowrap">
              {activeProvider.shortName}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 shrink-0 ${
                cloudMenuOpen
                  ? 'rotate-180 text-[#D8FF00]'
                  : 'text-[#5E6678]'
              }`}
            />
          </button>

          {cloudMenuOpen && (
            <div
              role="menu"
              aria-label="Select cloud provider stack"
              className="absolute right-0 top-[calc(100%+6px)] w-64 bg-[#111318] border border-[#3D4457] rounded-[2px] z-50 shadow-[0_14px_32px_rgba(0,0,0,0.75)] overflow-hidden"
            >
              <div className="px-3 py-1.5 bg-[#090A0D] border-b border-[#282D3A] flex items-center justify-between">
                <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.14em] text-[#5E6678]">
                  SYS // CLOUD STACK
                </span>
                <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#D8FF00]">
                  {activeProvider.shortName}
                </span>
              </div>

              <div className="divide-y divide-[#282D3A]">
                {CLOUD_PROVIDER_LIST.map((provider) => {
                  const active = provider.id === state.cloudProvider;
                  const swatch = CLOUD_SWATCH[provider.id];
                  return (
                    <button
                      key={provider.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => {
                        onChangeCloud(provider.id);
                        setCloudMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer border-l-2 ${
                        active
                          ? 'bg-[#181B22] border-l-[#D8FF00]'
                          : 'bg-[#111318] border-l-transparent hover:bg-[#181B22]'
                      }`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-[1px] shrink-0 mt-1.5"
                        style={{ backgroundColor: swatch }}
                        aria-hidden="true"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-[12px] font-semibold text-[#F4F6F9] leading-tight truncate">
                            {provider.name}
                          </span>
                          <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.08em] text-[#5E6678] shrink-0">
                            {provider.shortName}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-[#9BA3B5] truncate leading-snug mt-0.5">
                          {provider.philosophy}
                        </p>
                      </div>

                      {active && (
                        <Check
                          className="w-3.5 h-3.5 text-[#D8FF00] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Docked Debrief Button (optional, backwards-compatible) */}
        {onOpenDebrief && (
          <button
            type="button"
            onClick={onOpenDebrief}
            title="Open Staff Architecture Debrief & Capacity Estimator"
            className={`group h-8 px-2.5 rounded-[2px] border bg-[#181B22] hover:bg-[#1F232C] hover:border-[#D8FF00] text-[#F4F6F9] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
              state.missionComplete
                ? 'border-[#22E584]'
                : 'border-[#282D3A]'
            }`}
          >
            <ClipboardList
              className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                state.missionComplete
                  ? 'text-[#22E584]'
                  : 'text-[#9BA3B5] group-hover:text-[#D8FF00]'
              }`}
            />
            <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.08em] text-[#F4F6F9] leading-none whitespace-nowrap">
              Debrief
            </span>
          </button>
        )}

        <div className="h-4 w-px bg-[#282D3A] shrink-0" aria-hidden="true" />

        {/* Compact Simulation Transport */}
        <div
          role="group"
          aria-label="Simulation transport controls"
          className="flex items-center gap-1 shrink-0"
        >
          {/* Play / Pause */}
          <button
            type="button"
            onClick={onToggleRunning}
            aria-label={state.running ? 'Pause simulation' : 'Play simulation'}
            title={
              state.running
                ? 'Pause simulation (Space)'
                : 'Resume simulation (Space)'
            }
            className={`w-8 h-8 rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
              state.running
                ? 'bg-[#181B22] border-[#282D3A] text-[#F4F6F9] hover:bg-[#1F232C] hover:border-[#3D4457]'
                : 'bg-[#D8FF00] border-[#D8FF00] text-[#090A0D] hover:bg-[#E4FF4D]'
            }`}
          >
            {state.running ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
            )}
          </button>

          {/* Single Click-to-Cycle Speed (1x -> 2x -> 4x) */}
          <button
            type="button"
            onClick={handleCycleSpeed}
            aria-label={`Simulation speed ${state.speed}x, click to cycle`}
            title={`Simulation speed ${state.speed}x — click to cycle (1x → 2x → 4x)`}
            className={`h-8 px-2.5 min-w-[42px] rounded-[2px] border bg-[#181B22] hover:bg-[#1F232C] font-mono-tech tabular-nums text-[11px] font-bold tracking-[0.04em] flex items-center justify-center transition-colors cursor-pointer ${
              state.speed > 1
                ? 'border-[#D8FF00]/50 text-[#D8FF00] hover:border-[#D8FF00]'
                : 'border-[#282D3A] text-[#F4F6F9] hover:border-[#3D4457]'
            }`}
          >
            {state.speed}x
          </button>

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={
              soundEnabled ? 'Mute sound effects' : 'Enable sound effects'
            }
            title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className={`w-8 h-8 rounded-[2px] border bg-[#181B22] hover:bg-[#1F232C] border-[#282D3A] hover:border-[#3D4457] flex items-center justify-center transition-colors cursor-pointer ${
              soundEnabled
                ? 'text-[#F4F6F9]'
                : 'text-[#5E6678] hover:text-[#9BA3B5]'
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
