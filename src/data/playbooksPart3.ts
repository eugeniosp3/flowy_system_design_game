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
      'Client → CDN (UI & HLS/DASH) + API Gateway → Presigned S3 Multipart → DAG Transcoders | Metadata API → Cache → Sharded Vitess',
    straightAnswer: [
      {
        lead: 'Serve the web app and video segments from the CDN',
        details: [
          'Host the **frontend bundle**, thumbnails, and encoded video segments on the **CDN** so viewers never hit core servers for static bytes.',
          'Separating delivery from APIs lets edge caches absorb over **95% of outbound bandwidth** while keeping playback start latency low.',
        ],
      },
      {
        lead: 'Split the Control Plane from the Heavy Media Data Plane',
        details: [
          'The **Control Plane** handles auth, titles, comments, and **presigned upload URLs** through stateless APIs backed by cache and sharded SQL.',
          'The **Data Plane** streams gigabyte uploads straight to **Object Storage**, preventing slow client uploads from exhausting API server threads.',
        ],
      },
      {
        lead: 'Chunk uploads and transcode GOP segments in parallel',
        details: [
          'Splitting long videos on **GOP keyframes** lets hundreds of workers encode 4K, 1080p, and mobile bitrates simultaneously in minutes.',
          'Each short **HLS/DASH segment** retries independently on worker failure, avoiding hours of wasted CPU when one spot instance dies.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Issue presigned URLs for resumable multipart uploads',
        details: [
          'API servers validate upload quotas, write a pending metadata row, and return **S3 Multipart / TUS** presigned URLs for direct chunked uploads.',
        ],
      },
      {
        lead: 'Trigger a parallel DAG encoding pipeline on completion',
        details: [
          'Upload completion publishes an event to **Kafka**, dispatching **FFmpeg DAG workers** to split GOP chunks, transcode bitrates, extract audio, and run copyright checks.',
          'Workers output **HLS/DASH manifests** plus immutable 2–6 second segments into **Object Storage**, flipping the video status to published.',
        ],
      },
      {
        lead: 'Stream adaptively through tiered CDN and ISP edge caches',
        details: [
          'Players fetch manifests and switch bitrates mid-stream based on bandwidth, pulling hot segments from **Google Global Cache** boxes inside local ISPs.',
        ],
      },
      {
        lead: 'Count viral views with windowed stream aggregation',
        details: [
          'Playback beacons flow into **Kafka**, where stream processors deduplicate bots, aggregate 5-second windows, and batch-flush totals into **sharded Vitess** tables.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Direct-to-Object Presigned Upload',
        whenItWins: 'Multi-gigabyte videos; zero proxy bandwidth through API servers and effortless client resume.',
        watchOut: 'Requires strict URL expiry, content-length policies, and async virus/format checks post-upload.',
      },
      {
        option: 'Parallel GOP DAG Encoding',
        whenItWins: 'Long 4K videos; cuts hours of serial encoding down to minutes on cheap spot workers.',
        watchOut: 'Adds DAG orchestration, chunk-stitching complexity, and careful keyframe boundary alignment.',
      },
      {
        option: 'Pre-Encoded Static Renditions',
        whenItWins: 'Popular videos watched thousands of times; encode once and cache forever at the edge.',
        watchOut: 'Wastes CPU on zero-view clips; encode rare 4K/AV1 tiers lazily after view thresholds.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Zipf popularity skew demands ISP-embedded edge servers',
        details: [
          'Roughly **5% of videos drive 80%+ of bytes**, making central cloud egress impossibly expensive at global scale.',
          'YouTube deploys **Google Global Cache** appliances inside local ISPs for sub-10ms hot playback while origin shields serve long-tail clips.',
        ],
      },
      {
        lead: 'Viral premieres melt single-row view counters',
        details: [
          'Running millions of concurrent **UPDATE views = views + 1** statements locks one SQL row and stalls metadata writes.',
          'Partitioned event logs pre-aggregate counts in memory and flush batched deltas, trading seconds of lag for **10,000× fewer DB writes**.',
        ],
      },
      {
        lead: 'Metadata outgrows single-node SQL and fixed codecs',
        details: [
          'Billions of videos, comments, and watch histories shard horizontally across **Vitess** clusters with aggressive **cache-aside** metadata shielding.',
          'At petabyte upload volume, custom **AV1/VP9 hardware ASICs** replace general CPUs to cut transcoding power and egress costs dramatically.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Creator uploads lose Wi-Fi at 90% and restart from byte zero',
        guardrail:
          'Use **resumable chunked uploads (TUS/S3 Multipart)** with per-part ETags so clients only retry missing 5–10 MB chunks.',
      },
      {
        failure: 'One corrupt upload crashes transcoders in an infinite retry loop',
        guardrail:
          'Run isolated sandboxed workers with strict **per-chunk retry caps**, timeouts, and a **Dead-Letter Queue** that alerts and notifies the creator.',
      },
      {
        failure: 'CDN cache miss storm on a viral drop overwhelms Object Storage',
        guardrail:
          'Enable **request collapsing** and a **regional origin shield** so thousands of simultaneous edge misses fetch each segment only once.',
      },
    ],
    interviewQA: [
      {
        question: 'Why split a 2-hour 4K upload into GOP chunks instead of encoding on one server?',
        shortAnswer:
          'Parallel GOP chunking cuts encoding from hours to minutes and isolates worker crashes to a single 5-second clip.',
        keyPoints: [
          'Splitting on **Group-of-Pictures keyframes** lets a **DAG pipeline** encode resolutions, audio, and thumbnails concurrently on cheap spot instances.',
          'If one worker dies mid-encode, only that tiny segment retries instead of restarting a multi-hour transcode from scratch.',
        ],
      },
      {
        question: 'How does YouTube serve billions of hours daily without bankrupting origin bandwidth?',
        shortAnswer:
          'Exploit Zipf popularity skew by placing **ISP-embedded edge caches** near viewers and reserving origin storage for rare clips.',
        keyPoints: [
          '**Google Global Cache** nodes inside ISP networks serve the top 5% viral videos locally with sub-10ms latency and zero transit fees.',
          'Cold long-tail videos pull through regional **origin shields** and lazily generate expensive 4K/AV1 renditions only after views cross a threshold.',
        ],
      },
      {
        question: 'How do you count 50 million views in ten minutes without locking the database?',
        shortAnswer:
          'Stream view events into a partitioned log, batch-aggregate per video in short windows, and flush single delta updates.',
        keyPoints: [
          'Publish client view pings to **Kafka**, filter bot signatures in stream workers, and sum counts per **video_id** over 5-second windows.',
          'Flush one batched increment per window to **sharded Vitess**, accepting seconds of eventual consistency to eliminate hot-row lock contention.',
        ],
      },
    ],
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
      'Client → CDN + API Gateway → Feed API → Push Timeline Cache + Pull Celebrity Cache → TAO → Sharded MySQL',
    straightAnswer: [
      {
        lead: 'Use Hybrid Fan-Out instead of pure Push or pure Pull',
        details: [
          '**Fan-out on write (Push)** precomputes timelines into Redis for everyday users so feed reads stay fast at **O(1)**.',
          '**Fan-out on read (Pull)** serves accounts above **~50k followers**, merging their recent posts at read time to avoid massive write amplification.',
        ],
      },
      {
        lead: 'Shield viral celebrity posts with salting and request coalescing',
        details: [
          'A single celebrity post generates millions of reads per second against one cache shard, saturating its network interface.',
          '**Hot-key salting** replicates the post across shards while **TAO-style request coalescing** collapses duplicate misses into one database query.',
        ],
      },
      {
        lead: 'Always enforce privacy and blocklists at viewer read time',
        details: [
          'Shared feed caches store **post IDs** and public payloads, never bypassing per-viewer friendship, group membership, or mute rules.',
          'Feed aggregators run a **visibility filter** against the viewer’s live blocklist and ACLs before hydrating and ranking posts.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Write the post durably and branch on follower count',
        details: [
          'The Post Service commits to **sharded MySQL/TAO** and publishes to **Kafka**; authors under **~50k followers** enter the async push fan-out queue.',
        ],
      },
      {
        lead: 'Fan-out workers push post IDs into active follower timelines',
        details: [
          'Workers look up follower lists from the **social graph**, skip inactive users, and push only lightweight **post_id + timestamp** tuples into Redis.',
        ],
      },
      {
        lead: 'Merge prebuilt timelines with followed celebrity feeds on read',
        details: [
          'On feed load, Feed Aggregators fetch the user’s cached **push list**, pull recent posts from followed celebrities, and merge-sort them.',
          'Hydration fetches post text and counts through **TAO**, while images and videos load directly from the **Edge CDN**.',
        ],
      },
      {
        lead: 'Run visibility filters and ML ranking before returning JSON',
        details: [
          'The aggregator strips deleted, blocked, or unauthorized **friends-only** posts, then passes candidate IDs to the **ranking service** for cursor-paginated delivery.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Push (Fan-Out on Write)',
        whenItWins: 'Everyday accounts under ~50k followers; sub-20ms feed reads from prebuilt Redis timelines.',
        watchOut: 'Catastrophic write amplification for celebrities; wastes RAM pushing to dormant accounts.',
      },
      {
        option: 'Pull (Fan-Out on Read)',
        whenItWins: 'Celebrities and viral pages; zero write fan-out and instant updates when unfollowing.',
        watchOut: 'High read fan-in if a viewer follows thousands of active pull-only accounts.',
      },
      {
        option: 'Hybrid (~50k Dynamic Threshold)',
        whenItWins: 'Global social networks; combines fast O(1) normal reads with bounded celebrity write load.',
        watchOut: 'Requires dual code paths, dynamic threshold transitions, and careful feed merge deduplication.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Accounts crossing the celebrity threshold require dynamic switching',
        details: [
          'Hard-coding celebrity lists breaks whenever a normal creator goes viral overnight and suddenly triggers millions of fan-out writes.',
          'Meta dynamically promotes accounts above **~50k followers** (or high post velocity) into pull mode without halting ongoing writes.',
        ],
      },
      {
        lead: 'Graph lookups and cache misses overload sharded MySQL',
        details: [
          'Hydrating 50 posts per feed with author profiles, likes, and comments triggers thousands of tiny graph queries per second.',
          '**TAO** adds a two-tier leader/follower cache over sharded MySQL, absorbing **99%+ of graph reads** and coalescing concurrent cache misses.',
        ],
      },
      {
        lead: 'Global read latency forces multi-region follower caches',
        details: [
          'Cross-ocean round trips wreck scroll responsiveness, so Meta runs **read-through follower cache tiers** inside every user-facing region.',
          'Writes route to the shard’s primary region and replicate **asynchronously** via binlogs, accepting brief eventual consistency for likes and posts.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'A 100M-follower celebrity triggers push fan-out and saturates workers',
        guardrail:
          'Enforce the **~50k follower hybrid cutoff** at publish time and cap max fan-out work per event inside queue workers.',
      },
      {
        failure: 'Hot celebrity post expires in cache and causes a thundering herd',
        guardrail:
          'Combine **singleflight request coalescing**, **hot-key salting** across shards, and **jittered TTLs** with background refresh before expiry.',
      },
      {
        failure: 'Shared cache accidentally leaks a friends-only or blocked user’s post',
        guardrail:
          'Cache **immutable post objects** separately from viewer permissions, and enforce a mandatory **per-viewer ACL and blocklist check** before rendering.',
      },
    ],
    interviewQA: [
      {
        question: 'How do you handle a celebrity with 100M followers posting without breaking News Feed?',
        shortAnswer:
          'Use Hybrid Fan-Out: push normal users’ posts to follower caches, but pull celebrity posts at read time.',
        keyPoints: [
          'Skip write fan-out for accounts over **~50k followers** so publishing stays one durable write instead of 100M queue jobs.',
          'On feed open, merge the user’s prebuilt Redis timeline with recent posts pulled from their followed celebrities’ hot caches.',
        ],
      },
      {
        question: 'How do you stop one viral post from melting a single cache shard?',
        shortAnswer:
          'Replicate hot keys across multiple shards via key salting and coalesce duplicate cache misses at the cache tier.',
        keyPoints: [
          'Detect hot post IDs and replicate copies under salted suffixes (**post:123#0..#9**) so reads spread across many Redis/TAO nodes.',
          'Use **request coalescing** (like TAO or singleflight) plus local L1 app-server caches so 10,000 concurrent misses fire one DB query.',
        ],
      },
      {
        question: 'If posts are heavily cached, how do you guarantee private or blocked posts never leak?',
        shortAnswer:
          'Never serve pre-filtered shared feeds blindly; enforce live per-viewer privacy, group ACL, and blocklist checks during hydration.',
        keyPoints: [
          'Store only **post_id** references in timelines and attach an audience policy token to every cached post object.',
          'Before ranking, a stateless **visibility filter** verifies viewer blocklists, friendships, and deletion tombstones, failing closed if policy lookup errors.',
        ],
      },
    ],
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
      'Client → L4 LB (Sticky TCP) → Stateful WS Gateways ↔ Redis Session Map → Chat Router → ScyllaDB | Media → S3 + CDN',
    straightAnswer: [
      {
        lead: 'Terminate persistent TCP sockets on stateful WebSocket gateways',
        details: [
          'Place an **L4 Load Balancer** in front so long-lived TCP connections stay sticky without L7 HTTP re-parsing overhead.',
          'Scale gateways by **RAM and OS file-descriptor limits** (typically 500k–1M sockets per tuned node), not just CPU usage.',
        ],
      },
      {
        lead: 'Route cross-node messages with a Redis session registry',
        details: [
          'Every online device registers **user_id → gateway_node** in a distributed **Redis session map** with a short heartbeat TTL.',
          'When Alice messages Bob on another gateway, the router looks up Bob’s node and forwards the frame via **gRPC or pub/sub**.',
        ],
      },
      {
        lead: 'Keep chat sockets tiny: E2E ciphertext only, media off-band',
        details: [
          'With **Signal-protocol E2E encryption**, clients encrypt messages before sending; servers only route opaque ciphertext and routing headers.',
          'Photos and videos never traverse chat sockets; clients upload encrypted blobs to **Object Storage + CDN** and send a tiny pointer.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Establish sticky WebSocket and register presence in Redis',
        details: [
          'Clients authenticate over TLS through an **L4 NLB** to a **WebSocket Gateway**, which writes **user_id → gateway_id** to Redis and refreshes heartbeats.',
        ],
      },
      {
        lead: 'Persist message to an LSM-tree store and acknowledge sender',
        details: [
          'Inbound messages receive a **Snowflake/time-ordered ID**, append fast to **Cassandra/ScyllaDB** (LSM-tree), and return a single check-mark ACK to the sender.',
        ],
      },
      {
        lead: 'Deliver live via RPC or park in offline inbox queue',
        details: [
          'The router checks Redis: online recipients receive the frame via **cross-node RPC** for double-check ACKs; offline recipients queue in an **offline inbox**.',
          'Offline messages trigger a lightweight **APNs/FCM push wake-up** and drain in strict order when the device reconnects.',
        ],
      },
      {
        lead: 'Offload encrypted photos and videos via presigned URLs',
        details: [
          'The sender encrypts media locally with a one-time AES key, uploads via **presigned S3 URL**, and sends the **CDN URL + key** over chat.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Persistent WebSockets (L4 LB)',
        whenItWins: 'Sub-50ms bidirectional chat, typing indicators, and read receipts with minimal per-message header overhead.',
        watchOut: 'Stateful connection pinning complicates deploys; requires graceful draining and fast reconnect jitter.',
      },
      {
        option: 'LSM-Tree Store (ScyllaDB/Cassandra)',
        whenItWins: 'Write-heavy append-only chat history partitioned by (chat_id, message_id) across global clusters.',
        watchOut: 'Range scans across unindexed fields are slow; eventual consistency requires client-side deduping.',
      },
      {
        option: 'Off-Band Object Storage + CDN',
        whenItWins: 'Photos, voice notes, and video attachments; keeps WebSocket RAM and bandwidth razor-thin.',
        watchOut: 'Requires client-side encryption before upload and TTL lifecycle cleanup after recipients download.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Large group chats multiply cross-gateway fan-out traffic',
        details: [
          'One message in a 1,000-member group triggers 999 lookups and deliveries across dozens of different WebSocket gateway nodes.',
          'Group services cap member counts, batch deliveries per destination gateway, and use **Sender Keys** so clients encrypt once per group.',
        ],
      },
      {
        lead: 'Global presence heartbeats can drown the network',
        details: [
          'Broadcasting online/offline transitions to every contact whenever mobile radios flap creates an **O(N²)** presence storm.',
          'WhatsApp fetches **last-seen** lazily only when opening a chat, debounces short disconnects, and caps heartbeat frequency.',
        ],
      },
      {
        lead: 'Multi-device sync breaks single-inbox message deletion',
        details: [
          'Historically WhatsApp deleted messages on delivery, but linking phones, laptops, and tablets requires independent per-device E2E sessions.',
          'Senders fan out encrypted copies per companion device ID, and servers hold per-device offline queues with a 30-day retention cap.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'A WebSocket gateway crashes and 500k clients reconnect simultaneously',
        guardrail:
          'Force clients to use **exponential backoff with random jitter** and drain rolling deploys slowly so L4 LBs and auth servers stay upright.',
      },
      {
        failure: 'Stale Redis session entries route messages to a dead gateway',
        guardrail:
          'Expire session keys via **short TTL heartbeats**, retry failed RPC hops once, and immediately fall back to the durable **offline inbox queue**.',
      },
      {
        failure: 'Flaky mobile networks cause duplicate sends or out-of-order chats',
        guardrail:
          'Attach a **client_msg_id** for idempotent deduplication on server and receiver, and order messages per conversation using **monotonic sequence IDs**.',
      },
    ],
    interviewQA: [
      {
        question: 'How does User A’s gateway deliver a message to User B on a different gateway?',
        shortAnswer:
          'Look up User B’s current gateway in a Redis session map and forward the message over internal RPC or pub/sub.',
        keyPoints: [
          'Every WebSocket gateway registers **user_id → gateway_node** in Redis with a heartbeat TTL as soon as a socket authenticates.',
          'If User B is offline or the RPC fails, the router persists the payload to B’s **offline inbox** and triggers push notification.',
        ],
      },
      {
        question: 'Why must photos and videos never flow through the WebSocket chat servers?',
        shortAnswer:
          'Multi-megabyte media clogs WebSocket TCP buffers and RAM, causing head-of-line blocking for tiny text messages.',
        keyPoints: [
          'Clients encrypt the media file locally, upload it directly to **Object Storage** via a presigned URL, and cache it on a **CDN**.',
          'Only a tiny JSON message containing the **CDN link, SHA-256 hash, and decryption key** crosses the E2E encrypted WebSocket channel.',
        ],
      },
      {
        question: 'If WhatsApp uses end-to-end encryption, how do servers route messages and store offline queues?',
        shortAnswer:
          'Envelope metadata stays readable for routing while the message body remains opaque ciphertext only endpoints can decrypt.',
        keyPoints: [
          'Servers read unencrypted headers (**sender, recipient, message_id, timestamp**) to route frames, persist offline queues, and send delivery receipts.',
          'Using the **Signal Double Ratchet**, devices exchange public key bundles via a key server; the backend never sees plaintext or private keys.',
        ],
      },
    ],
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
      'Merchant → API Gateway (Idempotency-Key) → Payment API → Sync Multi-AZ Postgres (Ledger + Outbox) → CDC/Kafka → Card Rails',
    straightAnswer: [
      {
        lead: 'Record money in an immutable double-entry ledger, never mutable balances',
        details: [
          'Never overwrite a single **balance = balance - 50** column; every movement appends balanced **debit and credit** journal lines summing to zero.',
          'Immutable entries give an unbreakable audit trail; refunds and chargebacks append reversing entries instead of mutating historical financial records.',
        ],
      },
      {
        lead: 'Enforce client Idempotency-Keys with a database unique constraint',
        details: [
          'Every payment retry carries the client’s **Idempotency-Key**, stored in a **PostgreSQL UNIQUE constraint** inside the same ACID transaction.',
          'Redis alone can evict keys or lose state on failover, causing catastrophic **double charges** when merchants retry after timeouts.',
        ],
      },
      {
        lead: 'Guarantee RPO = 0 durability and atomic Outbox event publishing',
        details: [
          'Commit ledger writes using **synchronous multi-AZ replication** so a zone power loss never loses an acknowledged payment (**RPO = 0**).',
          'Write webhook and Kafka events to a **Transactional Outbox** table in the same DB transaction so ledger commits and events never split.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Lock and validate the client Idempotency-Key in Postgres',
        details: [
          'Inside a serializable/ACID **PostgreSQL** transaction, insert **(merchant_id, idempotency_key)**; if it already exists, replay the saved response without charging again.',
        ],
      },
      {
        lead: 'Append balanced ledger entries and Outbox rows atomically',
        details: [
          'Record the pending charge state, append **debit/credit ledger lines** (debits = credits), and insert a **Transactional Outbox** event in one commit.',
        ],
      },
      {
        lead: 'Call card networks via state machine and relay Outbox events',
        details: [
          'An external gateway calls **Visa/Mastercard** outside the DB lock, then updates state via compare-and-swap while **Debezium CDC** relays Outbox rows to **Kafka**.',
        ],
      },
      {
        lead: 'Run nightly three-way bank settlement reconciliation jobs',
        details: [
          'Batch jobs compare Stripe’s internal **ledger**, card processor capture logs, and actual **bank settlement files**, flagging even a one-cent discrepancy immediately.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'DB Unique Idempotency Key',
        whenItWins: 'All money-moving APIs; strictly prevents double charges across retries, crashes, and failovers.',
        watchOut: 'Adds index write overhead; requires comparing request payload hashes to catch key reuse bugs.',
      },
      {
        option: 'Synchronous Multi-AZ Replication',
        whenItWins: 'Financial ledgers needing RPO = 0; zero lost committed transactions during AZ outages.',
        watchOut: 'Adds 2–5ms cross-AZ commit latency and pauses writes until quorum replica acknowledges.',
      },
      {
        option: 'Transactional Outbox + CDC',
        whenItWins: 'Reliable webhook and Kafka publishing without fragile two-phase commits across DB and broker.',
        watchOut: 'Delivers at-least-once; downstream webhook consumers and workers must also be idempotent.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Hot merchant accounts serialize concurrent ledger writes',
        details: [
          'A giant retailer processing 5,000 checkouts per second contends on one merchant balance row if updated synchronously on every charge.',
          'Stripe appends immutable **journal lines** lock-free and computes roll-up balances asynchronously or via **sharded sub-accounts** rolled up periodically.',
        ],
      },
      {
        lead: 'Single Postgres primaries cap global payment throughput',
        details: [
          'Eventually one primary database hits IOPS and WAL replication ceilings during Black Friday peaks across millions of merchants.',
          'Partition ledgers by **merchant_id** across isolated ACID database shards (or distributed SQL like **Spanner/CockroachDB**), keeping single-merchant transactions local.',
        ],
      },
      {
        lead: 'External bank rails fail slowly and unpredictably',
        details: [
          'Card networks and ACH banks suffer brownouts, partial timeouts, and multi-day clearing delays outside Stripe’s control.',
          'Payment state machines isolate slow issuer calls with **bulkheads**, circuit breakers, and explicit **unknown-outcome recovery polling** before retrying.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Network drops after card capture, so the merchant retries the charge',
        guardrail:
          'Enforce client **Idempotency-Key** via DB unique constraint and return the cached original result instead of issuing a second capture.',
      },
      {
        failure: 'Ledger commits in Postgres, then app crashes before publishing Kafka event',
        guardrail:
          'Use the **Transactional Outbox pattern** so the ledger write and event row commit together, and let CDC/relay publish reliably.',
      },
      {
        failure: 'Primary AZ fails and async replica loses last 3 seconds of charges',
        guardrail:
          'Run **synchronous multi-AZ quorum commits (RPO = 0)** on payment databases; reject new writes rather than acknowledging un-replicated money.',
      },
    ],
    interviewQA: [
      {
        question: 'Why is Redis alone unsafe for payment idempotency keys?',
        shortAnswer:
          'Redis can evict keys or drop writes on failover, allowing a retried payment request to double-charge the customer.',
        keyPoints: [
          'Enforce **Idempotency-Key** with a **PostgreSQL UNIQUE constraint** inside the exact same ACID transaction that records the payment.',
          'Store a hash of the request parameters alongside the key so accidental key reuse with a different amount fails loudly.',
        ],
      },
      {
        question: 'Why use a double-entry ledger instead of a simple accounts.balance column?',
        shortAnswer:
          'An append-only double-entry ledger guarantees mathematical conservation (debits = credits), full auditability, and safe reconciliation.',
        keyPoints: [
          'Every charge, fee, payout, and refund inserts immutable debit/credit pairs whose sum is strictly zero, making silent drift impossible.',
          'Never run UPDATE on historical money rows; correct mistakes via compensating entries and verify nightly against external **bank settlement files**.',
        ],
      },
      {
        question: 'How do you guarantee a committed payment always triggers its merchant webhook?',
        shortAnswer:
          'Write the payment and an Outbox event row in one ACID transaction, then relay Outbox rows asynchronously with retries.',
        keyPoints: [
          'Because both tables share one **PostgreSQL commit**, you eliminate the dual-write gap where the DB commits but Kafka/webhook dispatch crashes.',
          'A **Debezium CDC** relay publishes Outbox rows to Kafka with exponential backoff, and merchants deduplicate webhooks using the event ID.',
        ],
      },
    ],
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
      'Client → Route 53 GeoDNS → AWS Control Plane (Zuul + Circuit Breakers) | Video Bytes → Open Connect ISP Edge',
    straightAnswer: [
      {
        lead: 'Separate AWS Control Plane from Open Connect ISP video delivery',
        details: [
          '**AWS** runs the lightweight **Control Plane**: authentication, billing, playback licensing, search, and personalized home-screen rows.',
          '**Open Connect** custom flash/HDD appliances sit directly inside ISP networks, serving nearly **100% of video bytes** from one hop away.',
        ],
      },
      {
        lead: 'Pre-fill ISP edge servers overnight during off-peak hours',
        details: [
          'Unlike YouTube’s constant user uploads, Netflix has a **curated catalog** whose regional demand can be predicted ahead of release.',
          'Open Connect proactively pushes trending titles to ISP boxes at **2–6 AM off-peak**, avoiding expensive evening backbone congestion.',
        ],
      },
      {
        lead: 'Protect the Play button with circuit breakers and graceful degradation',
        details: [
          'Every downstream call wraps in **timeouts, bulkheads, and circuit breakers** so one slow microservice never exhausts gateway threads.',
          'If ML personalization or bookmarks fail, Netflix serves **cached generic Top-10 rows** so users can still press Play.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Encode masters in AWS and steer nightly Open Connect fills',
        details: [
          'Studio masters transcode on **AWS spot fleets** into per-title bitrates, then steering services replicate popular titles to **Open Connect ISP boxes** off-peak.',
        ],
      },
      {
        lead: 'Route app launches through Zuul gateway to regional AWS stacks',
        details: [
          '**Route 53 GeoDNS** sends viewers to the nearest **active-active AWS region**, where **Zuul/API Gateway** authenticates devices and fans out browse queries.',
        ],
      },
      {
        lead: 'Fall back cleanly when non-critical personalization services degrade',
        details: [
          'If the **ML recommendation service** trips its circuit breaker, the API returns pre-warmed **regional Top-10 and cached genre rows** in milliseconds.',
        ],
      },
      {
        lead: 'Hand the player signed Open Connect URLs for adaptive streaming',
        details: [
          'When the viewer clicks Play, the **Playback Service** checks DRM rights and returns top-ranked **ISP Open Connect URLs** using BGP locality.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Open Connect ISP Appliances',
        whenItWins: 'Predictable, massive curated catalogs; slashes transit fees and keeps 4K streams rock-steady.',
        watchOut: 'High upfront hardware CapEx and multi-year peering agreements with global ISPs.',
      },
      {
        option: 'Graceful Degradation Fallbacks',
        whenItWins: 'Protecting core revenue actions (Play) when secondary ML or social services fail.',
        watchOut: 'Stale or generic fallbacks must be tested constantly or they rot silently.',
      },
      {
        option: 'Multi-Region Active-Active Failover',
        whenItWins: 'Zero-downtime survival during an entire AWS region outage via automated traffic evacuation.',
        watchOut: 'Requires cross-region Cassandra/EVCache replication, extra standby headroom, and conflict resolution.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Whole-region AWS outages require automated traffic evacuation',
        details: [
          'Multi-AZ redundancy fails when a regional control plane, DNS resolver, or DynamoDB/network fabric degrades across an entire AWS region.',
          'Netflix runs **three active-active AWS regions** with continuous **Chaos Kong** drills that evacuate 100% of one region’s traffic in under 10 minutes.',
        ],
      },
      {
        lead: 'Active-active writes create cross-region state conflicts',
        details: [
          'When a user evacuates from us-east to eu-west, bookmarks, watch history, and active stream limits must already exist locally.',
          'Netflix replicates **Cassandra** asynchronously across regions using **last-write-wins** and idempotent playback markers, avoiding slow cross-ocean distributed locks.',
        ],
      },
      {
        lead: 'ISP peering saturation breaks naive shortest-path streaming',
        details: [
          'During a flagship premiere evening, a single local ISP appliance cluster can saturate its 100 Gbps NICs.',
          'Real-time telemetry feeds the **Open Connect steering plane** to shift new players seamlessly to regional IXP boxes or secondary ISP tiers.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'ML personalization service stalls and cascades timeouts to the API gateway',
        guardrail:
          'Trip a **circuit breaker** after fast timeouts, isolate thread pools with **bulkheads**, and serve cached **regional Top-10 fallback rows**.',
      },
      {
        failure: 'An entire AWS region suffers a control-plane or network brownout',
        guardrail:
          'Trigger **automated DNS and Zuul traffic evacuation** to healthy active-active regions with pre-provisioned surge capacity verified by **Chaos Kong**.',
      },
      {
        failure: 'Retry storms from millions of smart TVs crush recovering backend services',
        guardrail:
          'Enforce **client exponential backoff with jitter**, **adaptive concurrency limits**, and **priority load shedding** that drops analytics before playback calls.',
      },
    ],
    interviewQA: [
      {
        question: 'Why did Netflix build Open Connect instead of streaming video directly from AWS?',
        shortAnswer:
          'Serving petabytes from AWS costs a fortune in egress and clogs transit links; Open Connect parks video inside local ISPs.',
        keyPoints: [
          'Netflix keeps dynamic **Control Plane** logic (auth, billing, ML) in AWS for elasticity while offloading 100% of heavy video bytes.',
          'Pre-filling ISP flash appliances during **off-peak hours** eliminates peak backbone transit charges and cuts rebuffering dramatically.',
        ],
      },
      {
        question: 'What should happen if the ML recommendation engine goes down during Friday night peak?',
        shortAnswer:
          'Degrade gracefully: trip the circuit breaker immediately and serve pre-cached generic Top-10 rows so playback stays unaffected.',
        keyPoints: [
          'Separate critical **Play/DRM paths** from non-critical browse personalization using strict timeouts, isolated **bulkheads**, and circuit breakers.',
          'Every client and edge cache holds a **fallback catalog** so users still browse and stream instead of seeing an error screen.',
        ],
      },
      {
        question: 'How does Netflix survive a complete AWS region outage without dropping active streams?',
        shortAnswer:
          'Run active-active multi-region AWS stacks with async cross-region state replication and practice full evacuations via Chaos Kong.',
        keyPoints: [
          'Active video streams already flow from **Open Connect ISP boxes**, giving the control plane minutes to evacuate traffic cleanly.',
          '**Zuul/DNS steering** shifts API traffic to surviving regions backed by replicated **Cassandra** data and pre-warmed standby compute headroom.',
        ],
      },
    ],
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
      'Client → CDN + DNS → WAF/Gateway → L4/L7 LB → Stateless Apps → Cache + Sharded OLTP/Replicas | CDC → Kafka → Iceberg',
    straightAnswer: [
      {
        lead: 'Convert DAU into peak QPS, bandwidth, and 5-year storage first',
        details: [
          'Run **DAU × req/day ÷ 86,400** for avg QPS, then **× 3–5** for peak (1M DAU × 20 → **~232 avg, ~1,158 peak**).',
          'Multiply peak QPS by average payload size for **bandwidth**, and daily new bytes by **1,825 days × 3 replicas** for 5-year storage.',
        ],
      },
      {
        lead: 'Stack every infrastructure tier so each layer shields the next',
        details: [
          '**DNS** returns an IP to the client; **CDN** serves the frontend and media; **WAF/Gateway** filters abuse before **L4/L7 LBs** hit stateless apps.',
          '**Caches** absorb hot reads, **sharded OLTP + read replicas** persist state, and **queues + workers** decouple slow background jobs.',
        ],
      },
      {
        lead: 'Bridge OLTP to a Lakehouse for trillion-row analytics',
        details: [
          'Never run heavy BI scans or ML joins on live **OLTP Postgres/MySQL** shards — they destroy cache locality and checkout p99.',
          'Stream row changes via **Debezium CDC → Kafka** into **Iceberg/Snowflake** columnar storage so petabyte analytics run completely isolated.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Clarify scope, SLOs, and non-goals (Minutes 0–5)',
        details: [
          'Lock down 2–3 core flows, **read/write ratio**, consistency requirements (**CP vs. AP**), target **p99 latency**, and what is explicitly out of scope.',
        ],
      },
      {
        lead: 'Run back-of-the-envelope capacity math (Minutes 5–10)',
        details: [
          'Derive **average and 3×–5× peak QPS**, egress bandwidth, and **5-year storage** to prove whether you need CDN, caching, or DB sharding.',
        ],
      },
      {
        lead: 'Draw the clean end-to-end architecture (Minutes 10–25)',
        details: [
          'Trace every hop: **Client/CDN → DNS → WAF/Gateway → L4/L7 LB → Stateless Apps → Redis Cache → Sharded OLTP/Replicas + Async Workers**.',
          'Define API endpoints, core **database schema and shard key**, and off-band **Object Storage** paths for large media uploads.',
        ],
      },
      {
        lead: 'Deep-dive bottlenecks, failure modes, and analytics (Minutes 25–40)',
        details: [
          'Proactively attack your own design: hot keys, **SPOFs**, backpressure, multi-AZ failover, plus **CDC → Kafka → Iceberg/Snowflake** for offline analytics.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'OLTP (Postgres / Vitess / Spanner)',
        whenItWins: 'Low-latency point reads and ACID writes powering live user requests at millisecond p99.',
        watchOut: 'Full-table analytical scans lock buffers, spike CPU, and degrade live customer traffic.',
      },
      {
        option: 'OLAP / Lakehouse (Snowflake / Iceberg)',
        whenItWins: 'Columnar petabyte scans, BI dashboards, fraud ML training, and multi-year historical queries.',
        watchOut: 'Higher query latency and seconds-to-minutes CDC freshness; never serve hot checkout flows.',
      },
      {
        option: 'Cache + Read Replicas vs. Sharding',
        whenItWins: 'Use CDN, Redis, and read replicas first to scale read-heavy apps with minimal complexity.',
        watchOut: 'Only shard when write QPS or dataset size exceeds one primary node’s limits.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Read scaling hits a wall when writes saturate one primary',
        details: [
          'CDNs, Redis caches, and **read replicas** easily scale a 90%-read workload past 100k QPS without touching application SQL.',
          'Once write QPS or working-set RAM saturates one primary, you must partition horizontally with a **high-cardinality shard key**.',
        ],
      },
      {
        lead: 'OLTP databases collapse under trillion-row analytics queries',
        details: [
          'Row-oriented **B-Trees** read entire rows per lookup; scanning billions of events for dashboards thrashes disk I/O and stalls live traffic.',
          '**CDC (Debezium) → Kafka → Apache Iceberg / Snowflake** converts rows into compressed Parquet columns for fast, isolated petabyte analytics.',
        ],
      },
      {
        lead: 'Single-region ceilings force multi-region edge and data placement',
        details: [
          'At 10M+ global DAU, speed-of-light latency and blast-radius limits make a single cloud region unacceptable for Tier-1 apps.',
          'Push static assets and read replicas globally, and choose **active-passive** (strong CP) or **active-active** (AP/geo-partitioned) based on consistency needs.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Designing for average QPS instead of 3×–5× peak traffic spikes',
        guardrail:
          'Size every tier for **peak QPS plus N+1 failover headroom**, and verify bottlenecks under load before launch.',
      },
      {
        failure: 'Prematurely sharding or adding microservices before proving a real bottleneck',
        guardrail:
          'Start with **CDN + Cache + Read Replicas**, measure live saturation, and introduce sharding only when writes or storage force it.',
      },
      {
        failure: 'Analytics batch jobs or dashboards starve the live OLTP primary',
        guardrail:
          'Ban ad-hoc analytics on production primaries; stream changes via **CDC + Kafka** into a dedicated **Iceberg/Snowflake** warehouse.',
      },
    ],
    interviewQA: [
      {
        question: 'How do you estimate QPS, bandwidth, and storage for 1M DAU in two minutes?',
        shortAnswer:
          'Multiply DAU by daily actions, divide by ~100k seconds for average QPS, then scale 3×–5× for peak load.',
        keyPoints: [
          '1M DAU × 20 req/day ÷ 86,400 ≈ **232 avg QPS**; at **5× peak**, budget **~1,160 QPS** (~1,040 reads, ~116 writes).',
          'Multiply peak QPS by payload size for **bandwidth**, and daily writes × 1,825 days × 3 replicas for **5-year storage**.',
        ],
      },
      {
        question: 'When should you add a Lakehouse instead of querying a Postgres read replica?',
        shortAnswer:
          'Move to a Lakehouse once multi-terabyte scans, multi-service joins, or long historical retention exceed single-replica CPU and storage.',
        keyPoints: [
          'Stream live OLTP changes through **Debezium CDC → Kafka** into **Apache Iceberg** or **Snowflake** columnar Parquet tables.',
          'Columnar compression speeds billion-row aggregations 100× while isolating BI teams and ML pipelines from production **OLTP p99 latency**.',
        ],
      },
      {
        question: 'What separates a Staff-level system design interview answer from a mid-level diagram?',
        shortAnswer:
          'Staff engineers justify every box with capacity math, name exact trade-offs, and proactively design for failure modes and migrations.',
        keyPoints: [
          'Follow a crisp **4-step cadence**: Clarify SLOs → Capacity Math → Core End-to-End Flow → Bottlenecks, Failure Modes, and Observability.',
          'State concrete numbers (shard keys, p99 budgets, RPO/RTO, cost drivers) and explain what breaks next at **10× scale**.',
        ],
      },
    ],
  },
};
