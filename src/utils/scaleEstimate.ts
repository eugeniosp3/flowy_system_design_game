import { NODE_CATALOG } from '../data/nodeCatalog';
import type { NodeKind, SimulationState, TrafficMix } from '../types/game';

export const SECONDS_PER_DAY = 86_400;

export type ScaleWorkloadProfile = 'photo-feed' | 'api-only';

export type ScaleFieldKey =
  | 'dailyUsers'
  | 'requestsPerUserPerDay'
  | 'peakMultiplier'
  | 'readPercent';

export interface ScaleEstimateInput {
  dailyUsers: number;
  requestsPerUserPerDay: number;
  peakMultiplier: number;
  readPercent: number;
  profile?: ScaleWorkloadProfile;
}

export interface ScaleInputDraft {
  dailyUsers: string;
  requestsPerUserPerDay: string;
  peakMultiplier: string;
  readPercent: string;
}

export interface ScaleValidationResult {
  isValid: boolean;
  values: Required<ScaleEstimateInput> | null;
  errors: Partial<Record<ScaleFieldKey, string>>;
  firstError: string | null;
}

export interface ScaleEstimateResult {
  input: Required<ScaleEstimateInput>;
  requestsPerDay: number;
  averageQps: number;
  averageReadQps: number;
  averageWriteQps: number;
  peakQpsExact: number;
  peakQps: number;
  peakReadQps: number;
  peakWriteQps: number;
  averageQpsRounded: number;
  averageReadQpsRounded: number;
  averageWriteQpsRounded: number;
  peakTrafficMix: TrafficMix;
  averageTrafficMix: TrafficMix;
}

export interface ScalePreset {
  id: string;
  label: string;
  description: string;
  input: Required<ScaleEstimateInput>;
}

export type ScaleFeedbackTone = 'info' | 'ok' | 'warn' | 'danger';

export interface ScaleLiveFeedback {
  tone: ScaleFeedbackTone;
  headline: string;
  action: string;
  bottleneckLabel: string | null;
  bottleneckLoadPct: number | null;
}

export const SCALE_INPUT_BOUNDS = {
  dailyUsers: { min: 1, max: 100_000_000 },
  requestsPerUserPerDay: { min: 0.1, max: 10_000 },
  peakMultiplier: { min: 1, max: 50 },
  readPercent: { min: 0, max: 100 },
} as const;

/**
 * Explicit photo-feed split assumptions:
 * - 60% of reads are image/media fetches (`static` -> Edge CDN / Object Storage)
 * - 40% of reads are feed/profile metadata calls (`read` -> App + Cache + DB)
 * - 90% of writes are lightweight metadata saves (`write` -> likes, comments, captions)
 * - 10% of writes are raw photo uploads (`freight_truck` -> File Splitter + Object Storage)
 */
export const PHOTO_FEED_SPLIT = {
  mediaReadShare: 0.6,
  uploadWriteShare: 0.1,
} as const;

/** Default graduation exercise from docs/learning-review.md */
export const DEFAULT_SCALE_INPUT: Readonly<Required<ScaleEstimateInput>> = {
  dailyUsers: 1_000_000,
  requestsPerUserPerDay: 20,
  peakMultiplier: 5,
  readPercent: 90,
  profile: 'photo-feed',
};

export const SCALE_PRESETS: readonly ScalePreset[] = [
  {
    id: 'photo-feed-1m',
    label: '1M Feed',
    description: 'Graduation example: 1M daily users, 20 req/day, 5× peak, 90% reads',
    input: { ...DEFAULT_SCALE_INPUT },
  },
  {
    id: 'photo-feed-2m',
    label: '2× Demand',
    description: 'Twice the graduation demand: 2M daily users, 20 req/day, 5× peak, 90% reads',
    input: {
      dailyUsers: 2_000_000,
      requestsPerUserPerDay: 20,
      peakMultiplier: 5,
      readPercent: 90,
      profile: 'photo-feed',
    },
  },
  {
    id: 'launch-100k',
    label: '100k Start',
    description: 'Early launch scale: 100k daily users, 20 req/day, 3× peak, 80% reads',
    input: {
      dailyUsers: 100_000,
      requestsPerUserPerDay: 20,
      peakMultiplier: 3,
      readPercent: 80,
      profile: 'photo-feed',
    },
  },
];

