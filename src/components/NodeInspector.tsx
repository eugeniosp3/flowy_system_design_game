import { useEffect, useMemo, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AlertTriangle,
  ArrowUpCircle,
  BookOpen,
  Cable,
  ChevronRight,
  Cloud,
  Compass,
  Copy,
  Cpu,
  Database,
  Film,
  Flame,
  GitFork,
  Globe,
  HardDrive,
  Layers,
  LayoutGrid,
  Lock,
  Radio,
  Scissors,
  Share2,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { CLOUD_PROVIDERS, getNodeDisplayMeta } from '../data/cloudProviders';
import {
  COMPONENT_GUIDES,
  getMissionFleetPlan,
} from '../data/componentGuides';
import { NODE_CATALOG } from '../data/nodeCatalog';
import {
  getNodeEffectiveLatency,
  getNodeMaxQueue,
  getNodePerformanceProfile,
} from '../engine/simulation';
import type {
  CityNode,
  CloudProviderId,
  MissionDefinition,
  NodeConfig,
  NodeHealthStatus,
  NodeKind,
  NodeVariantOption,
} from '../types/game';

export interface NodeInspectorProps {
  node: CityNode;
  cloudProvider: CloudProviderId;
  mission?: MissionDefinition;
  allNodes?: CityNode[];
  preferOverviewDefault?: boolean;
  onClose: () => void;
  onUpgradeNode: (nodeId: string) => void;
  onRepairNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onStartConnect: (nodeId: string) => void;
  onUpdateConfig: (nodeId: string, config: Partial<NodeConfig>) => void;
}

type InspectorTab = 'modes' | 'overview' | 'guide';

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

interface StatusSpec {
  label: string;
  textClass: string;
  dotClass: string;
  pulse?: boolean;
}

const STATUS_SPECS: Record<NodeHealthStatus, StatusSpec> = {
  healthy: {
    label: 'Healthy',
    textClass: 'text-ok',
    dotClass: 'bg-ok',
  },
  stressed: {
    label: 'Busy',
    textClass: 'text-warn',
    dotClass: 'bg-warn',
  },
  degraded: {
    label: 'Struggling',
    textClass: 'text-orange',
    dotClass: 'bg-orange',
    pulse: true,
  },
  down: {
    label: 'Down',
    textClass: 'text-danger',
    dotClass: 'bg-danger',
    pulse: true,
  },
  repairing: {
    label: 'Fixing',
    textClass: 'text-cyan',
    dotClass: 'bg-cyan',
    pulse: true,
  },
};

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

function getProviderPillClass(providerId: CloudProviderId): string {
  switch (providerId) {
    case 'generic':
      return 'bg-ink text-panel';
    case 'aws':
      return 'bg-warn text-panel';
    case 'gcp':
      return 'bg-cyan text-panel';
    case 'vercel-supabase':
      return 'bg-ok text-panel';
    case 'azure':
      return 'bg-[#2563EB] text-white';
  }
}

function formatCompactCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 10_000) return `${(count / 1_000).toFixed(1)}k`;
  return Math.round(count).toLocaleString();
}

function formatHourlyCost(cost: number): string {
  const rounded = Math.round(cost * 10) / 10;
  return Number.isInteger(rounded) ? `$${rounded}` : `$${rounded.toFixed(1)}`;
}

function formatVariantGroupHeader(label?: string): string {
  if (!label) return 'OPERATING MODE';
  const match = label.match(/^(.+?)\s*\((.+)\)$/);
  if (match) {
    return `${match[1].trim().toUpperCase()} · ${match[2].trim().toUpperCase()}`;
  }
  return label.toUpperCase();
}

function readVariantConfigValue(
  config: NodeConfig,
  configField: keyof NodeConfig
): string | undefined {
  const raw = config[configField];
  return typeof raw === 'string' ? raw : undefined;
}

function buildVariantConfigPatch(
  configField: keyof NodeConfig,
  value: string
): Partial<NodeConfig> | null {
  switch (configField) {
    case 'lbMode':
      if (value === 'l7-application' || value === 'l4-network') {
        return { lbMode: value };
      }
      return null;
    case 'storageEngine':
      if (value === 'b-tree' || value === 'lsm-tree') {
        return { storageEngine: value };
      }
      return null;
    case 'cacheStrategy':
      if (
        value === 'cache-aside' ||
        value === 'write-through' ||
        value === 'read-through'
      ) {
        return { cacheStrategy: value };
      }
      return null;
    case 'queueMode':
      if (value === 'task-queue' || value === 'event-log') {
        return { queueMode: value };
      }
      return null;
    case 'gatewayMode':
      if (value === 'token-bucket' || value === 'sliding-window') {
        return { gatewayMode: value };
      }
      return null;
    case 'shardMode':
      if (value === 'consistent-hash' || value === 'key-range') {
        return { shardMode: value };
      }
      return null;
    case 'computeMode':
      if (value === 'containers' || value === 'serverless') {
        return { computeMode: value };
      }
      return null;
    case 'chunkMode':
      if (value === 'multipart-tus' || value === 'gop-video') {
        return { chunkMode: value };
      }
      return null;
    case 'replicationMode':
      if (value === 'async' || value === 'sync') {
        return { replicationMode: value };
      }
      return null;
    default:
      return null;
  }
}

