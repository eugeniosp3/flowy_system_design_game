import type { LessonPlaybook } from '../types/game';

export const PLAYBOOKS_PART_3: Record<string, LessonPlaybook> = {
  // =========================================================================
  // B1 — BUILD YOUTUBE
  // =========================================================================
  'boss-youtube': {
    missionId: 'boss-youtube',
    code: 'B1',
    title: 'Build YouTube',
    subtitle: 'Media vs. Metadata Planes, Parallel DAG Encoding & Global CDN',
    pdfFilename: 'b1-build-youtube.pdf',
    architectureFlow:
      'Client → CDN/ISP Edge (UI & HLS/DASH) + API GW → Presigned S3 Multipart → DAG Transcoders | Metadata API → Redis → Sharded Vitess',
    topologyDiagram: [
      '[CONTROL]  Client ──> API GW ──> Metadata API ──> Redis ──> Vitess',
      '                         │             └─> Presigned S3 / Signed CDN',
      '[UPLOAD]   Client ──(TUS Multipart)──> Raw S3 Bucket',
      '                                          └─> Kafka ──> DAG Workers',
      '                                             (GOP Split + FFmpeg)',
      '[PLAYBACK] Client ──> ISP Edge (GGC) ──(5% miss)──> Origin Shield',
      '                                                       └─> HLS/DASH S3',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Parallel GOP HLS DAG & CloudFront Cookie',
      code: [
        '# 1. Parallel GOP-aligned HLS/DASH DAG (4s chunks on spot workers)',
        'chunks = gop_split(raw_s3, keyframe_sec=4)',
        'parallel_map(chunks, [4K, 1080p, 360p], encode_hls) -> s3://hls/vid/',
        'write_manifest("s3://hls/vid/manifest.m3u8"); mark_vitess("READY")',
        '# 2. Edge playback: verify CloudFront signed cookie (no origin hit)',
        'if (!verify_rsa(cookie["CloudFront-Signature"], policy)) return 403;',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'One Edge CDN, an Upload Chunker, two Transcoders, Object Storage, and a single Metadata Cache + Sharded DB serving all viewers and creators.',
      prodReality:
        'YouTube splits the Control Plane (sharded Vitess + memcache) from the Media Plane (resumable TUS straight to object storage, parallel GOP DAG clusters, and ISP-embedded caches).',
      biggestCaveat:
        'Never proxy gigabyte uploads or run FFmpeg inside stateless API servers—slow mobile uploads and CPU-bound video transcoding instantly exhaust app threads and starve playback APIs.',
    },
    straightAnswer: [
      {
        lead: 'Split Control Plane from Media Plane—never transcode in app servers',
        details: [
          'API servers handle tiny JSON metadata and mint **presigned S3/GCS URLs**; multi-gigabyte video uploads flow directly from clients into **Object Storage**.',
          'Encoding one 4K hour pins dozens of CPU cores, so running **FFmpeg** inside app servers immediately kills login, search, and playback p99.',
        ],
      },
      {
        lead: 'Split on GOP keyframes and transcode through a parallel DAG',
        details: [
          'Splitting raw video at **Group-of-Pictures (GOP)** keyframes lets hundreds of **spot or ASIC workers** encode `360p–4K` bitrates, audio, and thumbnails simultaneously.',
          'If a preemptible worker dies mid-job, only one 4-second **HLS/DASH segment** retries instead of restarting a multi-hour transcode from zero.',
        ],
      },
      {
        lead: 'Cache viral bytes inside ISPs and lock private clips with signed URLs',
        details: [
          'Because **5% of videos drive 80%+ of egress**, **ISP-embedded caches** (Google Global Cache / Open Connect style) serve hot chunks locally with zero transit fees.',
          'Private or paid videos never proxy through app servers; APIs check **Vitess ACLs** once and issue short-lived **CDN signed URLs/cookies**.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Authorize upload and mint resumable multipart URLs',
        details: [
          'Metadata API validates quotas, inserts a `PENDING` row in **sharded Vitess**, and returns **TUS / S3 Multipart** presigned URLs for 5–10 MB chunks.',
        ],
      },
      {
        lead: 'Dispatch parallel GOP DAG transcoding on upload completion',
        details: [
          'Upload completion fires a **Kafka** event; DAG workers split **GOP chunks**, transcode adaptive bitrates, extract audio, and run copyright scans concurrently.',
          'Workers write immutable 2–6 second segments plus `.m3u8`/`.mpd` manifests to **Object Storage**, then flip status to `READY` in **Vitess**.',
        ],
      },
      {
        lead: 'Gate private playback with edge-verified signed URLs',
        details: [
          'Public clips pull straight from **ISP edge caches**; private or paywalled streams require short-TTL **HMAC signed URLs/cookies** verified in microseconds at the CDN.',
        ],
      },
      {
        lead: 'Absorb regional long-tail misses through an Origin Shield',
        details: [
          'Route edge misses for cold catalog videos through a **regional origin shield** with **request collapsing** so Object Storage never absorbs duplicate fetches.',
        ],
      },
      {
        lead: 'Batch-aggregate viral view counts through Kafka windows',
        details: [
          'Playback heartbeats land in **Kafka**; stream workers filter bots, sum 5-second per-`video_id` windows, and flush single delta increments to **Vitess**.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Presigned Direct Upload',
        whenItWins: 'Multi-GB video files; zero API proxy bandwidth and effortless resume across flaky mobile networks.',
        watchOut: 'Enforce strict MIME, size, and TTL policies plus isolated post-upload codec and malware checks.',
      },
      {
        option: 'Parallel GOP DAG vs. Serial',
        whenItWins: 'Long 4K videos; shrinks hours of encoding to minutes on cheap spot workers with chunk-level retries.',
        watchOut: 'Adds keyframe-boundary alignment, DAG orchestration state, and manifest stitching complexity.',
      },
      {
        option: 'Eager vs. Lazy 4K/AV1 Encode',
        whenItWins: 'Pre-encode cheap `360p–1080p` immediately; lazily burn CPU on `4K`/`AV1` only after views pass a threshold.',
        watchOut: 'First viewer crossing the threshold briefly sees `1080p` until high-bitrate renditions finish.',
      },
      {
        option: 'CDN Signed URLs vs. App Proxy',
        whenItWins: 'Enforces private or paid video ACLs at edge wire speed with zero app-server bandwidth cost.',
        watchOut: 'Leaked URLs work until TTL expires; keep 5–15 min lifetimes with silent player token refresh.',
      },
    ],
    capacityMath: [
      '**Upload & Storage:** **500 hrs/min** (**720k hrs/day**) at **2 GB/hr** encoded across bitrates adds **1.44 PB/day** (**526 PB/yr**) to Object Storage.',
      '**Playback Egress:** **17.4M** concurrent streams at **5 Mbps** demand **87 Tbps**; a **95% ISP edge** hit rate drops origin traffic to **4.35 Tbps**.',
      '**Metadata vs. Media:** **5B views/day** (`~58k avg`, **175k peak QPS**) moves only **2.8 Gbps** of **2 KB** JSON—**30,000×** smaller than video egress.',
    ],
    rulesOfThumb: [
      '**Control Plane = KB, Media Plane = GB:** Keep video bytes permanently off API servers via presigned uploads and CDN delivery.',
      '**Encode cheap fast, encode expensive lazily:** Publish `360p–1080p` H.264 right away; encode `4K`/`AV1` only when views justify the CPU.',
      '**Never `UPDATE views = views + 1` in SQL:** Buffer viral counts in **Kafka** 5-second windows to slash DB writes **10,000×**.',
      '**Verify private streams at the edge:** Check ACLs once in the API, then let **CDN signed URLs/cookies** serve gigabytes directly.',
    ],
    scaleBoundaries: [
      {
        lead: 'Public cloud egress goes bankrupt under Zipf video skew',
        details: [
          'Paying cloud transit for petabytes daily breaks unit economics when **5% of videos drive 80%+ of global watch time**.',
          'Deploy **ISP-embedded edge appliances** (Google Global Cache / Open Connect style) inside local ISPs for sub-10ms playback and near-zero transit cost.',
        ],
      },
      {
        lead: 'Video metadata outgrows single-node MySQL primaries',
        details: [
          'Billions of videos, channels, and comments exceed single-host IOPS, disk capacity, and online schema-change limits.',
          'Shard horizontally across **Vitess** clusters by `video_id`/`channel_id`, fronting every shard with **Redis cache-aside** and read replicas.',
        ],
      },
      {
        lead: 'Software CPU transcoding cannot afford petabyte AV1 scale',
        details: [
          'At 500+ hours uploaded per minute, software AV1/VP9 transcoding burns massive data-center power and server fleets.',
          'Hyperscalers swap general CPUs for custom **Video Coding Unit ASICs**, slashing compute power while shrinking global egress bitrates by ~30%.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Creator drops Wi-Fi at 92% of a 10 GB upload',
        guardrail: 'Use **TUS / S3 Multipart** resumable uploads tracking per-part ETags so clients retry only missing 5–10 MB chunks.',
      },
      {
        failure: 'Malformed video crashes FFmpeg in an endless retry loop',
        guardrail: 'Run sandboxed decoder containers with strict CPU/RAM timeouts, max 3 chunk retries, and a **Dead-Letter Queue** notifying the creator.',
      },
      {
        failure: 'Viral premiere triggers a CDN miss storm against Object Storage',
        guardrail: 'Enable **request collapsing** and a **regional origin shield** so 50,000 simultaneous edge misses issue exactly one S3 fetch.',
      },
    ],
    interviewQA: [
      {
        question: 'Why must live transcoding and large uploads NEVER run inside app servers?',
        shortAnswer: 'Proxying gigabytes saturates app sockets, and CPU-bound FFmpeg jobs starve live metadata APIs within seconds.',
        keyPoints: [
          'Slow mobile uplinks pin HTTP threads for minutes; **presigned multipart URLs** send bytes straight to **Object Storage** with zero API hops.',
          'Async **Kafka + DAG worker fleets** scale independently on cheap spot hosts or ASICs without touching login or playback latency.',
        ],
      },
      {
        question: 'How does parallel GOP DAG transcoding cut 4K encoding from hours to minutes?',
        shortAnswer: 'Splitting raw footage on GOP keyframes lets hundreds of stateless workers encode segments and bitrates simultaneously.',
        keyPoints: [
          'Each 2–6 second **GOP chunk** decodes independently without neighboring frames, enabling clean scatter-gather across cheap preemptible workers.',
          'If a worker dies mid-encode, only one tiny chunk retries; completed chunks stitch directly into immutable **HLS/DASH** manifests.',
        ],
      },
      {
        question: 'How do you secure private or paywalled videos without proxying streams through APIs?',
        shortAnswer: 'Verify entitlements once in the Control Plane and mint short-lived CDN signed URLs or signed cookies.',
        keyPoints: [
          'The API checks permissions in **Vitess** and signs an `HMAC` token scoped to video path, short expiry (5–15 min), and optional session claims.',
          '**CDN edge nodes** verify the signature locally in microseconds and stream encrypted segments at wire speed without calling origin.',
        ],
      },
      {
        question: 'How do you count 50 million premiere views without locking a single Vitess row?',
        shortAnswer: 'Stream view pings into Kafka, aggregate per video in 5-second windows, and flush batched delta updates.',
        keyPoints: [
          'Direct `UPDATE videos SET views = views + 1` serializes on one row lock and stalls metadata writes across the shard.',
          'Stream processors deduplicate bots in memory and commit one batched delta per window, trading seconds of lag for **10,000× fewer writes**.',
        ],
      },
    ],
    interviewSoundbite:
      'Split the **Control Plane from the Media Plane** so video bytes never touch API servers. Upload straight to **S3 via resumable multipart**, transcode **GOP chunks in a parallel DAG**, and serve hot streams from **ISP edge caches** with signed cookies.',
  },

  // =========================================================================
  // B2 — BUILD META NEWS FEED
  // =========================================================================
  'boss-meta': {
    missionId: 'boss-meta',
    code: 'B2',
    title: 'Build Meta News Feed',
    subtitle: 'Hybrid Fan-Out, Celebrity Hot Keys & TAO Request Coalescing',
    pdfFilename: 'b2-build-meta-news-feed.pdf',
    architectureFlow:
      'Client → CDN + API GW → Feed Aggregator → Push Redis (post_ids) + Salted Pull Celeb Cache → L1/TAO → Sharded MySQL → CDC → ML Warehouse',
    topologyDiagram: [
      '[WRITE] Author ──> Post API ──> Sharded MySQL ──> CDC ──> Kafka ──> ML',
      '                      └─(<100k)──> Fan-Out Workers ──> Redis Timelines',
      '                                                        (post_id only)',
      '[READ]  Viewer ──> Feed Aggregator ──> Redis Timeline (Push IDs)',
      '                      ├─> Salted Celeb Cache (Pull >100k, key#0..#15)',
      '                      ├─> L1 App Cache + TAO ──> Hydrate + ACL Filter',
      '                      └─> ML Ranker ──> Cursor-Paginated Feed JSON',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Hybrid Fan-Out & Salted Celebrity Read',
      code: [
        'if author.followers > 100_000:  # Celebrity: pull & merge on read',
        '  for s in range(16): redis.lpush(f"celeb:{aid}#{s}", post_id)',
        'else:                           # Normal: push IDs to active feeds',
        '  for uid in active_followers: redis.lpush(f"feed:{uid}", post_id)',
        '# Read: pick random salt (#0..#15) to avoid melting one Redis shard',
        'hot = redis.lrange(f"celeb:{cid}#{randint(0, 15)}", 0, 19)  # merge',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'A Feed Load Balancer, stateless Feed Servers, a New Posts Queue, Fan-Out Workers, Timeline + Celebrity Caches, and one Sharded Social DB.',
      prodReality:
        'Meta runs Hybrid Fan-Out (push under ~100k–1M followers, pull above), stores only `post_id` timelines, hydrates via two-tier **TAO** caches, and streams **CDC** into ML warehouses.',
      biggestCaveat:
        'Caching full hydrated post JSON inside every follower timeline explodes Redis RAM by 20×, serves stale like counts, and leaks deleted or blocked posts until cache TTL expires.',
    },
    straightAnswer: [
      {
        lead: 'Use Hybrid Fan-Out: Push normal authors, Pull celebrities (~100k–1M+)',
        details: [
          '**Fan-out-on-write (Push)** precomputes Redis timelines for everyday authors so viewer reads stay fast at **O(1)** without fanning out DB queries.',
          '**Fan-out-on-read (Pull)** skips write fan-out above **~100k–1M followers**, merging celebrity posts at read time instead of queueing 100M Redis writes.',
        ],
      },
      {
        lead: 'Store only `post_id` tuples in timelines, never full hydrated JSON',
        details: [
          'Storing tiny `(post_id, ts)` references cuts timeline RAM **10–20×**, letting Redis hold millions of active user feeds affordably.',
          'Hydrating text, counts, and **live ACLs/blocklists** on read guarantees edits, deletes, and unblocks take effect immediately everywhere.',
        ],
      },
      {
        lead: 'Break celebrity hot keys with salting, L1 app caches, and TAO',
        details: [
          'Consistent hashing pins one viral post to a single Redis/DB shard, saturating its **NIC and single-threaded CPU** while sibling shards sit idle.',
          'Replicate hot keys across salted suffixes (`post:99#0..#15`), add **5–10s in-process L1 caches**, and coalesce misses in **TAO**.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Commit the post durably and stream CDC for fan-out and ML',
        details: [
          'Post API writes once to **sharded MySQL** (via TAO) and publishes to **Kafka**; **Debezium CDC** mirrors writes into the **ML ranking warehouse**.',
        ],
      },
      {
        lead: 'Branch on follower count to cap write amplification',
        details: [
          'Authors below **~100k–1M followers** enter push queues; workers append `(post_id, ts)` to **active** followers’ Redis timelines, skipping dormant users.',
        ],
      },
      {
        lead: 'Merge push timelines with pulled celebrity caches on feed open',
        details: [
          'Feed Aggregator reads the viewer’s prebuilt **Redis `post_id` list**, pulls recent IDs from followed celebrities’ **salted caches**, and merges candidates.',
        ],
      },
      {
        lead: 'Hydrate via L1/TAO and enforce fail-closed privacy filters',
        details: [
          'Aggregator batch-fetches post bodies and author profiles through **L1 cache + TAO**, stripping deleted, muted, blocked, or unauthorized **friends-only** posts.',
        ],
      },
      {
        lead: 'Score candidates in ML Ranker and return cursor pages',
        details: [
          'Pass candidate IDs plus online features to the **ML ranker** (trained offline from CDC engagement logs), returning stable **cursor-paginated** JSON while CDN serves media.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Push (Fan-Out on Write)',
        whenItWins: 'Normal accounts under ~100k followers; sub-20ms O(1) timeline reads from prebuilt Redis lists.',
        watchOut: 'Catastrophic write amplification for celebrities; wastes RAM pushing posts to dormant accounts.',
      },
      {
        option: 'Pull (Fan-Out on Read)',
        whenItWins: 'Celebrities above ~100k–1M followers; single write on publish and instant unfollow reflection.',
        watchOut: 'Expensive read fan-in if a viewer follows thousands of active pull-only accounts simultaneously.',
      },
      {
        option: 'ID-Only vs. Hydrated Timeline',
        whenItWins: 'Shrinks timeline memory 10–20×; guarantees instant deletes, fresh edits, and live privacy ACLs.',
        watchOut: 'Requires one batched hydration hop through L1 cache and **TAO** before ranking and rendering.',
      },
      {
        option: 'Key Salting + L1 App Cache',
        whenItWins: 'Spreads viral reads across `N` Redis shards and absorbs million-QPS spikes inside app RAM.',
        watchOut: 'Introduces 5–10s staleness across copies and requires automated hot-key detection telemetry.',
      },
    ],
    capacityMath: [
      '**ID-Only RAM:** **500M** timelines × **200** ZSET `(post_id, ts)` entries (**~100 B**) need **10 TB** Redis RAM vs. **200 TB** (**20×**) for **2 KB** JSON.',
      '**Fan-Out Amplification:** Pushing a **100M-follower** post at **500k writes/s** stalls queues for **200s**; capping push at **100k followers** finishes in **200ms**.',
      '**Read QPS & Salting:** **1B DAU** × **10 opens/day** drives **116k avg** (**350k peak QPS**); **16× salting** splits an **800k QPS** viral key to **50k/shard**.',
    ],
    rulesOfThumb: [
      '**Never push for celebrities:** Above **~100k–1M followers**, flip dynamically to pull-on-read or fan-out queues will melt.',
      '**Timelines hold IDs, not JSON:** Store `post_id` lists in Redis and hydrate bodies, counts, and ACLs fresh on read.',
      '**One hot key defeats sharding:** Adding 100 shards does nothing if one post hits one shard—use **salting + L1 cache**.',
      '**Keep ML training off OLTP:** Stream posts and clicks via **CDC → Kafka → Warehouse** to train rankers asynchronously.',
    ],
    scaleBoundaries: [
      {
        lead: 'Accounts cross the celebrity threshold overnight during viral spikes',
        details: [
          'Static celebrity flags break the moment a normal user goes viral and queues tens of millions of push fan-out jobs.',
          'Promote accounts dynamically past **~100k–1M followers** (or high post velocity) into pull mode with zero publish downtime.',
        ],
      },
      {
        lead: 'Hydrating 50 posts per scroll multiplies social-graph queries',
        details: [
          'Resolving authors, reactions, and comment counts per feed load fires millions of tiny point queries at sharded MySQL.',
          'Meta’s **TAO** puts a two-tier leader/follower cache over sharded MySQL, absorbing **99%+ of graph reads** and coalescing duplicate misses.',
        ],
      },
      {
        lead: 'ML ranking pipelines destroy live OLTP databases if queried directly',
        details: [
          'Training deep ranking models or computing user-affinity aggregates over production MySQL shards wrecks buffer pools and scroll p99.',
          'Stream mutations and engagement logs via **CDC → Kafka → Lakehouse**, then publish compact features back to low-latency online feature stores.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Mega-celebrity enters push fan-out and saturates queue workers',
        guardrail: 'Enforce the dynamic **~100k–1M pull cutoff** at publish time, skip inactive followers, and cap per-event work inside workers.',
      },
      {
        failure: 'Viral celebrity hot key melts one Redis or MySQL shard',
        guardrail: 'Auto-detect hot keys, replicate under salted suffixes (`post:id#0..#15`), add **5s app L1 cache**, and coalesce misses via **singleflight**.',
      },
      {
        failure: 'Shared cache leaks a friends-only or blocked user’s post',
        guardrail: 'Store only `post_id` in timelines, attach audience policy metadata to posts, and run a **fail-closed per-viewer ACL filter** before ranking.',
      },
    ],
    interviewQA: [
      {
        question: 'How does Hybrid Fan-Out work, and where do you draw the Push vs. Pull line?',
        shortAnswer: 'Push posts to follower Redis timelines for normal users, but pull at read time once authors cross ~100k–1M followers.',
        keyPoints: [
          'Pushing a 100M-follower post floods queues for minutes and burns RAM on dormant users; Pull keeps publishing to **one durable write**.',
          'On feed load, the aggregator fetches the viewer’s prebuilt push list, pulls recent posts from followed celebrities, and merges both sets.',
        ],
      },
      {
        question: 'How does one celebrity hot key melt a sharded Redis cluster, and how do you stop it?',
        shortAnswer: 'Consistent hashing routes every request for that key to one shard; neutralize it with key salting and local L1 caches.',
        keyPoints: [
          'Replicate hot keys across `N` salted copies (`post:42#0..#15`) so feed servers read random suffixes and spread load evenly across shards.',
          'Layer a **5–10s in-process L1 cache** on app servers plus **TAO/singleflight coalescing** so 100k concurrent misses trigger one DB query.',
        ],
      },
      {
        question: 'Why do timeline caches store `post_id`s instead of full hydrated post JSON?',
        shortAnswer: 'ID-only timelines slash Redis memory 10–20× and eliminate stale edits, stale counts, and privacy leaks across copies.',
        keyPoints: [
          'Duplicating 2 KB JSON across 500k follower timelines wastes gigabytes and makes deleting or editing one post an O(N) nightmare.',
          'Hydrating from one canonical **TAO/cache object** at read time guarantees immediate deletions and live per-viewer **blocklist and ACL checks**.',
        ],
      },
      {
        question: 'How do you power ML feed ranking without overloading production social databases?',
        shortAnswer: 'Stream posts and engagement events through CDC and Kafka into a warehouse for offline training, serving features from online stores.',
        keyPoints: [
          '**Debezium CDC** tails MySQL binlogs asynchronously so feature backfills and model training never scan live OLTP shards.',
          'Offline jobs train ranking weights in the **warehouse**, while online feature stores (Redis/RocksDB) score candidate IDs within a 50ms budget.',
        ],
      },
    ],
    interviewSoundbite:
      'Use **Hybrid Fan-Out**: push only **`post_id`s** to Redis timelines for normal authors, and **pull-merge celebrities** above 100k followers at read time. Break hot keys with **16× salting plus L1 caches**, then hydrate fresh bodies and **fail-closed ACLs** via TAO.',
  },

  // =========================================================================
  // B3 — BUILD WHATSAPP
  // =========================================================================
  'boss-whatsapp': {
    missionId: 'boss-whatsapp',
    code: 'B3',
    title: 'Build WhatsApp',
    subtitle: 'Stateful WebSockets, Offline Queues, E2E Encryption & Media Plane',
    pdfFilename: 'b3-build-whatsapp.pdf',
    architectureFlow:
      'Client → L4 NLB (Sticky TCP) → Stateful WS Gateways ↔ Redis/Erlang Session Map → Router → ScyllaDB / Offline Queue + APNs | Media → S3 + CDN',
    topologyDiagram: [
      '[LIVE]  Alice ──> L4 NLB ──> WS GW-A ──> Redis/Erlang Session Map',
      '                                │          (user_id -> gw_node)',
      '                                ├─(online gRPC)──> WS GW-B ──> Bob',
      '                                └─(offline)──> Offline Queue + APNs/FCM',
      '[STORE] WS GW ──> ScyllaDB / Ephemeral Inbox (chat_id, seq_id)',
      '[MEDIA] Alice ──(E2E AES Blob)──> Presigned S3 ──> CDN ──> Bob',
      '        (Only E2E ciphertext + CDN pointer crosses chat WebSocket)',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Per-Chat Seq Upsert & Gateway Route',
      code: [
        'seq_id = sql("INSERT INTO chat_seq VALUES($1,1) ON CONFLICT(cid) "',
        '  "DO UPDATE SET seq_id = chat_seq.seq_id + 1 RETURNING seq_id")',
        'save_msg(cid, seq_id, client_msg_id, ciphertext)  # dedupe + ACK',
        'gw = redis.hget(f"conn:{to_uid}", "gw_node")      # live socket',
        'if gw and grpc_send(gw, to_uid, seq_id, ciphertext): return "LIVE"',
        'offline_q.push(to_uid, seq_id, ciphertext); send_apns_fcm(to_uid)',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'Two Live Chat WebSocket nodes, an Online Presence Cache, an Offline Queue, Encrypted Media Storage + CDN, and one Sharded Message DB.',
      prodReality:
        'Millions of persistent TCP sockets terminate via L4 NLBs on tuned **Erlang/BEAM** or Go gateways backed by a distributed session registry, per-device offline queues, and off-band media.',
      biggestCaveat:
        'WebSocket gateways hold live stateful connections—crashing or restarting one node triggers a 500k-client reconnect storm unless you drain slowly and enforce jittered client backoff.',
    },
    straightAnswer: [
      {
        lead: 'Never poll HTTP for chat—hold sticky WebSockets behind an L4 NLB',
        details: [
          'HTTP polling burns phone batteries, floods L7 proxies with millions of empty `200 OK` checks, and adds seconds of lag.',
          'Persistent **WebSockets** via an **L4 Load Balancer** send 2-byte frames in <50ms and scale to **500k–1M sockets per tuned node** (RAM/FD bound).',
        ],
      },
      {
        lead: 'Route live sockets via a session registry and order with monotonic IDs',
        details: [
          'Gateways register `user_id → gw_node` in a **Redis or Erlang registry** with heartbeat TTLs so cross-node messages hop directly via RPC.',
          'Device clocks skew wildly, so assign **Snowflake or per-conversation monotonic `seq_id`s** to guarantee identical order and clean gap detection.',
        ],
      },
      {
        lead: 'Trade ephemeral store-and-forward vs. LSM history, and accept E2E search limits',
        details: [
          'Ephemeral **store-and-forward** deletes ciphertext after delivery ACK; persistent chat (Slack/Discord) appends into **LSM-tree ScyllaDB/Cassandra** by `(chat_id, seq_id)`.',
          'True **Signal E2E encryption** hides message plaintext from servers, making **server-side full-text search impossible**—search must run on local device indexes.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Terminate persistent WebSockets on L4 NLB and register session',
        details: [
          'Client authenticates over TLS to a **WebSocket Gateway**, which writes `user_id:device_id → gw_node` into **Redis/Erlang** and refreshes heartbeats.',
        ],
      },
      {
        lead: 'Assign sequence ID, persist durably, and send single-check ACK',
        details: [
          'Router deduplicates `client_msg_id`, stamps a **Snowflake / per-chat monotonic `seq_id`**, appends to **ScyllaDB** (or ephemeral inbox), and ACKs the sender.',
        ],
      },
      {
        lead: 'Deliver live via cross-node RPC or park in offline queue + push',
        details: [
          'Online lookup forwards ciphertext over internal **gRPC/Erlang RPC** to Bob’s gateway for a double-check delivery receipt.',
          'Offline lookup (or failed RPC) queues ciphertext in Bob’s **offline inbox** and triggers an **APNs/FCM push wake-up**.',
        ],
      },
      {
        lead: 'Drain offline queues in strict sequence order on reconnect',
        details: [
          'Reconnecting devices send `last_acked_seq_id`; the gateway streams missed messages in strict order and deletes ephemeral copies once ACKed.',
        ],
      },
      {
        lead: 'Upload encrypted media off-band via presigned S3 and CDN',
        details: [
          'Sender encrypts media locally with a one-time **AES-256 key**, uploads via **presigned URL**, and sends only the **CDN link + key + hash** over chat.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'WebSockets vs. HTTP Polling',
        whenItWins: 'Sub-50ms bidirectional chat and tiny frames; cuts mobile battery drain and 95% of proxy CPU.',
        watchOut: 'Stateful sockets complicate deploys; requires gradual connection draining and jittered reconnects.',
      },
      {
        option: 'Ephemeral vs. LSM Cloud Store',
        whenItWins: 'Store-and-forward minimizes DB footprint and breach risk; **ScyllaDB/Cassandra** powers persistent cloud history.',
        watchOut: 'Ephemeral pushes backup onto phones; LSM-trees add read amplification and compaction tuning.',
      },
      {
        option: 'Per-Chat Seq vs. Snowflake ID',
        whenItWins: 'Monotonic per-chat sequence spots exact dropped messages (`41 → 43`) with zero clock-skew drift.',
        watchOut: 'Per-chat counters serialize writes per room; **Snowflake** scales lock-free with approximate order.',
      },
      {
        option: 'E2E Encryption vs. Cloud Search',
        whenItWins: 'Zero-knowledge privacy: server breaches expose only routing headers, never plaintext conversations.',
        watchOut: 'Kills server-side full-text search and spam scanning; clients must maintain local encrypted FTS indexes.',
      },
    ],
    capacityMath: [
      '**Gateway Fleet:** **100M** live sockets at **500k/node** need **200** Erlang/Go gateways (~**8 GB** socket RAM/node at **16 KB/conn**; **300** with headroom).',
      '**Message & Registry:** **100B msgs/day** = **1.16M avg** (**3.5M peak msg/s**); **100M** `conn:<uid>` entries at **64 B** take just **6.4 GB** Redis RAM.',
      '**Text vs. Media:** **100B** texts/day (**200 B**) = **20 TB/day** (pruned on ACK), while **5B** encrypted photos (**200 KB**) push **1 PB/day** to S3/CDN.',
    ],
    rulesOfThumb: [
      '**Never HTTP-poll chat:** Polling wastes 99% of calls returning empty arrays; hold **WebSockets** behind an **L4 NLB**.',
      '**Size gateways by RAM and FDs:** One tuned Erlang/Go node holds **500k–1M sockets** long before maxing CPU.',
      '**E2E encryption kills server search:** Servers only hold opaque ciphertext, so full-text search runs exclusively on local phone indexes.',
      '**Keep blobs off chat sockets:** Encrypt media locally, upload via **presigned S3 + CDN**, and chat only a 200-byte pointer.',
    ],
    scaleBoundaries: [
      {
        lead: 'Large group chats multiply cross-gateway fan-out work',
        details: [
          'One message in a 1,000-member group requires 999 registry lookups, cross-gateway RPC hops, and separate offline queue writes.',
          'Cap group sizes, batch deliveries per destination gateway, and use **Signal Sender Keys** so phones encrypt once per group.',
        ],
      },
      {
        lead: 'Global presence broadcasts create an O(N²) network storm',
        details: [
          'Pushing online/offline transitions to every contact whenever cellular radios flap drowns gateways faster than real text messages.',
          'Load **last-seen** lazily only when opening a chat, debounce brief disconnects (15–30s), and throttle heartbeat writes.',
        ],
      },
      {
        lead: 'Multi-device linking breaks single-copy ephemeral deletion',
        details: [
          'Linking phones, laptops, and tablets requires independent E2E Double Ratchet sessions because companion devices reconnect asynchronously.',
          'Senders fan out encrypted copies per linked `device_id`, and servers retain per-device offline queues up to a 30-day TTL.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'WebSocket gateway crashes and 500k phones reconnect at once',
        guardrail: 'Enforce **exponential backoff with random jitter** on clients, rate-limit auth bursts, and drain rolling deploys over 5–10 minutes.',
      },
      {
        failure: 'Stale Redis/Erlang session entry routes frames to a dead node',
        guardrail: 'Expire sessions via **short TTL heartbeats**, retry failed RPC once, and immediately fall back to the durable **offline queue**.',
      },
      {
        failure: 'Flaky LTE networks cause duplicate sends or scrambled chat order',
        guardrail: 'Deduplicate with a client-generated `client_msg_id` and sort threads strictly by server-assigned **per-chat monotonic `seq_id`**.',
      },
    ],
    interviewQA: [
      {
        question: 'Why must you NEVER use HTTP polling for a chat system like WhatsApp?',
        shortAnswer: 'Polling generates billions of empty HTTP requests per minute, draining batteries, melting L7 proxies, and adding multi-second lag.',
        keyPoints: [
          '100M online users polling every 2 seconds forces **50M QPS** of TLS and HTTP header parsing mostly returning empty `200 OK` bodies.',
          'Persistent **WebSockets** via an **L4 NLB** deliver frames in <50ms with 2-byte overhead and pack 500k–1M connections per tuned node.',
        ],
      },
      {
        question: 'How does Alice’s gateway route messages to Bob online or offline?',
        shortAnswer: 'Query the Redis/Erlang session map for live cross-node RPC delivery, falling back to an offline queue plus APNs/FCM push.',
        keyPoints: [
          'Online devices register `user_id → gw_node` with heartbeat TTLs so Alice’s gateway forwards directly over internal **gRPC/Erlang RPC**.',
          'If Bob is offline or RPC fails, ciphertext persists in Bob’s **offline inbox**, fires an **APNs/FCM wake-up**, and drains in `seq_id` order.',
        ],
      },
      {
        question: 'How does E2E encryption impact server-side search and media attachments?',
        shortAnswer: 'Servers see only routing headers and ciphertext, so full-text search runs locally on devices and media uploads encrypted off-band.',
        keyPoints: [
          'With the **Signal Double Ratchet**, servers lack decryption keys, making cloud indexing impossible; phones search local encrypted SQLite/FTS tables.',
          'Photos/videos encrypt locally with AES-256, upload via **presigned S3 + CDN**, and send only a tiny URL + key pointer over chat.',
        ],
      },
      {
        question: 'When should chat use LSM-tree storage (ScyllaDB/Cassandra) vs. ephemeral store-and-forward?',
        shortAnswer: 'Use ephemeral store-and-forward for privacy-first phone-owned history; use LSM-trees when multi-device cloud chat history is mandatory.',
        keyPoints: [
          'Ephemeral queues delete ciphertext immediately after delivery ACKs, slashing disk bills and minimizing server breach blast radius.',
          'Persistent cloud chat (Slack/Discord) is append-heavy, fitting **ScyllaDB/Cassandra LSM-trees** partitioned by `(chat_id, seq_id)` for fast sequential writes.',
        ],
      },
    ],
    interviewSoundbite:
      'Hold **sticky WebSockets behind an L4 NLB**, stamp every message with a **per-chat monotonic `seq_id`**, and route via a **Redis session registry** with an **offline queue + APNs/FCM fallback**. Encrypt media off-band to **S3/CDN**, knowing E2E forces **local device search**.',
  },

  // =========================================================================
  // B4 — BUILD STRIPE
  // =========================================================================
  'boss-stripe': {
    missionId: 'boss-stripe',
    code: 'B4',
    title: 'Build Stripe',
    subtitle: 'Double-Entry Ledger, Idempotency Keys, Strong ACID & Outbox',
    pdfFilename: 'b4-build-stripe.pdf',
    architectureFlow:
      'Merchant (Idempotency-Key) → API GW → Payment API (State Machine) → Sync Multi-AZ Postgres (Ledger + Outbox) → CDC/Kafka → Webhooks & Card Rails',
    topologyDiagram: [
      'Merchant ──(Idempotency-Key)──> API GW ──> Payment API ──> Card Rails',
      '                                              │         (no DB lock)',
      '                    ┌─────────────────────────┘ (1 ACID Tx: Idemp Key',
      '                    │                            + Ledger + Outbox)',
      '                    └─> Primary Postgres ──(Sync WAL, RPO=0)──> AZ-B',
      '                           │ (Debezium CDC tails Outbox)',
      '                           └─> Kafka ──> Webhook Workers (HMAC+Retry)',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Postgres Idempotency, Ledger & Outbox SQL',
      code: [
        'BEGIN; -- Sync Multi-AZ WAL (RPO=0); call Visa OUTSIDE this lock',
        'INSERT INTO idempotency_keys(m_id, key, hash) VALUES($1,$2,$3)',
        '  ON CONFLICT (m_id, key) DO NOTHING RETURNING key; -- null = replay',
        'INSERT INTO ledger_entries(tx_id, acct, cents) VALUES',
        "  ($4, 'buyer', -5000), ($4, 'merchant', +4850), ($4, 'fee', +150);",
        'INSERT INTO outbox_events(tx_id, event) VALUES($4,$5); COMMIT;',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'Idempotency Gateways, redundant Checkout LBs, Payment Servers, two Sync Payment SQL nodes, an Analytics Replica, and a Webhook Queue.',
      prodReality:
        'Stripe pairs a **Postgres unique `Idempotency-Key`**, an immutable **double-entry ledger**, **sync multi-AZ WAL (RPO = 0)**, a **Transactional Outbox + CDC**, and external card-rail state machines.',
      biggestCaveat:
        'Never hold a Postgres transaction open while calling Visa/Mastercard over the network—slow issuer timeouts will lock DB connections and freeze checkouts across every merchant.',
    },
    straightAnswer: [
      {
        lead: 'Use an immutable double-entry ledger, NEVER eventual-consistency NoSQL',
        details: [
          'Never store balances in **AP/eventual-consistency NoSQL** or mutate `balance = balance - 50`—lagging replicas allow concurrent double-spending and silent drift.',
          'Every payment appends immutable balanced **debit and credit** rows summing strictly to zero; refunds and chargebacks append reversing entries.',
        ],
      },
      {
        lead: 'Enforce `Idempotency-Key` atomically inside the Postgres ledger commit',
        details: [
          'Merchants retry after timeouts; enforce `(merchant_id, idempotency_key)` with a **Postgres `UNIQUE` constraint** in the exact ACID transaction as the ledger row.',
          'Redis alone can evict keys or lose recent writes on failover—relying on it for payment idempotency causes catastrophic **double charges**.',
        ],
      },
      {
        lead: 'Use Sync Multi-AZ (RPO = 0) and Transactional Outbox—never dual-write',
        details: [
          'Commit ledger writes with **synchronous multi-AZ replication (RPO = 0)** so losing a data center never deletes an acknowledged charge.',
          'Never write to Postgres and then call `kafka.send()` in app code; insert into an **Outbox table** atomically and relay via **CDC**.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Lock and validate `Idempotency-Key` inside a Postgres ACID transaction',
        details: [
          'Insert `(merchant_id, idempotency_key, request_hash)` in **Postgres**; replay saved results on exact retry, or fail `409` if payload parameters mismatch.',
        ],
      },
      {
        lead: 'Commit pending charge, double-entry rows, and Outbox atomically',
        details: [
          'Write `PENDING` state, balanced **debit/credit journal lines**, and an **Outbox event** in one **sync multi-AZ (RPO = 0)** commit before external HTTP calls.',
        ],
      },
      {
        lead: 'Call card networks lock-free via a compare-and-swap state machine',
        details: [
          'Release DB locks, call **Visa/Mastercard** with a processor idempotency token, then advance state (`PENDING → CAPTURED/FAILED`) via atomic compare-and-swap.',
        ],
      },
      {
        lead: 'Relay Outbox via CDC and deliver HMAC-signed webhooks with backoff',
        details: [
          '**Debezium CDC** streams Outbox rows to **Kafka**; webhook workers attach `HMAC-SHA256` + timestamp signatures and retry failures with **exponential backoff**.',
        ],
      },
      {
        lead: 'Run automated nightly three-way bank settlement reconciliation',
        details: [
          'Batch jobs diff Stripe’s **internal ledger**, card processor capture logs, and actual **bank settlement files**, paging on-call on a one-cent mismatch.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'ACID Postgres vs. AP NoSQL',
        whenItWins: 'Strict ACID prevents double-spending and guarantees mathematical debit-credit conservation on every transfer.',
        watchOut: 'Lower single-node write cap; shard by `merchant_id` or adopt distributed SQL (Spanner/CockroachDB) at scale.',
      },
      {
        option: 'Postgres Idempotency vs. Redis',
        whenItWins: 'Atomic with the ledger row; survives restarts and failovers without risking duplicate customer captures.',
        watchOut: 'Adds unique-index write cost and requires comparing request hashes plus scheduled key pruning.',
      },
      {
        option: 'Transactional Outbox vs. Dual-Write',
        whenItWins: 'Eliminates split-brain where Postgres commits but Kafka/webhook dispatch crashes before sending.',
        watchOut: 'Delivers at-least-once; merchant webhook handlers and payout workers must deduplicate by `event_id`.',
      },
      {
        option: 'Sync Multi-AZ vs. Async Replica',
        whenItWins: 'Guarantees **RPO = 0**: an AZ power failure never loses a committed financial transaction.',
        watchOut: 'Adds 2–5ms cross-AZ commit latency and pauses writes until the synchronous quorum acknowledges.',
      },
    ],
    capacityMath: [
      '**Checkout TPS:** **300M charges/day** = **3.5k avg** (**17.5k peak TPS**); **16 sync multi-AZ** Postgres cells hold **~1.1k TPS/cell** at **2–5ms** WAL RTT.',
      '**Ledger Storage:** **5 rows/charge** (**~1 KB** total) × **300M/day** = **300 GB/day**; **7-year** compliance retention with **3× replication** totals **~2.3 PB** tiered storage.',
      '**Lock-Free Pool Math:** Holding DB locks across **800ms** card calls pins **14,000** slots (`17.5k × 0.8s`); releasing locks cuts `W` to **10ms** (**175** slots).',
    ],
    rulesOfThumb: [
      '**Money is append-only:** Never `UPDATE` historical rows—append balanced **debit/credit ledger entries** and reverse mistakes with new rows.',
      '**Never dual-write DB + Kafka:** Commit ledger rows and an **Outbox row** in one Postgres transaction; let **CDC** publish reliably.',
      '**Never trust Redis for idempotency:** Enforce `Idempotency-Key` with a **Postgres `UNIQUE` constraint** inside the payment transaction.',
      '**Never hold DB locks across bank HTTP calls:** Commit `PENDING`, call Visa lock-free, then update status via compare-and-swap.',
    ],
    scaleBoundaries: [
      {
        lead: 'Hot mega-merchant accounts serialize concurrent balance writes',
        details: [
          'A flash-sale retailer firing 5,000 checkouts/sec deadlocks if every charge locks and updates one shared `merchant_balance` row.',
          'Append immutable **journal lines** lock-free and compute roll-up balances asynchronously or across **sharded sub-accounts** rolled up periodically.',
        ],
      },
      {
        lead: 'One Postgres primary hits synchronous WAL and IOPS ceilings',
        details: [
          'Black Friday surges eventually saturate a lone primary’s cross-AZ synchronous WAL bandwidth and NVMe write IOPS.',
          'Partition ledgers by `merchant_id` across isolated **sync multi-AZ Postgres cells** (or **Spanner/CockroachDB**), keeping single-merchant ACID local.',
        ],
      },
      {
        lead: 'External card rails time out with ambiguous payment outcomes',
        details: [
          'When an acquiring bank drops a socket after 10 seconds, you cannot tell whether the card actually captured.',
          'Isolate issuers behind **bulkheads and circuit breakers**, park charges in `UNKNOWN`, and poll status reconciliation before retrying or voiding.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Network drops after capture and merchant retries the request',
        guardrail: 'Enforce `Idempotency-Key` via **Postgres `UNIQUE` constraint** and replay the exact saved response instead of capturing twice.',
      },
      {
        failure: 'App crashes between Postgres commit and Kafka publish',
        guardrail: 'Use the **Transactional Outbox pattern** so ledger and event commit atomically, letting **Debezium CDC** publish reliably after recovery.',
      },
      {
        failure: 'Merchant webhook receiver is down or targeted by spoofing',
        guardrail: 'Sign `timestamp.payload` with **HMAC-SHA256** (5-min replay window) and retry non-`2xx` endpoints via **exponential backoff + jitter**.',
      },
    ],
    interviewQA: [
      {
        question: 'Why must you NEVER use eventual-consistency NoSQL for financial account balances?',
        shortAnswer: 'Stale AP replicas allow concurrent double-spending, lost updates, and silent drift that breaks financial audits.',
        keyPoints: [
          'Two concurrent withdrawals hitting lagging AP nodes both read `$100` and approve, fabricating negative money without isolation guards.',
          'Ledgers demand **strong ACID transactions** and **sync multi-AZ replication (RPO = 0)** so committed money never vanishes on failover.',
        ],
      },
      {
        question: 'How do you enforce `Idempotency-Key` safely, and why is Redis alone broken?',
        shortAnswer: 'Store `(merchant_id, idempotency_key)` with a Postgres `UNIQUE` constraint inside the exact same ACID ledger transaction.',
        keyPoints: [
          'Redis can evict keys under RAM pressure or drop recent keys during failover, letting a retried checkout **double-charge** the customer.',
          'Store a **SHA-256 request hash** alongside the key so accidental reuse with a different amount fails loudly with `409 Conflict`.',
        ],
      },
      {
        question: 'Why is dual-writing Postgres + Kafka unsafe, and how does Transactional Outbox fix it?',
        shortAnswer: 'Two separate network writes split on crash; Outbox commits payment and event atomically inside one Postgres transaction.',
        keyPoints: [
          'If the process dies after Postgres commits but before `kafka.send()`, the merchant never gets `payment.succeeded` and orders stall forever.',
          '**Debezium CDC** tails committed **Outbox** rows from Postgres WAL to Kafka at-least-once; downstream consumers deduplicate on `event_id`.',
        ],
      },
      {
        question: 'How do you deliver Stripe webhooks securely when merchant servers fail intermittently?',
        shortAnswer: 'Relay via Kafka workers using exponential backoff with jitter, per-merchant isolation, and HMAC-SHA256 timestamped signatures.',
        keyPoints: [
          'Workers retry failed deliveries over 72 hours with **exponential backoff + jitter** while isolating slow merchants so queues never back up globally.',
          'Signing `timestamp.body` with a shared secret (**HMAC-SHA256**) blocks payload forgery and rejects replayed requests past a 5-minute skew window.',
        ],
      },
    ],
    interviewSoundbite:
      'Never use eventual NoSQL or Redis alone for money. Commit **`Idempotency-Key`**, append-only **zero-sum double-entry rows**, and a **Transactional Outbox** in one **sync multi-AZ Postgres transaction (RPO = 0)**, then call card rails **lock-free** and relay webhooks via **CDC**.',
  },

  // =========================================================================
  // B5 — BUILD NETFLIX
  // =========================================================================
  'boss-netflix': {
    missionId: 'boss-netflix',
    code: 'B5',
    title: 'Build Netflix',
    subtitle: 'Open Connect ISP Edge, Graceful Degradation & Multi-Region Failover',
    pdfFilename: 'b5-build-netflix.pdf',
    architectureFlow:
      'Client → Route 53 GeoDNS (Nimble/Kong Evac) → Active-Active AWS Control Plane (Zuul + ACID Billing + AP History) | Video → Open Connect ISP Edge',
    topologyDiagram: [
      '[CONTROL] Viewer ──> Route 53 GeoDNS ──> Active-Active AWS Regions',
      '                     (Nimble / Kong         ├─> Zuul GW + Bulkheads',
      '                      Evacuation)           ├─> ML (Fallback: Top-10)',
      '                                            ├─> History (AP Cassandra)',
      '                                            └─> Billing (Strict ACID)',
      '[DATA]    Viewer ──(Signed URL, 1 hop)──> Open Connect (Comcast/AT&T)',
      '          AWS Spot Transcode ──(2-6 AM Fill)──┘',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Region Evacuation Weights & ML Fallback',
      code: [
        '// 1. Project Nimble / GeoDNS weights: evacuate degraded us-east-1',
        'dnsWeights = { "us-east-1": 0, "us-west-2": 50, "eu-west-1": 50 };',
        '// 2. Bulkhead + circuit breaker: never let slow ML kill Play',
        'const rows = await breaker("ml-rank", { timeoutMs: 120, maxPool: 64 })',
        '  .exec(() => recommend(userId))',
        '  .catch(() => cachedTop10(region)); // degraded browse, Play stays up',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'One Global DNS Router, Open Connect CDN, Zuul Gateways, Playback APIs, studio transcoders, and a single shared backend serving all regions.',
      prodReality:
        'Netflix runs **three active-active AWS cell regions** for Control Plane (strict ACID billing, AP Cassandra history) while **Open Connect boxes inside Comcast/AT&T** serve ~100% of video bytes.',
      biggestCaveat:
        'Multi-region active-active is theater unless rehearsed—without live **Chaos Kong** evacuations, hidden cross-region dependencies and under-provisioned headroom will fail during real AWS outages.',
    },
    straightAnswer: [
      {
        lead: 'Split AWS Control Plane from Open Connect ISP Data Plane',
        details: [
          '**AWS** runs the elastic, low-byte **Control Plane** (auth, billing, DRM, browse rows) across **multi-region active-active cell stacks**.',
          '**Open Connect** custom flash boxes sit directly inside **Comcast, AT&T, and local ISPs**, pre-filled at 2–6 AM to serve ~100% of video bytes one hop away.',
        ],
      },
      {
        lead: 'Keep Billing strictly ACID while Viewing History stays AP/sharded',
        details: [
          'Subscription **billing and entitlements** demand strict **ACID (CP)** transactions—regional failover must never double-charge or drop paid accounts.',
          'Viewing history, bookmarks, and "Continue Watching" run on **multi-region AP Cassandra**, accepting brief seconds of lag to stay writable everywhere.',
        ],
      },
      {
        lead: 'Protect Play with fallbacks, Chaos Monkey, and Chaos Kong drills',
        details: [
          'Isolate non-critical calls (ML recommendations, artwork) behind **circuit breakers and bulkheads**, falling back to cached **regional Top-10 rows** if ML stalls.',
          'Continuously run **Chaos Monkey** (kill hosts) and **Chaos Kong** (evacuate an entire AWS region via **Project Nimble / DNS steering**) in production.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Encode studio masters on AWS and pre-fill ISP Open Connect boxes',
        details: [
          'AWS spot fleets transcode per-title bitrates; steering services push trending titles into **Comcast/AT&T Open Connect appliances** during **2–6 AM off-peak**.',
        ],
      },
      {
        lead: 'Route viewers to active-active AWS cells via GeoDNS and Zuul',
        details: [
          '**Route 53 GeoDNS** routes devices to the closest healthy AWS cell; **Zuul gateways** handle TLS, auth, rate limits, and priority load shedding.',
        ],
      },
      {
        lead: 'Degrade browse gracefully while isolating Play and ACID Billing',
        details: [
          'When ML personalization trips its **circuit breaker**, APIs serve pre-warmed **Top-10 fallback rows** while DRM Play and **ACID billing** stay isolated.',
        ],
      },
      {
        lead: 'Issue BGP-localized Open Connect URLs for adaptive streaming',
        details: [
          'Playback API checks entitlements, writes bookmarks asynchronously to **AP Cassandra**, and returns top-ranked **local ISP appliance URLs**.',
        ],
      },
      {
        lead: 'Evacuate degraded regions cleanly via Project Nimble and DNS steering',
        details: [
          'During regional AWS brownouts or **Chaos Kong** drills, automated controllers shift **DNS + Zuul proxy traffic** to surviving regions with standby headroom in <10 min.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Open Connect vs. Cloud CDN',
        whenItWins: 'Massive curated catalogs; placing boxes inside Comcast/AT&T slashes transit fees and evening rebuffering.',
        watchOut: 'High custom hardware CapEx, global ISP peering agreements, and off-peak demand prediction complexity.',
      },
      {
        option: 'Active-Active vs. Active-Passive',
        whenItWins: 'Survives whole AWS region outages in minutes via traffic steering without cold-start provisioning.',
        watchOut: 'Requires spare surge headroom in every region, async cross-region replication, and conflict handling.',
      },
      {
        option: 'ACID Billing vs. AP History',
        whenItWins: 'Zero billing corruption alongside 100% locally writable watch progress across three continents.',
        watchOut: 'Operates dual storage paradigms (SQL vs. Cassandra) and accepts rare bookmark rewind on failover.',
      },
      {
        option: 'Graceful Fallback vs. Hard 500',
        whenItWins: 'Protects the revenue-critical **Play button** whenever ML ranking, previews, or social rows break.',
        watchOut: 'Cached fallback catalogs silently go stale unless teams inject faults and test degraded UI regularly.',
      },
    ],
    capacityMath: [
      '**Open Connect Egress:** **42M** peak concurrent streams (**15%** of **280M** users) × **5 Mbps** = **210 Tbps**, served **~100%** from ISP flash appliances.',
      '**Evacuation Headroom:** Across **3** active-active AWS regions (**33%** each), losing one pushes survivors to **50%** (**1.5× surge**), demanding **2×** standing capacity.',
      '**Off-Peak Fill:** **1,000** hot titles (**50 GB** each) fit in **50 TB** per OCA box; filling **500 GB** over **4 hrs** needs just **280 Mbps**.',
    ],
    rulesOfThumb: [
      '**Park bytes inside the ISP:** Moving petabytes off AWS into **Open Connect** appliances slashes transit costs and rebuffering.',
      '**Never let ML kill Play:** Wrap personalization in **circuit breakers + bulkheads** with pre-warmed **Top-10 fallback rows**.',
      '**Match consistency to domain risk:** Keep **billing strictly ACID**; keep **viewing history AP** so failovers stay writable.',
      '**Untested failover is broken failover:** Rehearse instance kills (**Chaos Monkey**) and full region evacuations (**Chaos Kong**) continuously.',
    ],
    scaleBoundaries: [
      {
        lead: 'Whole AWS region outages defeat single-region multi-AZ designs',
        details: [
          'Multi-AZ redundancy collapses when a regional AWS control plane, DNS resolver, or shared network fabric degrades simultaneously.',
          'Active-active **multi-region cell architecture** keeps surviving regions warm so **Project Nimble / DNS steering** evacuates 100% of traffic cleanly.',
        ],
      },
      {
        lead: 'Active-active cross-region writes require domain-aware replication',
        details: [
          'Synchronous cross-ocean locks wreck browse latency, so Netflix replicates **Cassandra** watch history asynchronously using **last-write-wins**.',
          'Meanwhile, strictly **ACID billing** avoids multi-master conflict by routing subscription charges to canonical strongly consistent primaries.',
        ],
      },
      {
        lead: 'Flagship premieres saturate local ISP appliance NICs',
        details: [
          'On a major Friday launch, one local ISP box cluster can peg 100 Gbps NICs despite 99% cache hit rates.',
          'Live player telemetry feeds the **Open Connect steering plane** to shift new streams seamlessly onto regional IXP boxes before buffering rises.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'ML personalization engine stalls and threatens gateway threads',
        guardrail: 'Trip fast **circuit breakers**, isolate pools via **bulkheads**, and serve pre-warmed **regional Top-10 fallback rows** immediately.',
      },
      {
        failure: 'An entire AWS region suffers a control-plane or network outage',
        guardrail: 'Execute automated **Project Nimble / DNS steering** evacuation into surviving active-active regions verified routinely via **Chaos Kong**.',
      },
      {
        failure: 'Millions of smart TVs retry in unison after a brief blip',
        guardrail: 'Enforce **client exponential backoff with jitter**, adaptive concurrency limits at **Zuul**, and **priority load shedding** favoring Play over telemetry.',
      },
    ],
    interviewQA: [
      {
        question: 'Why did Netflix build Open Connect inside ISPs instead of streaming from AWS?',
        shortAnswer: 'Serving petabytes from AWS is ruinously expensive and clogs transit; Open Connect puts video one hop from viewers.',
        keyPoints: [
          'Netflix installs free flash appliances inside **Comcast, AT&T, and local ISPs**, eliminating backbone transit fees for both sides.',
          'Curated releases pre-fill ISP boxes at **2–6 AM off-peak**, leaving **AWS** purely for the elastic, low-bandwidth **Control Plane**.',
        ],
      },
      {
        question: 'How does Netflix evacuate an entire AWS region without interrupting active viewers?',
        shortAnswer: 'Active streams stay on ISP Open Connect boxes while DNS steering and Zuul shift Control Plane APIs to healthy active-active regions.',
        keyPoints: [
          'Surviving regions carry pre-scaled headroom and asynchronously replicated **Cassandra/EVCache** state so browsing resumes smoothly.',
          '**Chaos Kong** rehearses full regional evacuations (**Project Nimble**) in production so routing bugs surface before real outages.',
        ],
      },
      {
        question: 'Why keep billing strictly ACID while running viewing history on AP Cassandra?',
        shortAnswer: 'Billing drift causes real financial and legal damage, whereas a 5-second bookmark lag is completely harmless.',
        keyPoints: [
          '**Billing and entitlements** run on strongly consistent **ACID SQL** with idempotent ledgers so failovers never double-bill or revoke access.',
          '**Viewing history** runs on multi-region **AP Cassandra** (last-write-wins), guaranteeing fast local writes across continents even during partitions.',
        ],
      },
      {
        question: 'What happens if the ML recommendation service slows to 5 seconds on Friday peak?',
        shortAnswer: 'Fast timeouts trip the circuit breaker, bulkheads prevent thread starvation, and viewers smoothly see cached Top-10 rows.',
        keyPoints: [
          'Without strict timeouts and **bulkheads**, slow ML calls exhaust **Zuul/API thread pools** and cascade into total Play button failure.',
          'Pre-cached **regional fallback catalogs** keep streaming alive while **priority load shedding** drops non-essential analytics first.',
        ],
      },
    ],
    interviewSoundbite:
      'Separate the **active-active AWS Control Plane** from **ISP-embedded Open Connect boxes** pre-filled at 2–6 AM. Keep **billing strictly ACID** and **watch history AP Cassandra**, wrap ML in **120ms fallback circuit breakers**, and rehearse full evacuations with **Chaos Kong**.',
  },

  // =========================================================================
  // LAB — 1M-USER SCALE LAB
  // =========================================================================
  sandbox: {
    missionId: 'sandbox',
    code: 'LAB',
    title: '1M-User Scale Lab',
    subtitle: 'Capacity Math, OLTP + Lakehouse Hybrid & Staff Interview Blueprint',
    pdfFilename: 'lab-1m-user-scale-playbook.pdf',
    architectureFlow:
      'Capacity Math (QPS, BW, Storage, L=λW) → Client → CDN/DNS → WAF/LB → Stateless Apps → Redis + OLTP SQL | CDC → Kafka → Iceberg Lakehouse',
    topologyDiagram: [
      '[MATH]   DAU*req/86400*Peak = QPS | BW = QPS*Size*8 | L = λW',
      '                                  │',
      '[ONLINE] Client ──> CDN/DNS ──> WAF/LB ──> Stateless App Pool',
      '                                              ├─> Redis Cache',
      '                                              └─> OLTP SQL (+Replica)',
      '[OLAP]   App/DB ──> Kafka / CDC ──> Workers & Iceberg Lakehouse',
      '         (Profile CPU/IOPS/NIC/Queue -> fix FIRST bottleneck only)',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Whiteboard Back-of-the-Envelope Capacity Sheet',
      code: [
        '# Whiteboard Capacity Sheet (1M DAU, 20 req/d, 90:10 R/W, 10 KB)',
        'QPS    : 1M * 20 / 86400 = 232 avg | x5 peak = 1,160 (1,044R / 116W)',
        'Mbps   : 1,160 QPS * 10 KB * 8 bits = 92.8 Mbps  (<1% of 10 Gbps NIC)',
        '5yr TB : 1M * 2w/d * 1 KB * 365 * 5yr * 3 rep = 10.95 TB (1 NVMe box)',
        'L = λW : 1,160 QPS * 0.05s = 58 slots  (2s DB stall -> 2,320 = crash!)',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'A free-build canvas with traffic sliders, CDN, WAF, LBs, stateless apps, Redis, sharded DBs, queues, and live latency/error gauges.',
      prodReality:
        'Real capacity engineering starts on paper with **QPS, Bandwidth, Storage, and Little’s Law (`L = λW`)**, then validates saturation limits via load tests and **2×–3× headroom** drills.',
      biggestCaveat:
        'Never slap Kafka, sharding, and microservices onto a diagram before doing the math—over-engineering a 500 QPS app into 12 distributed tiers is an instant Staff-interview red flag.',
    },
    straightAnswer: [
      {
        lead: 'Run 4-line back-of-the-envelope math before drawing a single box',
        details: [
          '**Peak QPS:** `DAU × req/day ÷ 86,400 × peak (3×–5×)` split Read vs. Write (`1M × 20 ÷ 86,400 ≈ 232 avg`, `~1,160 peak`: `~1,044 R / ~116 W`).',
          '**Storage & Bandwidth:** `rows/day × size × 365 × years × 3 replicas` for disk; `Peak QPS × payload_bytes × 8` for peak egress bits/sec.',
        ],
      },
      {
        lead: 'Apply Little’s Law (`L = λW`) to size concurrency and spot collapse',
        details: [
          'In-flight concurrency `L` equals arrival rate `λ` × latency `W`: **1,000 QPS at 200ms requires 200 concurrent slots**.',
          'When a locked DB pushes `W` from 50ms to 2s, `L` jumps **40×** at flat traffic, exhausting thread pools and DB connections instantly.',
        ],
      },
      {
        lead: 'Identify the FIRST real bottleneck before guessing components',
        details: [
          'Compare your numbers against single-host ceilings (**CPU, RAM, NVMe IOPS, NIC bps, connection pool**) and add only what relieves the first limit.',
          'Most read bottlenecks fall to **CDN + Redis + Read Replicas**; only shard OLTP when single-primary **writes or working-set RAM** cap out.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Lock scope, read/write ratio, and p99/RPO SLOs (Min 0–5)',
        details: [
          'Pin down 2–3 core flows, exact **Read:Write ratio**, **CP vs. AP** consistency rules, target **p99 latency**, and explicit non-goals.',
        ],
      },
      {
        lead: 'Compute Peak QPS, Bandwidth, Storage, and `L = λW` (Min 5–10)',
        details: [
          'Derive avg/peak QPS, Read/Write split, `QPS × payload × 8` egress bps, `rows × size × 365 × replicas` disk, and concurrency via **Little’s Law**.',
        ],
      },
      {
        lead: 'Draw the minimal architecture justified by the math (Min 10–25)',
        details: [
          'Justify every tier numerically: **CDN** for heavy egress, **Redis/Replicas** for hot reads, **Kafka** for bursty async jobs, **OLTP** for live state.',
        ],
      },
      {
        lead: 'Fix the FIRST bottleneck and isolate OLAP via CDC (Min 25–35)',
        details: [
          'Find what saturates first at peak (hot key, write IOPS, connection cap), fix it cleanly, and offload BI scans via **CDC → Kafka → Iceberg**.',
        ],
      },
      {
        lead: 'Walk through 2×/3× headroom and chaos failure drills (Min 35–45)',
        details: [
          'Prove **2×–3× N+1 headroom** survives an AZ loss or spike, then kill one tier at a time (cache flush, primary drop, 10× lag) to show graceful recovery.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'CDN + Redis + Read Replicas',
        whenItWins: 'First move for 90%+ read apps; scales past 100k read QPS without changing application SQL.',
        watchOut: 'Does not scale single-primary writes; watch replica lag on read-after-write user flows.',
      },
      {
        option: 'Horizontal Sharding (Vitess)',
        whenItWins: 'Only when sustained write QPS or working-set storage exceeds the largest single primary node.',
        watchOut: 'Breaks cross-shard joins, creates hot-shard skew, and adds painful live resharding risk.',
      },
      {
        option: 'OLTP SQL vs. CDC Lakehouse',
        whenItWins: 'OLTP powers millisecond point lookups; **CDC → Kafka → Iceberg** powers petabyte scans cleanly.',
        watchOut: 'Lakehouse has seconds-to-minutes CDC freshness lag; never query it on live checkout paths.',
      },
      {
        option: '2×–3× Headroom vs. Autoscale',
        whenItWins: 'Pre-provisioned headroom absorbs instant viral spikes and AZ losses without 5-min spin-up outages.',
        watchOut: 'Higher idle cloud spend; pair 2× baseline headroom with fast autoscaling and load shedding.',
      },
    ],
    capacityMath: [
      '**Single-Box Ceilings:** **5k–10k** SQL reads/s, **1k–3k** ACID writes/s, **100k** Redis ops/s, and **10 Gbps** NIC—never shard until numbers exceed these limits.',
      '**Little’s Law (`L = λW`):** **2,000 QPS** at **50ms** needs **100** slots; a **1s** DB stall multiplies concurrency **20×** to **2,000**, crashing pools.',
      '**Headroom & RAM:** Losing **1 of 2 AZs** doubles survivor load (**2×**); cache the **20%** hot working set in RAM (**2.2 TB** of **11 TB**).',
    ],
    rulesOfThumb: [
      '**Round `86,400` to `100,000` mentally:** Fast interview math stays error-free; always multiply avg QPS by **3×–5× for peak**.',
      '**Live by Little’s Law (`L = λW`):** A 10× DB slowdown multiplies in-flight connections **10×** without adding one new user.',
      '**Multiply bytes by 8 for network bps:** `1,000 QPS × 100 KB × 8 = 800 Mbps`—never confuse **MB/s** with **Mbps**.',
      '**Fix the FIRST bottleneck only:** Proving one Postgres box handles 200 QPS beats blindly drawing 10 shards and Kafka.',
    ],
    scaleBoundaries: [
      {
        lead: 'Read scaling hits a wall when writes saturate one primary',
        details: [
          'Caches and read replicas scale reads past 100k QPS, yet every replica still replays **100% of primary writes**.',
          'Once sustained write IOPS or working-set RAM saturates one primary, shard on a **high-cardinality key** or move append logs to **LSM-trees**.',
        ],
      },
      {
        lead: 'Row-oriented OLTP collapses under multi-terabyte analytics scans',
        details: [
          'Running heavy `GROUP BY` dashboards on live Postgres thrashes buffer pools and spikes customer checkout p99 from 20ms to seconds.',
          'Stream changes via **Debezium CDC → Kafka → Iceberg/Snowflake** columnar Parquet tables so analytics run 100× faster completely isolated.',
        ],
      },
      {
        lead: 'Single-region ceilings force global edge and multi-region cells',
        details: [
          'At 10M+ global DAU, speed-of-light RTT hurts UX and a single cloud region outage creates unacceptable downtime.',
          'Push static assets and read replicas globally, choosing **active-passive** (strict CP) or **active-active** (AP / geo-sharded) per data tier.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Sizing infrastructure for average QPS instead of 3×–5× peak + N+1',
        guardrail: 'Provision every tier for **peak QPS × 2×–3× headroom** so losing an AZ or hitting a viral spike stays green.',
      },
      {
        failure: 'Slow dependency triggers Little’s Law thread-pool exhaustion',
        guardrail: 'Enforce strict **timeouts**, isolate dependencies with **bulkheads**, and apply **priority load shedding** before queues saturate.',
      },
      {
        failure: 'Prematurely sharding or adding Kafka without proving saturation',
        guardrail: 'Check **CPU, RAM, NVMe IOPS, and NIC bps** first; stay on single primary + Redis + replicas until math proves saturation.',
      },
    ],
    interviewQA: [
      {
        question: 'Walk through full back-of-the-envelope capacity math for 1M DAU in 60 seconds.',
        shortAnswer: 'Derive avg/peak QPS with Read/Write split, convert peak QPS to Mbps egress, and project 5-year replicated storage.',
        keyPoints: [
          '**QPS:** `1M DAU × 20 req/day ÷ 86,400 ≈ 232 avg`; at **5× peak** = `~1,160 QPS` (`90:10` split → `~1,044 read / ~116 write QPS`).',
          '**Bandwidth:** `1,160 QPS × 10 KB × 8 ≈ 93 Mbps` egress—fits easily on a single 10 Gbps NIC without custom edge fleets.',
          '**Storage:** `1M × 2 writes/day × 1 KB × 365 × 5 yrs × 3 replicas ≈ 11 TB`—fits comfortably on one NVMe primary plus replicas.',
        ],
      },
      {
        question: 'How does Little’s Law (`L = λW`) expose cascading failures during an interview?',
        shortAnswer: 'Concurrency equals arrival rate times latency (`L = λW`), so a 10× latency spike multiplies open connections 10× at flat QPS.',
        keyPoints: [
          'At `λ = 2,000 QPS` and `W = 50ms`, you need `L = 100` slots; if lock contention pushes `W` to `1s`, `L` explodes to `2,000` and drains pools.',
          'Bound `L` explicitly using **aggressive timeouts, bounded queues, and load shedding** so slow queries never cascade into total collapse.',
        ],
      },
      {
        question: 'How do you identify the FIRST bottleneck instead of guessing components?',
        shortAnswer: 'Compare your math against single-node hardware limits (CPU, RAM, NVMe IOPS, NIC bps) and fix only what saturates first.',
        keyPoints: [
          'Keep rough ceilings handy: ~5k–10k SQL read QPS, ~1k–3k ACID write QPS, ~10 Gbps NIC, and hot working-set RAM vs. total disk.',
          'If egress is 50 Gbps, add **CDN** first; if hot reads hit 30k QPS, add **Redis**; if writes hit 20k QPS, shard or queue—never guess.',
        ],
      },
      {
        question: 'How do you run a 2×/3× headroom and chaos failure walkthrough to close an interview?',
        shortAnswer: 'Verify 2×–3× N+1 capacity under traffic spikes, then systematically kill each dependency to prove bounded blast radius.',
        keyPoints: [
          'Confirm **AZ-loss math**: losing one of two zones instantly doubles load on the survivor, demanding at least **2× baseline headroom**.',
          'Walk through killing **Redis** (singleflight stops DB stampede), dropping the **DB primary** (state exact RPO/RTO), and spiking latency 10× (circuit breakers shed load).',
        ],
      },
    ],
    interviewSoundbite:
      'Do the **4-line capacity math** first—**Peak QPS, Mbps egress, 5-year TB, and `L = λW`**—and prove what saturates before adding boxes. Fix only the **FIRST real bottleneck**, offload OLAP via **CDC**, and verify **2× AZ-loss headroom**.',
  },
};
