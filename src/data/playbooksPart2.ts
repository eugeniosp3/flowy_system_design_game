import type { LessonPlaybook } from '../types/game';

export const PLAYBOOKS_PART_2: Record<string, LessonPlaybook> = {
  // =========================================================================
  // L6 — BIG VIDEO UPLOADS
  // =========================================================================
  L6: {
    missionId: 'L6',
    code: '06',
    title: 'Big Video Uploads',
    subtitle: 'Control vs. Data Plane, Presigned Chunks, Queues & Workers',
    pdfFilename: '06-big-video-uploads.pdf',
    architectureFlow:
      'Client ─> App Server [Control] | Client ═> S3 Multipart [Data] ─> Event ─> SQS/Kafka ─> FFmpeg ─> CDN',
    topologyDiagram: [
      'CONTROL PLANE: Client ─(Auth)─> ALB ──> App Server ──> SQL (PENDING)',
      '                 ▲                         │',
      '                 └─ Presigned Part URLs ───┘',
      'DATA PLANE:    Client ══(8-64 MB parts)══> S3 Raw Bucket (Direct)',
      '                                                     │ (S3 Event)',
      'ASYNC WORKERS: Edge CDN <── HLS/DASH <── FFmpeg <── SQS / Kafka',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Presigned S3 Multipart API & Lifecycle',
      code: [
        '// 1. Control Plane (App) signs; 2. Data Plane (S3) ingests chunks',
        'POST /uploads/init     -> { uploadId, presignedUrls[1..400] }',
        'PUT  s3://raw/v9?part=1 (10MB direct body) -> 200 ETag: "a91f"',
        'POST /uploads/complete -> CompleteMultipartUpload + SQS pointer',
        '// S3 Lifecycle Rule: auto-abort abandoned uploads after 7 days',
        '"AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 7 }',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'The board wires uploads through Load Balancer → Upload Chunker → Queue → Transcoder → Object Storage as one clean async lane separated from browsing.',
      prodReality:
        'Clients never stream raw gigabytes through your ALB or App Servers; compute only signs tiny Control Plane URLs while browsers push multipart chunks straight to S3.',
      biggestCaveat:
        'Proxying multi-GB uploads through ALB/App Servers pins worker threads for minutes, trips 60-second idle timeouts, doubles cloud egress bills, and starves millisecond browsing APIs.',
    },
    straightAnswer: [
      {
        lead: 'Split Control Plane from Data Plane—never proxy GBs through App Servers',
        details: [
          'Myth: adding RAM lets your **App Server** stream 4 GB uploads safely. Reality: long byte streams pin threads, trip ALB timeouts, and double cloud egress bills.',
          'Keep **App Servers** strictly on the tiny **Control Plane** (auth, quota, signed URLs) so browsers upload raw video bytes directly to **S3** (**Data Plane**).',
        ],
      },
      {
        lead: 'Chunk big files into 8–64 MB resumable parts via S3 Multipart or TUS',
        details: [
          'Single HTTP `PUT` uploads restart from byte zero on shaky Wi-Fi and fail past 5 GB limits, wasting creator bandwidth and spiking retry failures.',
          '**S3 Multipart** (or **TUS**) uploads chunks concurrently to saturate bandwidth and retries only one failed part using locally saved part **ETags**.',
        ],
      },
      {
        lead: 'Decouple upload receipt from slow, CPU-heavy background transcoding',
        details: [
          'Encoding 4K video takes minutes of saturated CPU/GPU; holding HTTP connections open guarantees timeouts and collapses live browsing during creator upload bursts.',
          '**S3** emits an **ObjectCreated event** into **SQS** or **Kafka** while your API replies `HTTP 202`, letting autoscaled workers emit **HLS/DASH** to **CDN**.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Authorize the upload and issue short-lived presigned part URLs',
        details: [
          'Client calls `POST /uploads/init`; your **App Server** verifies auth, MIME type, and quota, inserts a `PENDING` SQL row, and signs **S3 multipart URLs**.',
        ],
      },
      {
        lead: 'Stream 8–64 MB chunks directly from client to Object Storage',
        details: [
          'Browser uploads parts concurrently straight to **S3** (or a **TUS** ingest endpoint), saving each part number and **ETag** locally for clean Wi-Fi resumes.',
        ],
      },
      {
        lead: 'Commit the assembled raw master and fire an S3 event pointer',
        details: [
          'Client calls `CompleteMultipartUpload`; **S3** commits the object atomically and emits a tiny pointer (bucket, key, `video_id`)—never raw bytes—into **SQS/Kafka**.',
        ],
      },
      {
        lead: 'Transcode idempotently with autoscaled workers and a Dead-Letter Queue',
        details: [
          '**FFmpeg** workers split video on **GOP keyframes**, write **HLS/DASH** outputs to deterministic S3 keys for **idempotency**, and route poison files to a **DLQ**.',
        ],
      },
      {
        lead: 'Attach abort-multipart lifecycle cleanup and flip playback live',
        details: [
          'Set an **S3 Lifecycle rule** purging incomplete multipart parts after 24–72 hours, then atomically flip SQL to `READY` so viewers stream via **Edge CDN**.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Direct-to-S3 Presigned vs. Upload Proxy',
        whenItWins:
          'Direct S3 removes 2x VPC/NAT egress costs and lets Object Storage absorb massive bandwidth bursts natively.',
        watchOut:
          'Upload proxies only pay off when inline malware scanning or byte inspection must run before storage lands.',
      },
      {
        option: 'S3 Multipart vs. TUS Resumable Protocol',
        whenItWins:
          'S3 Multipart needs zero ingest servers; TUS wins for cross-cloud resumable uploads over flaky mobile links.',
        watchOut:
          'S3 caps uploads at 10,000 parts (size chunks wisely); TUS adds an ingest proxy tier and offset store.',
      },
      {
        option: 'Amazon SQS vs. Apache Kafka',
        whenItWins:
          'SQS fits competing transcoder pools with per-message visibility timeouts, native DLQs, and zero broker operations.',
        watchOut:
          'SQS deletes acked messages; Kafka wins when moderation, search, and analytics must replay the same upload stream.',
      },
      {
        option: 'Single-Worker vs. Parallel GOP Encoding',
        whenItWins:
          'Single-worker FFmpeg stays simple for short clips; GOP-keyframe splitting shrinks 4K turnaround from hours to minutes.',
        watchOut:
          'Parallel GOP encoding requires a keyframe splitter, workflow orchestrator (**Temporal**), and final manifest stitcher.',
      },
    ],
    capacityMath: [
      'A **4 GB** upload in **10 MB** parts yields **400 parallel chunks**, saturating bandwidth while capping Wi-Fi retry waste at **0.25%** per drop.',
      'Proxying **80 uploads/s** (1 MB/s avg) through App Servers pins **640+ Mbps** of worker sockets and doubles egress, versus **0 Mbps** direct-to-S3.',
      'Splitting a **60-min 4K** master into **900 4-sec GOP segments** across **30 spot workers** cuts transcoding turnaround from **120 min** to **~4 min**.',
    ],
    rulesOfThumb: [
      '**Never proxy multi-GB uploads through App Servers**—keep compute on the tiny Control Plane and stream raw bytes straight to Object Storage.',
      '**Always attach an S3 abort-incomplete-multipart lifecycle rule (24–72h)** or abandoned uploads will silently hoard terabytes of ghost storage.',
      '**Put tiny S3 pointers in queues, never video bytes**—keep SQS/Kafka payloads to bucket, key, and `video_id` under a few KB.',
      '**Pick SQS for competing worker pools; pick Kafka for multi-consumer replay** across transcoding, moderation, search, and analytics.',
    ],
    scaleBoundaries: [
      {
        lead: 'Single-region S3 ingest stalls for distant global creators',
        details: [
          'Uploading 10 GB across oceans over raw TCP suffers packet loss and throughput collapse even across parallel multipart connections.',
          'Terminate **QUIC/HTTP3** at nearby **edge ingest PoPs** (or **S3 Transfer Acceleration**) and backfill raw masters over private cloud backbone.',
        ],
      },
      {
        lead: 'Single-worker sequential encoding misses 4K turnaround targets',
        details: [
          'Transcoding a two-hour 4K HDR master on one host takes hours and risks spot-instance preemption halfway through the job.',
          'Split masters on 4-second **GOP keyframe** boundaries, encode segments concurrently across dozens of spot workers, then stitch **HLS/DASH** manifests.',
        ],
      },
      {
        lead: 'One linear queue breaks down on multi-stage media DAGs',
        details: [
          'Production uploads need parallel thumbnailing, captions, audio loudness, content moderation, and DRM packaging—not one flat encoding step.',
          'Graduate to a DAG orchestrator (**Temporal**, **AWS Step Functions**) or multi-consumer **Kafka** topics with priority lanes for live creators.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Corrupt poison-pill video crashes FFmpeg workers in an infinite loop',
        guardrail:
          'Cap `maxReceiveCount` at 3–5 retries routing to a **Dead-Letter Queue (DLQ)**, and enforce hard per-job FFmpeg wall-clock and memory timeouts.',
      },
      {
        failure: 'Abandoned multipart uploads silently hoard terabytes of invisible storage',
        guardrail:
          'Attach an **S3 Lifecycle rule** aborting incomplete multipart uploads after 24–72 hours and lock presigned URLs to strict byte-range limits.',
      },
      {
        failure: 'At-least-once queue redelivery double-encodes or corrupts live playback',
        guardrail:
          'Write **idempotent** outputs to deterministic S3 paths (`/{videoId}/{seg}.ts`), heartbeat SQS visibility timeouts, and guard SQL status with conditional updates.',
      },
    ],
    interviewQA: [
      {
        question: 'Why does proxying multi-GB uploads through ALB and App Servers kill your fleet?',
        shortAnswer:
          'Slow byte streams pin app workers, trip load-balancer idle timeouts, double egress bills, and starve millisecond browsing traffic.',
        keyPoints: [
          'Multi-minute mobile uploads tie up worker threads and buffers, causing health checks to fail and regular API calls to queue behind uploads.',
          'Routing gigabytes through ALB → App Server → NAT Gateway → S3 doubles cloud transfer bills while adding zero business value.',
          'Separating **Control Plane** (signed URLs) from **Data Plane** (direct **S3 Multipart**) lets Object Storage absorb massive bandwidth spikes natively.',
        ],
      },
      {
        question: 'How do you make a 10 GB upload resumable when a creator drops Wi-Fi halfway?',
        shortAnswer:
          'Split the file into 8–64 MB parts with S3 Multipart or TUS so clients retry only missing chunks, never byte zero.',
        keyPoints: [
          'Clients persist completed part numbers and **ETags** locally (or query the **TUS** server offset on reconnect) to skip finished chunks.',
          'Your API mints fresh short-lived presigned URLs only for remaining parts, while **S3 Lifecycle** rules purge permanently abandoned uploads after 48 hours.',
        ],
      },
      {
        question: 'Amazon SQS vs. Apache Kafka for upload pipelines—how do you choose?',
        shortAnswer:
          'Pick SQS for simple competing transcoders; pick Kafka when multiple independent services need to replay the same upload stream.',
        keyPoints: [
          '**SQS** gives per-message visibility timeouts, native **DLQ** routing, and near-zero broker operations for classic background encoding pools.',
          '**Kafka** preserves an ordered, replayable **event log**, letting encoding, moderation, search indexing, and analytics consume uploads independently.',
        ],
      },
      {
        question: 'A transcoder crashes 80% through a video—how do you prevent lost work or duplicates?',
        shortAnswer:
          'Let queue visibility timeouts trigger automatic retry, and design workers to be strictly idempotent with deterministic S3 output keys.',
        keyPoints: [
          'Healthy workers extend **SQS visibility timeouts** via heartbeats; when a host dies, the message automatically reappears for another worker.',
          'Deterministic output keys (`s3://media/{videoId}/{seg}_1080p.ts`) and conditional `PROCESSING→READY` SQL updates ensure retries overwrite identically.',
        ],
      },
    ],
    interviewSoundbite:
      'I split the **Control Plane** from the **Data Plane** so App Servers only mint **presigned S3 multipart URLs**. Browsers stream **10 MB resumable chunks** straight to S3, emitting tiny **SQS/Kafka** pointers for idempotent **FFmpeg** workers.',
  },

  // =========================================================================
  // L7 — BLOCKING BOT ATTACKS
  // =========================================================================
  L7: {
    missionId: 'L7',
    code: '07',
    title: 'Blocking Bot Attacks',
    subtitle: 'L3/L4 Anycast vs. L7 WAF, Rate Limiters & Load Shedding',
    pdfFilename: '07-blocking-bot-attacks.pdf',
    architectureFlow:
      'Internet ─> Anycast L3/L4 ─> Edge WAF ─> API Gateway (Redis Lua 429) ─> Private ALB ─> App Fleet',
    topologyDiagram: [
      '[L3/L4 Network]  Internet ──> Anycast Scrubbing (Cloudflare / Shield)',
      '                                    │ (Clean TCP/TLS)',
      '[L7 WAF Layer]                Edge WAF (SQLi, JA4/TLS, Challenges)',
      '                                    │ (CDN IP Allowlist + mTLS)',
      '[L7 Rate Limit]               API Gateway <──> Redis (Atomic Lua)',
      '                                │       │',
      '                       (429) <──┘       └──> Private ALB ──> App Fleet',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Redis Lua Token Bucket & HTTP 429',
      code: [
        "local r = redis.call('HMGET', KEYS[1], 't', 'ts') -- Redis Lua",
        'local tok = math.min(cap, (r[1] or cap) + (now - (r[2] or now)) * rate)',
        'if tok < 1 then return {0, math.ceil(1 / rate)} end',
        "redis.call('HSET', KEYS[1], 't', tok - 1, 'ts', now)",
        "redis.call('EXPIRE', KEYS[1], 60); return {1, tok - 1}",
        '-- On 0: HTTP/1.1 429 Too Many Requests | Retry-After: 4',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'The board collapses perimeter security into one API Gateway & WAF block between DNS and Load Balancer that filters all red attack traffic in one hop.',
      prodReality:
        'Real defense spans three layers: upstream Anycast L3/L4 scrubbing outside your VPC, Edge L7 WAF rules, and an API Gateway enforcing Redis Lua + local rate buckets.',
      biggestCaveat:
        'Keying authenticated limits by IP alone locks out entire offices (NAT) and mobile carriers (CGNAT), while a leaked origin IP lets bots bypass your WAF completely.',
    },
    straightAnswer: [
      {
        lead: 'An API Gateway cannot stop a volumetric L3/L4 DDoS flood',
        details: [
          'Myth: dropping **Nginx** or **AWS WAF** inside your VPC stops 500 Gbps floods. Reality: SYN/UDP floods clog upstream pipes before HTTP ever starts.',
          'Absorb **L3/L4 floods** outside your VPC with **Anycast** scrubbing (**Cloudflare**, **AWS Shield**); stop **L7 HTTP bots** at your **WAF** and **API Gateway**.',
        ],
      },
      {
        lead: 'Never key logged-in rate limits on IP address alone',
        details: [
          'Thousands of real employees behind one corporate **NAT** or shoppers on mobile **CGNAT** share a single IP, turning IP caps into mass customer lockouts.',
          'Key authenticated limits by `user_id`, `tenant_id`, or **API key**; reserve IP plus **JA4/TLS** fingerprints strictly for unauthenticated login and signup routes.',
        ],
      },
      {
        lead: 'Shed abusive load early with fast HTTP 429 and seal your origin IP',
        details: [
          'Rejecting a bot at the edge costs microseconds and kilobytes, whereas letting it reach **App Servers** burns CPU and exhausts **SQL** connection pools.',
          'Return `HTTP 429` with jittered `Retry-After` headers, and firewall your origin **ALB** to CDN/WAF traffic only so leaked IPs never bypass your shield.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Front DNS with Anycast scrubbing and lock origin security groups',
        details: [
          'Route public DNS through **Cloudflare**, **Fastly**, or **CloudFront + Shield**, allowlisting only edge IP ranges plus origin **mTLS** on your **ALB**.',
        ],
      },
      {
        lead: 'Roll out Edge WAF and bot-scoring rules in count-only mode first',
        details: [
          'Enable managed SQLi/XSS, bad-**ASN**, and **JA4/TLS** bot signatures in log-only mode for 48 hours to eliminate false positives before blocking.',
        ],
      },
      {
        lead: 'Enforce per-route, identity-keyed quotas via atomic Redis Lua scripts',
        details: [
          'Run **Token Bucket** or **Sliding Window** counters inside **Redis Lua** at **Envoy/Kong** keyed by `user_id`/API key, with tighter caps on login and search.',
        ],
      },
      {
        lead: 'Configure explicit fail-open vs. fail-closed fallbacks on the limiter',
        details: [
          'Set a 15–20 ms Redis timeout paired with an in-memory per-gateway fallback bucket so a Redis hiccup never causes total downtime or blind flooding.',
        ],
      },
      {
        lead: 'Add backend adaptive concurrency limits for stealth distributed bots',
        details: [
          'When residential-proxy botnets slip past edge rules, use **Envoy adaptive concurrency** on app tiers to shed low-priority calls fast with `HTTP 503`.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Token Bucket vs. Sliding Window Counter',
        whenItWins:
          'Token Bucket absorbs natural page-load bursts cleanly; Sliding Window stops 2x spikes across minute edges.',
        watchOut:
          'Token Bucket allows brief bursts through; exact Sliding Window Logs burn heavy Redis RAM per caller key.',
      },
      {
        option: 'Flat RPS Cap vs. Cost-Based Token Bucket',
        whenItWins:
          'Flat RPS suits uniform REST calls; Cost-Based buckets charge heavy GraphQL or search queries 50–500x more tokens.',
        watchOut:
          'Cost-Based limits need upfront query-cost estimation before execution so expensive payloads cannot slip in cheaply.',
      },
      {
        option: 'Edge Local Counters vs. Centralized Redis',
        whenItWins:
          'Local memory adds zero latency and survives Redis outages; central Redis enforces strict global billing or login caps.',
        watchOut:
          'Local counters allow up to Nx overage across N PoPs; cross-region Redis adds a painful RTT per call.',
      },
      {
        option: 'Fail-Open vs. Fail-Closed Rate Limiter',
        whenItWins:
          'Fail-open protects checkout uptime during Redis blips; fail-closed protects banking, SMS OTPs, and costly AI endpoints.',
        watchOut:
          'Fail-open exposes backends to floods if Redis crashes; fail-closed turns any limiter hiccup into 100% customer downtime.',
      },
    ],
    capacityMath: [
      'Blocking **200k bot RPS** at the **Edge WAF** (**2 ms** each) instead of **App/SQL** (**40 ms**) saves **20× compute** and spares **~7,600 CPU cores**.',
      'Storing **10M active Token Bucket keys** at **~64 bytes** each consumes just **~640 MB Redis RAM**, fitting inside one primary shard with room to spare.',
      'A **500 Gbps** L3/L4 flood overwhelms a **10 Gbps** VPC link **50× over**, requiring **Anycast** edges while **20 ms** Redis timeouts shield gateway threads.',
    ],
    rulesOfThumb: [
      '**Scrub L3/L4 floods at Anycast edges; rate-limit L7 bots at the gateway**—no single VPC firewall box stops both.',
      '**Never rate-limit authenticated users by IP alone**—corporate NAT and mobile CGNAT turn IP caps into self-inflicted enterprise lockouts.',
      '**If your origin IP leaks, your WAF is theater**—enforce CDN IP allowlists plus origin mTLS so direct-to-IP bots drop immediately.',
      '**Execute Redis read-check-decrement inside one atomic Lua script**—separate GET and INCR commands race under concurrent bot bursts.',
    ],
    scaleBoundaries: [
      {
        lead: 'Central Redis rate limiters choke past ~100k global RPS',
        details: [
          'Crossing regions to query one central **Redis** cluster adds tens of milliseconds per request and turns the limiter into a fragile bottleneck.',
          'Switch to **edge-local token batches** synced asynchronously across PoPs (~200 ms), trading tiny burst overage for sub-millisecond edge speed.',
        ],
      },
      {
        lead: 'Residential-proxy botnets defeat every static IP threshold',
        details: [
          'Modern scrapers rotate across millions of hijacked home IPs, firing one slow request per address to stay beneath every per-IP cap.',
          'Layer **JA4/TLS** fingerprinting, device attestation, non-intrusive proof-of-work challenges (**Turnstile**), and session-level behavioral scoring.',
        ],
      },
      {
        lead: 'Flat request-per-second caps fail when query costs vary 1000x',
        details: [
          'One uncached wildcard search or deep GraphQL query burns 500x more DB CPU than a profile lookup, bypassing naive count limits easily.',
          'Adopt **cost-based token buckets** deducting weighted query cost (or CPU-ms budgets) with priority tiers that protect paying tenants.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Leaked origin IP lets attackers bypass Cloudflare WAF and hit ALB directly',
        guardrail:
          'Lock origin security groups to CDN IP ranges, enforce origin **mTLS** (or a rotated secret header), and immediately rotate any leaked IP.',
      },
      {
        failure: 'Shared office NAT or mobile CGNAT trips IP cap, locking out real buyers',
        guardrail:
          'Key logged-in limits by `user_id`/API key, alert on tenant-grouped `429` spikes, and raise soft caps for verified enterprise ASNs.',
      },
      {
        failure: 'Rate-limiter Redis brownout either blocks real users or floods the DB',
        guardrail:
          'Cap Redis calls at a 20 ms timeout and fall back to a per-gateway in-memory **Token Bucket** sized to shield backend capacity.',
      },
    ],
    interviewQA: [
      {
        question: 'Can your API Gateway and AWS WAF stop a 500 Gbps volumetric DDoS flood?',
        shortAnswer:
          'No—volumetric L3/L4 floods saturate upstream network pipes long before packets ever reach your VPC or API Gateway.',
        keyPoints: [
          '**L3/L4 DDoS** (SYN floods, UDP amplification) must be absorbed across global **Anycast** scrubbing networks (**Cloudflare**, **AWS Shield**) with terabits of headroom.',
          'Your **WAF** and **API Gateway** defend **L7 HTTP**, blocking credential stuffing, scrapers, and abusive queries only after TLS terminates.',
        ],
      },
      {
        question: 'Why do IP-only rate limits break in production, and how should you key quotas?',
        shortAnswer:
          'Corporate NAT and mobile CGNAT share one public IP across thousands of real users, turning IP-only caps into mass lockouts.',
        keyPoints: [
          'Key authenticated routes by `user_id`, `tenant_id`, or **API key** so one noisy user never locks out an entire office or carrier.',
          'On unauthenticated login/signup routes, combine IP with **JA4/TLS** fingerprints and per-account lockout buckets to stop distributed credential stuffing.',
        ],
      },
      {
        question: 'Token Bucket vs. Sliding Window vs. Cost-Based buckets—when do you pick each?',
        shortAnswer:
          'Default to Token Bucket for normal API bursts, Sliding Window for strict boundary smoothing, and Cost-Based buckets for variable-cost queries.',
        keyPoints: [
          '**Token Bucket** stores only two fields (tokens + timestamp) and absorbs natural multi-call page loads cleanly in O(1) memory.',
          '**Sliding Window Counter** eliminates 2x minute-edge spikes; **Cost-Based buckets** charge weighted tokens when one GraphQL query equals 500 simple reads.',
        ],
      },
      {
        question: 'Should your rate limiter fail open or fail closed if Redis goes down?',
        shortAnswer:
          'Default to fail-open with a local in-memory fallback bucket for core UX, and fail-closed only on money, OTP, or costly AI routes.',
        keyPoints: [
          'Pure fail-closed turns a 30-second **Redis** failover into a 100% outage; pure fail-open leaves your SQL primary naked under a live flood.',
          'A 20 ms Redis timeout falling back to local per-node buckets preserves real users while capping worst-case blast radius cleanly.',
        ],
      },
    ],
    interviewSoundbite:
      'I defend from the outside in: **Anycast** absorbs **L3/L4 floods**, while **Edge WAF** plus **origin mTLS** seals the ALB. At the gateway, **identity-keyed Redis Lua** buckets shed bots fast with **HTTP 429** and local fallback.',
  },

  // =========================================================================
  // L8 — SPLITTING A GIANT DATABASE
  // =========================================================================
  L8: {
    missionId: 'L8',
    code: '08',
    title: 'Splitting a Giant Database',
    subtitle: 'Zero-Downtime Shard Migration, Routing, Replicas & OLTP vs. Warehouse',
    pdfFilename: '08-splitting-a-giant-database.pdf',
    architectureFlow:
      'App ─> Shard Router (Vitess/Citus/ProxySQL) ─> N Shards [Primary+Replicas] | CDC ─> Lakehouse',
    topologyDiagram: [
      'App ──> Shard Router [shard = ring.lookup(hash(user_id))]',
      '          ├─> Shard 1 (Primary) ──> Replica 1A / 1B',
      '          └─> Shard 2 (Primary) ──> Replica 2A / 2B',
      '          (1 request hits 1 shard; fleet traffic spans all N shards)',
      '',
      'OLTP Shards (point lookups) ──CDC/Kafka──> Warehouse/Lakehouse (scans)',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Shard Router Cutover & Vitess VSchema',
      code: [
        '// Vitess VSchema: route each user_id write to 1 OLTP shard',
        '"orders": {"column_vindexes":[{"column":"user_id","name":"xxhash"}]}',
        '// Router lookup + dual-write cutover (CDC/Kafka -> Lakehouse)',
        'shard = ring.lookup(hash(user_id))   // 1 request hits 1 shard',
        'if (migrating) write(legacyDb, row)  // dual-write until 0 drift',
        'write(shard.primary, row)            // WAL -> CDC -> Iceberg',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'The board bundles each shard and its read replicas into one Sharded DB node and lights both router wires simultaneously because fleet-wide traffic hits both shards.',
      prodReality:
        'Each shard is a separate Primary + Read Replicas cluster; the Shard Router computes ring.lookup(hash(user_id)) so every single request hits exactly one shard.',
      biggestCaveat:
        'Once sharded by user_id, querying any non-shard key (like all orders for merchant_id) triggers scatter-gather across every shard—where p99 equals your slowest shard (#1 regret).',
    },
    straightAnswer: [
      {
        lead: 'Sharding is NOT a config toggle—you literally create new databases',
        details: [
          'Myth: you toggle sharding on your old DB. Reality: no `ALTER TABLE ... SHARD` exists—each shard is a separate DB process with its own disk, WAL, and RAM.',
          'Real sharding needs three layers: `N` physical shard instances, a partition-key map, and a **Shard Router** (**Vitess VTGate**, **Citus**, **ProxySQL**, or app-side hash-ring library).',
        ],
      },
      {
        lead: 'Every shard still needs its own Read Replicas, and each request hits ONE shard',
        details: [
          'Sharding scales writes and disk, never single-node HA—one level down, every shard is its own **Primary + Read Replicas** mini-cluster for failover and local read offload.',
          'Routing runs `shard = ring.lookup(hash(user_id))`: each individual query hits ONE shard, even though aggregate traffic across your fleet lights every shard wire.',
        ],
      },
      {
        lead: 'Shard last—and never confuse 5 trillion analytical rows with OLTP shards',
        details: [
          'Exhaust indexing, archiving, and vertical scaling first; sharding breaks cross-shard joins and multi-row ACID transactions while adding permanent rebalancing overhead.',
          '5 trillion rows alone never mandates shards: high-concurrency point writes belong in **OLTP shards**, while cross-row analytical scans belong in a **Warehouse/Lakehouse** fed by **CDC**.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Pick the shard key first from your write and lookup access patterns',
        details: [
          'Choose a high-cardinality key present on every write (`user_id`, `tenant_id`) and reject skewed keys like `created_at` that create a hot shard on "today".',
        ],
      },
      {
        lead: 'Put a Shard Router in front of your legacy database',
        details: [
          'Ship **Vitess VTGate**, **Citus**, **ProxySQL**, or a smart hash-ring driver—your single biggest code change—initially routing 100% of queries to legacy.',
        ],
      },
      {
        lead: 'Keep the old DB as Shard 0 and enable dual-write or CDC',
        details: [
          'Provision new physical shard clusters (**Primary + Read Replicas**) and enable **dual-write** or **CDC** (**Debezium**, **VReplication**) so fresh writes land in both layouts.',
        ],
      },
      {
        lead: 'Backfill historical rows into target shards under strict IOPS throttling',
        details: [
          'Copy historical rows into the owning shard by partition key via throttled batches so legacy Primary disk IOPS and replication lag never melt.',
        ],
      },
      {
        lead: 'Verify per-shard checksums and flip live reads shard-by-shard',
        details: [
          'Run continuous row-count and column **checksum reconciliation** until drift is zero, validate shadow reads, then shift live reads through the router shard-by-shard.',
        ],
      },
      {
        lead: 'Flip writes to the router, hold reverse-CDC, then retire legacy',
        details: [
          'Cut write authority to the **Shard Router**, stream **reverse-CDC** briefly for instant rollback safety, then decommission the old Primary and Read Replica.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: '5T Rows: High-Concurrency OLTP Shards',
        whenItWins:
          'High-concurrency millisecond point reads and writes keyed by `user_id` on **DynamoDB**, **Cassandra**, **Citus**, or **Vitess**.',
        watchOut:
          'Scanning trillions of rows across shards triggers brutal **scatter-gather** latency that melts live transactional p99.',
      },
      {
        option: '5T Rows: Data Warehouse / Lakehouse',
        whenItWins:
          'Columnar analytical scans ("revenue by region last quarter") on **Snowflake**, **BigQuery**, **Redshift**, or **Iceberg + Athena**.',
        watchOut:
          'High per-query startup latency and poor row-level updates; never put a warehouse on a live user checkout path.',
      },
      {
        option: '5T Rows: Both (OLTP Shards + CDC → Lakehouse)',
        whenItWins:
          'CQRS-style split: OLTP shards stay source of truth while **CDC/Kafka** streams every mutation into a Warehouse/Lakehouse.',
        watchOut:
          'Adds async ETL lag and schema-drift upkeep; still strictly forbid ad-hoc BI scans against live OLTP shards.',
      },
      {
        option: 'Proxy Router (Vitess/Citus/ProxySQL) vs. App Ring',
        whenItWins:
          'Proxy routers keep polyglot services thin and centralize connection pooling; app-side rings shave 2–3 ms per hop.',
        watchOut:
          'Proxies add an HA tier to operate; app-side rings force every language SDK to track live topology updates.',
      },
    ],
    capacityMath: [
      'At **260 writes/s**, a **130 req/s** primary hits **2× overload**; **2 shards** cut per-primary write CPU in half (**130/s**), while **4 shards** leave **50%** headroom.',
      'Adding shard **#3** relocates only **1/3 (33%)** of keys under **consistent hashing**, versus **~67%** full-fleet churn with naive `hash(user_id) % N` modulo routing.',
      'Storing **5 trillion rows × 200 B** equals **1 PB** raw OLTP data, compressing to **~150 TB** in columnar **Iceberg Parquet** for fast Lakehouse scans.',
    ],
    rulesOfThumb: [
      '**5 trillion rows alone isn’t the deciding factor—write rate × access pattern is** (OLTP point lookups vs. columnar scans).',
      '**There is no ALTER TABLE SHARD flag**—you literally create N separate Primary+Replica DBs and place a Shard Router in front.',
      '**Never run analytics on live OLTP shards**—stream changes via CDC/Kafka into a Data Warehouse or Lakehouse instead.',
      '**Every query missing the shard key pays a scatter-gather tax** where p99 latency equals the slowest shard in your fleet.',
    ],
    scaleBoundaries: [
      {
        lead: '5 trillion rows demand lean OLTP shards plus a columnar Lakehouse',
        details: [
          'Keep **OLTP shards** compact with hot, recent transactional rows keyed by `user_id` so **B-Tree** or **LSM-Tree** indexes stay fast in memory.',
          'Stream all shard writes via **CDC + Kafka** into **Snowflake**, **BigQuery**, **Redshift**, or **Iceberg + Athena**, then archive/TTL cold OLTP rows.',
        ],
      },
      {
        lead: 'Celebrity hot partitions defeat even consistent hashing',
        details: [
          'Consistent hashing still maps every row for one viral `tenant_id` onto one shard, maxing one Primary’s CPU while 63 peers sit idle.',
          'Mitigate hot keys with **key salting** (0–9 suffix + fan-in read), dedicated **tenant-isolated shards**, or aggressive **Redis** caching upstream.',
        ],
      },
      {
        lead: 'Static hand-rolled sharding breaks when resharding 16 → 64 clusters',
        details: [
          'Manual hash-ring fleets force risky custom backfills and dual-write campaigns every time write QPS or storage capacity doubles.',
          'At extreme scale, adopt **Vitess** online shard-splitting, **CockroachDB/Spanner** Raft range splits, or **DynamoDB** auto-partitioning.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Querying a non-shard key ("orders by merchant_id") triggers scatter-gather across all shards',
        guardrail:
          'Project an async **CDC** lookup table sharded by `merchant_id` (or index search fields in **Elasticsearch**) so live OLTP stays single-shard.',
      },
      {
        failure: 'Silent dual-write failure creates undetectable row drift during shard migration',
        guardrail:
          'Run continuous idempotent per-shard **checksum reconciliation** against legacy rows and replay **CDC** diffs until drift hits strictly zero before cutover.',
      },
      {
        failure: 'One shard’s Primary crashes and takes 1/N of customers completely offline',
        guardrail:
          'Deploy every physical shard as a multi-AZ **Primary + Read Replicas** mini-cluster with fenced automated failover so no shard is ever a SPOF.',
      },
    ],
    interviewQA: [
      {
        question: 'Do I configure my old DB as sharded, or literally create new database instances?',
        shortAnswer:
          'You literally create new database instances—sharding is never a toggle you flip on an existing Postgres or MySQL primary.',
        keyPoints: [
          'There is no `ALTER TABLE ... SHARD` command; each shard is an independent DB process with its own storage, WAL, CPU, and RAM.',
          'You add a **Shard Router** (**Vitess VTGate**, **Citus**, **ProxySQL**, or smart driver), treat legacy as Shard 0, **dual-write/CDC**, backfill, checksum, then flip reads and writes.',
        ],
      },
      {
        question: 'Do shards still need read replicas, and how does routing work per request?',
        shortAnswer:
          'Yes—one level down, every shard runs Primary + Read Replicas, and each individual request routes to exactly ONE shard.',
        keyPoints: [
          'Sharding scales writes and storage, while per-shard **read replicas** provide HA failover when a shard Primary crashes and absorb shard-local read bursts.',
          'The **Shard Router** computes `shard = ring.lookup(hash(user_id))` so one request hits one shard; aggregate fleet traffic is why every shard stays active.',
        ],
      },
      {
        question: 'We have 5 trillion records—should we use sharded databases or a data warehouse?',
        shortAnswer:
          '5 trillion rows alone isn’t the deciding factor—write rate × access pattern decides: OLTP shards, a Warehouse/Lakehouse, or both.',
        keyPoints: [
          'High-concurrency point lookups/writes need **sharded OLTP** (**DynamoDB**, **Cassandra**, **Citus**, **Vitess**); cross-row analytical scans need **Snowflake**, **BigQuery**, **Redshift**, or **Iceberg + Athena**.',
          'When you need both, run two systems (CQRS-style): **OLTP shards** as source of truth streaming via **CDC/Kafka** into a **Lakehouse**—never scan live shards.',
        ],
      },
      {
        question: 'We sharded orders by user_id, and Product now wants "all orders for merchant_id"—what breaks?',
        shortAnswer:
          'Queries missing the shard key become scatter-gather calls hitting every shard, where p99 latency equals the slowest shard.',
        keyPoints: [
          'Fanning one query across 64 shards multiplies connection load 64x and turns one shard’s compaction pause into a fleet-wide timeout.',
          'Fix it by maintaining an async **CDC** global index table keyed by `merchant_id` or serving merchant dashboards from **Elasticsearch** or your **Lakehouse**.',
        ],
      },
    ],
    interviewSoundbite:
      'Sharding is never a flag—I spin up **N Primary+Replica clusters** behind a **Shard Router** and migrate via **dual-write, throttled backfill, and checksums**. OLTP stays single-shard on `user_id`, while **CDC** feeds a **Lakehouse** for analytical scans.',
  },

  // =========================================================================
  // L9 — SURVIVING CRASHES
  // =========================================================================
  L9: {
    missionId: 'L9',
    code: '09',
    title: 'Surviving Crashes',
    subtitle: 'Multi-AZ N+1 Redundancy, Circuit Breakers, Retries & Failover',
    pdfFilename: '09-surviving-crashes.pdf',
    architectureFlow:
      'Clients (Jitter + 10% Retry Cap) ─> 3-AZ Active-Active ALB & Apps ─> Sync DB + Raft Fencing',
    topologyDiagram: [
      'Clients (Jitter + 10% Retry Cap) ──> Multi-AZ Edge / Active-Active ALB',
      '  ├─ AZ-1: App Pool (60% peak) ─┐',
      '  ├─ AZ-2: App Pool (60% peak) ─┼─> DB Primary (Lease Epoch #42)',
      '  └─ AZ-3: App Pool (60% peak) ─┘      │ (Sync WAL)     ▲',
      '                                       ▼                │ Fence/STONITH',
      '     Raft/etcd Quorum (3-AZ) ─────> Standby DB (Promotes Epoch #43)',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Full-Jitter Retry Budget & Fencing SQL',
      code: [
        '// Client: Exponential Backoff + Full Jitter + 10% Retry Budget',
        'if (retryRatio() > 0.10) return degradedFallback() // cap storm',
        'sleep(rand(0, min(maxMs, baseMs * 2 ** attempt)))  // full jitter',
        '// DB Fencing Guard: reject deposed Primary writes (split-brain)',
        'UPDATE accounts SET bal = $1 WHERE epoch = $expected AND id = $2;',
        '-- 0 rows updated => stale leader epoch fenced; abort write',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'The board mirrors each tier into twin nodes plus an Auto-Healer Monitor and seamlessly reroutes traffic to the surviving twin when Chaos crashes a node.',
      prodReality:
        'Managed edges (Route 53, ALB, S3) are already multi-AZ; real HA runs 3-AZ Active-Active N+1 compute plus Raft/etcd quorum and fencing tokens on stateful databases.',
      biggestCaveat:
        'Failover is never zero-cost: probes take 5–30s, in-flight sockets drop, cold caches slam databases, and naive retries turn a 10% brownout into a 100% outage.',
    },
    straightAnswer: [
      {
        lead: 'Failover is NEVER zero-cost, and cold standbys silently rot',
        details: [
          'Myth: a backup server makes crashes invisible. Reality: health probes take 5–30s, in-flight requests abort, and cold caches slam surviving tiers on switchover.',
          'Idle **cold standbys** rot from config drift, expired certs, and missed migrations—run **3-AZ Active-Active N+1** under 60–65% peak load so every backup runs live.',
        ],
      },
      {
        lead: 'Unbounded retries turn small slowdowns into self-inflicted 100% outages',
        details: [
          'Three stacked services retrying 3x each multiply one slow request into **27 downstream calls**, burying a struggling dependency inside a permanent **retry storm**.',
          'Bound retries with **exponential backoff + full jitter** and a **10% retry budget**, and trip **circuit breakers** to serve degraded fallbacks instead of exhausting threads.',
        ],
      },
      {
        lead: 'Database failover without quorum and fencing causes split-brain corruption',
        details: [
          'A GC pause or network glitch makes a live Primary look dead; blindly promoting a standby leaves two leaders accepting conflicting writes (**split-brain**).',
          'Require **Raft/Paxos** majority quorum (**Patroni + etcd**, **RDS Multi-AZ**) plus **STONITH** or monotonic **fencing tokens** so storage rejects deposed leader writes.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Size 3-AZ Active-Active stateless fleets for instant N+1 headroom',
        details: [
          'Spread pods across **3 Availability Zones** under 60–65% peak load so two surviving zones absorb 100% QPS immediately—never rely on slow autoscaling mid-outage.',
        ],
      },
      {
        lead: 'Keep health probes shallow and enable load-balancer panic floors',
        details: [
          'Separate local **liveness** checks from **readiness** (never query SQL in liveness), and set **Envoy/ALB** panic floors (e.g., 50%) to stop cascading fleet ejections.',
        ],
      },
      {
        lead: 'Enforce deadlines, jittered backoff, retry budgets, and circuit breakers',
        details: [
          'Propagate strict deadlines, retry at one hop with **exponential backoff + full jitter** inside a **10% retry budget**, and wrap slow dependencies in **breakers**.',
        ],
      },
      {
        lead: 'Automate consensus-fenced database failover and guard cold caches',
        details: [
          'Run **RDS Multi-AZ**, **Aurora**, or **Patroni + etcd** with **STONITH/fencing tokens**, and pair **singleflight** with stale-while-revalidate to blunt post-failover cache misses.',
        ],
      },
      {
        lead: 'Alert on SLO error-budget burn and rehearse live GameDays quarterly',
        details: [
          'Page on user-facing **SLO burn rate** rather than noisy CPU spikes, and deliberately kill DB leaders and evacuate AZs in business-hours **GameDays**.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: '3-AZ Active-Active vs. Cold Standby',
        whenItWins:
          'Active-Active stays continuously warm at 50% headroom cost; cold standbys cut bills only for non-critical batch jobs.',
        watchOut:
          'Cold standbys silently rot from config drift and cold caches, routinely failing the exact night disaster hits.',
      },
      {
        option: 'Sync vs. Async Standby Replication',
        whenItWins:
          'Synchronous standby gives **RPO=0** zero committed data loss on failover; async protects normal write p99 speed.',
        watchOut:
          'Sync stalls writes whenever a standby lags; async drops recent un-replicated commits during abrupt Primary crashes.',
      },
      {
        option: 'Circuit Breaker vs. Deep Request Queue',
        whenItWins:
          'Circuit breakers shield caller threads and serve degraded fallbacks fast; short queues smooth sub-second micro-bursts.',
        watchOut:
          'Hair-trigger breakers shed recoverable traffic; deep queues push tail latency past client timeouts and trigger retries.',
      },
      {
        option: 'Retry Budget + Jitter vs. Fixed Retries',
        whenItWins:
          'A **10% retry budget** with full jitter heals transient blips without amplifying load across multi-hop call graphs.',
        watchOut:
          'Fixed per-hop retries multiply exponentially (3³ = 27x load) across services and lock recovering hosts in death spirals.',
      },
    ],
    capacityMath: [
      'Running **3-AZ Active-Active** at **≤65% peak** means losing **1 AZ** shifts load onto **2 survivors** at **97.5%** (`65% × 3/2`), avoiding **>100%** collapse.',
      'Jumping from **99.9%** (**43.8 min/mo** downtime) to **99.99%** (**4.38 min/mo**) cuts error budget **10×**, demanding automated **<30s** fenced failover over manual paging.',
      'Naive **3× retries** across **3 hops** amplify traffic **27×** (`3³`) during brownouts, whereas a **10% retry budget** caps total load increase at **1.1×**.',
    ],
    rulesOfThumb: [
      '**Failover is never zero-cost**—budget for 5–30s detection lag, dropped in-flight calls, and a cold-cache herd on surviving nodes.',
      '**An idle cold standby is a broken standby**—if it never serves live traffic or GameDay drills, assume config drift already killed it.',
      '**Never promote a database on timeouts alone**—without quorum consensus plus STONITH or fencing tokens, partitions create split-brain.',
      '**Cap retries at a 10% budget with full jitter at one hop only**—unbounded retries turn 10% brownouts into 100% outages.',
    ],
    scaleBoundaries: [
      {
        lead: 'Single-region Multi-AZ cannot survive a regional control-plane failure',
        details: [
          'Shared regional IAM, DNS control planes, or bad global deploys can knock out all three AZs inside one cloud region simultaneously.',
          'Above 99.99%, move to **multi-region active-active** with **Anycast/DNS** failover and **cell-based architectures** capping blast radius per cohort.',
        ],
      },
      {
        lead: 'Cold caches after regional failover unleash database thundering herds',
        details: [
          'Shifting 100% of a failed region’s traffic onto a peer region with a cold **Redis** cluster slams the database with cache misses.',
          'Pre-warm cross-region caches via async replication, collapse duplicate misses with **singleflight**, and shed optional widgets while caches refill.',
        ],
      },
      {
        lead: 'Chasing five nines (99.999%) explodes cost and freezes product velocity',
        details: [
          'Each extra nine cuts annual downtime 10x (52 min at 99.99% down to 5 min at 99.999%), demanding multi-region quorum complexity.',
          'Govern reliability with **SLO error budgets**: ship fast when budget is healthy, and freeze risky launches only when error burn spikes.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Synchronized retries create a retry storm that crushes a recovering service',
        guardrail:
          'Combine **exponential backoff + full jitter**, enforce a **10% retry budget**, and retry only at the outermost hop to stop amplification.',
      },
      {
        failure: 'Network partition promotes standby while old Primary keeps writing (split-brain)',
        guardrail:
          'Require **Raft/etcd** majority quorum before promotion and enforce monotonic **fencing tokens** or **STONITH** cutoffs on the deposed leader.',
      },
      {
        failure: 'Deep health probe queries SQL and makes Kubernetes/ALB eject every healthy pod',
        guardrail:
          'Keep liveness probes local and shallow, enable **LB panic-mode floors**, and serve **gracefully degraded** fallbacks when the database stalls.',
      },
    ],
    interviewQA: [
      {
        question: 'Why is failover never zero-cost, and why do cold standbys fail at 3 AM?',
        shortAnswer:
          'Failover adds detection lag, dropped in-flight calls, and cold-cache herds—and idle cold standbys silently rot from config drift.',
        keyPoints: [
          'Health checks wait 5–30 seconds to avoid flapping, active TCP sockets abort, and surviving zones absorb sudden cache misses while DNS drains.',
          'Cold standbys drift on secrets, OS patches, and schema migrations—run **3-AZ Active-Active** under 60–65% peak load so backups prove themselves continuously.',
        ],
      },
      {
        question: 'How do you stop split-brain when automatically promoting a database standby?',
        shortAnswer:
          'Require majority quorum consensus to elect the new leader, and block the old leader with monotonic fencing tokens or STONITH.',
        keyPoints: [
          'A long GC pause or asymmetric partition makes a live Primary look dead; simple heartbeat timers alone leave two leaders corrupting data.',
          '**Patroni + etcd** (or **RDS Multi-AZ**) holds a quorum lease while storage checks incrementing **fencing tokens** (epoch #) or **STONITH** cuts the old host.',
        ],
      },
      {
        question: 'Why can adding retries turn a minor 10% slowdown into a 100% outage?',
        shortAnswer:
          'Unbounded retries multiply traffic across every service hop, trapping overloaded dependencies inside a self-inflicted retry storm.',
        keyPoints: [
          'Three stacked microservices each retrying 3x turn one struggling request into **27 downstream calls** right when capacity is lowest.',
          'Stop the spiral using **exponential backoff + full jitter**, a **10% retry budget**, tight deadlines, and **circuit breakers** that fail fast.',
        ],
      },
      {
        question: 'How much spare capacity does 3-AZ N+1 need, and why can’t autoscaling save you?',
        shortAnswer:
          'Cap 3-AZ peak utilization at 60–65% because an AZ outage hits instantly while autoscaling takes minutes to boot and warm.',
        keyPoints: [
          'With **2 AZs**, surviving a zone loss requires 100% spare capacity (<45–50% peak); **3 AZs** halves spare headroom overhead to ~50%.',
          'Booting VMs, pulling container images, and warming pools takes 3–10 minutes—during which an under-provisioned fleet collapses under timeouts.',
        ],
      },
    ],
    interviewSoundbite:
      'Failover is never free, so I run **3-AZ Active-Active** at **≤65% peak** instead of rotting cold standbys. I stop **retry storms** with **full jitter + a 10% retry budget** and block **split-brain** via **quorum + fencing epochs**.',
  },
};
