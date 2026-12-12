import { getNodeDisplayMeta } from './cloudProviders';
import { NODE_CATALOG } from './nodeCatalog';
import type {
  CityEdge,
  CityNode,
  CloudProviderId,
  MissionDefinition,
  NodeEducationEntry,
  NodeKind,
  SimulationState,
} from '../types/game';

const SOURCE_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>([
  'internet',
  'celebrity_source',
]);

const ARCHITECTURE_FLOW_ORDER: readonly NodeKind[] = [
  'dns',
  'cdn',
  'gateway',
  'load_balancer',
  'app_server',
  'ws_gateway',
  'chunker',
  'queue',
  'transcoder',
  'fanout_worker',
  'cache',
  'sql_db',
  'read_replica',
  'sharded_db',
  'object_storage',
  'monitor',
];

const NODE_NOUN_FORMS: Record<NodeKind, { singular: string; plural: string }> = {
  internet: { singular: 'Internet source', plural: 'Internet sources' },
  celebrity_source: { singular: 'Viral Celebrity source', plural: 'Viral Celebrity sources' },
  dns: { singular: 'DNS Server', plural: 'DNS Servers' },
  cdn: { singular: 'Edge CDN', plural: 'Edge CDNs' },
  gateway: { singular: 'API Gateway & Firewall', plural: 'API Gateways & Firewalls' },
  load_balancer: { singular: 'Load Balancer', plural: 'Load Balancers' },
  app_server: { singular: 'App Server', plural: 'App Servers' },
  ws_gateway: { singular: 'Live WebSocket Server', plural: 'Live WebSocket Servers' },
  chunker: { singular: 'File Splitter', plural: 'File Splitters' },
  transcoder: { singular: 'Video Encoder', plural: 'Video Encoders' },
  fanout_worker: { singular: 'Feed Worker', plural: 'Feed Workers' },
  queue: { singular: 'Message Queue', plural: 'Message Queues' },
  cache: { singular: 'Memory Cache', plural: 'Memory Caches' },
  sql_db: { singular: 'Main SQL Database', plural: 'Main SQL Databases' },
  read_replica: { singular: 'Read Replica', plural: 'Read Replicas' },
  sharded_db: { singular: 'Sharded Database', plural: 'Sharded Databases' },
  object_storage: { singular: 'Object Storage', plural: 'Object Storage vaults' },
  monitor: { singular: 'Health Monitor', plural: 'Health Monitors' },
};

function formatNodeNoun(kind: NodeKind, count: number): string {
  const forms = NODE_NOUN_FORMS[kind];
  return count === 1 ? forms.singular : forms.plural;
}

