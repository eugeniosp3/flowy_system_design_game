import { useEffect, useMemo, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AlertTriangle,
  ArrowUpCircle,
  BookOpen,
  Cable,
  Check,
  ChevronDown,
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
  HelpCircle,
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
  1: 'border-[#3E4352] bg-[#222630] text-[#ECE2D0]',
  2: 'border-[#1FBAC4] bg-[#1FBAC4] text-[#111216]',
  3: 'border-[#F1AA1C] bg-[#F1AA1C] text-[#111216]',
};

interface StatusTagSpec {
  label: string;
  tagClass: string;
  dotClass: string;
  pulse?: boolean;
}

const STATUS_TAGS: Record<NodeHealthStatus, StatusTagSpec> = {
  healthy: {
    label: 'HEALTHY',
    tagClass: 'border-[#4FB26B] bg-[#4FB26B] text-[#111216]',
    dotClass: 'bg-[#111216]',
  },
  stressed: {
    label: 'STRESSED',
    tagClass: 'border-[#F1AA1C] bg-[#F1AA1C] text-[#111216]',
    dotClass: 'bg-[#111216]',
  },
  degraded: {
    label: 'DEGRADED',
    tagClass: 'border-[#E86A24] bg-[#E86A24] text-[#111216]',
    dotClass: 'bg-[#111216]',
    pulse: true,
  },
  down: {
    label: 'DOWN',
    tagClass: 'border-[#DC3C32] bg-[#DC3C32] text-[#ECE2D0]',
    dotClass: 'bg-[#ECE2D0]',
    pulse: true,
  },
  repairing: {
    label: 'REPAIRING',
    tagClass: 'border-[#1FBAC4] bg-[#1FBAC4] text-[#111216]',
    dotClass: 'bg-[#111216]',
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

const GUIDE_QUESTION_PHRASE: Record<NodeKind, string> = {
  internet: 'Global Internet',
  celebrity_source: 'a Celebrity Hot-Key',
  dns: 'Anycast DNS',
  cdn: 'an Edge CDN',
  gateway: 'an API Gateway & WAF',
  load_balancer: 'a Load Balancer',
  app_server: 'an App Server',
  ws_gateway: 'a WebSocket Gateway',
  chunker: 'an Upload Chunker',
  transcoder: 'a Media Transcoder',
  fanout_worker: 'a Fan-Out Worker',
  queue: 'a Message Queue',
  cache: 'an In-Memory Cache',
  sql_db: 'a Primary SQL DB',
  read_replica: 'a Read Replica',
  sharded_db: 'a Sharded NoSQL DB',
  object_storage: 'Object Storage',
  monitor: 'Observability & Repair',
};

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

type FleetTone = 'target' | 'over' | 'max' | 'under' | 'neutral';

interface FleetBadgeInfo {
  currentCount: number;
  expectedCount: number | null;
  maxCount: number;
  atMax: boolean;
  tone: FleetTone;
  headerText: string;
  statusTag: string;
  guideBadgeText: string;
  pillClass: string;
  dotClass: string;
  guideBadgeClass: string;
}

function computeFleetBadgeInfo(
  kind: NodeKind,
  maxCount: number,
  sweetSpot: string,
  allNodes?: CityNode[],
  mission?: MissionDefinition
): FleetBadgeInfo | null {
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

  let tone: FleetTone;
  if (atMax) {
    tone = 'max';
  } else if (hasRec && expectedCount !== null) {
    if (currentCount === expectedCount) {
      tone = 'target';
    } else if (currentCount > expectedCount) {
      tone = 'over';
    } else {
      tone = 'under';
    }
  } else if (expectedCount === 0 && currentCount > 1) {
    tone = 'over';
  } else {
    tone = 'neutral';
  }

  const headerText = hasRec && expectedCount !== null
    ? atMax
      ? `Fleet: ${currentCount} / ${expectedCount} rec · MAX`
      : `Fleet: ${currentCount} / ${expectedCount} rec (max ${maxCount})`
    : atMax
      ? `Fleet: ${currentCount} / ${maxCount} · MAX`
      : `Fleet: ${currentCount} (max ${maxCount})`;

  const guideBadgeText = hasRec && expectedCount !== null
    ? `${currentCount} / ${expectedCount} expected · max ${maxCount}`
    : `${currentCount} placed · max ${maxCount}`;

  let statusTag: string;
  if (atMax) {
    statusTag = 'MAX';
  } else if (hasRec && expectedCount !== null) {
    if (currentCount === expectedCount) {
      statusTag = 'ON TARGET';
    } else if (currentCount > expectedCount) {
      statusTag = `+${currentCount - expectedCount} OVER`;
    } else {
      statusTag = `NEED +${expectedCount - currentCount}`;
    }
  } else {
    statusTag = sweetSpot.toUpperCase();
  }

  const toneStyles: Record<
    FleetTone,
    { pillClass: string; dotClass: string; guideBadgeClass: string }
  > = {
    target: {
      pillClass: 'border-[#4FB26B] bg-[#16221B] text-[#4FB26B]',
      dotClass: 'bg-[#4FB26B]',
      guideBadgeClass: 'border-[#4FB26B] bg-[#16221B] text-[#4FB26B]',
    },
    over: {
      pillClass: 'border-[#F1AA1C] bg-[#241F15] text-[#F1AA1C]',
      dotClass: 'bg-[#F1AA1C]',
      guideBadgeClass: 'border-[#F1AA1C] bg-[#241F15] text-[#F1AA1C]',
    },
    max: {
      pillClass: 'border-[#DC3C32] bg-[#241517] text-[#DC3C32]',
      dotClass: 'bg-[#DC3C32]',
      guideBadgeClass: 'border-[#DC3C32] bg-[#241517] text-[#DC3C32]',
    },
    under: {
      pillClass: 'border-[#1FBAC4] bg-[#152328] text-[#1FBAC4]',
      dotClass: 'bg-[#1FBAC4]',
      guideBadgeClass: 'border-[#1FBAC4] bg-[#152328] text-[#1FBAC4]',
    },
    neutral: {
      pillClass: 'border-[#303440] bg-[#1C1F27] text-[#ECE2D0]',
      dotClass: 'bg-[#9A9589]',
      guideBadgeClass: 'border-[#303440] bg-[#1C1F27] text-[#ECE2D0]',
    },
  };

  return {
    currentCount,
    expectedCount,
    maxCount,
    atMax,
    tone,
    headerText,
    statusTag,
    guideBadgeText,
    ...toneStyles[tone],
  };
}

interface SegmentedMeterProps {
  percent: number;
  fillHex: string;
  heightClass?: string;
}

function SegmentedMeter({
  percent,
  fillHex,
  heightClass = 'h-2.5',
}: SegmentedMeterProps) {
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <div
      className={`relative ${heightClass} w-full overflow-hidden rounded-[2px] border border-[#303440] bg-[#101216]`}
    >
      <div
        className="h-full transition-[width] duration-150"
        style={{
          width: `${clamped}%`,
          backgroundColor: fillHex,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to right, transparent 0%, transparent calc(10% - 2px), #15171D calc(10% - 2px), #15171D 10%)',
        }}
      />
    </div>
  );
}

export function NodeInspector({
  node,
  cloudProvider,
  mission,
  allNodes,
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
  const statusSpec = STATUS_TAGS[node.status];

  const isSource = Boolean(catalog.isSource);
  const needsRepair =
    node.status === 'down' || node.status === 'degraded' || node.health < 85;
  const isRepairing = node.status === 'repairing';

  const configField = guide.configField;
  const variants: readonly NodeVariantOption[] = guide.variants ?? [];
  const hasVariants = Boolean(configField && variants.length > 0);
  const hasTuningSection = hasVariants || node.kind === 'sql_db';

  const [guideOpen, setGuideOpen] = useState<boolean>(() => hasVariants);
  const [variantDrawerOpen, setVariantDrawerOpen] = useState<boolean>(false);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const variantSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const entry = COMPONENT_GUIDES[node.kind];
    const configurable = Boolean(
      entry.configField && entry.variants && entry.variants.length > 0
    );
    setGuideOpen(configurable);
    setVariantDrawerOpen(false);
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTo({ top: 0 });
    }
  }, [node.id, node.kind]);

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
        ? computeFleetBadgeInfo(
            node.kind,
            guide.maxCount,
            guide.sweetSpot,
            allNodes,
            mission
          )
        : null,
    [allNodes, guide.maxCount, guide.sweetSpot, isSource, mission, node.kind]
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
      ? '#DC3C32'
      : node.loadRatio >= 0.72
        ? '#F1AA1C'
        : '#1FBAC4';

  const healthPct = Math.max(0, Math.min(100, Math.round(node.health)));
  const healthFillHex =
    healthPct < 50 ? '#DC3C32' : healthPct < 85 ? '#F1AA1C' : '#4FB26B';

  const queueRatio =
    effectiveMaxQueue > 0
      ? Math.min(1, node.queueDepth / effectiveMaxQueue)
      : 0;
  const queueBarPct = Math.round(queueRatio * 100);
  const queueFillHex =
    queueRatio >= 0.8 ? '#DC3C32' : queueRatio >= 0.5 ? '#F1AA1C' : '#28B8A8';

  const totalCacheLookups = node.cacheHits + node.cacheMisses;
  const cacheHitPct =
    totalCacheLookups > 0
      ? Math.round((node.cacheHits / totalCacheLookups) * 100)
      : null;

  // SQL DB Replication Mode (paired alongside Storage Engine variant dropdown)
  const replicationMode = node.config.replicationMode ?? 'async';

  const handleToggleVariantDrawer = () => {
    setVariantDrawerOpen((prev) => {
      const next = !prev;
      if (next && typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          variantSectionRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
          });
        });
      }
      return next;
    });
  };

  const handleSelectVariant = (variant: NodeVariantOption) => {
    if (!configField) return;
    const patch = buildVariantConfigPatch(configField, variant.value);
    if (patch) {
      onUpdateConfig(node.id, patch);
    }
  };

  return (
    <aside
      aria-label={`Inspecting ${meta.serviceName}`}
      className="pointer-events-auto absolute right-3 top-14 z-30 flex w-[348px] max-w-[calc(100%-1.5rem)] max-h-[calc(100%-9.5rem)] flex-col overflow-hidden rounded-[4px] border border-[#303440] bg-[#15171D] ring-1 ring-[#0B0C10]"
    >
      {/* Crisp 2px painted top accent bar matching node color */}
      <div
        className="h-[2px] w-full shrink-0"
        style={{ backgroundColor: catalog.accentColor }}
      />

      {/* HEADER */}
      <div className="shrink-0 border-b border-[#303440] bg-[#15171D] px-3.5 py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] border border-[#303440] bg-[#101216]"
              style={{ color: catalog.accentColor }}
            >
              <Icon className="h-4.5 w-4.5" />
            </div>

            <div className="min-w-0">
              <h2 className="truncate font-display text-sm font-bold leading-tight tracking-wide text-[#ECE2D0]">
                {meta.serviceName}
              </h2>
              <p className="mt-0.5 truncate text-[11px] text-[#9A9589]">
                {catalog.name}
                {node.label && node.label !== catalog.name ? ` · ${node.label}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Node Inspector"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] border border-[#303440] bg-[#1C1F27] text-[#9A9589] transition-colors hover:border-[#ECE2D0] hover:text-[#ECE2D0] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Sharp Solid Tier Tag + Status Tag + Cost/Latency summary */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {!isSource && (
            <span
              className={`inline-flex items-center rounded-[2px] border px-1.5 py-0.5 font-mono-tech text-[10px] font-bold tracking-wider ${TIER_BADGE_STYLES[node.tier]}`}
            >
              T{node.tier}
            </span>
          )}

          <span
            className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider ${statusSpec.tagClass}`}
          >
            <span
              className={`inline-block h-1.5 w-1.5 rounded-[1px] ${statusSpec.dotClass} ${
                statusSpec.pulse ? 'animate-pulse' : ''
              }`}
            />
            {isRepairing
              ? `REPAIRING ${Math.round(node.repairProgress * 100)}%`
              : statusSpec.label}
          </span>

          {!isSource && (
            <span className="ml-auto font-mono-tech text-[10.5px] text-[#9A9589] tabular-nums">
              <span className="font-bold text-[#F1AA1C]">
                {formatHourlyCost(currentCostPerHour)}/hr
              </span>
              {effectiveLatencyMs > 0 && (
                <span> · {effectiveLatencyMs}ms</span>
              )}
            </span>
          )}
        </div>

        {/* FLEET COUNT & CAP INDICATOR BAR */}
        {fleetInfo && (
          <div
            className={`mt-2 flex items-center justify-between gap-2 rounded-[3px] border px-2 py-1 font-mono-tech text-[10px] font-bold tracking-wide tabular-nums ${fleetInfo.pillClass}`}
          >
            <span className="flex items-center gap-1.5 truncate">
              <span
                className={`inline-block h-1.5 w-1.5 shrink-0 rounded-[1px] ${fleetInfo.dotClass}`}
              />
              <span className="truncate">{fleetInfo.headerText}</span>
            </span>
            <span className="shrink-0 rounded-[2px] bg-[#101216] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider">
              {fleetInfo.statusTag}
            </span>
          </div>
        )}
      </div>

      {/* SCROLLABLE BODY */}
      <div
        ref={scrollBodyRef}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto scroll-smooth px-3.5 py-3"
      >
        {/* INLINE "WHAT IS A [COMPONENT]?" COLLAPSIBLE GUIDE CARD */}
        <section
          aria-label={`What is ${GUIDE_QUESTION_PHRASE[node.kind]}?`}
          className="overflow-hidden rounded-[3px] border border-[#303440] bg-[#1C1F27]"
        >
          <button
            type="button"
            aria-expanded={guideOpen}
            onClick={() => setGuideOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left transition-colors hover:bg-[#222630] cursor-pointer"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#F1AA1C]">
                <HelpCircle className="h-3 w-3 shrink-0 text-[#1FBAC4]" />
                <span>WHAT IS THIS? · READ GUIDE</span>
              </div>
              <div className="mt-0.5 truncate font-display text-[13px] font-bold tracking-wide text-[#ECE2D0]">
                What is {GUIDE_QUESTION_PHRASE[node.kind]}?
              </div>
            </div>

            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border border-[#303440] bg-[#101216] text-[#9A9589]">
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  guideOpen ? 'rotate-180 text-[#F1AA1C]' : ''
                }`}
              />
            </span>
          </button>

          {guideOpen && (
            <div className="space-y-2.5 border-t border-[#303440] bg-[#15171D] px-2.5 py-2.5">
              {/* Crisp plain-English definition */}
              <div>
                <div className="font-mono-tech text-[9.5px] font-bold uppercase tracking-wider text-[#9A9589]">
                  {guide.headline}
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-[#ECE2D0]">
                  {guide.whatIsIt}
                </p>
              </div>

              {/* When to Use */}
              <div className="rounded-[2px] border border-[#262A35] bg-[#101216] px-2.5 py-2">
                <div className="font-mono-tech text-[9px] font-bold uppercase tracking-[0.13em] text-[#1FBAC4]">
                  When to Use
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#D8CFC0]">
                  {guide.whenToUse}
                </p>
              </div>

              {/* Fleet Sizing Rule + Live Fleet Badge */}
              <div className="rounded-[2px] border border-[#262A35] bg-[#101216] px-2.5 py-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-mono-tech text-[9px] font-bold uppercase tracking-[0.13em] text-[#F1AA1C]">
                    Fleet Sizing Rule
                  </span>
                  {fleetInfo ? (
                    <span
                      className={`rounded-[2px] border px-1.5 py-0.5 font-mono-tech text-[9px] font-bold tabular-nums ${fleetInfo.guideBadgeClass}`}
                    >
                      {fleetInfo.guideBadgeText}
                    </span>
                  ) : (
                    <span className="rounded-[2px] border border-[#303440] bg-[#1C1F27] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#ECE2D0] tabular-nums">
                      {guide.sweetSpot} · max {guide.maxCount}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#D8CFC0]">
                  {guide.scalingRule}
                </p>

                {fleetInfo?.atMax && (
                  <div className="mt-2 rounded-[2px] border border-[#DC3C32] border-l-[3px] bg-[#241517] px-2 py-1.5">
                    <div className="flex items-center gap-1.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-wider text-[#DC3C32]">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      <span>{guide.capTitle}</span>
                    </div>
                    <p className="mt-1 text-[10.5px] leading-snug text-[#ECE2D0]">
                      {guide.capReason}
                    </p>
                    <p className="mt-1 font-mono-tech text-[9.5px] leading-snug text-[#F1AA1C]">
                      Try instead: {guide.recommendedAlternative}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* INTERACTIVE VARIANT / ARCHITECTURE MODE DROPDOWN & DDIA TUNING */}
        {hasTuningSection && (
          <section
            ref={variantSectionRef}
            aria-label="Architecture Mode and DDIA Tuning"
            className="space-y-2.5 rounded-[3px] border border-[#303440] bg-[#1C1F27] p-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sliders className="h-3.5 w-3.5 shrink-0 text-[#F1AA1C]" />
                <h3 className="truncate font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] text-[#ECE2D0]">
                  Architecture Mode
                </h3>
              </div>
              {guide.variantGroupLabel && (
                <span className="truncate font-mono-tech text-[9px] font-semibold uppercase tracking-wider text-[#9A9589]">
                  {guide.variantGroupLabel}
                </span>
              )}
            </div>

            {/* Tactile ARC Raiders Hardware Variant Dropdown */}
            {hasVariants && activeVariant && (
              <div>
                <button
                  type="button"
                  aria-expanded={variantDrawerOpen}
                  onClick={handleToggleVariantDrawer}
                  className={`flex w-full items-center justify-between gap-2 rounded-[3px] border px-2.5 py-2 text-left transition-colors active:translate-y-[1px] cursor-pointer ${
                    variantDrawerOpen
                      ? 'border-[#F1AA1C] bg-[#222630]'
                      : 'border-[#3E4352] bg-[#101216] hover:border-[#F1AA1C] hover:bg-[#191C24]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-[2px] bg-[#F1AA1C] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider text-[#111216]">
                        {activeVariant.shortTag}
                      </span>
                      <span
                        className={`font-mono-tech text-[9.5px] font-bold uppercase tracking-wider ${
                          variantDrawerOpen
                            ? 'text-[#1FBAC4]'
                            : 'text-[#F1AA1C]'
                        }`}
                      >
                        {variantDrawerOpen
                          ? 'Hide comparison'
                          : `Compare all ${variants.length} options`}
                      </span>
                    </div>

                    <div className="mt-1 truncate font-display text-[13.5px] font-bold leading-snug tracking-wide text-[#ECE2D0]">
                      {activeVariant.label}
                    </div>

                    <div className="mt-0.5 truncate font-mono-tech text-[9.5px] text-[#9A9589]">
                      {activeVariant.simEffect}
                    </div>
                  </div>

                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border bg-[#1C1F27] transition-colors ${
                      variantDrawerOpen
                        ? 'border-[#F1AA1C] text-[#F1AA1C]'
                        : 'border-[#303440] text-[#ECE2D0]'
                    }`}
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-150 ${
                        variantDrawerOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {/* SOLID MATTE INLINE COMPARISON DRAWER */}
                {variantDrawerOpen && (
                  <div
                    role="group"
                    aria-label={`Compare ${guide.variantGroupLabel ?? 'architecture options'}`}
                    className="mt-2 space-y-2 rounded-[3px] border border-[#3E4352] bg-[#101216] p-2"
                  >
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <span className="font-mono-tech text-[9px] font-bold uppercase tracking-[0.14em] text-[#9A9589]">
                        Compare all {variants.length} options
                      </span>
                      <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-wider text-[#1FBAC4]">
                        Click to switch live
                      </span>
                    </div>

                    <div className="space-y-2">
                      {variants.map((variant) => {
                        const isSelected =
                          variant.value === activeVariant.value;

                        return (
                          <button
                            key={variant.value}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => handleSelectVariant(variant)}
                            className={`group block w-full rounded-[3px] border border-l-[3px] p-2.5 text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-[#F1AA1C] border-l-[#F1AA1C] bg-[#1D1B17]'
                                : 'border-[#303440] border-l-[#3E4352] bg-[#15171D] hover:border-[#ECE2D0]/60 hover:border-l-[#F1AA1C] hover:bg-[#1C1F27]'
                            }`}
                          >
                            {/* Variant Title + Short Tag + SELECTED Pill */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-display text-[13px] font-bold leading-snug tracking-wide text-[#ECE2D0]">
                                  {variant.label}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  <span className="rounded-[2px] border border-[#3E4352] bg-[#101216] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider text-[#1FBAC4]">
                                    {variant.shortTag}
                                  </span>
                                </div>
                              </div>

                              {isSelected ? (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] bg-[#F1AA1C] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider text-[#111216]">
                                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                                  SELECTED
                                </span>
                              ) : (
                                <span className="shrink-0 rounded-[2px] border border-[#303440] bg-[#1C1F27] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider text-[#9A9589] transition-colors group-hover:border-[#F1AA1C] group-hover:text-[#F1AA1C]">
                                  SELECT
                                </span>
                              )}
                            </div>

                            {/* Plain-English Summary */}
                            <p className="mt-2 text-[11px] leading-relaxed text-[#D8CFC0]">
                              {variant.summary}
                            </p>

                            {/* Crisp Green + Pros & Orange - Cons Bullets */}
                            <div className="mt-2 space-y-1.5 rounded-[2px] border border-[#262A35] bg-[#101216] px-2 py-1.5">
                              {variant.pros.length > 0 && (
                                <ul className="space-y-1">
                                  {variant.pros.map((pro, idx) => (
                                    <li
                                      key={idx}
                                      className="flex items-start gap-1.5 text-[10.5px] leading-snug text-[#ECE2D0]"
                                    >
                                      <span className="shrink-0 font-mono-tech font-bold text-[#4FB26B]">
                                        +
                                      </span>
                                      <span>{pro}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}

                              {variant.cons.length > 0 && (
                                <ul
                                  className={`space-y-1 ${
                                    variant.pros.length > 0
                                      ? 'border-t border-[#222630] pt-1.5'
                                      : ''
                                  }`}
                                >
                                  {variant.cons.map((con, idx) => (
                                    <li
                                      key={idx}
                                      className="flex items-start gap-1.5 text-[10.5px] leading-snug text-[#C8C0B4]"
                                    >
                                      <span className="shrink-0 font-mono-tech font-bold text-[#E86A24]">
                                        -
                                      </span>
                                      <span>{con}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>

                            {/* Best for & Sim Effect Monospace Badge */}
                            <div className="mt-2 space-y-1.5">
                              <div className="text-[10.5px] leading-snug text-[#9A9589]">
                                <span className="font-mono-tech text-[9.5px] font-bold uppercase tracking-wider text-[#ECE2D0]">
                                  Best for:{' '}
                                </span>
                                <span>{variant.bestFor}</span>
                              </div>

                              <div className="rounded-[2px] border border-[#303440] bg-[#101216] px-2 py-1 font-mono-tech text-[9.5px] leading-snug">
                                <span className="font-bold uppercase tracking-wider text-[#F1AA1C]">
                                  Sim Effect:{' '}
                                </span>
                                <span className="text-[#1FBAC4]">
                                  {variant.simEffect}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Replication Mode (Async vs Sync) for Primary SQL DB cleanly alongside Storage Engine */}
            {node.kind === 'sql_db' && (
              <div className="space-y-1.5 border-t border-[#303440] pt-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#ECE2D0]">
                    Replication Mode
                  </span>
                  <span className="font-mono-tech text-[9.5px] font-bold uppercase text-[#F1AA1C]">
                    {replicationMode === 'sync'
                      ? 'CP · RPO = 0'
                      : 'AP · Low Latency'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 rounded-[3px] border border-[#303440] bg-[#101216] p-1">
                  <button
                    type="button"
                    aria-pressed={replicationMode === 'async'}
                    onClick={() =>
                      onUpdateConfig(node.id, { replicationMode: 'async' })
                    }
                    className={`rounded-[2px] px-2 py-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wide transition-colors cursor-pointer ${
                      replicationMode === 'async'
                        ? 'bg-[#ECE2D0] text-[#111216]'
                        : 'bg-transparent text-[#9A9589] hover:bg-[#1C1F27] hover:text-[#ECE2D0]'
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
                    className={`rounded-[2px] px-2 py-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wide transition-colors cursor-pointer ${
                      replicationMode === 'sync'
                        ? 'bg-[#F1AA1C] text-[#111216]'
                        : 'bg-transparent text-[#9A9589] hover:bg-[#1C1F27] hover:text-[#ECE2D0]'
                    }`}
                  >
                    Sync
                  </button>
                </div>
                <p className="text-[10.5px] leading-snug text-[#9A9589]">
                  {replicationMode === 'async'
                    ? 'Low write latency; leader crashes can lose unshipped WAL transactions.'
                    : 'Follower acks every commit for zero-loss ACID payments at higher write latency.'}
                </p>
              </div>
            )}
          </section>
        )}

        {/* LIVE ANALOG SEGMENTED METERS */}
        <section aria-label="Live Node Telemetry" className="space-y-2.5">
          {/* Load Meter */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-mono-tech text-[10.5px] font-bold uppercase tracking-wider text-[#ECE2D0]">
                <Gauge className="h-3.5 w-3.5 text-[#1FBAC4]" />
                Load
                {isOverloaded && (
                  <span className="rounded-[2px] bg-[#DC3C32] px-1 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider text-[#ECE2D0]">
                    OVERLOAD
                  </span>
                )}
              </span>
              <span className="font-mono-tech text-[11px] font-bold text-[#ECE2D0] tabular-nums">
                {loadPctRaw}%
                {!isSource && (
                  <span className="font-normal text-[#9A9589]">
                    {' '}
                    /{' '}
                    {isCapacityImpaired
                      ? `${liveCapacityQps} of ${currentCapacityQps} QPS`
                      : `${currentCapacityQps} QPS`}
                  </span>
                )}
              </span>
            </div>
            <SegmentedMeter percent={loadBarPct} fillHex={loadFillHex} />
          </div>

          {/* Health Meter */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-mono-tech text-[10.5px] font-bold uppercase tracking-wider text-[#ECE2D0]">
                <HeartPulse className="h-3.5 w-3.5 text-[#4FB26B]" />
                Health
              </span>
              <span className="font-mono-tech text-[11px] font-bold text-[#ECE2D0] tabular-nums">
                {healthPct}%
              </span>
            </div>
            <SegmentedMeter percent={healthPct} fillHex={healthFillHex} />

            {isRepairing && (
              <div className="pt-1">
                <div className="flex items-center justify-between font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider text-[#1FBAC4]">
                  <span>Auto/Manual Repair Progress</span>
                  <span className="tabular-nums">
                    {Math.round(node.repairProgress * 100)}%
                  </span>
                </div>
                <div className="mt-1">
                  <SegmentedMeter
                    percent={Math.round(node.repairProgress * 100)}
                    fillHex="#1FBAC4"
                    heightClass="h-1.5"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Queue Depth Meter */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-mono-tech text-[10.5px] font-bold uppercase tracking-wider text-[#ECE2D0]">
                <Layers className="h-3.5 w-3.5 text-[#28B8A8]" />
                Queue Depth
              </span>
              <span className="font-mono-tech text-[11px] font-bold text-[#ECE2D0] tabular-nums">
                {Math.round(node.queueDepth)}
                <span className="font-normal text-[#9A9589]">
                  {' '}
                  / {effectiveMaxQueue}
                </span>
              </span>
            </div>
            <SegmentedMeter
              percent={queueBarPct}
              fillHex={queueFillHex}
              heightClass="h-2"
            />
          </div>

          {/* TELEMETRY COUNTERS */}
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            <div className="rounded-[3px] border border-[#303440] bg-[#1C1F27] px-2.5 py-1.5">
              <div className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.12em] text-[#9A9589]">
                Processed
              </div>
              <div className="mt-0.5 font-mono-tech text-xs font-bold text-[#4FB26B] tabular-nums">
                {formatCompactCount(node.processedCount)}
              </div>
            </div>

            <div className="rounded-[3px] border border-[#303440] bg-[#1C1F27] px-2.5 py-1.5">
              <div className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.12em] text-[#9A9589]">
                Dropped
              </div>
              <div
                className={`mt-0.5 font-mono-tech text-xs font-bold tabular-nums ${
                  node.droppedCount > 0 ? 'text-[#DC3C32]' : 'text-[#ECE2D0]'
                }`}
              >
                {formatCompactCount(node.droppedCount)}
              </div>
            </div>

            <div className="rounded-[3px] border border-[#303440] bg-[#1C1F27] px-2.5 py-1.5">
              <div className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.12em] text-[#9A9589]">
                Blocked
              </div>
              <div
                className={`mt-0.5 font-mono-tech text-xs font-bold tabular-nums ${
                  node.blockedCount > 0 ? 'text-[#F1AA1C]' : 'text-[#ECE2D0]'
                }`}
              >
                {formatCompactCount(node.blockedCount)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-[3px] border border-[#303440] bg-[#1C1F27] px-2.5 py-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.12em] text-[#9A9589]">
                  Cache Hit %
                </span>
                {totalCacheLookups > 0 && (
                  <span className="font-mono-tech text-[9px] text-[#9A9589] tabular-nums">
                    {formatCompactCount(node.cacheHits)}/
                    {formatCompactCount(totalCacheLookups)}
                  </span>
                )}
              </div>
              <div
                className={`mt-0.5 font-mono-tech text-xs font-bold tabular-nums ${
                  cacheHitPct !== null ? 'text-[#1FBAC4]' : 'text-[#9A9589]'
                }`}
              >
                {cacheHitPct !== null ? `${cacheHitPct}%` : '—'}
              </div>
            </div>

            <div className="rounded-[3px] border border-[#303440] bg-[#1C1F27] px-2.5 py-1.5">
              <div className="font-mono-tech text-[9px] font-semibold uppercase tracking-[0.12em] text-[#9A9589]">
                Chunks Split
              </div>
              <div
                className={`mt-0.5 font-mono-tech text-xs font-bold tabular-nums ${
                  node.chunksCreated > 0 ? 'text-[#E86A24]' : 'text-[#ECE2D0]'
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
          className="relative overflow-hidden rounded-[3px] border border-[#303440] bg-[#1C1F27] p-2.5"
        >
          <div
            className="absolute inset-y-0 left-0 w-[3px]"
            style={{ backgroundColor: providerProfile.badgeColor }}
          />
          <div className="pl-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.13em] text-[#F1AA1C]">
                <Sparkles className="h-3 w-3" />
                Staff Cloud Note
              </span>
              <span
                className="rounded-[2px] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: providerProfile.badgeColor,
                  color: '#111216',
                }}
              >
                {providerProfile.name}
              </span>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#ECE2D0]">
              {meta.staffNote}
            </p>
            <div className="mt-2 flex items-center gap-1.5 border-t border-[#303440] pt-1.5 text-[10px] text-[#9A9589]">
              <BookOpen className="h-3 w-3 shrink-0 text-[#1FBAC4]" />
              <span className="truncate font-mono-tech">
                {catalog.ddiaConcept}
              </span>
            </div>
          </div>
        </section>

        {/* HARDWARE ACTION BUTTONS */}
        <section aria-label="Node Actions" className="space-y-2 pt-0.5">
          {/* Prominent Solid Repair Now CTA (also supports +30% manual boost while repairing) */}
          {(needsRepair || isRepairing) && (
            <button
              type="button"
              onClick={() => onRepairNode(node.id)}
              className={`flex w-full items-center justify-center gap-2 rounded-[3px] border px-3 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-[#111216] transition-colors active:translate-y-[1px] cursor-pointer ${
                isRepairing
                  ? 'border-[#F1AA1C] bg-[#F1AA1C] hover:bg-[#F5BA3D]'
                  : 'border-[#4FB26B] bg-[#4FB26B] hover:bg-[#5EC47B]'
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
              className={`flex w-full items-center justify-between gap-2 rounded-[3px] border px-3 py-2 text-left transition-colors ${
                nextTier !== null
                  ? 'border-[#303440] bg-[#1C1F27] text-[#ECE2D0] hover:border-[#F1AA1C] hover:bg-[#222630] active:translate-y-[1px] cursor-pointer'
                  : 'cursor-not-allowed border-[#262A35] bg-[#101216] text-[#6E6B64]'
              }`}
            >
              <div className="flex items-center gap-2">
                <ArrowUpCircle
                  className={`h-4 w-4 shrink-0 ${
                    nextTier !== null ? 'text-[#F1AA1C]' : 'text-[#6E6B64]'
                  }`}
                />
                <span className="font-display text-xs font-bold uppercase tracking-wide">
                  {nextTier !== null
                    ? `Upgrade to T${nextTier}`
                    : 'Max Tier (T3)'}
                </span>
              </div>

              {nextTier !== null ? (
                <span className="font-mono-tech text-[10.5px] font-bold tabular-nums">
                  <span className="text-[#4FB26B]">+{capacityDelta} QPS</span>
                  <span className="text-[#6E6B64]"> · </span>
                  <span className="text-[#F1AA1C]">
                    +{formatHourlyCost(costDelta)}/hr
                  </span>
                </span>
              ) : (
                <span className="font-mono-tech text-[10px] text-[#6E6B64] tabular-nums">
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
              title="Wire outgoing conduit from this node"
              className="group flex items-center justify-center gap-1.5 rounded-[3px] border border-[#1FBAC4] bg-[#1C1F27] px-2.5 py-2 font-display text-xs font-bold uppercase tracking-wide text-[#ECE2D0] transition-colors hover:bg-[#1FBAC4] hover:text-[#111216] active:translate-y-[1px] cursor-pointer"
            >
              <Cable className="h-3.5 w-3.5 text-[#1FBAC4] transition-colors group-hover:text-[#111216]" />
              Wire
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
              className={`flex items-center justify-center gap-1.5 rounded-[3px] border px-2.5 py-2 font-display text-xs font-bold uppercase tracking-wide transition-colors ${
                node.locked
                  ? 'cursor-not-allowed border-[#262A35] bg-[#101216] text-[#6E6B64]'
                  : 'border-[#DC3C32] bg-[#1E1718] text-[#DC3C32] hover:bg-[#DC3C32] hover:text-[#ECE2D0] active:translate-y-[1px] cursor-pointer'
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
        </section>
      </div>
    </aside>
  );
}

export default NodeInspector;
