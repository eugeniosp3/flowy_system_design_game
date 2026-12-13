import { CLOUD_PROVIDERS, getNodeDisplayMeta } from '../data/cloudProviders';
import { COMPONENT_GUIDES, PLAIN_BUILDING_LABELS } from '../data/componentGuides';
import { getLessonGuide } from '../data/lessonGuides';
import { getLessonPlaybook } from '../data/lessonPlaybooks';
import { NODE_CATALOG } from '../data/nodeCatalog';
import type {
  CloudProviderId,
  LessonGuideContent,
  MissionDefinition,
  NodeKind,
  SimulationState,
} from '../types/game';

export const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const OPENROUTER_KEY_COOKIE = 'strata_openrouter_key';
export const OPENROUTER_MODEL_COOKIE = 'strata_openrouter_model';
export const TUTOR_CHAT_OPEN_COOKIE = 'strata_tutor_open';
export const TUTOR_RAIL_WIDTH_COOKIE = 'strata_rail_width';
export const TUTOR_CHAT_COOKIE_PREFIX = 'strata_chat_';
const COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days
const MAX_COOKIE_CHUNK_BYTES = 3400;
const MAX_CHAT_CHUNKS = 6; // ~20 KB per lesson safely within browser per-cookie 4KB limits

export interface CookieStoreLike {
  cookie: string;
}

export interface OpenRouterModelOption {
  id: string;
  label: string;
  provider: string;
  inputPerM: string;
  outputPerM: string;
  cacheReadPerM: string;
  blurb: string;
}

export const OPENROUTER_MODELS: readonly OpenRouterModelOption[] = [
  {
    id: 'google/gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    provider: 'Google',
    inputPerM: '$1.50',
    outputPerM: '$7.50',
    cacheReadPerM: '$0.075',
    blurb: 'Fast, code-savvy default · 95% prompt cache savings',
  },
  {
    id: 'anthropic/claude-sonnet-5.5',
    label: 'Claude Sonnet 5.5',
    provider: 'Anthropic',
    inputPerM: '$2.00',
    outputPerM: '$10.00',
    cacheReadPerM: '$0.10',
    blurb: 'Deep architecture & code tutor · 95% cache savings',
  },
  {
    id: 'openai/gpt-6.2-sol',
    label: 'GPT-6.2 Sol',
    provider: 'OpenAI',
    inputPerM: '$2.00',
    outputPerM: '$10.00',
    cacheReadPerM: '$0.10',
    blurb: 'Sharp reasoning & engineering Q&A · 95% cache savings',
  },
  {
    id: 'anthropic/claude-haiku-5.5',
    label: 'Claude Haiku 5.5',
    provider: 'Anthropic',
    inputPerM: '$0.10',
    outputPerM: '$0.50',
    cacheReadPerM: '$0.01',
    blurb: 'Ultra-cheap & instant answers · 90% cache savings',
  },
  {
    id: 'deepseek/deepseek-v4.1-flash',
    label: 'DeepSeek V4.1 Flash',
    provider: 'DeepSeek',
    inputPerM: '$0.15',
    outputPerM: '$0.20',
    cacheReadPerM: '$0.02',
    blurb: 'Budget coding specialist · ~87% cache savings',
  },
];

export const DEFAULT_OPENROUTER_MODEL_ID = OPENROUTER_MODELS[0].id;

export interface TutorUsageStats {
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  costUsd?: number;
}

export interface TutorChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelId?: string;
  usage?: TutorUsageStats;
  error?: boolean;
}

export interface OpenRouterContentPart {
  type: 'text';
  text: string;
  cache_control?: { type: 'ephemeral' };
}

export interface OpenRouterWireMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | OpenRouterContentPart[];
}

export interface OpenRouterChatRequestPayload {
  model: string;
  messages: OpenRouterWireMessage[];
  stream: boolean;
  max_tokens: number;
  reasoning: { effort: 'low' };
  usage: { include: true };
  session_id: string;
}

function resolveCookieStore(store?: CookieStoreLike | null): CookieStoreLike | null {
  if (store !== undefined) return store;
  if (typeof document === 'undefined') return null;
  return document;
}

function isSecureOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location?.protocol === 'https:';
}

function readRawCookie(name: string, store?: CookieStoreLike | null): string | null {
  const target = resolveCookieStore(store);
  if (!target || typeof target.cookie !== 'string') return null;
  const pairs = target.cookie.split(';');
  const prefix = `${name}=`;
  for (let i = 0; i < pairs.length; i += 1) {
    const trimmed = pairs[i].trim();
    if (trimmed.startsWith(prefix)) {
      return trimmed.slice(prefix.length);
    }
  }
  return null;
}