interface FleetSummary {
  currentCount: number;
  expectedCount: number | null;
  maxCount: number;
  atMax: boolean;
  inlineText: string;
  guideText: string;
}

function computeFleetSummary(
  kind: NodeKind,
  maxCount: number,
  allNodes?: CityNode[],
  mission?: MissionDefinition
): FleetSummary | null {
  if (!allNodes) return null;

  let currentCount = 0;
  for (let i = 0; i < allNodes.length; i += 1) {
    if (allNodes[i].kind === kind) {
      currentCount += 1;
    }
  }

  let expectedCount: number | null = null;
  if (mission && mission.act !== 'sandbox') {
    const plan = getMissionFleetPlan(mission, allNodes);
    const entry = plan.find((item) => item.kind === kind);
    expectedCount = entry ? entry.expectedCount : 0;
  }

  const atMax = maxCount > 0 && currentCount >= maxCount;
  const hasRec = expectedCount !== null && expectedCount > 0;

  const inlineText =
    hasRec && expectedCount !== null
      ? `${currentCount}/${expectedCount} · max ${maxCount}`
      : `${currentCount} · max ${maxCount}`;

  const guideText =
    hasRec && expectedCount !== null
      ? `${currentCount}/${expectedCount} goal · max ${maxCount}`
      : `${currentCount} placed · max ${maxCount}`;

  return {
    currentCount,
    expectedCount,
    maxCount,
    atMax,
    inlineText,
    guideText,
  };
}

interface SolidMeterProps {
  percent: number;
  fillClass: string;
}

