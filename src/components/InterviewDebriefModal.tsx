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
  verdict: string;
}

const GRADE_STYLES: Readonly<Record<Grade, GradeBadgeStyle>> = {
  S: {
    bg: 'bg-[#181B22]',
    border: 'border-[#D8FF00]',
    text: 'text-[#D8FF00]',
    verdict: 'Outstanding Design',
  },
  A: {
    bg: 'bg-[#181B22]',
    border: 'border-[#22E584]',
    text: 'text-[#22E584]',
    verdict: 'Great Design',
  },
  B: {
    bg: 'bg-[#181B22]',
    border: 'border-[#00E5FF]',
    text: 'text-[#00E5FF]',
    verdict: 'Solid Design',
  },
  C: {
    bg: 'bg-[#181B22]',
    border: 'border-[#FFD000]',
    text: 'text-[#FFD000]',
    verdict: 'Needs Work — Fix Bottlenecks',
  },
  D: {
    bg: 'bg-[#181B22]',
    border: 'border-[#FF6B1A]',
    text: 'text-[#FF6B1A]',
    verdict: 'Underpowered / Fragile',
  },
  F: {
    bg: 'bg-[#1F1116]',
    border: 'border-[#FF2E4C]',
    text: 'text-[#FF2E4C]',
    verdict: 'Goals Missed — Needs Redesign',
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
  displayLabel: string;
  pacelcTag: string;
  capSummary: string;
  badgeClass: string;
  interviewCue: string;
}

const POSTURE_MAP: Readonly<Record<ConsistencyPosture, PostureDetails>> = {
  'CP (Strong ACID)': {
    displayLabel: 'Strict (Zero-Loss)',
    pacelcTag: 'Safety First',
    capSummary: 'Always keeps data exact, even during outages',
    badgeClass: 'border-[#00E5FF] bg-[#090A0D] text-[#00E5FF]',
    interviewCue:
      'Strong data safety using strict database saves. Great for payments and account balances; watch out for your main database getting overloaded by too many reads.',
  },
  'AP (Eventual)': {
    displayLabel: 'Fast (Speed-First)',
    pacelcTag: 'Speed First',
    capSummary: 'Stays online and fast; copies catch up shortly after',
    badgeClass: 'border-[#22E584] bg-[#090A0D] text-[#22E584]',
    interviewCue:
      'High uptime and fast responses using caches, read copies, or queues. Keep an eye on how quickly updates sync so users see their own changes right away.',
  },
  'Hybrid (ACID + Edge)': {
    displayLabel: 'Balanced (Safe + Fast)',
    pacelcTag: 'Safe Saves · Fast Reads',
    capSummary: 'Strict safety for saves + fast edge/cache for reads',
    badgeClass: 'border-[#D8FF00] bg-[#090A0D] text-[#D8FF00]',
    interviewCue:
      'Best-of-both-worlds setup: strict zero-loss protection on important saves and payments while CDNs, caches, and read copies serve reads at super-fast speeds.',
  },
  Degraded: {
    displayLabel: 'Struggling (Issues)',
    pacelcTag: 'Active Issues',
    capSummary: 'Active failures or overload are hurting speed and reliability',
    badgeClass: 'border-[#FF2E4C] bg-[#1F1116] text-[#FF2E4C]',
    interviewCue:
      'Your system is dropping requests or has broken buildings. Add a Firewall or queue to absorb spikes, add backup copies of key buildings, and place a Health Monitor.',
  },
};

const SPOF_REMEDIATION: Readonly<Record<NodeKind, string>> = {
  internet: 'Main traffic entry — protect it with multiple front-door buildings.',
  celebrity_source: 'Viral traffic source — shield with a CDN, Cache, and Fan-Out Workers.',
  dns: 'Pair DNS with quick health checks and multiple front-door targets.',
  cdn: 'Add a second Edge CDN or backup path so images and videos stay fast.',
  gateway: 'Add a second API Gateway & Firewall behind DNS to remove this single failure point.',
  load_balancer: 'Run two Load Balancers behind DNS so traffic keeps flowing if one crashes.',
  app_server: 'Add 2+ App Servers behind a Load Balancer so one crash does not stop your app.',
  ws_gateway: 'Add a second Live Chat Server connected through a shared Message Queue.',
  chunker: 'Add a second File Splitter so big video uploads keep working if one crashes.',
  transcoder: 'Add a second Video Processor pulling jobs from a Message Queue.',
  fanout_worker: 'Run multiple Fan-Out Workers behind a Message Queue to handle viral spikes.',
  queue: 'Add a second Message Queue path so background tasks never stall.',
  cache: 'Add a second Cache (or a Read Replica backup) so the database does not get flooded.',
  sql_db: 'Add a Read Replica or standby database and move repeat reads to a Cache.',
  read_replica: 'Add a second Read Replica so read traffic survives if one goes down.',
  sharded_db: 'Add a second Sharded Database node so data stays reachable if one crashes.',
  object_storage: 'Pair File Storage with an Edge CDN for reads and a queue for uploads.',
  monitor: 'Health monitoring building — make sure your traffic and data buildings also have backups.',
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
      text: 'text-[#22E584]',
      bar: 'bg-[#22E584]',
      badge: 'border-[#22E584] bg-[#090A0D] text-[#22E584]',
      label: 'GREAT',
    };
  }
  if (score >= 74) {
    return {
      text: 'text-[#00E5FF]',
      bar: 'bg-[#00E5FF]',
      badge: 'border-[#00E5FF] bg-[#090A0D] text-[#00E5FF]',
      label: 'SOLID',
    };
  }
  if (score >= 55) {
    return {
      text: 'text-[#FFD000]',
      bar: 'bg-[#FFD000]',
      badge: 'border-[#FFD000] bg-[#090A0D] text-[#FFD000]',
      label: 'WATCH',
    };
  }
  return {
    text: 'text-[#FF2E4C]',
    bar: 'bg-[#FF2E4C]',
    badge: 'border-[#FF2E4C] bg-[#1F1116] text-[#FF2E4C]',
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
      return 'border-[#22E584] bg-[#090A0D] text-[#22E584]';
    case 'stressed':
      return 'border-[#FFD000] bg-[#090A0D] text-[#FFD000]';
    case 'degraded':
      return 'border-[#FF6B1A] bg-[#090A0D] text-[#FF6B1A]';
    case 'down':
      return 'border-[#FF2E4C] bg-[#1F1116] text-[#FF2E4C]';
    case 'repairing':
      return 'border-[#00E5FF] bg-[#090A0D] text-[#00E5FF]';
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
        genericName: 'Single Failure Point',
        remediation: 'Add a backup building behind a Load Balancer or backup path.',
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
        badgeLabel: trafficNodes.length === 0 ? 'NO BUILDINGS' : 'WAITING FOR TRAFFIC',
        badgeClass: 'border-[#282D3A] bg-[#090A0D] text-[#9BA3B4]',
        barClass: 'bg-[#5E6678]',
        verdictText:
          trafficNodes.length === 0
            ? 'Place buildings on the grid to see if your setup can handle a 3× viral traffic spike.'
            : 'Resume the simulation to measure live building load and 3× spike capacity.',
      };
    } else if (telemetry.activeFaults > 0 || telemetry.errorRatePct >= 5) {
      headroom = {
        peak3xQps,
        maxLoadRatio,
        projected3xLoadRatio,
        bottleneckNode,
        bottleneckLabel,
        status: 'overload',
        badgeLabel: 'STRUGGLING NOW',
        badgeClass: 'border-[#FF2E4C] bg-[#1F1116] text-[#FF2E4C]',
        barClass: 'bg-[#FF2E4C]',
        verdictText: `Already dropping requests (${telemetry.errorRatePct.toFixed(1)}% errors) or dealing with broken buildings at normal traffic. Fix ${bottleneckLabel} before a 3× spike.`,
      };
    } else if (projected3xLoadRatio <= 0.85) {
      headroom = {
        peak3xQps,
        maxLoadRatio,
        projected3xLoadRatio,
        bottleneckNode,
        bottleneckLabel,
        status: 'ready',
        badgeLabel: 'READY FOR 3× SPIKE',
        badgeClass: 'border-[#22E584] bg-[#090A0D] text-[#22E584]',
        barClass: 'bg-[#22E584]',
        verdictText: `Easily handles a 3× traffic spike (${Math.round(peak3xQps)} req/s). Your busiest building (${bottleneckLabel}) would only reach ${Math.round(projected3xLoadRatio * 100)}% load.`,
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
        badgeClass: 'border-[#FFD000] bg-[#090A0D] text-[#FFD000]',
        barClass: 'bg-[#FFD000]',
        verdictText: `Close to full capacity during a 3× spike (${Math.round(projected3xLoadRatio * 100)}% expected on ${bottleneckLabel}). Add a backup copy or upgrade it for breathing room.`,
      };
    } else {
      headroom = {
        peak3xQps,
        maxLoadRatio,
        projected3xLoadRatio,
        bottleneckNode,
        bottleneckLabel,
        status: 'overload',
        badgeLabel: 'OVERLOADS AT 3×',
        badgeClass: 'border-[#FF2E4C] bg-[#1F1116] text-[#FF2E4C]',
        barClass: 'bg-[#FF2E4C]',
        verdictText: `${bottleneckLabel} will overload at ${Math.round(projected3xLoadRatio * 100)}% during a 3× spike (${Math.round(peak3xQps)} req/s). Add more buildings here or put a cache or queue in front of it.`,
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

  // Live Plain-English Architecture Findings
  const architectureHighlights = useMemo<
    Array<{ tone: 'good' | 'warn'; text: string }>
  >(() => {
    const notes: Array<{ tone: 'good' | 'warn'; text: string }> = [];
    const hasKind = (k: NodeKind) => deployableNodes.some((n) => n.kind === k);

    if (resolvedSpofs.length === 0 && deployableNodes.length > 0) {
      notes.push({
        tone: 'good',
        text: 'No single failure points detected across your active traffic paths.',
      });
    } else if (resolvedSpofs.length > 0) {
      notes.push({
        tone: 'warn',
        text: `${resolvedSpofs.length} single failure point${resolvedSpofs.length > 1 ? 's' : ''} found — one crash could interrupt traffic.`,
      });
    }

    if (telemetry.cdnOffloadPct >= 50) {
      notes.push({
        tone: 'good',
        text: `Edge CDN is handling ${Math.round(telemetry.cdnOffloadPct)}% of image and video requests before they reach your servers.`,
      });
    } else if (activeMix.static > 0 && !hasKind('cdn')) {
      notes.push({
        tone: 'warn',
        text: 'Images and videos are hitting your main servers directly — add an Edge CDN to speed up delivery and cut data costs.',
      });
    }

    if (telemetry.cacheHitRatePct >= 60) {
      notes.push({
        tone: 'good',
        text: `Cache is serving ${Math.round(telemetry.cacheHitRatePct)}% of repeat reads, protecting your databases from heavy load.`,
      });
    }

    if (activeMix.attack > 0) {
      if (telemetry.totalAttacksLeaked === 0 && hasKind('gateway')) {
        notes.push({
          tone: 'good',
          text: 'API Gateway & Firewall is blocking bot attacks with zero bad traffic getting through.',
        });
      } else {
        notes.push({
          tone: 'warn',
          text: `${telemetry.totalAttacksLeaked} bot attack requests slipped past — place a Firewall / API Gateway near the front.`,
        });
      }
    }

    if (activeMix.payment > 0) {
      if (telemetry.totalPaymentsDropped === 0) {
        notes.push({
          tone: 'good',
          text: 'Safe payment pipeline is holding steady with 0 dropped checkout payments.',
        });
      } else {
        notes.push({
          tone: 'warn',
          text: `${telemetry.totalPaymentsDropped} safe payment requests were dropped — protect your SQL Database with rate limits and enough capacity.`,
        });
      }
    }

    if (activeMix.freight_truck > 0) {
      if (telemetry.chunkedFreightPct >= 80) {
        notes.push({
          tone: 'good',
          text: `File Splitter is breaking up ${Math.round(telemetry.chunkedFreightPct)}% of large video uploads so they don't clog your app servers.`,
        });
      } else {
        notes.push({
          tone: 'warn',
          text: `Only ${Math.round(telemetry.chunkedFreightPct)}% of large video uploads are being split — route big files through a File Splitter and File Storage.`,
        });
      }
    }

    if (hasKind('queue')) {
      notes.push({
        tone: 'good',
        text: 'Message Queue smooths out traffic spikes by holding extra work until servers are ready.',
      });
    }

    return notes.slice(0, 5);
  }, [deployableNodes, resolvedSpofs.length, telemetry, activeMix]);

  // Structured System Report Markdown Summary Generator
  const markdownBrief = useMemo<string>(() => {
    const posture = POSTURE_MAP[telemetry.consistencyPosture];
    const lines: string[] = [
      `# System Report — ${mission.code}: ${mission.title}`,
      '',
      `- **Lesson**: ${mission.subtitle}${mission.companyTag ? ` (${mission.companyTag} Reference)` : ''}`,
      `- **Active Cloud Platform**: ${activeCloudProfile.name}`,
      `- **Overall Grade**: **${telemetry.overallGrade}** (${GRADE_STYLES[telemetry.overallGrade].verdict})`,
      `- **Live Stats**: ${Math.round(envelope.liveQps)} req/s incoming (${Math.round(telemetry.deliveredQps)} req/s handled) | Response Speed Avg ${Math.round(telemetry.p50LatencyMs)}ms / Slowest ${Math.round(telemetry.p99LatencyMs)}ms | Errors ${telemetry.errorRatePct.toFixed(2)}% | Cost $${envelope.liveHourlyCost.toFixed(1)}/hr (Budget $${mission.budgetPerHour}/hr)`,
      '',
      '## 1. System Health Scorecard',
      '',
      '| Pillar | Live Score | Key Signal |',
      '| :--- | :---: | :--- |',
      `| **Reliability** | ${Math.round(telemetry.reliabilityScore)}/100 | Data Safety ${telemetry.durabilityPct.toFixed(1)}%, Active Issues: ${telemetry.activeFaults}, Dropped Payments: ${telemetry.totalPaymentsDropped}, Leaked Bot Attacks: ${telemetry.totalAttacksLeaked} |`,
      `| **Uptime** | ${Math.round(telemetry.availabilityScore)}/100 | **${availabilityStats.pctText}** (${availabilityStats.ninesLabel}) — Est. Downtime **${availabilityStats.downtimeYearText}** (${availabilityStats.downtimeMonthText} budget) |`,
      `| **Scalability** | ${Math.round(telemetry.scalabilityScore)}/100 | Slowest ${Math.round(telemetry.p99LatencyMs)}ms, Cache Hits ${Math.round(telemetry.cacheHitRatePct)}%, CDN Handled ${Math.round(telemetry.cdnOffloadPct)}% |`,
      `| **Simplicity** | ${Math.round(telemetry.maintainabilityScore)}/100 | ${deployableNodes.length} Buildings, ${state.edges.length} Links, ${monitorCount} Health Monitor(s), ${telemetry.repairedCount} Repaired |`,
      '',
      `- **Data Safety vs. Speed Balance**: \`${posture.displayLabel}\` — **${posture.pacelcTag}** (${posture.capSummary}; Sync Delay: ${Math.round(telemetry.replicationLagMs)}ms)`,
      resolvedSpofs.length === 0
        ? `- **Single Failure Point Check**: No Single Failure Points across ${deployableNodes.length} placed buildings.`
        : `- **Single Failure Point Check (${resolvedSpofs.length} Found)**:`,
    ];

    if (resolvedSpofs.length > 0) {
      for (const spof of resolvedSpofs) {
        lines.push(`  - **${spof.displayName}** (${spof.genericName}): ${spof.remediation}`);
      }
    }

    lines.push(
      '',
      '## 2. Scale & Cost Estimates',
      '',
      `- **Daily Request Volume**: **${formatCompactCount(envelope.dailyRequests)} req/day** (\`${Math.round(envelope.liveQps)} req/s × 86,400 s/day\` ≈ ${formatCompactCount(envelope.monthlyRequests)} req/mo)`,
      `- **Daily Data Transfer**: **${formatDataVolumeGB(envelope.totalDailyGB)}/day** from ${envelope.throughputMbps.toFixed(1)} Mbps (${envelope.throughputMBps.toFixed(2)} MB/s) — Est. **${formatDataVolumeGB(envelope.dailyIngressGB)}/day Incoming (${envelope.ingressSharePct}%)** / **${formatDataVolumeGB(envelope.dailyEgressGB)}/day Outgoing (${envelope.egressSharePct}%)**`,
      `- **Cost per 1M Requests**: **${formatUnitCostPerMillion(envelope.costPerMillionRequests)} / 1M req** ($${envelope.liveHourlyCost.toFixed(1)}/hr ≈ ${formatMoney(envelope.monthlyBurn)}/mo)`,
      `- **3× Traffic Spike Check (${Math.round(envelope.headroom.peak3xQps)} req/s)**: **${envelope.headroom.badgeLabel}** — ${envelope.headroom.verdictText}`,
      '',
      '## 3. Cloud Platform & Cost Comparison',
      '',
      '| Cloud Platform | Est. $/hr | Est. $/mo | Speed Diff | Notes |',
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
          ? `${summary.paasBoundaryKinds.length} Add-On Needed`
          : summary.withinBudget
            ? 'Within budget'
            : 'Over budget';
      lines.push(
        `| **${summary.profile.name}**${marker} | $${summary.totalPerHour.toFixed(1)}/hr | ${formatMoney(summary.monthlyCost)}/mo | ${latencyStr} | ${paasNote} |`,
      );
    }

    if (groupedBuildings.length > 0) {
      lines.push(
        '',
        '### Placed Buildings Across Cloud Platforms',
        '',
        '| Building (Qty / Tier) | AWS | GCP | Azure | Vercel + Supabase |',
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
      '## 4. Key Takeaways & Practice Questions',
      '',
      `- **Topic Reference**: ${mission.ddiaReference}`,
      `- **Core Rule of Thumb**: ${mission.interviewRule}`,
      `- **Active Cloud Trade-off (${activeCloudProfile.name})**: ${activeCloudProfile.caveat}`,
    );

    if (mission.staffProbes.length > 0) {
      lines.push('', '### Practice Follow-Up Questions', '');
      for (const probe of mission.staffProbes) {
        lines.push(`- **Q (${probe.ddiaTag})**: ${probe.question}`);
        lines.push(`  - *Sample Answer*: ${probe.staffAnswer}`);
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
      detail: `Data safety ${telemetry.durabilityPct.toFixed(1)}% · ${telemetry.activeFaults} active issue${telemetry.activeFaults === 1 ? '' : 's'} · ${telemetry.totalPaymentsDropped} dropped payments`,
    },
    {
      id: 'availability',
      label: 'Uptime',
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
      detail: `Slowest ${Math.round(telemetry.p99LatencyMs)}ms · Cache ${Math.round(telemetry.cacheHitRatePct)}% · CDN ${Math.round(telemetry.cdnOffloadPct)}%`,
    },
    {
      id: 'maintainability',
      label: 'Simplicity',
      icon: Wrench,
      score: Math.round(clamp(telemetry.maintainabilityScore, 0, 100)),
      detail: `${deployableNodes.length} buildings · ${state.edges.length} links · ${monitorCount} auto-repair${telemetry.repairedCount > 0 ? ` (${telemetry.repairedCount} fixed)` : ''}`,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="interview-debrief-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-0 sm:p-4 lg:p-6"
    >
      {/* Spacious opaque Marathon Swiss architecture audit dossier */}
      <div
        onClick={(event) => event.stopPropagation()}
        className="relative flex h-[100dvh] sm:h-auto sm:max-h-[92dvh] w-full max-w-6xl 2xl:max-w-7xl flex-col overflow-hidden rounded-none sm:rounded-[2px] border-0 sm:border border-[#3D4457] bg-[#111318] shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
      >
        {/* Crisp 2px Marathon signal bar */}
        <div className="h-[2px] w-full shrink-0 marathon-signal-bar" aria-hidden="true" />

        {/* Editorial Header */}
        <header className="flex shrink-0 items-start sm:items-center justify-between gap-2.5 sm:gap-4 border-b border-[#282D3A] bg-[#111318] px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] sm:px-6 sm:py-4 lg:px-8 lg:py-5">
          <div className="flex flex-1 items-center gap-3.5 min-w-0">
            <div className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-[#282D3A] bg-[#181B22] text-[#D8FF00]">
              <Award className="h-5 w-5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1">
                <span className="hidden sm:inline font-mono-tech text-[10px] font-semibold uppercase tracking-[0.18em] text-[#5E6678]">
                  SYSTEM REPORT
                </span>
                <span className="rounded-[2px] border border-[#282D3A] bg-[#181B22] px-2 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.1em] text-[#D8FF00]">
                  {mission.code}
                  {mission.companyTag ? ` · ${mission.companyTag}` : ''}
                </span>
                {/* Compact Inline Grade Badge for narrow mobile screens (< sm) */}
                <span
                  title={`Overall Grade ${telemetry.overallGrade}: ${gradeStyle.verdict}`}
                  className={`inline-flex sm:hidden items-center gap-1 rounded-[2px] border px-2 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.08em] ${gradeStyle.bg} ${gradeStyle.border} ${gradeStyle.text}`}
                >
                  <span>Grade {telemetry.overallGrade}</span>
                </span>
              </div>
              <h2
                id="interview-debrief-title"
                className="truncate font-display text-base sm:text-2xl lg:text-[26px] font-bold uppercase tracking-[-0.015em] text-[#F4F6F9] leading-tight sm:leading-none"
              >
                System Report &amp; Cloud Cost Comparison
              </h2>
              <p className="mt-1 sm:mt-1.5 truncate text-[11.5px] sm:text-[13px] text-[#9BA3B4]">
                {mission.title} — Live setup stats on{' '}
                <span
                  className="font-semibold"
                  style={{ color: activeCloudProfile.badgeColor }}
                >
                  {activeCloudProfile.name}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Overall Grade Box */}
            <div
              className={`hidden sm:flex items-center gap-2.5 rounded-[2px] border px-3.5 py-2 ${gradeStyle.bg} ${gradeStyle.border}`}
            >
              <span className={`font-display text-2xl font-bold leading-none ${gradeStyle.text}`}>
                {telemetry.overallGrade}
              </span>
              <div className="border-l border-[#282D3A] pl-2.5 leading-tight">
                <div className="font-mono-tech text-[9px] uppercase tracking-[0.14em] text-[#5E6678]">
                  Overall Rating
                </div>
                <div className={`text-[11px] font-semibold ${gradeStyle.text}`}>
                  {gradeStyle.verdict}
                </div>
              </div>
            </div>

            {/* Solid Acid Volt Copy Summary CTA (shown md+, footer covers smaller viewports) */}
            <button
              type="button"
              onClick={() => void handleCopyBrief()}
              className={`hidden md:inline-flex items-center gap-1.5 rounded-[2px] border px-4 py-2 font-mono-tech text-[11px] font-bold uppercase tracking-[0.08em] transition-colors duration-150 cursor-pointer active:scale-[0.98] ${
                copied
                  ? 'border-[#22E584] bg-[#22E584] text-[#090A0D]'
                  : 'border-[#D8FF00] bg-[#D8FF00] text-[#090A0D] hover:border-[#E5FF4D] hover:bg-[#E5FF4D]'
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Summary</span>
                </>
              )}
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close System Report"
              className="flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-[2px] border border-[#282D3A] bg-[#181B22] text-[#9BA3B4] transition-colors hover:border-[#F4F6F9] hover:text-[#F4F6F9] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain bg-[#111318]">
          {/* Crisp Live Telemetry Ribbon (1px #282D3A hairlines) inside scroll body for maximum mobile/tablet viewport */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-px border-b border-[#282D3A] bg-[#282D3A]">
            <div className="bg-[#181B22] px-3 py-2.5 sm:px-4 sm:py-3 lg:px-5">
              <div className="font-mono-tech text-[9.5px] uppercase tracking-[0.14em] text-[#5E6678]">
                Incoming / Handled Traffic
              </div>
              <div className="mt-1 font-mono-tech text-[13px] sm:text-sm font-bold text-[#F4F6F9] tabular-nums">
                {Math.round(envelope.liveQps)}
                <span className="text-xs font-normal text-[#9BA3B4]">
                  {' '}
                  / {Math.round(telemetry.deliveredQps)} req/s
                </span>
              </div>
            </div>

            <div className="bg-[#181B22] px-3 py-2.5 sm:px-4 sm:py-3 lg:px-5">
              <div className="font-mono-tech text-[9.5px] uppercase tracking-[0.14em] text-[#5E6678]">
                Response Speed (Avg / Slowest)
              </div>
              <div className="mt-1 font-mono-tech text-[13px] sm:text-sm font-bold text-[#F4F6F9] tabular-nums">
                {Math.round(telemetry.p50LatencyMs)}ms
                <span
                  className={`ml-1.5 text-xs font-semibold ${
                    telemetry.p99LatencyMs <= 120
                      ? 'text-[#22E584]'
                      : telemetry.p99LatencyMs <= 250
                        ? 'text-[#FFD000]'
                        : 'text-[#FF2E4C]'
                  }`}
                >
                  / {Math.round(telemetry.p99LatencyMs)}ms
                </span>
              </div>
            </div>

            <div className="bg-[#181B22] px-3 py-2.5 sm:px-4 sm:py-3 lg:px-5">
              <div className="font-mono-tech text-[9.5px] uppercase tracking-[0.14em] text-[#5E6678]">
                Uptime · Est. Downtime
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono-tech text-[13px] sm:text-sm font-bold text-[#22E584] tabular-nums">
                <span>{availabilityStats.pctText}</span>
                <span className="text-[11px] font-normal text-[#9BA3B4]">
                  ({availabilityStats.downtimeYearText})
                </span>
              </div>
            </div>

            <div className="bg-[#181B22] px-3 py-2.5 sm:px-4 sm:py-3 lg:px-5">
              <div className="font-mono-tech text-[9.5px] uppercase tracking-[0.14em] text-[#5E6678]">
                Errors · Stress Tests Passed
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono-tech text-[13px] sm:text-sm font-bold tabular-nums">
                <span
                  className={
                    telemetry.errorRatePct <= 0.5
                      ? 'text-[#22E584]'
                      : telemetry.errorRatePct <= 2.5
                        ? 'text-[#FFD000]'
                        : 'text-[#FF2E4C]'
                  }
                >
                  {telemetry.errorRatePct.toFixed(2)}%
                </span>
                <span className="text-xs font-normal text-[#9BA3B4]">
                  · {state.chaosSurvivedCount} passed
                </span>
              </div>
            </div>

            <div className="col-span-2 lg:col-span-1 bg-[#181B22] px-3 py-2.5 sm:px-4 sm:py-3 lg:px-5">
              <div className="font-mono-tech text-[9.5px] uppercase tracking-[0.14em] text-[#5E6678]">
                Hourly Cost vs Budget
              </div>
              <div className="mt-1 font-mono-tech text-[13px] sm:text-sm font-bold tabular-nums">
                <span
                  className={
                    envelope.liveHourlyCost <= mission.budgetPerHour
                      ? 'text-[#22E584]'
                      : 'text-[#FFD000]'
                  }
                >
                  ${envelope.liveHourlyCost.toFixed(1)}/hr
                </span>
                <span className="text-xs font-normal text-[#9BA3B4]">
                  {' '}
                  / ${mission.budgetPerHour}
                </span>
              </div>
            </div>
          </div>

          <div className="p-3.5 sm:p-6 lg:p-7 2xl:p-8 space-y-4 sm:space-y-6">
          {/* TOP GRID: DDIA PILLAR SCORECARD (Left) + BACK-OF-THE-ENVELOPE CARD (Right) */}
          <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
            {/* 1. DDIA PILLAR SCORECARD + CAP/PACELC + SPOF AUDIT */}
            <section
              aria-labelledby="ddia-scorecard-heading"
              className="flex flex-col gap-4 rounded-[2px] border border-[#282D3A] bg-[#181B22] p-3.5 sm:p-5 lg:col-span-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[#282D3A]">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#282D3A] bg-[#111318] text-[#D8FF00]">
                    <Gauge className="h-4 w-4" />
                  </div>
                  <div>
                    <h3
                      id="ddia-scorecard-heading"
                      className="font-display text-base font-bold uppercase tracking-[-0.01em] text-[#F4F6F9] leading-none"
                    >
                      System Health Scorecard
                    </h3>
                    <p className="mt-1 font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#5E6678]">
                      Reliability · Uptime · Scalability · Simplicity
                    </p>
                  </div>
                </div>

                {/* Availability Nines + Yearly Downtime Highlight Chip */}
                <div className="flex flex-wrap items-center gap-1.5 rounded-[2px] border border-[#282D3A] bg-[#111318] px-2.5 py-1 font-mono-tech text-[10.5px] text-[#22E584] tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-[#22E584]" />
                  <span className="font-bold">{availabilityStats.ninesLabel}</span>
                  <span className="text-[#3D4457]">·</span>
                  <span className="text-[#F4F6F9]">{availabilityStats.downtimeYearText}</span>
                </div>
              </div>

              {/* 4 Flat Pillar Score Gauges */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {pillars.map((pillar) => {
                  const Icon = pillar.icon;
                  const tone = scoreTone(pillar.score);
                  return (
                    <div
                      key={pillar.id}
                      className="rounded-[2px] border border-[#282D3A] bg-[#111318] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Icon className={`h-3.5 w-3.5 ${tone.text}`} />
                          <span className="font-display text-sm font-bold uppercase tracking-[0.02em] text-[#F4F6F9]">
                            {pillar.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-[2px] border px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-[0.1em] ${tone.badge}`}
                          >
                            {tone.label}
                          </span>
                          <span
                            className={`font-mono-tech text-sm font-bold tabular-nums ${tone.text}`}
                          >
                            {pillar.score}
                            <span className="text-[10px] font-normal text-[#5E6678]">
                              /100
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-[2px] border border-[#282D3A] bg-[#090A0D]">
                        <div
                          className={`h-full transition-all duration-300 ${tone.bar}`}
                          style={{ width: `${pillar.score}%` }}
                        />
                      </div>

                      <p className="mt-2 text-[11px] leading-snug text-[#9BA3B4]">
                        {pillar.detail}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Data Safety vs. Speed Balance Banner */}
              <div className="rounded-[2px] border border-[#282D3A] bg-[#111318] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-[#D8FF00]" />
                    <span className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] text-[#F4F6F9]">
                      Data Safety vs. Speed Balance
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-[2px] border px-2 py-0.5 font-mono-tech text-[10px] font-bold ${postureDetails.badgeClass}`}
                    >
                      {postureDetails.displayLabel}
                    </span>
                    <span className="rounded-[2px] border border-[#282D3A] bg-[#181B22] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#F4F6F9]">
                      {postureDetails.pacelcTag}
                    </span>
                  </div>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[#9BA3B4]">
                  {postureDetails.interviewCue}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-3 border-t border-[#282D3A] pt-2.5 font-mono-tech text-[10.5px] text-[#5E6678] tabular-nums">
                  <span>
                    <strong className="text-[#F4F6F9]">Balance:</strong>{' '}
                    {postureDetails.capSummary}
                  </span>
                  <span>
                    <strong className="text-[#F4F6F9]">Sync Delay:</strong>{' '}
                    {Math.round(telemetry.replicationLagMs)}ms
                  </span>
                  <span>
                    <strong className="text-[#F4F6F9]">Monthly Downtime Budget:</strong>{' '}
                    {availabilityStats.downtimeMonthText}
                  </span>
                </div>
              </div>

              {/* Flat Single Failure Point Check Cards */}
              <div className="rounded-[2px] border border-[#282D3A] bg-[#111318] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {resolvedSpofs.length === 0 ? (
                      <ShieldCheck className="h-4 w-4 text-[#22E584]" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-[#FF2E4C]" />
                    )}
                    <h4 className="font-mono-tech text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#F4F6F9]">
                      Single Failure Point Check
                    </h4>
                  </div>

                  {deployableNodes.length === 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#282D3A] bg-[#181B22] px-2.5 py-0.5 font-mono-tech text-[10px] font-semibold uppercase text-[#9BA3B4]">
                      No Buildings Placed
                    </span>
                  ) : resolvedSpofs.length === 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#22E584] px-2.5 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.1em] text-[#090A0D]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      No Single Failure Points
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#FF2E4C] px-2.5 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.1em] text-[#090A0D]">
                      <AlertTriangle className="h-3 w-3" />
                      {resolvedSpofs.length} Single Failure Point{resolvedSpofs.length === 1 ? '' : 's'}
                    </span>
                  )}
                </div>

                {deployableNodes.length === 0 ? (
                  <p className="mt-2 text-xs text-[#9BA3B4]">
                    Place buildings on the grid to run a live single failure point check.
                  </p>
                ) : resolvedSpofs.length === 0 ? (
                  <p className="mt-2 text-xs leading-relaxed text-[#9BA3B4]">
                    Backup check passed across all {deployableNodes.length} placed building
                    {deployableNodes.length === 1 ? '' : 's'}. Key traffic paths can survive a single building crash without going offline.
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2 lg:max-h-[200px] lg:overflow-y-auto lg:pr-1">
                    {resolvedSpofs.map((spof) => (
                      <div
                        key={spof.key}
                        className="rounded-[2px] border border-[#3D2028] border-l-[2px] border-l-[#FF2E4C] bg-[#1A1014] px-3 py-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="h-2 w-2 shrink-0 rounded-[1px] bg-[#FF2E4C]" />
                            <span className="truncate font-display text-sm font-bold uppercase tracking-[0.01em] text-[#F4F6F9]">
                              {spof.displayName}
                            </span>
                            {spof.displayName !== spof.genericName && (
                              <span className="hidden sm:inline rounded-[2px] border border-[#282D3A] bg-[#111318] px-1.5 py-0.5 font-mono-tech text-[9.5px] text-[#9BA3B4]">
                                {spof.genericName}
                              </span>
                            )}
                          </div>
                          {spof.node && (
                            <div className="flex items-center gap-1.5 shrink-0 font-mono-tech text-[10px] tabular-nums">
                              <span className="rounded-[2px] border border-[#282D3A] bg-[#111318] px-1.5 py-0.5 text-[#F4F6F9]">
                                T{spof.node.tier}
                              </span>
                              <span className="text-[#9BA3B4]">
                                {Math.round(spof.node.loadRatio * 100)}% load
                              </span>
                              <span
                                className={`rounded-[2px] border px-1.5 py-0.5 uppercase font-semibold ${statusPillClasses(spof.node.status)}`}
                              >
                                {spof.node.status}
                              </span>
                            </div>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-[#9BA3B4]">
                          <span className="font-mono-tech font-bold uppercase text-[#FFD000]">
                            Fix:
                          </span>{' '}
                          {spof.remediation}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* 2. SCALE & COST ESTIMATES */}
            <section
              aria-labelledby="envelope-estimation-heading"
              className="flex flex-col gap-3.5 rounded-[2px] border border-[#282D3A] bg-[#181B22] p-3.5 sm:p-5 lg:col-span-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[#282D3A]">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border border-[#282D3A] bg-[#111318] text-[#00E5FF]">
                    <Calculator className="h-4 w-4" />
                  </div>
                  <div>
                    <h3
                      id="envelope-estimation-heading"
                      className="font-display text-base font-bold uppercase tracking-[-0.01em] text-[#F4F6F9] leading-none"
                    >
                      Scale &amp; Cost Estimates
                    </h3>
                    <p className="mt-1 font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#5E6678]">
                      Live Traffic, Data &amp; Cost Projections
                    </p>
                  </div>
                </div>

                <span className="rounded-[2px] border border-[#282D3A] bg-[#111318] px-2 py-0.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#D8FF00]">
                  Live
                </span>
              </div>

              {/* Metric 1: Daily Volume */}
              <div className="rounded-[2px] border border-[#282D3A] bg-[#111318] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <span className="font-mono-tech text-[10px] uppercase tracking-[0.1em] text-[#5E6678]">
                    Daily Request Volume
                  </span>
                  <span className="font-mono-tech text-[10px] text-[#00E5FF] tabular-nums">
                    {Math.round(envelope.liveQps)} req/s × 86,400s
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                  <span className="font-display text-xl sm:text-[26px] font-bold text-[#F4F6F9] tabular-nums leading-none">
                    {formatCompactCount(envelope.dailyRequests)}
                    <span className="ml-1.5 font-mono-tech text-xs font-normal text-[#9BA3B4]">
                      req/day
                    </span>
                  </span>
                  <span className="font-mono-tech text-[11px] text-[#9BA3B4] tabular-nums">
                    ≈ {formatCompactCount(envelope.monthlyRequests)}/mo
                  </span>
                </div>
                {envelope.liveQps === 0 && envelope.configuredQps > 0 && (
                  <p className="mt-1.5 font-mono-tech text-[10px] text-[#FFD000]">
                    Lesson traffic set to {Math.round(envelope.configuredQps)} req/s (
                    {formatCompactCount(envelope.configuredQps * SECONDS_PER_DAY)} req/day)
                  </p>
                )}
              </div>

              {/* Metric 2: Daily Incoming / Outgoing Data */}
              <div className="rounded-[2px] border border-[#282D3A] bg-[#111318] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <span className="font-mono-tech text-[10px] uppercase tracking-[0.1em] text-[#5E6678]">
                    Est. Daily Data (Incoming / Outgoing)
                  </span>
                  <span className="font-mono-tech text-[10px] text-[#00E5FF] tabular-nums">
                    {envelope.throughputMbps.toFixed(1)} Mbps ({envelope.throughputMBps.toFixed(1)} MB/s)
                  </span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                  <span className="font-display text-xl sm:text-[26px] font-bold text-[#F4F6F9] tabular-nums leading-none">
                    {formatDataVolumeGB(envelope.totalDailyGB)}
                    <span className="ml-1.5 font-mono-tech text-xs font-normal text-[#9BA3B4]">
                      /day total
                    </span>
                  </span>
                  <span className="font-mono-tech text-[11px] text-[#9BA3B4] tabular-nums">
                    {formatDataVolumeGB(envelope.totalDailyGB * 30)}/mo
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <div className="rounded-[2px] border border-[#282D3A] bg-[#181B22] px-2.5 py-1.5">
                    <div className="font-mono-tech text-[9.5px] uppercase tracking-[0.08em] text-[#5E6678]">
                      Incoming ({envelope.ingressSharePct}%)
                    </div>
                    <div className="font-mono-tech text-xs font-bold text-[#FF6B1A] tabular-nums">
                      {formatDataVolumeGB(envelope.dailyIngressGB)}/day
                    </div>
                  </div>
                  <div className="rounded-[2px] border border-[#282D3A] bg-[#181B22] px-2.5 py-1.5">
                    <div className="font-mono-tech text-[9.5px] uppercase tracking-[0.08em] text-[#5E6678]">
                      Outgoing ({envelope.egressSharePct}%)
                    </div>
                    <div className="font-mono-tech text-xs font-bold text-[#00E5FF] tabular-nums">
                      {formatDataVolumeGB(envelope.dailyEgressGB)}/day
                    </div>
                  </div>
                </div>
              </div>

              {/* Metric 3: Cost per 1M Requests */}
              <div className="rounded-[2px] border border-[#282D3A] bg-[#111318] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <span className="font-mono-tech text-[10px] uppercase tracking-[0.1em] text-[#5E6678]">
                    Cost per 1M Requests
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-mono-tech text-[10px] text-[#22E584] tabular-nums">
                    <DollarSign className="h-3 w-3" />
                    {envelope.liveHourlyCost.toFixed(1)}/hr cost
                  </span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                  <span className="font-display text-xl sm:text-[26px] font-bold text-[#F4F6F9] tabular-nums leading-none">
                    {formatUnitCostPerMillion(envelope.costPerMillionRequests)}
                    <span className="ml-1.5 font-mono-tech text-xs font-normal text-[#9BA3B4]">
                      / 1M req
                    </span>
                  </span>
                  <span className="font-mono-tech text-[11px] text-[#9BA3B4] tabular-nums">
                    {formatMoney(envelope.monthlyBurn)}/mo est.
                  </span>
                </div>

                <p className="mt-1.5 font-mono-tech text-[10px] text-[#5E6678] tabular-nums">
                  Formula: ${envelope.liveHourlyCost.toFixed(1)}/hr ÷{' '}
                  {formatCompactCount(envelope.hourlyRequests)} req/hr × 1M
                </p>
              </div>

              {/* Metric 4: 3x Traffic Spike Check */}
              <div className="flex-1 rounded-[2px] border border-[#282D3A] bg-[#111318] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <div className="flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-[#D8FF00]" />
                    <span className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.1em] text-[#F4F6F9]">
                      3× Traffic Spike Check ({Math.round(envelope.headroom.peak3xQps)} req/s)
                    </span>
                  </div>
                  <span
                    className={`rounded-[2px] border px-2 py-0.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.1em] ${envelope.headroom.badgeClass}`}
                  >
                    {envelope.headroom.badgeLabel}
                  </span>
                </div>

                {/* Flat Headroom Gauge with 100% Max Marker */}
                <div className="mt-2.5">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono-tech text-[10px] text-[#5E6678] tabular-nums">
                    <span>
                      Busiest Building Now:{' '}
                      <strong className="text-[#F4F6F9]">{Math.round(currentLoadPct)}%</strong>
                    </span>
                    <span>
                      Expected at 3×:{' '}
                      <strong
                        className={
                          envelope.headroom.status === 'ready'
                            ? 'text-[#22E584]'
                            : envelope.headroom.status === 'marginal'
                              ? 'text-[#FFD000]'
                              : envelope.headroom.status === 'overload'
                                ? 'text-[#FF2E4C]'
                                : 'text-[#9BA3B4]'
                        }
                      >
                        {Math.round(envelope.headroom.projected3xLoadRatio * 100)}%
                      </strong>
                    </span>
                  </div>

                  <div className="relative h-2.5 w-full overflow-hidden rounded-[2px] border border-[#282D3A] bg-[#090A0D]">
                    {/* Projected 3x surge fill */}
                    <div
                      className={`absolute inset-y-0 left-0 opacity-55 transition-all duration-300 ${envelope.headroom.barClass}`}
                      style={{ width: `${projected3xBarPct}%` }}
                    />
                    {/* Current 1x load bar */}
                    <div
                      className="absolute inset-y-0 left-0 bg-[#F4F6F9] transition-all duration-300"
                      style={{ width: `${clamp((currentLoadPct / 150) * 100, 0, 100)}%` }}
                    />
                    {/* 100% max capacity tick */}
                    <div
                      title="100% max capacity"
                      className="absolute inset-y-0 w-[2px] bg-[#D8FF00]"
                      style={{ left: `${saturationMarkPct}%` }}
                    />
                  </div>

                  <div className="mt-1 flex items-center justify-between font-mono-tech text-[9px] text-[#5E6678]">
                    <span>0%</span>
                    <span className="text-[#F4F6F9]">100% Max</span>
                    <span>150%+</span>
                  </div>
                </div>

                <p className="mt-2 text-[11px] leading-snug text-[#9BA3B4]">
                  {envelope.headroom.verdictText}
                </p>

                {envelope.headroom.bottleneckNode && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-[2px] border border-[#282D3A] bg-[#181B22] px-2.5 py-1.5 font-mono-tech text-[10px] text-[#5E6678]">
                    <span>First bottleneck</span>
                    <span className="truncate font-bold text-[#D8FF00]">
                      {envelope.headroom.bottleneckLabel}
                    </span>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* 3. CLOUD PLATFORM & COST COMPARISON TABLE */}
          <section
            aria-labelledby="multi-cloud-heading"
            className="rounded-[2px] border border-[#282D3A] bg-[#181B22] p-3.5 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#282D3A]">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#282D3A] bg-[#111318] text-[#22E584]">
                  <Cloud className="h-4 w-4" />
                </div>
                <div>
                  <h3
                    id="multi-cloud-heading"
                    className="font-display text-base font-bold uppercase tracking-[-0.01em] text-[#F4F6F9] leading-none"
                  >
                    Cloud Platform &amp; Cost Comparison
                  </h3>
                  <p className="mt-1 font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#5E6678]">
                    Your {deployableNodes.length} Placed Building
                    {deployableNodes.length === 1 ? '' : 's'} Compared Side-by-Side Across AWS · GCP · Azure · Vercel + Supabase
                  </p>
                </div>
              </div>

              {state.cloudProvider !== 'generic' && (
                <button
                  type="button"
                  onClick={() => onChangeCloud('generic')}
                  className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#3D4457] bg-[#111318] px-3 py-1.5 font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#F4F6F9] transition-colors hover:border-[#D8FF00] hover:text-[#D8FF00] cursor-pointer"
                >
                  <ArrowRightLeft className="h-3 w-3 text-[#D8FF00]" />
                  <span>Switch to Standard (Universal)</span>
                </button>
              )}
            </div>

            {/* 4-Cloud Executive Comparison Grid */}
            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
              {cloudSummaries.map((summary) => {
                const { profile } = summary;
                const isActive = state.cloudProvider === profile.id;
                const isLowestCost = lowestCostCloudId === profile.id;
                const isLowestLatency = lowestLatencyCloudId === profile.id;

                return (
                  <div
                    key={profile.id}
                    className={`relative flex flex-col justify-between overflow-hidden rounded-[2px] border transition-colors duration-150 ${
                      isActive
                        ? 'border-[#D8FF00] bg-[#111318]'
                        : 'border-[#282D3A] bg-[#111318] hover:border-[#F4F6F9]'
                    }`}
                  >
                    {/* Crisp 2px solid brand top signal bar */}
                    <div
                      className="h-[2px] w-full shrink-0"
                      style={{ backgroundColor: profile.accentHex }}
                      aria-hidden="true"
                    />

                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-[1px]"
                              style={{ backgroundColor: profile.accentHex }}
                            />
                            <h4 className="truncate font-display text-base font-bold uppercase tracking-[-0.01em] text-[#F4F6F9]">
                              {profile.name}
                            </h4>
                          </div>

                          {isActive ? (
                            <span className="shrink-0 rounded-[2px] bg-[#D8FF00] px-2 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-[0.12em] text-[#090A0D]">
                              Active
                            </span>
                          ) : (
                            <span className="shrink-0 rounded-[2px] border border-[#282D3A] bg-[#181B22] px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase text-[#5E6678]">
                              {profile.shortName}
                            </span>
                          )}
                        </div>

                        {/* Value / Speed Badges */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 min-h-[20px]">
                          {isLowestCost && (
                            <span className="rounded-[2px] border border-[#22E584] bg-[#090A0D] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-[0.08em] text-[#22E584]">
                              Lowest Cost
                            </span>
                          )}
                          {isLowestLatency && (
                            <span className="rounded-[2px] border border-[#00E5FF] bg-[#090A0D] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-[0.08em] text-[#00E5FF]">
                              Fastest Edge
                            </span>
                          )}
                          {summary.paasBoundaryKinds.length > 0 && (
                            <span className="rounded-[2px] border border-[#FF6B1A] bg-[#090A0D] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-[0.08em] text-[#FF6B1A]">
                              {summary.paasBoundaryKinds.length} Add-On Needed
                            </span>
                          )}
                        </div>

                        {/* Hourly + Monthly Cost */}
                        <div className="mt-3 flex items-baseline justify-between gap-2 border-y border-[#282D3A] py-2.5">
                          <div>
                            <div className="font-display text-2xl font-bold text-[#F4F6F9] tabular-nums leading-none">
                              ${summary.totalPerHour.toFixed(1)}
                              <span className="font-mono-tech text-xs font-normal text-[#9BA3B4]">
                                /hr
                              </span>
                            </div>
                            <div className="mt-1 font-mono-tech text-[10.5px] text-[#5E6678] tabular-nums">
                              ≈ {formatMoney(summary.monthlyCost)}/mo
                            </div>
                          </div>

                          <div className="text-right font-mono-tech text-[10.5px] tabular-nums">
                            <div
                              className={
                                isActive
                                  ? 'font-bold text-[#D8FF00]'
                                  : summary.deltaPctVsCurrent < -0.5
                                    ? 'font-semibold text-[#22E584]'
                                    : summary.deltaPctVsCurrent > 0.5
                                      ? 'font-semibold text-[#FF6B1A]'
                                      : 'text-[#9BA3B4]'
                              }
                            >
                              {isActive
                                ? 'Current Platform'
                                : `${summary.deltaPctVsCurrent > 0 ? '+' : ''}${summary.deltaPctVsCurrent.toFixed(1)}% vs now`}
                            </div>
                            <div className="text-[10px] text-[#5E6678]">
                              {summary.avgLatencyDeltaMs === 0
                                ? '0ms speed diff'
                                : `${summary.avgLatencyDeltaMs > 0 ? '+' : ''}${summary.avgLatencyDeltaMs.toFixed(1)}ms speed diff`}
                            </div>
                          </div>
                        </div>

                        <p className="mt-2.5 line-clamp-2 text-[11px] leading-relaxed text-[#9BA3B4]">
                          {profile.philosophy}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={isActive}
                        onClick={() => onChangeCloud(profile.id)}
                        className={`mt-3.5 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[2px] border px-3 py-2 font-mono-tech text-[11px] font-bold uppercase tracking-[0.06em] transition-colors duration-150 ${
                          isActive
                            ? 'cursor-default border-[#D8FF00] bg-[#181B22] text-[#D8FF00]'
                            : 'cursor-pointer border-[#3D4457] bg-[#181B22] text-[#F4F6F9] hover:border-[#D8FF00] hover:bg-[#D8FF00] hover:text-[#090A0D] active:scale-[0.98]'
                        }`}
                      >
                        {isActive ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Active: {profile.shortName}</span>
                          </>
                        ) : (
                          <>
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                            <span>Switch to {profile.name}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Building-by-Building Service Translation Matrix */}
            <div className="mt-4 overflow-hidden rounded-[2px] border border-[#282D3A] bg-[#111318]">
              {groupedBuildings.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
                  <Layers className="h-6 w-6 text-[#5E6678]" />
                  <p className="mt-2 text-xs font-semibold text-[#F4F6F9]">
                    No buildings placed on the grid yet.
                  </p>
                  <p className="mt-1 text-[11px] text-[#9BA3B4]">
                    Place a CDN, Firewall, App Server, Cache, or SQL Database to compare real cloud services and costs.
                  </p>
                </div>
              ) : (
                <>
                  {/* Stacked Per-Building Translation Cards (< md): Zero horizontal table fighting on Fold & iPad Mini portrait */}
                  <div className="md:hidden divide-y divide-[#282D3A]">
                    {groupedBuildings.map((row) => {
                      const isExpanded = expandedKind === row.kind;
                      const tierText = formatTierSummary(row.tiers);

                      return (
                        <div key={row.kind} className="bg-[#111318] p-3 sm:p-4">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedKind((prev) =>
                                prev === row.kind ? null : row.kind,
                              )
                            }
                            aria-expanded={isExpanded}
                            className="flex w-full items-start justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-[1px]"
                                  style={{ backgroundColor: row.accentColor }}
                                />
                                <span className="font-display text-sm font-bold uppercase tracking-[0.01em] text-[#F4F6F9]">
                                  {row.name}
                                </span>
                                <span className="rounded-[2px] border border-[#282D3A] bg-[#090A0D] px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#D8FF00] tabular-nums">
                                  ×{row.count}
                                </span>
                                <span className="rounded-[2px] border border-[#282D3A] bg-[#181B22] px-1.5 py-0.5 font-mono-tech text-[9.5px] text-[#9BA3B4]">
                                  {tierText}
                                </span>
                              </div>
                              <div className="mt-1 pl-3.5 text-[10.5px] text-[#5E6678]">
                                {row.ddiaConcept}
                              </div>
                            </div>

                            <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-[#282D3A] bg-[#181B22] px-2 py-1 font-mono-tech text-[9.5px] uppercase tracking-[0.08em] text-[#9BA3B4]">
                              <span>Notes</span>
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5 text-[#D8FF00]" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5 text-[#5E6678]" />
                              )}
                            </span>
                          </button>

                          <div className="mt-3 grid grid-cols-2 gap-2">
                            {comparisonClouds.map((cloud) => {
                              const meta = getNodeDisplayMeta(row.kind, cloud.id);
                              const rowCost = getRowCloudHourlyCost(row, cloud);
                              const isActive = state.cloudProvider === cloud.id;
                              const isBoundary = isPaaSBoundaryService(meta.serviceName);

                              return (
                                <div
                                  key={cloud.id}
                                  className={`rounded-[2px] border p-2.5 ${
                                    isActive
                                      ? 'border-[#D8FF00]/70 bg-[#161922]'
                                      : 'border-[#282D3A] bg-[#181B22]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span
                                        className="h-2 w-2 shrink-0 rounded-[1px]"
                                        style={{ backgroundColor: cloud.accentHex }}
                                      />
                                      <span
                                        className={`truncate font-mono-tech text-[10px] font-bold uppercase tracking-[0.04em] ${
                                          isActive ? 'text-[#D8FF00]' : 'text-[#9BA3B4]'
                                        }`}
                                      >
                                        {cloud.name}
                                      </span>
                                    </div>
                                    {isActive && (
                                      <span className="shrink-0 rounded-[1px] bg-[#D8FF00] px-1 py-[1px] font-mono-tech text-[8px] font-bold uppercase text-[#090A0D]">
                                        NOW
                                      </span>
                                    )}
                                  </div>

                                  <div
                                    className={`mt-1.5 text-[11.5px] font-medium leading-snug break-words ${
                                      isBoundary
                                        ? 'text-[#FF6B1A]'
                                        : isActive
                                          ? 'text-[#F4F6F9]'
                                          : 'text-[#C5CCD9]'
                                    }`}
                                  >
                                    {meta.serviceName}
                                  </div>

                                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono-tech text-[10px] text-[#5E6678] tabular-nums">
                                    <span className="text-[#22E584]">
                                      ${rowCost.toFixed(1)}/hr
                                    </span>
                                    {meta.effectiveLatency > 0 && (
                                      <span>· {meta.effectiveLatency}ms</span>
                                    )}
                                  </div>

                                  {isExpanded && meta.staffNote && (
                                    <p className="mt-2 border-t border-[#282D3A] pt-1.5 text-[10.5px] leading-relaxed text-[#9BA3B4]">
                                      {meta.staffNote}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}

                    {/* Compact Total Hourly Cost Summary (< md) */}
                    <div className="border-t border-[#3D4457] bg-[#181B22] p-3 sm:p-4">
                      <div className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.08em] text-[#F4F6F9]">
                        Total Hourly Cost ({deployableNodes.length} building{deployableNodes.length === 1 ? '' : 's'})
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {cloudSummaries.map((summary) => {
                          const isActive = state.cloudProvider === summary.profile.id;
                          return (
                            <div
                              key={summary.profile.id}
                              className={`rounded-[2px] border px-2.5 py-2 font-mono-tech tabular-nums ${
                                isActive
                                  ? 'border-[#D8FF00]/70 bg-[#1D212B]'
                                  : 'border-[#282D3A] bg-[#111318]'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-[9.5px] font-bold uppercase text-[#9BA3B4]">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-[1px]"
                                  style={{ backgroundColor: summary.profile.accentHex }}
                                />
                                <span className={`truncate ${isActive ? 'text-[#D8FF00]' : ''}`}>
                                  {summary.profile.name}
                                </span>
                              </div>
                              <div className="mt-1 text-xs font-bold text-[#F4F6F9]">
                                ${summary.totalPerHour.toFixed(1)}/hr
                              </div>
                              <div className="text-[10px] text-[#5E6678]">
                                {formatMoney(summary.monthlyCost)}/mo
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Full 5-Column Comparison Table with Sticky First Column (md+) */}
                  <div className="hidden md:block overflow-x-auto overscroll-x-contain">
                    <table className="w-full min-w-[780px] border-collapse text-left">
                      <thead>
                        <tr className="border-b border-[#282D3A] bg-[#181B22] font-mono-tech text-[10px] uppercase tracking-[0.1em] text-[#9BA3B4]">
                          <th className="sticky left-0 z-20 bg-[#181B22] border-r border-[#282D3A] shadow-[1px_0_0_0_#282D3A] px-4 py-2.5 font-bold">
                            Placed Building (Click row for cloud notes)
                          </th>
                          {comparisonClouds.map((cloud) => {
                            const isActive = state.cloudProvider === cloud.id;
                            return (
                              <th
                                key={cloud.id}
                                className={`px-3.5 py-2.5 font-bold ${
                                  isActive ? 'bg-[#1D212B] text-[#D8FF00]' : ''
                                }`}
                              >
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="h-2 w-2 rounded-[1px]"
                                    style={{ backgroundColor: cloud.accentHex }}
                                  />
                                  <span>{cloud.name}</span>
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-[#282D3A] text-xs">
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
                                className="group cursor-pointer transition-colors hover:bg-[#181B22]"
                              >
                                <td className="sticky left-0 z-10 bg-[#111318] group-hover:bg-[#181B22] border-r border-[#282D3A] shadow-[1px_0_0_0_#282D3A] px-4 py-3 align-top transition-colors">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="h-2 w-2 shrink-0 rounded-[1px]"
                                      style={{ backgroundColor: row.accentColor }}
                                    />
                                    <span className="font-display text-sm font-bold uppercase tracking-[0.01em] text-[#F4F6F9]">
                                      {row.name}
                                    </span>
                                    <span className="rounded-[2px] border border-[#282D3A] bg-[#090A0D] px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#D8FF00] tabular-nums">
                                      ×{row.count}
                                    </span>
                                    <span className="rounded-[2px] border border-[#282D3A] bg-[#181B22] px-1.5 py-0.5 font-mono-tech text-[9.5px] text-[#9BA3B4]">
                                      {tierText}
                                    </span>
                                    {isExpanded ? (
                                      <ChevronUp className="ml-auto h-3.5 w-3.5 text-[#D8FF00]" />
                                    ) : (
                                      <ChevronDown className="ml-auto h-3.5 w-3.5 text-[#5E6678]" />
                                    )}
                                  </div>
                                  <div className="mt-0.5 pl-4 text-[10.5px] text-[#5E6678]">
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
                                      className={`px-3.5 py-3 align-top ${
                                        isActive ? 'bg-[#161922]' : ''
                                      }`}
                                    >
                                      <div
                                        className={`font-medium leading-snug ${
                                          isBoundary
                                            ? 'text-[#FF6B1A]'
                                            : isActive
                                              ? 'text-[#F4F6F9]'
                                              : 'text-[#C5CCD9]'
                                        }`}
                                      >
                                        {meta.serviceName}
                                      </div>
                                      <div className="mt-1 flex items-center gap-2 font-mono-tech text-[10px] text-[#5E6678] tabular-nums">
                                        <span className="text-[#22E584]">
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
                                <tr className="bg-[#0D0F14]">
                                  <td colSpan={5} className="px-4 py-3.5">
                                    <div className="mb-2.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.12em] text-[#D8FF00]">
                                      Cloud Platform Notes — {row.name}
                                    </div>
                                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                                      {comparisonClouds.map((cloud) => {
                                        const meta = getNodeDisplayMeta(row.kind, cloud.id);
                                        return (
                                          <div
                                            key={cloud.id}
                                            className="rounded-[2px] border border-[#282D3A] bg-[#181B22] p-3"
                                          >
                                            <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase text-[#F4F6F9]">
                                              <span
                                                className="h-2 w-2 rounded-[1px]"
                                                style={{ backgroundColor: cloud.accentHex }}
                                              />
                                              <span>{cloud.name}</span>
                                            </div>
                                            <div className="mt-1 text-[11px] font-semibold text-[#D8FF00]">
                                              {meta.serviceName}
                                            </div>
                                            <p className="mt-1 text-[11px] leading-relaxed text-[#9BA3B4]">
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
                        <tr className="border-t border-[#3D4457] bg-[#181B22] font-mono-tech text-xs">
                          <td className="sticky left-0 z-10 bg-[#181B22] border-r border-[#282D3A] shadow-[1px_0_0_0_#282D3A] px-4 py-3 font-bold uppercase tracking-[0.08em] text-[#F4F6F9]">
                            Total Hourly Cost ({deployableNodes.length} building{deployableNodes.length === 1 ? '' : 's'})
                          </td>
                          {cloudSummaries.map((summary) => {
                            const isActive = state.cloudProvider === summary.profile.id;
                            return (
                              <td
                                key={summary.profile.id}
                                className={`px-3.5 py-3 tabular-nums ${
                                  isActive ? 'bg-[#1D212B]' : ''
                                }`}
                              >
                                <div className="font-bold text-[#F4F6F9]">
                                  ${summary.totalPerHour.toFixed(1)}/hr
                                </div>
                                <div className="text-[10px] text-[#5E6678]">
                                  {formatMoney(summary.monthlyCost)}/mo
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* 4. KEY FINDINGS & PRACTICE FOLLOW-UP QUESTIONS */}
          <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
            {/* Key Findings & Cloud Trade-Off */}
            <section className="rounded-[2px] border border-[#282D3A] bg-[#181B22] p-3.5 sm:p-5 lg:col-span-5">
              <div className="flex items-center gap-2 pb-3.5 border-b border-[#282D3A]">
                <Sparkles className="h-4 w-4 text-[#D8FF00]" />
                <h3 className="font-display text-base font-bold uppercase tracking-[-0.01em] text-[#F4F6F9]">
                  Key Findings
                </h3>
              </div>

              <div className="mt-3.5 space-y-2">
                {architectureHighlights.map((item, idx) => (
                  <div
                    key={`${item.tone}-${idx}`}
                    className={`flex items-start gap-2 rounded-[2px] border border-l-[2px] px-3 py-2.5 text-xs leading-snug ${
                      item.tone === 'good'
                        ? 'border-[#282D3A] border-l-[#22E584] bg-[#111318] text-[#F4F6F9]'
                        : 'border-[#282D3A] border-l-[#FFD000] bg-[#111318] text-[#F4F6F9]'
                    }`}
                  >
                    {item.tone === 'good' ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#22E584]" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FFD000]" />
                    )}
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>

              {/* Active Cloud Caveat + DDIA Rule */}
              <div className="mt-3.5 space-y-2.5 border-t border-[#282D3A] pt-3.5 text-[11.5px]">
                <div className="rounded-[2px] border border-[#282D3A] bg-[#111318] p-3">
                  <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.12em] text-[#FF6B1A]">
                    <Server className="h-3 w-3" />
                    <span>{activeCloudProfile.name} Watch-Out</span>
                  </div>
                  <p className="mt-1 leading-relaxed text-[#9BA3B4]">
                    {activeCloudProfile.caveat}
                  </p>
                </div>

                <div className="rounded-[2px] border border-[#282D3A] border-l-[2px] border-l-[#D8FF00] bg-[#111318] p-3">
                  <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.12em] text-[#D8FF00]">
                    <BookOpen className="h-3 w-3" />
                    <span>{mission.ddiaReference}</span>
                  </div>
                  <p className="mt-1 leading-relaxed text-[#F4F6F9]">
                    {mission.interviewRule}
                  </p>
                </div>
              </div>
            </section>

            {/* Practice Follow-Up Questions */}
            <section className="rounded-[2px] border border-[#282D3A] bg-[#181B22] p-3.5 sm:p-5 lg:col-span-7">
              <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-[#282D3A]">
                <div className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-[#00E5FF]" />
                  <h3 className="font-display text-base font-bold uppercase tracking-[-0.01em] text-[#F4F6F9]">
                    Practice Follow-Up Questions
                  </h3>
                </div>
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.1em] text-[#5E6678]">
                  {mission.staffProbes.length} question{mission.staffProbes.length === 1 ? '' : 's'}
                </span>
              </div>

              {mission.staffProbes.length === 0 ? (
                <p className="mt-3.5 text-xs text-[#9BA3B4]">
                  Use Copy Summary above to export your live Sandbox design and scale estimates.
                </p>
              ) : (
                <div className="mt-3.5 space-y-2.5">
                  {mission.staffProbes.map((probe, idx) => {
                    const isOpen = openProbeIdx === idx;
                    return (
                      <div
                        key={`${probe.ddiaTag}-${idx}`}
                        className="overflow-hidden rounded-[2px] border border-[#282D3A] bg-[#111318]"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenProbeIdx(isOpen ? null : idx)}
                          aria-expanded={isOpen}
                          className="flex w-full items-start justify-between gap-3 px-3.5 py-3 sm:px-4 text-left transition-colors hover:bg-[#1B1F29] cursor-pointer"
                        >
                          <div className="space-y-1.5 min-w-0">
                            <span className="inline-block rounded-[2px] border border-[#282D3A] bg-[#181B22] px-1.5 py-0.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#D8FF00]">
                              {probe.ddiaTag}
                            </span>
                            <div className="text-xs sm:text-[13px] font-semibold text-[#F4F6F9] leading-snug">
                              {probe.question}
                            </div>
                          </div>
                          {isOpen ? (
                            <ChevronUp className="mt-1 h-4 w-4 shrink-0 text-[#D8FF00]" />
                          ) : (
                            <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-[#5E6678]" />
                          )}
                        </button>

                        {isOpen && (
                          <div className="border-t border-[#282D3A] bg-[#0D0F14] px-4 py-3 text-xs leading-relaxed text-[#9BA3B4]">
                            <span className="mr-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.1em] text-[#22E584]">
                              Sample Answer:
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
        </div>

        {/* Footer Action Bar */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#282D3A] bg-[#111318] px-4 sm:px-6 lg:px-8 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
          <div className="hidden lg:block font-mono-tech text-[10.5px] text-[#5E6678]">
            Press{' '}
            <kbd className="rounded-[2px] border border-[#282D3A] bg-[#181B22] px-1.5 py-0.5 text-[#F4F6F9]">
              Esc
            </kbd>{' '}
            to return to the map · Click any cloud card to switch platforms instantly
          </div>

          <div className="flex w-full sm:w-auto sm:ml-auto lg:ml-0 items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopyBrief()}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[2px] border px-3.5 py-2 font-mono-tech text-[11px] font-bold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                copied
                  ? 'border-[#22E584] bg-[#22E584] text-[#090A0D]'
                  : 'border-[#D8FF00] bg-[#D8FF00] text-[#090A0D] hover:border-[#E5FF4D] hover:bg-[#E5FF4D]'
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                  <span className="sm:hidden">Copy</span>
                  <span className="hidden sm:inline">Copy Summary</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[40px] items-center justify-center rounded-[2px] border border-[#3D4457] bg-[#181B22] px-4 py-2 font-mono-tech text-[11px] font-bold uppercase tracking-[0.06em] text-[#F4F6F9] transition-colors hover:border-[#F4F6F9] hover:bg-[#1E222B] cursor-pointer"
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
