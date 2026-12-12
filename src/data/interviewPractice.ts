export type InterviewPracticeSkill =
  | 'requirements'
  | 'api'
  | 'schema-index'
  | 'storage-math'
  | 'retry-idempotency'
  | 'access-privacy'
  | 'observability'
  | 'failure-recovery'
  | 'staff-decision';

export interface InterviewPracticeDrill {
  /** Matches MissionDefinition['id'] */
  missionId: string;
  /** 1..14 curriculum progression index across the 14 challenges (omitted for sandbox) */
  stepNumber?: number;
  /** Primary interview competency trained on this challenge */
  skill: InterviewPracticeSkill;
  /** Additional competencies exercised in the same prompt */
  secondarySkills?: readonly InterviewPracticeSkill[];
  /** Concise uppercase-friendly badge label shown in the card header */
  focusLabel: string;
  /** Realistic product action grounding the question */
  productAction: string;
  /** One realistic prompt asking for a concrete design choice and trade-off */
  prompt: string;
  /** Short cue inside the optional think-before-reveal scratchpad */
  thinkingPrompt: string;
  /** Concrete API, schema/index, math, state, or alert line revealed with the answer */
  concreteSpec: string;
  /** Short worked answer revealed only on learner action */
  workedAnswer: string;
  /** Explicit trade-off statement: what you gain vs. what you give up */
  tradeoff: string;
}

export const REQUIRED_PRACTICE_SKILLS: readonly InterviewPracticeSkill[] = [
  'requirements',
  'api',
  'schema-index',
  'storage-math',
  'retry-idempotency',
  'access-privacy',
  'observability',
  'failure-recovery',
  'staff-decision',
];

