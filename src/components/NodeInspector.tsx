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
  getNodeEffectiveCapacity,
  getNodeEffectiveLatency,
  getNodeHourlyCost,
  getNodeMaxQueue,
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
  colorHex: string;
  pulse?: boolean;
}

const STATUS_SPECS: Record<NodeHealthStatus, StatusSpec> = {
  healthy: {
    label: 'Healthy',
    colorHex: '#22E584',
  },
  stressed: {
    label: 'Busy',
    colorHex: '#FFD000',
  },
  degraded: {
    label: 'Struggling',
    colorHex: '#FF6B1A',
    pulse: true,
  },
  down: {
    label: 'Down',
    colorHex: '#FF2E4C',
    pulse: true,
  },
  repairing: {
    label: 'Fixing',
    colorHex: '#00E5FF',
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
  fillHex: string;
}

function SolidMeter({ percent, fillHex }: SolidMeterProps) {
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#1D212B]">
      <div
        className="h-full transition-[width] duration-150"
        style={{
          width: `${clamped}%`,
          backgroundColor: fillHex,
        }}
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
  if (preferOverviewDefault && kind !== 'load_balancer') {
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
  const currentCapacityQps = Math.round(
    getNodeEffectiveCapacity(nominalCurrentNode)
  );
  const liveCapacityQps = Math.round(getNodeEffectiveCapacity(node));
  const isCapacityImpaired =
    !isSource && liveCapacityQps !== currentCapacityQps;

  const currentCostRaw = getNodeHourlyCost(node, cloudProvider);
  const currentCostPerHour = Math.round(currentCostRaw * 10) / 10;
  const effectiveLatencyMs = Math.round(
    getNodeEffectiveLatency(node, cloudProvider)
  );
  const effectiveMaxQueue = getNodeMaxQueue(node);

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

  const loadFillHex =
    node.loadRatio >= 0.95
      ? '#FF2E4C'
      : node.loadRatio >= 0.72
        ? '#FFD000'
        : '#00E5FF';

  const healthPct = Math.max(0, Math.min(100, Math.round(node.health)));
  const healthFillHex =
    healthPct < 50 ? '#FF2E4C' : healthPct < 85 ? '#FFD000' : '#22E584';

  const queueRatio =
    effectiveMaxQueue > 0
      ? Math.min(1, node.queueDepth / effectiveMaxQueue)
      : 0;
  const queueBarPct = Math.round(queueRatio * 100);
  const queueFillHex =
    queueRatio >= 0.8 ? '#FF2E4C' : queueRatio >= 0.5 ? '#FFD000' : '#38F2D6';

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
        valueClass: cacheHitPct !== null ? 'text-[#00E5FF]' : 'text-[#5E6678]',
      };
    }
    if (node.kind === 'gateway') {
      return {
        label: 'Blocked',
        value: formatCompactCount(node.blockedCount),
        valueClass:
          node.blockedCount > 0 ? 'text-[#FFD000]' : 'text-[#F4F6F9]',
      };
    }
    if (node.kind === 'chunker') {
      return {
        label: 'Chunks',
        value: formatCompactCount(node.chunksCreated),
        valueClass:
          node.chunksCreated > 0 ? 'text-[#FF6B1A]' : 'text-[#F4F6F9]',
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
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-40 flex w-full max-h-[68dvh] flex-col overflow-hidden rounded-t-[4px] border-t border-[#3D4457] bg-[#111318] shadow-[0_-12px_36px_rgba(0,0,0,0.75)] sm:inset-x-3 sm:bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:w-auto sm:max-h-[min(56dvh,430px)] sm:rounded-[2px] sm:border md:absolute md:inset-x-auto md:bottom-auto md:top-[56px] md:right-3 md:z-30 md:w-[320px] xl:w-[344px] 2xl:w-[368px] md:max-h-[calc(100%-7.75rem-env(safe-area-inset-bottom,0px))] md:shadow-[0_14px_34px_rgba(0,0,0,0.72)]"
    >
      {/* Top 2px painted accent bar */}
      <div
        className="h-[2px] w-full shrink-0"
        style={{ backgroundColor: catalog.accentColor }}
      />

      {/* SPACIOUS 2-ROW SWISS HEADER */}
      <header className="shrink-0 border-b border-[#282D3A] bg-[#111318] px-3.5 sm:px-4 py-2.5 sm:py-3.5">
        {/* Row 1: Service Title + Close Button */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Icon
              className="h-4 w-4 shrink-0"
              style={{ color: catalog.accentColor }}
            />
            <h2 className="truncate font-display text-[15px] font-bold leading-tight tracking-[-0.01em] text-[#F4F6F9]">
              {meta.serviceName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Building Inspector"
            className="flex h-9 w-9 lg:h-7 lg:w-7 shrink-0 items-center justify-center rounded-[2px] border border-[#282D3A] bg-[#181B22] text-[#7C8599] transition-colors hover:border-[#F4F6F9] hover:text-[#F4F6F9] cursor-pointer"
          >
            <X className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
          </button>
        </div>

        {/* Row 2: Calm single inline metadata line */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono-tech text-[10.5px] leading-none tabular-nums">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {!isSource && (
              <>
                <span className="font-bold text-[#F4F6F9]">Lv {node.tier}</span>
                <span className="text-[#5E6678]">·</span>
              </>
            )}

            <span
              className="inline-flex items-center gap-1.5 font-medium"
              style={{ color: statusSpec.colorHex }}
            >
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full ${
                  statusSpec.pulse ? 'animate-pulse' : ''
                }`}
                style={{ backgroundColor: statusSpec.colorHex }}
              />
              <span>
                {isRepairing
                  ? `Fixing ${Math.round(node.repairProgress * 100)}%`
                  : statusSpec.label}
              </span>
            </span>

            {!isSource ? (
              <>
                <span className="text-[#5E6678]">·</span>
                <span className="text-[#9BA3B4]">
                  {formatHourlyCost(currentCostPerHour)}/hr
                  {effectiveLatencyMs > 0 ? ` · ${effectiveLatencyMs}ms` : ''}
                </span>
              </>
            ) : (
              <>
                <span className="text-[#5E6678]">·</span>
                <span className="text-[#5E6678]">Incoming</span>
              </>
            )}
          </div>

          {fleetInfo && (
            <span
              className={`shrink-0 text-[10px] ${
                fleetInfo.atMax ? 'font-semibold text-[#FF2E4C]' : 'text-[#5E6678]'
              }`}
            >
              {fleetInfo.inlineText}
            </span>
          )}
        </div>
      </header>

      {/* SWISS UNDERLINE TABS */}
      <div
        role="tablist"
        aria-label="Building Inspector Tabs"
        className="flex shrink-0 items-center gap-3 sm:gap-5 border-b border-[#282D3A] bg-[#111318] px-3 sm:px-4"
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
                  ? 'text-[#F4F6F9]'
                  : 'text-[#5E6678] hover:text-[#B4BCCB]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.id === 'overview' && hasTelemetryAlert && !isActive && (
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#FF2E4C]" />
              )}
              {isActive && (
                <span className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-[#D8FF00]" />
              )}
            </button>
          );
        })}
      </div>

      {/* SCROLLABLE TAB BODY */}
      <div
        ref={scrollBodyRef}
        role="tabpanel"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-smooth"
      >
        {/* TAB 1: MODES (Instant stacked Swiss option cards) */}
        {effectiveTab === 'modes' && hasModes && (
          <div className="p-3 sm:p-4 space-y-3">
            {hasVariants && (
              <>
                <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5E6678]">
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
                            ? 'border-[#D8FF00] bg-[#191D12]'
                            : 'border-[#282D3A] bg-[#181B22] hover:border-[#3D4457]'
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
                                    ? 'border-[#D8FF00] bg-[#D8FF00]'
                                    : 'border-[#3D4457] bg-[#111318]'
                                }`}
                              >
                                {isSelected && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#090A0D]" />
                                )}
                              </span>

                              <span className="font-display text-[13.5px] font-bold leading-snug text-[#F4F6F9]">
                                {variant.label}
                              </span>
                            </div>

                            <span
                              className={`shrink-0 rounded-[2px] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider ${
                                isSelected
                                  ? 'bg-[#D8FF00] text-[#090A0D]'
                                  : 'border border-[#282D3A] bg-[#111318] text-[#7C8599]'
                              }`}
                            >
                              {variant.shortTag}
                            </span>
                          </div>

                          <p
                            className={`mt-2 pl-6 text-[11.5px] leading-[1.45] text-[#9BA3B4] ${
                              isExpanded ? '' : 'line-clamp-2'
                            }`}
                          >
                            {variant.summary}
                          </p>

                          <div
                            className={`mt-2 pl-6 font-mono-tech text-[10.5px] leading-snug text-[#00E5FF] ${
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
                            className="inline-flex items-center gap-1 py-2 -my-1 lg:py-0.5 lg:my-0 font-mono-tech text-[10px] font-medium text-[#7C8599] transition-colors hover:text-[#F4F6F9] cursor-pointer"
                          >
                            <span>Pros &amp; Trade-offs</span>
                            <ChevronRight
                              className={`h-3 w-3 transition-transform duration-150 ${
                                isExpanded ? 'rotate-90 text-[#D8FF00]' : ''
                              }`}
                            />
                          </button>

                          {isExpanded && (
                            <div className="mt-2.5 space-y-2.5 border-t border-[#282D3A] pt-2.5">
                              {variant.pros.length > 0 && (
                                <ul className="space-y-1">
                                  {variant.pros.map((pro, idx) => (
                                    <li
                                      key={idx}
                                      className="flex items-start gap-1.5 text-[11px] leading-snug text-[#D4DBE6]"
                                    >
                                      <span className="shrink-0 font-mono-tech font-bold text-[#22E584]">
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
                                      className="flex items-start gap-1.5 text-[11px] leading-snug text-[#9BA3B4]"
                                    >
                                      <span className="shrink-0 font-mono-tech font-bold text-[#FF6B1A]">
                                        -
                                      </span>
                                      <span>{con}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}

                              <div className="text-[11px] leading-snug text-[#9BA3B4]">
                                <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider text-[#5E6678]">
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
              <div className="space-y-2.5 border-t border-[#282D3A] pt-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5E6678]">
                    BACKUP SYNC MODE
                  </span>
                  <span
                    className={`font-mono-tech text-[10px] font-semibold uppercase tracking-wider ${
                      replicationMode === 'sync'
                        ? 'text-[#D8FF00]'
                        : 'text-[#00E5FF]'
                    }`}
                  >
                    {replicationMode === 'sync'
                      ? 'Zero Data Loss'
                      : 'Faster Saves'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1 rounded-[2px] border border-[#282D3A] bg-[#0D0F14] p-1">
                  <button
                    type="button"
                    aria-pressed={replicationMode === 'async'}
                    onClick={() =>
                      onUpdateConfig(node.id, { replicationMode: 'async' })
                    }
                    className={`min-h-[38px] lg:min-h-[32px] rounded-[2px] px-2.5 py-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      replicationMode === 'async'
                        ? 'bg-[#D8FF00] text-[#090A0D]'
                        : 'bg-transparent text-[#7C8599] hover:text-[#F4F6F9]'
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
                    className={`min-h-[38px] lg:min-h-[32px] rounded-[2px] px-2.5 py-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      replicationMode === 'sync'
                        ? 'bg-[#D8FF00] text-[#090A0D]'
                        : 'bg-transparent text-[#7C8599] hover:text-[#F4F6F9]'
                    }`}
                  >
                    Safe (Sync)
                  </button>
                </div>

                <p className="text-[11px] leading-relaxed text-[#7C8599]">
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
            <section aria-label="Live Building Stats" className="space-y-3.5">
              {/* Load */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7C8599]">
                      Load
                    </span>
                    {isOverloaded && (
                      <span className="rounded-[2px] bg-[#FF2E4C] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider text-[#090A0D]">
                        Overload
                      </span>
                    )}
                  </div>
                  <span className="font-mono-tech text-[11.5px] font-bold text-[#F4F6F9] tabular-nums">
                    {loadPctRaw}%
                    {!isSource && (
                      <span className="font-normal text-[#5E6678]">
                        {' '}
                        /{' '}
                        {isCapacityImpaired
                          ? `${liveCapacityQps} of ${currentCapacityQps}`
                          : currentCapacityQps}{' '}
                        req/s
                      </span>
                    )}
                  </span>
                </div>
                <SolidMeter percent={loadBarPct} fillHex={loadFillHex} />
              </div>

              {/* Health */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7C8599]">
                    Health
                  </span>
                  <span className="font-mono-tech text-[11.5px] font-bold text-[#F4F6F9] tabular-nums">
                    {healthPct}%
                  </span>
                </div>
                <SolidMeter percent={healthPct} fillHex={healthFillHex} />

                {isRepairing && (
                  <div className="pt-1.5 space-y-1">
                    <div className="flex items-center justify-between font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider text-[#00E5FF]">
                      <span>Fix Progress</span>
                      <span className="tabular-nums">
                        {Math.round(node.repairProgress * 100)}%
                      </span>
                    </div>
                    <SolidMeter
                      percent={Math.round(node.repairProgress * 100)}
                      fillHex="#00E5FF"
                    />
                  </div>
                )}
              </div>

              {/* Waiting Queue (ONLY shown when effectiveMaxQueue > 0) */}
              {effectiveMaxQueue > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7C8599]">
                      Waiting Queue
                    </span>
                    <span className="font-mono-tech text-[11.5px] font-bold text-[#F4F6F9] tabular-nums">
                      {Math.round(node.queueDepth)}
                      <span className="font-normal text-[#5E6678]">
                        {' '}
                        / {effectiveMaxQueue}
                      </span>
                    </span>
                  </div>
                  <SolidMeter percent={queueBarPct} fillHex={queueFillHex} />
                </div>
              )}
            </section>

            {/* Single Flat Hairline-Divided Stat Row */}
            <section
              aria-label="Building Counters"
              className={`grid divide-x divide-[#282D3A] border-y border-[#282D3A] py-3 ${
                contextStat ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              <div className="pr-3">
                <div className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#5E6678]">
                  Handled
                </div>
                <div className="mt-1 font-mono-tech text-[14px] font-bold text-[#22E584] tabular-nums">
                  {formatCompactCount(node.processedCount)}
                </div>
              </div>

              <div className={contextStat ? 'px-3' : 'pl-3'}>
                <div className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#5E6678]">
                  Dropped
                </div>
                <div
                  className={`mt-1 font-mono-tech text-[14px] font-bold tabular-nums ${
                    node.droppedCount > 0 ? 'text-[#FF2E4C]' : 'text-[#F4F6F9]'
                  }`}
                >
                  {formatCompactCount(node.droppedCount)}
                </div>
              </div>

              {contextStat && (
                <div className="pl-3">
                  <div className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#5E6678]">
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
                  className="flex w-full items-center justify-between gap-2 text-left transition-colors hover:text-[#F4F6F9] cursor-pointer"
                >
                  <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#5E6678]">
                    Active Mode
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] font-semibold text-[#D8FF00]">
                    <span className="truncate">{activeVariant.shortTag}</span>
                    <ChevronRight className="h-3 w-3 shrink-0 text-[#5E6678]" />
                  </span>
                </button>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#5E6678]">
                  Building Type
                </span>
                <span className="truncate font-mono-tech text-[11px] text-[#9BA3B4]">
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
              <h3 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5E6678]">
                What is this?
              </h3>
              <p className="mt-1.5 font-display text-[13px] font-bold leading-snug text-[#F4F6F9]">
                {guide.headline}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-[#B4BCCB]">
                {guide.whatIsIt}
              </p>
            </section>

            {/* When to Use */}
            <section className="border-t border-[#282D3A] pt-3.5">
              <h3 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#00E5FF]">
                When to Use
              </h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#B4BCCB]">
                {guide.whenToUse}
              </p>
            </section>

            {/* How Many to Use & Limit */}
            <section className="border-t border-[#282D3A] pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#FFD000]">
                  How Many to Use &amp; Limit
                </h3>
                <span
                  className={`font-mono-tech text-[10px] tabular-nums ${
                    fleetInfo?.atMax
                      ? 'font-bold text-[#FF2E4C]'
                      : 'text-[#7C8599]'
                  }`}
                >
                  {fleetInfo
                    ? fleetInfo.guideText
                    : `${guide.sweetSpot} · max ${guide.maxCount}`}
                </span>
              </div>

              <p className="mt-1.5 text-[12px] leading-relaxed text-[#B4BCCB]">
                {guide.scalingRule}
              </p>

              {fleetInfo?.atMax && (
                <div className="mt-2.5 rounded-[2px] border border-[#FF2E4C] bg-[#1E1317] p-3">
                  <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#FF2E4C]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{guide.capTitle}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-[#F4F6F9]">
                    {guide.capReason}
                  </p>
                  <p className="mt-1.5 font-mono-tech text-[10px] leading-snug text-[#FFD000]">
                    Try instead: {guide.recommendedAlternative}
                  </p>
                </div>
              )}
            </section>

            {/* Cloud Platform Tip */}
            <section className="border-t border-[#282D3A] pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5E6678]">
                  Cloud Platform Tip
                </h3>
                <span
                  className="rounded-[2px] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: providerProfile.badgeColor,
                    color: '#090A0D',
                  }}
                >
                  {providerProfile.name}
                </span>
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#B4BCCB]">
                {meta.staffNote}
              </p>
            </section>

            {/* Core Concept */}
            <section className="border-t border-[#282D3A] pt-3.5">
              <h3 className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5E6678]">
                Core Concept
              </h3>
              <div className="mt-1.5 flex items-start gap-2 font-mono-tech text-[11px] leading-snug text-[#F4F6F9]">
                <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5FF]" />
                <span>{catalog.ddiaConcept}</span>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* PINNED MINIMAL ACTION FOOTER */}
      <footer className="shrink-0 space-y-2 border-t border-[#282D3A] bg-[#0D0F14] px-3 sm:px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:pb-3">
        {(needsRepair || isRepairing) && (
          <button
            type="button"
            onClick={() => onRepairNode(node.id)}
            className={`flex min-h-[40px] lg:min-h-[36px] w-full items-center justify-center gap-2 rounded-[2px] px-3 py-2 font-display text-[12px] font-bold uppercase tracking-[0.06em] text-[#090A0D] transition-colors cursor-pointer ${
              isRepairing
                ? 'bg-[#D8FF00] hover:bg-[#E4FF4D]'
                : 'bg-[#22E584] hover:bg-[#42EC98]'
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
                ? 'border-[#282D3A] bg-[#181B22] text-[#F4F6F9] hover:border-[#D8FF00] hover:bg-[#191D12] cursor-pointer'
                : 'border-[#282D3A] bg-[#111318] text-[#5E6678] cursor-not-allowed'
            }`}
          >
            <span className="flex items-center gap-1.5 font-display text-[12px] font-bold tracking-wide">
              <ArrowUpCircle
                className={`h-3.5 w-3.5 shrink-0 ${
                  nextTier !== null ? 'text-[#D8FF00]' : 'text-[#5E6678]'
                }`}
              />
              {nextTier !== null ? `Upgrade to Level ${nextTier}` : 'Max Level (3)'}
            </span>

            {nextTier !== null ? (
              <span className="font-mono-tech text-[10.5px] font-semibold tabular-nums">
                <span className="text-[#22E584]">+{capacityDelta} req/s</span>
                <span className="text-[#5E6678]"> · </span>
                <span className="text-[#9BA3B4]">
                  +{formatHourlyCost(costDelta)}/h
                </span>
              </span>
            ) : (
              <span className="font-mono-tech text-[10px] text-[#5E6678] tabular-nums">
                {currentCapacityQps} req/s
              </span>
            )}
          </button>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onStartConnect(node.id)}
            title="Connect a wire from this building"
            className="flex min-h-[40px] lg:min-h-[36px] items-center justify-center gap-1.5 rounded-[2px] border border-[#282D3A] bg-[#181B22] px-2.5 py-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#F4F6F9] transition-colors hover:border-[#00E5FF] hover:text-[#00E5FF] cursor-pointer"
          >
            <Cable className="h-3.5 w-3.5 text-[#00E5FF]" />
            Wire
          </button>

          <button
            type="button"
            disabled={Boolean(node.locked)}
            onClick={() => onDeleteNode(node.id)}
            title={
              node.locked
                ? 'Starting traffic source cannot be deleted'
                : 'Remove building and its wires'
            }
            className={`flex min-h-[40px] lg:min-h-[36px] items-center justify-center gap-1.5 rounded-[2px] border px-2.5 py-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider transition-colors ${
              node.locked
                ? 'border-[#282D3A] bg-[#111318] text-[#5E6678] cursor-not-allowed'
                : 'border-[#282D3A] bg-[#181B22] text-[#FF2E4C] hover:border-[#FF2E4C] hover:bg-[#1E1317] cursor-pointer'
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