function SolidMeter({ percent, fillClass }: SolidMeterProps) {
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-hover">
      <div
        className={`h-full transition-[width] duration-150 ${fillClass}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

interface ContextStat {
  label: string;
  value: string;
  valueClass: string;
}

function resolveDefaultTab(
  kind: NodeKind,
  preferOverviewDefault: boolean
): InspectorTab {
  if (preferOverviewDefault && kind !== 'load_balancer' && kind !== 'sql_db' && kind !== 'sharded_db') {
    return 'overview';
  }
  const entry = COMPONENT_GUIDES[kind];
  const configurable = Boolean(
    (entry.configField && entry.variants && entry.variants.length > 0) ||
      kind === 'sql_db'
  );
  return configurable ? 'modes' : 'overview';
}

export function NodeInspector({
  node,
  cloudProvider,
  mission,
  allNodes,
  preferOverviewDefault = false,
  onClose,
  onUpgradeNode,
  onRepairNode,
  onDeleteNode,
  onStartConnect,
  onUpdateConfig,
}: NodeInspectorProps) {
  const catalog = NODE_CATALOG[node.kind];
  const guide = COMPONENT_GUIDES[node.kind];
  const meta = getNodeDisplayMeta(node.kind, cloudProvider);
  const providerProfile = CLOUD_PROVIDERS[cloudProvider];
  const Icon = NODE_ICONS[node.kind];
  const statusSpec = STATUS_SPECS[node.status];

  const isSource = Boolean(catalog.isSource);
  const needsRepair =
    node.status === 'down' || node.status === 'degraded' || node.health < 85;
  const isRepairing = node.status === 'repairing';

  const configField = guide.configField;
  const variants: readonly NodeVariantOption[] = guide.variants ?? [];
  const hasVariants = Boolean(configField && variants.length > 0);
  const hasModes = hasVariants || node.kind === 'sql_db';

  const [activeTab, setActiveTab] = useState<InspectorTab>(() =>
    resolveDefaultTab(node.kind, preferOverviewDefault)
  );
  const [expandedTradeoffs, setExpandedTradeoffs] = useState<
    Record<string, boolean>
  >({});
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveTab(resolveDefaultTab(node.kind, preferOverviewDefault));
    setExpandedTradeoffs({});
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTo({ top: 0 });
    }
  }, [node.id, node.kind, preferOverviewDefault]);

  const effectiveTab: InspectorTab =
    !hasModes && activeTab === 'modes' ? 'overview' : activeTab;

  const activeVariantValue =
    configField !== undefined
      ? readVariantConfigValue(node.config, configField) ??
        guide.defaultVariant ??
        variants[0]?.value
      : undefined;

  const activeVariant: NodeVariantOption | null =
    variants.find((item) => item.value === activeVariantValue) ??
    variants[0] ??
    null;

  const fleetInfo = useMemo(
    () =>
      !isSource
        ? computeFleetSummary(node.kind, guide.maxCount, allNodes, mission)
        : null,
    [allNodes, guide.maxCount, isSource, mission, node.kind]
  );

  const nominalCurrentNode: CityNode = {
    ...node,
    status: 'healthy',
    health: 100,
  };
  const nominalProfile = getNodePerformanceProfile(nominalCurrentNode, cloudProvider);
  const liveProfile = getNodePerformanceProfile(node, cloudProvider);

  const currentCapacityQps = Math.round(nominalProfile.readCapacityQps);
  const currentWriteCapacityQps = Math.round(nominalProfile.writeCapacityQps);
  const liveCapacityQps = Math.round(liveProfile.readCapacityQps);
  const isCapacityImpaired =
    !isSource && liveCapacityQps !== currentCapacityQps;
  const hasAsymmetricCapacity =
    !isSource && currentWriteCapacityQps !== currentCapacityQps;

  const currentCostRaw = liveProfile.hourlyCost;
  const currentCostPerHour = Math.round(currentCostRaw * 10) / 10;
  const readLatencyMs = Math.round(nominalProfile.readLatencyMs);
  const writeLatencyMs = Math.round(nominalProfile.writeLatencyMs);
  const effectiveLatencyMs = Math.round(
    getNodeEffectiveLatency(node, cloudProvider)
  );
  const hasAsymmetricLatency =
    !isSource && readLatencyMs > 0 && writeLatencyMs !== readLatencyMs;
  const effectiveMaxQueue = getNodeMaxQueue(node);

  const nextTier: 2 | 3 | null =
    node.tier === 1 ? 2 : node.tier === 2 ? 3 : null;
  const nextProfile =
    nextTier !== null
      ? getNodePerformanceProfile({ ...nominalCurrentNode, tier: nextTier }, cloudProvider)
      : nominalProfile;
  const nextCapacityQps = Math.round(nextProfile.readCapacityQps);
  const nextWriteCapacityQps = Math.round(nextProfile.writeCapacityQps);
  const nextCostRaw = nextProfile.hourlyCost;
  const capacityDelta = nextCapacityQps - currentCapacityQps;
  const writeCapacityDelta = nextWriteCapacityQps - currentWriteCapacityQps;
  const costDelta = Math.round((nextCostRaw - currentCostRaw) * 10) / 10;

  // Live meters
  const loadPctRaw = Math.round(node.loadRatio * 100);
  const loadBarPct = Math.max(0, Math.min(100, loadPctRaw));
  const isOverloaded = node.loadRatio > 1.0;

  const loadFillClass =
    node.loadRatio >= 0.95
      ? 'bg-danger'
      : node.loadRatio >= 0.72
        ? 'bg-warn'
        : 'bg-cyan';

  const healthPct = Math.max(0, Math.min(100, Math.round(node.health)));
  const healthFillClass =
    healthPct < 50 ? 'bg-danger' : healthPct < 85 ? 'bg-warn' : 'bg-ok';

  const queueRatio =
    effectiveMaxQueue > 0
      ? Math.min(1, node.queueDepth / effectiveMaxQueue)
      : 0;
  const queueBarPct = Math.round(queueRatio * 100);
  const queueFillClass =
    queueRatio >= 0.8 ? 'bg-danger' : queueRatio >= 0.5 ? 'bg-warn' : 'bg-cyan';

  const catalogAccent = getAccentDisplay(catalog.accentColor);
  const providerPillClass = getProviderPillClass(cloudProvider);

  const totalCacheLookups = node.cacheHits + node.cacheMisses;
  const cacheHitPct =
    totalCacheLookups > 0
      ? Math.round((node.cacheHits / totalCacheLookups) * 100)
      : null;

  const contextStat: ContextStat | null = useMemo(() => {
    if (node.kind === 'cache' || node.kind === 'cdn') {
      return {
        label: 'Cache Hit %',
        value: cacheHitPct !== null ? `${cacheHitPct}%` : '—',
        valueClass: cacheHitPct !== null ? 'text-cyan' : 'text-ink-muted',
      };
    }
    if (node.kind === 'gateway') {
      return {
        label: 'Blocked',
        value: formatCompactCount(node.blockedCount),
        valueClass:
          node.blockedCount > 0 ? 'text-warn' : 'text-ink',
      };
    }
    if (node.kind === 'chunker') {
      return {
        label: 'Chunks',
        value: formatCompactCount(node.chunksCreated),
        valueClass:
          node.chunksCreated > 0 ? 'text-orange' : 'text-ink',
      };
    }
    return null;
  }, [cacheHitPct, node.blockedCount, node.chunksCreated, node.kind]);

  const replicationMode = node.config.replicationMode ?? 'async';
  const hasTelemetryAlert =
    isOverloaded || node.status === 'down' || node.status === 'degraded';

  const tabs: readonly { id: InspectorTab; label: string }[] = hasModes
    ? [
        { id: 'modes', label: 'Modes' },
        { id: 'overview', label: 'Overview' },
        { id: 'guide', label: 'Guide' },
      ]
    : [
        { id: 'overview', label: 'Overview' },
        { id: 'guide', label: 'Guide' },
      ];

  const handleSelectVariant = (variant: NodeVariantOption) => {
    if (!configField) return;
    const patch = buildVariantConfigPatch(configField, variant.value);
    if (patch) {
      onUpdateConfig(node.id, patch);
    }
  };

  const handleToggleTradeoffs = (variantValue: string) => {
    setExpandedTradeoffs((prev) => ({
      ...prev,
      [variantValue]: !prev[variantValue],
    }));
  };

  return (
    <aside
      aria-label={`Inspecting ${meta.serviceName}`}
      className="pointer-events-auto flex shrink-0 w-full h-[44%] md:h-full md:w-[292px] xl:w-[320px] 2xl:w-[344px] flex-col overflow-y-auto overscroll-contain border-t md:border-t-0 md:border-l border-line-strong bg-panel"
    >
      {/* Top 2px painted accent bar */}
      <div
        className={`h-[2px] w-full shrink-0 ${catalogAccent.barClass ?? ''}`}
        style={
          catalogAccent.styleColor
            ? { backgroundColor: catalogAccent.styleColor }
            : undefined
        }
      />

      {/* SPACIOUS 2-ROW SWISS HEADER */}
      <header className="sticky top-0 z-10 shrink-0 border-b border-line bg-panel px-3.5 sm:px-4 py-2 md:py-3.5">
        {/* Row 1: Service Title + Close Button */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Icon
              className={`h-4 w-4 shrink-0 ${catalogAccent.textClass ?? ''}`}
              style={
                catalogAccent.styleColor
                  ? { color: catalogAccent.styleColor }
                  : undefined
              }
            />
            <h2 className="truncate font-display text-[15px] font-bold leading-tight tracking-[-0.01em] text-ink">
              {meta.serviceName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Component Inspector"
            className="flex h-9 w-9 lg:h-7 lg:w-7 shrink-0 items-center justify-center rounded-[2px] border border-line bg-card text-ink-muted transition-colors hover:border-line-strong hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
          </button>
        </div>

        {/* Row 2: Calm single inline metadata line */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono-tech text-[10.5px] leading-none tabular-nums">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {!isSource && (
              <>
                <span className="font-bold text-ink">Lv {node.tier}</span>
                <span className="text-ink-muted">·</span>
              </>
            )}

            <span
              className={`inline-flex items-center gap-1.5 font-medium ${statusSpec.textClass}`}
            >
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full ${statusSpec.dotClass} ${
                  statusSpec.pulse ? 'animate-pulse' : ''
                }`}
              />
              <span>
                {isRepairing
                  ? `Fixing ${Math.round(node.repairProgress * 100)}%`
                  : statusSpec.label}
              </span>
            </span>

            {!isSource ? (
              <>
                <span className="text-ink-muted">·</span>
                <span className="text-ink-secondary">
                  {formatHourlyCost(currentCostPerHour)}/hr
                  {effectiveLatencyMs > 0
                    ? hasAsymmetricLatency
                      ? ` · ${readLatencyMs}ms R / ${writeLatencyMs}ms W`
                      : ` · ${readLatencyMs}ms`
                    : ''}
                </span>
              </>
            ) : (
              <>
                <span className="text-ink-muted">·</span>
                <span className="text-ink-muted">Incoming</span>
              </>
            )}
          </div>

          {fleetInfo && (
            <span
              className={`shrink-0 text-[10px] ${
                fleetInfo.atMax ? 'font-semibold text-danger' : 'text-ink-muted'
              }`}
            >
              {fleetInfo.inlineText}
            </span>
          )}
        </div>
        {/* Always-visible live metrics strip (updates immediately on Upgrade & Mode/Engine switch) */}
        {!isSource && (
          <div
            aria-label="Live performance numbers"
            className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-[2px] border border-line bg-card p-2 font-mono-tech text-[10.5px] tabular-nums"
          >
            <div className="min-w-0">
              <div className="text-[9px] uppercase tracking-[0.1em] text-ink-muted">
                {hasAsymmetricCapacity ? 'Read / Write Cap' : 'Capacity'}
              </div>
              <div className="mt-0.5 font-bold text-ink truncate">
                {hasAsymmetricCapacity
                  ? `${currentCapacityQps}R / ${currentWriteCapacityQps}W req/s`
                  : `${currentCapacityQps} req/s`}
              </div>
            </div>

            <div className="min-w-0">
              <div className="text-[9px] uppercase tracking-[0.1em] text-ink-muted">
                {hasAsymmetricLatency ? 'Read / Write Speed' : 'Speed'}
              </div>
              <div className="mt-0.5 font-bold text-ink truncate">
                {effectiveLatencyMs > 0
                  ? hasAsymmetricLatency
                    ? `${readLatencyMs}ms R / ${writeLatencyMs}ms W`
                    : `${readLatencyMs} ms`
                  : '—'}
              </div>
            </div>

            <div className="min-w-0 border-t border-line/70 pt-1.5">
              <div className="text-[9px] uppercase tracking-[0.1em] text-ink-muted">
                Live Load
              </div>
              <div
                className={`mt-0.5 font-bold ${
                  node.loadRatio >= 0.95
                    ? 'text-danger'
                    : node.loadRatio >= 0.72
                      ? 'text-warn'
                      : 'text-ok'
                }`}
              >
                {loadPctRaw}%
              </div>
            </div>

            <div className="min-w-0 border-t border-line/70 pt-1.5">
              <div className="text-[9px] uppercase tracking-[0.1em] text-ink-muted">
                Hourly Cost
              </div>
              <div className="mt-0.5 font-bold text-ink">
                {formatHourlyCost(currentCostPerHour)}/hr
              </div>
            </div>
          </div>
        )}
      </header>

      {/* SWISS UNDERLINE TABS */}
      <div
        role="tablist"
        aria-label="Component Inspector Tabs"
        className="flex shrink-0 items-center gap-3 sm:gap-5 border-b border-line bg-panel px-3 sm:px-4"
      >
        {tabs.map((tab) => {
          const isActive = effectiveTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setActiveTab(tab.id);
                if (scrollBodyRef.current) {
                  scrollBodyRef.current.scrollTo({ top: 0 });
                }
              }}
              className={`relative flex min-h-[42px] lg:min-h-[36px] items-center gap-1.5 px-1.5 py-2.5 font-mono-tech text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                isActive
                  ? 'text-ink'
                  : 'text-ink-muted hover:text-ink-body'
              }`}
            >
              <span>{tab.label}</span>
              {tab.id === 'overview' && hasTelemetryAlert && !isActive && (
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-danger" />
              )}
              {isActive && (
                <span className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-volt-ink" />
              )}
            </button>
          );
        })}
      </div>

      {/* SCROLLABLE TAB BODY */}
      <div
        ref={scrollBodyRef}
        role="tabpanel"
        className="shrink-0 md:min-h-[180px] md:flex-1 md:overflow-y-auto scroll-smooth"
      >
        {/* TAB 1: MODES (Instant stacked Swiss option cards) */}
        {effectiveTab === 'modes' && hasModes && (
          <div className="p-3 sm:p-4 space-y-3">
            {(node.kind === 'sql_db' || node.kind === 'sharded_db') && (
              <fieldset className="min-w-0 space-y-2">
                <legend className="font-display text-sm font-bold text-ink">How should it store data?</legend>
                {(['b-tree', 'lsm-tree'] as const).map(engine => {
                  const isTree = engine === 'b-tree';
                  const selected = engine === (node.config.storageEngine ?? (node.kind === 'sql_db' ? 'b-tree' : 'lsm-tree'));
                  return (
                    <label key={engine} className={`block cursor-pointer rounded-md border p-3 ${selected ? 'border-cyan bg-cyan-surface' : 'border-line bg-card hover:border-line-strong'}`}>
                      <span className="flex items-center gap-2 text-[13px] font-bold text-ink">
                        <input type="radio" name="storage-engine" value={engine} checked={selected}
                          onChange={() => onUpdateConfig(node.id, { storageEngine: engine })} />
                        {isTree ? 'B-tree · Frequent lookups' : 'LSM-tree · Frequent writes'}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-ink-secondary">
                        {isTree ? 'Find a booking or list orders by date. Sorted pages make lookups fast, but inserts can split a page.'
                          : 'Collect a stream of events. Writes are batched, but reads may check several files while older data merges.'}
                      </span>
                    </label>
                  );
                })}
                <p className="text-xs leading-relaxed text-cyan">
                  In this game, compared with B-tree, LSM-tree gives {node.kind === 'sql_db'
                    ? '35% more write capacity and 25% faster writes, but adds 15% to database read time.'
                    : '25% more write capacity and 20% faster writes, but adds 15% to database read time.'}
                </p>
                <p className="text-xs leading-relaxed text-ink-secondary">
                  Both can support transactions. To book a seat only once, the database must also enforce a rule against double bookings.
                </p>
              </fieldset>
            )}
            {hasVariants && node.kind !== 'sql_db' && (
              <>
                <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  {formatVariantGroupHeader(guide.variantGroupLabel)}
                </div>

                <div
                  role="radiogroup"
                  aria-label={guide.variantGroupLabel ?? 'Operating Mode'}
                  className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-2.5"
                >
                  {variants.map((variant) => {
                    const isSelected = variant.value === activeVariant?.value;
                    const isExpanded = Boolean(
                      expandedTradeoffs[variant.value]
                    );

                    return (
                      <div
                        key={variant.value}
                        className={`min-w-0 rounded-[2px] border transition-colors ${
                          isSelected
                            ? 'border-volt-ink bg-card'
                            : 'border-line bg-card hover:border-line-strong'
                        }`}
                      >
                        {/* Directly clickable selection body (edge-to-edge hit area) */}
                        <button
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => handleSelectVariant(variant)}
                          className="block w-full px-3.5 pt-3.5 pb-2.5 text-left cursor-pointer focus:outline-none"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-start gap-2.5">
                              <span
                                className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                                  isSelected
                                    ? 'border-volt-ink bg-volt-ink'
                                    : 'border-line-strong bg-panel'
                                }`}
                              >
                                {isSelected && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-panel" />
                                )}
                              </span>

                              <span className="font-display text-[13.5px] font-bold leading-snug text-ink">
                                {variant.label}
                              </span>
                            </div>

                            <span
                              className={`shrink-0 rounded-[2px] border px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider ${
                                isSelected
                                  ? 'border-line-strong/30 bg-volt text-volt-on'
                                  : 'border-line bg-panel text-ink-muted'
                              }`}
                            >
                              {variant.shortTag}
                            </span>
                          </div>

                          <p
                            className={`mt-2 pl-6 text-[11.5px] leading-[1.45] text-ink-secondary ${
                              isExpanded ? '' : 'line-clamp-2'
                            }`}
                          >
                            {variant.summary}
                          </p>

                          <div
                            className={`mt-2 pl-6 font-mono-tech text-[10.5px] leading-snug text-cyan ${
                              isExpanded ? '' : 'truncate'
                            }`}
                          >
                            {variant.simEffect}
                          </div>
                        </button>

                        {/* Quiet expandable Pros & Trade-offs toggle */}
                        <div className="pr-3.5 pb-3.5 pl-[38px]">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => handleToggleTradeoffs(variant.value)}
                            className="inline-flex items-center gap-1 py-2 -my-1 lg:py-0.5 lg:my-0 font-mono-tech text-[10px] font-medium text-ink-muted transition-colors hover:text-ink cursor-pointer"
                          >
                            <span>Pros &amp; Trade-offs</span>
                            <ChevronRight
                              className={`h-3 w-3 transition-transform duration-150 ${
                                isExpanded ? 'rotate-90 text-volt-ink' : ''
                              }`}
                            />
                          </button>

                          {isExpanded && (
                            <div className="mt-2.5 space-y-2.5 border-t border-line pt-2.5">
                              {variant.pros.length > 0 && (
                                <ul className="space-y-1">
                                  {variant.pros.map((pro, idx) => (
                                    <li
                                      key={idx}
                                      className="flex items-start gap-1.5 text-[11px] leading-snug text-ink-body"
                                    >
                                      <span className="shrink-0 font-mono-tech font-bold text-ok">
                                        +
                                      </span>
                                      <span>{pro}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}

                              {variant.cons.length > 0 && (
                                <ul className="space-y-1">
                                  {variant.cons.map((con, idx) => (
                                    <li
                                      key={idx}
                                      className="flex items-start gap-1.5 text-[11px] leading-snug text-ink-secondary"
                                    >
                                      <span className="shrink-0 font-mono-tech font-bold text-orange">
                                        -
                                      </span>
                                      <span>{con}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}

                              <div className="text-[11px] leading-snug text-ink-secondary">
                                <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider text-ink-muted">
                                  Best for:{' '}
                                </span>
                                <span>{variant.bestFor}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* SQL DB Backup Sync Mode Swiss Segmented Toggle */}
            {node.kind === 'sql_db' && (
              <div className="space-y-2.5 border-t border-line pt-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    BACKUP SYNC MODE
                  </span>
                  <span
                    className={`font-mono-tech text-[10px] font-semibold uppercase tracking-wider ${
                      replicationMode === 'sync'
                        ? 'text-volt-ink'
                        : 'text-cyan'
                    }`}
                  >
                    {replicationMode === 'sync'
                      ? 'Zero Data Loss'
                      : 'Faster Saves'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1 rounded-[2px] border border-line bg-bar p-1">
                  <button
                    type="button"
                    aria-pressed={replicationMode === 'async'}
                    onClick={() =>
                      onUpdateConfig(node.id, { replicationMode: 'async' })
                    }
                    className={`min-h-[38px] lg:min-h-[32px] rounded-[2px] border px-2.5 py-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      replicationMode === 'async'
                        ? 'border-line-strong/30 bg-volt text-volt-on'
                        : 'border-transparent bg-transparent text-ink-muted hover:text-ink'
                    }`}
                  >
                    Fast (Async)
                  </button>
                  <button
                    type="button"
                    aria-pressed={replicationMode === 'sync'}
                    onClick={() =>
                      onUpdateConfig(node.id, { replicationMode: 'sync' })
                    }
                    className={`min-h-[38px] lg:min-h-[32px] rounded-[2px] border px-2.5 py-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      replicationMode === 'sync'
                        ? 'border-line-strong/30 bg-volt text-volt-on'
                        : 'border-transparent bg-transparent text-ink-muted hover:text-ink'
                    }`}
                  >
                    Safe (Sync)
                  </button>
                </div>

                <p className="text-[11px] leading-relaxed text-ink-secondary">
                  {replicationMode === 'async'
                    ? 'Saves finish quickly, then copy to backups in the background. If the main database crashes, recent unsent saves may be lost.'
                    : 'Waits for backup databases to confirm every save. Slightly slower writes, but guarantees zero lost data or payments.'}
                </p>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: OVERVIEW (Clean solid meters + flat hairline stat row) */}
        {effectiveTab === 'overview' && (
          <div className="p-3 sm:p-4 space-y-4">
            {/* Solid Thin Telemetry Meters */}
            <section aria-label="Live Component Stats" className="space-y-3.5">
              {/* Load */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                      Load
                    </span>
                    {isOverloaded && (
                      <span className="rounded-[2px] bg-danger px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider text-white">
                        Overload
                      </span>
                    )}
                  </div>
                  <span className="font-mono-tech text-[11.5px] font-bold text-ink tabular-nums">
                    {loadPctRaw}%
                    {!isSource && (
                      <span className="font-normal text-ink-muted">
                        {' '}
                        /{' '}
                        {isCapacityImpaired
                          ? `${liveCapacityQps} of ${currentCapacityQps}`
                          : hasAsymmetricCapacity
                            ? `${currentCapacityQps}R · ${currentWriteCapacityQps}W`
                            : currentCapacityQps}{' '}
                        req/s
                      </span>
                    )}
                  </span>
                </div>
                <SolidMeter percent={loadBarPct} fillClass={loadFillClass} />
              </div>

              {/* Health */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Health
                  </span>
                  <span className="font-mono-tech text-[11.5px] font-bold text-ink tabular-nums">
                    {healthPct}%
                  </span>
                </div>
                <SolidMeter percent={healthPct} fillClass={healthFillClass} />

                {isRepairing && (
                  <div className="pt-1.5 space-y-1">
                    <div className="flex items-center justify-between font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider text-cyan">
                      <span>Fix Progress</span>
                      <span className="tabular-nums">
                        {Math.round(node.repairProgress * 100)}%
                      </span>
                    </div>
                    <SolidMeter
                      percent={Math.round(node.repairProgress * 100)}
                      fillClass="bg-cyan"
                    />
                  </div>
                )}
              </div>

              {/* Waiting Queue (ONLY shown when effectiveMaxQueue > 0) */}
              {effectiveMaxQueue > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                      Waiting Queue
                    </span>
                    <span className="font-mono-tech text-[11.5px] font-bold text-ink tabular-nums">
                      {Math.round(node.queueDepth)}
                      <span className="font-normal text-ink-muted">
                        {' '}
                        / {effectiveMaxQueue}
                      </span>
                    </span>
                  </div>
                  <SolidMeter
                    percent={queueBarPct}
                    fillClass={queueFillClass}
                  />
                </div>
              )}
            </section>

            {/* Single Flat Hairline-Divided Stat Row */}
            <section
              aria-label="Component Counters"
              className={`grid divide-x divide-line border-y border-line py-3 ${
                contextStat ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              <div className="pr-3">
                <div className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Handled
                </div>
                <div className="mt-1 font-mono-tech text-[14px] font-bold text-ok tabular-nums">
                  {formatCompactCount(node.processedCount)}
                </div>
              </div>

              <div className={contextStat ? 'px-3' : 'pl-3'}>
                <div className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Dropped
                </div>
                <div
                  className={`mt-1 font-mono-tech text-[14px] font-bold tabular-nums ${
                    node.droppedCount > 0 ? 'text-danger' : 'text-ink'
                  }`}
                >
                  {formatCompactCount(node.droppedCount)}
                </div>
              </div>

              {contextStat && (
                <div className="pl-3">
                  <div className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    {contextStat.label}
                  </div>
                  <div
                    className={`mt-1 font-mono-tech text-[14px] font-bold tabular-nums ${contextStat.valueClass}`}
                  >
                    {contextStat.value}
                  </div>
                </div>
              )}
            </section>

            {/* Quiet Active Mode & Role Readout */}
            <div className="space-y-2">
              {hasVariants && activeVariant && (
                <button
                  type="button"
                  onClick={() => setActiveTab('modes')}
                  className="flex w-full items-center justify-between gap-2 text-left transition-colors hover:text-ink cursor-pointer"
                >
                  <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                    Active Mode
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] font-semibold text-volt-ink">
                    <span className="truncate">{activeVariant.shortTag}</span>
                    <ChevronRight className="h-3 w-3 shrink-0 text-ink-muted" />
                  </span>
                </button>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  Component Type
                </span>
                <span className="truncate font-mono-tech text-[11px] text-ink-secondary">
                  {catalog.name}
                  {node.label && node.label !== catalog.name
                    ? ` · ${node.label}`
                    : ''}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: GUIDE (Clean hairline-separated encyclopedia) */}
        {effectiveTab === 'guide' && (
          <div className="p-3 sm:p-4 space-y-3.5">
            {/* What is this? */}
            <section>
              <h3 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                What is this?
              </h3>
              <p className="mt-1.5 font-display text-[13px] font-bold leading-snug text-ink">
                {guide.headline}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-body">
                {guide.whatIsIt}
              </p>
            </section>

            {/* When to Use */}
            <section className="border-t border-line pt-3.5">
              <h3 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan">
                When to Use
              </h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-ink-body">
                {guide.whenToUse}
              </p>
            </section>

            {/* How Many to Use & Limit */}
            <section className="border-t border-line pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-warn">
                  How Many to Use &amp; Limit
                </h3>
                <span
                  className={`font-mono-tech text-[10px] tabular-nums ${
                    fleetInfo?.atMax
                      ? 'font-bold text-danger'
                      : 'text-ink-muted'
                  }`}
                >
                  {fleetInfo
                    ? fleetInfo.guideText
                    : `${guide.sweetSpot} · max ${guide.maxCount}`}
                </span>
              </div>

              <p className="mt-1.5 text-[12px] leading-relaxed text-ink-body">
                {guide.scalingRule}
              </p>

              {fleetInfo?.atMax && (
                <div className="mt-2.5 rounded-[2px] border border-danger bg-danger-surface p-3">
                  <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-danger">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{guide.capTitle}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-ink">
                    {guide.capReason}
                  </p>
                  <p className="mt-1.5 font-mono-tech text-[10px] leading-snug text-warn">
                    Try instead: {guide.recommendedAlternative}
                  </p>
                </div>
              )}
            </section>

            {/* Cloud Platform Tip */}
            <section className="border-t border-line pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Cloud Platform Tip
                </h3>
                <span
                  className={`rounded-[2px] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider ${providerPillClass}`}
                >
                  {providerProfile.name}
                </span>
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-ink-body">
                {meta.staffNote}
              </p>
            </section>

            {/* Core Concept */}
            <section className="border-t border-line pt-3.5">
              <h3 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Core Concept
              </h3>
              <div className="mt-1.5 flex items-start gap-2 font-mono-tech text-[11px] leading-snug text-ink">
                <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan" />
                <span>{catalog.ddiaConcept}</span>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* PINNED MINIMAL ACTION FOOTER */}
      <footer className="shrink-0 space-y-2 border-t border-line bg-bar px-3 sm:px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:pb-3">
        {(needsRepair || isRepairing) && (
          <button
            type="button"
            onClick={() => onRepairNode(node.id)}
            className={`flex min-h-[40px] lg:min-h-[36px] w-full items-center justify-center gap-2 rounded-[2px] px-3 py-2 font-display text-[12px] font-bold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
              isRepairing
                ? 'border border-line-strong/30 bg-volt text-volt-on hover:bg-volt-hover'
                : 'bg-ok text-panel hover:bg-ok/90'
            }`}
          >
            <Wrench
              className={`h-3.5 w-3.5 ${isRepairing ? 'animate-spin' : ''}`}
            />
            {isRepairing
              ? `Fixing ${Math.round(node.repairProgress * 100)}% · Speed Up +30%`
              : 'Fix Now'}
          </button>
        )}

        {!isSource && (
          <button
            type="button"
            disabled={nextTier === null}
            onClick={() => {
              if (nextTier !== null) onUpgradeNode(node.id);
            }}
            className={`flex min-h-[40px] lg:min-h-[36px] w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-[2px] border px-3 py-2 text-left transition-colors ${
              nextTier !== null
                ? 'border-line bg-card text-ink hover:border-volt-ink hover:bg-hover cursor-pointer'
                : 'border-line bg-panel text-ink-muted cursor-not-allowed'
            }`}
          >
            <span className="flex items-center gap-1.5 font-display text-[12px] font-bold tracking-wide">
              <ArrowUpCircle
                className={`h-3.5 w-3.5 shrink-0 ${
                  nextTier !== null ? 'text-volt-ink' : 'text-ink-muted'
                }`}
              />
              {nextTier !== null ? `Upgrade to Level ${nextTier}` : 'Max Level (3)'}
            </span>

            {nextTier !== null ? (
              <span className="font-mono-tech text-[10.5px] font-semibold tabular-nums">
                <span className="text-ok">
                  {hasAsymmetricCapacity
                    ? `+${capacityDelta}R/+${writeCapacityDelta}W`
                    : `+${capacityDelta} req/s`}
                </span>
                <span className="text-ink-muted"> · </span>
                <span className="text-ink-secondary">
                  +{formatHourlyCost(costDelta)}/h
                </span>
              </span>
            ) : (
              <span className="font-mono-tech text-[10px] text-ink-muted tabular-nums">
                {hasAsymmetricCapacity
                  ? `${currentCapacityQps}R / ${currentWriteCapacityQps}W req/s`
                  : `${currentCapacityQps} req/s`}
              </span>
            )}
          </button>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onStartConnect(node.id)}
            title="Connect a wire from this component"
            className="flex min-h-[40px] lg:min-h-[36px] items-center justify-center gap-1.5 rounded-[2px] border border-line bg-card px-2.5 py-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-ink transition-colors hover:border-cyan hover:text-cyan cursor-pointer"
          >
            <Cable className="h-3.5 w-3.5 text-cyan" />
            Wire
          </button>

          <button
            type="button"
            disabled={Boolean(node.locked)}
            onClick={() => onDeleteNode(node.id)}
            title={
              node.locked
                ? 'Starting traffic source cannot be deleted'
                : 'Remove component and its wires'
            }
            className={`flex min-h-[40px] lg:min-h-[36px] items-center justify-center gap-1.5 rounded-[2px] border px-2.5 py-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider transition-colors ${
              node.locked
                ? 'border-line bg-panel text-ink-muted cursor-not-allowed'
                : 'border-line bg-card text-danger hover:border-danger hover:bg-danger-surface cursor-pointer'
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
                Delete
              </>
            )}
          </button>
        </div>
      </footer>
    </aside>
  );
}

export default NodeInspector;
