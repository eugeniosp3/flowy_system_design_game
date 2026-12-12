import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Cable,
  Check,
  Cloud,
  Compass,
  Copy,
  Cpu,
  Database,
  DollarSign,
  Film,
  Flame,
  Gauge,
  GitFork,
  Globe,
  HardDrive,
  Layers,
  LayoutGrid,
  Lock,
  MousePointer2,
  Radio,
  Scissors,
  Share2,
  ShieldCheck,
  Sliders,
  Sparkles,
  Timer,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { CLOUD_PROVIDERS, getNodeDisplayMeta } from '../data/cloudProviders';
import {
  COMPONENT_GUIDES,
  checkPlacementCap,
  getMissionFleetPlan,
  type FleetRecommendation,
} from '../data/componentGuides';
import { NODE_CATALOG } from '../data/nodeCatalog';
import type {
  CityNode,
  CloudProviderId,
  EditorTool,
  MissionDefinition,
  NodeCategory,
  NodeKind,
} from '../types/game';

export interface BuildDockProps {
  mission: MissionDefinition;
  cloudProvider: CloudProviderId;
  tool: EditorTool;
  chaosOpen: boolean;
  activeChaosCount: number;
  showChaos?: boolean;
  nodes?: CityNode[];
  highlightKinds?: readonly NodeKind[];
  highlightWire?: boolean;
  onSetTool: (tool: EditorTool) => void;
  onToggleChaos: () => void;
  onCapBlocked?: (kind: NodeKind) => void;
}

type DockCategory = Exclude<NodeCategory, 'source'>;

const CATEGORY_ORDER: readonly DockCategory[] = [
  'edge',
  'compute',
  'async',
  'data',
  'reliability',
];

const NODE_ICONS: Record<NodeKind, LucideIcon> = {
  internet: Globe,
  celebrity_source: Flame,
  dns: Compass,
  cdn: Cloud,
  gateway: ShieldCheck,
  load_balancer: GitFork,
  app_server: Cpu,
  ws_gateway: Radio,
  chunker: Scissors,
  transcoder: Film,
  fanout_worker: Share2,
  queue: Layers,
  cache: Zap,
  sql_db: Database,
  read_replica: Copy,
  sharded_db: LayoutGrid,
  object_storage: HardDrive,
  monitor: Activity,
};

const HOVER_CARD_WIDTH = 268;

interface AnchoredCardState {
  kind: NodeKind;
  anchorX: number;
  rawCenterX: number;
}

interface InlineCountSpec {
  text: string;
  className: string;
}

function formatHourlyCost(cost: number): string {
  return Number.isInteger(cost) ? `$${cost}` : `$${cost.toFixed(1)}`;
}

function clampAnchorX(
  dockEl: HTMLDivElement | null,
  rawCenterX: number,
  cardWidth: number
): number {
  if (!dockEl) {
    return cardWidth / 2;
  }
  const dockRect = dockEl.getBoundingClientRect();
  const halfCardWidth = cardWidth / 2;
  if (dockRect.width <= cardWidth) {
    return dockRect.width / 2;
  }
  return Math.max(
    halfCardWidth,
    Math.min(dockRect.width - halfCardWidth, rawCenterX)
  );
}

function measureTileAnchor(
  dockEl: HTMLDivElement | null,
  itemEl: HTMLElement,
  cardWidth: number
): { anchorX: number; rawCenterX: number } {
  if (!dockEl) {
    return { anchorX: cardWidth / 2, rawCenterX: cardWidth / 2 };
  }
  const dockRect = dockEl.getBoundingClientRect();
  const itemRect = itemEl.getBoundingClientRect();
  const rawCenterX = itemRect.left - dockRect.left + itemRect.width / 2;
  return {
    anchorX: clampAnchorX(dockEl, rawCenterX, cardWidth),
    rawCenterX,
  };
}

function buildInlineCount(
  expectedCount: number,
  currentCount: number,
  maxCount: number,
  isPlacing: boolean
): InlineCountSpec | null {
  if (currentCount >= maxCount) {
    return {
      text: 'MAX',
      className: 'font-bold text-[#FF2E4C]',
    };
  }

  if (expectedCount > 0) {
    if (currentCount === expectedCount) {
      return {
        text: `${currentCount}/${expectedCount}`,
        className: isPlacing
          ? 'font-bold text-[#090A0D]'
          : 'font-semibold text-[#22E584]',
      };
    }
    if (currentCount > expectedCount) {
      return {
        text: `${currentCount}/${expectedCount}`,
        className: isPlacing
          ? 'font-bold text-[#090A0D]'
          : 'font-semibold text-[#FFD000]',
      };
    }
    return {
      text: `${currentCount}/${expectedCount}`,
      className: isPlacing
        ? 'font-medium text-[#090A0D]/70'
        : 'font-medium text-[#6E778B]',
    };
  }

  if (currentCount > 0) {
    return {
      text: `${currentCount}`,
      className: isPlacing
        ? 'font-semibold text-[#090A0D]/75'
        : 'font-medium text-[#9BA3B4]',
    };
  }

  return null;
}