export const CHALLENGE_INTERVIEW_PRACTICE_LIST: readonly InterviewPracticeDrill[] = [
  // =========================================================================
  // 01 · L1 — Request & Requirements Scoping
  // =========================================================================
  {
    missionId: 'L1',
    stepNumber: 1,
    skill: 'requirements',
    focusLabel: 'Requirements & Scope',
    productAction:
      'A user saves and opens a private bookmark on a launch-day web app (55 reads/s, 20 writes/s).',
    prompt:
      'Before drawing servers, which 2–3 requirements should you clarify first, and what trade-off do you accept by launching with one SQL database instead of adding caches or replicas upfront?',
    thinkingPrompt:
      'List 2–3 clarifying questions and the day-1 simplicity trade-off...',
    concreteSpec:
      'Scope: p99 <= 200ms · 75 req/s (73% reads) · single-region · ACID durability · no offline sync',
    workedAnswer:
      'Lock down the read/write split, latency target, durability bar, and explicit non-goals (such as multi-region active-active or offline conflict sync) before choosing boxes. At 75 req/s, one stateless App Server and one managed SQL DB hit every requirement with minimal code.',
    tradeoff:
      'You gain fast launch speed and simple ACID correctness, while accepting a single point of failure and vertical ceiling until traffic proves you need more.',
  },

  // =========================================================================
  // 02 · L2 — Concrete API Design
  // =========================================================================
  {
    missionId: 'L2',
    stepNumber: 2,
    skill: 'api',
    focusLabel: 'Concrete API Contract',
    productAction:
      'A user scrolls a live activity feed (GET /v1/feed) while new posts land at 50 writes/s across 3 App Servers.',
    prompt:
      'Design the paginated list API behind your Load Balancer: would you use offset pagination (?page=20) or keyset cursor pagination (?cursor=...), and what trade-off does your choice make when new posts arrive mid-scroll?',
    thinkingPrompt:
      'Sketch the endpoint shape plus the cursor vs. offset trade-off...',
    concreteSpec:
      'GET /v1/feed?limit=20&cursor=2026-12-12T07:00Z_9812 -> 200 { items[], nextCursor }',
    workedAnswer:
      'Expose opaque keyset cursors encoding the last row’s (created_at, id) so any stateless App Server seeks directly to the next 20 items via index without duplicating or skipping posts as new writes arrive. Pair with POST /v1/feed returning 201 Created and the new item ID.',
    tradeoff:
      'Keyset cursors keep deep scrolling fast and drift-free under live writes, but give up arbitrary "jump to page 12" navigation.',
  },

  // =========================================================================
  // 03 · L3 — Schema & Composite Index Design
  // =========================================================================
  {
    missionId: 'L3',
    stepNumber: 3,
    skill: 'schema-index',
    focusLabel: 'Schema & Index',
    productAction:
      'On a cache miss, your App Server queries SQL for a user’s 20 newest saved items.',
    prompt:
      'What table schema and index should back WHERE user_id = ? ORDER BY created_at DESC LIMIT 20, and what write-path trade-off comes with adding that index at 40 writes/s?',
    thinkingPrompt:
      'Name the columns, composite index order, and read vs. write trade-off...',
    concreteSpec:
      'CREATE INDEX idx_saved_user_recent ON saved_items (user_id, created_at DESC, item_id);',
    workedAnswer:
      'Model saved_items(user_id, item_id, created_at, title) with a composite B-Tree index on (user_id, created_at DESC, item_id). On cache misses, SQL reads only that user’s top 20 index entries in order instead of scanning and sorting every row the user ever saved.',
    tradeoff:
      'You cut cold-miss read latency and DB CPU sharply, at the cost of extra index storage/RAM and an extra B-Tree update on every insert or delete.',
  },

  // =========================================================================
  // 04 · L4 — Storage & Egress Capacity Math
  // =========================================================================
  {
    missionId: 'L4',
    stepNumber: 4,
    skill: 'storage-math',
    focusLabel: 'Storage & Egress Math',
    productAction:
      'Shoppers load 300 KB product photos at 260 static req/s while sellers upload 10,000 new photos/day.',
    prompt:
      'Estimate daily CDN egress and 1-year object storage growth (original + 2 thumbnails ≈ 1.5 MB/photo). Should you pre-generate those sizes on upload or resize on demand at the edge?',
    thinkingPrompt:
      'Work out daily TB egress, yearly TB storage, and pre-resize vs. on-demand...',
    concreteSpec:
      'Egress: 260/s × 300 KB = 78 MB/s ≈ 6.7 TB/day | Storage: 10k/day × 1.5 MB × 365 ≈ 5.5 TB/yr',
    workedAnswer:
      'Outbound egress (~6.7 TB/day, ~624 Mbps) dominates cost far more than 1-year storage (~5.5 TB), so keeping 90%+ of hits on CDN is critical. Pre-generate the 2–3 core card/detail sizes on upload for predictable reads, and defer rare sizes to on-demand edge resizing.',
    tradeoff:
      'Eager resizing pays upfront worker CPU and ~1.5× storage for rarely viewed photos, but avoids cold-hit resize latency spikes and origin CPU bursts.',
  },

  // =========================================================================
  // 05 · L5 — Read Model Schema & Denormalization
  // =========================================================================
  {
    missionId: 'L5',
    stepNumber: 5,
    skill: 'schema-index',
    secondarySkills: ['api'],
    focusLabel: 'Read Model & Schema',
    productAction:
      'A shopper opens a product page displaying item details, review count, and average rating at 420 reads/s.',
    prompt:
      'Running live COUNT(*) and AVG() queries across millions of reviews stresses even Read Replicas. Would you aggregate on read or maintain denormalized review_count / rating_sum columns updated on write, and what trade-off do you accept?',
    thinkingPrompt:
      'Compare live SQL aggregation vs. denormalized summary columns...',
    concreteSpec:
      'products(id, ..., review_count INT, rating_sum INT) updated with INSERT INTO reviews',
    workedAnswer:
      'Store review_count and rating_sum on products (or a 1:1 product_stats table) and update them inside the review write transaction—or batch updates asynchronously for hot items. Product reads become a single primary-key lookup instead of scanning thousands of review rows.',
    tradeoff:
      'You accept extra write-path row-lock contention on viral items (or brief counter lag if batched) in exchange for constant-time, replica-friendly reads.',
  },

  // =========================================================================
  // 06 · L6 — Async API, State Machine & Idempotent Retries
  // =========================================================================
  {
    missionId: 'L6',
    stepNumber: 6,
    skill: 'retry-idempotency',
    secondarySkills: ['api'],
    focusLabel: 'Async API & Idempotent Retries',
    productAction:
      'A creator finishes a 2 GB upload on flaky mobile Wi-Fi, and the app retries POST /v1/uploads/{id}/complete twice after a timeout.',
    prompt:
      'Sketch the async upload API states (INITIATED -> READY/FAILED) and explain how you make /complete idempotent so retries never enqueue duplicate transcode jobs. What trade-off does an async status API add?',
    thinkingPrompt:
      'Outline the state transitions, idempotency guard, and client UX trade-off...',
    concreteSpec:
      'UPDATE uploads SET status="QUEUED" WHERE id=$1 AND status="INITIATED" RETURNING job_id',
    workedAnswer:
      'Split the flow into POST /v1/uploads (returns upload_id + chunk targets), POST /v1/uploads/{id}/complete (returns 202 Accepted + job_id), and GET /v1/uploads/{id} for progress. Guard /complete with a conditional SQL transition (INITIATED -> QUEUED); retries see the existing state and return the same job_id without re-enqueueing.',
    tradeoff:
      'You add a metadata state table and client polling/webhook handling, in exchange for safe mobile retries and zero wasted duplicate GPU transcode jobs.',
  },

  // =========================================================================
  // 07 · L7 — Access Control & Privacy at the Edge
  // =========================================================================
  {
    missionId: 'L7',
    stepNumber: 7,
    skill: 'access-privacy',
    focusLabel: 'Access Control & Privacy',
    productAction:
      'A signed-in customer fetches GET /v1/orders/{orderId} through your API Gateway while bots probe sequential IDs.',
    prompt:
      'Rate limiting slows scrapers, but what authorization and privacy defenses must pair with your Gateway (ownership checks, ID design, log redaction)? What is the trade-off between stateless JWT checks at the edge vs. a central session store?',
    thinkingPrompt:
      'List object-level auth + privacy controls and JWT vs. session-store trade-off...',
    concreteSpec:
      'AuthZ: WHERE id=$1 AND owner_id=$sub · random ULID/UUID IDs · redact tokens/emails in WAF logs',
    workedAnswer:
      'Enforce object-level ownership on every read (owner_id = auth.sub) so valid tokens cannot fetch someone else’s order, use unguessable UUID/ULID order IDs to stop enumeration, and scrub Authorization headers and PII before writing Gateway access logs.',
    tradeoff:
      'Stateless short-lived JWTs verify at the Gateway with zero DB hops, but cannot be revoked immediately if stolen without adding a Redis revocation check or very short TTLs.',
  },

  // =========================================================================
  // 08 · L8 — Shard Key Selection & Storage Capacity Math
  // =========================================================================
  {
    missionId: 'L8',
    stepNumber: 8,
    skill: 'storage-math',
    secondarySkills: ['schema-index'],
    focusLabel: 'Shard Key & Storage Math',
    productAction:
      'A multi-tenant app writes 260 events/s (~1.5 KB/event with index overhead, 1-year retention) and queries recent events per workspace.',
    prompt:
      'Estimate 1-year raw and 3× replicated storage, then pick a shard key among event_id, workspace_id, or (workspace_id, day_bucket). What trade-off separates even write spread from fast per-workspace reads?',
    thinkingPrompt:
      'Compute raw + 3× TB/yr, choose a shard key, and weigh hot shards vs. scatter reads...',
    concreteSpec:
      '260/s × 86.4k ≈ 22.5M/day × 1.5 KB ≈ 33.7 GB/day -> 12.3 TB/yr raw (~37 TB @ 3× repl)',
    workedAnswer:
      'Plan for ~12.3 TB/yr raw (~37 TB at 3× replication, plus ~25% LSM compaction headroom). Sharding by event_id scatters every workspace query across all shards, while workspace_id alone lets one huge tenant overheat a shard; (workspace_id, day_bucket) keeps recent reads on 1–2 shards and rotates hot writes onto fresh shards daily.',
    tradeoff:
      'Time-bucketing avoids permanent single-tenant hotspots and simplifies TTL expiry, at the cost of fanning out multi-week queries across several buckets.',
  },

  // =========================================================================
  // 09 · L9 — Observability & Failure Recovery Runbook
  // =========================================================================
  {
    missionId: 'L9',
    stepNumber: 9,
    skill: 'observability',
    secondarySkills: ['failure-recovery'],
    focusLabel: 'Observability & Recovery',
    productAction:
      'During a regional brownout, p99 latency spikes and 5xx errors climb while your Monitor restarts crashed nodes.',
    prompt:
      'Which 2–3 signals should page on-call (SLO burn rate vs. per-node CPU), and what is your first 5-minute recovery sequence? Why does alerting on user-visible error burn beat paging on CPU spikes?',
    thinkingPrompt:
      'Pick page-worthy alerts, first 5-min recovery steps, and speed vs. noise trade-off...',
    concreteSpec:
      'Page: SLO burn (5xx > 1% or p99 > 250ms for 5m) + DB lag | First 5m: scope -> rollback/shift -> shed',
    workedAnswer:
      'Page on multi-window SLO error-budget burn (5xx rate and p99 latency) plus hard dependency health (DB saturation or replica lag), keeping node CPU on dashboards for diagnosis. In the first 5 minutes: confirm blast radius with trace IDs, roll back any recent change or shift traffic out of the degraded zone, and shed non-critical work before scaling.',
    tradeoff:
      'Multi-window burn alerts wait a few minutes before paging—slightly slower on sudden blackouts—but eliminate alert fatigue from noisy, self-healing CPU spikes.',
  },

  // =========================================================================
  // 10 · B1 (YouTube) — Storage Math, Signed Edge Access & Staff Trade-Offs
  // =========================================================================
  {
    missionId: 'boss-youtube',
    stepNumber: 10,
    skill: 'access-privacy',
    secondarySkills: ['storage-math', 'staff-decision'],
    focusLabel: 'Storage Math & Signed Edge Access',
    productAction:
      'A creator changes a 1080p video from PRIVATE to UNLISTED—and later revokes access—while viewers stream segments globally from CDN.',
    prompt:
      'Estimate 1-year storage for 1,000 uploaded video hours/day across an ABR ladder (~4 GB/hr combined), then design CDN access control for private/unlisted videos without routing video bytes through App Servers. What trade-off does signed token TTL create?',
    thinkingPrompt:
      'Estimate PB/yr, outline signed cookie/URL auth, and weigh revocation vs. refresh load...',
    concreteSpec:
      '1,000 hr/day × 4 GB/hr = 4 TB/day ≈ 1.46 PB/yr | Metadata API authZ -> 10m signed CDN cookie on /vid/{id}/*',
    workedAnswer:
      'At ~4 TB/day (~1.46 PB/yr before cold-tier lifecycle rules), video bytes must stay on CDN and Object Storage. Check ACLs once in the Metadata API, then mint a short-lived signed CDN cookie scoped to /vid/{id}/* so edge nodes verify access locally while serving the exact same cached segment files to authorized viewers.',
    tradeoff:
      'Shorter cookie TTLs revoke leaked or newly private videos within minutes, but raise metadata token-refresh QPS and require seamless client renewal mid-playback.',
  },

  // =========================================================================
  // 11 · B2 (Meta) — Privacy Filtering & Feed Consistency Decisions
  // =========================================================================
  {
    missionId: 'boss-meta',
    stepNumber: 11,
    skill: 'access-privacy',
    secondarySkills: ['staff-decision'],
    focusLabel: 'Privacy Filtering & Feed Trade-Offs',
    productAction:
      'A user narrows a post from Public to "Friends Only" or blocks a follower right after fan-out copied the post into cached timelines.',
    prompt:
      'Pre-computed follower feeds make reads fast, but audience rules change after fan-out. Should you enforce privacy and block lists at write-time fan-out, read-time hydration, or both—and what latency vs. privacy-leak trade-off do you accept?',
    thinkingPrompt:
      'Decide what is cached in timelines and where ACL/block enforcement runs...',
    concreteSpec:
      'Feed cache: [post_id, author_id, score] -> read-time batch ACL & block check + async delete purge',
    workedAnswer:
      'Store only lightweight pointers (post_id, author_id, score) in fan-out feed caches—never full post bodies—and evaluate visibility ACLs and block lists in batch during read-time hydration, backed by async purge on delete. Write-time filtering avoids wasted fan-out work, while read-time hydration is the authoritative privacy gate.',
    tradeoff:
      'Read-time privacy filtering adds ~5–10ms and a batched graph/ACL lookup to every feed load, but guarantees audience edits and blocks apply immediately without leaking stale cached posts.',
  },

  // =========================================================================
  // 12 · B3 (WhatsApp) — Delivery Retries, Idempotency & Retention Privacy
  // =========================================================================
  {
    missionId: 'boss-whatsapp',
    stepNumber: 12,
    skill: 'retry-idempotency',
    secondarySkills: ['access-privacy', 'staff-decision'],
    focusLabel: 'Delivery Retries & Retention Privacy',
    productAction:
      'A commuter taps Send in a subway tunnel; the phone disconnects and retries the same message over WebSocket while the recipient is offline.',
    prompt:
      'Specify the client-to-server retry and deduplication contract so reconnects never create duplicate chat bubbles, and decide how long servers retain undelivered ciphertext. What trade-off separates delete-after-delivery from cloud-synced history?',
    thinkingPrompt:
      'Define the dedupe key/ACK contract and ephemeral vs. cloud-history trade-off...',
    concreteSpec:
      'SEND { client_msg_id, chat_id, ciphertext } -> UNIQUE(sender_id, client_msg_id) -> ACK { msg_id } | 30d TTL',
    workedAnswer:
      'Send a client-generated UUID client_msg_id and deduplicate on (sender_id, client_msg_id) over a bounded window so retries return the original server msg_id ACK instead of creating duplicate messages. Hold undelivered ciphertext in the offline queue up to a fixed TTL (e.g., 30 days) and delete it immediately after the recipient device ACKs delivery.',
    tradeoff:
      'Delete-after-delivery minimizes server storage and privacy breach exposure, but sacrifices instant multi-device cloud history unless users opt into encrypted backups.',
  },

  // =========================================================================
  // 13 · B4 (Stripe) — Uncertain-State Failure Recovery & Payment Privacy
  // =========================================================================
  {
    missionId: 'boss-stripe',
    stepNumber: 13,
    skill: 'failure-recovery',
    secondarySkills: ['access-privacy', 'staff-decision'],
    focusLabel: 'Uncertain Recovery & PCI Privacy',
    productAction:
      'Your payment server calls a card network and the TCP connection times out after 12s—you do not know whether the card was charged.',
    prompt:
      'How do you model and recover from this ambiguous timeout without double-charging or silently losing a payment, and how do you isolate raw card PANs from app servers and logs? What UX vs. certainty trade-off do you accept?',
    thinkingPrompt:
      'Model the unknown state + async reconciliation, PCI vault boundary, and UX trade-off...',
    concreteSpec:
      'State: PENDING_UNKNOWN -> async processor status/void reconciler | PCI vault: PAN -> pm_tok_...',
    workedAnswer:
      'Never mark a processor timeout as "declined" or blindly issue a second charge: persist status = PENDING_UNKNOWN with the network reference ID, and run an async reconciler to query settlement (or trigger an idempotent void/reversal). Isolate raw card PAN/CVV inside a dedicated PCI tokenization vault so checkout servers, queues, and logs only see opaque pm_tok_ tokens.',
    tradeoff:
      'Returning an honest "confirming" status adds brief checkout latency and webhook handling—and tokenization adds one vault hop—in exchange for zero silent double-charges and minimal PCI audit scope.',
  },

  // =========================================================================
  // 14 · B5 (Netflix) — Staff Decisions, Multi-Lane Observability & Recovery
  // =========================================================================
  {
    missionId: 'boss-netflix',
    stepNumber: 14,
    skill: 'staff-decision',
    secondarySkills: ['observability', 'failure-recovery'],
    focusLabel: 'Staff Decisions & Cell Recovery',
    productAction:
      'A flagship premiere drops globally across all 8 lanes while a bad config push raises 5xx errors inside one regional cell.',
    prompt:
      'Choose the single North-Star SLI and lane signals that trigger automatic rollback, and decide as Staff Engineer which lanes stay strictly isolated vs. what multi-region complexity you intentionally defer. What operational trade-off comes with progressive cell rollouts?',
    thinkingPrompt:
      'Pick the North-Star SLI, rollback gate, isolation/deferral call, and rollout trade-off...',
    concreteSpec:
      'North-Star SLI: Stream Play Starts (SPS) + Billing durability | Rollout: 1% canary -> 1 cell -> global',
    workedAnswer:
      'Gate every rollout on Stream Play Starts (SPS) plus per-lane 5xx/p99 golden signals and Billing durability—auto-rolling back the canary cell in seconds before ever shifting global DNS. Isolate Billing SQL and Open Connect streaming from Watch History/Recs, and defer active-active multi-region Billing writes until business scale justifies cross-region commit latency.',
    tradeoff:
      'Cell-by-cell progressive rollouts slow global config launches and add control-plane overhead, but contain every bad release to a small slice of viewers.',
  },
];