export const COMPONENT_GUIDES: Record<NodeKind, NodeEducationEntry> = {
  internet: {
    kind: 'internet',
    headline: 'Where Live User Traffic Enters',
    whatIsIt:
      'Represents everyday users on browsers, phones, payment terminals, and even abusive bots sending live requests into your app.',
    whenToUse:
      'Already placed for you in every mission as your starting point. Connect it straight into your front door—like a DNS Server, Edge CDN, API Gateway, or Load Balancer.',
    scalingRule:
      'Fixed by the mission (max 2 sources). Protect the rest of your app with an Edge CDN for files, a Firewall for attacks, and a Load Balancer for your servers.',
    maxCount: 2,
    sweetSpot: '1 entry point',
    capTitle: 'Max 2 Internet Sources Reached',
    capReason:
      'Each mission already provides the traffic sources you need — limiting to 2 Internet sources keeps your map realistic and easy to follow.',
    recommendedAlternative:
      'Use the traffic sliders in Sandbox mode, or connect your existing Internet source cleanly into DNS, Edge CDN, and API Gateway.',
  },

  celebrity_source: {
    kind: 'celebrity_source',
    headline: 'Sudden Viral Traffic from Famous Accounts',
    whatIsIt:
      'Simulates a mega-celebrity with millions of followers posting at once—causing a massive crowd rush on one popular item (a "hot key") that can crush an unprotected database.',
    whenToUse:
      'Appears in big social-media missions to test whether your Memory Cache, Message Queue, and Feed Workers can absorb huge viral spikes smoothly.',
    scalingRule:
      'Fixed by the mission (max 2 sources). Tame viral spikes using a Memory Cache, Feed Workers, and a Sharded Database instead of piling on basic SQL databases.',
    maxCount: 2,
    sweetSpot: '1 viral source',
    capTitle: 'Max 2 Viral Sources Reached',
    capReason:
      'Viral traffic sources are set by the mission to test your system under sudden crowd rushes — limiting to 2 prevents unrealistic duplicate surges.',
    recommendedAlternative:
      'Protect your databases with a Memory Cache for popular posts, a Message Queue to smooth bursts, and Feed Workers.',
  },

  dns: {
    kind: 'dns',
    headline: 'The Internet Phonebook (Global DNS)',
    whatIsIt:
      'Turns your website name (like myapp.com) into the closest healthy server address worldwide—and automatically steers users away if a region goes down.',
    whenToUse:
      'Place at the very front of public traffic so global users reach your Edge CDN and Load Balancers through the nearest healthy entry point.',
    scalingRule:
      'Sweet spot: 1 DNS Server (or 2 for automatic backup). Internet providers remember DNS answers worldwide, so you never need a big row of DNS servers.',
    maxCount: 2,
    sweetSpot: '1–2 global entries',
    capTitle: 'Max 2 DNS Servers Reached',
    capReason:
      'You never need more than 2 DNS Servers — internet providers cache DNS answers worldwide and handle millions of lookups per second. Two already gives full backup failover.',
    recommendedAlternative:
      'Connect an Edge CDN and API Gateway behind DNS to deliver files quickly and block attacks.',
  },

  cdn: {
    kind: 'cdn',
    headline: 'Fast File Delivery Near Users (Edge CDN)',
    whatIsIt:
      'Stores copies of your static files—photos, web assets, and video clips—on local servers around the world so 85–92% of file requests finish right next to the user without touching your main servers.',
    whenToUse:
      'Whenever your app serves images, website files, or streaming video. An Edge CDN is the fastest way to speed up load times and take huge pressure off your App Servers.',
    scalingRule:
      'Sweet spot: 1 Edge CDN (or 2 for multi-CDN backup at Netflix/YouTube scale). Always connect Object Storage behind it to hold the master files.',
    maxCount: 2,
    sweetSpot: '1–2 edge networks',
    capTitle: 'Max 2 Edge CDNs Reached',
    capReason:
      'One global Edge CDN already spans hundreds of local cities worldwide (2 adds backup failover). Adding more splits your cached copies across too many networks and lowers hit rates.',
    recommendedAlternative:
      'Upgrade your Edge CDN tier for a higher hit rate, or connect Object Storage behind it to hold the original files.',
  },

  gateway: {
    kind: 'gateway',
    headline: 'Front-Door Security, Firewall & Speed Limits (API Gateway)',
    whatIsIt:
      'Works like a security guard at your front door: checks logins, slows down greedy callers (rate limiting), blocks attack floods (WAF), and stops accidental duplicate payments.',
    whenToUse:
      'Put this in front of every public API—especially when facing bot attacks (DDoS), spammy traffic bursts, or payments that must never be charged twice.',
    scalingRule:
      'Sweet spot: 1–2 API Gateways (max 3). Switch its rate-limit mode or upgrade its tier instead of stacking extra gateways in a line.',
    maxCount: 3,
    sweetSpot: '1–2 security gates',
    capTitle: 'Max 3 API Gateways Reached',
    capReason:
      'Just 1–2 managed API Gateways already filter millions of requests per second at the front door. Stacking more gateways only adds extra wait time and cost without blocking more attacks.',
    recommendedAlternative:
      'Switch to Rolling Window mode for tighter burst & duplicate-payment protection, upgrade its tier, or put an Edge CDN in front for static files.',
    configField: 'gatewayMode',
    variantGroupLabel: 'Traffic Limit Style (Rate Limiter)',
    defaultVariant: 'token-bucket',
    variants: [
      {
        value: 'token-bucket',
        label: 'Token Bucket (Allows Quick Bursts)',
        shortTag: 'TOKEN',
        summary:
          'Gives each user a small bucket of request tickets that refills at a steady pace. Natural quick bursts of clicks sail right through, while non-stop floods get turned away.',
        pros: [
          'Uses tiny amounts of memory to track millions of users',
          'Lets real humans click rapidly in short bursts without false blocks',
          'Super fast front-door check with almost zero added delay',
        ],
        cons: [
          'Can let a brief double-sized burst slip through right as tickets refill',
          'Slightly looser spike control than a rolling window',
          'Takes tuning to pick the right bucket size and refill speed',
        ],
        bestFor:
          'Everyday web & mobile APIs with natural short user bursts',
        simEffect: 'Burst-friendly rate limits · standard speed · strong attack blocking',
      },
      {
        value: 'sliding-window',
        label: 'Rolling Window + Duplicate Guard (Sliding Window)',
        shortTag: 'SLIDING',
        summary:
          'Continuously tracks each caller’s recent request pace across a smooth rolling window so sudden edge spikes cannot sneak past, while blocking accidental duplicate payment retries (idempotency).',
        pros: [
          'Eliminates sneaky boundary spikes completely—no double-burst loopholes',
          'Tighter bot blocking and built-in duplicate payment protection',
          'Keeps traffic reaching your database smooth and steady',
        ],
        cons: [
          'Tracks slightly more recent activity per active user',
          'Adds a tiny +2ms security check compared to Token Bucket',
          'More likely to slow down real users who send sudden bursts',
        ],
        bestFor:
          'Payment systems like Stripe, heavy attack defense, strict API limits',
        simEffect: 'Stricter attack blocking + duplicate-payment guard · +2ms check time',
      },
    ],
  },

  load_balancer: {
    kind: 'load_balancer',
    headline: 'Traffic Cop for Your Servers (Load Balancer)',
    whatIsIt:
      'Acts like a restaurant host standing at the door: checks which servers are healthy, spreads incoming requests evenly across them, and skips any server that crashes.',
    whenToUse:
      'Use anytime you run 2 or more App Servers so traffic spreads out smoothly, a single crash never takes your app offline, and you can send different requests to specialist servers.',
    scalingRule:
      'Sweet spot: 1 Load Balancer (or 2 for automatic backup). Never stack 4+ Load Balancers—add more App Servers behind it instead.',
    maxCount: 3,
    sweetSpot: '1–2 traffic cops',
    capTitle: 'Max 3 Load Balancers Reached',
    capReason:
      'A single managed Load Balancer already handles massive traffic (2 gives automatic backup failover). Adding more only adds extra wait hops and hourly bills with zero scaling gain.',
    recommendedAlternative:
      'Add more App Servers behind your Load Balancer, or switch to Fast Network mode (L4) for higher raw speed.',
    configField: 'lbMode',
    variantGroupLabel: 'Routing Style (Smart Web vs Raw Speed)',
    defaultVariant: 'l7-application',
    variants: [
      {
        value: 'l7-application',
        label: 'Application Load Balancer (L7 · Smart URL Routing)',
        shortTag: 'L7 WEB',
        summary:
          'Reads each request’s web address (like /upload, /api, or /video) and sends it to the right specialist team—perfect when one front door serves many features.',
        pros: [
          'Smartly sends /upload, /api, and /static to different backend servers',
          'Handles secure HTTPS encryption and login cookies out of the box',
          'Great fit for modern web APIs and microservices',
        ],
        cons: [
          'Uses a bit more CPU reading web addresses and headers',
          'Adds about +4ms wait time compared to a raw Network Load Balancer',
          'Lower raw simultaneous connection ceiling than Network mode (L4)',
        ],
        bestFor: 'Web apps, multi-route APIs, and splitting uploads from regular traffic',
        simEffect: 'Smart URL & traffic routing · 1.0x capacity · standard speed',
      },
      {
        value: 'l4-network',
        label: 'Network Load Balancer (L4 · Raw Wire Speed)',
        shortTag: 'L4 FAST',
        summary:
          'Forwards raw network connections straight through without opening web URLs or headers—delivering blazing speed and massive numbers of open live connections.',
        pros: [
          'Handles 55% more raw traffic per second at ultra-fast wire speed',
          'Saves 3ms per request by skipping web header inspection',
          'Built for millions of long-lived chat and gaming connections',
        ],
        cons: [
          'Cannot read URLs, cookies, or web headers to route smartly',
          'Cannot separate /upload from /api traffic on its own',
          'No built-in web firewall rules or cookie-based sticky sessions',
        ],
        bestFor: 'Live chat apps (WhatsApp WebSockets), gaming, ultra-high-speed forwarding',
        simEffect: '+55% raw traffic capacity · 3ms faster · simple connection forwarding',
      },
    ],
  },

  app_server: {
    kind: 'app_server',
    headline: 'Web & App Server (Runs Your Code)',
    whatIsIt:
      'Runs your website logic, checks user logins, and talks to your cache and database. Because it saves no personal data locally ("stateless"), every server is interchangeable—so you can easily add more.',
    whenToUse:
      'Every dynamic app needs App Servers behind a Load Balancer. Run at least 2 so one crash never causes downtime, and keep giant raw video uploads away from this tier.',
    scalingRule:
      'Sweet spot: 2–5 App Servers (max 8). Before spamming 8+ servers, upgrade existing ones to Tier 2/3 or add a Memory Cache and Edge CDN to cut repeat work.',
    maxCount: 8,
    sweetSpot: '2–5 servers',
    capTitle: 'Max 8 App Servers Reached',
    capReason:
      'Before adding more than 8 App Servers, upgrade your existing servers to Tier 2/3 or add a Memory Cache and Edge CDN — otherwise you are paying for extra servers while waiting on a slow database!',
    recommendedAlternative:
      'Upgrade your existing App Servers to Tier 2/3, add a Memory Cache or Edge CDN to absorb repeat reads, or offload heavy jobs to a Message Queue.',
    configField: 'computeMode',
    variantGroupLabel: 'Server Style (Always-On vs On-Demand)',
    defaultVariant: 'containers',
    variants: [
      {
        value: 'containers',
        label: 'Always-On Containers (ECS / Cloud Run)',
        shortTag: 'CONTAINERS',
        summary:
          'Dedicated servers kept warm and ready 24/7 behind your Load Balancer—delivering smooth, steady speed with zero wake-up lag and healthy database connection pools.',
        pros: [
          'Consistent, predictable speed with no wake-up delays (cold starts)',
          'Keeps steady, reusable connections open to your database and cache',
          'Best value when your app handles steady traffic all day long',
        ],
        cons: [
          'You still pay the hourly bill during quiet overnight hours',
          'Spinning up extra containers takes 15–60 seconds during sudden surges',
          'Needs occasional right-sizing as your user traffic grows',
        ],
        bestFor: 'Busy everyday APIs, fast checkout flows, steady production traffic',
        simEffect: 'Steady speed · no wake-up delays · standard hourly cost',
      },
      {
        value: 'serverless',
        label: 'On-Demand Serverless (Lambda / Functions)',
        shortTag: 'SERVERLESS',
        summary:
          'Code that wakes up automatically whenever requests arrive and turns off when quiet—cutting idle bills in slow hours, with an occasional tiny wake-up delay (cold start).',
        pros: [
          '20% lower hourly cost with instant burst scaling when traffic jumps',
          'Zero server maintenance or manual warm-up required',
          'Great for unpredictable apps that swing from quiet to busy',
        ],
        cons: [
          'Occasional +6ms wake-up delay (cold start) on sudden spikes',
          'Huge traffic bursts can open too many connections to a SQL database',
          'Time limits make it a poor fit for long-running background jobs',
        ],
        bestFor: 'Spiky consumer apps, webhooks, intermittent bursts, tight budgets',
        simEffect: '20% lower hourly cost · instant burst headroom · +6ms wake-up lag',
      },
    ],
  },

  ws_gateway: {
    kind: 'ws_gateway',
    headline: 'Always-Open Live Connection Server (WebSocket)',
    whatIsIt:
      'Keeps tens of thousands of live two-way pipes open to users’ phones and browsers so chat messages, online status, and live alerts arrive instantly without refreshing.',
    whenToUse:
      'Whenever your app needs instant two-way updates—like WhatsApp chat, live notifications, or multiplayer games. Put a fast Network Load Balancer (L4) in front and a Message Queue + Cache behind.',
    scalingRule:
      'Sweet spot: 1–3 WebSocket Servers (max 4). Keep them focused on holding live connections—let your Message Queue and Sharded Database handle message delivery and storage.',
    maxCount: 4,
    sweetSpot: '1–3 live hubs',
    capTitle: 'Max 4 WebSocket Servers Reached',
    capReason:
      'Each WebSocket Server already holds hundreds of thousands of live open connections. Adding more than 4 splits users across too many hubs without speeding up message delivery.',
    recommendedAlternative:
      'Switch your Load Balancer to Fast Network mode (L4), upgrade the server tier, or buffer messages through an Event Log Message Queue.',
  },

  chunker: {
    kind: 'chunker',
    headline: 'Large File & Video Upload Splitter (Chunker)',
    whatIsIt:
      'Catches giant uploads—like 4K videos or huge backups ("freight trucks")—and slices them into small, resumable pieces so they never jam your App Servers or restart from 0% on spotty Wi-Fi.',
    whenToUse:
      'Whenever users upload big videos or binary files (YouTube, cloud storage, chat media). Send heavy uploads here, then forward the pieces to Object Storage and a Message Queue.',
    scalingRule:
      'Sweet spot: 1–2 File Splitters (max 4). Always pair with Object Storage, a Message Queue, and Video Encoders so pieces process in parallel.',
    maxCount: 4,
    sweetSpot: '1–2 splitters',
    capTitle: 'Max 4 File Splitters Reached',
    capReason:
      'Just 1–2 File Splitters already slice huge upload streams at full speed. Adding more splitters will not unblock slow downstream Video Encoders or missing queues.',
    recommendedAlternative:
      'Upgrade your File Splitter tier, switch to Smart Video Frame (GOP) mode, or scale your Message Queue and Video Encoders.',
    configField: 'chunkMode',
    variantGroupLabel: 'Splitting Method (General Files vs Video)',
    defaultVariant: 'multipart-tus',
    variants: [
      {
        value: 'multipart-tus',
        label: 'Resumable File Parts (Multipart / TUS)',
        shortTag: 'RESUMABLE',
        summary:
          'Cuts any large file into neat equal-sized slices (like 10MB parts) uploaded in parallel—so if a phone loses signal halfway, it resumes from the last piece instead of restarting at 0%.',
        pros: [
          'Works universally for any large file—videos, photos, ZIPs, and backups',
          'Resumes cleanly over shaky mobile connections without starting over',
          'Streams slices straight into cloud Object Storage (S3/GCS)',
        ],
        cons: [
          'Slices purely by file size, ignoring clean video keyframe points',
          'Video encoders must re-align slices before converting them',
          'Needs cleanup rules to delete abandoned half-finished uploads',
        ],
        bestFor: 'Cloud drives, chat media attachments, reliable mobile uploads',
        simEffect: 'Resumable equal-size file splitting · works for any large file',
      },
      {
        value: 'gop-video',
        label: 'Smart Video Frame Splitter (GOP Segments)',
        shortTag: 'VIDEO GOP',
        summary:
          'Cuts raw video uploads cleanly on keyframe boundaries (Group of Pictures / GOP) so every clip can be encoded independently by many Video Encoders at the exact same time.',
        pros: [
          'Lets dozens of Video Encoders process one video in parallel (+25% faster)',
          'Cuts how long YouTube/Netflix creators wait before a video goes live',
          'Produces ready-to-stream segments for smooth playback on any screen',
        ],
        cons: [
          'More complex than slicing raw bytes—must inspect video structure',
          'Uses a bit more CPU finding video keyframes during upload',
          'Only built for video files, not PDFs or general archives',
        ],
        bestFor: 'YouTube & Netflix 4K uploads and fast parallel video pipelines',
        simEffect: '+25% faster parallel video encoding · streaming-ready clips',
      },
    ],
  },

  transcoder: {
    kind: 'transcoder',
    headline: 'Background Video Converter (Media Transcoder)',
    whatIsIt:
      'Heavy-duty background workers that pull raw uploaded video pieces from a Message Queue and convert them into smooth 4K, 1080p, 720p, and mobile-friendly streaming sizes (HLS/DASH) for Object Storage and CDN.',
    whenToUse:
      'Place behind a File Splitter and Message Queue whenever your app processes user videos (YouTube, Reels, Netflix).',
    scalingRule:
      'Sweet spot: 1–3 Video Encoders (max 4). Always put a Message Queue in front so sudden upload rushes wait safely in line instead of overloading workers.',
    maxCount: 4,
    sweetSpot: '1–3 encoder pools',
    capTitle: 'Max 4 Video Encoders Reached',
    capReason:
      'Video encoding machines (especially GPUs) are expensive! Upgrade existing encoders or switch your File Splitter to Smart Video Frame (GOP) mode for faster parallel work first.',
    recommendedAlternative:
      'Upgrade your Video Encoder tier, switch your File Splitter to Smart Video Frame (GOP) mode, or add a Message Queue buffer in front.',
  },

  fanout_worker: {
    kind: 'fanout_worker',
    headline: 'Social Feed Builder (Hybrid Fan-Out Worker)',
    whatIsIt:
      'Solves the famous "celebrity problem": pre-builds home feeds in the background for everyday users, while blending mega-celebrity posts at read time so one famous post never triggers 10 million database writes.',
    whenToUse:
      'Whenever viral celebrity posts or busy social feeds cause hot-item traffic storms and database meltdowns (Meta, X/Twitter, Instagram).',
    scalingRule:
      'Sweet spot: 1–2 Feed Workers (max 4). Place a Message Queue in front to smooth surges and a Memory Cache behind to hold hot celebrity posts.',
    maxCount: 4,
    sweetSpot: '1–2 worker pools',
    capTitle: 'Max 4 Feed Workers Reached',
    capReason:
      'Adding more than 4 Feed Workers rarely fixes viral slowdowns — if traffic is still choking, the real bottleneck is uncached popular posts or a missing Message Queue buffer.',
    recommendedAlternative:
      'Add a Memory Cache for viral celebrity posts, switch your Message Queue to Replayable Event Log mode, or upgrade your worker tier.',
  },

  queue: {
    kind: 'queue',
    headline: 'Background Waiting Line (Message Queue)',
    whatIsIt:
      'A safe waiting line between fast user requests and slower background workers. It catches sudden traffic spikes so users get an instant response while heavy work finishes smoothly behind the scenes.',
    whenToUse:
      'Use for any job that does not need to finish before the screen loads—video encoding, social feed updates, payment receipts, or smoothing sudden write bursts.',
    scalingRule:
      'Sweet spot: 1–2 Message Queues (max 4). If jobs pile up, add more downstream workers (like Video Encoders or Feed Workers) instead of extra queues.',
    maxCount: 4,
    sweetSpot: '1–2 queues',
    capTitle: 'Max 4 Message Queues Reached',
    capReason:
      'Just 1–2 Message Queues already buffer hundreds of thousands of background jobs per second. Adding more splits your work across too many separate lines.',
    recommendedAlternative:
      'Switch to Replayable Event Log (Kafka) mode for +30% buffer & throughput, upgrade the queue tier, or add more downstream workers.',
    configField: 'queueMode',
    variantGroupLabel: 'Queue Style (Job List vs Replayable Log)',
    defaultVariant: 'task-queue',
    variants: [
      {
        value: 'task-queue',
        label: 'Simple Job Queue (SQS / RabbitMQ)',
        shortTag: 'JOB QUEUE',
        summary:
          'Works like a shared ticket board: workers grab the next waiting job, finish it, and cross it off. Broken jobs move automatically to a side pile (Dead-Letter Queue) so they never block others.',
        pros: [
          'Super easy to add more workers—each simply grabs the next job in line',
          'Automatically sets aside broken jobs (Dead-Letter Queue) to fix later',
          'Minimal setup and tuning for everyday background workers',
        ],
        cons: [
          'Once a job is completed, it disappears—you cannot replay past history',
          'Jobs can finish slightly out of exact arrival order',
          'Harder to share the exact same event stream across several separate teams',
        ],
        bestFor: 'Video encoding jobs, email/push alerts, background payment webhooks',
        simEffect: 'Standard queue speed · automatic retries & broken-job isolation',
      },
      {
        value: 'event-log',
        label: 'Replayable Event Log (Kafka / Kinesis)',
        shortTag: 'EVENT LOG',
        summary:
          'Writes every event in strict order to disk like a permanent journal. Multiple independent teams can read the same stream at their own pace—or rewind and replay history anytime.',
        pros: [
          '+30% larger buffer and higher speed using sequential disk writes',
          'Multiple independent services can read the same stream simultaneously',
          'Keeps ordered history so you can rewind and recover from bugs',
        ],
        cons: [
          'Parallel speed is limited by how many lanes (partitions) you create',
          'Adding or removing workers can cause brief rebalancing pauses',
          'Retrying a single failed item takes extra setup compared to a job queue',
        ],
        bestFor: 'Live chat streams, social feed fan-out, high-volume event backbones',
        simEffect: '+30% buffer & throughput · ordered, replayable event history',
      },
    ],
  },

  cache: {
    kind: 'cache',
    headline: 'Lightning-Fast Short-Term Memory (Redis / Valkey)',
    whatIsIt:
      'Keeps your most popular data in ultra-fast computer memory (RAM) right in front of your database—answering 75–90% of repeat reads in a few milliseconds so your database stays calm.',
    whenToUse:
      'Whenever your database gets hammered by repeat reads, wait times start rising, or viral celebrity posts threaten to flood your database.',
    scalingRule:
      'Sweet spot: 1–2 Cache clusters (max 4). Upgrade your tier or tune the caching strategy instead of scattering 5+ separate caches.',
    maxCount: 4,
    sweetSpot: '1–2 clusters',
    capTitle: 'Max 4 Memory Caches Reached',
    capReason:
      'Just 1–2 Redis/Valkey Memory Caches already serve 100,000+ lookups per second. Spreading data across too many separate caches lowers hit rates and makes keeping data fresh much harder.',
    recommendedAlternative:
      'Upgrade your existing Memory Cache tier, switch caching strategies, or offload static files to an Edge CDN.',
    configField: 'cacheStrategy',
    variantGroupLabel: 'How Data Enters the Cache (Strategy)',
    defaultVariant: 'cache-aside',
    variants: [
      {
        value: 'cache-aside',
        label: 'Load on Demand (Cache-Aside)',
        shortTag: 'ON DEMAND',
        summary:
          'Your app checks the cache first; if the item is missing, it reads from the database and saves a copy in memory for next time. Only data people actually ask for uses RAM.',
        pros: [
          'Safe fallback: if the cache restarts, your app keeps running via the database',
          'Saves expensive RAM by only caching items users actually request',
          'The simplest, most popular caching pattern for general web apps',
        ],
        cons: [
          'The very first lookup for an uncached item takes an extra trip to the database',
          'Data can stay briefly out of date until its timer expires (TTL)',
          'When a super-popular item expires, many requests can rush the database at once',
        ],
        bestFor: 'General web APIs, user profiles, timelines, read-heavy apps',
        simEffect: 'Balanced hit rate · fastest response · graceful database fallback',
      },
      {
        value: 'write-through',
        label: 'Update Both Together (Write-Through)',
        shortTag: 'W-THRU',
        summary:
          'Every time your app saves data, it updates both the cache and the database together—keeping newly saved records warm and immediately fresh for the very next read.',
        pros: [
          'Almost zero out-of-date reads right after someone saves an update',
          '+1% higher hit rate because new items start out warm in memory',
          'Avoids slow cold-miss delays on brand-new posts or records',
        ],
        cons: [
          'Saves take +3ms longer waiting for both cache and database to confirm',
          'Spends RAM caching items that might be saved once and never read again',
          'Cache outages can stall writes unless a direct database bypass exists',
        ],
        bestFor: 'Live feeds, leaderboards, sessions, frequently updated user state',
        simEffect: '+1% hit rate · +3ms write time · freshest data right after saves',
      },
      {
        value: 'read-through',
        label: 'Smart Auto-Loader (Read-Through)',
        shortTag: 'R-THRU',
        summary:
          'The cache fetches missing items from your database automatically and merges duplicate requests together (singleflight)—so even if 1,000 users ask at once, only 1 database query fires.',
        pros: [
          'Highest hit rate (+1.5%) while keeping your application code cleaner',
          'Merges identical misses to protect your database from viral crowd rushes',
          'Keeps expiration and loading rules neatly in one place',
        ],
        cons: [
          'Needs a cache loader plugin that understands your database tables',
          'The very first cold read still waits for the database fetch',
          'Database lookup errors are tucked behind the cache, making debugging trickier',
        ],
        bestFor: 'Busy product catalogs, viral celebrity posts, high-traffic read services',
        simEffect: '+1.5% hit rate · stops viral crowd rushes · standard speed',
      },
    ],
  },

  sql_db: {
    kind: 'sql_db',
    headline: 'Main SQL Database (Strict & Accurate Records)',
    whatIsIt:
      'Your official record book guaranteeing strict accuracy (ACID transactions) with a durable change log—so payments, bank balances, and orders are never lost, half-saved, or double-counted.',
    whenToUse:
      'Whenever strict accuracy beats raw horizontal write scale: Stripe payments, financial ledgers, ticket bookings, inventory locks, and core user accounts.',
    scalingRule:
      'Sweet spot: 1 Main Database (or 2 for hot-standby backup). Scale reads with a Memory Cache and Read Replicas, or switch to a Sharded Database for huge write volume.',
    maxCount: 2,
    sweetSpot: '1 main (2 for backup)',
    capTitle: 'Max 2 Main SQL Databases Reached',
    capReason:
      'You cannot speed up a Main SQL Database just by stacking more copies — letting multiple leaders accept writes at once causes conflicting data ("split-brain")!',
    recommendedAlternative:
      'Add Read Replicas (up to 8) for extra reads, a Memory Cache for popular items, or a Sharded Database for massive write traffic.',
    configField: 'storageEngine',
    variantGroupLabel: 'Disk Storage Engine (Fast Reads vs Fast Writes)',
    defaultVariant: 'b-tree',
    variants: [
      {
        value: 'b-tree',
        label: 'B-Tree (Fast Reads & Strict Locks · Postgres/MySQL)',
        shortTag: 'B-TREE',
        summary:
          'Stores records like a neatly indexed book on disk so looking up single rows or sorted ranges is super fast and predictable, with clean row-level safety locks for payments.',
        pros: [
          'Fastest, most predictable speed for point lookups and sorted range searches',
          'Clean row-by-row locking for strict financial transactions (ACID)',
          'No sudden background file-merging pauses slowing down reads',
        ],
        cons: [
          'Updating scattered pages on disk creates extra write wear',
          'Lower maximum write ceiling than append-only LSM-Tree engines',
          'Heavy random inserts can split pages and fragment storage over time',
        ],
        bestFor: 'Payments like Stripe, bookings, everyday live checkout apps (OLTP)',
        simEffect: 'Fastest reads · rock-solid transaction locks · 1.0x write speed',
      },
      {
        value: 'lsm-tree',
        label: 'LSM-Tree (Fast Heavy Writes · RocksDB)',
        shortTag: 'LSM-TREE',
        summary:
          'Jots incoming writes into memory first and appends them in big sequential batches to disk—delivering much higher write speed while tidying older files in the background.',
        pros: [
          '+35% higher sustained write speed for heavy save and payment bursts',
          'Writes smoothly in order and compresses data tightly on disk',
          'Absorbs big write surges without random disk slowdowns',
        ],
        cons: [
          '+15% slower reads because lookups may check several recent file layers',
          'Background file tidying (compaction) can borrow disk speed under heavy load',
          'Needs quick shortcut indexes (Bloom filters) to skip empty checks',
        ],
        bestFor: 'Write-heavy activity logs, high-speed ledgers, sensor & analytics data',
        simEffect: '+35% write capacity · +15% slower reads',
      },
    ],
  },

  read_replica: {
    kind: 'read_replica',
    headline: 'Read-Only Database Copy (Read Replica)',
    whatIsIt:
      'A read-only copy of your Main SQL Database that stays synced in the background by streaming its change log (WAL). It takes heavy read queries off your main database, with a tiny sync delay (replication lag) so brand-new edits can take a split second to show up.',
    whenToUse:
      'When users read way more than they write (10x–100x more reads) and your Main SQL Database is maxed out. Send read lookups here while keeping all writes on your Main SQL Database.',
    scalingRule:
      'Sweet spot: 1–5 Read Replicas (hard max 8). Pair with a Memory Cache for popular reads so your Main Database never gets bogged down syncing too many copies.',
    maxCount: 8,
    sweetSpot: '1–5 (max 8)',
    capTitle: 'Max 8 Read Replicas Reached',
    capReason:
      'Adding more than 8 Read Replicas overloads your main database with sync work (streaming its WAL/binlog to every follower), spikes replication lag, and stops giving much extra read speed.',
    recommendedAlternative:
      'Add a Memory Cache (Redis/Valkey) to answer 80%+ of repeat reads from memory, or switch to a Sharded Database!',
  },

  sharded_db: {
    kind: 'sharded_db',
    headline: 'Multi-Machine Split Database (Sharded NoSQL)',
    whatIsIt:
      'Splits your data and incoming writes across several independent database machines ("shards")—letting you store far more data and handle way more writes per second than one SQL server ever could.',
    whenToUse:
      'When write traffic or total data outgrows one Main SQL Database—ideal for chat messages, social posts, video metadata, and huge high-speed datasets.',
    scalingRule:
      'Sweet spot: 1–3 Sharded clusters (max 4). Increase the Shard Count inside your existing cluster before spinning up extra separate clusters.',
    maxCount: 4,
    sweetSpot: '1–3 clusters',
    capTitle: 'Max 4 Sharded Databases Reached',
    capReason:
      'A single Sharded Database already divides work across many internal shards. Creating more than 4 separate clusters makes queries messy and drives up management overhead.',
    recommendedAlternative:
      'Increase Shard Count in the inspector, upgrade the cluster tier, or add a Memory Cache and Feed Workers to stop one shard from overheating.',
    configField: 'shardMode',
    variantGroupLabel: 'How Data Is Divided (Partitioning)',
    defaultVariant: 'consistent-hash',
    variants: [
      {
        value: 'consistent-hash',
        label: 'Even Hash Spread (Consistent Hashing)',
        shortTag: 'HASH RING',
        summary:
          'Scrambles each item’s ID onto a ring to spread writes evenly across every machine—and when you add or remove a shard, only a small slice of data has to move.',
        pros: [
          'Spreads write traffic evenly across every shard automatically',
          'Adding or removing shards moves minimal data instead of reshuffling everything',
          'Stops brand-new timestamps from piling onto one single machine',
        ],
        cons: [
          'Sorted date-range searches have to ask every shard and combine results',
          'One viral mega-celebrity item still needs a Memory Cache to stay cool',
          'Routers must stay in sync on which shard owns which slice',
        ],
        bestFor: 'WhatsApp chat history, social posts, huge key-value stores (DynamoDB/Cassandra)',
        simEffect: 'Even shard load · +15% viral hot-key protection · smooth scaling',
      },
      {
        value: 'key-range',
        label: 'Sorted Ranges (Key-Range Partitioning)',
        shortTag: 'KEY RANGE',
        summary:
          'Keeps items in alphabetical or time order across shards (like A–F on Machine 1, G–M on Machine 2), so sorted lists and date-range lookups hit just one machine at top speed.',
        pros: [
          'Blazing-fast sorted lists, history pages, and date-range searches (-15% read time)',
          'Clean prefix searches and ordered pagination from a single shard',
          'Can automatically split any range that grows too large',
        ],
        cons: [
          'High risk of a "hot shard" when all new saves land on today’s date range',
          'Uneven traffic can max out one shard while neighboring shards sit idle',
          'Needs smart keys (like Account ID + Date) to keep load balanced',
        ],
        bestFor: 'Time-series logs, ordered event histories, alphabetical product catalogs',
        simEffect: '15% faster range reads · higher risk of one shard overheating',
      },
    ],
  },

  object_storage: {
    kind: 'object_storage',
    headline: 'Cloud Vault for Big Files (Object Storage)',
    whatIsIt:
      'Practically unlimited, ultra-safe cloud storage built for big files—uploaded videos, photos, backups, and website assets—that serves as the home base behind your Edge CDN.',
    whenToUse:
      'For any large file, image, or media chunk. Never stuff giant files inside a SQL database—keep the file here and store only its web link in your database.',
    scalingRule:
      'Sweet spot: 1–2 vaults (max 3). Always put an Edge CDN in front for fast global downloads and a File Splitter upstream for massive uploads.',
    maxCount: 3,
    sweetSpot: '1–2 vaults',
    capTitle: 'Max 3 Object Storage Vaults Reached',
    capReason:
      'Cloud Object Storage scales almost infinitely per region (2 already covers cross-region backup). Adding more buckets raises your bill with zero speed gain.',
    recommendedAlternative:
      'Put an Edge CDN in front to serve 90% of downloads closer to users, or place a File Splitter upstream for massive uploads.',
  },

  monitor: {
    kind: 'monitor',
    headline: 'System Watchdog & Auto-Repair (Observability)',
    whatIsIt:
      'Watches speed, errors, and server health across your entire map—spotting crashed buildings right away and automatically repairing them during outages so your app stays online.',
    whenToUse:
      'Essential in high-uptime and Chaos Drill missions where fast recovery time (MTTR) keeps uptime above 99.9%. Works anywhere on the map without needing any wires.',
    scalingRule:
      'Sweet spot: 1 Health Monitor (or 2 for backup). Spend the rest of your budget removing single points of failure like solo Load Balancers and App Servers.',
    maxCount: 2,
    sweetSpot: '1–2 watchdogs',
    capTitle: 'Max 2 Health Monitors Reached',
    capReason:
      'A single Health Monitor already watches and auto-repairs your entire map (2 gives backup coverage). Invest the rest of your budget in backup App Servers and database copies instead.',
    recommendedAlternative:
      'Eliminate single points of failure (SPOFs) by adding backup Load Balancers, App Servers, or Read Replicas.',
  },
};

