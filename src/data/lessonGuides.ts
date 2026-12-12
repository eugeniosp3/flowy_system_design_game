import type { LessonGuideContent } from '../types/game';

export const LESSON_GUIDES: Record<string, LessonGuideContent> = {
  // =========================================================================
  // L1 — FIRST LIGHT
  // =========================================================================
  L1: {
    guideHeadline: 'How Every App on the Internet Works (Start Here)',
    guideParagraphs: [
      'Whenever you tap an app on your phone or open a website on your laptop, your device sends a small message called a request across the Internet. That request travels to your App Server — think of it like a restaurant kitchen and waiter combined. It runs your code, checks what the user asked for, and prepares the answer.',
      'To remember user accounts, posts, or orders, the App Server talks to a separate building called a Database — your permanent filing cabinet. Why put them on two separate machines instead of one big computer? Because later, when thousands of users show up at once, you can easily add extra copies of your App Server without duplicating or scrambling your saved data.',
      'Keep an eye on three live numbers at the top of your screen. Traffic shows how many user requests arrive every second. Speed tells you how fast your slowest responses are (measured in milliseconds — smaller is snappier). Uptime shows the percentage of requests that succeed without dropping or crashing.',
      'Ready to build? Pick a building from the dock at the bottom, click an empty square on the grid to place it, then switch to Wire (W) and click one building followed by another to connect them left-to-right so traffic can flow.',
    ],
    guideTerms: [
      {
        term: 'App Server',
        plainMeaning:
          'A computer that runs your app’s code, processes user requests, and sends back answers.',
      },
      {
        term: 'Database',
        plainMeaning:
          'A permanent digital filing cabinet that safely saves and retrieves user data even if the power goes out.',
      },
      {
        term: 'Stateless',
        plainMeaning:
          'An App Server that stores no permanent files on itself, so any server copy can handle any user.',
      },
      {
        term: 'Uptime',
        plainMeaning:
          'The percentage of incoming requests your system answers successfully without failing or dropping them.',
      },
    ],
    challengeSummary:
      '75 requests per second are arriving from the Internet, and nothing is wired up to answer them yet! Place an App Server and a Primary Database, connect Internet → App Server → Database, and keep Uptime above 98% within your $60/hr budget.',
    solutionHeadline: 'Why Every Tech Giant Starts With This Exact Split',
    solutionParagraphs: [
      'Watch the glowing packets flow across your grid: every user request leaves the Internet, arrives at your App Server (optionally passing through DNS first like an Internet phonebook), and then reads or saves information in your Primary SQL Database before sending the finished response back.',
      'This simple two-piece separation — keeping stateless application logic apart from permanent database storage — is the foundation of every giant tech company on Earth. YouTube, Meta, WhatsApp, Stripe, and Netflix all begin with this exact split before adding load balancers, caches, and global networks on top.',
      'It is also an honest trade-off. Right now, one App Server and one Database cost only about $32/hr and feel super snappy for 75 requests per second — perfect for launching a brand-new product. The catch is that if traffic surges or either machine crashes, your whole app slows down or goes offline.',
    ],
    calledOutTerms: [
      {
        term: 'Stateless Server',
        plainMeaning:
          'An App Server that keeps zero permanent user data locally, making it effortless to copy or replace later.',
      },
      {
        term: 'Separation of Concerns',
        plainMeaning:
          'Giving each building one clear job — App Servers run code while the Database stores records — so each can grow independently.',
      },
      {
        term: 'Request / Response Latency',
        plainMeaning:
          'The round-trip time (in milliseconds) it takes for a user request to travel through your system and return an answer.',
      },
      {
        term: 'Single Point of Failure (SPOF)',
        plainMeaning:
          'Any lone building with no backup — if that one machine breaks, the whole app stops working.',
      },
    ],
    whatsNextTeaser:
      "Right now one App Server handles 75 req/s easily — in Lesson 2, traffic jumps to 220 req/s and overwhelms a single server, so you'll learn how to split traffic with a Load Balancer.",
  },

  // =========================================================================
  // L2 — HORIZONTAL SURGE
  // =========================================================================
  L2: {
    guideHeadline: 'Splitting Heavy Crowds Across Multiple Servers',
    guideParagraphs: [
      'Congratulations — your app is catching on! Yesterday you had 75 requests per second, and today 220 requests per second are pouring in. Look at your lone App Server on the grid: it can only process 140 requests per second before its waiting line overflows and starts dropping users.',
      'You might be tempted to buy one giant, super-expensive server instead. That works for a little while, until you hit hardware limits — and you still only have one machine that can break. A much better approach is to add several regular App Servers side by side so they share the crowd.',
      'To split incoming traffic fairly across those servers, you put a Load Balancer in front of them. Think of a Load Balancer like a friendly host at a busy restaurant: guests arrive at one front door, and the host seats them evenly across all open waiters so nobody gets buried in orders.',
      'Remember why Lesson 1 kept your App Servers stateless? Because none of them store private files on their own disk, the Load Balancer can send a user’s first click to Server A and their next click to Server B without missing a beat.',
    ],
    guideTerms: [
      {
        term: 'Load Balancer',
        plainMeaning:
          'A traffic director that sits in front of multiple servers and spreads incoming requests evenly among them.',
      },
      {
        term: 'Horizontal Scaling',
        plainMeaning:
          'Handling more traffic by adding more servers side by side instead of buying one giant machine.',
      },
      {
        term: 'Server Pool',
        plainMeaning:
          'A group of identical App Servers working together behind a Load Balancer so they look like one big service.',
      },
      {
        term: 'Health Check',
        plainMeaning:
          'A quick heartbeat ping the Load Balancer sends to each server so it stops sending users to a broken one.',
      },
    ],
    challengeSummary:
      '220 requests per second are overwhelming your single App Server (which tops out at 140 req/s), even though your upgraded Database is doing fine. Delete the direct DNS → App wire, place a Load Balancer feeding at least 2–3 App Servers wired into the Database, and keep Uptime above 98% and Speed under 165ms within $135/hr.',
    solutionHeadline: 'How a Load Balancer Turns One Server Into an Army',
    solutionParagraphs: [
      'With a Load Balancer routing into three App Servers, 220 requests per second split cleanly down to about 73 requests per second per server. Instead of red overload warnings and dropped requests, every server cruises comfortably around half capacity and keeps response times crisp.',
      'Even better, your app just gained two superpowers at once: growth and safety. If traffic doubles again next month, you just plug in another App Server behind the same Load Balancer. And if one App Server freezes, health checks automatically steer new requests to the healthy servers left standing.',
      'Notice the Database stayed untouched here because it was already upgraded for heavy work. In real system design, you always measure which building is turning red and scale that exact bottleneck first rather than throwing money at parts that are already healthy.',
    ],
    calledOutTerms: [
      {
        term: 'Horizontal Scaling (Scale-Out)',
        plainMeaning:
          'Adding more modest machines to a pool instead of upgrading to one bigger machine (vertical scaling / scale-up).',
      },
      {
        term: 'L7 vs. L4 Load Balancing',
        plainMeaning:
          'L4 routes traffic super fast using only network addresses, while L7 reads the actual web URL and headers to make smarter routing choices.',
      },
      {
        term: 'Health Checks',
        plainMeaning:
          'Automated checks that detect a crashed or sluggish server and pull it out of rotation before users notice.',
      },
      {
        term: 'Shared-Nothing Architecture',
        plainMeaning:
          'Designing each App Server to be completely independent, keeping shared user sessions in a separate store instead of local memory.',
      },
    ],
    whatsNextTeaser:
      'Your App Servers can now scale out smoothly — in Lesson 3, 360 requests per second arrive (mostly repeat reads), and this time your Primary Database is the one that melts down!',
  },

  // =========================================================================
  // L3 — HOT PATH ACCELERATION
  // =========================================================================
  L3: {
    guideHeadline: 'Answering Repeat Questions in Milliseconds With a Cache',
    guideParagraphs: [
      'Most apps are wildly read-heavy: users browse feeds, check profiles, and view product pages far more often than they save new edits. Right now your 4 App Servers handle 360 requests per second without breaking a sweat, yet 320 reads plus 40 writes are hammering a Primary Database that can only handle 130 requests per second.',
      'Why is the Database so much slower than your App Servers? Because databases carefully write and read data on permanent disk drives so nothing is ever lost. Disk storage is rock-solid, but fetching the exact same popular page from disk hundreds of times a second wastes precious time.',
      'The fix is an In-Memory Cache. Imagine a librarian who keeps the 50 most popular books right on the front desk instead of walking down three flights of stairs to the basement archive every minute. Because a Cache lives in ultra-fast computer memory (RAM), it answers repeat lookups in about 4 milliseconds — roughly 8 times faster than a disk database!',
      'Here is how it works in practice: when an App Server needs data, it checks the Cache first. If the item is there (a Cache Hit), it returns instantly. If not (a Cache Miss), it fetches the record from the Database, drops a copy in the Cache for next time, and keeps writes going straight to the Database.',
    ],
    guideTerms: [
      {
        term: 'In-Memory Cache',
        plainMeaning:
          'A super-fast temporary shelf stored in RAM that serves popular data in milliseconds without touching the disk database.',
      },
      {
        term: 'Cache Hit vs. Cache Miss',
        plainMeaning:
          'A Hit means the Cache already had the answer; a Miss means the system had to fetch it from the Database instead.',
      },
      {
        term: 'RAM vs. Disk',
        plainMeaning:
          'RAM is lightning-fast working memory that clears on restart; Disk is slower permanent storage that keeps data safe forever.',
      },
      {
        term: 'TTL (Time to Live)',
        plainMeaning:
          'An automatic expiration timer on cached items so old information gets refreshed instead of staying stale forever.',
      },
    ],
    challengeSummary:
      '320 read requests and 40 write requests per second are flooding your Primary Database (130 req/s max). Place an In-Memory Cache between your App Servers and Primary Database, wire App Servers → Cache → Database (keeping writes wired to the Database), and achieve at least a 55% hit rate, Uptime above 98%, and Speed under 125ms within $120/hr.',
    solutionHeadline: 'Shielding Your Database From Repetitive Work',
    solutionParagraphs: [
      'Once your Cache sits in front of the Primary Database, the magic happens immediately: instead of all 320 read requests pounding disk storage every second, the Cache intercepts the majority of them in 4 milliseconds straight from RAM. Only fresh writes and occasional cache misses ever reach the Database, dropping it straight back into the cool green zone.',
      'This pattern — check the cache first, fall back to the database on a miss, then fill the cache — is called Cache-Aside. Because read traffic outnumbers writes 8-to-1 here, one inexpensive Cache building boosts both speed and capacity far more cheaply than buying bigger databases.',
      'The trade-off with caching is freshness: whenever a user updates their profile in the Database, the old copy sitting in RAM becomes outdated until you delete it or its expiration timer runs out.',
    ],
    calledOutTerms: [
      {
        term: 'Cache-Aside & TTL',
        plainMeaning:
          'Checking the Cache before querying the Database, storing the result on a miss, and setting a Time-to-Live expiration so stale data eventually clears.',
      },
      {
        term: 'Cache Hit Rate',
        plainMeaning:
          'The percentage of reads answered directly from RAM — higher hit rates mean faster responses and a calmer database.',
      },
      {
        term: 'Cache Invalidation',
        plainMeaning:
          'Deleting or updating a cached copy right after the Database changes so users do not see old data.',
      },
      {
        term: 'Cache Stampede (Thundering Herd)',
        plainMeaning:
          'When a hugely popular cached item expires and thousands of requests rush the Database at the exact same instant.',
      },
    ],
    whatsNextTeaser:
      'Your database reads are flying fast — in Lesson 4, 260 requests per second of images and static files arrive and clog your App Servers, so you will move them closer to users with a global CDN!',
  },

  // =========================================================================
  // L4 — EDGE VELOCITY
  // =========================================================================
  L4: {
    guideHeadline: 'Moving Photos and Files Next Door With a Global CDN',
    guideParagraphs: [
      'Not every request needs a clever server running code. Half of a modern app is made of static files — images, logos, videos, and website scripts that look identical for every visitor. Right now, 260 static file requests per second are slamming into your 2 App Servers alongside 210 dynamic app requests, pushing them way past their 280 req/s limit.',
      'Using an App Server to hand out the same logo image over and over is like asking a gourmet chef to stop cooking and hand out paper napkins. Worse still, if your servers live in Virginia and your user is in Tokyo, every single photo has to travel halfway around the planet!',
      'Enter the Edge CDN (Content Delivery Network) paired with Object Storage. Think of Object Storage as your cheap, bottomless central warehouse for files, and a CDN as hundreds of tiny neighborhood corner shops around the world that stock copies of your most popular files right next to your users.',
      'When a user opens your app, DNS splits the path right at the front gate: static files go straight to the nearby Edge CDN (falling back to Object Storage only on the first request), leaving your App Servers completely free for personalized dynamic work.',
    ],
    guideTerms: [
      {
        term: 'Edge CDN',
        plainMeaning:
          'A worldwide network of local servers that store copies of images, videos, and files physically close to users.',
      },
      {
        term: 'Static vs. Dynamic Content',
        plainMeaning:
          'Static files look the same for everyone (photos, scripts); dynamic data is custom-built per user (your inbox or cart).',
      },
      {
        term: 'Object Storage',
        plainMeaning:
          'Ultra-durable, inexpensive cloud storage built specifically for holding huge piles of files like images and videos.',
      },
      {
        term: 'Origin Server',
        plainMeaning:
          'Your main home base where the original files and App Servers live when the Edge CDN does not have a copy yet.',
      },
    ],
    challengeSummary:
      '260 static file requests and 210 dynamic requests per second (470 total) are drowning your 2 App Servers. Place an Edge CDN and Object Storage on the top lane, wire DNS → Edge CDN → Object Storage, and offload at least 65% of static traffic while keeping Uptime above 98% and Speed under 125ms within $115/hr.',
    solutionHeadline: 'Taking Static Traffic Off Your Main Servers Forever',
    solutionParagraphs: [
      'By splitting static files at DNS into an Edge CDN backed by Object Storage, you immediately lifted 260 requests per second right off your Load Balancer and App Servers. Your two existing App Servers now handle just the 210 dynamic requests comfortably — without needing to buy a single extra App Server!',
      'Users also feel a huge speed jump. Static assets finish in about 12 milliseconds from a nearby Edge location instead of queuing behind dynamic code on your main servers. And because Object Storage is built for massive files at tiny cost, your total hourly bill stays remarkably low.',
      'In real production systems, developers also put unique version codes inside static filenames (like photo-a8f3.jpg) so CDNs can safely keep them cached for a full year without ever serving an outdated version.',
    ],
    calledOutTerms: [
      {
        term: 'CDN & Origin Offload',
        plainMeaning:
          'The percentage of static traffic answered directly at the Edge CDN so it never touches or burdens your home servers.',
      },
      {
        term: 'Edge Point of Presence (PoP)',
        plainMeaning:
          'A local CDN server hub located inside major cities around the globe to cut physical travel time for data.',
      },
      {
        term: 'Object (Blob) Storage',
        plainMeaning:
          'File storage like Amazon S3 or Google Cloud Storage that saves raw files cheaply with near-perfect durability.',
      },
      {
        term: 'Immutable Caching',
        plainMeaning:
          'Giving every updated file a brand-new filename so CDNs can cache files forever without messy manual cache clearing.',
      },
    ],
    whatsNextTeaser:
      'Static files are offloaded to the edge — in Lesson 5, dynamic reads surge to 420 req/s, and even behind a Cache, the leftover database misses overwhelm your lone Primary Database!',
  },

  // =========================================================================
  // L5 — READ-HEAVY SCALE
  // =========================================================================
  L5: {
    guideHeadline: 'Cloning Your Database for Readers With Read Replicas',
    guideParagraphs: [
      'Your app is booming: 420 read requests, 65 write requests, and 80 static file requests arrive every second. Your Edge CDN handles the static files, your 4 App Servers stay cool, and your In-Memory Cache absorbs most repeat reads. So why is your Primary SQL Database turning bright red?',
      'Do the quick math! Even when your Cache catches 75% of reads, the remaining 25% of unique or expired reads (~105 req/s) still fall through to the Database — plus all 65 writes must hit the Database too. That is ~170 requests per second hitting a Primary Database that tops out at 130 req/s.',
      'To scale reads at the database layer, we add Read Replicas. Imagine a busy restaurant where the head chef updates one master recipe book (the Primary Database), while two assistants keep live photocopies of the menu (Read Replicas) so a hundred diners can browse without ever crowding the chef.',
      'Every time new data is saved on the Primary Database, it automatically streams a copy of those changes to the Read Replicas. Writes still go to the single Primary so data stays organized, while read misses spread cleanly across the fast Read Replicas.',
    ],
    guideTerms: [
      {
        term: 'Primary (Leader) Database',
        plainMeaning:
          'The single authoritative database that accepts all new writes and sends live updates to its copies.',
      },
      {
        term: 'Read Replica (Follower)',
        plainMeaning:
          'A read-only live copy of your Primary Database dedicated to answering lookup queries quickly.',
      },
      {
        term: 'Replication',
        plainMeaning:
          'The background process of automatically copying every change from the Primary Database to its Read Replicas.',
      },
      {
        term: 'Replication Lag',
        plainMeaning:
          'The tiny delay (often a few milliseconds) between saving a change on the Primary and seeing it appear on a Read Replica.',
      },
    ],
    challengeSummary:
      '420 reads and 65 writes per second are pushing cache-miss reads and writes past your Primary Database’s 130 req/s ceiling. Deploy at least 2 Read Replicas wired from your Cache and Primary Database so replicas absorb read misses, keeping Uptime above 98% and Speed under 135ms within $170/hr.',
    solutionHeadline: 'Separating Writers From Readers — And Watching for Lag',
    solutionParagraphs: [
      'Adding two Read Replicas instantly relieves the pressure. Your Primary Database now focuses solely on the 65 writes per second (half its capacity!), while your two Read Replicas — each capable of 260 reads per second in 18 milliseconds — effortlessly soak up every cache miss.',
      'This Leader-Follower layout is the standard next step once caching alone cannot protect a read-heavy database. You also get an accidental safety bonus: if the Primary Database ever breaks, one of the Replicas already holds a recent copy of your data and can be promoted to take over.',
      'There is one famous catch engineers always plan for: Replication Lag. Because updates stream asynchronously in the background, a user who edits their bio and refreshes a split-second later might read a Replica that has not received the update yet — making their edit appear to vanish for a moment!',
    ],
    calledOutTerms: [
      {
        term: 'Leader-Follower Replication',
        plainMeaning:
          'One leader database handles writes while one or more follower replicas copy those changes and serve reads.',
      },
      {
        term: 'Replication Lag',
        plainMeaning:
          'The brief time gap where a follower replica is slightly behind the leader’s latest committed writes.',
      },
      {
        term: 'Read-Your-Writes Consistency',
        plainMeaning:
          'A technique (like routing a user’s own reads to the leader briefly after an edit) so people always immediately see changes they just saved.',
      },
      {
        term: 'Write-Ahead Log (WAL)',
        plainMeaning:
          'The sequential diary of every database change that the leader streams to followers so they stay in sync.',
      },
    ],
    whatsNextTeaser:
      'You can now handle massive reads — in Lesson 6, users start uploading giant multi-gigabyte videos that instantly jam normal App Servers, so you will build a Chunking and Queue pipeline!',
  },

  // =========================================================================
  // L6 — BREAK THE FREIGHT
  // =========================================================================
  L6: {
    guideHeadline: 'Handling Giant Uploads Without Clogging Your App',
    guideParagraphs: [
      'Until now, every request arriving at your app was tiny — a quick profile lookup or text comment. Now creators are uploading huge multi-gigabyte videos, arriving on your grid as heavy articulated Freight Trucks! Watch what happens when a Freight Truck hits a normal App Server: it jams the lane completely and blocks regular users.',
      'Think of an airport check-in counter. If travelers try to drag enormous surfboards and crates through the quick ticket line, everyone waiting behind them misses their flight. Instead, airports send heavy baggage to a dedicated Bag Drop onto a moving conveyor belt so the front desk stays fast.',
      'In system design, we solve heavy work with a three-step side lane. First, an Upload Chunker slices each giant video into small, manageable pieces (chunks) — if a user’s Wi-Fi drops halfway, they only re-upload the missing piece instead of starting over.',
      'Second, a Message Queue acts as a sturdy conveyor belt holding those pieces safely when uploads spike. Third, background Media Transcoder workers pull chunks off the queue at a steady pace, convert them into smooth playback formats, and save the finished videos to Object Storage and your Edge CDN.',
    ],
    guideTerms: [
      {
        term: 'Upload Chunker',
        plainMeaning:
          'A specialized intake building that breaks one huge file upload into small, resumable pieces.',
      },
      {
        term: 'Message Queue',
        plainMeaning:
          'A durable waiting line that holds jobs safely until background workers are ready to process them.',
      },
      {
        term: 'Media Transcoder',
        plainMeaning:
          'A dedicated worker that converts raw uploaded video chunks into ready-to-stream formats for phones and TVs.',
      },
      {
        term: 'Asynchronous Processing',
        plainMeaning:
          'Saying “Got your upload!” right away and finishing the slow heavy conversion quietly in the background.',
      },
    ],
    challengeSummary:
      '45 heavy video uploads per second ("Freight Trucks") are jamming your App Servers alongside 140 reads and 90 static requests. Build a dedicated upload lane along the bottom — Load Balancer → Upload Chunker → Message Queue → Media Transcoder → Object Storage (and CDN) — to chunk at least 80% of trucks and keep Uptime above 97.5% and Speed under 190ms within $175/hr.',
    solutionHeadline: 'Decoupling Fast User Requests From Slow Heavy Work',
    solutionParagraphs: [
      'Diverting Freight Trucks off your App Servers and into the Chunker → Queue → Transcoder pipeline completely unblocks your city. Regular viewers browsing titles stay snappy on the upper Metadata lane, while massive creator videos split neatly into small parallel pieces along the lower Media lane.',
      'The quiet hero of this setup is the Message Queue. Because converting video is heavy work, a sudden rush of creators uploading at the same time would crash a Transcoder wired directly to users. Instead, the Queue acts like a shock absorber: uploads finish quickly while workers drain the backlog steadily without losing a single chunk.',
      'This exact split — answering users fast on the front line while handing slow work to queues and background workers — is also how apps send emails, generate PDF invoices, and run AI jobs.',
    ],
    calledOutTerms: [
      {
        term: 'Async Queues & Load Leveling',
        plainMeaning:
          'Using a Message Queue as a buffer so sudden traffic bursts wait safely in line instead of crashing slower workers.',
      },
      {
        term: 'Multipart Chunking',
        plainMeaning:
          'Slicing large files into small pieces that upload in parallel and resume cleanly if a connection hiccups.',
      },
      {
        term: 'Decoupling Producers & Consumers',
        plainMeaning:
          'Separating the service that creates jobs from the workers that finish them so neither slows down or breaks the other.',
      },
      {
        term: 'At-Least-Once Delivery & Idempotency',
        plainMeaning:
          'Queues retry a job if a worker crashes mid-way, so workers are designed to safely process the same chunk twice without corrupting the result.',
      },
    ],
    whatsNextTeaser:
      'Your app handles heavy media like a pro — in Lesson 7, a hostile botnet blasts 160 fake attack requests per second at your front door, so you will build a Perimeter Shield!',
  },

  // =========================================================================
  // L7 — SHIELD THE PERIMETER
  // =========================================================================
  L7: {
    guideHeadline: 'Stopping Floods and Bad Actors at the Front Door',
    guideParagraphs: [
      'Once an app becomes popular on the open Internet, not every visitor is friendly. Right now, a botnet is firing 160 crimson attack requests per second straight at your exposed Load Balancer alongside your real users. Those fake requests burn up your App Servers, leaving genuine customers stuck waiting or dropped.',
      'Think of your app like a popular concert venue. If you let every troublemaker and ticket scalper walk right onto the main floor before checking who they are, the waiters and stage crew get overwhelmed. Instead, you station a sharp bouncer right at the front entrance.',
      'In system architecture, that front-door bouncer is an API Gateway & WAF (Web Application Firewall). Every request passes through it before touching your Load Balancer or App Servers. It inspects incoming traffic for malicious patterns and immediately turns bad actors away at the curb.',
      'It also enforces Rate Limiting — setting a fair speed limit per user (for example, 60 clicks per minute). Normal people never notice the limit, while automated bots trying to flood your app get politely rejected before they can waste a single millisecond of your backend servers or database.',
    ],
    guideTerms: [
      {
        term: 'API Gateway',
        plainMeaning:
          'A single guarded front entrance that checks identity, enforces speed limits, and routes clean requests to your backend.',
      },
      {
        term: 'Firewall (WAF)',
        plainMeaning:
          'A security filter built into your front gate that spots and blocks malicious or suspicious web traffic.',
      },
      {
        term: 'Rate Limiting',
        plainMeaning:
          'Capping how many requests one user or IP address can send per second so nobody can hog or flood your system.',
      },
      {
        term: 'DDoS Attack',
        plainMeaning:
          'A deliberate flood of fake traffic sent from thousands of hijacked devices to overwhelm and knock a site offline.',
      },
    ],
    challengeSummary:
      'A 160 req/s attack flood is pouring straight into your exposed Load Balancer and choking your 3 App Servers alongside 380 legitimate requests per second. Remove the direct DNS → Load Balancer wire, place an API Gateway & WAF in front of your Load Balancer, and block at least 85% of attacks while keeping real-user Uptime above 98% and Speed under 145ms within $155/hr.',
    solutionHeadline: 'Dropping Bad Traffic Cheaply Before It Reaches Compute',
    solutionParagraphs: [
      'Placing an API Gateway & WAF between DNS and your Load Balancer transforms the attack from a meltdown into a non-event. The Gateway intercepts the crimson packets right at the edge — costing just $8/hr — and lets your 280 legitimate dynamic requests glide peacefully into your three App Servers.',
      'The core engineering lesson here is simple: reject bad or over-quota traffic as early and as cheaply as possible. Dropping a fake request at the front gate takes microseconds and pennies; letting it reach your App Server and Database wastes expensive compute, memory, and database connections.',
      'Even when traffic is not malicious — like thousands of fans refreshing a ticket drop — Rate Limiting protects your core servers from collapsing under overload so your app stays responsive for everyone who gets in.',
    ],
    calledOutTerms: [
      {
        term: 'Rate Limiting (Token Bucket)',
        plainMeaning:
          'A popular speed-limit algorithm that gives each user a small bucket of request tokens refilled steadily, allowing brief natural bursts while blocking sustained floods.',
      },
      {
        term: 'Web Application Firewall (WAF)',
        plainMeaning:
          'Edge security rules that inspect incoming web requests and block common exploits, bots, and attack signatures.',
      },
      {
        term: 'DDoS Mitigation',
        plainMeaning:
          'Defending against massive traffic floods by absorbing and dropping junk packets at the network perimeter before they hit backend servers.',
      },
      {
        term: 'Load Shedding & Backpressure',
        plainMeaning:
          'Intentionally rejecting excess low-priority requests fast (returning HTTP 429 "Too Many Requests") so the rest of the system stays healthy.',
      },
    ],
    whatsNextTeaser:
      'Your perimeter is locked down — in Lesson 8, legitimate user writes explode to 260 per second, and neither caches nor read replicas can rescue a single Primary Database from a write storm!',
  },

  // =========================================================================
  // L8 — SHARD THE MONOLITH
  // =========================================================================
  L8: {
    guideHeadline: 'Splitting One Giant Database Into Parallel Shards',
    guideParagraphs: [
      'Look closely at what is breaking in Lesson 8: 260 read requests and 260 write requests are pouring in every second. Your 5 App Servers are fine, your Cache is busy, and your Read Replica is practically taking a nap — yet your single Primary SQL Database is melting down completely.',
      'Why can’t your Cache or Read Replica save you this time? Because Caches and Read Replicas only scale reads! Every single one of those 260 writes still has to squeeze through one lone Primary Database that caps out at 130 requests per second.',
      'To scale writes horizontally, we split the database itself using Sharding. Imagine one giant A–Z phonebook with a single librarian writing new entries — the line stretches out the door. Now split that book into separate volumes (A–G, H–N, O–Z) with their own librarians: suddenly multiple writers work in parallel at the same time!',
      'Each slice is called a Shard, and a math rule called Consistent Hashing decides which shard owns each user’s data based on a Partition Key (like user_id). Replacing your bottlenecked single database with a Sharded NoSQL DB spreads both writes and storage cleanly across many machines.',
    ],
    guideTerms: [
      {
        term: 'Database Sharding',
        plainMeaning:
          'Splitting one huge database into smaller independent pieces (shards) across multiple servers so writes run in parallel.',
      },
      {
        term: 'Partition Key',
        plainMeaning:
          'The chosen ID (like user_id or order_id) that decides which shard stores a specific record.',
      },
      {
        term: 'Consistent Hashing',
        plainMeaning:
          'A clever way of assigning keys to shards on a virtual ring so adding a new shard only moves a tiny fraction of data.',
      },
      {
        term: 'Write Bottleneck',
        plainMeaning:
          'When incoming saves and updates exceed what a single Primary Database disk can handle, requiring horizontal sharding.',
      },
    ],
    challengeSummary:
      '260 writes per second are crushing your single Primary SQL Database (130 req/s max) while your Read Replica sits idle. Remove the monolithic Primary SQL DB and Read Replica, replace them with 1–2 Sharded NoSQL DBs wired behind your App Servers and Cache, and keep Uptime above 98%, Cache hit rate above 45%, and Speed under 140ms within $195/hr.',
    solutionHeadline: 'Scaling Writes — And Why Engineers Shard Last',
    solutionParagraphs: [
      'Swapping the single Primary SQL Database for horizontally Sharded NoSQL DB rings unlocks massive write capacity (650 req/s per cluster) at crisp 14ms latency. Your Cache keeps absorbing repeat reads while all 260 writes per second fan out smoothly across independent shards instead of lining up at one disk.',
      'Why did we wait until Lesson 8 to introduce sharding instead of starting with it on Day 1? Because sharding comes with real complexity: combining data across two different shards (cross-shard joins) is slow and tricky, and choosing a bad Partition Key can overload one unlucky shard while the others sit empty.',
      'Real-world write-heavy sharded databases (like Cassandra and DynamoDB) also use append-friendly storage structures called LSM-Trees that write straight down the disk sequentially — making high-speed writes dramatically faster than updating scattered pages in place.',
    ],
    calledOutTerms: [
      {
        term: 'Sharding (Horizontal Partitioning)',
        plainMeaning:
          'Dividing rows across independent database machines so write throughput and storage capacity grow linearly.',
      },
      {
        term: 'Consistent Hashing',
        plainMeaning:
          'Placing shards and keys around a hash ring so adding or removing a shard avoids shuffling nearly the whole database.',
      },
      {
        term: 'Hot Partition (Hot Key)',
        plainMeaning:
          'An uneven workload where one wildly popular key sends most traffic to a single shard, creating a fresh bottleneck.',
      },
      {
        term: 'LSM-Tree vs. B-Tree',
        plainMeaning:
          'B-Trees excel at structured relational reads/transactions; LSM-Trees batch writes sequentially for blazing-fast heavy write streams.',
      },
    ],
    whatsNextTeaser:
      'Your architecture now scales reads, writes, media, and attacks — in Lesson 9, servers start crashing every 9 seconds, so you will make your city unbreakable with Redundancy and Auto-Healing!',
  },

  // =========================================================================
  // L9 — CHAOS & SELF-HEALING
  // =========================================================================
  L9: {
    guideHeadline: 'Designing Systems That Survive Live Crashes',
    guideParagraphs: [
      'Here is an uncomfortable truth about real-world cloud engineering: hardware always breaks. Hard drives die, network cables get accidentally snipped, and bad software updates crash servers at 3 AM. In Lesson 9, live Chaos events will randomly knock out buildings every 9 seconds!',
      'Look at your starting city: it has only ONE DNS server, ONE WAF Gateway, ONE Load Balancer, ONE Cache, and ONE Primary Database. Every lone building is a Single Point of Failure (SPOF) — if Chaos hits any single one of them, traffic slams into a brick wall.',
      'How do airlines stay safe if an engine fails mid-flight? Two things: spare capacity and an instant crew. First, we build N+1 Redundancy — running at least two copies of every critical tier and cross-wiring them so traffic automatically reroutes around a crashed building without dropping users.',
      'Second, we deploy an Observability & Repair Monitor — your automated pit crew. The moment a building crashes or slows down, the Monitor spots the failure and automatically repairs it in seconds so your backup doesn’t have to fly solo for long.',
    ],
    guideTerms: [
      {
        term: 'Redundancy (N+1)',
        plainMeaning:
          'Always running at least one extra spare copy of every essential building so the system stays up if any single one dies.',
      },
      {
        term: 'Failover',
        plainMeaning:
          'Automatically steering traffic away from a broken building onto a healthy backup copy with little or no downtime.',
      },
      {
        term: 'Observability & Auto-Healer',
        plainMeaning:
          'Automated monitoring that watches every building’s health and restarts or repairs broken machines immediately.',
      },
      {
        term: 'Chaos Testing',
        plainMeaning:
          'Deliberately breaking parts of your own system on purpose to prove your backups actually work before real disasters strike.',
      },
    ],
    challengeSummary:
      'Live Chaos crashes a building or browns out a region every 9 seconds while 500 req/s of mixed traffic pours in. Deploy an Observability & Repair Monitor, double up every single-copy tier (plus a 4th App Server) and cross-wire them for 0 SPOFs, survive at least 1 live Chaos event, and keep Uptime above 98.5% within $255/hr.',
    solutionHeadline: 'Why Recovery Speed Beats Trying to Build Indestructible Hardware',
    solutionParagraphs: [
      'Watch Chaos strike your finished city now: a Gateway or Load Balancer goes dark, and traffic instantly slides across the cross-wired twin path without users even blinking. Seconds later, your Auto-Healer Monitor finishes repairing the fallen building and brings full redundancy right back online.',
      'Notice the mindset shift you just mastered. Old-school engineers spent fortunes trying to buy ultra-reliable servers that never broke — and still went down when a cable snapped. Modern cloud systems assume individual machines WILL fail, so they combine affordable redundant copies with blazing-fast automated recovery.',
      'You have officially completed the entire System Design Foundations & Scale curriculum! Every single building you mastered across Lessons 1 through 9 — load balancers, caches, CDNs, replicas, queues, firewalls, shards, and auto-healers — is the exact toolkit Big Tech engineers use for billions of people.',
    ],
    calledOutTerms: [
      {
        term: 'Zero-SPOF & Failover',
        plainMeaning:
          'Eliminating every single-copy dependency so no one failure can break a user’s path through your system.',
      },
      {
        term: 'Active-Active Architecture',
        plainMeaning:
          'Running duplicate buildings side by side that both serve live traffic all the time instead of letting backups sit cold and untested.',
      },
      {
        term: 'MTTR (Mean Time to Recovery)',
        plainMeaning:
          'How fast your system heals after a failure — slashing MTTR from 45 minutes to seconds is the secret to 99.99% uptime.',
      },
      {
        term: 'Chaos Engineering',
        plainMeaning:
          'Netflix’s practice of injecting controlled failures (like Chaos Monkey) continuously so resilience is proven, not guessed.',
      },
    ],
    whatsNextTeaser:
      'Foundations complete! Time for your first real-world architecture boss: Design YouTube from a blank canvas using every video, caching, and sharding skill you have learned.',
  },

  // =========================================================================
  // B1 — BUILD YOUTUBE
  // =========================================================================
  'boss-youtube': {
    guideHeadline: 'Boss 1: Designing YouTube (Two Highways for Global Video)',
    guideParagraphs: [
      'Welcome to your first Big Tech architecture challenge: YouTube! Every minute, creators upload hundreds of hours of huge 4K videos while billions of viewers click play, read titles, and leave comments. Trying to squeeze both massive video bytes and fast webpage lookups through one single pipeline would collapse immediately.',
      'The secret behind YouTube is splitting the entire system into two specialized highways: a Media Plane for heavy video files, and a Metadata Plane for tiny text records (titles, channel names, view counts, and descriptions).',
      'On the Media Plane, playback (420 req/s of static video) shoots straight from the Internet into an Edge CDN backed by Object Storage — keeping popular videos cached right inside local internet providers. Meanwhile, heavy 4K creator uploads (80 Freight Trucks/sec) go through an API Gateway into an Upload Chunker, a Message Queue, and parallel Media Transcoders that convert clips into multiple resolutions (360p, 1080p, 4K) before saving them to Object Storage.',
      'On the Metadata Plane, the API Gateway blocks 60 req/s of attacks and routes 320 req/s of titles and comments through a Load Balancer, a pool of App Servers, an In-Memory Cache, and a Sharded Database — plus an Auto-Healer Monitor watching the whole empire.',
    ],
    guideTerms: [
      {
        term: 'Media Plane vs. Metadata Plane',
        plainMeaning:
          'Keeping huge video file storage/streaming completely separate from small text data like titles, likes, and comments.',
      },
      {
        term: 'Video Transcoding',
        plainMeaning:
          'Converting one raw uploaded video into several quality levels and formats so every phone or TV plays smoothly.',
      },
      {
        term: 'Adaptive Streaming',
        plainMeaning:
          'Serving video in tiny 2–4 second segments so your player can smoothly drop or raise video quality when your Wi-Fi changes.',
      },
      {
        term: 'Parallel Processing',
        plainMeaning:
          'Encoding many sliced chunks of a long video across multiple workers at once so a 2-hour video publishes in minutes instead of hours.',
      },
    ],
    challengeSummary:
      'Build YouTube from a blank grid to handle 880 req/s (420 static playback, 260 reads, 60 writes, 80 heavy 4K video uploads, and 60 attacks). Keep Uptime above 96%, Speed under 220ms, CDN offload above 65%, and upload chunking above 85% with a cached Sharded metadata tier within $260/hr.',
    solutionHeadline: 'How YouTube Scales to Billions of Daily Views',
    solutionParagraphs: [
      'Look at how cleanly your YouTube city runs when each workload gets its own tailored lane. Viewers streaming videos pull chunks in milliseconds from the Edge CDN without ever touching your App Servers, while creators uploading 4K footage drop chunks into the async Queue and dual Transcoders without slowing down anyone browsing the homepage.',
      'Meanwhile, your Metadata Plane handles hundreds of title, comment, and subscription lookups per second using Cache-Aside in front of a Sharded Database (just like YouTube’s famous Vitess sharded database), while the WAF Gateway stops bots at the door.',
      'Why does CDN caching work so unbelievably well for video? Because viewing habits are wildly skewed: the top 5% of trending videos account for over 80% of all data watched, so caching just the hot catalog near users absorbs almost the entire planet’s bandwidth!',
    ],
    calledOutTerms: [
      {
        term: 'Media Plane vs. Metadata Plane',
        plainMeaning:
          'Architecting binary video delivery (CDN + Object Storage + Transcoders) independently from database-backed app metadata.',
      },
      {
        term: 'DAG Transcoding Pipeline',
        plainMeaning:
          'A step-by-step parallel workflow graph that splits video chunks and simultaneously generates multiple video resolutions, audio tracks, and thumbnails.',
      },
      {
        term: 'Adaptive Bitrate Streaming (HLS/DASH)',
        plainMeaning:
          'Standard protocols that split videos into short chunks at multiple bitrates so playback never stalls on shaky mobile networks.',
      },
      {
        term: 'Zipf Popularity Distribution',
        plainMeaning:
          'The real-world pattern where a tiny slice of viral videos receives the overwhelming majority of views — making Edge CDNs extraordinarily effective.',
      },
    ],
    whatsNextTeaser:
      'You just built YouTube! Next up in Boss 2 — Build Meta / Facebook News Feed, where one celebrity posting to 100 million followers unleashes a completely new scaling monster.',
  },

  // =========================================================================
  // B2 — BUILD META / FACEBOOK NEWS FEED
  // =========================================================================
  'boss-meta': {
    guideHeadline: 'Boss 2: Designing Meta News Feed (Taming Viral Celebrities)',
    guideParagraphs: [
      'A social News Feed looks simple on the surface: friends post updates, and when you open the app you see a fresh timeline in a blink. For an everyday user with 300 friends, there is a brilliant trick called Push Fan-Out: the moment you post a photo, background Fan-Out Workers immediately copy that post ID into the pre-built Cache timelines of all 300 friends so reading a feed is instant!',
      'Now imagine a megastar with 100 million followers posts a single selfie. If you tried to push copies into 100 million follower caches all at once, your queues and databases would explode from massive write work — and millions of people opening that post at the exact same second would hammer a single database shard.',
      'Meta and X solve this with Hybrid Fan-Out. Regular people use Push Fan-Out (App Servers → Message Queue → Fan-Out Workers → Timeline Cache & Sharded DB) so feeds load effortlessly. Celebrities skip the giant push! Instead, their post stays in one fast, heavily replicated Hot-Key Cache Shield and gets merged into your feed on the fly the moment you refresh (Pull-on-Read).',
      'On this map you have TWO locked traffic sources — regular Global Social Users and Mega-Celebrity Spikes. Wire BOTH through redundant WAF Gateways, offload 260 req/s of feed photos to an Edge CDN, pair two Caches (Timeline + Celebrity Shield) with Fan-Out Workers and a Sharded DB, and guard it all with a Monitor!',
    ],
    guideTerms: [
      {
        term: 'Fan-Out (Push vs. Pull)',
        plainMeaning:
          'Push copies a new post to every follower’s feed upfront; Pull fetches and merges posts only when a follower opens the app.',
      },
      {
        term: 'Hybrid Fan-Out',
        plainMeaning:
          'Using fast Push for everyday accounts and Pull-on-Read for mega-celebrities so neither reads nor writes melt down.',
      },
      {
        term: 'Hot Key',
        plainMeaning:
          'One viral post or celebrity account receiving so much sudden traffic that it threatens to overwhelm a single server or shard.',
      },
      {
        term: 'Timeline Cache',
        plainMeaning:
          'A pre-assembled list of recent post IDs kept ready in RAM for each active user so their feed loads instantly.',
      },
    ],
    challengeSummary:
      'Design Meta’s News Feed to handle 1,000 req/s across regular users, 260 static media requests, 180 Mega-Celebrity Spike requests, and 80 attacks. Connect both traffic sources behind WAF Gateways, combine Edge CDN + Caching (>= 55% hit rate) + Queue + Fan-Out Workers + Sharded DB + Monitor, and hold Uptime above 96% and Speed under 180ms within $280/hr.',
    solutionHeadline: 'How Hybrid Fan-Out Beats the Celebrity Problem',
    solutionParagraphs: [
      'Your architecture solves one of the most famous Staff-level system design puzzles in tech. Everyday posts flow smoothly through the Message Queue and Fan-Out Workers into pre-materialized Cache timelines, while feed photos stay off your servers thanks to the Edge CDN.',
      'When Mega-Celebrity Spikes erupt, your redundant Gateways filter out 80 req/s of attacks while your dedicated Hot-Key Cache Shield absorbs the viral flood in RAM — preventing a stampede of identical requests from ever crushing your Sharded Social Graph Database.',
      'In real life, Meta’s TAO caching system takes this even further: if 50,000 people miss the cache for the exact same viral post at the exact same millisecond, the cache merges all of them into ONE single database query and shares the fresh answer back with all 50,000 viewers at once.',
    ],
    calledOutTerms: [
      {
        term: 'Hybrid Fan-Out',
        plainMeaning:
          'Blending fan-out-on-write for normal users (below ~50k followers) with fan-out-on-read for high-follower celebrities.',
      },
      {
        term: 'Write Amplification',
        plainMeaning:
          'When one single action (like a celebrity post) multiplies into millions of internal database or cache writes.',
      },
      {
        term: 'Hot-Key Shielding (Salted Keys)',
        plainMeaning:
          'Copying a viral key across several cache slots (like post#1, post#2, post#3) so huge read floods spread across multiple RAM servers.',
      },
      {
        term: 'Request Coalescing',
        plainMeaning:
          'Combining thousands of simultaneous cache misses for the exact same item into one single database lookup.',
      },
    ],
    whatsNextTeaser:
      'Feeds refresh when you swipe — in Boss 3 (Build WhatsApp), two billion phones expect messages to arrive live in milliseconds, introducing stateful WebSockets!',
  },

  // =========================================================================
  // B3 — BUILD WHATSAPP
  // =========================================================================
  'boss-whatsapp': {
    guideHeadline: 'Boss 3: Designing WhatsApp (Instant Live Chat at Global Scale)',
    guideParagraphs: [
      'Standard web apps work like mailing postcards: your phone sends a request, the server sends a reply, and the connection closes. That works great for loading articles, but it is painfully slow for live chat — you don’t want your phone constantly asking "Any new texts yet?" every half second!',
      'Chat apps like WhatsApp use WebSockets instead. Think of a WebSocket like holding open a live, two-way phone call between your phone and a WebSocket Gateway. The instant your friend taps Send, the server pushes the message straight down your open line in milliseconds.',
      'Because WebSocket Gateways hold millions of open connections, they are stateful — your system keeps a fast lookup map in a Cache remembering which Gateway holds each user’s phone line. If your friend’s phone is in airplane mode, the Gateway drops the message safely into an Offline Message Queue and writes it to a fast append-only Sharded Database until they reconnect.',
      'One final smart move: never shove big 40 MB voice notes or videos down the lightweight chat pipe! Just like YouTube, send media attachments out-of-band through an Upload Chunker → Object Storage → Edge CDN, and send only a tiny encrypted link through the chat socket.',
    ],
    guideTerms: [
      {
        term: 'WebSocket',
        plainMeaning:
          'A persistent two-way connection kept open between a device and a server so messages push instantaneously in either direction.',
      },
      {
        term: 'Stateful Connection',
        plainMeaning:
          'A live link pinned to one specific gateway machine, requiring a fast session directory so other servers know where to find that user.',
      },
      {
        term: 'Offline Delivery Queue',
        plainMeaning:
          'A durable waiting mailbox that safely holds messages when a recipient’s phone is offline and delivers them the moment they reconnect.',
      },
      {
        term: 'Out-of-Band Media',
        plainMeaning:
          'Uploading photos and videos through a separate file pipeline and sending just a small download link inside the chat text.',
      },
    ],
    challengeSummary:
      'Build WhatsApp for 950 req/s including 460 live chat requests, 280 account/sync requests, 120 static media downloads, 20 media attachment uploads, and 70 attacks. Run at least 2 WebSocket Gateways wired to a Queue, Sharded DB, and Monitor, offload media via Chunker + Object Storage + CDN (>= 80% chunked), and keep Uptime above 96% and Speed under 150ms within $260/hr.',
    solutionHeadline: 'Why Separating Chat Sockets From Media Keeps Messaging Instant',
    solutionParagraphs: [
      'Your WhatsApp architecture divides work cleanly right at location-aware DNS (Geo-DNS): 460 req/s of live chat stream straight into twin WebSocket Gateways (keeping even your slowest message deliveries crisp and fast), static encrypted media pulls straight from Edge CDN, and standard web logins (HTTP) plus media uploads pass through your WAF Gateway.',
      'Behind the WebSocket Gateways, your Cache acts as the lightning-fast presence and session directory (mapping each user to their current Gateway), while the Message Queue feeds a write-optimized Sharded DB so group fan-outs and offline messages never disappear.',
      'Why does WhatsApp love fast append-only Sharded databases (LSM-Trees like Cassandra or ScyllaDB) for chat? Because chat history is almost pure sequential writes sorted by time — and server-generated time-ordered IDs (Snowflake IDs) keep every conversation in exact order even when users’ phone clocks are set wrong!',
    ],
    calledOutTerms: [
      {
        term: 'WebSockets (Full-Duplex)',
        plainMeaning:
          'Long-lived connections where both client and server can push messages at any instant without repeatedly opening new HTTP requests.',
      },
      {
        term: 'Stateful vs. Stateless Gateways',
        plainMeaning:
          'WebSocket servers hold live client connections (stateful), while profile/login APIs stay stateless behind a normal Load Balancer.',
      },
      {
        term: 'Out-of-Band Media Offload',
        plainMeaning:
          'Keeping heavy encrypted photos, audio, and video blobs on Object Storage + CDN so chat sockets stay tiny and ultra-fast.',
      },
      {
        term: 'Snowflake IDs & Logical Ordering',
        plainMeaning:
          'Server-generated unique, time-sortable message IDs that keep chats in exact order without trusting messy phone clocks.',
      },
    ],
    whatsNextTeaser:
      'Chat is flying worldwide — in Boss 4 (Build Stripe), a tiny glitch isn’t just a delayed message; losing or double-charging even ONE payment is unacceptable!',
  },

  // =========================================================================
  // B4 — BUILD STRIPE
  // =========================================================================
  'boss-stripe': {
    guideHeadline: 'Boss 4: Designing Stripe (Zero-Loss Money & Exactness)',
    guideParagraphs: [
      'Social feeds and chat apps can survive a tiny hiccup — if a like count lags by two seconds, nobody panics. Payments are a totally different world. When someone clicks "Pay $100", losing that transaction or charging their card twice destroys trust instantly.',
      'That is why financial systems rely on an ACID Primary SQL Database instead of a fast Sharded NoSQL store that catches up a moment later. ACID is a bank-grade promise that every transfer succeeds completely or cancels cleanly — money can never vanish halfway between two accounts.',
      'Even better, payments require three extra safeguards. First, Idempotency Keys at your API Gateway: every checkout carries a unique receipt ID so if a merchant’s flaky Wi-Fi retries the exact same request three times, Stripe recognizes the ID and returns the first receipt instead of triple-charging!',
      'Second, Synchronous Replication copies every payment onto a backup SQL Primary BEFORE replying "Approved" so even a sudden server crash loses zero committed charges. Third, a Transactional Outbox Queue sends merchant webhooks and bank settlements safely right from the ledger — while redundant Gateways, LBs, App Servers, and an Auto-Healer survive live crashes every 9 seconds!',
    ],
    guideTerms: [
      {
        term: 'ACID Database',
        plainMeaning:
          'A strict relational database that guarantees financial transfers are all-or-nothing, accurate, and permanently saved.',
      },
      {
        term: 'Idempotency Key',
        plainMeaning:
          'A unique ID attached to each payment attempt so automatic network retries never accidentally charge a customer twice.',
      },
      {
        term: 'Synchronous Replication',
        plainMeaning:
          'Waiting until a backup database confirms it has saved the payment before telling the customer “Approved,” guaranteeing zero data loss.',
      },
      {
        term: 'Transactional Outbox',
        plainMeaning:
          'Saving a payment and its outgoing webhook notice together in one ledger transaction so receipts never go missing if a server crashes.',
      },
    ],
    challengeSummary:
      'Build Stripe to process 160 strict payments, 180 reads, 90 writes, and 120 attack requests per second while Chaos triggers Node Crashes and DDoS waves every 9 seconds. Achieve >= 99.5% ACID durability on Primary SQL DBs, >= 96% Uptime, <= 5/s leaked attacks, and wire >= 2 App Servers + SQL + Read Replica + Outbox Queue + Auto-Healer within $250/hr.',
    solutionHeadline: 'How Financial Systems Guarantee Zero Lost Dollars Under Fire',
    solutionParagraphs: [
      'Your Stripe city puts correctness and safety first without sacrificing resilience. Twin WAF/Idempotency Gateways stop the 120 req/s fraud waves at the perimeter while cross-wired Load Balancers and Tier-2 Ledger App Servers keep checkout traffic flowing even when Chaos kills a server mid-transaction.',
      'At the data tier, redundant synchronous Tier-2 SQL Primaries lock every dollar durably onto disk before confirming — hitting >= 99.5% durability — while a Read Replica absorbs merchant dashboard queries so analytics never slow down live checkouts. Meanwhile, the Outbox Queue decouples bank settlements and webhooks cleanly.',
      'Real payment platforms like Stripe also never overwrite a customer’s balance number directly; instead, they record an append-only double-entry ledger (pairing every outgoing debit with an exact incoming credit) so every single penny in company history can be audited, reconciled with banks, and verified.',
    ],
    calledOutTerms: [
      {
        term: 'ACID Transactions & Double-Entry Ledger',
        plainMeaning:
          'Atomic, all-or-nothing SQL commits paired with immutable debit/credit records so financial history can never be silently corrupted.',
      },
      {
        term: 'Idempotency Keys',
        plainMeaning:
          'Unique client-generated keys stored alongside the payment result to guarantee safely repeatable retries with zero double charges.',
      },
      {
        term: 'Synchronous Replication (Zero RPO)',
        plainMeaning:
          'Zero Recovery Point Objective — committing to a standby replica before returning success so failover loses zero paid transactions.',
      },
      {
        term: 'Transactional Outbox Pattern',
        plainMeaning:
          'Writing database state and outgoing event records in one atomic transaction, avoiding dangerous bugs where the database saves but the queue misses.',
      },
    ],
    whatsNextTeaser:
      'You have mastered video, social feeds, live chat, and bank-grade payments — now put EVERYTHING together under relentless Chaos Monkey attacks in the Final Boss: Build Netflix!',
  },

  // =========================================================================
  // B5 — BUILD NETFLIX CHAOS EMPIRE
  // =========================================================================
  'boss-netflix': {
    guideHeadline: 'Final Boss: Designing Netflix (Every Discipline Under Chaos)',
    guideParagraphs: [
      'Welcome to the capstone challenge! You are designing Netflix for 280 million global subscribers — and ALL EIGHT traffic types are hitting your city at once (1,530 req/s total!) while Chaos Monkey randomly crashes servers, triggers viral show premieres, and launches DDoS waves every 10 seconds.',
      'No single database or single lane can handle everything Netflix does. A great Staff architect isolates each workload into its own specialized plane so a problem in one area never drags down another — just like watertight compartments (bulkheads) inside a ship.',
      'Map out your lanes before you place a single building: (1) Open Connect Edge CDN + Object Storage streams 520 req/s of video straight to viewers; (2) Studio Chunker → Queue → parallel Media Transcoder encodes 70 req/s of new episodes; (3) a WebSocket Gateway handles 120 req/s of live playback sync; and (4) twin WAF Gateways block 130 req/s of attacks while routing browsing requests, viral premieres, and billing.',
      'Behind your redundant Load Balancers and Tier-3 Playback App Servers, use the right database for each job: an In-Memory Cache (like Netflix’s EVCache), Fan-Out Worker, and Sharded NoSQL DB absorb 380 reads, 110 watch-history writes, and 140 viral premiere spikes, while a strict synchronous SQL DB protects 60 req/s of subscription billing — all guarded by an Auto-Healer Monitor!',
    ],
    guideTerms: [
      {
        term: 'Cell Isolation',
        plainMeaning:
          'Dividing a huge system into independent compartments so a crash or traffic spike in one cell cannot sink the whole app.',
      },
      {
        term: 'Right Database for the Job',
        plainMeaning:
          'Using fast Sharded NoSQL for huge watch histories, strict SQL for subscription money, and Object Storage for movie files.',
      },
      {
        term: 'Graceful Degradation',
        plainMeaning:
          'If a fancy feature (like AI recommendations) wobbles during a big premiere, falling back to a cached Top-10 list so the Play button still works.',
      },
      {
        term: 'Multi-Plane Architecture',
        plainMeaning:
          'Separating video delivery, live telemetry, studio encoding, browsing APIs, and billing into cleanly wired independent lanes.',
      },
    ],
    challengeSummary:
      'Design Netflix to handle 1,530 req/s across all 8 traffic types (video streaming, catalog reads, watch history, studio uploads, live playback sync, premiere spikes, subscription billing, and DDoS waves) while Chaos Monkey fires every 10 seconds. Combine all 11 core planes plus an Auto-Healer Monitor, survive >= 1 Chaos event, and hold Uptime >= 95%, Speed <= 220ms, and Durability >= 98% within $420/hr.',
    solutionHeadline: 'From Zero to Netflix: You Think Like a Staff Architect Now',
    solutionParagraphs: [
      'Take a step back and look at the city you just built! Every single lesson from Lesson 1 onward is humming in harmony on one screen: stateless compute behind redundant Load Balancers, RAM caching, Edge CDN offloading, async chunked media transcoding, perimeter WAF defense, hybrid fan-out, real-time WebSockets, sharded NoSQL scale, strict ACID billing, and self-healing chaos resilience.',
      'Most importantly, notice WHY your Netflix empire survives Chaos Monkey. Even when a premiere spike erupts at the exact same moment a server crashes, fault isolation keeps the blast radius tiny: video keeps streaming off the Edge CDN, Billing stays locked inside its own synchronous SQL vault, and your Auto-Healer revives fallen nodes in seconds.',
      'In real life, Netflix runs this philosophy across entire cloud regions with Chaos Kong (their tool for simulating a full regional outage) — practicing evacuating whole data centers so subscribers never even notice a stutter when they press Play.',
    ],
    calledOutTerms: [
      {
        term: 'Cell Isolation (Bulkheads)',
        plainMeaning:
          'Isolating fleets and data planes into independent cells so failures stay contained instead of cascading across the entire platform.',
      },
      {
        term: 'Polyglot Persistence (CP vs. AP)',
        plainMeaning:
          'Matching each data store to its exact requirement — strong consistency (CP) for billing money, high availability (AP) for viewing bookmarks.',
      },
      {
        term: 'Circuit Breakers & Graceful Degradation',
        plainMeaning:
          'Automatically tripping a switch when a slow microservice struggles and serving a simpler fallback so core playback stays 99.99% up.',
      },
      {
        term: 'Multi-Region Active-Active',
        plainMeaning:
          'Running live capacity across multiple geographic regions simultaneously so Geo-DNS can steer traffic away from an entire downed region.',
      },
    ],
    whatsNextTeaser:
      'You conquered the entire journey from a single server to Netflix! Jump into the Architect Sandbox next to invent your own topologies, crank traffic sliders, and compare AWS, GCP, Azure, and Vercel+Supabase.',
  },

  // =========================================================================
  // SANDBOX — ARCHITECT SANDBOX
  // =========================================================================
  sandbox: {
    guideHeadline: 'Your Open System Design Workshop & Trade-Off Lab',
    guideParagraphs: [
      'Welcome to the Architect Sandbox! All 16 infrastructure building blocks are unlocked, you have a huge $9,999/hr R&D budget, and you control live traffic sliders for all 8 workload types — plus on-demand Chaos buttons and a Cloud Provider switcher (AWS, GCP, Azure, and Vercel + Supabase).',
      'Here is the golden rule seasoned Staff engineers live by: never over-engineer Day 1. Starting a brand-new idea with 16 buildings wastes time and money. Instead, start simple, measure real bottlenecks in live telemetry, and add the exact specialized piece each bottleneck calls for.',
      'Try treating this canvas like a science lab! Crank just ONE traffic slider at a time — push Freight Trucks up to watch App Servers jam, spike Celebrity traffic to see hot-key pressure, or turn up Payments to see why ACID SQL matters — and notice how clearly the metrics tell you what to build next.',
      'Flip between Cloud Providers in the top bar too: you will see that whether a company runs on AWS, Google Cloud, Azure, or Vercel + Supabase, the underlying system design principles you learned here stay 100% the same — only the brand names on the boxes change!',
    ],
    guideTerms: [
      {
        term: 'Bottleneck-Driven Design',
        plainMeaning:
          'Upgrading only the specific tier that live metrics show is slowing down or failing, rather than guessing blindly.',
      },
      {
        term: 'Trade-Offs',
        plainMeaning:
          'Every engineering choice trades one strength for another — like paying a few extra milliseconds of latency for zero-loss payment durability.',
      },
      {
        term: 'Cloud Equivalents',
        plainMeaning:
          'Real-world managed services (like AWS S3, CloudFront, SQS, and RDS) that map directly onto the core buildings in your diagram.',
      },
      {
        term: 'Architecture Grade',
        plainMeaning:
          'An overall S through F score balancing Reliability, Availability, Scalability, and Maintainability across your live system.',
      },
    ],
    challengeSummary:
      'Customize the 830 req/s default traffic mix (or design your own extreme scenario!) using all 16 unlocked buildings within your $9,999/hr lab budget. Balance Reliability and Scalability (>= 80 each), sustain >= 97% Uptime, and earn a Staff-Grade A or S score.',
    solutionHeadline: 'Thinking in Trade-Offs Like a Staff Engineer',
    solutionParagraphs: [
      'Earning an A or S grade in the Sandbox proves you are no longer memorizing diagrams — you are reasoning from first principles. Every time you spot a red building, match the workload to its natural plane, and back it up with redundancy and an Auto-Healer, your Reliability, Scalability, and Maintainability scores climb together.',
      'In real engineering reviews and interviews, the strongest answer is never "just throw Message Queues and Sharded Databases at everything." It is explaining WHY: starting with a clean stateless server and SQL database, adding Cache-Aside when reads dominate, offloading static files to a CDN, decoupling heavy uploads with queues, and sharding only when single-node writes hit their ceiling.',
      'Keep experimenting: try rebuilding your favorite real-world startup (Uber, Spotify, Shopify, or Discord) from a blank grid, trigger a sudden Region Brownout, and see if your architecture stays green!',
    ],
    calledOutTerms: [
      {
        term: 'PACELC Trade-Offs',
        plainMeaning:
          'A practical rule extending the classic CAP theorem: when networks split, choose Consistency vs. Availability; during normal operation, choose Speed vs. Consistency.',
      },
      {
        term: 'Back-of-the-Envelope Capacity Math',
        plainMeaning:
          'Quick rough estimates (like requests per second × file size) that immediately tell you whether compute, database writes, or bandwidth will break first.',
      },
      {
        term: 'Evolutionary Architecture',
        plainMeaning:
          'Growing a system step by step as real traffic demands it — avoiding premature complexity while keeping clean seams to scale later.',
      },
      {
        term: 'Observability-Driven Scaling',
        plainMeaning:
          'Using live response speed (including the slowest 1% of requests, called p99), error rates, cache hit rates, and saturation metrics to guide every upgrade with evidence.',
      },
    ],
    whatsNextTeaser:
      'Try cranking any traffic slider to maximum, firing back-to-back Chaos events, or clearing the grid to design your own startup from scratch — you have the full Staff architect toolkit now!',
  },
};

export function getLessonGuide(missionId: string): LessonGuideContent {
  return LESSON_GUIDES[missionId] ?? LESSON_GUIDES.L1;
}