export function BuildDock({
  mission,
  cloudProvider,
  tool,
  chaosOpen,
  activeChaosCount,
  showChaos = true,
  nodes,
  highlightKinds,
  highlightWire = false,
  onSetTool,
  onToggleChaos,
  onCapBlocked,
}: BuildDockProps) {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const [hovered, setHovered] = useState<AnchoredCardState | null>(null);
  const [pinnedKind, setPinnedKind] = useState<NodeKind | null>(null);
  const providerProfile = CLOUD_PROVIDERS[cloudProvider];

  const safeNodes = useMemo(() => nodes ?? [], [nodes]);

  const cancelHoverClose = useCallback(() => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  }, []);

  const scheduleHoverClose = useCallback(() => {
    cancelHoverClose();
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setHovered(null);
      hoverCloseTimerRef.current = null;
    }, 130);
  }, [cancelHoverClose]);

  useEffect(() => {
    return () => {
      cancelHoverClose();
    };
  }, [cancelHoverClose]);

  // Deduplicate and filter out source kinds
  const uniqueUnlocked = useMemo(
    () =>
      Array.from(new Set(mission.unlockedKinds)).filter((kind) => {
        const entry = NODE_CATALOG[kind];
        return Boolean(entry) && !entry.isSource && entry.category !== 'source';
      }),
    [mission.unlockedKinds]
  );

  const groupedCategories = useMemo(
    () =>
      CATEGORY_ORDER.map((category) => ({
        category,
        kinds: uniqueUnlocked.filter(
          (kind) => NODE_CATALOG[kind].category === category
        ),
      })).filter((group) => group.kinds.length > 0),
    [uniqueUnlocked]
  );

  const fleetPlanByKind = useMemo(() => {
    const plan = getMissionFleetPlan(mission, safeNodes);
    const map = new Map<NodeKind, FleetRecommendation>();
    for (const item of plan) {
      map.set(item.kind, item);
    }
    return map;
  }, [mission, safeNodes]);

  // Reset hover & pinned quick-reference when switching missions
  useEffect(() => {
    cancelHoverClose();
    setPinnedKind(null);
    setHovered(null);
  }, [mission.id, cancelHoverClose]);

  // Dismiss pinned quick-reference on Escape or outside pointerdown
  useEffect(() => {
    if (!pinnedKind) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinnedKind(null);
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const dockEl = dockRef.current;
      if (dockEl && !dockEl.contains(event.target as Node)) {
        setPinnedKind(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [pinnedKind]);

  const handleHoverEnter = (kind: NodeKind, el: HTMLElement) => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function' ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    cancelHoverClose();
    const { anchorX, rawCenterX } = measureTileAnchor(
      dockRef.current,
      el,
      HOVER_CARD_WIDTH
    );
    setHovered({ kind, anchorX, rawCenterX });
  };

  const handleToggleQuickRef = (kind: NodeKind) => {
    cancelHoverClose();
    setHovered(null);
    setPinnedKind((prev) => (prev === kind ? null : kind));
  };

  const handleOpenQuickRefFromHover = (state: AnchoredCardState) => {
    cancelHoverClose();
    setHovered(null);
    setPinnedKind(state.kind);
  };

  const handlePlaceClick = (kind: NodeKind) => {
    const cap = checkPlacementCap(kind, safeNodes);
    if (!cap.allowed) {
      if (tool.mode === 'place' && tool.kind === kind) {
        onSetTool({ mode: 'select' });
      }
      onCapBlocked?.(kind);
      return;
    }

    if (tool.mode === 'place' && tool.kind === kind) {
      onSetTool({ mode: 'select' });
    } else {
      onSetTool({ mode: 'place', kind });
    }
  };

  // Hover Card data (hidden while Quick Reference Popover is pinned)
  const showHoverCard = Boolean(hovered && !pinnedKind);
  const hoveredKind = showHoverCard && hovered ? hovered.kind : null;
  const hoveredEntry = hoveredKind ? NODE_CATALOG[hoveredKind] : null;
  const hoveredMeta = hoveredKind
    ? getNodeDisplayMeta(hoveredKind, cloudProvider)
    : null;
  const hoveredGuide = hoveredKind ? COMPONENT_GUIDES[hoveredKind] : null;
  const hoveredCap = hoveredKind
    ? checkPlacementCap(hoveredKind, safeNodes)
    : null;

  // Pinned Quick Reference Popover data
  const pinnedEntry = pinnedKind ? NODE_CATALOG[pinnedKind] : null;
  const pinnedMeta = pinnedKind
    ? getNodeDisplayMeta(pinnedKind, cloudProvider)
    : null;
  const pinnedGuide = pinnedKind ? COMPONENT_GUIDES[pinnedKind] : null;
  const pinnedCap = pinnedKind ? checkPlacementCap(pinnedKind, safeNodes) : null;
  const pinnedRec = pinnedKind
    ? (fleetPlanByKind.get(pinnedKind) ?? null)
    : null;
  const PinnedIcon = pinnedKind ? NODE_ICONS[pinnedKind] : null;

  const placingMeta =
    tool.mode === 'place' ? getNodeDisplayMeta(tool.kind, cloudProvider) : null;

  const pinnedLatencyDelta =
    pinnedEntry && pinnedMeta && pinnedEntry.baseLatencyMs > 0
      ? pinnedMeta.effectiveLatency - pinnedEntry.baseLatencyMs
      : 0;

  return (
    <div
      ref={dockRef}
      className={`pointer-events-auto absolute inset-x-2 bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))] sm:inset-x-auto sm:bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:left-1/2 sm:w-auto sm:max-w-[calc(100%-1.5rem)] sm:-translate-x-1/2 ${
        pinnedKind ? 'z-50' : 'z-30'
      }`}
    >
      {/* Lightweight Calm Hover Card */}
      {showHoverCard &&
        hovered &&
        hoveredEntry &&
        hoveredMeta &&
        hoveredGuide &&
        hoveredCap && (
          <div
            role="tooltip"
            style={{ left: `${hovered.anchorX}px` }}
            onMouseEnter={cancelHoverClose}
            onMouseLeave={scheduleHoverClose}
            onFocus={cancelHoverClose}
            onBlur={scheduleHoverClose}
            className="pointer-events-auto absolute bottom-full -translate-x-1/2 pb-2"
          >
            <div className="w-[268px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[2px] border border-[#3D4457] bg-[#111318] shadow-[0_12px_28px_rgba(0,0,0,0.75)]">
              <div
                className="h-[2px] w-full"
                style={{
                  backgroundColor: hoveredCap.allowed
                    ? hoveredEntry.accentColor
                    : '#FF2E4C',
                }}
              />

              <div className="space-y-2 p-3">
                {/* Service Name + Cloud Badge */}
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-display text-[13.5px] font-semibold tracking-[0.01em] text-[#F4F6F9]">
                    {hoveredMeta.serviceName}
                  </span>
                  <span
                    className="shrink-0 rounded-[2px] border border-[#282D3A] bg-[#181B22] px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-[0.08em]"
                    style={{ color: providerProfile.badgeColor }}
                  >
                    {providerProfile.shortName}
                  </span>
                </div>

                {/* Plain-English 1-2 line description */}
                <p className="line-clamp-2 text-[11px] leading-[1.45] text-[#9BA3B4]">
                  {hoveredGuide.whatIsIt}
                </p>

                {/* Hairline Spec Strip */}
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-[#282D3A] pt-2 font-mono-tech text-[10px] leading-none tabular-nums text-[#9BA3B4]">
                  <span className="text-[#F4F6F9]">
                    {hoveredEntry.baseCapacityQps} req/s
                  </span>
                  <span className="text-[#454D61]">·</span>
                  <span>{hoveredMeta.effectiveLatency}ms</span>
                  <span className="text-[#454D61]">·</span>
                  <span>{formatHourlyCost(hoveredMeta.effectiveCost)}/hr</span>
                  <span className="text-[#454D61]">·</span>
                  <span
                    className={
                      hoveredCap.allowed
                        ? 'text-[#9BA3B4]'
                        : 'font-semibold text-[#FF2E4C]'
                    }
                  >
                    Limit {hoveredCap.currentCount}/{hoveredCap.maxCount}
                  </span>
                </div>

                {/* Selectable Variants / Modes preview */}
                {hoveredGuide.variants && hoveredGuide.variants.length > 0 && (
                  <div className="text-[10.5px] leading-snug text-[#00E5FF]">
                    Options:{' '}
                    {hoveredGuide.variants.map((v) => v.label).join(' / ')}{' '}
                    (click building after placing)
                  </div>
                )}

                {/* Subtle Quick Guide Trigger */}
                <div className="flex items-center justify-between gap-2 border-t border-[#282D3A] pt-2">
                  <span
                    className={`font-mono-tech text-[9px] uppercase tracking-[0.08em] ${
                      hoveredCap.allowed ? 'text-[#5C6475]' : 'text-[#FF2E4C]'
                    }`}
                  >
                    {hoveredCap.allowed
                      ? 'Right-click for guide'
                      : 'Limit reached'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenQuickRefFromHover(hovered)}
                    className="flex items-center gap-1 rounded-[2px] border border-[#282D3A] bg-[#181B22] px-2 py-0.5 font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#F4F6F9] transition-colors duration-100 hover:border-[#D8FF00] hover:bg-[#D8FF00] hover:text-[#090A0D] cursor-pointer"
                  >
                    <BookOpen className="h-2.5 w-2.5" />
                    Guide
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      {/* Pinned Full Quick Reference Popover (Guide button, Right-Click tile, or Hover Card Guide button) */}
      {pinnedKind &&
        pinnedEntry &&
        pinnedMeta &&
        pinnedGuide &&
        pinnedCap &&
        PinnedIcon && (
          <div
            role="dialog"
            aria-label={`${pinnedMeta.serviceName} Guide`}
            className="pointer-events-auto fixed inset-x-2 bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))] z-50 flex max-h-[72dvh] w-auto translate-x-0 flex-col overflow-hidden rounded-[2px] border border-[#3D4457] bg-[#111318] shadow-[0_16px_36px_rgba(0,0,0,0.82)] sm:absolute sm:inset-x-auto sm:bottom-full sm:left-1/2 sm:mb-2 sm:max-h-[min(62dvh,calc(100dvh-10rem),520px)] sm:w-[400px] sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2 2xl:w-[436px]"
          >
            {/* Top 2px solid color bar */}
            <div
              className="h-[2px] w-full shrink-0"
              style={{
                backgroundColor: pinnedCap.allowed
                  ? pinnedEntry.accentColor
                  : '#FF2E4C',
              }}
            />

            {/* Popover Header */}
            <div className="flex shrink-0 items-start justify-between gap-2 border-b border-[#282D3A] bg-[#181B22] px-3 py-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <span
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border border-[#282D3A] bg-[#111318]"
                  style={{
                    color: pinnedCap.allowed
                      ? pinnedEntry.accentColor
                      : '#FF2E4C',
                  }}
                >
                  <PinnedIcon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate font-display text-[14px] font-semibold leading-tight text-[#F4F6F9]">
                      {pinnedMeta.serviceName}
                    </span>
                    <span className="rounded-[2px] border border-[#282D3A] bg-[#111318] px-1.5 py-[1px] font-mono-tech text-[8.5px] font-semibold uppercase tracking-[0.1em] text-[#00E5FF]">
                      Guide
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#9BA3B4]">
                    <span className="truncate">{pinnedEntry.name}</span>
                    <span className="text-[#454D61]">·</span>
                    <span
                      className="shrink-0 font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.08em]"
                      style={{ color: providerProfile.badgeColor }}
                    >
                      {providerProfile.shortName}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPinnedKind(null)}
                aria-label="Close guide"
                className="flex h-9 w-9 lg:h-7 lg:w-7 shrink-0 items-center justify-center rounded-[2px] border border-[#282D3A] bg-[#111318] text-[#9BA3B4] transition-colors hover:border-[#3D4457] hover:text-[#F4F6F9] cursor-pointer"
              >
                <X className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-3">
              {/* Headline & Plain-English What is it? */}
              <div>
                <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.1em] text-[#D8FF00]">
                  {pinnedGuide.headline}
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-[#F4F6F9]">
                  {pinnedGuide.whatIsIt}
                </p>
              </div>

              {/* When to Use */}
              <div className="rounded-[2px] border border-[#282D3A] bg-[#181B22] px-2.5 py-2">
                <div className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.12em] text-[#22E584]">
                  When to Use
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-[#9BA3B4]">
                  {pinnedGuide.whenToUse}
                </p>
              </div>

              {/* Fleet Plan & Hard Cap Guardrail */}
              <div className="space-y-2 rounded-[2px] border border-[#282D3A] bg-[#181B22] p-2.5">
                <div className="grid grid-cols-3 divide-x divide-[#282D3A] rounded-[2px] border border-[#282D3A] bg-[#111318] font-mono-tech tabular-nums">
                  <div className="px-2 py-1.5">
                    <div className="text-[8.5px] uppercase tracking-[0.08em] text-[#6E778B]">
                      Placed
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-bold ${
                        !pinnedCap.allowed ? 'text-[#FF2E4C]' : 'text-[#F4F6F9]'
                      }`}
                    >
                      {pinnedCap.currentCount}
                    </div>
                  </div>
                  <div className="px-2 py-1.5">
                    <div className="text-[8.5px] uppercase tracking-[0.08em] text-[#6E778B]">
                      Suggested
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-bold ${
                        (pinnedRec?.expectedCount ?? 0) > 0
                          ? pinnedCap.currentCount ===
                            (pinnedRec?.expectedCount ?? 0)
                            ? 'text-[#22E584]'
                            : 'text-[#FFD000]'
                          : 'text-[#9BA3B4]'
                      }`}
                    >
                      {(pinnedRec?.expectedCount ?? 0) > 0
                        ? pinnedRec?.expectedCount
                        : 'Optional'}
                    </div>
                  </div>
                  <div className="px-2 py-1.5">
                    <div className="text-[8.5px] uppercase tracking-[0.08em] text-[#6E778B]">
                      Max Limit
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-[#F4F6F9]">
                      max {pinnedCap.maxCount}
                    </div>
                  </div>
                </div>

                <div className="text-[11px] leading-snug text-[#9BA3B4]">
                  <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#FFD000]">
                    Recommended ({pinnedGuide.sweetSpot}):{' '}
                  </span>
                  {pinnedGuide.scalingRule}
                </div>

                {/* Cap Guardrail Explanation */}
                <div
                  className={`rounded-[2px] border px-2.5 py-2 ${
                    !pinnedCap.allowed
                      ? 'border-[#FF2E4C] bg-[#111318]'
                      : 'border-[#282D3A] border-l-2 border-l-[#FF6B1A] bg-[#111318]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#F4F6F9]">
                    {!pinnedCap.allowed ? (
                      <Lock className="h-3 w-3 shrink-0 text-[#FF2E4C]" />
                    ) : (
                      <AlertTriangle className="h-3 w-3 shrink-0 text-[#FF6B1A]" />
                    )}
                    <span>
                      {!pinnedCap.allowed
                        ? pinnedGuide.capTitle
                        : `Why limited to ${pinnedCap.maxCount}?`}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#9BA3B4]">
                    {pinnedGuide.capReason}
                  </p>
                  <p className="mt-1 text-[10.5px] leading-snug text-[#FFD000]">
                    <span className="font-mono-tech text-[9px] font-bold uppercase tracking-[0.08em]">
                      Try instead:{' '}
                    </span>
                    {pinnedGuide.recommendedAlternative}
                  </p>
                </div>
              </div>

              {/* Selectable Modes / Variants Comparison */}
              {pinnedGuide.variants && pinnedGuide.variants.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#00E5FF]">
                      <Sliders className="h-3 w-3" />
                      {pinnedGuide.variantGroupLabel ?? 'Options'}
                    </span>
                    <span className="font-mono-tech text-[9px] text-[#6E778B]">
                      Click building after placing
                    </span>
                  </div>

                  <div className="space-y-2">
                    {pinnedGuide.variants.map((variant) => {
                      const isDefault =
                        variant.value === pinnedGuide.defaultVariant;
                      return (
                        <div
                          key={variant.value}
                          className="rounded-[2px] border border-[#282D3A] bg-[#181B22] p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate font-display text-[13px] font-semibold text-[#F4F6F9]">
                                {variant.label}
                              </span>
                              {isDefault && (
                                <span className="shrink-0 rounded-[2px] border border-[#282D3A] bg-[#111318] px-1 py-[1px] font-mono-tech text-[8px] font-bold uppercase tracking-[0.08em] text-[#9BA3B4]">
                                  Default
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 rounded-[2px] border border-[#282D3A] bg-[#111318] px-1.5 py-[1px] font-mono-tech text-[8.5px] font-bold uppercase tracking-[0.08em] text-[#00E5FF]">
                              {variant.shortTag}
                            </span>
                          </div>

                          <p className="mt-1 text-[11px] leading-snug text-[#9BA3B4]">
                            {variant.summary}
                          </p>

                          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10.5px] leading-snug">
                            <div className="rounded-[2px] border border-[#282D3A] bg-[#111318] p-1.5">
                              <div className="font-mono-tech text-[8.5px] font-bold uppercase tracking-[0.08em] text-[#22E584]">
                                Pros
                              </div>
                              <ul className="mt-1 space-y-0.5 text-[#D5DAE5]">
                                {variant.pros.map((pro) => (
                                  <li
                                    key={pro}
                                    className="flex items-start gap-1"
                                  >
                                    <Check className="mt-0.5 h-2.5 w-2.5 shrink-0 text-[#22E584]" />
                                    <span>{pro}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="rounded-[2px] border border-[#282D3A] bg-[#111318] p-1.5">
                              <div className="font-mono-tech text-[8.5px] font-bold uppercase tracking-[0.08em] text-[#FF6B1A]">
                                Trade-offs
                              </div>
                              <ul className="mt-1 space-y-0.5 text-[#D5DAE5]">
                                {variant.cons.map((con) => (
                                  <li
                                    key={con}
                                    className="flex items-start gap-1"
                                  >
                                    <span className="mt-[1px] shrink-0 font-mono-tech text-[10px] font-bold leading-none text-[#FF6B1A]">
                                      −
                                    </span>
                                    <span>{con}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          <div className="mt-2 flex flex-col gap-0.5 border-t border-[#282D3A] pt-1.5 text-[10.5px]">
                            <div className="text-[#9BA3B4]">
                              <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.08em] text-[#FFD000]">
                                Best for:{' '}
                              </span>
                              {variant.bestFor}
                            </div>
                            <div className="font-mono-tech text-[9.5px] text-[#00E5FF]">
                              Effect: {variant.simEffect}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Compact Hardware Spec Strip */}
              <div className="grid grid-cols-3 divide-x divide-[#282D3A] rounded-[2px] border border-[#282D3A] bg-[#181B22]">
                <div className="px-2.5 py-1.5">
                  <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-[#6E778B]">
                    <Gauge className="h-2.5 w-2.5 text-[#00E5FF]" />
                    Max Traffic
                  </div>
                  <div className="mt-0.5 font-mono-tech text-xs font-semibold text-[#F4F6F9] tabular-nums">
                    {pinnedEntry.baseCapacityQps}{' '}
                    <span className="text-[10px] font-normal text-[#6E778B]">
                      req/s
                    </span>
                  </div>
                </div>

                <div className="px-2.5 py-1.5">
                  <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-[#6E778B]">
                    <Timer className="h-2.5 w-2.5 text-[#22E584]" />
                    Delay
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1 font-mono-tech text-xs font-semibold text-[#F4F6F9] tabular-nums">
                    <span>{pinnedMeta.effectiveLatency}ms</span>
                    {pinnedLatencyDelta !== 0 && (
                      <span
                        className={`text-[9px] ${
                          pinnedLatencyDelta < 0
                            ? 'text-[#22E584]'
                            : 'text-[#FF6B1A]'
                        }`}
                      >
                        {pinnedLatencyDelta > 0
                          ? `+${pinnedLatencyDelta}`
                          : pinnedLatencyDelta}
                      </span>
                    )}
                  </div>
                </div>

                <div className="px-2.5 py-1.5">
                  <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-[#6E778B]">
                    <DollarSign className="h-2.5 w-2.5 text-[#FFD000]" />
                    Cost
                  </div>
                  <div className="mt-0.5 font-mono-tech text-xs font-semibold text-[#FFD000] tabular-nums">
                    {formatHourlyCost(pinnedMeta.effectiveCost)}
                    <span className="text-[10px] font-normal text-[#6E778B]">
                      /hr
                    </span>
                  </div>
                </div>
              </div>

              {/* DDIA Concept & Staff Note */}
              <div className="space-y-1.5">
                <div className="flex items-start gap-2 rounded-[2px] border border-[#282D3A] border-l-2 border-l-[#00E5FF] bg-[#181B22] px-2.5 py-1.5">
                  <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5FF]" />
                  <div className="min-w-0">
                    <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.12em] text-[#6E778B]">
                      Core Concept
                    </span>
                    <p className="text-[11px] font-medium leading-snug text-[#F4F6F9]">
                      {pinnedEntry.ddiaConcept}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-[2px] border border-[#282D3A] border-l-2 border-l-[#FFD000] bg-[#181B22] px-2.5 py-1.5">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FFD000]" />
                  <div className="min-w-0">
                    <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.12em] text-[#FFD000]">
                      Pro Tip · {providerProfile.name}
                    </span>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#9BA3B4]">
                      {pinnedMeta.staffNote}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Action Strip */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#282D3A] bg-[#181B22] px-3 py-2">
              <span className="font-mono-tech text-[9.5px] text-[#6E778B]">
                {pinnedCap.allowed
                  ? pinnedGuide.variants && pinnedGuide.variants.length > 0
                    ? 'Place on map, then click to switch options.'
                    : 'Click Guide or right-click a building for details'
                  : `Limited to ${pinnedCap.maxCount} for realistic scaling.`}
              </span>

              {pinnedCap.allowed ? (
                <button
                  type="button"
                  onClick={() => {
                    onSetTool({ mode: 'place', kind: pinnedKind });
                    setPinnedKind(null);
                  }}
                  className="shrink-0 rounded-[2px] border border-[#D8FF00] bg-[#D8FF00] px-2.5 py-1.5 lg:py-1 font-mono-tech text-[10px] font-bold uppercase tracking-[0.08em] text-[#090A0D] transition-colors hover:bg-[#E4FF4D] cursor-pointer"
                >
                  Place {pinnedEntry.name}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPinnedKind(null);
                    onCapBlocked?.(pinnedKind);
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-[2px] border border-[#FF2E4C] bg-[#FF2E4C] px-2.5 py-1.5 lg:py-1 font-mono-tech text-[10px] font-bold uppercase tracking-[0.08em] text-[#F4F6F9] transition-colors hover:bg-[#E02440] cursor-pointer"
                >
                  <Lock className="h-3 w-3" />
                  Limit Reached ({pinnedCap.currentCount}/{pinnedCap.maxCount})
                </button>
              )}
            </div>
          </div>
        )}

      {/* 2-Row Compact Mobile (< sm) -> Single-Row Tablet/Desktop (sm+) Marathon Build Dock */}
      <nav
        aria-label="Building Dock"
        className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 rounded-[2px] border border-[#282D3A] bg-[#111318] p-1.5 sm:px-2 sm:py-1.5 shadow-[0_12px_28px_rgba(0,0,0,0.72)]"
      >
        {/* BUILDING PALETTE: Row 1 on mobile (< sm), Center flex-1 strip on tablet/desktop (sm+) */}
        <div
          className="order-1 sm:order-3 flex w-full sm:w-auto sm:min-w-0 sm:flex-1 items-center gap-1.5 overflow-x-auto overscroll-x-contain touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={() => {
            cancelHoverClose();
            setHovered(null);
          }}
        >
          {groupedCategories.map((group, groupIndex) => (
            <div
              key={group.category}
              className="flex shrink-0 items-center gap-1.5"
            >
              {groupIndex > 0 && (
                <div
                  className="h-5 w-px shrink-0 bg-[#282D3A]"
                  aria-hidden="true"
                />
              )}

              <div className="flex shrink-0 items-center gap-1">
                {group.kinds.map((kind) => {
                  const entry = NODE_CATALOG[kind];
                  const meta = getNodeDisplayMeta(kind, cloudProvider);
                  const cap = checkPlacementCap(kind, safeNodes);
                  const rec = fleetPlanByKind.get(kind);
                  const expectedCount = rec?.expectedCount ?? 0;
                  const isCapped = !cap.allowed;
                  const isPlacing =
                    !isCapped &&
                    tool.mode === 'place' &&
                    tool.kind === kind;
                  const isGuided =
                    !isPlacing &&
                    !isCapped &&
                    Boolean(highlightKinds && highlightKinds.includes(kind));
                  const isPinned = pinnedKind === kind;
                  const inlineCount = buildInlineCount(
                    expectedCount,
                    cap.currentCount,
                    cap.maxCount,
                    isPlacing
                  );
                  const Icon = NODE_ICONS[kind];

                  const tileClass = isPlacing
                    ? 'border-[#D8FF00] bg-[#D8FF00] text-[#090A0D]'
                    : isCapped
                      ? 'border-[#5A232D] bg-[#181B22] text-[#9BA3B4] hover:border-[#FF2E4C]'
                      : isPinned
                        ? 'border-[#00E5FF] bg-[#181B22] text-[#F4F6F9]'
                        : isGuided
                          ? 'border-[#22E584] bg-[#181B22] text-[#F4F6F9] hover:bg-[#1E222B]'
                          : 'border-[#282D3A] bg-[#181B22] text-[#F4F6F9] hover:border-[#3D4457] hover:bg-[#1E222B]';

                  return (
                    <button
                      key={kind}
                      type="button"
                      aria-pressed={isPlacing}
                      aria-label={
                        isCapped
                          ? `${meta.serviceName} limit reached (${cap.currentCount} of ${cap.maxCount}). Click for tips, right-click for guide.`
                          : `Place ${meta.serviceName}. Click Guide or right-click for building guide.`
                      }
                      onClick={() => handlePlaceClick(kind)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        handleToggleQuickRef(kind);
                      }}
                      onMouseEnter={(e) =>
                        handleHoverEnter(kind, e.currentTarget)
                      }
                      onMouseLeave={scheduleHoverClose}
                      onFocus={(e) => {
                        if (e.currentTarget.matches(':focus-visible')) {
                          handleHoverEnter(kind, e.currentTarget);
                        }
                      }}
                      onBlur={scheduleHoverClose}
                      className={`group relative flex h-10 2xl:h-11 shrink-0 items-center gap-1.5 overflow-hidden rounded-[2px] border px-2.5 2xl:px-3 pt-[1px] transition-colors duration-100 cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#D8FF00] ${tileClass}`}
                    >
                      {/* Flush 2px top color bar */}
                      <span
                        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                        style={{
                          backgroundColor: isCapped
                            ? '#FF2E4C'
                            : entry.accentColor,
                        }}
                        aria-hidden="true"
                      />

                      {isCapped ? (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-[#FF2E4C]" />
                      ) : isPlacing ? (
                        <Icon className="h-3.5 w-3.5 shrink-0 text-[#090A0D]" />
                      ) : (
                        <Icon
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: entry.accentColor }}
                        />
                      )}

                      <span
                        className={`font-mono-tech text-[11px] uppercase leading-none tracking-[0.04em] ${
                          isPlacing
                            ? 'font-bold text-[#090A0D]'
                            : isCapped
                              ? 'font-semibold text-[#9BA3B4]'
                              : 'font-semibold text-[#F4F6F9]'
                        }`}
                      >
                        {meta.shortLabel}
                      </span>

                      {isGuided && (
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-[1px] bg-[#22E584]"
                          aria-hidden="true"
                        />
                      )}

                      {inlineCount && (
                        <span
                          className={`font-mono-tech text-[10px] leading-none tabular-nums ${inlineCount.className}`}
                        >
                          {inlineCount.text}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* TOOLS + GUIDE + CHAOS: Row 2 on mobile (< sm), split Left (Tools+Guide) and Right (Chaos) on sm+ */}
        <div className="order-2 flex w-full items-center gap-1 sm:contents">
          {/* LEFT TOOL SWITCHES: Select (V), Wire (W), Delete (X), plus inline Guide when placing */}
          <div className="contents sm:order-1 sm:flex sm:shrink-0 sm:items-center sm:gap-1">
            <button
              type="button"
              onClick={() => onSetTool({ mode: 'select' })}
              title="Select & Inspect Buildings (V)"
              aria-label="Select and Inspect Buildings"
              aria-pressed={tool.mode === 'select'}
              className={`flex h-10 2xl:h-11 flex-auto sm:flex-none sm:min-w-[40px] items-center justify-center gap-1 min-[380px]:gap-1.5 rounded-[2px] border px-1 min-[380px]:px-2 sm:px-2.5 transition-colors duration-100 cursor-pointer ${
                tool.mode === 'select'
                  ? 'border-[#D8FF00] bg-[#D8FF00] font-bold text-[#090A0D]'
                  : 'border-[#282D3A] bg-[#181B22] font-medium text-[#9BA3B4] hover:border-[#3D4457] hover:bg-[#1E222B] hover:text-[#F4F6F9]'
              }`}
            >
              <MousePointer2 className="h-3.5 w-3.5 shrink-0" />
              <span className="inline sm:hidden lg:inline text-[10px] min-[380px]:text-[11px] leading-none">
                Select
              </span>
              <span
                className={`hidden xl:inline font-mono-tech text-[10px] leading-none ${
                  tool.mode === 'select'
                    ? 'text-[#090A0D]/60'
                    : 'text-[#5C6475]'
                }`}
              >
                V
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSetTool({ mode: 'connect', fromNodeId: null })}
              title="Connect Wire Between Buildings (W)"
              aria-label="Connect Wire Between Buildings"
              aria-pressed={tool.mode === 'connect'}
              className={`relative flex h-10 2xl:h-11 flex-auto sm:flex-none sm:min-w-[40px] items-center justify-center gap-1 min-[380px]:gap-1.5 rounded-[2px] border px-1 min-[380px]:px-2 sm:px-2.5 transition-colors duration-100 cursor-pointer ${
                tool.mode === 'connect'
                  ? 'border-[#D8FF00] bg-[#D8FF00] font-bold text-[#090A0D]'
                  : highlightWire
                    ? 'border-[#22E584] bg-[#181B22] font-medium text-[#F4F6F9] hover:bg-[#1E222B]'
                    : 'border-[#282D3A] bg-[#181B22] font-medium text-[#9BA3B4] hover:border-[#3D4457] hover:bg-[#1E222B] hover:text-[#F4F6F9]'
              }`}
            >
              {highlightWire && tool.mode !== 'connect' && (
                <span
                  className="pointer-events-none absolute -top-1 -right-1 h-2 w-2 rounded-[1px] border border-[#111318] bg-[#22E584]"
                  aria-hidden="true"
                />
              )}
              <Cable className="h-3.5 w-3.5 shrink-0" />
              <span className="inline sm:hidden lg:inline text-[10px] min-[380px]:text-[11px] leading-none">
                Wire
              </span>
              <span
                className={`hidden xl:inline font-mono-tech text-[10px] leading-none ${
                  tool.mode === 'connect'
                    ? 'text-[#090A0D]/60'
                    : highlightWire
                      ? 'text-[#22E584]'
                      : 'text-[#5C6475]'
                }`}
              >
                W
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSetTool({ mode: 'delete' })}
              title="Remove Building or Wire (X)"
              aria-label="Remove Building or Wire"
              aria-pressed={tool.mode === 'delete'}
              className={`flex h-10 2xl:h-11 flex-auto sm:flex-none sm:min-w-[40px] items-center justify-center gap-1 min-[380px]:gap-1.5 rounded-[2px] border px-1 min-[380px]:px-2 sm:px-2.5 transition-colors duration-100 cursor-pointer ${
                tool.mode === 'delete'
                  ? 'border-[#FF2E4C] bg-[#FF2E4C] font-bold text-[#F4F6F9]'
                  : 'border-[#282D3A] bg-[#181B22] font-medium text-[#9BA3B4] hover:border-[#FF2E4C] hover:bg-[#1E222B] hover:text-[#F4F6F9]'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span className="inline sm:hidden lg:inline text-[10px] min-[380px]:text-[11px] leading-none">
                Delete
              </span>
              <span
                className={`hidden xl:inline font-mono-tech text-[10px] leading-none ${
                  tool.mode === 'delete'
                    ? 'text-[#F4F6F9]/75'
                    : 'text-[#5C6475]'
                }`}
              >
                X
              </span>
            </button>

            {tool.mode === 'place' && placingMeta && (
              <button
                type="button"
                onClick={() => handleToggleQuickRef(tool.kind)}
                title={`Building Guide: ${placingMeta.serviceName}`}
                aria-label={`Building Guide for ${placingMeta.serviceName}`}
                aria-expanded={pinnedKind === tool.kind}
                className={`flex h-10 2xl:h-11 flex-auto sm:flex-none sm:min-w-[40px] items-center justify-center gap-1 min-[380px]:gap-1.5 rounded-[2px] border px-1 min-[380px]:px-2 sm:px-2.5 transition-colors duration-100 cursor-pointer ${
                  pinnedKind === tool.kind
                    ? 'border-[#00E5FF] bg-[#00E5FF] font-bold text-[#090A0D]'
                    : 'border-[#00E5FF]/55 bg-[#181B22] font-medium text-[#00E5FF] hover:border-[#00E5FF] hover:bg-[#1E222B] hover:text-[#F4F6F9]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span className="inline sm:hidden lg:inline text-[10px] min-[380px]:text-[11px] leading-none">
                  Guide
                </span>
              </button>
            )}
          </div>

          {/* Left Hairline Divider (sm+ only) */}
          <div
            className="hidden sm:block sm:order-2 h-5 w-px shrink-0 bg-[#282D3A]"
            aria-hidden="true"
          />

          {/* Right Hairline Divider & CHAOS SWITCH (progressive disclosure) */}
          {(showChaos || activeChaosCount > 0) && (
            <>
              <div
                className="hidden sm:block sm:order-4 h-5 w-px shrink-0 bg-[#282D3A]"
                aria-hidden="true"
              />

              <button
                type="button"
                onClick={() => {
                  cancelHoverClose();
                  setHovered(null);
                  setPinnedKind(null);
                  onToggleChaos();
                }}
                aria-expanded={chaosOpen}
                aria-label={
                  activeChaosCount > 0
                    ? `Open Stress Tests & Traffic Controls (${activeChaosCount} active)`
                    : 'Open Stress Tests & Traffic Controls'
                }
                title="Open Stress Tests & Traffic Controls"
                className={`flex h-10 2xl:h-11 flex-auto sm:order-5 sm:flex-none sm:min-w-[40px] shrink-0 items-center justify-center gap-1 min-[380px]:gap-1.5 rounded-[2px] border px-1 min-[380px]:px-2 sm:px-2.5 transition-colors duration-100 cursor-pointer ${
                  activeChaosCount > 0
                    ? 'border-[#FF2E4C] bg-[#FF2E4C] font-bold text-[#F4F6F9] hover:bg-[#E02440]'
                    : chaosOpen
                      ? 'border-[#FF6B1A] bg-[#181B22] font-medium text-[#F4F6F9]'
                      : 'border-[#282D3A] bg-[#181B22] font-medium text-[#9BA3B4] hover:border-[#FF6B1A] hover:bg-[#1E222B] hover:text-[#F4F6F9]'
                }`}
              >
                <Flame
                  className={`h-3.5 w-3.5 shrink-0 ${
                    activeChaosCount > 0 ? 'text-[#F4F6F9]' : 'text-[#FF6B1A]'
                  }`}
                />
                <span className="inline sm:hidden lg:inline text-[10px] min-[380px]:text-[11px] leading-none whitespace-nowrap">
                  Stress Test
                </span>
                {activeChaosCount > 0 && (
                  <span className="font-mono-tech text-[10px] font-bold leading-none tabular-nums text-[#F4F6F9]">
                    {activeChaosCount}
                  </span>
                )}
              </button>
            </>
          )}
        </div>
      </nav>
    </div>
  );
}

export default BuildDock;