export const TRAFFIC_MIX_KEYS: readonly (keyof TrafficMix)[] = [
  'read',
  'write',
  'static',
  'freight_truck',
  'realtime',
  'celebrity',
  'payment',
  'attack',
];

export function createDraftFromScaleInput(input: ScaleEstimateInput): ScaleInputDraft {
  return {
    dailyUsers: String(input.dailyUsers),
    requestsPerUserPerDay: String(input.requestsPerUserPerDay),
    peakMultiplier: String(input.peakMultiplier),
    readPercent: String(input.readPercent),
  };
}

function parseNumericDraft(raw: string): number | null {
  const cleaned = raw.trim().replace(/[\s,_]/g, '');
  if (cleaned.length === 0) return null;
  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(cleaned)) {
    return null;
  }
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function ceilWithEpsilon(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.max(1, Math.ceil(value - 1e-9));
}

export function validateScaleDraft(
  draft: ScaleInputDraft,
  profile: ScaleWorkloadProfile = 'photo-feed'
): ScaleValidationResult {
  const errors: Partial<Record<ScaleFieldKey, string>> = {};

  const dailyUsers = parseNumericDraft(draft.dailyUsers);
  if (
    dailyUsers === null ||
    dailyUsers < SCALE_INPUT_BOUNDS.dailyUsers.min ||
    dailyUsers > SCALE_INPUT_BOUNDS.dailyUsers.max
  ) {
    errors.dailyUsers = `Daily users must be between ${formatInt(SCALE_INPUT_BOUNDS.dailyUsers.min)} and ${formatInt(SCALE_INPUT_BOUNDS.dailyUsers.max)}.`;
  }

  const requestsPerUserPerDay = parseNumericDraft(draft.requestsPerUserPerDay);
  if (
    requestsPerUserPerDay === null ||
    requestsPerUserPerDay < SCALE_INPUT_BOUNDS.requestsPerUserPerDay.min ||
    requestsPerUserPerDay > SCALE_INPUT_BOUNDS.requestsPerUserPerDay.max
  ) {
    errors.requestsPerUserPerDay = `Requests/user/day must be between ${SCALE_INPUT_BOUNDS.requestsPerUserPerDay.min} and ${formatInt(SCALE_INPUT_BOUNDS.requestsPerUserPerDay.max)}.`;
  }

  const peakMultiplier = parseNumericDraft(draft.peakMultiplier);
  if (
    peakMultiplier === null ||
    peakMultiplier < SCALE_INPUT_BOUNDS.peakMultiplier.min ||
    peakMultiplier > SCALE_INPUT_BOUNDS.peakMultiplier.max
  ) {
    errors.peakMultiplier = `Peak multiplier must be between ${SCALE_INPUT_BOUNDS.peakMultiplier.min}× and ${SCALE_INPUT_BOUNDS.peakMultiplier.max}×.`;
  }

  const readPercent = parseNumericDraft(draft.readPercent);
  if (
    readPercent === null ||
    readPercent < SCALE_INPUT_BOUNDS.readPercent.min ||
    readPercent > SCALE_INPUT_BOUNDS.readPercent.max
  ) {
    errors.readPercent = `Read % must be between ${SCALE_INPUT_BOUNDS.readPercent.min}% and ${SCALE_INPUT_BOUNDS.readPercent.max}%.`;
  }

  const firstError =
    errors.dailyUsers ??
    errors.requestsPerUserPerDay ??
    errors.peakMultiplier ??
    errors.readPercent ??
    null;

  if (
    firstError !== null ||
    dailyUsers === null ||
    requestsPerUserPerDay === null ||
    peakMultiplier === null ||
    readPercent === null
  ) {
    return {
      isValid: false,
      values: null,
      errors,
      firstError,
    };
  }

  return {
    isValid: true,
    values: {
      dailyUsers: Math.round(dailyUsers),
      requestsPerUserPerDay,
      peakMultiplier,
      readPercent,
      profile,
    },
    errors: {},
    firstError: null,
  };
}

