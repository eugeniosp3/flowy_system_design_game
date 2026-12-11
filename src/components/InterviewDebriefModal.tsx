import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  Award,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Copy,
  Database,
  DollarSign,
  Gauge,
  GitBranch,
  Layers,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { CLOUD_PROVIDER_LIST, getNodeDisplayMeta } from '../data/cloudProviders';
import { NODE_CATALOG } from '../data/nodeCatalog';
import type {
  CityNode,
  CloudProviderId,
  CloudProviderProfile,
  ConsistencyPosture,
  MissionDefinition,
  NodeCategory,
  NodeKind,
  SimulationState,
  TelemetrySnapshot,
  TrafficMix,
} from '../types/game';

export interface InterviewDebriefModalProps {
  mission: MissionDefinition;
  state: SimulationState;
  onClose: () => void;
  onChangeCloud: (cloud: CloudProviderId) => void;
}

type Grade = TelemetrySnapshot['overallGrade'];

interface GradeBadgeStyle {
  bg: string;
  border: string;
  text: string;
  glow: string;
  verdict: string;
}

const GRADE_STYLES: Readonly<Record<Grade, GradeBadgeStyle>> = {
  S: {
    bg: 'bg-cyan-500/18',
    border: 'border-cyan-400/55',
    text: 'text-cyan-200',
    glow: 'shadow-[0_0_24px_rgba(34,211,238,0.3)]',
    verdict: 'Staff+ Bar Exceeded',
  },
  A: {
    bg: 'bg-emerald-500/18',
    border: 'border-emerald-400/50',
    text: 'text-emerald-200',
    glow: 'shadow-[0_0_22px_rgba(52,211,153,0.28)]',
    verdict: 'Strong Hire (Senior/Staff)',
  },
  B: {
    bg: 'bg-sky-500/18',
    border: 'border-sky-400/45',
    text: 'text-sky-200',
    glow: 'shadow-[0_0_20px_rgba(56,189,248,0.24)]',
    verdict: 'Solid Production Design',
  },
  C: {
    bg: 'bg-amber-500/18',
    border: 'border-amber-400/45',
    text: 'text-amber-200',
    glow: 'shadow-[0_0_18px_rgba(251,191,36,0.22)]',
    verdict: 'Leaning — Tighten Bottlenecks',
  },
  D: {
    bg: 'bg-orange-500/18',
    border: 'border-orange-400/50',
    text: 'text-orange-200',
    glow: 'shadow-[0_0_18px_rgba(251,146,60,0.22)]',
    verdict: 'Under-Provisioned / Fragile',
  },
  F: {
    bg: 'bg-rose-500/18',
    border: 'border-rose-500/55',
    text: 'text-rose-200',
    glow: 'shadow-[0_0_22px_rgba(244,63,94,0.28)]',
    verdict: 'SLA Breach — Redesign Needed',
  },
};

const COMPARISON_CLOUD_IDS: readonly CloudProviderId[] = [
  'aws',
  'gcp',
  'azure',
  'vercel-supabase',
];

const CATEGORY_ORDER: Readonly<Record<NodeCategory, number>> = {
  source: 0,
  edge: 1,
  compute: 2,
  async: 3,
  data: 4,
  reliability: 5,
};

const SECONDS_PER_DAY = 86_400;
const SECONDS_PER_YEAR = 365.25 * SECONDS_PER_DAY; // 31,557,600s
const HOURS_PER_MONTH = 730;

interface PostureDetails {
  pacelcTag: string;
  capSummary: string;
  badgeClass: string;
  interviewCue: string;
}

const POSTURE_MAP: Readonly<Record<ConsistencyPosture, PostureDetails>> = {
  'CP (Strong ACID)': {
    pacelcTag: 'PC / EC',
    capSummary: 'Partition -> Consistency · Else -> Consistency',
    badgeClass: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
    interviewCue:
      'Strong transactional integrity via primary relational ACID commits. Ideal for ledgers and payments; watch write-primary saturation under global read skew.',
  },
  'AP (Eventual)': {
    pacelcTag: 'PA / EL',
    capSummary: 'Partition -> Availability · Else -> Low Latency',
    badgeClass: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
    interviewCue:
      'High availability and low tail latency via caches, replicas, or async queues. Explicitly defend read-your-writes guarantees and replication lag bounds.',
  },
  'Hybrid (ACID + Edge)': {
    pacelcTag: 'PC/EC (Core) · PA/EL (Edge)',
    capSummary: 'Scoped ACID for writes + Eventual low-latency reads',
    badgeClass: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200',
    interviewCue:
      'Staff-level dual-path posture: strict ACID durability on critical mutations while CDN, caches, and replicas absorb read amplification at sub-10ms latency.',
  },
  Degraded: {
    pacelcTag: 'SLA BREACH / P-DEGRADED',
    capSummary: 'Active faults or saturation undermining C & A guarantees',
    badgeClass: 'border-rose-500/55 bg-rose-500/15 text-rose-200',
    interviewCue:
      'Topology is dropping packets or running unmitigated faults. Prioritize backpressure (WAF/queues), horizontal redundancy, and self-healing observability.',
  },
};

const SPOF_REMEDIATION: Readonly<Record<NodeKind, string>> = {
  internet: 'External ingress source — isolate behind multi-node edge tier.',
  celebrity_source: 'Viral ingress source — shield with CDN + Cache + Fan-Out.',
  dns: 'Pair Anycast DNS with low TTL health checks and redundant edge targets.',
  cdn: 'Add a second Edge CDN PoP or fallback origin route for static resilience.',
  gateway: 'Deploy a redundant API Gateway & WAF pair behind DNS to eliminate ingress SPOF.',
  load_balancer: 'Run active-active L4/L7 Load Balancers across zones behind Anycast DNS.',
  app_server: 'Scale horizontally to 2+ stateless App Servers behind a Load Balancer.',
  ws_gateway: 'Add a second WebSocket Gateway backed by a shared pub/sub Message Queue.',
  chunker: 'Deploy parallel Upload Chunkers so multipart ingestion survives node loss.',
  transcoder: 'Add a second Media Transcoder worker pool consuming from a Message Queue.',
  fanout_worker: 'Run multiple Fan-Out Workers behind a Message Queue for viral surge resilience.',
  queue: 'Deploy redundant broker partitions or a secondary Message Queue path.',
  cache: 'Add a second In-Memory Cache node (or Read Replica fallback) to prevent cold-cache stampede.',
  sql_db: 'Attach an Async Read Replica or failover standby and offload reads to Cache.',
  read_replica: 'Add a second Read Replica so read traffic survives single-replica failure.',
  sharded_db: 'Deploy a second sharded cluster node to survive partition leader loss.',
  object_storage: 'Pair Object Storage with Edge CDN caching and durable async upload queues.',
  monitor: 'Control-plane observability node — ensure compute/data paths are independently redundant.',
};

interface GroupedBuildingRow {
  kind: NodeKind;
  name: string;
  category: NodeCategory;
  accentColor: string;
  count: number;
  tiers: ReadonlyArray<1 | 2 | 3>;
  tierCostFactorSum: number;
  ddiaConcept: string;
}

interface CloudComparisonSummary {
  profile: CloudProviderProfile;
  totalPerHour: number;
  monthlyCost: number;
  avgLatencyDeltaMs: number;
  paasBoundaryKinds: NodeKind[];
  withinBudget: boolean;
  deltaPctVsCurrent: number;
}

interface ResolvedSpofItem {
  key: string;
  node: CityNode | null;
  displayName: string;
  genericName: string;
  remediation: string;
}

interface HeadroomAssessment {
  peak3xQps: number;
  maxLoadRatio: number;
  projected3xLoadRatio: number;
  bottleneckNode: CityNode | null;
  bottleneckLabel: string;
  status: 'ready' | 'marginal' | 'overload' | 'idle';
  badgeLabel: string;
  badgeClass: string;
  barClass: string;
  verdictText: string;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function getNodeCostFactor(node: CityNode): number {
  const tierMult = node.tier === 2 ? 1.6 : node.tier === 3 ? 2.3 : 1.0;
  let shardMult = 1.0;
  if (
    node.kind === 'sharded_db' &&
    node.config.shardCount !== undefined &&
    node.config.shardCount > 4
  ) {
    shardMult = 1 + Math.min(0.6, (node.config.shardCount - 4) * 0.04);
  }
  return tierMult * shardMult;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function getRowCloudHourlyCost(
  row: GroupedBuildingRow,
  cloud: CloudProviderProfile,
): number {
  const baseCost = NODE_CATALOG[row.kind].costPerHour;
  if (baseCost <= 0) return 0;
  const service = cloud.services[row.kind];
  const cloudMult = service ? service.costMultiplier : 1.0;
  return round2(baseCost * cloudMult * row.tierCostFactorSum);
}

function formatCompactCount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return Math.round(value).toLocaleString('en-US');
}

function formatDataVolumeGB(gb: number): string {
  if (!Number.isFinite(gb) || gb <= 0) return '0 GB';
  if (gb >= 1_000_000) return `${(gb / 1_000_000).toFixed(2)} PB`;
  if (gb >= 1_000) return `${(gb / 1_000).toFixed(2)} TB`;
  if (gb >= 10) return `${gb.toFixed(1)} GB`;
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return `${Math.round(gb * 1_000)} MB`;
}

function formatDurationSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '< 1 sec';
  if (seconds < 1) return '< 1 sec';
  if (seconds < 60) return `${seconds.toFixed(1)} sec`;
  if (seconds < 3_600) return `${(seconds / 60).toFixed(1)} min`;
  if (seconds < 86_400) return `${(seconds / 3_600).toFixed(1)} hrs`;
  return `${(seconds / 86_400).toFixed(1)} days`;
}

