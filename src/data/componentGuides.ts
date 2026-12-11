import { NODE_CATALOG } from './nodeCatalog';
import type {
  CityEdge,
  CityNode,
  MissionDefinition,
  NodeEducationEntry,
  NodeKind,
} from '../types/game';

const SOURCE_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>([
  'internet',
  'celebrity_source',
]);

const ARCHITECTURE_FLOW_ORDER: readonly NodeKind[] = [
  'dns',
  'cdn',
  'gateway',
  'load_balancer',
  'app_server',
  'ws_gateway',
  'chunker',
  'queue',
  'transcoder',
  'fanout_worker',
  'cache',
  'sql_db',
  'read_replica',
  'sharded_db',
  'object_storage',
  'monitor',
];

const NODE_NOUN_FORMS: Record<NodeKind, { singular: string; plural: string }> = {
  internet: { singular: 'Global Internet source', plural: 'Global Internet sources' },
  celebrity_source: { singular: 'Celebrity Hot-Key source', plural: 'Celebrity Hot-Key sources' },
  dns: { singular: 'Anycast DNS node', plural: 'Anycast DNS nodes' },
  cdn: { singular: 'Edge CDN', plural: 'Edge CDNs' },
  gateway: { singular: 'API Gateway', plural: 'API Gateways' },
  load_balancer: { singular: 'Load Balancer', plural: 'Load Balancers' },
  app_server: { singular: 'App Server', plural: 'App Servers' },
  ws_gateway: { singular: 'WebSocket Gateway', plural: 'WebSocket Gateways' },
  chunker: { singular: 'Upload Chunker', plural: 'Upload Chunkers' },
  transcoder: { singular: 'Media Transcoder', plural: 'Media Transcoders' },
  fanout_worker: { singular: 'Fan-Out Worker', plural: 'Fan-Out Workers' },
  queue: { singular: 'Message Queue', plural: 'Message Queues' },
  cache: { singular: 'In-Memory Cache', plural: 'In-Memory Caches' },
  sql_db: { singular: 'Primary SQL DB', plural: 'Primary SQL DBs' },
  read_replica: { singular: 'Read Replica', plural: 'Read Replicas' },
  sharded_db: { singular: 'Sharded NoSQL DB', plural: 'Sharded NoSQL DBs' },
  object_storage: { singular: 'Object Storage bucket', plural: 'Object Storage buckets' },
  monitor: { singular: 'Observability Tower', plural: 'Observability Towers' },
};

function formatNodeNoun(kind: NodeKind, count: number): string {
  const forms = NODE_NOUN_FORMS[kind];
  return count === 1 ? forms.singular : forms.plural;
}

