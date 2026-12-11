import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  ArrowUpCircle,
  BookOpen,
  Cable,
  Cloud,
  Compass,
  Copy,
  Cpu,
  Database,
  Film,
  Flame,
  Gauge,
  GitFork,
  Globe,
  HardDrive,
  HeartPulse,
  Layers,
  LayoutGrid,
  Lock,
  Radio,
  Scissors,
  Share2,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { CLOUD_PROVIDERS, getNodeDisplayMeta } from '../data/cloudProviders';
import { NODE_CATALOG } from '../data/nodeCatalog';
import {
  getNodeEffectiveCapacity,
  getNodeHourlyCost,
} from '../engine/simulation';
import type {
  CityNode,
  CloudProviderId,
  NodeConfig,
  NodeHealthStatus,
  NodeKind,
} from '../types/game';

export interface NodeInspectorProps {
  node: CityNode;
  cloudProvider: CloudProviderId;
  onClose: () => void;
  onUpgradeNode: (nodeId: string) => void;
  onRepairNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onStartConnect: (nodeId: string) => void;
  onUpdateConfig: (nodeId: string, config: Partial<NodeConfig>) => void;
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
  sharded_db: LayoutGrid,
  object_storage: HardDrive,
  monitor: Activity,
};

const TIER_BADGE_STYLES: Record<1 | 2 | 3, string> = {
  1: 'border-slate-600/80 bg-slate-800/85 text-slate-200',
  2: 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.22)]',
  3: 'border-violet-400/70 bg-violet-500/25 text-violet-100 shadow-[0_0_14px_rgba(167,139,250,0.3)]',
};

interface StatusPillSpec {
  label: string;
  pillClass: string;
  dotClass: string;
  pulse?: boolean;
}

const STATUS_PILLS: Record<NodeHealthStatus, StatusPillSpec> = {
  healthy: {
    label: 'Healthy',
    pillClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
    dotClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]',
  },
  stressed: {
    label: 'Stressed',
    pillClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    dotClass: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]',
  },
  degraded: {
    label: 'Degraded',
    pillClass: 'border-orange-400/60 bg-orange-500/20 text-orange-100',
    dotClass: 'bg-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.9)]',
    pulse: true,
  },
  down: {
    label: 'Offline',
    pillClass:
      'border-rose-500/70 bg-rose-500/25 text-rose-100 shadow-[0_0_14px_rgba(244,63,94,0.3)]',
    dotClass: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,1)]',
    pulse: true,
  },
  repairing: {
    label: 'Repairing',
    pillClass: 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100',
    dotClass: 'bg-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.95)]',
    pulse: true,
  },
};

function formatCompactCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 10_000) return `${(count / 1_000).toFixed(1)}k`;
  return Math.round(count).toLocaleString();
}

function formatHourlyCost(cost: number): string {
  const rounded = Math.round(cost * 10) / 10;
  return Number.isInteger(rounded) ? `$${rounded}` : `$${rounded.toFixed(1)}`;
}