export function buildTrafficMixFromReadWrite(
  readQps: number,
  writeQps: number,
  profile: ScaleWorkloadProfile = 'photo-feed'
): TrafficMix {
  const safeReads = Math.max(0, Math.round(Number.isFinite(readQps) ? readQps : 0));
  const safeWrites = Math.max(0, Math.round(Number.isFinite(writeQps) ? writeQps : 0));

  if (profile === 'api-only') {
    return {
      read: safeReads,
      write: safeWrites,
      static: 0,
      freight_truck: 0,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 0,
    };
  }

  const mediaReads = Math.round(safeReads * PHOTO_FEED_SPLIT.mediaReadShare);
  const apiReads = safeReads - mediaReads;
  const uploadWrites = Math.round(safeWrites * PHOTO_FEED_SPLIT.uploadWriteShare);
  const metadataWrites = safeWrites - uploadWrites;

  return {
    read: apiReads,
    write: metadataWrites,
    static: mediaReads,
    freight_truck: uploadWrites,
    realtime: 0,
    celebrity: 0,
    payment: 0,
    attack: 0,
  };
}

export function computeScaleEstimate(
  rawInput: ScaleEstimateInput
): ScaleEstimateResult {
  const profile: ScaleWorkloadProfile = rawInput.profile ?? 'photo-feed';
  const dailyUsers = Math.min(
    SCALE_INPUT_BOUNDS.dailyUsers.max,
    Math.max(
      SCALE_INPUT_BOUNDS.dailyUsers.min,
      Number.isFinite(rawInput.dailyUsers) ? Math.round(rawInput.dailyUsers) : DEFAULT_SCALE_INPUT.dailyUsers
    )
  );
  const requestsPerUserPerDay = Math.min(
    SCALE_INPUT_BOUNDS.requestsPerUserPerDay.max,
    Math.max(
      SCALE_INPUT_BOUNDS.requestsPerUserPerDay.min,
      Number.isFinite(rawInput.requestsPerUserPerDay)
        ? rawInput.requestsPerUserPerDay
        : DEFAULT_SCALE_INPUT.requestsPerUserPerDay
    )
  );
  const peakMultiplier = Math.min(
    SCALE_INPUT_BOUNDS.peakMultiplier.max,
    Math.max(
      SCALE_INPUT_BOUNDS.peakMultiplier.min,
      Number.isFinite(rawInput.peakMultiplier)
        ? rawInput.peakMultiplier
        : DEFAULT_SCALE_INPUT.peakMultiplier
    )
  );
  const readPercent = Math.min(
    SCALE_INPUT_BOUNDS.readPercent.max,
    Math.max(
      SCALE_INPUT_BOUNDS.readPercent.min,
      Number.isFinite(rawInput.readPercent)
        ? rawInput.readPercent
        : DEFAULT_SCALE_INPUT.readPercent
    )
  );

  const readRatio = readPercent / 100;
  const writeRatio = 1 - readRatio;

  const requestsPerDay = dailyUsers * requestsPerUserPerDay;
  const averageQps = requestsPerDay / SECONDS_PER_DAY;
  const averageReadQps = averageQps * readRatio;
  const averageWriteQps = averageQps * writeRatio;

  // Multiply before dividing so exact integer rates avoid division rounding drift
  const peakQpsExact = (requestsPerDay * peakMultiplier) / SECONDS_PER_DAY;
  const peakQps = ceilWithEpsilon(peakQpsExact);
  const peakReadQps = Math.round(peakQps * readRatio);
  const peakWriteQps = peakQps - peakReadQps;

  const averageQpsRounded = ceilWithEpsilon(averageQps);
  const averageReadQpsRounded = Math.round(averageQpsRounded * readRatio);
  const averageWriteQpsRounded = averageQpsRounded - averageReadQpsRounded;

  return {
    input: {
      dailyUsers,
      requestsPerUserPerDay,
      peakMultiplier,
      readPercent,
      profile,
    },
    requestsPerDay,
    averageQps,
    averageReadQps,
    averageWriteQps,
    peakQpsExact,
    peakQps,
    peakReadQps,
    peakWriteQps,
    averageQpsRounded,
    averageReadQpsRounded,
    averageWriteQpsRounded,
    peakTrafficMix: buildTrafficMixFromReadWrite(peakReadQps, peakWriteQps, profile),
    averageTrafficMix: buildTrafficMixFromReadWrite(
      averageReadQpsRounded,
      averageWriteQpsRounded,
      profile
    ),
  };
}