export const COMPONENT_GUIDES: Record<NodeKind, NodeEducationEntry> = {
  internet: {
    kind: 'internet',
    headline: 'External Client Traffic Ingress Source',
    whatIsIt:
      'Represents millions of real-world browsers, mobile apps, payment terminals, and abusive botnets sending live traffic into your system boundary.',
    whenToUse:
      'Provided automatically by each mission as your traffic entry point. Wire it directly into your edge perimeter—DNS, Edge CDN, API Gateway, or Load Balancer.',
    scalingRule:
      'Fixed mission ingress (1–2 sources max). Protect downstream tiers with CDN offload, WAF rate limiting, and horizontal Load Balancers.',
    maxCount: 2,
    sweetSpot: '1 ingress',
    capTitle: 'Max 2 Internet Sources Reached',
    capReason:
      'Traffic sources are mission-defined load generators — capping at 2 Global Internet nodes keeps topologies realistic and legible.',
    recommendedAlternative:
      'Adjust traffic mix sliders in Sandbox mode or route your existing ingress cleanly into DNS, CDN, and API Gateway.',
  },

  celebrity_source: {
    kind: 'celebrity_source',
    headline: 'Viral Hot-Key & Mega-Follower Traffic Source',
    whatIsIt:
      'Simulates extreme Zipfian skew from mega-celebrity accounts (10M+ followers) whose posts trigger thundering-herd read storms and hot-partition meltdowns across unprotected databases.',
    whenToUse:
      'Appears in high-scale social missions to test whether your architecture combines In-Memory Cache, Event Logs, and Hybrid Push/Pull Fan-Out Workers.',
    scalingRule:
      'Fixed viral ingress (1–2 sources max). Absorb skew using Cache + Fan-Out Workers + Consistent-Hash Shards rather than throwing raw SQL nodes at it.',
    maxCount: 2,
    sweetSpot: '1 viral source',
    capTitle: 'Max 2 Celebrity Sources Reached',
    capReason:
      'Celebrity emitters are mission-defined hot-key stress generators — capping at 2 prevents duplicate unrealistic viral sources.',
    recommendedAlternative:
      'Shield downstream stores with In-Memory Cache, Message Queue buffering, and Fan-Out Workers.',
  },

  dns: {
    kind: 'dns',
    headline: 'Global Anycast DNS & Geo-Routing',
    whatIsIt:
      'The internet phonebook at the front of your architecture. Resolves hostnames to the nearest healthy regional PoP via Anycast/GeoDNS and steers traffic away from unhealthy regions using automated health checks.',
    whenToUse:
      'Place at the very front of public traffic to route global users cleanly to Edge CDN and regional Gateways/Load Balancers with multi-region failover.',
    scalingRule:
      'Sweet spot: 1 Anycast DNS (2 for dual-provider active-active resilience). ISP resolvers cache records globally—you never need a fleet of DNS servers.',
    maxCount: 2,
    sweetSpot: '1–2 global edges',
    capTitle: 'Max 2 DNS Nodes Reached',
    capReason:
      "Don't add more than 2 Anycast DNS nodes — DNS responses are cached across global ISP resolvers and handle millions of lookups/sec. Two providers already give full active-active redundancy.",
    recommendedAlternative:
      'Put Edge CDN and API Gateway behind DNS to offload static traffic and drop volumetric attacks.',
  },

  cdn: {
    kind: 'cdn',
    headline: 'Globally Distributed Edge CDN',
    whatIsIt:
      'Hundreds of edge Points of Presence (PoPs) sitting milliseconds from end users that cache immutable static files (images, JS/CSS, transcoded HLS video chunks)—serving 85–92% of static reads at the edge without touching your origin.',
    whenToUse:
      'Whenever your workload serves static assets or streaming video chunks. CDN is the highest-ROI component for slashing origin compute load, p99 latency, and bandwidth bills.',
    scalingRule:
      'Sweet spot: 1 CDN distribution (2 for multi-CDN failover at Netflix/YouTube scale). Always back it with Object Storage as the durable origin.',
    maxCount: 2,
    sweetSpot: '1–2 distributions',
    capTitle: 'Max 2 Edge CDNs Reached',
    capReason:
      "Don't add more than 2 Edge CDNs — a single global CDN spans hundreds of edge PoPs worldwide (2 enables multi-CDN failover). Adding more splits cache warmth and hurts hit ratios.",
    recommendedAlternative:
      'Upgrade your CDN tier for a higher edge hit rate, or add Object Storage behind it as the static origin.',
  },

  gateway: {
    kind: 'gateway',
    headline: 'Edge Perimeter: Rate Limiting, WAF & Auth (Xu Ch. 4)',
    whatIsIt:
      'Your L7 security and traffic-control front door. Terminates TLS, validates auth tokens, enforces per-client rate limits, drops volumetric DDoS botnets before they reach compute, and deduplicates retried payments with idempotency keys.',
    whenToUse:
      'At the perimeter of every public API—essential whenever facing DDoS waves, abusive scrapers, bursty tenants, or financial payment traffic requiring strict idempotency.',
    scalingRule:
      'Sweet spot: 1–2 edge gates (max 3). Switch rate-limiter algorithms or upgrade tiers instead of stacking redundant gateways in series.',
    maxCount: 3,
    sweetSpot: '1–2 edge gates',
    capTitle: 'Max 3 API Gateways Reached',
    capReason:
      "Don't add more than 3 API Gateways — 1–2 managed edge gateways already filter millions of requests/sec across PoPs. Chaining extra gateways wastes latency hops and budget without blocking more attacks.",
    recommendedAlternative:
      'Switch to Sliding Window mode for tighter burst & idempotency protection, upgrade tier, or put Edge CDN in front for static offload.',
    configField: 'gatewayMode',
    variantGroupLabel: 'Rate Limiter Algorithm (Xu Ch. 4)',
    defaultVariant: 'token-bucket',
    variants: [
      {
        value: 'token-bucket',
        label: 'Token Bucket (Burst-Friendly)',
        shortTag: 'TOKEN',
        summary:
          'Refills a fixed-size bucket at a steady rate while each request consumes one token. Legitimate short user bursts glide through using saved tokens while sustained floods receive HTTP 429.',
        pros: [
          'Memory-efficient (just token count + timestamp per client)',
          'Permits natural short traffic bursts without false 429s',
          'Ultra-fast O(1) edge evaluation with minimal latency',
        ],
        cons: [
          'Can allow brief double-burst spikes across refill intervals',
          'Less strict window-edge enforcement than sliding window',
          'Bucket size and refill rate require careful tuning',
        ],
        bestFor:
          'Public REST APIs, mobile clients with intermittent bursts, general WAF perimeters',
        simEffect: 'Burst-friendly rate limiting · standard latency · solid DDoS filtering',
      },
      {
        value: 'sliding-window',
        label: 'Sliding Window + Idempotency',
        shortTag: 'SLIDING',
        summary:
          'Evaluates weighted request rates across a rolling window to eliminate boundary burst spikes, paired with idempotency-key deduplication so retried payments and abusive bots never slip past the edge.',
        pros: [
          'Eliminates fixed-window boundary burst leaks completely',
          'Stronger bot/DDoS filtering and payment retry deduplication',
          'Smooths downstream database lock contention under pressure',
        ],
        cons: [
          'Slightly higher edge state overhead per active client key',
          'Small evaluation overhead (+2ms) vs simple token bucket',
          'Stricter throttling on legitimately bursty clients',
        ],
        bestFor:
          'Stripe payment gateways, anti-DDoS defense, strict SLA multi-tenant APIs',
        simEffect: 'Stricter attack drop + payment idempotency protection · +2ms edge check',
      },
    ],
  },

  load_balancer: {
    kind: 'load_balancer',
    headline: 'Traffic Distributor (L4 Network vs L7 Application)',
    whatIsIt:
      'Sits in front of your server fleet, continuously runs health checks, spreads incoming requests evenly across healthy nodes, eliminates single-server points of failure (SPOFs), and enables zero-downtime rolling deployments.',
    whenToUse:
      'Whenever you run 2+ stateless servers, need automatic failover when a machine crashes, or want smart routing across specialized backend tiers.',
    scalingRule:
      'Sweet spot: 1 managed LB (2 for active-active HA). Never chain 4+ LBs—scale stateless app servers behind it instead.',
    maxCount: 3,
    sweetSpot: '1–2',
    capTitle: 'Max 3 Load Balancers Reached',
    capReason:
      "Don't add more than 3 Load Balancers — a single managed L4/L7 LB already handles millions of RPS (2 for active-active multi-AZ failover). Adding more just adds latency hops and billable hours with zero scaling gain.",
    recommendedAlternative:
      'Scale your stateless App Servers behind the LB or switch to L4 Network mode for raw throughput.',
    configField: 'lbMode',
    variantGroupLabel: 'Load Balancer Type (OSI Layer)',
    defaultVariant: 'l7-application',
    variants: [
      {
        value: 'l7-application',
        label: 'L7 Application LB (ALB)',
        shortTag: 'L7 HTTP',
        summary:
          'Inspects HTTP headers, URL paths (/upload, /api, /static), cookies & gRPC metadata; routes smartly to specialized tiers (Chunker, CDN, App); handles TLS termination & sticky sessions.',
        pros: [
          'Smart path, host & content-based routing to specialized tiers',
          'Native WAF integration, TLS termination & sticky sessions',
          'HTTP/2 & gRPC request-level multiplexing aware',
        ],
        cons: [
          'Slightly higher CPU overhead parsing HTTP payloads',
          '+4ms added latency compared to L4 kernel pass-through',
          'Lower raw concurrent TCP connection ceiling than NLB',
        ],
        bestFor: 'Microservices, REST/gRPC APIs, YouTube/Meta multi-path routing',
        simEffect: 'Smart L7 path routing · 1.0x capacity · standard latency',
      },
      {
        value: 'l4-network',
        label: 'L4 Network LB (NLB)',
        shortTag: 'L4 TCP',
        summary:
          'Routes strictly on IP address & TCP/UDP port without parsing HTTP payloads; operates at kernel/wire speed with ultra-low latency and massive connection throughput.',
        pros: [
          '1.55x raw throughput capacity at kernel/wire speed',
          '-3ms lower latency (zero HTTP header/body parsing)',
          'Handles millions of persistent TCP & WebSocket connections',
        ],
        cons: [
          'Blind to HTTP paths, headers & cookies',
          'Cannot separate /static from /api or /upload on its own',
          'No L7 cookie stickiness or content-aware WAF rules',
        ],
        bestFor: 'WhatsApp WebSockets, gaming, high-throughput TCP/gRPC pass-through',
        simEffect: '+55% raw QPS capacity · -3ms latency · L4 pass-through',
      },
    ],
  },

  app_server: {
    kind: 'app_server',
    headline: 'Stateless Application Compute Tier',
    whatIsIt:
      'Executes your API routes, auth checks, business logic, and downstream database/cache orchestration. Because it holds zero local user state (shared-nothing), any replica can serve any request—making horizontal scaling and failover seamless.',
    whenToUse:
      'Every dynamic service needs stateless compute behind a Load Balancer. Run at least 2 instances in production so a single node crash never causes downtime, and keep raw heavy uploads off this tier.',
    scalingRule:
      'Sweet spot: 2–5 stateless nodes (max 8). Upgrade existing instances to Tier 2/3 or offload reads to Cache & CDN before adding 8+ app servers.',
    maxCount: 8,
    sweetSpot: '2–5 stateless nodes',
    capTitle: 'Max 8 App Servers Reached',
    capReason:
      "Don't spam more than 8 App Servers — before scaling compute further, upgrade existing instances to Tier 2/3 or offload reads to Cache & CDN so you aren't paying compute bills for a database bottleneck!",
    recommendedAlternative:
      'Upgrade existing App Servers to Tier 2/3, add an In-Memory Cache or CDN for read offload, or decouple heavy work with a Message Queue.',
    configField: 'computeMode',
    variantGroupLabel: 'Compute Runtime',
    defaultVariant: 'containers',
    variants: [
      {
        value: 'containers',
        label: 'Stateless Containers (ECS / Cloud Run)',
        shortTag: 'CONTAINERS',
        summary:
          'Warm, always-on container replicas behind your Load Balancer with persistent database connection pools, steady throughput, and predictable p99 latency without cold starts.',
        pros: [
          'Consistent throughput & predictable p99 latency (no cold starts)',
          'Maintains warm SQL/Redis connection pools cleanly',
          'Cost-effective under sustained baseline production traffic',
        ],
        cons: [
          'Pays hourly baseline even during quiet off-peak periods',
          'Horizontal autoscaling takes 15–60s to warm new pods',
          'Requires capacity right-sizing and health-probe tuning',
        ],
        bestFor: 'Steady high-QPS APIs, low-latency checkout flows, persistent DB pooling',
        simEffect: 'Steady throughput · predictable p99 latency · standard hourly cost',
      },
      {
        value: 'serverless',
        label: 'Serverless Functions (Lambda / Fluid)',
        shortTag: 'SERVERLESS',
        summary:
          'Event-driven ephemeral compute that scales instantaneously for sudden traffic bursts and scales down to zero when idle—slashing idle compute spend at the cost of occasional cold starts.',
        pros: [
          'Lower idle hourly cost (-20%) with elastic burst capacity',
          'Zero host management or manual capacity pre-warming',
          'Absorbs sudden irregular spikes without over-provisioning',
        ],
        cons: [
          'Occasional cold-start tail-latency bumps (+6ms p99)',
          'High concurrency can exhaust SQL DB connection limits',
          'Execution time limits restrict long-running jobs',
        ],
        bestFor: 'Spiky consumer apps, webhooks, intermittent bursts, tight hourly budgets',
        simEffect: '-20% hourly cost · elastic burst headroom · +6ms cold-start latency',
      },
    ],
  },

  ws_gateway: {
    kind: 'ws_gateway',
    headline: 'Stateful Persistent WebSocket Gateway',
    whatIsIt:
      'Maintains tens of thousands of long-lived, full-duplex TCP/WebSocket connections per instance so chat messages, presence heartbeats, and live feed pushes arrive in milliseconds without HTTP polling.',
    whenToUse:
      'Whenever your workload includes real-time bi-directional streams (WhatsApp chat, multiplayer state, live notifications). Put an L4 Network LB in front and a Message Queue + Cache behind.',
    scalingRule:
      'Sweet spot: 1–3 WebSocket Gateways (max 4). Keep gateways lightweight—offload persistence and cross-gateway routing to Queue, Cache, and Sharded DB.',
    maxCount: 4,
    sweetSpot: '1–3 socket pools',
    capTitle: 'Max 4 WebSocket Gateways Reached',
    capReason:
      "Don't add more than 4 WebSocket Gateways — each stateful gateway already sustains hundreds of thousands of open sockets. Multiplying gateways without scaling pub/sub brokers just fragments connection routing.",
    recommendedAlternative:
      'Switch your Load Balancer to L4 Network mode, upgrade gateway tier, or buffer fan-out through an Event Log Queue.',
  },

  chunker: {
    kind: 'chunker',
    headline: 'Multipart & Frame Upload Ingestion Engine',
    whatIsIt:
      'Intercepts massive monolithic uploads ("freight trucks" like 4K videos or multi-GB backups) and slices them into small, independent, resumable chunks—preventing large payloads from jamming App Servers or failing mid-upload on flaky networks.',
    whenToUse:
      'Whenever users upload heavy videos or binary files (YouTube, Drive, WhatsApp media). Route freight uploads directly into an Upload Chunker feeding Object Storage and a Message Queue.',
    scalingRule:
      'Sweet spot: 1–2 upload splitters (max 4). Pair with Object Storage, Message Queue, and Media Transcoders so chunks process in parallel.',
    maxCount: 4,
    sweetSpot: '1–2 splitters',
    capTitle: 'Max 4 Upload Chunkers Reached',
    capReason:
      "Don't add more than 4 Upload Chunkers — 1–2 multipart ingestion splitters easily saturate presigned object uploads. Adding more chunkers won't unblock slow downstream transcoders or storage.",
    recommendedAlternative:
      'Upgrade Chunker tier, tune chunk factor, or scale downstream Message Queues and Media Transcoders.',
    configField: 'chunkMode',
    variantGroupLabel: 'Chunking Protocol',
    defaultVariant: 'multipart-tus',
    variants: [
      {
        value: 'multipart-tus',
        label: 'Resumable Multipart / TUS',
        shortTag: 'TUS / S3',
        summary:
          'Splits large binary files into fixed byte-range parts (e.g., 5–16MB) uploaded in parallel with checksums and resumable offsets—so interrupted mobile uploads resume from the last part instead of restarting at 0%.',
        pros: [
          'Works universally for any large file (video, backups, archives)',
          'Resumable over unreliable mobile links with per-part retries',
          'Streams directly into S3/GCS multipart Object Storage',
        ],
        cons: [
          'Byte-range slices ignore video keyframe boundaries',
          'Downstream encoders must reassemble or seek before transcoding',
          'Requires lifecycle rules to clean up abandoned upload parts',
        ],
        bestFor: 'General cloud storage, WhatsApp media attachments, resumable mobile uploads',
        simEffect: 'Resumable byte-range splitting · universal binary durability',
      },
      {
        value: 'gop-video',
        label: 'GOP Video Frame Segmenter',
        shortTag: 'GOP VIDEO',
        summary:
          'Splits raw video uploads cleanly on Group-of-Pictures (GOP) keyframe boundaries so every segment is independently decodable—unlocking massively parallel DAG transcoding across worker fleets.',
        pros: [
          'Every chunk encodes independently in parallel (huge DAG speedup)',
          'Cuts YouTube/Netflix end-to-end video publish time dramatically',
          'Produces clean adaptive bitrate HLS/DASH segments directly',
        ],
        cons: [
          'Video-specific demuxing adds ingest complexity vs raw bytes',
          'Slightly higher CPU inspecting container keyframes at ingest',
          'Not applicable to arbitrary non-video binary files',
        ],
        bestFor: 'YouTube/Netflix 4K ingestion, parallel DAG transcoding pipelines',
        simEffect: '+25% downstream transcode parallelism · HLS/DASH-ready chunks',
      },
    ],
  },

  transcoder: {
    kind: 'transcoder',
    headline: 'Async Media Encoding DAG Workers',
    whatIsIt:
      'CPU/GPU-intensive worker fleet that pulls raw video chunks from a Message Queue and encodes them into multi-bitrate HLS/DASH renditions (4K, 1080p, 720p, 360p) before publishing playable segments to Object Storage and CDN.',
    whenToUse:
      'Behind an Upload Chunker and Message Queue whenever your architecture processes uploaded video or heavy media streams (YouTube, Reels, Netflix).',
    scalingRule:
      'Sweet spot: 1–3 Transcoder pools (max 4). Always keep a Message Queue upstream to buffer upload surges and prevent worker overload.',
    maxCount: 4,
    sweetSpot: '1–3 worker pools',
    capTitle: 'Max 4 Media Transcoders Reached',
    capReason:
      "Don't add more than 4 Media Transcoder pools — GPU/encoding fleets are expensive. Upgrade existing worker tiers or enable GOP Video chunking for parallel DAG speedup first.",
    recommendedAlternative:
      'Upgrade Transcoder tier, switch your Upload Chunker to GOP Video mode, or add a Message Queue buffer upstream.',
  },

  fanout_worker: {
    kind: 'fanout_worker',
    headline: 'Hybrid Push/Pull Timeline Fan-Out Workers',
    whatIsIt:
      'Solves the classic "celebrity problem" (DDIA Ch. 1): pre-materializes home timelines asynchronously (fan-out-on-write) for normal accounts, while merging mega-celebrity posts at read time (fan-out-on-read) to avoid 10M-row write amplification.',
    whenToUse:
      'Whenever viral celebrity posts or social feed updates trigger hot-key spikes and database write storms (Meta, X/Twitter, Instagram).',
    scalingRule:
      'Sweet spot: 1–2 Fan-Out Worker pools (max 4). Buffer incoming writes in a Message Queue and materialize hot feeds into In-Memory Cache.',
    maxCount: 4,
    sweetSpot: '1–2 worker pools',
    capTitle: 'Max 4 Fan-Out Workers Reached',
    capReason:
      "Don't add more than 4 Fan-Out Worker pools — if celebrity traffic is still bottlenecked, the real choke point is uncached hot-key reads or missing queue buffering, not worker count.",
    recommendedAlternative:
      'Add an In-Memory Cache for celebrity hot keys, switch your Queue to Event Log mode, or upgrade worker tier.',
  },

  queue: {
    kind: 'queue',
    headline: 'Async Buffer & Event Broker (DDIA Ch. 11)',
    whatIsIt:
      'A durable asynchronous broker placed between fast producers and slower consumers. It absorbs sudden traffic bursts, levels load smoothly across downstream workers, and isolates failures so a slow consumer never crashes your user-facing API.',
    whenToUse:
      'Whenever work can finish asynchronously outside the user HTTP round-trip—video transcoding, timeline fan-out, payment webhooks, email/push notifications, or shock-absorbing write spikes.',
    scalingRule:
      'Sweet spot: 1–2 brokers (max 4). Scale downstream consumers (Transcoders, Fan-Out Workers) instead of multiplying independent queues.',
    maxCount: 4,
    sweetSpot: '1–2 brokers',
    capTitle: 'Max 4 Message Queues Reached',
    capReason:
      "Don't add more than 4 Message Queues — 1–2 partitioned broker clusters already move hundreds of thousands of messages/sec. Adding more queues fragments topics and complicates consumer offsets.",
    recommendedAlternative:
      'Switch to Event Log (Kafka) mode for +30% buffer & throughput, upgrade broker tier, or add downstream consumer workers.',
    configField: 'queueMode',
    variantGroupLabel: 'Broker Architecture (DDIA Ch. 11)',
    defaultVariant: 'task-queue',
    variants: [
      {
        value: 'task-queue',
        label: 'Task Queue (SQS / RabbitMQ)',
        shortTag: 'TASK MQ',
        summary:
          'Transient mailbox where competing consumers pull independent jobs, process them, and acknowledge deletion. Excels at per-message retries, visibility timeouts, and dead-letter isolation.',
        pros: [
          'Effortless competing-consumer scaling with per-job acks',
          'Built-in Dead-Letter Queues (DLQ) isolate poison messages',
          'Minimal operational tuning for background job workers',
        ],
        cons: [
          'Messages vanish once acknowledged—no historical replay',
          'No strict global or partition-wide ordering guarantees',
          'Harder to fan out the same stream to multiple independent services',
        ],
        bestFor: 'Video encoding tasks, email/push workers, async Stripe webhooks',
        simEffect: 'Standard broker capacity · per-job retry & DLQ fault isolation',
      },
      {
        value: 'event-log',
        label: 'Event Log (Kafka / Kinesis)',
        shortTag: 'EVENT LOG',
        summary:
          'Durable append-only partitioned commit log retained on disk. Multiple independent consumer groups track their own offsets, unlocking high-throughput streaming, strict per-key ordering, and full event replay.',
        pros: [
          '+30% buffer depth & sustained throughput via sequential log I/O',
          'Multiple consumer groups read the same stream independently',
          'Full ordered history replay for recovery & analytics rebuilds',
        ],
        cons: [
          'Partition count caps maximum consumer parallelism',
          'Consumer group rebalances can briefly pause partitions',
          'Selective single-message retries require custom retry topics',
        ],
        bestFor: 'CDC pipelines, WhatsApp/Meta fan-out streams, high-volume event backbones',
        simEffect: '+30% buffer & throughput · ordered replayable event log',
      },
    ],
  },

  cache: {
    kind: 'cache',
    headline: 'Sub-Millisecond RAM Key-Value Store (Redis / Valkey)',
    whatIsIt:
      'An ultra-fast in-memory store sitting in front of your databases that serves repeated reads and viral hot keys in single-digit milliseconds—absorbing 75–90% of read load before queries ever hit disk.',
    whenToUse:
      'Whenever database CPU spikes on repeated reads, p99 read latency drifts upward, or viral celebrity keys threaten to stampede your SQL/NoSQL layer.',
    scalingRule:
      'Sweet spot: 1–2 clusters (max 4). Use TTL jitter, singleflight coalescing, and clean invalidation strategies instead of scattering 5+ independent caches.',
    maxCount: 4,
    sweetSpot: '1–2 clusters',
    capTitle: 'Max 4 Cache Clusters Reached',
    capReason:
      "Don't add more than 4 Cache clusters — 1–2 Redis/Valkey clusters already serve 100k+ ops/sec. Too many independent caches fragment hit ratios and create invalidation nightmares.",
    recommendedAlternative:
      'Upgrade your existing Cache cluster tier, tune your caching strategy, or offload static traffic to Edge CDN.',
    configField: 'cacheStrategy',
    variantGroupLabel: 'Caching Strategy',
    defaultVariant: 'cache-aside',
    variants: [
      {
        value: 'cache-aside',
        label: 'Cache-Aside (Lazy Loading)',
        shortTag: 'LAZY',
        summary:
          'Application checks the cache first; on a miss, it queries the DB and writes the result into RAM with a TTL. Only data that is actually requested consumes memory.',
        pros: [
          'Resilient: traffic gracefully falls back to DB if cache restarts',
          'Only requested hot keys occupy expensive RAM',
          'Simple, universal pattern for general read-heavy APIs',
        ],
        cons: [
          'First cold read incurs a cache-miss round-trip penalty',
          'Brief staleness window until TTL expiry or explicit delete',
          'Hot-key expiration can cause stampedes without jitter/locks',
        ],
        bestFor: 'General REST APIs, user profiles, timelines, read-heavy web services',
        simEffect: 'Standard hit ratio · lowest hop latency · graceful DB fallback',
      },
      {
        value: 'write-through',
        label: 'Write-Through (Sync Populate)',
        shortTag: 'W-THRU',
        summary:
          'Every write updates cache and backing database synchronously together so newly written values stay warm and immediately fresh for subsequent reads with minimal staleness.',
        pros: [
          'Near-zero stale reads immediately following writes',
          '+1% higher hit ratio from pre-warmed written keys',
          'Avoids cold-miss latency spikes on freshly created records',
        ],
        cons: [
          '+3ms write latency waiting for dual synchronous updates',
          'Wastes RAM caching keys that are written once and never read',
          'Cache failures can block writes unless fallback bypass exists',
        ],
        bestFor: 'Read-after-write feeds, leaderboards, sessions, frequently updated state',
        simEffect: '+1% hit rate · +3ms write latency · fresher post-write consistency',
      },
      {
        value: 'read-through',
        label: 'Read-Through (Inline Loader)',
        shortTag: 'R-THRU',
        summary:
          'The cache tier itself transparently loads missing keys from the backing database on a miss and coalesces concurrent identical misses (singleflight) so only one DB query fires per hot key.',
        pros: [
          'Highest hit ratio (+1.5%) with simplified application code',
          'Request coalescing protects databases from cache stampedes',
          'Centralizes TTL policy and loader logic in one tier',
        ],
        cons: [
          'Tightly couples cache loader plugin to database schema',
          'First cold read still waits on synchronous DB fetch',
          'Harder to trace loader failures hidden behind cache facade',
        ],
        bestFor: 'High-concurrency catalogs, viral celebrity keys, hot-read services',
        simEffect: '+1.5% hit rate · stampede coalescing · standard hop latency',
      },
    ],
  },

  sql_db: {
    kind: 'sql_db',
    headline: 'Single-Leader ACID Relational Primary (DDIA Ch. 3 & 7)',
    whatIsIt:
      'Your authoritative single-leader relational store guaranteeing strict ACID transactions, foreign-key constraints, and serializable write integrity via a durable write-ahead log (WAL). Every core write and payment ledger entry commits here.',
    whenToUse:
      'Whenever strict correctness beats raw horizontal write scale: Stripe payments, financial ledgers, inventory locks, bookings, and relational source-of-truth records.',
    scalingRule:
      'Sweet spot: 1 primary (2 only for active-standby HA failover). Scale reads with Cache & Read Replicas, or move high-volume writes to Sharded NoSQL DB.',
    maxCount: 2,
    sweetSpot: '1 primary (2 for HA)',
    capTitle: 'Max 2 Primary SQL DBs Reached',
    capReason:
      "Don't add more than 2 Primary SQL DBs — relational primaries don't scale out by adding boxes (multi-leader writes cause split-brain and write conflicts!).",
    recommendedAlternative:
      'Add Read Replicas (up to 8) for reads, Cache for hot keys, or Sharded DB for horizontal writes.',
    configField: 'storageEngine',
    variantGroupLabel: 'Storage Engine (DDIA Ch. 3)',
    defaultVariant: 'b-tree',
    variants: [
      {
        value: 'b-tree',
        label: 'B-Tree (PostgreSQL / InnoDB)',
        shortTag: 'B-TREE',
        summary:
          'Updates fixed-size 4–16KB disk pages in place backed by a write-ahead log (WAL). Every key lives in exactly one page location, providing predictable low-latency point lookups, fast range scans, and clean row-level ACID locks.',
        pros: [
          'Lowest, most predictable point-read and range-query latency',
          'Clean in-place row locking for strict ACID transactions',
          'Zero background SSTable compaction latency spikes',
        ],
        cons: [
          'Random page writes create higher disk write amplification',
          'Lower sustained write ceiling than append-only LSM engines',
          'Random inserts can trigger page splits and fragmentation',
        ],
        bestFor: 'OLTP databases, Stripe financial ledgers, read-heavy transactional apps',
        simEffect: 'Lowest read latency · strict ACID locks · 1.0x write capacity',
      },
      {
        value: 'lsm-tree',
        label: 'LSM-Tree (RocksDB / MyRocks)',
        shortTag: 'LSM-TREE',
        summary:
          'Absorbs writes into an in-memory MemTable and flushes sorted immutable SSTables sequentially to disk, merging levels via background compaction for dramatically higher sustained write throughput.',
        pros: [
          '+35% higher sustained write & payment ingest throughput',
          'Sequential disk I/O with superior on-disk compression',
          'Handles write-heavy bursts without random page-split stalls',
        ],
        cons: [
          '+15% read latency scanning MemTable + SSTable levels',
          'Background compaction can steal I/O bandwidth under load',
          'Needs Bloom filters to skip missing-key disk reads',
        ],
        bestFor: 'Write-heavy event logs, high-TPS append ledgers, telemetry storage',
        simEffect: '+35% write capacity · +15% read latency (SSTable lookups)',
      },
    ],
  },

  read_replica: {
    kind: 'read_replica',
    headline: 'Follower Database for Read Scaling (DDIA Ch. 5)',
    whatIsIt:
      'A strictly read-only follower copy of your Primary SQL DB that streams the primary write-ahead log (WAL/binlog) asynchronously. It offloads SELECT queries cleanly, but async replication introduces replication lag—requiring careful Read-Your-Writes (routing a user’s own recent updates to primary) and Monotonic Reads (pinning a user to one replica so time never appears to jump backward).',
    whenToUse:
      'When read traffic dominates writes (10:1 to 100:1) and saturates your Primary SQL DB. Enforce read-only routing to followers while keeping all mutations on the leader (DDIA Ch. 5).',
    scalingRule:
      'Sweet spot: 1–5 Read Replicas (hard cap 8). Pair with an In-Memory Cache for hot keys so you never saturate primary WAL streaming.',
    maxCount: 8,
    sweetSpot: '1–5 (cap 8)',
    capTitle: 'Max 8 Read Replicas Reached',
    capReason:
      "Hey — don't add more than 8 Read Replicas! Beyond ~5–8 replicas, streaming the primary's WAL/binlog to every follower saturates primary CPU & network I/O, replication lag spikes, and you don't gain much more read throughput.",
    recommendedAlternative:
      'Add an In-Memory Cache (Redis/Valkey) to absorb 80%+ of hot reads, or Shard your database horizontally!',
  },

  sharded_db: {
    kind: 'sharded_db',
    headline: 'Horizontally Partitioned NoSQL Store (DDIA Ch. 6)',
    whatIsIt:
      'Partitions your dataset and write throughput across multiple independent shards on separate machines so both storage size and write QPS scale horizontally well beyond a single SQL primary.',
    whenToUse:
      'When write volume or total data outgrows one Primary SQL DB—ideal for chat messages, social timelines, video metadata, and high-throughput key-value workloads.',
    scalingRule:
      'Sweet spot: 1–3 shard rings (max 4). Increase Shard Count inside your cluster first before spinning up separate sharded databases.',
    maxCount: 4,
    sweetSpot: '1–3 shard rings',
    capTitle: 'Max 4 Sharded DB Clusters Reached',
    capReason:
      "Don't add more than 4 Sharded DB clusters — a single sharded ring already partitions across many virtual shards. Spinning up extra clusters causes cross-cluster query sprawl and higher ops overhead.",
    recommendedAlternative:
      'Increase Shard Count in the inspector, upgrade cluster tier, or add Cache & Fan-Out Workers to prevent hot shards.',
    configField: 'shardMode',
    variantGroupLabel: 'Partitioning Strategy (DDIA Ch. 6)',
    defaultVariant: 'consistent-hash',
    variants: [
      {
        value: 'consistent-hash',
        label: 'Consistent Hashing + VNodes',
        shortTag: 'HASH RING',
        summary:
          'Hashes partition keys onto a ring with virtual nodes (vnodes) so writes spread evenly across every shard—and adding or removing a node relocates only ~1/N of keys without full-cluster rehashing.',
        pros: [
          'Uniform write distribution across all shards via virtual nodes',
          'Minimal key migration when scaling shard count up or down',
          'Eliminates sequential-timestamp write hot-spotting',
        ],
        cons: [
          'Range queries must scatter-gather across every partition',
          'Single viral celebrity key still needs key salting or caching',
          'Ring topology metadata must remain consistent across routers',
        ],
        bestFor: 'WhatsApp chat history, DynamoDB/Cassandra KV stores, social posts',
        simEffect: 'Uniform shard load · +15% hot-key resilience · smooth rebalancing',
      },
      {
        value: 'key-range',
        label: 'Key-Range Partitioning',
        shortTag: 'KEY RANGE',
        summary:
          'Assigns contiguous sorted key ranges (e.g., alphabetical prefixes or time buckets) to each shard so sorted range scans and pagination hit a single partition at maximum speed.',
        pros: [
          'Blazing-fast single-shard range scans and chronological queries',
          'Clean prefix search and ordered cursor pagination',
          'Supports dynamic range splitting as partitions grow',
        ],
        cons: [
          'High hot-shard risk on monotonic keys (e.g., current timestamp)',
          'Skewed traffic can overload one shard while peers sit idle',
          'Requires composite partition keys (tenant_id + time) to balance',
        ],
        bestFor: 'Time-series telemetry, ordered event ledgers, prefix-indexed catalogs',
        simEffect: 'Fast range scans (-15% read latency) · higher hot-shard skew risk',
      },
    ],
  },

  object_storage: {
    kind: 'object_storage',
    headline: '11-Nines Durable Blob & Media Store',
    whatIsIt:
      'Virtually infinite, erasure-coded storage built for immutable binary objects—uploaded media chunks, transcoded video segments, images, and static bundles—serving as the durable origin behind Edge CDN.',
    whenToUse:
      'For any large binary file, static asset, or media chunk. Never store megabyte blobs inside a relational SQL database—keep only metadata URLs in SQL and store payloads here.',
    scalingRule:
      'Sweet spot: 1–2 buckets/regions (max 3). Always pair with Edge CDN in front for hot reads and an Upload Chunker upstream for heavy uploads.',
    maxCount: 3,
    sweetSpot: '1–2 stores',
    capTitle: 'Max 3 Object Stores Reached',
    capReason:
      "Don't add more than 3 Object Storage buckets — cloud blob stores scale virtually infinitely per region (2 provides cross-region replication). Extra buckets add cost with zero throughput gain.",
    recommendedAlternative:
      'Put Edge CDN in front to absorb 90% of reads, or place an Upload Chunker upstream to slice massive freight payloads.',
  },

  monitor: {
    kind: 'monitor',
    headline: 'Observability, Tracing & Auto-Healing Control Plane',
    whatIsIt:
      'Collects golden-signal telemetry (latency, traffic, errors, saturation), distributed traces, and health heartbeats across your entire topology—detecting crashed nodes immediately and driving automated self-healing repairs during chaos events.',
    whenToUse:
      'Essential in production and chaos-engineering missions where fast mean time to recovery (MTTR) keeps availability above 99.9%. Works passively across the map without needing network edges.',
    scalingRule:
      'Sweet spot: 1 Observability plane (2 for HA control-plane redundancy). Spend remaining budget removing SPOFs in compute and data tiers.',
    maxCount: 2,
    sweetSpot: '1–2 control planes',
    capTitle: 'Max 2 Observability Planes Reached',
    capReason:
      "Don't add more than 2 Observability & Repair towers — a single control plane already monitors and auto-heals your whole city (2 gives control-plane failover). Invest budget in redundant compute and storage instead.",
    recommendedAlternative:
      'Eliminate Single Points of Failure (SPOFs) by adding redundant Load Balancers, App Servers, or Replicas.',
  },
};

