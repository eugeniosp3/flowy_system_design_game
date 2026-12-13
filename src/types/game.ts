export type ThemeMode = 'dark' | 'light';

export type CloudProviderId =
  | 'generic'
  | 'aws'
  | 'gcp'
  | 'azure'
  | 'vercel-supabase';

export type NodeCategory =
  | 'source'
  | 'edge'
  | 'compute'
  | 'async'
  | 'data'
  | 'reliability';

export type NodeKind =
  | 'internet'
  | 'celebrity_source'
  | 'dns'
  | 'cdn'
  | 'gateway'
  | 'load_balancer'
  | 'app_server'
  | 'ws_gateway'
  | 'chunker'
  | 'transcoder'
  | 'fanout_worker'
  | 'queue'
  | 'cache'
  | 'sql_db'
  | 'read_replica'
  | 'shard_router'
  | 'sharded_db'
  | 'object_storage'
  | 'monitor';

export type PacketKind =
  | 'read'
  | 'write'
  | 'static'
  | 'freight_truck'
  | 'chunk'
  | 'realtime'
  | 'celebrity'
  | 'payment'
  | 'attack';

export type NodeHealthStatus =
  | 'healthy'
  | 'stressed'
  | 'degraded'
  | 'down'
  | 'repairing';

export type ConsistencyPosture = 'CP (Strong ACID)' | 'AP (Eventual)' | 'Hybrid (ACID + Edge)' | 'Degraded';

export interface NodeConfig {
  /** Cache TTL / eviction strategy or DB indexing mode */
  cacheStrategy?: 'cache-aside' | 'write-through' | 'read-through';
  storageEngine?: 'b-tree' | 'lsm-tree';
  rateLimitRps?: number;
  shardCount?: number;
  replicationMode?: 'async' | 'sync';
  chunkFactor?: number;
  /** Load balancer OSI layer mode: L7 Application (ALB) vs L4 Network (NLB) */
  lbMode?: 'l7-application' | 'l4-network';
  /** Message broker architecture: transient task queue vs replayable append-only log */
  queueMode?: 'task-queue' | 'event-log';
  /** Sharding strategy: consistent hashing + vnodes vs key-range partitioning */
  shardMode?: 'consistent-hash' | 'key-range';
  /** Shard router deployment style: dedicated proxy (Vitess/Citus/ProxySQL) vs app-side library */
  shardRouterMode?: 'proxy-router' | 'smart-client';
  /** Rate limiter algorithm: token bucket vs sliding window + idempotency */
  gatewayMode?: 'token-bucket' | 'sliding-window';
  /** Compute runtime style: steady stateless containers vs scale-to-zero serverless */
  computeMode?: 'containers' | 'serverless';
  /** Upload splitting strategy: resumable multipart (TUS) vs GOP video frame chunks */
  chunkMode?: 'multipart-tus' | 'gop-video';
}

export interface NodeVariantOption {
  value: string;
  label: string;
  shortTag: string;
  summary: string;
  pros: string[];
  cons: string[];
  bestFor: string;
  simEffect: string;
}

export interface NodeEducationEntry {
  kind: NodeKind;
  headline: string;
  whatIsIt: string;
  whenToUse: string;
  scalingRule: string;
  maxCount: number;
  sweetSpot: string;
  capTitle: string;
  capReason: string;
  recommendedAlternative: string;
  configField?: keyof NodeConfig;
  variantGroupLabel?: string;
  defaultVariant?: string;
  variants?: NodeVariantOption[];
}

export interface CityNode {
  id: string;
  kind: NodeKind;
  gridX: number;
  gridY: number;
  label?: string;
  tier: 1 | 2 | 3;
  locked?: boolean;
  health: number; // 0 - 100
  status: NodeHealthStatus;
  loadRatio: number; // 0 - 2.0 (1.0 = 100% capacity)
  queueDepth: number;
  processedCount: number;
  droppedCount: number;
  blockedCount: number;
  cacheHits: number;
  cacheMisses: number;
  chunksCreated: number;
  repairProgress: number; // 0 - 1 when repairing
  pulseIntensity: number; // 0 - 1 visual flash
  config: NodeConfig;
}