export function NodeInspector({
  node,
  cloudProvider,
  onClose,
  onUpgradeNode,
  onRepairNode,
  onDeleteNode,
  onStartConnect,
  onUpdateConfig,
}: NodeInspectorProps) {
  const catalog = NODE_CATALOG[node.kind];
  const meta = getNodeDisplayMeta(node.kind, cloudProvider);
  const providerProfile = CLOUD_PROVIDERS[cloudProvider];
  const Icon = NODE_ICONS[node.kind];
  const statusSpec = STATUS_PILLS[node.status];

  const isSource = Boolean(catalog.isSource);
  const needsRepair =
    node.status === 'down' || node.status === 'degraded' || node.health < 85;
  const isRepairing = node.status === 'repairing';

  const nominalCurrentNode: CityNode = {
    ...node,
    status: 'healthy',
    health: 100,
  };
  const currentCapacityQps = Math.round(
    getNodeEffectiveCapacity(nominalCurrentNode)
  );
  const liveCapacityQps = Math.round(getNodeEffectiveCapacity(node));
  const isCapacityImpaired =
    !isSource && liveCapacityQps !== currentCapacityQps;

  const currentCostRaw = getNodeHourlyCost(node, cloudProvider);
  const currentCostPerHour = Math.round(currentCostRaw * 10) / 10;

  const nextTier: 2 | 3 | null =
    node.tier === 1 ? 2 : node.tier === 2 ? 3 : null;
  const nextCapacityQps =
    nextTier !== null
      ? Math.round(
          getNodeEffectiveCapacity({ ...nominalCurrentNode, tier: nextTier })
        )
      : currentCapacityQps;
  const nextCostRaw =
    nextTier !== null
      ? getNodeHourlyCost({ ...node, tier: nextTier }, cloudProvider)
      : currentCostRaw;
  const capacityDelta = nextCapacityQps - currentCapacityQps;
  const costDelta = Math.round((nextCostRaw - currentCostRaw) * 10) / 10;

  // Live meters
  const loadPctRaw = Math.round(node.loadRatio * 100);
  const loadBarPct = Math.max(0, Math.min(100, loadPctRaw));
  const isOverloaded = node.loadRatio > 1.0;

  const loadBarClass =
    node.loadRatio >= 0.95
      ? 'from-rose-500 to-red-400 shadow-[0_0_10px_rgba(244,63,94,0.65)]'
      : node.loadRatio >= 0.72
        ? 'from-amber-500 to-yellow-300 shadow-[0_0_8px_rgba(251,191,36,0.5)]'
        : 'from-cyan-500 to-emerald-400 shadow-[0_0_8px_rgba(34,211,238,0.45)]';

  const healthPct = Math.max(0, Math.min(100, Math.round(node.health)));
  const healthBarClass =
    healthPct < 50
      ? 'from-rose-600 to-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.6)]'
      : healthPct < 85
        ? 'from-amber-500 to-orange-400 shadow-[0_0_8px_rgba(251,191,36,0.45)]'
        : 'from-emerald-500 to-teal-300 shadow-[0_0_8px_rgba(52,211,153,0.5)]';

  const queueRatio =
    catalog.maxQueue > 0 ? Math.min(1, node.queueDepth / catalog.maxQueue) : 0;
  const queueBarPct = Math.round(queueRatio * 100);
  const queueBarClass =
    queueRatio >= 0.8
      ? 'from-rose-500 to-orange-400'
      : queueRatio >= 0.5
        ? 'from-amber-400 to-yellow-300'
        : 'from-indigo-500 to-cyan-400';

  const totalCacheLookups = node.cacheHits + node.cacheMisses;
  const cacheHitPct =
    totalCacheLookups > 0
      ? Math.round((node.cacheHits / totalCacheLookups) * 100)
      : null;

  // Interactive DDIA Tuning Configs
  const storageEngine = node.config.storageEngine ?? 'b-tree';
  const replicationMode = node.config.replicationMode ?? 'async';
  const cacheStrategy = node.config.cacheStrategy ?? 'cache-aside';

  const hasTuningControls = node.kind === 'sql_db' || node.kind === 'cache';

  return (
    <aside
      aria-label={`Inspecting ${meta.serviceName}`}
      className="pointer-events-auto absolute right-3 top-14 z-30 flex w-[348px] max-w-[calc(100%-1.5rem)] max-h-[calc(100%-9.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-700/70 bg-[#070d1d]/92 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.9),0_0_0_1px_rgba(56,189,248,0.1)] backdrop-blur-xl"
    >
      {/* Top accent strip matching building color */}
      <div
        className="h-[2px] w-full shrink-0"
        style={{ backgroundColor: catalog.accentColor }}
      />

      {/* HEADER */}
      <div className="shrink-0 border-b border-slate-800/85 px-3.5 py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-950/90"
              style={{
                color: catalog.accentColor,
                boxShadow: `0 0 18px ${catalog.accentColor}30`,
              }}
            >
              <Icon className="h-4.5 w-4.5" />
            </div>

            <div className="min-w-0">
              <h2 className="truncate font-display text-sm font-semibold leading-tight text-white">
                {meta.serviceName}
              </h2>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                {catalog.name}
                {node.label && node.label !== catalog.name ? ` · ${node.label}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Node Inspector"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-900/70 text-slate-400 transition hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Tier Badge + Live Health Status Pill + Cost/Latency summary */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {!isSource && (
            <span
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono-tech text-[10px] font-bold tracking-wider ${TIER_BADGE_STYLES[node.tier]}`}
            >
              T{node.tier}
            </span>
          )}

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider ${statusSpec.pillClass}`}
          >
            <span className="relative flex h-1.5 w-1.5">
              {statusSpec.pulse && (
                <span
                  className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${statusSpec.dotClass}`}
                />
              )}
              <span
                className={`relative inline-flex h-1.5 w-1.5 rounded-full ${statusSpec.dotClass}`}
              />
            </span>
            {isRepairing
              ? `Repairing ${Math.round(node.repairProgress * 100)}%`
              : statusSpec.label}
          </span>

          {!isSource && (
            <span className="ml-auto font-mono-tech text-[10.5px] text-slate-400 tabular-nums">
              <span className="text-amber-300 font-semibold">
                {formatHourlyCost(currentCostPerHour)}/hr
              </span>
              {meta.effectiveLatency > 0 && (
                <span> · {meta.effectiveLatency}ms</span>
              )}
            </span>
          )}
        </div>
      </div>

      {/* SCROLLABLE BODY */}
      <div className="flex-1 space-y-3.5 overflow-y-auto px-3.5 py-3">
        {/* LIVE METERS */}
        <section aria-label="Live Node Telemetry" className="space-y-2.5">
          {/* Load Meter */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-medium text-slate-300">
                <Gauge className="h-3.5 w-3.5 text-cyan-400" />
                Load
                {isOverloaded && (
                  <span className="rounded bg-rose-500/25 px-1 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider text-rose-200 animate-pulse">
                    Overload
                  </span>
                )}
              </span>
              <span className="font-mono-tech text-[11px] font-semibold text-slate-100 tabular-nums">
                {loadPctRaw}%
                {!isSource && (
                  <span className="font-normal text-slate-500">
                    {' '}
                    /{' '}
                    {isCapacityImpaired
                      ? `${liveCapacityQps} of ${currentCapacityQps} QPS`
                      : `${currentCapacityQps} QPS`}
                  </span>
                )}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/95 ring-1 ring-slate-800/90">
              <div
                className={`h-full rounded-full bg-gradient-to-r transition-all duration-200 ${loadBarClass}`}
                style={{ width: `${loadBarPct}%` }}
              />
            </div>
          </div>

          {/* Health Meter */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-medium text-slate-300">
                <HeartPulse className="h-3.5 w-3.5 text-emerald-400" />
                Health
              </span>
              <span className="font-mono-tech text-[11px] font-semibold text-slate-100 tabular-nums">
                {healthPct}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/95 ring-1 ring-slate-800/90">
              <div
                className={`h-full rounded-full bg-gradient-to-r transition-all duration-200 ${healthBarClass}`}
                style={{ width: `${healthPct}%` }}
              />
            </div>

            {isRepairing && (
              <div className="pt-0.5">
                <div className="flex items-center justify-between font-mono-tech text-[9.5px] text-cyan-300">
                  <span>Auto/Manual Repair Progress</span>
                  <span className="tabular-nums">
                    {Math.round(node.repairProgress * 100)}%
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-900">
                  <div
                    className="h-full rounded-full bg-cyan-400 transition-all duration-150"
                    style={{
                      width: `${Math.max(0, Math.min(100, Math.round(node.repairProgress * 100)))}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Queue Depth Meter */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-medium text-slate-300">
                <Layers className="h-3.5 w-3.5 text-indigo-400" />
                Queue Depth
              </span>
              <span className="font-mono-tech text-[11px] font-semibold text-slate-100 tabular-nums">
                {Math.round(node.queueDepth)}
                <span className="font-normal text-slate-500">
                  {' '}
                  / {catalog.maxQueue}
                </span>
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900/95 ring-1 ring-slate-800/90">
              <div
                className={`h-full rounded-full bg-gradient-to-r transition-all duration-200 ${queueBarClass}`}
                style={{ width: `${queueBarPct}%` }}
              />
            </div>
          </div>

          {/* TELEMETRY COUNTERS */}
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/65 px-2.5 py-1.5">
              <div className="font-mono-tech text-[9px] uppercase tracking-wider text-slate-400">
                Processed
              </div>
              <div className="mt-0.5 font-mono-tech text-xs font-semibold text-emerald-300 tabular-nums">
                {formatCompactCount(node.processedCount)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-slate-900/65 px-2.5 py-1.5">
              <div className="font-mono-tech text-[9px] uppercase tracking-wider text-slate-400">
                Dropped
              </div>
              <div
                className={`mt-0.5 font-mono-tech text-xs font-semibold tabular-nums ${
                  node.droppedCount > 0 ? 'text-rose-400' : 'text-slate-300'
                }`}
              >
                {formatCompactCount(node.droppedCount)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-slate-900/65 px-2.5 py-1.5">
              <div className="font-mono-tech text-[9px] uppercase tracking-wider text-slate-400">
                Blocked
              </div>
              <div
                className={`mt-0.5 font-mono-tech text-xs font-semibold tabular-nums ${
                  node.blockedCount > 0 ? 'text-amber-300' : 'text-slate-300'
                }`}
              >
                {formatCompactCount(node.blockedCount)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/65 px-2.5 py-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[9px] uppercase tracking-wider text-slate-400">
                  Cache Hit %
                </span>
                {totalCacheLookups > 0 && (
                  <span className="font-mono-tech text-[9px] text-slate-500 tabular-nums">
                    {formatCompactCount(node.cacheHits)}/
                    {formatCompactCount(totalCacheLookups)}
                  </span>
                )}
              </div>
              <div
                className={`mt-0.5 font-mono-tech text-xs font-semibold tabular-nums ${
                  cacheHitPct !== null ? 'text-cyan-300' : 'text-slate-500'
                }`}
              >
                {cacheHitPct !== null ? `${cacheHitPct}%` : '—'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-slate-900/65 px-2.5 py-1.5">
              <div className="font-mono-tech text-[9px] uppercase tracking-wider text-slate-400">
                Chunks Split
              </div>
              <div
                className={`mt-0.5 font-mono-tech text-xs font-semibold tabular-nums ${
                  node.chunksCreated > 0 ? 'text-amber-300' : 'text-slate-300'
                }`}
              >
                {formatCompactCount(node.chunksCreated)}
              </div>
            </div>
          </div>
        </section>

        {/* STAFF CLOUD NOTE CALLOUT */}
        <section
          aria-label="Staff Cloud Note"
          className="relative overflow-hidden rounded-xl border border-cyan-500/30 bg-gradient-to-br from-cyan-950/35 via-slate-900/80 to-indigo-950/30 p-2.5"
        >
          <div
            className="absolute inset-y-0 left-0 w-[3px]"
            style={{ backgroundColor: providerProfile.badgeColor }}
          />
          <div className="pl-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.13em] text-cyan-300">
                <Sparkles className="h-3 w-3" />
                Staff Cloud Note
              </span>
              <span
                className="rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider"
                style={{
                  backgroundColor: `${providerProfile.badgeColor}20`,
                  color: providerProfile.badgeColor,
                }}
              >
                {providerProfile.name}
              </span>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-200">
              {meta.staffNote}
            </p>
            <div className="mt-2 flex items-center gap-1.5 border-t border-slate-800/80 pt-1.5 text-[10px] text-indigo-300/90">
              <BookOpen className="h-3 w-3 shrink-0" />
              <span className="truncate font-mono-tech">
                {catalog.ddiaConcept}
              </span>
            </div>
          </div>
        </section>

        {/* INTERACTIVE DDIA ARCHITECTURE TUNING CONTROLS */}
        {hasTuningControls && (
          <section
            aria-label="DDIA Architecture Tuning Controls"
            className="space-y-2.5 rounded-xl border border-slate-800/90 bg-slate-900/55 p-2.5"
          >
            <div className="flex items-center gap-1.5">
              <Sliders className="h-3.5 w-3.5 text-cyan-400" />
              <h3 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-300">
                DDIA Architecture Tuning
              </h3>
            </div>

            {node.kind === 'sql_db' && (
              <>
                {/* Storage Engine: B-Tree vs LSM-Tree */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-300">
                      Storage Engine
                    </span>
                    <span className="font-mono-tech text-[9.5px] uppercase text-cyan-300">
                      {storageEngine === 'b-tree' ? 'Read-Optimized' : 'Write-Optimized'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-950/90 p-1 ring-1 ring-slate-800">
                    <button
                      type="button"
                      aria-pressed={storageEngine === 'b-tree'}
                      onClick={() =>
                        onUpdateConfig(node.id, { storageEngine: 'b-tree' })
                      }
                      className={`rounded-md px-2 py-1.5 font-mono-tech text-[11px] font-semibold transition-all ${
                        storageEngine === 'b-tree'
                          ? 'bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/70 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                          : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                      }`}
                    >
                      B-Tree
                    </button>
                    <button
                      type="button"
                      aria-pressed={storageEngine === 'lsm-tree'}
                      onClick={() =>
                        onUpdateConfig(node.id, { storageEngine: 'lsm-tree' })
                      }
                      className={`rounded-md px-2 py-1.5 font-mono-tech text-[11px] font-semibold transition-all ${
                        storageEngine === 'lsm-tree'
                          ? 'bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/70 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                          : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                      }`}
                    >
                      LSM-Tree
                    </button>
                  </div>
                  <p className="text-[10.5px] leading-snug text-slate-400">
                    {storageEngine === 'b-tree'
                      ? 'Predictable in-place page reads & strong transactional row locks.'
                      : 'Sequential append-only writes boost ingest throughput; background compaction adds read overhead.'}
                  </p>
                </div>

                {/* Replication Mode: Async vs Sync */}
                <div className="space-y-1.5 border-t border-slate-800/80 pt-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-300">
                      Replication Mode
                    </span>
                    <span className="font-mono-tech text-[9.5px] uppercase text-indigo-300">
                      {replicationMode === 'sync' ? 'CP · RPO = 0' : 'AP · Low Latency'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-950/90 p-1 ring-1 ring-slate-800">
                    <button
                      type="button"
                      aria-pressed={replicationMode === 'async'}
                      onClick={() =>
                        onUpdateConfig(node.id, { replicationMode: 'async' })
                      }
                      className={`rounded-md px-2 py-1.5 font-mono-tech text-[11px] font-semibold transition-all ${
                        replicationMode === 'async'
                          ? 'bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/70 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                          : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                      }`}
                    >
                      Async
                    </button>
                    <button
                      type="button"
                      aria-pressed={replicationMode === 'sync'}
                      onClick={() =>
                        onUpdateConfig(node.id, { replicationMode: 'sync' })
                      }
                      className={`rounded-md px-2 py-1.5 font-mono-tech text-[11px] font-semibold transition-all ${
                        replicationMode === 'sync'
                          ? 'bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/70 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                          : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                      }`}
                    >
                      Sync
                    </button>
                  </div>
                  <p className="text-[10.5px] leading-snug text-slate-400">
                    {replicationMode === 'async'
                      ? 'Low write latency; leader crashes can lose unshipped WAL transactions.'
                      : 'Follower acks every commit for zero-loss ACID payments at higher write latency.'}
                  </p>
                </div>
              </>
            )}

            {node.kind === 'cache' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-300">
                    Cache Strategy
                  </span>
                  <span className="font-mono-tech text-[9.5px] uppercase text-emerald-300">
                    {cacheStrategy === 'write-through' ? 'Consistent' : 'Lazy Fill'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-950/90 p-1 ring-1 ring-slate-800">
                  <button
                    type="button"
                    aria-pressed={cacheStrategy === 'cache-aside'}
                    onClick={() =>
                      onUpdateConfig(node.id, { cacheStrategy: 'cache-aside' })
                    }
                    className={`rounded-md px-2 py-1.5 font-mono-tech text-[11px] font-semibold transition-all ${
                      cacheStrategy === 'cache-aside'
                        ? 'bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/70 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                        : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                    }`}
                  >
                    Cache-Aside
                  </button>
                  <button
                    type="button"
                    aria-pressed={cacheStrategy === 'write-through'}
                    onClick={() =>
                      onUpdateConfig(node.id, { cacheStrategy: 'write-through' })
                    }
                    className={`rounded-md px-2 py-1.5 font-mono-tech text-[11px] font-semibold transition-all ${
                      cacheStrategy === 'write-through'
                        ? 'bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/70 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                        : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                    }`}
                  >
                    Write-Through
                  </button>
                </div>
                <p className="text-[10.5px] leading-snug text-slate-400">
                  {cacheStrategy === 'cache-aside'
                    ? 'Populates keys on read miss; resilient to cache failures with cold-miss penalty.'
                    : 'Writes update cache and DB synchronously; keeps hot reads fresh at higher write cost.'}
                </p>
              </div>
            )}
          </section>
        )}

        {/* ACTION BUTTONS */}
        <section aria-label="Node Actions" className="space-y-2 pt-0.5">
          {/* Prominent Pulsing Emerald Repair Now CTA (also supports +30% manual boost while repairing) */}
          {(needsRepair || isRepairing) && (
            <button
              type="button"
              onClick={() => onRepairNode(node.id)}
              className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2.5 font-display text-xs font-bold tracking-wide transition-all cursor-pointer ${
                isRepairing
                  ? 'border-emerald-400/65 bg-emerald-500/20 text-emerald-100 hover:border-emerald-300 hover:bg-emerald-500/30 active:scale-[0.99]'
                  : 'animate-pulse border-emerald-400/90 bg-gradient-to-r from-emerald-500/35 via-teal-500/30 to-emerald-500/35 text-emerald-50 shadow-[0_0_24px_rgba(16,185,129,0.45)] hover:animate-none hover:from-emerald-500/45 hover:to-teal-400/45 active:scale-[0.99]'
              }`}
            >
              <Wrench
                className={`h-4 w-4 ${isRepairing ? 'animate-spin' : ''}`}
              />
              {isRepairing
                ? `Repairing ${Math.round(node.repairProgress * 100)}% · Boost (+30%)`
                : 'Repair Now'}
            </button>
          )}

          {/* Upgrade Tier (T1 -> T2 -> T3 with clear capacity & cost delta) */}
          {!isSource && (
            <button
              type="button"
              disabled={nextTier === null}
              onClick={() => {
                if (nextTier !== null) onUpgradeNode(node.id);
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                nextTier !== null
                  ? 'border-indigo-400/55 bg-indigo-500/15 text-indigo-100 hover:border-cyan-400/75 hover:bg-indigo-500/25 hover:shadow-[0_0_16px_rgba(99,102,241,0.3)] active:scale-[0.99]'
                  : 'cursor-not-allowed border-slate-800/90 bg-slate-900/50 text-slate-500'
              }`}
            >
              <div className="flex items-center gap-2">
                <ArrowUpCircle
                  className={`h-4 w-4 shrink-0 ${
                    nextTier !== null ? 'text-cyan-300' : 'text-slate-600'
                  }`}
                />
                <span className="font-display text-xs font-semibold">
                  {nextTier !== null
                    ? `Upgrade to T${nextTier}`
                    : 'Max Tier (T3)'}
                </span>
              </div>

              {nextTier !== null ? (
                <span className="font-mono-tech text-[10.5px] font-medium tabular-nums">
                  <span className="text-emerald-300">+{capacityDelta} QPS</span>
                  <span className="text-slate-500"> · </span>
                  <span className="text-amber-300">
                    +{formatHourlyCost(costDelta)}/hr
                  </span>
                </span>
              ) : (
                <span className="font-mono-tech text-[10px] text-slate-500 tabular-nums">
                  {currentCapacityQps} QPS
                </span>
              )}
            </button>
          )}

          {/* Wire From Here + Delete Node row */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onStartConnect(node.id)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/45 bg-cyan-500/12 px-2.5 py-2 font-display text-xs font-semibold text-cyan-200 transition hover:border-cyan-400/80 hover:bg-cyan-500/22 hover:text-white hover:shadow-[0_0_14px_rgba(34,211,238,0.28)] active:scale-[0.98]"
            >
              <Cable className="h-3.5 w-3.5" />
              Wire From Here
            </button>

            <button
              type="button"
              disabled={Boolean(node.locked)}
              onClick={() => onDeleteNode(node.id)}
              title={
                node.locked
                  ? 'Locked mission node cannot be deleted'
                  : 'Remove node and connected conduits'
              }
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 font-display text-xs font-semibold transition ${
                node.locked
                  ? 'cursor-not-allowed border-slate-800/90 bg-slate-900/45 text-slate-500'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:border-rose-400/75 hover:bg-rose-500/20 hover:text-rose-100 active:scale-[0.98]'
              }`}
            >
              {node.locked ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Locked
                </>
              ) : (
                <>
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Node
                </>
              )}
            </button>
          </div>
        </section>
      </div>
    </aside>
  );
}

export default NodeInspector;