export interface FleetRecommendation {
  kind: NodeKind;
  name: string;
  shortName: string;
  accentColor: string;
  expectedCount: number;
  currentCount: number;
  maxCount: number;
  sweetSpot: string;
  status: 'needed' | 'met' | 'over' | 'capped';
}

export function getMissionFleetPlan(
  mission: MissionDefinition,
  nodes: CityNode[]
): FleetRecommendation[] {
  const expectedCounts = new Map<NodeKind, number>();
  for (const spec of mission.referenceBlueprint.nodes) {
    if (SOURCE_KINDS.has(spec.kind)) continue;
    expectedCounts.set(spec.kind, (expectedCounts.get(spec.kind) ?? 0) + 1);
  }

  const currentCounts = new Map<NodeKind, number>();
  for (const node of nodes) {
    if (SOURCE_KINDS.has(node.kind)) continue;
    currentCounts.set(node.kind, (currentCounts.get(node.kind) ?? 0) + 1);
  }

  const unlockedSet = new Set<NodeKind>(mission.unlockedKinds);
  const plan: FleetRecommendation[] = [];

  for (const kind of ARCHITECTURE_FLOW_ORDER) {
    const expectedCount = expectedCounts.get(kind) ?? 0;
    const currentCount = currentCounts.get(kind) ?? 0;
    const isRelevant =
      expectedCount > 0 || (currentCount > 0 && unlockedSet.has(kind));

    if (!isRelevant) continue;

    const catalog = NODE_CATALOG[kind];
    const guide = COMPONENT_GUIDES[kind];
    const maxCount = guide.maxCount;

    let status: FleetRecommendation['status'];
    if (currentCount >= maxCount) {
      status = 'capped';
    } else if (currentCount < expectedCount) {
      status = 'needed';
    } else if (currentCount <= Math.max(expectedCount + 1, expectedCount)) {
      status = 'met';
    } else {
      status = 'over';
    }

    plan.push({
      kind,
      name: catalog.name,
      shortName: catalog.shortName,
      accentColor: catalog.accentColor,
      expectedCount,
      currentCount,
      maxCount,
      sweetSpot: guide.sweetSpot,
      status,
    });
  }

  return plan;
}