export interface CityEdge {
  id: string;
  from: string;
  to: string;
  /** Live animated load 0-1 */
  utilization: number;
  /** Number of packets currently traversing this conduit */
  activePackets: number;
  /** Whether link is degraded/severed during chaos */
  severed?: boolean;
}

export interface TrafficPacket {
  id: string;
  kind: PacketKind;
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  /** 0.0 to 1.0 along current edge */
  progress: number;
  /** Base speed in edge-units per second */
  speed: number;
  /** Payload size in KB (freight_truck = 4096+, normal = 16-64) */
  payloadKb: number;
  /** Visual cargo crates on freight trucks (e.g., 4) */
  cargoBlocks: number;
  /** Accumulated latency so far (ms) */
  latencyMs: number;
  /** Hop count to prevent infinite loops */
  hops: number;
  /** Has this packet been served / completed? */
  completed?: boolean;
  /** Color override or state */
  cached?: boolean;
  chunked?: boolean;
  originKind?: PacketKind;
}

export interface VisualBurst {
  id: string;
  gridX: number;
  gridY: number;
  kind: 'split' | 'drop' | 'block' | 'repair' | 'fault' | 'cache_hit' | 'complete';
  color: string;
  age: number; // seconds
  maxAge: number; // seconds
  label?: string;
}

export interface NodeCatalogEntry {
  kind: NodeKind;
  category: NodeCategory;
  name: string;
  shortName: string;
  accentColor: string;
  heightUnits: number;
  baseCapacityQps: number;
  baseLatencyMs: number;
  costPerHour: number;
  maxQueue: number;
  description: string;
  ddiaConcept: string;
  /** Which packet kinds this component excels at or terminates */
  handles: PacketKind[];
  /** Suggested downstream kinds for auto-hinting */
  typicalDownstream: NodeKind[];
  isSource?: boolean;
}

export interface CloudServiceMapping {
  serviceName: string;
  shortLabel: string;
  tagline: string;
  costMultiplier: number;
  latencyBonusMs: number;
  staffNote: string;
}

export interface CloudProviderProfile {
  id: CloudProviderId;
  name: string;
  shortName: string;
  badgeColor: string;
  accentHex: string;
  philosophy: string;
  strengths: string[];
  caveat: string;
  services: Record<NodeKind, CloudServiceMapping>;
}

export interface TrafficMix {
  read: number;          // QPS
  write: number;         // QPS
  static: number;        // QPS
  freight_truck: number; // QPS (heavy video/file uploads)
  realtime: number;      // QPS (WebSocket chat/presence)
  celebrity: number;     // QPS (viral hot-key spikes)
  payment: number;       // QPS (strict ACID financial txns)
  attack: number;        // QPS (DDoS / abusive traffic)
}

export type ChaosEventType =
  | 'node_crash'
  | 'celebrity_spike'
  | 'ddos_wave'
  | 'freight_surge'
  | 'region_brownout';

export interface ActiveChaosEvent {
  id: string;
  type: ChaosEventType;
  title: string;
  description: string;
  remainingSeconds: number;
  durationSeconds: number;
  targetNodeId?: string;
}

export interface TelemetryPoint {
  timeSec: number;
  qps: number;
  p99Ms: number;
  availability: number;
  errorRate: number;
}

export interface TelemetrySnapshot {
  elapsedSec: number;
  incomingQps: number;
  deliveredQps: number;
  droppedQps: number;
  blockedAttackQps: number;
  leakedAttackQps: number;
  p50LatencyMs: number;
  p99LatencyMs: number;
  errorRatePct: number;
  availabilityPct: number;
  availabilityNines: string;
  cacheHitRatePct: number;
  cdnOffloadPct: number;
  chunkedFreightPct: number;
  replicationLagMs: number;
  durabilityPct: number;
  throughputMbps: number;
  costPerHour: number;
  // Triangle pillars (0-100)
  reliabilityScore: number;
  availabilityScore: number;
  scalabilityScore: number;
  maintainabilityScore: number;
  overallGrade: 'S' | 'A' | 'B' | 'C' | 'D' | 'F';
  consistencyPosture: ConsistencyPosture;
  spofNodes: string[];
  activeFaults: number;
  repairedCount: number;
  totalCompleted: number;
  totalDropped: number;
  totalPaymentsDropped: number;
  totalAttacksLeaked: number;
  totalTrucksChunked: number;
  totalTrucksJammed: number;
  bottleneckNodeId: string | null;
  history: TelemetryPoint[];
}

