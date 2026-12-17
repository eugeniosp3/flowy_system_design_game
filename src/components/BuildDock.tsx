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

/**
 * Natural left-to-right architectural build order (Edge -> Compute -> Async -> Cache/DB -> Sharding -> Storage -> Reliability).
 * Reading left-to-right, top-to-bottom in the vertical sidebar mirrors the exact order you wire a system.
 */
export const BUILD_FLOW_ORDER: readonly NodeKind[] = [
  'dns',
  'cdn',
  'gateway',
  'load_balancer',
  'app_server',
  'ws_gateway',
  'chunker',
  'queue',
  'transcoder',
  'fanout_worker',
  'cache',
  'sql_db',
  'read_replica',
  'shard_router',
  'sharded_db',
  'object_storage',
  'monitor',
];

const BUILD_FLOW_INDEX: ReadonlyMap<NodeKind, number> = new Map(
  BUILD_FLOW_ORDER.map((kind, idx) => [kind, idx])
);

export function orderServicesForBuildFlow(
  unlockedKinds: readonly NodeKind[]
): NodeKind[] {
  const unique = Array.from(new Set(unlockedKinds)).filter((kind) => {
    const entry = NODE_CATALOG[kind];
    return Boolean(entry) && !entry.isSource && entry.category !== 'source';
  });

  return unique.sort((a, b) => {
    const ia = BUILD_FLOW_INDEX.get(a) ?? 999;
    const ib = BUILD_FLOW_INDEX.get(b) ?? 999;
    return ia - ib;
  });
}

/**
 * Use 2 columns for focused lessons (<= 10 services) and automatically expand
 * to 3 columns for larger lessons (L6-L9, Big Tech Bosses, Sandbox) so every
 * service stays visible at a glance without cramped scrolling.
 */
export function getDockColumnCount(serviceCount: number): 2 | 3 {
  return serviceCount > 10 ? 3 : 2;
}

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
const HOVER_CARD_ESTIMATED_HEIGHT = 210;

