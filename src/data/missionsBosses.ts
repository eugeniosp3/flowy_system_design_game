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
    subtitle: 'Global Video Uploads, Encoding & Fast Streaming',
    companyTag: 'YouTube',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: 260,
    sustainSeconds: 4,
    conceptTitle: 'Separate Video Files from Video Info & Encode in Parallel',
    conceptBrief:
      'YouTube gets roughly 200 views for every 1 upload, yet 4K creator uploads arrive as giant Freight Trucks that jam ordinary App Servers. Split your design into two clean lanes: stream video playback globally from an Edge CDN (nearby edge servers), send raw uploads through Gateway -> Upload Chunker (splits huge files) -> Object Storage & Queue -> Media Transcoder (encodes videos in parallel into multiple qualities) -> Object Storage, and serve video titles/views via Load Balancer -> App Servers -> Cache -> Sharded DB.',
    ddiaReference: 'DDIA Ch. 11 (Parallel Encoding Pipelines) · Ch. 6 (Sharded Metadata)',
    interviewRule:
      'Keep giant video files completely out of your regular App Servers. Split uploads into resumable chunks, save them to file storage, convert them in the background, and stream finished videos from a global CDN.',
    sqlBoltChecklistTip:
      'Quick scale math: 500 hours of video uploaded/min across multiple resolutions means petabytes/day (Object Storage + CDN), while titles and view counts are tiny (~1 KB/video in Cache + Sharded DB).',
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
          label: 'YouTube Edge CDN',
        },
        {
          id: 'yt-gw',
          kind: 'gateway',
          gridX: 2,
          gridY: 4,
          tier: 1,
          label: 'Firewall & API Gateway (WAF)',
          config: { rateLimitRps: 700 },
        },
        {
          id: 'yt-chunk',
          kind: 'chunker',
          gridX: 5,
          gridY: 2,
          tier: 1,
          label: 'Upload Chunker',
          config: { chunkFactor: 4 },
        },
        {
          id: 'yt-q',
          kind: 'queue',
          gridX: 8,
          gridY: 2,
          tier: 1,
          label: 'Video Encode Queue',
        },
        {
          id: 'yt-trans1',
          kind: 'transcoder',
          gridX: 10,
          gridY: 0,
          tier: 1,
          label: 'Video Transcoder A',
        },
        {
          id: 'yt-trans2',
          kind: 'transcoder',
          gridX: 10,
          gridY: 2,
          tier: 1,
          label: 'Video Transcoder B',
        },
        {
          id: 'yt-obj',
          kind: 'object_storage',
          gridX: 12,
          gridY: 2,
          tier: 1,
          label: 'Raw & Encoded Video Storage',
        },
        {
          id: 'yt-lb',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 6,
          tier: 1,
          label: 'Video Info Load Balancer',
        },
        {
          id: 'yt-app1',
          kind: 'app_server',
          gridX: 7,
          gridY: 4,
          tier: 2,
          label: 'Video API Server A',
        },
        {
          id: 'yt-app2',
          kind: 'app_server',
          gridX: 7,
          gridY: 6,
          tier: 2,
          label: 'Video API Server B',
        },
        {
          id: 'yt-app3',
          kind: 'app_server',
          gridX: 7,
          gridY: 8,
          tier: 2,
          label: 'Video API Server C',
        },
        {
          id: 'yt-cache',
          kind: 'cache',
          gridX: 10,
          gridY: 5,
          tier: 1,
          label: 'Video Info Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'yt-db',
          kind: 'sharded_db',
          gridX: 12,
          gridY: 6,
          tier: 1,
          label: 'Sharded Video Info DB',
          config: { shardCount: 8, storageEngine: 'b-tree' },
        },
        {
          id: 'yt-mon',
          kind: 'monitor',
          gridX: 12,
          gridY: 8,
          tier: 1,
          label: 'Auto-Healer Monitor',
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
        label: 'Keep Playback & Uploads Online',
        detail:
          'Keep overall uptime at or above 96.0% across streaming, video info, and creator uploads.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 96 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 96.0%',
        }),
      },
      {
        id: 'yt-pipeline',
        label: 'Chunk & Transcode Video Uploads',
        detail:
          'Route Freight Truck uploads through Chunker -> Object Storage & Queue -> Transcoder with >= 85% chunked.',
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
            targetText: 'Pipeline wired & >= 85%',
          };
        },
      },
      {
        id: 'yt-cdn',
        label: 'Stream Videos from Nearby CDN Servers',
        detail:
          'Serve global video playback directly from your Edge CDN (>= 65% offload).',
        evaluate: ({ nodes, telemetry }) => ({
          passed: hasKind(nodes, 'cdn') && telemetry.cdnOffloadPct >= 65,
          currentText: fmtPct(telemetry.cdnOffloadPct),
          targetText: '>= 65.0%',
        }),
      },
      {
        id: 'yt-metadata',
        label: 'Fast Video Info (Cache + Sharded DB)',
        detail:
          'Pair a Cache and Sharded DB behind App Servers and keep slowest responses (p99) <= 220ms.',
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
              : 'Missing info tier',
            targetText: '<= 220ms',
          };
        },
      },
      {
        id: 'yt-budget',
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $260/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 260,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $260/hr',
        }),
      },
    ],
    hints: [
      'Split traffic at the front door: connect Internet directly to BOTH a CDN (for 420 req/s of video streaming) and an API Gateway (to block attacks and route uploads + video info).',
      'Wire Gateway -> Chunker -> Object Storage AND Chunker -> Queue -> two Transcoders -> Object Storage so giant 4K uploads split cleanly without overloading one encoder.',
      'For video info (260 reads/sec + 60 writes/sec), wire Gateway -> Load Balancer -> 3 App Servers (Tier 2) -> Cache -> Sharded DB.',
    ],
    staffProbes: [
      {
        question:
          'Why does YouTube split a 2-hour 4K creator video into short clips and encode them in parallel instead of processing the whole file on one worker?',
        staffAnswer:
          'Encoding a 2-hour movie on one computer takes hours and breaks if that machine crashes—splitting it into short pieces lets hundreds of workers finish the whole job in minutes. During chunked upload, YouTube splits on Group-of-Pictures (GOP) keyframes and runs a Directed Acyclic Graph (DAG) pipeline across preemptible workers to build 4K/1080p/mobile formats, audio tracks, thumbnails, and ContentID checks in parallel while isolating single-chunk retries.',
        ddiaTag: 'DDIA Ch. 11 · Parallel Encoding Pipelines (DAG)',
      },
      {
        question:
          'How does YouTube’s worldwide CDN (Google Global Cache) decide which videos live inside local internet providers versus central Object Storage?',
        staffAnswer:
          'A tiny slice of trending videos drives most global views, so it pays to park popular videos right next to viewers while leaving rare clips in cheaper central storage. Because popularity follows a steep Zipf curve (~5% of videos account for >80% of bytes), Google Global Cache puts fast NVMe/RAM servers inside local ISPs for sub-10ms streaming, uses regional mid-tier hubs for warm videos, and pulls long-tail clips from Object Storage via origin shielding.',
        ddiaTag: 'DDIA Ch. 1 · Edge Caching & Popularity Skew',
      },
      {
        question:
          'A superstar drops a music video and 50 million people watch in 10 minutes. How do you count views without locking up a single database row?',
        staffAnswer:
          'Instead of running 50 million separate "+1" database updates on the exact same row, collect views in batches for a few seconds and save one combined total. Emit view events into a partitioned log (like Kafka/PubSub), pre-aggregate them in 5-second windows per video while filtering bots, and flush batched increments to sharded Vitess tables—trading a few seconds of delay for 10,000x fewer database writes.',
        ddiaTag: 'DDIA Ch. 6 · Relieving Viral Hot Rows',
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
    title: 'Build Meta News Feed',
    subtitle: 'Handle Viral Celebrity Posts Without Crashing',
    companyTag: 'Meta',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: 280,
    sustainSeconds: 4,
    conceptTitle: 'Hybrid Fan-Out (Pre-Built Feeds + On-Demand Celebrity Merge)',
    conceptBrief:
      'Here is the classic social-feed challenge! When a regular user posts, copying it ahead of time to 500 followers’ cached feeds (Push Fan-Out via Queue + Fan-Out Workers) makes reading super fast. But if a celebrity with 100M followers posts, copying it 100M times melts your servers! Use a Hybrid design: pre-build normal feeds with Fan-Out Workers, merge viral celebrity posts on demand from a Hot-Key Cache Shield, and guard everything with CDN, Firewall Gateways, Sharded DB, and an Auto-Healer Monitor.',
    ddiaReference: 'DDIA Ch. 1 (Timeline Fan-Out) · Ch. 6 (Celebrity Hot Keys)',
    interviewRule:
      'Use Hybrid Fan-Out: pre-build follower feeds in cache for everyday users, and merge viral celebrity posts on read from a dedicated fast cache.',
    sqlBoltChecklistTip:
      'Watch out for viral skew: 0.01% of accounts generate massive spikes. Pair a Hot-Key Cache Shield with Fan-Out Workers and a Sharded Database so viral posts never melt one shard.',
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
        label: 'Viral Celebrity Spikes',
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
          label: 'Viral Celebrity Spikes',
        },
        {
          id: 'meta-cdn',
          kind: 'cdn',
          gridX: 3,
          gridY: 0,
          tier: 1,
          label: 'Feed Media CDN',
        },
        {
          id: 'meta-gw1',
          kind: 'gateway',
          gridX: 2,
          gridY: 3,
          tier: 1,
          label: 'Firewall Gateway A',
          config: { rateLimitRps: 900 },
        },
        {
          id: 'meta-gw2',
          kind: 'gateway',
          gridX: 2,
          gridY: 5,
          tier: 1,
          label: 'Firewall Gateway B',
          config: { rateLimitRps: 900 },
        },
        {
          id: 'meta-lb',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 4,
          tier: 1,
          label: 'Feed Load Balancer',
        },
        {
          id: 'meta-app1',
          kind: 'app_server',
          gridX: 6,
          gridY: 1,
          tier: 2,
          label: 'Feed Server A',
        },
        {
          id: 'meta-app2',
          kind: 'app_server',
          gridX: 6,
          gridY: 3,
          tier: 2,
          label: 'Feed Server B',
        },
        {
          id: 'meta-app3',
          kind: 'app_server',
          gridX: 6,
          gridY: 5,
          tier: 2,
          label: 'Feed Server C',
        },
        {
          id: 'meta-q',
          kind: 'queue',
          gridX: 6,
          gridY: 7,
          tier: 1,
          label: 'New Posts Queue',
        },
        {
          id: 'meta-fan1',
          kind: 'fanout_worker',
          gridX: 9,
          gridY: 6,
          tier: 1,
          label: 'Fan-Out Worker A',
        },
        {
          id: 'meta-fan2',
          kind: 'fanout_worker',
          gridX: 9,
          gridY: 8,
          tier: 1,
          label: 'Fan-Out Worker B',
        },
        {
          id: 'meta-cache1',
          kind: 'cache',
          gridX: 9,
          gridY: 2,
          tier: 2,
          label: 'Timeline Memory Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'meta-cache2',
          kind: 'cache',
          gridX: 9,
          gridY: 4,
          tier: 2,
          label: 'Celebrity Hot-Key Cache',
          config: { cacheStrategy: 'read-through' },
        },
        {
          id: 'meta-db',
          kind: 'sharded_db',
          gridX: 12,
          gridY: 4,
          tier: 1,
          label: 'Sharded Social Database',
          config: { shardCount: 12, storageEngine: 'lsm-tree' },
        },
        {
          id: 'meta-mon',
          kind: 'monitor',
          gridX: 12,
          gridY: 7,
          tier: 1,
          label: 'Auto-Healer Monitor',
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
        label: 'Stay Online During Viral Spikes',
        detail:
          'Keep uptime >= 96.0% while handling 180 req/s of viral celebrity spikes and 80 req/s of bot attacks.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 96 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 96.0%',
        }),
      },
      {
        id: 'meta-p99',
        label: 'Keep Feeds Snappy (<= 180ms)',
        detail:
          'Keep slowest News Feed responses (p99) <= 180ms using your CDN and dual caches.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.p99LatencyMs <= 180 && telemetry.totalCompleted > 0,
          currentText: fmtMs(telemetry.p99LatencyMs),
          targetText: '<= 180ms',
        }),
      },
      {
        id: 'meta-cache',
        label: 'Absorb Reads in Fast Memory Cache',
        detail:
          'Serve >= 55.0% of timeline and viral celebrity reads directly from Cache.',
        evaluate: ({ nodes, telemetry }) => ({
          passed: hasKind(nodes, 'cache') && telemetry.cacheHitRatePct >= 55,
          currentText: fmtPct(telemetry.cacheHitRatePct),
          targetText: '>= 55.0%',
        }),
      },
      {
        id: 'meta-hybrid',
        label: 'Build Hybrid Fan-Out & Sharded Storage',
        detail:
          'Deploy a Fan-Out Worker, Message Queue, Sharded DB, and Auto-Healer Monitor to handle viral traffic.',
        evaluate: ({ nodes }) => {
          const ok =
            hasKind(nodes, 'fanout_worker') &&
            hasKind(nodes, 'queue') &&
            hasKind(nodes, 'sharded_db') &&
            hasKind(nodes, 'monitor');
          return {
            passed: ok,
            currentText: ok ? 'Hybrid setup active' : 'Missing core tier',
            targetText: 'Fan-Out + Queue + Sharded DB + Monitor',
          };
        },
      },
      {
        id: 'meta-budget',
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $280/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 280,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $280/hr',
        }),
      },
    ],
    hints: [
      'Connect BOTH locked traffic sources—Global Social Users AND Viral Celebrity Spikes—into redundant Firewall Gateways so attacks get blocked and spikes flow safely.',
      'Offload 260 req/s of feed photos by wiring Global Social Users directly to an Edge CDN, and use 3 Tier-2 App Servers to handle 480+ req/s of reads and writes.',
      'Combine two Cache nodes (Timeline Cache + Celebrity Hot-Key Cache) with a Queue -> Fan-Out Workers -> Sharded DB pipeline so viral posts never overload one shard.',
    ],
    staffProbes: [
      {
        question:
          'How does Meta’s two-tier cache (TAO) stop one viral celebrity post from unleashing a thundering-herd stampede on MySQL shards?',
        staffAnswer:
          'Instead of letting every regional cache query the database on its own, a single leader cache coordinates fetches so 50,000 simultaneous requests trigger just ONE database read. TAO separates caches into regional follower tiers and one leader tier per MySQL shard; the leader uses request coalescing (leases) to merge duplicate misses and asynchronously broadcasts updates back to follower caches.',
        ddiaTag: 'DDIA Ch. 5 · Two-Tier Caching & Request Leases',
      },
      {
        question:
          'If 500,000 people fetch the exact same celebrity post from cache at the same second, how do you stop one cache server’s network card from maxing out?',
        staffAnswer:
          'Make several copies of that ultra-popular item across different cache servers so no single machine has to answer half a million users alone. Apply key replication / salting (storing copies under celeb_post:{id}#0..N and picking one at random) plus a short 2–5 second local in-memory cache on each Feed Server to spread reads horizontally across the whole fleet.',
        ddiaTag: 'DDIA Ch. 6 · Splitting Hot Cache Keys (Salting)',
      },
      {
        question:
          'How should Hybrid Fan-Out adapt when an ordinary creator goes viral overnight and jumps from 2,000 to 2,000,000 followers?',
        staffAnswer:
          'Never hardcode a static celebrity list—automatically switch an account from pre-built push feeds to on-demand pull the moment their follower count crosses a cutoff. Track follower counts via a live event stream; once an account passes ~50k followers, flip their author-tier flag so viewers merge their posts on read instead of fanning out millions of writes, and skip pushing updates to inactive accounts.',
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
    subtitle: 'Instant Two-Way Live Chat & Photo Sharing',
    companyTag: 'WhatsApp',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: 260,
    sustainSeconds: 4,
    conceptTitle: 'Live WebSockets, Offline Message Queues & Media Offload',
    conceptBrief:
      'Live chat needs instant two-way connections instead of normal web page reloads. Route 460 req/s of real-time chat through redundant WebSocket Gateways (servers holding open two-way live chat lines), backed by a Message Queue (to store messages for offline phones) and a fast-writing LSM-tree Sharded DB. Send heavy photos, voice notes, and videos down a separate lane via Upload Chunker -> Object Storage -> Edge CDN, with an Auto-Healer Monitor keeping everything healthy.',
    ddiaReference: 'DDIA Ch. 3 (Fast Append Storage) · Ch. 6 (Channel Sharding)',
    interviewRule:
      'Use dedicated WebSocket Gateways for instant two-way chat, look up who is online in a fast Cache, hold offline messages in a Queue, and always send photos/videos via Object Storage + CDN.',
    sqlBoltChecklistTip:
      'Why use an append-fast LSM-tree Sharded DB for chat history? Chat is mostly nonstop new messages plus loading the latest ~50 lines of a chat—the exact sweet spot for sequential LSM storage.',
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
        label: '2B Mobile Phones',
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
          label: '2B Mobile Phones',
        },
        {
          id: 'wa-dns',
          kind: 'dns',
          gridX: 2,
          gridY: 4,
          tier: 1,
          label: 'Global DNS Router',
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
          label: 'Firewall & Rate Limiter',
          config: { rateLimitRps: 900 },
        },
        {
          id: 'wa-chunk',
          kind: 'chunker',
          gridX: 6,
          gridY: 1,
          tier: 1,
          label: 'Photo & Video Chunker',
          config: { chunkFactor: 4 },
        },
        {
          id: 'wa-obj',
          kind: 'object_storage',
          gridX: 10,
          gridY: 1,
          tier: 1,
          label: 'Encrypted Media Storage',
        },
        {
          id: 'wa-ws1',
          kind: 'ws_gateway',
          gridX: 5,
          gridY: 3,
          tier: 1,
          label: 'Live Chat WebSocket A',
        },
        {
          id: 'wa-ws2',
          kind: 'ws_gateway',
          gridX: 5,
          gridY: 5,
          tier: 1,
          label: 'Live Chat WebSocket B',
        },
        {
          id: 'wa-q',
          kind: 'queue',
          gridX: 8,
          gridY: 4,
          tier: 1,
          label: 'Offline & Group Chat Queue',
        },
        {
          id: 'wa-lb',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 7,
          tier: 1,
          label: 'Profile & Sync Load Balancer',
        },
        {
          id: 'wa-app1',
          kind: 'app_server',
          gridX: 8,
          gridY: 6,
          tier: 2,
          label: 'Auth & Profile Server A',
        },
        {
          id: 'wa-app2',
          kind: 'app_server',
          gridX: 8,
          gridY: 8,
          tier: 2,
          label: 'Auth & Profile Server B',
        },
        {
          id: 'wa-cache',
          kind: 'cache',
          gridX: 10,
          gridY: 6,
          tier: 1,
          label: 'Online Presence Cache',
          config: { cacheStrategy: 'write-through' },
        },
        {
          id: 'wa-db',
          kind: 'sharded_db',
          gridX: 12,
          gridY: 4,
          tier: 2,
          label: 'Sharded Message Database',
          config: { shardCount: 16, storageEngine: 'lsm-tree' },
        },
        {
          id: 'wa-mon',
          kind: 'monitor',
          gridX: 12,
          gridY: 7,
          tier: 1,
          label: 'Auto-Healer Monitor',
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
        label: 'Keep Live Chat Online',
        detail:
          'Keep uptime >= 96.0% across 460 req/s of live chat, account APIs, and media attachments.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 96 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 96.0%',
        }),
      },
      {
        id: 'wa-latency',
        label: 'Instant Chat Delivery (<= 150ms)',
        detail: 'Keep slowest end-to-end delivery speeds (p99) at or below 150ms.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.p99LatencyMs <= 150 && telemetry.totalCompleted > 0,
          currentText: fmtMs(telemetry.p99LatencyMs),
          targetText: '<= 150ms',
        }),
      },
      {
        id: 'wa-ws-fleet',
        label: 'Redundant Live Chat & Offline Queue',
        detail:
          'Run >= 2 WebSocket Gateways feeding a durable Queue, Sharded DB, and Auto-Healer Monitor.',
        evaluate: ({ nodes }) => {
          const wsCount = countKind(nodes, 'ws_gateway');
          const ok =
            wsCount >= 2 &&
            hasKind(nodes, 'queue') &&
            hasKind(nodes, 'sharded_db') &&
            hasKind(nodes, 'monitor');
          return {
            passed: ok,
            currentText: `${wsCount} WebSocket node(s)${ok ? ' · full stack' : ' · incomplete'}`,
            targetText: '>= 2 WS + Queue + Sharded DB + Monitor',
          };
        },
      },
      {
        id: 'wa-media',
        label: 'Separate Photo & Video Pipeline',
        detail:
          'Offload heavy media attachments via Upload Chunker -> Object Storage + CDN (>= 80% chunked).',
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
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $260/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 260,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $260/hr',
        }),
      },
    ],
    hints: [
      'Put a Global DNS Router at the front splitting traffic to Edge CDN (static files), TWO WebSocket Gateways (460 req/s live chat), and an API Gateway (logins, uploads, and Firewall defense).',
      'Wire both WebSocket Gateways into a Message Queue -> Tier-2 Sharded DB (LSM-tree) for offline delivery, and into a Cache for fast "who is online" lookups.',
      'Route heavy photos and videos out of chat servers: Gateway -> Upload Chunker -> Object Storage, while two Tier-2 App Servers handle 280 req/s of profile and group sync.',
    ],
    staffProbes: [
      {
        question:
          'Alice is connected to Chat Server 12 while Bob is on Chat Server 47. How do you route Alice’s message in <50ms without broadcasting to every server, and how do you avoid "online status" storms?',
        staffAnswer:
          'Keep a fast central directory in memory that remembers which chat server each person is currently plugged into, like a hotel switchboard. Server 12 looks up Bob’s server in Redis and forwards the message directly over an internal gRPC/pub-sub link—falling back to Bob’s offline queue + mobile push notification if absent. Prevent presence storms by fetching "last seen/online" lazily only for contacts visible in the active chat screen rather than broadcasting every reconnect to 1,000 friends.',
        ddiaTag: 'DDIA Ch. 11 · Direct Chat Routing & Presence',
      },
      {
        question:
          'Why can’t chat systems trust phone clocks to order messages, and how do server IDs plus per-chat sequence numbers fix offline catch-up?',
        staffAnswer:
          'People’s phone clocks can be seconds or minutes wrong, so sorting by phone time would scramble replies before questions. Generating time-ordered 64-bit Snowflake IDs (timestamp + worker ID + counter) on servers creates globally unique keys, while a per-channel sequence number (1, 2, 3…) guarantees exact ordering and lets reconnecting phones request only missed messages (seq > last_acked_seq).',
        ddiaTag: 'DDIA Ch. 8 · Unreliable Clocks & Ordered Chat History',
      },
      {
        question:
          'How does WhatsApp deliver a 40 MB private video to a 256-person group chat without uploading 256 copies or letting servers see the video?',
        staffAnswer:
          'The sender locks the video in one encrypted box, uploads that single box once to file storage, and then mails a tiny private key to each group member. Specifically, the phone encrypts the media once with a random 256-bit AES key, uploads the single ciphertext file via chunked HTTP to Object Storage behind a CDN, and sends only the download URL, SHA-256 hash, and per-recipient encrypted key via the Signal protocol over WebSockets.',
        ddiaTag: 'DDIA Ch. 12 · End-to-End Encrypted Media Sharing',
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
    subtitle: 'Zero-Loss Checkout Payments & Attack Defense',
    companyTag: 'Stripe',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: 250,
    sustainSeconds: 5,
    conceptTitle: 'Strict ACID Payments, Idempotency Keys & Zero-Loss Failover',
    conceptBrief:
      'In global payments, losing a charge or double-billing a customer destroys trust. Here, 160 req/s of strict ACID payments (all-or-nothing money transactions) arrive alongside 120 req/s of bot attacks while Chaos crashes servers every 9 seconds! Guard your front door with redundant Firewall & Idempotency Gateways (preventing accidental double charges), redundant Load Balancers and App Servers, Synchronous SQL Databases (waiting for a backup copy before confirming), a Read Replica for dashboards, a Message Queue for safe webhooks, and an Auto-Healer Monitor. Target >= 99.5% durability with zero lost payments!',
    ddiaReference: 'DDIA Ch. 7 (Strict ACID Transactions) · Ch. 9 (Zero-Loss Sync Commit)',
    interviewRule:
      'Combine unique Idempotency Keys (to stop accidental double charges), an immutable ACID SQL ledger with synchronous backups (zero data loss), and a Transactional Outbox queue for reliable webhooks.',
    sqlBoltChecklistTip:
      'Why Synchronous Replication over background copying for payments? Background copies can lose the last 50ms of charges during a crash. Waiting for a backup copy guarantees zero lost payments.',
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
        label: 'Global Checkout Requests',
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
          label: 'Global Checkout Requests',
        },
        {
          id: 'st-gw1',
          kind: 'gateway',
          gridX: 2,
          gridY: 3,
          tier: 1,
          label: 'Firewall & Idempotency A',
          config: { rateLimitRps: 600 },
        },
        {
          id: 'st-gw2',
          kind: 'gateway',
          gridX: 2,
          gridY: 5,
          tier: 1,
          label: 'Firewall & Idempotency B',
          config: { rateLimitRps: 600 },
        },
        {
          id: 'st-lb1',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 3,
          tier: 1,
          label: 'Checkout Load Balancer A',
        },
        {
          id: 'st-lb2',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 5,
          tier: 1,
          label: 'Checkout Load Balancer B',
        },
        {
          id: 'st-app1',
          kind: 'app_server',
          gridX: 7,
          gridY: 2,
          tier: 2,
          label: 'Payment Server A',
        },
        {
          id: 'st-app2',
          kind: 'app_server',
          gridX: 7,
          gridY: 4,
          tier: 2,
          label: 'Payment Server B',
        },
        {
          id: 'st-app3',
          kind: 'app_server',
          gridX: 7,
          gridY: 6,
          tier: 2,
          label: 'Payment Server C',
        },
        {
          id: 'st-sql1',
          kind: 'sql_db',
          gridX: 10,
          gridY: 3,
          tier: 2,
          label: 'Safe Payment SQL A (Sync)',
          config: { replicationMode: 'sync', storageEngine: 'b-tree' },
        },
        {
          id: 'st-sql2',
          kind: 'sql_db',
          gridX: 10,
          gridY: 5,
          tier: 2,
          label: 'Safe Payment SQL B (Sync)',
          config: { replicationMode: 'sync', storageEngine: 'b-tree' },
        },
        {
          id: 'st-rep',
          kind: 'read_replica',
          gridX: 12,
          gridY: 2,
          tier: 1,
          label: 'Analytics Read Replica',
        },
        {
          id: 'st-q',
          kind: 'queue',
          gridX: 10,
          gridY: 7,
          tier: 1,
          label: 'Webhook & Payout Queue',
        },
        {
          id: 'st-mon',
          kind: 'monitor',
          gridX: 12,
          gridY: 7,
          tier: 1,
          label: 'Auto-Healer Monitor',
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
        label: 'Zero-Loss Payment Safety (>= 99.5%)',
        detail:
          'Save payments to a strict ACID SQL Database with >= 99.5% data safety (durability).',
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
        label: 'Stay Online Through Crashes & Attacks',
        detail:
          'Keep uptime >= 96.0% during automatic server crashes and bot attack waves.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 96 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 96.0%',
        }),
      },
      {
        id: 'st-waf',
        label: 'Block Bot Attacks at the Front Door',
        detail:
          'Stop abusive traffic at your API Gateways so <= 5 attacks/sec leak through.',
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
        label: 'Backup Servers, SQL, Replica, Queue & Monitor',
        detail:
          'Run >= 2 App Servers, a Main SQL DB + Read Replica, a Webhook Queue, and an Auto-Healer Monitor.',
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
              ? `${apps} APIs · full payment stack`
              : 'Missing core payment tier',
            targetText: '>= 2 API + SQL + Replica + Queue + Monitor',
          };
        },
      },
      {
        id: 'st-budget',
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $250/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 250,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $250/hr',
        }),
      },
    ],
    hints: [
      'Chaos crashes a server every 9 seconds—cross-wire redundant Gateways, Load Balancers, and 3 Tier-2 App Servers in an active backup mesh, plus an Auto-Healer Monitor.',
      '160 payments/sec + 90 writes/sec exceed one Tier-1 SQL DB (130 req/s)—use redundant Tier-2 Sync SQL Databases paired with a Read Replica to offload the 180 reads/sec.',
      'Connect your Payment Servers and SQL Databases to a Message Queue so webhooks and card settlements run safely via a Transactional Outbox.',
    ],
    staffProbes: [
      {
        question:
          'A store’s checkout server times out right after Stripe charges a card and retries the exact same request three times. How do Idempotency Keys prevent a triple charge?',
        staffAnswer:
          'Every checkout carries a unique receipt ID before it is sent, so if the exact same request shows up again, Stripe recognizes that receipt and hands back the saved answer instead of charging again. Clients send a UUID Idempotency-Key; Stripe stores (merchant_id, idempotency_key, request_hash, recovery_point, cached_response) inside the same ACID database transaction as the payment ledger, replaying finished charges or resuming mid-flight crashes without re-calling the card network.',
        ddiaTag: 'DDIA Ch. 11 · Idempotency & Preventing Double Charges',
      },
      {
        question:
          'Why is it dangerous to save a payment to PostgreSQL and then separately call queue.publish() for webhooks, and how does the Transactional Outbox fix it?',
        staffAnswer:
          'Updating two separate systems back-to-back leaves a risky crash window: if your server dies right after saving to SQL, the customer gets charged but the merchant never receives the webhook! With the Transactional Outbox pattern, your service writes both the payment rows and an outbox event row inside ONE atomic SQL transaction, and a background relay (CDC/Debezium) publishes committed outbox rows into Kafka with safe retries.',
        ddiaTag: 'DDIA Ch. 9 · Atomic Commits & Transactional Outbox',
      },
      {
        question:
          'Why do payment systems store an append-only double-entry ledger instead of simply running UPDATE accounts SET balance = balance - $50?',
        staffAnswer:
          'Overwriting a single balance number erases the paper trail—if a cent ever goes missing under concurrent updates, you have no way to trace why. An immutable double-entry ledger appends balanced debit and credit lines for every transaction (enforcing SUM(entries) == 0), calculates balances from immutable history, and runs automated daily reconciliation against banks and card networks to catch even a $0.01 discrepancy.',
        ddiaTag: 'DDIA Ch. 7 · Double-Entry Ledgers & Strict Isolation',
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
    title: 'Build Netflix',
    subtitle: 'Global Streaming That Survives Nonstop Failures',
    companyTag: 'Netflix',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: 420,
    sustainSeconds: 5,
    conceptTitle: 'Multi-Lane Global Streaming & Nonstop Chaos Engineering',
    conceptBrief:
      'The ultimate finale: ALL EIGHT traffic types surge at once while Chaos Monkey crashes servers, triggers show-premiere viral spikes, and fires bot attacks every 10 seconds! Combine every pattern into isolated lanes: Global DNS -> Open Connect CDN (520 req/s video streaming), redundant Firewall Gateways (blocking 130 req/s attacks), Studio Chunker -> Queue -> Transcoder -> Object Storage (70 req/s studio masters), Live WebSocket Gateway (120 req/s playback sync), redundant App Servers + Fan-Out + Cache (380 req/s reads + 140 req/s premiere spikes), Sharded Watch-History DB, Strict ACID Billing SQL DB (60 req/s payments), and an Auto-Healer Monitor!',
    ddiaReference: 'DDIA Ch. 8 (Chaos & Fault Isolation) · Ch. 12 (Multi-Lane Systems)',
    interviewRule:
      'Isolate each workload so one failure never takes down everything: keep strict Billing SQL separate from fast Watch History (Sharded DB + Cache) and global Video Streaming (CDN), and practice Chaos drills nonstop.',
    sqlBoltChecklistTip:
      'At 1,500+ requests/sec across 8 traffic types, one database cannot do it all: combine Object Storage + CDN (video), Sharded DB + Cache (watch history & premieres), and Sync SQL DB (billing).',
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
        label: '280M Global Viewers',
      },
      {
        id: 'nf-celeb',
        kind: 'celebrity_source',
        gridX: 0,
        gridY: 5,
        locked: true,
        label: 'Premiere Viral Spike',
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
          label: '280M Global Viewers',
        },
        {
          id: 'nf-celeb',
          kind: 'celebrity_source',
          gridX: 0,
          gridY: 5,
          locked: true,
          label: 'Premiere Viral Spike',
        },
        {
          id: 'nf-dns',
          kind: 'dns',
          gridX: 2,
          gridY: 4,
          tier: 2,
          label: 'Global DNS Router',
        },
        {
          id: 'nf-cdn',
          kind: 'cdn',
          gridX: 4,
          gridY: 0,
          tier: 1,
          label: 'Open Connect CDN',
        },
        {
          id: 'nf-gw1',
          kind: 'gateway',
          gridX: 4,
          gridY: 3,
          tier: 1,
          label: 'Zuul Firewall Gateway A',
          config: { rateLimitRps: 900 },
        },
        {
          id: 'nf-gw2',
          kind: 'gateway',
          gridX: 4,
          gridY: 5,
          tier: 1,
          label: 'Zuul Firewall Gateway B',
          config: { rateLimitRps: 900 },
        },
        {
          id: 'nf-ws',
          kind: 'ws_gateway',
          gridX: 4,
          gridY: 7,
          tier: 1,
          label: 'Live Playback WebSocket',
        },
        {
          id: 'nf-chunk',
          kind: 'chunker',
          gridX: 6,
          gridY: 1,
          tier: 1,
          label: 'Studio Video Chunker',
          config: { chunkFactor: 4 },
        },
        {
          id: 'nf-lb1',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 3,
          tier: 1,
          label: 'Global Load Balancer A',
        },
        {
          id: 'nf-lb2',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 5,
          tier: 1,
          label: 'Global Load Balancer B',
        },
        {
          id: 'nf-fan',
          kind: 'fanout_worker',
          gridX: 6,
          gridY: 8,
          tier: 2,
          label: 'Premiere Fan-Out Worker',
        },
        {
          id: 'nf-trans',
          kind: 'transcoder',
          gridX: 9,
          gridY: 0,
          tier: 2,
          label: 'Studio Video Transcoder',
        },
        {
          id: 'nf-q',
          kind: 'queue',
          gridX: 8,
          gridY: 2,
          tier: 1,
          label: 'Encode & Event Queue',
        },
        {
          id: 'nf-app1',
          kind: 'app_server',
          gridX: 8,
          gridY: 4,
          tier: 3,
          label: 'Playback API Server A',
        },
        {
          id: 'nf-app2',
          kind: 'app_server',
          gridX: 8,
          gridY: 6,
          tier: 3,
          label: 'Playback API Server B',
        },
        {
          id: 'nf-app3',
          kind: 'app_server',
          gridX: 8,
          gridY: 8,
          tier: 3,
          label: 'Playback API Server C',
        },
        {
          id: 'nf-obj',
          kind: 'object_storage',
          gridX: 12,
          gridY: 1,
          tier: 1,
          label: 'Master Video Storage',
        },
        {
          id: 'nf-cache',
          kind: 'cache',
          gridX: 10,
          gridY: 3,
          tier: 2,
          label: 'Catalog & Viral Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'nf-db',
          kind: 'sharded_db',
          gridX: 13,
          gridY: 3,
          tier: 2,
          label: 'Sharded Watch History DB',
          config: { shardCount: 16, storageEngine: 'lsm-tree' },
        },
        {
          id: 'nf-sql',
          kind: 'sql_db',
          gridX: 11,
          gridY: 6,
          tier: 2,
          label: 'Safe Billing SQL DB (Sync)',
          config: { replicationMode: 'sync', storageEngine: 'b-tree' },
        },
        {
          id: 'nf-mon',
          kind: 'monitor',
          gridX: 12,
          gridY: 8,
          tier: 1,
          label: 'Auto-Healer Monitor',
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
        label: 'Keep Streaming Online During Chaos',
        detail:
          'Keep uptime >= 95.0% while Chaos Monkey fires every 10 seconds.',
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
          'Deploy an Auto-Healer Monitor and weather at least 1 active Chaos Monkey event.',
        evaluate: ({ nodes, chaosSurvivedCount }) => ({
          passed: hasKind(nodes, 'monitor') && chaosSurvivedCount >= 1,
          currentText: `${chaosSurvivedCount} survived`,
          targetText: '>= 1 event + Monitor',
        }),
      },
      {
        id: 'nf-planes',
        label: 'Connect Every Global Streaming Lane',
        detail:
          'Combine DNS, Edge CDN, Firewall Gateway, Chunker + Transcoder, WebSocket, Fan-Out, Cache, Sharded DB, Billing SQL DB, and Object Storage.',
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
            currentText: `${present}/${required.length} lanes`,
            targetText: `${required.length}/${required.length} lanes`,
          };
        },
      },
      {
        id: 'nf-perf',
        label: 'Fast Global Speed & Safe Billing',
        detail:
          'Keep slowest responses (p99) <= 220ms and billing safety (durability) >= 98.0%.',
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
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $420/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 420,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $420/hr',
        }),
      },
    ],
    hints: [
      'Put a Tier-2 Global DNS Router in front of BOTH locked traffic sources, splitting out to Open Connect CDN (video), a WebSocket Gateway (live sync), and TWO Firewall Gateways (APIs, uploads, billing, and bot defense).',
      'Cross-wire two Load Balancers into 3 Tier-3 App Servers so even if Chaos Monkey crashes a server during a show premiere, playback stays green.',
      'Isolate every data lane: Chunker -> Queue -> Tier-2 Transcoder -> Object Storage; Tier-2 Fan-Out + Cache -> Tier-2 Sharded DB; Sync Tier-2 SQL DB for billing; plus an Auto-Healer Monitor.',
    ],
    staffProbes: [
      {
        question:
          'How does Netflix evacuate an entire cloud region ("Chaos Kong") in under 10 minutes without interrupting viewers mid-movie?',
        staffAnswer:
          'Active video streams straight from nearby ISP cache boxes with minutes of video buffered ahead, giving control servers plenty of breathing room to move traffic to another healthy region. Netflix runs active-active control cells across three cloud regions with pre-warmed spare capacity; Global DNS shifts new requests away while Cassandra merges watch-history bookmarks asynchronously, keeping Billing isolated in its own strict failover domain.',
        ddiaTag: 'DDIA Ch. 5 · Multi-Region Active-Active Failover',
      },
      {
        question:
          'During a massive show premiere, the AI "Recommended For You" service slows down to 3 seconds. How do you protect the Play button from failing?',
        staffAnswer:
          'Never let a nice-to-have feature block the core Play button—wrap non-critical services in strict timeouts and fall back to simpler pre-built lists when they stall. With bulkheads and circuit breakers (Hystrix/Resilience4j), if personalized ranking trips open, the Playback API degrades cleanly to cached regional Top-10 rows or a static CDN genre list—keeping "Start Play" at 99.99% uptime.',
        ddiaTag: 'DDIA Ch. 8 · Circuit Breakers & Graceful Fallback',
      },
      {
        question:
          'Why do fixed server thread limits fail during sudden slowdowns, and how do Cell-Based Isolation plus Adaptive Concurrency prevent meltdowns?',
        staffAnswer:
          'A fixed request cap either wastes capacity when healthy or lets queues balloon when a backend slows down—triggering client retries that multiply load 5x. Netflix limits blast radius with Cell Isolation (grouping users into independent pods) and uses Adaptive Concurrency Limiters grounded in Little’s Law (L = λW): as response speed diverges from baseline, the edge shrinks in-flight requests and sheds low-priority calls before databases choke.',
        ddiaTag: 'DDIA Ch. 8 · Cell Isolation & Adaptive Load Shedding',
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
    title: 'Free-Build Sandbox',
    subtitle: 'Test a million daily users or try your own traffic',
    companyTag: 'Sandbox',
    gridCols: 14,
    gridRows: 9,
    budgetPerHour: 9999,
    sustainSeconds: 4,
    conceptTitle: 'Open Architecture Playground & Cloud Trade-Off Lab',
    conceptBrief:
      'Open Stress Test to size a photo feed for a million daily users. Try the busiest part of the day, find the first overloaded building and change one thing at a time. You can also set your own traffic.',
    ddiaReference: 'DDIA Ch. 1–12 · Reliability, Scalability & Maintainability',
    interviewRule:
      'Great engineers do not over-build on day one. Measure the real bottleneck, state your trade-offs clearly, and add complexity only when traffic actually demands it.',
    sqlBoltChecklistTip:
      'Try dragging one traffic slider up at a time—like Big Uploads, Live Chat, Viral Spikes, or Payments—and watch live metrics show which server becomes the bottleneck.',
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
        label: 'Custom Traffic Simulator',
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
        label: 'Firewall Gateway (WAF)',
        config: { rateLimitRps: 900 },
      },
      {
        id: 'sb-lb',
        kind: 'load_balancer',
        gridX: 6,
        gridY: 4,
        tier: 1,
        label: 'Load Balancer',
      },
      {
        id: 'sb-app1',
        kind: 'app_server',
        gridX: 9,
        gridY: 3,
        tier: 2,
        label: 'App Server A',
      },
      {
        id: 'sb-app2',
        kind: 'app_server',
        gridX: 9,
        gridY: 5,
        tier: 2,
        label: 'App Server B',
      },
      {
        id: 'sb-cache',
        kind: 'cache',
        gridX: 11,
        gridY: 3,
        tier: 1,
        label: 'Memory Cache',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'sb-sql',
        kind: 'sql_db',
        gridX: 11,
        gridY: 5,
        tier: 2,
        label: 'Main SQL Database',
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
          label: 'Custom Traffic Simulator',
        },
        {
          id: 'sb-dns',
          kind: 'dns',
          gridX: 2,
          gridY: 4,
          tier: 1,
          label: 'Global DNS Router',
        },
        {
          id: 'sb-cdn',
          kind: 'cdn',
          gridX: 4,
          gridY: 0,
          tier: 1,
          label: 'Global CDN',
        },
        {
          id: 'sb-gw1',
          kind: 'gateway',
          gridX: 4,
          gridY: 3,
          tier: 1,
          label: 'Firewall Gateway A',
          config: { rateLimitRps: 800 },
        },
        {
          id: 'sb-gw2',
          kind: 'gateway',
          gridX: 4,
          gridY: 5,
          tier: 1,
          label: 'Firewall Gateway B',
          config: { rateLimitRps: 800 },
        },
        {
          id: 'sb-ws',
          kind: 'ws_gateway',
          gridX: 4,
          gridY: 7,
          tier: 1,
          label: 'Live WebSocket Gateway',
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
          label: 'Backup Load Balancer A',
        },
        {
          id: 'sb-lb2',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 5,
          tier: 1,
          label: 'Backup Load Balancer B',
        },
        {
          id: 'sb-fan',
          kind: 'fanout_worker',
          gridX: 6,
          gridY: 8,
          tier: 1,
          label: 'Fan-Out Worker',
        },
        {
          id: 'sb-trans',
          kind: 'transcoder',
          gridX: 9,
          gridY: 0,
          tier: 1,
          label: 'Video Transcoder',
        },
        {
          id: 'sb-q',
          kind: 'queue',
          gridX: 8,
          gridY: 2,
          tier: 1,
          label: 'Background Job Queue',
        },
        {
          id: 'sb-app1',
          kind: 'app_server',
          gridX: 8,
          gridY: 4,
          tier: 2,
          label: 'App Server A',
        },
        {
          id: 'sb-app2',
          kind: 'app_server',
          gridX: 8,
          gridY: 6,
          tier: 2,
          label: 'App Server B',
        },
        {
          id: 'sb-obj',
          kind: 'object_storage',
          gridX: 12,
          gridY: 1,
          tier: 1,
          label: 'Object File Storage',
        },
        {
          id: 'sb-cache',
          kind: 'cache',
          gridX: 10,
          gridY: 3,
          tier: 1,
          label: 'Memory Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'sb-db',
          kind: 'sharded_db',
          gridX: 13,
          gridY: 3,
          tier: 1,
          label: 'Sharded NoSQL Database',
          config: { shardCount: 8, storageEngine: 'lsm-tree' },
        },
        {
          id: 'sb-sql',
          kind: 'sql_db',
          gridX: 11,
          gridY: 6,
          tier: 2,
          label: 'Safe Main SQL Database',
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
          label: 'Auto-Healer Monitor',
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
        label: 'Earn a Top Architecture Grade (A or S)',
        detail:
          'Balance Reliability, Uptime, Scalability, and Maintainability to earn Grade A or S.',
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
        label: 'Keep Your Custom Setup Online (>= 97.0%)',
        detail:
          'Handle your custom traffic mix cleanly with >= 97.0% uptime.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 97 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 97.0%',
        }),
      },
      {
        id: 'sb-pillars',
        label: 'Strong Reliability & Scalability (>= 80)',
        detail:
          'Keep both Reliability and Scalability scores at 80 or above.',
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
      'For the million-user exercise, use the starting city, not the sample solution. At 20 requests per person per day, the average is about 231 per second. A fivefold peak needs room for 1,158.',
      'Photo feed: where can the CDN find a missing image? Where should uploads go instead of your main database?',
      'Photo feed: add Object Storage. Wire Edge CDN → Object Storage and Gateway → File Splitter → Object Storage. Let the city recover. Compare cost and speed, then try losing one app server.',
      'API only: all 1,158 requests now need the app. Add a second Internet → Gateway → Load Balancer path. Try tier 3 for the load balancer, cache and database. Which upgrade helps most?',
      'For other workloads, try a Chunker, Transcoder and Object Storage for video, WebSockets for live chat, or Fan-Out for viral posts.',
    ],
    staffProbes: [
      {
        question:
          'Why is the PACELC rule more practical than CAP alone when choosing a database in a real system design review?',
        staffAnswer:
          'CAP only describes what happens during rare network outages, whereas PACELC also asks the everyday question: when everything is healthy, do you want faster answers or strictly up-to-the-millisecond accuracy? CAP forces a trade-off between Consistency and Availability during a Partition; PACELC adds "Else, choose Latency vs. Consistency." For example, DynamoDB and Cassandra pick fast local reads with eventual consistency (PA/EL), whereas Google Spanner and CockroachDB pay cross-region wait time for strict global consistency (PC/EC).',
        ddiaTag: 'DDIA Ch. 9 · Real-World CAP & PACELC Trade-Offs',
      },
      {
        question:
          'How do you do crisp back-of-the-envelope capacity math in the first 5 minutes of an interview without drowning in arithmetic?',
        staffAnswer:
          'Round numbers to clean powers of 10 so you can spot the real bottleneck in your head in 60 seconds. Use 1 day ≈ 100,000 seconds (10^5): 100M daily users × 10 actions/day = 1B requests/day ≈ 10,000 average req/s, and 3x–5x busy-hour peaks = 30k–50k req/s. Multiply by item size (1 KB JSON vs. 10 MB video) to see right away whether CPU, database writes, disk capacity, or video bandwidth is your main limit.',
        ddiaTag: 'DDIA Ch. 1 · Quick Capacity & Traffic Math',
      },
      {
        question:
          'What clear warning signs justify stepping up from one SQL database to Caching -> Read Replicas -> Queues -> Sharding?',
        staffAnswer:
          'Only add a new layer when a real bottleneck shows up—otherwise you pay extra cost and complexity for nothing. Add a Cache when popular reads repeat and spike database CPU; add Read Replicas when diverse reads max out the main database while writes stay modest; add Queues when traffic bursts or slow background jobs cause delays; and introduce Sharding last—only when writes or total data outgrow one machine—because sharding permanently complicates cross-table joins.',
        ddiaTag: 'DDIA Ch. 1 & Ch. 6 · Step-by-Step Scaling',
      },
    ],
  },
];