export interface ObjectiveContext {
  nodes: CityNode[];
  edges: CityEdge[];
  telemetry: TelemetrySnapshot;
  chaosSurvivedCount: number;
}

export interface MissionObjective {
  id: string;
  label: string;
  detail: string;
  evaluate: (ctx: ObjectiveContext) => {
    passed: boolean;
    currentText: string;
    targetText: string;
  };
}

export interface InterviewProbe {
  question: string;
  staffAnswer: string;
  ddiaTag: string;
}

export interface BlueprintNodeSpec {
  id: string;
  kind: NodeKind;
  gridX: number;
  gridY: number;
  tier?: 1 | 2 | 3;
  locked?: boolean;
  label?: string;
  config?: NodeConfig;
}

export interface BlueprintEdgeSpec {
  from: string;
  to: string;
}

export type MissionAct = 'foundations' | 'scale' | 'staff-boss' | 'sandbox';
export type DifficultyTier = 'Beginner' | 'Mid-Level' | 'Senior' | 'Staff';

export interface MissionDefinition {
  id: string;
  code: string;
  act: MissionAct;
  order: number;
  tier: DifficultyTier;
  title: string;
  subtitle: string;
  companyTag?: string; // e.g., "YouTube", "Meta", "WhatsApp", "Stripe", "Netflix"
  gridCols: number;
  gridRows: number;
  budgetPerHour: number;
  sustainSeconds: number;
  conceptTitle: string;
  conceptBrief: string;
  ddiaReference: string;
  interviewRule: string;
  sqlBoltChecklistTip: string;
  unlockedKinds: NodeKind[];
  traffic: TrafficMix;
  autoChaos?: {
    intervalSec: number;
    types: ChaosEventType[];
  };
  starterNodes: BlueprintNodeSpec[];
  starterEdges: BlueprintEdgeSpec[];
  referenceBlueprint: {
    nodes: BlueprintNodeSpec[];
    edges: BlueprintEdgeSpec[];
  };
  objectives: MissionObjective[];
  hints: string[];
  staffProbes: InterviewProbe[];
}

export type EditorTool =
  | { mode: 'select' }
  | { mode: 'place'; kind: NodeKind }
  | { mode: 'connect'; fromNodeId: string | null }
  | { mode: 'delete' };

export interface DockDragState {
  kind: NodeKind;
  clientX: number;
  clientY: number;
}

export interface SimulationState {
  missionId: string;
  cloudProvider: CloudProviderId;
  nodes: CityNode[];
  edges: CityEdge[];
  packets: TrafficPacket[];
  bursts: VisualBurst[];
  telemetry: TelemetrySnapshot;
  activeChaos: ActiveChaosEvent[];
  chaosSurvivedCount: number;
  /** Elapsed simulation seconds accumulated while edges.length > 0 for auto-chaos scheduling */
  autoChaosElapsedSec?: number;
  running: boolean;
  speed: 1 | 2 | 4;
  sustainProgressSec: number;
  missionComplete: boolean;
  /** Custom traffic override in Sandbox mode */
  sandboxTraffic: TrafficMix;
}

export interface LessonTermCallout {
  term: string;
  plainMeaning: string;
}

export interface LessonGuideBullet {
  /** Crisp scannable point with optional **bold** inline emphasis */
  lead: string;
  /** 1-3 short nested sub-points (analogies, mechanics, takeaways) */
  details?: string[];
}