export function getNextStepAdvice(
  mission: MissionDefinition,
  nodes: CityNode[],
  edges: CityEdge[]
): {
  stepLabel: string;
  actionText: string;
  targetKind: NodeKind | null;
  allFleetPlaced: boolean;
} {
  const plan = getMissionFleetPlan(mission, nodes);
  const expectedItems = plan.filter(
    (item) =>
      item.expectedCount > 0 && !(mission.id === 'L1' && item.kind === 'dns')
  );
  const totalSteps = Math.max(1, expectedItems.length + 1);
  const metCount = expectedItems.filter(
    (item) => item.currentCount >= item.expectedCount
  ).length;
  const nextNeeded = expectedItems.find(
    (item) => item.currentCount < item.expectedCount
  );

  if (nextNeeded) {
    const missing = nextNeeded.expectedCount - nextNeeded.currentCount;
    const noun = formatNodeNoun(nextNeeded.kind, missing);
    const stepNumber = Math.min(totalSteps - 1, metCount + 1);
    const moreSegment =
      missing > 1 || nextNeeded.currentCount > 0 ? ' more' : '';

    return {
      stepLabel: `Step ${stepNumber}/${totalSteps}`,
      actionText: `Place ${missing}${moreSegment} ${noun} (${nextNeeded.currentCount}/${nextNeeded.expectedCount} suggested · max ${nextNeeded.maxCount})`,
      targetKind: nextNeeded.kind,
      allFleetPlaced: false,
    };
  }

  const connectedNodeIds = new Set<string>();
  let activeEdgeCount = 0;
  for (const edge of edges) {
    if (edge.severed) continue;
    activeEdgeCount += 1;
    connectedNodeIds.add(edge.from);
    connectedNodeIds.add(edge.to);
  }

  const unwiredCount = nodes.filter(
    (node) => node.kind !== 'monitor' && !connectedNodeIds.has(node.id)
  ).length;
  const expectedEdgeCount = mission.referenceBlueprint.edges.length;

  let actionText: string;
  if (unwiredCount > 0) {
    actionText = `Connect your buildings left → right with W (${unwiredCount} unconnected building${unwiredCount === 1 ? '' : 's'} left)`;
  } else if (activeEdgeCount < expectedEdgeCount) {
    actionText =
      'Connect your buildings left → right with W (or check any red bottlenecks)';
  } else {
    actionText =
      'Connect your buildings left → right with W (or fix bottlenecks, switch modes & upgrade tiers)';
  }

  return {
    stepLabel: `Step ${totalSteps}/${totalSteps}`,
    actionText,
    targetKind: null,
    allFleetPlaced: true,
  };
}

