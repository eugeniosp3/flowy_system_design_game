import type { LessonPlaybook } from '../types/game';

export const PLAYBOOKS_PART_2: Record<string, LessonPlaybook> = {
  L6: {
    missionId: 'L6',
    code: '06',
    title: 'Big Video Uploads',
    subtitle: 'Control vs. Data Plane, Presigned Chunks, Queues & Workers',
    pdfFilename: '06-big-video-uploads.pdf',
    architectureFlow:
      'Client (CDN) → App Server (Presigned URL) | Client → S3 Multipart → Event → SQS/Kafka → Workers → CDN',
    straightAnswer: [
      {
        lead: 'Split the Control Plane from the Data Plane',
        details: [
          'The web frontend loads from **Edge CDN**, then calls an **App Server** first for auth, metadata checks, and a **presigned multipart URL**.',
          'Raw video gigabytes upload straight from the client to **Object Storage** (**Data Plane**), bypassing regular App Servers and load balancers completely.',
        ],
      },
      {
        lead: 'Chunk large files for parallel, resumable transfers',
        details: [
          'Slicing multi-GB uploads into 8–64 MB chunks lets clients saturate bandwidth in parallel and retry one failed part on shaky Wi-Fi.',
          'Keeping slow multi-minute byte streams off **App Servers** prevents worker thread starvation and protects millisecond browsing latency for everyone else.',
        ],
      },
      {
        lead: 'Decouple upload receipt from slow background transcoding',
        details: [
          'Once the final chunk lands, **Object Storage** emits an **S3 event trigger** into a queue while your API confirms upload receipt immediately.',
          'Autoscaled encoding workers pull jobs at a steady pace, turning raw footage into multi-bitrate **HLS/DASH** streams served later from **Edge CDN**.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Issue short-lived presigned multipart URLs on the Control Plane',
        details: [
          'Client calls `POST /uploads/init`; your **App Server** checks auth and quota, inserts a `PENDING` DB row, and signs **S3 multipart part URLs**.',
        ],
      },
      {
        lead: 'Stream chunks directly to Object Storage via Multipart or TUS',
        details: [
          'Client uploads 8–64 MB parts concurrently straight to **S3** (or a **TUS** ingest endpoint), saving each part ETag locally for clean resumes.',
          'When all parts finish, the client calls `CompleteMultipartUpload` so **Object Storage** commits the assembled raw master file atomically.',
        ],
      },
      {
        lead: 'Trigger encoding jobs via S3 events and a durable broker',
        details: [
          'An **S3 ObjectCreated event** pushes a tiny pointer message (bucket, key, `video_id`) onto **Amazon SQS** or a **Kafka** media topic—never raw bytes.',
        ],
      },
      {
        lead: 'Process jobs with idempotent workers and a Dead-Letter Queue',
        details: [
          '**FFmpeg** workers split video on **GOP keyframes**, write outputs to deterministic S3 paths for **idempotency**, and route poison files to a **DLQ**.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Multipart/TUS vs. GOP Keyframe Chunks',
        whenItWins: 'Multipart/TUS works for any file; GOP chunks enable immediate parallel per-scene transcoding.',
        watchOut: 'GOP splitting requires client-side demuxing or a lightweight ingest splitter before parallel encoding.',
      },
      {
        option: 'Job Queue (SQS) vs. Event Log (Kafka)',
        whenItWins: 'SQS fits simple competing worker pools; Kafka wins when multiple consumers replay upload events.',
        watchOut: 'SQS deletes messages on ack; Kafka adds partition sizing, consumer-group ops, and retention tuning.',
      },
      {
        option: 'Direct-to-S3 vs. Custom Upload Proxy',
        whenItWins: 'Direct presigned S3 removes API egress bills; proxies help when validating bytes inline.',
        watchOut: 'Direct S3 needs strict signed size/MIME rules and lifecycle cleanup for abandoned parts.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Single-region S3 ingest stalls for distant global creators',
        details: [
          'Uploading 10 GB across continents over TCP suffers packet loss and throughput collapse even with concurrent multipart connections.',
          'At YouTube or TikTok scale, terminate **QUIC/HTTP3** at nearby **edge ingest PoPs** (or **S3 Transfer Acceleration**) and backfill over private backbone.',
        ],
      },
      {
        lead: 'Single-worker sequential encoding misses 4K turnaround targets',
        details: [
          'Transcoding a two-hour 4K HDR master on one machine takes hours and risks spot-instance preemption halfway through.',
          'Large media platforms split raw masters on 4-second **GOP keyframe** boundaries, encode segments in parallel across dozens of workers, then stitch manifests.',
        ],
      },
      {
        lead: 'One linear queue breaks down on multi-stage media pipelines',
        details: [
          'Real uploads need parallel thumbnailing, captions, audio normalization, content moderation, and DRM packaging rather than one encode step.',
          'Adopt a workflow orchestrator (**Temporal**, **AWS Step Functions**) or multi-consumer **Kafka** topics with dedicated priority lanes for live or VIP creators.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Corrupt poison-pill video crashes workers in an infinite retry loop',
        guardrail:
          'Cap `maxReceiveCount` at 3–5 retries routing failures to a **Dead-Letter Queue (DLQ)**, and enforce hard per-job FFmpeg wall-clock timeouts.',
      },
      {
        failure: 'At-least-once queue redelivery encodes the same video twice',
        guardrail:
          'Make workers **idempotent** via deterministic S3 output keys, atomic `PROCESSING→READY` DB updates, and visibility-timeout heartbeats longer than max encode duration.',
      },
      {
        failure: 'Abandoned multipart uploads silently hoard terabytes of orphaned storage',
        guardrail:
          'Attach an **S3 Lifecycle rule** aborting incomplete multipart uploads after 24–72 hours and lock presigned URLs to strict byte-range limits.',
      },
    ],
    interviewQA: [
      {
        question: 'Why not stream video uploads through your load balancer and App Servers?',
        shortAnswer:
          'Proxying gigabytes through App Servers pins worker connections, doubles cloud egress bills, and starves normal browsing APIs.',
        keyPoints: [
          'The frontend loads from **Edge CDN** and hits **App Servers** only for tiny **Control Plane** auth and presigned multipart URLs.',
          'Clients upload raw bytes directly to **Object Storage** (**Data Plane**), isolating slow multi-minute streams from millisecond API pools.',
          'Bypassing compute cuts VPC ingress/egress traffic in half and lets S3 absorb upload bandwidth spikes natively.',
        ],
      },
      {
        question: 'When should you pick Amazon SQS over Apache Kafka for upload pipelines?',
        shortAnswer:
          'Pick SQS for simple competing transcoding workers; pick Kafka when multiple independent services must replay upload events.',
        keyPoints: [
          '**SQS** gives per-message visibility timeouts, native **DLQ** routing, and near-zero broker operations for classic background encoding pools.',
          '**Kafka** retains an ordered **event log**, letting moderation, search indexing, analytics, and encoders consume the same upload stream independently.',
        ],
      },
      {
        question: 'What happens when a creator loses Wi-Fi halfway through a 4 GB upload?',
        shortAnswer:
          'Resumable Multipart or TUS uploads continue from the last acknowledged chunk instead of restarting from byte zero.',
        keyPoints: [
          'The client persists completed part numbers and ETags locally, or queries the **TUS** server offset on reconnect.',
          'Your API signs fresh short-lived URLs only for missing parts, while **S3 lifecycle** rules automatically purge permanently abandoned uploads.',
        ],
      },
    ],
  },

  L7: {
    missionId: 'L7',
    code: '07',
    title: 'Blocking Bot Attacks',
    subtitle: 'L3/L4 Anycast vs. L7 WAF, Rate Limiters & Load Shedding',
    pdfFilename: '07-blocking-bot-attacks.pdf',
    architectureFlow:
      'Internet → Anycast L3/L4 Scrubbing → Edge WAF & API Gateway (429 Limits) → Private LB → App Servers',
    straightAnswer: [
      {
        lead: 'Separate L3/L4 network floods from L7 application bots',
        details: [
          'Volumetric **L3/L4 DDoS** (SYN/UDP floods) fills pipes before HTTP starts, so upstream **Anycast** scrubbing (**Cloudflare**, **AWS Shield**) must absorb it outside your VPC.',
          '**L7 HTTP bots** send valid TLS requests to scrape or credential-stuff; stop them at your **WAF** and **API Gateway** before touching app servers.',
        ],
      },
      {
        lead: 'Shed abusive load early with fast HTTP 429 responses',
        details: [
          'Dropping a bot at the edge costs microseconds and kilobytes, whereas letting it reach **App Servers** exhausts CPU and **SQL** connection pools.',
          'Return **HTTP 429** with a jittered `Retry-After` header so well-behaved SDKs back off cleanly while hostile scrapers get zero backend work.',
        ],
      },
      {
        lead: 'Never key logged-in rate limits on IP address alone',
        details: [
          'Thousands of users behind corporate **NAT** gateways or mobile **CGNAT** carriers share one public IP, turning IP-only caps into mass lockouts.',
          'Key authenticated limits by `user_id`, `tenant_id`, or **API key**; reserve IP plus **JA4/TLS** fingerprints for unauthenticated login and signup endpoints.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Lock origin access and enable upstream Anycast DDoS scrubbing',
        details: [
          'Route public DNS through **Cloudflare**, **Fastly**, or **AWS Shield + CloudFront**, and restrict VPC security groups so origin LBs reject direct internet traffic.',
        ],
      },
      {
        lead: 'Roll out WAF rules and bot signals in count mode first',
        details: [
          'Enable **AWS WAF** or **Cloudflare WAF** rules for SQLi/XSS, bad **ASNs**, and headless-browser signals in log-only mode before flipping to block.',
        ],
      },
      {
        lead: 'Enforce per-route rate limits at the API Gateway',
        details: [
          'Configure **Envoy**, **Kong**, or **API Gateway** quotas using local token caches plus atomic **Redis Lua** counters keyed by `user_id` or API key.',
          'Apply tighter limits to costly routes (login, search, checkout) and emit `HTTP 429` with jittered `Retry-After` headers when buckets empty.',
        ],
      },
      {
        lead: 'Add adaptive load shedding inside backend services',
        details: [
          'When distributed bots slip past edge rules, use concurrency limits (**Envoy adaptive concurrency**) to shed low-priority requests fast with `HTTP 503`.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Token Bucket vs. Sliding Window Counter',
        whenItWins: 'Token Bucket allows clean short user bursts; Sliding Window prevents 2x edge-of-minute spikes.',
        watchOut: 'Token Bucket lets sudden bursts pass briefly; exact Sliding Window Logs burn heavy Redis RAM.',
      },
      {
        option: 'Edge Local Limits vs. Centralized Redis',
        whenItWins: 'Local memory adds zero latency and survives Redis outages; Redis enforces exact global quotas.',
        watchOut: 'Local counters allow N-times-limit overages across N PoPs; central Redis adds an RTT per call.',
      },
      {
        option: 'Fail-Open vs. Fail-Closed Limiter',
        whenItWins: 'Fail-open preserves checkout uptime during Redis blips; fail-closed protects banking and paid AI APIs.',
        watchOut: 'Fail-open leaves backends exposed to floods; fail-closed turns a Redis hiccup into total downtime.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Central Redis rate limiters choke past ~100k global RPS',
        details: [
          'Crossing regions to query one **Redis** cluster adds tens of milliseconds per request and turns the limiter into a fragile bottleneck.',
          'Switch to **edge-local approximate counters** synced asynchronously across PoPs via gossip or regional batching, trading exact global precision for sub-millisecond speed.',
        ],
      },
      {
        lead: 'Static IP rules fail against residential-proxy botnets',
        details: [
          'Modern scrapers rotate across millions of hijacked home IPs, sending one slow request per address to stay beneath every per-IP threshold.',
          'Layer behavioral **bot management**: **TLS/JA4** fingerprinting, device attestation, non-intrusive proof-of-work challenges (**Turnstile**), and session-level ML anomaly scoring.',
        ],
      },
      {
        lead: 'Flat request-per-second caps fail when query costs vary 1000x',
        details: [
          'One heavy GraphQL query or uncached search consumes 500x more CPU than a profile lookup, bypassing naive request-count limits easily.',
          'Adopt **cost-based token buckets** where expensive endpoints deduct weighted tokens (or CPU-ms budgets) and priority tiers protect paying tenants.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Attacker leaks origin IP and bypasses Cloudflare WAF completely',
        guardrail:
          'Allowlist only CDN IP ranges in origin security groups, validate a rotated secret header (or **mTLS**), and replace any leaked origin IP.',
      },
      {
        failure: 'Shared office NAT IP trips rate limit, locking out an enterprise client',
        guardrail:
          'Key authenticated limits by `user_id`/API key, raise soft caps for verified enterprise ASNs, and alert on `429` spikes broken down by tenant.',
      },
      {
        failure: 'Rate-limiter Redis failure either blocks real users or floods the DB',
        guardrail:
          'Set a 20 ms Redis timeout with an in-memory per-node fallback bucket so gateways still shed extreme floods without going blind.',
      },
    ],
    interviewQA: [
      {
        question: 'Can an API Gateway and WAF stop a 500 Gbps DDoS flood?',
        shortAnswer:
          'No—volumetric L3/L4 floods saturate upstream network pipes long before packets ever reach your VPC or API Gateway.',
        keyPoints: [
          '**L3/L4 DDoS** (SYN, UDP amplification) requires upstream **Anycast** scrubbing networks (**Cloudflare**, **AWS Shield**) absorbing terabits across global edge PoPs.',
          'Your **WAF** and **API Gateway** defend **L7 HTTP**, catching scrapers, credential stuffing, and expensive query floods after TLS terminates.',
        ],
      },
      {
        question: 'Token Bucket vs. Sliding Window Counter: which rate limiter do you pick?',
        shortAnswer:
          'Default to Token Bucket for smooth user bursts; choose Sliding Window Counter when strict boundary smoothing is required.',
        keyPoints: [
          '**Token Bucket** needs just two fields (tokens + timestamp) and naturally accommodates bursts like a web page firing parallel API calls.',
          'Fixed windows permit 2x spikes right across minute boundaries; **Sliding Window Counter** approximates rolling averages in O(1) memory without logging timestamps.',
        ],
      },
      {
        question: 'How do you stop rate limiting from blocking genuine shoppers during a flash sale?',
        shortAnswer:
          'Key quotas by authenticated identity, shed optional endpoints first, and return HTTP 429 with jittered Retry-After headers.',
        keyPoints: [
          'Never rate-limit logged-in traffic purely by **IP** because mobile **CGNAT** and corporate NAT collapse thousands of real customers onto one IP.',
          'Serve hot catalog pages from **Edge CDN** and degrade non-critical widgets (recommendations, reviews) before rejecting core checkout calls.',
        ],
      },
    ],
  },

  L8: {
    missionId: 'L8',
    code: '08',
    title: 'Splitting a Giant Database',
    subtitle: 'Zero-Downtime Shard Migration, Routing, Replicas & OLTP vs. Warehouse',
    pdfFilename: '08-splitting-a-giant-database.pdf',
    architectureFlow:
      'App → Shard Router (Vitess/Citus/Ring) → N Shards [Primary + Replicas] | CDC → Kafka → Lakehouse',
    straightAnswer: [
      {
        lead: 'Sharding is not a config toggle—you provision new clusters',
        details: [
          'Read replicas never scale writes because every mutation still hits one Primary; sharding splits rows across **N independent database clusters**.',
          'You do not flip a Postgres flag—you provision new shard clusters with an app router, adopt **Vitess/Citus**, or move to **CockroachDB/DynamoDB**.',
        ],
      },
      {
        lead: 'Every shard still runs its own Primary plus Read Replicas',
        details: [
          'Sharding never replaces replication: each shard is a mini-cluster (**1 Primary + Read Replicas**) providing high-availability failover and shard-local read scaling.',
          'Your **Partition Key** (`user_id`, `tenant_id`) routes queries straight to one shard, avoiding multi-shard **scatter-gather** queries that wreck p99 latency.',
        ],
      },
      {
        lead: 'Shard last—cross-shard joins and hot keys add permanent cost',
        details: [
          'Exhaust query tuning, archiving, and vertical scaling first; once sharded, **cross-shard joins** and distributed transactions become slow and operationally brittle.',
          '**Consistent hashing** balances write load evenly, while **LSM-Tree** engines boost sequential writes and **B-Tree** engines preserve fast point reads and row locking.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Provision N shard clusters and deploy the routing layer',
        details: [
          'Provision N new clusters (each **Primary + Replica**) and ship a **routing layer**—app-level hash ring or **Vitess/Citus** proxy—initially routing to legacy.',
        ],
      },
      {
        lead: 'Turn on dual-writes to legacy Primary and target shards',
        details: [
          'Write new mutations to both the legacy Primary (still source of truth) and the routed shard while logging dual-write discrepancies safely.',
        ],
      },
      {
        lead: 'Backfill historical rows via CDC and verify checksums',
        details: [
          'Copy historical rows into new shards via throttled batch jobs or **CDC** (**Debezium**, **Vitess VReplication**) without starving legacy disk IOPS.',
          'Run continuous row-count and column **checksum reconciliation** comparing legacy against shards until data drift hits strictly zero under live writes.',
        ],
      },
      {
        lead: 'Shadow-read, cut reads over, then stop legacy writes',
        details: [
          'Enable **shadow reads** diffing shard responses against legacy, ramp live reads 1%→100%, flip write authority, keep reverse-CDC briefly, then retire legacy.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Consistent Hashing vs. Key-Range Sharding',
        whenItWins: 'Consistent hashing + vnodes balances writes evenly; Key-Range enables fast ordered range scans.',
        watchOut: 'Hashing breaks range queries; Key-Range creates hot shards on monotonically growing timestamps.',
      },
      {
        option: 'B-Tree vs. LSM-Tree Engine',
        whenItWins: 'B-Trees (Postgres/MySQL) win predictable point reads; LSM-Trees (RocksDB/Cassandra) absorb heavy sequential writes.',
        watchOut: 'B-Trees hit random write amplification; LSM-Trees add read lookups and background compaction spikes.',
      },
      {
        option: 'Sharded OLTP vs. Columnar Warehouse',
        whenItWins: 'Sharded OLTP serves millisecond single-key queries; Warehouses scan trillions of rows for analytics.',
        watchOut: 'Analytical scans on OLTP destroy p99; warehouses are high-latency and bad for row updates.',
      },
    ],
    scaleBoundaries: [
      {
        lead: '5 trillion rows belong in a Lakehouse, not OLTP shards',
        details: [
          'Keep **OLTP shards** lean with hot, recent transactional rows keyed by `user_id`/`tenant_id` for low-latency single-key reads and writes—never run giant scans.',
          'Feed OLTP changes asynchronously via **CDC + Kafka** (or **Airbyte**) into a **columnar Warehouse/Lakehouse** (**Snowflake**, **BigQuery**, **ClickHouse**, **Iceberg on S3**) for trillion-row analytics.',
        ],
      },
      {
        lead: 'Celebrity hot partitions defeat even consistent hashing',
        details: [
          'Hashing maps every row for one viral tenant onto a single shard, maxing out one Primary’s CPU while 63 peer shards sit idle.',
          'Mitigate hot keys with **key salting** (appending 0–9 suffixes with fan-in reads), dedicated **tenant-isolated shards**, or aggressive **Redis** caching upstream.',
        ],
      },
      {
        lead: 'Static app-level sharding breaks; move to elastic distributed SQL',
        details: [
          'Resharding 16 hand-rolled Postgres clusters into 64 forces scary custom migrations every time write QPS or disk capacity doubles.',
          'At extreme scale, adopt **Vitess** online shard-splitting, **CockroachDB/Spanner** Raft range splits, or **DynamoDB** auto-partitioning for hands-off live rebalancing.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Querying a non-partition key triggers scatter-gather across all 64 shards',
        guardrail:
          'Maintain secondary lookup tables (e.g., email→`user_id`) or index search fields in **Elasticsearch** so OLTP queries stay single-shard.',
      },
      {
        failure: 'Silent dual-write failure creates undetectable drift during shard migration',
        guardrail:
          'Run continuous idempotent **checksum reconciliation** comparing legacy rows against shards and replay mismatches from **CDC** before cutting reads or writes.',
      },
      {
        failure: 'Single-node shard Primary crashes and knocks 1/N of customers offline',
        guardrail:
          'Deploy every shard as a multi-AZ **Primary + Read Replica(s)** mini-cluster with automated failover so no shard is ever a SPOF.',
      },
    ],
    interviewQA: [
      {
        question: 'How do you migrate a live 10 TB Postgres DB to shards with zero downtime?',
        shortAnswer:
          'Provision new shard clusters behind a router, dual-write, backfill via CDC with checksums, shadow-read, cut reads, then switch writes.',
        keyPoints: [
          'It is not a config toggle—provision **N shard clusters** (each Primary + Replica) behind an app hash ring or **Vitess/Citus** proxy.',
          'Enable **dual-writes**, backfill history via throttled **CDC/batch**, and verify zero row drift with automated **checksums** before switching reads.',
          'Run **shadow reads**, cut live reads to 100%, flip write authority, and keep reverse-CDC briefly for instant rollback safety.',
        ],
      },
      {
        question: 'Do sharded databases still need read replicas?',
        shortAnswer:
          'Yes—each shard runs its own Primary plus Read Replicas for HA failover and shard-local read scaling.',
        keyPoints: [
          'Sharding scales **write capacity** and total storage horizontally, while replicas keep each individual shard alive when its Primary hardware dies.',
          'Read-heavy shards can add extra local **read replicas** independently without resharding the entire fleet or touching cooler partitions.',
        ],
      },
      {
        question: 'We have 5 trillion records—sharded OLTP database or Data Warehouse/Lakehouse?',
        shortAnswer:
          'Keep hot single-key transactional rows in sharded OLTP, and stream all 5 trillion records into a columnar Warehouse or Lakehouse.',
        keyPoints: [
          '**OLTP shards** serve millisecond point lookups by `user_id`/`tenant_id`; scanning trillions of rows across shards triggers catastrophic **scatter-gather** latency.',
          'Stream shard mutations via **CDC / Kafka / Airbyte** into **Snowflake**, **BigQuery**, **Databricks**, **ClickHouse**, or **Iceberg on S3** for fast columnar aggregations.',
          'Archive or TTL cold OLTP records once landed in the lakehouse so transactional shard disks and **B-Tree** indexes remain compact.',
        ],
      },
    ],
  },

  L9: {
    missionId: 'L9',
    code: '09',
    title: 'Surviving Crashes',
    subtitle: 'Multi-AZ N+1 Redundancy, Circuit Breakers, Retries & Failover',
    pdfFilename: '09-surviving-crashes.pdf',
    architectureFlow:
      'Multi-AZ Edge → Active-Active LBs → N+1 App Fleet (Breakers) → Primary/Standby DB + Fencing → SLOs',
    straightAnswer: [
      {
        lead: 'N+1 active-active capacity math must absorb losing a full AZ',
        details: [
          'Spread stateless tiers across **3 Availability Zones** under 60–65% peak utilization so losing one entire zone never saturates surviving nodes.',
          'Avoid cold standbys—idle backup servers routinely fail during real outages from config drift, cold caches, or untested schema changes.',
        ],
      },
      {
        lead: 'Bound retries and fail fast before blips cascade into outages',
        details: [
          'Instant retries multiply traffic 3–10x onto an overloaded dependency; control them with **exponential backoff**, **full jitter**, and a **10% retry budget**.',
          'Wrap unstable dependencies in **circuit breakers** so callers fail fast and return **gracefully degraded** fallbacks instead of exhausting thread pools.',
        ],
      },
      {
        lead: 'Database failover needs consensus and fencing to stop split-brain',
        details: [
          'Stateless web pods fail over in seconds, whereas a partitioned DB Primary can accept stale writes after a standby promotes (**split-brain**).',
          'Use **Raft/Paxos** quorum (**Patroni + etcd**, **RDS Multi-AZ**) with strict **fencing tokens** or leases so deposed leaders cannot commit writes.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Deploy stateless tiers active-active across 3 AZs with N+1 headroom',
        details: [
          'Configure **Kubernetes** topology spread constraints or **AWS ASGs** across 3 AZs sized so remaining zones hold 100% peak QPS before autoscaling reacts.',
        ],
      },
      {
        lead: 'Keep health probes shallow and set load-balancer panic floors',
        details: [
          'Separate **liveness** (process alive) from **readiness** probes—never let a slow DB make Kubernetes restart every healthy API pod at once.',
          'Set **Envoy** or **ALB** panic thresholds (e.g., stop ejecting below 50% healthy hosts) to prevent cascading false-positive fleet ejections.',
        ],
      },
      {
        lead: 'Enforce deadlines, jittered retries, and circuit breakers in clients',
        details: [
          'Propagate tight end-to-end deadlines, apply **exponential backoff + jitter** inside a **10% retry budget**, and isolate slow downstreams with **circuit breakers** and bulkheads.',
        ],
      },
      {
        lead: 'Automate fenced DB failover and test via SLOs and GameDays',
        details: [
          'Run **RDS Multi-AZ**, **Aurora**, or **Patroni** with automated **fencing**, page only on **SLO error-budget burn**, and rehearse failovers in quarterly **GameDays**.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Active-Active vs. Active-Passive Failover',
        whenItWins: 'Active-Active stays continuously warm with near-zero switchover; Active-Passive simplifies single-writer relational databases.',
        watchOut: 'Active-Active costs more and complicates multi-region writes; Active-Passive hides config drift until failover.',
      },
      {
        option: 'Sync vs. Async Standby Replication',
        whenItWins: 'Synchronous replication delivers RPO=0 zero data loss; Async preserves low normal write latency.',
        watchOut: 'Sync stalls writes when standbys lag; Async drops recent commits during abrupt Primary crashes.',
      },
      {
        option: 'Circuit Breaker vs. Deep Request Queue',
        whenItWins: 'Circuit breakers protect caller thread pools and serve fallbacks; short queues smooth micro-bursts.',
        watchOut: 'Hair-trigger breakers shed recoverable calls; deep queues push tail latency past client timeouts.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Single-region Multi-AZ cannot survive a regional control-plane failure',
        details: [
          'Shared regional control planes (IAM, DNS updates, bad global deploys) can take down all three AZs inside one cloud region simultaneously.',
          'For 99.99%+ targets, move to **multi-region active-active** with **Anycast/DNS** failover and **cell-based architectures** capping blast radius per user cohort.',
        ],
      },
      {
        lead: 'Cold caches after failover unleash thundering herds on databases',
        details: [
          'Shifting 100% of a failed region’s traffic into a peer region with a cold **Redis** cluster slams the database with cache misses.',
          'Pre-warm cross-region caches via async replication, collapse duplicate misses with **singleflight**, and shed non-essential reads while caches refill.',
        ],
      },
      {
        lead: 'Chasing five nines (99.999%) explodes cost and freezes velocity',
        details: [
          'Every extra nine cuts annual downtime 10x (52 minutes at 99.99% down to 5 minutes at 99.999%), demanding multi-region quorum complexity.',
          'Govern reliability with **SLO error budgets**: ship fast when budget is healthy, and freeze risky features only when error burn spikes.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Synchronized retries create a retry storm that crushes a recovering service',
        guardrail:
          'Combine **exponential backoff + full jitter**, cap retries at a **10% retry budget**, and retry only at the outermost hop to avoid amplification.',
      },
      {
        failure: 'Deep health probe checks DB and ejects every healthy web server',
        guardrail:
          'Keep LB health checks local and shallow, enable **panic-mode ejection floors**, and return **gracefully degraded** fallbacks when the database stalls.',
      },
      {
        failure: 'Network partition promotes standby while old Primary keeps writing (split-brain)',
        guardrail:
          'Require majority **quorum consensus** before promotion, revoke the deposed leader’s **fencing token/lease**, and terminate stale connections before accepting new writes.',
      },
    ],
    interviewQA: [
      {
        question: 'How much spare capacity do you need to survive losing an Availability Zone?',
        shortAnswer:
          'In a 3-AZ active-active fleet, cap normal peak utilization at 60–65% so two surviving zones absorb full peak load.',
        keyPoints: [
          'With **2 AZs**, each zone must stay under **45–50%** peak load (100% overhead); **3 AZs** lowers spare headroom cost to **50%**.',
          'Never rely on **autoscaling** to save you mid-outage—booting and warming new instances takes minutes while an AZ outage hits instantly.',
        ],
      },
      {
        question: 'Why can adding retries make an outage worse, and how do you fix it?',
        shortAnswer:
          'Unbounded retries multiply traffic across every service hop, locking overloaded dependencies inside a self-inflicted retry storm.',
        keyPoints: [
          'Three stacked services each retrying 3x amplify one slow request into **27 downstream calls** right when capacity is lowest.',
          'Fix it with **exponential backoff + full jitter**, a **10% retry budget**, strict **deadlines**, and **circuit breakers** that fail fast during brownouts.',
        ],
      },
      {
        question: 'How do you prove failover actually works before a 3 AM production crash?',
        shortAnswer:
          'Automate fenced failovers, manage risk with SLO error budgets, and rehearse real failure drills in regular GameDays.',
        keyPoints: [
          'Schedule **GameDays** (AZ evacuation, DB leader kill) during business hours to expose hidden SPOFs, sticky DNS TTLs, and missing **fencing**.',
          'Alert on **SLO error-budget burn rate** instead of noisy CPU spikes so on-call engineers respond quickly and cut **MTTR**.',
        ],
      },
    ],
  },
};