export function getTotalMixQps(mix: TrafficMix): number {
  let total = 0;
  for (let i = 0; i < TRAFFIC_MIX_KEYS.length; i += 1) {
    const val = mix[TRAFFIC_MIX_KEYS[i]];
    if (Number.isFinite(val) && val > 0) {
      total += val;
    }
  }
  return total;
}

export function isValidTrafficMix(mix: TrafficMix): boolean {
  let total = 0;
  for (let i = 0; i < TRAFFIC_MIX_KEYS.length; i += 1) {
    const val = mix[TRAFFIC_MIX_KEYS[i]];
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
      return false;
    }
    total += val;
  }
  return total > 0;
}

export function trafficMixesEqual(a: TrafficMix, b: TrafficMix): boolean {
  for (let i = 0; i < TRAFFIC_MIX_KEYS.length; i += 1) {
    const key = TRAFFIC_MIX_KEYS[i];
    if (a[key] !== b[key]) {
      return false;
    }
  }
  return true;
}

/**
 * Computes an expanded slider maximum with headroom above high custom/ScaleLab
 * rates so native `<input type="range">` controls never clamp applied values.
 */
export function getExpandedSliderMax(baseMaxQps: number, value: number): number {
  const safeBase = Math.max(10, Math.round(baseMaxQps));
  const safeVal = Math.max(0, Number.isFinite(value) ? value : 0);
  if (safeVal <= safeBase) {
    return safeBase;
  }
  const target = safeVal * 1.25;
  let unit = 50;
  if (target > 25_000) unit = 1_000;
  else if (target > 5_000) unit = 500;
  else if (target > 1_000) unit = 100;
  return Math.max(safeBase, Math.ceil(target / unit) * unit);
}

/**
 * Ensures slider step never causes HTML range step-mismatch snapping on exact
 * applied values (for example 417 or 1,042 req/s).
 */
export function getChannelSliderStep(
  baseMaxQps: number,
  baseStep: number,
  effectiveMax: number,
  currentValue: number
): number {
  const safeVal = Math.max(0, Number.isFinite(currentValue) ? currentValue : 0);
  if (effectiveMax > baseMaxQps) {
    return 1;
  }
  if (baseStep > 1 && safeVal % baseStep !== 0) {
    return 1;
  }
  return Math.max(1, baseStep);
}

export function formatInt(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Math.round(value).toLocaleString('en-US');
}