export function checkPlacementCap(
  kind: NodeKind,
  nodes: CityNode[]
): {
  allowed: boolean;
  currentCount: number;
  maxCount: number;
  guide: NodeEducationEntry;
} {
  const guide = COMPONENT_GUIDES[kind];
  let currentCount = 0;
  for (const node of nodes) {
    if (node.kind === kind) {
      currentCount += 1;
    }
  }

  return {
    allowed: currentCount < guide.maxCount,
    currentCount,
    maxCount: guide.maxCount,
    guide,
  };
}

export interface MissionGuidedStep {
  id: string;
  title: string;
  instruction: string;
  passed: boolean;
  progressText?: string;
  cta?: {
    label: string;
    action: 'place' | 'wire' | 'delete' | 'chaos' | 'ghost';
    kind?: NodeKind;
  };
  highlightKinds?: NodeKind[];
  highlightWire?: boolean;
}

const FRIENDLY_KIND_LABEL: Record<NodeKind, string> = {
  internet: 'Internet',
  celebrity_source: 'Viral Source',
  dns: 'DNS Server',
  cdn: 'Edge CDN',
  gateway: 'API Gateway',
  load_balancer: 'Load Balancer',
  app_server: 'App Server',
  ws_gateway: 'WebSocket Server',
  chunker: 'File Splitter',
  transcoder: 'Video Encoder',
  fanout_worker: 'Feed Worker',
  queue: 'Message Queue',
  cache: 'Memory Cache',
  sql_db: 'SQL Database',
  read_replica: 'Read Replica',
  sharded_db: 'Sharded DB',
  object_storage: 'Object Storage',
  monitor: 'Health Monitor',
};

const BOSS_EDGE_KINDS: readonly NodeKind[] = ['dns', 'cdn', 'gateway'];
const BOSS_COMPUTE_ASYNC_KINDS: readonly NodeKind[] = [
  'load_balancer',
  'app_server',
  'ws_gateway',
  'chunker',
  'queue',
  'transcoder',
  'fanout_worker',
];
const BOSS_DATA_RESILIENCE_KINDS: readonly NodeKind[] = [
  'cache',
  'sql_db',
  'read_replica',
  'sharded_db',
  'object_storage',
  'monitor',
];

function getPlaceCtaLabel(kind: NodeKind, cloudProvider: CloudProviderId): string {
  const base = FRIENDLY_KIND_LABEL[kind];
  if (cloudProvider === 'generic') {
    return `+ ${base}`;
  }
  const meta = getNodeDisplayMeta(kind, cloudProvider);
  return `+ ${base} (${meta.shortLabel})`;
}

function countNodesOfKind(nodes: CityNode[], kind: NodeKind): number {
  let count = 0;
  for (const node of nodes) {
    if (node.kind === kind) count += 1;
  }
  return count;
}

function countBlueprintNodesOfKind(mission: MissionDefinition, kind: NodeKind): number {
  let count = 0;
  for (const node of mission.referenceBlueprint.nodes) {
    if (node.kind === kind) count += 1;
  }
  return count;
}

function buildKindMap(nodes: CityNode[]): Map<string, NodeKind> {
  const map = new Map<string, NodeKind>();
  for (const node of nodes) {
    map.set(node.id, node.kind);
  }
  return map;
}

function hasDirectEdgeKinds(
  kindById: Map<string, NodeKind>,
  edges: CityEdge[],
  fromKind: NodeKind,
  toKind: NodeKind
): boolean {
  for (const edge of edges) {
    if (kindById.get(edge.from) === fromKind && kindById.get(edge.to) === toKind) {
      return true;
    }
  }
  return false;
}

function hasDirectedPathKinds(
  nodes: CityNode[],
  edges: CityEdge[],
  startKind: NodeKind,
  targetKind: NodeKind
): boolean {
  const kindById = buildKindMap(nodes);
  const adjacency = new Map<string, string[]>();
  for (const node of nodes) {
    adjacency.set(node.id, []);
  }
  for (const edge of edges) {
    const list = adjacency.get(edge.from);
    if (list) list.push(edge.to);
  }

  const queue: string[] = [];
  const visited = new Set<string>();
  for (const node of nodes) {
    if (node.kind === startKind) {
      queue.push(node.id);
      visited.add(node.id);
    }
  }

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;
    const neighbors = adjacency.get(current) ?? [];
    for (const nextId of neighbors) {
      if (kindById.get(nextId) === targetKind) {
        return true;
      }
      if (!visited.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }
  }

  return false;
}

function countDistinctTargetsFromKinds(
  kindById: Map<string, NodeKind>,
  edges: CityEdge[],
  fromKinds: readonly NodeKind[],
  toKind: NodeKind
): number {
  const allowedSources = new Set<NodeKind>(fromKinds);
  const targets = new Set<string>();
  for (const edge of edges) {
    const srcKind = kindById.get(edge.from);
    const dstKind = kindById.get(edge.to);
    if (srcKind && allowedSources.has(srcKind) && dstKind === toKind) {
      targets.add(edge.to);
    }
  }
  return targets.size;
}