export const SANDBOX_INTERVIEW_PRACTICE: InterviewPracticeDrill = {
  missionId: 'sandbox',
  skill: 'staff-decision',
  secondarySkills: ['storage-math', 'retry-idempotency', 'observability'],
  focusLabel: 'Graduation Defense',
  productAction:
    'You are defending a 1,000,000-DAU photo feed (20 req/user/day, 90% reads, 5× peak ≈ 232 avg / 1,158 peak req/s) built in the Sandbox.',
  prompt:
    'Separate your read and upload paths, name one user-facing alert, explain how you handle duplicate uploads and stale feeds, and pick one component you intentionally defer until 2× demand. Why defend simplicity first?',
  thinkingPrompt:
    'State your path split, 1 alert, dedupe/staleness strategy, and deferred tier...',
  concreteSpec:
    '20M req/day -> 232 avg / 1,158 peak req/s (1,042 reads · 116 writes) | Defer DB sharding until write wall',
  workedAnswer:
    'Serve photo bytes from CDN + Object Storage and feed metadata from Cache + SQL, while sending uploads via presigned chunks with an upload_id idempotency key. Page on 5xx/p99 SLO burn (not raw CPU), allow brief feed staleness with read-your-own-upload bypass, and defer database sharding until primary writes actually saturate.',
  tradeoff:
    'Starting with the simplest resilient topology cuts cost and operational risk while preserving clean seams (stateless API, CDN, cursor pagination) to scale at 2× demand.',
};

export const CHALLENGE_INTERVIEW_PRACTICE_BY_ID: Readonly<
  Record<string, InterviewPracticeDrill>
> = Object.fromEntries(
  CHALLENGE_INTERVIEW_PRACTICE_LIST.map((drill) => [drill.missionId, drill]),
);

export const TOTAL_PRACTICE_CHALLENGES = CHALLENGE_INTERVIEW_PRACTICE_LIST.length;

export function getInterviewPracticeForMission(
  missionId: string,
): InterviewPracticeDrill | null {
  if (missionId === SANDBOX_INTERVIEW_PRACTICE.missionId) {
    return SANDBOX_INTERVIEW_PRACTICE;
  }
  return CHALLENGE_INTERVIEW_PRACTICE_BY_ID[missionId] ?? null;
}
