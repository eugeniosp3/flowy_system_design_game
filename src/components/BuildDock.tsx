import { useEffect, useMemo, useRef, useState } from 'react';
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
  nodes?: CityNode[];
  highlightKinds?: readonly NodeKind[];
  highlightWire?: boolean;
  onSetTool: (tool: EditorTool) => void;
  onToggleChaos: () => void;
  onCapBlocked?: (kind: NodeKind) => void;
}

type DockCategory = Exclude<NodeCategory, 'source'>;

interface CategoryGroupSpec {
  category: DockCategory;
  label: string;
}

const CATEGORY_ORDER: readonly CategoryGroupSpec[] = [
  { category: 'edge', label: 'Edge' },
  { category: 'compute', label: 'Compute' },
  { category: 'async', label: 'Async' },
  { category: 'data', label: 'Data' },
  { category: 'reliability', label: 'Heal' },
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

const HOVER_CARD_WIDTH = 384;
const QUICK_REF_WIDTH = 440;

interface AnchoredCardState {
  kind: NodeKind;
  anchorX: number;
}

interface CounterPillSpec {
  text: string;
  className: string;
}

function formatHourlyCost(cost: number): string {
  return Number.isInteger(cost) ? `$${cost}` : `$${cost.toFixed(1)}`;
}

function computeClampedAnchorX(
  dockEl: HTMLDivElement | null,
  itemEl: HTMLElement,
  cardWidth: number
): number {
  if (!dockEl) {
    return cardWidth / 2;
  }
  const dockRect = dockEl.getBoundingClientRect();
  const itemRect = itemEl.getBoundingClientRect();
  const rawCenterX = itemRect.left - dockRect.left + itemRect.width / 2;
  const halfCardWidth = cardWidth / 2;
  if (dockRect.width <= cardWidth) {
    return dockRect.width / 2;
  }
  return Math.max(
    halfCardWidth,
    Math.min(dockRect.width - halfCardWidth, rawCenterX)
  );
}

function buildCounterPill(
  expectedCount: number,
  currentCount: number,
  maxCount: number
): CounterPillSpec | null {
  if (currentCount >= maxCount) {
    return {
      text: `MAX ${currentCount}/${maxCount}`,
      className: 'border-[#DC3C32] bg-[#DC3C32] text-[#ECE2D0]',
    };
  }

  if (expectedCount > 0) {
    if (currentCount === expectedCount) {
      return {
        text: `${currentCount}/${expectedCount} ✓`,
        className: 'border-[#4FB26B] bg-[#172B1F] text-[#4FB26B]',
      };
    }
    if (currentCount > expectedCount) {
      return {
        text: `${currentCount}/${expectedCount}`,
        className: 'border-[#F1AA1C] bg-[#2B2212] text-[#F1AA1C]',
      };
    }
    return {
      text: `${currentCount}/${expectedCount}`,
      className: 'border-[#383D4C] bg-[#14161C] text-[#9A9589]',
    };
  }

  if (currentCount > 0) {
    return {
      text: `${currentCount}`,
      className: 'border-[#383D4C] bg-[#14161C] text-[#C7C0B3]',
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
  nodes,
  highlightKinds,
  highlightWire = false,
  onSetTool,
  onToggleChaos,
  onCapBlocked,
}: BuildDockProps) {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState<AnchoredCardState | null>(null);
  const [pinnedRef, setPinnedRef] = useState<AnchoredCardState | null>(null);
  const providerProfile = CLOUD_PROVIDERS[cloudProvider];

  const safeNodes = useMemo(() => nodes ?? [], [nodes]);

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
      CATEGORY_ORDER.map((group) => ({
        ...group,
        kinds: uniqueUnlocked.filter(
          (kind) => NODE_CATALOG[kind].category === group.category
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

  // Reset pinned quick-reference when switching missions
  useEffect(() => {
    setPinnedRef(null);
    setHovered(null);
  }, [mission.id]);

  // Dismiss pinned quick-reference on Escape or outside click
  useEffect(() => {
    if (!pinnedRef) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinnedRef(null);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      const dockEl = dockRef.current;
      if (dockEl && !dockEl.contains(event.target as Node)) {
        setPinnedRef(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [pinnedRef]);

  const handleHoverEnter = (kind: NodeKind, el: HTMLElement) => {
    const clampedX = computeClampedAnchorX(
      dockRef.current,
      el,
      HOVER_CARD_WIDTH
    );
    setHovered({ kind, anchorX: clampedX });
  };

  const handleToggleQuickRef = (kind: NodeKind, el: HTMLElement) => {
    setHovered(null);
    setPinnedRef((prev) => {
      if (prev && prev.kind === kind) {
        return null;
      }
      const clampedX = computeClampedAnchorX(
        dockRef.current,
        el,
        QUICK_REF_WIDTH
      );
      return { kind, anchorX: clampedX };
    });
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

  // Hover Spec Card data (hidden while a Quick Reference Popover is pinned)
  const showHoverCard = Boolean(hovered && !pinnedRef);
  const hoveredKind = showHoverCard && hovered ? hovered.kind : null;
  const hoveredEntry = hoveredKind ? NODE_CATALOG[hoveredKind] : null;
  const hoveredMeta = hoveredKind
    ? getNodeDisplayMeta(hoveredKind, cloudProvider)
    : null;
  const hoveredGuide = hoveredKind ? COMPONENT_GUIDES[hoveredKind] : null;
  const hoveredCap = hoveredKind
    ? checkPlacementCap(hoveredKind, safeNodes)
    : null;
  const hoveredRec = hoveredKind
    ? (fleetPlanByKind.get(hoveredKind) ?? null)
    : null;
  const HoveredIcon = hoveredKind ? NODE_ICONS[hoveredKind] : null;

  const hoveredLatencyDelta =
    hoveredEntry && hoveredMeta && hoveredEntry.baseLatencyMs > 0
      ? hoveredMeta.effectiveLatency - hoveredEntry.baseLatencyMs
      : 0;

  // Pinned '?' Quick Reference Popover data
  const pinnedKind = pinnedRef ? pinnedRef.kind : null;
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

  const pinnedLatencyDelta =
    pinnedEntry && pinnedMeta && pinnedEntry.baseLatencyMs > 0
      ? pinnedMeta.effectiveLatency - pinnedEntry.baseLatencyMs
      : 0;

  return (
    <div
      ref={dockRef}
      className="pointer-events-auto absolute bottom-3 left-1/2 z-30 max-w-[calc(100%-1.5rem)] -translate-x-1/2"
    >
      {/* Solid Opaque Matte Hardware Spec Card anchored above hovered building */}
      {showHoverCard &&
        hovered &&
        hoveredEntry &&
        hoveredMeta &&
        hoveredGuide &&
        hoveredCap &&
        HoveredIcon && (
          <div
            role="tooltip"
            style={{ left: `${hovered.anchorX}px` }}
            className="pointer-events-none absolute bottom-full mb-2.5 w-[384px] max-w-[calc(100vw-2rem)] -translate-x-1/2 overflow-hidden rounded-[4px] border border-[#3A3F4D] bg-[#15171D] shadow-[0_14px_32px_rgba(0,0,0,0.78)]"
          >
            <div
              className="h-[2px] w-full"
              style={{
                backgroundColor: hoveredCap.allowed
                  ? hoveredEntry.accentColor
                  : '#DC3C32',
              }}
            />
            <div className="space-y-2 p-3">
              {/* Active Cloud Service Name + Generic DDIA Role */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-[#2D313D] bg-[#1C1F27]"
                    style={{
                      color: hoveredCap.allowed
                        ? hoveredEntry.accentColor
                        : '#DC3C32',
                    }}
                  >
                    <HoveredIcon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-semibold text-[#ECE2D0]">
                      {hoveredMeta.serviceName}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#9A9589]">
                      <span className="truncate">{hoveredEntry.name}</span>
                      <span className="text-[#565C6E]">·</span>
                      <span className="shrink-0 font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#F1AA1C]">
                        {hoveredEntry.category === 'reliability'
                          ? 'Heal'
                          : hoveredEntry.category}
                      </span>
                    </div>
                  </div>
                </div>

                <span
                  className="shrink-0 rounded-[2px] border bg-[#1C1F27] px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider"
                  style={{
                    borderColor: providerProfile.badgeColor,
                    color: providerProfile.badgeColor,
                  }}
                >
                  {providerProfile.shortName}
                </span>
              </div>

              {/* Plain-English "What is it?" */}
              <div className="rounded-[3px] border border-[#2D313D] bg-[#1A1D25] px-2.5 py-1.5">
                <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.14em] text-[#9A9589]">
                  What is it?
                </span>
                <p className="mt-0.5 text-[11px] leading-snug text-[#DDD6C9]">
                  {hoveredGuide.whatIsIt}
                </p>
              </div>

              {/* Expected for this Mission & Hard Cap */}
              {!hoveredCap.allowed ? (
                <div className="flex items-start gap-2 rounded-[3px] border border-[#DC3C32] bg-[#261618] px-2.5 py-1.5">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC3C32]" />
                  <div className="min-w-0 font-mono-tech text-[10px] leading-snug">
                    <div className="font-bold uppercase tracking-wider text-[#ECE2D0]">
                      MAX {hoveredCap.currentCount}/{hoveredCap.maxCount} · Hard
                      Cap Reached
                    </div>
                    <div className="mt-0.5 font-sans text-[10.5px] text-[#DFC4C0]">
                      Click tile or{' '}
                      <span className="font-mono-tech font-bold text-[#ECE2D0]">
                        ?
                      </span>{' '}
                      to see why &amp; better scaling alternatives.
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-[3px] border border-[#2D313D] bg-[#1C1F27] px-2.5 py-1.5 font-mono-tech text-[10px] tabular-nums">
                  <div className="flex items-center gap-1.5 text-[#ECE2D0]">
                    <span className="text-[#9A9589]">Expected:</span>
                    <span
                      className={`font-bold ${
                        (hoveredRec?.expectedCount ?? 0) > 0
                          ? hoveredCap.currentCount ===
                            (hoveredRec?.expectedCount ?? 0)
                            ? 'text-[#4FB26B]'
                            : hoveredCap.currentCount >
                                (hoveredRec?.expectedCount ?? 0)
                              ? 'text-[#F1AA1C]'
                              : 'text-[#ECE2D0]'
                          : 'text-[#9A9589]'
                      }`}
                    >
                      {(hoveredRec?.expectedCount ?? 0) > 0
                        ? `${hoveredRec?.expectedCount} (${hoveredCap.currentCount}/${hoveredRec?.expectedCount})`
                        : hoveredCap.currentCount > 0
                          ? `Optional (${hoveredCap.currentCount} placed)`
                          : 'Optional'}
                    </span>
                  </div>
                  <div className="text-[#B8B2A6]">
                    <span className="text-[#9A9589]">Hard Cap:</span> max{' '}
                    <span className="font-semibold text-[#ECE2D0]">
                      {hoveredCap.maxCount}
                    </span>{' '}
                    <span className="text-[#6E7280]">—</span>{' '}
                    <span className="text-[#F1AA1C]">
                      Sweet spot: {hoveredGuide.sweetSpot}
                    </span>
                  </div>
                </div>
              )}

              {/* Selectable Variants / Modes preview (e.g. L7 vs L4 Load Balancer) */}
              {hoveredGuide.variants && hoveredGuide.variants.length > 0 && (
                <div className="rounded-[3px] border border-[#2D313D] border-l-2 border-l-[#1FBAC4] bg-[#172026] px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 font-mono-tech text-[9px] font-semibold uppercase tracking-[0.14em] text-[#1FBAC4]">
                      <Sliders className="h-2.5 w-2.5" />
                      Modes · {hoveredGuide.variantGroupLabel ?? 'Variants'}
                    </span>
                    <span className="font-mono-tech text-[8.5px] uppercase tracking-wider text-[#9A9589]">
                      Press ? to compare
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#ECE2D0]">
                    <span className="font-semibold text-[#ECE2D0]">
                      {hoveredGuide.variants.map((v) => v.label).join(' · ')}
                    </span>
                    <span className="text-[#B8B2A6]">
                      {' '}
                      — click after dropping to compare &amp; switch!
                    </span>
                  </p>
                </div>
              )}

              {/* Monospace Hardware Spec Strip: Capacity / Latency / Cost */}
              <div className="grid grid-cols-3 divide-x divide-[#2D313D] rounded-[3px] border border-[#2D313D] bg-[#1C1F27]">
                <div className="px-2.5 py-1.5">
                  <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-wider text-[#9A9589]">
                    <Gauge className="h-2.5 w-2.5 text-[#1FBAC4]" />
                    Capacity
                  </div>
                  <div className="mt-0.5 font-mono-tech text-xs font-semibold text-[#ECE2D0] tabular-nums">
                    {hoveredEntry.baseCapacityQps}{' '}
                    <span className="text-[10px] font-normal text-[#9A9589]">
                      QPS
                    </span>
                  </div>
                </div>

                <div className="px-2.5 py-1.5">
                  <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-wider text-[#9A9589]">
                    <Timer className="h-2.5 w-2.5 text-[#4FB26B]" />
                    Latency
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1 font-mono-tech text-xs font-semibold text-[#ECE2D0] tabular-nums">
                    <span>{hoveredMeta.effectiveLatency}ms</span>
                    {hoveredLatencyDelta !== 0 && (
                      <span
                        className={`text-[9px] ${
                          hoveredLatencyDelta < 0
                            ? 'text-[#4FB26B]'
                            : 'text-[#E86A24]'
                        }`}
                      >
                        {hoveredLatencyDelta > 0
                          ? `+${hoveredLatencyDelta}`
                          : hoveredLatencyDelta}
                      </span>
                    )}
                  </div>
                </div>

                <div className="px-2.5 py-1.5">
                  <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-wider text-[#9A9589]">
                    <DollarSign className="h-2.5 w-2.5 text-[#F1AA1C]" />
                    Cost
                  </div>
                  <div className="mt-0.5 font-mono-tech text-xs font-semibold text-[#F1AA1C] tabular-nums">
                    {formatHourlyCost(hoveredMeta.effectiveCost)}
                    <span className="text-[10px] font-normal text-[#9A9589]">
                      /hr
                    </span>
                  </div>
                </div>
              </div>

              {/* DDIA Concept + Active Cloud Staff Note */}
              <div className="space-y-1.5">
                <div className="flex items-start gap-2 rounded-[3px] border border-[#2D313D] border-l-2 border-l-[#1FBAC4] bg-[#1C1F27] px-2.5 py-1.5">
                  <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1FBAC4]" />
                  <div className="min-w-0">
                    <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.14em] text-[#9A9589]">
                      DDIA Concept
                    </span>
                    <p className="text-[11px] font-medium leading-snug text-[#ECE2D0]">
                      {hoveredEntry.ddiaConcept}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-[3px] border border-[#2D313D] border-l-2 border-l-[#F1AA1C] bg-[#1C1F27] px-2.5 py-1.5">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F1AA1C]" />
                  <div className="min-w-0">
                    <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.14em] text-[#F1AA1C]">
                      Staff Note · {providerProfile.name}
                    </span>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#D4CEC2]">
                      {hoveredMeta.staffNote}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

      {/* Pinned '?' Solid Matte Quick Reference Popover (Pre-Placement Learn & Variant Compare) */}
      {pinnedRef &&
        pinnedKind &&
        pinnedEntry &&
        pinnedMeta &&
        pinnedGuide &&
        pinnedCap &&
        PinnedIcon && (
          <div
            role="dialog"
            aria-label={`${pinnedMeta.serviceName} Quick Reference`}
            style={{ left: `${pinnedRef.anchorX}px` }}
            className="pointer-events-auto absolute bottom-full mb-2.5 flex max-h-[min(70vh,560px)] w-[440px] max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col overflow-hidden rounded-[4px] border border-[#444A5B] bg-[#15171D] shadow-[0_18px_40px_rgba(0,0,0,0.85)]"
          >
            {/* Top 2px solid color bar */}
            <div
              className="h-[2px] w-full shrink-0"
              style={{
                backgroundColor: pinnedCap.allowed
                  ? pinnedEntry.accentColor
                  : '#DC3C32',
              }}
            />

            {/* Popover Header */}
            <div className="flex shrink-0 items-start justify-between gap-2 border-b border-[#2D313D] bg-[#1A1D25] px-3 py-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <span
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-[#2D313D] bg-[#15171D]"
                  style={{
                    color: pinnedCap.allowed
                      ? pinnedEntry.accentColor
                      : '#DC3C32',
                  }}
                >
                  <PinnedIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate font-display text-[15px] font-semibold leading-tight text-[#ECE2D0]">
                      {pinnedMeta.serviceName}
                    </span>
                    <span className="rounded-[2px] border border-[#1FBAC4] bg-[#132227] px-1.5 py-[1px] font-mono-tech text-[8.5px] font-bold uppercase tracking-wider text-[#1FBAC4]">
                      Quick Guide
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#9A9589]">
                    <span className="truncate">{pinnedEntry.name}</span>
                    <span className="text-[#565C6E]">·</span>
                    <span
                      className="shrink-0 font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider"
                      style={{ color: providerProfile.badgeColor }}
                    >
                      {providerProfile.shortName}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPinnedRef(null)}
                aria-label="Close quick reference"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] border border-[#2F333F] bg-[#15171D] text-[#9A9589] transition-colors hover:border-[#4B5163] hover:bg-[#232732] hover:text-[#ECE2D0] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
              {/* Headline & Plain-English What is it? */}
              <div>
                <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#F1AA1C]">
                  {pinnedGuide.headline}
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-[#E4DDD0]">
                  {pinnedGuide.whatIsIt}
                </p>
              </div>

              {/* When to Use */}
              <div className="rounded-[3px] border border-[#2D313D] bg-[#1C1F27] px-2.5 py-2">
                <div className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.14em] text-[#4FB26B]">
                  When to Use
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-[#D4CEC2]">
                  {pinnedGuide.whenToUse}
                </p>
              </div>

              {/* Fleet Plan & Hard Cap Guardrail */}
              <div className="space-y-2 rounded-[3px] border border-[#2D313D] bg-[#1A1D25] p-2.5">
                <div className="grid grid-cols-3 divide-x divide-[#2D313D] rounded-[3px] border border-[#2D313D] bg-[#14161C] font-mono-tech tabular-nums">
                  <div className="px-2 py-1.5">
                    <div className="text-[8.5px] uppercase tracking-wider text-[#9A9589]">
                      On Canvas
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-bold ${
                        !pinnedCap.allowed
                          ? 'text-[#DC3C32]'
                          : 'text-[#ECE2D0]'
                      }`}
                    >
                      {pinnedCap.currentCount}
                    </div>
                  </div>
                  <div className="px-2 py-1.5">
                    <div className="text-[8.5px] uppercase tracking-wider text-[#9A9589]">
                      Expected
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-bold ${
                        (pinnedRec?.expectedCount ?? 0) > 0
                          ? pinnedCap.currentCount ===
                            (pinnedRec?.expectedCount ?? 0)
                            ? 'text-[#4FB26B]'
                            : 'text-[#F1AA1C]'
                          : 'text-[#9A9589]'
                      }`}
                    >
                      {(pinnedRec?.expectedCount ?? 0) > 0
                        ? pinnedRec?.expectedCount
                        : 'Optional'}
                    </div>
                  </div>
                  <div className="px-2 py-1.5">
                    <div className="text-[8.5px] uppercase tracking-wider text-[#9A9589]">
                      Hard Cap
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-[#ECE2D0]">
                      max {pinnedCap.maxCount}
                    </div>
                  </div>
                </div>

                <div className="text-[11px] leading-snug text-[#C7C0B3]">
                  <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider text-[#F1AA1C]">
                    Sweet Spot ({pinnedGuide.sweetSpot}):{' '}
                  </span>
                  {pinnedGuide.scalingRule}
                </div>

                {/* Cap Guardrail Explanation */}
                <div
                  className={`rounded-[3px] border px-2.5 py-2 ${
                    !pinnedCap.allowed
                      ? 'border-[#DC3C32] bg-[#281618]'
                      : 'border-[#332B27] border-l-2 border-l-[#E86A24] bg-[#1D191A]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-wider text-[#ECE2D0]">
                    {!pinnedCap.allowed ? (
                      <Lock className="h-3 w-3 shrink-0 text-[#DC3C32]" />
                    ) : (
                      <AlertTriangle className="h-3 w-3 shrink-0 text-[#E86A24]" />
                    )}
                    <span>
                      {!pinnedCap.allowed
                        ? pinnedGuide.capTitle
                        : `Why Hard-Capped at ${pinnedCap.maxCount}?`}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#DECFC8]">
                    {pinnedGuide.capReason}
                  </p>
                  <p className="mt-1 text-[10.5px] leading-snug text-[#F1AA1C]">
                    <span className="font-mono-tech text-[9px] font-bold uppercase tracking-wider">
                      Better Scaling:{' '}
                    </span>
                    {pinnedGuide.recommendedAlternative}
                  </p>
                </div>
              </div>

              {/* Selectable Modes / Variants Comparison (e.g. L7 Application LB vs L4 Network LB) */}
              {pinnedGuide.variants && pinnedGuide.variants.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#1FBAC4]">
                      <Sliders className="h-3 w-3" />
                      {pinnedGuide.variantGroupLabel ?? 'Selectable Modes'}
                    </span>
                    <span className="font-mono-tech text-[9px] text-[#9A9589]">
                      Switch live after dropping
                    </span>
                  </div>

                  <div className="space-y-2">
                    {pinnedGuide.variants.map((variant) => {
                      const isDefault =
                        variant.value === pinnedGuide.defaultVariant;
                      return (
                        <div
                          key={variant.value}
                          className="rounded-[3px] border border-[#2D313D] bg-[#1C1F27] p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate font-display text-[13px] font-semibold text-[#ECE2D0]">
                                {variant.label}
                              </span>
                              {isDefault && (
                                <span className="shrink-0 rounded-[2px] border border-[#3E4454] bg-[#14161C] px-1 py-[1px] font-mono-tech text-[8px] font-bold uppercase tracking-wider text-[#9A9589]">
                                  Default
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 rounded-[2px] border border-[#1FBAC4] bg-[#132227] px-1.5 py-[1px] font-mono-tech text-[8.5px] font-bold uppercase tracking-wider text-[#1FBAC4]">
                              {variant.shortTag}
                            </span>
                          </div>

                          <p className="mt-1 text-[11px] leading-snug text-[#D4CEC2]">
                            {variant.summary}
                          </p>

                          <div className="mt-2 grid grid-cols-2 gap-2 text-[10.5px] leading-snug">
                            <div className="rounded-[2px] border border-[#24322A] bg-[#151D19] p-1.5">
                              <div className="font-mono-tech text-[8.5px] font-bold uppercase tracking-wider text-[#4FB26B]">
                                Pros
                              </div>
                              <ul className="mt-1 space-y-0.5 text-[#CDE0D3]">
                                {variant.pros.map((pro) => (
                                  <li
                                    key={pro}
                                    className="flex items-start gap-1"
                                  >
                                    <Check className="mt-0.5 h-2.5 w-2.5 shrink-0 text-[#4FB26B]" />
                                    <span>{pro}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="rounded-[2px] border border-[#362821] bg-[#1E1917] p-1.5">
                              <div className="font-mono-tech text-[8.5px] font-bold uppercase tracking-wider text-[#E86A24]">
                                Trade-offs
                              </div>
                              <ul className="mt-1 space-y-0.5 text-[#DECAC0]">
                                {variant.cons.map((con) => (
                                  <li
                                    key={con}
                                    className="flex items-start gap-1"
                                  >
                                    <span className="mt-[1px] shrink-0 font-mono-tech text-[10px] font-bold leading-none text-[#E86A24]">
                                      −
                                    </span>
                                    <span>{con}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          <div className="mt-2 flex flex-col gap-0.5 border-t border-[#2A2E3A] pt-1.5 text-[10.5px]">
                            <div className="text-[#C7C0B3]">
                              <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-wider text-[#F1AA1C]">
                                Best for:{' '}
                              </span>
                              {variant.bestFor}
                            </div>
                            <div className="font-mono-tech text-[9.5px] text-[#1FBAC4]">
                              Sim: {variant.simEffect}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Compact Hardware Spec Strip */}
              <div className="grid grid-cols-3 divide-x divide-[#2D313D] rounded-[3px] border border-[#2D313D] bg-[#1C1F27]">
                <div className="px-2.5 py-1.5">
                  <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-wider text-[#9A9589]">
                    <Gauge className="h-2.5 w-2.5 text-[#1FBAC4]" />
                    Capacity
                  </div>
                  <div className="mt-0.5 font-mono-tech text-xs font-semibold text-[#ECE2D0] tabular-nums">
                    {pinnedEntry.baseCapacityQps}{' '}
                    <span className="text-[10px] font-normal text-[#9A9589]">
                      QPS
                    </span>
                  </div>
                </div>

                <div className="px-2.5 py-1.5">
                  <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-wider text-[#9A9589]">
                    <Timer className="h-2.5 w-2.5 text-[#4FB26B]" />
                    Latency
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1 font-mono-tech text-xs font-semibold text-[#ECE2D0] tabular-nums">
                    <span>{pinnedMeta.effectiveLatency}ms</span>
                    {pinnedLatencyDelta !== 0 && (
                      <span
                        className={`text-[9px] ${
                          pinnedLatencyDelta < 0
                            ? 'text-[#4FB26B]'
                            : 'text-[#E86A24]'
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
                  <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-wider text-[#9A9589]">
                    <DollarSign className="h-2.5 w-2.5 text-[#F1AA1C]" />
                    Cost
                  </div>
                  <div className="mt-0.5 font-mono-tech text-xs font-semibold text-[#F1AA1C] tabular-nums">
                    {formatHourlyCost(pinnedMeta.effectiveCost)}
                    <span className="text-[10px] font-normal text-[#9A9589]">
                      /hr
                    </span>
                  </div>
                </div>
              </div>

              {/* DDIA Concept & Staff Note */}
              <div className="space-y-1.5">
                <div className="flex items-start gap-2 rounded-[3px] border border-[#2D313D] border-l-2 border-l-[#1FBAC4] bg-[#1C1F27] px-2.5 py-1.5">
                  <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1FBAC4]" />
                  <div className="min-w-0">
                    <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.14em] text-[#9A9589]">
                      DDIA Concept
                    </span>
                    <p className="text-[11px] font-medium leading-snug text-[#ECE2D0]">
                      {pinnedEntry.ddiaConcept}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-[3px] border border-[#2D313D] border-l-2 border-l-[#F1AA1C] bg-[#1C1F27] px-2.5 py-1.5">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F1AA1C]" />
                  <div className="min-w-0">
                    <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.14em] text-[#F1AA1C]">
                      Staff Note · {providerProfile.name}
                    </span>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#D4CEC2]">
                      {pinnedMeta.staffNote}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Action Strip */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#2D313D] bg-[#1A1D25] px-3 py-2">
              <span className="font-mono-tech text-[9.5px] text-[#9A9589]">
                {pinnedCap.allowed
                  ? pinnedGuide.variants && pinnedGuide.variants.length > 0
                    ? 'Drop on canvas, then click to switch modes.'
                    : 'Press Esc or click outside to close.'
                  : `Hard-capped at ${pinnedCap.maxCount} to enforce realistic scaling.`}
              </span>

              {pinnedCap.allowed ? (
                <button
                  type="button"
                  onClick={() => {
                    onSetTool({ mode: 'place', kind: pinnedKind });
                    setPinnedRef(null);
                  }}
                  className="shrink-0 rounded-[3px] border border-[#F1AA1C] bg-[#F1AA1C] px-2.5 py-1 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#111216] transition-colors hover:bg-[#F7BA3D] cursor-pointer"
                >
                  Place {pinnedMeta.shortLabel}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPinnedRef(null);
                    onCapBlocked?.(pinnedKind);
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-[3px] border border-[#DC3C32] bg-[#DC3C32] px-2.5 py-1 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#ECE2D0] transition-colors hover:bg-[#C6332A] cursor-pointer"
                >
                  <Lock className="h-3 w-3" />
                  MAX {pinnedCap.currentCount}/{pinnedCap.maxCount}
                </button>
              )}
            </div>
          </div>
        )}

      {/* Solid Opaque Matte Hardware Console Tray */}
      <nav
        aria-label="Architecture Build Dock"
        className="flex items-stretch gap-2 rounded-[4px] border border-[#303440] bg-[#15171D] px-2.5 py-2 shadow-[0_12px_28px_rgba(0,0,0,0.72)]"
      >
        {/* LEFT MECHANICAL TOOL SWITCHES */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Select (V) */}
          <button
            type="button"
            onClick={() => onSetTool({ mode: 'select' })}
            title="Select & Inspect Nodes (V)"
            aria-pressed={tool.mode === 'select'}
            className={`group relative flex h-[54px] min-w-[60px] flex-col items-center justify-center gap-1 rounded-[3px] border px-2 transition-colors duration-100 cursor-pointer ${
              tool.mode === 'select'
                ? 'border-[#F1AA1C] bg-[#F1AA1C] text-[#111216]'
                : 'border-[#2F333F] bg-[#1D2028] text-[#B8B2A6] hover:border-[#4B5163] hover:bg-[#242833] hover:text-[#ECE2D0]'
            }`}
          >
            <MousePointer2 className="h-4 w-4" />
            <span className="flex items-center gap-1 text-[10.5px] font-semibold leading-none">
              Select
              <kbd
                className={`rounded-[2px] px-1 py-[1px] font-mono-tech text-[9px] leading-none ${
                  tool.mode === 'select'
                    ? 'bg-[#111216] text-[#F1AA1C]'
                    : 'border border-[#2F333F] bg-[#14161C] text-[#9A9589]'
                }`}
              >
                V
              </kbd>
            </span>
          </button>

          {/* Wire Conduit (W) */}
          <button
            type="button"
            onClick={() => onSetTool({ mode: 'connect', fromNodeId: null })}
            title="Wire Conduit Between Nodes (W)"
            aria-pressed={tool.mode === 'connect'}
            className={`group relative flex h-[54px] min-w-[64px] flex-col items-center justify-center gap-1 rounded-[3px] border px-2 transition-colors duration-100 cursor-pointer ${
              tool.mode === 'connect'
                ? 'border-[#F1AA1C] bg-[#F1AA1C] text-[#111216]'
                : highlightWire
                  ? 'border-[#4FB26B] bg-[#19241E] text-[#ECE2D0] hover:bg-[#1F2E26]'
                  : 'border-[#2F333F] bg-[#1D2028] text-[#B8B2A6] hover:border-[#4B5163] hover:bg-[#242833] hover:text-[#ECE2D0]'
            }`}
          >
            {highlightWire && tool.mode !== 'connect' && (
              <span
                className="pointer-events-none absolute -top-1 -right-1 h-2.5 w-2.5 rounded-[1px] border border-[#15171D] bg-[#4FB26B] animate-pulse"
                aria-hidden="true"
              />
            )}
            <Cable className="h-4 w-4" />
            <span className="flex items-center gap-1 text-[10.5px] font-semibold leading-none">
              Wire
              <kbd
                className={`rounded-[2px] px-1 py-[1px] font-mono-tech text-[9px] leading-none ${
                  tool.mode === 'connect'
                    ? 'bg-[#111216] text-[#F1AA1C]'
                    : highlightWire
                      ? 'border border-[#4FB26B] bg-[#14161C] text-[#4FB26B]'
                      : 'border border-[#2F333F] bg-[#14161C] text-[#9A9589]'
                }`}
              >
                W
              </kbd>
            </span>
          </button>

          {/* Delete (X) */}
          <button
            type="button"
            onClick={() => onSetTool({ mode: 'delete' })}
            title="Delete Node or Conduit (X)"
            aria-pressed={tool.mode === 'delete'}
            className={`group relative flex h-[54px] min-w-[60px] flex-col items-center justify-center gap-1 rounded-[3px] border px-2 transition-colors duration-100 cursor-pointer ${
              tool.mode === 'delete'
                ? 'border-[#DC3C32] bg-[#DC3C32] text-[#ECE2D0]'
                : 'border-[#2F333F] bg-[#1D2028] text-[#B8B2A6] hover:border-[#DC3C32] hover:bg-[#261B1C] hover:text-[#ECE2D0]'
            }`}
          >
            <Trash2 className="h-4 w-4" />
            <span className="flex items-center gap-1 text-[10.5px] font-semibold leading-none">
              Delete
              <kbd
                className={`rounded-[2px] px-1 py-[1px] font-mono-tech text-[9px] leading-none ${
                  tool.mode === 'delete'
                    ? 'bg-[#15171D] text-[#ECE2D0]'
                    : 'border border-[#2F333F] bg-[#14161C] text-[#9A9589]'
                }`}
              >
                X
              </kbd>
            </span>
          </button>
        </div>

        {/* Hardware Seam Divider */}
        <div className="my-1 w-px shrink-0 bg-[#2D313D]" />

        {/* CENTER BUILDING PALETTE */}
        <div
          className="flex min-w-0 max-w-[min(72vw,980px)] items-end gap-2.5 overflow-x-auto pb-0.5 pt-0.5"
          onScroll={() => setHovered(null)}
        >
          {groupedCategories.map((group, groupIndex) => (
            <div key={group.category} className="flex shrink-0 items-end gap-2.5">
              {groupIndex > 0 && (
                <div className="mb-1 h-9 w-px shrink-0 bg-[#262A35]" />
              )}

              <div className="flex flex-col gap-1">
                <span className="px-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-[0.16em] text-[#9A9589]">
                  {group.label}
                </span>

                <div className="flex items-center gap-1.5">
                  {group.kinds.map((kind) => {
                    const entry = NODE_CATALOG[kind];
                    const meta = getNodeDisplayMeta(kind, cloudProvider);
                    const guide = COMPONENT_GUIDES[kind];
                    const cap = checkPlacementCap(kind, safeNodes);
                    const rec = fleetPlanByKind.get(kind);
                    const expectedCount = rec?.expectedCount ?? 0;
                    const isCapped = !cap.allowed;
                    const counterPill = buildCounterPill(
                      expectedCount,
                      cap.currentCount,
                      cap.maxCount
                    );
                    const hasVariants = Boolean(
                      guide.variants && guide.variants.length > 0
                    );
                    const Icon = NODE_ICONS[kind];
                    const isPlacing =
                      !isCapped &&
                      tool.mode === 'place' &&
                      tool.kind === kind;
                    const isGuided =
                      !isPlacing &&
                      !isCapped &&
                      Boolean(highlightKinds && highlightKinds.includes(kind));
                    const isPinned = pinnedRef?.kind === kind;

                    const tileSurfaceClass = isCapped
                      ? 'border-[#DC3C32] bg-[#211517] hover:bg-[#2A191C]'
                      : isPlacing
                        ? 'border-[#F1AA1C] bg-[#24211A]'
                        : isPinned
                          ? 'border-[#1FBAC4] bg-[#162228]'
                          : isGuided
                            ? 'border-[#4FB26B] bg-[#1A241F] hover:bg-[#1F2C26]'
                            : 'border-[#2D313D] bg-[#1C1F27] hover:border-[#484E60] hover:bg-[#222630]';

                    return (
                      <div
                        key={kind}
                        onMouseEnter={(e) =>
                          handleHoverEnter(kind, e.currentTarget)
                        }
                        onMouseLeave={() => setHovered(null)}
                        className={`group relative flex h-[48px] min-w-[126px] max-w-[164px] overflow-hidden rounded-[3px] border transition-colors duration-100 ${tileSurfaceClass}`}
                      >
                        {/* Crisp 2px solid top painted color bar */}
                        <span
                          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                          style={{
                            backgroundColor: isCapped
                              ? '#DC3C32'
                              : entry.accentColor,
                          }}
                          aria-hidden="true"
                        />

                        {/* Primary building placement / cap-guardrail trigger */}
                        <button
                          type="button"
                          aria-pressed={isPlacing}
                          aria-label={
                            isCapped
                              ? `${meta.serviceName} capped at ${cap.currentCount} of ${cap.maxCount}. Click for scaling guidance.`
                              : `Place ${meta.serviceName}`
                          }
                          onClick={() => handlePlaceClick(kind)}
                          onFocus={(e) => {
                            const container = e.currentTarget.parentElement;
                            if (container) {
                              handleHoverEnter(kind, container);
                            }
                          }}
                          onBlur={() => setHovered(null)}
                          className="flex min-w-0 flex-1 flex-col justify-between pt-[5px] pb-1 pl-2 pr-1.5 text-left cursor-pointer focus:outline-none"
                        >
                          {/* Row 1: Icon + Short Label + Live Expected Fleet Counter Pill */}
                          <div className="flex w-full min-w-0 items-center justify-between gap-1">
                            <div className="flex min-w-0 items-center gap-1">
                              {isCapped ? (
                                <Lock className="h-3 w-3 shrink-0 text-[#DC3C32]" />
                              ) : (
                                <Icon
                                  className="h-3 w-3 shrink-0"
                                  style={{ color: entry.accentColor }}
                                />
                              )}
                              <span
                                className={`truncate font-mono-tech text-[9.5px] font-bold uppercase tracking-wider ${
                                  isCapped
                                    ? 'text-[#D6BEBA]'
                                    : 'text-[#ECE2D0]'
                                }`}
                              >
                                {meta.shortLabel}
                              </span>
                              {isGuided && (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-[1px] bg-[#4FB26B] animate-pulse"
                                  aria-hidden="true"
                                />
                              )}
                            </div>

                            {counterPill && (
                              <span
                                className={`shrink-0 rounded-[2px] border px-1 py-[1px] font-mono-tech text-[8.5px] font-bold leading-none tabular-nums ${counterPill.className}`}
                              >
                                {counterPill.text}
                              </span>
                            )}
                          </div>

                          {/* Row 2: Service Name + Hourly Cost */}
                          <div className="flex w-full min-w-0 items-baseline justify-between gap-1.5">
                            <span
                              className={`min-w-0 truncate text-[10.5px] font-medium leading-tight ${
                                isCapped
                                  ? 'text-[#B99E9A]'
                                  : isPlacing
                                    ? 'text-[#ECE2D0]'
                                    : 'text-[#B8B2A6] group-hover:text-[#ECE2D0]'
                              }`}
                            >
                              {meta.serviceName}
                            </span>

                            <span
                              className={`shrink-0 font-mono-tech text-[9px] font-medium tabular-nums ${
                                isCapped
                                  ? 'text-[#9B7E7A]'
                                  : isPlacing
                                    ? 'text-[#F1AA1C]'
                                    : 'text-[#9A9589] group-hover:text-[#ECE2D0]'
                              }`}
                            >
                              {formatHourlyCost(meta.effectiveCost)}
                              <span
                                className={`text-[8px] ${
                                  isCapped
                                    ? 'text-[#7C6360]'
                                    : isPlacing
                                      ? 'text-[#C89328]'
                                      : 'text-[#6E6B64]'
                                }`}
                              >
                                /h
                              </span>
                            </span>
                          </div>
                        </button>

                        {/* Tiny clickable '?' Quick-Read Info Tab */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const container = e.currentTarget.parentElement;
                            handleToggleQuickRef(
                              kind,
                              container ?? e.currentTarget
                            );
                          }}
                          aria-label={`Quick guide for ${meta.serviceName}`}
                          aria-expanded={isPinned}
                          title={`Quick guide & modes: ${guide.headline}`}
                          className={`mt-[2px] flex w-[20px] shrink-0 flex-col items-center justify-center border-l transition-colors duration-100 cursor-pointer ${
                            isPinned
                              ? 'border-[#1FBAC4] bg-[#1FBAC4] text-[#111216]'
                              : isCapped
                                ? 'border-[#3C2225] bg-[#191113] text-[#C89B96] hover:bg-[#2F1A1D] hover:text-[#ECE2D0]'
                                : 'border-[#272B36] bg-[#161820] text-[#8E8B82] hover:bg-[#252A36] hover:text-[#ECE2D0]'
                          }`}
                        >
                          <span className="font-mono-tech text-[10px] font-bold leading-none">
                            ?
                          </span>
                          {hasVariants && (
                            <span
                              className={`mt-1 h-1 w-1 rounded-[1px] ${
                                isPinned ? 'bg-[#111216]' : 'bg-[#1FBAC4]'
                              }`}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Hardware Seam Divider */}
        <div className="my-1 w-px shrink-0 bg-[#2D313D]" />

        {/* RIGHT QUICK TOGGLE: CHAOS SWITCH */}
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => {
              setPinnedRef(null);
              onToggleChaos();
            }}
            aria-expanded={chaosOpen}
            title="Toggle GameDay Chaos & Traffic Deck"
            className={`relative flex h-[54px] min-w-[76px] flex-col items-center justify-center gap-1 rounded-[3px] border px-3 transition-colors duration-100 cursor-pointer ${
              activeChaosCount > 0
                ? 'border-[#DC3C32] bg-[#DC3C32] text-[#ECE2D0] hover:bg-[#C6332A]'
                : chaosOpen
                  ? 'border-[#E86A24] bg-[#261D19] text-[#ECE2D0]'
                  : 'border-[#2F333F] bg-[#1D2028] text-[#ECE2D0] hover:border-[#E86A24] hover:bg-[#251E1B]'
            }`}
          >
            {activeChaosCount === 0 && (
              <span
                className="pointer-events-none absolute inset-x-0 top-0 h-[2px] rounded-t-[2px] bg-[#E86A24]"
                aria-hidden="true"
              />
            )}

            {activeChaosCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-[2px] border border-[#15171D] bg-[#F1AA1C] px-1 font-mono-tech text-[9px] font-bold text-[#111216] tabular-nums">
                {activeChaosCount}
              </span>
            )}

            <Flame
              className={`h-4 w-4 ${
                activeChaosCount > 0 ? 'text-[#ECE2D0]' : 'text-[#E86A24]'
              }`}
            />

            <span className="font-mono-tech text-[10px] font-bold uppercase leading-none tracking-wider">
              {activeChaosCount > 0 ? 'CHAOS!' : 'Chaos'}
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}

export default BuildDock;