function countDistinctSourcesToKinds(
  kindById: Map<string, NodeKind>,
  edges: CityEdge[],
  fromKind: NodeKind,
  toKinds: readonly NodeKind[]
): number {
  const allowedTargets = new Set<NodeKind>(toKinds);
  const sources = new Set<string>();
  for (const edge of edges) {
    const srcKind = kindById.get(edge.from);
    const dstKind = kindById.get(edge.to);
    if (srcKind === fromKind && dstKind && allowedTargets.has(dstKind)) {
      sources.add(edge.from);
    }
  }
  return sources.size;
}

function evaluateMissionObjectivesSummary(
  mission: MissionDefinition,
  state: SimulationState
): { passedCount: number; totalCount: number; allPassed: boolean } {
  const ctx = {
    nodes: state.nodes,
    edges: state.edges,
    telemetry: state.telemetry,
    chaosSurvivedCount: state.chaosSurvivedCount,
  };
  let passedCount = 0;
  for (const objective of mission.objectives) {
    if (objective.evaluate(ctx).passed) {
      passedCount += 1;
    }
  }
  const totalCount = mission.objectives.length;
  return {
    passedCount,
    totalCount,
    allPassed: totalCount > 0 && passedCount === totalCount,
  };
}

function countUnwiredNonMonitorNodes(nodes: CityNode[], edges: CityEdge[]): number {
  const connected = new Set<string>();
  for (const edge of edges) {
    connected.add(edge.from);
    connected.add(edge.to);
  }
  let unwired = 0;
  for (const node of nodes) {
    if (node.kind === 'monitor') continue;
    if (!connected.has(node.id)) {
      unwired += 1;
    }
  }
  return unwired;
}

function buildBossPhaseStep(
  id: string,
  title: string,
  layerNoun: string,
  phaseKinds: readonly NodeKind[],
  mission: MissionDefinition,
  state: SimulationState,
  cloudProvider: CloudProviderId,
  allObjectivesPassed: boolean
): MissionGuidedStep | null {
  let totalExpected = 0;
  let placedClamped = 0;
  const missingKinds: NodeKind[] = [];
  const missingDescriptions: string[] = [];

  for (const kind of phaseKinds) {
    const expected = countBlueprintNodesOfKind(mission, kind);
    if (expected === 0) continue;
    totalExpected += expected;
    const current = countNodesOfKind(state.nodes, kind);
    placedClamped += Math.min(current, expected);
    if (current < expected) {
      missingKinds.push(kind);
      const remaining = expected - current;
      missingDescriptions.push(
        remaining > 1
          ? `${remaining}× ${FRIENDLY_KIND_LABEL[kind]}`
          : FRIENDLY_KIND_LABEL[kind]
      );
    }
  }

  if (totalExpected === 0) {
    return null;
  }

  const passed =
    missingKinds.length === 0 || state.missionComplete || allObjectivesPassed;
  const nextKind = missingKinds[0];

  return {
    id,
    title,
    instruction: passed
      ? `All ${layerNoun} buildings are placed.`
      : `Place the remaining ${layerNoun} buildings: ${missingDescriptions.slice(0, 3).join(', ')}${missingDescriptions.length > 3 ? ` (+${missingDescriptions.length - 3} more)` : ''}.`,
    passed,
    progressText: passed ? undefined : `${placedClamped}/${totalExpected} placed`,
    cta:
      !passed && nextKind
        ? {
            label: getPlaceCtaLabel(nextKind, cloudProvider),
            action: 'place',
            kind: nextKind,
          }
        : undefined,
    highlightKinds: passed ? undefined : missingKinds,
  };
}

function buildBossGuidedSteps(
  mission: MissionDefinition,
  state: SimulationState,
  cloudProvider: CloudProviderId
): MissionGuidedStep[] {
  const objSummary = evaluateMissionObjectivesSummary(mission, state);
  const steps: MissionGuidedStep[] = [];

  const edgeStep = buildBossPhaseStep(
    `${mission.id}-edge`,
    'Front Door & Security',
    'front-door & security',
    BOSS_EDGE_KINDS,
    mission,
    state,
    cloudProvider,
    objSummary.allPassed
  );
  if (edgeStep) steps.push(edgeStep);

  const computeStep = buildBossPhaseStep(
    `${mission.id}-compute`,
    'Servers & Background Work',
    'server & background',
    BOSS_COMPUTE_ASYNC_KINDS,
    mission,
    state,
    cloudProvider,
    objSummary.allPassed
  );
  if (computeStep) steps.push(computeStep);

  const dataStep = buildBossPhaseStep(
    `${mission.id}-data`,
    'Storage, Cache & Health',
    'storage, cache & health',
    BOSS_DATA_RESILIENCE_KINDS,
    mission,
    state,
    cloudProvider,
    objSummary.allPassed
  );
  if (dataStep) steps.push(dataStep);

  const unwiredCount = countUnwiredNonMonitorNodes(state.nodes, state.edges);
  const wireAndSlaPassed = state.missionComplete || objSummary.allPassed;
  const needsChaosDrill =
    Boolean(mission.autoChaos) &&
    unwiredCount === 0 &&
    state.chaosSurvivedCount < 1 &&
    !wireAndSlaPassed;

  let finalCta: MissionGuidedStep['cta'];
  let finalInstruction: string;
  let finalProgress: string | undefined;
  let highlightWire = false;

  if (wireAndSlaPassed) {
    finalInstruction = 'Everything is connected and all mission goals are green.';
  } else if (unwiredCount > 0) {
    finalCta = { label: 'Connect (W)', action: 'wire' };
    highlightWire = true;
    finalProgress = `${unwiredCount} not connected`;
    finalInstruction =
      'Press W to connect your buildings left to right—from front door to servers, queues, and storage—so every request reaches the right place.';
  } else if (needsChaosDrill) {
    finalCta = { label: 'Run Chaos Drill', action: 'chaos' };
    finalProgress =
      state.activeChaos.length > 0 ? 'Drill running…' : '0/1 drill survived';
    finalInstruction =
      'Everything is connected! Run a live Chaos Drill (or wait for one to trigger) and keep all goals green through the outage.';
  } else {
    finalCta = { label: 'Show Blueprint', action: 'ghost' };
    finalProgress = `${objSummary.passedCount}/${objSummary.totalCount} goals`;
    finalInstruction =
      'Turn on the Blueprint guide or click any red overloaded building to upgrade tiers, switch modes, or adjust wiring until all goals pass.';
  }

  steps.push({
    id: `${mission.id}-wire-sla`,
    title: 'Connect Everything & Hit All Goals',
    instruction: finalInstruction,
    passed: wireAndSlaPassed,
    progressText: finalProgress,
    cta: finalCta,
    highlightWire: highlightWire || undefined,
  });

  return steps;
}

