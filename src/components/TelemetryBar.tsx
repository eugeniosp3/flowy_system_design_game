import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Flame,
  List,
  Pause,
  Play,
  SlidersHorizontal,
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
  isSyllabusOpen?: boolean;
  isCleared?: boolean;
  onToggleTriangleOverlay: () => void;
  onChangeCloud: (cloud: CloudProviderId) => void;
  onToggleRunning: () => void;
  onChangeSpeed: (speed: 1 | 2 | 4) => void;
  onToggleSound: () => void;
  onOpenCampaign: () => void;
  onOpenDebrief?: () => void;
  onToggleChaos?: () => void;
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

function getCloudTriggerLabel(id: CloudProviderId): string {
  if (id === 'generic') return 'Standard';
  return CLOUD_PROVIDERS[id].shortName;
}

function getCloudMenuName(id: CloudProviderId): string {
  if (id === 'generic') return 'Standard (DDIA Core)';
  return CLOUD_PROVIDERS[id].name;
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
  isSyllabusOpen = false,
  isCleared = false,
  onToggleTriangleOverlay,
  onChangeCloud,
  onToggleRunning,
  onChangeSpeed,
  onToggleSound,
  onOpenCampaign,
  onOpenDebrief,
  onToggleChaos,
}) => {
  const [cloudMenuOpen, setCloudMenuOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const cloudDropdownRef = useRef<HTMLDivElement>(null);
  const toolsDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!cloudMenuOpen && !toolsMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        cloudMenuOpen &&
        cloudDropdownRef.current &&
        !cloudDropdownRef.current.contains(target)
      ) {
        setCloudMenuOpen(false);
      }
      if (
        toolsMenuOpen &&
        toolsDropdownRef.current &&
        !toolsDropdownRef.current.contains(target)
      ) {
        setToolsMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setCloudMenuOpen(false);
        setToolsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [cloudMenuOpen, toolsMenuOpen]);

  const { telemetry } = state;
  const isEmptyUnwired =
    telemetry.deliveredQps === 0 && state.edges.length === 0;

  // Semantic signal colors for the Golden Telemetry Strip
  const deliveryRatio =
    telemetry.incomingQps > 0
      ? telemetry.deliveredQps / telemetry.incomingQps
      : 1;
  const qpsTone = isEmptyUnwired
    ? 'text-[#9BA3B4]'
    : deliveryRatio >= 0.95
      ? 'text-[#F4F6F9]'
      : deliveryRatio >= 0.8
        ? 'text-[#FFD000]'
        : 'text-[#FF2E4C]';

  const p99Tone = isEmptyUnwired
    ? 'text-[#9BA3B4]'
    : telemetry.p99LatencyMs <= 90
      ? 'text-[#22E584]'
      : telemetry.p99LatencyMs <= 180
        ? 'text-[#F4F6F9]'
        : telemetry.p99LatencyMs <= 350
          ? 'text-[#FFD000]'
          : 'text-[#FF2E4C]';

  const availTone = isEmptyUnwired
    ? 'text-[#9BA3B4]'
    : telemetry.availabilityPct >= 99.9
      ? 'text-[#22E584]'
      : telemetry.availabilityPct >= 99
        ? 'text-[#F4F6F9]'
        : telemetry.availabilityPct >= 95
          ? 'text-[#FFD000]'
          : 'text-[#FF2E4C]';

  const hasBudget = mission.act !== 'sandbox' && mission.budgetPerHour > 0;
  const budgetRatio = hasBudget
    ? telemetry.costPerHour / mission.budgetPerHour
    : 0;
  const overBudget = hasBudget && telemetry.costPerHour > mission.budgetPerHour;
  const costTone = overBudget
    ? 'text-[#FF2E4C]'
    : budgetRatio > 0.85
      ? 'text-[#FFD000]'
      : isEmptyUnwired
        ? 'text-[#9BA3B4]'
        : 'text-[#F4F6F9]';

  const gradeStyle = GRADE_STYLES[telemetry.overallGrade];
  const spofCount = telemetry.spofNodes.length;
  const hasChaos = state.activeChaos.length > 0;
  const missionCleared = Boolean(isCleared || state.missionComplete);
  const showGradePill = mission.order >= 3;
  const showTopReportButton =
    Boolean(onOpenDebrief) &&
    !(mission.act === 'foundations' && !isCleared && !state.missionComplete);

  const sustainPct =
    !state.missionComplete &&
    mission.sustainSeconds > 0 &&
    state.sustainProgressSec > 0
      ? Math.min(100, (state.sustainProgressSec / mission.sustainSeconds) * 100)
      : 0;

  const activeCloudColor = CLOUD_SWATCH[state.cloudProvider];
  const activeCloudTriggerLabel = getCloudTriggerLabel(state.cloudProvider);
  const activeCloudMenuName = getCloudMenuName(state.cloudProvider);

  const handleCycleSpeed = () => {
    const nextSpeed: 1 | 2 | 4 =
      state.speed === 1 ? 2 : state.speed === 2 ? 4 : 1;
    onChangeSpeed(nextSpeed);
  };

  return (
    <header className="h-12 bg-[#111318] border-b border-[#282D3A] w-full px-3 2xl:px-4 flex items-center justify-between gap-2.5 2xl:gap-3 select-none shrink-0 relative z-30">
      {/* Crisp 2px Marathon graphic signal bar */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] marathon-signal-bar"
        aria-hidden="true"
      />

      {/* Left Zone: Geometric Logo + STRATA | Rule | Unified Syllabus Toggle */}
      <div className="flex items-center gap-2.5 2xl:gap-3 min-w-0 shrink-0">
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
          aria-expanded={Boolean(isSyllabusOpen)}
          title="Open course syllabus"
          className={`group relative overflow-hidden h-8 px-2.5 rounded-[2px] border flex items-center gap-1.5 transition-colors cursor-pointer max-w-[178px] xl:max-w-[202px] 2xl:max-w-[252px] ${
            isSyllabusOpen
              ? 'bg-[#1F232C] border-[#D8FF00]'
              : 'bg-[#181B22] hover:bg-[#1F232C] border-[#282D3A] hover:border-[#D8FF00]'
          }`}
        >
          <List
            className={`w-3.5 h-3.5 shrink-0 transition-colors ${
              isSyllabusOpen
                ? 'text-[#D8FF00]'
                : 'text-[#9BA3B4] group-hover:text-[#D8FF00]'
            }`}
            aria-hidden="true"
          />

          <span className="font-mono-tech text-[10.5px] font-bold tracking-[0.08em] text-[#D8FF00] leading-none shrink-0">
            {mission.code}
          </span>

          <span
            className="text-[#5E6678] text-[11px] leading-none shrink-0"
            aria-hidden="true"
          >
            ·
          </span>

          <span className="font-display text-[12.5px] font-semibold tracking-[0.01em] text-[#F4F6F9] truncate">
            {mission.title}
          </span>

          {hasChaos ? (
            <Flame
              className="w-3.5 h-3.5 text-[#FF2E4C] shrink-0"
              aria-label="Active chaos event"
            />
          ) : missionCleared ? (
            <CheckCircle2
              className="w-3.5 h-3.5 text-[#22E584] shrink-0"
              aria-label="Mission complete"
            />
          ) : null}

          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 shrink-0 ml-auto ${
              isSyllabusOpen
                ? 'rotate-180 text-[#D8FF00]'
                : 'text-[#5E6678] group-hover:text-[#D8FF00]'
            }`}
          />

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

      {/* Center Zone: Unboxed Swiss Telemetry Strip + Progressive Grade Pill */}
      <div
        className="flex items-center gap-2 xl:gap-2.5 2xl:gap-4 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Live golden telemetry signals"
      >
        {/* QPS */}
        <div
          className="flex items-baseline gap-1.5 shrink-0"
          title={
            isEmptyUnwired
              ? `Requests per second — wire nodes to route ${Math.round(
                  telemetry.incomingQps
                )} incoming QPS`
              : `Requests per second — ${Math.round(
                  telemetry.deliveredQps
                )} delivered of ${Math.round(
                  telemetry.incomingQps
                )} incoming (${Math.round(telemetry.droppedQps)} dropped)`
          }
        >
          <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-[#5E6678]">
            QPS
          </span>
          <span
            className={`font-mono-tech tabular-nums text-[12px] font-semibold leading-none ${qpsTone}`}
          >
            {formatCompactQps(telemetry.deliveredQps)}
            <span className="text-[#5E6678] mx-0.5 font-normal">/</span>
            <span className="text-[#9BA3B4] font-medium">
              {formatCompactQps(telemetry.incomingQps)}
            </span>
          </span>
        </div>

        <div className="h-4 w-px bg-[#282D3A] shrink-0" aria-hidden="true" />

        {/* P99 */}
        <div
          className="flex items-baseline gap-1.5 shrink-0"
          title={
            isEmptyUnwired
              ? '99th-percentile latency — awaiting connected traffic'
              : `99th-percentile latency — P99: ${Math.round(
                  telemetry.p99LatencyMs
                )} ms · P50: ${Math.round(telemetry.p50LatencyMs)} ms`
          }
        >
          <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-[#5E6678]">
            P99
          </span>
          <span
            className={`font-mono-tech tabular-nums text-[12px] font-semibold leading-none ${p99Tone}`}
          >
            {isEmptyUnwired ? (
              '—'
            ) : (
              <>
                {Math.round(telemetry.p99LatencyMs)}
                <span className="text-[10px] font-normal text-[#5E6678] ml-0.5">
                  ms
                </span>
              </>
            )}
          </span>
        </div>

        <div className="h-4 w-px bg-[#282D3A] shrink-0" aria-hidden="true" />

        {/* AVAIL */}
        <div
          className="flex items-baseline gap-1.5 shrink-0"
          title={
            isEmptyUnwired
              ? 'Availability — awaiting connected traffic'
              : `Availability — ${telemetry.availabilityPct.toFixed(3)}% (${
                  telemetry.availabilityNines
                })`
          }
        >
          <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-[#5E6678]">
            AVAIL
          </span>
          <span
            className={`font-mono-tech tabular-nums text-[12px] font-semibold leading-none ${availTone}`}
          >
            {isEmptyUnwired ? '—' : telemetry.availabilityNines}
          </span>
        </div>

        <div className="h-4 w-px bg-[#282D3A] shrink-0" aria-hidden="true" />

        {/* COST */}
        <div
          className="flex items-baseline gap-1.5 shrink-0"
          title={
            hasBudget
              ? `Hourly infrastructure cost — $${telemetry.costPerHour.toFixed(
                  2
                )}/hr (Budget: $${mission.budgetPerHour}/hr)`
              : `Hourly infrastructure cost — $${telemetry.costPerHour.toFixed(
                  2
                )}/hr`
          }
        >
          <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-[#5E6678]">
            COST
          </span>
          <span
            className={`font-mono-tech tabular-nums text-[12px] font-semibold leading-none ${costTone}`}
          >
            ${formatCost(telemetry.costPerHour)}
            {hasBudget ? (
              <>
                <span className="text-[#5E6678] mx-0.5 font-normal">/</span>
                <span className="text-[#9BA3B4] font-medium">
                  ${formatCost(mission.budgetPerHour)}
                </span>
              </>
            ) : (
              <span className="text-[10px] font-normal text-[#5E6678]">
                /hr
              </span>
            )}
          </span>
        </div>

        {/* Progressive DDIA Grade & Radar Pill (hidden on beginner Lessons 01–02) */}
        {showGradePill && (
          <>
            <div
              className="h-4 w-px bg-[#282D3A] shrink-0"
              aria-hidden="true"
            />

            <button
              type="button"
              onClick={onToggleTriangleOverlay}
              aria-pressed={showTriangleOverlay}
              aria-expanded={showTriangleOverlay}
              title={
                isEmptyUnwired
                  ? 'Architecture Radar — wire your nodes to compute live grade (Click to toggle)'
                  : `Architecture Radar · Reliability ${Math.round(
                      telemetry.reliabilityScore
                    )} · Availability ${Math.round(
                      telemetry.availabilityScore
                    )} · Scalability ${Math.round(
                      telemetry.scalabilityScore
                    )}${
                      spofCount > 0
                        ? ` · ${spofCount} SPOF warning${
                            spofCount > 1 ? 's' : ''
                          }`
                        : ''
                    } (Click to toggle)`
              }
              className={`relative h-8 px-2 xl:px-2.5 rounded-[2px] border flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                showTriangleOverlay
                  ? 'bg-[#D8FF00] border-[#D8FF00] text-[#090A0D]'
                  : 'bg-[#181B22] border-[#282D3A] hover:border-[#D8FF00] hover:bg-[#1F232C]'
              }`}
            >
              <MiniTriangleGlyph
                rel={isEmptyUnwired ? 0 : telemetry.reliabilityScore}
                avl={isEmptyUnwired ? 0 : telemetry.availabilityScore}
                scl={isEmptyUnwired ? 0 : telemetry.scalabilityScore}
                stroke={isEmptyUnwired ? '#5E6678' : gradeStyle.stroke}
                active={showTriangleOverlay}
              />

              <span
                className={`font-mono-tech tabular-nums text-[11px] font-bold uppercase tracking-[0.08em] leading-none whitespace-nowrap ${
                  showTriangleOverlay
                    ? 'text-[#090A0D]'
                    : isEmptyUnwired
                      ? 'text-[#5E6678]'
                      : gradeStyle.text
                }`}
              >
                {isEmptyUnwired ? 'GRADE —' : `GRADE ${telemetry.overallGrade}`}
              </span>

              {!isEmptyUnwired && spofCount > 0 && (
                <span
                  className={`w-1.5 h-1.5 rounded-full bg-[#FFD000] shrink-0 ${
                    showTriangleOverlay ? 'ring-1 ring-[#090A0D]' : ''
                  }`}
                  aria-label={`${spofCount} single point of failure warnings`}
                />
              )}
            </button>
          </>
        )}
      </div>

      {/* Right Zone: Cloud Dropdown + Progressive Report + Compact Transport + Tools */}
      <div className="flex items-center gap-1.5 2xl:gap-2 shrink-0">
        {/* Single Cloud Stack Dropdown (1 click away) */}
        <div ref={cloudDropdownRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setCloudMenuOpen((prev) => !prev);
              setToolsMenuOpen(false);
            }}
            aria-haspopup="menu"
            aria-expanded={cloudMenuOpen}
            title={`Active Cloud Stack: ${activeCloudMenuName} — Click to switch`}
            className={`h-8 px-2 2xl:px-2.5 rounded-[2px] bg-[#181B22] hover:bg-[#1F232C] border flex items-center gap-1.5 transition-colors cursor-pointer ${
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
            <span className="font-mono-tech text-[11px] font-semibold tracking-[0.04em] text-[#F4F6F9] leading-none whitespace-nowrap">
              {activeCloudTriggerLabel}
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
                  CLOUD STACK
                </span>
                <span className="font-mono-tech text-[9.5px] font-semibold tracking-[0.06em] text-[#D8FF00]">
                  {activeCloudTriggerLabel}
                </span>
              </div>

              <div className="divide-y divide-[#282D3A]">
                {CLOUD_PROVIDER_LIST.map((provider) => {
                  const active = provider.id === state.cloudProvider;
                  const swatch = CLOUD_SWATCH[provider.id];
                  const menuLabel = getCloudMenuName(provider.id);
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
                            {menuLabel}
                          </span>
                          {provider.id !== 'generic' && (
                            <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.08em] text-[#5E6678] shrink-0">
                              {provider.shortName}
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-[#9BA3B4] truncate leading-snug mt-0.5">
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

        {/* Progressive Report Button (hidden during uncompleted Foundations) */}
        {showTopReportButton && onOpenDebrief && (
          <button
            type="button"
            onClick={onOpenDebrief}
            title="Open Architecture Report & Capacity Estimator"
            className={`group h-8 px-2 2xl:px-2.5 rounded-[2px] border bg-[#181B22] hover:bg-[#1F232C] hover:border-[#D8FF00] text-[#F4F6F9] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
              state.missionComplete
                ? 'border-[#22E584]'
                : 'border-[#282D3A]'
            }`}
          >
            <ClipboardList
              className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                state.missionComplete
                  ? 'text-[#22E584]'
                  : 'text-[#9BA3B4] group-hover:text-[#D8FF00]'
              }`}
            />
            <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F4F6F9] leading-none whitespace-nowrap">
              Report
            </span>
          </button>
        )}

        <div className="h-4 w-px bg-[#282D3A] shrink-0" aria-hidden="true" />

        {/* Compact Simulation Transport + Calm Tools Overflow */}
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
            className={`h-8 px-2 min-w-[38px] rounded-[2px] border bg-[#181B22] hover:bg-[#1F232C] font-mono-tech tabular-nums text-[11px] font-bold tracking-[0.04em] flex items-center justify-center transition-colors cursor-pointer ${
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
                : 'text-[#5E6678] hover:text-[#9BA3B4]'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Calm Tools Overflow Dropdown */}
          <div ref={toolsDropdownRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setToolsMenuOpen((prev) => !prev);
                setCloudMenuOpen(false);
              }}
              aria-haspopup="menu"
              aria-expanded={toolsMenuOpen}
              aria-label="Architecture tools menu"
              title="Architecture tools"
              className={`relative w-8 h-8 rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
                toolsMenuOpen
                  ? 'bg-[#1F232C] border-[#D8FF00] text-[#D8FF00]'
                  : 'bg-[#181B22] hover:bg-[#1F232C] border-[#282D3A] hover:border-[#3D4457] text-[#9BA3B4] hover:text-[#F4F6F9]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {!showGradePill && showTriangleOverlay && (
                <span
                  className="pointer-events-none absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#D8FF00]"
                  aria-hidden="true"
                />
              )}
            </button>

            {toolsMenuOpen && (
              <div
                role="menu"
                aria-label="Architecture tools"
                className="absolute right-0 top-[calc(100%+6px)] w-48 bg-[#111318] border border-[#3D4457] rounded-[2px] z-50 shadow-[0_14px_32px_rgba(0,0,0,0.75)] overflow-hidden"
              >
                <div className="px-3 py-1.5 bg-[#090A0D] border-b border-[#282D3A]">
                  <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.14em] text-[#5E6678]">
                    TOOLS
                  </span>
                </div>

                <div className="divide-y divide-[#282D3A]">
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={showTriangleOverlay}
                    onClick={() => {
                      onToggleTriangleOverlay();
                      setToolsMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      showTriangleOverlay
                        ? 'bg-[#181B22] text-[#F4F6F9]'
                        : 'bg-[#111318] text-[#9BA3B4] hover:bg-[#181B22] hover:text-[#F4F6F9]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <MiniTriangleGlyph
                        rel={isEmptyUnwired ? 0 : telemetry.reliabilityScore}
                        avl={isEmptyUnwired ? 0 : telemetry.availabilityScore}
                        scl={isEmptyUnwired ? 0 : telemetry.scalabilityScore}
                        stroke={
                          showTriangleOverlay
                            ? '#D8FF00'
                            : isEmptyUnwired
                              ? '#5E6678'
                              : gradeStyle.stroke
                        }
                        active={false}
                      />
                      <span className="font-display text-[12px] font-medium truncate">
                        Architecture Radar
                      </span>
                    </span>
                    {showTriangleOverlay && (
                      <Check
                        className="w-3.5 h-3.5 text-[#D8FF00] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  {onOpenDebrief && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onOpenDebrief();
                        setToolsMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 flex items-center gap-2 bg-[#111318] text-[#9BA3B4] hover:bg-[#181B22] hover:text-[#F4F6F9] transition-colors cursor-pointer"
                    >
                      <ClipboardList className="w-3.5 h-3.5 text-[#9BA3B4] shrink-0" />
                      <span className="font-display text-[12px] font-medium truncate">
                        Architecture Report
                      </span>
                    </button>
                  )}

                  {onToggleChaos && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onToggleChaos();
                        setToolsMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 flex items-center justify-between gap-2 bg-[#111318] text-[#9BA3B4] hover:bg-[#181B22] hover:text-[#F4F6F9] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Flame
                          className={`w-3.5 h-3.5 shrink-0 ${
                            hasChaos ? 'text-[#FF2E4C]' : 'text-[#FF6B1A]'
                          }`}
                        />
                        <span className="font-display text-[12px] font-medium truncate">
                          Chaos Lab
                        </span>
                      </span>
                      {hasChaos && (
                        <span className="font-mono-tech tabular-nums text-[10px] font-bold text-[#FF2E4C] shrink-0">
                          {state.activeChaos.length}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default TelemetryBar;
