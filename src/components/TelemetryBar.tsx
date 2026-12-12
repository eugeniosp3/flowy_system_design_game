import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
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
  isLessonRailOpen?: boolean;
  onToggleLessonRail?: () => void;
  completedStepsCount?: number;
  totalStepsCount?: number;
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
  if (id === 'generic') return 'Standard (Universal)';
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
  isLessonRailOpen = false,
  onToggleLessonRail,
  completedStepsCount,
  totalStepsCount,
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

    const handlePointerDown = (event: PointerEvent) => {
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

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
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

  const hasStepProgress =
    typeof totalStepsCount === 'number' && totalStepsCount > 0;
  const completedSteps = completedStepsCount ?? 0;

  return (
    <header className="w-full bg-[#111318] border-b border-[#282D3A] select-none shrink-0 relative z-30 pt-[env(safe-area-inset-top,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]">
      {/* Crisp 2px Marathon graphic signal bar */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] marathon-signal-bar"
        aria-hidden="true"
      />

      <div className="w-full flex flex-col lg:flex-row lg:h-12 xl:h-[52px] 2xl:h-14 lg:items-center lg:justify-between lg:gap-2 xl:gap-2.5 lg:px-3 2xl:px-5">
        {/* Top Controls Row on < lg (unwrapped cleanly into 1-row flex at lg+) */}
        <div className="h-11 px-2.5 sm:px-3 flex items-center justify-between gap-1.5 lg:contents">
          {/* Left Zone: Geometric Logo + STRATA | Tasks Drawer Toggle (< lg) | Unified Syllabus Toggle */}
          <div className="lg:order-1 flex items-center gap-1.5 sm:gap-2 2xl:gap-3 min-w-0 flex-1 lg:flex-none lg:shrink-0">
            <div
              className="flex items-center gap-2 shrink-0"
              title="STRATA — System Design City"
            >
              <MarathonLogoMark />
              <span
                className="hidden sm:inline font-display font-bold uppercase tracking-[0.22em] text-[13.5px] text-[#F4F6F9] leading-none"
                style={{
                  fontFamily:
                    "'Space Grotesk', var(--font-display), sans-serif",
                }}
              >
                STRATA
              </span>
            </div>

            <div
              className="hidden sm:block h-4 w-px bg-[#282D3A] shrink-0"
              aria-hidden="true"
            />

            {onToggleLessonRail && (
              <button
                type="button"
                onClick={onToggleLessonRail}
                aria-expanded={Boolean(isLessonRailOpen)}
                aria-label={
                  isLessonRailOpen ? 'Close lesson tasks' : 'Open lesson tasks'
                }
                title={
                  isLessonRailOpen ? 'Close lesson tasks' : 'Open lesson tasks'
                }
                className={`lg:hidden h-9 min-w-[36px] px-2 rounded-[2px] border flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                  isLessonRailOpen
                    ? 'bg-[#1F232C] border-[#D8FF00] text-[#D8FF00]'
                    : 'bg-[#181B22] hover:bg-[#1F232C] border-[#282D3A] hover:border-[#D8FF00] text-[#F4F6F9]'
                }`}
              >
                <BookOpen
                  className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                    isLessonRailOpen ? 'text-[#D8FF00]' : 'text-[#9BA3B4]'
                  }`}
                  aria-hidden="true"
                />
                <span className="hidden min-[400px]:inline font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.06em] leading-none">
                  Tasks
                </span>
                {hasStepProgress && (
                  <span
                    className={`font-mono-tech tabular-nums text-[10.5px] font-bold leading-none ${
                      isLessonRailOpen
                        ? 'text-[#D8FF00]'
                        : completedSteps >= totalStepsCount
                          ? 'text-[#22E584]'
                          : 'text-[#D8FF00]'
                    }`}
                  >
                    {completedSteps}/{totalStepsCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCampaign}
              aria-expanded={Boolean(isSyllabusOpen)}
              title="Browse all lessons"
              className={`group relative overflow-hidden h-9 lg:h-8 2xl:h-9 px-2 sm:px-2.5 rounded-[2px] border flex items-center gap-1.5 transition-colors cursor-pointer min-w-0 max-w-[100px] sm:max-w-[200px] lg:max-w-[152px] xl:max-w-[208px] 2xl:max-w-[264px] ${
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
                className="hidden sm:inline text-[#5E6678] text-[11px] leading-none shrink-0"
                aria-hidden="true"
              >
                ·
              </span>

              <span className="hidden sm:inline font-display text-[12.5px] font-semibold tracking-[0.01em] text-[#F4F6F9] truncate">
                {mission.title}
              </span>

              {hasChaos ? (
                <Flame
                  className="w-3.5 h-3.5 text-[#FF2E4C] shrink-0"
                  aria-label="Active stress test"
                />
              ) : missionCleared ? (
                <CheckCircle2
                  className="w-3.5 h-3.5 text-[#22E584] shrink-0"
                  aria-label="Lesson complete"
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

          {/* Right Zone: Cloud Dropdown + Progressive Report + Compact Transport + Tools */}
          <div className="lg:order-3 flex items-center gap-1 sm:gap-1.5 2xl:gap-2 shrink-0">
            {/* Single Cloud Stack Dropdown (1 click away on sm+; inline in Tools menu on < sm) */}
            <div ref={cloudDropdownRef} className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => {
                  setCloudMenuOpen((prev) => !prev);
                  setToolsMenuOpen(false);
                }}
                aria-haspopup="menu"
                aria-expanded={cloudMenuOpen}
                title={`Cloud Platform: ${activeCloudMenuName} — Click to switch`}
                className={`h-9 lg:h-8 2xl:h-9 px-2 2xl:px-2.5 rounded-[2px] bg-[#181B22] hover:bg-[#1F232C] border flex items-center gap-1.5 transition-colors cursor-pointer ${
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
                  aria-label="Select cloud platform"
                  className="absolute right-0 top-[calc(100%+6px)] w-64 max-w-[calc(100vw-1rem)] bg-[#111318] border border-[#3D4457] rounded-[2px] z-50 shadow-[0_14px_32px_rgba(0,0,0,0.75)] overflow-hidden"
                >
                  <div className="px-3 py-1.5 bg-[#090A0D] border-b border-[#282D3A] flex items-center justify-between">
                    <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.14em] text-[#5E6678]">
                      Cloud Platform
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

            {/* Progressive Report Button (hidden during uncompleted Foundations & below md; always in Tools) */}
            {showTopReportButton && onOpenDebrief && (
              <button
                type="button"
                onClick={onOpenDebrief}
                aria-label="Open System Report"
                title="Open System Report & Capacity Estimator"
                className={`group hidden md:flex h-9 w-9 lg:h-8 lg:w-8 xl:w-auto xl:px-2 2xl:h-9 2xl:px-2.5 rounded-[2px] border bg-[#181B22] hover:bg-[#1F232C] hover:border-[#D8FF00] text-[#F4F6F9] items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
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
                <span className="hidden xl:inline font-mono-tech text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F4F6F9] leading-none whitespace-nowrap">
                  Report
                </span>
              </button>
            )}

            <div
              className="hidden sm:block h-4 w-px bg-[#282D3A] shrink-0"
              aria-hidden="true"
            />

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
                aria-label={
                  state.running ? 'Pause simulation' : 'Play simulation'
                }
                title={
                  state.running
                    ? 'Pause simulation (Space)'
                    : 'Resume simulation (Space)'
                }
                className={`w-9 h-9 lg:w-8 lg:h-8 2xl:w-9 2xl:h-9 rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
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
                className={`h-9 px-2 min-w-[38px] lg:h-8 2xl:h-9 2xl:min-w-[42px] rounded-[2px] border bg-[#181B22] hover:bg-[#1F232C] font-mono-tech tabular-nums text-[11px] font-bold tracking-[0.04em] flex items-center justify-center transition-colors cursor-pointer ${
                  state.speed > 1
                    ? 'border-[#D8FF00]/50 text-[#D8FF00] hover:border-[#D8FF00]'
                    : 'border-[#282D3A] text-[#F4F6F9] hover:border-[#3D4457]'
                }`}
              >
                {state.speed}x
              </button>

              {/* Sound Toggle (on bar at sm+; inside Tools menu on < sm) */}
              <button
                type="button"
                onClick={onToggleSound}
                aria-pressed={soundEnabled}
                aria-label={
                  soundEnabled ? 'Mute sound effects' : 'Enable sound effects'
                }
                title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                className={`hidden sm:flex w-9 h-9 lg:w-8 lg:h-8 2xl:w-9 2xl:h-9 rounded-[2px] border bg-[#181B22] hover:bg-[#1F232C] border-[#282D3A] hover:border-[#3D4457] items-center justify-center transition-colors cursor-pointer ${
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
                  aria-label="More tools"
                  title="More tools"
                  className={`relative w-9 h-9 lg:w-8 lg:h-8 2xl:w-9 2xl:h-9 rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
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
                    aria-label="More tools"
                    className="absolute right-0 top-[calc(100%+6px)] w-56 sm:w-52 max-w-[calc(100vw-1rem)] bg-[#111318] border border-[#3D4457] rounded-[2px] z-50 shadow-[0_14px_32px_rgba(0,0,0,0.75)] overflow-hidden"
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
                        className={`w-full text-left px-3 py-2 min-h-[38px] lg:min-h-[32px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          showTriangleOverlay
                            ? 'bg-[#181B22] text-[#F4F6F9]'
                            : 'bg-[#111318] text-[#9BA3B4] hover:bg-[#181B22] hover:text-[#F4F6F9]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <MiniTriangleGlyph
                            rel={
                              isEmptyUnwired ? 0 : telemetry.reliabilityScore
                            }
                            avl={
                              isEmptyUnwired ? 0 : telemetry.availabilityScore
                            }
                            scl={
                              isEmptyUnwired ? 0 : telemetry.scalabilityScore
                            }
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
                            Health Radar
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
                          className="w-full text-left px-3 py-2 min-h-[38px] lg:min-h-[32px] flex items-center gap-2 bg-[#111318] text-[#9BA3B4] hover:bg-[#181B22] hover:text-[#F4F6F9] transition-colors cursor-pointer"
                        >
                          <ClipboardList className="w-3.5 h-3.5 text-[#9BA3B4] shrink-0" />
                          <span className="font-display text-[12px] font-medium truncate">
                            System Report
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
                          className="w-full text-left px-3 py-2 min-h-[38px] lg:min-h-[32px] flex items-center justify-between gap-2 bg-[#111318] text-[#9BA3B4] hover:bg-[#181B22] hover:text-[#F4F6F9] transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Flame
                              className={`w-3.5 h-3.5 shrink-0 ${
                                hasChaos ? 'text-[#FF2E4C]' : 'text-[#FF6B1A]'
                              }`}
                            />
                            <span className="font-display text-[12px] font-medium truncate">
                              Stress Tests
                            </span>
                          </span>
                          {hasChaos && (
                            <span className="font-mono-tech tabular-nums text-[10px] font-bold text-[#FF2E4C] shrink-0">
                              {state.activeChaos.length}
                            </span>
                          )}
                        </button>
                      )}

                      {/* Compact Sound toggle inside Tools menu on < sm */}
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={soundEnabled}
                        onClick={() => {
                          onToggleSound();
                          setToolsMenuOpen(false);
                        }}
                        className="sm:hidden w-full text-left px-3 py-2 min-h-[38px] flex items-center justify-between gap-2 bg-[#111318] text-[#9BA3B4] hover:bg-[#181B22] hover:text-[#F4F6F9] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {soundEnabled ? (
                            <Volume2 className="w-3.5 h-3.5 text-[#F4F6F9] shrink-0" />
                          ) : (
                            <VolumeX className="w-3.5 h-3.5 text-[#5E6678] shrink-0" />
                          )}
                          <span className="font-display text-[12px] font-medium truncate">
                            {soundEnabled ? 'Mute Sound' : 'Unmute Sound'}
                          </span>
                        </span>
                        <span
                          className={`font-mono-tech text-[10px] font-bold uppercase tracking-[0.06em] shrink-0 ${
                            soundEnabled ? 'text-[#22E584]' : 'text-[#5E6678]'
                          }`}
                        >
                          {soundEnabled ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      {/* Inline 5-Cloud Stack Switcher on < sm */}
                      <div className="sm:hidden bg-[#0D0F14] px-3 py-2.5">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.14em] text-[#5E6678]">
                            Cloud Platform
                          </span>
                          <span className="font-mono-tech text-[9.5px] font-semibold tracking-[0.06em] text-[#D8FF00]">
                            {activeCloudTriggerLabel}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {CLOUD_PROVIDER_LIST.map((provider, idx) => {
                            const active = provider.id === state.cloudProvider;
                            const swatch = CLOUD_SWATCH[provider.id];
                            const label = getCloudTriggerLabel(provider.id);
                            const isLastOdd =
                              idx === CLOUD_PROVIDER_LIST.length - 1 &&
                              CLOUD_PROVIDER_LIST.length % 2 === 1;
                            return (
                              <button
                                key={provider.id}
                                type="button"
                                role="menuitemradio"
                                aria-checked={active}
                                onClick={() => {
                                  onChangeCloud(provider.id);
                                  setToolsMenuOpen(false);
                                }}
                                className={`min-h-[34px] px-2 py-1 rounded-[2px] border flex items-center gap-1.5 text-left transition-colors cursor-pointer ${
                                  isLastOdd ? 'col-span-2' : ''
                                } ${
                                  active
                                    ? 'bg-[#181B22] border-[#D8FF00] text-[#F4F6F9]'
                                    : 'bg-[#111318] border-[#282D3A] text-[#9BA3B4] hover:bg-[#181B22] hover:text-[#F4F6F9]'
                                }`}
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-[1px] shrink-0"
                                  style={{ backgroundColor: swatch }}
                                  aria-hidden="true"
                                />
                                <span className="font-mono-tech text-[10.5px] font-semibold tracking-[0.03em] truncate flex-1">
                                  {provider.id === 'vercel-supabase'
                                    ? 'Vercel + Supabase'
                                    : label}
                                </span>
                                {active && (
                                  <Check
                                    className="w-3 h-3 text-[#D8FF00] shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Center Zone (Row 2 on < lg / Center Strip on lg+): Unboxed Swiss Telemetry + Progressive Grade Pill */}
        <div
          className="lg:order-2 w-full lg:w-auto h-9 px-2.5 sm:px-3 bg-[#0D0F14] border-t border-[#282D3A] flex items-center justify-between gap-1.5 sm:gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:h-auto lg:bg-transparent lg:border-t-0 lg:px-0 lg:justify-center lg:gap-1.5 xl:gap-3 2xl:gap-4 min-w-0"
          aria-label="Live system metrics"
        >
          {/* Traffic (QPS) */}
          <div
            className="flex items-baseline gap-1 xl:gap-1.5 shrink-0"
            title={
              isEmptyUnwired
                ? `Traffic (requests per second) — wire buildings to handle ${Math.round(
                    telemetry.incomingQps
                  )} incoming req/s`
                : `Traffic (requests per second) — ${Math.round(
                    telemetry.deliveredQps
                  )} handled of ${Math.round(
                    telemetry.incomingQps
                  )} incoming req/s (${Math.round(telemetry.droppedQps)} dropped)`
            }
          >
            <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-[#5E6678]">
              Traffic
            </span>
            <span
              className={`font-mono-tech tabular-nums text-[12px] font-semibold leading-none ${qpsTone}`}
            >
              {formatCompactQps(telemetry.deliveredQps)}
              <span className="hidden min-[380px]:inline">
                <span className="text-[#5E6678] mx-0.5 font-normal">/</span>
                <span className="text-[#9BA3B4] font-medium">
                  {formatCompactQps(telemetry.incomingQps)}
                </span>
              </span>
            </span>
          </div>

          <div className="h-4 w-px bg-[#282D3A] shrink-0" aria-hidden="true" />

          {/* Speed (P99) */}
          <div
            className="flex items-baseline gap-1 xl:gap-1.5 shrink-0"
            title={
              isEmptyUnwired
                ? 'Response speed (slowest 1% of requests) — waiting for wired traffic'
                : `Response speed (slowest 1% of requests) — ${Math.round(
                    telemetry.p99LatencyMs
                  )} ms · Typical: ${Math.round(telemetry.p50LatencyMs)} ms`
            }
          >
            <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-[#5E6678]">
              Speed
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

          {/* Uptime (Availability) */}
          <div
            className="flex items-baseline gap-1 xl:gap-1.5 shrink-0"
            title={
              isEmptyUnwired
                ? 'Uptime — % of requests succeeding (waiting for wired traffic)'
                : `Uptime — % of requests succeeding: ${telemetry.availabilityPct.toFixed(3)}% (${
                    telemetry.availabilityNines
                  })`
            }
          >
            <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-[#5E6678]">
              <span className="sm:hidden">UP</span>
              <span className="hidden sm:inline">Uptime</span>
            </span>
            <span
              className={`font-mono-tech tabular-nums text-[12px] font-semibold leading-none ${availTone}`}
            >
              {isEmptyUnwired ? '—' : telemetry.availabilityNines}
            </span>
          </div>

          <div className="h-4 w-px bg-[#282D3A] shrink-0" aria-hidden="true" />

          {/* Cost */}
          <div
            className="flex items-baseline gap-1 xl:gap-1.5 shrink-0"
            title={
              hasBudget
                ? `Hourly server cost — $${telemetry.costPerHour.toFixed(
                    2
                  )}/hr (Budget: $${mission.budgetPerHour}/hr)`
                : `Hourly server cost — $${telemetry.costPerHour.toFixed(
                    2
                  )}/hr`
            }
          >
            <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-[#5E6678]">
              Cost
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

          {/* Progressive Health Grade & Radar Pill (hidden on beginner Lessons 01–02) */}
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
                    ? 'Health Radar — wire your buildings to see your live grade (Click to toggle)'
                    : `Health Radar — Reliability ${Math.round(
                        telemetry.reliabilityScore
                      )} · Uptime ${Math.round(
                        telemetry.availabilityScore
                      )} · Scale ${Math.round(
                        telemetry.scalabilityScore
                      )}${
                        spofCount > 0
                          ? ` · ${spofCount} single failure point${
                              spofCount > 1 ? 's' : ''
                            }`
                          : ''
                      } (Click to toggle)`
                }
                className={`relative h-7 lg:h-8 2xl:h-9 px-2 xl:px-2.5 rounded-[2px] border flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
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
                  <span className="hidden xl:inline">GRADE </span>
                  {isEmptyUnwired ? '—' : telemetry.overallGrade}
                </span>

                {!isEmptyUnwired && spofCount > 0 && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full bg-[#FFD000] shrink-0 ${
                      showTriangleOverlay ? 'ring-1 ring-[#090A0D]' : ''
                    }`}
                    aria-label={`${spofCount} single failure point warnings`}
                  />
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

export default TelemetryBar;
