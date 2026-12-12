import { getNodeDisplayMeta } from './cloudProviders';
import { NODE_CATALOG } from './nodeCatalog';
import type {
  CityEdge,
  CityNode,
  CloudProviderId,
  MissionDefinition,
  NodeEducationEntry,
  NodeKind,
  SimulationState,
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
  'shard_router',
  'sharded_db',
  'object_storage',
  'monitor',
];

export const PLAIN_BUILDING_LABELS: Readonly<Record<NodeKind, string>> = {
  internet: 'Public Internet',
  celebrity_source: 'Viral Source',
  dns: 'DNS Lookup',
  cdn: 'Edge CDN',
  gateway: 'API Gateway',
  load_balancer: 'Load Balancer',
  app_server: 'App Server',
  ws_gateway: 'WebSocket',
  chunker: 'File Splitter',
  transcoder: 'Video Encoder',
  fanout_worker: 'Feed Worker',
  queue: 'Message Queue',
  cache: 'Memory Cache',
  sql_db: 'SQL Database',
  read_replica: 'Read Replica',
  shard_router: 'Shard Router',
  sharded_db: 'Sharded Database',
  object_storage: 'Object Storage',
  monitor: 'Health Monitor',
};

const NODE_NOUN_FORMS: Record<NodeKind, { singular: string; plural: string }> = {
  internet: { singular: 'Public Internet source', plural: 'Public Internet sources' },
  celebrity_source: { singular: 'Viral Source', plural: 'Viral Sources' },
  dns: { singular: 'DNS Lookup', plural: 'DNS Lookups' },
  cdn: { singular: 'Edge CDN', plural: 'Edge CDNs' },
  gateway: { singular: 'API Gateway', plural: 'API Gateways' },
  load_balancer: { singular: 'Load Balancer', plural: 'Load Balancers' },
  app_server: { singular: 'App Server', plural: 'App Servers' },
  ws_gateway: { singular: 'WebSocket server', plural: 'WebSocket servers' },
  chunker: { singular: 'File Splitter', plural: 'File Splitters' },
  transcoder: { singular: 'Video Encoder', plural: 'Video Encoders' },
  fanout_worker: { singular: 'Feed Worker', plural: 'Feed Workers' },
  queue: { singular: 'Message Queue', plural: 'Message Queues' },
  cache: { singular: 'Memory Cache', plural: 'Memory Caches' },
  sql_db: { singular: 'SQL Database', plural: 'SQL Databases' },
  read_replica: { singular: 'Read Replica', plural: 'Read Replicas' },
  shard_router: { singular: 'Shard Router', plural: 'Shard Routers' },
  sharded_db: { singular: 'Sharded Database', plural: 'Sharded Databases' },
  object_storage: { singular: 'Object Storage', plural: 'Object Storage vaults' },
  monitor: { singular: 'Health Monitor', plural: 'Health Monitors' },
};

function formatNodeNoun(kind: NodeKind, count: number): string {
  const forms = NODE_NOUN_FORMS[kind];
  return count === 1 ? forms.singular : forms.plural;
}

