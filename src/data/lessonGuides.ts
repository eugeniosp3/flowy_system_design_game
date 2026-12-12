import type { LessonGuideContent } from '../types/game';

export const LESSON_GUIDES: Record<string, LessonGuideContent> = {
  // =========================================================================
  // L1 — YOUR FIRST WEB APP
  // =========================================================================
  L1: {
    guideHeadline: 'How Every App on the Internet Works',
    guideIntro:
      'Whenever you tap an app on your phone or open a website on your laptop, your device sends a small message called a **request** across the Internet.',
    guidePoints: [
      {
        lead: 'Request travels to your App Server',
        details: [
          'Think of a restaurant waiter sending your order to the kitchen',
          'Runs your code, checks what you asked for, and prepares the answer',
        ],
      },
      {
        lead: 'App Server talks to your Database',
        details: [
          'Think of a permanent filing cabinet for accounts, posts, and orders',
          'Kept separate so you can add more App Servers later without scrambling saved data',
        ],
      },
      {
        lead: 'Watch 3 live numbers at the top',
        details: [
          '**Traffic** — how many user requests arrive per second',
          '**Speed** — how fast your slowest responses return (lower ms = snappier)',
          '**Uptime** — % of requests answered without failing',
        ],
      },
      {
        lead: 'How to build on the grid',
        details: [
          'Pick a building at the bottom, then click an empty square to place it',
          'Switch to **Wire (W)** and click two buildings left-to-right to connect them',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'App Server',
        plainMeaning: 'Runs your app’s code, processes requests, and returns answers.',
      },
      {
        term: 'Database',
        plainMeaning: 'Permanent digital filing cabinet that keeps user data safe on disk.',
      },
      {
        term: 'Stateless',
        plainMeaning: 'Stores no permanent files locally, so any server copy can serve anyone.',
      },
      {
        term: 'Uptime',
        plainMeaning: 'Percentage of incoming requests answered without dropping or crashing.',
      },
    ],
    challengeSummary:
      '**75 req/s** (55 reads, 20 writes) are arriving with nothing wired up yet. Place an **App Server** and **SQL Database**, wire them left-to-right, and hold **98%+ Uptime** and **<= 160ms Speed** under **$60/hr**.',
    solutionHeadline: 'Why Every Tech Giant Starts With This Split',
    solutionIntro:
      'Keeping **stateless code** separate from **permanent storage** is the exact starting blueprint behind YouTube, Meta, Stripe, and Netflix.',
    solutionPoints: [
      {
        lead: 'How traffic flows end-to-end',
        details: [
          'Requests leave the **Internet** (optionally through **DNS**, the web’s phonebook)',
          'Your **App Server** runs logic, reads or saves in **SQL**, and returns the reply',
        ],
      },
      {
        lead: 'Why this split scales later',
        details: [
          'App Servers stay **stateless**, so adding copies later takes seconds',
          'Your Database gets dedicated disk speed and strict crash safety',
        ],
      },
      {
        lead: 'The honest trade-off right now',
        details: [
          'Costs just **~$32/hr** and feels snappy at 75 req/s — ideal for Day 1',
          'If traffic spikes or either box crashes, your whole app slows or goes offline',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Stateless Server',
        plainMeaning: 'Keeps zero permanent data on itself, making it easy to copy or replace.',
      },
      {
        term: 'Separation of Concerns',
        plainMeaning: 'Giving code and storage separate machines so each can scale on its own.',
      },
      {
        term: 'Request Latency',
        plainMeaning: 'Round-trip time in milliseconds from user tap to finished response.',
      },
      {
        term: 'Single Point of Failure (SPOF)',
        plainMeaning: 'A lone machine with no backup — if it dies, the app stops.',
      },
    ],
    whatsNextTeaser:
      'One App Server handles 75 req/s easily — in Lesson 2, traffic jumps to 220 req/s and overwhelms it, so you will split the crowd with a Load Balancer.',
  },

  // =========================================================================
  // L2 — HANDLING MORE USERS
  // =========================================================================
  L2: {
    guideHeadline: 'Splitting Heavy Crowds Across Multiple Servers',
    guideIntro:
      'Your app is taking off — **220 req/s** are pouring in, and your single App Server tops out at **140 req/s**.',
    guidePoints: [
      {
        lead: 'Why one bigger server hits a wall',
        details: [
          'Think of one super-fast chef who still drops orders once the room packs out',
          'Buying a giant box (**vertical scaling**) hits hardware limits and stays a single crash risk',
        ],
      },
      {
        lead: 'Add servers side by side instead',
        details: [
          'Running 2–3 regular App Servers together (**horizontal scaling**) shares the crowd',
          'Each server works comfortably around half load instead of redlining',
        ],
      },
      {
        lead: 'Put a Load Balancer at the front door',
        details: [
          'Think of a restaurant host seating guests evenly across open waiters',
          'Checks server heartbeats (**health checks**) and skips any machine that freezes',
        ],
      },
      {
        lead: 'Stateless servers make splitting effortless',
        details: [
          'No permanent user files live on any single App Server',
          'Click 1 can hit **Server A** and Click 2 can hit **Server B** seamlessly',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Load Balancer',
        plainMeaning: 'Traffic director that spreads incoming requests evenly across multiple servers.',
      },
      {
        term: 'Horizontal Scaling',
        plainMeaning: 'Adding more machines side by side instead of buying one giant server.',
      },
      {
        term: 'Server Pool',
        plainMeaning: 'Group of identical App Servers working together behind one Load Balancer.',
      },
      {
        term: 'Health Check',
        plainMeaning: 'Quick heartbeat ping that pulls broken servers out of rotation automatically.',
      },
    ],
    challengeSummary:
      '**220 req/s** are overwhelming your lone App Server (**140 req/s** max), while your upgraded Database is fine. Delete the direct DNS → App wire, put a **Load Balancer** in front of **2–3 App Servers**, and hold **98%+ Uptime** and **<= 165ms Speed** under **$135/hr**.',
    solutionHeadline: 'How a Load Balancer Turns One Server Into a Fleet',
    solutionIntro:
      'Routing through a **Load Balancer** splits **220 req/s** into a calm **~73 req/s** per App Server.',
    solutionPoints: [
      {
        lead: 'How traffic flows through the pool',
        details: [
          '**DNS** sends all 220 req/s into your single **Load Balancer**',
          'The balancer spreads work across **3 App Servers**, all writing to your fast **SQL DB**',
        ],
      },
      {
        lead: 'Why Big Tech scales compute this way',
        details: [
          'Need double capacity next month? Just plug more App Servers into the pool',
          'If one server crashes, health checks steer users to healthy twins instantly',
        ],
      },
      {
        lead: 'Only scale the red bottleneck',
        details: [
          'Your fast-disk Database stayed untouched because it was already green',
          'Next trade-off: adding more App Servers will eventually flood a normal Database',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Scale-Out vs. Scale-Up',
        plainMeaning: 'Adding more modest servers (scale-out) beats upgrading one giant box (scale-up).',
      },
      {
        term: 'L4 vs. L7 Load Balancing',
        plainMeaning: 'L4 routes raw network addresses ultra-fast; L7 reads web URLs for smart routing.',
      },
      {
        term: 'Health Checks',
        plainMeaning: 'Automated pings that stop sending traffic to crashed or sluggish servers.',
      },
      {
        term: 'Shared-Nothing Architecture',
        plainMeaning: 'Keeping servers independent by storing login sessions outside local server memory.',
      },
    ],
    whatsNextTeaser:
      'Your App Servers scale out cleanly now — in Lesson 3, 360 req/s of mostly repeat reads arrive and melt your Primary Database!',
  },

  // =========================================================================
  // L3 — FASTER READS WITH A CACHE
  // =========================================================================
  L3: {
    guideHeadline: 'Answering Repeat Questions in Milliseconds With a Cache',
    guideIntro:
      'Most apps are wildly **read-heavy** — right now **320 reads/s** and **40 writes/s** are crushing a **130 req/s** SQL Database.',
    guidePoints: [
      {
        lead: 'Why databases slow down under repeat reads',
        details: [
          'Think of walking down to a basement archive for the exact same popular book',
          'Databases save safely on **disk**, which is rock-solid but far slower than memory',
        ],
      },
      {
        lead: 'Put popular answers in an In-Memory Cache',
        details: [
          'Think of a librarian keeping the top 50 books right on the front desk',
          'Lives in ultra-fast **RAM** — answers repeat lookups in **~4ms** (~8x faster than disk)',
        ],
      },
      {
        lead: 'How Cache-Aside works step-by-step',
        details: [
          '**Cache Hit** — App Server finds the item in RAM and returns instantly',
          '**Cache Miss** — reads SQL, caches a copy in RAM, and sends writes straight to SQL',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'In-Memory Cache',
        plainMeaning: 'Ultra-fast RAM shelf serving popular data in milliseconds without hitting disk.',
      },
      {
        term: 'Cache Hit vs. Miss',
        plainMeaning: 'Hit returns straight from RAM; Miss falls back to the Database.',
      },
      {
        term: 'RAM vs. Disk',
        plainMeaning: 'RAM is blazing-fast working memory; Disk is slower permanent storage.',
      },
      {
        term: 'TTL (Time to Live)',
        plainMeaning: 'Auto-expiration timer on cached items so old data refreshes automatically.',
      },
    ],
    challengeSummary:
      '**320 reads/s** and **40 writes/s** are flooding your **130 req/s** Database. Place an **In-Memory Cache** between your App Servers and Database, wire **App → Cache → DB** (keeping writes wired to DB), and hit **55%+ Cache hits**, **98%+ Uptime**, and **<= 125ms Speed** under **$120/hr**.',
    solutionHeadline: 'Shielding Your Database From Repetitive Work',
    solutionIntro:
      'One **In-Memory Cache** intercepts most repeat reads in **4ms** from RAM, pulling your Database right back into the green.',
    solutionPoints: [
      {
        lead: 'How traffic splits now',
        details: [
          'Repeat reads return directly from **RAM** without touching disk storage',
          'Only **40 writes/s** and rare **cache misses** ever reach your Primary SQL DB',
        ],
      },
      {
        lead: 'Why every read-heavy giant caches first',
        details: [
          'At an **8-to-1 read/write ratio**, one cheap Cache beats buying bigger databases',
          'Slashes response speed and multiplies database headroom at the same time',
        ],
      },
      {
        lead: 'The honest trade-off: freshness',
        details: [
          'When a user edits their profile in SQL, the old copy in RAM turns **stale**',
          'You must delete it on write (**invalidation**) or let its **TTL** expire',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Cache-Aside & TTL',
        plainMeaning: 'Check RAM first, load from SQL on a miss, and expire copies with a timer.',
      },
      {
        term: 'Cache Hit Rate',
        plainMeaning: 'Percentage of reads answered from RAM — higher means faster and calmer SQL.',
      },
      {
        term: 'Cache Invalidation',
        plainMeaning: 'Clearing or updating a cached item right after SQL changes to avoid stale data.',
      },
      {
        term: 'Cache Stampede',
        plainMeaning: 'Thousands of requests rushing SQL at once the instant a hot cached item expires.',
      },
    ],
    whatsNextTeaser:
      'Database reads are flying — in Lesson 4, 260 req/s of photos and static files slam your App Servers, so you will move them next door with a global CDN!',
  },

  // =========================================================================
  // L4 — FAST IMAGES WORLDWIDE
  // =========================================================================
  L4: {
    guideHeadline: 'Moving Photos and Files Next Door With a Global CDN',
    guideIntro:
      'Half of modern traffic is **static files** — photos, logos, and scripts that look identical for every user on Earth.',
    guidePoints: [
      {
        lead: 'Stop wasting App Servers on static files',
        details: [
          'Think of asking a gourmet chef to stop cooking and hand out paper napkins',
          '**260 static req/s** + **210 dynamic req/s** are drowning 2 App Servers (**280 req/s** max)',
        ],
      },
      {
        lead: 'Store originals in cheap Object Storage',
        details: [
          'Think of a bottomless, dirt-cheap central warehouse built just for raw files',
          'Holds huge images and videos safely without cluttering your SQL database',
        ],
      },
      {
        lead: 'Park copies near users with an Edge CDN',
        details: [
          'Think of hundreds of neighborhood corner shops stocking popular items worldwide',
          'A user in Tokyo grabs photos in **~12ms** locally instead of crossing an ocean',
        ],
      },
      {
        lead: 'Split static traffic right at DNS',
        details: [
          'Static files branch directly to **Edge CDN → Object Storage** on the top lane',
          'Personalized app requests stay on your **Load Balancer → App Servers** lane',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Edge CDN',
        plainMeaning: 'Worldwide network of local servers caching files physically close to users.',
      },
      {
        term: 'Static vs. Dynamic',
        plainMeaning: 'Static files match everyone (photos); dynamic data is personal (your inbox).',
      },
      {
        term: 'Object Storage',
        plainMeaning: 'Ultra-cheap, durable cloud storage built for large files like images and videos.',
      },
      {
        term: 'Origin Server',
        plainMeaning: 'Your home base where original files live when the CDN has not cached them yet.',
      },
    ],
    challengeSummary:
      '**260 static req/s** and **210 dynamic req/s** (470 total) are drowning your 2 App Servers. Place an **Edge CDN** and **Object Storage**, wire **DNS → CDN → Object Storage**, and hit **65%+ CDN offload**, **98%+ Uptime**, and **<= 125ms Speed** under **$115/hr**.',
    solutionHeadline: 'Taking Static Traffic Off Your Servers Forever',
    solutionIntro:
      'Diverting **260 static req/s** to an **Edge CDN** frees your 2 existing App Servers without buying a single extra compute box.',
    solutionPoints: [
      {
        lead: 'How traffic splits at the front door',
        details: [
          '**DNS** sends photos and scripts straight into **Edge CDN** (backed by **Object Storage**)',
          'Your **2 App Servers** now handle just **210 dynamic req/s** with room to spare',
        ],
      },
      {
        lead: 'Why CDNs slash latency and cost together',
        details: [
          'Nearby edge servers answer files in **~12ms** instead of queuing on your origin',
          'Object Storage holds massive media cheaply — the exact backbone of YouTube and Netflix',
        ],
      },
      {
        lead: 'The honest trade-off: updating cached files',
        details: [
          'Replacing a file at the same URL can leave stale copies sitting at the edge',
          'Pro fix: put version hashes in filenames (**photo-a8f3.jpg**) so files cache safely forever',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'CDN Origin Offload',
        plainMeaning: 'Percentage of static requests served at the edge without touching your main servers.',
      },
      {
        term: 'Edge Point of Presence (PoP)',
        plainMeaning: 'Local CDN server hub placed inside major cities to cut physical travel time.',
      },
      {
        term: 'Object (Blob) Storage',
        plainMeaning: 'Raw file storage (like S3 or GCS) with huge scale, tiny cost, and high durability.',
      },
      {
        term: 'Immutable Caching',
        plainMeaning: 'Using a new versioned filename per update so CDNs cache safely for a full year.',
      },
    ],
    whatsNextTeaser:
      'Static files are offloaded to the edge — in Lesson 5, dynamic reads surge to 420 req/s, and leftover cache misses overwhelm your lone Primary Database!',
  },

  // =========================================================================
  // L5 — COPIES FOR HEAVY READING
  // =========================================================================
  L5: {
    guideHeadline: 'Cloning Your Database for Readers With Read Replicas',
    guideIntro:
      'Even with a fast Cache catching ~75% of **420 reads/s**, leftover **cache misses** plus **65 writes/s** still overload your **130 req/s** Primary Database.',
    guidePoints: [
      {
        lead: 'Why caching alone eventually runs out',
        details: [
          '25% of 420 reads (~105 misses/s) + 65 writes/s = **~170 req/s** hitting SQL',
          'Your Primary SQL Database caps out at **130 req/s**, so requests start dropping',
        ],
      },
      {
        lead: 'Add Read Replicas for lookup traffic',
        details: [
          'Think of one head chef updating the master recipe book while assistants share photocopies',
          '**Read Replicas** are live read-only clones built to answer queries fast (**260 req/s** each)',
        ],
      },
      {
        lead: 'How Leader-Follower sync works',
        details: [
          'All **writes** still go to your single **Primary (Leader)** so records stay organized',
          'Primary streams every change to **Replicas (Followers)**, which soak up all cache misses',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Primary (Leader) DB',
        plainMeaning: 'The single authoritative database accepting writes and streaming updates out.',
      },
      {
        term: 'Read Replica (Follower)',
        plainMeaning: 'Read-only live copy of your Primary dedicated to answering lookup queries.',
      },
      {
        term: 'Replication',
        plainMeaning: 'Background copying of every Primary change onto its Read Replicas.',
      },
      {
        term: 'Replication Lag',
        plainMeaning: 'Tiny millisecond gap before a fresh Primary write shows up on a Replica.',
      },
    ],
    challengeSummary:
      '**420 reads/s** and **65 writes/s** push cache misses past your Primary DB’s **130 req/s** limit. Wire at least **2 Read Replicas** from your Cache and Primary DB to hold **98%+ Uptime** and **<= 135ms Speed** under **$170/hr**.',
    solutionHeadline: 'Separating Writers From Readers — And Watching for Lag',
    solutionIntro:
      'Offloading cache misses onto **2 Read Replicas** leaves your Primary Database cruising at half capacity on writes alone.',
    solutionPoints: [
      {
        lead: 'How reads and writes split now',
        details: [
          '**65 writes/s** go solely to your **Primary SQL DB** (50% load — cool green)',
          'All read misses fan out to **2 Read Replicas** answering in crisp **18ms**',
        ],
      },
      {
        lead: 'Why this scales reads and adds safety',
        details: [
          'Need more read capacity? Spin up another Read Replica without changing writes',
          'Bonus: if the Primary dies, a Replica already holds a recent backup to take over',
        ],
      },
      {
        lead: 'The famous catch: Replication Lag',
        details: [
          'Updates copy asynchronously, so a Replica can lag milliseconds behind the Primary',
          'A user who edits their bio and refreshes instantly might briefly see the old text',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Leader-Follower Replication',
        plainMeaning: 'One Leader takes writes while Followers copy changes and serve heavy reads.',
      },
      {
        term: 'Replication Lag',
        plainMeaning: 'Brief delay where a Follower replica sits slightly behind the Leader’s latest write.',
      },
      {
        term: 'Read-Your-Writes Consistency',
        plainMeaning: 'Routing a user’s own reads to the Leader right after an edit so changes appear instantly.',
      },
      {
        term: 'Write-Ahead Log (WAL)',
        plainMeaning: 'Sequential change diary the Leader streams to Followers to keep copies in sync.',
      },
    ],
    whatsNextTeaser:
      'Reads scale effortlessly now — in Lesson 6, creators upload giant multi-GB videos that jam normal App Servers, so you will build a Chunking and Queue pipeline!',
  },

  // =========================================================================
  // L6 — BIG VIDEO UPLOADS
  // =========================================================================
  L6: {
    guideHeadline: 'Handling Giant Uploads Without Clogging Your App',
    guideIntro:
      'Creators are uploading multi-gigabyte videos as heavy **Freight Trucks** — and they instantly jam normal App Servers.',
    guidePoints: [
      {
        lead: 'Why giant uploads block regular users',
        details: [
          'Think of dragging giant surfboards through the quick airport ticket line',
          'Normal browsing gets stuck waiting behind slow multi-GB video uploads',
        ],
      },
      {
        lead: 'Slice giant files with an Upload Chunker',
        details: [
          'Think of an airport oversized-bag drop splitting cargo onto a conveyor belt',
          'Breaks each huge file into small **resumable chunks** so Wi-Fi drops only retry one piece',
        ],
      },
      {
        lead: 'Buffer bursts with a Message Queue',
        details: [
          'Acts as a durable shock absorber when dozens of creators upload at once',
          'Your app replies **"Got it!"** fast while slow work waits safely in line',
        ],
      },
      {
        lead: 'Convert videos in the background',
        details: [
          '**Media Transcoders** pull chunks steadily and convert them for phones and TVs',
          'Finished videos land in **Object Storage** and stream fast from your **Edge CDN**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Upload Chunker',
        plainMeaning: 'Intake service that slices one giant file into small, resumable pieces.',
      },
      {
        term: 'Message Queue',
        plainMeaning: 'Durable waiting line holding jobs safely until background workers are ready.',
      },
      {
        term: 'Media Transcoder',
        plainMeaning: 'Worker that converts raw video chunks into smooth playback formats.',
      },
      {
        term: 'Async Processing',
        plainMeaning: 'Confirming receipt immediately and finishing slow heavy work in the background.',
      },
    ],
    challengeSummary:
      '**45 heavy video uploads/s** (Freight Trucks) are jamming your App Servers alongside 140 reads and 90 static req/s. Build a side lane — **LB → Upload Chunker → Queue → Media Transcoder → Object Storage** — to chunk **80%+ trucks** and hold **97.5%+ Uptime** and **<= 190ms Speed** under **$175/hr**.',
    solutionHeadline: 'Decoupling Fast User Requests From Slow Heavy Work',
    solutionIntro:
      'Moving **Freight Trucks** onto a **Chunker → Queue → Transcoder** lane unblocks normal users instantly.',
    solutionPoints: [
      {
        lead: 'Two specialized lanes in action',
        details: [
          'Upper lane keeps **140 reads/s** snappy on App Servers + Cache + SQL',
          'Lower lane splits **45 trucks/s** into chunks, queues them, transcodes, and saves to Object Storage',
        ],
      },
      {
        lead: 'Why the Queue is the quiet hero',
        details: [
          'Sudden upload rushes park safely in the **Queue** instead of crashing slower workers',
          'Same pattern powers YouTube encoding, confirmation emails, invoices, and AI jobs',
        ],
      },
      {
        lead: 'The honest trade-off: eventual completion',
        details: [
          'Videos aren’t playable the instant Upload hits 100% — users see **"Processing…"**',
          'Workers must handle retries safely (**idempotency**) if a job crashes mid-encode',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Async Queue & Load Leveling',
        plainMeaning: 'Buffering sudden work bursts in a queue so slower workers drain at a steady pace.',
      },
      {
        term: 'Multipart Chunking',
        plainMeaning: 'Slicing huge files into parallel pieces that resume cleanly after network drops.',
      },
      {
        term: 'Producer / Consumer Decoupling',
        plainMeaning: 'Separating job creators from background workers so neither slows or breaks the other.',
      },
      {
        term: 'Idempotency',
        plainMeaning: 'Designing workers so safely retrying the same job twice never corrupts the output.',
      },
    ],
    whatsNextTeaser:
      'Heavy media runs smoothly now — in Lesson 7, a hostile botnet blasts 160 fake attack requests per second at your front door, so you will build a Perimeter Shield!',
  },

  // =========================================================================
  // L7 — BLOCKING BOT ATTACKS
  // =========================================================================
  L7: {
    guideHeadline: 'Stopping Floods and Bad Actors at the Front Door',
    guideIntro:
      'A hostile botnet is firing **160 attack req/s** straight at your exposed Load Balancer, starving **380 real users/s**.',
    guidePoints: [
      {
        lead: 'Why attacks wreck unprotected backends',
        details: [
          'Think of letting ticket scalpers flood a concert floor before checking tickets',
          'Fake requests burn up your **App Servers** and lock out paying customers',
        ],
      },
      {
        lead: 'Station an API Gateway & WAF at the door',
        details: [
          'Think of a sharp venue bouncer inspecting everyone at the front entrance',
          'Spots malicious patterns and turns bots away before they reach your Load Balancer',
        ],
      },
      {
        lead: 'Enforce fair Rate Limiting per user',
        details: [
          'Sets a sensible speed limit per IP or account (like 60 clicks per minute)',
          'Real people never notice, while flooding bots get rejected cheaply on sight',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'API Gateway',
        plainMeaning: 'Guarded front entrance handling auth, speed limits, and clean backend routing.',
      },
      {
        term: 'Firewall (WAF)',
        plainMeaning: 'Edge security filter that spots and blocks bots and common web exploits.',
      },
      {
        term: 'Rate Limiting',
        plainMeaning: 'Capping requests per user/second so nobody can hog or flood your servers.',
      },
      {
        term: 'DDoS Attack',
        plainMeaning: 'Coordinated flood of junk traffic from hijacked devices meant to knock apps offline.',
      },
    ],
    challengeSummary:
      '**160 attack req/s** are pouring straight into your exposed Load Balancer and choking your 3 App Servers. Delete the direct DNS → LB wire, insert an **API Gateway & WAF** ahead of the Load Balancer, and block **85%+ attacks** while holding **98%+ Uptime** and **<= 145ms Speed** under **$155/hr**.',
    solutionHeadline: 'Dropping Bad Traffic Cheaply Before It Reaches Compute',
    solutionIntro:
      'Putting an **$8/hr API Gateway & WAF** ahead of your Load Balancer turns a full-blown DDoS meltdown into a non-event.',
    solutionPoints: [
      {
        lead: 'How traffic is filtered at the edge',
        details: [
          '**DNS** sends dynamic traffic straight into your **WAF Gateway** first',
          'Crimson attacks drop at the door while **280 real req/s** reach your App Servers',
        ],
      },
      {
        lead: 'Golden rule: reject junk as early as possible',
        details: [
          'Blocking a bot at the door costs microseconds and pennies',
          'Letting it hit App Servers and SQL burns expensive CPU, RAM, and DB connections',
        ],
      },
      {
        lead: 'The honest trade-off: tuning limits',
        details: [
          'Set rate limits too tight and excited fans on a ticket drop get blocked too',
          'Smart gateways return **HTTP 429** fast so legitimate users stay snappy',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Token Bucket Rate Limiter',
        plainMeaning: 'Refilling token allowance per user — permits brief bursts while blocking floods.',
      },
      {
        term: 'Web Application Firewall (WAF)',
        plainMeaning: 'Edge rules inspecting web requests to drop exploits, scrapers, and attack waves.',
      },
      {
        term: 'DDoS Mitigation',
        plainMeaning: 'Absorbing and dropping massive traffic floods at the perimeter before compute.',
      },
      {
        term: 'Load Shedding (HTTP 429)',
        plainMeaning: 'Intentionally rejecting excess requests fast so the rest of the app stays healthy.',
      },
    ],
    whatsNextTeaser:
      'Your perimeter is locked down — in Lesson 8, real user writes explode to 260/s, and neither caches nor read replicas can save a single Primary Database!',
  },

  // =========================================================================
  // L8 — SPLITTING A GIANT DATABASE
  // =========================================================================
  L8: {
    guideHeadline: 'Splitting One Giant Database Into Parallel Shards',
    guideIntro:
      '**260 writes/s** are pouring in — and Caches and Read Replicas cannot rescue a single **130 req/s** Primary Database from a write storm.',
    guidePoints: [
      {
        lead: 'Why caches and replicas fail here',
        details: [
          'Caches and Read Replicas only accelerate **reads** — your Replica is practically idle',
          'Every one of those **260 writes/s** still squeezes through one lone Primary disk',
        ],
      },
      {
        lead: 'Split one database into parallel Shards',
        details: [
          'Think of splitting one A–Z phonebook into A–G, H–N, and O–Z with separate librarians',
          'Now multiple database machines (**shards**) save new writes at the exact same time',
        ],
      },
      {
        lead: 'Route records with a Partition Key',
        details: [
          'Pick a smart key (like **user_id**) to decide which shard owns each record',
          '**Consistent Hashing** spreads keys evenly so adding a shard moves minimal data',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Database Sharding',
        plainMeaning: 'Splitting one database across multiple independent servers so writes run in parallel.',
      },
      {
        term: 'Partition Key',
        plainMeaning: 'Chosen ID (like user_id) that decides which shard stores a record.',
      },
      {
        term: 'Consistent Hashing',
        plainMeaning: 'Hash-ring mapping so adding a new shard avoids shuffling most existing data.',
      },
      {
        term: 'Write Bottleneck',
        plainMeaning: 'When incoming saves exceed one Primary disk’s limit, requiring sharding.',
      },
    ],
    challengeSummary:
      '**260 writes/s** are crushing your single Primary SQL DB (**130 req/s** max). Remove the Primary SQL DB and Read Replica, replace them with **1–2 Sharded NoSQL DBs** wired behind your App Servers and Cache, and hold **98%+ Uptime**, **45%+ Cache hits**, and **<= 140ms Speed** under **$195/hr**.',
    solutionHeadline: 'Scaling Writes — And Why Engineers Shard Last',
    solutionIntro:
      'Replacing one Primary SQL disk with **Sharded NoSQL DB** rings unlocks **650 req/s** per cluster at crisp **14ms** speed.',
    solutionPoints: [
      {
        lead: 'How reads and heavy writes flow now',
        details: [
          'Your **Cache** keeps absorbing repeat reads so hot lookups stay in RAM',
          'All **260 writes/s** fan out across independent shards instead of lining up on one disk',
        ],
      },
      {
        lead: 'Why giant write-heavy apps use LSM-Trees',
        details: [
          'Engines like **Cassandra** and **DynamoDB** append writes sequentially straight down disk',
          'Way faster for nonstop feeds and chat than editing scattered SQL pages in place',
        ],
      },
      {
        lead: 'The honest trade-off: shard last, not first',
        details: [
          'Joining data across two different shards (**cross-shard joins**) is slow and messy',
          'Pick a bad Partition Key and one unlucky shard turns into a **Hot Partition**',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Horizontal Partitioning (Sharding)',
        plainMeaning: 'Dividing rows across separate database nodes so writes and storage scale linearly.',
      },
      {
        term: 'Consistent Hashing',
        plainMeaning: 'Placing keys and shards on a ring so resizing only relocates a tiny slice.',
      },
      {
        term: 'Hot Partition (Hot Key)',
        plainMeaning: 'One viral key hammering a single shard while other shards sit mostly empty.',
      },
      {
        term: 'LSM-Tree vs. B-Tree',
        plainMeaning: 'B-Trees shine for SQL lookups/transactions; LSM-Trees crush heavy sequential writes.',
      },
    ],
    whatsNextTeaser:
      'Your app scales reads, writes, media, and attacks — in Lesson 9, servers start crashing every 9 seconds, so you will make your city unbreakable with Redundancy and Auto-Healing!',
  },

  // =========================================================================
  // L9 — SURVIVING CRASHES
  // =========================================================================
  L9: {
    guideHeadline: 'Designing Systems That Survive Live Crashes',
    guideIntro:
      'Hardware **always breaks** in the cloud — in this lesson, live Chaos knocks out a building every **9 seconds**.',
    guidePoints: [
      {
        lead: 'Every lone building is a Single Point of Failure',
        details: [
          'Starter city has only **1 DNS, 1 Gateway, 1 LB, 1 Cache, and 1 DB**',
          'If Chaos hits any lone box, all **500 req/s** slam straight into a brick wall',
        ],
      },
      {
        lead: 'Double up critical tiers (N+1 Redundancy)',
        details: [
          'Think of a twin-engine airplane built to keep flying smoothly if one engine quits',
          'Run **at least 2 copies** of every essential tier and **cross-wire** them together',
        ],
      },
      {
        lead: 'Deploy an Auto-Healer Monitor',
        details: [
          'Think of an automated pit crew that fixes broken engines mid-race',
          'Spots crashed nodes immediately and repairs them in seconds so backups aren’t solo long',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Redundancy (N+1)',
        plainMeaning: 'Running at least one live spare at every critical tier so any single crash survives.',
      },
      {
        term: 'Failover',
        plainMeaning: 'Automatically steering traffic off a crashed box onto a healthy twin.',
      },
      {
        term: 'Auto-Healer Monitor',
        plainMeaning: 'Automated watchdog that detects downed buildings and repairs them in seconds.',
      },
      {
        term: 'Chaos Testing',
        plainMeaning: 'Breaking your own servers on purpose to prove backups work before real disasters hit.',
      },
    ],
    challengeSummary:
      'Live Chaos strikes every **9 seconds** under **500 req/s** of mixed traffic. Place an **Auto-Healer Monitor**, double up every lone tier (plus a 4th App Server) and cross-wire for **0 SPOFs**, survive **1+ Chaos event**, and hold **98.5%+ Uptime** under **$255/hr**.',
    solutionHeadline: 'Why Fast Recovery Beats Indestructible Hardware',
    solutionIntro:
      'Combining **cross-wired twins** with an **Auto-Healer Monitor** turns sudden live crashes into invisible blips.',
    solutionPoints: [
      {
        lead: 'What happens the second Chaos hits',
        details: [
          'A Gateway or Load Balancer drops — traffic glides instantly onto its **cross-wired twin**',
          'Seconds later, your **Monitor** finishes repairs and restores full redundancy',
        ],
      },
      {
        lead: 'Why cloud giants assume machines WILL fail',
        details: [
          'Spending fortunes on "unbreakable" servers still fails when a single cable snaps',
          'Cheap redundant copies + fast automated recovery is how Big Tech hits **99.99% Uptime**',
        ],
      },
      {
        lead: 'The honest trade-off: paying for headroom',
        details: [
          'Keeping twin tiers and spare capacity costs more per hour than bare minimums',
          'Foundations complete — you now hold the exact 9-piece toolkit behind every global app!',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Zero-SPOF & Failover',
        plainMeaning: 'Removing every lone dependency so no single failure breaks user traffic.',
      },
      {
        term: 'Active-Active Architecture',
        plainMeaning: 'Running twin tiers that both serve live traffic instead of untested cold backups.',
      },
      {
        term: 'MTTR (Mean Time to Recovery)',
        plainMeaning: 'Average time to heal a crash — shrinking MTTR from hours to seconds saves uptime.',
      },
      {
        term: 'Chaos Engineering',
        plainMeaning: 'Netflix’s discipline of injecting controlled crashes continuously to verify resilience.',
      },
    ],
    whatsNextTeaser:
      'Foundations complete! Time for Boss 1 — Build YouTube from a blank grid using your full video, caching, and sharding toolkit.',
  },

  // =========================================================================
  // B1 — BUILD YOUTUBE
  // =========================================================================
  'boss-youtube': {
    guideHeadline: 'Boss 1: Designing YouTube (Two Highways for Global Video)',
    guideIntro:
      'YouTube serves **~200 views for every 1 upload**, so squeezing massive 4K videos and tiny titles onto one lane collapses instantly.',
    guidePoints: [
      {
        lead: 'Split into Media Plane vs. Metadata Plane',
        details: [
          'Think of separating freight rail tracks from high-speed passenger trains',
          'Huge video bytes never touch your **App Servers**; tiny text stays lightning fast',
        ],
      },
      {
        lead: 'Stream 420 req/s straight from Edge CDN',
        details: [
          'Wire **Internet → Edge CDN → Object Storage** so popular clips play from nearby cities',
          'Top **5% of trending videos** generate **80%+ of global views**',
        ],
      },
      {
        lead: 'Encode 80 4K uploads/s in parallel',
        details: [
          'Wire **Gateway → Chunker → Queue → 2 Transcoders → Object Storage** (plus Chunker → Storage)',
          'Parallel workers turn one 2-hour video into 360p/1080p/4K clips in minutes',
        ],
      },
      {
        lead: 'Power titles and comments with Cache + Shards',
        details: [
          'WAF **Gateway** blocks **60 attacks/s** and sends **320 metadata req/s** to **LB → App Servers**',
          'Pair **Cache** + **Sharded DB** (like YouTube’s Vitess) + an **Auto-Healer Monitor**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Media vs. Metadata Plane',
        plainMeaning: 'Separating giant video files from tiny text records like titles, views, and comments.',
      },
      {
        term: 'Video Transcoding',
        plainMeaning: 'Converting one raw upload into multiple resolutions so every phone and TV plays smoothly.',
      },
      {
        term: 'Adaptive Streaming',
        plainMeaning: 'Delivering 2–4 second video segments that shift quality smoothly as Wi-Fi changes.',
      },
      {
        term: 'Parallel Encoding',
        plainMeaning: 'Processing sliced video chunks across many workers at once for fast publishing.',
      },
    ],
    challengeSummary:
      'Build YouTube from scratch for **880 req/s** (**420 static video**, **260 reads**, **60 writes**, **80 4K uploads**, **60 attacks**). Hold **96%+ Uptime**, **<= 220ms Speed**, **65%+ CDN offload**, and **85%+ chunked uploads** with a cached **Sharded DB** under **$260/hr**.',
    solutionHeadline: 'How YouTube Scales to Billions of Daily Views',
    solutionIntro:
      'Isolating **video delivery**, **parallel encoding**, and **cached metadata** lets billions stream while creators upload nonstop.',
    solutionPoints: [
      {
        lead: 'How every packet finds its highway',
        details: [
          'Viewers stream **420 req/s** off **Edge CDN**, never touching your compute fleet',
          'Uploads chunk into **Queue → 2 Transcoders**, while titles hit **Cache → Sharded DB**',
        ],
      },
      {
        lead: 'Why CDN caching dominates global video',
        details: [
          'Real viewing follows a steep **Zipf curve** — a tiny viral slice drives almost all traffic',
          'Parking hot videos inside local ISPs (**Google Global Cache**) cuts bandwidth costs massively',
        ],
      },
      {
        lead: 'The honest trade-off: viral view counts',
        details: [
          'Updating one SQL row 50 million times during a music drop locks the database',
          'Real YouTube batches view counts in streams for a few seconds before flushing to shards',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Media vs. Metadata Plane',
        plainMeaning: 'Independent architectures for binary video bytes versus lightweight database text.',
      },
      {
        term: 'DAG Transcoding Pipeline',
        plainMeaning: 'Parallel workflow encoding video chunks into multiple resolutions, audio, and thumbnails.',
      },
      {
        term: 'Adaptive Bitrate (HLS/DASH)',
        plainMeaning: 'Short multi-quality video segments that prevent buffering on flaky mobile networks.',
      },
      {
        term: 'Zipf Popularity Skew',
        plainMeaning: 'Top ~5% of viral videos drive >80% of bytes, making Edge CDNs extraordinarily effective.',
      },
    ],
    whatsNextTeaser:
      'You just built YouTube! Next up in Boss 2 — Build Meta News Feed, where one celebrity posting to 100 million followers breaks normal fan-out.',
  },

  // =========================================================================
  // B2 — BUILD META NEWS FEED
  // =========================================================================
  'boss-meta': {
    guideHeadline: 'Boss 2: Designing Meta News Feed (Taming Viral Celebrities)',
    guideIntro:
      'Pre-building feeds makes scrolling instant — until a **100M-follower celebrity** posts a selfie and melts your servers.',
    guidePoints: [
      {
        lead: 'Push Fan-Out works great for normal users',
        details: [
          'Think of dropping a postcard into 300 friends’ mailboxes the second you post',
          '**Queue → Fan-Out Workers** pre-fill follower **Timeline Caches** so feeds load instantly',
        ],
      },
      {
        lead: 'Why Push breaks on mega-celebrities',
        details: [
          'Copying one celebrity selfie into **100M caches** causes massive **write amplification**',
          'Millions clicking that post at once also create a scorching **Hot Key** on one shard',
        ],
      },
      {
        lead: 'Solve both with Hybrid Fan-Out',
        details: [
          'Normal users keep fast **Push**; celebrities skip push and merge on read (**Pull-on-Read**)',
          'Park viral celebrity posts in a dedicated **Hot-Key Cache Shield** so reads stay in RAM',
        ],
      },
      {
        lead: 'Wire BOTH locked traffic sources safely',
        details: [
          'Feed **Global Users** + **Celebrity Spikes** through **twin WAF Gateways** (blocks **80 attacks/s**)',
          'Offload **260 media req/s** to **CDN**, plus **2 Caches + Fan-Out + Sharded DB + Monitor**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Push vs. Pull Fan-Out',
        plainMeaning: 'Push copies posts to followers upfront; Pull merges posts only when a follower opens the app.',
      },
      {
        term: 'Hybrid Fan-Out',
        plainMeaning: 'Fast Push for everyday accounts paired with Pull-on-Read for mega-celebrities.',
      },
      {
        term: 'Hot Key',
        plainMeaning: 'One viral post drawing so much traffic it threatens to melt a single server or shard.',
      },
      {
        term: 'Timeline Cache',
        plainMeaning: 'Pre-built list of recent post IDs kept ready in RAM for instant feed loading.',
      },
    ],
    challengeSummary:
      'Design Meta’s News Feed for **1,000 req/s** (340 reads, 140 writes, **260 static media**, **180 Viral Celebrity Spikes**, **80 attacks**). Wire both sources behind **WAF Gateways** with **CDN + Dual Caches (55%+ hits) + Queue + Fan-Out + Sharded DB + Monitor**, holding **96%+ Uptime** and **<= 180ms Speed** under **$280/hr**.',
    solutionHeadline: 'How Hybrid Fan-Out Beats the Celebrity Problem',
    solutionIntro:
      'Blending **pre-built Push feeds** with a **Hot-Key Celebrity Cache Shield** keeps timelines snappy under viral spikes.',
    solutionPoints: [
      {
        lead: 'How normal and viral traffic flow',
        details: [
          'Photos offload to **Edge CDN** while twin **WAF Gateways** drop **80 attacks/s**',
          'Normal posts fan out via **Queue → Workers → Sharded DB**; viral spikes hit **RAM Caches**',
        ],
      },
      {
        lead: 'How Meta’s TAO cache handles 50k simultaneous misses',
        details: [
          '50,000 simultaneous misses on one viral post collapse into **1 SQL query**',
          'Copying hot keys across multiple RAM servers (**salting**) stops any single box overloading',
        ],
      },
      {
        lead: 'The honest trade-off: dynamic thresholds',
        details: [
          'Creators can go viral overnight and jump from 2,000 to 2,000,000 followers',
          'Real systems auto-flip accounts from Push to Pull once they cross ~50k followers',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Hybrid Fan-Out',
        plainMeaning: 'Fan-out-on-write below ~50k followers, fan-out-on-read for high-follower accounts.',
      },
      {
        term: 'Write Amplification',
        plainMeaning: 'One single user post multiplying into millions of internal cache or database writes.',
      },
      {
        term: 'Hot-Key Salting',
        plainMeaning: 'Replicating a viral key across multiple cache slots (post#1..#N) to spread read load.',
      },
      {
        term: 'Request Coalescing',
        plainMeaning: 'Merging thousands of identical simultaneous cache misses into one database lookup.',
      },
    ],
    whatsNextTeaser:
      'Feeds wait for you to swipe — in Boss 3 (Build WhatsApp), 2 billion phones expect live messages in milliseconds using stateful WebSockets!',
  },

  // =========================================================================
  // B3 — BUILD WHATSAPP
  // =========================================================================
  'boss-whatsapp': {
    guideHeadline: 'Boss 3: Designing WhatsApp (Instant Live Chat at Scale)',
    guideIntro:
      'Normal web requests work like mailing postcards — live chat uses **WebSockets** to hold open instant two-way lines.',
    guidePoints: [
      {
        lead: 'Hold live connections on WebSocket Gateways',
        details: [
          'Think of keeping a live two-way phone call open instead of knocking every second',
          'Run **2+ WebSocket Gateways** to push **460 live chat req/s** in milliseconds',
        ],
      },
      {
        lead: 'Track online phones and catch offline ones',
        details: [
          'WebSockets are **stateful** — a **Cache** remembers which Gateway holds each phone',
          'Phone in airplane mode? Park texts in an **Offline Message Queue** + append-fast **Sharded DB**',
        ],
      },
      {
        lead: 'Keep heavy photos out of the chat pipe',
        details: [
          'Never shove 40 MB voice notes or videos down your lightweight chat socket',
          'Upload **out-of-band** via **Chunker → Object Storage → CDN**, sending only a tiny link in chat',
        ],
      },
      {
        lead: 'Separate standard logins from live chat',
        details: [
          '**Geo-DNS** splits live chat to **WebSockets**, media to **CDN**, and logins to **WAF → LB**',
          'Add an **Auto-Healer Monitor** to keep chat lines alive worldwide',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'WebSocket',
        plainMeaning: 'Persistent two-way connection letting servers push live messages instantly.',
      },
      {
        term: 'Stateful Gateway',
        plainMeaning: 'Server holding live pinned user connections, tracked via a fast session directory.',
      },
      {
        term: 'Offline Delivery Queue',
        plainMeaning: 'Durable mailbox holding messages safely until an offline phone reconnects.',
      },
      {
        term: 'Out-of-Band Media',
        plainMeaning: 'Uploading photos/videos through a file lane and sending just a tiny link in chat.',
      },
    ],
    challengeSummary:
      'Build WhatsApp for **950 req/s** (**460 live chat**, 160 reads, 120 writes, **120 static media**, **20 uploads**, **70 attacks**). Run **2+ WebSocket Gateways** with **Queue + Sharded DB + Monitor**, chunk **80%+ media** via **Chunker + Object Storage + CDN**, and hold **96%+ Uptime** and **<= 150ms Speed** under **$260/hr**.',
    solutionHeadline: 'Why Separating Chat Sockets From Media Keeps Chat Instant',
    solutionIntro:
      'Dedicating **twin WebSocket Gateways** to tiny text packets while offloading media keeps global chat under **150ms**.',
    solutionPoints: [
      {
        lead: 'How every chat workload stays isolated',
        details: [
          '**Geo-DNS** routes **460 live chat req/s** straight to **2 WebSocket Gateways**',
          '**Cache** maps online sessions, **Queue → Sharded DB** saves history, **Chunker + CDN** handles media',
        ],
      },
      {
        lead: 'Why LSM-Tree Sharded DBs own chat history',
        details: [
          'Chat is almost pure nonstop appends plus loading the latest ~50 lines',
          'Append-friendly **LSM-Trees** (Cassandra/ScyllaDB) absorb massive message streams effortlessly',
        ],
      },
      {
        lead: 'The honest trade-off: stateful failovers',
        details: [
          'If a WebSocket server restarts, millions of phones reconnect at once (**thundering herd**)',
          'Real apps add randomized reconnect backoff and server **Snowflake IDs** for exact ordering',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Full-Duplex WebSockets',
        plainMeaning: 'Long-lived two-way pipes where client and server push messages anytime.',
      },
      {
        term: 'Stateful vs. Stateless Tiers',
        plainMeaning: 'WebSockets hold open user lines (stateful); account APIs stay stateless behind an LB.',
      },
      {
        term: 'Out-of-Band Media Offload',
        plainMeaning: 'Routing encrypted media blobs through Object Storage + CDN to keep chat lightweight.',
      },
      {
        term: 'Snowflake IDs',
        plainMeaning: 'Server-generated, time-sortable unique IDs that order chats even if phone clocks drift.',
      },
    ],
    whatsNextTeaser:
      'Chat flies worldwide — in Boss 4 (Build Stripe), losing or double-charging even ONE dollar is unacceptable!',
  },

  // =========================================================================
  // B4 — BUILD STRIPE
  // =========================================================================
  'boss-stripe': {
    guideHeadline: 'Boss 4: Designing Stripe (Zero-Loss Money & Exactness)',
    guideIntro:
      'Social likes can lag by two seconds, but in payments **losing or double-charging one dollar** destroys trust instantly.',
    guidePoints: [
      {
        lead: 'Use strict ACID SQL — never eventual NoSQL',
        details: [
          'Think of a sealed bank vault: a transfer finishes **all-or-nothing**, never halfway',
          '**Primary SQL DBs** guarantee exact balances and zero vanished money',
        ],
      },
      {
        lead: 'Block double-charges with Idempotency Keys',
        details: [
          'Think of a unique checkout receipt stamp checked at your **API Gateway**',
          'If flaky Wi-Fi retries "Pay $100" three times, Stripe returns receipt #1 instead of triple-charging',
        ],
      },
      {
        lead: 'Lock zero-loss durability with Sync Replication',
        details: [
          'Copy every payment to a **standby SQL Primary** BEFORE replying **"Approved"**',
          'Even if a server crashes a millisecond later, zero committed dollars are lost',
        ],
      },
      {
        lead: 'Decouple webhooks and survive live Chaos',
        details: [
          'Use an **Outbox Queue** for bank settlements and a **Read Replica** for merchant dashboards',
          'Twin **WAF Gateways**, **LBs**, **2+ App Servers**, and an **Auto-Healer** survive crashes every **9s**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'ACID Database',
        plainMeaning: 'Strict relational DB guaranteeing all-or-nothing, permanent financial commits.',
      },
      {
        term: 'Idempotency Key',
        plainMeaning: 'Unique payment ID ensuring network retries never charge a card twice.',
      },
      {
        term: 'Synchronous Replication',
        plainMeaning: 'Waiting for backup DB confirmation before approving, guaranteeing zero lost money.',
      },
      {
        term: 'Transactional Outbox',
        plainMeaning: 'Saving a charge and its webhook notice together so receipts never disappear on crash.',
      },
    ],
    challengeSummary:
      'Build Stripe for **160 strict payments/s**, 180 reads, 90 writes, and **120 attacks/s** while Chaos triggers **Node Crashes & DDoS** every **9s**. Hold **99.5%+ Data Safety (ACID)**, **96%+ Uptime**, **<= 5/s leaked attacks**, and wire **2+ App Servers + SQL + Replica + Queue + Monitor** under **$250/hr**.',
    solutionHeadline: 'How Financial Systems Guarantee Zero Lost Dollars',
    solutionIntro:
      'Twin **WAF/Idempotency Gateways**, **synchronous SQL Primaries**, and an **Outbox Queue** keep every penny exact under fire.',
    solutionPoints: [
      {
        lead: 'How checkouts stay safe under live Chaos',
        details: [
          'Twin **WAF Gateways** drop **120 attacks/s** while cross-wired **LBs + App Servers** absorb crashes',
          'Twin **sync SQL Primaries** hit **99.5%+ durability**; **Read Replica** shields live checkouts from analytics',
        ],
      },
      {
        lead: 'How Stripe audits every cent in history',
        details: [
          'Never overwrite one balance number — record an append-only **double-entry ledger**',
          'Every outgoing debit pairs with an exact credit so bank reconciliation is 100% provable',
        ],
      },
      {
        lead: 'The honest trade-off: speed vs. certainty',
        details: [
          'Waiting for synchronous backup confirmation adds a few extra milliseconds per charge',
          'For money, paying **10ms extra** beats explaining a missing $10,000 wire every time',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'ACID & Double-Entry Ledger',
        plainMeaning: 'Atomic SQL commits paired with immutable debit/credit logs for airtight auditing.',
      },
      {
        term: 'Idempotency Keys',
        plainMeaning: 'Client-generated unique IDs stored with payment results to make retries 100% safe.',
      },
      {
        term: 'Zero RPO (Sync Replication)',
        plainMeaning: 'Zero Recovery Point Objective — failover loses zero already-approved transactions.',
      },
      {
        term: 'Transactional Outbox Pattern',
        plainMeaning: 'Writing DB state and outgoing event atomically so DB and Queue never drift apart.',
      },
    ],
    whatsNextTeaser:
      'You mastered video, feeds, live chat, and bank-grade payments — now combine EVERYTHING under nonstop Chaos Monkey attacks in the Final Boss: Build Netflix!',
  },

  // =========================================================================
  // B5 — BUILD NETFLIX
  // =========================================================================
  'boss-netflix': {
    guideHeadline: 'Final Boss: Designing Netflix (Every Discipline Under Chaos)',
    guideIntro:
      'All **8 traffic types** (**1,530 req/s**) hit at once while **Chaos Monkey** crashes servers, triggers premieres, and fires DDoS waves every **10 seconds**.',
    guidePoints: [
      {
        lead: 'Isolate lanes like ship bulkheads',
        details: [
          'Think of watertight ship compartments — one flood must never sink the whole vessel',
          'Keep video streaming, studio encoding, live sync, browsing, and billing on **separate planes**',
        ],
      },
      {
        lead: 'Stream video & encode studio episodes',
        details: [
          '**Edge CDN + Object Storage** streams **520 video req/s** directly to viewers worldwide',
          '**Chunker → Queue → Media Transcoder** encodes **70 studio uploads/s** asynchronously',
        ],
      },
      {
        lead: 'Guard front doors & live playback sync',
        details: [
          '**WebSocket Gateway** handles **120 req/s** of live watch-position sync',
          'Twin **WAF Gateways** block **130 DDoS req/s** and feed twin **LBs → Tier-3 App Servers**',
        ],
      },
      {
        lead: 'Match each data workload to its right DB',
        details: [
          '**Cache + Fan-Out + Sharded NoSQL** absorb **380 reads**, **110 history writes**, and **140 premiere spikes**',
          'Strict **SQL DB** protects **60 billing payments/s** — all guarded by an **Auto-Healer Monitor**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Cell Isolation (Bulkheads)',
        plainMeaning: 'Compartmentalizing planes so a crash or traffic spike stays tiny and contained.',
      },
      {
        term: 'Polyglot Persistence',
        plainMeaning: 'Matching each job to its best store: NoSQL for history, SQL for billing, Object for video.',
      },
      {
        term: 'Graceful Degradation',
        plainMeaning: 'Falling back to a cached Top-10 list if AI recs wobble so Play still works.',
      },
      {
        term: 'Multi-Plane Architecture',
        plainMeaning: 'Running video delivery, live sync, encoding, browsing, and billing on independent lanes.',
      },
    ],
    challengeSummary:
      'Design Netflix for **1,530 req/s** across all 8 traffic types while **Chaos Monkey** strikes every **10s**. Wire all core planes plus an **Auto-Healer Monitor**, survive **1+ Chaos event**, and hold **95%+ Uptime**, **<= 220ms Speed**, and **98%+ Durability** under **$420/hr**.',
    solutionHeadline: 'From Zero to Netflix: You Think Like a Staff Architect',
    solutionIntro:
      'Every lesson from L1 through B4 now hums together inside **isolated, self-healing planes** that shrug off nonstop Chaos Monkey attacks.',
    solutionPoints: [
      {
        lead: 'Why Chaos Monkey cannot sink your empire',
        details: [
          'If a premiere spike hits mid-crash, **Edge CDN** keeps streaming and **SQL** keeps billing safe',
          'Cross-wired twins carry the load while your **Auto-Healer** revives downed boxes in seconds',
        ],
      },
      {
        lead: 'How real Netflix scales this globally',
        details: [
          'Runs live **multi-region Active-Active** fleets and practices full evacuations with **Chaos Kong**',
          'Uses **Circuit Breakers** to drop fancy widgets and protect the Play button at **99.99% Uptime**',
        ],
      },
      {
        lead: 'The Staff-level takeaway',
        details: [
          'Great architecture isn’t memorizing giant boxes — it is **isolating blast radii**',
          'Every single building earns its hourly cost by solving one measured workload bottleneck',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'Cell Isolation (Bulkheads)',
        plainMeaning: 'Splitting fleets into independent cells so failures never cascade platform-wide.',
      },
      {
        term: 'Polyglot Persistence (CP vs. AP)',
        plainMeaning: 'Strong ACID consistency (CP) for billing; high availability (AP) for watch bookmarks.',
      },
      {
        term: 'Circuit Breakers & Fallbacks',
        plainMeaning: 'Tripping a safety switch on a struggling service and serving a simpler cached fallback.',
      },
      {
        term: 'Multi-Region Active-Active',
        plainMeaning: 'Serving live traffic from multiple continents so Geo-DNS can route around whole outages.',
      },
    ],
    whatsNextTeaser:
      'You conquered the journey from one server to Netflix! Jump into the Free-Build Sandbox to invent custom topologies, crank traffic sliders, and compare AWS, GCP, Azure, and Vercel + Supabase.',
  },

  // =========================================================================
  // SANDBOX — FREE-BUILD SANDBOX
  // =========================================================================
  sandbox: {
    guideHeadline: 'Your Open System Design Workshop & Trade-Off Lab',
    guideIntro:
      'All **16 buildings** are unlocked with a **$9,999/hr R&D budget**, live sliders for all 8 workloads, on-demand Chaos, and a **Cloud Provider switcher**.',
    guidePoints: [
      {
        lead: 'Golden rule: never over-engineer Day 1',
        details: [
          'Start simple, watch live telemetry turn red, and add only what the bottleneck demands',
          'Over-building 16 tiers for tiny traffic wastes budget and hurts **Maintainability**',
        ],
      },
      {
        lead: 'Treat this grid like a science lab',
        details: [
          'Crank **one traffic slider at a time** to see exactly which building strains first',
          'Spike Freight Trucks, Celebrity hot keys, or Payments — then fire Chaos to test failover',
        ],
      },
      {
        lead: 'Compare real Cloud Providers live',
        details: [
          'Flip between **AWS, GCP, Azure, and Vercel + Supabase** in the top bar',
          'Brand names change (S3, CloudFront, SQS), yet the underlying architecture stays **100% identical**',
        ],
      },
    ],
    guideParagraphs: [],
    guideTerms: [
      {
        term: 'Bottleneck-Driven Design',
        plainMeaning: 'Scaling only the exact tier live metrics prove is saturated, never guessing blindly.',
      },
      {
        term: 'Engineering Trade-Offs',
        plainMeaning: 'Every choice trades one strength for another — like latency vs. zero-loss durability.',
      },
      {
        term: 'Cloud Equivalents',
        plainMeaning: 'Managed services (AWS S3, RDS, SQS) mapping directly onto your core design blocks.',
      },
      {
        term: 'Architecture Grade (S–F)',
        plainMeaning: 'Overall score balancing Reliability, Availability, Scalability, and Maintainability.',
      },
    ],
    challengeSummary:
      'Tame the **830 req/s** default mix (or invent your own extreme scenario!) using all 16 buildings under **$9,999/hr**. Hold **97%+ Uptime**, score **80+ Reliability & Scalability**, and earn a **Staff-Grade A or S**.',
    solutionHeadline: 'Thinking in Trade-Offs Like a Staff Engineer',
    solutionIntro:
      'Earning an **A or S grade** here means you are no longer memorizing diagrams — you are **reasoning from first principles**.',
    solutionPoints: [
      {
        lead: 'How top engineers answer any design prompt',
        details: [
          'Start with stateless compute + SQL, then measure whether reads, writes, or media break first',
          'Layer Cache, CDN, Queues, WAF, Shards, and Redundancy only when numbers justify each one',
        ],
      },
      {
        lead: 'Build your favorite real-world apps next',
        details: [
          'Try designing **Uber, Spotify, Shopify, or Discord** from an empty grid',
          'Trigger a **Region Brownout** mid-peak and verify whether your architecture stays green',
        ],
      },
      {
        lead: 'Remember PACELC in every interview',
        details: [
          'During network splits, pick **Consistency vs. Availability**',
          'During normal operations, pick **Latency (Speed) vs. Consistency**',
        ],
      },
    ],
    solutionParagraphs: [],
    calledOutTerms: [
      {
        term: 'PACELC Trade-Offs',
        plainMeaning: 'Partition → Consistency vs. Availability; Else (normal) → Latency vs. Consistency.',
      },
      {
        term: 'Back-of-the-Envelope Math',
        plainMeaning: 'Quick QPS × payload estimates revealing whether compute, disk, or bandwidth breaks first.',
      },
      {
        term: 'Evolutionary Architecture',
        plainMeaning: 'Growing systems step by step as real load arrives while keeping clean seams to scale.',
      },
      {
        term: 'Observability-Driven Scaling',
        plainMeaning: 'Guiding upgrades with live p99 speed, error rates, hit rates, and saturation data.',
      },
    ],
    whatsNextTeaser:
      'Crank any slider to max, fire back-to-back Chaos waves, or wipe the grid and architect your own startup from scratch — you hold the complete Staff toolkit now!',
  },
};

export function getLessonGuide(missionId: string): LessonGuideContent {
  return LESSON_GUIDES[missionId] ?? LESSON_GUIDES.L1;
}