export interface FleetRecommendation {
  kind: NodeKind;
  name: string;
  shortName: string;
  accentColor: string;
  expectedCount: number;
  currentCount: number;
  maxCount: number;
  sweetSpot: string;
  status: 'needed' | 'met' | 'over' | 'capped';
}

export function getMissionFleetPlan(
  mission: MissionDefinition,
  nodes: CityNode[]
): FleetRecommendation[] {
  const expectedCounts = new Map<NodeKind, number>();
  for (const spec of mission.referenceBlueprint.nodes) {
    if (SOURCE_KINDS.has(spec.kind)) continue;
    expectedCounts.set(spec.kind, (expectedCounts.get(spec.kind) ?? 0) + 1);
  }

  const currentCounts = new Map<NodeKind, number>();
  for (const node of nodes) {
    if (SOURCE_KINDS.has(node.kind)) continue;
    currentCounts.set(node.kind, (currentCounts.get(node.kind) ?? 0) + 1);
  }

  const unlockedSet = new Set<NodeKind>(mission.unlockedKinds);
  const plan: FleetRecommendation[] = [];

  for (const kind of ARCHITECTURE_FLOW_ORDER) {
    const expectedCount = expectedCounts.get(kind) ?? 0;
    const currentCount = currentCounts.get(kind) ?? 0;
    const isRelevant =
      expectedCount > 0 || (currentCount > 0 && unlockedSet.has(kind));

    if (!isRelevant) continue;

    const catalog = NODE_CATALOG[kind];
    const guide = COMPONENT_GUIDES[kind];
    const maxCount = guide.maxCount;

    let status: FleetRecommendation['status'];
    if (currentCount >= maxCount) {
      status = 'capped';
    } else if (currentCount < expectedCount) {
      status = 'needed';
    } else if (currentCount <= Math.max(expectedCount + 1, expectedCount)) {
      status = 'met';
    } else {
      status = 'over';
    }

    plan.push({
      kind,
      name: catalog.name,
      shortName: catalog.shortName,
      accentColor: catalog.accentColor,
      expectedCount,
      currentCount,
      maxCount,
      sweetSpot: guide.sweetSpot,
      status,
    });
  }

  return plan;
}