function formatAvailabilityPct(pct: number): string {
  const safe = clamp(pct, 0, 100);
  if (safe >= 99.995) return `${safe.toFixed(4)}%`;
  if (safe >= 99.9) return `${safe.toFixed(3)}%`;
  return `${safe.toFixed(2)}%`;
}

function deriveNinesLabel(availabilityPct: number, provided: string): string {
  if (provided && provided.trim().length > 0) return provided;
  if (availabilityPct >= 99.999) return '5 Nines (99.999%)';
  if (availabilityPct >= 99.99) return '4 Nines (99.99%)';
  if (availabilityPct >= 99.9) return '3 Nines (99.9%)';
  if (availabilityPct >= 99) return '2 Nines (99%)';
  return '< 2 Nines';
}

function formatMoney(amount: number): string {
  if (!Number.isFinite(amount)) return '$0';
  if (amount >= 10_000) {
    return `$${Math.round(amount).toLocaleString('en-US')}`;
  }
  if (amount >= 100) {
    return `$${amount.toFixed(0)}`;
  }
  return `$${amount.toFixed(1)}`;
}

function formatUnitCostPerMillion(cost: number | null): string {
  if (cost === null || !Number.isFinite(cost)) return '—';
  if (cost >= 100) return `$${cost.toFixed(0)}`;
  if (cost >= 10) return `$${cost.toFixed(1)}`;
  return `$${cost.toFixed(2)}`;
}

function scoreTone(score: number): {
  text: string;
  bar: string;
  badge: string;
  label: string;
} {
  if (score >= 88) {
    return {
      text: 'text-emerald-300',
      bar: 'from-emerald-400 via-teal-400 to-cyan-300',
      badge: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
      label: 'STAFF',
    };
  }
  if (score >= 74) {
    return {
      text: 'text-cyan-300',
      bar: 'from-cyan-400 to-sky-400',
      badge: 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200',
      label: 'SOLID',
    };
  }
  if (score >= 55) {
    return {
      text: 'text-amber-300',
      bar: 'from-amber-400 to-orange-400',
      badge: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
      label: 'WATCH',
    };
  }
  return {
    text: 'text-rose-300',
    bar: 'from-rose-500 to-orange-400',
    badge: 'border-rose-500/45 bg-rose-500/15 text-rose-200',
    label: 'RISK',
  };
}

function estimateIngressShare(mix: TrafficMix): number {
  const ingressWeight =
    mix.write * 10 +
    mix.payment * 6 +
    mix.freight_truck * 4096 +
    mix.read * 1.5 +
    mix.realtime * 3 +
    mix.celebrity * 1.5 +
    mix.attack * 2;
  const egressWeight =
    mix.read * 36 +
    mix.static * 96 +
    mix.celebrity * 54 +
    mix.realtime * 9 +
    mix.write * 2.5 +
    mix.payment * 2 +
    mix.freight_truck * 64;
  const total = ingressWeight + egressWeight;
  if (total <= 0) return 0.25;
  return clamp(ingressWeight / total, 0.06, 0.94);
}

function formatTierSummary(tiers: ReadonlyArray<1 | 2 | 3>): string {
  const counts: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
  for (const t of tiers) {
    counts[t] += 1;
  }
  const parts: string[] = [];
  if (counts[1] > 0) parts.push(counts[1] === tiers.length ? 'T1' : `${counts[1]}×T1`);
  if (counts[2] > 0) parts.push(counts[2] === tiers.length ? 'T2' : `${counts[2]}×T2`);
  if (counts[3] > 0) parts.push(counts[3] === tiers.length ? 'T3' : `${counts[3]}×T3`);
  return parts.join(' · ');
}

function isPaaSBoundaryService(serviceName: string): boolean {
  return serviceName.includes('[PaaS Boundary]') || serviceName.includes('[Marketplace]');
}

function statusPillClasses(status: CityNode['status']): string {
  switch (status) {
    case 'healthy':
      return 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300';
    case 'stressed':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
    case 'degraded':
      return 'border-orange-500/45 bg-orange-500/15 text-orange-200';
    case 'down':
      return 'border-rose-500/55 bg-rose-500/20 text-rose-200';
    case 'repairing':
      return 'border-cyan-500/45 bg-cyan-500/15 text-cyan-200';
  }
}