export const COMPONENT_GUIDES: Record<NodeKind, NodeEducationEntry> = {
  internet: {
    kind: 'internet',
    headline: 'User Clients & Public Internet Traffic',
    whatIsIt:
      'Represents user browsers and mobile apps sending this lesson’s traffic mix—reads, writes, frontend/static files, uploads, chat, payments, or bot attacks.',
    whenToUse:
      'Placed automatically at the start of each lesson. Wire it into your front-door layer (DNS Lookup, Edge CDN, API Gateway, Load Balancer, or App Server).',
    scalingRule:
      'Set by the lesson (limit: 2). Split traffic early using a CDN for frontend/static files, a Gateway for attacks, and a Load Balancer for servers.',
    maxCount: 2,
    sweetSpot: '1 entry point',
    capTitle: 'Simulation limit: 2 Public Internet sources',
    capReason:
      'The lesson sets how many requests arrive.',
    recommendedAlternative:
      'Adjust traffic in the Sandbox to test more requests.',
  },

  celebrity_source: {
    kind: 'celebrity_source',
    headline: 'Simulated Viral Traffic Burst',
    whatIsIt:
      'Models skewed traffic targeting a single hot item (like a celebrity post) that concentrates load on uncached databases.',
    whenToUse:
      'Included in social-feed lessons to test whether your Memory Cache, Message Queue, and Feed Workers absorb hot-key spikes.',
    scalingRule:
      'Set by the lesson (limit: 2). Mitigate hot-key load with a Memory Cache, Message Queue, and Feed Workers.',
    maxCount: 2,
    sweetSpot: '1 viral source',
    capTitle: 'Simulation limit: 2 viral traffic sources',
    capReason:
      'These sources simulate many people opening the same post.',
    recommendedAlternative:
      'Add a Memory Cache to serve popular posts faster.',
  },

  dns: {
    kind: 'dns',
    headline: 'Domain Name Lookup (DNS)',
    whatIsIt:
      'DNS turns a domain name like example.com into an IP address and returns it to the user’s Client (browser or phone). The Client—not DNS—then opens the direct connection to your CDN, API Gateway, or Load Balancer (shown by the CLIENT handoff chip after DNS).',
    whenToUse:
      'Optional in Lesson 1. Place at the front of public architectures to model name resolution and health-checked failover into your CDN, Gateway, or Load Balancer.',
    scalingRule:
      'Start with one DNS service. A second can help if the first fails, but devices may remember an old address for a while.',
    maxCount: 2,
    sweetSpot: '1–2 DNS services',
    capTitle: 'Simulation limit: 2 DNS services',
    capReason:
      'DNS helps your phone find a server. A second service provides a backup.',
    recommendedAlternative:
      'Add a Load Balancer to share requests across servers.',
  },

  cdn: {
    kind: 'cdn',
    headline: 'Edge Caching for Frontend & Static Files (CDN)',
    whatIsIt:
      'Serves your frontend app bundle (HTML, JS, CSS) plus images and video segments from edge servers near users. In this simulation, healthy CDNs offload 86–92% of static traffic by tier; real hit rates vary with cache keys, TTLs, and content popularity.',
    whenToUse:
      'When serving your web frontend, images, or video chunks. Offloads bandwidth and lowers latency before requests reach your origin.',
    scalingRule:
      'Usually 1–2 components in this simulation (2 models multi-CDN redundancy). Wire Object Storage behind it to serve cache misses.',
    maxCount: 2,
    sweetSpot: '1–2 edge layers',
    capTitle: 'Simulation limit: 2 CDNs',
    capReason:
      'Each CDN already serves files from many locations.',
    recommendedAlternative:
      'Connect Object Storage so the CDN can fetch missing files.',
  },

  gateway: {
    kind: 'gateway',
    headline: 'API Front Door, Rate Limits & WAF',
    whatIsIt:
      'Enforces auth, rate limits, and WAF filtering at your API edge. In this simulation it blocks attack packets and lowers payment lock load; in reality, preventing duplicate charges still requires backend idempotency keys.',
    whenToUse:
      'In front of public APIs that need rate limiting, WAF protection against bot floods, or request validation before traffic hits compute.',
    scalingRule:
      'Usually 1–2 components in this simulation (limit: 3). Upgrade tier or switch rate-limit mode instead of chaining gateways in series.',
    maxCount: 3,
    sweetSpot: '1–2 gateway layers',
    capTitle: 'Simulation limit: 3 API gateways',
    capReason:
      'Sending a request through more gateways can slow it down.',
    recommendedAlternative:
      'Upgrade the gateway that handles the most traffic.',
    configField: 'gatewayMode',
    variantGroupLabel: 'Rate Limiter Mode',
    defaultVariant: 'token-bucket',
    variants: [
      {
        value: 'token-bucket',
        label: 'Token Bucket (Burst-Friendly)',
        shortTag: 'TOKEN',
        summary:
          'Refills per-caller tokens at a steady rate so brief legitimate bursts pass while sustained floods are rejected.',
        pros: [
          'Compact per-caller state (count + timestamp)',
          'Allows natural short user bursts without false blocks',
          'No extra check delay in this simulation',
        ],
        cons: [
          'Short double-bursts can slip across refill boundaries',
          'Looser spike smoothing than a sliding window',
          'Requires tuning bucket size and refill rate',
        ],
        bestFor: 'General web and mobile APIs with bursty human traffic',
        simEffect: 'Base check delay · burst-friendly limits · blocks attacks',
      },
      {
        value: 'sliding-window',
        label: 'Sliding Window (Stricter Limits)',
        shortTag: 'SLIDING',
        summary:
          'Tracks request pace over a rolling time window to curb boundary spikes. In this simulation it also models stricter replay checks for attacks and payments.',
        pros: [
          'Smooths boundary spikes better than fixed windows',
          '+15% attack-filtering and payment efficiency in this model',
          'Adds a small simulated durability boost on payment flows',
        ],
        cons: [
          'Tracks more recent request state per caller',
          'Adds +2ms check delay in this simulation',
          'Still needs database idempotency keys for real duplicate-charge safety',
        ],
        bestFor: 'Strict rate limits, bot defense, and high-value payment APIs',
        simEffect: '+15% attack & payment efficiency · +2ms delay · slight durability boost',
      },
    ],
  },

  load_balancer: {
    kind: 'load_balancer',
    headline: 'Traffic Distributor & Health Router',
    whatIsIt:
      'Checks backend health and distributes incoming connections across multiple servers, skipping unhealthy targets.',
    whenToUse:
      'When running 2 or more App Servers or WebSocket servers so traffic spreads across instances and failed nodes are bypassed.',
    scalingRule:
      'Usually 1–2 components in this simulation (2 avoids a single point of failure; limit: 3). Scale capacity by adding servers behind it.',
    maxCount: 3,
    sweetSpot: '1–2 balancers',
    capTitle: 'Simulation limit: 3 load balancers',
    capReason:
      'A load balancer shares work. It does not process the requests itself.',
    recommendedAlternative:
      'Connect another App Server to your Load Balancer.',
    configField: 'lbMode',
    variantGroupLabel: 'Routing Layer (L7 vs L4)',
    defaultVariant: 'l7-application',
    variants: [
      {
        value: 'l7-application',
        label: 'Application LB (L7 · HTTP/URL Routing)',
        shortTag: 'L7 WEB',
        summary:
          'Terminates HTTP/HTTPS and inspects URLs, headers, or cookies to route different endpoints to specialized services.',
        pros: [
          'Routes paths like /upload, /api, and /static to separate pools',
          'Supports TLS termination, header rules, and HTTP health checks',
          'Strong default for web APIs and multi-service apps',
        ],
        cons: [
          'Higher CPU overhead from parsing HTTP requests',
          '+3ms slower than L4 mode in this simulation',
          'Lower raw throughput ceiling than L4 forwarding',
        ],
        bestFor: 'Web APIs, path-based routing, and splitting upload vs read lanes',
        simEffect: 'HTTP/URL routing · 1.0x capacity · standard delay & cost',
      },
      {
        value: 'l4-network',
        label: 'Network LB (L4 · Raw TCP/UDP Speed)',
        shortTag: 'L4 FAST',
        summary:
          'Forwards raw TCP/UDP packets without inspecting HTTP paths or headers—delivering higher connection throughput at lower latency.',
        pros: [
          '+55% capacity and -3ms delay in this simulation',
          '10% lower hourly cost and 20% lighter realtime load in this model',
          'Well suited for long-lived WebSocket, chat, and gaming connections',
        ],
        cons: [
          'Cannot route by HTTP URL path, headers, or cookies',
          'Cannot split /upload from /api without separate endpoints',
          'No built-in HTTP WAF rules or cookie-based stickiness',
        ],
        bestFor: 'Live chat (WebSockets), gaming, and high-throughput TCP forwarding',
        simEffect: '+55% capacity · -3ms delay · 10% lower cost · faster realtime',
      },
    ],
  },

  app_server: {
    kind: 'app_server',
    headline: 'Stateless App & API Compute',
    whatIsIt:
      'Runs application code, checks auth, and coordinates cache and database calls. Keeping user state off the server lets you add or replace instances cleanly.',
    whenToUse:
      'Core compute tier for dynamic APIs and web logic. Run 2+ behind a Load Balancer when scaling or tolerating node crashes, and keep huge raw file uploads off this tier.',
    scalingRule:
      'Usually 1–5 components depending on load (limit: 8). Before hitting 8, upgrade tiers or offload work to a Memory Cache, Edge CDN, or Message Queue.',
    maxCount: 8,
    sweetSpot: '1–5 servers',
    capTitle: 'Simulation limit: 8 app servers',
    capReason:
      'Repeated requests can keep all eight servers busy.',
    recommendedAlternative:
      'Add a Memory Cache to reuse common answers.',
    configField: 'computeMode',
    variantGroupLabel: 'Compute Runtime (Containers vs Serverless)',
    defaultVariant: 'containers',
    variants: [
      {
        value: 'containers',
        label: 'Always-On Containers (ECS / Cloud Run)',
        shortTag: 'CONTAINERS',
        summary:
          'Warm compute instances kept running continuously behind your Load Balancer—predictable latency with steady connection pools.',
        pros: [
          'No cold-start tail latency penalty',
          'Maintains reusable database and cache connection pools',
          'Often cheaper than serverless under steady high traffic',
        ],
        cons: [
          'Pays hourly cost even during idle periods',
          'Scaling out new instances takes seconds during sudden spikes',
          'Requires capacity planning or autoscaling tuning',
        ],
        bestFor: 'Steady APIs, low-latency checkouts, and predictable production load',
        simEffect: '1.0x cost & capacity · no cold-start tail penalty',
      },
      {
        value: 'serverless',
        label: 'On-Demand Serverless (Lambda / Functions)',
        shortTag: 'SERVERLESS',
        summary:
          'Scales compute automatically per request and idles down when quiet. Real cold starts vary widely (often 50–500ms+) and heavy steady load can cost more than containers.',
        pros: [
          '10% lower cost and +12% burst capacity in this simulation',
          'No server patching or idle capacity during quiet hours',
          'Fits intermittent spikes and event-driven workloads',
        ],
        cons: [
          '+5ms tail latency penalty in this simulation (often higher in reality)',
          'Traffic bursts can exhaust SQL database connection limits without a pooler',
          'Execution time limits and steady-load pricing can hurt constant workloads',
        ],
        bestFor: 'Spiky APIs, webhooks, and intermittent traffic',
        simEffect: '10% lower cost · +12% capacity · +5ms tail latency',
      },
    ],
  },

  ws_gateway: {
    kind: 'ws_gateway',
    headline: 'Persistent Two-Way Connections (WebSocket)',
    whatIsIt:
      'Holds long-lived bidirectional connections so chat messages, presence, and live updates push immediately without polling.',
    whenToUse:
      'For live chat, collaborative apps, or push updates. Pair with an L4 Load Balancer in front and a Message Queue + Cache behind to route messages across nodes.',
    scalingRule:
      'Usually 1–3 components in this simulation (limit: 4). Offload fan-out and storage to a Message Queue and Sharded Database.',
    maxCount: 4,
    sweetSpot: '1–3 socket pools',
    capTitle: 'Simulation limit: 4 WebSocket servers',
    capReason:
      'Each server keeps many chat connections open at once.',
    recommendedAlternative:
      'Upgrade the busiest WebSocket server.',
  },

  chunker: {
    kind: 'chunker',
    headline: 'Resumable Large-Upload Splitter',
    whatIsIt:
      'Breaks large uploads (such as 4K video) into smaller resumable chunks. In real apps, the user’s frontend asks an App Server for a short-lived upload ticket (presigned URL) first, then streams heavy file bytes straight through the upload path so App Servers stay fast.',
    whenToUse:
      'For large media or file uploads. Route heavy upload traffic here (in reality often via direct-to-storage presigned multipart uploads), then into Object Storage and a Message Queue.',
    scalingRule:
      'Usually 1–2 components in this simulation (limit: 4). Pair with Object Storage, a Message Queue, and Video Encoders.',
    maxCount: 4,
    sweetSpot: '1–2 upload lanes',
    capTitle: 'Simulation limit: 4 file splitters',
    capReason:
      'Splitting more files will not help if the encoders are already busy.',
    recommendedAlternative:
      'Check whether videos are waiting in the Message Queue.',
    configField: 'chunkMode',
    variantGroupLabel: 'Splitting Mode (General vs Video)',
    defaultVariant: 'multipart-tus',
    variants: [
      {
        value: 'multipart-tus',
        label: 'Resumable File Parts (Multipart / TUS)',
        shortTag: 'RESUMABLE',
        summary:
          'Splits any large file into fixed-size byte parts uploaded in parallel so dropped connections resume from the last completed chunk.',
        pros: [
          'Works for any file type—videos, archives, photos, and backups',
          'Resumes cleanly over unstable mobile networks',
          'Maps directly to cloud object-storage multipart APIs',
        ],
        cons: [
          'Splits on byte offsets rather than video keyframe boundaries',
          'Encoders must realign slices before parallel transcoding',
          'Needs lifecycle rules to clean up abandoned partial uploads',
        ],
        bestFor: 'General file uploads, cloud drives, and chat media attachments',
        simEffect: '1.0x splitter capacity · general resumable chunking',
      },
      {
        value: 'gop-video',
        label: 'Video Frame Splitter (GOP Segments)',
        shortTag: 'VIDEO GOP',
        summary:
          'Splits video along keyframe boundaries (Group of Pictures) so downstream Video Encoders can process segments independently in parallel.',
        pros: [
          '+20% splitter capacity and +25% encoder throughput in this model',
          '15% lower Video Encoder hop delay in this simulation',
          'Outputs independent segments ready for adaptive streaming',
        ],
        cons: [
          'Must parse video container metadata instead of raw bytes',
          'Extra upload-side CPU work to locate keyframes',
          'Video-only—not usable for PDFs or arbitrary binary files',
        ],
        bestFor: 'High-volume video upload and parallel transcoding pipelines',
        simEffect: '+20% splitter cap · +25% encoder throughput · 15% lower encode delay',
      },
    ],
  },

  transcoder: {
    kind: 'transcoder',
    headline: 'Async Video Encoding Workers',
    whatIsIt:
      'Background compute workers that pull raw video chunks from a queue and encode multiple resolutions (4K, 1080p, mobile) for Object Storage and CDN playback.',
    whenToUse:
      'Behind a File Splitter and Message Queue in video-upload architectures.',
    scalingRule:
      'Usually 1–3 worker pools in this simulation (limit: 4). Place a Message Queue upstream so upload bursts buffer safely.',
    maxCount: 4,
    sweetSpot: '1–3 encoder pools',
    capTitle: 'Simulation limit: 4 video encoders',
    capReason:
      'Each encoder represents a group of machines that process videos.',
    recommendedAlternative:
      'Upgrade a Video Encoder to process more videos at once.',
  },

  fanout_worker: {
    kind: 'fanout_worker',
    headline: 'Hybrid Social Feed Workers',
    whatIsIt:
      'Pre-computes feeds in the background for normal accounts while letting high-follower celebrity posts merge at read time, avoiding huge write amplification.',
    whenToUse:
      'When social feeds combine regular posts with viral celebrity spikes that would otherwise overwhelm databases.',
    scalingRule:
      'Usually 1–2 worker pools in this simulation (limit: 4). Pair with a Message Queue upstream and Memory Cache for hot posts.',
    maxCount: 4,
    sweetSpot: '1–2 worker pools',
    capTitle: 'Simulation limit: 4 feed workers',
    capReason:
      'Each worker prepares updates for many feeds.',
    recommendedAlternative:
      'Cache popular posts so fewer requests reach the database.',
  },

  queue: {
    kind: 'queue',
    headline: 'Async Buffer (Message Queue)',
    whatIsIt:
      'Decouples fast incoming requests from slower background workers, absorbing bursts so users do not wait on heavy jobs. Consumers must handle retries safely (at-least-once delivery is common).',
    whenToUse:
      'For background work that can finish asynchronously—video encoding, feed fan-out, notifications, or smoothing write bursts.',
    scalingRule:
      'Usually 1–2 queues in this simulation (limit: 4). When backlog grows, scale downstream workers rather than adding extra queues.',
    maxCount: 4,
    sweetSpot: '1–2 brokers',
    capTitle: 'Simulation limit: 4 message queues',
    capReason:
      'Queues hold work until a worker can take it. Extra queues cannot finish jobs faster.',
    recommendedAlternative:
      'Add or upgrade the workers that take jobs from the queue.',
    configField: 'queueMode',
    variantGroupLabel: 'Broker Style (Job Queue vs Event Log)',
    defaultVariant: 'task-queue',
    variants: [
      {
        value: 'task-queue',
        label: 'Job Queue (SQS / RabbitMQ)',
        shortTag: 'JOB QUEUE',
        summary:
          'Workers claim queued jobs, process them, and acknowledge completion. Failed jobs can be retried and routed to a Dead-Letter Queue (DLQ) when configured.',
        pros: [
          'Easy worker scaling—each worker pulls the next available job',
          'Supports per-message retries and Dead-Letter Queue isolation',
          'Lower operational overhead for standard background tasks',
        ],
        cons: [
          'Completed messages are deleted and cannot be replayed later',
          'Usually at-least-once delivery—workers need idempotency for duplicates',
          'Less suited to multiple independent consumers reading one stream',
        ],
        bestFor: 'Video jobs, email/push alerts, and async webhook workers',
        simEffect: '1.0x throughput & buffer · base delay',
      },
      {
        value: 'event-log',
        label: 'Replayable Event Log (Kafka / Kinesis)',
        shortTag: 'EVENT LOG',
        summary:
          'Appends ordered events to partitioned log files so multiple consumer groups can read independently or rewind and replay history.',
        pros: [
          '+30% throughput and +40% queue buffer in this simulation',
          'Multiple services can consume the same event stream independently',
          'Retains ordered history for replay and recovery',
        ],
        cons: [
          'Adds +2ms hop delay in this simulation',
          'Consumer parallelism is bounded by partition count',
          'Per-item retries and consumer rebalancing add complexity',
        ],
        bestFor: 'Live chat backbones, social feed fan-out, and multi-consumer event streams',
        simEffect: '+30% throughput · +40% buffer · +2ms delay',
      },
    ],
  },

  cache: {
    kind: 'cache',
    headline: 'In-Memory Read Cache (Redis / Valkey)',
    whatIsIt:
      'Stores hot data in RAM in front of your database. In this simulation, healthy caches answer 76–86.5% of reads in ~4ms; real hit rates depend on workload locality, TTLs, and invalidation.',
    whenToUse:
      'When read-heavy traffic or viral hot keys overload your database and brief staleness is acceptable.',
    scalingRule:
      'Usually 1–2 clusters in this simulation (limit: 4). Upgrade tier or tune strategy before adding separate caches.',
    maxCount: 4,
    sweetSpot: '1–2 clusters',
    capTitle: 'Simulation limit: 4 memory caches',
    capReason:
      'Separate caches can waste space storing the same answers.',
    recommendedAlternative:
      'Upgrade an existing cache or serve static files through a CDN.',
    configField: 'cacheStrategy',
    variantGroupLabel: 'Cache Loading Strategy',
    defaultVariant: 'cache-aside',
    variants: [
      {
        value: 'cache-aside',
        label: 'Load on Demand (Cache-Aside)',
        shortTag: 'ON DEMAND',
        summary:
          'App checks cache first; on a miss, it reads the database and stores a copy in RAM. Only requested keys consume memory.',
        pros: [
          'Graceful fallback to the database if the cache restarts',
          'Uses RAM only for items actually requested',
          'Simple default pattern for read-heavy APIs',
        ],
        cons: [
          'First read of an uncached key pays a database round-trip',
          'Data can read stale until invalidated or TTL expires',
          'Expiring hot keys can trigger a stampede without coalescing or jitter',
        ],
        bestFor: 'General APIs, profiles, timelines, and read-heavy apps',
        simEffect: 'Base hit rate (76–85% by tier) · base delay',
      },
      {
        value: 'write-through',
        label: 'Write Both Together (Write-Through)',
        shortTag: 'W-THRU',
        summary:
          'Updates cache and database on the write path so newly written items start warm, trading higher latency and RAM use for fresher reads.',
        pros: [
          'Reduces stale reads immediately after writes on that path',
          '+1% higher hit rate in this simulation',
          'Avoids cold-miss penalties on newly created items',
        ],
        cons: [
          'Adds +3ms cache hop delay in this simulation',
          'Caches items that may be written once and rarely read',
          'Requires error handling if cache and DB writes partially fail',
        ],
        bestFor: 'Frequently read-after-write feeds, leaderboards, and sessions',
        simEffect: '+1% hit rate · +3ms hop delay',
      },
      {
        value: 'read-through',
        label: 'Cache-Managed Loader (Read-Through)',
        shortTag: 'R-THRU',
        summary:
          'The cache layer fetches missing items from the database automatically; when paired with request coalescing, it helps limit hot-key stampedes.',
        pros: [
          '+1.5% higher hit rate in this simulation',
          'Keeps cache-loading and TTL logic in one layer',
          'Pairs cleanly with singleflight coalescing on hot keys',
        ],
        cons: [
          'Requires a cache loader coupled to your data source',
          'Cold misses still wait on the underlying database fetch',
          'Can obscure database errors behind the cache layer',
        ],
        bestFor: 'High-traffic catalogs, hot-key reads, and shared read services',
        simEffect: '+1.5% hit rate · base delay',
      },
    ],
  },

  sql_db: {
    kind: 'sql_db',
    headline: 'Relational SQL Database (ACID)',
    whatIsIt:
      'Structured storage with ACID transactions and a write-ahead log (WAL). Keeps single-database state consistent, though duplicate-payment safety still requires idempotency keys and durability depends on replication and backups.',
    whenToUse:
      'When relational queries and strong single-node transaction guarantees matter—orders, ledgers, bookings, inventory, and core user records.',
    scalingRule:
      'Usually 1 primary (or 2 for primary + standby failover; limit: 2). Scale reads with Cache/Replicas, or shard for heavy writes.',
    maxCount: 2,
    sweetSpot: '1 primary (2 for failover)',
    capTitle: 'Simulation limit: 2 SQL databases',
    capReason:
      'One database saves changes. The other can take over if the first fails.',
    recommendedAlternative:
      'Tap a database and choose Upgrade to handle more requests.',
    configField: 'storageEngine',
    variantGroupLabel: 'Storage Engine (B-Tree vs LSM-Tree)',
    defaultVariant: 'b-tree',
    variants: [
      {
        value: 'b-tree',
        label: 'B-tree · Lookups and ranges',
        shortTag: 'B-TREE',
        summary:
          'Keeps keys in sorted pages so you can find one record or scan a range quickly.',
        pros: [
          'Fast, predictable point lookups and sorted range queries',
          'Nearby keys are grouped together for ordered reads',
          'Reads do not merge across multiple SSTable layers',
        ],
        cons: [
          'Random updates rewrite whole disk pages (write amplification)',
          'Random writes can cost more than batching them in an LSM-tree',
          'Heavy random inserts can cause page splits and fragmentation',
        ],
        bestFor: 'Transactional apps, payments, bookings, and balanced read/write OLTP',
        simEffect: '1.0x write capacity · baseline read delay',
      },
      {
        value: 'lsm-tree',
        label: 'LSM-Tree (Write-Optimized · RocksDB)',
        shortTag: 'LSM-TREE',
        summary:
          'Buffers writes in memory and flushes sequential sorted runs to disk, boosting write throughput while compacting older files in the background.',
        pros: [
          '+35% write and payment capacity in this simulation',
          'Sequential disk appends and strong on-disk compression',
          'Absorbs sustained write bursts smoothly',
        ],
        cons: [
          '+15% slower reads in this simulation due to multi-level lookups',
          'Background compaction can contend for disk I/O under heavy load',
          'Relies on Bloom filters to avoid unnecessary file reads',
        ],
        bestFor: 'Write-heavy ledgers, activity logs, and ingest-heavy workloads',
        simEffect: '+35% write capacity · +15% read delay',
      },
    ],
  },

  read_replica: {
    kind: 'read_replica',
    headline: 'Read-Only Database Follower',
    whatIsIt:
      'Streams the primary SQL database’s change log (WAL/binlog) to offload read queries. Async replication introduces lag (25–65ms in this model; potentially seconds under heavy real-world writes), so very recent writes can read stale.',
    whenToUse:
      'When read volume far exceeds writes and your primary SQL database is saturated. Route stale-tolerant reads here while keeping writes and read-your-writes queries on the primary.',
    scalingRule:
      'Usually 1–5 followers (limit: 8). Pair with a Memory Cache for hot reads so replication load stays manageable.',
    maxCount: 8,
    sweetSpot: '1–5 followers',
    capTitle: 'Simulation limit: 8 read replicas',
    capReason:
      'Each replica needs a copy of every change. More copies can take longer to update.',
    recommendedAlternative:
      'Add a Memory Cache for frequent reads.',
  },

  shard_router: {
    kind: 'shard_router',
    headline: 'Database Shard Router & Query Proxy (Vitess / Citus / ProxySQL)',
    whatIsIt:
      'Sits in front of your sharded databases, hashes each query’s partition key (like user_id or tenant_id), and routes reads and writes straight to the exact shard that owns that record.',
    whenToUse:
      'Place right between your App Servers / Memory Cache and your Sharded Databases whenever you partition data across multiple database clusters. Also supports zero-downtime dual-write migrations.',
    scalingRule:
      'Usually 1–2 stateless routers in front of your shard fleet (limit: 3). Run 2 for zero-SPOF high availability.',
    maxCount: 3,
    sweetSpot: '1–2 routers',
    capTitle: 'Simulation limit: 3 shard routers',
    capReason:
      'Each stateless shard router already handles 1,200+ req/s of key hashing and routing.',
    recommendedAlternative:
      'Add more Sharded Database nodes behind the router if writes are backing up.',
    configField: 'shardRouterMode',
    variantGroupLabel: 'Routing Architecture (Proxy vs. Smart Client)',
    defaultVariant: 'proxy-router',
    variants: [
      {
        value: 'proxy-router',
        label: 'Dedicated Shard Proxy (Vitess VTGate / Citus / ProxySQL)',
        shortTag: 'PROXY',
        summary:
          'Stateless routing tier speaking native SQL/wire protocol—hides shard topology, pools connections, and lets you split or migrate shards without redeploying app services.',
        pros: [
          'App services connect to one logical endpoint—zero shard-map logic in every microservice',
          'Centralized connection pooling protects shard primaries from connection storms',
          'Enables clean zero-downtime resharding and dual-write cutovers',
        ],
        cons: [
          'Adds +3ms extra network hop in this simulation',
          'Must run 2+ stateless proxy instances so the router is not a SPOF',
          'Extra proxy infrastructure layer to monitor and tune',
        ],
        bestFor: 'Polyglot microservice fleets, MySQL (Vitess), and PostgreSQL (Citus) sharding',
        simEffect: '1.0x cost · base capacity · +3ms proxy hop',
      },
      {
        value: 'smart-client',
        label: 'App-Side Smart Driver (Hash-Ring Library)',
        shortTag: 'LIBRARY',
        summary:
          'Embeds the shard routing ring directly inside your app’s DB driver—eliminating the extra proxy hop at the cost of coupling every service to the shard map.',
        pros: [
          '-2ms lower routing latency (no middle proxy network hop)',
          '15% lower hourly infrastructure cost and +10% routing throughput',
          'Fewer network hops to fail during regional incidents',
        ],
        cons: [
          'Every app language/service must upgrade and stay synced on the shard map',
          'Resharding requires careful config distribution and client rollouts',
          'No shared connection pooler—app fleets can exhaust DB connections',
        ],
        bestFor: 'Single-language latency-critical services and managed SDKs (DynamoDB / Cassandra)',
        simEffect: '-2ms delay · -15% cost · +10% routing cap',
      },
    ],
  },

  sharded_db: {
    kind: 'sharded_db',
    headline: 'Horizontally Partitioned Database',
    whatIsIt:
      'Partitions data and writes across multiple shards so write throughput and storage scale past one machine—at the cost of harder cross-shard joins and multi-shard transactions.',
    whenToUse:
      'When sustained write rate or dataset size outgrows a single primary SQL server—chat history, social posts, telemetry, and large metadata stores.',
    scalingRule:
      'Usually 1–3 clusters in this simulation (limit: 4). Increase Shard Count inside an existing cluster before placing more components.',
    maxCount: 4,
    sweetSpot: '1–3 clusters',
    capTitle: 'Simulation limit: 4 sharded databases',
    capReason:
      'Each database already splits records across several smaller groups called shards.',
    recommendedAlternative:
      'Increase the shard count in an existing database.',
    configField: 'shardMode',
    variantGroupLabel: 'Partitioning Strategy',
    defaultVariant: 'consistent-hash',
    variants: [
      {
        value: 'consistent-hash',
        label: 'Consistent Hashing (Even Spread)',
        shortTag: 'HASH RING',
        summary:
          'Hashes partition keys across a ring to spread writes evenly and limit how much data moves when shards are added or removed.',
        pros: [
          'Distributes writes evenly across shards by key',
          'Adding or removing shards moves only a fraction of keys',
          'Avoids sequential timestamp writes piling onto one shard',
        ],
        cons: [
          'Sorted range queries must fan out across all shards',
          'Does not fix a single viral hot key—still needs a Memory Cache',
          'Requires shard-routing metadata to stay consistent',
        ],
        bestFor: 'Chat messages, user-keyed posts, and high-write key-value stores',
        simEffect: '1.0x write capacity · even shard spread · base read delay',
      },
      {
        value: 'key-range',
        label: 'Key-Range Partitioning (Ordered Ranges)',
        shortTag: 'KEY RANGE',
        summary:
          'Stores contiguous key ranges together on each shard so ordered scans and pagination read from a single shard.',
        pros: [
          '-3ms read delay in this simulation for ordered lookups',
          'Efficient range scans, prefix queries, and sorted pagination',
          'Hot ranges can be split dynamically in managed stores',
        ],
        cons: [
          '-10% write capacity in this simulation due to hot-range skew risk',
          'Sequential keys (like timestamps) can overload the newest shard',
          'Needs composite keys (e.g. tenant + time) to balance write load',
        ],
        bestFor: 'Time-series slices, ordered histories, and range-heavy queries',
        simEffect: '-3ms read delay · -10% write capacity (hot-range skew)',
      },
    ],
  },

  object_storage: {
    kind: 'object_storage',
    headline: 'Durable Cloud Blob Storage',
    whatIsIt:
      'Cost-effective, durable storage built for large binary objects—videos, images, backups, and static bundles—usually served to users through an Edge CDN.',
    whenToUse:
      'For large files and media chunks. Avoid storing large binary files in SQL rows—keep blobs here and store only metadata and links in your database.',
    scalingRule:
      'Usually 1–2 components in this simulation (limit: 3). Put an Edge CDN in front for downloads and a File Splitter upstream for large uploads.',
    maxCount: 3,
    sweetSpot: '1–2 storage vaults',
    capTitle: 'Simulation limit: 3 object stores',
    capReason:
      'Each store can hold many files. Popular downloads can still slow it down.',
    recommendedAlternative:
      'Use an Edge CDN to serve popular files closer to users.',
  },

  monitor: {
    kind: 'monitor',
    headline: 'Observability & Auto-Remediation',
    whatIsIt:
      'In real systems, monitoring alerts engineers and triggers orchestrator restarts—it does not magically fix bugs. In this simulation, placing a Health Monitor enables system-wide auto-repair without wiring.',
    whenToUse:
      'Useful in resilience and Stress Test lessons to shorten recovery time (MTTR). Works passively anywhere on the grid without wires.',
    scalingRule:
      'Usually 1 monitor (limit: 2; a 2nd speeds up simulated repair slightly). Spend remaining budget removing single points of failure.',
    maxCount: 2,
    sweetSpot: '1–2 monitors',
    capTitle: 'Simulation limit: 2 health monitors',
    capReason:
      'One monitor detects failures. A second speeds up repairs slightly.',
    recommendedAlternative:
      'Add a backup server so requests can continue during repairs.',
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
  const expectedItems = plan.filter(
    (item) =>
      item.expectedCount > 0 && !(mission.id === 'L1' && item.kind === 'dns')
  );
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
      actionText: `Place ${missing}${moreSegment} ${noun} (${nextNeeded.currentCount}/${nextNeeded.expectedCount} suggested · max ${nextNeeded.maxCount})`,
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
    actionText = `Select Wire to connect your components left → right (${unwiredCount} unconnected component${unwiredCount === 1 ? '' : 's'} left)`;
  } else if (activeEdgeCount < expectedEdgeCount) {
    actionText =
      'Select Wire to connect your components left → right (or check any overloaded bottlenecks)';
  } else {
    actionText =
      'Check bottlenecks, switch modes, or upgrade tiers until every target passes';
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

export interface MissionGuidedStep {
  id: string;
  title: string;
  instruction: string;
  passed: boolean;
  progressText?: string;
  cta?: {
    label: string;
    action: 'place' | 'wire' | 'delete' | 'chaos' | 'ghost';
    kind?: NodeKind;
  };
  highlightKinds?: NodeKind[];
  highlightWire?: boolean;
}

const FRIENDLY_KIND_LABEL: Record<NodeKind, string> = PLAIN_BUILDING_LABELS;

const BOSS_EDGE_KINDS: readonly NodeKind[] = ['dns', 'cdn', 'gateway'];
const BOSS_COMPUTE_ASYNC_KINDS: readonly NodeKind[] = [
  'load_balancer',
  'app_server',
  'ws_gateway',
  'chunker',
  'queue',
  'transcoder',
  'fanout_worker',
];
const BOSS_DATA_RESILIENCE_KINDS: readonly NodeKind[] = [
  'cache',
  'sql_db',
  'read_replica',
  'shard_router',
  'sharded_db',
  'object_storage',
  'monitor',
];

function getPlaceCtaLabel(kind: NodeKind, cloudProvider: CloudProviderId): string {
  const base = FRIENDLY_KIND_LABEL[kind];
  if (cloudProvider === 'generic') {
    return `+ ${base}`;
  }
  const meta = getNodeDisplayMeta(kind, cloudProvider);
  return `+ ${base} (${meta.shortLabel})`;
}

function countNodesOfKind(nodes: CityNode[], kind: NodeKind): number {
  let count = 0;
  for (const node of nodes) {
    if (node.kind === kind) count += 1;
  }
  return count;
}

function countBlueprintNodesOfKind(mission: MissionDefinition, kind: NodeKind): number {
  let count = 0;
  for (const node of mission.referenceBlueprint.nodes) {
    if (node.kind === kind) count += 1;
  }
  return count;
}

function buildKindMap(nodes: CityNode[]): Map<string, NodeKind> {
  const map = new Map<string, NodeKind>();
  for (const node of nodes) {
    map.set(node.id, node.kind);
  }
  return map;
}

function hasDirectEdgeKinds(
  kindById: Map<string, NodeKind>,
  edges: CityEdge[],
  fromKind: NodeKind,
  toKind: NodeKind
): boolean {
  for (const edge of edges) {
    if (kindById.get(edge.from) === fromKind && kindById.get(edge.to) === toKind) {
      return true;
    }
  }
  return false;
}

function hasDirectedPathKinds(
  nodes: CityNode[],
  edges: CityEdge[],
  startKind: NodeKind,
  targetKind: NodeKind
): boolean {
  const kindById = buildKindMap(nodes);
  const adjacency = new Map<string, string[]>();
  for (const node of nodes) {
    adjacency.set(node.id, []);
  }
  for (const edge of edges) {
    const list = adjacency.get(edge.from);
    if (list) list.push(edge.to);
  }

  const queue: string[] = [];
  const visited = new Set<string>();
  for (const node of nodes) {
    if (node.kind === startKind) {
      queue.push(node.id);
      visited.add(node.id);
    }
  }

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;
    const neighbors = adjacency.get(current) ?? [];
    for (const nextId of neighbors) {
      if (kindById.get(nextId) === targetKind) {
        return true;
      }
      if (!visited.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }
  }

  return false;
}

function countDistinctTargetsFromKinds(
  kindById: Map<string, NodeKind>,
  edges: CityEdge[],
  fromKinds: readonly NodeKind[],
  toKind: NodeKind
): number {
  const allowedSources = new Set<NodeKind>(fromKinds);
  const targets = new Set<string>();
  for (const edge of edges) {
    const srcKind = kindById.get(edge.from);
    const dstKind = kindById.get(edge.to);
    if (srcKind && allowedSources.has(srcKind) && dstKind === toKind) {
      targets.add(edge.to);
    }
  }
  return targets.size;
}

function countDistinctSourcesToKinds(
  kindById: Map<string, NodeKind>,
  edges: CityEdge[],
  fromKind: NodeKind,
  toKinds: readonly NodeKind[]
): number {
  const allowedTargets = new Set<NodeKind>(toKinds);
  const sources = new Set<string>();
  for (const edge of edges) {
    const srcKind = kindById.get(edge.from);
    const dstKind = kindById.get(edge.to);
    if (srcKind === fromKind && dstKind && allowedTargets.has(dstKind)) {
      sources.add(edge.from);
    }
  }
  return sources.size;
}

function evaluateMissionObjectivesSummary(
  mission: MissionDefinition,
  state: SimulationState
): { passedCount: number; totalCount: number; allPassed: boolean } {
  const ctx = {
    nodes: state.nodes,
    edges: state.edges,
    telemetry: state.telemetry,
    chaosSurvivedCount: state.chaosSurvivedCount,
  };
  let passedCount = 0;
  for (const objective of mission.objectives) {
    if (objective.evaluate(ctx).passed) {
      passedCount += 1;
    }
  }
  const totalCount = mission.objectives.length;
  return {
    passedCount,
    totalCount,
    allPassed: totalCount > 0 && passedCount === totalCount,
  };
}

function countUnwiredNonMonitorNodes(nodes: CityNode[], edges: CityEdge[]): number {
  const connected = new Set<string>();
  for (const edge of edges) {
    connected.add(edge.from);
    connected.add(edge.to);
  }
  let unwired = 0;
  for (const node of nodes) {
    if (node.kind === 'monitor') continue;
    if (!connected.has(node.id)) {
      unwired += 1;
    }
  }
  return unwired;
}

function buildBossPhaseStep(
  id: string,
  title: string,
  layerNoun: string,
  phaseKinds: readonly NodeKind[],
  mission: MissionDefinition,
  state: SimulationState,
  cloudProvider: CloudProviderId,
  allObjectivesPassed: boolean
): MissionGuidedStep | null {
  let totalExpected = 0;
  let placedClamped = 0;
  const missingKinds: NodeKind[] = [];
  const missingDescriptions: string[] = [];

  for (const kind of phaseKinds) {
    const expected = countBlueprintNodesOfKind(mission, kind);
    if (expected === 0) continue;
    totalExpected += expected;
    const current = countNodesOfKind(state.nodes, kind);
    placedClamped += Math.min(current, expected);
    if (current < expected) {
      missingKinds.push(kind);
      const remaining = expected - current;
      missingDescriptions.push(
        remaining > 1
          ? `${remaining}× ${FRIENDLY_KIND_LABEL[kind]}`
          : FRIENDLY_KIND_LABEL[kind]
      );
    }
  }

  if (totalExpected === 0) {
    return null;
  }

  const passed =
    missingKinds.length === 0 || state.missionComplete || allObjectivesPassed;
  const nextKind = missingKinds[0];

  return {
    id,
    title,
    instruction: passed
      ? `All ${layerNoun} components are placed.`
      : `Place the remaining ${layerNoun} components: ${missingDescriptions.slice(0, 3).join(', ')}${missingDescriptions.length > 3 ? ` (+${missingDescriptions.length - 3} more)` : ''}.`,
    passed,
    progressText: passed ? undefined : `${placedClamped}/${totalExpected} placed`,
    cta:
      !passed && nextKind
        ? {
            label: getPlaceCtaLabel(nextKind, cloudProvider),
            action: 'place',
            kind: nextKind,
          }
        : undefined,
    highlightKinds: passed ? undefined : missingKinds,
  };
}

function buildBossGuidedSteps(
  mission: MissionDefinition,
  state: SimulationState,
  cloudProvider: CloudProviderId
): MissionGuidedStep[] {
  const objSummary = evaluateMissionObjectivesSummary(mission, state);
  const steps: MissionGuidedStep[] = [];

  const edgeStep = buildBossPhaseStep(
    `${mission.id}-edge`,
    'Front Door & Security',
    'front-door & security',
    BOSS_EDGE_KINDS,
    mission,
    state,
    cloudProvider,
    objSummary.allPassed
  );
  if (edgeStep) steps.push(edgeStep);

  const computeStep = buildBossPhaseStep(
    `${mission.id}-compute`,
    'Servers & Background Work',
    'server & background',
    BOSS_COMPUTE_ASYNC_KINDS,
    mission,
    state,
    cloudProvider,
    objSummary.allPassed
  );
  if (computeStep) steps.push(computeStep);

  const dataStep = buildBossPhaseStep(
    `${mission.id}-data`,
    'Storage, Cache & Health',
    'storage, cache & health',
    BOSS_DATA_RESILIENCE_KINDS,
    mission,
    state,
    cloudProvider,
    objSummary.allPassed
  );
  if (dataStep) steps.push(dataStep);

  const unwiredCount = countUnwiredNonMonitorNodes(state.nodes, state.edges);
  const wireAndSlaPassed = state.missionComplete || objSummary.allPassed;
  const needsChaosDrill =
    Boolean(mission.autoChaos) &&
    unwiredCount === 0 &&
    state.chaosSurvivedCount < 1 &&
    !wireAndSlaPassed;

  let finalCta: MissionGuidedStep['cta'];
  let finalInstruction: string;
  let finalProgress: string | undefined;
  let highlightWire = false;

  if (wireAndSlaPassed) {
    finalInstruction = 'Everything is connected and all mission goals are green.';
  } else if (unwiredCount > 0) {
    finalCta = { label: 'Select Wire', action: 'wire' };
    highlightWire = true;
    finalProgress = `${unwiredCount} not connected`;
    finalInstruction =
      'Select Wire below, then connect components left to right (click source, then target) from front door to servers, queues, and storage.';
  } else if (needsChaosDrill) {
    finalCta = { label: 'Run Stress Test', action: 'chaos' };
    finalProgress =
      state.activeChaos.length > 0 ? 'Drill running…' : '0/1 drill survived';
    finalInstruction =
      'Everything is connected. Run a live Stress Test (or wait for one to trigger) and keep all goals passing through the outage.';
  } else {
    finalCta = { label: 'Show Blueprint', action: 'ghost' };
    finalProgress = `${objSummary.passedCount}/${objSummary.totalCount} goals`;
    finalInstruction =
      'Toggle the Blueprint outline or select any overloaded component to upgrade tiers, switch modes, or adjust wiring until all goals pass.';
  }

  steps.push({
    id: `${mission.id}-wire-sla`,
    title: 'Connect Everything & Hit All Goals',
    instruction: finalInstruction,
    passed: wireAndSlaPassed,
    progressText: finalProgress,
    cta: finalCta,
    highlightWire: highlightWire || undefined,
  });

  return steps;
}

export function getMissionGuidedSteps(
  mission: MissionDefinition,
  state: SimulationState,
  cloudProvider: CloudProviderId
): MissionGuidedStep[] {
  const { nodes, edges } = state;
  const kindById = buildKindMap(nodes);
  const objSummary = evaluateMissionObjectivesSummary(mission, state);

  switch (mission.id) {
    case 'L1': {
      const hasDns = countNodesOfKind(nodes, 'dns') >= 1;
      const hasApp = countNodesOfKind(nodes, 'app_server') >= 1;
      const hasSql = countNodesOfKind(nodes, 'sql_db') >= 1;
      const missing: NodeKind[] = [];
      if (!hasApp) missing.push('app_server');
      if (!hasSql) missing.push('sql_db');
      const step1Passed = hasApp && hasSql;

      const internetToDns = hasDirectEdgeKinds(kindById, edges, 'internet', 'dns');
      const internetToApp = hasDirectedPathKinds(nodes, edges, 'internet', 'app_server');
      const appToSql = hasDirectedPathKinds(nodes, edges, 'app_server', 'sql_db');
      const reversedInetApp =
        !internetToApp &&
        (hasDirectedPathKinds(nodes, edges, 'app_server', 'internet') ||
          hasDirectEdgeKinds(kindById, edges, 'dns', 'internet'));
      const reversedAppSql =
        !appToSql && hasDirectedPathKinds(nodes, edges, 'sql_db', 'app_server');
      const hasReversedWire = reversedInetApp || reversedAppSql;
      const directInetSql =
        !internetToApp && hasDirectEdgeKinds(kindById, edges, 'internet', 'sql_db');
      const step2Passed = step1Passed && internetToApp && appToSql;

      const step3Passed = state.missionComplete || objSummary.allPassed;

      let step1Instruction: string;
      if (step1Passed) {
        step1Instruction = 'App Server and SQL Database are placed.';
      } else if (!hasApp && !hasSql) {
        step1Instruction =
          'Choose App Server, then tap an empty square near the middle of the grid. Skip DNS Lookup here: assume the phone already knows the server address.';
      } else if (!hasApp) {
        step1Instruction =
          'Select App Server below, then click an empty square between Public Internet and SQL Database.';
      } else {
        step1Instruction =
          'Choose SQL Database, then tap an empty square to the right of your App Server.';
      }

      let step2Instruction: string;
      let step2Progress: string | undefined;
      if (step2Passed) {
        step2Instruction =
          'Path connected: requests flow from Public Internet through App Server to SQL Database.';
      } else if (!step1Passed) {
        step2Instruction =
          'After placing both components, select Wire below and connect Public Internet → App Server, then App Server → SQL Database (click source, then target for each wire).';
        step2Progress = 'Place components first';
      } else if (hasReversedWire) {
        step2Instruction =
          'A wire points right-to-left. Select Delete to remove it, then use Wire left-to-right: Public Internet → App Server, then App Server → SQL Database.';
        step2Progress = 'Wire reversed';
      } else if (directInetSql) {
        step2Instruction =
          'Public Internet is wired straight to SQL Database. Connect Public Internet → App Server, then App Server → SQL Database so traffic runs through your app code.';
        step2Progress = 'Route via App Server';
      } else if (!internetToApp) {
        if (hasDns && !internetToDns) {
          step2Instruction =
            'Select Wire below, then click Public Internet and click DNS Lookup (or wire Public Internet straight to App Server).';
          step2Progress = 'Public Internet → DNS/App missing';
        } else if (hasDns && internetToDns) {
          step2Instruction =
            'With Wire selected, click DNS Lookup and then click App Server to complete the entry path.';
          step2Progress = 'DNS → App Server missing';
        } else {
          step2Instruction =
            'Select Wire below, then click Public Internet and click App Server to draw the first wire.';
          step2Progress = 'Public Internet → App Server missing';
        }
      } else {
        step2Instruction =
          'With Wire selected, click App Server and then click SQL Database to draw the second wire.';
        step2Progress = 'App Server → SQL Database missing';
      }

      let step3Instruction: string;
      let step3Progress: string | undefined;
      if (step3Passed) {
        step3Instruction =
          'All Lesson 1 targets passed: end-to-end flow within request success, p99 latency, and budget limits.';
      } else if (!state.running) {
        step3Instruction =
          'Simulation is paused. Press Play in the top bar so requests flow and verify all goals.';
        step3Progress = 'Paused';
      } else if (state.telemetry.costPerHour > mission.budgetPerHour) {
        step3Instruction = `Hourly cost ($${Math.round(state.telemetry.costPerHour)}/hr) exceeds the $${mission.budgetPerHour}/hr target. Remove extra components to stay under budget.`;
        step3Progress = `$${Math.round(state.telemetry.costPerHour)}/$${mission.budgetPerHour}/hr`;
      } else if (step2Passed && state.telemetry.totalCompleted > 0) {
        step3Instruction = `Requests are flowing. Hold >= 98% request success, <= 160ms p99 latency, and <= $${mission.budgetPerHour}/hr for ${mission.sustainSeconds}s.`;
        step3Progress = `${state.telemetry.availabilityPct.toFixed(0)}% success · ${Math.round(state.telemetry.p99LatencyMs)}ms`;
      } else {
        step3Instruction = `Once wired, watch live traffic hold >= 98% request success, <= 160ms p99 latency, and <= $${mission.budgetPerHour}/hr for ${mission.sustainSeconds}s.`;
      }

      return [
        {
          id: 'l1-place',
          title: 'Place App Server and SQL Database',
          instruction: step1Instruction,
          passed: step1Passed,
          progressText: step1Passed ? undefined : `${2 - missing.length}/2 placed`,
          cta:
            !step1Passed && missing[0]
              ? {
                  label: getPlaceCtaLabel(missing[0], cloudProvider),
                  action: 'place',
                  kind: missing[0],
                }
              : undefined,
          highlightKinds: step1Passed ? undefined : missing,
        },
        {
          id: 'l1-wire',
          title: 'Wire Public Internet → App Server → SQL Database',
          instruction: step2Instruction,
          passed: step2Passed,
          progressText: step2Progress,
          cta: step2Passed
            ? undefined
            : hasReversedWire
              ? { label: 'Delete Wire', action: 'delete' }
              : { label: 'Select Wire', action: 'wire' },
          highlightWire: step2Passed || hasReversedWire ? undefined : true,
        },
        {
          id: 'l1-sustain',
          title: 'Verify live requests pass all goals',
          instruction: step3Instruction,
          passed: step3Passed,
          progressText: step3Progress,
        },
      ];
    }

    case 'L2': {
      const hasDirectDnsApp = hasDirectEdgeKinds(kindById, edges, 'dns', 'app_server');
      const step1Passed = !hasDirectDnsApp;

      const lbCount = countNodesOfKind(nodes, 'load_balancer');
      const appCount = countNodesOfKind(nodes, 'app_server');
      const missing: NodeKind[] = [];
      if (lbCount < 1) missing.push('load_balancer');
      if (appCount < 2) missing.push('app_server');
      const step2Passed = lbCount >= 1 && appCount >= 2;

      const ingressToLb =
        hasDirectedPathKinds(nodes, edges, 'internet', 'load_balancer') &&
        (countNodesOfKind(nodes, 'dns') === 0 ||
          hasDirectEdgeKinds(kindById, edges, 'dns', 'load_balancer') ||
          hasDirectEdgeKinds(kindById, edges, 'internet', 'load_balancer'));
      const lbToApps = countDistinctTargetsFromKinds(
        kindById,
        edges,
        ['load_balancer'],
        'app_server'
      );
      const appsToDb = countDistinctSourcesToKinds(
        kindById,
        edges,
        'app_server',
        ['sql_db']
      );
      const step3Passed =
        (step2Passed && ingressToLb && lbToApps >= 2 && appsToDb >= 2) ||
        state.missionComplete ||
        objSummary.allPassed;

      return [
        {
          id: 'l2-disconnect',
          title: 'Remove the overloaded DNS → App wire',
          instruction:
            'Select Delete below and click the wire between DNS Lookup and the overloaded App Server so you can put a Load Balancer in front of it.',
          passed: step1Passed,
          cta: step1Passed ? undefined : { label: 'Delete Wire', action: 'delete' },
        },
        {
          id: 'l2-place',
          title: 'Add a Load Balancer & extra App Server',
          instruction:
            lbCount < 1
              ? 'Place a Load Balancer between DNS Lookup and your servers to share the rush of 220 requests/sec across multiple servers.'
              : 'Place at least one more App Server (2–3 total keeps each server under load limits).',
          passed: step2Passed,
          progressText: step2Passed
            ? undefined
            : `LB ${Math.min(lbCount, 1)}/1 · Servers ${appCount}/2+`,
          cta:
            !step2Passed && missing[0]
              ? {
                  label: getPlaceCtaLabel(missing[0], cloudProvider),
                  action: 'place',
                  kind: missing[0],
                }
              : undefined,
          highlightKinds: step2Passed ? undefined : missing,
        },
        {
          id: 'l2-wire',
          title: 'Connect DNS → Load Balancer → App Servers → SQL Database',
          instruction:
            'Select Wire below to connect DNS Lookup → Load Balancer → each App Server → SQL Database so traffic spreads out without dropping requests.',
          passed: step3Passed,
          progressText: step3Passed
            ? undefined
            : !ingressToLb
              ? 'DNS → LB missing'
              : lbToApps < 2
                ? `LB → ${lbToApps}/2+ Servers`
                : 'Servers → DB missing',
          cta: step3Passed ? undefined : { label: 'Select Wire', action: 'wire' },
          highlightWire: step3Passed ? undefined : true,
        },
      ];
    }

    case 'L3': {
      const hasCache = countNodesOfKind(nodes, 'cache') >= 1;
      const appToCache = hasDirectEdgeKinds(kindById, edges, 'app_server', 'cache');
      const cacheToSql = hasDirectEdgeKinds(kindById, edges, 'cache', 'sql_db');
      const step2Passed = hasCache && appToCache && cacheToSql;

      return [
        {
          id: 'l3-place',
          title: 'Place a Memory Cache',
          instruction:
            'Place a Memory Cache between your App Servers and SQL Database so repeat reads return from RAM (~4ms in this model).',
          passed: hasCache,
          cta: hasCache
            ? undefined
            : {
                label: getPlaceCtaLabel('cache', cloudProvider),
                action: 'place',
                kind: 'cache',
              },
          highlightKinds: hasCache ? undefined : ['cache'],
        },
        {
          id: 'l3-wire',
          title: 'Connect App Servers → Cache → SQL Database',
          instruction:
            'Select Wire below to connect App Servers → Memory Cache and Memory Cache → SQL Database for cache misses (keep App → SQL wires for writes; upgrade Cache if latency stays high).',
          passed: step2Passed,
          progressText: step2Passed
            ? undefined
            : !appToCache
              ? 'App → Cache missing'
              : 'Cache → DB missing',
          cta: step2Passed ? undefined : { label: 'Select Wire', action: 'wire' },
          highlightWire: step2Passed ? undefined : true,
        },
      ];
    }

    case 'L4': {
      const hasCdn = countNodesOfKind(nodes, 'cdn') >= 1;
      const hasObj = countNodesOfKind(nodes, 'object_storage') >= 1;
      const missing: NodeKind[] = [];
      if (!hasCdn) missing.push('cdn');
      if (!hasObj) missing.push('object_storage');
      const step1Passed =
        (hasCdn && hasObj) || state.missionComplete || objSummary.allPassed;

      const edgeToCdn =
        hasDirectEdgeKinds(kindById, edges, 'dns', 'cdn') ||
        hasDirectEdgeKinds(kindById, edges, 'internet', 'cdn');
      const cdnToObj = hasDirectEdgeKinds(kindById, edges, 'cdn', 'object_storage');
      const step2Passed =
        (hasCdn && hasObj && edgeToCdn && cdnToObj) ||
        state.missionComplete ||
        objSummary.allPassed;

      return [
        {
          id: 'l4-place',
          title: 'Place an Edge CDN & Object Storage',
          instruction:
            'Place an Edge CDN and Object Storage along the open top lane so 260 static file requests/sec stop flooding your App Servers.',
          passed: step1Passed,
          progressText: step1Passed ? undefined : `${2 - missing.length}/2 placed`,
          cta:
            !step1Passed && missing[0]
              ? {
                  label: getPlaceCtaLabel(missing[0], cloudProvider),
                  action: 'place',
                  kind: missing[0],
                }
              : undefined,
          highlightKinds: step1Passed ? undefined : missing,
        },
        {
          id: 'l4-wire',
          title: 'Connect DNS → Edge CDN → Object Storage',
          instruction:
            'Select Wire below to connect DNS Lookup → Edge CDN → Object Storage so static files are served at the edge with Object Storage as origin.',
          passed: step2Passed,
          progressText: step2Passed
            ? undefined
            : !edgeToCdn
              ? 'DNS → CDN missing'
              : 'CDN → Storage missing',
          cta: step2Passed ? undefined : { label: 'Select Wire', action: 'wire' },
          highlightWire: step2Passed ? undefined : true,
        },
      ];
    }

    case 'L5': {
      const replicaCount = countNodesOfKind(nodes, 'read_replica');
      const step1Passed = replicaCount >= 2;
      const wiredReplicas = countDistinctTargetsFromKinds(
        kindById,
        edges,
        ['cache', 'app_server', 'sql_db'],
        'read_replica'
      );
      const readPathToReplica =
        hasDirectEdgeKinds(kindById, edges, 'cache', 'read_replica') ||
        hasDirectEdgeKinds(kindById, edges, 'app_server', 'read_replica');
      const step2Passed =
        step1Passed && wiredReplicas >= 2 && (readPathToReplica || objSummary.allPassed);

      return [
        {
          id: 'l5-place',
          title: 'Place 2 Read Replicas',
          instruction:
            'Place 2 Read Replicas beside your SQL Database so followers handle overflow reads while the primary focuses on writes.',
          passed: step1Passed,
          progressText: step1Passed ? undefined : `${replicaCount}/2 placed`,
          cta: step1Passed
            ? undefined
            : {
                label: getPlaceCtaLabel('read_replica', cloudProvider),
                action: 'place',
                kind: 'read_replica',
              },
          highlightKinds: step1Passed ? undefined : ['read_replica'],
        },
        {
          id: 'l5-wire',
          title: 'Connect Cache & SQL DB → Read Replicas',
          instruction:
            'Select Wire below to connect Memory Cache → both Read Replicas (for reads) and SQL Database → both Read Replicas (for replication).',
          passed: step2Passed,
          progressText: step2Passed ? undefined : `${wiredReplicas}/2 replicas connected`,
          cta: step2Passed ? undefined : { label: 'Select Wire', action: 'wire' },
          highlightWire: step2Passed ? undefined : true,
        },
      ];
    }

    case 'L6': {
      const required: NodeKind[] = ['chunker', 'queue', 'transcoder', 'object_storage'];
      const missing = required.filter((kind) => countNodesOfKind(nodes, kind) < 1);
      const step1Passed =
        missing.length === 0 || state.missionComplete || objSummary.allPassed;

      const ingressToChunker =
        hasDirectEdgeKinds(kindById, edges, 'load_balancer', 'chunker') ||
        hasDirectEdgeKinds(kindById, edges, 'dns', 'chunker') ||
        hasDirectEdgeKinds(kindById, edges, 'internet', 'chunker');
      const chunkerToQueue = hasDirectEdgeKinds(kindById, edges, 'chunker', 'queue');
      const queueToTranscoder = hasDirectEdgeKinds(
        kindById,
        edges,
        'queue',
        'transcoder'
      );
      const transcoderToSink =
        hasDirectEdgeKinds(kindById, edges, 'transcoder', 'object_storage') ||
        hasDirectEdgeKinds(kindById, edges, 'transcoder', 'cdn');
      const step2Passed =
        (missing.length === 0 &&
          ingressToChunker &&
          chunkerToQueue &&
          queueToTranscoder &&
          transcoderToSink) ||
        state.missionComplete ||
        objSummary.allPassed;

      return [
        {
          id: 'l6-place',
          title: 'Place Splitter, Queue, Encoder & Storage',
          instruction:
            'Build an async upload lane along the bottom row by placing a File Splitter, Message Queue, Video Encoder, and Object Storage.',
          passed: step1Passed,
          progressText: step1Passed ? undefined : `${4 - missing.length}/4 placed`,
          cta:
            !step1Passed && missing[0]
              ? {
                  label: getPlaceCtaLabel(missing[0], cloudProvider),
                  action: 'place',
                  kind: missing[0],
                }
              : undefined,
          highlightKinds: step1Passed ? undefined : missing,
        },
        {
          id: 'l6-wire',
          title: 'Connect LB → Splitter → Queue → Encoder → Storage',
          instruction:
            'Select Wire below to chain Load Balancer → File Splitter → Message Queue → Video Encoder → Object Storage so large video uploads stay off your App Servers.',
          passed: step2Passed,
          progressText: step2Passed
            ? undefined
            : !ingressToChunker
              ? 'LB → Splitter missing'
              : !chunkerToQueue
                ? 'Splitter → Queue missing'
                : !queueToTranscoder
                  ? 'Queue → Encoder missing'
                  : 'Encoder → Storage missing',
          cta: step2Passed ? undefined : { label: 'Select Wire', action: 'wire' },
          highlightWire: step2Passed ? undefined : true,
        },
      ];
    }

    case 'L7': {
      const hasExposedWire =
        hasDirectEdgeKinds(kindById, edges, 'dns', 'load_balancer') ||
        hasDirectEdgeKinds(kindById, edges, 'internet', 'load_balancer');
      const step1Passed = !hasExposedWire;

      const hasGateway = countNodesOfKind(nodes, 'gateway') >= 1;
      const dnsToGateway =
        hasDirectEdgeKinds(kindById, edges, 'dns', 'gateway') ||
        hasDirectEdgeKinds(kindById, edges, 'internet', 'gateway');
      const gatewayToLb =
        hasDirectEdgeKinds(kindById, edges, 'gateway', 'load_balancer') ||
        hasDirectEdgeKinds(kindById, edges, 'gateway', 'app_server');
      const step3Passed = step1Passed && hasGateway && dnsToGateway && gatewayToLb;

      return [
        {
          id: 'l7-cut',
          title: 'Cut the unprotected DNS → Load Balancer wire',
          instruction:
            'Select Delete below and click the direct wire from DNS Lookup to your exposed Load Balancer so attack traffic cannot bypass the gateway.',
          passed: step1Passed,
          cta: step1Passed ? undefined : { label: 'Delete Wire', action: 'delete' },
        },
        {
          id: 'l7-place',
          title: 'Place an API Gateway',
          instruction:
            'Place an API Gateway in front of your Load Balancer to filter the 160 attacks/sec flood at the edge.',
          passed: hasGateway,
          cta: hasGateway
            ? undefined
            : {
                label: getPlaceCtaLabel('gateway', cloudProvider),
                action: 'place',
                kind: 'gateway',
              },
          highlightKinds: hasGateway ? undefined : ['gateway'],
        },
        {
          id: 'l7-wire',
          title: 'Connect DNS → API Gateway → Load Balancer',
          instruction:
            'Select Wire below to connect DNS Lookup → API Gateway → Load Balancer so incoming traffic passes through your edge filter.',
          passed: step3Passed,
          progressText: step3Passed
            ? undefined
            : !dnsToGateway
              ? 'DNS → Gateway missing'
              : 'Gateway → LB missing',
          cta: step3Passed ? undefined : { label: 'Select Wire', action: 'wire' },
          highlightWire: step3Passed ? undefined : true,
        },
      ];
    }

    case 'L8': {
      const expectedShards = Math.max(2, countBlueprintNodesOfKind(mission, 'sharded_db'));
      const routerCount = countNodesOfKind(nodes, 'shard_router');
      const shardCount = countNodesOfKind(nodes, 'sharded_db');
      const step1Passed = routerCount >= 1 || objSummary.allPassed;
      const step2Passed =
        shardCount >= expectedShards || (shardCount >= 1 && objSummary.allPassed);

      const appToRouter = hasDirectEdgeKinds(kindById, edges, 'app_server', 'shard_router');
      const cacheToRouter = hasDirectEdgeKinds(kindById, edges, 'cache', 'shard_router');
      const routerToShard = hasDirectEdgeKinds(kindById, edges, 'shard_router', 'sharded_db');
      const hasOverloadedSql = countNodesOfKind(nodes, 'sql_db') > 0;
      const step3Passed =
        (routerCount >= 1 &&
          shardCount >= 1 &&
          appToRouter &&
          cacheToRouter &&
          routerToShard &&
          !hasOverloadedSql) ||
        objSummary.allPassed;

      const needsDeleteOnly = appToRouter && cacheToRouter && routerToShard && hasOverloadedSql;

      return [
        {
          id: 'l8-router',
          title: 'Place a Shard Router (Vitess / Citus / ProxySQL)',
          instruction:
            'Place a Shard Router in front of your data tier so every query’s partition key (user_id) is hashed to the exact shard that owns that row.',
          passed: step1Passed,
          progressText: step1Passed ? undefined : `${routerCount}/1 placed`,
          cta: step1Passed
            ? undefined
            : {
                label: getPlaceCtaLabel('shard_router', cloudProvider),
                action: 'place',
                kind: 'shard_router',
              },
          highlightKinds: step1Passed ? undefined : ['shard_router'],
        },
        {
          id: 'l8-place',
          title: 'Place 2 Sharded Databases',
          instruction:
            'Place 2 Sharded Databases behind your Shard Router to spread 260 writes/sec across independent database clusters.',
          passed: step2Passed,
          progressText: step2Passed ? undefined : `${shardCount}/${expectedShards} placed`,
          cta: step2Passed
            ? undefined
            : {
                label: getPlaceCtaLabel('sharded_db', cloudProvider),
                action: 'place',
                kind: 'sharded_db',
              },
          highlightKinds: step2Passed ? undefined : ['sharded_db'],
        },
        {
          id: 'l8-wire',
          title: 'Wire App & Cache → Shard Router → Shards',
          instruction: needsDeleteOnly
            ? 'Select Delete below and remove the overloaded SQL Database (and idle Read Replica) so writes stop hitting the single primary.'
            : 'Wire App Servers and Memory Cache into your Shard Router, wire Shard Router into both Sharded Databases, then delete the overloaded SQL Database.',
          passed: step3Passed,
          progressText: step3Passed
            ? undefined
            : needsDeleteOnly
              ? 'Remove overloaded SQL DB'
              : !appToRouter
                ? 'App → Shard Router missing'
                : !cacheToRouter
                  ? 'Cache → Shard Router missing'
                  : 'Shard Router → Sharded DB missing',
          cta: step3Passed
            ? undefined
            : needsDeleteOnly
              ? { label: 'Delete SQL DB', action: 'delete' }
              : { label: 'Select Wire', action: 'wire' },
          highlightWire: !step3Passed && !needsDeleteOnly ? true : undefined,
        },
      ];
    }

    case 'L9': {
      const hasMonitor = countNodesOfKind(nodes, 'monitor') >= 1;
      const spofCount = state.telemetry.spofNodes.length;
      const coreRedundant =
        countNodesOfKind(nodes, 'dns') >= 1 &&
        countNodesOfKind(nodes, 'load_balancer') >= 2 &&
        countNodesOfKind(nodes, 'app_server') >= 3 &&
        countNodesOfKind(nodes, 'read_replica') >= 1;
      const step2Passed = spofCount === 0 && coreRedundant;
      const step3Passed = state.chaosSurvivedCount >= 1;

      return [
        {
          id: 'l9-monitor',
          title: 'Place a Health Monitor',
          instruction:
            'Place a Health Monitor anywhere on the grid—in this simulation it detects faults and runs auto-repair without wires.',
          passed: hasMonitor,
          cta: hasMonitor
            ? undefined
            : {
                label: getPlaceCtaLabel('monitor', cloudProvider),
                action: 'place',
                kind: 'monitor',
              },
          highlightKinds: hasMonitor ? undefined : ['monitor'],
        },
        {
          id: 'l9-spof',
          title: 'Add backups for single points of failure',
          instruction:
            'Add a backup for each component that has no spare. Connect both copies so requests can still get through if one fails.',
          passed: step2Passed,
          progressText: step2Passed
            ? undefined
            : spofCount > 0
              ? `${spofCount} single point${spofCount === 1 ? '' : 's'} of failure left`
              : 'Need backup LB & App Servers',
          cta: step2Passed ? undefined : { label: 'Show Blueprint', action: 'ghost' },
        },
        {
          id: 'l9-chaos',
          title: 'Survive 1 live Stress Test',
          instruction:
            'Run a live Stress Test (or wait for one to trigger) and keep request success above 98.5% during the outage.',
          passed: step3Passed,
          progressText: step3Passed
            ? undefined
            : state.activeChaos.length > 0
              ? 'Drill running…'
              : '0/1 survived',
          cta: step3Passed ? undefined : { label: 'Run Stress Test', action: 'chaos' },
        },
      ];
    }

    case 'sandbox': {
      const hasWorkingTopology =
        nodes.length >= 3 && edges.length >= 2 && state.telemetry.totalCompleted > 0;
      const experimentComplete = state.missionComplete || objSummary.allPassed;

      return [
        {
          id: 'sb-build',
          title: 'Place & wire any architecture',
          instruction:
            'Place any of the 16 components on the grid, then select Wire below to connect them left to right for your custom traffic profile.',
          passed: hasWorkingTopology,
          cta: hasWorkingTopology
            ? undefined
            : { label: 'Select Wire', action: 'wire' },
          highlightWire: hasWorkingTopology ? undefined : true,
        },
        {
          id: 'sb-experiment',
          title: 'Test cloud stacks, traffic & stress tests',
          instruction:
            'Compare Standard, AWS, GCP, Azure, and Vercel + Supabase, adjust traffic sliders, or trigger Stress Tests to target Grade A or S.',
          passed: experimentComplete,
          progressText: experimentComplete
            ? undefined
            : `Grade ${state.telemetry.overallGrade}`,
          cta: experimentComplete
            ? undefined
            : { label: 'Run Stress Test', action: 'chaos' },
        },
      ];
    }

    default:
      return buildBossGuidedSteps(mission, state, cloudProvider);
  }
}