export function getNextStepAdvice(
  mission: MissionDefinition,
  nodes: CityNode[],
  edges: CityEdge[]
): {
  stepLabel: string;
  actionText: string;
  targetKind: NodeKind | null;
  allFleetPlaced: boolean;
} {
  const plan = getMissionFleetPlan(mission, nodes);
  const expectedItems = plan.filter((item) => item.expectedCount > 0);
  const totalSteps = Math.max(1, expectedItems.length + 1);
  const metCount = expectedItems.filter(
    (item) => item.currentCount >= item.expectedCount
  ).length;
  const nextNeeded = expectedItems.find(
    (item) => item.currentCount < item.expectedCount
  );

  if (nextNeeded) {
    const missing = nextNeeded.expectedCount - nextNeeded.currentCount;
    const noun = formatNodeNoun(nextNeeded.kind, missing);
    const stepNumber = Math.min(totalSteps - 1, metCount + 1);
    const moreSegment =
      missing > 1 || nextNeeded.currentCount > 0 ? ' more' : '';

    return {
      stepLabel: `Step ${stepNumber}/${totalSteps}`,
      actionText: `Drop ${missing}${moreSegment} ${noun} (${nextNeeded.currentCount}/${nextNeeded.expectedCount} expected · max ${nextNeeded.maxCount})`,
      targetKind: nextNeeded.kind,
      allFleetPlaced: false,
    };
  }

  const connectedNodeIds = new Set<string>();
  let activeEdgeCount = 0;
  for (const edge of edges) {
    if (edge.severed) continue;
    activeEdgeCount += 1;
    connectedNodeIds.add(edge.from);
    connectedNodeIds.add(edge.to);
  }

  const unwiredCount = nodes.filter(
    (node) => node.kind !== 'monitor' && !connectedNodeIds.has(node.id)
  ).length;
  const expectedEdgeCount = mission.referenceBlueprint.edges.length;

  let actionText: string;
  if (unwiredCount > 0) {
    actionText = `Wire your tiers left → right with W (${unwiredCount} unwired node${unwiredCount === 1 ? '' : 's'} remaining)`;
  } else if (activeEdgeCount < expectedEdgeCount) {
    actionText = 'Wire your tiers left → right with W (or check bottlenecks)';
  } else {
    actionText =
      'Wire your tiers left → right with W (or check bottlenecks, tune variants & upgrade tiers)';
  }

  return {
    stepLabel: `Step ${totalSteps}/${totalSteps}`,
    actionText,
    targetKind: null,
    allFleetPlaced: true,
  };
}

export function checkPlacementCap(
  kind: NodeKind,
  nodes: CityNode[]
): {
  allowed: boolean;
  currentCount: number;
  maxCount: number;
  guide: NodeEducationEntry;
} {
  const guide = COMPONENT_GUIDES[kind];
  let currentCount = 0;
  for (const node of nodes) {
    if (node.kind === kind) {
      currentCount += 1;
    }
  }

  return {
    allowed: currentCount < guide.maxCount,
    currentCount,
    maxCount: guide.maxCount,
    guide,
  };
}