export function formatQpsDecimal(value: number): string {
  if (!Number.isFinite(value)) return '0.00';
  if (value >= 1000) {
    return value.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  return value.toFixed(2);
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (value >= 1_000_000_000) {
    const b = value / 1_000_000_000;
    return `${Number.isInteger(b) ? b.toFixed(0) : b.toFixed(1)}B`;
  }
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${Number.isInteger(m) ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (value >= 10_000) {
    const k = value / 1_000;
    return `${Number.isInteger(k) ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return formatInt(value);
}

export function formatHourlyCost(costPerHour: number): string {
  if (!Number.isFinite(costPerHour) || costPerHour <= 0) return '$0';
  const rounded = Math.round(costPerHour * 10) / 10;
  return Number.isInteger(rounded) ? `$${rounded}` : `$${rounded.toFixed(1)}`;
}

function getBottleneckSuggestion(kind: NodeKind): string {
  switch (kind) {
    case 'sql_db':
      return 'Offload repeat reads to Memory Cache / Read Replicas, wire CDN to Object Storage, or move heavy writes to a Sharded DB.';
    case 'app_server':
      return 'Add App Servers behind a Load Balancer, or offload media reads to an Edge CDN and uploads to a File Splitter.';
    case 'gateway':
      return 'Add a second API Gateway or raise its rate limit in Node Inspector so peak traffic is not throttled.';
    case 'load_balancer':
      return 'Add a backup Load Balancer or switch to L4 Network mode to raise front-door throughput.';
    case 'cache':
      return 'Upgrade your Memory Cache or add a second Cache node to absorb hot feed reads.';
    case 'cdn':
      return 'Upgrade your Edge CDN or add a second CDN node for heavy media fetches.';
    case 'shard_router':
      return 'Add a second stateless Shard Router behind your App Servers or switch to Smart-Client driver mode to remove the proxy hop.';
    case 'sharded_db':
      return 'Increase shard count or switch to LSM-tree in Node Inspector for higher write throughput.';
    case 'chunker':
    case 'transcoder':
    case 'queue':
      return 'Add parallel upload workers or buffer upload bursts behind a Message Queue.';
    case 'read_replica':
      return 'Add another Read Replica or put a Memory Cache in front of hot read paths.';
    case 'object_storage':
      return 'Add an Edge CDN in front of Object Storage so popular photos are cached near viewers.';
    default:
      return 'Scale or add redundancy to the overloaded tier, then re-check peak uptime and p99 latency.';
  }
}

export function diagnoseScaleLabState(
  state: SimulationState,
  estimate: ScaleEstimateResult | null,
  appliedMode: 'peak' | 'average' | null
): ScaleLiveFeedback {
  const { telemetry } = state;
  const bottleneckNode = telemetry.bottleneckNodeId
    ? state.nodes.find((n) => n.id === telemetry.bottleneckNodeId) ?? null
    : null;
  const bottleneckLabel = bottleneckNode
    ? bottleneckNode.label || NODE_CATALOG[bottleneckNode.kind].name
    : null;
  const bottleneckLoadPct = bottleneckNode
    ? Math.round(bottleneckNode.loadRatio * 100)
    : null;

  if (!state.running) {
    return {
      tone: 'warn',
      headline: 'Simulation paused',
      action: 'Press Play in the top bar to test this traffic mix live.',
      bottleneckLabel,
      bottleneckLoadPct,
    };
  }

  if (state.edges.length === 0) {
    return {
      tone: 'warn',
      headline: 'No path wired yet',
      action: 'Wire Public Internet to a minimal path (App Server -> SQL DB) first, then apply peak load.',
      bottleneckLabel,
      bottleneckLoadPct,
    };
  }

  if (appliedMode && !state.activeChaos.length &&
      telemetry.incomingQps !== getTotalMixQps(state.sandboxTraffic)) {
    return {
      tone: 'info',
      headline: 'Measuring the new traffic',
      action: 'Watch the live rate reach your target before recording a result.',
      bottleneckLabel,
      bottleneckLoadPct,
    };
  }

  if (appliedMode && !state.activeChaos.length && state.sandboxTraffic.freight_truck > 0 &&
      !state.nodes.some(node => node.kind === 'chunker') && telemetry.totalTrucksJammed > 0) {
    return {
      tone: 'warn',
      headline: 'Uploads need a separate path',
      action: 'Wire Gateway → File Splitter → Object Storage. Connect the CDN to that storage too, then check the new result.',
      bottleneckLabel,
      bottleneckLoadPct,
    };
  }

  const hasDownOrRepairing = state.nodes.some(
    (n) => n.status === 'down' || n.status === 'repairing'
  );
  if (state.activeChaos.length > 0 || hasDownOrRepairing) {
    if (telemetry.availabilityPct < 97) {
      return {
        tone: 'danger',
        headline: `Failure dropped uptime to ${telemetry.availabilityPct.toFixed(1)}%`,
        action:
          'Observe which single tier broke, then add backup redundancy or a Health Monitor and retry the drill.',
        bottleneckLabel,
        bottleneckLoadPct,
      };
    }
    return {
      tone: 'ok',
      headline: `Holding ${telemetry.availabilityPct.toFixed(1)}% during failure`,
      action:
        'Check p99 latency and hourly cost against your baseline, then note one alert that would catch this fault.',
      bottleneckLabel,
      bottleneckLoadPct,
    };
  }

  const hasChunker = state.nodes.some(
    (n) => n.kind === 'chunker' && n.status !== 'down'
  );
  const hasUnchunkedJam =
    state.sandboxTraffic.freight_truck > 0 &&
    !hasChunker &&
    telemetry.totalTrucksJammed > 0;

  const isOverloaded =
    (bottleneckNode !== null && bottleneckNode.loadRatio >= 0.95) ||
    telemetry.availabilityPct < 97 ||
    telemetry.p99LatencyMs > 240;

  const isSeverelyOverloaded =
    telemetry.availabilityPct < 95 ||
    (bottleneckNode !== null && bottleneckNode.loadRatio >= 1.15);

  if (hasUnchunkedJam && !isSeverelyOverloaded) {
    return {
      tone: 'warn',
      headline: 'Uploads jamming App Servers',
      action:
        'Not every request is an upload — route heavy uploads through a File Splitter → Object Storage lane.',
      bottleneckLabel,
      bottleneckLoadPct,
    };
  }

  if (isOverloaded) {
    const severe =
      telemetry.availabilityPct < 95 || (bottleneckNode?.loadRatio ?? 0) >= 1.25;
    const uploadNote =
      hasUnchunkedJam &&
      (bottleneckNode?.kind === 'app_server' || bottleneckNode?.kind === 'sql_db')
        ? ' Also split photo uploads via File Splitter → Object Storage.'
        : '';

    if (bottleneckNode && bottleneckLabel && bottleneckLoadPct !== null) {
      return {
        tone: severe ? 'danger' : 'warn',
        headline: `${bottleneckLabel} saturated (${bottleneckLoadPct}% load)`,
        action: `${getBottleneckSuggestion(bottleneckNode.kind)}${uploadNote}`,
        bottleneckLabel,
        bottleneckLoadPct,
      };
    }
    if (telemetry.availabilityPct < 97) {
      return {
        tone: severe ? 'danger' : 'warn',
        headline: `Uptime dropped to ${telemetry.availabilityPct.toFixed(1)}%`,
        action: `Add capacity on the red/stressed tier and re-check uptime and p99 latency.${uploadNote}`,
        bottleneckLabel,
        bottleneckLoadPct,
      };
    }
    return {
      tone: 'warn',
      headline: `Slow tail responses (${Math.round(telemetry.p99LatencyMs)}ms p99)`,
      action: `Add a Memory Cache or Edge CDN to shorten the hottest read paths.${uploadNote}`,
      bottleneckLabel,
      bottleneckLoadPct,
    };
  }

  if (appliedMode === null) {
    return {
      tone: 'info',
      headline: 'Estimate ready to apply',
      action: estimate
        ? `Click Apply Peak (${formatInt(estimate.peakQps)} req/s) to test these assumptions on your system.`
        : 'Fix the invalid input above to calculate and apply a valid traffic mix.',
      bottleneckLabel,
      bottleneckLoadPct,
    };
  }

  if (telemetry.spofNodes.length > 0) {
    const firstSpofId = telemetry.spofNodes[0];
    const spofNode = state.nodes.find((n) => n.id === firstSpofId);
    const spofName = spofNode
      ? spofNode.label || NODE_CATALOG[spofNode.kind].name
      : 'a single server';
    return {
      tone: 'ok',
      headline: `${appliedMode === 'peak' ? 'Peak' : 'Average'} passing — SPOF risk`,
      action: `${spofName} has no backup. Record baseline, then click Lose a Server to see what breaks.`,
      bottleneckLabel,
      bottleneckLoadPct,
    };
  }

  return {
    tone: 'ok',
    headline: `${appliedMode === 'peak' ? 'Peak' : 'Average'} load stable`,
    action:
      'Run Lose a Server to verify failover, then click Apply 2× Peak to test twice the demand without a sample.',
    bottleneckLabel,
    bottleneckLoadPct,
  };
}