function readCookie(name: string, store?: CookieStoreLike | null): string {
  const rawValue = readRawCookie(name, store);
  if (rawValue === null) return '';
  try {
    return decodeURIComponent(rawValue);
  } catch {
    return rawValue;
  }
}

function writeRawCookie(
  name: string,
  rawEncodedValue: string,
  maxAgeSec: number,
  store?: CookieStoreLike | null,
): void {
  const target = resolveCookieStore(store);
  if (!target) return;
  const secureFlag = isSecureOrigin() ? '; Secure' : '';
  const expiry =
    maxAgeSec <= 0
      ? '; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT'
      : `; Max-Age=${maxAgeSec}`;
  target.cookie = `${name}=${rawEncodedValue}; Path=/; SameSite=Lax${expiry}${secureFlag}`;
}

function writeCookie(
  name: string,
  value: string,
  maxAgeSec: number,
  store?: CookieStoreLike | null,
): void {
  writeRawCookie(name, encodeURIComponent(value), maxAgeSec, store);
}

/**
 * OpenRouter API key storage — strictly persisted in browser cookies ONLY.
 * Clearing browser cookies removes the key completely.
 */
export function loadOpenRouterKey(store?: CookieStoreLike | null): string {
  return readCookie(OPENROUTER_KEY_COOKIE, store).trim();
}

export function saveOpenRouterKey(key: string, store?: CookieStoreLike | null): void {
  const trimmed = key.trim();
  if (!trimmed) {
    clearOpenRouterKey(store);
    return;
  }
  writeCookie(OPENROUTER_KEY_COOKIE, trimmed, COOKIE_MAX_AGE_SEC, store);
}

export function clearOpenRouterKey(store?: CookieStoreLike | null): void {
  writeCookie(OPENROUTER_KEY_COOKIE, '', 0, store);
}

export function loadOpenRouterModel(store?: CookieStoreLike | null): string {
  const saved = readCookie(OPENROUTER_MODEL_COOKIE, store).trim();
  if (OPENROUTER_MODELS.some((m) => m.id === saved)) {
    return saved;
  }
  return DEFAULT_OPENROUTER_MODEL_ID;
}

export function saveOpenRouterModel(modelId: string, store?: CookieStoreLike | null): void {
  if (!OPENROUTER_MODELS.some((m) => m.id === modelId)) {
    return;
  }
  writeCookie(OPENROUTER_MODEL_COOKIE, modelId, COOKIE_MAX_AGE_SEC, store);
}

export function clearOpenRouterModel(store?: CookieStoreLike | null): void {
  writeCookie(OPENROUTER_MODEL_COOKIE, '', 0, store);
}