export function getMissionGuidedSteps(
  mission: MissionDefinition,
  state: SimulationState,
  cloudProvider: CloudProviderId
): MissionGuidedStep[] {
  const { nodes, edges } = state;
  const kindById = buildKindMap(nodes);
  const objSummary = evaluateMissionObjectivesSummary(mission, state);

  switch (mission.id) {
    case 'L1': {
      const hasApp = countNodesOfKind(nodes, 'app_server') >= 1;
      const hasSql = countNodesOfKind(nodes, 'sql_db') >= 1;
      const missing: NodeKind[] = [];
      if (!hasApp) missing.push('app_server');
      if (!hasSql) missing.push('sql_db');
      const step1Passed = hasApp && hasSql;

      const internetToApp = hasDirectedPathKinds(nodes, edges, 'internet', 'app_server');
      const appToSql = hasDirectedPathKinds(nodes, edges, 'app_server', 'sql_db');
      const step2Passed = step1Passed && internetToApp && appToSql;

      const step3Passed = state.missionComplete || objSummary.allPassed;

      return [
        {
          id: 'l1-place',
          title: 'Place an App Server & a Database',
          instruction:
            !hasApp && !hasSql
              ? 'Place an App Server and a Main SQL Database on the grid—your App Server runs the code, and your Database safely stores the data.'
              : !hasApp
                ? 'Now place an App Server between Global Internet and your Database to handle incoming user requests.'
                : 'Now place a Main SQL Database to the right of your App Server to safely store reads and writes.',
          passed: step1Passed,
          progressText: step1Passed ? undefined : `${2 - missing.length}/2 placed`,
          cta:
            !step1Passed && missing[0]
              ? {
                  label: getPlaceCtaLabel(missing[0], cloudProvider),
                  action: 'place',
                  kind: missing[0],
                }
              : undefined,
          highlightKinds: step1Passed ? undefined : missing,
        },
        {
          id: 'l1-wire',
          title: 'Connect Internet → App Server → Database',
          instruction:
            'Press W (Connect), then click Global Internet → App Server → Main SQL Database (or through DNS) so requests travel all the way through.',
          passed: step2Passed,
          progressText: step2Passed
            ? undefined
            : !internetToApp
              ? 'Internet → App missing'
              : 'App → Database missing',
          cta: step2Passed ? undefined : { label: 'Connect (W)', action: 'wire' },
          highlightWire: step2Passed ? undefined : true,
        },
        {
          id: 'l1-sustain',
          title: 'Watch traffic flow & hold steady',
          instruction: `Watch live requests flow smoothly through your app and keep every goal green for ${mission.sustainSeconds}s.`,
          passed: step3Passed,
          progressText:
            !step3Passed && state.telemetry.totalCompleted > 0
              ? `${state.telemetry.availabilityPct.toFixed(0)}% uptime`
              : undefined,
        },
      ];
    }

    case 'L2': {
      const hasDirectDnsApp = hasDirectEdgeKinds(kindById, edges, 'dns', 'app_server');
      const step1Passed = !hasDirectDnsApp;

      const lbCount = countNodesOfKind(nodes, 'load_balancer');
      const appCount = countNodesOfKind(nodes, 'app_server');
      const missing: NodeKind[] = [];
      if (lbCount < 1) missing.push('load_balancer');
      if (appCount < 2) missing.push('app_server');
      const step2Passed = lbCount >= 1 && appCount >= 2;

      const ingressToLb =
        hasDirectedPathKinds(nodes, edges, 'internet', 'load_balancer') &&
        (countNodesOfKind(nodes, 'dns') === 0 ||
          hasDirectEdgeKinds(kindById, edges, 'dns', 'load_balancer') ||
          hasDirectEdgeKinds(kindById, edges, 'internet', 'load_balancer'));
      const lbToApps = countDistinctTargetsFromKinds(
        kindById,
        edges,
        ['load_balancer'],
        'app_server'
      );
      const appsToDb = countDistinctSourcesToKinds(
        kindById,
        edges,
        'app_server',
        ['sql_db']
      );
      const step3Passed =
        (step2Passed && ingressToLb && lbToApps >= 2 && appsToDb >= 2) ||
        state.missionComplete ||
        objSummary.allPassed;

      return [
        {
          id: 'l2-disconnect',
          title: 'Remove the overloaded DNS → App wire',
          instruction:
            'Press X (Delete) and click the wire between DNS and the overloaded App Server so you can put a Load Balancer in front of it.',
          passed: step1Passed,
          cta: step1Passed ? undefined : { label: 'Delete Wire (X)', action: 'delete' },
        },
        {
          id: 'l2-place',
          title: 'Add a Load Balancer & extra App Server',
          instruction:
            lbCount < 1
              ? 'Place a Load Balancer between DNS and your servers to share the rush of 220 requests/sec evenly across multiple servers.'
              : 'Place at least one more App Server (2–3 total keeps every server comfortable under heavy traffic).',
          passed: step2Passed,
          progressText: step2Passed
            ? undefined
            : `LB ${Math.min(lbCount, 1)}/1 · Servers ${appCount}/2+`,
          cta:
            !step2Passed && missing[0]
              ? {
                  label: getPlaceCtaLabel(missing[0], cloudProvider),
                  action: 'place',
                  kind: missing[0],
                }
              : undefined,
          highlightKinds: step2Passed ? undefined : missing,
        },
        {
          id: 'l2-wire',
          title: 'Connect DNS → Load Balancer → App Servers → Database',
          instruction:
            'Press W to connect DNS → Load Balancer → each App Server → Main SQL Database so traffic spreads out without dropping requests.',
          passed: step3Passed,
          progressText: step3Passed
            ? undefined
            : !ingressToLb
              ? 'DNS → LB missing'
              : lbToApps < 2
                ? `LB → ${lbToApps}/2+ Servers`
                : 'Servers → DB missing',
          cta: step3Passed ? undefined : { label: 'Connect (W)', action: 'wire' },
          highlightWire: step3Passed ? undefined : true,
        },
      ];
    }

    case 'L3': {
      const hasCache = countNodesOfKind(nodes, 'cache') >= 1;
      const appToCache = hasDirectEdgeKinds(kindById, edges, 'app_server', 'cache');
      const cacheToSql = hasDirectEdgeKinds(kindById, edges, 'cache', 'sql_db');
      const step2Passed = hasCache && appToCache && cacheToSql;

      return [
        {
          id: 'l3-place',
          title: 'Place a Memory Cache',
          instruction:
            'Drop a Memory Cache in the space between your App Servers and Main SQL Database so popular repeat reads finish in ~4ms from fast memory.',
          passed: hasCache,
          cta: hasCache
            ? undefined
            : {
                label: getPlaceCtaLabel('cache', cloudProvider),
                action: 'place',
                kind: 'cache',
              },
          highlightKinds: hasCache ? undefined : ['cache'],
        },
        {
          id: 'l3-wire',
          title: 'Connect App Servers → Cache → Database',
          instruction:
            'Press W to connect your App Servers to the Memory Cache, and the Cache to your Main SQL Database for uncached lookups (keep App → Database wires for saves; upgrade Cache if wait times stay high).',
          passed: step2Passed,
          progressText: step2Passed
            ? undefined
            : !appToCache
              ? 'App → Cache missing'
              : 'Cache → DB missing',
          cta: step2Passed ? undefined : { label: 'Connect (W)', action: 'wire' },
          highlightWire: step2Passed ? undefined : true,
        },
      ];
    }

    case 'L4': {
      const hasCdn = countNodesOfKind(nodes, 'cdn') >= 1;
      const hasObj = countNodesOfKind(nodes, 'object_storage') >= 1;
      const missing: NodeKind[] = [];
      if (!hasCdn) missing.push('cdn');
      if (!hasObj) missing.push('object_storage');
      const step1Passed =
        (hasCdn && hasObj) || state.missionComplete || objSummary.allPassed;

      const edgeToCdn =
        hasDirectEdgeKinds(kindById, edges, 'dns', 'cdn') ||
        hasDirectEdgeKinds(kindById, edges, 'internet', 'cdn');
      const cdnToObj = hasDirectEdgeKinds(kindById, edges, 'cdn', 'object_storage');
      const step2Passed =
        (hasCdn && hasObj && edgeToCdn && cdnToObj) ||
        state.missionComplete ||
        objSummary.allPassed;

      return [
        {
          id: 'l4-place',
          title: 'Place an Edge CDN & Object Storage',
          instruction:
            'Place an Edge CDN and Object Storage along the open top lane so 260 file & image requests/sec stop flooding your App Servers.',
          passed: step1Passed,
          progressText: step1Passed ? undefined : `${2 - missing.length}/2 placed`,
          cta:
            !step1Passed && missing[0]
              ? {
                  label: getPlaceCtaLabel(missing[0], cloudProvider),
                  action: 'place',
                  kind: missing[0],
                }
              : undefined,
          highlightKinds: step1Passed ? undefined : missing,
        },
        {
          id: 'l4-wire',
          title: 'Connect DNS → Edge CDN → Object Storage',
          instruction:
            'Press W to connect DNS → Edge CDN → Object Storage so files are served close to users while Object Storage keeps the original copies.',
          passed: step2Passed,
          progressText: step2Passed
            ? undefined
            : !edgeToCdn
              ? 'DNS → CDN missing'
              : 'CDN → Storage missing',
          cta: step2Passed ? undefined : { label: 'Connect (W)', action: 'wire' },
          highlightWire: step2Passed ? undefined : true,
        },
      ];
    }

    case 'L5': {
      const replicaCount = countNodesOfKind(nodes, 'read_replica');
      const step1Passed = replicaCount >= 2;
      const wiredReplicas = countDistinctTargetsFromKinds(
        kindById,
        edges,
        ['cache', 'app_server', 'sql_db'],
        'read_replica'
      );
      const readPathToReplica =
        hasDirectEdgeKinds(kindById, edges, 'cache', 'read_replica') ||
        hasDirectEdgeKinds(kindById, edges, 'app_server', 'read_replica');
      const step2Passed =
        step1Passed && wiredReplicas >= 2 && (readPathToReplica || objSummary.allPassed);

      return [
        {
          id: 'l5-place',
          title: 'Place 2 Read Replicas',
          instruction:
            'Place 2 Read Replicas beside your Main SQL Database so these read-only copies handle overflow reads while your main database focuses on saves.',
          passed: step1Passed,
          progressText: step1Passed ? undefined : `${replicaCount}/2 placed`,
          cta: step1Passed
            ? undefined
            : {
                label: getPlaceCtaLabel('read_replica', cloudProvider),
                action: 'place',
                kind: 'read_replica',
              },
          highlightKinds: step1Passed ? undefined : ['read_replica'],
        },
        {
          id: 'l5-wire',
          title: 'Connect Cache & Main DB → Read Replicas',
          instruction:
            'Press W to connect your Memory Cache → both Read Replicas (for reads) and your Main SQL Database → both Read Replicas (to keep their copies synced).',
          passed: step2Passed,
          progressText: step2Passed ? undefined : `${wiredReplicas}/2 replicas connected`,
          cta: step2Passed ? undefined : { label: 'Connect (W)', action: 'wire' },
          highlightWire: step2Passed ? undefined : true,
        },
      ];
    }

    case 'L6': {
      const required: NodeKind[] = ['chunker', 'queue', 'transcoder', 'object_storage'];
      const missing = required.filter((kind) => countNodesOfKind(nodes, kind) < 1);
      const step1Passed =
        missing.length === 0 || state.missionComplete || objSummary.allPassed;

      const ingressToChunker =
        hasDirectEdgeKinds(kindById, edges, 'load_balancer', 'chunker') ||
        hasDirectEdgeKinds(kindById, edges, 'dns', 'chunker') ||
        hasDirectEdgeKinds(kindById, edges, 'internet', 'chunker');
      const chunkerToQueue = hasDirectEdgeKinds(kindById, edges, 'chunker', 'queue');
      const queueToTranscoder = hasDirectEdgeKinds(
        kindById,
        edges,
        'queue',
        'transcoder'
      );
      const transcoderToSink =
        hasDirectEdgeKinds(kindById, edges, 'transcoder', 'object_storage') ||
        hasDirectEdgeKinds(kindById, edges, 'transcoder', 'cdn');
      const step2Passed =
        (missing.length === 0 &&
          ingressToChunker &&
          chunkerToQueue &&
          queueToTranscoder &&
          transcoderToSink) ||
        state.missionComplete ||
        objSummary.allPassed;

      return [
        {
          id: 'l6-place',
          title: 'Place Splitter, Queue, Encoder & Storage',
          instruction:
            'Build a background upload lane along the bottom row by placing a File Splitter, Message Queue, Video Encoder, and Object Storage.',
          passed: step1Passed,
          progressText: step1Passed ? undefined : `${4 - missing.length}/4 placed`,
          cta:
            !step1Passed && missing[0]
              ? {
                  label: getPlaceCtaLabel(missing[0], cloudProvider),
                  action: 'place',
                  kind: missing[0],
                }
              : undefined,
          highlightKinds: step1Passed ? undefined : missing,
        },
        {
          id: 'l6-wire',
          title: 'Connect LB → Splitter → Queue → Encoder → Storage',
          instruction:
            'Press W to chain Load Balancer → File Splitter → Message Queue → Video Encoder → Object Storage so giant video uploads never jam your App Servers.',
          passed: step2Passed,
          progressText: step2Passed
            ? undefined
            : !ingressToChunker
              ? 'LB → Splitter missing'
              : !chunkerToQueue
                ? 'Splitter → Queue missing'
                : !queueToTranscoder
                  ? 'Queue → Encoder missing'
                  : 'Encoder → Storage missing',
          cta: step2Passed ? undefined : { label: 'Connect (W)', action: 'wire' },
          highlightWire: step2Passed ? undefined : true,
        },
      ];
    }

    case 'L7': {
      const hasExposedWire =
        hasDirectEdgeKinds(kindById, edges, 'dns', 'load_balancer') ||
        hasDirectEdgeKinds(kindById, edges, 'internet', 'load_balancer');
      const step1Passed = !hasExposedWire;

      const hasGateway = countNodesOfKind(nodes, 'gateway') >= 1;
      const dnsToGateway =
        hasDirectEdgeKinds(kindById, edges, 'dns', 'gateway') ||
        hasDirectEdgeKinds(kindById, edges, 'internet', 'gateway');
      const gatewayToLb =
        hasDirectEdgeKinds(kindById, edges, 'gateway', 'load_balancer') ||
        hasDirectEdgeKinds(kindById, edges, 'gateway', 'app_server');
      const step3Passed = step1Passed && hasGateway && dnsToGateway && gatewayToLb;

      return [
        {
          id: 'l7-cut',
          title: 'Cut the unprotected DNS → Load Balancer wire',
          instruction:
            'Press X (Delete) and click the direct wire from DNS to your exposed Load Balancer so attackers cannot sneak around your firewall.',
          passed: step1Passed,
          cta: step1Passed ? undefined : { label: 'Delete Wire (X)', action: 'delete' },
        },
        {
          id: 'l7-place',
          title: 'Place an API Gateway & Firewall',
          instruction:
            'Place an API Gateway & Firewall in front of your Load Balancer to block the 160 attacks/sec flood (DDoS) right at the front door.',
          passed: hasGateway,
          cta: hasGateway
            ? undefined
            : {
                label: getPlaceCtaLabel('gateway', cloudProvider),
                action: 'place',
                kind: 'gateway',
              },
          highlightKinds: hasGateway ? undefined : ['gateway'],
        },
        {
          id: 'l7-wire',
          title: 'Connect DNS → API Gateway → Load Balancer',
          instruction:
            'Press W to connect DNS → API Gateway & Firewall → Load Balancer so every incoming request passes through your security shield.',
          passed: step3Passed,
          progressText: step3Passed
            ? undefined
            : !dnsToGateway
              ? 'DNS → Gateway missing'
              : 'Gateway → LB missing',
          cta: step3Passed ? undefined : { label: 'Connect (W)', action: 'wire' },
          highlightWire: step3Passed ? undefined : true,
        },
      ];
    }

    case 'L8': {
      const expectedShards = Math.max(2, countBlueprintNodesOfKind(mission, 'sharded_db'));
      const shardCount = countNodesOfKind(nodes, 'sharded_db');
      const step1Passed =
        shardCount >= expectedShards || (shardCount >= 1 && objSummary.allPassed);

      const appToShard = hasDirectEdgeKinds(kindById, edges, 'app_server', 'sharded_db');
      const cacheToShard = hasDirectEdgeKinds(kindById, edges, 'cache', 'sharded_db');
      const hasOverloadedSql = countNodesOfKind(nodes, 'sql_db') > 0;
      const step2Passed =
        (shardCount >= 1 && appToShard && cacheToShard && !hasOverloadedSql) ||
        objSummary.allPassed;

      const needsDeleteOnly = appToShard && cacheToShard && hasOverloadedSql;

      return [
        {
          id: 'l8-place',
          title: 'Place 2 Sharded Databases',
          instruction:
            'Drop 2 Sharded Databases on the right side to split the massive flood of 260 writes/sec evenly across multiple database machines.',
          passed: step1Passed,
          progressText: step1Passed ? undefined : `${shardCount}/${expectedShards} placed`,
          cta: step1Passed
            ? undefined
            : {
                label: getPlaceCtaLabel('sharded_db', cloudProvider),
                action: 'place',
                kind: 'sharded_db',
              },
          highlightKinds: step1Passed ? undefined : ['sharded_db'],
        },
        {
          id: 'l8-wire',
          title: 'Connect App Servers & Cache → Sharded DB',
          instruction: needsDeleteOnly
            ? 'Now press X (Delete) and remove the overloaded Main SQL Database so all writes go straight to your Sharded Databases.'
            : 'Press W to connect your App Servers and Memory Cache to the Sharded Databases, then press X to remove the overloaded Main SQL Database.',
          passed: step2Passed,
          progressText: step2Passed
            ? undefined
            : needsDeleteOnly
              ? 'Remove overloaded SQL DB'
              : !appToShard
                ? 'App → Sharded DB missing'
                : 'Cache → Sharded DB missing',
          cta: step2Passed
            ? undefined
            : needsDeleteOnly
              ? { label: 'Delete SQL DB (X)', action: 'delete' }
              : { label: 'Connect (W)', action: 'wire' },
          highlightWire: !step2Passed && !needsDeleteOnly ? true : undefined,
        },
      ];
    }

    case 'L9': {
      const hasMonitor = countNodesOfKind(nodes, 'monitor') >= 1;
      const spofCount = state.telemetry.spofNodes.length;
      const coreRedundant =
        countNodesOfKind(nodes, 'dns') >= 1 &&
        countNodesOfKind(nodes, 'load_balancer') >= 2 &&
        countNodesOfKind(nodes, 'app_server') >= 3 &&
        countNodesOfKind(nodes, 'read_replica') >= 1;
      const step2Passed = spofCount === 0 && coreRedundant;
      const step3Passed = state.chaosSurvivedCount >= 1;

      return [
        {
          id: 'l9-monitor',
          title: 'Place a Health Monitor',
          instruction:
            'Drop a Health Monitor anywhere on the grid—it automatically watches for crashes and repairs broken buildings without needing any wires.',
          passed: hasMonitor,
          cta: hasMonitor
            ? undefined
            : {
                label: getPlaceCtaLabel('monitor', cloudProvider),
                action: 'place',
                kind: 'monitor',
              },
          highlightKinds: hasMonitor ? undefined : ['monitor'],
        },
        {
          id: 'l9-spof',
          title: 'Add backups for single points of failure',
          instruction:
            'Add a second copy of every solo building (DNS, Gateway, CDN, Load Balancer, Cache, Database, Replica) and cross-connect them so one crash never stops traffic.',
          passed: step2Passed,
          progressText: step2Passed
            ? undefined
            : spofCount > 0
              ? `${spofCount} single point${spofCount === 1 ? '' : 's'} of failure left`
              : 'Need backup LB & App Servers',
          cta: step2Passed ? undefined : { label: 'Show Blueprint', action: 'ghost' },
        },
        {
          id: 'l9-chaos',
          title: 'Survive 1 live Chaos Drill',
          instruction:
            'Run a live Chaos Drill now (or wait for one to trigger) and watch your backups and Health Monitor keep uptime above 98.5%.',
          passed: step3Passed,
          progressText: step3Passed
            ? undefined
            : state.activeChaos.length > 0
              ? 'Drill running…'
              : '0/1 survived',
          cta: step3Passed ? undefined : { label: 'Run Chaos Drill', action: 'chaos' },
        },
      ];
    }

    case 'sandbox': {
      const hasWorkingTopology =
        nodes.length >= 3 && edges.length >= 2 && state.telemetry.totalCompleted > 0;
      const experimentComplete = state.missionComplete || objSummary.allPassed;

      return [
        {
          id: 'sb-build',
          title: 'Place & connect any setup',
          instruction:
            'Mix and match any of the 16 building blocks on the grid and press W to connect them left to right for your own custom traffic mix.',
          passed: hasWorkingTopology,
          cta: hasWorkingTopology
            ? undefined
            : { label: 'Connect (W)', action: 'wire' },
          highlightWire: hasWorkingTopology ? undefined : true,
        },
        {
          id: 'sb-experiment',
          title: 'Test cloud stacks, traffic & chaos drills',
          instruction:
            'Switch between Standard, AWS, GCP, Azure, and Vercel + Supabase, move the traffic sliders, or trigger Chaos Drills to earn Grade A or S.',
          passed: experimentComplete,
          progressText: experimentComplete
            ? undefined
            : `Grade ${state.telemetry.overallGrade}`,
          cta: experimentComplete
            ? undefined
            : { label: 'Run Chaos Drill', action: 'chaos' },
        },
      ];
    }

    default:
      return buildBossGuidedSteps(mission, state, cloudProvider);
  }
}
