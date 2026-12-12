import type { LessonPlaybook } from '../types/game';

export const PLAYBOOKS_PART_1: Record<string, LessonPlaybook> = {
  // =========================================================================
  // L1 — YOUR FIRST WEB APP
  // =========================================================================
  L1: {
    missionId: 'L1',
    code: '01',
    title: 'Your First Web App',
    subtitle: 'Client, DNS IP Lookup, Stateless Compute & SQL Storage',
    pdfFilename: '01-your-first-web-app.pdf',
    architectureFlow:
      'Client ↔ DNS (IP Lookup Only) · Client → Direct TCP/TLS → Stateless App Server → SQL DB',
    straightAnswer: [
      {
        lead: 'DNS only returns an IP; it never proxies app traffic',
        details: [
          'Your browser or phone asks a **DNS resolver** for `api.example.com` and caches the returned **IP address** for its TTL.',
          'The **Client** then opens a direct **TCP/TLS** connection to that IP—HTTP traffic bypasses DNS until the cached record expires.',
        ],
      },
      {
        lead: 'Keep app servers stateless so compute stays disposable',
        details: [
          '**App Servers** check auth, run business logic, and return JSON without keeping permanent user data in local RAM or disk.',
          'Because durable state lives in **SQL storage**, you can crash, patch, or replace any app server without losing records.',
        ],
      },
      {
        lead: 'Storage engine and compute runtime control p99 latency',
        details: [
          '**B-Tree** engines update disk pages in place for fast point reads; **LSM-Tree** engines buffer sequential writes and compact later.',
          '**Containers** keep warm DB pools and steady p99, whereas **Serverless** cuts idle bills at the cost of cold-start latency spikes.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Point your domain with low-TTL Route 53 records',
        details: [
          'Configure a 60-second TTL on **Route 53** or **Cloudflare DNS** at launch so emergency IP swaps propagate within minutes.',
        ],
      },
      {
        lead: 'Run stateless containers behind TLS 1.3 termination',
        details: [
          'Package your API in **Docker** on **ECS** or **Kubernetes**, reading secrets and DB strings from env vars rather than local files.',
        ],
      },
      {
        lead: 'Put PgBouncer in front of managed Postgres',
        details: [
          'Place **PgBouncer** in transaction-pooling mode before **RDS Postgres** so bursty app workers never exhaust database memory or connection limits.',
        ],
      },
      {
        lead: 'Track RED metrics and p99 before real traffic arrives',
        details: [
          'Instrument request **Rate, Errors, and Duration (p50/p95/p99)** plus DB CPU—averages conceal severe latency spikes hitting your slowest 1%.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'B-Tree (Postgres / InnoDB)',
        whenItWins: 'Read-heavy OLTP apps needing fast point lookups, range scans, and predictable p99 latency.',
        watchOut: 'Random write I/O amplifies on disk; heavy write bursts can trigger checkpoint stalls.',
      },
      {
        option: 'LSM-Tree (RocksDB / Cassandra)',
        whenItWins: 'Write-heavy ingestion, logs, and time-series where sequential disk appends beat random updates.',
        watchOut: 'Reads probe multiple SSTable levels; background compaction steals CPU and adds tail jitter.',
      },
      {
        option: 'Containers vs. Serverless',
        whenItWins: 'Containers win steady latency-sensitive APIs; serverless wins spiky, low-utilization workloads.',
        watchOut: 'Serverless cold starts spike p99 and can flood Postgres with short-lived connections.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'One app box hits CPU ceilings and SPOF risk',
        details: [
          'A single host caps out at hundreds to low thousands of RPS and drops every request during crashes or deploys.',
          'Next step: insert a **Load Balancer** across two or more stateless servers in separate availability zones for zero-downtime resilience.',
        ],
      },
      {
        lead: 'Repeated hot reads saturate a lone SQL primary',
        details: [
          'Once 80–95% of queries fetch identical posts or profiles, database CPU wastes cycles recomputing answers that rarely change.',
          'Next step: place **Redis** ahead of SQL for sub-millisecond reads and add **Read Replicas** to absorb heavy query volume.',
        ],
      },
      {
        lead: 'Co-locating app and database breaks independent scaling',
        details: [
          'Running compute and Postgres on one VM saves money early, yet one app memory leak immediately starves the DB buffer pool.',
          'Next step: isolate app compute and database storage onto separate hosts so you scale CPU, RAM, and NVMe IOPS independently.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Lone app or database host crashes and takes the site offline',
        guardrail: 'Run two+ stateless app instances across AZs and enable managed multi-AZ **RDS** automated failover with tested daily backups.',
      },
      {
        failure: 'Serverless burst opens thousands of connections and crashes Postgres',
        guardrail: 'Route queries through **PgBouncer** or **RDS Proxy**, enforce strict pool limits, and set statement timeouts on every DB call.',
      },
      {
        failure: 'High DNS TTL traps clients on a dead server IP',
        guardrail: 'Keep DNS TTLs near 60 seconds during cutovers and point DNS at a stable **Load Balancer** endpoint instead of raw IPs.',
      },
    ],
    interviewQA: [
      {
        question: 'Walk through what happens after a user opens your URL.',
        shortAnswer: 'The client resolves an IP via DNS, opens a direct TCP/TLS socket to your server, and runs HTTP against stateless compute.',
        keyPoints: [
          'DNS caches across browser, OS, and recursive resolvers; once resolved, DNS is completely off the HTTP request data path.',
          'After TCP and TLS handshakes, stateless compute verifies auth, queries **SQL** through a connection pool, and returns the response.',
        ],
      },
      {
        question: 'Why build stateless app servers early if you only run one box?',
        shortAnswer: 'Statelessness lets you restart, patch, and horizontally scale compute anytime without losing sessions, uploads, or in-flight user state.',
        keyPoints: [
          'Local RAM sessions vanish on deploy or crash, forcing brittle sticky routing that blocks autoscaling and rolling updates later.',
          'Keeping durable records in **SQL** and files in object storage makes every app instance an interchangeable, disposable container.',
        ],
      },
      {
        question: 'When should you pick an LSM-Tree engine over a B-Tree SQL database?',
        shortAnswer: 'Default to B-Tree for standard OLTP apps, switching to LSM-Tree only when sustained random write throughput saturates disk I/O.',
        keyPoints: [
          '**B-Trees** deliver fast, predictable point and range reads with full ACID transactions, fitting roughly 90% of web backends.',
          '**LSM-Trees** convert random updates into sequential WAL and memtable appends, trading extra read checks and compaction spikes for write speed.',
        ],
      },
    ],
  },

  // =========================================================================
  // L2 — HANDLING MORE USERS
  // =========================================================================
  L2: {
    missionId: 'L2',
    code: '02',
    title: 'Handling More Users',
    subtitle: 'Scale-Up vs. Scale-Out, L4/L7 Load Balancers & Stateless Pools',
    pdfFilename: '02-handling-more-users.pdf',
    architectureFlow:
      'Client → Multi-AZ Load Balancer (L4/L7 + Health Checks) → Stateless App Pool → Redis / SQL',
    straightAnswer: [
      {
        lead: 'Scale up for early simplicity; scale out for availability',
        details: [
          '**Vertical scaling** adds CPU and RAM to one host with zero code changes, yet hits hardware ceilings and stays a SPOF.',
          '**Horizontal scaling** puts a **Load Balancer** across identical stateless nodes, surviving host crashes and unlocking elastic autoscaling.',
        ],
      },
      {
        lead: 'L4 forwards raw TCP connections; L7 inspects HTTP traffic',
        details: [
          'An **L4 Load Balancer (NLB)** routes by IP and port at wire speed, handling millions of raw TCP or TLS streams cheaply.',
          'An **L7 Load Balancer (ALB/Envoy)** terminates TLS and reads paths, headers, and cookies for microservice routing, retries, and WAF rules.',
        ],
      },
      {
        lead: 'Zero-downtime deploys rely on draining and readiness probes',
        details: [
          'During deploys, the LB stops sending new requests while **connection draining** lets active HTTP calls finish cleanly before shutdown.',
          'Periodic **health checks** probe `/ready` every few seconds, pulling unhealthy hosts from rotation before users see prolonged outages.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Move sessions out of local RAM into Redis or JWTs',
        details: [
          'Externalize login sessions to replicated **Redis** (with TTL) or short-lived signed **JWTs** before placing a second app server behind an LB.',
        ],
      },
      {
        lead: 'Deploy a managed multi-AZ Load Balancer with TLS offload',
        details: [
          'Provision **AWS ALB/NLB** or **GCP Cloud Load Balancing** across at least two zones so the load balancer itself is never a SPOF.',
        ],
      },
      {
        lead: 'Separate lightweight `/live` and `/ready` health endpoints',
        details: [
          'Point LB health checks to `/ready` verifying local process readiness—never run slow SQL checks there or a DB blip kills every server.',
        ],
      },
      {
        lead: 'Set deregistration delay and graceful `SIGTERM` shutdown',
        details: [
          'Configure a 30-second **deregistration delay** and handle `SIGTERM` with a brief pre-stop pause so LB propagation lag never drops requests.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'L4 Load Balancer (NLB / Maglev)',
        whenItWins: 'Ultra-high PPS, raw TCP/gRPC streams, static IPs, or fronting an L7 proxy fleet.',
        watchOut: 'Cannot inspect URLs or HTTP headers; long-lived connections can skew backend load unevenly.',
      },
      {
        option: 'L7 Load Balancer (ALB / Envoy)',
        whenItWins: 'HTTP path/host routing, TLS termination, canary traffic splits, retries, and WAF rules.',
        watchOut: 'Higher CPU cost per request and extra TLS/HTTP parsing latency compared to pure L4.',
      },
      {
        option: 'Redis Sessions vs. Signed JWT',
        whenItWins: 'Redis allows instant session revocation; JWT avoids a network hop on every API call.',
        watchOut: 'JWTs stay valid until expiry; Redis adds a critical shared dependency on every request.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Sticky sessions ruin load balance and rolling deploys',
        details: [
          'Pinning users to one host via **sticky cookies** creates hot spots from power users and drops sessions whenever a host restarts.',
          'Next step: eliminate stickiness with shared **Redis** sessions or signed **JWTs** so every stateless container stays fully interchangeable.',
        ],
      },
      {
        lead: 'Software L7 proxies choke under massive TLS connection floods',
        details: [
          'Terminating millions of concurrent TLS handshakes and HTTP parsers overwhelms a single software L7 tier during sudden traffic spikes.',
          'Next step: place an **L4 tier (NLB/ECMP)** in front of an autoscaling fleet of **Envoy** or **NGINX** L7 proxies.',
        ],
      },
      {
        lead: 'Scaling app pools pushes the bottleneck straight to SQL',
        details: [
          'Adding ten stateless app servers multiplies concurrent queries and open sockets, rapidly pinning a single SQL primary at 100% CPU.',
          'Next step: introduce **Redis caching**, **PgBouncer** pooling, and **Read Replicas** before adding even more compute capacity.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'App exits immediately on `SIGTERM`, causing 502s during deploys',
        guardrail: 'Fail `/ready`, keep serving for 5–10s during LB health-check propagation lag, then drain active requests before process exit.',
      },
      {
        failure: 'Deep `/ready` check queries SQL and triggers fleet-wide eviction',
        guardrail: 'Keep LB readiness probes local to process health; alert on DB metrics separately so one SQL spike never evicts healthy app nodes.',
      },
      {
        failure: 'Self-hosted single NGINX or HAProxy VM becomes a SPOF',
        guardrail: 'Use a managed multi-AZ **ALB/NLB** or an active-active **BGP/Anycast** load balancer pair with automated failover.',
      },
    ],
    interviewQA: [
      {
        question: 'How do you run zero-downtime rolling deploys behind a Load Balancer?',
        shortAnswer: 'Boot new targets until `/ready` passes, deregister old ones, wait out LB propagation lag while draining in-flight calls, then exit.',
        keyPoints: [
          'Because LB nodes propagate target removal asynchronously over 2–5 seconds, apps must keep accepting brief traffic after receiving `SIGTERM`.',
          '**Connection draining** completes in-flight HTTP responses within a 30s window while expand-and-contract DB migrations keep old and new code compatible.',
        ],
      },
      {
        question: 'Why do in-memory sessions break behind a Load Balancer?',
        shortAnswer: 'Consecutive user clicks hit different servers lacking that session in RAM, randomly logging users out or breaking multi-step flows.',
        keyPoints: [
          'Round-robin or least-connections routing sends request one to Server A and request two to Server B without sharing process memory.',
          'Fix it by moving session state into replicated **Redis** or issuing short-lived, cryptographically signed **JWTs** verified on any node.',
        ],
      },
      {
        question: 'When do you put an L4 Load Balancer in front of L7 proxies?',
        shortAnswer: 'At high throughput, L4 spreads raw TCP flows at wire speed across a horizontally scaled fleet of CPU-heavy L7 proxies.',
        keyPoints: [
          'The **L4 NLB** provides static Anycast IPs and handles millions of packets per second without buffering or parsing HTTP payloads.',
          'The downstream **Envoy/NGINX** L7 pool scales independently to run TLS termination, header-based routing, retries, and rich request telemetry.',
        ],
      },
    ],
  },

  // =========================================================================
  // L3 — FASTER READS WITH A CACHE
  // =========================================================================
  L3: {
    missionId: 'L3',
    code: '03',
    title: 'Faster Reads with a Cache',
    subtitle: 'Cache-Aside, Invalidation Races, Stampedes & Hot Keys',
    pdfFilename: '03-faster-reads-with-a-cache.pdf',
    architectureFlow:
      'App Pool → Redis Cache (Hit: ~1ms) · Miss → SQL Database → Populate Cache (TTL + Jitter)',
    straightAnswer: [
      {
        lead: 'Cache-Aside keeps SQL authoritative and survives cache restarts',
        details: [
          'On a read, the app checks **Redis** first; on a miss, it queries **SQL**, returns the payload, and writes it with a **TTL**.',
          'Only actively requested keys occupy RAM, and if Redis restarts, traffic degrades gracefully to the database instead of failing outright.',
        ],
      },
      {
        lead: 'Delete-on-write plus TTL beats direct cache overwrites',
        details: [
          'Two concurrent writes can finish in opposite order between **SQL** and **Redis**, permanently pinning stale values if you update cache directly.',
          'Standard production rule: commit to **SQL** first, **DEL** the Redis key, and attach a bounded **TTL** to self-heal missed deletes.',
        ],
      },
      {
        lead: 'Stampedes happen when a hot key expires under concurrency',
        details: [
          'The instant a popular key expires, thousands of parallel misses bypass **Redis** and hammer **SQL** with identical queries at once.',
          'Stop herds with **singleflight (request coalescing)** so one worker queries SQL while peers wait, plus **jittered TTLs** to stagger expirations.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Audit query hit rates before caching a single table',
        details: [
          'Inspect `pg_stat_statements` for hot, low-churn reads; skip caching unique search queries or write-heavy counters where hit rates stay low.',
        ],
      },
      {
        lead: 'Configure managed Redis memory caps and strict client timeouts',
        details: [
          'Set `maxmemory`, **`allkeys-lfu`** eviction for skewed traffic, and tight 50ms client timeouts so a stalled **Redis** node never hangs app threads.',
        ],
      },
      {
        lead: 'Ship Cache-Aside with TTL jitter and singleflight coalescing',
        details: [
          'Add ±15% random **TTL jitter** to every `SET EX` and wrap hot miss paths in **singleflight** or a short distributed lock.',
        ],
      },
      {
        lead: 'Alert on hit-rate drops, evictions, and fallback DB CPU',
        details: [
          'Monitor cache hit ratio and `evicted_keys` alongside SQL CPU—silent fallbacks on Redis misses can melt Postgres without throwing cache errors.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Cache-Aside (Lazy Loading)',
        whenItWins: 'Read-heavy apps; only hot keys consume RAM and cache outages do not block writes.',
        watchOut: 'First read pays a miss penalty; brief staleness possible during concurrent write races.',
      },
      {
        option: 'Write-Through',
        whenItWins: 'Read-after-write flows needing fresh cache right after every single database commit.',
        watchOut: 'Adds write latency and wastes expensive RAM caching cold data nobody reads again.',
      },
      {
        option: 'Delete-on-Write + TTL',
        whenItWins: 'Default invalidation strategy minimizing out-of-order overwrite bugs across concurrent writers.',
        watchOut: 'Small race remains between a slow read-miss populate and a concurrent DB commit.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Caching actively hurts on unrepeated or write-heavy paths',
        details: [
          'Caching unique user filters, one-time tokens, or rapidly mutated counters adds a Redis RTT while delivering near-zero hit rates.',
          'Next step: bypass Redis on high-churn queries and invest in **SQL indexing**, query tuning, or **Read Replicas** instead.',
        ],
      },
      {
        lead: 'One Redis node hits single-threaded CPU and RAM ceilings',
        details: [
          'Redis executes commands largely on one core; above ~100k ops/sec or tens of GBs, tail latency climbs and forks stall memory.',
          'Next step: partition across **Redis Cluster** (16,384 hash slots) so keys spread horizontally across independent primary shards.',
        ],
      },
      {
        lead: 'One viral hot key overwhelms a single Redis shard',
        details: [
          'Even across twenty shards, one celebrity key hashes to a lone shard and saturates its CPU core and network NIC.',
          'Next step: add a 5–15s **in-process L1 cache** on app servers or **salt hot keys** across N replicated key copies.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Cold cache after Redis restart triggers a fatal SQL meltdown',
        guardrail: 'Pre-warm top keys before failover, enable **singleflight** on misses, and shed non-critical reads via circuit breakers if DB CPU spikes.',
      },
      {
        failure: 'Bots query nonexistent IDs and bypass Redis completely (penetration)',
        guardrail: 'Cache negative misses (`NULL` sentinel) with a 30–60s TTL, or reject invalid IDs upfront using a **Bloom filter**.',
      },
      {
        failure: 'Slow read-miss populate overwrites a newer DB commit with stale data',
        guardrail: 'Always pair **delete-on-write** with bounded TTLs; for strict paths, use versioned cache keys or **CDC** invalidation streams.',
      },
    ],
    interviewQA: [
      {
        question: 'Why delete a cache key on write instead of updating its value?',
        shortAnswer: 'Concurrent writers can finish in opposite order between SQL and Redis, leaving stale data pinned in cache until TTL expires.',
        keyPoints: [
          'Writer A commits v1 to SQL, Writer B commits v2 to SQL and Redis, then delayed Writer A overwrites Redis back to v1.',
          'Committing to **SQL** first, issuing `DEL`, and enforcing a bounded **TTL** eliminates overwrite races and guarantees automatic self-healing.',
        ],
      },
      {
        question: 'How do you stop a cache stampede when a viral key expires?',
        shortAnswer: 'Coalesce parallel misses with singleflight so only one query hits SQL, add TTL jitter, or refresh top keys before expiry.',
        keyPoints: [
          '**Singleflight** collapses duplicate in-flight misses per app server; a short Redis lease lock coordinates across the entire fleet.',
          'Background refresh or **probabilistic early expiration** recomputes hot homepage keys slightly before TTL hits zero so users never wait.',
        ],
      },
      {
        question: 'When does adding a Redis cache actually hurt system performance?',
        shortAnswer: 'When data is rarely re-read, mutated constantly, or demands strict consistency, caching adds extra latency, memory cost, and stale bugs.',
        keyPoints: [
          'Every cache miss pays two hops (Redis miss, SQL query, Redis write) instead of one fast, indexed database lookup.',
          'High-churn writes or unrepeated search queries thrash **LRU/LFU** eviction and kick genuinely hot records out of RAM.',
        ],
      },
    ],
  },

  // =========================================================================
  // L4 — FAST IMAGES WORLDWIDE
  // =========================================================================
  L4: {
    missionId: 'L4',
    code: '04',
    title: 'Fast Images Worldwide',
    subtitle: 'Where Frontend Lives, Edge CDN PoPs, Origin Shield & Signed URLs',
    pdfFilename: '04-fast-images-worldwide.pdf',
    architectureFlow:
      'Browser ← Edge CDN PoP (JS/CSS/Media) · Miss → Origin Shield → S3 · Dynamic API → App Pool',
    straightAnswer: [
      {
        lead: 'Your frontend runs in the browser, served from Edge CDN PoPs',
        details: [
          'CI uploads static **HTML, JS, CSS**, and images to **Object Storage (S3/R2)** and serves them from nearby **Edge CDN PoPs**.',
          'Neither **DNS** nor your **App Server** streams static bundles—the browser downloads JS once, executes locally, and sends API calls directly.',
        ],
      },
      {
        lead: 'Content-hashed bundles plus uncached `index.html` give atomic deploys',
        details: [
          'Name bundles `app.9f3a2c.js` with `Cache-Control: public, max-age=31536000, immutable` so browsers and edge PoPs cache assets forever.',
          'Serve `index.html` with `max-age=0, must-revalidate` so every new release immediately points browsers to fresh hashed URLs.',
        ],
      },
      {
        lead: 'Origin Shield collapses global edge misses into one origin fetch',
        details: [
          'Without a shield, one viral image triggers simultaneous misses from 200+ global **CDN PoPs**, hammering S3 and inflating egress bills.',
          'An **Origin Shield** adds a consolidated regional mid-tier cache so edge PoPs pull once from origin, cutting origin hits by 90%+.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Lock S3 private behind CloudFront or Cloudflare OAC',
        details: [
          'Disable public **S3** access, enable **Origin Access Control (OAC)**, and front buckets with **CloudFront** or **Cloudflare** over TLS 1.3 and HTTP/3.',
        ],
      },
      {
        lead: 'Upload hashed assets first and `index.html` last in CI',
        details: [
          'Sync immutable content-hashed JS/CSS/images to S3 first, verify uploads succeed, and publish uncached `index.html` last to prevent 404s.',
        ],
      },
      {
        lead: 'Enable Origin Shield and edge Brotli/WebP compression',
        details: [
          'Turn on **Origin Shield** in your bucket region and negotiate **WebP/AVIF** plus **Brotli** compression to shrink static payloads by 40–70%.',
        ],
      },
      {
        lead: 'Authorize private media with short-lived Signed URLs',
        details: [
          'Have your **App Server** verify auth and mint a 5-minute **CloudFront Signed URL** (or signed cookie) so edges stream private bytes directly.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'CDN + Object Storage',
        whenItWins: 'JS/CSS bundles, images, avatars, and public media needing global sub-50ms delivery.',
        watchOut: 'Wrong for uncacheable per-user mutations; bad headers trap browsers on stale assets.',
      },
      {
        option: 'Signed URLs vs. Signed Cookies',
        whenItWins: 'Signed URLs guard single files (invoices); signed cookies authorize multi-chunk video streams.',
        watchOut: 'Unique signature query params kill cache hit rates unless excluded from CDN cache keys.',
      },
      {
        option: 'Pull CDN vs. Push CDN',
        whenItWins: 'Pull CDNs auto-fetch on miss with minimal ops; push CDNs pre-stage huge rare files.',
        watchOut: 'Pull CDNs add one cold-miss latency hit on the first request per edge region.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Personalized dynamic APIs cannot share public CDN cache rules',
        details: [
          'Caching authenticated `/api/me` or account-specific JSON at shared edge PoPs risks leaking one user’s private payload to strangers.',
          'Next step: mark user-specific APIs `private, no-store` or cache only shared public fragments using strict `Vary` keys and edge auth.',
        ],
      },
      {
        lead: 'Long-lived signed URLs weaken instant compliance revocation',
        details: [
          'Once minted, a 24-hour signed URL keeps serving private documents from edge PoPs even after an account is banned or deleted.',
          'Next step: cap signed URL TTLs to 60–300 seconds and enforce fast revocation checks inside **Cloudflare Workers** or **Lambda@Edge**.',
        ],
      },
      {
        lead: 'Global 4K video streaming outgrows commercial CDN transit costs',
        details: [
          'Delivering terabits per second of HD video over public transit links hits steep egress bills and regional ISP peering congestion.',
          'Next step: chunk video into **HLS/DASH** segments across multi-CDN routing, or embed ISP-local caches like **Netflix Open Connect**.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Misconfigured CDN caches an authenticated API response and leaks PII',
        guardrail: 'Send `Cache-Control: private, no-store` on authenticated routes and separate static CDN domains from dynamic API origins.',
      },
      {
        failure: 'Deploy uploads `index.html` before hashed JS files, causing blank screens',
        guardrail: 'Upload hashed bundles first, publish `index.html` last, and retain prior release hashes in **S3** for at least 7 days.',
      },
      {
        failure: 'Random query parameters fragment cache keys and drop hit rate to 0%',
        guardrail: 'Strip tracking params (`utm_*`) and auth signatures from the CDN **cache key policy** so users share one cached edge copy.',
      },
    ],
    interviewQA: [
      {
        question: 'Where does the frontend actually live and run in production?',
        shortAnswer: 'Compiled HTML, JS, and CSS files live in S3, are cached by Edge CDN PoPs, and execute inside the user’s browser.',
        keyPoints: [
          '**DNS** only resolves your domain to a nearby CDN Anycast IP; your backend **App Servers** serve API calls, not static bundle bytes.',
          'Offloading static assets to **S3 + CDN** keeps heavy image downloads from burning app server CPU and socket limits.',
        ],
      },
      {
        question: 'How do you deploy frontend updates cleanly without stale cache bugs?',
        shortAnswer: 'Content-hash JS/CSS filenames with immutable 1-year headers, upload them first, and keep `index.html` uncached so browsers load the new manifest.',
        keyPoints: [
          'Every code change yields a brand-new hashed filename, avoiding slow, rate-limited global CDN purges on every deploy.',
          'Keeping previous hashed chunks in **S3** for several days stops open browser tabs from hitting 404s during lazy route loads.',
        ],
      },
      {
        question: 'How do you serve private user photos fast via CDN without proxying bytes?',
        shortAnswer: 'Your App Server verifies permissions and returns a short-lived Signed URL so the browser downloads encrypted media straight from the nearest PoP.',
        keyPoints: [
          'The edge PoP validates the cryptographic signature in microseconds without calling your backend or exposing the private **S3** bucket.',
          'Exclude signature query parameters from the CDN **cache key** so repeated authorized fetches still achieve high edge hit rates.',
        ],
      },
    ],
  },

  // =========================================================================
  // L5 — COPIES FOR HEAVY READING
  // =========================================================================
  L5: {
    missionId: 'L5',
    code: '05',
    title: 'Copies for Heavy Reading',
    subtitle: 'Leader-Follower Replication, WAL Streaming, Lag & Failover',
    pdfFilename: '05-copies-for-heavy-reading.pdf',
    architectureFlow:
      'Writes → Primary SQL (WAL Stream) → Async/Sync Read Replicas ← Read Queries (Lag-Aware)',
    straightAnswer: [
      {
        lead: 'Primary streams its Write-Ahead Log (WAL) to Read Replicas',
        details: [
          'Every `INSERT`, `UPDATE`, or `DELETE` commits to the Primary’s sequential **WAL**, which streams continuously over TCP to followers.',
          'Followers replay those **WAL** records to update local B-Tree pages, serving read-only SQL queries while all writes stay on Primary.',
        ],
      },
      {
        lead: 'Async vs. Sync replication trades write speed for zero data loss',
        details: [
          '**Async replication** commits on Primary immediately for low latency, but unshipped WAL bytes vanish if the Primary crashes abruptly.',
          '**Sync replication** waits for a standby to flush WAL before acking—delivering zero data loss (**RPO = 0**) at higher write latency.',
        ],
      },
      {
        lead: 'Replication lag triggers Read-Your-Writes and time-travel bugs',
        details: [
          'If a user edits a profile on Primary and refreshes against a lagging replica, their change disappears (**Read-Your-Writes** violation).',
          'Bouncing between a caught-up replica and a lagging replica makes comments vanish on reload (**Monotonic Reads** violation).',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Provision streaming replicas and alert on `pg_stat_replication` lag',
        details: [
          'Bootstrap **RDS/Postgres** replicas via base backup plus **WAL streaming**, paging on-call whenever `replay_lag` exceeds your staleness budget (e.g., 500ms).',
        ],
      },
      {
        lead: 'Split read and write connection pools in app or proxy',
        details: [
          'Route mutations and strict reads to the **Primary** pool and read-only queries to a **PgBouncer / RDS Proxy** reader pool across replicas.',
        ],
      },
      {
        lead: 'Fix Read-Your-Writes via Primary pinning or LSN checks',
        details: [
          'Record the writer’s last commit timestamp or Postgres **WAL LSN** in session state, pinning their reads to Primary for 3–5 seconds.',
        ],
      },
      {
        lead: 'Enforce fenced failover and keep immutable PITR backups',
        details: [
          'Run **Patroni + etcd** (or multi-AZ **RDS**) with leader-lease fencing to stop split-brain, plus continuous **WAL archiving** for Point-in-Time Recovery.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Async Replication',
        whenItWins: 'Read scaling and cross-region replicas where fast commits beat strict zero RPO.',
        watchOut: 'Replication lag creates stale reads; sudden Primary death drops unshipped commits.',
      },
      {
        option: 'Semi-Sync Replication',
        whenItWins: 'Core OLTP or financial primaries requiring zero data loss across two availability zones.',
        watchOut: 'Adds cross-AZ RTT per commit; slow standby disk I/O stalls Primary writes.',
      },
      {
        option: 'Read Replicas vs. Redis',
        whenItWins: 'Replicas handle ad-hoc SQL joins, filters, and sorts that key-value caches cannot run.',
        watchOut: 'Slower than RAM (~5–20ms) and still replay 100% of Primary write disk I/O.',
      },
    ],
    scaleBoundaries: [
      {
        lead: 'Replicas scale reads, yet every write still hits one Primary',
        details: [
          'Five replicas give 5x read capacity, but every follower replays 100% of writes and cannot relieve a write-saturated leader.',
          'Next step: once write IOPS or dataset size outgrows the largest single node, partition horizontally via **Database Sharding**.',
        ],
      },
      {
        lead: 'Heavy analytics on OLTP replicas trigger lag and query cancels',
        details: [
          'Long `GROUP BY` reports block WAL replay (`max_standby_streaming_delay`), causing aborted queries or minutes of lag for live users.',
          'Next step: stream changes via **CDC (Debezium)** into a columnar warehouse (**BigQuery, Snowflake, ClickHouse**) instead of querying OLTP replicas.',
        ],
      },
      {
        lead: 'Too many direct replicas saturate the Primary WAL sender',
        details: [
          'Streaming raw WAL directly to dozens of followers steals Primary network bandwidth and CPU needed by live user transactions.',
          'Next step: use **cascading replication** (Primary feeds one relay replica that fans WAL downstream) or offload hot lookups to **Redis**.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Accidental `DROP TABLE` or bad `DELETE` wipes Primary and replicas instantly',
        guardrail: 'Replicas are **NOT backups**; keep immutable daily snapshots plus archived WAL for **Point-in-Time Recovery (PITR)** and delayed standbys.',
      },
      {
        failure: 'Split-brain: promoted replica and resurrected Primary both accept writes',
        guardrail: 'Enforce strict **fencing** (STONITH, revoked VPC routes, or **Patroni/etcd** leader leases) so a deposed leader cannot accept another write.',
      },
      {
        failure: 'Bulk migration causes minutes of replication lag across all replicas',
        guardrail: 'Run throttled batched backfills (`pg_repack`) and auto-fallback reader routing to Primary whenever replica `replay_lag` breaches threshold.',
      },
    ],
    interviewQA: [
      {
        question: 'A user edits their bio, refreshes, and sees old text. How do you fix it?',
        shortAnswer: 'That is Read-Your-Writes lag; pin the writer’s reads to Primary briefly after mutations or wait until the replica reaches their WAL LSN.',
        keyPoints: [
          'Store a `last_write_ts` cookie or Postgres **LSN** on mutation and route that user’s reads to Primary for 3–5 seconds.',
          'Prevent **Monotonic Reads** (time jumping backward) by hashing a user’s read session consistently to one replica instead of random round-robin.',
        ],
      },
      {
        question: 'Why are read replicas never a substitute for database backups?',
        shortAnswer: 'Replication replays human mistakes at wire speed, so an accidental `DROP TABLE` or bad `UPDATE` destroys every replica within milliseconds.',
        keyPoints: [
          'Replicas protect against hardware loss and scale read throughput, not logical corruption, buggy deploys, or accidental deletions.',
          'Real disaster recovery requires immutable snapshots plus continuous **WAL archiving** so you restore to the exact second before the mistake (**PITR**).',
        ],
      },
      {
        question: 'What breaks if you promote an async replica during a network partition?',
        shortAnswer: 'Unshipped commits are lost and split-brain occurs if the isolated old Primary keeps accepting writes from partitioned app servers.',
        keyPoints: [
          'Without **fencing** (power-off, revoked network routes, or expired **etcd** leases), two leaders commit conflicting transactions simultaneously.',
          'Merging diverged WAL histories manually is slow and lossy; always fence the old Primary before opening writes on the promoted replica.',
        ],
      },
    ],
  },
};
