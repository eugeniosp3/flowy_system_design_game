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
    name: 'DDIA Core',
    shortName: 'DDIA',
    badgeColor: '#ECE2D0',
    accentHex: '#ECE2D0',
    philosophy:
      'Vendor-neutral distributed systems primitives calibrated directly to Designing Data-Intensive Applications.',
    strengths: [
      'Pure first-principles mental model with zero vendor lock-in',
      'Clean 1.0x cost and baseline latency calibration across all tiers',
      'Directly mirrors Staff+ architecture interview diagrams',
    ],
    caveat:
      'Abstracts away real cloud quirks like NAT egress pricing, IAM cold paths, and managed quota limits.',
    services: {
      internet: {
        serviceName: 'Global Internet',
        shortLabel: 'INET',
        tagline: 'Worldwide client ingress',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Always separate read, write, static, realtime, and heavy-upload ingress paths before they collide.',
      },
      celebrity_source: {
        serviceName: 'Viral Hot-Key Traffic',
        shortLabel: 'VIP',
        tagline: 'Skewed power-law surge',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Power-law skew breaks uniform hashing; mitigate with edge caching, request coalescing, and hybrid fan-out.',
      },
      dns: {
        serviceName: 'Authoritative Anycast DNS',
        shortLabel: 'DNS',
        tagline: 'Geo-steered domain routing',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'DNS TTLs trade cache efficiency against failover speed; pair 30-60s TTLs with Anycast health checks.',
      },
      cdn: {
        serviceName: 'Edge Cache (CDN)',
        shortLabel: 'CDN',
        tagline: 'Distributed PoP asset delivery',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Versioned immutable URLs unlock 1-year Cache-Control headers and >95% origin offload.',
      },
      gateway: {
        serviceName: 'API Gateway & WAF',
        shortLabel: 'GW',
        tagline: 'L7 auth, rate limits & DDoS shield',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Enforce token-bucket rate limiting per tenant and shed abusive traffic before it reaches compute.',
      },
      load_balancer: {
        serviceName: 'L4/L7 Load Balancer',
        shortLabel: 'LB',
        tagline: 'Health-checked traffic fan-in',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Prefer least-outstanding-requests or power-of-two-choices over round-robin when request costs vary.',
      },
      app_server: {
        serviceName: 'Stateless App Server',
        shortLabel: 'APP',
        tagline: 'Horizontally scalable API tier',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Keep sessions externalized in cache or signed tokens so any instance can die with zero user impact.',
      },
      ws_gateway: {
        serviceName: 'WebSocket Gateway',
        shortLabel: 'WS',
        tagline: 'Persistent bi-directional sockets',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Decouple stateful socket termination from stateless business logic using a pub/sub backplane.',
      },
      chunker: {
        serviceName: 'Multipart Chunker',
        shortLabel: 'CHNK',
        tagline: 'Resumable payload splitting',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Bypass app servers for multi-GB uploads: slice into 5-64MB chunks with per-part checksums and retries.',
      },
      transcoder: {
        serviceName: 'Media Transcoder',
        shortLabel: 'XCOD',
        tagline: 'Parallel adaptive-bitrate encoder',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Split GOP-aligned video segments into a DAG so 20 workers encode one upload concurrently.',
      },
      fanout_worker: {
        serviceName: 'Fan-Out Worker Pool',
        shortLabel: 'FAN',
        tagline: 'Hybrid push/pull feed materializer',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Push writes for normal users (<10k followers) and merge celebrity posts on read to avoid write storms.',
      },
      queue: {
        serviceName: 'Distributed Message Queue',
        shortLabel: 'MQ',
        tagline: 'Log-backed async shock absorber',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Design consumers to be strictly idempotent—at-least-once delivery guarantees duplicates during retries.',
      },
      cache: {
        serviceName: 'In-Memory Key-Value Cache',
        shortLabel: 'CACHE',
        tagline: 'Sub-ms read & hot-key shield',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Add TTL jitter and singleflight request coalescing to prevent synchronized cache stampedes.',
      },
      sql_db: {
        serviceName: 'Primary Relational DB (ACID)',
        shortLabel: 'SQL',
        tagline: 'Single-leader transactional store',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Protect the primary with connection pooling, idempotency keys, and narrow transactions for money movement.',
      },
      read_replica: {
        serviceName: 'Async Read Replica',
        shortLabel: 'REPL',
        tagline: 'WAL-streamed read scale-out',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Pin a user’s own post-write reads to the primary (or track LSN watermarks) to avoid stale-read glitches.',
      },
      sharded_db: {
        serviceName: 'Horizontally Sharded DB',
        shortLabel: 'SHRD',
        tagline: 'Consistent-hashed write scale',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Choose high-cardinality partition keys; cross-shard transactions destroy tail latency and availability.',
      },
      object_storage: {
        serviceName: 'Durable Object Storage',
        shortLabel: 'BLOB',
        tagline: 'Erasure-coded immutable blobs',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Store binaries in object storage and keep only metadata URLs and content hashes inside databases.',
      },
      monitor: {
        serviceName: 'Observability & Auto-Repair',
        shortLabel: 'OBS',
        tagline: 'Metrics, tracing & self-healing',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Alert on SLO burn rates (p99 & error budget), not CPU spikes, and automate circuit-breaking recovery.',
      },
    },
  },

  aws: {
    id: 'aws',
    name: 'AWS',
    shortName: 'AWS',
    badgeColor: '#F1AA1C',
    accentHex: '#F1AA1C',
    philosophy:
      'Deepest building-block catalog with battle-tested primitives, decoupled Aurora storage, and Valkey cost leadership.',
    strengths: [
      'Unmatched service breadth from S3 11-nines durability to Elemental MediaConvert',
      'ElastiCache for Valkey delivers ~20-33% cost reduction over legacy Redis OSS',
      'Aurora shared-storage replicas achieve sub-20ms lag and instant crash recovery',
    ],
    caveat:
      'Cross-AZ transfer and NAT Gateway egress can silently dominate bills if routing is not AZ-aware.',
    services: {
      internet: {
        serviceName: 'AWS Global Edge Ingress',
        shortLabel: 'INET',
        tagline: '600+ PoP AWS backbone ingress',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Terminate TLS at CloudFront or Global Accelerator so traffic rides AWS private fiber instead of public BGP.',
      },
      celebrity_source: {
        serviceName: 'Viral Surge (AWS Edge)',
        shortLabel: 'VIP',
        tagline: 'High-skew celebrity burst',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Enable CloudFront Origin Shield to collapse regional cache misses into a single origin fetch.',
      },
      dns: {
        serviceName: 'Amazon Route 53',
        shortLabel: 'R53',
        tagline: '100% SLA latency-based Anycast DNS',
        costMultiplier: 1.0,
        latencyBonusMs: -1,
        staffNote:
          'Use Route 53 Alias records for zero-cost apex routing to CloudFront/ALB and ARC health checks for zonal shift.',
      },
      cdn: {
        serviceName: 'Amazon CloudFront',
        shortLabel: 'CF',
        tagline: 'Global CDN + Origin Shield',
        costMultiplier: 0.95,
        latencyBonusMs: -2,
        staffNote:
          'Pair CloudFront with S3 Origin Access Control (OAC); egress from S3 to CloudFront is free.',
      },
      gateway: {
        serviceName: 'API Gateway + AWS WAF',
        shortLabel: 'APIGW',
        tagline: 'Managed L7 API edge & Bot Control',
        costMultiplier: 1.1,
        latencyBonusMs: 1,
        staffNote:
          'HTTP API is ~70% cheaper than REST API; never proxy large uploads past APIGW’s 10MB cap—issue S3 presigned URLs.',
      },
      load_balancer: {
        serviceName: 'ELB (ALB / NLB)',
        shortLabel: 'ELB',
        tagline: 'L7 path routing & ultra-low-latency L4',
        costMultiplier: 1.0,
        latencyBonusMs: -1,
        staffNote:
          'Enable AZ-local routing and least-outstanding-requests on ALB; pre-warm or watch LCU burst curves during flash sales.',
      },
      app_server: {
        serviceName: 'ECS Fargate / Lambda',
        shortLabel: 'ECS',
        tagline: 'Serverless containers & event compute',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Run steady baseline load on Graviton ECS Fargate (~20% cheaper) and burst spiky APIs onto Lambda SnapStart.',
      },
      ws_gateway: {
        serviceName: 'AWS AppSync Events',
        shortLabel: 'SYNC',
        tagline: 'Serverless pub/sub WebSocket channels',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'AppSync Events scales to millions of fan-out WebSocket subscribers without managing EC2 socket fleets or APIGW connection tables.',
      },
      chunker: {
        serviceName: 'Step Functions Multipart',
        shortLabel: 'SFN',
        tagline: 'Presigned S3 multipart orchestrator',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Clients upload 16MB parts directly to S3 Transfer Acceleration; Step Functions Distributed Map coordinates verification.',
      },
      transcoder: {
        serviceName: 'Elemental MediaConvert',
        shortLabel: 'MEDIA',
        tagline: 'Broadcast-grade parallel HLS/DASH',
        costMultiplier: 1.05,
        latencyBonusMs: -4,
        staffNote:
          'Use Accelerated Transcoding queues for long-form 4K uploads and EventBridge hooks to notify CDN invalidation.',
      },
      fanout_worker: {
        serviceName: 'ECS Fan-out Workers',
        shortLabel: 'WORK',
        tagline: 'Autoscaled SQS/Kinesis feed workers',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Scale ECS tasks on SQS ApproximateAgeOfOldestMessage rather than CPU to absorb celebrity fan-out backlogs.',
      },
      queue: {
        serviceName: 'Amazon SQS / Kinesis',
        shortLabel: 'SQS',
        tagline: 'Managed queues & ordered shards',
        costMultiplier: 0.9,
        latencyBonusMs: 0,
        staffNote:
          'Use SQS Standard for near-infinite parallel workers (with idempotency), or Kinesis Data Streams when replay and ordering matter.',
      },
      cache: {
        serviceName: 'ElastiCache for Valkey',
        shortLabel: 'VALK',
        tagline: 'Open-source Valkey serverless cache',
        costMultiplier: 0.85,
        latencyBonusMs: -1,
        staffNote:
          '2025-2026 AWS default over Redis OSS: Valkey 8 delivers multi-threaded I/O and up to 33% lower serverless ECPU cost.',
      },
      sql_db: {
        serviceName: 'Amazon Aurora PostgreSQL',
        shortLabel: 'AUR',
        tagline: '6-way quorum cloud-native Postgres',
        costMultiplier: 1.1,
        latencyBonusMs: -2,
        staffNote:
          'Storage is decoupled across 3 AZs (4/6 write quorum); pair with RDS Proxy so Lambda/ECS bursts never exhaust connections.',
      },
      read_replica: {
        serviceName: 'Aurora Read Replicas',
        shortLabel: 'A-RR',
        tagline: 'Shared-storage sub-20ms replicas',
        costMultiplier: 1.0,
        latencyBonusMs: -3,
        staffNote:
          'Because replicas share the underlying Aurora storage volume, you avoid WAL shipping bloat and get rapid failover promotion.',
      },
      sharded_db: {
        serviceName: 'Amazon DynamoDB',
        shortLabel: 'DDB',
        tagline: 'Single-digit-ms serverless NoSQL',
        costMultiplier: 0.95,
        latencyBonusMs: -3,
        staffNote:
          'Single-table design shines at scale, but a single hot partition still caps at 1,000 WCU / 3,000 RCU—add write sharding suffixes.',
      },
      object_storage: {
        serviceName: 'Amazon S3',
        shortLabel: 'S3',
        tagline: '11-nines durable blob backbone',
        costMultiplier: 0.9,
        latencyBonusMs: -1,
        staffNote:
          'Strong read-after-write consistency since 2020; reach for S3 Express One Zone only when sub-10ms hot-blob latency pays off.',
      },
      monitor: {
        serviceName: 'CloudWatch + FIS / ARC',
        shortLabel: 'CW',
        tagline: 'Telemetry, Chaos FIS & Zonal Autoshift',
        costMultiplier: 1.05,
        latencyBonusMs: 0,
        staffNote:
          'Combine Route 53 ARC Zonal Autoshift with AWS Fault Injection Service game days to automate gray-failure evacuation.',
      },
    },
  },

  gcp: {
    id: 'gcp',
    name: 'GCP',
    shortName: 'GCP',
    badgeColor: '#1FBAC4',
    accentHex: '#1FBAC4',
    philosophy:
      'Planet-scale private fiber networking, global Anycast load balancing, and data/media engines forged at Google & YouTube.',
    strengths: [
      'Global Cloud LB gives a single Anycast IP with automatic cross-region overflow',
      'Media CDN runs on YouTube’s edge infrastructure for unmatched video delivery',
      'AlloyDB and Cloud Spanner lead the industry in distributed SQL & read-pool scale',
    ],
    caveat:
      'Spanner and AlloyDB carry higher baseline minimums—overkill for tiny apps until scale justifies them.',
    services: {
      internet: {
        serviceName: 'Google Global Fiber Ingress',
        shortLabel: 'INET',
        tagline: 'Premium-tier cold-potato routing',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'GCP Premium Tier pulls user packets onto Google’s private backbone at the nearest edge PoP, slashing jitter.',
      },
      celebrity_source: {
        serviceName: 'Viral Surge (Google Edge)',
        shortLabel: 'VIP',
        tagline: 'Global hot-key traffic wave',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Use Global LB + Media CDN request coalescing so viral video/feed spikes never reach regional backends.',
      },
      dns: {
        serviceName: 'Cloud DNS + Anycast',
        shortLabel: 'CDNS',
        tagline: '100% SLA global Anycast DNS',
        costMultiplier: 0.95,
        latencyBonusMs: -2,
        staffNote:
          'Paired with Global Cloud LB’s single Anycast IP, DNS rarely needs TTL-bound failover tricks during region brownouts.',
      },
      cdn: {
        serviceName: 'Cloud CDN / Media CDN',
        shortLabel: 'MCDN',
        tagline: 'YouTube-grade global media edge',
        costMultiplier: 0.95,
        latencyBonusMs: -3,
        staffNote:
          'Media CDN leverages the exact ISP-peered edge footprint built for YouTube—ideal for HLS/DASH chunk workloads.',
      },
      gateway: {
        serviceName: 'Cloud Armor + Apigee',
        shortLabel: 'ARMR',
        tagline: 'Edge DDoS defense & API management',
        costMultiplier: 1.1,
        latencyBonusMs: -1,
        staffNote:
          'Cloud Armor Adaptive Protection ML models detect L7 volumetric floods at the Anycast edge before traffic enters VPC.',
      },
      load_balancer: {
        serviceName: 'Global Cloud Load Balancing',
        shortLabel: 'GCLB',
        tagline: 'Single-IP planetary L7 Anycast LB',
        costMultiplier: 1.05,
        latencyBonusMs: -2,
        staffNote:
          'No pre-warming required—handles 1M+ RPS instant spikes and spills traffic across continents when a region degrades.',
      },
      app_server: {
        serviceName: 'Cloud Run / GKE',
        shortLabel: 'CRUN',
        tagline: 'Concurrency-first serverless & K8s',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Cloud Run serves up to 1,000 concurrent requests per container with fast scale-to-zero; pin min-instances=2 on p99-sensitive paths.',
      },
      ws_gateway: {
        serviceName: 'Cloud Run WebSockets',
        shortLabel: 'CRWS',
        tagline: 'Managed 60-min WebSocket containers',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Always set session affinity and design reconnect jitter since Cloud Run enforces a 60-minute max socket lifetime.',
      },
      chunker: {
        serviceName: 'Cloud Run Jobs Chunker',
        shortLabel: 'CRJ',
        tagline: 'Resumable GCS upload & chunk workers',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Stream uploads directly to GCS resumable sessions and trigger Cloud Run Jobs via Eventarc for chunk validation.',
      },
      transcoder: {
        serviceName: 'Transcoder API',
        shortLabel: 'XCOD',
        tagline: 'Serverless parallel video encoding',
        costMultiplier: 1.0,
        latencyBonusMs: -4,
        staffNote:
          'Native GCS-to-GCS pipeline emits HLS/DASH playlists and Pub/Sub completion events with zero GPU fleet management.',
      },
      fanout_worker: {
        serviceName: 'Pub/Sub + Cloud Run Workers',
        shortLabel: 'FAN',
        tagline: 'Push-subscribed elastic fan-out',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Pub/Sub push subscriptions autoscale Cloud Run workers directly from queue backlog with dead-letter topics.',
      },
      queue: {
        serviceName: 'Cloud Pub/Sub',
        shortLabel: 'PUBS',
        tagline: 'Global serverless event ingestion',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Zero partition/shard management; enable exactly-once delivery on pull subscriptions only where duplicate suppression is critical.',
      },
      cache: {
        serviceName: 'Memorystore for Valkey',
        shortLabel: 'MVAL',
        tagline: 'Cluster-mode managed Valkey',
        costMultiplier: 0.9,
        latencyBonusMs: -1,
        staffNote:
          'Multi-zone Valkey Cluster scales horizontally online with Private Service Connect for low-jitter VPC access.',
      },
      sql_db: {
        serviceName: 'AlloyDB / Cloud SQL',
        shortLabel: 'ALOY',
        tagline: 'Google-engineered Postgres engine',
        costMultiplier: 1.15,
        latencyBonusMs: -4,
        staffNote:
          'AlloyDB’s disaggregated log storage delivers up to 4x faster transactional Postgres and built-in columnar analytics.',
      },
      read_replica: {
        serviceName: 'AlloyDB Read Pool',
        shortLabel: 'A-RP',
        tagline: 'Disaggregated elastic read nodes',
        costMultiplier: 1.05,
        latencyBonusMs: -3,
        staffNote:
          'Add up to 20 read-pool nodes behind one endpoint without duplicating storage bytes—ideal for read-heavy spikes.',
      },
      sharded_db: {
        serviceName: 'Cloud Bigtable / Spanner',
        shortLabel: 'SPAN',
        tagline: 'TrueTime SQL or petabyte wide-column',
        costMultiplier: 1.2,
        latencyBonusMs: -3,
        staffNote:
          'Spanner offers global external consistency (CP + 5-nines!) via TrueTime; pick Bigtable for ultra-cheap time-series & feed writes.',
      },
      object_storage: {
        serviceName: 'Cloud Storage (GCS)',
        shortLabel: 'GCS',
        tagline: 'Dual/multi-region strongly consistent blobs',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Dual-region buckets with Turbo Replication provide 15-minute RPO across continents without manual sync pipelines.',
      },
      monitor: {
        serviceName: 'Cloud Observability + Envoy Mesh',
        shortLabel: 'COBS',
        tagline: 'OpenTelemetry traces & outlier ejection',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Cloud Service Mesh (Envoy) automates circuit breaking, retry budgets, and outlier ejection across GKE and Cloud Run.',
      },
    },
  },

  azure: {
    id: 'azure',
    name: 'Azure',
    shortName: 'AZURE',
    badgeColor: '#4E8EC9',
    accentHex: '#4E8EC9',
    philosophy:
      'Enterprise-grade hybrid cloud combining unified Front Door edge, KEDA container autoscaling, and Cosmos DB tunable consistency.',
    strengths: [
      'Cosmos DB offers 5 explicit consistency models and multi-region active-active writes',
      'Azure Container Apps integrates KEDA event scaling and Dapr resiliency out of the box',
      'Azure Front Door merges CDN, global L7 routing, and WAF into one control plane',
    ],
    caveat:
      'Azure Media Services retired in June 2024—modern media pipelines rely on Azure Batch FFmpeg or partner encoders.',
    services: {
      internet: {
        serviceName: 'Azure Global WAN Ingress',
        shortLabel: 'INET',
        tagline: 'Microsoft global edge network',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Route global HTTP through Azure Front Door to enter Microsoft’s WAN at the closest edge PoP.',
      },
      celebrity_source: {
        serviceName: 'Viral Surge (Azure Edge)',
        shortLabel: 'VIP',
        tagline: 'High-volume hot-key spike',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Front Door caching plus Cosmos DB dedicated gateway cache shields RU/s budgets from viral celebrity reads.',
      },
      dns: {
        serviceName: 'Azure DNS + Traffic Manager',
        shortLabel: 'ADNS',
        tagline: 'Anycast DNS & health-probed steering',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Use Traffic Manager for non-HTTP / regional failover and Azure Front Door for instant HTTP/S Anycast routing.',
      },
      cdn: {
        serviceName: 'Azure Front Door',
        shortLabel: 'AFD',
        tagline: 'Unified CDN, global L7 & WAF',
        costMultiplier: 1.0,
        latencyBonusMs: -2,
        staffNote:
          'Front Door Standard/Premium replaces legacy Azure CDN Classic with instant rule-set caching and Private Link origins.',
      },
      gateway: {
        serviceName: 'APIM + Azure WAF',
        shortLabel: 'APIM',
        tagline: 'Enterprise API gateway & policies',
        costMultiplier: 1.15,
        latencyBonusMs: 2,
        staffNote:
          'APIM v2 tiers eliminate 45-minute VNet provisioning delays; offload heavy DDoS filtering to Front Door WAF upstream.',
      },
      load_balancer: {
        serviceName: 'App Gateway / Azure LB',
        shortLabel: 'AGW',
        tagline: 'Regional L7 ingress & L4 balancer',
        costMultiplier: 1.05,
        latencyBonusMs: 0,
        staffNote:
          'Prefer Zone-Redundant Standard Azure LB for low-latency L4 and App Gateway for Containers on AKS/ACA workloads.',
      },
      app_server: {
        serviceName: 'Azure Container Apps',
        shortLabel: 'ACA',
        tagline: 'KEDA-scaled serverless containers',
        costMultiplier: 0.95,
        latencyBonusMs: 0,
        staffNote:
          'Workload profiles let you mix consumption scale-to-zero with dedicated GPU/compute nodes in the same environment.',
      },
      ws_gateway: {
        serviceName: 'Azure Web PubSub',
        shortLabel: 'WPUB',
        tagline: 'Managed WebSocket & Socket.IO hub',
        costMultiplier: 1.0,
        latencyBonusMs: -1,
        staffNote:
          'Handles 100k+ concurrent connections per unit and forwards upstream events via CloudEvents webhooks to ACA.',
      },
      chunker: {
        serviceName: 'ACA Jobs Chunker',
        shortLabel: 'ACAJ',
        tagline: 'Event-driven block-blob chunking',
        costMultiplier: 0.95,
        latencyBonusMs: 1,
        staffNote:
          'Leverage Azure Blob Storage Put Block / Put Block List APIs with SAS tokens so clients parallelize chunk uploads directly.',
      },
      transcoder: {
        serviceName: 'Azure Batch (FFmpeg)',
        shortLabel: 'BTCH',
        tagline: 'Spot-VM FFmpeg encoding pools',
        costMultiplier: 0.9,
        latencyBonusMs: 4,
        staffNote:
          'Azure Media Services retired June 2024—modern Azure teams run containerized FFmpeg on Azure Batch Spot pools or AKS.',
      },
      fanout_worker: {
        serviceName: 'ACA KEDA Workers',
        shortLabel: 'KEDA',
        tagline: 'Queue-length scaled event workers',
        costMultiplier: 0.95,
        latencyBonusMs: 0,
        staffNote:
          'KEDA scalers react natively to Service Bus queue depth and Event Hubs consumer lag with zero custom autoscaler code.',
      },
      queue: {
        serviceName: 'Service Bus / Event Hubs',
        shortLabel: 'ASB',
        tagline: 'Transactional queues & Kafka streams',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Pick Service Bus for per-message dead-lettering, sessions, and payment workflows; pick Event Hubs for high-volume telemetry streams.',
      },
      cache: {
        serviceName: 'Azure Managed Redis',
        shortLabel: 'AMR',
        tagline: 'Redis 7.4+ Enterprise active-active',
        costMultiplier: 1.05,
        latencyBonusMs: -1,
        staffNote:
          'Azure Managed Redis replaces legacy Azure Cache for Redis with Redis Stack modules and CRDT geo-replication.',
      },
      sql_db: {
        serviceName: 'Azure PG Flexible Server',
        shortLabel: 'AZPG',
        tagline: 'Zone-redundant managed PostgreSQL',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Enable built-in PgBouncer and same-zone/zone-redundant HA with synchronous standby for zero-data-loss payment writes.',
      },
      read_replica: {
        serviceName: 'PG Read Replicas',
        shortLabel: 'PGRR',
        tagline: 'Async geo-replicated read nodes',
        costMultiplier: 1.0,
        latencyBonusMs: 1,
        staffNote:
          'Supports up to 5 cross-region read replicas with virtual endpoints for smooth replica promotion during regional DR.',
      },
      sharded_db: {
        serviceName: 'Azure Cosmos DB',
        shortLabel: 'CSMS',
        tagline: '5-consistency global partitioned DB',
        costMultiplier: 1.15,
        latencyBonusMs: -2,
        staffNote:
          'Use hierarchical partition keys to avoid the 20GB logical partition ceiling and watch 429 RU/s throttling during hot bursts.',
      },
      object_storage: {
        serviceName: 'Azure Blob Storage',
        shortLabel: 'BLOB',
        tagline: 'GZRS durable block-blob storage',
        costMultiplier: 0.9,
        latencyBonusMs: 0,
        staffNote:
          'Geo-Zone-Redundant Storage (GZRS) delivers 16-nines durability across regions with lifecycle tiering to Cool/Archive.',
      },
      monitor: {
        serviceName: 'Azure Monitor + Dapr Resiliency',
        shortLabel: 'AMON',
        tagline: 'App Insights + declarative retries',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Dapr resiliency policies in ACA enforce timeouts, exponential retries, and circuit breakers without touching app code.',
      },
    },
  },

  'vercel-supabase': {
    id: 'vercel-supabase',
    name: 'Vercel + Supabase',
    shortName: 'V+SB',
    badgeColor: '#4FB26B',
    accentHex: '#4FB26B',
    philosophy:
      'Hyper-productive modern PaaS stack: instant edge compute, Fluid concurrency, and Postgres-native primitives—with explicit PaaS boundaries.',
    strengths: [
      'Fastest shipping velocity with Fluid Compute, Supavisor pooling, and Instant Rollback',
      'Postgres-native Realtime, pgmq queues, and Storage minimize operational sprawl',
      'Smart Edge Network slashes global read and static latency out of the box',
    ],
    caveat:
      'Know the PaaS boundary: heavy video transcoding and extreme write-sharded NoSQL require specialized partners (Mux, Upstash, or raw cloud escape hatches).',
    services: {
      internet: {
        serviceName: 'Vercel Anycast Edge Ingress',
        shortLabel: 'INET',
        tagline: 'Global edge-first client entry',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Every request lands on the nearest Vercel Edge PoP before routing to Fluid Compute or cached ISR payloads.',
      },
      celebrity_source: {
        serviceName: 'Viral Surge (Edge Shield)',
        shortLabel: 'VIP',
        tagline: 'Social flash-crowd spike',
        costMultiplier: 1.0,
        latencyBonusMs: 0,
        staffNote:
          'Lean heavily on Vercel ISR / stale-while-revalidate and Firewall rate rules so celebrity bursts never touch Postgres.',
      },
      dns: {
        serviceName: 'Vercel DNS (Anycast)',
        shortLabel: 'VDNS',
        tagline: 'Zero-config Anycast DNS & TLS',
        costMultiplier: 0.85,
        latencyBonusMs: -1,
        staffNote:
          'Automatic SSL issuance and edge apex routing keep operational overhead near zero for global web apps.',
      },
      cdn: {
        serviceName: 'Vercel Edge Network + Smart CDN',
        shortLabel: 'VCDN',
        tagline: 'Global ISR & tag-revalidated CDN',
        costMultiplier: 0.9,
        latencyBonusMs: -3,
        staffNote:
          'Fine-grained cache tags and stale-while-revalidate serve hot pages in single-digit ms while revalidating asynchronously.',
      },
      gateway: {
        serviceName: 'Vercel Firewall + PostgREST',
        shortLabel: 'VFW',
        tagline: 'Edge WAF, BotID & RLS-secured APIs',
        costMultiplier: 0.9,
        latencyBonusMs: -1,
        staffNote:
          'Vercel Firewall Attack Challenge Mode absorbs L7 DDoS at the edge; index every column used in Supabase RLS policies.',
      },
      load_balancer: {
        serviceName: 'Vercel Edge L7 Router',
        shortLabel: 'VEL7',
        tagline: 'Zero-ops global Edge Middleware',
        costMultiplier: 0.85,
        latencyBonusMs: -2,
        staffNote:
          'Edge Routing automatically shields regional origins and supports skew protection across canary and rollback deploys.',
      },
      app_server: {
        serviceName: 'Vercel Fluid Compute + Edge Fn',
        shortLabel: 'FLUD',
        tagline: 'In-function concurrent serverless',
        costMultiplier: 0.9,
        latencyBonusMs: -2,
        staffNote:
          'Fluid Compute multiplexes concurrent I/O requests on a single warm instance, cutting cold starts and AI/API wait costs dramatically.',
      },
      ws_gateway: {
        serviceName: 'Supabase Realtime',
        shortLabel: 'SBRT',
        tagline: 'Elixir Broadcast, Presence & CDC',
        costMultiplier: 0.95,
        latencyBonusMs: 0,
        staffNote:
          'Use Broadcast channels for high-throughput chat; Postgres Changes CDC checks RLS per subscriber and bottlenecks under huge fan-out.',
      },
      chunker: {
        serviceName: 'Direct Upload (TUS) / Trigger.dev',
        shortLabel: 'TUS',
        tagline: 'Resumable TUS uploads & durable tasks',
        costMultiplier: 0.95,
        latencyBonusMs: 1,
        staffNote:
          'Bypass Vercel’s 4.5MB serverless body limit by uploading directly via Supabase Storage TUS protocol, then hand off to Trigger.dev.',
      },
      transcoder: {
        serviceName: 'Mux / Cloudflare Stream [PaaS Boundary]',
        shortLabel: 'MUX',
        tagline: 'Managed external video API boundary',
        costMultiplier: 1.2,
        latencyBonusMs: -2,
        staffNote:
          'PaaS Boundary: serverless platforms cannot run long FFmpeg jobs well—delegate transcoding and HLS delivery to Mux or Cloudflare Stream.',
      },
      fanout_worker: {
        serviceName: 'Inngest / Trigger.dev Workers',
        shortLabel: 'INNG',
        tagline: 'Durable step-function fan-out',
        costMultiplier: 1.0,
        latencyBonusMs: 2,
        staffNote:
          'Durable execution platforms add built-in throttling, sleep/retry steps, and concurrency caps on top of serverless compute.',
      },
      queue: {
        serviceName: 'Supabase Queues (pgmq) / QStash',
        shortLabel: 'PGMQ',
        tagline: 'Transactional PG queue & HTTP broker',
        costMultiplier: 0.85,
        latencyBonusMs: 2,
        staffNote:
          'pgmq gives atomic outbox writes inside your Postgres transaction; offload to QStash once queue churn threatens primary DB IOPS.',
      },
      cache: {
        serviceName: 'Upstash Redis [Marketplace]',
        shortLabel: 'UPST',
        tagline: 'HTTP/REST serverless global Redis',
        costMultiplier: 1.05,
        latencyBonusMs: 3,
        staffNote:
          'Marketplace Boundary: REST-based Redis eliminates TCP connection exhaustion in serverless, trading ~2-4ms TLS hop vs in-VPC Valkey.',
      },
      sql_db: {
        serviceName: 'Supabase Postgres + Supavisor',
        shortLabel: 'SBPG',
        tagline: 'Managed PG with transaction pooling',
        costMultiplier: 0.9,
        latencyBonusMs: 0,
        staffNote:
          'Always connect serverless functions through Supavisor transaction mode (port 6543) to avoid max_connections exhaustion.',
      },
      read_replica: {
        serviceName: 'Supabase Geo Read Replicas',
        shortLabel: 'SBRR',
        tagline: 'One-click regional Postgres replicas',
        costMultiplier: 1.0,
        latencyBonusMs: -1,
        staffNote:
          'Place read replicas near regional Fluid Compute clusters and route analytical or feed-read queries via replica endpoints.',
      },
      sharded_db: {
        serviceName: 'Postgres JSONB + Partitioning [PaaS Boundary]',
        shortLabel: 'PGSH',
        tagline: 'Declarative partitioning & escape hatch',
        costMultiplier: 1.15,
        latencyBonusMs: 5,
        staffNote:
          'PaaS Boundary: declarative Postgres partitioning scales surprisingly far, but petabyte multi-region write sharding requires an escape hatch (DynamoDB/Spanner/ClickHouse).',
      },
      object_storage: {
        serviceName: 'Supabase Storage / Vercel Blob',
        shortLabel: 'VBLB',
        tagline: 'S3-backed storage with Smart CDN',
        costMultiplier: 0.95,
        latencyBonusMs: -1,
        staffNote:
          'Backed by S3 with built-in image transforms and TUS resumable uploads; watch bandwidth egress pricing at heavy video scale.',
      },
      monitor: {
        serviceName: 'Vercel Observability + Instant Rollback',
        shortLabel: 'VOBS',
        tagline: 'Web Vitals, logs & 1-second rollbacks',
        costMultiplier: 0.9,
        latencyBonusMs: 0,
        staffNote:
          'Instant Rollback slashes bad-deploy MTTR to seconds; pair with OpenTelemetry drains for deep distributed database tracing.',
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
