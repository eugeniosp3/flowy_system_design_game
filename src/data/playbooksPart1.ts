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
      'Browser (Runs JS) ──DNS Lookup──> Route 53 (IP Only) · Browser ──Direct TLS──> Stateless App ──> PgBouncer ──> Primary Postgres',
    topologyDiagram: [
      'Browser (Runs JS) ──[1. api.app.com?]──> DNS (Route 53 / Cloudflare)',
      '   │ <──────────────[2. 203.0.113.10, TTL 60s]────┘',
      '   │ (DNS is OFF the request path until TTL expires)',
      '   └─>[3. Direct TCP/TLS + HTTP]──> App Container (Stateless API)',
      '                                       │ SQL over pooled sockets',
      '                                       └─> PgBouncer ──> Primary SQL',
      '                                           (Tx Pool)     (B-Tree + WAL)',
    ].join('\n'),
    realWorldSnippet: {
      title: 'PgBouncer Pooling & Postgres Query Guardrails',
      code: [
        '# pgbouncer.ini: 2,000 app sockets -> 40 warm Postgres backends',
        'pool_mode = transaction',
        'max_client_conn = 2000',
        'default_pool_size = 40',
        "ALTER ROLE api SET statement_timeout = '2s'; -- Postgres guardrail",
        'EXPLAIN (ANALYZE, BUFFERS) SELECT id FROM users WHERE email = $1;',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'One clean wire from Public Internet (or DNS) into an App Server and SQL box, hiding frontend execution, TLS handshakes, and connection pooling.',
      prodReality:
        'Browsers download static JS/HTML separately, resolve **Route 53** once per TTL, open direct **TLS 1.3** sockets to containers, and query **RDS Postgres** through **PgBouncer**.',
      biggestCaveat:
        'Every Postgres connection forks an OS process (~5–10 MB RAM). Without **PgBouncer**, a modest app autoscale or serverless burst exhausts `max_connections` and locks out users.',
    },
    straightAnswer: [
      {
        lead: 'Where does the frontend run? Inside the user’s browser, not your API',
        details: [
          'Your backend **App Server** does not paint UI per click; the browser downloads compiled **HTML/JS/CSS** once and executes rendering logic locally.',
          'That browser code then sends JSON `fetch()` calls to your API—offloading UI work to user devices while keeping rules authoritative on the server.',
        ],
      },
      {
        lead: 'Does DNS call my server? Never—it is just a cached phonebook',
        details: [
          'The client asks a recursive **DNS resolver** (`1.1.1.1`/`8.8.8.8`) for `api.app.com`, caches the returned IP for its **TTL**, and stops contacting DNS.',
          'Every HTTP request opens a direct **TCP + TLS 1.3** socket to that IP—if **Route 53** blips briefly, already-cached clients keep working uninterrupted.',
        ],
      },
      {
        lead: 'Keep compute stateless and push all durability into SQL + WAL',
        details: [
          'Never store uploads or user state in app RAM or local disk—stateless containers let you crash, patch, or redeploy anytime with zero data loss.',
          '**Postgres** writes commits sequentially to its **Write-Ahead Log (WAL)** before updating **B-Tree** pages, guaranteeing crash recovery alongside millisecond indexed reads.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Publish low-TTL DNS records pointing at a stable ingress endpoint',
        details: [
          'Set a **60-second TTL** on **Route 53** or **Cloudflare DNS** at launch so emergency IP swaps propagate globally in minutes rather than hours.',
        ],
      },
      {
        lead: 'Containerize a stateless API behind automated TLS 1.3 termination',
        details: [
          'Package the API in **Docker** on **ECS** or **Kubernetes**, loading secrets and DB strings via env vars—never local files.',
          'Terminate **TLS 1.3** with auto-renewed **ACM** or **Let’s Encrypt** certs so an expired certificate never causes a surprise outage.',
        ],
      },
      {
        lead: 'Place PgBouncer in transaction-pooling mode ahead of managed Postgres',
        details: [
          'Front **RDS Postgres** with **PgBouncer** (or **RDS Proxy**) so hundreds of bursty app workers multiplex cleanly onto 20–40 warm DB backends.',
        ],
      },
      {
        lead: 'Enforce query timeouts, safe schema migrations, and tested PITR backups',
        details: [
          'Set **5s HTTP timeouts** and **2s Postgres `statement_timeout`** so one unindexed scan cannot pin every worker thread across the box.',
          'Ship expand-and-contract migrations (add nullable column, backfill, swap, drop later) and test restoring continuous **WAL** archives regularly.',
        ],
      },
      {
        lead: 'Track RED metrics and `pg_stat_statements` before user #1 arrives',
        details: [
          'Alert on request **Rate, Errors, and p50/p95/p99 Duration** plus DB pool wait time—averages completely hide pain hitting your slowest 1%.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'B-Tree (Postgres / InnoDB)',
        whenItWins: 'Default for 90% of OLTP apps needing fast point lookups, range queries, ACID safety, and steady p99.',
        watchOut: 'Random writes rewrite 8 KB pages in place; heavy write bursts can trigger checkpoint I/O stalls.',
      },
      {
        option: 'LSM-Tree (RocksDB / Cassandra)',
        whenItWins: 'Sustained write-heavy ingestion, telemetry, and logs where sequential appends beat random disk I/O.',
        watchOut: 'Reads probe multiple SSTable levels; background compaction steals CPU and injects tail latency jitter.',
      },
      {
        option: 'Containers vs. Serverless',
        whenItWins: 'Containers keep warm DB pools and flat p99; **Lambda** wins spiky, bursty, or idle-heavy workloads.',
        watchOut: 'Serverless cold starts add 200–800ms p99 spikes and flood Postgres connections without **RDS Proxy**.',
      },
      {
        option: 'App Pool vs. PgBouncer',
        whenItWins: 'In-app pooling fits 1–2 tiny services; **PgBouncer** scales smoothly across dozens of pods or lambdas.',
        watchOut: 'Transaction pooling breaks session-level prepared statements and `LISTEN/NOTIFY` unless bypassed.',
      },
    ],
    capacityMath: [
      '**PgBouncer RAM math**: Direct Postgres burns **2,000 pods × 8 MB = 16 GB**; pooling onto **40 warm backends** uses **320 MB** (**50x less RAM**).',
      '**Single-box API ceiling**: One **4-vCPU** app host spending **2 ms CPU/req** caps at **4 ÷ 0.002 = 2,000 RPS** (~**1,400 RPS** safe at 70% CPU).',
      '**Primary SQL headroom**: **10M rows × 500 B = 5 GB** table (**~12 GB** with indexes + WAL), fitting inside **16 GB RAM** for **5k–10k reads/s**.',
    ],
    rulesOfThumb: [
      '**DNS is out-of-band**: clients resolve the IP once per TTL, then talk directly to your server over **TCP/TLS**.',
      '**Start boring with Postgres**: one well-indexed **B-Tree** primary handles **5k–10k reads/s** and **1k–2k writes/s** before sharding.',
      '**Bound every socket and query**: multiplex via **PgBouncer** and set **`statement_timeout`** so one bad query never cascades.',
      '**Never co-locate app and DB in prod**: one app memory leak will evict Postgres’s shared buffer pool immediately.',
    ],
    scaleBoundaries: [
      {
        lead: 'One app box caps out on CPU and stays a hard SPOF (~500–2,000 RPS)',
        details: [
          'A single 4-vCPU host saturates at a few thousand JSON RPS and drops 100% of active users during kernel patches or crashes.',
          '**Next step**: insert a multi-AZ **Load Balancer (ALB)** across 2+ stateless containers for elastic scale and zero-downtime deploys.',
        ],
      },
      {
        lead: 'Repeated hot reads pin Postgres CPU (>70% CPU on identical rows)',
        details: [
          'Once 80–95% of queries fetch identical profiles, feeds, or catalog items, SQL burns cycles repeatedly scanning unchanged B-Tree pages.',
          '**Next step**: add **Redis/Valkey** Cache-Aside for ~1ms lookups and **Read Replicas** to absorb heavy uncacheable queries.',
        ],
      },
      {
        lead: 'Vertical SQL scaling hits disk IOPS and failover limits (~1–4 TB)',
        details: [
          'Scaling one **RDS** node up to 64–128 vCPUs buys years of simplicity, yet maintenance windows and single-writer limits eventually bite.',
          '**Next step**: offload media to **S3 + CDN**, add read replicas, and partition hot tables before considering full sharding.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'App autoscale or Lambda burst exhausts Postgres `max_connections`',
        guardrail: 'Route traffic through **PgBouncer** (transaction mode), cap per-pod pool sizes, and enforce strict **2s `statement_timeout`** limits.',
      },
      {
        failure: '24-hour DNS TTL pins half your users to a dead server IP after failover',
        guardrail: 'Keep DNS TTLs near **60 seconds** and point records at a managed **ALB/Cloudflare** alias instead of raw instance IPs.',
      },
      {
        failure: 'One missing index stalls worker threads and triggers cascading 504s',
        guardrail: 'Inspect slow queries with `EXPLAIN ANALYZE`, enforce tight DB/HTTP timeouts, and move ad-hoc reports off the primary.',
      },
    ],
    interviewQA: [
      {
        question: 'Wait—where does the frontend actually run, and does DNS proxy my API traffic?',
        shortAnswer:
          'The frontend runs inside the user’s browser, and DNS only returns an IP address before stepping completely off the request path.',
        keyPoints: [
          'Browsers fetch compiled **HTML/JS/CSS** once (ideally from **S3 + CDN**), execute UI code locally, and send HTTPS API requests to your backend.',
          'Recursive resolvers cache **Route 53** answers for the TTL; HTTP packets flow directly over **TCP + TLS 1.3** to your server IP.',
        ],
      },
      {
        question: 'Why make app servers stateless on day one if I only run a single machine?',
        shortAnswer:
          'Retrofitting statelessness during a traffic spike is brutal—keeping state out of local RAM makes restarts and scale-out effortless immediately.',
        keyPoints: [
          'In-memory sessions and local disk uploads vanish on container restarts, locking you into downtime deploys and fragile vertical upgrades.',
          'Keeping durable records in **Postgres** and files in **S3** lets you clone pods behind an **ALB** in minutes with zero code rewrites.',
        ],
      },
      {
        question: 'Why add PgBouncer instead of just cranking Postgres `max_connections` to 5,000?',
        shortAnswer:
          'Postgres spawns an OS process per connection, so thousands of sockets burn gigabytes of RAM and crush CPU via context switching.',
        keyPoints: [
          'Each connection consumes **5–10 MB** plus snapshot-lock overhead; past ~300–500 active connections, Postgres throughput drops sharply.',
          '**PgBouncer** in transaction mode lets 2,000 app workers share **30–50 warm DB backends**, cutting memory and stabilizing p99.',
        ],
      },
      {
        question: 'When should you choose an LSM-Tree engine over a B-Tree SQL database?',
        shortAnswer:
          'Default to B-Tree (Postgres) for 90% of OLTP apps; pick LSM-Tree only when sustained random write throughput saturates disk IOPS.',
        keyPoints: [
          '**B-Trees** deliver fast point/range reads and full **ACID** transactions with predictable latency for almost every standard web backend.',
          '**LSM-Trees** (**RocksDB, Cassandra**) batch random writes into sequential WAL/memtable appends, trading read amplification and compaction spikes for write speed.',
        ],
      },
    ],
    interviewSoundbite:
      'On day one, keep **compute stateless**, treat **DNS as a cached phonebook**, and push all durability into **Postgres with WAL**. Front it with **PgBouncer** and a **2-second `statement_timeout`** so burst traffic scales cleanly without exhausting connections.',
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
      'Client ──TLS──> Multi-AZ LB (NLB/ALB + /ready Probes) ──> N Stateless App Pods ──> Redis (Sessions) + PgBouncer/SQL',
    topologyDiagram: [
      'Client ──TLS──> Multi-AZ ALB (L7: /ready every 5s, Least-Busy)',
      '                   ├─> App Pod 1 (Stateless) ──┐',
      '                   ├─> App Pod 2 (Stateless) ──┼─> Redis (Sessions)',
      '                   └─> App Pod 3 (Draining!) ──┼─> PgBouncer ──> SQL',
      '                                               │',
      'Deploy: Fail /ready ──> Wait 10s (LB lag) ──> Drain 30s ──> Exit',
      'Routing: Power-of-2 / Least-Busy across healthy pods (no RAM state)',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Kubernetes Zero-Downtime Probe & PreStop Drain',
      code: [
        'terminationGracePeriodSeconds: 45  # 10s LB lag + 35s active drain',
        'containers:',
        '- name: api',
        '  readinessProbe:',
        '    httpGet: { path: /ready, port: 8080 }  # local only; never SQL',
        '  lifecycle: { preStop: { exec: { command: ["sleep", "10"] } } }',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'A single Load Balancer node fanning traffic neatly across identical App Servers, skipping login session sharing, TLS termination, and rolling deploy shutdowns.',
      prodReality:
        'A managed multi-AZ **ALB/NLB** pair terminates **TLS**, probes `/ready` every 5s, routes across autoscaling pods, and relies on **Redis** or **JWTs** for shared sessions.',
      biggestCaveat:
        'If a pod exits immediately on `SIGTERM`, ALB nodes keep routing traffic to it for 2–5s of propagation lag—blasting users with **502 errors** on every deploy.',
    },
    straightAnswer: [
      {
        lead: 'If I add 4 app servers, where do logged-in sessions go?',
        details: [
          'Never in local server RAM: if click #1 hits Pod A and click #2 hits Pod B, Pod B has no session and immediately logs the user out.',
          'Move sessions to replicated **Redis/Valkey** (instant logout/revocation) or issue short-lived signed **JWTs** verified locally on any pod with zero network hop.',
        ],
      },
      {
        lead: 'How do deploys work without dropping active user requests?',
        details: [
          'Your orchestrator boots new pods until `/ready` passes, then removes old pods from the **ALB** target group while letting active requests finish cleanly.',
          'Because LB nodes propagate removals asynchronously over 2–5s, old pods must fail `/ready`, pause **5–10s**, **drain** in-flight calls, and only then exit.',
        ],
      },
      {
        lead: 'L4 (NLB) moves raw TCP at wire speed; L7 (ALB/Envoy) inspects HTTP',
        details: [
          '**L4 Load Balancers (AWS NLB)** route by IP/port at millions of PPS with sub-millisecond delay and static Anycast IPs, without reading HTTP headers.',
          '**L7 Load Balancers (ALB/Envoy)** terminate **TLS** and inspect URLs, headers, and cookies for path routing, canary traffic splits, retries, and WAF rules.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Move login sessions out of local RAM into Redis or signed JWTs',
        details: [
          'Externalize sessions to multi-AZ **Redis** (with sliding TTL) or **15-min signed JWT + refresh token** before adding a second app server.',
        ],
      },
      {
        lead: 'Provision a managed multi-AZ Load Balancer with TLS 1.3 offload',
        details: [
          'Deploy **AWS ALB** (or **NLB -> Envoy** fleet) across at least two availability zones so the load balancer itself is never a SPOF.',
        ],
      },
      {
        lead: 'Split `/live` and `/ready` probes and keep `/ready` strictly local',
        details: [
          'Point ALB health checks at `/ready` verifying only local process readiness—never query **Postgres** there or a brief DB blip evicts every healthy pod.',
        ],
      },
      {
        lead: 'Enable Least-Outstanding-Requests routing and graceful `SIGTERM` draining',
        details: [
          'Use **Least-Outstanding-Requests** (or **Power-of-Two-Choices**) over blind round-robin so slow calls never pile onto one struggling pod.',
          'Configure a **30s deregistration delay** plus a **10s `preStop` sleep** on `SIGTERM` to absorb LB propagation lag with zero 502s.',
        ],
      },
      {
        lead: 'Autoscale on CPU or active queue depth with multi-AZ floor capacity',
        details: [
          'Target **60–70% CPU** (or requests-per-target) in **ASG/HPA** while keeping a minimum of **2+ pods across 2 AZs** to survive any zone loss.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'L4 (AWS NLB / Maglev)',
        whenItWins: 'Millions of PPS, raw TCP/WebSockets, static Anycast IPs, or fronting an L7 **Envoy** proxy fleet.',
        watchOut: 'No URL/header routing; long-lived HTTP/2 or gRPC TCP sockets skew traffic unevenly onto older pods.',
      },
      {
        option: 'L7 (AWS ALB / Envoy)',
        whenItWins: 'Path/host routing, TLS offload, canary splits, per-RPC gRPC balancing, retries, and WAF rules.',
        watchOut: 'Higher per-request CPU cost and ~1–3ms TLS/HTTP parsing overhead compared to pure L4.',
      },
      {
        option: 'Redis Sessions vs. Signed JWT',
        whenItWins: '**Redis** gives instant revocation and rich session state; **JWT** eliminates a network hop on every call.',
        watchOut: 'JWTs stay valid until expiry unless denylisted; Redis becomes a Tier-0 auth dependency per request.',
      },
      {
        option: 'Round-Robin vs. Least-Busy',
        whenItWins: 'Round-robin suits uniform 5ms routes; **Least-Outstanding / P2C** slashes p99 when query weights vary.',
        watchOut: 'Pure least-connections can flood a freshly booted cold pod unless **slow-start** ramp-up is enabled.',
      },
    ],
    capacityMath: [
      '**Multi-AZ pod sizing**: **8,000 RPS ÷ 1,000 RPS/pod = 8 pods**; deploy **12 pods across 3 AZs** so **2 AZs** survive a full zone outage.',
      '**Redis session memory**: **5M active sessions × 512 B = 2.56 GB** (**~4 GB** with Redis overhead), fitting cleanly on one multi-AZ **8 GB** pair.',
      '**Deploy 502 blast math**: At **1,000 RPS/pod**, exiting **3 seconds** before ALB propagation drops **3,000 live requests**—a **10s `preStop` sleep** eliminates it.',
    ],
    rulesOfThumb: [
      '**Scale up for simplicity, scale out for survival**: vertical upgrades hit hardware walls and leave a hard **SPOF**.',
      '**Sticky sessions are a red flag**: cookie pinning creates hot pods, breaks autoscaling, and logs users out on deploys.',
      '**Never ping Postgres in `/ready`**: one 2-second DB hiccup makes the LB evict **100% of healthy app pods** at once.',
      '**Always pause on `SIGTERM`**: fail `/ready` and keep serving **5–10s** while LB nodes asynchronously drop your IP.',
    ],
    scaleBoundaries: [
      {
        lead: 'Scaling stateless pods pushes the bottleneck straight into Postgres (>10–20 pods)',
        details: [
          'Adding 15 app servers multiplies concurrent queries and open DB sockets, rapidly driving a single SQL primary to 100% CPU.',
          '**Next step**: add **PgBouncer**, **Redis** caching, and **Read Replicas** before adding even more app compute.',
        ],
      },
      {
        lead: 'Single L7 proxy tier chokes under TLS handshake floods (>50k–100k RPS)',
        details: [
          'Terminating tens of thousands of new TLS handshakes and parsing HTTP headers overwhelms a small software L7 tier during flash spikes.',
          '**Next step**: front an autoscaling **Envoy/NGINX** L7 fleet with an **L4 tier (NLB/ECMP)** using **Maglev consistent hashing**.',
        ],
      },
      {
        lead: 'Multiplexed HTTP/2 and gRPC streams break L4 load balancing',
        details: [
          'Because gRPC sends thousands of RPCs over one persistent TCP connection, an L4 NLB pins an entire upstream client onto one pod.',
          '**Next step**: rebalance per-request at **L7 (Envoy/ALB)** or enable client-side **gRPC lookaside load balancing**.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Pod exits immediately on `SIGTERM`, causing 502 spikes during every deploy',
        guardrail: 'Return 503 on `/ready`, wait **5–10s** (`preStop`) for LB propagation lag, drain in-flight calls up to 30s, then exit.',
      },
      {
        failure: 'Deep `/ready` check queries SQL and triggers fleet-wide LB eviction',
        guardrail: 'Check only local process health in `/ready`; monitor DB health out-of-band and degrade gracefully via circuit breakers.',
      },
      {
        failure: 'Self-hosted single NGINX or HAProxy VM crashes and takes the site dark',
        guardrail: 'Use managed multi-AZ **ALB/NLB** or an active-active **BGP/Anycast** LB pair with automated health failover.',
      },
    ],
    interviewQA: [
      {
        question: 'If I add 4 app servers, where do logged-in sessions go—and why avoid sticky sessions?',
        shortAnswer:
          'Put sessions in replicated Redis or signed JWTs; sticky cookies create hot pods and still drop users whenever a server restarts.',
        keyPoints: [
          '**Sticky sessions** pin heavy users and corporate NAT offices to one pod, ruining load balance and blocking clean autoscaling scale-in.',
          '**Redis sessions** enable instant revocation on logout or ban; short-lived **JWTs** skip per-request lookups when paired with refresh token rotation.',
        ],
      },
      {
        question: 'Walk through a real zero-downtime rolling deploy behind an ALB.',
        shortAnswer:
          'Boot new pods until `/ready` passes, deregister old pods, keep serving through LB propagation lag, drain active calls, then exit.',
        keyPoints: [
          'ALB nodes remove deregistered targets asynchronously over **2–5 seconds**, so exiting immediately on `SIGTERM` causes **502 Bad Gateway** bursts.',
          'Pair a **10s `preStop` wait**, **30s connection draining**, and backward-compatible DB schemas so old and new code run side-by-side cleanly.',
        ],
      },
      {
        question: 'Why do large systems put an L4 Load Balancer in front of L7 proxies?',
        shortAnswer:
          'L4 spreads raw TCP flows at wire speed across an autoscaling pool of CPU-heavy L7 proxies so neither layer becomes a bottleneck.',
        keyPoints: [
          '**L4 (NLB/Maglev)** supplies static Anycast IPs and forwards millions of packets/sec without buffering HTTP bodies or terminating TLS.',
          'Downstream **Envoy/NGINX** L7 pods scale horizontally to run TLS decryption, URL routing, retries, WAF inspection, and per-RPC gRPC balancing.',
        ],
      },
      {
        question: 'Why does querying Postgres inside `/ready` cause catastrophic outages?',
        shortAnswer:
          'One two-second database hiccup makes every healthy pod fail `/ready` simultaneously, causing the LB to pull your entire fleet offline.',
        keyPoints: [
          'Even cached or static endpoints start returning **503 Service Unavailable**, and Kubernetes/ECS often compounds it with a restart storm.',
          'Keep LB readiness probes strictly local to the process; protect DB-backed routes with per-query timeouts, fallbacks, and separate alerts.',
        ],
      },
    ],
    interviewSoundbite:
      'Scale out horizontally behind a **multi-AZ L7 Load Balancer** using **Least-Outstanding-Requests**, keep **sessions in Redis or signed JWTs**, and keep `/ready` strictly local. Pair a **10-second `preStop` sleep** with **30-second connection draining** for true zero-downtime deploys.',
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
      'App Code ──1. GET──> Redis/Valkey (Hit ~1ms) · Miss ──2. SELECT──> Postgres ──3. SET EX + Jitter · Write: SQL Commit ──> DEL Key',
    topologyDiagram: [
      'READ (Cache-Aside — App calls BOTH; Redis is NOT a DB proxy!):',
      '  App ──[1. GET user:42]──> Redis/Valkey (~1ms RAM hit, return)',
      '   ├─>[2. Miss: SELECT]──> Postgres Primary/Replica (10-30ms)',
      '   └─>[3. SET EX 300±45s]─> Redis (TTL jitter + singleflight)',
      '',
      'WRITE (Delete-on-Write — never blind SET overwrite):',
      '  App ──[1. COMMIT SQL]──> Postgres  ──then──>  App ──[2. DEL]──> Redis',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Cache-Aside Read, Singleflight & Delete-on-Write',
      code: [
        '// READ: Cache-Aside + singleflight + jittered TTL',
        'const hit = await redis.get(key); if (hit) return JSON.parse(hit);',
        'const row = await singleflight(key, () => db.query(sql, [id]));',
        "await redis.set(key, JSON.stringify(row), 'EX', 300 + jitter(45));",
        '// WRITE: commit Postgres first, then DEL (never blind overwrite)',
        'await db.transaction(updateSql); await redis.del(key);',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'A Cache box wired inline between App Servers and SQL like a transparent proxy that forwards misses and handles writes automatically.',
      prodReality:
        '**Redis/Valkey** sits beside **Postgres** and never connects to it. Your app code explicitly checks Redis first, queries SQL on a miss, writes TTL, and calls `DEL` on writes.',
      biggestCaveat:
        'If Redis restarts cold while absorbing 90% of reads, a sudden 10x wave of simultaneous SQL misses (**thundering herd**) will instantly crush Postgres unless coalesced.',
    },
    straightAnswer: [
      {
        lead: 'Does Redis proxy my DB? No—your app code explicitly calls both',
        details: [
          'In **Cache-Aside**, **Redis/Valkey** has zero link to **Postgres**; your app runs `GET key`, queries SQL on a miss, and populates `SET EX`.',
          'Postgres stays authoritative, expensive RAM only holds actively read keys, and a brief Redis timeout degrades safely to SQL instead of severing DB access.',
        ],
      },
      {
        lead: 'What happens on a write? Commit SQL first, then `DEL` the cache key',
        details: [
          'Never overwrite Redis directly on writes: two concurrent writers can finish in opposite order between SQL and Redis, pinning stale data until TTL expires.',
          'Committing to **Postgres** first, issuing `DEL` afterward, and setting a bounded **TTL** eliminates overwrite races and self-heals dropped deletes.',
        ],
      },
      {
        lead: 'Stampedes and hot keys break caches when concurrency meets expiry',
        details: [
          'When a viral key expires, 5,000 parallel misses slam SQL with the exact same query—collapse them via **singleflight** so only one worker queries Postgres.',
          'Even across a 20-shard **Redis Cluster**, one celebrity key hashes to one single core; absorb it with a **5–15s in-process L1 cache**.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Audit `pg_stat_statements` to cache only hot, low-churn queries',
        details: [
          'Target repeated lookups (>80% hit potential like profiles or catalogs); skip unique search filters and fast-mutating counters that thrash RAM.',
        ],
      },
      {
        lead: 'Configure managed Redis/Valkey with `maxmemory`, `allkeys-lfu`, and 50ms timeouts',
        details: [
          'Use **`allkeys-lfu`** eviction so rare batch scans never evict viral keys, and cap client timeouts at **20–50ms** so stalled cache nodes fail fast.',
        ],
      },
      {
        lead: 'Ship Cache-Aside with ±15% TTL jitter and singleflight coalescing',
        details: [
          'Attach random **±15% jitter** to every `SET EX` so bulk-loaded keys never expire on the same second and trigger synchronized DB storms.',
          'Wrap hot miss loaders in **singleflight** (or a short Redis lease lock) so one worker queries Postgres while peers share the fresh value.',
        ],
      },
      {
        lead: 'Run post-commit `DEL` invalidation and cache negative misses',
        details: [
          'Execute `DEL key` strictly **after** the SQL transaction commits, and cache `NULL` sentinels for **30–60s** to stop nonexistent-ID penetration floods.',
        ],
      },
      {
        lead: 'Alert on hit-rate drops, `evicted_keys`, and fallback Postgres CPU',
        details: [
          'Page on hit ratio falling below **85%** or rising evictions—silent Redis misses can pin Postgres at 100% CPU without throwing a cache error.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Cache-Aside (Lazy Load)',
        whenItWins: 'Default for 90% of read-heavy APIs; only hot keys consume RAM and cache outages do not block writes.',
        watchOut: 'First read pays a miss penalty; brief race remains between a slow miss-populate and a concurrent write.',
      },
      {
        option: 'Write-Through',
        whenItWins: 'Read-after-write flows needing guaranteed warm cache immediately after every single database commit.',
        watchOut: 'Adds a synchronous network hop to every write and wastes RAM caching cold rows nobody reads again.',
      },
      {
        option: 'Write-Back (Write-Behind)',
        whenItWins: 'Extreme write counters (likes, views) coalescing thousands of rapid increments before batching to SQL.',
        watchOut: 'A Redis crash before async flush permanently drops uncommitted writes; complex ordering recovery.',
      },
      {
        option: 'Consistent Hashing vs. Modulo',
        whenItWins: '**Consistent hashing** (or **Redis Cluster** 16,384 slots) remaps only `1/N` keys when adding shards.',
        watchOut: 'Naive `hash(key) % N` remaps ~90% of keys on resize, triggering an instant cold-cache stampede.',
      },
    ],
    capacityMath: [
      '**DB read offload**: A **90% cache hit rate** cuts **5,000 read QPS** down to **500 Postgres QPS** (**10x** relief; **250 QPS** at **95% hits**).',
      '**Redis RAM footprint**: **10M hot keys × 2 KB = 20 GB** raw (**~26 GB** with overhead); provision **32 GB+** so **RDB forks** never trigger OOM.',
      '**Hot-key L1 shield**: One **100k RPS** key melts a Redis shard; **5s L1 caches** on **50 pods** cut shard hits to **10 RPS** (**50 ÷ 5s**).',
    ],
    rulesOfThumb: [
      '**Commit SQL, then `DEL` Redis**: deleting beats overwriting because concurrent writers cannot permanently corrupt cache order.',
      '**Every key needs TTL + ±15% jitter**: bounded TTLs self-heal dropped deletes, and jitter stops synchronized expiry herds.',
      '**Cache misses kill databases, not caches**: always engineer Postgres and circuit breakers to survive a **cold Redis restart**.',
      '**Hit rate under 70% hurts latency**: unrepeated keys pay two hops (Redis miss + SQL + Redis write) instead of one fast DB read.',
    ],
    scaleBoundaries: [
      {
        lead: 'Single Redis node hits single-threaded CPU and RAM limits (~100k ops/s, 30–60 GB)',
        details: [
          'Redis executes commands largely on one core; past ~100k ops/s or heavy RDB snapshot forks, p99 latency climbs sharply.',
          '**Next step**: shard horizontally across **Redis Cluster** (16,384 hash slots) or adopt multi-threaded **Valkey 8**.',
        ],
      },
      {
        lead: 'One viral hot key overwhelms a single Redis shard (>50k RPS on 1 key)',
        details: [
          'Even with 20 cluster shards, one celebrity key hashes to a lone shard and saturates its CPU core and network NIC.',
          '**Next step**: add a **5–15s in-process L1 cache** inside app pods or salt hot keys (`key#0..N`) across shards.',
        ],
      },
      {
        lead: 'Ad-hoc SQL filters, joins, and heavy writes bypass Redis completely',
        details: [
          'Key-value caches only accelerate predictable ID lookups (`user:42`); complex `JOIN`, `GROUP BY`, and sort queries still slam Postgres.',
          '**Next step**: invest in **composite SQL indexes** and **Read Replicas** rather than stuffing dynamic queries into Redis.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Cache stampede: viral key expires and 10,000 parallel misses crush SQL',
        guardrail: 'Coalesce misses via **singleflight**, add **±15% TTL jitter**, and proactively refresh top homepage keys before expiry.',
      },
      {
        failure: 'Cache penetration: bots query millions of fake IDs, bypassing Redis',
        guardrail: 'Cache negative `NULL` sentinels for **30–60s**, or reject guaranteed-invalid IDs upfront with a compact **Bloom filter**.',
      },
      {
        failure: 'Cold Redis failover unleashes a 10x miss storm that melts Postgres',
        guardrail: 'Run multi-AZ **Redis replication**, pre-warm top keys before planned cutovers, and shed non-critical reads via DB-CPU circuit breakers.',
      },
    ],
    interviewQA: [
      {
        question: 'Does Redis sit in front of Postgres as a proxy, or does my app code call both?',
        shortAnswer:
          'Your app code calls both explicitly (Cache-Aside); Redis is an independent memory store with zero direct connection to Postgres.',
        keyPoints: [
          'On reads, the app calls `GET key`; on a miss, the app queries **Postgres**, returns the row, and populates Redis with `SET EX`.',
          'Because the app owns the fallback, a tight **50ms Redis timeout** degrades gracefully to SQL rather than halting all database traffic.',
        ],
      },
      {
        question: 'What happens on a write—why `DEL` the key instead of overwriting it with the new value?',
        shortAnswer:
          'Concurrent writers can finish in opposite order between Postgres and Redis, leaving stale data stuck in cache until TTL expires.',
        keyPoints: [
          'Writer A commits `v1` to SQL, Writer B commits `v2` to SQL and Redis, then delayed Writer A overwrites Redis back to `v1`.',
          'Committing SQL first, calling `DEL` afterward, and enforcing a bounded **TTL** eliminates overwrite races and guarantees automatic self-healing.',
        ],
      },
      {
        question: 'How do you stop both a cache stampede AND a single celebrity hot key?',
        shortAnswer:
          'Use singleflight plus jittered TTLs to stop stampedes; add a 5–15s in-process L1 cache or key salting to protect one Redis shard.',
        keyPoints: [
          '**Singleflight** lets only one worker query Postgres per missing key while thousands of concurrent callers wait and share its response.',
          'When one celebrity key hits 100k RPS on a single shard, a **5–10s local RAM L1 cache** per app pod cuts Redis traffic by 99%.',
        ],
      },
      {
        question: 'Can delete-on-write still leave stale data if a slow read-miss races a write?',
        shortAnswer:
          'Yes—if Read A misses on v1, stalls while Write B commits v2 and runs `DEL`, Read A can write stale v1 back into Redis.',
        keyPoints: [
          'For 95% of apps, a short **60–300s TTL** makes this tiny race negligible; strict flows embed row version numbers in keys (`user:42:v9`).',
          'At extreme scale, drive ordered invalidations from Postgres **WAL via CDC (Debezium)** so cache updates mirror exact commit order.',
        ],
      },
    ],
    interviewSoundbite:
      'Use **Cache-Aside** where app code explicitly calls Redis and Postgres, always **commit SQL before `DEL`**, and attach **±15% jittered TTLs**. Protect Postgres from stampedes with **singleflight** and isolate celebrity hot keys behind a **5-second in-process L1 cache**.',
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
      'Browser ──Anycast──> Edge CDN PoP (Hashed Assets / Media) ──Miss──> Origin Shield ──OAC──> Private S3 · Auth/API ──> App Pool',
    topologyDiagram: [
      'DATA PLANE (JS/CSS/Media — bypasses App Servers completely):',
      '  Browser ──Anycast──> Edge PoP (300+ locations, 1yr immutable)',
      '                         └─Miss──> Origin Shield ──OAC──> Private S3',
      '',
      'CONTROL PLANE (Auth & Private Media Signing):',
      '  Browser ──HTTPS──> App Pool ──[Mints 5m Signed URL]──> Browser',
      '                     └─> Browser fetches private file direct from PoP',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Immutable CDN Headers & S3 Presigned URLs',
      code: [
        '# /assets/app.9f3a2c.js (hashed bundle: 1-year edge cache)',
        'Cache-Control: public, max-age=31536000, immutable',
        '# /index.html (entrypoint: revalidate ETag on every load)',
        'Cache-Control: no-cache, must-revalidate',
        '# Private S3 Presigned GET (300s TTL; Cache-Control: private)',
        'GET /u/42.webp?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=300',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'DNS routing static traffic straight to one CDN box backed by Object Storage, hiding immutable content hashes, Origin Shield, and private file authorization.',
      prodReality:
        'Separate hostnames (`cdn.app.com` vs `api.app.com`) steer browsers via **Anycast** to 300+ **CloudFront/Cloudflare PoPs** backed by **Origin Shield** and private **S3**.',
      biggestCaveat:
        'Setting bad `Cache-Control` headers on an API domain—or ignoring auth cookies in cache keys—makes a shared CDN cache one user’s private PII and serve it globally.',
    },
    straightAnswer: [
      {
        lead: 'How do users get fresh JS/CSS after a deploy if CDN caches it for a year?',
        details: [
          'Bundlers bake a content hash into every filename (`app.9f3a2c.js`) and send `Cache-Control: public, max-age=31536000, immutable` so edges cache it forever.',
          'Only `index.html` stays uncached (`max-age=0, must-revalidate`); on deploy, browsers grab the tiny new HTML pointing directly to fresh hashed bundle URLs.',
        ],
      },
      {
        lead: 'Where do private images go? Private S3 + short-lived Signed URLs',
        details: [
          'Never stream private user photos through your **App Servers**—proxying megabytes wastes compute threads and doubles egress bandwidth bills.',
          'Lock **S3** private with **OAC**; your API verifies auth and mints a **5-minute CloudFront Signed URL**, letting the nearest Edge PoP stream bytes directly.',
        ],
      },
      {
        lead: 'Origin Shield collapses 300 global edge misses into one S3 pull',
        details: [
          'Without a shield, one viral 10 MB image misses simultaneously across 300 cold **Edge PoPs**, hammering S3 and spiking origin egress charges.',
          'An **Origin Shield** adds a regional mid-tier cache with **request collapsing**, merging hundreds of parallel PoP misses into a single S3 fetch.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Split static CDN and API domains and lock S3 private behind OAC',
        details: [
          'Serve assets on cookie-less `cdn.app.com` and APIs on `api.app.com`, blocking public **S3** access via **CloudFront OAC** or **Cloudflare R2**.',
        ],
      },
      {
        lead: 'Run atomic frontend deploys: hashed assets first, `index.html` last',
        details: [
          'Upload content-hashed JS/CSS/images with 1-year `immutable` headers first, publish uncached `index.html` last, and keep old hashes in S3 for 7 days.',
        ],
      },
      {
        lead: 'Enable Origin Shield, HTTP/3, Brotli, and edge WebP/AVIF transforms',
        details: [
          'Place **Origin Shield** in your bucket’s home region and negotiate **Brotli + WebP/AVIF** at the edge to cut transfer payloads by 40–70%.',
        ],
      },
      {
        lead: 'Configure strict CDN cache keys stripping tracking and auth noise',
        details: [
          'Drop `utm_*`, `fbclid`, and Signed URL signature params from the **cache key policy** so every authorized user shares one cached edge copy.',
        ],
      },
      {
        lead: 'Mint 60–300s Signed URLs or Signed Cookies on the Control Plane',
        details: [
          'Verify permissions on your **App Server**, mint a **Signed URL** (single image/PDF) or **Signed Cookie** (multi-chunk HLS video), and rotate keys quarterly.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Hashed Immutable Bundles',
        whenItWins: 'Default for JS/CSS/images; instant atomic deploys with ~99% hit rate and zero CDN invalidation lag.',
        watchOut: 'Publishing `index.html` before hashed chunks finish uploading causes instant 404 blank screens.',
      },
      {
        option: 'Signed URLs vs. Signed Cookies',
        whenItWins: '**Signed URLs** guard single downloads (invoices, avatars); **Signed Cookies** authorize 100+ HLS chunks.',
        watchOut: 'Signed URLs kill cache sharing if signature query strings are accidentally left inside the cache key.',
      },
      {
        option: 'Pull CDN vs. Push CDN',
        whenItWins: '**Pull CDNs (CloudFront/Cloudflare)** auto-fetch on miss with zero sync pipelines; wins 95% of apps.',
        watchOut: 'First request per region pays one cold origin miss; Push only pays off for huge scheduled patches.',
      },
      {
        option: 'CloudFront + S3 vs. Cloudflare + R2',
        whenItWins: '**CloudFront** plugs natively into AWS IAM/OAC; **Cloudflare R2** charges $0 origin egress fees.',
        watchOut: 'Direct S3->Internet egress fees explode at terabyte scale unless shielded by CloudFront or R2.',
      },
    ],
    capacityMath: [
      '**Origin egress math**: **1,000 img/s × 200 KB × 8 = 1.6 Gbps** total traffic; a **95% CDN hit rate** cuts origin egress to **80 Mbps**.',
      '**Origin Shield collapse**: A viral **10 MB** file cold-missing **300 PoPs** pulls **3 GB** from S3; **Origin Shield** collapses it into **one 10 MB fetch**.',
      '**Edge format savings**: Serving **50 TB/mo** of JPEGs at **$0.085/GB** costs **$4,250/mo**; **WebP/AVIF** cuts payloads **50%**, saving **25 TB** and **$2,125/mo**.',
    ],
    rulesOfThumb: [
      '**Hash filenames, never purge caches**: immutable 1-year bundles plus uncached **`index.html`** give instant, purge-free deploys.',
      '**Never proxy blobs through App Servers**: APIs handle **Control Plane** auth; **CDN + S3** handles **Data Plane** bytes.',
      '**Isolate static and API hostnames**: cookie-less static domains shrink headers and block accidental **PII edge caching**.',
      '**Sanitize CDN cache keys**: leaving `utm_*` or signature params in cache keys silently craters hit rates toward 0%.',
    ],
    scaleBoundaries: [
      {
        lead: 'Authenticated per-user API payloads cannot share public edge caches',
        details: [
          'Caching `/api/me` or account JSON at shared edge PoPs risks leaking private records across users; mutations still hit origin anyway.',
          '**Next step**: send `Cache-Control: private, no-store` on user routes and cache only shared public catalog fragments.',
        ],
      },
      {
        lead: 'Long-lived Signed URLs weaken instant compliance revocation (>5–15 min TTL)',
        details: [
          'A 24-hour signed link stays valid at every edge PoP even seconds after an account is banned or a document is deleted.',
          '**Next step**: cap Signed URL TTLs to **60–300 seconds** and enforce fast revocation checks inside **Cloudflare Workers** or **Lambda@Edge**.',
        ],
      },
      {
        lead: 'Global 4K video outgrows single-CDN pricing and ISP peering (>100 Gbps)',
        details: [
          'Delivering terabits/sec of HD video through one commercial CDN incurs steep egress costs and regional ISP congestion during live peaks.',
          '**Next step**: segment video via **HLS/DASH** across multi-CDN routing (**CloudFront + Fastly**) or ISP-local caches like **Open Connect**.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Misconfigured CDN caches an authenticated API response and leaks PII',
        guardrail: 'Return `Cache-Control: private, no-store` on authenticated routes, never cache `Set-Cookie`, and split static vs API hostnames.',
      },
      {
        failure: 'Deploy publishes `index.html` before hashed JS chunks exist in S3',
        guardrail: 'Upload hashed bundles first, sync `index.html` last, and keep at least **7 days** of previous release hashes in **S3**.',
      },
      {
        failure: 'Random query parameters fragment cache keys and crash hit rate to 0%',
        guardrail: 'Enforce an explicit CDN **cache key allowlist** stripping `utm_*` and auth query params so users share one cached edge copy.',
      },
    ],
    interviewQA: [
      {
        question: 'How do users get fresh JS/CSS right after a deploy if the CDN caches it for 1 year?',
        shortAnswer:
          'Content-hash JS/CSS filenames with immutable 1-year headers, upload them first, and keep `index.html` uncached so browsers load the new URLs.',
        keyPoints: [
          'Any code edit produces a new filename (`app.b82d1e.js`), delivering instant cache-busting without slow, rate-limited global **CDN purges**.',
          'Retaining older hashed chunks in **S3** for 7 days prevents users with open browser tabs from hitting 404s on lazy-loaded routes.',
        ],
      },
      {
        question: 'Where do private user photos go, and how do you serve them fast without app proxying?',
        shortAnswer:
          'Keep them in a private S3 bucket behind OAC, and have your App Server mint a 5-minute Signed URL served straight from Edge PoPs.',
        keyPoints: [
          'Your **App Server** verifies permissions and signs a tiny token (**Control Plane**); the Edge PoP validates the signature in microseconds and streams bytes.',
          'Blocking public **S3** access via **Origin Access Control (OAC)** guarantees nobody can bypass CDN signature validation.',
        ],
      },
      {
        question: 'A 20 MB product photo goes viral before it is cached—how do you shield S3 from 300 PoPs?',
        shortAnswer:
          'Enable Origin Shield with request collapsing so all 300 global Edge PoPs funnel cold misses through one regional mid-tier cache.',
        keyPoints: [
          'Without **Origin Shield**, every PoP independently pulls from **S3**, multiplying origin request load and cloud egress bills by 100x+.',
          '**Request collapsing** merges concurrent in-flight misses at the shield into one single S3 `GET`, then fans bytes out to all PoPs.',
        ],
      },
      {
        question: 'When is putting a CDN cache in front of traffic dangerous or counterproductive?',
        shortAnswer:
          'Never aggressively cache private per-user API responses or write mutations—you gain zero hits while risking severe cross-user PII leaks.',
        keyPoints: [
          'Dynamic `POST/PUT` requests always traverse to origin; a CDN only aids APIs via **Anycast** edge TLS termination and optimized backbone routing.',
          'One accidental `Cache-Control: public` header on an authenticated endpoint exposes one user’s profile or token to everyone hitting that PoP.',
        ],
      },
    ],
    interviewSoundbite:
      'Separate **Control Plane** auth from **Data Plane** bytes: ship **content-hashed bundles** with 1-year `immutable` headers and uncached `index.html` for purge-free deploys. For private files, lock **S3 behind OAC** and mint **5-minute Signed URLs** shielded by **Origin Shield**.',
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
      'App Pool ──Writes + 5s RYW──> Primary SQL (WAL Stream) ──> Async Read Replicas <──Lag-Safe Reads── Reader Pool',
    topologyDiagram: [
      'App Pool ──[Writes + 5s RYW]──> Primary SQL ──WAL Stream──┐',
      '   │                            (PgBouncer)               ├─> Replica A',
      '   │ [Lag-Safe Reads via Reader Pool]                     └─> Replica B',
      '   └────────────────────────────────────────> Replicas A/B (5-50ms lag)',
      '',
      'RYW Rule: Save WAL LSN / write_ts ──> pin writer to Primary for 5s',
      'Failover: Patroni/etcd or RDS Multi-AZ fences dead Primary first',
    ].join('\n'),
    realWorldSnippet: {
      title: 'Postgres Lag Query & Read-Your-Writes Router',
      code: [
        '-- Primary SQL: measure replica replay_lag & WAL byte lag',
        'SELECT client_addr, replay_lag,',
        '  pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS lag_bytes',
        'FROM pg_stat_replication;',
        '// App RYW router: pin writer 5s (or until replica >= writeLsn)',
        'const db = (Date.now() - sess.writeMs < 5000) ? primary : replica;',
      ].join('\n'),
    },
    simulatorVsProd: {
      boardShows:
        'Clean arrows from Main SQL to Read Replicas fanning reads out instantly, hiding WAL streaming lag, read/write pool splitting, and failover fencing.',
      prodReality:
        '**Postgres Primary** streams binary **Write-Ahead Log (WAL)** bytes continuously over TCP to async replicas; app code or **RDS Proxy** splits write and read pools while tracking lag.',
      biggestCaveat:
        'Async replicas lag by milliseconds to seconds under load—so a user who posts a comment and immediately refreshes against a replica watches their own comment vanish.',
    },
    straightAnswer: [
      {
        lead: 'How does a Read Replica stay in sync? Continuous WAL streaming',
        details: [
          'Every `INSERT/UPDATE/DELETE` appends to Primary’s sequential **Write-Ahead Log (WAL)**, which streams over TCP to followers (or shared storage in **Aurora**).',
          'Each replica replays those binary **WAL** records onto its local **B-Tree** pages to serve read-only SQL while rejecting every write attempt.',
        ],
      },
      {
        lead: 'What if a user posts a comment and refreshes? Read-Your-Writes lag!',
        details: [
          'Under **async replication**, Primary commits before WAL reaches followers—if the reload hits a lagging replica, the new comment disappears (**Read-Your-Writes** bug).',
          'Fix it by pinning that writer’s reads to **Primary** for 3–5 seconds after a write, or waiting until a replica passes their **WAL LSN**.',
        ],
      },
      {
        lead: 'Async vs. Semi-Sync trades write latency for zero data loss (`RPO = 0`)',
        details: [
          '**Async** commits immediately for low latency but loses unshipped WAL bytes if Primary dies; **Semi-Sync** waits for 1 standby to flush WAL first.',
          'Replicas are never backups: an accidental `DROP TABLE` or bad `DELETE` streams through WAL and wipes every follower in milliseconds.',
        ],
      },
    ],
    operationalSteps: [
      {
        lead: 'Provision cross-AZ streaming replicas and page on `replay_lag`',
        details: [
          'Bootstrap **RDS Postgres** or **Aurora** read replicas from a snapshot + **WAL stream**, alerting on-call whenever `replay_lag` breaches **500ms**.',
        ],
      },
      {
        lead: 'Split write and read connection pools in app code or proxy',
        details: [
          'Route writes, auth checks, and billing reads to **Primary**; send lag-tolerant feeds and search reads to a **PgBouncer / RDS Proxy** reader pool.',
        ],
      },
      {
        lead: 'Enforce Read-Your-Writes pinning and Monotonic Read stickiness',
        details: [
          'Record `last_write_ts` (or Postgres **`pg_current_wal_lsn()`**) in session state after writes, routing that user to **Primary** for **3–5 seconds**.',
          'Hash each user’s read session consistently to one replica so reloads never bounce from a caught-up replica to a lagging one (**time-travel bug**).',
        ],
      },
      {
        lead: 'Enable fenced failover and auto-fallback when replica lag spikes',
        details: [
          'Use **Patroni + etcd** (or **Multi-AZ RDS**) with leader-lease fencing to block split-brain, and auto-route reads back to Primary on lag spikes.',
        ],
      },
      {
        lead: 'Maintain immutable PITR WAL archives and throttle bulk backfills',
        details: [
          'Stream continuous **WAL archives** to **S3** for **Point-in-Time Recovery (PITR)** and batch heavy migrations (`pg_repack`) so WAL bursts never stall replicas.',
        ],
      },
    ],
    tradeoffTable: [
      {
        option: 'Async Streaming Replication',
        whenItWins: 'Read scaling and cross-region replicas where fast commits beat strict zero data loss.',
        watchOut: 'Replication lag triggers stale reads; sudden Primary death drops unshipped WAL commits.',
      },
      {
        option: 'Semi-Sync Replication',
        whenItWins: 'Core OLTP and ledger primaries demanding **RPO = 0** (zero lost commits) across two AZs.',
        watchOut: 'Adds cross-AZ RTT to every commit; slow standby disk I/O directly stalls Primary writes.',
      },
      {
        option: 'Aurora Shared-Storage Replicas',
        whenItWins: 'Sub-10–20ms replica lag across up to 15 readers because replicas read shared distributed storage.',
        watchOut: 'AWS lock-in and higher I/O spend; 100% of writes still funnel through one single writer node.',
      },
      {
        option: 'Read Replicas vs. Redis Cache',
        whenItWins: 'Replicas handle ad-hoc SQL joins, filters, and sorts that key-value **Redis** cannot compute.',
        watchOut: 'Slower than RAM (5–20ms) and every replica still replays 100% of Primary write disk I/O.',
      },
    ],
    capacityMath: [
      '**Read QPS scaling**: At **12,000 QPS** (**90% reads = 10,800/s**), **3 replicas** take **3,600 reads/s** each while **Primary** focuses on **1,200 writes/s**.',
      '**WAL fan-out bandwidth**: **2,000 writes/s × 4 KB WAL = 8 MB/s** (**64 Mbps**) per follower; streaming directly to **10 replicas** steals **640 Mbps** from Primary.',
      '**Async RPO exposure**: Under **1,500 writes/s** and **200 ms replication lag**, a sudden Primary crash loses up to **300 committed writes** unless **semi-sync** is enabled.',
    ],
    rulesOfThumb: [
      '**Replicas are NOT backups**: a bad `DELETE` without `WHERE` streams through WAL and wipes every follower in **<50ms**.',
      '**Replicas scale reads, never writes**: ten followers still push 100% of mutations through **one Primary** and replay them everywhere.',
      '**Pin recent writers for 3–5s**: track **`last_write_ts`** or **WAL LSN** in session state to eliminate Read-Your-Writes bugs.',
      '**Keep BI reports off OLTP replicas**: long `GROUP BY` scans stall WAL replay and trigger query cancellations for live users.',
    ],
    scaleBoundaries: [
      {
        lead: 'Single Primary write IOPS and storage cap out (~5k–15k writes/s, 4–10 TB)',
        details: [
          'Five replicas deliver 5x read QPS, yet every follower still replays 100% of Primary writes and gives zero relief to a write-bound leader.',
          '**Next step**: once write throughput or dataset size outgrows the largest single node, partition horizontally via **Database Sharding**.',
        ],
      },
      {
        lead: 'Heavy analytics on OLTP replicas trigger lag and canceled queries',
        details: [
          'Multi-minute `GROUP BY` scans collide with `max_standby_streaming_delay`, either aborting reports or pausing WAL replay for minutes.',
          '**Next step**: stream changes via **CDC (Debezium)** into a columnar warehouse (**ClickHouse, BigQuery, Snowflake**) instead of OLTP replicas.',
        ],
      },
      {
        lead: 'Too many direct replicas saturate Primary’s WAL sender (>5–10 followers)',
        details: [
          'Streaming binary WAL directly to dozens of followers steals Primary network bandwidth and CPU away from live user writes.',
          '**Next step**: adopt **cascading replication** (Primary -> relay replica -> leaf replicas) or shared-storage **Aurora** + **Redis**.',
        ],
      },
    ],
    failureModes: [
      {
        failure: 'Accidental `DROP TABLE` or bad `DELETE` wipes Primary and replicas instantly',
        guardrail: 'Keep immutable daily snapshots plus continuous **S3 WAL archiving** for **PITR**, and optionally run a 1-hour delayed standby.',
      },
      {
        failure: 'Split-brain: promoted replica and old Primary both accept writes',
        guardrail: 'Enforce strict **fencing** (STONITH, revoked VPC routes, or **Patroni/etcd** leader leases) so a deposed Primary cannot commit again.',
      },
      {
        failure: 'Bulk migration floods WAL and creates minutes of stale replica reads',
        guardrail: 'Throttle migrations in small batches (`pg_repack`) and auto-eject lagging replicas (falling back to Primary) when `replay_lag` breaches SLA.',
      },
    ],
    interviewQA: [
      {
        question: 'How does a Read Replica actually stay in sync, and why is there lag?',
        shortAnswer:
          'Primary streams its binary Write-Ahead Log (WAL) over TCP to followers, which replay those disk updates asynchronously milliseconds to seconds later.',
        keyPoints: [
          'Waiting for every read replica to fsync before acknowledging writes would cripple write latency and let one slow follower freeze the whole site.',
          'Under heavy write bursts or large migrations, replica disk replay falls behind Primary—turning normal **5–20ms lag** into multi-second staleness.',
        ],
      },
      {
        question: 'A user posts a comment, refreshes immediately, and doesn’t see it—how do you fix it?',
        shortAnswer:
          'That is Read-Your-Writes lag; pin that writer’s reads to Primary briefly after mutations, or wait until a replica passes their WAL LSN.',
        keyPoints: [
          'Store `last_write_ts` (or Postgres **LSN**) in a cookie/Redis on mutation and route that user’s reads to Primary for **3–5 seconds**.',
          'Stop **Monotonic Reads** (comment appearing, then vanishing on reload) by hashing each user’s read session consistently to one replica.',
        ],
      },
      {
        question: 'Why are Read Replicas never a substitute for database backups?',
        shortAnswer:
          'Replication replays human and code mistakes at wire speed, so an accidental `DROP TABLE` or bad `UPDATE` destroys every replica within milliseconds.',
        keyPoints: [
          'Replicas survive disk or AZ failures and scale read QPS, but provide zero defense against buggy deploys or accidental deletions.',
          'Disaster recovery requires immutable snapshots plus continuous **WAL archiving** so you restore to the exact second before the mistake (**PITR**).',
        ],
      },
      {
        question: 'What breaks if you promote an async replica during a network partition?',
        shortAnswer:
          'Unshipped commits are lost, and split-brain occurs if the isolated old Primary keeps accepting writes from partitioned app pods.',
        keyPoints: [
          'Without **fencing** (power-off/STONITH, revoked VPC routes, or expired **Patroni/etcd** leases), two leaders commit conflicting rows simultaneously.',
          'Merging diverged WAL histories manually is slow and lossy; always fence the deposed Primary before enabling writes on the promoted replica.',
        ],
      },
    ],
    interviewSoundbite:
      '**Read Replicas scale reads via async WAL streaming, never writes**, and they are **never backups** because bad deletes replicate instantly. Fix **Read-Your-Writes** lag by pinning recent writers to Primary for **3–5 seconds**, and always **fence** deposed leaders before failover.',
  },
};