export interface LessonConfigNote {
  /** Component and setting name to inspect (e.g., "SQL Database · Storage Engine") */
  setting: string;
  /** Plain-English trade-off or experiment prompt */
  consideration: string;
}

export interface LessonGuideContent {
  /** Part 1: Short scannable plain-English summary of everything you need to know */
  guideHeadline: string;
  /** 1-sentence plain-English hook (supports **bold** keywords) */
  guideIntro: string;
  /** Scannable bullets with nested sub-points replacing walls of text */
  guidePoints: LessonGuideBullet[];
  guideParagraphs: string[];
  guideTerms: LessonTermCallout[];
  /** Part 2: The challenge clearly written in plain English */
  challengeSummary: string;
  /** Numbered recipe / lab procedure telling the learner what to build and test */
  labProcedure: string[];
  /** Inspector settings and trade-offs worth thinking about and testing */
  configConsiderations: LessonConfigNote[];
  /** Part 3: Crisp scannable explanation of the solution with important terms called out */
  solutionHeadline: string;
  solutionIntro: string;
  solutionPoints: LessonGuideBullet[];
  solutionParagraphs: string[];
  calledOutTerms: LessonTermCallout[];
  whatsNextTeaser: string;
}

export interface PlaybookTradeoffRow {
  option: string;
  whenItWins: string;
  watchOut: string;
}

export interface PlaybookFailureMode {
  failure: string;
  guardrail: string;
}

export interface PlaybookInterviewQA {
  question: string;
  shortAnswer: string;
  keyPoints: string[];
}

export interface PlaybookSimulatorReality {
  /** What the interactive simulator board simplifies or bundles together */
  boardShows: string;
  /** What the actual production infrastructure looks like under the hood */
  prodReality: string;
  /** The #1 production caveat / gotcha the board hides that teams regret */
  biggestCaveat: string;
}

export interface PlaybookCodeSnippet {
  /** Short title shown in the snippet header (e.g. "Postgres Idempotency + Outbox SQL") */
  title: string;
  /** 5-7 concise lines of real production SQL, config, or pseudocode (<= 74 chars/line) */
  code: string;
}

export interface LessonPlaybook {
  missionId: string;
  code: string;
  title: string;
  subtitle: string;
  pdfFilename: string;
  /** Crisp single-line architecture flow shown in the Page 1 header strip */
  architectureFlow: string;
  /** Multi-line ASCII production anatomy & routing diagram (printed in monospace blueprint card) */
  topologyDiagram: string;
  /** Page 1: Real production config, SQL, or pseudocode illustrating the core mechanism (5-7 lines) */
  realWorldSnippet: PlaybookCodeSnippet;
  /** Explicit "What the Board Simplifies vs. Production Reality" callout */
  simulatorVsProd: PlaybookSimulatorReality;
  /** Page 1 · Section 1: Blunt, myth-busting plain-English mechanics (3-4 bullets) */
  straightAnswer: LessonGuideBullet[];
  /** Page 2 · Section 2: Step-by-step zero-downtime operational & migration runbook (5-6 steps) */
  operationalSteps: LessonGuideBullet[];
  /** Page 2 · Section 3: Workload & config decision matrix (4 rows) */
  tradeoffTable: PlaybookTradeoffRow[];
  /** Page 2 · Concrete back-of-the-envelope numbers & sizing math (3 bullets with bold numbers) */
  capacityMath: string[];
  /** Page 2 · Crisp Staff-level rules of thumb you can recite in interviews (3-4 one-liners) */
  rulesOfThumb: string[];
  /** Page 3 · Section 4: Where this pattern stops & what takes over at extreme scale (3 bullets) */
  scaleBoundaries: LessonGuideBullet[];
  /** Page 3 · Section 5: Real production failure modes & exact guardrails (3 items) */
  failureModes: PlaybookFailureMode[];
  /** Page 3 · Section 6: Deep-dive interview questions with blunt plain-English answers (4 Q&As) */
  interviewQA: PlaybookInterviewQA[];
  /** Page 3 · Punchy 2-sentence Staff-level interview closing soundbite */
  interviewSoundbite: string;
}