function sanitizeMissionCookieKey(missionId: string): string {
  return missionId.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getChatChunkCookieName(missionId: string, chunkIndex: number): string {
  return `${TUTOR_CHAT_COOKIE_PREFIX}${sanitizeMissionCookieKey(missionId)}_${chunkIndex}`;
}

export interface PersistedTutorThread {
  sessionId: string;
  messages: TutorChatMessage[];
}

interface CompactPersistedThread {
  s: string;
  m: Array<{
    r: 'u' | 'a';
    c: string;
    m?: string;
    u?: TutorUsageStats;
    e?: 1;
  }>;
}

function encodeThreadForCookies(sessionId: string, messages: readonly TutorChatMessage[]): string {
  const payload: CompactPersistedThread = {
    s: sessionId,
    m: messages
      .filter((msg) => msg.content.trim().length > 0)
      .map((msg) => ({
        r: msg.role === 'user' ? 'u' : 'a',
        c: msg.content,
        ...(msg.modelId ? { m: msg.modelId } : {}),
        ...(msg.usage ? { u: msg.usage } : {}),
        ...(msg.error ? { e: 1 as const } : {}),
      })),
  };
  return encodeURIComponent(JSON.stringify(payload));
}

/**
 * Loads the persisted chat thread for a lesson from chunked browser cookies.
 * Returns null if no saved chat exists or cookies were cleared.
 */
export function loadLessonChatCookie(
  missionId: string,
  store?: CookieStoreLike | null,
): PersistedTutorThread | null {
  let encoded = '';
  for (let i = 0; i < MAX_CHAT_CHUNKS; i += 1) {
    const chunk = readRawCookie(getChatChunkCookieName(missionId, i), store);
    if (chunk === null) break;
    encoded += chunk;
  }
  if (!encoded) return null;

  try {
    const parsed = JSON.parse(decodeURIComponent(encoded)) as Partial<CompactPersistedThread>;
    if (!parsed || typeof parsed.s !== 'string' || !Array.isArray(parsed.m)) {
      return null;
    }
    const messages: TutorChatMessage[] = [];
    for (let i = 0; i < parsed.m.length; i += 1) {
      const item = parsed.m[i];
      if (!item || (item.r !== 'u' && item.r !== 'a') || typeof item.c !== 'string') {
        continue;
      }
      messages.push({
        id: `restored-${i}-${item.r}`,
        role: item.r === 'u' ? 'user' : 'assistant',
        content: item.c,
        ...(typeof item.m === 'string' ? { modelId: item.m } : {}),
        ...(item.u && typeof item.u === 'object' ? { usage: item.u } : {}),
        ...(item.e === 1 ? { error: true } : {}),
      });
    }
    if (messages.length === 0) return null;
    return {
      sessionId: parsed.s,
      messages,
    };
  } catch {
    return null;
  }
}

/**
 * Saves a lesson's chat messages + sticky session ID across chunked browser cookies.
 * Automatically trims oldest messages if the encoded thread exceeds the ~20 KB cookie budget,
 * and expires any unused trailing chunks so stale bytes never corrupt shorter threads.
 */
export function saveLessonChatCookie(
  missionId: string,
  sessionId: string,
  messages: readonly TutorChatMessage[],
  store?: CookieStoreLike | null,
): void {
  const nonEmpty = messages.filter((msg) => msg.content.trim().length > 0);
  if (nonEmpty.length === 0) {
    clearLessonChatCookie(missionId, store);
    return;
  }

  const maxTotalBytes = MAX_COOKIE_CHUNK_BYTES * MAX_CHAT_CHUNKS;
  let kept = [...nonEmpty];
  let encoded = encodeThreadForCookies(sessionId, kept);

  while (encoded.length > maxTotalBytes && kept.length > 1) {
    kept.shift();
    encoded = encodeThreadForCookies(sessionId, kept);
  }

  if (encoded.length > maxTotalBytes && kept.length === 1) {
    // Truncate an extraordinarily long single message cleanly so it still fits
    const single = kept[0];
    const maxChars = Math.max(200, Math.floor((maxTotalBytes - 240) / 3));
    kept = [{ ...single, content: single.content.slice(-maxChars) }];
    encoded = encodeThreadForCookies(sessionId, kept);
  }

  const chunkCount = Math.min(
    MAX_CHAT_CHUNKS,
    Math.ceil(encoded.length / MAX_COOKIE_CHUNK_BYTES),
  );
  for (let i = 0; i < MAX_CHAT_CHUNKS; i += 1) {
    const cookieName = getChatChunkCookieName(missionId, i);
    if (i < chunkCount) {
      const slice = encoded.slice(
        i * MAX_COOKIE_CHUNK_BYTES,
        (i + 1) * MAX_COOKIE_CHUNK_BYTES,
      );
      writeRawCookie(cookieName, slice, COOKIE_MAX_AGE_SEC, store);
    } else {
      writeRawCookie(cookieName, '', 0, store);
    }
  }
}

export function clearLessonChatCookie(
  missionId: string,
  store?: CookieStoreLike | null,
): void {
  for (let i = 0; i < MAX_CHAT_CHUNKS; i += 1) {
    writeRawCookie(getChatChunkCookieName(missionId, i), '', 0, store);
  }
}

export function loadTutorChatOpenCookie(store?: CookieStoreLike | null): boolean {
  return readCookie(TUTOR_CHAT_OPEN_COOKIE, store) === '1';
}

export function saveTutorChatOpenCookie(open: boolean, store?: CookieStoreLike | null): void {
  if (open) {
    writeCookie(TUTOR_CHAT_OPEN_COOKIE, '1', COOKIE_MAX_AGE_SEC, store);
  } else {
    writeCookie(TUTOR_CHAT_OPEN_COOKIE, '', 0, store);
  }
}

export function loadRailWidthCookie(store?: CookieStoreLike | null): number | null {
  const raw = readCookie(TUTOR_RAIL_WIDTH_COOKIE, store).trim();
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 260 ? parsed : null;
}

export function saveRailWidthCookie(widthPx: number | null, store?: CookieStoreLike | null): void {
  if (widthPx === null || !Number.isFinite(widthPx)) {
    writeCookie(TUTOR_RAIL_WIDTH_COOKIE, '', 0, store);
    return;
  }
  writeCookie(TUTOR_RAIL_WIDTH_COOKIE, String(Math.round(widthPx)), COOKIE_MAX_AGE_SEC, store);
}

/**
 * Clears all AI Tutor cookies (API key, selected model, chat-open flag, rail width,
 * and every per-lesson chat chunk cookie).
 */
export function clearAllTutorCookies(store?: CookieStoreLike | null): void {
  clearOpenRouterKey(store);
  clearOpenRouterModel(store);
  saveTutorChatOpenCookie(false, store);
  saveRailWidthCookie(null, store);

  const target = resolveCookieStore(store);
  if (!target || typeof target.cookie !== 'string') return;
  const pairs = target.cookie.split(';');
  for (let i = 0; i < pairs.length; i += 1) {
    const trimmed = pairs[i].trim();
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = trimmed.slice(0, eqIdx);
    if (name.startsWith(TUTOR_CHAT_COOKIE_PREFIX)) {
      writeRawCookie(name, '', 0, store);
    }
  }
}

function formatTrafficLines(traffic: MissionDefinition['traffic']): string {
  const entries: Array<[string, number]> = [
    ['API Reads', traffic.read],
    ['DB Writes', traffic.write],
    ['Static / Media', traffic.static],
    ['Heavy Video Uploads', traffic.freight_truck],
    ['Live Chat / WebSocket', traffic.realtime],
    ['Viral Celebrity Spikes', traffic.celebrity],
    ['Payments', traffic.payment],
    ['Bot Attacks', traffic.attack],
  ];
  return entries
    .filter(([, qps]) => qps > 0)
    .map(([label, qps]) => `- ${label}: ${qps} req/s`)
    .join('\n');
}

function formatComponentCatalogBlock(
  unlockedKinds: readonly NodeKind[],
  cloudProvider: CloudProviderId,
): string {
  const kinds = Array.from(new Set<NodeKind>(['internet', ...unlockedKinds]));
  return kinds
    .map((kind) => {
      const cat = NODE_CATALOG[kind];
      const guide = COMPONENT_GUIDES[kind];
      const meta = getNodeDisplayMeta(kind, cloudProvider);
      const variants =
        guide.variants && guide.variants.length > 0
          ? ` | Configurable Modes (${guide.variantGroupLabel ?? 'Mode'}): ${guide.variants
              .map((v) => `${v.label} [${v.simEffect}]`)
              .join('; ')}`
          : '';
      return `- ${PLAIN_BUILDING_LABELS[kind]} (kind=${kind}, cloud=${meta.serviceName}): cap=${cat.baseCapacityQps} req/s, baseLatency=${cat.baseLatencyMs}ms, cost=$${cat.costPerHour}/hr, maxCount=${guide.maxCount}. ${guide.whatIsIt} Scaling: ${guide.scalingRule}${variants}`;
    })
    .join('\n');
}

/**
 * Builds the 100% static, deterministic lesson + component reference prompt for a given
 * mission and cloud provider. Kept byte-identical across turns so OpenRouter / upstream
 * providers hit prompt caching on every follow-up question in the lesson.
 */
export function buildStaticLessonSystemPrompt(
  mission: MissionDefinition,
  cloudProvider: CloudProviderId,
  guide: LessonGuideContent = getLessonGuide(mission.id),
): string {
  const cloud = CLOUD_PROVIDERS[cloudProvider];
  const playbook = getLessonPlaybook(mission.id);
  const trafficBlock = formatTrafficLines(mission.traffic);
  const catalogBlock = formatComponentCatalogBlock(mission.unlockedKinds, cloudProvider);

  const procedureLines = guide.labProcedure
    .map((step, i) => `${i + 1}. ${step}`)
    .join('\n');
  const configLines = guide.configConsiderations
    .map((c) => `- ${c.setting}: ${c.consideration}`)
    .join('\n');
  const guidePointLines = guide.guidePoints
    .map((p) => `- ${p.lead}: ${(p.details ?? []).join(' ')}`)
    .join('\n');
  const solutionPointLines = guide.solutionPoints
    .map((p) => `- ${p.lead}: ${(p.details ?? []).join(' ')}`)
    .join('\n');
  const termLines = [...guide.guideTerms, ...guide.calledOutTerms]
    .map((t) => `- ${t.term}: ${t.plainMeaning}`)
    .join('\n');
  const probeLines = mission.staffProbes
    .map((p, i) => `${i + 1}. Q: ${p.question}\n   A: ${p.staffAnswer} (${p.ddiaTag})`)
    .join('\n');
  const playbookOpsLines = playbook.operationalSteps
    .map((s, i) => `${i + 1}. ${s.lead}: ${(s.details ?? []).join(' ')}`)
    .join('\n');
  const playbookScaleLines = playbook.scaleBoundaries
    .map((s) => `- ${s.lead}: ${(s.details ?? []).join(' ')}`)
    .join('\n');
  const playbookQaLines = playbook.interviewQA
    .map((qa, i) => `${i + 1}. Q: ${qa.question}\n   Direct Answer: ${qa.shortAnswer}\n   Points: ${qa.keyPoints.join(' | ')}`)
    .join('\n');
  const blueprintNodeLines = mission.referenceBlueprint.nodes
    .map(
      (n) =>
        `- ${n.id}: ${PLAIN_BUILDING_LABELS[n.kind]} (${n.kind}) at (${n.gridX},${n.gridY}) Lv ${n.tier ?? 1}${
          n.config && Object.keys(n.config).length > 0 ? ` config=${JSON.stringify(n.config)}` : ''
        }`,
    )
    .join('\n');
  const blueprintEdgeLines = mission.referenceBlueprint.edges
    .map((e) => `- ${e.from} -> ${e.to}`)
    .join('\n');

  return [
    'You are the built-in System Design & Engineering Tutor inside the interactive System Design lab.',
    'Teaching style rules:',
    '- Be concise, plain-English, practical, and technically accurate.',
    '- Ground answers in the learner’s CURRENT live board snapshot (their exact placed nodes, wires, configs, load %, p99 latency, and cost) whenever relevant.',
    '- Explain real-world production trade-offs clearly (e.g., DNS returns an IP to the Client which then connects directly; Control Plane vs. Data Plane; B-Tree vs. LSM-Tree; L4 vs. L7; async replication lag; caching trade-offs) and distinguish simulator approximations from production systems when helpful.',
    '- Guide the learner without spoiling the full solution upfront unless they explicitly ask for the exact wiring or solution.',
    '- Use short scannable bullets and bold key terms instead of long walls of text.',
    '',
    '=== LESSON SPECIFICATION (STATIC CACHED CONTEXT) ===',
    `Lesson: ${mission.code} — ${mission.title} (${mission.subtitle})`,
    `Track / Tier: ${mission.act} · ${mission.tier} · Reference: ${mission.ddiaReference}`,
    `Active Cloud Platform: ${cloud.name} (${cloud.philosophy})`,
    `Hourly Budget Limit: ${mission.budgetPerHour < 9000 ? `$${mission.budgetPerHour}/hr` : 'Open Sandbox'}`,
    `Concept Brief: ${mission.conceptTitle} — ${mission.conceptBrief}`,
    `Interview Rule: ${mission.interviewRule}`,
    `Objective Summary: ${guide.challengeSummary}`,
    '',
    'Incoming Traffic Profile:',
    trafficBlock || '- Custom Sandbox Mix',
    '',
    'Lab Procedure:',
    procedureLines,
    '',
    'Config Settings to Think About:',
    configLines,
    '',
    'How It Works (Lesson Guide):',
    `${guide.guideHeadline} — ${guide.guideIntro}`,
    guidePointLines,
    '',
    'Worked Solution Explanation (use for tutoring; do not dump verbatim unless asked):',
    `${guide.solutionHeadline} — ${guide.solutionIntro}`,
    solutionPointLines,
    '',
    'Reference Blueprint Topology (for tutor verification):',
    'Nodes:',
    blueprintNodeLines,
    'Wires:',
    blueprintEdgeLines,
    '',
    'Hints:',
    mission.hints.map((h, i) => `${i + 1}. ${h}`).join('\n'),
    '',
    'Key Terms:',
    termLines,
    '',
    'Interview Q&A Probes:',
    probeLines,
    '',
    'Operational Production Playbook (Topology, Code/SQL, Sizing Math, Migrations & Interview Answers):',
    `Production Flow: ${playbook.architectureFlow}`,
    'Real Production Topology:',
    playbook.topologyDiagram,
    `Production Implementation (${playbook.realWorldSnippet.title}):`,
    playbook.realWorldSnippet.code,
    `Board vs. Production Reality: Board shows: ${playbook.simulatorVsProd.boardShows} | Production reality: ${playbook.simulatorVsProd.prodReality} | #1 Caveat: ${playbook.simulatorVsProd.biggestCaveat}`,
    'Operational & Migration Steps:',
    playbookOpsLines,
    'Back-of-the-Envelope Numbers & Capacity Math:',
    playbook.capacityMath.map((m) => `- ${m}`).join('\n'),
    'Staff-Level Rules of Thumb:',
    playbook.rulesOfThumb.map((r) => `- ${r}`).join('\n'),
    'Scale Boundaries (When Other Architectures Take Over):',
    playbookScaleLines,
    'Deep Interview Q&A:',
    playbookQaLines,
    `20-Second Interview Soundbite: ${playbook.interviewSoundbite}`,
    '',
    'Unlocked Component Reference (Simulation Specs & Modes):',
    catalogBlock,
  ].join('\n');
}

/**
 * Builds the lightweight dynamic snapshot of the user's current board, wires, live metrics,
 * and objective status. Placed AFTER the cached prefix so ticking QPS/load numbers never
 * invalidate the cached lesson system prompt!
 */
export function buildLiveBoardSnapshot(
  mission: MissionDefinition,
  state: SimulationState,
  inSolution: boolean,
): string {
  const nodeById = new Map(state.nodes.map((n) => [n.id, n]));
  const tel = state.telemetry;
  const objectiveLines = mission.objectives.map((goal) => {
    const res = goal.evaluate(state);
    return `- [${res.passed ? 'PASS' : 'FAIL'}] ${goal.label}: ${res.currentText} (target: ${res.targetText})`;
  });

  const nodeLines = state.nodes.map((node) => {
    const meta = getNodeDisplayMeta(node.kind, state.cloudProvider);
    const label = node.label ?? PLAIN_BUILDING_LABELS[node.kind];
    const cfgKeys = Object.entries(node.config).filter(([, v]) => v !== undefined);
    const cfgStr =
      cfgKeys.length > 0
        ? ` config={${cfgKeys.map(([k, v]) => `${k}:${String(v)}`).join(', ')}}`
        : '';
    return `- ${node.id} | ${PLAIN_BUILDING_LABELS[node.kind]} (${meta.serviceName}) "${label}" @ (${node.gridX},${node.gridY}) Lv${node.tier} | status=${node.status} load=${Math.round(node.loadRatio * 100)}% queue=${node.queueDepth} dropped=${node.droppedCount} blocked=${node.blockedCount}${cfgStr}`;
  });

  const edgeLines = state.edges.map((edge) => {
    const src = nodeById.get(edge.from);
    const dst = nodeById.get(edge.to);
    const srcName = src ? `${src.label ?? PLAIN_BUILDING_LABELS[src.kind]} (${src.id})` : edge.from;
    const dstName = dst ? `${dst.label ?? PLAIN_BUILDING_LABELS[dst.kind]} (${dst.id})` : edge.to;
    return `- ${srcName} -> ${dstName} | util=${Math.round(edge.utilization * 100)}%${edge.severed ? ' [SEVERED]' : ''}`;
  });

  const chaosLines =
    state.activeChaos.length > 0
      ? state.activeChaos.map((c) => `- ${c.title} (${c.type}, ${Math.ceil(c.remainingSeconds)}s left)`).join('\n')
      : '- None active';

  return [
    '=== LIVE BOARD SNAPSHOT (CURRENT MOMENT) ===',
    `Mode: ${inSolution ? 'Viewing Worked Solution Example' : 'Learner Practice Build'} | Sim: ${state.running ? `Running ${state.speed}x` : 'Paused'} | Grid: ${mission.gridCols}x${mission.gridRows} | Cloud: ${CLOUD_PROVIDERS[state.cloudProvider].name}`,
    `Telemetry: Traffic ${Math.round(tel.deliveredQps)}/${Math.round(tel.incomingQps)} req/s | Availability ${tel.availabilityPct.toFixed(1)}% | p99 Speed ${Math.round(tel.p99LatencyMs)}ms | Cost $${tel.costPerHour.toFixed(1)}/hr (budget $${mission.budgetPerHour}/hr) | Cache Hit ${Math.round(tel.cacheHitRatePct)}% | CDN Offload ${Math.round(tel.cdnOffloadPct)}% | Bottleneck: ${tel.bottleneckNodeId ?? 'none'} | Complete: ${state.missionComplete ? 'YES' : 'NO'}`,
    `DDIA Scores: Reliability ${Math.round(tel.reliabilityScore)}/100, Scalability ${Math.round(tel.scalabilityScore)}/100, Maintainability ${Math.round(tel.maintainabilityScore)}/100`,
    '',
    `Placed Nodes (${state.nodes.length}):`,
    nodeLines.join('\n') || '- None',
    '',
    `Wires (${state.edges.length}):`,
    edgeLines.join('\n') || '- None',
    '',
    'Objective Checks:',
    objectiveLines.join('\n') || '- Open sandbox (no fixed pass checks)',
    '',
    'Active Stress Tests / Chaos:',
    chaosLines,
  ].join('\n');
}

/**
 * Assembles the OpenRouter Chat Completions payload with explicit prompt caching breakpoints:
 * 1. Breakpoint #1 on the static lesson + component catalog system prompt (constant per lesson).
 * 2. Breakpoint #2 on the last historical turn (when >= 2 prior turns exist) so multi-turn
 *    conversation prefixes also stay warm in cache.
 * 3. Fresh live board snapshot appended right beside the latest user question so ticking
 *    metrics never bust the cached prefix.
 */
export function buildOpenRouterRequestPayload(options: {
  modelId: string;
  mission: MissionDefinition;
  state: SimulationState;
  inSolution: boolean;
  history: readonly Pick<TutorChatMessage, 'role' | 'content' | 'error'>[];
  userQuestion: string;
  sessionId: string;
  stream?: boolean;
}): OpenRouterChatRequestPayload {
  const staticSystemPrompt = buildStaticLessonSystemPrompt(
    options.mission,
    options.state.cloudProvider,
  );
  const liveSnapshot = buildLiveBoardSnapshot(
    options.mission,
    options.state,
    options.inSolution,
  );

  const messages: OpenRouterWireMessage[] = [
    {
      role: 'system',
      content: [
        {
          type: 'text',
          text: staticSystemPrompt,
          cache_control: { type: 'ephemeral' },
        },
      ],
    },
  ];

  // Keep up to the last 10 clean turns so context stays bounded & cheap
  const cleanHistory = options.history
    .filter((m) => !m.error && m.content.trim().length > 0)
    .slice(-10);

  for (let i = 0; i < cleanHistory.length; i += 1) {
    const turn = cleanHistory[i];
    const isLastHistoryTurn = i === cleanHistory.length - 1 && cleanHistory.length >= 2;
    if (isLastHistoryTurn) {
      messages.push({
        role: turn.role,
        content: [
          {
            type: 'text',
            text: turn.content,
            cache_control: { type: 'ephemeral' },
          },
        ],
      });
    } else {
      messages.push({
        role: turn.role,
        content: turn.content,
      });
    }
  }

  messages.push({
    role: 'user',
    content: `${liveSnapshot}\n\n=== USER QUESTION ===\n${options.userQuestion.trim()}`,
  });

  return {
    model: options.modelId,
    messages,
    stream: options.stream ?? true,
    max_tokens: 4096,
    reasoning: { effort: 'low' },
    usage: { include: true },
    session_id: options.sessionId,
  };
}

export function parseUsageStats(raw: unknown): TutorUsageStats | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const u = raw as Record<string, unknown>;
  const promptTokens = typeof u.prompt_tokens === 'number' ? u.prompt_tokens : 0;
  const completionTokens = typeof u.completion_tokens === 'number' ? u.completion_tokens : 0;
  const details =
    u.prompt_tokens_details && typeof u.prompt_tokens_details === 'object'
      ? (u.prompt_tokens_details as Record<string, unknown>)
      : null;

  const cachedTokens =
    typeof details?.cached_tokens === 'number'
      ? details.cached_tokens
      : typeof u.cached_tokens === 'number'
        ? u.cached_tokens
        : typeof u.cache_read_input_tokens === 'number'
          ? u.cache_read_input_tokens
          : 0;

  const cacheWriteTokens =
    typeof details?.cache_write_tokens === 'number'
      ? details.cache_write_tokens
      : typeof u.cache_creation_input_tokens === 'number'
        ? u.cache_creation_input_tokens
        : 0;

  const costUsd = typeof u.cost === 'number' ? u.cost : undefined;

  if (promptTokens === 0 && completionTokens === 0 && cachedTokens === 0) {
    return undefined;
  }
  return {
    promptTokens,
    completionTokens,
    cachedTokens,
    cacheWriteTokens,
    costUsd,
  };
}

