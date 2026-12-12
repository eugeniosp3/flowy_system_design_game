import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  Route,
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
import { classifyDockDragIntent } from '../canvas/movement';
import { CLOUD_PROVIDERS, getNodeDisplayMeta } from '../data/cloudProviders';
import {
  COMPONENT_GUIDES,
  PLAIN_BUILDING_LABELS,
  checkPlacementCap,
} from '../data/componentGuides';
import { NODE_CATALOG } from '../data/nodeCatalog';
import type {
  CityNode,
  CloudProviderId,
  DockDragState,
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
  dockDrag?: DockDragState | null;
  onDockDragChange?: (drag: DockDragState | null) => void;
  onDockDrop?: (kind: NodeKind, clientX: number, clientY: number) => void;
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
  shard_router: Route,
  sharded_db: LayoutGrid,
  object_storage: HardDrive,
  monitor: Activity,
};

const HOVER_CARD_WIDTH = 276;

interface AnchoredCardState {
  kind: NodeKind;
  anchorX: number;
  rawCenterX: number;
}

interface InlineCountSpec {
  text: string;
  className: string;
}

interface AccentDisplay {
  barClass?: string;
  textClass?: string;
  styleColor?: string;
}

function getAccentDisplay(accentColor: string): AccentDisplay {
  switch (accentColor.toUpperCase()) {
    case '#D8FF00':
      return { barClass: 'bg-volt-ink', textClass: 'text-volt-ink' };
    case '#00E5FF':
    case '#38F2D6':
      return { barClass: 'bg-cyan', textClass: 'text-cyan' };
    case '#00E599':
    case '#22E584':
      return { barClass: 'bg-ok', textClass: 'text-ok' };
    case '#FFD000':
      return { barClass: 'bg-warn', textClass: 'text-warn' };
    case '#FF6B1A':
      return { barClass: 'bg-orange', textClass: 'text-orange' };
    case '#FF2E4C':
      return { barClass: 'bg-danger', textClass: 'text-danger' };
    case '#ECEFF4':
    case '#F4F6F9':
      return { barClass: 'bg-ink', textClass: 'text-ink' };
    default:
      return { styleColor: accentColor };
  }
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

function isOptionalInMission(missionId: string, kind: NodeKind): boolean {
  return missionId === 'L1' && kind === 'dns';
}

function buildInlineCount(
  currentCount: number,
  maxCount: number,
  isPlacing: boolean
): InlineCountSpec | null {
  if (currentCount >= maxCount) {
    return {
      text: 'MAX',
      className: 'font-bold text-danger',
    };
  }

  if (currentCount > 0) {
    return {
      text: `×${currentCount}`,
      className: isPlacing
        ? 'font-semibold text-volt-on/85'
        : 'font-medium text-ink-secondary',
    };
  }

  return null;
}

export function computeHorizontalWheelDelta(
  deltaX: number,
  deltaY: number,
  deltaMode: number,
  clientWidth: number
): number {
  const raw = Math.abs(deltaY) >= Math.abs(deltaX) ? deltaY : deltaX;
  if (raw === 0) return 0;
  if (deltaMode === 1) return raw * 16;
  if (deltaMode === 2) return raw * Math.max(120, clientWidth * 0.85);
  return raw;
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
  dockDrag = null,
  onDockDragChange,
  onDockDrop,
  onSetTool,
  onToggleChaos,
  onCapBlocked,
}: BuildDockProps) {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const paletteStripRef = useRef<HTMLDivElement | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);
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
    const strip = paletteStripRef.current;
    if (!strip) return;

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      const delta = computeHorizontalWheelDelta(
        event.deltaX,
        event.deltaY,
        event.deltaMode,
        strip.clientWidth
      );
      if (delta === 0) return;

      event.preventDefault();
      event.stopPropagation();

      if (strip.scrollWidth > strip.clientWidth) {
        strip.scrollLeft += delta;
      }
    };

    strip.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      strip.removeEventListener('wheel', handleWheel);
    };
  }, []);

  useEffect(() => {
    return () => {
      cancelHoverClose();
      cleanupDragRef.current?.();
      cleanupDragRef.current = null;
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

  // Reset hover, pinned quick-reference, and active drag when switching missions
  useEffect(() => {
    cancelHoverClose();
    cleanupDragRef.current?.();
    cleanupDragRef.current = null;
    onDockDragChange?.(null);
    setPinnedKind(null);
    setHovered(null);
  }, [mission.id, cancelHoverClose, onDockDragChange]);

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
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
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

  const handleTilePointerDown = (
    kind: NodeKind,
    event: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (!onDockDragChange || !onDockDrop) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const cap = checkPlacementCap(kind, safeNodes);
    if (!cap.allowed) return;

    cleanupDragRef.current?.();

    const pointerId = event.pointerId;
    const pointerType = event.pointerType;
    const startX = event.clientX;
    const startY = event.clientY;
    let active = false;
    let prevUserSelect = '';
    let prevCursor = '';

    const teardown = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('blur', onCancel);
      if (active) {
        document.body.style.userSelect = prevUserSelect;
        document.body.style.cursor = prevCursor;
      }
      cleanupDragRef.current = null;
    };

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      if (!active) {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        const dockTop = dockRef.current?.getBoundingClientRect().top ?? startY;
        const intent = classifyDockDragIntent(
          pointerType,
          dx,
          dy,
          moveEvent.clientY,
          dockTop
        );
        if (intent === 'scroll') {
          teardown();
          return;
        }
        if (intent === 'pending') return;

        active = true;
        suppressNextClickRef.current = true;
        cancelHoverClose();
        setHovered(null);
        setPinnedKind(null);
        prevUserSelect = document.body.style.userSelect;
        prevCursor = document.body.style.cursor;
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'grabbing';
        if (tool.mode !== 'select') {
          onSetTool({ mode: 'select' });
        }
      }

      if (moveEvent.cancelable) {
        moveEvent.preventDefault();
      }
      onDockDragChange({
        kind,
        clientX: moveEvent.clientX,
        clientY: moveEvent.clientY,
      });
    };

    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      const wasActive = active;
      teardown();
      if (wasActive) {
        onDockDragChange(null);
        onDockDrop(kind, upEvent.clientX, upEvent.clientY);
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
      }
    };

    const onCancel = () => {
      const wasActive = active;
      teardown();
      if (wasActive) {
        onDockDragChange(null);
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
      }
    };

    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === 'Escape' && active) {
        keyEvent.preventDefault();
        keyEvent.stopPropagation();
        onCancel();
      }
    };

    cleanupDragRef.current = teardown;
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('blur', onCancel);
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
  const hoveredPlainLabel = hoveredKind
    ? PLAIN_BUILDING_LABELS[hoveredKind]
    : null;

  // Pinned Quick Reference Popover data
  const pinnedEntry = pinnedKind ? NODE_CATALOG[pinnedKind] : null;
  const pinnedMeta = pinnedKind
    ? getNodeDisplayMeta(pinnedKind, cloudProvider)
    : null;
  const pinnedGuide = pinnedKind ? COMPONENT_GUIDES[pinnedKind] : null;
  const pinnedCap = pinnedKind ? checkPlacementCap(pinnedKind, safeNodes) : null;
  const pinnedPlainLabel = pinnedKind ? PLAIN_BUILDING_LABELS[pinnedKind] : null;
  const PinnedIcon = pinnedKind ? NODE_ICONS[pinnedKind] : null;

  const placingPlainLabel =
    tool.mode === 'place' ? PLAIN_BUILDING_LABELS[tool.kind] : null;
  const placingMeta =
    tool.mode === 'place' ? getNodeDisplayMeta(tool.kind, cloudProvider) : null;

  const isCustomCloud = cloudProvider !== 'generic';
  const showToolbarLabelsOnSm = uniqueUnlocked.length <= 4;
  const toolbarLabelClass = showToolbarLabelsOnSm
    ? 'inline text-[10.5px] sm:text-[11px] leading-none'
    : 'inline sm:hidden md:inline text-[10.5px] md:text-[11px] leading-none';

  const providerBadgeAccent = getAccentDisplay(providerProfile.badgeColor);
  const hoveredAccent = hoveredEntry
    ? getAccentDisplay(hoveredEntry.accentColor)
    : null;
  const pinnedAccent = pinnedEntry
    ? getAccentDisplay(pinnedEntry.accentColor)
    : null;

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
        hoveredKind &&
        hoveredEntry &&
        hoveredAccent &&
        hoveredMeta &&
        hoveredGuide &&
        hoveredCap &&
        hoveredPlainLabel && (
          <div
            role="region"
            aria-label={`${hoveredPlainLabel} preview`}
            style={{ left: `${hovered.anchorX}px` }}
            onMouseEnter={cancelHoverClose}
            onMouseLeave={scheduleHoverClose}
            onFocus={cancelHoverClose}
            onBlur={scheduleHoverClose}
            className="pointer-events-auto absolute bottom-full -translate-x-1/2 pb-2"
          >
            <div className="w-[276px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[2px] border border-line-strong bg-panel shadow-[var(--t-shadow-panel)]">
              <div
                className={`h-[2px] w-full ${
                  hoveredCap.allowed
                    ? (hoveredAccent.barClass ?? '')
                    : 'bg-danger'
                }`}
                style={
                  hoveredCap.allowed && hoveredAccent.styleColor
                    ? { backgroundColor: hoveredAccent.styleColor }
                    : undefined
                }
              />

              <div className="space-y-2 p-3">
                {/* Plain Label + Cloud Service Badge */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-display text-[13.5px] font-semibold tracking-[0.01em] text-ink">
                      {isCustomCloud
                        ? hoveredMeta.serviceName
                        : hoveredPlainLabel}
                    </div>
                    {isCustomCloud && (
                      <div className="truncate text-[10.5px] text-ink-secondary">
                        {hoveredPlainLabel}
                      </div>
                    )}
                  </div>
                  <span
                    className={`shrink-0 rounded-[2px] border border-line bg-card px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-[0.08em] ${
                      providerBadgeAccent.textClass ?? 'text-ink'
                    }`}
                  >
                    {providerProfile.shortName}
                  </span>
                </div>

                {/* Plain-English 1-2 line description */}
                <p className="line-clamp-2 text-[11px] leading-[1.45] text-ink-secondary">
                  {hoveredGuide.whatIsIt}
                </p>

                {/* Hairline Spec Strip (Simulation Model Values) */}
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-line pt-2 font-mono-tech text-[10px] leading-none tabular-nums text-ink-secondary">
                  {hoveredKind === 'monitor' ? (
                    <>
                      <span className="text-ink">System-wide</span>
                      <span className="text-ink-muted">·</span>
                      <span>No wires</span>
                      <span className="text-ink-muted">·</span>
                      <span>{formatHourlyCost(hoveredMeta.effectiveCost)}/hr</span>
                      <span className="text-ink-muted">·</span>
                    </>
                  ) : (
                    <>
                      <span className="text-ink">
                        Lv1 {hoveredEntry.baseCapacityQps} req/s
                      </span>
                      <span className="text-ink-muted">·</span>
                      <span>{hoveredMeta.effectiveLatency}ms</span>
                      <span className="text-ink-muted">·</span>
                      <span>{formatHourlyCost(hoveredMeta.effectiveCost)}/hr</span>
                      <span className="text-ink-muted">·</span>
                    </>
                  )}
                  <span
                    className={
                      hoveredCap.allowed
                        ? 'text-ink-secondary'
                        : 'font-semibold text-danger'
                    }
                  >
                    Cap {hoveredCap.currentCount}/{hoveredCap.maxCount}
                  </span>
                </div>

                {/* Selectable Variants / Modes preview */}
                {hoveredGuide.variants && hoveredGuide.variants.length > 0 && (
                  <div className="text-[10.5px] leading-snug text-cyan">
                    Modes:{' '}
                    {hoveredGuide.variants.map((v) => v.shortTag).join(' / ')}{' '}
                    (select component after placing)
                  </div>
                )}

                {/* Subtle Quick Guide Trigger */}
                <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
                  <span
                    className={`font-mono-tech text-[9.5px] uppercase tracking-[0.06em] ${
                      hoveredCap.allowed ? 'text-ink-secondary' : 'text-danger'
                    }`}
                  >
                    {hoveredCap.allowed
                      ? isOptionalInMission(mission.id, hoveredKind)
                        ? 'Optional in Lesson 1'
                        : 'Choose an empty square'
                      : 'Limit reached'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenQuickRefFromHover(hovered)}
                    className="flex items-center gap-1 rounded-[2px] border border-line bg-card px-2 py-0.5 font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.08em] text-ink transition-colors duration-100 hover:border-line-strong/30 hover:bg-volt hover:text-volt-on focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink cursor-pointer"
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
        pinnedAccent &&
        pinnedMeta &&
        pinnedGuide &&
        pinnedCap &&
        pinnedPlainLabel &&
        PinnedIcon && (
          <div
            role="dialog"
            aria-label={`${isCustomCloud ? pinnedMeta.serviceName : pinnedPlainLabel} Guide`}
            className="pointer-events-auto fixed inset-x-2 bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))] z-50 flex max-h-[72dvh] w-auto translate-x-0 flex-col overflow-hidden rounded-[2px] border border-line-strong bg-panel shadow-[var(--t-shadow-panel)] sm:absolute sm:inset-x-auto sm:bottom-full sm:left-1/2 sm:mb-2 sm:max-h-[min(62dvh,calc(100dvh-10rem),520px)] sm:w-[400px] sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2 2xl:w-[436px]"
          >
            {/* Top 2px solid color bar */}
            <div
              className={`h-[2px] w-full shrink-0 ${
                pinnedCap.allowed
                  ? (pinnedAccent.barClass ?? '')
                  : 'bg-danger'
              }`}
              style={
                pinnedCap.allowed && pinnedAccent.styleColor
                  ? { backgroundColor: pinnedAccent.styleColor }
                  : undefined
              }
            />

            {/* Popover Header */}
            <div className="flex shrink-0 items-start justify-between gap-2 border-b border-line bg-card px-3 py-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border border-line bg-panel ${
                    pinnedCap.allowed
                      ? (pinnedAccent.textClass ?? '')
                      : 'text-danger'
                  }`}
                  style={
                    pinnedCap.allowed && pinnedAccent.styleColor
                      ? { color: pinnedAccent.styleColor }
                      : undefined
                  }
                >
                  <PinnedIcon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate font-display text-[14px] font-semibold leading-tight text-ink">
                      {isCustomCloud
                        ? pinnedMeta.serviceName
                        : pinnedPlainLabel}
                    </span>
                    <span className="rounded-[2px] border border-line bg-panel px-1.5 py-[1px] font-mono-tech text-[8.5px] font-semibold uppercase tracking-[0.1em] text-cyan">
                      Guide
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-secondary">
                    {isCustomCloud && (
                      <>
                        <span className="truncate">{pinnedPlainLabel}</span>
                        <span className="text-ink-muted">·</span>
                      </>
                    )}
                    <span
                      className={`shrink-0 font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.08em] ${
                        providerBadgeAccent.textClass ?? 'text-ink'
                      }`}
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
                className="flex h-9 w-9 lg:h-7 lg:w-7 shrink-0 items-center justify-center rounded-[2px] border border-line bg-panel text-ink-secondary transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink cursor-pointer"
              >
                <X className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-3">
              {/* Headline & Plain-English What is it? */}
              <div>
                <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.1em] text-volt-ink">
                  {pinnedGuide.headline}
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-ink">
                  {pinnedGuide.whatIsIt}
                </p>
              </div>

              {/* When to Use */}
              <div className="rounded-[2px] border border-line bg-card px-2.5 py-2">
                <div className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.12em] text-ok">
                  When to Use
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-ink-secondary">
                  {pinnedGuide.whenToUse}
                </p>
              </div>

              {/* Placed Count & Engineering Limit Note */}
              <div className="space-y-2 rounded-[2px] border border-line bg-card p-2.5">
                <div className="grid grid-cols-2 divide-x divide-line rounded-[2px] border border-line bg-panel font-mono-tech tabular-nums">
                  <div className="px-2 py-1.5">
                    <div className="text-[8.5px] uppercase tracking-[0.08em] text-ink-secondary">
                      Placed
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-bold ${
                        !pinnedCap.allowed ? 'text-danger' : 'text-ink'
                      }`}
                    >
                      {pinnedCap.currentCount}
                    </div>
                  </div>
                  <div className="px-2 py-1.5">
                    <div className="text-[8.5px] uppercase tracking-[0.08em] text-ink-secondary">
                      Simulation limit
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-ink">
                      max {pinnedCap.maxCount}
                    </div>
                  </div>
                </div>

                <div className="text-[11px] leading-snug text-ink-secondary">
                  <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.08em] text-warn">
                    Typical ({pinnedGuide.sweetSpot}):{' '}
                  </span>
                  {pinnedGuide.scalingRule}
                </div>

                {/* Map Cap Explanation (Model vs Reality) */}
                <div
                  className={`rounded-[2px] border px-2.5 py-2 ${
                    !pinnedCap.allowed
                      ? 'border-danger bg-danger-surface'
                      : 'border-line border-l-2 border-l-orange bg-panel'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.08em] text-ink">
                    {!pinnedCap.allowed ? (
                      <Lock className="h-3 w-3 shrink-0 text-danger" />
                    ) : (
                      <AlertTriangle className="h-3 w-3 shrink-0 text-orange" />
                    )}
                    <span>
                      {!pinnedCap.allowed
                        ? pinnedGuide.capTitle
                        : `Simulation cap (${pinnedCap.maxCount} max per design)`}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-ink-secondary">
                    {pinnedGuide.capReason}
                  </p>
                  <p className="mt-1 text-[10.5px] leading-snug text-warn">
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
                    <span className="flex items-center gap-1.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.12em] text-cyan">
                      <Sliders className="h-3 w-3" />
                      {pinnedGuide.variantGroupLabel ?? 'Modes'}
                    </span>
                    <span className="font-mono-tech text-[9px] text-ink-secondary">
                      Select after placing
                    </span>
                  </div>

                  <div className="space-y-2">
                    {pinnedGuide.variants.map((variant) => {
                      const isDefault =
                        variant.value === pinnedGuide.defaultVariant;
                      return (
                        <div
                          key={variant.value}
                          className="rounded-[2px] border border-line bg-card p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate font-display text-[13px] font-semibold text-ink">
                                {variant.label}
                              </span>
                              {isDefault && (
                                <span className="shrink-0 rounded-[2px] border border-line bg-panel px-1 py-[1px] font-mono-tech text-[8px] font-bold uppercase tracking-[0.08em] text-ink-secondary">
                                  Default
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 rounded-[2px] border border-line bg-panel px-1.5 py-[1px] font-mono-tech text-[8.5px] font-bold uppercase tracking-[0.08em] text-cyan">
                              {variant.shortTag}
                            </span>
                          </div>

                          <p className="mt-1 text-[11px] leading-snug text-ink-secondary">
                            {variant.summary}
                          </p>

                          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10.5px] leading-snug">
                            <div className="rounded-[2px] border border-line bg-panel p-1.5">
                              <div className="font-mono-tech text-[8.5px] font-bold uppercase tracking-[0.08em] text-ok">
                                Pros
                              </div>
                              <ul className="mt-1 space-y-0.5 text-ink-body">
                                {variant.pros.map((pro) => (
                                  <li
                                    key={pro}
                                    className="flex items-start gap-1"
                                  >
                                    <Check className="mt-0.5 h-2.5 w-2.5 shrink-0 text-ok" />
                                    <span>{pro}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="rounded-[2px] border border-line bg-panel p-1.5">
                              <div className="font-mono-tech text-[8.5px] font-bold uppercase tracking-[0.08em] text-orange">
                                Trade-offs
                              </div>
                              <ul className="mt-1 space-y-0.5 text-ink-body">
                                {variant.cons.map((con) => (
                                  <li
                                    key={con}
                                    className="flex items-start gap-1"
                                  >
                                    <span className="mt-[1px] shrink-0 font-mono-tech text-[10px] font-bold leading-none text-orange">
                                      −
                                    </span>
                                    <span>{con}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          <div className="mt-2 flex flex-col gap-0.5 border-t border-line pt-1.5 text-[10.5px]">
                            <div className="text-ink-secondary">
                              <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.08em] text-warn">
                                Best for:{' '}
                              </span>
                              {variant.bestFor}
                            </div>
                            <div className="font-mono-tech text-[9.5px] text-cyan">
                              Effect: {variant.simEffect}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Compact Model Spec Strip */}
              <div className="grid grid-cols-3 divide-x divide-line rounded-[2px] border border-line bg-card">
                {pinnedKind === 'monitor' ? (
                  <>
                    <div className="px-2.5 py-1.5">
                      <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-ink-secondary">
                        <Gauge className="h-2.5 w-2.5 text-cyan" />
                        Coverage
                      </div>
                      <div className="mt-0.5 font-mono-tech text-xs font-semibold text-ink">
                        System-wide
                      </div>
                    </div>

                    <div className="px-2.5 py-1.5">
                      <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-ink-secondary">
                        <Timer className="h-2.5 w-2.5 text-ok" />
                        Wiring
                      </div>
                      <div className="mt-0.5 font-mono-tech text-xs font-semibold text-ink">
                        None
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="px-2.5 py-1.5">
                      <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-ink-secondary">
                        <Gauge className="h-2.5 w-2.5 text-cyan" />
                        Model Cap
                      </div>
                      <div className="mt-0.5 font-mono-tech text-xs font-semibold text-ink tabular-nums">
                        {pinnedEntry.baseCapacityQps}{' '}
                        <span className="text-[10px] font-normal text-ink-secondary">
                          req/s
                        </span>
                      </div>
                    </div>

                    <div className="px-2.5 py-1.5">
                      <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-ink-secondary">
                        <Timer className="h-2.5 w-2.5 text-ok" />
                        Model Delay
                      </div>
                      <div className="mt-0.5 flex items-baseline gap-1 font-mono-tech text-xs font-semibold text-ink tabular-nums">
                        <span>{pinnedMeta.effectiveLatency}ms</span>
                        {pinnedLatencyDelta !== 0 && (
                          <span
                            className={`text-[9px] ${
                              pinnedLatencyDelta < 0
                                ? 'text-ok'
                                : 'text-orange'
                            }`}
                          >
                            {pinnedLatencyDelta > 0
                              ? `+${pinnedLatencyDelta}`
                              : pinnedLatencyDelta}
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                )}

                <div className="px-2.5 py-1.5">
                  <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-ink-secondary">
                    <DollarSign className="h-2.5 w-2.5 text-warn" />
                    Model Cost
                  </div>
                  <div className="mt-0.5 font-mono-tech text-xs font-semibold text-warn tabular-nums">
                    {formatHourlyCost(pinnedMeta.effectiveCost)}
                    <span className="text-[10px] font-normal text-ink-secondary">
                      /hr
                    </span>
                  </div>
                </div>
              </div>

              {/* DDIA Concept & Platform Note */}
              <div className="space-y-1.5">
                <div className="flex items-start gap-2 rounded-[2px] border border-line border-l-2 border-l-cyan bg-card px-2.5 py-1.5">
                  <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan" />
                  <div className="min-w-0">
                    <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.12em] text-ink-secondary">
                      Core Concept
                    </span>
                    <p className="text-[11px] font-medium leading-snug text-ink">
                      {pinnedEntry.ddiaConcept}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-[2px] border border-line border-l-2 border-l-warn bg-card px-2.5 py-1.5">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
                  <div className="min-w-0">
                    <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.12em] text-warn">
                      Platform Note · {providerProfile.name}
                    </span>
                    <p className="mt-0.5 text-[11px] leading-snug text-ink-secondary">
                      {pinnedMeta.staffNote}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Action Strip */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line bg-card px-3 py-2">
              <span className="font-mono-tech text-[9.5px] text-ink-secondary">
                {pinnedCap.allowed
                  ? pinnedGuide.variants && pinnedGuide.variants.length > 0
                    ? 'Place on grid, then select to switch modes.'
                    : 'Select an empty square. Open Guide anytime.'
                  : `Limit reached (${pinnedCap.maxCount} max in this simulation).`}
              </span>

              {pinnedCap.allowed ? (
                <button
                  type="button"
                  onClick={() => {
                    onSetTool({ mode: 'place', kind: pinnedKind });
                    setPinnedKind(null);
                  }}
                  className="shrink-0 rounded-[2px] border border-line-strong/30 bg-volt px-2.5 py-1.5 lg:py-1 font-mono-tech text-[10px] font-bold uppercase tracking-[0.08em] text-volt-on transition-colors hover:bg-volt-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink cursor-pointer"
                >
                  Place {pinnedPlainLabel}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPinnedKind(null);
                    onCapBlocked?.(pinnedKind);
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-[2px] border border-danger bg-danger px-2.5 py-1.5 lg:py-1 font-mono-tech text-[10px] font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-danger/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger cursor-pointer"
                >
                  <Lock className="h-3 w-3" />
                  Cap Reached ({pinnedCap.currentCount}/{pinnedCap.maxCount})
                </button>
              )}
            </div>
          </div>
        )}

      {/* 2-Row Compact Mobile (< sm) -> Single-Row Tablet/Desktop (sm+) Marathon Build Dock */}
      <nav
        aria-label="Components"
        className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 rounded-2xl border border-line bg-panel p-1.5 sm:px-2 sm:py-1.5 shadow-lg [&_button]:rounded-lg"
      >
        {/* BUILDING PALETTE: Row 1 on mobile (< sm), Center flex-1 strip on tablet/desktop (sm+) */}
        <div
          ref={paletteStripRef}
          className="order-1 sm:order-3 flex w-full sm:w-auto sm:min-w-0 sm:flex-1 items-center gap-1 sm:gap-1.5 overflow-x-auto overscroll-x-contain touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={() => {
            cancelHoverClose();
            setHovered(null);
          }}
        >
          {groupedCategories.map((group, groupIndex) => (
            <div
              key={group.category}
              className="flex shrink-0 items-center gap-1 sm:gap-1.5"
            >
              {groupIndex > 0 && (
                <div
                  className="h-5 w-px shrink-0 bg-line"
                  aria-hidden="true"
                />
              )}

              <div className="flex shrink-0 items-center gap-1">
                {group.kinds.map((kind) => {
                  const entry = NODE_CATALOG[kind];
                  const accent = getAccentDisplay(entry.accentColor);
                  const meta = getNodeDisplayMeta(kind, cloudProvider);
                  const plainLabel = PLAIN_BUILDING_LABELS[kind];
                  const cap = checkPlacementCap(kind, safeNodes);
                  const optionalHere = isOptionalInMission(mission.id, kind);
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
                    cap.currentCount,
                    cap.maxCount,
                    isPlacing
                  );
                  const Icon = NODE_ICONS[kind];

                  const tileClass = isPlacing
                    ? 'border-line-strong/30 bg-volt text-volt-on'
                    : isCapped
                      ? 'border-danger/45 bg-card text-ink-secondary hover:border-danger'
                      : isPinned
                        ? 'border-cyan bg-card text-ink'
                        : isGuided
                          ? 'border-ok bg-ok-surface text-ink hover:bg-hover'
                          : 'border-line bg-card text-ink hover:border-line-strong hover:bg-hover';

                  const cloudContext = isCustomCloud
                    ? ` (${meta.serviceName})`
                    : '';
                  const isDraggingThis = dockDrag?.kind === kind;
                  const statusContext = isCapped
                    ? ` — limit reached (${cap.currentCount} of ${cap.maxCount}). Select for tips.`
                    : optionalHere
                      ? ' — optional in Lesson 1. Drag onto the grid or click to place.'
                      : '. Drag onto the grid or click to place.';

                  return (
                    <button
                      key={kind}
                      type="button"
                      draggable={false}
                      aria-pressed={isPlacing || isDraggingThis}
                      aria-label={`Place ${plainLabel}${cloudContext}${statusContext}`}
                      title={
                        optionalHere
                          ? `${plainLabel}${cloudContext} (Optional in Lesson 1) — Drag onto grid or click to place`
                          : `${plainLabel}${cloudContext} — Drag onto grid or click to place`
                      }
                      onPointerDown={(e) => handleTilePointerDown(kind, e)}
                      onDragStart={(e) => e.preventDefault()}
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
                      className={`group relative flex h-10 2xl:h-11 shrink-0 select-none items-center gap-1 sm:gap-1.5 overflow-hidden rounded-[2px] border px-2 sm:px-2.5 2xl:px-3 pt-[1px] transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink ${
                        isCapped
                          ? 'cursor-pointer'
                          : isDraggingThis
                            ? 'cursor-grabbing opacity-60'
                            : 'cursor-grab active:cursor-grabbing'
                      } ${tileClass}`}
                    >
                      {/* Flush 2px top color bar */}
                      <span
                        className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] ${
                          isCapped ? 'bg-danger' : (accent.barClass ?? '')
                        }`}
                        style={
                          !isCapped && accent.styleColor
                            ? { backgroundColor: accent.styleColor }
                            : undefined
                        }
                        aria-hidden="true"
                      />

                      {isCapped ? (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-danger" />
                      ) : isPlacing ? (
                        <Icon className="h-3.5 w-3.5 shrink-0 text-volt-on" />
                      ) : (
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            accent.textClass ?? ''
                          }`}
                          style={
                            accent.styleColor
                              ? { color: accent.styleColor }
                              : undefined
                          }
                        />
                      )}

                      <span
                        className={`text-[11px] sm:text-[11.5px] leading-none whitespace-nowrap ${
                          isPlacing
                            ? 'font-bold text-volt-on'
                            : isCapped
                              ? 'font-medium text-ink-secondary'
                              : 'font-semibold text-ink'
                        }`}
                      >
                        {plainLabel}
                      </span>

                      {isCustomCloud && (
                        <span
                          className={`font-mono-tech text-[9.5px] uppercase leading-none ${
                            isPlacing
                              ? 'font-semibold text-volt-on/75'
                              : 'text-ink-secondary'
                          }`}
                        >
                          {meta.shortLabel}
                        </span>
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

        {/* TOOLS + GUIDE + STRESS TEST: Row 2 on mobile (< sm), split Left (Tools+Guide) and Right (Stress Test) on sm+ */}
        <div className="order-2 flex w-full items-center gap-1 sm:contents">
          {/* LEFT TOOL SWITCHES: Select, Wire, Delete, plus inline Guide when placing */}
          <div className="contents sm:order-1 sm:flex sm:shrink-0 sm:items-center sm:gap-1">
            <button
              type="button"
              onClick={() => onSetTool({ mode: 'select' })}
              title="Tap to inspect · Drag to move · Right-click for actions"
              aria-label="Select and Inspect Components"
              aria-pressed={tool.mode === 'select'}
              className={`flex h-10 2xl:h-11 flex-auto sm:flex-none sm:min-w-[40px] items-center justify-center gap-1 min-[380px]:gap-1.5 rounded-[2px] border px-1.5 min-[380px]:px-2 sm:px-2.5 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink ${
                tool.mode === 'select'
                  ? 'border-line-strong/30 bg-volt font-bold text-volt-on'
                  : 'border-line bg-card font-medium text-ink-secondary hover:border-line-strong hover:bg-hover hover:text-ink'
              }`}
            >
              <MousePointer2 className="h-3.5 w-3.5 shrink-0" />
              <span className={toolbarLabelClass}>Select</span>
              <span
                aria-hidden="true"
                className={`hidden xl:inline font-mono-tech text-[10px] leading-none ${
                  tool.mode === 'select'
                    ? 'text-volt-on/60'
                    : 'text-ink-muted'
                }`}
              >
                V
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSetTool({ mode: 'connect', fromNodeId: null })}
              title="Wire Components Together"
              aria-label="Wire Components Together"
              aria-pressed={tool.mode === 'connect'}
              className={`relative flex h-10 2xl:h-11 flex-auto sm:flex-none sm:min-w-[40px] items-center justify-center gap-1 min-[380px]:gap-1.5 rounded-[2px] border px-1.5 min-[380px]:px-2 sm:px-2.5 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink ${
                tool.mode === 'connect'
                  ? 'border-line-strong/30 bg-volt font-bold text-volt-on'
                  : highlightWire
                    ? 'border-ok bg-ok-surface font-semibold text-ink hover:bg-hover'
                    : 'border-line bg-card font-medium text-ink-secondary hover:border-line-strong hover:bg-hover hover:text-ink'
              }`}
            >
              {highlightWire && tool.mode !== 'connect' && (
                <span
                  className="pointer-events-none absolute -top-1 -right-1 h-2 w-2 rounded-[1px] border border-panel bg-ok"
                  aria-hidden="true"
                />
              )}
              <Cable className="h-3.5 w-3.5 shrink-0" />
              <span className={toolbarLabelClass}>Wire</span>
              <span
                aria-hidden="true"
                className={`hidden xl:inline font-mono-tech text-[10px] leading-none ${
                  tool.mode === 'connect'
                    ? 'text-volt-on/60'
                    : highlightWire
                      ? 'text-ok'
                      : 'text-ink-muted'
                }`}
              >
                W
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSetTool({ mode: 'delete' })}
              title="Delete Component or Wire"
              aria-label="Delete Component or Wire"
              aria-pressed={tool.mode === 'delete'}
              className={`flex h-10 2xl:h-11 flex-auto sm:flex-none sm:min-w-[40px] items-center justify-center gap-1 min-[380px]:gap-1.5 rounded-[2px] border px-1.5 min-[380px]:px-2 sm:px-2.5 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink ${
                tool.mode === 'delete'
                  ? 'border-danger bg-danger font-bold text-white'
                  : 'border-line bg-card font-medium text-ink-secondary hover:border-danger hover:bg-hover hover:text-ink'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span className={toolbarLabelClass}>Delete</span>
              <span
                aria-hidden="true"
                className={`hidden xl:inline font-mono-tech text-[10px] leading-none ${
                  tool.mode === 'delete'
                    ? 'text-white/75'
                    : 'text-ink-muted'
                }`}
              >
                X
              </span>
            </button>

            {tool.mode === 'place' && placingMeta && placingPlainLabel && (
              <button
                type="button"
                onClick={() => handleToggleQuickRef(tool.kind)}
                title={`Component Guide: ${isCustomCloud ? placingMeta.serviceName : placingPlainLabel}`}
                aria-label={`Component Guide for ${isCustomCloud ? placingMeta.serviceName : placingPlainLabel}`}
                aria-expanded={pinnedKind === tool.kind}
                className={`flex h-10 2xl:h-11 flex-auto sm:flex-none sm:min-w-[40px] items-center justify-center gap-1 min-[380px]:gap-1.5 rounded-[2px] border px-1.5 min-[380px]:px-2 sm:px-2.5 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink ${
                  pinnedKind === tool.kind
                    ? 'border-cyan bg-cyan font-bold text-panel'
                    : 'border-cyan/55 bg-card font-medium text-cyan hover:border-cyan hover:bg-hover hover:text-ink'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span className={toolbarLabelClass}>Guide</span>
              </button>
            )}
          </div>

          {/* Left Hairline Divider (sm+ only) */}
          <div
            className="hidden sm:block sm:order-2 h-5 w-px shrink-0 bg-line"
            aria-hidden="true"
          />

          {/* Right Hairline Divider & CHAOS SWITCH (progressive disclosure) */}
          {(showChaos || activeChaosCount > 0) && (
            <>
              <div
                className="hidden sm:block sm:order-4 h-5 w-px shrink-0 bg-line"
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
                className={`flex h-10 2xl:h-11 flex-auto sm:order-5 sm:flex-none sm:min-w-[40px] shrink-0 items-center justify-center gap-1 min-[380px]:gap-1.5 rounded-[2px] border px-1.5 min-[380px]:px-2 sm:px-2.5 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink ${
                  activeChaosCount > 0
                    ? 'border-danger bg-danger font-bold text-white hover:bg-danger/90'
                    : chaosOpen
                      ? 'border-orange bg-card font-medium text-ink'
                      : 'border-line bg-card font-medium text-ink-secondary hover:border-orange hover:bg-hover hover:text-ink'
                }`}
              >
                <Flame
                  className={`h-3.5 w-3.5 shrink-0 ${
                    activeChaosCount > 0 ? 'text-white' : 'text-orange'
                  }`}
                />
                <span className={`${toolbarLabelClass} whitespace-nowrap`}>
                  Stress Test
                </span>
                {activeChaosCount > 0 && (
                  <span className="font-mono-tech text-[10px] font-bold leading-none tabular-nums text-white">
                    {activeChaosCount}
                  </span>
                )}
              </button>
            </>
          )}
        </div>
      </nav>

      {/* Floating drag badge while dragging a service from the dock */}
      {dockDrag &&
        typeof document !== 'undefined' &&
        (() => {
          const DragIcon = NODE_ICONS[dockDrag.kind];
          const dragEntry = NODE_CATALOG[dockDrag.kind];
          const dragAccent = getAccentDisplay(dragEntry.accentColor);
          const dragMeta = getNodeDisplayMeta(dockDrag.kind, cloudProvider);
          const dragLabel = PLAIN_BUILDING_LABELS[dockDrag.kind];
          return createPortal(
            <div
              role="presentation"
              data-dock-drag-ghost={dockDrag.kind}
              style={{
                left: `${dockDrag.clientX}px`,
                top: `${Math.max(16, dockDrag.clientY - 18)}px`,
              }}
              className="pointer-events-none fixed z-[110] flex -translate-x-1/2 -translate-y-full items-center gap-2 rounded-[3px] border border-volt-ink bg-panel px-2.5 py-1.5 shadow-[var(--t-shadow-panel)]"
            >
              <DragIcon
                className={`h-4 w-4 shrink-0 ${dragAccent.textClass ?? 'text-volt-ink'}`}
                style={
                  dragAccent.styleColor
                    ? { color: dragAccent.styleColor }
                    : undefined
                }
                aria-hidden="true"
              />
              <span className="text-xs font-semibold whitespace-nowrap text-ink">
                {dragLabel}
              </span>
              {isCustomCloud && (
                <span className="font-mono-tech text-[10px] uppercase text-ink-secondary">
                  {dragMeta.shortLabel}
                </span>
              )}
            </div>,
            document.body
          );
        })()}
    </div>
  );
}

export default BuildDock;