interface AnchoredCardState {
  kind: NodeKind;
  anchorX: number;
  anchorY: number;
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

function measureTileAnchor(
  dockEl: HTMLDivElement | null,
  itemEl: HTMLElement
): { anchorX: number; anchorY: number } {
  if (!dockEl) {
    return { anchorX: HOVER_CARD_WIDTH / 2, anchorY: 12 };
  }
  const dockRect = dockEl.getBoundingClientRect();
  const itemRect = itemEl.getBoundingClientRect();

  // Horizontal clamp for narrow mobile bottom-dock fallback
  const rawCenterX = itemRect.left - dockRect.left + itemRect.width / 2;
  const halfCardW = HOVER_CARD_WIDTH / 2;
  const anchorX =
    dockRect.width <= HOVER_CARD_WIDTH
      ? dockRect.width / 2
      : Math.max(halfCardW, Math.min(dockRect.width - halfCardW, rawCenterX));

  // Vertical clamp for md+ left-attached vertical sidebar
  const rawTopY = itemRect.top - dockRect.top;
  const maxTopY = Math.max(8, dockRect.height - HOVER_CARD_ESTIMATED_HEIGHT - 12);
  const anchorY = Math.max(8, Math.min(maxTopY, rawTopY));

  return { anchorX, anchorY };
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
        : 'font-semibold text-ink',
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
  const [isVerticalDock, setIsVerticalDock] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 768px)').matches
      : true
  );
  const providerProfile = CLOUD_PROVIDERS[cloudProvider];

  const safeNodes = useMemo(() => nodes ?? [], [nodes]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsVerticalDock(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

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

  // Only convert vertical mouse-wheel into horizontal scroll on narrow mobile bottom strip
  useEffect(() => {
    if (isVerticalDock) return;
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
  }, [isVerticalDock]);

  useEffect(() => {
    return () => {
      cancelHoverClose();
      cleanupDragRef.current?.();
      cleanupDragRef.current = null;
    };
  }, [cancelHoverClose]);

  // Order unlocked services strictly in logical build order (Edge -> Compute -> Async -> Cache/DB -> Sharding -> Storage -> Health)
  const orderedServices = useMemo(
    () => orderServicesForBuildFlow(mission.unlockedKinds),
    [mission.unlockedKinds]
  );

  const columnCount = getDockColumnCount(orderedServices.length);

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
    const { anchorX, anchorY } = measureTileAnchor(dockRef.current, el);
    setHovered({ kind, anchorX, anchorY });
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
    const orientation = isVerticalDock ? 'vertical' : 'horizontal';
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
        const rect = dockRef.current?.getBoundingClientRect();
        const dockTop = rect?.top ?? startY;
        const dockRight = rect?.right ?? startX;
        const intent = classifyDockDragIntent(
          pointerType,
          dx,
          dy,
          moveEvent.clientY,
          dockTop,
          orientation,
          moveEvent.clientX,
          dockRight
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

  const sidebarWidthClass =
    columnCount === 3
      ? 'md:w-[270px] lg:w-[282px] xl:w-[300px]'
      : 'md:w-[216px] xl:w-[232px]';

  const serviceGridColsClass =
    columnCount === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2';

  return (
    <div
      ref={dockRef}
      data-dock-columns={columnCount}
      className={`pointer-events-auto relative order-2 shrink-0 w-full border-t border-line bg-panel px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom,0px))] md:order-1 md:flex md:h-full md:flex-col md:border-t-0 md:border-r md:px-0 md:pt-0 md:pb-0 ${sidebarWidthClass} ${
        pinnedKind ? 'z-50' : 'z-30'
      }`}
    >
      {/* Lightweight Calm Hover Card (right of vertical sidebar on md+, above strip on < md) */}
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
            style={
              isVerticalDock
                ? { top: `${hovered.anchorY}px` }
                : { left: `${hovered.anchorX}px` }
            }
            onMouseEnter={cancelHoverClose}
            onMouseLeave={scheduleHoverClose}
            onFocus={cancelHoverClose}
            onBlur={scheduleHoverClose}
            className={
              isVerticalDock
                ? 'pointer-events-auto absolute left-full z-50 pl-2'
                : 'pointer-events-auto absolute bottom-full z-50 -translate-x-1/2 pb-2'
            }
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

                <p className="line-clamp-2 text-[11px] leading-[1.45] text-ink-secondary">
                  {hoveredGuide.whatIsIt}
                </p>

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

                {hoveredGuide.variants && hoveredGuide.variants.length > 0 && (
                  <div className="text-[10.5px] leading-snug text-cyan">
                    Modes:{' '}
                    {hoveredGuide.variants.map((v) => v.shortTag).join(' / ')}{' '}
                    (select component after placing)
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
                  <span
                    className={`font-mono-tech text-[9.5px] uppercase tracking-[0.06em] ${
                      hoveredCap.allowed ? 'text-ink-secondary' : 'text-danger'
                    }`}
                  >
                    {hoveredCap.allowed
                      ? isOptionalInMission(mission.id, hoveredKind)
                        ? 'Optional in Lesson 1'
                        : 'Drag or click to place'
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

      {/* Pinned Full Quick Reference Popover (right of vertical sidebar on md+, sheet on < md) */}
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
            className="pointer-events-auto fixed inset-x-2 bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))] z-50 flex max-h-[72dvh] w-auto flex-col overflow-hidden rounded-[2px] border border-line-strong bg-panel shadow-[var(--t-shadow-panel)] md:absolute md:inset-x-auto md:bottom-2 md:left-full md:ml-2 md:max-h-[min(78dvh,calc(100%-1rem),560px)] md:w-[400px] md:max-w-[calc(100vw-2rem)] 2xl:w-[436px]"
          >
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

            <div className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-3">
              <div>
                <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.1em] text-volt-ink">
                  {pinnedGuide.headline}
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-ink">
                  {pinnedGuide.whatIsIt}
                </p>
              </div>

              <div className="rounded-[2px] border border-line bg-card px-2.5 py-2">
                <div className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.12em] text-ok">
                  When to Use
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-ink-secondary">
                  {pinnedGuide.whenToUse}
                </p>
              </div>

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

      {/* Main Dock Navigation: Bottom Strip on < md, Vertical Left-Attached Sidebar on md+ */}
      <nav
        aria-label="Components"
        className="flex flex-col gap-1.5 md:h-full md:min-h-0 md:gap-0"
      >
        {/* ZONE 1: TOOLS (Row 2 on < md, Pinned Top Bar on md+) */}
        <div className="order-2 flex w-full items-center gap-1 md:order-1 md:flex-col md:items-stretch md:gap-1.5 md:shrink-0 md:border-b md:border-line md:p-2">
          <div className="flex flex-1 items-center gap-1 md:grid md:grid-cols-3 md:gap-1">
            <button
              type="button"
              onClick={() => onSetTool({ mode: 'select' })}
              title="Tap to inspect · Drag to move · Right-click for actions"
              aria-label="Select and Inspect Components"
              aria-pressed={tool.mode === 'select'}
              className={`flex h-9 flex-auto items-center justify-center gap-1 rounded-md border px-1.5 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink md:h-8 md:flex-none md:px-1 ${
                tool.mode === 'select'
                  ? 'border-line-strong/30 bg-volt font-bold text-volt-on'
                  : 'border-line bg-card font-medium text-ink-secondary hover:border-line-strong hover:bg-hover hover:text-ink'
              }`}
            >
              <MousePointer2 className="h-3.5 w-3.5 shrink-0" />
              <span className="text-[10.5px] leading-none">Select</span>
              <span
                aria-hidden="true"
                className={`hidden xl:inline font-mono-tech text-[9px] leading-none ${
                  tool.mode === 'select'
                    ? 'text-volt-on/65'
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
              className={`relative flex h-9 flex-auto items-center justify-center gap-1 rounded-md border px-1.5 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink md:h-8 md:flex-none md:px-1 ${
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
              <span className="text-[10.5px] leading-none">Wire</span>
              <span
                aria-hidden="true"
                className={`hidden xl:inline font-mono-tech text-[9px] leading-none ${
                  tool.mode === 'connect'
                    ? 'text-volt-on/65'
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
              className={`flex h-9 flex-auto items-center justify-center gap-1 rounded-md border px-1.5 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink md:h-8 md:flex-none md:px-1 ${
                tool.mode === 'delete'
                  ? 'border-danger bg-danger font-bold text-white'
                  : 'border-line bg-card font-medium text-ink-secondary hover:border-danger hover:bg-hover hover:text-ink'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span className="text-[10.5px] leading-none">Delete</span>
              <span
                aria-hidden="true"
                className={`hidden xl:inline font-mono-tech text-[9px] leading-none ${
                  tool.mode === 'delete'
                    ? 'text-white/75'
                    : 'text-ink-muted'
                }`}
              >
                X
              </span>
            </button>
          </div>

          {/* Active Placement Banner + Guide trigger */}
          {tool.mode === 'place' && placingMeta && placingPlainLabel && (
            <div className="flex shrink-0 items-center gap-1 md:justify-between md:rounded-md md:border md:border-cyan/45 md:bg-card md:px-2 md:py-1">
              <span className="hidden md:inline truncate font-mono-tech text-[10px] font-semibold text-ink">
                Place: {placingPlainLabel}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleToggleQuickRef(tool.kind)}
                  title={`Component Guide: ${isCustomCloud ? placingMeta.serviceName : placingPlainLabel}`}
                  aria-label={`Component Guide for ${isCustomCloud ? placingMeta.serviceName : placingPlainLabel}`}
                  aria-expanded={pinnedKind === tool.kind}
                  className={`flex h-9 items-center justify-center gap-1 rounded-md border px-2 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink md:h-6 md:px-1.5 ${
                    pinnedKind === tool.kind
                      ? 'border-cyan bg-cyan font-bold text-panel'
                      : 'border-cyan/55 bg-panel font-medium text-cyan hover:border-cyan hover:bg-hover hover:text-ink'
                  }`}
                >
                  <BookOpen className="h-3 w-3 shrink-0" />
                  <span className="text-[10px] leading-none">Guide</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetTool({ mode: 'select' })}
                  aria-label="Cancel placement"
                  title="Cancel placement (Esc)"
                  className="hidden md:flex h-6 w-6 items-center justify-center rounded-md border border-line bg-panel text-ink-secondary hover:border-line-strong hover:text-ink cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}

          {/* Mobile-only inline Stress Test toggle */}
          {(showChaos || activeChaosCount > 0) && (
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
              className={`flex md:hidden h-9 shrink-0 items-center justify-center gap-1 rounded-md border px-2 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink ${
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
              <span className="text-[10.5px] leading-none whitespace-nowrap">
                Stress
              </span>
              {activeChaosCount > 0 && (
                <span className="font-mono-tech text-[10px] font-bold leading-none tabular-nums text-white">
                  {activeChaosCount}
                </span>
              )}
            </button>
          )}
        </div>

        {/* ZONE 2: ORDERED SERVICES HEADER (md+ only) */}
        <div className="hidden md:order-2 md:flex md:shrink-0 md:items-center md:justify-between md:px-2.5 md:pt-2 md:pb-1.5">
          <div className="flex items-center gap-1.5">
            <span className="font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-muted">
              Services
            </span>
            <span className="rounded-[2px] border border-line bg-card px-1 py-[1px] font-mono-tech text-[9px] font-semibold tabular-nums text-ink-secondary">
              {orderedServices.length}
            </span>
          </div>
          <span className="font-mono-tech text-[9px] tracking-[0.04em] text-ink-muted">
            Edge → Data
          </span>
        </div>

        {/* ZONE 2B: SERVICES PALETTE (Horizontal scroll strip on < md; Vertical 2/3-col build-order grid on md+) */}
        <div
          ref={paletteStripRef}
          className={`order-1 flex w-full items-center gap-1.5 overflow-x-auto overscroll-x-contain touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:order-3 md:grid md:flex-1 md:min-h-0 md:content-start md:items-stretch md:gap-1.5 md:overflow-x-visible md:overflow-y-auto md:overscroll-contain md:touch-pan-y md:px-2 md:pb-2 ${serviceGridColsClass}`}
          onScroll={() => {
            cancelHoverClose();
            setHovered(null);
          }}
        >
          {orderedServices.map((kind) => {
            const entry = NODE_CATALOG[kind];
            const accent = getAccentDisplay(entry.accentColor);
            const meta = getNodeDisplayMeta(kind, cloudProvider);
            const plainLabel = PLAIN_BUILDING_LABELS[kind];
            const cap = checkPlacementCap(kind, safeNodes);
            const optionalHere = isOptionalInMission(mission.id, kind);
            const isCapped = !cap.allowed;
            const isPlacing =
              !isCapped && tool.mode === 'place' && tool.kind === kind;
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

            const cloudContext = isCustomCloud ? ` (${meta.serviceName})` : '';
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
                data-service-kind={kind}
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
                onMouseEnter={(e) => handleHoverEnter(kind, e.currentTarget)}
                onMouseLeave={scheduleHoverClose}
                onFocus={(e) => {
                  if (e.currentTarget.matches(':focus-visible')) {
                    handleHoverEnter(kind, e.currentTarget);
                  }
                }}
                onBlur={scheduleHoverClose}
                className={`group relative flex h-10 shrink-0 select-none items-center gap-1.5 overflow-hidden rounded-lg border px-2.5 pt-[2px] transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink md:h-auto md:min-h-[58px] md:w-full md:flex-col md:items-start md:justify-between md:gap-1 md:px-2 md:py-1.5 md:pt-2 md:text-left ${
                  isCapped
                    ? 'cursor-pointer'
                    : isDraggingThis
                      ? 'cursor-grabbing opacity-60'
                      : 'cursor-grab active:cursor-grabbing'
                } ${tileClass}`}
              >
                {/* Flush 2px top accent bar */}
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

                {/* Top row (icon + count or cost tag on md+) */}
                <div className="flex items-center gap-1 md:w-full md:justify-between">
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

                  {/* Desktop/tablet top-right badge: placed count / MAX or subtle hourly cost */}
                  {inlineCount ? (
                    <span
                      className={`hidden md:inline font-mono-tech text-[9.5px] leading-none tabular-nums ${inlineCount.className}`}
                    >
                      {inlineCount.text}
                    </span>
                  ) : (
                    <span
                      className={`hidden md:inline font-mono-tech text-[9px] leading-none tabular-nums ${
                        isPlacing ? 'text-volt-on/75' : 'text-ink-muted'
                      }`}
                    >
                      {formatHourlyCost(meta.effectiveCost)}
                    </span>
                  )}
                </div>

                {/* Label + optional cloud service short tag */}
                <div className="flex items-center gap-1 md:w-full md:flex-col md:items-start md:gap-0.5">
                  <span
                    className={`leading-[1.16] whitespace-nowrap md:whitespace-normal ${
                      columnCount === 3
                        ? 'text-[11px] md:text-[10.5px] xl:text-[11px]'
                        : 'text-[11px] md:text-[11.5px]'
                    } ${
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
                      className={`font-mono-tech text-[9px] uppercase leading-none ${
                        isPlacing
                          ? 'font-semibold text-volt-on/75'
                          : 'text-ink-secondary'
                      }`}
                    >
                      {meta.shortLabel}
                    </span>
                  )}
                </div>

                {/* Mobile inline count badge */}
                {inlineCount && (
                  <span
                    className={`md:hidden font-mono-tech text-[10px] leading-none tabular-nums ${inlineCount.className}`}
                  >
                    {inlineCount.text}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ZONE 3: PINNED BOTTOM FOOTER ON md+ (Stress Test button + subtle tip) */}
        <div className="hidden md:order-4 md:flex md:shrink-0 md:flex-col md:gap-1.5 md:border-t md:border-line md:p-2">
          {(showChaos || activeChaosCount > 0) && (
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
              className={`flex h-8 w-full items-center justify-center gap-1.5 rounded-md border px-2 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink ${
                activeChaosCount > 0
                  ? 'border-danger bg-danger font-bold text-white hover:bg-danger/90'
                  : chaosOpen
                    ? 'border-orange bg-card font-semibold text-ink'
                    : 'border-line bg-card font-medium text-ink-secondary hover:border-orange hover:bg-hover hover:text-ink'
              }`}
            >
              <Flame
                className={`h-3.5 w-3.5 shrink-0 ${
                  activeChaosCount > 0 ? 'text-white' : 'text-orange'
                }`}
              />
              <span className="text-[11px] leading-none whitespace-nowrap">
                Stress Test
              </span>
              {activeChaosCount > 0 && (
                <span className="font-mono-tech text-[10px] font-bold leading-none tabular-nums text-white">
                  {activeChaosCount}
                </span>
              )}
            </button>
          )}
          <div className="text-center font-mono-tech text-[9px] text-ink-muted">
            Drag to board · Right-click for Guide
          </div>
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