export function InterviewDebriefModal({
  mission,
  state,
  onClose,
  onChangeCloud,
}: InterviewDebriefModalProps) {
  const [copied, setCopied] = useState<boolean>(false);
  const [expandedKind, setExpandedKind] = useState<NodeKind | null>(null);
  const [openProbeIdx, setOpenProbeIdx] = useState<number | null>(0);
  const copyTimerRef = useRef<number | null>(null);

  const { telemetry } = state;
  const activeMix: TrafficMix =
    mission.act === 'sandbox' ? state.sandboxTraffic : mission.traffic;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, [onClose]);

  const activeCloudProfile = useMemo<CloudProviderProfile>(() => {
    return (
      CLOUD_PROVIDER_LIST.find((p) => p.id === state.cloudProvider) ??
      CLOUD_PROVIDER_LIST[0]
    );
  }, [state.cloudProvider]);

  const comparisonClouds = useMemo<CloudProviderProfile[]>(() => {
    const byId = new Map<CloudProviderId, CloudProviderProfile>();
    for (const profile of CLOUD_PROVIDER_LIST) {
      byId.set(profile.id, profile);
    }
    const ordered: CloudProviderProfile[] = [];
    for (const id of COMPARISON_CLOUD_IDS) {
      const found = byId.get(id);
      if (found) ordered.push(found);
    }
    return ordered;
  }, []);

  const deployableNodes = useMemo<CityNode[]>(() => {
    return state.nodes.filter((node) => !NODE_CATALOG[node.kind].isSource);
  }, [state.nodes]);

  const groupedBuildings = useMemo<GroupedBuildingRow[]>(() => {
    const map = new Map<NodeKind, GroupedBuildingRow>();
    for (const node of deployableNodes) {
      const entry = NODE_CATALOG[node.kind];
      const existing = map.get(node.kind);
      const tierFactor = getNodeCostFactor(node);
      if (existing) {
        map.set(node.kind, {
          ...existing,
          count: existing.count + 1,
          tiers: [...existing.tiers, node.tier],
          tierCostFactorSum: existing.tierCostFactorSum + tierFactor,
        });
      } else {
        map.set(node.kind, {
          kind: node.kind,
          name: entry.name,
          category: entry.category,
          accentColor: entry.accentColor,
          count: 1,
          tiers: [node.tier],
          tierCostFactorSum: tierFactor,
          ddiaConcept: entry.ddiaConcept,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const catDiff = CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category];
      if (catDiff !== 0) return catDiff;
      return a.name.localeCompare(b.name);
    });
  }, [deployableNodes]);

  const currentCloudComputedCost = useMemo<number>(() => {
    let sum = 0;
    for (const row of groupedBuildings) {
      sum += getRowCloudHourlyCost(row, activeCloudProfile);
    }
    return round2(sum);
  }, [groupedBuildings, activeCloudProfile]);

  const cloudSummaries = useMemo<CloudComparisonSummary[]>(() => {
    const baseline =
      currentCloudComputedCost > 0
        ? currentCloudComputedCost
        : telemetry.costPerHour;

    return comparisonClouds.map((profile) => {
      let totalPerHour = 0;
      let latencyDeltaSum = 0;
      let nodeCount = 0;
      const paasBoundaryKinds: NodeKind[] = [];

      for (const row of groupedBuildings) {
        const meta = getNodeDisplayMeta(row.kind, profile.id);
        totalPerHour += getRowCloudHourlyCost(row, profile);
        const serviceMapping = profile.services[row.kind];
        latencyDeltaSum += serviceMapping.latencyBonusMs * row.count;
        nodeCount += row.count;
        if (isPaaSBoundaryService(meta.serviceName)) {
          paasBoundaryKinds.push(row.kind);
        }
      }

      const roundedHourly = round2(totalPerHour);
      const deltaPctVsCurrent =
        baseline > 0 ? ((roundedHourly - baseline) / baseline) * 100 : 0;

      return {
        profile,
        totalPerHour: roundedHourly,
        monthlyCost: roundedHourly * HOURS_PER_MONTH,
        avgLatencyDeltaMs: nodeCount > 0 ? latencyDeltaSum / nodeCount : 0,
        paasBoundaryKinds,
        withinBudget: roundedHourly <= mission.budgetPerHour,
        deltaPctVsCurrent,
      };
    });
  }, [
    comparisonClouds,
    groupedBuildings,
    currentCloudComputedCost,
    telemetry.costPerHour,
    mission.budgetPerHour,
  ]);

  const lowestCostCloudId = useMemo<CloudProviderId | null>(() => {
    if (groupedBuildings.length === 0 || cloudSummaries.length === 0) return null;
    let best = cloudSummaries[0];
    for (const item of cloudSummaries) {
      if (item.totalPerHour < best.totalPerHour) {
        best = item;
      }
    }
    return best.profile.id;
  }, [groupedBuildings.length, cloudSummaries]);

  const lowestLatencyCloudId = useMemo<CloudProviderId | null>(() => {
    if (groupedBuildings.length === 0 || cloudSummaries.length === 0) return null;
    let best = cloudSummaries[0];
    for (const item of cloudSummaries) {
      if (item.avgLatencyDeltaMs < best.avgLatencyDeltaMs) {
        best = item;
      }
    }
    return best.avgLatencyDeltaMs < 0 ? best.profile.id : null;
  }, [groupedBuildings.length, cloudSummaries]);

  // Availability & Downtime per year math
  const availabilityStats = useMemo(() => {
    const pct = clamp(telemetry.availabilityPct, 0, 100);
    const unavailability = Math.max(0, (100 - pct) / 100);
    const downtimeSecYear = unavailability * SECONDS_PER_YEAR;
    const downtimeSecMonth = downtimeSecYear / 12;
    return {
      pct,
      pctText: formatAvailabilityPct(pct),
      ninesLabel: deriveNinesLabel(pct, telemetry.availabilityNines),
      downtimeYearText: `${formatDurationSeconds(downtimeSecYear)}/yr`,
      downtimeMonthText: `${formatDurationSeconds(downtimeSecMonth)}/mo`,
      downtimeSecYear,
    };
  }, [telemetry.availabilityPct, telemetry.availabilityNines]);

  // SPOF resolution against live CityNode objects
  const resolvedSpofs = useMemo<ResolvedSpofItem[]>(() => {
    const byId = new Map<string, CityNode>();
    for (const node of state.nodes) {
      byId.set(node.id, node);
    }

    return telemetry.spofNodes.map((spofRef, idx) => {
      const node = byId.get(spofRef) ?? null;
      if (node) {
        const meta = getNodeDisplayMeta(node.kind, state.cloudProvider);
        const catalog = NODE_CATALOG[node.kind];
        return {
          key: `${node.id}-${idx}`,
          node,
          displayName: node.label ? `${node.label} (${meta.serviceName})` : meta.serviceName,
          genericName: catalog.name,
          remediation: SPOF_REMEDIATION[node.kind],
        };
      }
      return {
        key: `${spofRef}-${idx}`,
        node: null,
        displayName: spofRef,
        genericName: 'Single Point of Failure',
        remediation: 'Add a redundant instance behind a Load Balancer or failover path.',
      };
    });
  }, [state.nodes, state.cloudProvider, telemetry.spofNodes]);

  // Back-of-the-Envelope Calculations (Alex Xu Ch. 2)
  const envelope = useMemo(() => {
    const liveQps = Math.max(0, telemetry.incomingQps);
    const configuredQps =
      activeMix.read +
      activeMix.write +
      activeMix.static +
      activeMix.freight_truck +
      activeMix.realtime +
      activeMix.celebrity +
      activeMix.payment +
      activeMix.attack;

    const dailyRequests = liveQps * SECONDS_PER_DAY;
    const monthlyRequests = dailyRequests * 30;
    const hourlyRequests = liveQps * 3_600;

    // 1 Mbps = (1,000,000 bits/s * 86,400 s/day) / (8 bits/byte * 10^9 bytes/GB) = 10.8 GB/day
    const throughputMbps = Math.max(0, telemetry.throughputMbps);
    const throughputMBps = throughputMbps / 8;
    const totalDailyGB = (throughputMbps * SECONDS_PER_DAY) / 8_000;
    const ingressShare = estimateIngressShare(activeMix);
    const dailyIngressGB = totalDailyGB * ingressShare;
    const dailyEgressGB = totalDailyGB * (1 - ingressShare);

    const liveHourlyCost =
      telemetry.costPerHour > 0 ? telemetry.costPerHour : currentCloudComputedCost;
    const monthlyBurn = liveHourlyCost * HOURS_PER_MONTH;
    const costPerMillionRequests =
      hourlyRequests > 0 ? (liveHourlyCost / hourlyRequests) * 1_000_000 : null;

    // Peak 3x Headroom Assessment
    const trafficNodes = deployableNodes.filter((n) => n.kind !== 'monitor');
    let bottleneckNode: CityNode | null = null;
    if (telemetry.bottleneckNodeId) {
      bottleneckNode =
        trafficNodes.find((n) => n.id === telemetry.bottleneckNodeId) ?? null;
    }
    let maxLoadRatio = 0;
    for (const node of trafficNodes) {
      if (node.loadRatio >= maxLoadRatio) {
        maxLoadRatio = node.loadRatio;
        if (!telemetry.bottleneckNodeId) {
          bottleneckNode = node;
        }
      }
    }
    if (bottleneckNode && bottleneckNode.loadRatio > maxLoadRatio) {
      maxLoadRatio = bottleneckNode.loadRatio;
    }

    const projected3xLoadRatio = maxLoadRatio * 3;
    const peak3xQps = liveQps * 3;
    const bottleneckLabel = bottleneckNode
      ? `${getNodeDisplayMeta(bottleneckNode.kind, state.cloudProvider).serviceName} (T${bottleneckNode.tier})`
      : 'None detected';

    let headroom: HeadroomAssessment;
    if (trafficNodes.length === 0 || liveQps <= 0) {
      headroom = {
        peak3xQps,
        maxLoadRatio,
        projected3xLoadRatio,
        bottleneckNode,
        bottleneckLabel,
        status: 'idle',
        badgeLabel: trafficNodes.length === 0 ? 'NO FLEET' : 'AWAITING TRAFFIC',
        badgeClass: 'border-slate-600/60 bg-slate-800/70 text-slate-300',
        barClass: 'from-slate-500 to-slate-400',
        verdictText:
          trafficNodes.length === 0
            ? 'Deploy edge, compute, and data nodes to benchmark 3× viral spike headroom.'
            : 'Resume simulation traffic to measure live node utilization and 3× peak margin.',
      };
    } else if (telemetry.activeFaults > 0 || telemetry.errorRatePct >= 5) {
      headroom = {
        peak3xQps,
        maxLoadRatio,
        projected3xLoadRatio,
        bottleneckNode,
        bottleneckLabel,
        status: 'overload',
        badgeLabel: 'DEGRADED AT 1×',
        badgeClass: 'border-rose-500/55 bg-rose-500/18 text-rose-200',
        barClass: 'from-rose-500 to-orange-400',
        verdictText: `Already shedding load (${telemetry.errorRatePct.toFixed(1)}% err) or running active faults at 1× baseline. Stabilize ${bottleneckLabel} before a 3× surge.`,
      };
    } else if (projected3xLoadRatio <= 0.85) {
      headroom = {
        peak3xQps,
        maxLoadRatio,
        projected3xLoadRatio,
        bottleneckNode,
        bottleneckLabel,
        status: 'ready',
        badgeLabel: '3× PEAK READY',
        badgeClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
        barClass: 'from-emerald-400 to-cyan-400',
        verdictText: `Comfortably absorbs a 3× traffic spike (${Math.round(peak3xQps)} QPS). Hottest node (${bottleneckLabel}) projects to ${Math.round(projected3xLoadRatio * 100)}% utilization.`,
      };
    } else if (projected3xLoadRatio <= 1.05) {
      headroom = {
        peak3xQps,
        maxLoadRatio,
        projected3xLoadRatio,
        bottleneckNode,
        bottleneckLabel,
        status: 'marginal',
        badgeLabel: 'TIGHT MARGIN',
        badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
        barClass: 'from-amber-400 to-orange-400',
        verdictText: `Near capacity ceiling at 3× peak (${Math.round(projected3xLoadRatio * 100)}% projected on ${bottleneckLabel}). Add a horizontal peer or upgrade tier for safe autoscaling buffer.`,
      };
    } else {
      headroom = {
        peak3xQps,
        maxLoadRatio,
        projected3xLoadRatio,
        bottleneckNode,
        bottleneckLabel,
        status: 'overload',
        badgeLabel: 'SATURATES AT 3×',
        badgeClass: 'border-rose-500/55 bg-rose-500/18 text-rose-200',
        barClass: 'from-rose-500 via-orange-400 to-amber-300',
        verdictText: `${bottleneckLabel} will saturate at ${Math.round(projected3xLoadRatio * 100)}% under a 3× surge (${Math.round(peak3xQps)} QPS). Scale out this tier or add caching/queue buffering.`,
      };
    }

    return {
      liveQps,
      configuredQps,
      dailyRequests,
      monthlyRequests,
      hourlyRequests,
      throughputMbps,
      throughputMBps,
      totalDailyGB,
      dailyIngressGB,
      dailyEgressGB,
      ingressSharePct: Math.round(ingressShare * 100),
      egressSharePct: Math.round((1 - ingressShare) * 100),
      liveHourlyCost,
      monthlyBurn,
      costPerMillionRequests,
      headroom,
    };
  }, [
    telemetry,
    activeMix,
    currentCloudComputedCost,
    deployableNodes,
    state.cloudProvider,
  ]);

  const monitorCount = useMemo(
    () => deployableNodes.filter((n) => n.kind === 'monitor').length,
    [deployableNodes],
  );

  // Live Staff Architecture Talking Points
  const architectureHighlights = useMemo<
    Array<{ tone: 'good' | 'warn'; text: string }>
  >(() => {
    const notes: Array<{ tone: 'good' | 'warn'; text: string }> = [];
    const hasKind = (k: NodeKind) => deployableNodes.some((n) => n.kind === k);

    if (resolvedSpofs.length === 0 && deployableNodes.length > 0) {
      notes.push({
        tone: 'good',
        text: 'Zero Single Points of Failure detected across active request paths.',
      });
    } else if (resolvedSpofs.length > 0) {
      notes.push({
        tone: 'warn',
        text: `${resolvedSpofs.length} SPOF node${resolvedSpofs.length > 1 ? 's' : ''} exposed to single-instance failure.`,
      });
    }

    if (telemetry.cdnOffloadPct >= 50) {
      notes.push({
        tone: 'good',
        text: `Edge CDN offloading ${Math.round(telemetry.cdnOffloadPct)}% of static/media demand from origin compute.`,
      });
    } else if (activeMix.static > 0 && !hasKind('cdn')) {
      notes.push({
        tone: 'warn',
        text: 'Static assets hitting origin directly — add an Edge CDN to slash latency and egress burn.',
      });
    }

    if (telemetry.cacheHitRatePct >= 60) {
      notes.push({
        tone: 'good',
        text: `In-memory caching achieving ${Math.round(telemetry.cacheHitRatePct)}% hit rate, shielding databases from read amplification.`,
      });
    }

    if (activeMix.attack > 0) {
      if (telemetry.totalAttacksLeaked === 0 && hasKind('gateway')) {
        notes.push({
          tone: 'good',
          text: 'Edge API Gateway & WAF isolating DDoS waves with zero leaked attacks.',
        });
      } else {
        notes.push({
          tone: 'warn',
          text: `${telemetry.totalAttacksLeaked} abusive packets leaked past perimeter — place WAF/Gateway upstream.`,
        });
      }
    }

    if (activeMix.payment > 0) {
      if (telemetry.totalPaymentsDropped === 0) {
        notes.push({
          tone: 'good',
          text: 'Strict ACID payment pipeline holding 0 dropped transactions.',
        });
      } else {
        notes.push({
          tone: 'warn',
          text: `${telemetry.totalPaymentsDropped} ACID payment transactions dropped — protect Primary SQL DB with pooling & rate limits.`,
        });
      }
    }

    if (activeMix.freight_truck > 0) {
      if (telemetry.chunkedFreightPct >= 80) {
        notes.push({
          tone: 'good',
          text: `Multipart chunking pipeline splitting ${Math.round(telemetry.chunkedFreightPct)}% of heavy 4K freight uploads off app servers.`,
        });
      } else {
        notes.push({
          tone: 'warn',
          text: `Only ${Math.round(telemetry.chunkedFreightPct)}% of heavy freight uploads chunked — route freight through Upload Chunker + Object Storage.`,
        });
      }
    }

    if (hasKind('queue')) {
      notes.push({
        tone: 'good',
        text: 'Async Message Queue provides load leveling and backpressure decoupling during spikes.',
      });
    }

    return notes.slice(0, 5);
  }, [deployableNodes, resolvedSpofs.length, telemetry, activeMix]);

  // Structured Staff Interview Markdown Brief Generator
  const markdownBrief = useMemo<string>(() => {
    const posture = POSTURE_MAP[telemetry.consistencyPosture];
    const lines: string[] = [
      `# Staff System Design Architecture Brief — ${mission.code}: ${mission.title}`,
      '',
      `- **Scenario**: ${mission.subtitle}${mission.companyTag ? ` (${mission.companyTag} Reference)` : ''}`,
      `- **Active Cloud Stack**: ${activeCloudProfile.name}`,
      `- **Overall Grade**: **${telemetry.overallGrade}** (${GRADE_STYLES[telemetry.overallGrade].verdict})`,
      `- **Live Telemetry**: ${Math.round(envelope.liveQps)} QPS incoming (${Math.round(telemetry.deliveredQps)} QPS delivered) | P50 ${Math.round(telemetry.p50LatencyMs)}ms / P99 ${Math.round(telemetry.p99LatencyMs)}ms | Error Rate ${telemetry.errorRatePct.toFixed(2)}% | Burn $${envelope.liveHourlyCost.toFixed(1)}/hr (Budget $${mission.budgetPerHour}/hr)`,
      '',
      '## 1. DDIA Pillar Scorecard & Reliability Posture',
      '',
      '| Pillar | Live Score | Key Production Signal |',
      '| :--- | :---: | :--- |',
      `| **Reliability** | ${Math.round(telemetry.reliabilityScore)}/100 | Durability ${telemetry.durabilityPct.toFixed(1)}%, Active Faults: ${telemetry.activeFaults}, Dropped Payments: ${telemetry.totalPaymentsDropped}, Leaked Attacks: ${telemetry.totalAttacksLeaked} |`,
      `| **Availability** | ${Math.round(telemetry.availabilityScore)}/100 | **${availabilityStats.pctText}** (${availabilityStats.ninesLabel}) — Est. Downtime **${availabilityStats.downtimeYearText}** (${availabilityStats.downtimeMonthText} budget) |`,
      `| **Scalability** | ${Math.round(telemetry.scalabilityScore)}/100 | P99 ${Math.round(telemetry.p99LatencyMs)}ms, Cache Hit ${Math.round(telemetry.cacheHitRatePct)}%, CDN Offload ${Math.round(telemetry.cdnOffloadPct)}% |`,
      `| **Maintainability** | ${Math.round(telemetry.maintainabilityScore)}/100 | ${deployableNodes.length} Services, ${state.edges.length} Links, ${monitorCount} Observability/Auto-Repair Node(s), ${telemetry.repairedCount} Repaired |`,
      '',
      `- **CAP / PACELC Posture**: \`${telemetry.consistencyPosture}\` — **${posture.pacelcTag}** (${posture.capSummary}; Replication Lag: ${Math.round(telemetry.replicationLagMs)}ms)`,
      resolvedSpofs.length === 0
        ? `- **SPOF Audit**: Zero SPOFs Detected across ${deployableNodes.length} deployed services.`
        : `- **SPOF Audit (${resolvedSpofs.length} Detected)**:`,
    ];

    if (resolvedSpofs.length > 0) {
      for (const spof of resolvedSpofs) {
        lines.push(`  - **${spof.displayName}** (${spof.genericName}): ${spof.remediation}`);
      }
    }

    lines.push(
      '',
      '## 2. Back-of-the-Envelope Estimation (Alex Xu Ch. 2)',
      '',
      `- **Daily Request Volume**: **${formatCompactCount(envelope.dailyRequests)} req/day** (\`${Math.round(envelope.liveQps)} QPS × 86,400 s/day\` ≈ ${formatCompactCount(envelope.monthlyRequests)} req/mo)`,
      `- **Daily Bandwidth**: **${formatDataVolumeGB(envelope.totalDailyGB)}/day** from ${envelope.throughputMbps.toFixed(1)} Mbps (${envelope.throughputMBps.toFixed(2)} MB/s) — Est. **${formatDataVolumeGB(envelope.dailyIngressGB)}/day Ingress (${envelope.ingressSharePct}%)** / **${formatDataVolumeGB(envelope.dailyEgressGB)}/day Egress (${envelope.egressSharePct}%)**`,
      `- **Unit Cost per 1M Requests**: **${formatUnitCostPerMillion(envelope.costPerMillionRequests)} / 1M req** ($${envelope.liveHourlyCost.toFixed(1)}/hr ≈ ${formatMoney(envelope.monthlyBurn)}/mo)`,
      `- **Peak 3× Headroom (${Math.round(envelope.headroom.peak3xQps)} QPS)**: **${envelope.headroom.badgeLabel}** — ${envelope.headroom.verdictText}`,
      '',
      '## 3. Multi-Cloud Stack & Cost Comparison',
      '',
      '| Cloud Provider | Est. $/hr | Est. $/mo | Avg Latency Delta | Notes |',
      '| :--- | :---: | :---: | :---: | :--- |',
    );

    for (const summary of cloudSummaries) {
      const marker = summary.profile.id === state.cloudProvider ? ' *(Active)*' : '';
      const latencyStr =
        summary.avgLatencyDeltaMs === 0
          ? '0 ms'
          : `${summary.avgLatencyDeltaMs > 0 ? '+' : ''}${summary.avgLatencyDeltaMs.toFixed(1)} ms`;
      const paasNote =
        summary.paasBoundaryKinds.length > 0
          ? `${summary.paasBoundaryKinds.length} PaaS/Marketplace boundary`
          : summary.withinBudget
            ? 'Within budget'
            : 'Over mission budget';
      lines.push(
        `| **${summary.profile.name}**${marker} | $${summary.totalPerHour.toFixed(1)}/hr | ${formatMoney(summary.monthlyCost)}/mo | ${latencyStr} | ${paasNote} |`,
      );
    }

    if (groupedBuildings.length > 0) {
      lines.push(
        '',
        '### Placed Topology Translations',
        '',
        '| Primitive (Qty / Tier) | AWS | GCP | Azure | Vercel + Supabase |',
        '| :--- | :--- | :--- | :--- | :--- |',
      );
      for (const row of groupedBuildings) {
        const tierSummary = formatTierSummary(row.tiers);
        const cells = comparisonClouds.map((cloud) => {
          const meta = getNodeDisplayMeta(row.kind, cloud.id);
          const cost = getRowCloudHourlyCost(row, cloud);
          return `${meta.serviceName} ($${cost.toFixed(1)}/hr)`;
        });
        lines.push(`| **${row.name}** (×${row.count}, ${tierSummary}) | ${cells.join(' | ')} |`);
      }
    }

    lines.push(
      '',
      '## 4. Staff Interview Talking Points',
      '',
      `- **DDIA Reference**: ${mission.ddiaReference}`,
      `- **Core Rule of Thumb**: ${mission.interviewRule}`,
      `- **Active Cloud Trade-off (${activeCloudProfile.name})**: ${activeCloudProfile.caveat}`,
    );

    if (mission.staffProbes.length > 0) {
      lines.push('', '### Anticipated Staff Follow-Up Questions', '');
      for (const probe of mission.staffProbes) {
        lines.push(`- **Q (${probe.ddiaTag})**: ${probe.question}`);
        lines.push(`  - *Staff Answer*: ${probe.staffAnswer}`);
      }
    }

    return lines.join('\n');
  }, [
    telemetry,
    mission,
    activeCloudProfile,
    envelope,
    availabilityStats,
    deployableNodes.length,
    state.edges.length,
    state.cloudProvider,
    monitorCount,
    resolvedSpofs,
    cloudSummaries,
    groupedBuildings,
    comparisonClouds,
  ]);

  const handleCopyBrief = useCallback(async () => {
    let success = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(markdownBrief);
        success = true;
      } catch {
        success = false;
      }
    }

    if (!success) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = markdownBrief;
        textarea.setAttribute('readonly', 'true');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        success = true;
      } catch {
        success = false;
      }
    }

    if (success) {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2400);
    }
  }, [markdownBrief]);

  const gradeStyle = GRADE_STYLES[telemetry.overallGrade];
  const postureDetails = POSTURE_MAP[telemetry.consistencyPosture];
  const currentLoadPct = clamp(envelope.headroom.maxLoadRatio * 100, 0, 100);
  const projected3xBarPct = clamp(
    (envelope.headroom.projected3xLoadRatio / 1.5) * 100,
    0,
    100,
  );
  const saturationMarkPct = (1 / 1.5) * 100; // 66.7% mark represents 100% capacity

  const pillars = [
    {
      id: 'reliability',
      label: 'Reliability',
      icon: ShieldCheck,
      score: Math.round(clamp(telemetry.reliabilityScore, 0, 100)),
      detail: `Durability ${telemetry.durabilityPct.toFixed(1)}% · ${telemetry.activeFaults} active fault${telemetry.activeFaults === 1 ? '' : 's'} · ${telemetry.totalPaymentsDropped} payment drops`,
    },
    {
      id: 'availability',
      label: 'Availability',
      icon: Activity,
      score: Math.round(clamp(telemetry.availabilityScore, 0, 100)),
      detail: `${availabilityStats.pctText} (${availabilityStats.ninesLabel}) · Est. downtime ${availabilityStats.downtimeYearText}`,
      highlightBadge: `${availabilityStats.ninesLabel} · ${availabilityStats.downtimeYearText}`,
    },
    {
      id: 'scalability',
      label: 'Scalability',
      icon: TrendingUp,
      score: Math.round(clamp(telemetry.scalabilityScore, 0, 100)),
      detail: `P99 ${Math.round(telemetry.p99LatencyMs)}ms · Cache ${Math.round(telemetry.cacheHitRatePct)}% · CDN ${Math.round(telemetry.cdnOffloadPct)}%`,
    },
    {
      id: 'maintainability',
      label: 'Maintainability',
      icon: Wrench,
      score: Math.round(clamp(telemetry.maintainabilityScore, 0, 100)),
      detail: `${deployableNodes.length} services · ${state.edges.length} links · ${monitorCount} auto-repair${telemetry.repairedCount > 0 ? ` (${telemetry.repairedCount} fixed)` : ''}`,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="interview-debrief-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020612]/82 p-3 sm:p-5 backdrop-blur-md"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-cyan-500/25 bg-[#070d1d]/96 shadow-[0_32px_100px_-14px_rgba(0,0,0,0.95),0_0_0_1px_rgba(56,189,248,0.12)] backdrop-blur-2xl"
      >
        {/* Top luminous hairline */}
        <div className="h-[2px] w-full shrink-0 bg-gradient-to-r from-cyan-400 via-indigo-400 to-emerald-400" />

        {/* Modal Header */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-800/85 bg-[#091126]/80 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.22)]">
              <Award className="h-5 w-5" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="interview-debrief-title"
                  className="truncate font-display text-base sm:text-lg font-bold tracking-tight text-slate-50"
                >
                  Staff Architecture Review &amp; Multi-Cloud Cost Audit
                </h2>
                <span className="rounded-md border border-cyan-400/35 bg-cyan-500/12 px-2 py-0.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
                  {mission.code}
                  {mission.companyTag ? ` · ${mission.companyTag}` : ''}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-400">
                {mission.title} — Live topology telemetry evaluated on{' '}
                <span
                  className="font-semibold"
                  style={{ color: activeCloudProfile.badgeColor }}
                >
                  {activeCloudProfile.name}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Overall Grade Pill */}
            <div
              className={`hidden sm:flex items-center gap-2 rounded-xl border px-3 py-1.5 ${gradeStyle.bg} ${gradeStyle.border} ${gradeStyle.glow}`}
            >
              <span className={`font-display text-lg font-bold leading-none ${gradeStyle.text}`}>
                {telemetry.overallGrade}
              </span>
              <div className="border-l border-white/15 pl-2 leading-tight">
                <div className="font-mono-tech text-[9px] uppercase tracking-wider text-slate-400">
                  Staff Rubric
                </div>
                <div className={`text-[11px] font-semibold ${gradeStyle.text}`}>
                  {gradeStyle.verdict}
                </div>
              </div>
            </div>

            {/* Copy Markdown Architecture Brief Button */}
            <button
              type="button"
              onClick={() => void handleCopyBrief()}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                copied
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.3)]'
                  : 'border-cyan-400/45 bg-cyan-500/15 text-cyan-100 hover:border-cyan-300/75 hover:bg-cyan-500/25 hover:shadow-[0_0_20px_rgba(34,211,238,0.22)]'
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Copy Markdown Brief</span>
                </>
              )}
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Staff Architecture Review"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/75 bg-slate-900/75 text-slate-400 transition hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Compact Live Telemetry Ribbon */}
        <div className="grid shrink-0 grid-cols-2 sm:grid-cols-5 gap-px border-b border-slate-800/80 bg-slate-800/60">
          <div className="bg-[#080f22] px-4 py-2">
            <div className="font-mono-tech text-[9.5px] uppercase tracking-wider text-slate-400">
              Live Ingress / Delivered
            </div>
            <div className="mt-0.5 font-mono-tech text-sm font-semibold text-cyan-200 tabular-nums">
              {Math.round(envelope.liveQps)}
              <span className="text-xs font-normal text-slate-500">
                {' '}
                / {Math.round(telemetry.deliveredQps)} QPS
              </span>
            </div>
          </div>

          <div className="bg-[#080f22] px-4 py-2">
            <div className="font-mono-tech text-[9.5px] uppercase tracking-wider text-slate-400">
              Tail Latency (P50 / P99)
            </div>
            <div className="mt-0.5 font-mono-tech text-sm font-semibold text-slate-100 tabular-nums">
              {Math.round(telemetry.p50LatencyMs)}ms
              <span
                className={`ml-1.5 text-xs ${
                  telemetry.p99LatencyMs <= 120
                    ? 'text-emerald-300'
                    : telemetry.p99LatencyMs <= 250
                      ? 'text-amber-300'
                      : 'text-rose-300'
                }`}
              >
                / {Math.round(telemetry.p99LatencyMs)}ms
              </span>
            </div>
          </div>

          <div className="bg-[#080f22] px-4 py-2">
            <div className="font-mono-tech text-[9.5px] uppercase tracking-wider text-slate-400">
              Availability · Downtime
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5 font-mono-tech text-sm font-semibold text-emerald-300 tabular-nums">
              <span>{availabilityStats.pctText}</span>
              <span className="text-[11px] font-normal text-slate-400">
                ({availabilityStats.downtimeYearText})
              </span>
            </div>
          </div>

          <div className="bg-[#080f22] px-4 py-2">
            <div className="font-mono-tech text-[9.5px] uppercase tracking-wider text-slate-400">
              Error Rate · Chaos Survived
            </div>
            <div className="mt-0.5 font-mono-tech text-sm font-semibold tabular-nums">
              <span
                className={
                  telemetry.errorRatePct <= 0.5
                    ? 'text-emerald-300'
                    : telemetry.errorRatePct <= 2.5
                      ? 'text-amber-300'
                      : 'text-rose-300'
                }
              >
                {telemetry.errorRatePct.toFixed(2)}%
              </span>
              <span className="ml-2 text-xs font-normal text-slate-400">
                · {state.chaosSurvivedCount} chaos
              </span>
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 bg-[#080f22] px-4 py-2">
            <div className="font-mono-tech text-[9.5px] uppercase tracking-wider text-slate-400">
              Live Burn vs Budget
            </div>
            <div className="mt-0.5 font-mono-tech text-sm font-semibold tabular-nums">
              <span
                className={
                  envelope.liveHourlyCost <= mission.budgetPerHour
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }
              >
                ${envelope.liveHourlyCost.toFixed(1)}/hr
              </span>
              <span className="text-xs font-normal text-slate-500">
                {' '}
                / ${mission.budgetPerHour}
              </span>
            </div>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* TOP GRID: DDIA PILLAR SCORECARD (Left) + BACK-OF-THE-ENVELOPE CARD (Right) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* 1. DDIA PILLAR SCORECARD + CAP/PACELC + SPOF AUDIT */}
            <section
              aria-labelledby="ddia-scorecard-heading"
              className="flex flex-col gap-4 rounded-2xl border border-slate-800/90 bg-[#0a1226]/85 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] lg:col-span-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-cyan-400/35 bg-cyan-500/12 text-cyan-300">
                    <Gauge className="h-4 w-4" />
                  </div>
                  <div>
                    <h3
                      id="ddia-scorecard-heading"
                      className="font-display text-sm font-semibold text-slate-100"
                    >
                      DDIA Pillar Scorecard
                    </h3>
                    <p className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
                      Reliability · Availability · Scalability · Maintainability
                    </p>
                  </div>
                </div>

                {/* Availability Nines + Yearly Downtime Highlight Chip */}
                <div className="flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 font-mono-tech text-[10.5px] text-emerald-200 tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-emerald-300" />
                  <span className="font-semibold">{availabilityStats.ninesLabel}</span>
                  <span className="text-emerald-400/60">·</span>
                  <span>{availabilityStats.downtimeYearText}</span>
                </div>
              </div>

              {/* 4 Pillar Score Bars */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {pillars.map((pillar) => {
                  const Icon = pillar.icon;
                  const tone = scoreTone(pillar.score);
                  return (
                    <div
                      key={pillar.id}
                      className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Icon className={`h-3.5 w-3.5 ${tone.text}`} />
                          <span className="font-display text-xs font-semibold text-slate-100">
                            {pillar.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider ${tone.badge}`}
                          >
                            {tone.label}
                          </span>
                          <span
                            className={`font-mono-tech text-sm font-bold tabular-nums ${tone.text}`}
                          >
                            {pillar.score}
                            <span className="text-[10px] font-normal text-slate-500">
                              /100
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/95">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r transition-all duration-300 ${tone.bar}`}
                          style={{ width: `${pillar.score}%` }}
                        />
                      </div>

                      <p className="mt-2 text-[11px] leading-snug text-slate-400">
                        {pillar.detail}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* CAP / PACELC Posture Banner */}
              <div className="rounded-xl border border-slate-800/90 bg-gradient-to-r from-slate-950/85 via-[#0d1833]/75 to-slate-950/85 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-cyan-300" />
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-300">
                      CAP / PACELC Consistency Posture
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono-tech text-[10.5px] font-semibold ${postureDetails.badgeClass}`}
                    >
                      {telemetry.consistencyPosture}
                    </span>
                    <span className="rounded-md border border-indigo-400/35 bg-indigo-500/15 px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-indigo-200">
                      PACELC: {postureDetails.pacelcTag}
                    </span>
                  </div>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  {postureDetails.interviewCue}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-3 border-t border-slate-800/80 pt-2 font-mono-tech text-[10.5px] text-slate-400 tabular-nums">
                  <span>
                    <strong className="text-slate-200">Model:</strong>{' '}
                    {postureDetails.capSummary}
                  </span>
                  <span>
                    <strong className="text-slate-200">Repl Lag:</strong>{' '}
                    {Math.round(telemetry.replicationLagMs)}ms
                  </span>
                  <span>
                    <strong className="text-slate-200">Monthly Error Budget:</strong>{' '}
                    {availabilityStats.downtimeMonthText}
                  </span>
                </div>
              </div>

              {/* SPOF Audit */}
              <div className="rounded-xl border border-slate-800/90 bg-slate-950/65 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {resolvedSpofs.length === 0 ? (
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-rose-400" />
                    )}
                    <h4 className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-200">
                      Single Point of Failure (SPOF) Audit
                    </h4>
                  </div>

                  {deployableNodes.length === 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 font-mono-tech text-[10.5px] font-semibold text-slate-300">
                      No Services Deployed
                    </span>
                  ) : resolvedSpofs.length === 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/18 px-3 py-0.5 font-mono-tech text-[11px] font-semibold text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.28)]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                      Zero SPOFs Detected!
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/50 bg-rose-500/18 px-2.5 py-0.5 font-mono-tech text-[10.5px] font-semibold text-rose-200">
                      <AlertTriangle className="h-3 w-3 text-rose-300" />
                      {resolvedSpofs.length} SPOF{resolvedSpofs.length === 1 ? '' : 's'} Exposed
                    </span>
                  )}
                </div>

                {deployableNodes.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">
                    Place edge, compute, and data nodes on the city grid to run a live fault-domain SPOF audit.
                  </p>
                ) : resolvedSpofs.length === 0 ? (
                  <p className="mt-2 text-xs leading-relaxed text-emerald-200/85">
                    Redundancy check passed across all {deployableNodes.length} deployed building
                    {deployableNodes.length === 1 ? '' : 's'}. Critical request paths can sustain a single-node crash without catastrophic blackout.
                  </p>
                ) : (
                  <div className="mt-2.5 max-h-[170px] space-y-2 overflow-y-auto pr-1">
                    {resolvedSpofs.map((spof) => (
                      <div
                        key={spof.key}
                        className="rounded-lg border border-rose-500/30 bg-rose-950/25 px-3 py-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="h-2 w-2 shrink-0 rounded-full bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.9)]" />
                            <span className="truncate font-display text-xs font-semibold text-rose-100">
                              {spof.displayName}
                            </span>
                            {spof.displayName !== spof.genericName && (
                              <span className="hidden sm:inline rounded bg-slate-900/90 px-1.5 py-0.5 font-mono-tech text-[9.5px] text-slate-400">
                                {spof.genericName}
                              </span>
                            )}
                          </div>
                          {spof.node && (
                            <div className="flex items-center gap-1.5 shrink-0 font-mono-tech text-[10px] tabular-nums">
                              <span className="rounded border border-slate-700 bg-slate-900/80 px-1.5 py-0.5 text-slate-300">
                                T{spof.node.tier}
                              </span>
                              <span className="text-slate-300">
                                {Math.round(spof.node.loadRatio * 100)}% load
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.5 uppercase ${statusPillClasses(spof.node.status)}`}
                              >
                                {spof.node.status}
                              </span>
                            </div>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-300/90">
                          <span className="font-semibold text-amber-300">Fix:</span>{' '}
                          {spof.remediation}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* 2. BACK-OF-THE-ENVELOPE ESTIMATION CARD (ALEX XU CH. 2 STYLE) */}
            <section
              aria-labelledby="envelope-estimation-heading"
              className="flex flex-col gap-3.5 rounded-2xl border border-slate-800/90 bg-[#0a1226]/85 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] lg:col-span-5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-indigo-400/40 bg-indigo-500/15 text-indigo-300">
                    <Calculator className="h-4 w-4" />
                  </div>
                  <div>
                    <h3
                      id="envelope-estimation-heading"
                      className="font-display text-sm font-semibold text-slate-100"
                    >
                      Back-of-the-Envelope Math
                    </h3>
                    <p className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
                      Alex Xu Ch. 2 · Live Capacity Sheet
                    </p>
                  </div>
                </div>

                <span className="rounded-md border border-indigo-400/35 bg-indigo-500/12 px-2 py-0.5 font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider text-indigo-200">
                  Live Sim
                </span>
              </div>

              {/* Metric 1: Daily Volume */}
              <div className="rounded-xl border border-slate-800/90 bg-slate-950/65 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
                    Daily Request Volume
                  </span>
                  <span className="font-mono-tech text-[10px] text-cyan-300/85 tabular-nums">
                    {Math.round(envelope.liveQps)} QPS × 86,400s
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="font-display text-xl font-bold text-slate-50 tabular-nums">
                    {formatCompactCount(envelope.dailyRequests)}
                    <span className="ml-1 font-mono-tech text-xs font-normal text-slate-400">
                      req/day
                    </span>
                  </span>
                  <span className="font-mono-tech text-[11px] text-slate-400 tabular-nums">
                    ≈ {formatCompactCount(envelope.monthlyRequests)}/mo
                  </span>
                </div>
                {envelope.liveQps === 0 && envelope.configuredQps > 0 && (
                  <p className="mt-1 font-mono-tech text-[10px] text-amber-300/85">
                    Mission target configured at {Math.round(envelope.configuredQps)} QPS (
                    {formatCompactCount(envelope.configuredQps * SECONDS_PER_DAY)} req/day)
                  </p>
                )}
              </div>

              {/* Metric 2: Daily Ingress / Egress Bandwidth */}
              <div className="rounded-xl border border-slate-800/90 bg-slate-950/65 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
                    Est. Daily Bandwidth (Ingress / Egress)
                  </span>
                  <span className="font-mono-tech text-[10px] text-sky-300/85 tabular-nums">
                    {envelope.throughputMbps.toFixed(1)} Mbps ({envelope.throughputMBps.toFixed(1)} MB/s)
                  </span>
                </div>

                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="font-display text-xl font-bold text-slate-50 tabular-nums">
                    {formatDataVolumeGB(envelope.totalDailyGB)}
                    <span className="ml-1 font-mono-tech text-xs font-normal text-slate-400">
                      /day total
                    </span>
                  </span>
                  <span className="font-mono-tech text-[11px] text-slate-400 tabular-nums">
                    {formatDataVolumeGB(envelope.totalDailyGB * 30)}/mo
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-slate-800 bg-slate-900/65 px-2.5 py-1.5">
                    <div className="font-mono-tech text-[9.5px] uppercase text-slate-400">
                      Ingress ({envelope.ingressSharePct}%)
                    </div>
                    <div className="font-mono-tech text-xs font-semibold text-violet-300 tabular-nums">
                      {formatDataVolumeGB(envelope.dailyIngressGB)}/day
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/65 px-2.5 py-1.5">
                    <div className="font-mono-tech text-[9.5px] uppercase text-slate-400">
                      Egress ({envelope.egressSharePct}%)
                    </div>
                    <div className="font-mono-tech text-xs font-semibold text-cyan-300 tabular-nums">
                      {formatDataVolumeGB(envelope.dailyEgressGB)}/day
                    </div>
                  </div>
                </div>
              </div>

              {/* Metric 3: Unit Cost per 1M Requests */}
              <div className="rounded-xl border border-slate-800/90 bg-slate-950/65 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
                    Unit Economics · Cost / 1M Requests
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-mono-tech text-[10px] text-emerald-300/85 tabular-nums">
                    <DollarSign className="h-3 w-3" />
                    {envelope.liveHourlyCost.toFixed(1)}/hr burn
                  </span>
                </div>

                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="font-display text-xl font-bold text-emerald-300 tabular-nums">
                    {formatUnitCostPerMillion(envelope.costPerMillionRequests)}
                    <span className="ml-1 font-mono-tech text-xs font-normal text-slate-400">
                      / 1M req
                    </span>
                  </span>
                  <span className="font-mono-tech text-[11px] text-slate-400 tabular-nums">
                    {formatMoney(envelope.monthlyBurn)}/mo run-rate
                  </span>
                </div>

                <p className="mt-1 font-mono-tech text-[10px] text-slate-500 tabular-nums">
                  Formula: ${envelope.liveHourlyCost.toFixed(1)}/hr ÷{' '}
                  {formatCompactCount(envelope.hourlyRequests)} req/hr × 10⁶
                </p>
              </div>

              {/* Metric 4: Peak 3x Headroom Assessment */}
              <div className="flex-1 rounded-xl border border-slate-800/90 bg-gradient-to-b from-slate-950/80 to-[#0d1630]/80 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-amber-300" />
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-200">
                      Peak 3× Headroom ({Math.round(envelope.headroom.peak3xQps)} QPS)
                    </span>
                  </div>
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider ${envelope.headroom.badgeClass}`}
                  >
                    {envelope.headroom.badgeLabel}
                  </span>
                </div>

                {/* Headroom Gauge with 100% Saturation Marker */}
                <div className="mt-2.5">
                  <div className="mb-1 flex items-center justify-between font-mono-tech text-[10px] text-slate-400 tabular-nums">
                    <span>
                      Current Peak Node: <strong className="text-slate-200">{Math.round(currentLoadPct)}%</strong>
                    </span>
                    <span>
                      Projected 3×:{' '}
                      <strong
                        className={
                          envelope.headroom.status === 'ready'
                            ? 'text-emerald-300'
                            : envelope.headroom.status === 'marginal'
                              ? 'text-amber-300'
                              : envelope.headroom.status === 'overload'
                                ? 'text-rose-300'
                                : 'text-slate-300'
                        }
                      >
                        {Math.round(envelope.headroom.projected3xLoadRatio * 100)}%
                      </strong>
                    </span>
                  </div>

                  <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-900 ring-1 ring-slate-800">
                    {/* Projected 3x surge fill */}
                    <div
                      className={`absolute inset-y-0 left-0 rounded-full bg-gradient-to-r opacity-75 transition-all duration-300 ${envelope.headroom.barClass}`}
                      style={{ width: `${projected3xBarPct}%` }}
                    />
                    {/* Current 1x load bar */}
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-cyan-300/95 transition-all duration-300"
                      style={{ width: `${clamp((currentLoadPct / 150) * 100, 0, 100)}%` }}
                    />
                    {/* 100% saturation threshold tick */}
                    <div
                      title="100% capacity saturation ceiling"
                      className="absolute inset-y-0 w-[2px] bg-white/80 shadow-[0_0_6px_rgba(255,255,255,0.9)]"
                      style={{ left: `${saturationMarkPct}%` }}
                    />
                  </div>

                  <div className="mt-1 flex items-center justify-between font-mono-tech text-[9px] text-slate-500">
                    <span>0%</span>
                    <span className="text-slate-300">100% Ceiling</span>
                    <span>150%+</span>
                  </div>
                </div>

                <p className="mt-2 text-[11px] leading-snug text-slate-300">
                  {envelope.headroom.verdictText}
                </p>

                {envelope.headroom.bottleneckNode && (
                  <div className="mt-2 flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1 font-mono-tech text-[10px] text-slate-400">
                    <span>First to saturate</span>
                    <span className="truncate font-semibold text-amber-200">
                      {envelope.headroom.bottleneckLabel}
                    </span>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* 3. LIVE MULTI-CLOUD STACK COMPARISON TABLE */}
          <section
            aria-labelledby="multi-cloud-heading"
            className="rounded-2xl border border-slate-800/90 bg-[#0a1226]/85 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-400/35 bg-emerald-500/12 text-emerald-300">
                  <Cloud className="h-4 w-4" />
                </div>
                <div>
                  <h3
                    id="multi-cloud-heading"
                    className="font-display text-sm font-semibold text-slate-100"
                  >
                    Live Multi-Cloud Stack &amp; Cost Comparison
                  </h3>
                  <p className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
                    Your {deployableNodes.length} Placed Building
                    {deployableNodes.length === 1 ? '' : 's'} Translated Side-by-Side Across AWS · GCP · Azure · Vercel + Supabase
                  </p>
                </div>
              </div>

              {state.cloudProvider !== 'generic' && (
                <button
                  type="button"
                  onClick={() => onChangeCloud('generic')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/75 px-2.5 py-1.5 font-mono-tech text-[10.5px] font-medium text-slate-300 transition hover:border-cyan-400/50 hover:bg-cyan-500/12 hover:text-cyan-200 cursor-pointer"
                >
                  <ArrowRightLeft className="h-3 w-3" />
                  <span>Switch to DDIA Core (Vendor-Neutral)</span>
                </button>
              )}
            </div>

            {/* 4-Cloud Executive Comparison Cards with "Switch to [Cloud]" Buttons */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {cloudSummaries.map((summary) => {
                const { profile } = summary;
                const isActive = state.cloudProvider === profile.id;
                const isLowestCost = lowestCostCloudId === profile.id;
                const isLowestLatency = lowestLatencyCloudId === profile.id;

                return (
                  <div
                    key={profile.id}
                    className={`relative flex flex-col justify-between overflow-hidden rounded-xl border p-3.5 transition-all duration-150 ${
                      isActive
                        ? 'border-cyan-400/60 bg-gradient-to-b from-cyan-950/35 via-[#0c1732]/90 to-[#091124]/95 shadow-[0_0_26px_rgba(34,211,238,0.16)]'
                        : 'border-slate-800/90 bg-slate-950/65 hover:border-slate-700'
                    }`}
                  >
                    {/* Brand accent hairline */}
                    <div
                      className="absolute inset-x-0 top-0 h-[2px]"
                      style={{ backgroundColor: profile.accentHex }}
                    />

                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{
                              backgroundColor: profile.accentHex,
                              boxShadow: `0 0 10px ${profile.accentHex}`,
                            }}
                          />
                          <h4 className="truncate font-display text-sm font-bold text-slate-50">
                            {profile.name}
                          </h4>
                        </div>

                        {isActive ? (
                          <span className="shrink-0 rounded-full border border-cyan-400/50 bg-cyan-500/20 px-2 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider text-cyan-200">
                            Active
                          </span>
                        ) : (
                          <span className="shrink-0 rounded bg-slate-800/90 px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold text-slate-400">
                            {profile.shortName}
                          </span>
                        )}
                      </div>

                      {/* Value / Speed Badges */}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 min-h-[20px]">
                        {isLowestCost && (
                          <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider text-emerald-200">
                            Lowest Burn
                          </span>
                        )}
                        {isLowestLatency && (
                          <span className="rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider text-sky-200">
                            Fastest Edge
                          </span>
                        )}
                        {summary.paasBoundaryKinds.length > 0 && (
                          <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider text-amber-200">
                            {summary.paasBoundaryKinds.length} PaaS Boundary
                          </span>
                        )}
                      </div>

                      {/* Hourly + Monthly Burn */}
                      <div className="mt-2.5 flex items-baseline justify-between gap-2 border-y border-slate-800/80 py-2">
                        <div>
                          <div className="font-mono-tech text-xl font-bold text-slate-50 tabular-nums">
                            ${summary.totalPerHour.toFixed(1)}
                            <span className="text-xs font-normal text-slate-400">/hr</span>
                          </div>
                          <div className="font-mono-tech text-[10.5px] text-slate-400 tabular-nums">
                            ≈ {formatMoney(summary.monthlyCost)}/mo
                          </div>
                        </div>

                        <div className="text-right font-mono-tech text-[10.5px] tabular-nums">
                          <div
                            className={
                              isActive
                                ? 'text-cyan-300'
                                : summary.deltaPctVsCurrent < -0.5
                                  ? 'text-emerald-300'
                                  : summary.deltaPctVsCurrent > 0.5
                                    ? 'text-amber-300'
                                    : 'text-slate-400'
                            }
                          >
                            {isActive
                              ? 'Current Stack'
                              : `${summary.deltaPctVsCurrent > 0 ? '+' : ''}${summary.deltaPctVsCurrent.toFixed(1)}% vs now`}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {summary.avgLatencyDeltaMs === 0
                              ? '0ms avg hop Δ'
                              : `${summary.avgLatencyDeltaMs > 0 ? '+' : ''}${summary.avgLatencyDeltaMs.toFixed(1)}ms hop Δ`}
                          </div>
                        </div>
                      </div>

                      <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-slate-400">
                        {profile.philosophy}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isActive}
                      onClick={() => onChangeCloud(profile.id)}
                      className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-all duration-150 ${
                        isActive
                          ? 'cursor-default border-cyan-400/35 bg-cyan-500/12 text-cyan-200'
                          : 'cursor-pointer border-slate-700/85 bg-slate-900/90 text-slate-100 hover:border-cyan-400/60 hover:bg-cyan-500/18 hover:text-cyan-100 active:scale-[0.98]'
                      }`}
                    >
                      {isActive ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-cyan-300" />
                          <span>Active: {profile.name}</span>
                        </>
                      ) : (
                        <>
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                          <span>Switch to {profile.name}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Building-by-Building Service Translation Matrix */}
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-800/90 bg-slate-950/60">
              {groupedBuildings.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
                  <Layers className="h-6 w-6 text-slate-500" />
                  <p className="mt-2 text-xs font-medium text-slate-300">
                    No infrastructure buildings placed on the grid yet.
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Place CDN, API Gateway, App Server, Cache, or SQL DB nodes to unlock live multi-cloud service translations.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-800/90 bg-slate-900/75 font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
                        <th className="px-3.5 py-2.5 font-semibold">
                          Placed Building (Click row for Staff notes)
                        </th>
                        {comparisonClouds.map((cloud) => {
                          const isActive = state.cloudProvider === cloud.id;
                          return (
                            <th
                              key={cloud.id}
                              className={`px-3 py-2.5 font-semibold ${
                                isActive ? 'bg-cyan-500/10 text-cyan-200' : ''
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: cloud.accentHex }}
                                />
                                <span>{cloud.name}</span>
                              </div>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-800/75 text-xs">
                      {groupedBuildings.map((row) => {
                        const isExpanded = expandedKind === row.kind;
                        const tierText = formatTierSummary(row.tiers);

                        return (
                          <React.Fragment key={row.kind}>
                            <tr
                              onClick={() =>
                                setExpandedKind((prev) =>
                                  prev === row.kind ? null : row.kind,
                                )
                              }
                              className="cursor-pointer transition-colors hover:bg-slate-800/35"
                            >
                              <td className="px-3.5 py-2.5 align-top">
                                <div className="flex items-center gap-2">
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-full"
                                    style={{ backgroundColor: row.accentColor }}
                                  />
                                  <span className="font-display font-semibold text-slate-100">
                                    {row.name}
                                  </span>
                                  <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono-tech text-[10px] text-cyan-300 tabular-nums">
                                    ×{row.count}
                                  </span>
                                  <span className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono-tech text-[9.5px] text-slate-400">
                                    {tierText}
                                  </span>
                                  {isExpanded ? (
                                    <ChevronUp className="ml-auto h-3.5 w-3.5 text-slate-400" />
                                  ) : (
                                    <ChevronDown className="ml-auto h-3.5 w-3.5 text-slate-500" />
                                  )}
                                </div>
                                <div className="mt-0.5 pl-4 text-[10.5px] text-slate-500">
                                  {row.ddiaConcept}
                                </div>
                              </td>

                              {comparisonClouds.map((cloud) => {
                                const meta = getNodeDisplayMeta(row.kind, cloud.id);
                                const rowCost = getRowCloudHourlyCost(row, cloud);
                                const isActive = state.cloudProvider === cloud.id;
                                const isBoundary = isPaaSBoundaryService(meta.serviceName);

                                return (
                                  <td
                                    key={cloud.id}
                                    title={meta.staffNote}
                                    className={`px-3 py-2.5 align-top ${
                                      isActive ? 'bg-cyan-500/[0.06]' : ''
                                    }`}
                                  >
                                    <div
                                      className={`font-medium leading-snug ${
                                        isBoundary
                                          ? 'text-amber-200'
                                          : isActive
                                            ? 'text-cyan-100'
                                            : 'text-slate-200'
                                      }`}
                                    >
                                      {meta.serviceName}
                                    </div>
                                    <div className="mt-1 flex items-center gap-2 font-mono-tech text-[10px] text-slate-400 tabular-nums">
                                      <span className="text-emerald-300/90">
                                        ${rowCost.toFixed(1)}/hr
                                      </span>
                                      {meta.effectiveLatency > 0 && (
                                        <span>· {meta.effectiveLatency}ms</span>
                                      )}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>

                            {isExpanded && (
                              <tr className="bg-[#081024]/95">
                                <td colSpan={5} className="px-4 py-3">
                                  <div className="mb-2 font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                                    Staff Implementation Notes — {row.name}
                                  </div>
                                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-4">
                                    {comparisonClouds.map((cloud) => {
                                      const meta = getNodeDisplayMeta(row.kind, cloud.id);
                                      return (
                                        <div
                                          key={cloud.id}
                                          className="rounded-lg border border-slate-800 bg-slate-950/75 p-2.5"
                                        >
                                          <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold text-slate-200">
                                            <span
                                              className="h-1.5 w-1.5 rounded-full"
                                              style={{ backgroundColor: cloud.accentHex }}
                                            />
                                            <span>{cloud.name}</span>
                                          </div>
                                          <div className="mt-0.5 text-[11px] font-medium text-cyan-200">
                                            {meta.serviceName}
                                          </div>
                                          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                                            {meta.staffNote}
                                          </p>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>

                    <tfoot>
                      <tr className="border-t border-slate-700/80 bg-slate-900/85 font-mono-tech text-xs">
                        <td className="px-3.5 py-2.5 font-semibold text-slate-200">
                          Total Topology Burn ({deployableNodes.length} nodes)
                        </td>
                        {cloudSummaries.map((summary) => {
                          const isActive = state.cloudProvider === summary.profile.id;
                          return (
                            <td
                              key={summary.profile.id}
                              className={`px-3 py-2.5 tabular-nums ${
                                isActive ? 'bg-cyan-500/12' : ''
                              }`}
                            >
                              <div className="font-bold text-slate-50">
                                ${summary.totalPerHour.toFixed(1)}/hr
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {formatMoney(summary.monthlyCost)}/mo
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </section>

          {/* 4. STAFF INTERVIEW AMMUNITION & LIVE TOPOLOGY DIAGNOSTICS */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Live Findings & Cloud Trade-Off */}
            <section className="rounded-2xl border border-slate-800/90 bg-[#0a1226]/85 p-4 lg:col-span-5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-cyan-300" />
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Live Architecture Signals
                </h3>
              </div>

              <div className="mt-3 space-y-2">
                {architectureHighlights.map((item, idx) => (
                  <div
                    key={`${item.tone}-${idx}`}
                    className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs leading-snug ${
                      item.tone === 'good'
                        ? 'border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-100'
                        : 'border-amber-500/30 bg-amber-500/[0.08] text-amber-100'
                    }`}
                  >
                    {item.tone === 'good' ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    )}
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>

              {/* Active Cloud Caveat + DDIA Rule */}
              <div className="mt-3 space-y-2 border-t border-slate-800/80 pt-3 text-[11.5px]">
                <div className="rounded-lg border border-slate-800 bg-slate-950/65 p-2.5">
                  <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <Server className="h-3 w-3 text-amber-300" />
                    <span>{activeCloudProfile.name} Watch-Out</span>
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-300">
                    {activeCloudProfile.caveat}
                  </p>
                </div>

                <div className="rounded-lg border border-cyan-500/20 bg-cyan-950/20 p-2.5">
                  <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                    <BookOpen className="h-3 w-3" />
                    <span>{mission.ddiaReference}</span>
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-200">
                    {mission.interviewRule}
                  </p>
                </div>
              </div>
            </section>

            {/* Staff Interview Probes (Rehearsal Q&A) */}
            <section className="rounded-2xl border border-slate-800/90 bg-[#0a1226]/85 p-4 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-indigo-300" />
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Staff Interview Follow-Up Probes
                  </h3>
                </div>
                <span className="font-mono-tech text-[10px] text-slate-400">
                  {mission.staffProbes.length} prompt{mission.staffProbes.length === 1 ? '' : 's'}
                </span>
              </div>

              {mission.staffProbes.length === 0 ? (
                <p className="mt-3 text-xs text-slate-400">
                  Use Copy Markdown Brief above to export your live Sandbox architecture and back-of-the-envelope calculations for mock interviews.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {mission.staffProbes.map((probe, idx) => {
                    const isOpen = openProbeIdx === idx;
                    return (
                      <div
                        key={`${probe.ddiaTag}-${idx}`}
                        className="overflow-hidden rounded-xl border border-slate-800/90 bg-slate-950/65"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenProbeIdx(isOpen ? null : idx)}
                          aria-expanded={isOpen}
                          className="flex w-full items-start justify-between gap-3 px-3.5 py-2.5 text-left transition hover:bg-slate-900/75 cursor-pointer"
                        >
                          <div className="space-y-1 min-w-0">
                            <span className="inline-block rounded border border-indigo-400/35 bg-indigo-500/15 px-1.5 py-0.5 font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider text-indigo-200">
                              {probe.ddiaTag}
                            </span>
                            <div className="text-xs font-semibold text-slate-100 leading-snug">
                              {probe.question}
                            </div>
                          </div>
                          {isOpen ? (
                            <ChevronUp className="mt-1 h-4 w-4 shrink-0 text-cyan-300" />
                          ) : (
                            <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-slate-500" />
                          )}
                        </button>

                        {isOpen && (
                          <div className="border-t border-slate-800/80 bg-[#091229]/90 px-3.5 py-2.5 text-xs leading-relaxed text-slate-300">
                            <span className="mr-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                              Staff Answer:
                            </span>
                            {probe.staffAnswer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Footer Action Bar */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-800/85 bg-[#080f21]/90 px-5 py-3">
          <div className="font-mono-tech text-[10.5px] text-slate-400">
            Press <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-200">Esc</kbd> to return to city grid · Click any cloud card to re-skin your live topology instantly
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyBrief()}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                copied
                  ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                  : 'border-cyan-400/40 bg-cyan-500/12 text-cyan-200 hover:border-cyan-300/70 hover:bg-cyan-500/22'
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Markdown Architecture Brief</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700/80 bg-slate-900/80 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 cursor-pointer"
            >
              Done
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default InterviewDebriefModal;
