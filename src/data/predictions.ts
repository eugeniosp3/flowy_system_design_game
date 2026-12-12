export interface PredictionOption {
  readonly id: string;
  readonly label: string;
  readonly feedback: string;
}

export interface MissionPrediction {
  readonly missionId: string;
  readonly prompt: string;
  readonly options: readonly [PredictionOption, PredictionOption, PredictionOption];
  readonly correctOptionId: string;
}

export const SCORED_COURSE_MISSION_IDS = [
  'L1',
  'L2',
  'L3',
  'L4',
  'L5',
  'L6',
  'L7',
  'L8',
  'L9',
  'boss-youtube',
  'boss-meta',
  'boss-whatsapp',
  'boss-stripe',
  'boss-netflix',
] as const;

export type ScoredCourseMissionId = (typeof SCORED_COURSE_MISSION_IDS)[number];

export const MISSION_PREDICTIONS: Readonly<Record<ScoredCourseMissionId, MissionPrediction>> = {
  // Correct index: 1 (B)
  L1: {
    missionId: 'L1',
    prompt:
      'You copy your app and its database onto a second computer. Each copy saves posts on its own. What could go wrong?',
    options: [
      {
        id: 'l1-a',
        label: 'The app can no longer open on a phone.',
        feedback:
          'A phone can reach either computer. Think about where a new post is saved and which computer can see it.',
      },
      {
        id: 'l1-b',
        label: 'A post saved on one computer may be missing on the other.',
        feedback:
          'Exactly. Let both app servers use one shared database. Start with Public Internet → App Server → Database.',
      },
      {
        id: 'l1-c',
        label: 'Every post is automatically saved twice.',
        feedback:
          'Copying the old posts once does not keep new ones in sync. What happens if your next visit goes to the other computer?',
      },
    ],
    correctOptionId: 'l1-b',
  },

  // Correct index: 2 (C)
  L2: {
    missionId: 'L2',
    prompt:
      'Traffic jumps to 220 req/s and your lone App Server turns red while SQL stays green. What stops the drops?',
    options: [
      {
        id: 'l2-a',
        label: 'Upgrade the SQL Database so queries run faster.',
        feedback:
          'Your SQL node already has plenty of headroom—upgrading a green tier will not relieve an overloaded App Server. Focus on the red compute bottleneck.',
      },
      {
        id: 'l2-b',
        label: 'Wire DNS directly to three App Servers without a balancer.',
        feedback:
          'Cached DNS lookups do not pull failed servers out quickly or balance uneven bursts. Put a Load Balancer ahead of your App Servers for health-checked routing.',
      },
      {
        id: 'l2-c',
        label: 'Replace DNS → App with DNS → Load Balancer → 2–3 App Servers.',
        feedback:
          'Spot on—spreading 220 req/s across 3 stateless App Servers drops each to ~73 req/s and routes around crashes. Delete the direct DNS → App wire first.',
      },
    ],
    correctOptionId: 'l2-c',
  },

  // Correct index: 0 (A)
  L3: {
    missionId: 'L3',
    prompt:
      '320 reads/s and 40 writes/s crush your SQL DB while 4 App Servers stay cool. What happens once you add a Cache?',
    options: [
      {
        id: 'l3-a',
        label: 'Repeat reads return from RAM; only misses and 40 writes/s hit SQL.',
        feedback:
          'Exactly—serving hot reads from memory cuts SQL load dramatically. Wire Apps → Cache → SQL while keeping Apps → SQL for writes, and watch hit rate pass 55%.',
      },
      {
        id: 'l3-b',
        label: 'A fifth App Server would relieve the SQL bottleneck just as well.',
        feedback:
          'Your 4 App Servers are not saturated; adding more only sends the same 360 req/s into the overloaded SQL DB. Place a Memory Cache in front of SQL instead.',
      },
      {
        id: 'l3-c',
        label: 'Writes stop going to SQL because RAM stores them permanently.',
        feedback:
          'RAM is volatile, so durable writes still belong in SQL (and cached entries need TTL or invalidation). Keep App → SQL edges wired for writes.',
      },
    ],
    correctOptionId: 'l3-a',
  },

  // Correct index: 1 (B)
  L4: {
    missionId: 'L4',
    prompt:
      '260 image requests/s and 210 API requests/s flood your 2 App Servers. What fixes overload without buying more App Servers?',
    options: [
      {
        id: 'l4-a',
        label: 'Put a Memory Cache in front of SQL to hold the images.',
        feedback:
          'Static images hit your App Servers before SQL, and RAM is expensive for large media files. Divert static traffic earlier at the edge instead.',
      },
      {
        id: 'l4-b',
        label: 'Branch static files via DNS → Edge CDN → Object Storage.',
        feedback:
          'Right—moving 260 static req/s to the CDN leaves 210 dynamic req/s for your 2 App Servers (280 req/s cap here). Wire the top lane and watch CDN offload pass 65%.',
      },
      {
        id: 'l4-c',
        label: 'Add a second Load Balancer ahead of the same 2 App Servers.',
        feedback:
          'Another Load Balancer still funnels all 470 req/s into the same 280 req/s of App Servers. Offload static files to an Edge CDN backed by Object Storage.',
      },
    ],
    correctOptionId: 'l4-b',
  },

  // Correct index: 2 (C)
  L5: {
    missionId: 'L5',
    prompt:
      'You add 2 async Read Replicas for cache misses. A user edits their bio and refreshes 30ms later—what can happen?',
    options: [
      {
        id: 'l5-a',
        label: 'The edit fails because Read Replicas lock the Primary DB.',
        feedback:
          'Async replication does not block Primary commits—writes only fail if routed straight to a read-only replica. Think about what a slightly behind copy returns.',
      },
      {
        id: 'l5-b',
        label: 'The Cache erases the new bio from the Primary DB.',
        feedback:
          'Caches never delete database rows. The trade-off here is copy timing between Primary and Follower nodes—consider what the replica holds 30ms later.',
      },
      {
        id: 'l5-c',
        label: 'A lagging replica serves the old bio until replication catches up.',
        feedback:
          'Correct—async replicas scale reads well, but replication lag can briefly serve stale reads (often fixed with read-your-writes routing). Wire 2 Replicas from Cache and SQL.',
      },
    ],
    correctOptionId: 'l5-c',
  },

  // Correct index: 0 (A)
  L6: {
    missionId: 'L6',
    prompt:
      '45 multi-GB creator uploads/s arrive beside 140 reads/s. Why do normal viewers freeze when uploads hit App Servers?',
    options: [
      {
        id: 'l6-a',
        label: 'Huge uploads tie up App Server capacity until split and queued asynchronously.',
        feedback:
          'Right—synchronous big uploads starve quick reads. Build an LB → Chunker → Queue → Transcoder → Object Storage lane so uploads chunk cleanly and browsing stays fast.',
      },
      {
        id: 'l6-b',
        label: 'The Info Cache rejects read packets whenever video files exist.',
        feedback:
          'The Cache is downstream—large uploads overload your App Servers first. Route uploads off App Servers into a Chunker → Queue → Transcoder pipeline.',
      },
      {
        id: 'l6-c',
        label: 'Adding a Read Replica lets App Servers encode raw videos faster.',
        feedback:
          'Read Replicas only scale database queries, not binary file chunking or video encoding. Give large uploads a dedicated Chunker, Queue, Transcoder, and Object Storage lane.',
      },
    ],
    correctOptionId: 'l6-a',
  },

  // Correct index: 2 (C)
  L7: {
    missionId: 'L7',
    prompt:
      'You wire DNS → API Gateway & WAF → LB, but forget to delete the old DNS → LB wire. What happens during the 160/s attack?',
    options: [
      {
        id: 'l7-a',
        label: 'The Gateway inspects and blocks attacks on the parallel wire too.',
        feedback:
          'A firewall can only drop packets that actually travel through it. Any direct bypass lets bots hit your Load Balancer—remove the old DNS → LB edge.',
      },
      {
        id: 'l7-b',
        label: 'Only legitimate users get rate-limited while bots stop automatically.',
        feedback:
          'Traffic splits across wired paths, so bots keep leaking through the unguarded link. Delete the direct DNS → LB wire so every dynamic request passes the WAF.',
      },
      {
        id: 'l7-c',
        label: 'Attack traffic leaks around the WAF via the direct wire and strains apps.',
        feedback:
          'Spot on—a perimeter shield only works with no bypass routes. Delete DNS → LB, wire DNS → Gateway → LB, and check that blocked attacks clear 85%.',
      },
    ],
    correctOptionId: 'l7-c',
  },

  // Correct index: 1 (B)
  L8: {
    missionId: 'L8',
    prompt:
      'Writes surge to 260/s and your Primary SQL DB melts while its Read Replica stays green. Why will another Read Replica not help?',
    options: [
      {
        id: 'l8-a',
        label: 'Read Replicas have lower query capacity than a Primary SQL DB.',
        feedback:
          'Read Replicas actually handle more read QPS here, which is why yours sits cool. The bottleneck is 260 writes/s—think about which database accepts writes.',
      },
      {
        id: 'l8-b',
        label: 'All 260 writes/s still hit one Primary; replicas only handle reads.',
        feedback:
          'Exactly—caches and replicas scale reads, not writes. Replace the single SQL + Replica with 1–2 Sharded DBs behind Apps and Cache so writes spread across shards.',
      },
      {
        id: 'l8-c',
        label: 'The Memory Cache is forwarding write packets to the Read Replica.',
        feedback:
          'App Servers send writes straight to the Primary DB, never through a read cache. Swap the single SQL tier for Sharded DBs while keeping Cache wired for reads.',
      },
    ],
    correctOptionId: 'l8-b',
  },

  // Correct index: 0 (A)
  L9: {
    missionId: 'L9',
    prompt:
      'You deploy an Auto-Healer Monitor without doubling your lone Load Balancer. Chaos crashes that Load Balancer—what happens next?',
    options: [
      {
        id: 'l9-a',
        label: 'Traffic drops until the Monitor finishes repairing that lone Load Balancer.',
        feedback:
          'Right—auto-healing shrinks recovery time, but staying online during a crash needs cross-wired backups at every solo tier. Add a Monitor AND eliminate every SPOF.',
      },
      {
        id: 'l9-b',
        label: 'The Monitor proxies live user traffic through itself during the crash.',
        feedback:
          'A Health Monitor watches and repairs failed nodes—it does not carry user requests. Double every solo tier and cross-wire neighbors so traffic fails over cleanly.',
      },
      {
        id: 'l9-c',
        label: 'The 3 App Servers pull requests directly from DNS on their own.',
        feedback:
          'Packets only follow live wired paths, so a downed solo Load Balancer cuts off downstream servers. Add twin cross-wired tiers plus a 4th App Server and Monitor.',
      },
    ],
    correctOptionId: 'l9-a',
  },

  // Correct index: 1 (B)
  'boss-youtube': {
    missionId: 'boss-youtube',
    prompt:
      'Creators upload 80 4K videos/s while viewers stream 420 clips/s and browse titles. Which split keeps uploads from stalling playback?',
    options: [
      {
        id: 'yt-a',
        label: 'Push streams, raw 4K uploads, and titles through one larger App fleet.',
        feedback:
          'Raw video bytes and 4K uploads jam App Servers and blow past the $260/hr budget. Keep media files off App Servers using CDN playback and an async encoding lane.',
      },
      {
        id: 'yt-b',
        label: 'Stream via CDN, encode via Chunker → Queue → Transcoders, and keep Apps for metadata.',
        feedback:
          'Exactly—separating the media plane from metadata lets CDN serve 420 streams/s while parallel transcoders encode uploads and Cache + Sharded DB keep titles <= 220ms.',
      },
      {
        id: 'yt-c',
        label: 'Store raw 4K uploads inside your Sharded DB beside titles and view counts.',
        feedback:
          'Databases are built for small structured records, not multi-GB video blobs. Save raw and encoded video in Object Storage + CDN, and reserve Sharded DB for metadata.',
      },
    ],
    correctOptionId: 'yt-b',
  },

  // Correct index: 2 (C)
  'boss-meta': {
    missionId: 'boss-meta',
    prompt:
      'A 100M-follower celebrity posts a photo. Why does pushing that post into every follower’s pre-built timeline fail at scale?',
    options: [
      {
        id: 'meta-a',
        label: 'Edge CDNs cannot cache photos uploaded by high-follower accounts.',
        feedback:
          'CDNs love viral photos because millions of fans fetch the exact same static asset. The bottleneck is copying one post into 100M personal feed caches on write.',
      },
      {
        id: 'meta-b',
        label: 'WAF Gateways treat every celebrity post as a bot DDoS wave.',
        feedback:
          'Gateways block malicious attack waves, not legitimate posts. Wire both locked sources through twin WAF Gateways, then think about 1 post triggering 100M feed writes.',
      },
      {
        id: 'meta-c',
        label: '100M fan-out writes flood workers and shards—merge celebrity posts on read via cache.',
        feedback:
          'Spot on—Hybrid Fan-Out pushes normal posts via Queue + Fan-Out Workers and serves viral celebrity reads from dual Caches. Wire both sources behind twin WAF Gateways.',
      },
    ],
    correctOptionId: 'meta-c',
  },

  // Correct index: 0 (A)
  'boss-whatsapp': {
    missionId: 'boss-whatsapp',
    prompt:
      '460 live messages/s and 20 video attachments/s arrive at once. What breaks if phones send 40 MB videos inside the chat WebSocket?',
    options: [
      {
        id: 'wa-a',
        label: 'Heavy media clogs live chat pipes—upload media out-of-band to Object Storage + CDN.',
        feedback:
          'Right—keep WebSockets light for instant text and send only a link in chat. Wire 2+ WebSocket Gateways with Queue + Sharded DB, and chunk media to Object Storage + CDN.',
      },
      {
        id: 'wa-b',
        label: 'WebSocket Gateways stop delivering text whenever a Queue is wired behind them.',
        feedback:
          'A Message Queue helps WebSockets hold messages for offline phones. The problem here is pushing huge binary uploads down low-latency chat connections.',
      },
      {
        id: 'wa-c',
        label: 'Running one WebSocket Gateway avoids session lookups and speeds up delivery.',
        feedback:
          'One WebSocket node caps at 450 req/s here (below 460 live chat/s) and is a single point of failure. Run 2+ WebSockets with a Cache for presence and a separate media lane.',
      },
    ],
    correctOptionId: 'wa-a',
  },

  // Correct index: 1 (B)
  'boss-stripe': {
    missionId: 'boss-stripe',
    prompt:
      'A checkout request times out right after SQL commits a $100 charge, and the merchant retries. What prevents a double charge?',
    options: [
      {
        id: 'st-a',
        label: 'Route payments to an async Read Replica so responses finish faster.',
        feedback:
          'Read Replicas cannot commit writes, and lower latency never eliminates network timeouts. Deduplicate retries with a unique key and protect commits with sync SQL.',
      },
      {
        id: 'st-b',
        label: 'Require a client Idempotency Key tied to the charge so retries replay result #1.',
        feedback:
          'Correct—Idempotency Keys stop duplicate charges on retry, while Sync SQL Primaries protect committed payments across crashes. Pair twin WAFs, Sync SQL, Replica, Queue, and Monitor.',
      },
      {
        id: 'st-c',
        label: 'Switch SQL to asynchronous replication so writes never wait for a standby.',
        feedback:
          'Async replication can drop recent committed charges if the primary crashes—and does not deduplicate retries. Use Sync SQL for >= 99.5% durability plus an Outbox Queue.',
      },
    ],
    correctOptionId: 'st-b',
  },

  // Correct index: 0 (A)
  'boss-netflix': {
    missionId: 'boss-netflix',
    prompt:
      'During a global premiere, Chaos crashes a server and spikes catalog traffic. Why keep Billing SQL separate from Watch History?',
    options: [
      {
        id: 'nf-a',
        label: 'So premiere spikes cannot starve or corrupt strict ACID billing while video keeps streaming.',
        feedback:
          'Spot on—bulkhead isolation and polyglot persistence contain blast radius: CDN streams 520 video/s, Sharded DB + Cache absorb premiere/history traffic, and Sync SQL guards 60 billing/s.',
      },
      {
        id: 'nf-b',
        label: 'Because Sharded NoSQL databases reject read queries during viral premieres.',
        feedback:
          'Sharded DB + Cache excel at high-volume catalog and watch-history traffic. Billing is isolated because payments need strict ACID durability without premiere contention.',
      },
      {
        id: 'nf-c',
        label: 'To route all 520 video streams/s through Billing SQL to verify subscriptions.',
        feedback:
          'Sending video streams through Billing SQL would overwhelm checkout immediately. Keep playback on Edge CDN → Object Storage, isolate Billing on Sync SQL, and deploy a Monitor.',
      },
    ],
    correctOptionId: 'nf-a',
  },
};

export function getMissionPrediction(missionId: string): MissionPrediction | null {
  if (!Object.prototype.hasOwnProperty.call(MISSION_PREDICTIONS, missionId)) {
    return null;
  }
  return MISSION_PREDICTIONS[missionId as ScoredCourseMissionId];
}

export function isCorrectPredictionOption(
  prediction: MissionPrediction,
  optionId: string,
): boolean {
  return prediction.correctOptionId === optionId;
}
