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
      {/* Floating unclipped hover tooltip anchored above hovered building */}
      {hovered && hoveredEntry && hoveredMeta && HoveredIcon && (
        <div
          role="tooltip"
          style={{ left: `${hovered.anchorX}px` }}
          className="pointer-events-none absolute bottom-full mb-3 w-[352px] -translate-x-1/2 overflow-hidden rounded-2xl border border-slate-700/75 bg-[#060c1b]/95 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.92),0_0_0_1px_rgba(56,189,248,0.12)] backdrop-blur-xl"
        >
          <div
            className="h-[2px] w-full"
            style={{ backgroundColor: hoveredEntry.accentColor }}
          />
          <div className="space-y-2.5 p-3">
            {/* Active Cloud Service Name + Generic DDIA Role */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-950/90"
                  style={{
                    color: hoveredEntry.accentColor,
                    boxShadow: `0 0 14px ${hoveredEntry.accentColor}30`,
                  }}
                >
                  <HoveredIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-semibold text-white">
                    {hoveredMeta.serviceName}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span className="truncate">{hoveredEntry.name}</span>
                    <span className="text-slate-600">·</span>
                    <span className="shrink-0 font-mono-tech text-[10px] uppercase tracking-wider text-cyan-300/90">
                      {hoveredEntry.category === 'reliability'
                        ? 'Heal'
                        : hoveredEntry.category}
                    </span>
                  </div>
                </div>
              </div>

              <span
                className="shrink-0 rounded-md border px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider"
                style={{
                  borderColor: `${providerProfile.badgeColor}55`,
                  backgroundColor: `${providerProfile.badgeColor}18`,
                  color: providerProfile.badgeColor,
                }}
              >
                {providerProfile.shortName}
              </span>
            </div>

            {hoveredMeta.tagline && (
              <p className="text-[11px] leading-snug text-slate-300">
                {hoveredMeta.tagline}
              </p>
            )}

            {/* Capacity / Latency / Cost chips */}
            <div className="grid grid-cols-3 gap-1.5">
              <div className="rounded-lg border border-slate-800/90 bg-slate-900/75 px-2 py-1.5">
                <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-wider text-slate-400">
                  <Gauge className="h-2.5 w-2.5 text-cyan-400" />
                  Capacity
                </div>
                <div className="mt-0.5 font-mono-tech text-xs font-semibold text-slate-100 tabular-nums">
                  {hoveredEntry.baseCapacityQps}{' '}
                  <span className="text-[10px] font-normal text-slate-400">
                    QPS
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-slate-800/90 bg-slate-900/75 px-2 py-1.5">
                <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-wider text-slate-400">
                  <Timer className="h-2.5 w-2.5 text-emerald-400" />
                  Latency
                </div>
                <div className="mt-0.5 flex items-baseline gap-1 font-mono-tech text-xs font-semibold text-slate-100 tabular-nums">
                  <span>{hoveredMeta.effectiveLatency}ms</span>
                  {hoveredLatencyDelta !== 0 && (
                    <span
                      className={`text-[9px] ${
                        hoveredLatencyDelta < 0
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {hoveredLatencyDelta > 0
                        ? `+${hoveredLatencyDelta}`
                        : hoveredLatencyDelta}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800/90 bg-slate-900/75 px-2 py-1.5">
                <div className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-wider text-slate-400">
                  <DollarSign className="h-2.5 w-2.5 text-amber-400" />
                  Cost
                </div>
                <div className="mt-0.5 font-mono-tech text-xs font-semibold text-amber-200 tabular-nums">
                  {formatHourlyCost(hoveredMeta.effectiveCost)}
                  <span className="text-[10px] font-normal text-slate-400">
                    /hr
                  </span>
                </div>
              </div>
            </div>

            {/* DDIA Concept */}
            <div className="flex items-start gap-2 rounded-lg border border-indigo-500/25 bg-indigo-950/35 px-2.5 py-1.5">
              <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" />
              <div className="min-w-0">
                <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.14em] text-indigo-300">
                  DDIA Concept
                </span>
                <p className="text-[11px] font-medium leading-snug text-indigo-100">
                  {hoveredEntry.ddiaConcept}
                </p>
              </div>
            </div>

            {/* Active Cloud Staff Note */}
            <div className="flex items-start gap-2 rounded-lg border border-cyan-500/25 bg-cyan-950/30 px-2.5 py-1.5">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300" />
              <div className="min-w-0">
                <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.14em] text-cyan-300">
                  Staff Note · {providerProfile.name}
                </span>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-200">
                  {hoveredMeta.staffNote}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Floating Glass Dock */}
      <nav
        aria-label="Architecture Build Dock"
        className="flex items-stretch gap-2 rounded-2xl border border-slate-700/70 bg-[#070d1d]/92 px-2.5 py-2 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.9),0_0_0_1px_rgba(56,189,248,0.1)] backdrop-blur-xl"
      >
        {/* LEFT ACTION TOOLS */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Select (V) */}
          <button
            type="button"
            onClick={() => onSetTool({ mode: 'select' })}
            title="Select & Inspect Nodes (V)"
            aria-pressed={tool.mode === 'select'}
            className={`group relative flex h-[56px] min-w-[62px] flex-col items-center justify-center gap-1 rounded-xl border px-2 transition-all duration-150 ${
              tool.mode === 'select'
                ? 'border-cyan-400/85 bg-cyan-500/20 text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.32),inset_0_1px_0_rgba(165,243,252,0.35)]'
                : 'border-slate-800/90 bg-slate-900/65 text-slate-400 hover:border-slate-600/80 hover:bg-slate-800/75 hover:text-slate-100'
            }`}
          >
            <MousePointer2 className="h-4 w-4" />
            <span className="flex items-center gap-1 text-[10.5px] font-medium leading-none">
              Select
              <kbd
                className={`rounded px-1 py-[1px] font-mono-tech text-[9px] leading-none ${
                  tool.mode === 'select'
                    ? 'bg-cyan-400/25 text-cyan-200'
                    : 'bg-slate-800 text-slate-400'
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
            className={`group relative flex h-[56px] min-w-[66px] flex-col items-center justify-center gap-1 rounded-xl border px-2 transition-all duration-150 cursor-pointer ${
              tool.mode === 'connect'
                ? 'border-cyan-400/85 bg-cyan-500/20 text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.32),inset_0_1px_0_rgba(165,243,252,0.35)]'
                : highlightWire
                  ? 'border-emerald-400/85 bg-emerald-500/18 text-emerald-100 animate-pulse-glow hover:bg-emerald-500/25'
                  : 'border-slate-800/90 bg-slate-900/65 text-slate-400 hover:border-slate-600/80 hover:bg-slate-800/75 hover:text-slate-100'
            }`}
          >
            {highlightWire && tool.mode !== 'connect' && (
              <span
                className="pointer-events-none absolute -top-1 -right-1 flex h-2.5 w-2.5"
                aria-hidden="true"
              >
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </span>
            )}
            <Cable className="h-4 w-4" />
            <span className="flex items-center gap-1 text-[10.5px] font-medium leading-none">
              Wire
              <kbd
                className={`rounded px-1 py-[1px] font-mono-tech text-[9px] leading-none ${
                  tool.mode === 'connect'
                    ? 'bg-cyan-400/25 text-cyan-200'
                    : 'bg-slate-800 text-slate-400'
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
            className={`group relative flex h-[56px] min-w-[62px] flex-col items-center justify-center gap-1 rounded-xl border px-2 transition-all duration-150 ${
              tool.mode === 'delete'
                ? 'border-cyan-400/85 bg-cyan-500/20 text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.32),inset_0_1px_0_rgba(165,243,252,0.35)]'
                : 'border-slate-800/90 bg-slate-900/65 text-slate-400 hover:border-rose-500/45 hover:bg-rose-500/10 hover:text-rose-200'
            }`}
          >
            <Trash2 className="h-4 w-4" />
            <span className="flex items-center gap-1 text-[10.5px] font-medium leading-none">
              Delete
              <kbd
                className={`rounded px-1 py-[1px] font-mono-tech text-[9px] leading-none ${
                  tool.mode === 'delete'
                    ? 'bg-cyan-400/25 text-cyan-200'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                X
              </kbd>
            </span>
          </button>
        </div>

        {/* Glass Divider */}
        <div className="my-1 w-px shrink-0 bg-gradient-to-b from-transparent via-slate-700/75 to-transparent" />

        {/* CENTER BUILDING PALETTE */}
        <div
          className="flex min-w-0 items-end gap-2.5 overflow-x-auto pb-0.5 pt-0.5 max-w-[min(72vw,980px)]"
          onScroll={() => setHovered(null)}
        >
          {groupedCategories.map((group, groupIndex) => (
            <div key={group.category} className="flex shrink-0 items-end gap-2.5">
              {groupIndex > 0 && (
                <div className="mb-1 h-9 w-px shrink-0 bg-slate-800/90" />
              )}

              <div className="flex flex-col gap-1">
                <span className="px-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-[0.15em] text-slate-500">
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
                        className={`group relative flex h-[42px] min-w-[106px] max-w-[144px] flex-col justify-between rounded-xl border px-2 py-1.5 text-left transition-all duration-150 cursor-pointer ${
                          isPlacing
                            ? 'border-cyan-400/90 bg-cyan-500/20 text-white shadow-[0_0_18px_rgba(34,211,238,0.32),inset_0_1px_0_rgba(165,243,252,0.35)]'
                            : isGuided
                              ? 'border-cyan-400/75 bg-cyan-500/12 text-white animate-pulse-glow hover:bg-cyan-500/20'
                              : 'border-slate-800/90 bg-slate-900/70 text-slate-200 hover:border-slate-600/80 hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1">
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor: entry.accentColor,
                                boxShadow: `0 0 6px ${entry.accentColor}`,
                              }}
                            />
                            <Icon
                              className="h-3 w-3 shrink-0"
                              style={{ color: entry.accentColor }}
                            />
                            <span className="font-mono-tech text-[8.5px] font-semibold uppercase tracking-wider text-slate-400">
                              {meta.shortLabel}
                            </span>
                          </div>

                          <span className="shrink-0 font-mono-tech text-[9.5px] font-medium text-slate-400 tabular-nums group-hover:text-amber-300">
                            {formatHourlyCost(meta.effectiveCost)}
                            <span className="text-[8.5px] text-slate-500">
                              /h
                            </span>
                          </span>
                        </div>

                        <span className="block w-full truncate font-display text-[11px] font-semibold leading-tight text-slate-100">
                          {meta.serviceName}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Glass Divider */}
        <div className="my-1 w-px shrink-0 bg-gradient-to-b from-transparent via-slate-700/75 to-transparent" />

        {/* RIGHT QUICK TOGGLE: CHAOS DECK */}
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onToggleChaos}
            aria-expanded={chaosOpen}
            title="Toggle GameDay Chaos & Traffic Deck"
            className={`relative flex h-[56px] min-w-[78px] flex-col items-center justify-center gap-1 rounded-xl border px-3 transition-all duration-200 ${
              activeChaosCount > 0
                ? 'border-rose-400/85 bg-gradient-to-br from-amber-500/25 via-rose-500/25 to-red-600/25 text-rose-100 shadow-[0_0_24px_rgba(244,63,94,0.48),0_0_12px_rgba(245,158,11,0.3)]'
                : chaosOpen
                  ? 'border-amber-400/75 bg-amber-500/18 text-amber-100 shadow-[0_0_18px_rgba(245,158,11,0.28)]'
                  : 'border-slate-800/90 bg-slate-900/65 text-slate-300 hover:border-amber-400/55 hover:bg-amber-500/10 hover:text-amber-200'
            }`}
          >
            {activeChaosCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full border border-rose-200/70 bg-rose-500 px-1 font-mono-tech text-[9px] font-bold text-white shadow-[0_0_10px_rgba(244,63,94,0.85)]">
                {activeChaosCount}
              </span>
            )}

            <div className="relative flex items-center justify-center">
              {activeChaosCount > 0 && (
                <span className="absolute inline-flex h-5 w-5 animate-ping rounded-full bg-rose-400/45" />
              )}
              <Flame
                className={`relative h-4 w-4 ${
                  activeChaosCount > 0
                    ? 'text-amber-300'
                    : chaosOpen
                      ? 'text-amber-300'
                      : 'text-amber-400/85'
                }`}
              />
            </div>

            <span className="font-display text-[10.5px] font-semibold leading-none tracking-wide">
              {activeChaosCount > 0 ? 'CHAOS!' : 'Chaos'}
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}

export default BuildDock;
