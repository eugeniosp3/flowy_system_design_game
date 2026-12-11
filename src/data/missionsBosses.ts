import type {
  CityEdge,
  CityNode,
  MissionDefinition,
  NodeKind,
} from '../types/game';

const ALL_BUILDABLE_KINDS: NodeKind[] = [
  'dns',
  'cdn',
  'gateway',
  'load_balancer',
  'app_server',
  'ws_gateway',
  'chunker',
  'transcoder',
  'fanout_worker',
  'queue',
  'cache',
  'sql_db',
  'read_replica',
  'sharded_db',
  'object_storage',
  'monitor',
];

function countKind(nodes: CityNode[], kind: NodeKind): number {
  return nodes.filter((n) => n.kind === kind).length;
}

function hasKind(nodes: CityNode[], kind: NodeKind): boolean {
  return nodes.some((n) => n.kind === kind);
}

function hasEdgeBetweenKinds(
  nodes: CityNode[],
  edges: CityEdge[],
  fromKind: NodeKind,
  toKind: NodeKind,
): boolean {
  const kindById = new Map<string, NodeKind>();
  for (const node of nodes) {
    kindById.set(node.id, node.kind);
  }
  return edges.some(
    (edge) =>
      kindById.get(edge.from) === fromKind && kindById.get(edge.to) === toKind,
  );
}

function fmtPct(value: number): string {
  return `${value.toFixed(1)}%`;
}

function fmtMs(value: number): string {
  return `${Math.round(value)}ms`;
}

