import { useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  BookOpen,
  Cable,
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
  MousePointer2,
  Radio,
  Scissors,
  Share2,
  ShieldCheck,
  Sparkles,
  Timer,
  Trash2,
  Zap,
} from 'lucide-react';
import { CLOUD_PROVIDERS, getNodeDisplayMeta } from '../data/cloudProviders';
import { NODE_CATALOG } from '../data/nodeCatalog';
import type {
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
  highlightKinds?: readonly NodeKind[];
  highlightWire?: boolean;
  onSetTool: (tool: EditorTool) => void;
  onToggleChaos: () => void;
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

interface HoveredItemState {
  kind: NodeKind;
  anchorX: number;
}

function formatHourlyCost(cost: number): string {
  return Number.isInteger(cost) ? `$${cost}` : `$${cost.toFixed(1)}`;
}

export function BuildDock({
  mission,
  cloudProvider,
  tool,
  chaosOpen,
  activeChaosCount,
  highlightKinds,
  highlightWire = false,
  onSetTool,
  onToggleChaos,
}: BuildDockProps) {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState<HoveredItemState | null>(null);
  const providerProfile = CLOUD_PROVIDERS[cloudProvider];

  // Deduplicate and filter out source kinds
  const uniqueUnlocked = Array.from(new Set(mission.unlockedKinds)).filter(
    (kind) => {
      const entry = NODE_CATALOG[kind];
      return Boolean(entry) && !entry.isSource && entry.category !== 'source';
    }
  );

  const groupedCategories = CATEGORY_ORDER.map((group) => ({
    ...group,
    kinds: uniqueUnlocked.filter(
      (kind) => NODE_CATALOG[kind].category === group.category
    ),
  })).filter((group) => group.kinds.length > 0);

  const handleHoverEnter = (kind: NodeKind, el: HTMLElement) => {
    const dockEl = dockRef.current;
    if (!dockEl) {
      setHovered({ kind, anchorX: 200 });
      return;
    }
    const dockRect = dockEl.getBoundingClientRect();
    const itemRect = el.getBoundingClientRect();
    const rawCenterX = itemRect.left - dockRect.left + itemRect.width / 2;
    const halfTooltipWidth = 176;
    const clampedX = Math.max(
      halfTooltipWidth,
      Math.min(dockRect.width - halfTooltipWidth, rawCenterX)
    );
    setHovered({ kind, anchorX: clampedX });
  };

  const handlePlaceClick = (kind: NodeKind) => {
    if (tool.mode === 'place' && tool.kind === kind) {
      onSetTool({ mode: 'select' });
    } else {
      onSetTool({ mode: 'place', kind });
    }
  };

  const hoveredEntry = hovered ? NODE_CATALOG[hovered.kind] : null;
  const hoveredMeta = hovered
    ? getNodeDisplayMeta(hovered.kind, cloudProvider)
    : null;
  const HoveredIcon = hovered ? NODE_ICONS[hovered.kind] : null;

  const hoveredLatencyDelta =
    hoveredEntry && hoveredMeta && hoveredEntry.baseLatencyMs > 0
      ? hoveredMeta.effectiveLatency - hoveredEntry.baseLatencyMs
      : 0;

  return (
    <div
      ref={dockRef}
      className="pointer-events-auto absolute bottom-3 left-1/2 z-30 max-w-[calc(100%-1.5rem)] -translate-x-1/2"
    >
      {/* Solid Opaque Matte Hardware Spec Card anchored above hovered building */}
      {hovered && hoveredEntry && hoveredMeta && HoveredIcon && (
        <div
          role="tooltip"
          style={{ left: `${hovered.anchorX}px` }}
          className="pointer-events-none absolute bottom-full mb-2.5 w-[352px] -translate-x-1/2 overflow-hidden rounded-[4px] border border-[#3A3F4D] bg-[#15171D] shadow-[0_14px_32px_rgba(0,0,0,0.78)]"
        >
          <div
            className="h-[2px] w-full"
            style={{ backgroundColor: hoveredEntry.accentColor }}
          />
          <div className="space-y-2.5 p-3">
            {/* Active Cloud Service Name + Generic DDIA Role */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
                <span
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-[#2D313D] bg-[#1C1F27]"
                  style={{ color: hoveredEntry.accentColor }}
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

            {hoveredMeta.tagline && (
              <p className="text-[11px] leading-snug text-[#C7C0B3]">
                {hoveredMeta.tagline}
              </p>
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

            {/* DDIA Concept */}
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

            {/* Active Cloud Staff Note */}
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
                    const Icon = NODE_ICONS[kind];
                    const isPlacing =
                      tool.mode === 'place' && tool.kind === kind;
                    const isGuided =
                      !isPlacing &&
                      Boolean(highlightKinds && highlightKinds.includes(kind));

                    return (
                      <button
                        key={kind}
                        type="button"
                        aria-pressed={isPlacing}
                        onClick={() => handlePlaceClick(kind)}
                        onMouseEnter={(e) =>
                          handleHoverEnter(kind, e.currentTarget)
                        }
                        onMouseLeave={() => setHovered(null)}
                        onFocus={(e) => handleHoverEnter(kind, e.currentTarget)}
                        onBlur={() => setHovered(null)}
                        className={`group relative flex h-[44px] min-w-[104px] max-w-[140px] flex-col overflow-hidden rounded-[3px] border text-left transition-colors duration-100 cursor-pointer ${
                          isPlacing
                            ? 'border-[#F1AA1C] bg-[#24211A]'
                            : isGuided
                              ? 'border-[#4FB26B] bg-[#1A241F] hover:bg-[#1F2C26]'
                              : 'border-[#2D313D] bg-[#1C1F27] hover:border-[#484E60] hover:bg-[#222630]'
                        }`}
                      >
                        {/* Crisp 2px solid top painted color bar */}
                        <span
                          className="block h-[2px] w-full shrink-0"
                          style={{ backgroundColor: entry.accentColor }}
                          aria-hidden="true"
                        />

                        <div className="flex w-full min-w-0 flex-1 flex-col justify-between px-2 py-1">
                          <div className="flex w-full items-center justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-1">
                              <Icon
                                className="h-3 w-3 shrink-0"
                                style={{ color: entry.accentColor }}
                              />
                              <span className="font-mono-tech text-[9.5px] font-bold uppercase tracking-wider text-[#ECE2D0]">
                                {meta.shortLabel}
                              </span>
                              {isGuided && (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-[1px] bg-[#4FB26B] animate-pulse"
                                  aria-hidden="true"
                                />
                              )}
                            </div>

                            <span
                              className={`shrink-0 font-mono-tech text-[9.5px] font-medium tabular-nums ${
                                isPlacing
                                  ? 'text-[#F1AA1C]'
                                  : 'text-[#9A9589] group-hover:text-[#ECE2D0]'
                              }`}
                            >
                              {formatHourlyCost(meta.effectiveCost)}
                              <span
                                className={`text-[8.5px] ${
                                  isPlacing ? 'text-[#C89328]' : 'text-[#6E6B64]'
                                }`}
                              >
                                /h
                              </span>
                            </span>
                          </div>

                          <span
                            className={`block w-full truncate text-[10.5px] font-medium leading-tight ${
                              isPlacing
                                ? 'text-[#ECE2D0]'
                                : 'text-[#B8B2A6] group-hover:text-[#ECE2D0]'
                            }`}
                          >
                            {meta.serviceName}
                          </span>
                        </div>
                      </button>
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
            onClick={onToggleChaos}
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