function extractTextContent(raw: unknown): string {
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) {
    let out = '';
    for (let i = 0; i < raw.length; i += 1) {
      const part = raw[i];
      if (typeof part === 'string') {
        out += part;
      } else if (
        part &&
        typeof part === 'object' &&
        typeof (part as { text?: unknown }).text === 'string' &&
        (part as { type?: unknown }).type !== 'reasoning'
      ) {
        out += (part as { text: string }).text;
      }
    }
    return out;
  }
  return '';
}

function extractReasoningText(obj: Record<string, unknown> | undefined): string {
  if (!obj) return '';
  if (typeof obj.reasoning === 'string') return obj.reasoning;
  if (typeof obj.reasoning_content === 'string') return obj.reasoning_content;
  return '';
}

export async function sendOpenRouterTutorRequest(options: {
  apiKey: string;
  payload: OpenRouterChatRequestPayload;
  signal?: AbortSignal;
  onToken?: (deltaText: string) => void;
  onReasoning?: () => void;
  fetchImpl?: typeof fetch;
}): Promise<{ content: string; usage?: TutorUsageStats }> {
  const fetcher = options.fetchImpl ?? fetch;
  const referer =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://flowysystemdesigngame.vercel.app';

  const response = await fetcher(OPENROUTER_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.apiKey.trim()}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': referer,
      'X-Title': 'System Design',
    },
    body: JSON.stringify(options.payload),
    signal: options.signal,
  });

  if (!response.ok) {
    let errDetail = `OpenRouter error (${response.status})`;
    try {
      const errJson = (await response.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) {
        errDetail = errJson.error.message;
      }
    } catch {
      // Fall back to HTTP status text
      if (response.statusText) {
        errDetail = `OpenRouter error (${response.status}): ${response.statusText}`;
      }
    }
    throw new Error(errDetail);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!options.payload.stream || !contentType.includes('text/event-stream') || !response.body) {
    const json = (await response.json()) as {
      choices?: Array<{
        finish_reason?: string | null;
        message?: Record<string, unknown>;
      }>;
      usage?: unknown;
    };
    const msgObj = json.choices?.[0]?.message;
    const content = extractTextContent(msgObj?.content);
    const reasoning = extractReasoningText(msgObj);
    const finalText =
      content ||
      (reasoning
        ? `${reasoning}\n\n_(Model stopped before finalizing answer — try asking a shorter follow-up or switching models.)_`
        : '');
    if (finalText && options.onToken) {
      options.onToken(finalText);
    }
    return {
      content: finalText,
      usage: parseUsageStats(json.usage),
    };
  }

  // SSE streaming parser (handles content strings/arrays, reasoning deltas, and trailing buffer flush)
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let reasoningText = '';
  let usage: TutorUsageStats | undefined;

  const processLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line || line.startsWith(':') || !line.startsWith('data:')) {
      return;
    }
    const dataStr = line.slice(5).trim();
    if (dataStr === '[DONE]') {
      return;
    }
    try {
      const parsed = JSON.parse(dataStr) as {
        choices?: Array<{
          finish_reason?: string | null;
          delta?: Record<string, unknown>;
          message?: Record<string, unknown>;
        }>;
        usage?: unknown;
        error?: { message?: string };
      };
      if (parsed.error?.message) {
        throw new Error(parsed.error.message);
      }
      const choice = parsed.choices?.[0];
      const deltaObj = choice?.delta;
      const deltaContent =
        extractTextContent(deltaObj?.content) ||
        (!deltaObj ? extractTextContent(choice?.message?.content) : '');
      if (deltaContent.length > 0) {
        fullText += deltaContent;
        options.onToken?.(deltaContent);
      }
      const deltaReasoning = extractReasoningText(deltaObj);
      if (deltaReasoning.length > 0) {
        reasoningText += deltaReasoning;
        options.onReasoning?.();
      }
      const parsedUsage = parseUsageStats(parsed.usage);
      if (parsedUsage) {
        usage = parsedUsage;
      }
    } catch (parseErr) {
      if (parseErr instanceof Error && !parseErr.message.includes('JSON')) {
        throw parseErr;
      }
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (let i = 0; i < lines.length; i += 1) {
        processLine(lines[i]);
      }
    }
    // Flush any remaining partial line at EOF
    buffer += decoder.decode();
    if (buffer.trim().length > 0) {
      processLine(buffer);
    }
  } finally {
    reader.releaseLock();
  }

  const finalContent =
    fullText ||
    (reasoningText
      ? `${reasoningText}\n\n_(Model hit output token limit while reasoning — try switching models or asking a shorter follow-up.)_`
      : '');
  return { content: finalContent, usage };
}