export const BOSS_AND_SANDBOX_MISSIONS: MissionDefinition[] = [
  // =========================================================================
  // B1 — BUILD YOUTUBE (Staff Boss)
  // =========================================================================
  {
    id: 'boss-youtube',
    code: 'B1',
    act: 'staff-boss',
    order: 10,
    tier: 'Staff',
    title: 'Build YouTube',
    subtitle: 'Global Video Upload, Chunking, DAG Transcoding & Adaptive CDN',
    companyTag: 'YouTube',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: 260,
    sustainSeconds: 4,
    conceptTitle: 'Media Plane vs. Metadata Plane & Async DAG Transcoding',
    conceptBrief:
      'YouTube serves a ~200:1 global read-to-write ratio, yet 4K creator uploads arrive as massive Freight Trucks that will jam ordinary app servers. Decouple the architecture into two planes: route static playback through an Edge CDN (GGC), send raw uploads through Gateway -> Chunker (multipart split) -> Object Storage & Transcode Queue -> DAG Transcoder (HLS/DASH adaptive renditions) -> CDN/Object Storage, and serve video metadata via Load Balancer -> redundant App Servers -> Cache -> Sharded DB.',
    ddiaReference: 'DDIA Ch. 11 (Stream & DAG Pipelines) · Ch. 6 (Metadata Partitioning)',
    interviewRule:
      'Never stream raw multi-GB video uploads through stateless API servers. Split uploads into resumable chunks at the edge, persist to blob storage, and transcode asynchronously via a DAG pipeline.',
    sqlBoltChecklistTip:
      'Back-of-the-envelope: 500 hours of video uploaded/min × multi-bitrate ABR ladder = petabytes/day (Object Storage + Edge CDN), while metadata is ~1 KB/video (Cache + Sharded DB).',
    unlockedKinds: [
      'dns',
      'cdn',
      'gateway',
      'load_balancer',
      'app_server',
      'chunker',
      'transcoder',
      'queue',
      'cache',
      'sql_db',
      'read_replica',
      'sharded_db',
      'object_storage',
      'monitor',
    ],
    traffic: {
      read: 260,
      write: 60,
      static: 420,
      freight_truck: 80,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 60,
    },
    starterNodes: [
      {
        id: 'yt-net',
        kind: 'internet',
        gridX: 0,
        gridY: 4,
        locked: true,
        label: 'Global Viewers & Creators',
      },
    ],
    starterEdges: [],
    referenceBlueprint: {
      nodes: [
        {
          id: 'yt-net',
          kind: 'internet',
          gridX: 0,
          gridY: 4,
          locked: true,
          label: 'Global Viewers & Creators',
        },
        {
          id: 'yt-cdn',
          kind: 'cdn',
          gridX: 3,
          gridY: 1,
          tier: 1,
          label: 'GGC Edge CDN',
        },
        {
          id: 'yt-gw',
          kind: 'gateway',
          gridX: 2,
          gridY: 4,
          tier: 1,
          label: 'API Gateway & WAF',
          config: { rateLimitRps: 700 },
        },
        {
          id: 'yt-chunk',
          kind: 'chunker',
          gridX: 5,
          gridY: 2,
          tier: 1,
          label: 'Resumable Upload Chunker',
          config: { chunkFactor: 4 },
        },
        {
          id: 'yt-q',
          kind: 'queue',
          gridX: 8,
          gridY: 2,
          tier: 1,
          label: 'DAG Transcode Queue',
        },
        {
          id: 'yt-trans1',
          kind: 'transcoder',
          gridX: 10,
          gridY: 0,
          tier: 1,
          label: 'HLS/DASH Transcoder A',
        },
        {
          id: 'yt-trans2',
          kind: 'transcoder',
          gridX: 10,
          gridY: 2,
          tier: 1,
          label: 'HLS/DASH Transcoder B',
        },
        {
          id: 'yt-obj',
          kind: 'object_storage',
          gridX: 12,
          gridY: 2,
          tier: 1,
          label: 'Raw & Encoded Blob Vault',
        },
        {
          id: 'yt-lb',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 6,
          tier: 1,
          label: 'Metadata L7 LB',
        },
        {
          id: 'yt-app1',
          kind: 'app_server',
          gridX: 7,
          gridY: 4,
          tier: 2,
          label: 'Video API Node A',
        },
        {
          id: 'yt-app2',
          kind: 'app_server',
          gridX: 7,
          gridY: 6,
          tier: 2,
          label: 'Video API Node B',
        },
        {
          id: 'yt-app3',
          kind: 'app_server',
          gridX: 7,
          gridY: 8,
          tier: 2,
          label: 'Video API Node C',
        },
        {
          id: 'yt-cache',
          kind: 'cache',
          gridX: 10,
          gridY: 5,
          tier: 1,
          label: 'Video Metadata Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'yt-db',
          kind: 'sharded_db',
          gridX: 12,
          gridY: 6,
          tier: 1,
          label: 'Vitess Metadata Shards',
          config: { shardCount: 8, storageEngine: 'b-tree' },
        },
        {
          id: 'yt-mon',
          kind: 'monitor',
          gridX: 12,
          gridY: 8,
          tier: 1,
          label: 'SRE Telemetry & Healer',
        },
      ],
      edges: [
        { from: 'yt-net', to: 'yt-cdn' },
        { from: 'yt-net', to: 'yt-gw' },
        { from: 'yt-cdn', to: 'yt-obj' },
        { from: 'yt-gw', to: 'yt-chunk' },
        { from: 'yt-chunk', to: 'yt-obj' },
        { from: 'yt-chunk', to: 'yt-q' },
        { from: 'yt-q', to: 'yt-trans1' },
        { from: 'yt-q', to: 'yt-trans2' },
        { from: 'yt-trans1', to: 'yt-obj' },
        { from: 'yt-trans2', to: 'yt-obj' },
        { from: 'yt-gw', to: 'yt-lb' },
        { from: 'yt-lb', to: 'yt-app1' },
        { from: 'yt-lb', to: 'yt-app2' },
        { from: 'yt-lb', to: 'yt-app3' },
        { from: 'yt-app1', to: 'yt-cache' },
        { from: 'yt-app2', to: 'yt-cache' },
        { from: 'yt-app3', to: 'yt-cache' },
        { from: 'yt-app1', to: 'yt-db' },
        { from: 'yt-app2', to: 'yt-db' },
        { from: 'yt-app3', to: 'yt-db' },
        { from: 'yt-cache', to: 'yt-db' },
      ],
    },
    objectives: [
      {
        id: 'yt-avail',
        label: 'Global Playback & Upload Availability',
        detail:
          'Sustain at least 96.0% overall availability across playback, metadata, and creator uploads.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 96 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 96.0%',
        }),
      },
      {
        id: 'yt-pipeline',
        label: 'Multipart Chunking & DAG Transcoding',
        detail:
          'Route Freight Trucks through Chunker -> Object Storage & Queue -> Transcoder with >= 85% chunked.',
        evaluate: ({ nodes, edges, telemetry }) => {
          const wired =
            hasKind(nodes, 'chunker') &&
            hasKind(nodes, 'queue') &&
            hasKind(nodes, 'transcoder') &&
            hasKind(nodes, 'object_storage') &&
            hasEdgeBetweenKinds(nodes, edges, 'queue', 'transcoder');
          const passed = wired && telemetry.chunkedFreightPct >= 85;
          return {
            passed,
            currentText: wired
              ? `${fmtPct(telemetry.chunkedFreightPct)} chunked`
              : 'Pipeline incomplete',
            targetText: 'DAG wired & >= 85%',
          };
        },
      },
      {
        id: 'yt-cdn',
        label: 'Edge CDN Static Video Offload',
        detail:
          'Serve global adaptive bitrate segments from Edge CDN (>= 65% offload).',
        evaluate: ({ nodes, telemetry }) => ({
          passed: hasKind(nodes, 'cdn') && telemetry.cdnOffloadPct >= 65,
          currentText: fmtPct(telemetry.cdnOffloadPct),
          targetText: '>= 65.0%',
        }),
      },
      {
        id: 'yt-metadata',
        label: 'Cached Sharded Metadata Plane',
        detail:
          'Pair Cache + Sharded DB behind stateless API compute and keep p99 latency <= 220ms.',
        evaluate: ({ nodes, telemetry }) => {
          const hasPlane =
            hasKind(nodes, 'cache') &&
            hasKind(nodes, 'sharded_db') &&
            hasKind(nodes, 'app_server');
          return {
            passed:
              hasPlane &&
              telemetry.p99LatencyMs <= 220 &&
              telemetry.totalCompleted > 0,
            currentText: hasPlane
              ? fmtMs(telemetry.p99LatencyMs)
              : 'Missing metadata tier',
            targetText: '<= 220ms',
          };
        },
      },
      {
        id: 'yt-budget',
        label: 'Infrastructure Budget Control',
        detail: 'Keep total hourly burn within $260/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 260,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $260/hr',
        }),
      },
    ],
    hints: [
      'Split traffic at the edge: connect Internet directly to both CDN (for 420 QPS static video segments) and Gateway (to block attacks and dispatch uploads + metadata).',
      'Wire Gateway -> Chunker -> Object Storage AND Chunker -> Queue -> two Transcoders -> Object Storage & CDN so 4K Freight Trucks split cleanly without overwhelming a single encoder.',
      'For video metadata (260 read / 60 write), wire Gateway -> Load Balancer -> 3 App Servers (or Tier 2 compute) -> Cache -> Sharded DB.',
    ],
    staffProbes: [
      {
        question:
          'Why does YouTube transcode a 2-hour 4K creator upload as a parallel GOP-level DAG instead of processing the file sequentially on one worker?',
        staffAnswer:
          'Sequential encoding creates multi-hour publish delays and fragile retries. By splitting on Group-of-Pictures (GOP) keyframes during chunked upload, a DAG orchestrator fans out hundreds of short 4-second segments across preemptible worker fleets simultaneously—generating AV1/VP9/H.264 ladders, audio tracks, thumbnails, and ContentID fingerprints in minutes, while isolating single-chunk retries.',
        ddiaTag: 'DDIA Ch. 11 · DAG Stream & Batch Pipelines',
      },
      {
        question:
          'How does Google Global Cache (GGC) decide which videos live inside ISP-embedded edge servers versus regional PoPs or origin Object Storage?',
        staffAnswer:
          'Video popularity follows a steep Zipf distribution: the top ~5% of trending videos account for >80% of bytes served. GGC places NVMe/RAM appliances directly inside ISP networks to absorb hot segments with sub-10ms RTT, uses regional mid-tier caches for warm catalog videos, and falls back to multi-region Object Storage for cold long-tail uploads via origin shielding.',
        ddiaTag: 'DDIA Ch. 1 · Read-Heavy Scaling & Edge Caching',
      },
      {
        question:
          'A superstar drops a music video and 50 million viewers increment the view counter in 10 minutes. How do you avoid hot-row lock contention in Vitess?',
        staffAnswer:
          'Never execute synchronous UPDATE videos SET views = views + 1 per playback. Emit view events into a partitioned log (Kafka/PubSub), run streaming tumbling-window pre-aggregation (e.g., 5-second batches per video_id) plus async bot/fraud filtering, and flush batched increments to sharded Vitess tables—trading a few seconds of eventual consistency for 10,000x write amplification reduction.',
        ddiaTag: 'DDIA Ch. 6 · Relieving Hot Spots',
      },
    ],
  },

  // =========================================================================
  // B2 — BUILD META / FACEBOOK NEWS FEED (Staff Boss)
  // =========================================================================
  {
    id: 'boss-meta',
    code: 'B2',
    act: 'staff-boss',
    order: 11,
    tier: 'Staff',
    title: 'Build Meta / Facebook News Feed',
    subtitle: 'Hybrid Fan-Out & Celebrity Hot-Key Shield',
    companyTag: 'Meta',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: 280,
    sustainSeconds: 4,
    conceptTitle: 'Hybrid Fan-Out (Push vs. Pull) & Celebrity Hot-Key Shield',
    conceptBrief:
      'The classic Meta/Twitter Staff problem: pushing a regular user post to 500 followers on write (fan-out-on-write via Queue + Fan-Out Worker into precomputed Cache timelines) makes feed reads lightning fast. Yet pushing a 100M-follower celebrity post on write explodes write amplification and triggers hot-key storms! Combine push fan-out for ordinary users with pull-on-read + a Hot-Key Cache Shield (TAO-style) for celebrity spikes, fronted by Edge CDN, WAF Gateways, redundant Feed Mixers, Sharded DB, and an Auto-Healer Monitor.',
    ddiaReference: 'DDIA Ch. 1 (Home Timeline Fan-Out) · Ch. 6 (Skewed Workloads & Hot Keys)',
    interviewRule:
      'Use a hybrid threshold (~10k–100k followers): fan-out-on-write into pre-materialized follower caches for normal users, and merge celebrity posts on read from a replicated hot-key cache.',
    sqlBoltChecklistTip:
      'Watch for power-law skew: 0.01% of accounts generate massive read/write fan-out. Partitioning by user_id alone creates hot shards unless shielded by a hot-key cache + hybrid fan-out engine.',
    unlockedKinds: [
      'dns',
      'cdn',
      'gateway',
      'load_balancer',
      'app_server',
      'fanout_worker',
      'queue',
      'cache',
      'sql_db',
      'read_replica',
      'sharded_db',
      'object_storage',
      'monitor',
    ],
    traffic: {
      read: 340,
      write: 140,
      static: 260,
      freight_truck: 0,
      realtime: 0,
      celebrity: 180,
      payment: 0,
      attack: 80,
    },
    starterNodes: [
      {
        id: 'meta-net',
        kind: 'internet',
        gridX: 0,
        gridY: 3,
        locked: true,
        label: 'Global Social Users',
      },
      {
        id: 'meta-celeb',
        kind: 'celebrity_source',
        gridX: 0,
        gridY: 5,
        locked: true,
        label: 'Mega-Celebrity Spikes',
      },
    ],
    starterEdges: [],
    referenceBlueprint: {
      nodes: [
        {
          id: 'meta-net',
          kind: 'internet',
          gridX: 0,
          gridY: 3,
          locked: true,
          label: 'Global Social Users',
        },
        {
          id: 'meta-celeb',
          kind: 'celebrity_source',
          gridX: 0,
          gridY: 5,
          locked: true,
          label: 'Mega-Celebrity Spikes',
        },
        {
          id: 'meta-cdn',
          kind: 'cdn',
          gridX: 3,
          gridY: 0,
          tier: 1,
          label: 'Feed Media Edge CDN',
        },
        {
          id: 'meta-gw1',
          kind: 'gateway',
          gridX: 2,
          gridY: 3,
          tier: 1,
          label: 'Edge Gateway & WAF A',
          config: { rateLimitRps: 900 },
        },
        {
          id: 'meta-gw2',
          kind: 'gateway',
          gridX: 2,
          gridY: 5,
          tier: 1,
          label: 'Edge Gateway & WAF B',
          config: { rateLimitRps: 900 },
        },
        {
          id: 'meta-lb',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 4,
          tier: 1,
          label: 'Feed L7 Load Balancer',
        },
        {
          id: 'meta-app1',
          kind: 'app_server',
          gridX: 6,
          gridY: 1,
          tier: 2,
          label: 'Feed Mixer API A',
        },
        {
          id: 'meta-app2',
          kind: 'app_server',
          gridX: 6,
          gridY: 3,
          tier: 2,
          label: 'Feed Mixer API B',
        },
        {
          id: 'meta-app3',
          kind: 'app_server',
          gridX: 6,
          gridY: 5,
          tier: 2,
          label: 'Feed Mixer API C',
        },
        {
          id: 'meta-q',
          kind: 'queue',
          gridX: 6,
          gridY: 7,
          tier: 1,
          label: 'Post Ingestion Queue',
        },
        {
          id: 'meta-fan1',
          kind: 'fanout_worker',
          gridX: 9,
          gridY: 6,
          tier: 1,
          label: 'Hybrid Fan-Out Engine A',
        },
        {
          id: 'meta-fan2',
          kind: 'fanout_worker',
          gridX: 9,
          gridY: 8,
          tier: 1,
          label: 'Hybrid Fan-Out Engine B',
        },
        {
          id: 'meta-cache1',
          kind: 'cache',
          gridX: 9,
          gridY: 2,
          tier: 2,
          label: 'TAO Timeline Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'meta-cache2',
          kind: 'cache',
          gridX: 9,
          gridY: 4,
          tier: 2,
          label: 'Celebrity Hot-Key Shield',
          config: { cacheStrategy: 'read-through' },
        },
        {
          id: 'meta-db',
          kind: 'sharded_db',
          gridX: 12,
          gridY: 4,
          tier: 1,
          label: 'Sharded Social Graph DB',
          config: { shardCount: 12, storageEngine: 'lsm-tree' },
        },
        {
          id: 'meta-mon',
          kind: 'monitor',
          gridX: 12,
          gridY: 7,
          tier: 1,
          label: 'Hot-Key Watchdog & Healer',
        },
      ],
      edges: [
        { from: 'meta-net', to: 'meta-cdn' },
        { from: 'meta-net', to: 'meta-gw1' },
        { from: 'meta-net', to: 'meta-gw2' },
        { from: 'meta-celeb', to: 'meta-gw1' },
        { from: 'meta-celeb', to: 'meta-gw2' },
        { from: 'meta-gw1', to: 'meta-lb' },
        { from: 'meta-gw2', to: 'meta-lb' },
        { from: 'meta-lb', to: 'meta-app1' },
        { from: 'meta-lb', to: 'meta-app2' },
        { from: 'meta-lb', to: 'meta-app3' },
        { from: 'meta-app1', to: 'meta-cache1' },
        { from: 'meta-app1', to: 'meta-cache2' },
        { from: 'meta-app2', to: 'meta-cache1' },
        { from: 'meta-app2', to: 'meta-cache2' },
        { from: 'meta-app3', to: 'meta-cache1' },
        { from: 'meta-app3', to: 'meta-cache2' },
        { from: 'meta-app1', to: 'meta-q' },
        { from: 'meta-app2', to: 'meta-q' },
        { from: 'meta-app3', to: 'meta-q' },
        { from: 'meta-q', to: 'meta-fan1' },
        { from: 'meta-q', to: 'meta-fan2' },
        { from: 'meta-fan1', to: 'meta-cache2' },
        { from: 'meta-fan2', to: 'meta-cache2' },
        { from: 'meta-fan1', to: 'meta-db' },
        { from: 'meta-fan2', to: 'meta-db' },
        { from: 'meta-cache1', to: 'meta-db' },
        { from: 'meta-cache2', to: 'meta-db' },
      ],
    },
    objectives: [
      {
        id: 'meta-avail',
        label: 'Feed Availability Under Viral Spikes',
        detail:
          'Maintain >= 96.0% availability while absorbing 180 QPS of celebrity spikes and 80 QPS of attacks.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 96 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 96.0%',
        }),
      },
      {
        id: 'meta-p99',
        label: 'Sub-180ms Feed Read p99 Latency',
        detail:
          'Keep global News Feed p99 latency <= 180ms through edge CDN + dual-tier caching.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.p99LatencyMs <= 180 && telemetry.totalCompleted > 0,
          currentText: fmtMs(telemetry.p99LatencyMs),
          targetText: '<= 180ms',
        }),
      },
      {
        id: 'meta-cache',
        label: 'TAO & Hot-Key Cache Hit Rate',
        detail:
          'Achieve >= 55.0% cache hit rate across timeline and celebrity hot-key caches.',
        evaluate: ({ nodes, telemetry }) => ({
          passed: hasKind(nodes, 'cache') && telemetry.cacheHitRatePct >= 55,
          currentText: fmtPct(telemetry.cacheHitRatePct),
          targetText: '>= 55.0%',
        }),
      },
      {
        id: 'meta-hybrid',
        label: 'Hybrid Fan-Out & Sharded Social Graph',
        detail:
          'Deploy Fan-Out Worker + Message Queue + Sharded DB + Monitor to tame celebrity write amplification.',
        evaluate: ({ nodes }) => {
          const ok =
            hasKind(nodes, 'fanout_worker') &&
            hasKind(nodes, 'queue') &&
            hasKind(nodes, 'sharded_db') &&
            hasKind(nodes, 'monitor');
          return {
            passed: ok,
            currentText: ok ? 'Hybrid topology active' : 'Missing core tier',
            targetText: 'Fan-Out + Queue + Sharded DB + Monitor',
          };
        },
      },
      {
        id: 'meta-budget',
        label: 'Infrastructure Budget Control',
        detail: 'Keep total hourly burn within $280/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 280,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $280/hr',
        }),
      },
    ],
    hints: [
      'Connect BOTH locked sources—Global Social Users AND Mega-Celebrity Spikes—into redundant Edge Gateways so WAF blocks attacks and celebrity spikes enter the controlled plane.',
      'Offload 260 QPS of feed images/thumbnails by wiring Global Social Users directly to an Edge CDN, and size your Feed Mixer App Servers (3x Tier 2) to absorb 480+ QPS of reads and writes.',
      'Combine two Cache nodes (Timeline Cache + Celebrity Hot-Key Shield) with a Queue -> Fan-Out Worker fleet -> Sharded DB pipeline to avoid hot-shard collapse.',
    ],
    staffProbes: [
      {
        question:
          'How does Meta’s TAO (The Associations and Objects) two-tier cache stop a single viral celebrity post from causing a thundering-herd stampede on MySQL shards?',
        staffAnswer:
          'TAO separates caches into regional follower tiers and a single leader tier per MySQL shard. Follower cache misses route through the leader tier, which uses request coalescing (single-flight leases) so 50,000 concurrent misses for the same post trigger only ONE database query; writes pass through the leader and asynchronously broadcast refill/invalidation messages to follower tiers.',
        ddiaTag: 'DDIA Ch. 5 · Leader/Follower Caching & Leases',
      },
      {
        question:
          'If you pull celebrity posts on read, how do you stop 500,000 users reading the same celebrity cache key simultaneously from saturating one Redis/Memcached shard NIC?',
        staffAnswer:
          'Apply key replication / salting (store identical copies under celeb_post:{id}#0..N and pick a random replica on read) plus an L1 in-process cache on each Feed Mixer API node with a short jittered TTL (2–5s). Together these spread hot-key fan-in horizontally across the entire cache and compute fleet without touching the database.',
        ddiaTag: 'DDIA Ch. 6 · Salted Keys for Skewed Reads',
      },
      {
        question:
          'How should the hybrid fan-out threshold adapt when an ordinary creator goes viral overnight and jumps from 2,000 to 2,000,000 followers?',
        staffAnswer:
          'Never hardcode celebrity IDs. Maintain a dynamic author-tier flag updated asynchronously from follower-count streams: once an account crosses the cutoff (e.g., 50k followers), stop pushing new posts to follower timeline lists and add their author_id to the viewer’s pull-on-read celebrity subscription set. Further optimize push fan-out by skipping inactive users who have not opened the app in 14+ days.',
        ddiaTag: 'DDIA Ch. 1 · Dynamic Hybrid Fan-Out',
      },
    ],
  },

  // =========================================================================
  // B3 — BUILD WHATSAPP (Staff Boss)
  // =========================================================================
  {
    id: 'boss-whatsapp',
    code: 'B3',
    act: 'staff-boss',
    order: 12,
    tier: 'Staff',
    title: 'Build WhatsApp',
    subtitle: 'Global Real-Time Chat, WebSockets & Offline Delivery',
    companyTag: 'WhatsApp',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: 260,
    sustainSeconds: 4,
    conceptTitle: 'Stateful WebSocket Fleets, Offline Queues & Snowflake Sharding',
    conceptBrief:
      'Real-time chat breaks stateless HTTP assumptions: 460 QPS of persistent messaging and presence heartbeats require a horizontally scaled, stateful WebSocket Gateway fleet (Erlang/BEAM style) backed by a durable Message Queue for offline delivery and group fan-out, plus a write-optimized LSM-tree Sharded DB partitioned by channel_id and time-ordered Snowflake IDs. Meanwhile, heavy media attachments (voice notes, photos, videos) bypass chat sockets entirely via Chunker -> Object Storage -> Edge CDN, with a Monitor keeping stateful fleets auto-healed.',
    ddiaReference: 'DDIA Ch. 3 (LSM-Trees for Chat Append Logs) · Ch. 6 (Channel Sharding)',
    interviewRule:
      'Separate persistent WebSocket edge gateways from durable message persistence, store user->gateway session mappings in a fast distributed cache, and always offload media blobs out-of-band to Object Storage + CDN.',
    sqlBoltChecklistTip:
      'Why LSM-trees (Cassandra/HBase/ScyllaDB) for chat history? Chat is overwhelmingly append-heavy writes with recent range scans by (channel_id, message_id DESC)—ideal for sequential SSTable flushes.',
    unlockedKinds: [
      'dns',
      'cdn',
      'gateway',
      'load_balancer',
      'app_server',
      'ws_gateway',
      'chunker',
      'queue',
      'cache',
      'sharded_db',
      'object_storage',
      'monitor',
    ],
    traffic: {
      read: 160,
      write: 120,
      static: 120,
      freight_truck: 20,
      realtime: 460,
      celebrity: 0,
      payment: 0,
      attack: 70,
    },
    starterNodes: [
      {
        id: 'wa-net',
        kind: 'internet',
        gridX: 0,
        gridY: 4,
        locked: true,
        label: '2B Mobile Clients',
      },
    ],
    starterEdges: [],
    referenceBlueprint: {
      nodes: [
        {
          id: 'wa-net',
          kind: 'internet',
          gridX: 0,
          gridY: 4,
          locked: true,
          label: '2B Mobile Clients',
        },
        {
          id: 'wa-dns',
          kind: 'dns',
          gridX: 2,
          gridY: 4,
          tier: 1,
          label: 'Geo-DNS Edge Router',
        },
        {
          id: 'wa-cdn',
          kind: 'cdn',
          gridX: 4,
          gridY: 0,
          tier: 1,
          label: 'Encrypted Media CDN',
        },
        {
          id: 'wa-gw',
          kind: 'gateway',
          gridX: 4,
          gridY: 6,
          tier: 1,
          label: 'Edge Firewall & Rate Limit',
          config: { rateLimitRps: 900 },
        },
        {
          id: 'wa-chunk',
          kind: 'chunker',
          gridX: 6,
          gridY: 1,
          tier: 1,
          label: 'Attachment Chunker',
          config: { chunkFactor: 4 },
        },
        {
          id: 'wa-obj',
          kind: 'object_storage',
          gridX: 10,
          gridY: 1,
          tier: 1,
          label: 'E2EE Media Blob Store',
        },
        {
          id: 'wa-ws1',
          kind: 'ws_gateway',
          gridX: 5,
          gridY: 3,
          tier: 1,
          label: 'WS Chat Fleet A',
        },
        {
          id: 'wa-ws2',
          kind: 'ws_gateway',
          gridX: 5,
          gridY: 5,
          tier: 1,
          label: 'WS Chat Fleet B',
        },
        {
          id: 'wa-q',
          kind: 'queue',
          gridX: 8,
          gridY: 4,
          tier: 1,
          label: 'Offline & Group Fanout Bus',
        },
        {
          id: 'wa-lb',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 7,
          tier: 1,
          label: 'Profile & Sync LB',
        },
        {
          id: 'wa-app1',
          kind: 'app_server',
          gridX: 8,
          gridY: 6,
          tier: 2,
          label: 'Auth & Roster API A',
        },
        {
          id: 'wa-app2',
          kind: 'app_server',
          gridX: 8,
          gridY: 8,
          tier: 2,
          label: 'Auth & Roster API B',
        },
        {
          id: 'wa-cache',
          kind: 'cache',
          gridX: 10,
          gridY: 6,
          tier: 1,
          label: 'Presence & Session Map',
          config: { cacheStrategy: 'write-through' },
        },
        {
          id: 'wa-db',
          kind: 'sharded_db',
          gridX: 12,
          gridY: 4,
          tier: 2,
          label: 'LSM Message Shards',
          config: { shardCount: 16, storageEngine: 'lsm-tree' },
        },
        {
          id: 'wa-mon',
          kind: 'monitor',
          gridX: 12,
          gridY: 7,
          tier: 1,
          label: 'Fleet Auto-Healer',
        },
      ],
      edges: [
        { from: 'wa-net', to: 'wa-dns' },
        { from: 'wa-dns', to: 'wa-cdn' },
        { from: 'wa-dns', to: 'wa-ws1' },
        { from: 'wa-dns', to: 'wa-ws2' },
        { from: 'wa-dns', to: 'wa-gw' },
        { from: 'wa-cdn', to: 'wa-obj' },
        { from: 'wa-gw', to: 'wa-chunk' },
        { from: 'wa-lb', to: 'wa-chunk' },
        { from: 'wa-chunk', to: 'wa-obj' },
        { from: 'wa-ws1', to: 'wa-q' },
        { from: 'wa-ws2', to: 'wa-q' },
        { from: 'wa-ws1', to: 'wa-cache' },
        { from: 'wa-ws2', to: 'wa-cache' },
        { from: 'wa-q', to: 'wa-db' },
        { from: 'wa-gw', to: 'wa-lb' },
        { from: 'wa-lb', to: 'wa-app1' },
        { from: 'wa-lb', to: 'wa-app2' },
        { from: 'wa-app1', to: 'wa-cache' },
        { from: 'wa-app2', to: 'wa-cache' },
        { from: 'wa-app1', to: 'wa-db' },
        { from: 'wa-app2', to: 'wa-db' },
        { from: 'wa-cache', to: 'wa-db' },
      ],
    },
    objectives: [
      {
        id: 'wa-avail',
        label: 'Global Real-Time Messaging Availability',
        detail:
          'Sustain >= 96.0% delivery availability across 460 QPS realtime chat, APIs, and media.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 96 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 96.0%',
        }),
      },
      {
        id: 'wa-latency',
        label: 'Low-Latency Real-Time Chat p99',
        detail: 'Keep end-to-end p99 delivery latency <= 150ms.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.p99LatencyMs <= 150 && telemetry.totalCompleted > 0,
          currentText: fmtMs(telemetry.p99LatencyMs),
          targetText: '<= 150ms',
        }),
      },
      {
        id: 'wa-ws-fleet',
        label: 'Redundant WebSocket Fleet & Offline Persistence',
        detail:
          'Run >= 2 WebSocket Gateways feeding a durable Queue + Sharded DB + Auto-Healer Monitor.',
        evaluate: ({ nodes }) => {
          const wsCount = countKind(nodes, 'ws_gateway');
          const ok =
            wsCount >= 2 &&
            hasKind(nodes, 'queue') &&
            hasKind(nodes, 'sharded_db') &&
            hasKind(nodes, 'monitor');
          return {
            passed: ok,
            currentText: `${wsCount} WS nodes${ok ? ' · full stack' : ' · incomplete'}`,
            targetText: '>= 2 WS + Queue + Sharded DB + Monitor',
          };
        },
      },
      {
        id: 'wa-media',
        label: 'Out-of-Band Encrypted Media Pipeline',
        detail:
          'Offload media Freight Trucks via Chunker -> Object Storage + CDN (>= 80% chunked).',
        evaluate: ({ nodes, telemetry }) => {
          const hasMedia =
            hasKind(nodes, 'chunker') &&
            hasKind(nodes, 'object_storage') &&
            hasKind(nodes, 'cdn');
          return {
            passed: hasMedia && telemetry.chunkedFreightPct >= 80,
            currentText: hasMedia
              ? fmtPct(telemetry.chunkedFreightPct)
              : 'Missing media tier',
            targetText: '>= 80.0% chunked',
          };
        },
      },
      {
        id: 'wa-budget',
        label: 'Infrastructure Budget Control',
        detail: 'Keep total hourly burn within $260/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 260,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $260/hr',
        }),
      },
    ],
    hints: [
      'Front traffic with Geo-DNS splitting directly to Edge CDN (static), TWO WebSocket Gateways (460 QPS realtime), and API Gateway (HTTP APIs, uploads, and WAF).',
      'Wire both WS Gateways into a durable Queue -> Tier-2 Sharded DB (LSM-tree) for offline delivery, and into a Cache for fast presence/session lookups.',
      'Route heavy media attachments out-of-band: Gateway -> Chunker -> Object Storage, while two Tier-2 App Servers handle 280 QPS of profile/group sync.',
    ],
    staffProbes: [
      {
        question:
          'User A is connected to ws-gateway-12 while User B is on ws-gateway-47. How do you route messages in <50ms without broadcasting to the entire fleet, and how do you prevent presence storms?',
        staffAnswer:
          'Maintain a lightweight session directory in Redis/in-memory KV mapping user_id -> gateway_node_id (updated via TTL heartbeats). Gateway-12 looks up User B’s host and forwards the envelope directly over an internal gRPC/pub-sub mesh, falling back to the offline inbox queue + APNs/FCM push if absent. Avoid presence storms by querying "last seen/online" lazily only for contacts in the currently open chat screen rather than broadcasting every reconnect to 1,000 friends.',
        ddiaTag: 'DDIA Ch. 11 · Stateful Routing & Event Streams',
      },
      {
        question:
          'Why do distributed chat systems reject client wall-clock timestamps for message ordering, and how do Snowflake IDs plus per-channel sequences solve offline catch-up?',
        staffAnswer:
          'Client clocks drift by seconds or minutes due to NTP skew or manual changes, causing scrambled conversations. Generating 64-bit k-sortable Snowflake IDs (41-bit timestamp | 10-bit worker_id | 12-bit sequence) on the server creates globally unique, roughly time-ordered primary keys, while a per-channel monotonic sequence number (or Lamport clock) guarantees deterministic ordering and lets reconnecting mobile devices request exact missing ranges (seq > last_acked_seq).',
        ddiaTag: 'DDIA Ch. 8 · Unreliable Clocks & Logical Ordering',
      },
      {
        question:
          'How does WhatsApp deliver a 40MB encrypted video to a 256-person group chat without decrypting the payload on servers or uploading 256 copies?',
        staffAnswer:
          'The sender encrypts the media blob ONCE locally using a fresh random 256-bit AES key, uploads the single ciphertext file via chunked HTTP to Object Storage behind a CDN, and sends only the compact media URL + SHA-256 integrity hash + symmetric key encrypted individually per recipient via the Signal Double Ratchet protocol over the WebSocket plane.',
        ddiaTag: 'DDIA Ch. 12 · End-to-End Integrity & Media Offload',
      },
    ],
  },

  // =========================================================================
  // B4 — BUILD STRIPE (Staff Boss)
  // =========================================================================
  {
    id: 'boss-stripe',
    code: 'B4',
    act: 'staff-boss',
    order: 13,
    tier: 'Staff',
    title: 'Build Stripe',
    subtitle: 'Distributed ACID Payment Ledger & Zero-Loss Reliability',
    companyTag: 'Stripe',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: 250,
    sustainSeconds: 5,
    conceptTitle: 'Strong ACID Payments, Idempotency Keys & Transactional Outbox',
    conceptBrief:
      'In global financial infrastructure, losing or double-charging a single payment destroys trust. Here, 160 QPS of ACID payments arrive alongside 120 QPS of fraud/DDoS waves while automated chaos crashes nodes every 9 seconds! Front your fleet with redundant Idempotency & WAF Gateways, redundant Load Balancers and App Servers, Synchronous ACID SQL primaries (replicationMode: sync) paired with a Read Replica for merchant analytics, a Message Queue implementing the Transactional Outbox / Saga pattern for webhooks & settlement, and an Auto-Healer Monitor. Target >= 99.5% durability with zero lost payments!',
    ddiaReference: 'DDIA Ch. 7 (Serializable ACID Transactions) · Ch. 9 (Linearizability & Consensus)',
    interviewRule:
      'Combine client-supplied Idempotency-Keys, an immutable double-entry ACID ledger with synchronous replication (RPO = 0), and the Transactional Outbox pattern to eliminate dual-write bugs.',
    sqlBoltChecklistTip:
      'Why Sync Replication over Async for payments? Async replicas can drop the last 50ms of committed charges during primary failover (RPO > 0). Synchronous quorum commit guarantees zero committed payment loss.',
    unlockedKinds: [
      'dns',
      'gateway',
      'load_balancer',
      'app_server',
      'queue',
      'cache',
      'sql_db',
      'read_replica',
      'monitor',
    ],
    traffic: {
      read: 180,
      write: 90,
      static: 0,
      freight_truck: 0,
      realtime: 0,
      celebrity: 0,
      payment: 160,
      attack: 120,
    },
    autoChaos: {
      intervalSec: 9,
      types: ['node_crash', 'ddos_wave'],
    },
    starterNodes: [
      {
        id: 'st-net',
        kind: 'internet',
        gridX: 0,
        gridY: 4,
        locked: true,
        label: 'Global Checkout APIs',
      },
    ],
    starterEdges: [],
    referenceBlueprint: {
      nodes: [
        {
          id: 'st-net',
          kind: 'internet',
          gridX: 0,
          gridY: 4,
          locked: true,
          label: 'Global Checkout APIs',
        },
        {
          id: 'st-gw1',
          kind: 'gateway',
          gridX: 2,
          gridY: 3,
          tier: 1,
          label: 'Idempotency & WAF A',
          config: { rateLimitRps: 600 },
        },
        {
          id: 'st-gw2',
          kind: 'gateway',
          gridX: 2,
          gridY: 5,
          tier: 1,
          label: 'Idempotency & WAF B',
          config: { rateLimitRps: 600 },
        },
        {
          id: 'st-lb1',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 3,
          tier: 1,
          label: 'Checkout L7 LB A',
        },
        {
          id: 'st-lb2',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 5,
          tier: 1,
          label: 'Checkout L7 LB B',
        },
        {
          id: 'st-app1',
          kind: 'app_server',
          gridX: 7,
          gridY: 2,
          tier: 2,
          label: 'Ledger Service A',
        },
        {
          id: 'st-app2',
          kind: 'app_server',
          gridX: 7,
          gridY: 4,
          tier: 2,
          label: 'Ledger Service B',
        },
        {
          id: 'st-app3',
          kind: 'app_server',
          gridX: 7,
          gridY: 6,
          tier: 2,
          label: 'Ledger Service C',
        },
        {
          id: 'st-sql1',
          kind: 'sql_db',
          gridX: 10,
          gridY: 3,
          tier: 2,
          label: 'ACID Ledger Primary A (Sync)',
          config: { replicationMode: 'sync', storageEngine: 'b-tree' },
        },
        {
          id: 'st-sql2',
          kind: 'sql_db',
          gridX: 10,
          gridY: 5,
          tier: 2,
          label: 'ACID Ledger Primary B (Sync)',
          config: { replicationMode: 'sync', storageEngine: 'b-tree' },
        },
        {
          id: 'st-rep',
          kind: 'read_replica',
          gridX: 12,
          gridY: 2,
          tier: 1,
          label: 'Sync Read Replica',
        },
        {
          id: 'st-q',
          kind: 'queue',
          gridX: 10,
          gridY: 7,
          tier: 1,
          label: 'Transactional Outbox / Saga',
        },
        {
          id: 'st-mon',
          kind: 'monitor',
          gridX: 12,
          gridY: 7,
          tier: 1,
          label: 'Zero-Loss Auto-Healer',
        },
      ],
      edges: [
        { from: 'st-net', to: 'st-gw1' },
        { from: 'st-net', to: 'st-gw2' },
        { from: 'st-gw1', to: 'st-lb1' },
        { from: 'st-gw1', to: 'st-lb2' },
        { from: 'st-gw2', to: 'st-lb1' },
        { from: 'st-gw2', to: 'st-lb2' },
        { from: 'st-lb1', to: 'st-app1' },
        { from: 'st-lb1', to: 'st-app2' },
        { from: 'st-lb1', to: 'st-app3' },
        { from: 'st-lb2', to: 'st-app1' },
        { from: 'st-lb2', to: 'st-app2' },
        { from: 'st-lb2', to: 'st-app3' },
        { from: 'st-app1', to: 'st-sql1' },
        { from: 'st-app1', to: 'st-sql2' },
        { from: 'st-app2', to: 'st-sql1' },
        { from: 'st-app2', to: 'st-sql2' },
        { from: 'st-app3', to: 'st-sql1' },
        { from: 'st-app3', to: 'st-sql2' },
        { from: 'st-app1', to: 'st-rep' },
        { from: 'st-app2', to: 'st-rep' },
        { from: 'st-app3', to: 'st-rep' },
        { from: 'st-sql1', to: 'st-rep' },
        { from: 'st-sql2', to: 'st-rep' },
        { from: 'st-app1', to: 'st-q' },
        { from: 'st-app2', to: 'st-q' },
        { from: 'st-app3', to: 'st-q' },
        { from: 'st-sql1', to: 'st-q' },
        { from: 'st-sql2', to: 'st-q' },
      ],
    },
    objectives: [
      {
        id: 'st-durability',
        label: 'Zero-Loss ACID Durability (>= 99.5%)',
        detail:
          'Commit payments to a strong ACID SQL tier with >= 99.5% durability.',
        evaluate: ({ nodes, telemetry }) => ({
          passed:
            hasKind(nodes, 'sql_db') &&
            telemetry.durabilityPct >= 99.5 &&
            telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.durabilityPct),
          targetText: '>= 99.5%',
        }),
      },
      {
        id: 'st-avail',
        label: 'High Availability Through Node Crashes & DDoS',
        detail:
          'Sustain >= 96.0% availability under automated node crashes and DDoS waves.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 96 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 96.0%',
        }),
      },
      {
        id: 'st-waf',
        label: 'WAF & Idempotency Edge Protection',
        detail:
          'Block abusive traffic at API Gateways with <= 5/s leaked attack QPS.',
        evaluate: ({ nodes, telemetry }) => {
          const leakedQps = telemetry.leakedAttackQps;
          const blockedQps = telemetry.blockedAttackQps;
          const passed =
            hasKind(nodes, 'gateway') &&
            leakedQps <= 5 &&
            blockedQps > 0;
          const currentText =
            blockedQps === 0 && leakedQps === 0
              ? 'Waiting...'
              : `${Math.round(leakedQps)}/s leaked`;
          return {
            passed,
            currentText,
            targetText: '<= 5/s leaked',
          };
        },
      },
      {
        id: 'st-ha-outbox',
        label: 'Redundant Compute + Sync Replica + Outbox + Monitor',
        detail:
          'Run >= 2 App Servers, SQL Primary + Read Replica, Outbox Queue, and Auto-Healer Monitor.',
        evaluate: ({ nodes }) => {
          const apps = countKind(nodes, 'app_server');
          const ok =
            apps >= 2 &&
            hasKind(nodes, 'sql_db') &&
            hasKind(nodes, 'read_replica') &&
            hasKind(nodes, 'queue') &&
            hasKind(nodes, 'monitor');
          return {
            passed: ok,
            currentText: ok
              ? `${apps} APIs · full ACID stack`
              : 'Missing HA/ACID tier',
            targetText: '>= 2 API + SQL + Replica + Queue + Monitor',
          };
        },
      },
      {
        id: 'st-budget',
        label: 'Infrastructure Budget Control',
        detail: 'Keep total hourly burn within $250/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 250,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $250/hr',
        }),
      },
    ],
    hints: [
      'Chaos injects live Node Crashes every 9 seconds—cross-wire redundant Gateways, Load Balancers, and 3x Tier-2 App Servers in an active-active mesh plus an Auto-Healer Monitor.',
      'Payments (160 QPS) + writes (90 QPS) exceed a single Tier-1 SQL DB (130 QPS)—use redundant Tier-2 Sync SQL primaries paired with a Read Replica to offload the 180 QPS of reads.',
      'Connect your Ledger services and SQL tier to a Message Queue for Transactional Outbox webhooks and async card-network settlement.',
    ],
    staffProbes: [
      {
        question:
          'A merchant’s checkout server times out after Stripe authorizes a card and retries POST /v1/charges three times. How do Idempotency Keys and atomic recovery points prevent triple-charging?',
        staffAnswer:
          'Clients generate a unique UUID Idempotency-Key per logical payment intent. Stripe persists (merchant_id, idempotency_key, request_hash, recovery_point, cached_response) inside the same ACID database transaction as ledger mutations. On retry, if the key already completed, Stripe replays the exact saved response; if a prior attempt crashed mid-flight, the state machine resumes cleanly from the last committed recovery point without re-invoking the card network.',
        ddiaTag: 'DDIA Ch. 11 · Idempotence & Exactly-Once Semantics',
      },
      {
        question:
          'Why does writing to Postgres and then calling kafka.publish() inside application code inevitably cause phantom payouts or missing webhooks, and how does the Transactional Outbox fix it?',
        staffAnswer:
          'Dual writes across two separate systems cannot be atomic: if the worker crashes after DB commit but before Kafka ack, downstream webhooks/payouts vanish; if Kafka succeeds and Postgres rolls back, you settle money that was never charged. With the Transactional Outbox, the service inserts both the ledger rows and an outbox event row in ONE local ACID Postgres transaction, and a WAL/CDC relay (e.g., Debezium) tails committed rows into Kafka with at-least-once delivery to idempotent consumers.',
        ddiaTag: 'DDIA Ch. 9 · Atomic Commit & Change Data Capture',
      },
      {
        question:
          'Why do production payment systems model balances as an append-only double-entry ledger instead of running UPDATE accounts SET balance = balance - $50?',
        staffAnswer:
          'Mutable balance columns destroy audit history, invite lost-update anomalies under concurrency, and make forensic debugging impossible. An immutable double-entry ledger inserts balanced debit and credit postings per transaction (enforcing SUM(entries) == 0), derives account snapshots from immutable history, and runs automated T+1 three-way reconciliation against Stripe, acquiring banks, and Visa/Mastercard settlement files to flag even a $0.01 discrepancy.',
        ddiaTag: 'DDIA Ch. 7 · Serializable Isolation & Immutable Ledgers',
      },
    ],
  },

  // =========================================================================
  // B5 — BUILD NETFLIX CHAOS EMPIRE (Staff Boss Capstone)
  // =========================================================================
  {
    id: 'boss-netflix',
    code: 'B5',
    act: 'staff-boss',
    order: 14,
    tier: 'Staff',
    title: 'Build Netflix Chaos Empire',
    subtitle: 'Multi-Region Streaming under Continuous Chaos Monkey',
    companyTag: 'Netflix',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: 420,
    sustainSeconds: 5,
    conceptTitle: 'Cell-Based Multi-Region Streaming & Continuous Chaos Engineering',
    conceptBrief:
      'The ultimate Staff Capstone: ALL EIGHT traffic classes surge simultaneously while Chaos Monkey kills nodes, triggers global premiere viral spikes, and launches DDoS waves every 10 seconds! Compose every discipline into one fault-isolated city: Geo-DNS -> Open Connect Edge CDN (520 QPS video streaming), redundant Zuul WAF Gateways (130 QPS DDoS shield), Studio Chunker -> Queue -> DAG Transcoder -> Object Storage (70 QPS masters), Playback Sync WebSocket Gateway (120 QPS realtime), redundant Compute + Hybrid Fan-Out + EVCache (380 QPS reads + 140 QPS premiere spikes), Sharded Viewing History DB, ACID Subscription Billing SQL DB (60 QPS payments), and an Auto-Healer Monitor!',
    ddiaReference: 'DDIA Ch. 8 (Partial Failures & Fault Injection) · Ch. 12 (Multi-Plane Data Systems)',
    interviewRule:
      'Isolate failure domains by plane and by cell: Subscription Billing (CP ACID SQL) must stay isolated from Catalog/Playback (AP Sharded DB + Cache) and Video Bytes (Open Connect CDN), with graceful degradation and continuous Chaos Monkey drills.',
    sqlBoltChecklistTip:
      'At 1,500+ total QPS across 8 workload types, no single database fits all: combine Object Storage + CDN (video), Sharded LSM DB + Cache (viewing history & premiere spikes), and Sync SQL DB (billing).',
    unlockedKinds: [...ALL_BUILDABLE_KINDS],
    traffic: {
      read: 380,
      write: 110,
      static: 520,
      freight_truck: 70,
      realtime: 120,
      celebrity: 140,
      payment: 60,
      attack: 130,
    },
    autoChaos: {
      intervalSec: 10,
      types: ['node_crash', 'celebrity_spike', 'ddos_wave'],
    },
    starterNodes: [
      {
        id: 'nf-net',
        kind: 'internet',
        gridX: 0,
        gridY: 3,
        locked: true,
        label: 'Global 280M Subscribers',
      },
      {
        id: 'nf-celeb',
        kind: 'celebrity_source',
        gridX: 0,
        gridY: 5,
        locked: true,
        label: 'Premiere Drop Viral Spike',
      },
    ],
    starterEdges: [],
    referenceBlueprint: {
      nodes: [
        {
          id: 'nf-net',
          kind: 'internet',
          gridX: 0,
          gridY: 3,
          locked: true,
          label: 'Global 280M Subscribers',
        },
        {
          id: 'nf-celeb',
          kind: 'celebrity_source',
          gridX: 0,
          gridY: 5,
          locked: true,
          label: 'Premiere Drop Viral Spike',
        },
        {
          id: 'nf-dns',
          kind: 'dns',
          gridX: 2,
          gridY: 4,
          tier: 2,
          label: 'Geo-DNS Anycast Router',
        },
        {
          id: 'nf-cdn',
          kind: 'cdn',
          gridX: 4,
          gridY: 0,
          tier: 1,
          label: 'Open Connect Edge CDN',
        },
        {
          id: 'nf-gw1',
          kind: 'gateway',
          gridX: 4,
          gridY: 3,
          tier: 1,
          label: 'Zuul WAF Gateway A',
          config: { rateLimitRps: 900 },
        },
        {
          id: 'nf-gw2',
          kind: 'gateway',
          gridX: 4,
          gridY: 5,
          tier: 1,
          label: 'Zuul WAF Gateway B',
          config: { rateLimitRps: 900 },
        },
        {
          id: 'nf-ws',
          kind: 'ws_gateway',
          gridX: 4,
          gridY: 7,
          tier: 1,
          label: 'Playback Telemetry WS',
        },
        {
          id: 'nf-chunk',
          kind: 'chunker',
          gridX: 6,
          gridY: 1,
          tier: 1,
          label: 'IMF Studio Chunker',
          config: { chunkFactor: 4 },
        },
        {
          id: 'nf-lb1',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 3,
          tier: 1,
          label: 'Multi-Region L7 LB A',
        },
        {
          id: 'nf-lb2',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 5,
          tier: 1,
          label: 'Multi-Region L7 LB B',
        },
        {
          id: 'nf-fan',
          kind: 'fanout_worker',
          gridX: 6,
          gridY: 8,
          tier: 2,
          label: 'Premiere Fan-Out Engine',
        },
        {
          id: 'nf-trans',
          kind: 'transcoder',
          gridX: 9,
          gridY: 0,
          tier: 2,
          label: 'Archer DAG Transcoder',
        },
        {
          id: 'nf-q',
          kind: 'queue',
          gridX: 8,
          gridY: 2,
          tier: 1,
          label: 'Encode & Event Stream Bus',
        },
        {
          id: 'nf-app1',
          kind: 'app_server',
          gridX: 8,
          gridY: 4,
          tier: 3,
          label: 'Playback API Cell A',
        },
        {
          id: 'nf-app2',
          kind: 'app_server',
          gridX: 8,
          gridY: 6,
          tier: 3,
          label: 'Playback API Cell B',
        },
        {
          id: 'nf-app3',
          kind: 'app_server',
          gridX: 8,
          gridY: 8,
          tier: 3,
          label: 'Playback API Cell C',
        },
        {
          id: 'nf-obj',
          kind: 'object_storage',
          gridX: 12,
          gridY: 1,
          tier: 1,
          label: 'S3 Encoded Master Vault',
        },
        {
          id: 'nf-cache',
          kind: 'cache',
          gridX: 10,
          gridY: 3,
          tier: 2,
          label: 'EVCache Catalog & Hot-Key',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'nf-db',
          kind: 'sharded_db',
          gridX: 13,
          gridY: 3,
          tier: 2,
          label: 'Cassandra Viewing Shards',
          config: { shardCount: 16, storageEngine: 'lsm-tree' },
        },
        {
          id: 'nf-sql',
          kind: 'sql_db',
          gridX: 11,
          gridY: 6,
          tier: 2,
          label: 'ACID Billing Ledger',
          config: { replicationMode: 'sync', storageEngine: 'b-tree' },
        },
        {
          id: 'nf-mon',
          kind: 'monitor',
          gridX: 12,
          gridY: 8,
          tier: 1,
          label: 'Chaos Monkey Auto-Healer',
        },
      ],
      edges: [
        { from: 'nf-net', to: 'nf-dns' },
        { from: 'nf-celeb', to: 'nf-dns' },
        { from: 'nf-dns', to: 'nf-cdn' },
        { from: 'nf-dns', to: 'nf-gw1' },
        { from: 'nf-dns', to: 'nf-gw2' },
        { from: 'nf-dns', to: 'nf-ws' },
        { from: 'nf-cdn', to: 'nf-obj' },
        { from: 'nf-gw1', to: 'nf-chunk' },
        { from: 'nf-gw2', to: 'nf-chunk' },
        { from: 'nf-gw1', to: 'nf-lb1' },
        { from: 'nf-gw1', to: 'nf-lb2' },
        { from: 'nf-gw2', to: 'nf-lb1' },
        { from: 'nf-gw2', to: 'nf-lb2' },
        { from: 'nf-chunk', to: 'nf-obj' },
        { from: 'nf-chunk', to: 'nf-q' },
        { from: 'nf-q', to: 'nf-trans' },
        { from: 'nf-q', to: 'nf-db' },
        { from: 'nf-trans', to: 'nf-obj' },
        { from: 'nf-lb1', to: 'nf-app1' },
        { from: 'nf-lb1', to: 'nf-app2' },
        { from: 'nf-lb1', to: 'nf-app3' },
        { from: 'nf-lb2', to: 'nf-app1' },
        { from: 'nf-lb2', to: 'nf-app2' },
        { from: 'nf-lb2', to: 'nf-app3' },
        { from: 'nf-lb1', to: 'nf-fan' },
        { from: 'nf-lb2', to: 'nf-fan' },
        { from: 'nf-ws', to: 'nf-q' },
        { from: 'nf-ws', to: 'nf-db' },
        { from: 'nf-app1', to: 'nf-cache' },
        { from: 'nf-app2', to: 'nf-cache' },
        { from: 'nf-app3', to: 'nf-cache' },
        { from: 'nf-app1', to: 'nf-db' },
        { from: 'nf-app2', to: 'nf-db' },
        { from: 'nf-app3', to: 'nf-db' },
        { from: 'nf-app1', to: 'nf-sql' },
        { from: 'nf-app2', to: 'nf-sql' },
        { from: 'nf-app3', to: 'nf-sql' },
        { from: 'nf-app1', to: 'nf-q' },
        { from: 'nf-app2', to: 'nf-q' },
        { from: 'nf-app3', to: 'nf-q' },
        { from: 'nf-fan', to: 'nf-cache' },
        { from: 'nf-fan', to: 'nf-db' },
        { from: 'nf-cache', to: 'nf-db' },
      ],
    },
    objectives: [
      {
        id: 'nf-avail',
        label: 'Streaming Availability Under Chaos Monkey',
        detail:
          'Sustain >= 95.0% availability while Chaos Monkey fires every 10 seconds.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 95 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 95.0%',
        }),
      },
      {
        id: 'nf-chaos',
        label: 'Survive Live Chaos Monkey Faults',
        detail:
          'Deploy Auto-Healer Monitor and survive at least 1 active Chaos Monkey event.',
        evaluate: ({ nodes, chaosSurvivedCount }) => ({
          passed: hasKind(nodes, 'monitor') && chaosSurvivedCount >= 1,
          currentText: `${chaosSurvivedCount} survived`,
          targetText: '>= 1 event + Monitor',
        }),
      },
      {
        id: 'nf-planes',
        label: 'Complete Multi-Plane Global Architecture',
        detail:
          'Combine Geo-DNS, Edge CDN, WAF Gateway, Chunker + Transcoder, WS Gateway, Fan-Out, Cache, Sharded DB, ACID Billing SQL, and Object Storage.',
        evaluate: ({ nodes }) => {
          const required: NodeKind[] = [
            'dns',
            'cdn',
            'gateway',
            'chunker',
            'transcoder',
            'ws_gateway',
            'fanout_worker',
            'cache',
            'sharded_db',
            'sql_db',
            'object_storage',
          ];
          const present = required.filter((kind) => hasKind(nodes, kind)).length;
          return {
            passed: present === required.length,
            currentText: `${present}/${required.length} planes`,
            targetText: `${required.length}/${required.length} planes`,
          };
        },
      },
      {
        id: 'nf-perf',
        label: 'Global p99 Latency & Billing Durability',
        detail:
          'Maintain p99 <= 220ms and durability >= 98.0% across streaming and billing.',
        evaluate: ({ telemetry }) => ({
          passed:
            telemetry.p99LatencyMs <= 220 &&
            telemetry.durabilityPct >= 98 &&
            telemetry.totalCompleted > 0,
          currentText: `${fmtMs(telemetry.p99LatencyMs)} · ${fmtPct(telemetry.durabilityPct)}`,
          targetText: '<= 220ms & >= 98.0%',
        }),
      },
      {
        id: 'nf-budget',
        label: 'Global Cloud FinOps Budget',
        detail: 'Keep total hourly burn within $420/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 420,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $420/hr',
        }),
      },
    ],
    hints: [
      'Front BOTH locked traffic sources with a Tier-2 Geo-DNS router fanning out to Open Connect Edge CDN (static), WebSocket Gateway (realtime), and TWO Zuul WAF Gateways (APIs, uploads, payments, and DDoS defense).',
      'Cross-wire redundant Load Balancers into 3x Tier-3 App Servers so even if Chaos Monkey crashes a compute cell during a premiere spike, playback stays green.',
      'Isolate every data plane: Chunker -> Queue -> Tier-2 Transcoder -> Object Storage & CDN; Tier-2 Fan-Out + EVCache -> Tier-2 Sharded DB; Sync Tier-2 SQL DB for billing; plus Auto-Healer Monitor.',
    ],
    staffProbes: [
      {
        question:
          'How does Netflix execute Chaos Kong—evacuating an entire AWS region (e.g., us-east-1) in under 10 minutes—without dropping active playback or corrupting user watch history?',
        staffAnswer:
          'Active playback streams directly from Open Connect ISP appliances and survives control-plane blips for minutes via client buffers. Control-plane cells run active-active across three AWS regions with pre-warmed spare capacity; Geo-DNS steers new sessions away while Cassandra asynchronously replicates AP viewing bookmarks across regions using conflict-free merge semantics, keeping Billing isolated in its own CP failover domain.',
        ddiaTag: 'DDIA Ch. 5 · Multi-Leader Active-Active Replication',
      },
      {
        question:
          'During a global Squid Game premiere, the ML Personalization microservice stalls and jumps to 3s latency. How do you protect the Play button from cascading failure?',
        staffAnswer:
          'Isolate every downstream dependency behind strict timeouts, bulkheads, and circuit breakers (Hystrix/Resilience4j). When the personalized ranking call trips open, the Playback API degrades gracefully along a deterministic fallback ladder: regional cached Top-10 rows -> static CDN-cached genre catalog—preserving 99.99% "Start Play" availability while shedding non-essential compute.',
        ddiaTag: 'DDIA Ch. 8 · Circuit Breakers & Graceful Degradation',
      },
      {
        question:
          'Why do static thread-pool limits fail during traffic brownouts, and how do Cell-Based Isolation plus Little’s Law Adaptive Concurrency (AIMD/Vegas) prevent retry death spirals?',
        staffAnswer:
          'Static concurrency caps either waste capacity or let queueing latency snowball when a backend slows down, triggering client retries that multiply load 5x. Netflix combines Cell Isolation (capping blast radius to a fraction of subscribers) with adaptive concurrency limiters grounded in Little’s Law (L = λW): as observed p99 diverges from baseline RTT, the edge dynamically shrinks in-flight concurrency and sheds low-priority requests before databases saturate.',
        ddiaTag: 'DDIA Ch. 8 · Backpressure & Adaptive Load Shedding',
      },
    ],
  },

  // =========================================================================
  // SB — ARCHITECT SANDBOX (Free-Build Studio)
  // =========================================================================
  {
    id: 'sandbox',
    code: '∞',
    act: 'sandbox',
    order: 15,
    tier: 'Staff',
    title: 'Architect Sandbox',
    subtitle: 'Unlimited Free-Build System Design Studio',
    companyTag: 'Sandbox',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: 9999,
    sustainSeconds: 4,
    conceptTitle: 'Open-Ended Staff Architecture Lab & Trade-Off Workbench',
    conceptBrief:
      'All 16 infrastructure building blocks unlocked with a $9,999/hr R&D budget and live customizable traffic sliders. Prototype your own startup, replicate any Big Tech architecture from scratch, compare AWS / GCP / Azure / Vercel+Supabase equivalents, inject custom Chaos events on demand, and iterate until your city achieves an A or S Architect Grade.',
    ddiaReference: 'DDIA Ch. 1–12 · Reliability, Scalability, Maintainability Synthesis',
    interviewRule:
      'Great Staff engineers do not over-engineer Day 1—they measure real bottlenecks, articulate CAP/PACELC trade-offs explicitly, and evolve topologies cleanly as traffic dimensions shift.',
    sqlBoltChecklistTip:
      'Experiment by cranking one traffic slider at a time (e.g., Freight Trucks, Realtime Chat, Celebrity Spikes, or Payments) and watch how telemetry pinpoints the exact architectural bottleneck.',
    unlockedKinds: [...ALL_BUILDABLE_KINDS],
    traffic: {
      read: 220,
      write: 80,
      static: 240,
      freight_truck: 40,
      realtime: 100,
      celebrity: 60,
      payment: 40,
      attack: 50,
    },
    starterNodes: [
      {
        id: 'sb-net',
        kind: 'internet',
        gridX: 0,
        gridY: 4,
        locked: true,
        label: 'Global Traffic Simulator',
      },
      {
        id: 'sb-cdn',
        kind: 'cdn',
        gridX: 3,
        gridY: 1,
        tier: 1,
        label: 'Edge CDN',
      },
      {
        id: 'sb-gw',
        kind: 'gateway',
        gridX: 3,
        gridY: 4,
        tier: 1,
        label: 'API Gateway & WAF',
        config: { rateLimitRps: 900 },
      },
      {
        id: 'sb-lb',
        kind: 'load_balancer',
        gridX: 6,
        gridY: 4,
        tier: 1,
        label: 'L7 Load Balancer',
      },
      {
        id: 'sb-app1',
        kind: 'app_server',
        gridX: 9,
        gridY: 3,
        tier: 2,
        label: 'API Server A',
      },
      {
        id: 'sb-app2',
        kind: 'app_server',
        gridX: 9,
        gridY: 5,
        tier: 2,
        label: 'API Server B',
      },
      {
        id: 'sb-cache',
        kind: 'cache',
        gridX: 11,
        gridY: 3,
        tier: 1,
        label: 'Redis Cache',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'sb-sql',
        kind: 'sql_db',
        gridX: 11,
        gridY: 5,
        tier: 2,
        label: 'Primary SQL DB',
        config: { replicationMode: 'sync', storageEngine: 'b-tree' },
      },
    ],
    starterEdges: [
      { from: 'sb-net', to: 'sb-cdn' },
      { from: 'sb-net', to: 'sb-gw' },
      { from: 'sb-gw', to: 'sb-lb' },
      { from: 'sb-lb', to: 'sb-app1' },
      { from: 'sb-lb', to: 'sb-app2' },
      { from: 'sb-app1', to: 'sb-cache' },
      { from: 'sb-app2', to: 'sb-cache' },
      { from: 'sb-app1', to: 'sb-sql' },
      { from: 'sb-app2', to: 'sb-sql' },
      { from: 'sb-cache', to: 'sb-sql' },
    ],
    referenceBlueprint: {
      nodes: [
        {
          id: 'sb-net',
          kind: 'internet',
          gridX: 0,
          gridY: 4,
          locked: true,
          label: 'Global Traffic Simulator',
        },
        {
          id: 'sb-dns',
          kind: 'dns',
          gridX: 2,
          gridY: 4,
          tier: 1,
          label: 'Geo-DNS Anycast',
        },
        {
          id: 'sb-cdn',
          kind: 'cdn',
          gridX: 4,
          gridY: 0,
          tier: 1,
          label: 'Global Edge CDN',
        },
        {
          id: 'sb-gw1',
          kind: 'gateway',
          gridX: 4,
          gridY: 3,
          tier: 1,
          label: 'WAF Gateway A',
          config: { rateLimitRps: 800 },
        },
        {
          id: 'sb-gw2',
          kind: 'gateway',
          gridX: 4,
          gridY: 5,
          tier: 1,
          label: 'WAF Gateway B',
          config: { rateLimitRps: 800 },
        },
        {
          id: 'sb-ws',
          kind: 'ws_gateway',
          gridX: 4,
          gridY: 7,
          tier: 1,
          label: 'Realtime WS Gateway',
        },
        {
          id: 'sb-chunk',
          kind: 'chunker',
          gridX: 6,
          gridY: 1,
          tier: 1,
          label: 'Upload Chunker',
          config: { chunkFactor: 4 },
        },
        {
          id: 'sb-lb1',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 3,
          tier: 1,
          label: 'Redundant L7 LB A',
        },
        {
          id: 'sb-lb2',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 5,
          tier: 1,
          label: 'Redundant L7 LB B',
        },
        {
          id: 'sb-fan',
          kind: 'fanout_worker',
          gridX: 6,
          gridY: 8,
          tier: 1,
          label: 'Hybrid Fan-Out Worker',
        },
        {
          id: 'sb-trans',
          kind: 'transcoder',
          gridX: 9,
          gridY: 0,
          tier: 1,
          label: 'DAG Transcoder',
        },
        {
          id: 'sb-q',
          kind: 'queue',
          gridX: 8,
          gridY: 2,
          tier: 1,
          label: 'Event & Job Queue',
        },
        {
          id: 'sb-app1',
          kind: 'app_server',
          gridX: 8,
          gridY: 4,
          tier: 2,
          label: 'API Service A',
        },
        {
          id: 'sb-app2',
          kind: 'app_server',
          gridX: 8,
          gridY: 6,
          tier: 2,
          label: 'API Service B',
        },
        {
          id: 'sb-obj',
          kind: 'object_storage',
          gridX: 12,
          gridY: 1,
          tier: 1,
          label: 'Object Storage Vault',
        },
        {
          id: 'sb-cache',
          kind: 'cache',
          gridX: 10,
          gridY: 3,
          tier: 1,
          label: 'Distributed Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'sb-db',
          kind: 'sharded_db',
          gridX: 13,
          gridY: 3,
          tier: 1,
          label: 'Sharded NoSQL / KV',
          config: { shardCount: 8, storageEngine: 'lsm-tree' },
        },
        {
          id: 'sb-sql',
          kind: 'sql_db',
          gridX: 11,
          gridY: 6,
          tier: 2,
          label: 'ACID Primary SQL',
          config: { replicationMode: 'sync', storageEngine: 'b-tree' },
        },
        {
          id: 'sb-rep',
          kind: 'read_replica',
          gridX: 13,
          gridY: 6,
          tier: 1,
          label: 'Sync Read Replica',
        },
        {
          id: 'sb-mon',
          kind: 'monitor',
          gridX: 12,
          gridY: 8,
          tier: 1,
          label: 'SRE Auto-Healer',
        },
      ],
      edges: [
        { from: 'sb-net', to: 'sb-dns' },
        { from: 'sb-dns', to: 'sb-cdn' },
        { from: 'sb-dns', to: 'sb-gw1' },
        { from: 'sb-dns', to: 'sb-gw2' },
        { from: 'sb-dns', to: 'sb-ws' },
        { from: 'sb-cdn', to: 'sb-obj' },
        { from: 'sb-gw1', to: 'sb-chunk' },
        { from: 'sb-gw2', to: 'sb-chunk' },
        { from: 'sb-gw1', to: 'sb-lb1' },
        { from: 'sb-gw1', to: 'sb-lb2' },
        { from: 'sb-gw2', to: 'sb-lb1' },
        { from: 'sb-gw2', to: 'sb-lb2' },
        { from: 'sb-chunk', to: 'sb-obj' },
        { from: 'sb-chunk', to: 'sb-q' },
        { from: 'sb-q', to: 'sb-trans' },
        { from: 'sb-q', to: 'sb-db' },
        { from: 'sb-trans', to: 'sb-obj' },
        { from: 'sb-lb1', to: 'sb-app1' },
        { from: 'sb-lb1', to: 'sb-app2' },
        { from: 'sb-lb2', to: 'sb-app1' },
        { from: 'sb-lb2', to: 'sb-app2' },
        { from: 'sb-lb1', to: 'sb-fan' },
        { from: 'sb-lb2', to: 'sb-fan' },
        { from: 'sb-ws', to: 'sb-q' },
        { from: 'sb-ws', to: 'sb-db' },
        { from: 'sb-app1', to: 'sb-cache' },
        { from: 'sb-app2', to: 'sb-cache' },
        { from: 'sb-app1', to: 'sb-db' },
        { from: 'sb-app2', to: 'sb-db' },
        { from: 'sb-app1', to: 'sb-sql' },
        { from: 'sb-app2', to: 'sb-sql' },
        { from: 'sb-app1', to: 'sb-rep' },
        { from: 'sb-app2', to: 'sb-rep' },
        { from: 'sb-sql', to: 'sb-rep' },
        { from: 'sb-fan', to: 'sb-cache' },
        { from: 'sb-fan', to: 'sb-db' },
        { from: 'sb-cache', to: 'sb-db' },
      ],
    },
    objectives: [
      {
        id: 'sb-grade',
        label: 'Staff-Grade Architecture (Grade A or S)',
        detail:
          'Balance Reliability, Availability, Scalability, and Maintainability to earn Grade A or S.',
        evaluate: ({ telemetry }) => ({
          passed:
            (telemetry.overallGrade === 'A' || telemetry.overallGrade === 'S') &&
            telemetry.totalCompleted > 0,
          currentText: `Grade ${telemetry.overallGrade}`,
          targetText: 'Grade A or S',
        }),
      },
      {
        id: 'sb-avail',
        label: 'Production SLA Availability (>= 97.0%)',
        detail:
          'Serve your custom traffic mix cleanly with >= 97.0% availability.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 97 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 97.0%',
        }),
      },
      {
        id: 'sb-pillars',
        label: 'Balanced DDIA Pillars (>= 80 Reliability & Scalability)',
        detail:
          'Keep both Reliability and Scalability triangle scores at 80 or above.',
        evaluate: ({ telemetry }) => ({
          passed:
            telemetry.reliabilityScore >= 80 &&
            telemetry.scalabilityScore >= 80 &&
            telemetry.totalCompleted > 0,
          currentText: `R ${Math.round(telemetry.reliabilityScore)} · S ${Math.round(telemetry.scalabilityScore)}`,
          targetText: 'R >= 80 & S >= 80',
        }),
      },
    ],
    hints: [
      'Start from the sample topology and add specialized tiers for whichever traffic sliders you raise: Chunker + Transcoder + Object Storage for Freight Trucks, WS Gateway for Realtime, Fan-Out for Celebrity Spikes.',
      'Add an Auto-Healer Monitor and redundant Gateways/Load Balancers/App Servers so your Maintainability and Reliability triangle scores climb into Grade A or S.',
      'Use the Cloud Provider switcher (AWS, GCP, Azure, Vercel+Supabase) to inspect how real cloud managed services map onto your exact diagram.',
    ],
    staffProbes: [
      {
        question:
          'Why is the PACELC theorem more practical than CAP alone when justifying database choices in a Staff system design review?',
        staffAnswer:
          'CAP only describes behavior during a network partition (choose Consistency vs. Availability), which is rare. PACELC extends it with "Else (normal operation), choose Latency vs. Consistency." For example, DynamoDB/Cassandra are PA/EL (fast local reads, eventual consistency), whereas Spanner and CockroachDB are PC/EC (global consensus adds cross-AZ/region latency even when healthy).',
        ddiaTag: 'DDIA Ch. 9 · CAP vs. PACELC Trade-Offs',
      },
      {
        question:
          'How do you run crisp back-of-the-envelope capacity planning in the first 5 minutes of an interview without drowning in arithmetic?',
        staffAnswer:
          'Anchor on clean powers of 10: 1 day ≈ 10^5 seconds (86,400), so 100M DAU × 10 actions/day = 10^9 req/day ≈ 10,000 average QPS, and 3x–5x peak = 30k–50k peak QPS. Multiply by payload size (1 KB JSON ≈ 50 MB/s; 10 MB video ≈ 500 GB/s) to immediately prove whether bottlenecks are compute, DB IOPS, storage capacity, or egress bandwidth.',
        ddiaTag: 'DDIA Ch. 1 · Load Parameters & Capacity Math',
      },
      {
        question:
          'What telemetry signals justify stepping up from a single SQL database to Caching -> Read Replicas -> Async Queues -> Sharding?',
        staffAnswer:
          'Evolve only on concrete bottleneck signals: add Cache when read latency or repetitive hot-key CPU spikes (>80% identical reads); add Read Replicas when read IOPS saturates primary while write volume is modest; add Queues when traffic bursts cause p99 tail spikes or slow third-party side effects; introduce Sharding last—only when single-node write IOPS or working-set storage outgrows vertical scaling—because sharding permanently taxes cross-shard joins and operational complexity.',
        ddiaTag: 'DDIA Ch. 1 & Ch. 6 · Evolutionary Scaling',
      },
    ],
  },
];
