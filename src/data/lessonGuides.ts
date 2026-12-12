import type { LessonGuideContent } from '../types/game';

export const LESSON_GUIDES: Record<string, LessonGuideContent> = {
  // =========================================================================
  // L1 — YOUR FIRST WEB APP
  // =========================================================================
  L1: {
    guideHeadline: 'What happens when you open a post?',
    guideIntro:
      'Your phone sends a **request**: “Show me this post.” Build the two parts that find it and send it back.',
    guidePoints: [
      {
        lead: 'The App Server takes your order',
        details: [
          'Like a waiter, it checks what you asked for, runs your app code, and brings back the answer.',
          'It does not permanently store posts — it asks the database for them so you can add more app servers later.',
        ],
      },
      {
        lead: 'The Database remembers the post',
        details: [
          'Opening a post is a **read**. Saving a new one is a **write**.',
          'Several app servers can share the same records, like a team using one filing cabinet.',
        ],
      },
      {
        lead: 'DNS is optional in Lesson 1',
        details: [
          'In real life, **DNS Lookup** turns a name like example.com into a server’s **IP address** so your phone knows where to connect.',
          'You can place **DNS** before the App Server if you want, or wire **Public Internet → App Server** directly — both pass this lesson.',
        ],
      },
      {
        lead: 'Read the 3 live numbers at the top',
        details: [
          '**Traffic** shows requests handled out of requests arriving each second.',
          '**Speed** shows how long 99 out of 100 requests take to finish. Lower is faster.',
          '**Uptime** estimates how many requests succeed. Aim for at least 98 out of 100.',
        ],
      },
      {
        lead: 'Place components and connect them',
        details: [
          'Pick a component in the bottom dock, then click an empty square to place it.',
          'Choose **Wire** in the dock and click two components left-to-right to connect them.',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'App Server',
        plainMeaning: 'Runs your app code, processes requests, and prepares responses.',
      },
      {
        term: 'DNS (Optional)',
        plainMeaning: 'DNS looks up the IP address for a name like example.com. Your phone uses that address to connect.',
      },
      {
        term: 'Database',
        plainMeaning: 'Permanent disk storage that keeps user records safe across restarts.',
      },
      {
        term: 'Request Success vs. Uptime',
        plainMeaning: 'An online server can still fail to answer. This game counts successful requests, not hours online.',
      },
    ],
    challengeSummary:
      'People open 55 posts and save 20 new ones every second. Connect **Public Internet → App Server → SQL Database** to handle all **75 requests**. Check the live goals below.',
    solutionHeadline: 'Why separate the app server and the database?',
    solutionIntro:
      'The **App Server** answers questions. The **Database** keeps the posts, even when you restart the app.',
    solutionPoints: [
      {
        lead: 'How traffic flows (model vs. reality)',
        details: [
          'On this grid, requests travel **Public Internet → App Server → SQL** (optionally via **DNS**)',
          'A browser can remember the address from **DNS** for a while. DNS does not carry each post.',
        ],
      },
      {
        lead: 'Why this split helps as you grow',
        details: [
          'Another app server can answer the next request if it has access to the same records.',
          'When no request depends on what one server remembers from a previous visit, we call the server **stateless**.',
        ],
      },
      {
        lead: 'The honest trade-offs right now',
        details: [
          'One machine can be cheaper for a small app. Two let you upgrade each part separately.',
          'Both machines are still **Single Points of Failure** — if either crashes or traffic spikes, requests drop',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Stateless Server',
        plainMeaning: 'Can handle a request without relying on earlier requests reaching that same server.',
      },
      {
        term: 'Separation of Concerns',
        plainMeaning: 'Giving app code and storage separate tiers so each can scale and fail independently.',
      },
      {
        term: 'Tail Latency (p99)',
        plainMeaning: 'Time within which 99 in 100 requests finish — averages hide the lag the slowest 1% of users feel.',
      },
      {
        term: 'Single Point of Failure (SPOF)',
        plainMeaning: 'A lone component with no backup — if it fails, traffic stops.',
      },
    ],
    whatsNextTeaser:
      'One App Server handles 75 req/s here — in Lesson 2, traffic jumps to 220 req/s and overwhelms it, so you will weigh scaling up vs. adding a Load Balancer.',
  },

  // =========================================================================
  // L2 — HANDLING MORE USERS
  // =========================================================================
  L2: {
    guideHeadline: 'How do you share the work?',
    guideIntro:
      'One server can handle **140 requests a second** in this game. You now have **220**. Would you make it bigger or add a second one?',
    guidePoints: [
      {
        lead: 'Scale-up vs. scale-out is a real trade-off',
        details: [
          '**Vertical scaling** (one bigger server) is simpler early on with zero extra network hops',
          'Eventually one box hits hardware/cost ceilings and stays a crash risk, so teams **scale out** across sibling servers',
        ],
      },
      {
        lead: 'Put a Load Balancer at the front door',
        details: [
          'Think of a restaurant host seating guests evenly across open waiters so each runs comfortably',
          'Periodic **health checks** stop routing new traffic to frozen servers after missed pings',
        ],
      },
      {
        lead: 'Stateless servers require external session state',
        details: [
          'Store login sessions and uploads outside local server memory (in a shared store or signed token)',
          'Then click 1 can hit **Server A** and click 2 can hit **Server B** without logging users out',
        ],
      },
      {
        lead: 'Fix only the overloaded bottleneck',
        details: [
          'Your upgraded fast-disk Database is already green — leave it alone',
          'Use **Delete** on the direct DNS → App wire, then insert a **Load Balancer** in front of **2–3 App Servers**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Load Balancer',
        plainMeaning: 'Front-door router spreading incoming requests across healthy servers and skipping failed ones.',
      },
      {
        term: 'Scale-Up vs. Scale-Out',
        plainMeaning: 'Scale-up buys a bigger machine (simpler first); scale-out adds sibling servers (higher ceiling and redundancy).',
      },
      {
        term: 'Stateless Pool',
        plainMeaning: 'Group of interchangeable App Servers keeping no local session state on disk or RAM.',
      },
      {
        term: 'Health Check',
        plainMeaning: 'Periodic heartbeat ping that pulls crashed or sluggish servers out of rotation.',
      },
    ],
    challengeSummary:
      'Share the work between at least **two App Servers**. Keep the Database connected and see whether both servers get traffic.',
    solutionHeadline: 'How can three servers share the work?',
    solutionIntro:
      'The **Load Balancer** divides 220 requests a second among three app servers. Each handles about 73, with room for a rush.',
    solutionPoints: [
      {
        lead: 'How traffic reaches the pool',
        details: [
          'In production, **DNS** resolves your domain to the **Load Balancer’s** IP; on this grid, wire **DNS → LB → 3 App Servers → SQL**',
          'Your fast-disk **SQL Database** stayed untouched because live metrics showed it was not the bottleneck',
        ],
      },
      {
        lead: 'Why pools improve both scale and resilience',
        details: [
          'Growing compute means adding another App Server rather than migrating to rare mega-hardware',
          'If one server crashes, health checks steer **new** traffic to healthy peers within seconds (in-flight requests still retry)',
        ],
      },
      {
        lead: 'The honest trade-offs of scaling out',
        details: [
          'You pay for an extra hop, external session storage, and a lone **Load Balancer** that is now its own SPOF',
          'Next bottleneck: multiplying App Servers eventually pushes more reads than a standard Database can serve',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Scale-Out vs. Scale-Up',
        plainMeaning: 'Scale-up is simpler first; scale-out adds redundancy and higher capacity at the cost of stateless design and extra ops.',
      },
      {
        term: 'L4 vs. L7 Load Balancing',
        plainMeaning: 'L4 forwards raw TCP/UDP fast; L7 inspects HTTP URLs and headers for smart routing at slightly higher CPU cost.',
      },
      {
        term: 'Health-Check Lag',
        plainMeaning: 'Detecting a dead server takes several missed checks — failover is fast, not instantaneous.',
      },
      {
        term: 'Externalized Sessions',
        plainMeaning: 'Storing logins in a shared cache or signed token (JWT) so any App Server can serve any request.',
      },
    ],
    whatsNextTeaser:
      'Your App Servers scale out cleanly now — in Lesson 3, 320 repeat reads/s overwhelm a standard SQL Database, testing when a Memory Cache pays off.',
  },

  // =========================================================================
  // L3 — FASTER READS WITH A CACHE
  // =========================================================================
  L3: {
    guideHeadline: 'Why fetch the same post twice?',
    guideIntro:
      'People keep opening the same posts. A **cache** remembers popular answers so the database does less work.',
    guidePoints: [
      {
        lead: 'Why repeated database queries get expensive',
        details: [
          'Think of walking to a basement archive for the exact same popular book every minute',
          'Even though databases cache hot disk pages internally, repeating queries, joins, and locks saturates one DB quickly',
        ],
      },
      {
        lead: 'Keep popular answers in a Memory Cache',
        details: [
          'Think of keeping the top 50 requested books right on the front desk',
          'Stores key-value results in **RAM** (**~4ms** in this model), offloading repeated lookups from SQL',
        ],
      },
      {
        lead: 'How Cache-Aside handles hits, misses, and writes',
        details: [
          '**Cache Hit** — App Server reads straight from RAM and skips SQL',
          '**Cache Miss** — reads SQL and stores a copy with a **TTL**; writes go straight to SQL and invalidate stale keys',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Memory Cache',
        plainMeaning: 'Fast RAM key-value store sitting in front of a database to answer repeated reads quickly.',
      },
      {
        term: 'Cache Hit vs. Miss',
        plainMeaning: 'A hit serves from RAM; a miss queries the database and adds a slightly slower first hop.',
      },
      {
        term: 'Cache-Aside',
        plainMeaning: 'App checks cache first, falls back to SQL on a miss, and populates the cache on demand.',
      },
      {
        term: 'TTL (Time to Live)',
        plainMeaning: 'Expiration timer bounding how long a cached entry can stay stale before refreshing.',
      },
    ],
    challengeSummary:
      'Keep a fast copy of popular posts. Serve at least **55% of reads** from the cache while still saving changes to the database.',
    solutionHeadline: 'Why save a copy in memory?',
    solutionIntro:
      'The **Memory Cache** remembers popular posts. When someone asks for the same post again, the database can skip that lookup.',
    solutionPoints: [
      {
        lead: 'How reads and writes split now',
        details: [
          'Repeated reads return from **RAM**, while **40 writes/s** and cache misses reach **Main SQL**',
          'Giving the cache enough headroom prevents eviction churn and keeps hit rates high',
        ],
      },
      {
        lead: 'When caching pays off — and when it does not',
        details: [
          'With an **8:1 read/write ratio** and repeated hot keys, caching beats scaling SQL alone',
          'If reads are mostly unique one-offs or writes dominate, a cache burns RAM and adds miss overhead',
        ],
      },
      {
        lead: 'The honest trade-off: stale reads & races',
        details: [
          'After a profile edit in SQL, the cached copy turns **stale** until invalidated or expired',
          'Concurrent edits can still race on invalidation, so teams pair **delete-on-write** with a **TTL** (shorter = fresher, more DB misses)',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Cache Hit Rate',
        plainMeaning: 'Share of reads served from RAM — high hit rates require repeated access to a hot subset of data.',
      },
      {
        term: 'Cache Invalidation',
        plainMeaning: 'Deleting or updating a cached key right after a DB write to shrink the stale-read window.',
      },
      {
        term: 'Cache Stampede',
        plainMeaning: 'Many concurrent requests hitting SQL at once the instant one hot key expires.',
      },
      {
        term: 'Read Locality',
        plainMeaning: 'How often users request the same items — the main factor determining whether caching works well.',
      },
    ],
    whatsNextTeaser:
      'Repeated database reads are tamed — in Lesson 4, 260 req/s of photos and static files flood your App Servers, so you will offload media to an Edge CDN and Object Storage.',
  },

  // =========================================================================
  // L4 — FAST IMAGES WORLDWIDE
  // =========================================================================
  L4: {
    guideHeadline: 'Can photos start closer to the reader?',
    guideIntro:
      'Thousands of people can use the same photo. A **CDN** keeps copies near readers so the app can focus on personal requests.',
    guidePoints: [
      {
        lead: 'Keep static file bytes off your App Servers',
        details: [
          'Think of asking a chef to stop cooking just to hand out printed menus',
          '**260 static req/s** + **210 dynamic req/s** overwhelm 2 App Servers (**280 req/s** model cap) unnecessarily',
        ],
      },
      {
        lead: 'Store master files in Object Storage',
        details: [
          'Built for cheap, durable blob storage (images, videos, bundles) instead of bloating SQL rows',
          'Acts as your **Origin** whenever an edge server needs a fresh copy',
        ],
      },
      {
        lead: 'Cache copies near users with an Edge CDN',
        details: [
          'Local edge hubs (**PoPs**) answer nearby static downloads in milliseconds instead of crossing oceans',
          'Cuts both user latency and egress bandwidth on your origin servers',
        ],
      },
      {
        lead: 'Route static and dynamic lanes cleanly',
        details: [
          'In production, separate hostnames (**cdn.** vs **api.**) point browsers to CDN vs. Load Balancer — DNS resolves addresses, it does not proxy files',
          'On this grid, wire **DNS → Edge CDN → Object Storage** along the top lane',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Edge CDN',
        plainMeaning: 'Distributed network of nearby servers caching static files close to users to cut latency and origin load.',
      },
      {
        term: 'Static vs. Dynamic',
        plainMeaning: 'Static files match many users (public images, JS); dynamic data is personalized or live (inbox, cart).',
      },
      {
        term: 'Object Storage',
        plainMeaning: 'Durable, low-cost cloud blob storage designed for large files rather than relational queries.',
      },
      {
        term: 'Origin Server',
        plainMeaning: 'Authoritative home (such as Object Storage) that the CDN pulls from on an edge cache miss.',
      },
    ],
    challengeSummary:
      'Give photos their own route. Have the **CDN** serve at least 65% of file requests while the app handles everything else.',
    solutionHeadline: 'Why keep images closer to people?',
    solutionIntro:
      'The **Edge CDN** serves 260 file requests a second from nearby copies. Your two app servers can focus on the rest.',
    solutionPoints: [
      {
        lead: 'How the two lanes stay separate',
        details: [
          'Static media resolves to **Edge CDN** (with misses fetched from **Object Storage**)',
          'Your **2 App Servers** now handle only **210 dynamic req/s** with comfortable headroom',
        ],
      },
      {
        lead: 'Why CDNs cut latency and cost together',
        details: [
          'Nearby edge hubs avoid cross-continent trips (**~12ms** in this model) and shrink origin egress',
          'Keeping huge media blobs out of SQL keeps storage costs and backups manageable as media grows',
        ],
      },
      {
        lead: 'The honest trade-offs: updates & privacy',
        details: [
          'Overwriting a file at the same URL can leave stale edge copies; versioned names (**photo-a8f3.jpg**) allow long TTLs while short-TTL HTML points to the new hash',
          'Private user photos cannot be cached openly — they need time-limited **signed URLs** or edge auth checks',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'CDN Origin Offload',
        plainMeaning: 'Percentage of static requests answered by edge caches without touching your origin storage or servers.',
      },
      {
        term: 'Edge Point of Presence (PoP)',
        plainMeaning: 'Regional CDN location close to users that shortens physical network travel time.',
      },
      {
        term: 'Immutable Versioned Assets',
        plainMeaning: 'Content-hashed filenames cached for long TTLs so updates ship cleanly without risky global purges.',
      },
      {
        term: 'Signed URLs',
        plainMeaning: 'Short-lived cryptographic links letting a CDN serve private files only to authorized users.',
      },
    ],
    whatsNextTeaser:
      'Static files now stay at the edge — in Lesson 5, dynamic reads surge to 420 req/s, and leftover cache misses push past your Primary SQL Database.',
  },

  // =========================================================================
  // L5 — COPIES FOR HEAVY READING
  // =========================================================================
  L5: {
    guideHeadline: 'What if everyone reads different posts?',
    guideIntro:
      'A cache cannot remember everything. A **read replica** is a copy of the database that can answer questions but does not accept new posts.',
    guidePoints: [
      {
        lead: 'Why caching alone still hits a ceiling',
        details: [
          '~105 uncached reads/s + 65 writes/s = **~170 req/s** reaching one **Main SQL Database**',
          'Long-tail or freshly expired lookups cannot all stay warm in RAM',
        ],
      },
      {
        lead: 'Add Read Replicas for lookup queries',
        details: [
          'Think of one master ledger accepting edits while read-only copies answer lookup questions',
          'Each **Read Replica** adds read capacity (**260 req/s** in this model) while freeing Primary for writes',
        ],
      },
      {
        lead: 'How Leader–Follower replication works',
        details: [
          'All **writes** still go to the single **Primary (Leader)** to keep one ordered history',
          'Primary streams its **Write-Ahead Log (WAL)** to **Followers**, usually **asynchronously** so writes stay fast',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Primary (Leader) DB',
        plainMeaning: 'Authoritative database node accepting writes and streaming its change log to followers.',
      },
      {
        term: 'Read Replica (Follower)',
        plainMeaning: 'Read-only copy synced from the Primary to share heavy lookup traffic.',
      },
      {
        term: 'Asynchronous Replication',
        plainMeaning: 'Primary confirms writes before followers finish copying — fast writes, but replicas lag slightly behind.',
      },
      {
        term: 'Replication Lag',
        plainMeaning: 'Delay (milliseconds to seconds under load) before a Primary write becomes visible on a Replica.',
      },
    ],
    challengeSummary:
      'Add **two read replicas** to help with requests the cache cannot answer. Keep new posts going to the main database.',
    solutionHeadline: 'What if a copy falls behind?',
    solutionIntro:
      'Two **Read Replicas** answer questions about saved data. The main database handles 65 changes a second, but a copy may briefly show an older answer.',
    solutionPoints: [
      {
        lead: 'How reads and writes split now',
        details: [
          '**65 writes/s** land on your **Main SQL Database** (~50% load in this model)',
          'Uncached reads fan out to **2 Read Replicas** (in reality, replicas also replay every leader write, so heavy writes can lag replicas too)',
        ],
      },
      {
        lead: 'Consistency trade-offs: stale & out-of-order reads',
        details: [
          'Because async copies lag briefly, a user who edits their bio and refreshes can see old text (**Read-Your-Writes** broken)',
          'Fix critical flows by routing a user’s own reads to the Primary right after a write, or waiting for that write’s log position (LSN)',
        ],
      },
      {
        lead: 'Failover caveat: replicas are not full backups',
        details: [
          'Promoting an async replica after a crash can **lose recent un-replicated writes** and risks **split-brain** without strict fencing',
          'Replicas also copy accidental deletes immediately — you still need separate **point-in-time backups**',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Leader–Follower Replication',
        plainMeaning: 'One Leader handles writes and streams its WAL to Followers that serve read queries.',
      },
      {
        term: 'Read-Your-Writes Consistency',
        plainMeaning: 'Ensuring a user sees their own recent edit by reading from Primary or a caught-up replica.',
      },
      {
        term: 'Monotonic Reads',
        plainMeaning: 'Preventing time from jumping backward when consecutive reads hit replicas with different lag.',
      },
      {
        term: 'Async vs. Sync Replication',
        plainMeaning: 'Async keeps writes fast but risks losing recent commits on crash; sync protects commits at extra write latency and stall risk.',
      },
    ],
    whatsNextTeaser:
      'Read replicas absorb heavy lookups, yet they cannot handle giant files or write storms — in Lesson 6, multi-GB video uploads jam your App Servers!',
  },

  // =========================================================================
  // L6 — BIG VIDEO UPLOADS
  // =========================================================================
  L6: {
    guideHeadline: 'Why does an upload slow down browsing?',
    guideIntro:
      'A video can take minutes to process. Viewers should not have to wait for that work to finish before opening the next page.',
    guidePoints: [
      {
        lead: 'Why giant uploads break request-response servers',
        details: [
          'Think of dragging giant luggage through an express checkout lane',
          'Long multi-GB streams hold open connections and memory while normal read requests queue behind them',
        ],
      },
      {
        lead: 'Split huge uploads with a File Splitter (Chunker)',
        details: [
          'Cuts big files into small **resumable chunks** so shaky Wi-Fi retries only one failed part',
          'In production, apps issue **presigned URLs** so clients upload chunks straight to Object Storage instead of proxying through LBs',
        ],
      },
      {
        lead: 'Buffer spikes with a Message Queue',
        details: [
          'Absorbs sudden upload bursts so your app confirms **"Upload received"** fast while heavy encoding waits in line',
          'Workers (**Video Encoders**) pull jobs at a steady pace and save playable outputs to **Object Storage**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'File Splitter (Chunker)',
        plainMeaning: 'Splits large uploads into small resumable pieces so failures retry one chunk, not the whole file.',
      },
      {
        term: 'Message Queue',
        plainMeaning: 'Durable waiting line decoupling fast intake from slower background workers.',
      },
      {
        term: 'Video Encoder (Transcoder)',
        plainMeaning: 'Background worker converting raw uploads into multiple playback resolutions.',
      },
      {
        term: 'Async Processing',
        plainMeaning: 'Acknowledging receipt quickly (HTTP 202) and completing heavy work offline.',
      },
    ],
    challengeSummary:
      'Give uploads a separate route. Split at least **80% of large files** into pieces and let background workers prepare the videos.',
    solutionHeadline: 'Why not make everyone wait for uploads?',
    solutionIntro:
      'The **File Splitter** breaks a video into pieces. A **Queue** holds work for the **Video Encoder** so people can still browse while it runs.',
    solutionPoints: [
      {
        lead: 'Two specialized lanes in action',
        details: [
          'Upper lane serves **140 reads/s** cleanly on App Servers + Cache + SQL',
          'Lower lane splits **45 uploads/s**, buffers jobs in the **Queue**, encodes, and saves outputs to **Object Storage** (wired to CDN for playback)',
        ],
      },
      {
        lead: 'Why queues beat scaling synchronous workers',
        details: [
          'Encoding is CPU/GPU-heavy and slow to autoscale; queues smooth bursts without dropping creator uploads',
          'Same pattern powers emails, thumbnails, invoices, and AI batch jobs',
        ],
      },
      {
        lead: 'The honest trade-offs: latency, retries & backlogs',
        details: [
          'Videos are not playable immediately — users see **"Processing…"** and need status updates',
          'Queues deliver **at-least-once**, so workers must be **idempotent** on retries, isolate bad files in a **Dead-Letter Queue**, and alert on backlog growth',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Presigned Multipart Upload',
        plainMeaning: 'Letting clients upload file chunks directly to Object Storage with temporary signed URLs to save API bandwidth.',
      },
      {
        term: 'Load Leveling',
        plainMeaning: 'Buffering sudden traffic spikes in a queue so slower workers drain at a steady, predictable pace.',
      },
      {
        term: 'Idempotent Worker',
        plainMeaning: 'Processing a retried job twice produces the same output without duplicating files or corrupting state.',
      },
      {
        term: 'Dead-Letter Queue (DLQ)',
        plainMeaning: 'Side queue catching repeatedly failing jobs so one corrupt file never blocks healthy work.',
      },
    ],
    whatsNextTeaser:
      'Heavy uploads run asynchronously now — in Lesson 7, a bot flood fires 160 abusive req/s at your Load Balancer, testing perimeter defense and rate-limit trade-offs.',
  },

  // =========================================================================
  // L7 — BLOCKING BOT ATTACKS
  // =========================================================================
  L7: {
    guideHeadline: 'How do you keep bots out?',
    guideIntro:
      'Bots are sending **160 requests every second**. Block them before they take time away from real people.',
    guidePoints: [
      {
        lead: 'Why unfiltered floods hurt real users',
        details: [
          'Think of letting scalpers rush a concert hall before anyone checks tickets',
          'Abusive requests burn **App Server** CPU and **SQL** connections meant for real customers',
        ],
      },
      {
        lead: 'Put an API Gateway & Firewall (WAF) in front',
        details: [
          'Centralizes auth checks, **WAF** exploit filtering, and per-caller **rate limiting** ahead of your Load Balancer',
          'Drops abusive traffic cheaply at the perimeter instead of deep inside compute and storage',
        ],
      },
      {
        lead: 'Know the layer boundary (model vs. reality)',
        details: [
          'WAF + rate limits stop **application-layer (L7)** bots and scrapers',
          'Massive raw network floods (**L3/L4 volumetric DDoS**) must be absorbed further upstream by Anycast/ISP scrubbing',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'API Gateway',
        plainMeaning: 'Single guarded entry handling authentication, routing, and per-caller rate limits.',
      },
      {
        term: 'Firewall (WAF)',
        plainMeaning: 'Web Application Firewall inspecting HTTP requests to block bots, scrapers, and common exploits.',
      },
      {
        term: 'Rate Limiting',
        plainMeaning: 'Capping request rate per user, API key, or IP so one caller cannot starve everyone else.',
      },
      {
        term: 'HTTP 429 & Load Shedding',
        plainMeaning: 'Fast "Too Many Requests" rejection protecting core servers from collapsing under overload.',
      },
    ],
    challengeSummary:
      'Put a **gateway** in front of the app. Close any route around it and stop at least **85% of attacks**.',
    solutionHeadline: 'How do you stop a flood of requests?',
    solutionIntro:
      'The **API Gateway & Firewall** checks traffic before it reaches the app. If it blocks too much, real people get turned away too.',
    solutionPoints: [
      {
        lead: 'How perimeter defense protects downstream tiers',
        details: [
          '**DNS** directs your API hostname to the **Gateway** first (bypass wires removed)',
          'Attack waves drop at the edge while **280 real dynamic req/s** flow cleanly to your 3 App Servers',
        ],
      },
      {
        lead: 'Why early rejection matters',
        details: [
          'Rejecting a bad call at the edge costs microseconds and minimal memory',
          'Letting it reach App Servers and SQL wastes query threads and triggers cascading timeouts',
        ],
      },
      {
        lead: 'The honest trade-offs: false positives & key choice',
        details: [
          'Rate-limiting only by **IP** can block whole offices or mobile carriers sharing one NAT address — key limits by **user/API token** when authenticated',
          'Overly tight WAF rules risk blocking real bursts (like ticket drops), and edge inspection adds a small latency hop plus rule upkeep',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Token Bucket Rate Limiter',
        plainMeaning: 'Refilling token allowance per key — permits short legitimate bursts while capping sustained floods.',
      },
      {
        term: 'L3/L4 vs. L7 DDoS',
        plainMeaning: 'Network floods (L3/L4) are scrubbed upstream by Anycast networks; web-layer bots (L7) are filtered by WAFs and rate limiters.',
      },
      {
        term: 'False Positives',
        plainMeaning: 'Legitimate users accidentally blocked by overly strict firewall rules or shared-IP rate limits.',
      },
      {
        term: 'Load Shedding',
        plainMeaning: 'Dropping excess or low-priority requests fast (HTTP 429/503) so the rest of the system stays responsive.',
      },
    ],
    whatsNextTeaser:
      'Your perimeter shields against floods — in Lesson 8, legitimate writes surge to 260/s, surpassing what a single Primary database can absorb.',
  },

  // =========================================================================
  // L8 — SPLITTING A GIANT DATABASE
  // =========================================================================
  L8: {
    guideHeadline: 'What if one database cannot save fast enough?',
    guideIntro:
      'People save **260 changes a second**. A copy that only answers reads cannot help. A **shard** takes responsibility for part of the data.',
    guidePoints: [
      {
        lead: 'Why caches and replicas cannot fix a write wall',
        details: [
          'Caches and Read Replicas accelerate **reads**; your Replica sits mostly idle while every write hits one Primary',
          'In production, teams first tune queries, batch writes, or **scale up** the Primary before sharding',
        ],
      },
      {
        lead: 'Split data across independent Shards',
        details: [
          'Think of splitting one A–Z directory into A–G, H–N, and O–Z across separate clerks',
          'Multiple database nodes (**shards**) store subsets of rows and accept writes in parallel — used by both **sharded SQL** (Vitess/Citus) and **NoSQL**',
        ],
      },
      {
        lead: 'Pick your Partition Key from access patterns',
        details: [
          'A **Partition Key** (such as **user_id**) maps each record to its owning shard',
          '**Consistent Hashing** spreads keys evenly and minimizes data movement when adding shards',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Database Sharding',
        plainMeaning: 'Horizontal partitioning that splits rows across separate database nodes to scale writes and storage.',
      },
      {
        term: 'Partition Key',
        plainMeaning: 'Field (like user_id) chosen from your main queries to decide which shard owns each record.',
      },
      {
        term: 'Consistent Hashing',
        plainMeaning: 'Hash-ring mapping so adding or removing a shard relocates only a small fraction of keys.',
      },
      {
        term: 'Hot Partition (Hot Key)',
        plainMeaning: 'Skewed traffic hammering one shard (like a viral account or today’s timestamp) while peers sit idle.',
      },
    ],
    challengeSummary:
      'Spread new records across **shards**. Keep the cache working for popular reads. What decides where a new record goes?',
    solutionHeadline: 'What if one database cannot keep up?',
    solutionIntro:
      '**Sharding** splits the records across machines. They can share 260 changes a second, but finding data across several machines gets harder.',
    solutionPoints: [
      {
        lead: 'How reads and writes flow now',
        details: [
          '**Memory Cache** still catches repeat reads in RAM so shards focus on writes and misses',
          'Writes fan out across shards instead of queuing behind one Primary (**650 req/s** per cluster in this model)',
        ],
      },
      {
        lead: 'Storage engine trade-off: B-Tree vs. LSM-Tree',
        details: [
          '**LSM-Trees** (Cassandra, RocksDB) append writes sequentially for high write throughput, trading extra read lookups and background **compaction** spikes',
          '**B-Trees** (Postgres, MySQL) shine for predictable point lookups and row-level transactions; teams can shard SQL too when relational guarantees matter',
        ],
      },
      {
        lead: 'The honest trade-offs: why you shard last',
        details: [
          '**Cross-shard joins** and multi-shard transactions become slow or complex — querying by a non-partition key forces scatter-gather or extra indexes',
          'Resharding live data and mitigating **hot keys** add permanent operational complexity',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Horizontal Partitioning',
        plainMeaning: 'Splitting rows across independent database machines when writes or dataset size outgrow one server.',
      },
      {
        term: 'Access-Pattern Modeling',
        plainMeaning: 'Designing tables and partition keys around how the app queries data to avoid expensive cross-shard scans.',
      },
      {
        term: 'LSM-Tree vs. B-Tree',
        plainMeaning: 'LSM-Trees favor heavy sequential writes (at compaction/read cost); B-Trees favor predictable reads and in-place row locking.',
      },
      {
        term: 'Scatter-Gather Query',
        plainMeaning: 'Asking every shard and merging results — slow because p99 latency waits on the slowest shard.',
      },
    ],
    whatsNextTeaser:
      'Your system scales reads, writes, uploads, and attacks — in Lesson 9, live Chaos crashes servers every 9 seconds, testing redundancy, failover, and recovery.',
  },

  // =========================================================================
  // L9 — SURVIVING CRASHES
  // =========================================================================
  L9: {
    guideHeadline: 'Can the app survive a crash?',
    guideIntro:
      'Every **9 seconds**, the simulator breaks a component or slows a region. A backup only helps if requests can reach it.',
    guidePoints: [
      {
        lead: 'Spot every Single Point of Failure (SPOF)',
        details: [
          'The starting design has only one **DNS service, gateway, load balancer, cache and SQL database**. Losing any one interrupts requests.',
          'Note: real managed DNS is already Anycast-redundant; adding a 2nd DNS here models multi-provider failover and clears the sim’s SPOF check',
        ],
      },
      {
        lead: 'Add N+1 redundancy and cross-wire tiers',
        details: [
          'Run at least **2 live copies** of each critical tier so remaining healthy nodes carry peak load when one drops',
          'Cross-wire adjacent layers so traffic has alternate paths around any failed node',
        ],
      },
      {
        lead: 'Pair fast recovery with smart monitoring',
        details: [
          'Place a **Health Monitor** to detect downed nodes and automate repair — shrinking **MTTR** (recovery time)',
          'In production, alert on user-facing error/latency burn and bound retries with **exponential backoff + jitter** so blips do not trigger retry storms',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Redundancy (N+1)',
        plainMeaning: 'Running at least one extra live node per critical tier so a single failure leaves enough capacity.',
      },
      {
        term: 'Failover',
        plainMeaning: 'Steering traffic from an unhealthy node to a healthy peer after failed health checks.',
      },
      {
        term: 'Health Monitor',
        plainMeaning: 'Observability and auto-repair tier that detects faults and restores downed nodes quickly.',
      },
      {
        term: 'MTTR (Mean Time to Recovery)',
        plainMeaning: 'Average time to detect and heal a failure — cutting MTTR often saves more availability than chasing rare hardware.',
      },
    ],
    challengeSummary:
      'Remove places where one failure stops the whole app. Add a **Health Monitor** and survive a failure while keeping at least **98.5%** of requests working.',
    solutionHeadline: 'What happens when a server fails?',
    solutionIntro:
      'Extra servers give traffic another route. The **Health Monitor** helps the system detect failures and recover faster.',
    solutionPoints: [
      {
        lead: 'What happens during a live crash (model vs. reality)',
        details: [
          'When a stateless Gateway or LB drops, traffic shifts to its twin while the **Health Monitor** repairs it',
          'In production, failover is not zero-cost: health checks take seconds, in-flight calls fail/retry, and **database failover** needs consensus + fencing to prevent **split-brain**',
        ],
      },
      {
        lead: 'Why cloud reliability focuses on recovery',
        details: [
          'Expensive "unbreakable" hardware still fails on bad deploys, power cuts, or fiber breaks',
          'Redundant commodity tiers, automated health checks, and rehearsed recovery drills cut outages dramatically',
        ],
      },
      {
        lead: 'The honest trade-offs: idle headroom & complexity',
        details: [
          'Carrying **N+1 spare capacity** raises hourly bills and doubles operational wiring',
          'Foundations complete — next, apply these 9 components to five real-world product scenarios!',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Active-Active Failover',
        plainMeaning: 'Running multiple live nodes simultaneously so backups are always warm and proven under real load.',
      },
      {
        term: 'Split-Brain & Fencing',
        plainMeaning: 'When two databases both act as Primary after a network glitch; consensus and fencing tokens reject stale writes.',
      },
      {
        term: 'Retry Storm & Jitter',
        plainMeaning: 'Naive instant retries multiply load during slowdowns; backoff with random jitter and retry budgets stop cascades.',
      },
      {
        term: 'Chaos Engineering',
        plainMeaning: 'Testing controlled failures deliberately to uncover hidden SPOFs and verify alerts before real incidents.',
      },
    ],
    whatsNextTeaser:
      'Foundations complete! Next in Boss 1 — design **YouTube** from a blank grid, weighing media bandwidth against metadata scale.',
  },

  // =========================================================================
  // B1 — BUILD YOUTUBE
  // =========================================================================
  'boss-youtube': {
    guideHeadline: 'YouTube: watch while others upload',
    guideIntro:
      'Fetching a title is quick. Moving a video is expensive. Which parts of the system can the two jobs share?',
    guidePoints: [
      {
        lead: 'Separate the Media Plane from the Metadata Plane',
        details: [
          'A 2-hour 4K upload is gigabytes (storage & CDN egress); its title, comments, and views are kilobytes (API & DB)',
          'Never route raw video bytes through regular **App Servers** — keep media and metadata on independent lanes',
        ],
      },
      {
        lead: 'Stream 420 video req/s from Edge CDN',
        details: [
          'Wire **Public Internet → Edge CDN → Object Storage** so popular clips stream from nearby hubs',
          'Viewing follows a steep **Zipf skew** (a tiny viral slice drives most views); private/unlisted videos use **signed URLs**',
        ],
      },
      {
        lead: 'Encode 80 uploads/s asynchronously in parallel',
        details: [
          'Wire **Gateway → File Splitter → Queue → 2 Video Encoders → Object Storage** (plus **Splitter → Storage**)',
          'In production, clients upload chunks directly to Object Storage via **presigned URLs**, then parallel workers encode 360p/1080p/4K segments',
        ],
      },
      {
        lead: 'Serve titles & comments via Cache + Sharded DB',
        details: [
          '**API Gateway & Firewall** blocks **60 attacks/s** and sends **320 metadata req/s** to **LB → App Servers**',
          'Pair **Memory Cache** + **Sharded DB** (like YouTube’s sharded MySQL/Vitess) + a **Health Monitor**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Media vs. Metadata Plane',
        plainMeaning: 'Separating heavy binary video storage and streaming from lightweight text records like titles and comments.',
      },
      {
        term: 'Adaptive Bitrate (HLS/DASH)',
        plainMeaning: 'Delivering short 2–4s video segments at multiple qualities so playback adapts smoothly as Wi-Fi shifts.',
      },
      {
        term: 'Parallel DAG Encoding',
        plainMeaning: 'Splitting one video into independent clips so many workers encode resolutions and thumbnails at once.',
      },
      {
        term: 'Zipf Popularity Skew',
        plainMeaning: 'A small fraction of viral videos generates most global views, making edge caching highly effective.',
      },
    ],
    challengeSummary:
      'Handle **880 requests a second**. Keep streams playing during uploads and let people browse titles while videos are processed.',
    solutionHeadline: 'Why can you watch while others upload?',
    solutionIntro:
      'Playing a video, preparing a new upload and looking up titles use separate routes. A big upload does not have to hold up playback.',
    solutionPoints: [
      {
        lead: 'How each product action maps to a lane',
        details: [
          '**Play video**: **420 req/s** hit **Edge CDN** (misses pull from **Object Storage**), bypassing App Servers',
          '**Upload video**: **File Splitter → Queue → 2 Video Encoders → Object Storage**; **Browse/comment**: **WAF → LB → App → Cache → Sharded DB**',
        ],
      },
      {
        lead: 'Why real video platforms embed edge caches',
        details: [
          'Bandwidth dominates video cost — parking hot clips inside local ISPs (like **Google Global Cache**) cuts transit cost and startup delay',
          'Rare long-tail videos stay cheaply in central Object Storage instead of wasting edge SSDs',
        ],
      },
      {
        lead: 'The honest trade-offs: eventual counts & publish delay',
        details: [
          'Updating one SQL row per view locks during viral drops — platforms batch views in streams, trading a few seconds of count lag for stability',
          'Creators wait through async encoding, and retries require **idempotent** chunk writes so partial failures resume cleanly',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Control vs. Data Plane',
        plainMeaning: 'Separating low-bandwidth coordination APIs from massive-bandwidth media transfer.',
      },
      {
        term: 'Origin Shield',
        plainMeaning: 'Mid-tier cache preventing hundreds of global CDN hubs from fetching the same new viral clip at once.',
      },
      {
        term: 'Batched Counter Aggregation',
        plainMeaning: 'Buffering rapid view increments in streams before flushing totals to avoid hot-row DB locks.',
      },
      {
        term: 'Sharded SQL (Vitess)',
        plainMeaning: 'Horizontal sharding works on relational SQL too — not only NoSQL — when structured metadata grows huge.',
      },
    ],
    whatsNextTeaser:
      'Video scales via separate media and metadata planes — next in Boss 2, design **Meta News Feed**, where one celebrity posting to millions breaks simple feed fan-out.',
  },

  // =========================================================================
  // B2 — BUILD META NEWS FEED
  // =========================================================================
  'boss-meta': {
    guideHeadline: 'News feed: what if a celebrity posts?',
    guideIntro:
      'Preparing a feed in advance makes scrolling fast. But copying one post into millions of feeds can delay everyone else.',
    guidePoints: [
      {
        lead: 'Push Fan-Out: fast reads, heavy writes',
        details: [
          'When a normal user posts, **Queue → Feed Workers** append the post ID to followers’ cached timelines',
          'Trade-off: fast feed reads, but wastes writes on inactive followers and complicates post edits or deletes',
        ],
      },
      {
        lead: 'Pull-on-Read: cheap writes, heavier reads',
        details: [
          'For mega-celebrities (millions of followers), skip pushing and merge their posts when a follower opens the feed',
          'Park viral celebrity posts in a **Hot-Key Cache** so reads stay in RAM instead of melting one DB shard',
        ],
      },
      {
        lead: 'Hybrid Fan-Out blends both — at extra complexity',
        details: [
          'Automatically flips accounts between Push and Pull as follower counts cross a dynamic threshold',
          'Real feeds also enforce **privacy/visibility checks** and ranking before returning posts to a viewer',
        ],
      },
      {
        lead: 'Wire BOTH locked sources through redundant shields',
        details: [
          'Route **Global Social Users** + **Viral Celebrity Spikes** into twin **WAF Gateways** (blocking **80 attacks/s**)',
          'Offload **260 media req/s** to **Edge CDN**, plus **2 Caches + Queue + Feed Workers + Sharded DB + Health Monitor**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Push vs. Pull Fan-Out',
        plainMeaning: 'Push pre-computes follower feeds on write (fast reads); Pull merges on read (cheap writes for celebrities).',
      },
      {
        term: 'Hybrid Fan-Out',
        plainMeaning: 'Using Push for typical accounts and Pull-on-Read for high-follower accounts to balance read and write costs.',
      },
      {
        term: 'Write Amplification',
        plainMeaning: 'One single user action multiplying into millions of internal cache or database writes.',
      },
      {
        term: 'Hot Key',
        plainMeaning: 'One viral record drawing concentrated traffic that can saturate a single cache server or DB shard.',
      },
    ],
    challengeSummary:
      'Handle **1,000 requests a second**. Keep feeds fast during a viral post and explain which updates you can postpone.',
    solutionHeadline: 'What happens when a post goes viral?',
    solutionIntro:
      'A background worker adds ordinary posts to feeds. A **Cache** keeps popular posts ready so millions of readers need not ask the database for the same thing.',
    solutionPoints: [
      {
        lead: 'How normal and viral traffic flow',
        details: [
          'Photos offload to **Edge CDN** while twin **WAF Gateways** block **80 attacks/s**',
          'Normal posts fan out via **Queue → Feed Workers → Sharded DB**; viral celebrity reads hit **Memory Caches**',
        ],
      },
      {
        lead: 'Stopping hot-key stampedes in production',
        details: [
          'Systems like Meta’s **TAO** coalesce thousands of simultaneous misses on one post into **one DB query**',
          'Replicating a viral key across multiple cache slots (**key salting**) stops one cache server’s network card from maxing out',
        ],
      },
      {
        lead: 'The honest trade-offs: staleness, privacy & thresholds',
        details: [
          'Creators go viral overnight — thresholds (~50k followers) must adapt dynamically, and inactive users should drop out of Push',
          'Public viral posts cache easily, whereas private/friends-only posts still need per-viewer authorization checks',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Request Coalescing',
        plainMeaning: 'Merging thousands of identical simultaneous cache misses into a single database lookup.',
      },
      {
        term: 'Hot-Key Salting',
        plainMeaning: 'Copying one viral key across multiple cache slots (post#1..#N) so read load spreads across servers.',
      },
      {
        term: 'Dynamic Fan-Out Threshold',
        plainMeaning: 'Auto-flipping an account from Push to Pull once its follower count crosses a high-fan-out cutoff.',
      },
      {
        term: 'Visibility Filtering',
        plainMeaning: 'Checking privacy and block lists before serving cached posts so private content never leaks.',
      },
    ],
    whatsNextTeaser:
      'News feeds wait for you to pull down — next in Boss 3, design **WhatsApp**, where live chat holds open stateful connections and protects message privacy.',
  },

  // =========================================================================
  // B3 — BUILD WHATSAPP
  // =========================================================================
  'boss-whatsapp': {
    guideHeadline: 'WhatsApp: keep messages moving',
    guideIntro:
      'A chat app keeps a connection open for each active device. An idle phone and a phone sending a video use different resources.',
    guidePoints: [
      {
        lead: 'Hold live lines on Stateful WebSocket Servers',
        details: [
          'Unlike stateless HTTP, each **Live WebSocket Server** pins open two-way pipes to phones for fast push delivery',
          'Run **2+ WebSocket Servers** for **460 live chat req/s** here, remembering idle sockets still consume RAM and file descriptors',
        ],
      },
      {
        lead: 'Track online sessions & buffer offline phones',
        details: [
          'A fast **Memory Cache** maps each online user to the WebSocket Server holding their socket',
          'If a phone is offline, park messages in a **Message Queue** + append-fast **Sharded DB** until it reconnects',
        ],
      },
      {
        lead: 'Keep encrypted media out of the chat pipe',
        details: [
          'Never send 40 MB voice notes or videos down lightweight chat sockets',
          'Encrypt media on-device (**E2EE**), upload **out-of-band** via **File Splitter → Object Storage → CDN**, and send only a tiny link + key in chat',
        ],
      },
      {
        lead: 'Route chat, media, and account APIs cleanly',
        details: [
          'In production, **Geo-DNS** maps separate subdomains (**chat.**, **media.**, **api.**) to regional endpoints (modeled as a front DNS split here)',
          'Guard account APIs with **WAF → LB → App Servers** and add a **Health Monitor**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'WebSocket',
        plainMeaning: 'Long-lived two-way connection letting servers push live messages without constant polling.',
      },
      {
        term: 'Concurrency vs. Traffic',
        plainMeaning: 'Simultaneous open sockets drive server memory limits; messages/sec drive CPU, queue, and storage throughput.',
      },
      {
        term: 'Out-of-Band Encrypted Media',
        plainMeaning: 'Encrypting photos/videos on the phone, uploading via Object Storage + CDN, and sending only a link in chat.',
      },
      {
        term: 'Offline Delivery Queue',
        plainMeaning: 'Durable buffer holding undelivered messages until an offline device reconnects and acknowledges receipt.',
      },
    ],
    challengeSummary:
      'Keep messages flowing while people send attachments. Use **two or more chat servers** and give files their own route.',
    solutionHeadline: 'Why send photos separately from messages?',
    solutionIntro:
      'The **WebSocket Servers** carry short messages. Photos take a different route so a large upload does not delay the next reply.',
    solutionPoints: [
      {
        lead: 'How each chat workload stays isolated',
        details: [
          'Subdomains route **460 live chat req/s** to **2 Live WebSocket Servers**, media to **CDN**, and logins to **WAF → LB → App**',
          '**Cache** maps active sessions, **Queue → Sharded DB** persists history/offline bursts, and **File Splitter + Storage** handles blobs',
        ],
      },
      {
        lead: 'Why LSM-Tree shards fit chat history — and the trade-off',
        details: [
          'Chat is mostly sequential appends plus loading the latest ~50 lines — an **LSM-Tree** sweet spot',
          'Trade-off: full-text search across old chats is harder, and **E2EE** means search must run on-device since servers cannot read plaintext',
        ],
      },
      {
        lead: 'The honest trade-offs: reconnect storms & ordering',
        details: [
          'Restarting a stateful WebSocket server disconnects thousands of phones at once — clients need **randomized reconnect backoff**',
          'Phone clocks drift and retries can duplicate packets, so servers assign **Snowflake/sequence IDs** and phones deduplicate **at-least-once** deliveries',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Stateful vs. Stateless Tiers',
        plainMeaning: 'WebSocket nodes hold pinned live sockets (harder to drain/restart); auth and profile APIs stay stateless.',
      },
      {
        term: 'End-to-End Encryption (E2EE)',
        plainMeaning: 'Messages and media are encrypted on sender devices so servers route ciphertext without reading content.',
      },
      {
        term: 'Snowflake & Sequence IDs',
        plainMeaning: 'Server-generated ordered IDs that keep chats sorted and enable exact offline catch-up despite clock drift.',
      },
      {
        term: 'Reconnect Jitter',
        plainMeaning: 'Spreading client reconnection delays randomly after a server restart to prevent a thundering herd.',
      },
    ],
    whatsNextTeaser:
      'Chat prioritizes instant delivery and privacy — next in Boss 4, design **Stripe**, where durability, idempotency, and auditability outweigh raw speed.',
  },

  // =========================================================================
  // B4 — BUILD STRIPE
  // =========================================================================
  'boss-stripe': {
    guideHeadline: 'Stripe: did the payment go through?',
    guideIntro:
      'A customer taps Pay and sees a timeout. The money may already have moved. How can they retry without paying twice?',
    guidePoints: [
      {
        lead: 'Require strict ACID transactions & strong isolation',
        details: [
          'Default DB settings can still allow race conditions — payments need **ACID commits** plus strict isolation (row locks or Serializable)',
          'Relational **SQL** is a classic fit (distributed ACID stores work too); avoid uncoordinated eventual writes for money balances',
        ],
      },
      {
        lead: 'Guard retries with durable Idempotency Keys',
        details: [
          'Clients send a unique **Idempotency-Key** per checkout; your backend saves it **in the same DB transaction** as the charge',
          'If flaky Wi-Fi retries "Pay $100", the server replays the saved result instead of charging again',
        ],
      },
      {
        lead: 'Use Sync Replication — and know its trade-off',
        details: [
          'Wait for a **synchronous standby** (or consensus quorum) before replying **"Approved"** so a primary crash does not drop committed charges',
          'Trade-off: adds write latency, and if the standby stalls you must either block writes or fail over carefully',
        ],
      },
      {
        lead: 'Isolate webhooks, analytics & live crashes',
        details: [
          'Use a **Transactional Outbox Queue** for bank/webhook delivery and a **Read Replica** for merchant dashboards',
          'Cross-wire twin **WAF Gateways**, **LBs**, **2+ App Servers**, twin **sync SQL** nodes, and a **Health Monitor** for Chaos every **9s**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'ACID & Isolation Level',
        plainMeaning: 'Atomic all-or-nothing commits paired with strict isolation so concurrent checkouts never race or double-spend.',
      },
      {
        term: 'Idempotency Key',
        plainMeaning: 'Client-generated checkout ID stored durably in the payment transaction so retries never trigger duplicate charges.',
      },
      {
        term: 'Synchronous Replication',
        plainMeaning: 'Confirming writes on a standby or quorum before success — protects committed writes at higher latency and stall risk.',
      },
      {
        term: 'Transactional Outbox',
        plainMeaning: 'Writing payment rows and an outbox event in one DB transaction so webhooks publish reliably (at-least-once).',
      },
    ],
    challengeSummary:
      'Protect **160 payments a second** during failures and attacks. Check the data safety score, then explain what the simulator cannot prove about duplicate charges.',
    solutionHeadline: 'What if a payment gets interrupted?',
    solutionIntro:
      'The database saves the payment and a reminder to send the next update together. A worker can retry that update without starting a new charge.',
    solutionPoints: [
      {
        lead: 'How the model maps to production payment tiers',
        details: [
          'Twin **WAF Gateways** drop **120 attacks/s** while cross-wired **LBs + App Servers** survive node crashes',
          'Twin **sync SQL** nodes here model a **Primary + synchronous standby** (or quorum cluster); the **Read Replica** shields checkout from dashboard reads',
        ],
      },
      {
        lead: 'Auditing beyond the database: ledgers & reconciliation',
        details: [
          'Store an append-only **double-entry ledger** (balanced debits and credits) rather than overwriting one mutable balance field',
          'External card networks sit outside your DB transaction — **at-least-once Outbox** webhooks need idempotent receivers, plus daily **bank reconciliation** to catch drift',
        ],
      },
      {
        lead: 'The honest trade-off: latency & availability vs. certainty',
        details: [
          'Waiting for synchronous standby confirmation adds latency (**+12ms** in this model) and can stall writes if a quorum breaks',
          'For money, paying extra latency — or briefly refusing checkouts over risking lost or duplicate charges — is the deliberate trade-off',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Double-Entry Ledger',
        plainMeaning: 'Immutable debit/credit journal where every transfer sums to zero, giving an auditable trail for every cent.',
      },
      {
        term: 'Payment State Machine',
        plainMeaning: 'Explicit lifecycle (pending -> authorized -> captured/failed) preventing ambiguous half-finished charges.',
      },
      {
        term: 'External Reconciliation',
        plainMeaning: 'Automated jobs comparing your internal ledger against bank and card-network settlements to detect and fix discrepancies.',
      },
      {
        term: 'At-Least-Once Outbox Delivery',
        plainMeaning: 'Relaying committed outbox events with retries so notices are not lost, requiring consumers to handle duplicates safely.',
      },
    ],
    whatsNextTeaser:
      'You balanced video, feeds, live chat, and strict payments — next in the Final Boss, combine every plane under nonstop Chaos in **Build Netflix**!',
  },

  // =========================================================================
  // B5 — BUILD NETFLIX
  // =========================================================================
  'boss-netflix': {
    guideHeadline: 'Netflix: keep the premiere playing',
    guideIntro:
      'A new release draws a crowd while a server fails. Which features can slow down without interrupting playback?',
    guidePoints: [
      {
        lead: 'Isolate workloads like watertight bulkheads',
        details: [
          'One failing feature must never sink playback — separate streaming, studio encoding, live sync, browsing, and billing',
          'If recommendations slow down during a premiere, **circuit breakers** fall back to cached Top-10 rows so Play still works',
        ],
      },
      {
        lead: 'Stream video & encode studio masters off compute',
        details: [
          '**Edge CDN + Object Storage** serves **520 video req/s** (real Netflix embeds **Open Connect** appliances inside local ISPs)',
          '**File Splitter → Queue → Video Encoder** processes **70 studio uploads/s** asynchronously',
        ],
      },
      {
        lead: 'Guard front doors & live playback sync',
        details: [
          '**Live WebSocket Server** handles **120 req/s** of live watch-position sync',
          'Twin **WAF Gateways** block **130 DDoS req/s** and feed cross-wired **LBs → Tier-3 App Servers**',
        ],
      },
      {
        lead: 'Match each data store to its consistency need',
        details: [
          '**Cache + Feed Worker + Sharded DB** absorb **380 reads**, **110 watch-history writes**, and **140 premiere spikes** (fast, eventual)',
          '**Sync SQL DB** protects **60 billing payments/s** (strict ACID) — all watched by a **Health Monitor**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Cell Isolation (Bulkheads)',
        plainMeaning: 'Compartmentalizing traffic and services so a crash or spike stays contained to a small blast radius.',
      },
      {
        term: 'Polyglot Persistence',
        plainMeaning: 'Choosing each data store by workload trade-offs: Object Storage for video, Sharded DB for history, ACID SQL for billing.',
      },
      {
        term: 'Graceful Degradation',
        plainMeaning: 'Falling back to simpler cached rows when a non-critical service slows down so core playback survives.',
      },
      {
        term: 'Circuit Breaker',
        plainMeaning: 'Safety switch that pauses calls to a failing dependency so retries do not cascade across the fleet.',
      },
    ],
    challengeSummary:
      'Handle **1,530 requests a second** across eight types of work. Survive a failure and explain how you would keep billing problems from stopping playback.',
    solutionHeadline: 'Can videos keep playing during a failure?',
    solutionIntro:
      'Video delivery runs separately from browsing and other work. If one part fails, the rest has a better chance of staying available.',
    solutionPoints: [
      {
        lead: 'Why live Chaos stays contained',
        details: [
          'During a mid-premiere crash, **Edge CDN** keeps streaming and **Sync SQL** keeps billing isolated from watch-history spikes',
          'Cross-wired twins carry load while the **Health Monitor** repairs downed nodes',
        ],
      },
      {
        lead: 'How real global streaming goes further',
        details: [
          'Runs multi-region active-active control planes and rehearses regional evacuations (**Chaos Kong**)',
          'Pairs **adaptive concurrency limits** and **SLO error-budget alerts** with fallback UIs to keep Play reliable',
        ],
      },
      {
        lead: 'The honest trade-off: operational complexity',
        details: [
          'Every extra plane adds deployment, observability, and on-call burden — only split a lane when traffic, isolation, or consistency demands it',
          'A green simulation proves your topology holds in this model; real capacity still requires load testing and failure drills',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Blast Radius',
        plainMeaning: 'Maximum share of users or features harmed by a single failure — bulkheads and cells shrink it.',
      },
      {
        term: 'Workload Consistency Trade-Off',
        plainMeaning: 'Paying sync-commit latency for billing correctness while accepting brief eventual staleness for watch bookmarks.',
      },
      {
        term: 'Adaptive Concurrency',
        plainMeaning: 'Dynamically tightening in-flight request limits as p99 latency climbs to prevent queue collapse.',
      },
      {
        term: 'Multi-Region Active-Active',
        plainMeaning: 'Serving control traffic from multiple regions with pre-warmed spare capacity so Geo-DNS can route around regional outages.',
      },
    ],
    whatsNextTeaser:
      'Campaign complete! Head to the **Free-Build Sandbox** for your final lab: size a **1,000,000 daily user photo feed** from scratch using **Stress Test**.',
  },

  // =========================================================================
  // SANDBOX — FREE-BUILD SANDBOX
  // =========================================================================
  sandbox: {
    guideHeadline: 'A photo feed for a million daily users',
    guideIntro:
      'One million people use your app each day. How many requests arrive in the busiest second? The answer depends on how people use it.',
    guidePoints: [
      {
        lead: 'Size 1,000,000 daily users before placing boxes',
        details: [
          'Assume **20 req/user/day**, **90% reads / 10% writes**, and a **5× peak** — always state assumptions first',
          '**20M req/day** ÷ 86,400 ≈ **231.5 req/s avg** (~208 reads, ~23 writes) and **1,158 req/s at 5× peak** (rounded up)',
          'Separate **daily users** (1M), **concurrency** (active at once), and **traffic** (req/s); images and metadata have different costs — not every request is an upload',
        ],
      },
      {
        lead: 'Run the 1M-User Scale Lab inside Stress Test',
        details: [
          'Open **Stress Test** (bottom dock or Tools menu) to test **Photo Feed** or **API Only** with **Avg (232/s)** and **Apply Peak (1,158/s)**',
          'Start from the starting design (not the sample), click **Record** to save **request success**, **p99 Speed**, and **cost**, and fix one bottleneck at a time',
        ],
      },
      {
        lead: 'Lose a server, fix one fault, then double demand',
        details: [
          'Click **Lose a Server** in **Stress Test**, watch what degrades, and verify a targeted fix',
          'Click **Apply 2x Peak** without loading a sample, and compare **AWS, GCP, Azure, and Vercel + Supabase** trade-offs',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Users vs. Concurrency vs. Traffic',
        plainMeaning: 'Daily users are unique visitors/day; concurrency is simultaneous active sessions; traffic is requests/sec.',
      },
      {
        term: 'Peak-to-Average Sizing',
        plainMeaning: 'Busy hours often run 3x–5x above daily averages — size capacity for peaks, not 24-hour averages.',
      },
      {
        term: 'Image vs. Metadata Cost',
        plainMeaning: 'Photos drive storage and CDN egress bandwidth; likes, captions, and feeds drive API and DB queries.',
      },
      {
        term: 'Model vs. Production',
        plainMeaning: 'Simulator req/s caps and prices are scaled teaching abstractions — never cite them as real hardware benchmarks.',
      },
    ],
    challengeSummary:
      'Try **average** and **peak** traffic. Record your result, lose one server and fix the weakest part. Test twice the demand and explain the extra cost.',
    solutionHeadline: 'Give photos their own route',
    solutionIntro:
      'This system is running at **1,158 requests per second**. Two extra components keep large photo files away from the servers that handle posts and likes.',
    solutionPoints: [
      {
        lead: 'Follow a photo',
        details: [
          'Uploading? The **API Gateway** sends the file to the **File Splitter**. The pieces go into **Object Storage**.',
          'Viewing? The **Edge CDN** can fetch the original from Object Storage and reuse a nearby copy.',
          'Try deleting the wire from the splitter to storage. Watch how many requests still succeed.',
        ],
      },
      {
        lead: 'Build minimal first — and name what you defer',
        details: [
          'Start with **App Server + SQL**; add **CDN + Object Storage** for photos, **Cache** for hot feeds, and **N+1 backups** only as peak load or crashes justify them',
          'Explicitly **defer** Day-1 overkill (such as sharding or multi-region active-active) until measured bottlenecks require it',
        ],
      },
      {
        lead: 'Defend four production questions beyond the grid',
        details: [
          '**Stale reads**: bound cache TTL or route recent edits to Primary; **duplicate uploads**: enforce client idempotency keys and resumable chunk IDs',
          '**One alert**: page on sustained user error-rate or p99 latency SLO burn — not noisy single-box CPU spikes',
        ],
      },
      {
        lead: 'Compare clouds & PACELC honestly',
        details: [
          'Switching **AWS, GCP, Azure, and Vercel + Supabase** maps the same core roles, yet real pricing, quotas, and PaaS limits still differ',
          'Under **PACELC**: during partitions pick **Consistency vs. Availability**; normally pick **Latency vs. Consistency**',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Back-of-the-Envelope Sizing',
        plainMeaning: 'Turning DAU x actions/day into average and peak req/s, read/write splits, and separate media vs. metadata costs.',
      },
      {
        term: 'PACELC Trade-Offs',
        plainMeaning: 'Partition -> Consistency vs. Availability; Else (healthy network) -> Latency vs. Consistency.',
      },
      {
        term: 'Idempotent Uploads',
        plainMeaning: 'Client-generated upload keys so mobile retries resume or replay instead of creating duplicate photos.',
      },
      {
        term: 'Actionable SLO Alert',
        plainMeaning: 'Paging engineers when user-facing request success or p99 latency burns error budget, not on every brief resource blip.',
      },
    ],
    whatsNextTeaser:
      'Redo this photo-feed exercise tomorrow with different assumptions (like 50 req/user/day or 2× peak) from an empty grid — defending trade-offs beats memorizing any diagram.',
  },
};

export function getLessonGuide(missionId: string): LessonGuideContent {
  return LESSON_GUIDES[missionId] ?? LESSON_GUIDES.L1;
}
