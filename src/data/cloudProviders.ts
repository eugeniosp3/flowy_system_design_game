import type {
  CloudProviderId,
  CloudProviderProfile,
  NodeKind,
} from '../types/game';
import { NODE_CATALOG } from './nodeCatalog';

export interface NodeDisplayMeta {
  serviceName: string;
  shortLabel: string;
  tagline: string;
  staffNote: string;
  effectiveCost: number;
  effectiveLatency: number;
}

export const CLOUD_PROVIDERS: Record<CloudProviderId, CloudProviderProfile> = {
  generic: {
    id: 'generic',
    name: 'Standard (Universal)',
    shortName: 'Standard',
    badgeColor: '#F4F6F9',
    accentHex: '#F4F6F9',
    philosophy:
      'Clean, cloud-neutral components so you can learn core system-design ideas that work on any cloud platform.',
    strengths: [
      'Plain everyday names with zero vendor lock-in or brand jargon',
      'Even 1.0x baseline cost and speed across every component for fair learning',
      'Matches the universal components used in real engineering interviews',
    ],
    caveat:
      'Hides real cloud quirks like data-transfer fees, account limits, and provider-specific extras.',
    services: {
      internet: {
        serviceName: 'Public Internet',
        shortLabel: 'INET',
        tagline: 'Everyday users & apps worldwide',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Split regular requests, static files, live chat, and giant uploads into their own lanes early so heavy work never blocks normal users.',
      },
      celebrity_source: {
        serviceName: 'Viral Celebrity Traffic',
        shortLabel: 'VIP',
        tagline: 'Sudden crowd rush on one hot item',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'When millions of fans open one famous post at once, protect your database with an Edge CDN, a Memory Cache, and smart Feed Workers.',
      },
      dns: {
        serviceName: 'Global DNS Server',
        shortLabel: 'DNS',
        tagline: 'Sends users to the closest region',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Keep DNS cache timers short (30–60s) with health checks so traffic shifts automatically if an entire data center goes down.',
      },
      cdn: {
        serviceName: 'Edge CDN',
        shortLabel: 'CDN',
        tagline: 'Delivers images & video near users',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Give static files versioned names (like app-v2.js) so edge servers can safely cache them for months and absorb 95%+ of file requests.',
      },
      gateway: {
        serviceName: 'API Gateway & Firewall',
        shortLabel: 'GW',
        tagline: 'Checks logins, limits & blocks attacks',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Set per-user speed limits (rate limits) at the front door so spammy bots get dropped before they waste your app server CPU.',
      },
      load_balancer: {
        serviceName: 'Load Balancer',
        shortLabel: 'LB',
        tagline: 'Splits traffic across servers',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Send each new request to the least-busy server rather than simple turn-taking when some requests take much longer than others.',
      },
      app_server: {
        serviceName: 'App Server',
        shortLabel: 'APP',
        tagline: 'Runs your app & API code',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Keep login sessions in a shared cache instead of on one server so any machine can crash or restart without logging anyone out.',
      },
      ws_gateway: {
        serviceName: 'Live WebSocket Server',
        shortLabel: 'WS',
        tagline: 'Keeps live two-way chats open',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Let WebSocket servers focus only on holding open connections, and pass chat messages between them through a Message Queue.',
      },
      chunker: {
        serviceName: 'File Splitter (Chunker)',
        shortLabel: 'CHNK',
        tagline: 'Slices giant uploads into parts',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Never send multi-GB video uploads through regular App Servers—cut them into 5–64MB resumable parts with checksums so drops resume cleanly.',
      },
      transcoder: {
        serviceName: 'Video Encoder',
        shortLabel: 'XCOD',
        tagline: 'Converts videos for every screen',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Split videos along clean frame boundaries (GOP) so 20 background workers can encode one upload at the exact same time.',
      },
      fanout_worker: {
        serviceName: 'Feed Worker (Fan-Out)',
        shortLabel: 'FAN',
        tagline: 'Builds social feeds behind the scenes',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Pre-build feeds for regular users (<10k followers), but blend mega-celebrity posts when people open the app so one post never triggers millions of writes.',
      },
      queue: {
        serviceName: 'Message Queue',
        shortLabel: 'MQ',
        tagline: 'Waiting line that absorbs spikes',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Make sure background workers handle duplicate jobs safely (idempotency)—queues sometimes deliver a message twice during retries.',
      },
      cache: {
        serviceName: 'Memory Cache',
        shortLabel: 'CACHE',
        tagline: 'Fast RAM shield for repeat reads',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Stagger cache expiration timers slightly (jitter) so thousands of cached items never expire at the exact same second and flood your database.',
      },
      sql_db: {
        serviceName: 'Main SQL Database',
        shortLabel: 'SQL',
        tagline: 'Strict, accurate core record book',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Protect your main database with connection pooling, duplicate-payment guards, and short transactions for money movement.',
      },
      read_replica: {
        serviceName: 'Read Replica',
        shortLabel: 'REPL',
        tagline: 'Read-only copy for heavy lookups',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Right after a user saves an edit, read their own fresh data from the Main Database so sync delay never makes their change look missing.',
      },
      shard_router: {
        serviceName: 'Shard Router (Vitess / Citus)',
        shortLabel: 'S-RT',
        tagline: 'Routes each query by partition key',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Sits in front of your shards so apps talk to one logical database endpoint while the router hashes user_id and handles resharding cleanly.',
      },
      sharded_db: {
        serviceName: 'Sharded Database',
        shortLabel: 'SHRD',
        tagline: 'Splits heavy writes across machines',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Pick a shard key that spreads traffic evenly (like User ID); queries that have to check every shard at once get slow quickly.',
      },
      object_storage: {
        serviceName: 'Object Storage',
        shortLabel: 'BLOB',
        tagline: 'Cheap, ultra-safe vault for big files',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Store photos and videos in Object Storage and save only the file link and details inside your SQL or Sharded database.',
      },
      monitor: {
        serviceName: 'Health Monitor & Auto-Repair',
        shortLabel: 'OBS',
        tagline: 'Watches health & auto-fixes crashes',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Alert on what users actually feel—slow response times and error rates—rather than noisy CPU spikes, and automate self-healing.',
      },
    },
  },

  aws: {
    id: 'aws',
    name: 'AWS',
    shortName: 'AWS',
    badgeColor: '#FFD000',
    accentHex: '#FFD000',
    philosophy:
      'The largest toolbox of cloud components—famous for rock-solid S3 storage, smart Aurora databases, and lower-cost Valkey caching.',
    strengths: [
      'Huge catalog from ultra-durable Amazon S3 storage to managed broadcast video encoding',
      'ElastiCache for Valkey cuts caching bills by ~20–33% compared to older Redis plans',
      'Aurora Read Replicas share one storage layer for super-low sync delay and fast failover',
    ],
    caveat:
      'Sending data between availability zones or out through NAT Gateways can quietly bloat your bill if traffic is not kept local.',
    services: {
      internet: {
        serviceName: 'AWS Global Edge Entry',
        shortLabel: 'INET',
        tagline: '600+ AWS global entry points',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Connect users to CloudFront or Global Accelerator early so traffic rides Amazon’s fast private fiber instead of the bumpy public internet.',
      },
      celebrity_source: {
        serviceName: 'Viral Surge (AWS Edge)',
        shortLabel: 'VIP',
        tagline: 'Sudden celebrity traffic wave',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Turn on CloudFront Origin Shield so thousands of regional cache misses combine into a single calm fetch from your backend.',
      },
      dns: {
        serviceName: 'Amazon Route 53',
        shortLabel: 'R53',
        tagline: 'Fast worldwide DNS with 100% SLA',
        costMultiplier: 1.0,
        latencyBonusMs: -1,
        staffNote:
          'Use Route 53 Alias records for free root-domain routing to CloudFront or Load Balancers, plus automatic health-checked failover.',
      },
      cdn: {
        serviceName: 'Amazon CloudFront',
        shortLabel: 'CF',
        tagline: 'Global edge CDN + Origin Shield',
        costMultiplier: 0.95,
        latencyBonusMs: -2,
        staffNote:
          'Pair CloudFront with Amazon S3 using private Origin Access Control—bonus: data sent from S3 to CloudFront is completely free.',
      },
      gateway: {
        serviceName: 'API Gateway + AWS WAF',
        shortLabel: 'APIGW',
        tagline: 'Managed API front door & bot shield',
        costMultiplier: 1.1,
        latencyBonusMs: 1,
        staffNote:
          'Choose HTTP API (about 70% cheaper than REST API), and never push big uploads through its 10MB cap—hand users direct S3 upload links instead.',
      },
      load_balancer: {
        serviceName: 'ELB (ALB / NLB)',
        shortLabel: 'ELB',
        tagline: 'Smart web routing & fast TCP balancer',
        costMultiplier: 1.0,
        latencyBonusMs: -1,
        staffNote:
          'Keep traffic inside the same zone to save transfer fees, and use least-busy routing on ALB so slow requests never clog one server.',
      },
      app_server: {
        serviceName: 'ECS Fargate / Lambda',
        shortLabel: 'ECS',
        tagline: 'Managed containers & serverless code',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Run steady everyday traffic on Graviton ECS containers (~20% cheaper) and let Lambda handle sudden, unpredictable spikes.',
      },
      ws_gateway: {
        serviceName: 'AWS AppSync Events',
        shortLabel: 'SYNC',
        tagline: 'Managed live WebSocket channels',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Scales to millions of live WebSocket subscribers automatically without you managing servers or tracking open sockets by hand.',
      },
      chunker: {
        serviceName: 'Step Functions Multipart',
        shortLabel: 'SFN',
        tagline: 'Coordinates multi-part S3 uploads',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Let users upload 16MB file chunks straight into Amazon S3, then use Step Functions to verify and assemble the pieces automatically.',
      },
      transcoder: {
        serviceName: 'Elemental MediaConvert',
        shortLabel: 'MEDIA',
        tagline: 'Pro-grade parallel video encoder',
        costMultiplier: 1.05,
        latencyBonusMs: -4,
        staffNote:
          'Turn on Accelerated Transcoding for long 4K uploads so AWS splits the video across many workers and finishes far faster.',
      },
      fanout_worker: {
        serviceName: 'ECS Fan-out Workers',
        shortLabel: 'WORK',
        tagline: 'Auto-scaling background feed workers',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Scale worker count based on how long messages wait in SQS rather than CPU usage so viral feed backlogs clear out fast.',
      },
      queue: {
        serviceName: 'Amazon SQS / Kinesis',
        shortLabel: 'SQS',
        tagline: 'Job queues & ordered event streams',
        costMultiplier: 0.9,
        latencyBonusMs: 0,
        staffNote:
          'Pick SQS Standard for near-unlimited parallel job workers, or Kinesis when strict order and replaying past events matter.',
      },
      cache: {
        serviceName: 'ElastiCache for Valkey',
        shortLabel: 'VALK',
        tagline: 'Fast, lower-cost Valkey memory cache',
        costMultiplier: 0.85,
        latencyBonusMs: -1,
        staffNote:
          'AWS’s modern open-source successor to Redis—Valkey runs faster on multi-core CPUs and trims serverless caching costs by up to 33%.',
      },
      sql_db: {
        serviceName: 'Amazon Aurora PostgreSQL',
        shortLabel: 'AUR',
        tagline: 'Cloud-native resilient PostgreSQL',
        costMultiplier: 1.1,
        latencyBonusMs: -2,
        staffNote:
          'Copies every write across 3 data centers automatically; add RDS Proxy in front so serverless bursts never run out of database connections.',
      },
      read_replica: {
        serviceName: 'Aurora Read Replicas',
        shortLabel: 'A-RR',
        tagline: 'Shared-storage low-lag read copies',
        costMultiplier: 1.0,
        latencyBonusMs: -3,
        staffNote:
          'Replicas read from the same underlying Aurora storage volume, keeping sync delay under 20ms and promoting a backup in seconds if needed.',
      },
      shard_router: {
        serviceName: 'Vitess VTGate / RDS Proxy',
        shortLabel: 'VTGT',
        tagline: 'Stateless shard proxy & pooler',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Pools connections and routes SQL queries to the right Aurora/RDS shard via VSchema rules—so app code does not hardcode shard topology.',
      },
      sharded_db: {
        serviceName: 'Amazon DynamoDB',
        shortLabel: 'DDB',
        tagline: 'Ultra-fast serverless NoSQL store',
        costMultiplier: 0.95,
        latencyBonusMs: -3,
        staffNote:
          'Scales smoothly to huge traffic, but one single over-popular partition still has a speed limit—spread hot keys out with random suffixes.',
      },
      object_storage: {
        serviceName: 'Amazon S3',
        shortLabel: 'S3',
        tagline: 'Ultra-safe cloud vault for any file',
        costMultiplier: 0.9,
        latencyBonusMs: -1,
        staffNote:
          'New files show up immediately after upload (strong consistency); only pay extra for S3 Express One Zone when sub-10ms file speed is vital.',
      },
      monitor: {
        serviceName: 'CloudWatch + FIS / ARC',
        shortLabel: 'CW',
        tagline: 'Monitoring, chaos tests & auto-shift',
        costMultiplier: 1.05,
        latencyBonusMs: 0,
        staffNote:
          'Pair Route 53 Zonal Autoshift with Chaos Game Days (FIS) so AWS automatically steers users away from a struggling data center.',
      },
    },
  },

  gcp: {
    id: 'gcp',
    name: 'GCP',
    shortName: 'GCP',
    badgeColor: '#00E5FF',
    accentHex: '#00E5FF',
    philosophy:
      'Built on Google’s private global fiber network—with one-address worldwide load balancing and the same media engines powering YouTube.',
    strengths: [
      'Global Cloud Load Balancing gives you one worldwide IP that automatically shifts overflow across continents',
      'Media CDN runs on YouTube’s own edge servers for super-smooth video streaming',
      'AlloyDB and Cloud Spanner lead the pack for high-speed SQL and global databases',
    ],
    caveat:
      'Powerhouse databases like Spanner and AlloyDB have higher starting costs—overkill for small starter apps.',
    services: {
      internet: {
        serviceName: 'Google Global Fiber Entry',
        shortLabel: 'INET',
        tagline: 'Fast entry onto Google private fiber',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'GCP Premium Tier pulls user traffic onto Google’s own private fiber right near the user, cutting random internet slowdowns.',
      },
      celebrity_source: {
        serviceName: 'Viral Surge (Google Edge)',
        shortLabel: 'VIP',
        tagline: 'Global viral traffic surge',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Combine Global Load Balancing with Media CDN request merging so viral video and feed spikes stop right at Google’s edge.',
      },
      dns: {
        serviceName: 'Cloud DNS + Anycast',
        shortLabel: 'CDNS',
        tagline: 'Global 100% SLA DNS routing',
        costMultiplier: 0.95,
        latencyBonusMs: -2,
        staffNote:
          'Because Google’s Global Load Balancer uses one single worldwide IP, you rarely need complicated DNS failover tricks during outages.',
      },
      cdn: {
        serviceName: 'Cloud CDN / Media CDN',
        shortLabel: 'MCDN',
        tagline: 'YouTube-powered global media edge',
        costMultiplier: 0.95,
        latencyBonusMs: -3,
        staffNote:
          'Media CDN shares the exact edge locations built for YouTube—making it a dream fit for heavy streaming video chunks.',
      },
      gateway: {
        serviceName: 'Cloud Armor + Apigee',
        shortLabel: 'ARMR',
        tagline: 'Global DDoS shield & API gateway',
        costMultiplier: 1.1,
        latencyBonusMs: -1,
        staffNote:
          'Cloud Armor spots abnormal attack floods at Google’s outer edge automatically and blocks them before traffic ever enters your network.',
      },
      load_balancer: {
        serviceName: 'Global Cloud Load Balancing',
        shortLabel: 'GCLB',
        tagline: 'One-IP worldwide smart load balancer',
        costMultiplier: 1.05,
        latencyBonusMs: -2,
        staffNote:
          'Needs zero warm-up—handles sudden million-request surges instantly and spills overflow smoothly to another continent if a region slows down.',
      },
      app_server: {
        serviceName: 'Cloud Run / GKE',
        shortLabel: 'CRUN',
        tagline: 'Auto-scaling containers & Kubernetes',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'One Cloud Run container can handle up to 1,000 requests at once and scale down to zero; keep 2 always-warm copies on speed-sensitive routes.',
      },
      ws_gateway: {
        serviceName: 'Cloud Run WebSockets',
        shortLabel: 'CRWS',
        tagline: 'Managed containers for live sockets',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Cloud Run closes WebSocket connections after 60 minutes, so build gentle randomized auto-reconnects into your chat client.',
      },
      chunker: {
        serviceName: 'Cloud Run Jobs Chunker',
        shortLabel: 'CRJ',
        tagline: 'Resumable Cloud Storage file splitter',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Stream big uploads straight into resumable Google Cloud Storage sessions, then kick off background Cloud Run Jobs to check each piece.',
      },
      transcoder: {
        serviceName: 'Transcoder API',
        shortLabel: 'XCOD',
        tagline: 'Serverless parallel video encoding',
        costMultiplier: 1.0,
        latencyBonusMs: -4,
        staffNote:
          'Reads raw videos from Cloud Storage, outputs streaming-ready playlists, and sends a Pub/Sub alert when done—no GPU servers to babysit.',
      },
      fanout_worker: {
        serviceName: 'Pub/Sub + Cloud Run Workers',
        shortLabel: 'FAN',
        tagline: 'Auto-scaling push feed workers',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Pub/Sub pushes waiting events straight to Cloud Run, automatically scaling workers up as backlog grows and isolating broken messages.',
      },
      queue: {
        serviceName: 'Cloud Pub/Sub',
        shortLabel: 'PUBS',
        tagline: 'Global zero-setup event queue',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'No manual shard sizing required—scales automatically worldwide, with optional strict duplicate protection where you need it most.',
      },
      cache: {
        serviceName: 'Memorystore for Valkey',
        shortLabel: 'MVAL',
        tagline: 'Managed scalable Valkey cache',
        costMultiplier: 0.9,
        latencyBonusMs: -1,
        staffNote:
          'Scales smoothly across zones without downtime while connecting privately inside your cloud network for fast, predictable lookups.',
      },
      sql_db: {
        serviceName: 'AlloyDB / Cloud SQL',
        shortLabel: 'ALOY',
        tagline: 'Supercharged Google-built Postgres',
        costMultiplier: 1.15,
        latencyBonusMs: -4,
        staffNote:
          'AlloyDB separates compute from smart log storage to run everyday Postgres transactions up to 4x faster than standard setups.',
      },
      read_replica: {
        serviceName: 'AlloyDB Read Pool',
        shortLabel: 'A-RP',
        tagline: 'Shared-storage elastic read pool',
        costMultiplier: 1.05,
        latencyBonusMs: -3,
        staffNote:
          'Add up to 20 read nodes behind one single address without copying all your storage bytes—great for sudden read surges.',
      },
      shard_router: {
        serviceName: 'Spanner / Vitess Shard Router',
        shortLabel: 'S-RT',
        tagline: 'Partition-aware query coordinator',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Resolves which shard split owns each key range or hash bucket and routes transactions directly without broadcasting to every node.',
      },
      sharded_db: {
        serviceName: 'Cloud Bigtable / Spanner',
        shortLabel: 'SPAN',
        tagline: 'Global SQL or massive wide-column DB',
        costMultiplier: 1.2,
        latencyBonusMs: -3,
        staffNote:
          'Choose Spanner when you need strict global SQL accuracy across continents; pick Bigtable for ultra-cheap, giant feed and sensor writes.',
      },
      object_storage: {
        serviceName: 'Cloud Storage (GCS)',
        shortLabel: 'GCS',
        tagline: 'Multi-region strongly consistent vault',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Dual-region buckets with Turbo Replication back up newly uploaded files across regions within 15 minutes automatically.',
      },
      monitor: {
        serviceName: 'Cloud Observability + Envoy Mesh',
        shortLabel: 'COBS',
        tagline: 'Live traces & automatic bad-node cutoff',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Google’s Envoy Service Mesh spots struggling servers automatically and stops sending them traffic until they recover.',
      },
    },
  },

  azure: {
    id: 'azure',
    name: 'Azure',
    shortName: 'AZURE',
    badgeColor: '#3B82F6',
    accentHex: '#3B82F6',
    philosophy:
      'Enterprise-ready cloud pairing an all-in-one global Front Door, queue-driven container scaling, and Cosmos DB’s tunable accuracy.',
    strengths: [
      'Cosmos DB lets you choose from 5 accuracy-vs-speed levels and write in multiple regions at once',
      'Azure Container Apps scales automatically from queue depth with built-in retry safety',
      'Azure Front Door merges CDN caching, global load balancing, and firewall protection in one tool',
    ],
    caveat:
      'Azure retired its old Media Services in June 2024—modern teams encode videos with containerized FFmpeg pools (Azure Batch) or partners.',
    services: {
      internet: {
        serviceName: 'Azure Global Edge Entry',
        shortLabel: 'INET',
        tagline: 'Microsoft global edge network',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Send web traffic through Azure Front Door so users hop onto Microsoft’s private global fiber right near their location.',
      },
      celebrity_source: {
        serviceName: 'Viral Surge (Azure Edge)',
        shortLabel: 'VIP',
        tagline: 'Massive sudden viral spike',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Pair Front Door caching with Cosmos DB’s built-in cache so viral celebrity reads do not burn through your database quota.',
      },
      dns: {
        serviceName: 'Azure DNS + Traffic Manager',
        shortLabel: 'ADNS',
        tagline: 'Global DNS & health-checked routing',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Use Traffic Manager for non-web regional failover and Azure Front Door for instant global web routing.',
      },
      cdn: {
        serviceName: 'Azure Front Door',
        shortLabel: 'AFD',
        tagline: 'All-in-one global CDN, router & WAF',
        costMultiplier: 1.0,
        latencyBonusMs: -2,
        staffNote:
          'Replaces older Azure CDN with fast global caching rules and private links straight to your backend servers.',
      },
      gateway: {
        serviceName: 'APIM + Azure WAF',
        shortLabel: 'APIM',
        tagline: 'Enterprise API gateway & firewall',
        costMultiplier: 1.15,
        latencyBonusMs: 2,
        staffNote:
          'Use APIM v2 tiers for fast setup, and let Front Door’s firewall stop giant attack floods upstream before they reach your API gateway.',
      },
      load_balancer: {
        serviceName: 'App Gateway / Azure LB',
        shortLabel: 'AGW',
        tagline: 'Regional smart web & fast TCP balancer',
        costMultiplier: 1.05,
        latencyBonusMs: 0,
        staffNote:
          'Pick Zone-Redundant Azure LB for raw fast forwarding, and Application Gateway when you need smart URL routing for containers.',
      },
      app_server: {
        serviceName: 'Azure Container Apps',
        shortLabel: 'ACA',
        tagline: 'Auto-scaling serverless containers',
        costMultiplier: 0.95,
        latencyBonusMs: 0,
        staffNote:
          'Mix scale-to-zero containers for quiet periods with dedicated servers for heavy steady work inside the same environment.',
      },
      ws_gateway: {
        serviceName: 'Azure Web PubSub',
        shortLabel: 'WPUB',
        tagline: 'Managed live WebSocket & chat hub',
        costMultiplier: 1.0,
        latencyBonusMs: -1,
        staffNote:
          'Holds 100,000+ open live connections per unit and forwards incoming messages cleanly to your backend containers.',
      },
      chunker: {
        serviceName: 'ACA Jobs Chunker',
        shortLabel: 'ACAJ',
        tagline: 'Parallel block-upload file splitter',
        costMultiplier: 0.95,
        latencyBonusMs: 1,
        staffNote:
          'Issue temporary upload links (SAS tokens) so users upload file blocks straight into Azure Blob Storage in parallel.',
      },
      transcoder: {
        serviceName: 'Azure Batch (FFmpeg)',
        shortLabel: 'BTCH',
        tagline: 'Low-cost Spot VM video encoder pools',
        costMultiplier: 0.9,
        latencyBonusMs: 4,
        staffNote:
          'Since Azure Media Services retired in 2024, teams run containerized FFmpeg encoders on discounted Azure Batch Spot servers.',
      },
      fanout_worker: {
        serviceName: 'ACA KEDA Workers',
        shortLabel: 'KEDA',
        tagline: 'Workers that scale from queue length',
        costMultiplier: 0.95,
        latencyBonusMs: 0,
        staffNote:
          'Built-in KEDA scalers watch your Service Bus queue depth and spin up extra feed workers automatically—zero custom scaling code needed.',
      },
      queue: {
        serviceName: 'Service Bus / Event Hubs',
        shortLabel: 'ASB',
        tagline: 'Safe job queues & huge event streams',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Use Service Bus for payments and background jobs needing broken-item isolation; pick Event Hubs for giant streams of live events.',
      },
      cache: {
        serviceName: 'Azure Managed Redis',
        shortLabel: 'AMR',
        tagline: 'Enterprise Redis with global sync',
        costMultiplier: 1.05,
        latencyBonusMs: -1,
        staffNote:
          'Azure’s modern Redis upgrade supporting extra search/JSON features and active-active syncing across multiple regions.',
      },
      sql_db: {
        serviceName: 'Azure PG Flexible Server',
        shortLabel: 'AZPG',
        tagline: 'High-availability managed Postgres',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Turn on built-in connection pooling (PgBouncer) and a hot standby copy in another zone so payment data is never lost on a crash.',
      },
      read_replica: {
        serviceName: 'PG Read Replicas',
        shortLabel: 'PGRR',
        tagline: 'Geo-replicated read-only copies',
        costMultiplier: 1.0,
        latencyBonusMs: 1,
        staffNote:
          'Supports up to 5 cross-region read replicas with shared virtual addresses so promoting a backup during an outage stays smooth.',
      },
      shard_router: {
        serviceName: 'Citus Coordinator (Cosmos PG)',
        shortLabel: 'CITS',
        tagline: 'Distributed Postgres query router',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Inspects the distribution column (like tenant_id) and pushes single-shard SQL straight to the owning worker node.',
      },
      sharded_db: {
        serviceName: 'Azure Cosmos DB',
        shortLabel: 'CSMS',
        tagline: 'Global sharded DB with 5 consistency modes',
        costMultiplier: 1.15,
        latencyBonusMs: -2,
        staffNote:
          'Use multi-level partition keys so no single bucket hits Cosmos DB’s 20GB cap, and watch out for rate-limit throttling during sudden spikes.',
      },
      object_storage: {
        serviceName: 'Azure Blob Storage',
        shortLabel: 'BLOB',
        tagline: 'Cross-region ultra-safe file vault',
        costMultiplier: 0.9,
        latencyBonusMs: 0,
        staffNote:
          'Geo-Zone-Redundant storage keeps copies across multiple regions automatically, while shifting older files to cheaper archive tiers.',
      },
      monitor: {
        serviceName: 'Azure Monitor + Dapr Resiliency',
        shortLabel: 'AMON',
        tagline: 'Live health insights & auto-retries',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Dapr resiliency rules automatically add timeouts, retries, and circuit breakers around failing services without changing your app code.',
      },
    },
  },

  'vercel-supabase': {
    id: 'vercel-supabase',
    name: 'Vercel + Supabase',
    shortName: 'V+SB',
    badgeColor: '#00E599',
    accentHex: '#00E599',
    philosophy:
      'Super-fast developer platform pairing instant edge hosting with managed Postgres—amazing for shipping quickly, with clear limits at giant media scale.',
    strengths: [
      'Fastest way to ship with auto-scaling Fluid Compute, connection pooling, and 1-second rollbacks',
      'Postgres-native live channels, queues, and file storage cut down extra services to manage',
      'Smart Edge Network speeds up global page loads and static files right out of the box',
    ],
    caveat:
      'Know when to hand off: heavy 4K video encoding and massive multi-region sharded databases need specialist partners like Mux, Upstash, or raw cloud escape hatches.',
    services: {
      internet: {
        serviceName: 'Vercel Global Edge Entry',
        shortLabel: 'INET',
        tagline: 'Fast edge-first global front door',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Every visitor hits the nearest Vercel edge server first before reaching your backend code or cached pages.',
      },
      celebrity_source: {
        serviceName: 'Viral Surge (Edge Shield)',
        shortLabel: 'VIP',
        tagline: 'Sudden viral crowd rush',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Lean on Vercel’s edge caching (ISR) and Firewall rate limits so sudden viral spikes get answered at the edge without touching Postgres.',
      },
      dns: {
        serviceName: 'Vercel DNS (Anycast)',
        shortLabel: 'VDNS',
        tagline: 'Zero-setup global DNS & HTTPS',
        costMultiplier: 0.85,
        latencyBonusMs: -1,
        staffNote:
          'Automatic security certificates and edge routing mean almost zero manual setup for worldwide web apps.',
      },
      cdn: {
        serviceName: 'Vercel Edge Network + Smart CDN',
        shortLabel: 'VCDN',
        tagline: 'Instant smart-refreshing global CDN',
        costMultiplier: 0.9,
        latencyBonusMs: -3,
        staffNote:
          'Tag-based cache refreshes serve popular pages in milliseconds while quietly updating stale copies in the background.',
      },
      gateway: {
        serviceName: 'Vercel Firewall + PostgREST',
        shortLabel: 'VFW',
        tagline: 'Edge bot shield & row-locked APIs',
        costMultiplier: 0.9,
        latencyBonusMs: -1,
        staffNote:
          'Turn on Attack Challenge Mode to stop bot floods at the edge, and always index columns used inside Supabase access rules (RLS).',
      },
      load_balancer: {
        serviceName: 'Vercel Edge L7 Router',
        shortLabel: 'VEL7',
        tagline: 'Zero-setup global traffic router',
        costMultiplier: 0.85,
        latencyBonusMs: -2,
        staffNote:
          'Automatically routes requests to healthy regions and keeps users on matching app versions during live deploys and rollbacks.',
      },
      app_server: {
        serviceName: 'Vercel Fluid Compute + Edge Fn',
        shortLabel: 'FLUD',
        tagline: 'Smart multi-request serverless compute',
        costMultiplier: 0.9,
        latencyBonusMs: -2,
        staffNote:
          'Fluid Compute shares one warm serverless instance across multiple waiting requests—cutting wake-up lag and saving big on API wait bills.',
      },
      ws_gateway: {
        serviceName: 'Supabase Realtime',
        shortLabel: 'SBRT',
        tagline: 'Managed live chat, presence & updates',
        costMultiplier: 0.95,
        latencyBonusMs: 0,
        staffNote:
          'Use Broadcast channels for fast high-volume chat; listening to raw database row changes checks security rules per viewer and slows at huge scale.',
      },
      chunker: {
        serviceName: 'Direct Upload (TUS) / Trigger.dev',
        shortLabel: 'TUS',
        tagline: 'Resumable direct uploads & tasks',
        costMultiplier: 0.95,
        latencyBonusMs: 1,
        staffNote:
          'Skip Vercel’s 4.5MB upload limit by sending big files directly to Supabase Storage (resumable TUS), then trigger background jobs via Trigger.dev.',
      },
      transcoder: {
        serviceName: 'Mux / Cloudflare Stream [Partner]',
        shortLabel: 'MUX',
        tagline: 'External video partner (PaaS limit)',
        costMultiplier: 1.2,
        latencyBonusMs: -2,
        staffNote:
          'Platform limit: serverless hosting is not built for long video encoding—hand video conversion and streaming off to Mux or Cloudflare Stream.',
      },
      fanout_worker: {
        serviceName: 'Inngest / Trigger.dev Workers',
        shortLabel: 'INNG',
        tagline: 'Step-by-step durable background jobs',
        costMultiplier: 1.0,
        latencyBonusMs: 2,
        staffNote:
          'Adds built-in retries, wait steps, and speed limits on top of serverless functions so viral fan-out bursts do not melt your database.',
      },
      queue: {
        serviceName: 'Supabase Queues (pgmq) / QStash',
        shortLabel: 'PGMQ',
        tagline: 'Postgres job queue & HTTP broker',
        costMultiplier: 0.85,
        latencyBonusMs: 2,
        staffNote:
          'pgmq lets you save data and queue a job inside the exact same Postgres transaction; move to QStash if queue traffic starts taxing your database.',
      },
      cache: {
        serviceName: 'Upstash Redis [Marketplace]',
        shortLabel: 'UPST',
        tagline: 'Serverless HTTP-friendly Redis cache',
        costMultiplier: 1.05,
        latencyBonusMs: 3,
        staffNote:
          'Marketplace add-on: HTTP-based Redis avoids running out of connections in serverless apps, trading just ~2–4ms extra hop time for easy scaling.',
      },
      sql_db: {
        serviceName: 'Supabase Postgres + Supavisor',
        shortLabel: 'SBPG',
        tagline: 'Managed Postgres with connection pooler',
        costMultiplier: 0.9,
        latencyBonusMs: 0,
        staffNote:
          'Always connect serverless functions through Supavisor’s pooled port (6543) so sudden traffic spikes never exhaust your Postgres connection limit.',
      },
      read_replica: {
        serviceName: 'Supabase Geo Read Replicas',
        shortLabel: 'SBRR',
        tagline: 'One-click regional Postgres copies',
        costMultiplier: 1.0,
        latencyBonusMs: -1,
        staffNote:
          'Put read replicas near your users and send heavy feed or report lookups there to keep your main Postgres database fast.',
      },
      shard_router: {
        serviceName: 'Supavisor / Citus Router',
        shortLabel: 'CITS',
        tagline: 'Connection pooler & shard router',
        costMultiplier: 1.0,
        latencyBonusMs: 1,
        staffNote:
          'Pools thousands of serverless connections and directs partitioned queries cleanly across Postgres shard clusters.',
      },
      sharded_db: {
        serviceName: 'Postgres Partitioning [Partner Limit]',
        shortLabel: 'PGSH',
        tagline: 'Table splitting & cloud escape hatch',
        costMultiplier: 1.15,
        latencyBonusMs: 5,
        staffNote:
          'Platform limit: splitting large Postgres tables takes you surprisingly far, but planet-scale write sharding eventually calls for DynamoDB or Spanner.',
      },
      object_storage: {
        serviceName: 'Supabase Storage / Vercel Blob',
        shortLabel: 'VBLB',
        tagline: 'S3-backed file storage + Smart CDN',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Built on S3 with handy image resizing and resumable uploads; keep an eye on bandwidth fees once you stream heavy video.',
      },
      monitor: {
        serviceName: 'Vercel Observability + Rollback',
        shortLabel: 'VOBS',
        tagline: 'Live metrics, logs & 1-second undo',
        costMultiplier: 0.9,
        latencyBonusMs: 0,
        staffNote:
          'Instant Rollback undoes bad deploys in about a second; connect external log drains when you also need deep database tracing.',
      },
    },
  },
};

export const CLOUD_PROVIDER_LIST: CloudProviderProfile[] = [
  CLOUD_PROVIDERS.generic,
  CLOUD_PROVIDERS.aws,
  CLOUD_PROVIDERS.gcp,
  CLOUD_PROVIDERS.azure,
  CLOUD_PROVIDERS['vercel-supabase'],
];

export function getNodeDisplayMeta(
  kind: NodeKind,
  provider: CloudProviderId,
): NodeDisplayMeta {
  const base = NODE_CATALOG[kind];
  const mapping = CLOUD_PROVIDERS[provider].services[kind];
  const effectiveCost =
    base.costPerHour === 0
      ? 0
      : Math.max(
          0.5,
          Math.round(base.costPerHour * mapping.costMultiplier * 10) / 10,
        );
  const effectiveLatency =
    base.baseLatencyMs === 0
      ? 0
      : Math.max(1, Math.round(base.baseLatencyMs + mapping.latencyBonusMs));

  return {
    serviceName: mapping.serviceName,
    shortLabel: mapping.shortLabel,
    tagline: mapping.tagline,
    staffNote: mapping.staffNote,
    effectiveCost,
    effectiveLatency,
  };
}
