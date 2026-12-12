import { describe, expect, it, vi } from 'vitest';
import { getMissionById } from '../data/missions';
import { createCityNode, createInitialSimulationState } from './simulation';
import {
  buildLiveBoardSnapshot,
  buildOpenRouterRequestPayload,
  clearAllTutorCookies,
  clearLessonChatCookie,
  clearOpenRouterKey,
  DEFAULT_OPENROUTER_MODEL_ID,
  loadLessonChatCookie,
  loadOpenRouterKey,
  loadOpenRouterModel,
  loadRailWidthCookie,
  loadTutorChatOpenCookie,
  OPENROUTER_KEY_COOKIE,
  OPENROUTER_MODELS,
  parseUsageStats,
  saveLessonChatCookie,
  saveOpenRouterKey,
  saveOpenRouterModel,
  saveRailWidthCookie,
  saveTutorChatOpenCookie,
  sendOpenRouterTutorRequest,
  type CookieStoreLike,
  type OpenRouterContentPart,
  type TutorChatMessage,
} from './openRouterChat';

class FakeCookieJar implements CookieStoreLike {
  private map = new Map<string, string>();
  public rawWrites: string[] = [];

  get cookie(): string {
    return Array.from(this.map.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  set cookie(entry: string) {
    this.rawWrites.push(entry);
    const parts = entry.split(';').map((p) => p.trim());
    const [pair, ...attrs] = parts;
    const eqIdx = pair.indexOf('=');
    if (eqIdx <= 0) return;
    const name = pair.slice(0, eqIdx);
    const value = pair.slice(eqIdx + 1);
    const isExpired = attrs.some(
      (a) => a.toLowerCase() === 'max-age=0' || a.toLowerCase().startsWith('expires=thu, 01 jan 1970'),
    );
    if (isExpired) {
      this.map.delete(name);
    } else {
      this.map.set(name, value);
    }
  }

  clearAllCookies(): void {
    this.map.clear();
  }
}

describe('openRouterChat', () => {
  it('stores the OpenRouter API key strictly in cookies and loses it when cookies are cleared', () => {
    const jar = new FakeCookieJar();
    expect(loadOpenRouterKey(jar)).toBe('');

    saveOpenRouterKey('  sk-or-v1-abc123+test=99  ', jar);
    expect(jar.rawWrites[0]).toContain(`${OPENROUTER_KEY_COOKIE}=`);
    expect(jar.rawWrites[0]).toContain('SameSite=Lax');
    expect(loadOpenRouterKey(jar)).toBe('sk-or-v1-abc123+test=99');

    // Simulating the user clearing browser cookies forces re-entry
    jar.clearAllCookies();
    expect(loadOpenRouterKey(jar)).toBe('');

    saveOpenRouterKey('sk-or-v1-second', jar);
    expect(loadOpenRouterKey(jar)).toBe('sk-or-v1-second');
    clearOpenRouterKey(jar);
    expect(loadOpenRouterKey(jar)).toBe('');
  });

  it('exposes 5 current code-capable OpenRouter models defaulting to Gemini 4 Hydrogen', () => {
    expect(OPENROUTER_MODELS).toHaveLength(5);
    expect(DEFAULT_OPENROUTER_MODEL_ID).toBe('google/gemini-4-hydrogen');
    const ids = OPENROUTER_MODELS.map((m) => m.id);
    expect(ids).toEqual([
      'google/gemini-4-hydrogen',
      'anthropic/claude-sonnet-5.5',
      'openai/gpt-6.2-sol',
      'anthropic/claude-haiku-5.5',
      'deepseek/deepseek-v4.1-flash',
    ]);

    const jar = new FakeCookieJar();
    expect(loadOpenRouterModel(jar)).toBe('google/gemini-4-hydrogen');
    saveOpenRouterModel('anthropic/claude-sonnet-5.5', jar);
    expect(loadOpenRouterModel(jar)).toBe('anthropic/claude-sonnet-5.5');
    // Ignores unknown model IDs safely
    saveOpenRouterModel('unknown/fake-model', jar);
    expect(loadOpenRouterModel(jar)).toBe('anthropic/claude-sonnet-5.5');
  });

  it('keeps the cached system prompt byte-identical across turns while passing live nodes, configs, and telemetry dynamically', () => {
    const mission = getMissionById('L8');
    const state1 = createInitialSimulationState(mission, 'aws', false);
    const shard = createCityNode({
      id: 'shard-custom-1',
      kind: 'sharded_db',
      gridX: 11,
      gridY: 4,
      tier: 2,
      config: { storageEngine: 'lsm-tree', shardMode: 'consistent-hash' },
    });
    const state2 = {
      ...state1,
      nodes: [...state1.nodes, shard],
      telemetry: {
        ...state1.telemetry,
        deliveredQps: 245,
        incomingQps: 260,
        p99LatencyMs: 92,
        availabilityPct: 94.2,
      },
    };

    const req1 = buildOpenRouterRequestPayload({
      modelId: 'google/gemini-4-hydrogen',
      mission,
      state: state1,
      inSolution: false,
      history: [],
      userQuestion: 'Why is my SQL DB turning red?',
      sessionId: 'strata-L8-session-1',
    });

    const req2 = buildOpenRouterRequestPayload({
      modelId: 'google/gemini-4-hydrogen',
      mission,
      state: state2,
      inSolution: false,
      history: [
        { role: 'user', content: 'Why is my SQL DB turning red?' },
        { role: 'assistant', content: 'Because 260 writes/s exceeds a single primary SQL DB.' },
      ],
      userQuestion: 'Should I use LSM-tree on my new shard?',
      sessionId: 'strata-L8-session-1',
    });

    // Cached static system prompt block MUST have ephemeral cache_control and stay identical
    const sys1 = req1.messages[0].content as OpenRouterContentPart[];
    const sys2 = req2.messages[0].content as OpenRouterContentPart[];
    expect(sys1[0].cache_control).toEqual({ type: 'ephemeral' });
    expect(sys2[0].cache_control).toEqual({ type: 'ephemeral' });
    expect(sys1[0].text).toBe(sys2[0].text);
    expect(sys1[0].text).toContain('Splitting a Giant Database');
    expect(sys1[0].text).toContain('Consistent Hashing');
    expect(req1.usage).toEqual({ include: true });
    expect(req1.session_id).toBe('strata-L8-session-1');
    expect(req1.max_tokens).toBe(4096);
    expect(req1.reasoning).toEqual({ effort: 'low' });

    // Second breakpoint placed on last historical turn in multi-turn chat
    const lastHist = req2.messages[2].content as OpenRouterContentPart[];
    expect(lastHist[0].cache_control).toEqual({ type: 'ephemeral' });

    // Dynamic snapshot carries the freshly placed sharded DB + LSM config + live telemetry
    const snapshot2 = buildLiveBoardSnapshot(mission, state2, false);
    expect(snapshot2).toContain('shard-custom-1');
    expect(snapshot2).toContain('storageEngine:lsm-tree');
    expect(snapshot2).toContain('shardMode:consistent-hash');
    expect(snapshot2).toContain('245/260 req/s');
    expect(typeof req2.messages[3].content).toBe('string');
    expect(req2.messages[3].content as string).toContain('shard-custom-1');
    expect(req2.messages[3].content as string).toContain('Should I use LSM-tree');
  });

  it('parses SSE streaming chunks and cached token usage from OpenRouter', async () => {
    const encoder = new TextEncoder();
    const sseChunks = [
      'data: {"choices":[{"delta":{"content":"Shards split "}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"writes horizontally."}}]}\n\n',
      'data: {"choices":[],"usage":{"prompt_tokens":2400,"completion_tokens":42,"cost":0.0005,"prompt_tokens_details":{"cached_tokens":2100,"cache_write_tokens":0}}}\n\n',
      'data: [DONE]\n\n',
    ];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of sseChunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });

    const mockFetch = vi.fn(async () =>
      new Response(stream, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      }),
    ) as unknown as typeof fetch;

    const deltas: string[] = [];
    const mission = getMissionById('L1');
    const state = createInitialSimulationState(mission, 'generic', false);
    const payload = buildOpenRouterRequestPayload({
      modelId: 'anthropic/claude-haiku-5.5',
      mission,
      state,
      inSolution: false,
      history: [],
      userQuestion: 'Explain sharding',
      sessionId: 'test-sess',
      stream: true,
    });

    const result = await sendOpenRouterTutorRequest({
      apiKey: 'sk-or-v1-secret',
      payload,
      onToken: (delta) => deltas.push(delta),
      fetchImpl: mockFetch,
    });

    expect(deltas).toEqual(['Shards split ', 'writes horizontally.']);
    expect(result.content).toBe('Shards split writes horizontally.');
    expect(result.usage).toEqual({
      promptTokens: 2400,
      completionTokens: 42,
      cachedTokens: 2100,
      cacheWriteTokens: 0,
      costUsd: 0.0005,
    });

    // Also verifies direct Anthropic/OpenRouter fallback field names
    expect(
      parseUsageStats({
        prompt_tokens: 1800,
        completion_tokens: 55,
        cache_read_input_tokens: 1500,
        cache_creation_input_tokens: 300,
      }),
    ).toEqual({
      promptTokens: 1800,
      completionTokens: 55,
      cachedTokens: 1500,
      cacheWriteTokens: 300,
      costUsd: undefined,
    });
  });

  it('persists multi-turn lesson chats across chunked cookies and wipes cleanly on clear or cookie reset', () => {
    const jar = new FakeCookieJar();
    const longAnswer = 'Explanation: '.concat('Consistent hashing distributes writes evenly across shards. '.repeat(75));
    const messages: TutorChatMessage[] = [
      { id: 'u1', role: 'user', content: 'Why shard instead of read replicas?' },
      {
        id: 'a1',
        role: 'assistant',
        content: longAnswer,
        modelId: 'google/gemini-4-hydrogen',
        usage: { promptTokens: 2200, completionTokens: 180, cachedTokens: 1950, cacheWriteTokens: 0, costUsd: 0.0008 },
      },
      { id: 'u2', role: 'user', content: 'What about LSM-tree vs B-tree?' },
      { id: 'a2', role: 'assistant', content: 'LSM-tree boosts write throughput via sequential appends.' },
    ];

    saveLessonChatCookie('L8', 'strata-L8-sticky', messages, jar);
    // Multi-chunk storage keeps every individual cookie safely under browser 4KB limits
    expect(jar.cookie).toContain('strata_chat_L8_0=');
    expect(jar.cookie).toContain('strata_chat_L8_1=');

    const restored = loadLessonChatCookie('L8', jar);
    expect(restored).not.toBeNull();
    expect(restored?.sessionId).toBe('strata-L8-sticky');
    expect(restored?.messages).toHaveLength(4);
    expect(restored?.messages[1].content).toBe(longAnswer);
    expect(restored?.messages[1].usage?.cachedTokens).toBe(1950);

    // Replacing with a shorter chat expires trailing old chunk so no corruption happens
    saveLessonChatCookie('L8', 'strata-L8-sticky', [{ id: 'u3', role: 'user', content: 'Short follow-up' }], jar);
    const shortened = loadLessonChatCookie('L8', jar);
    expect(shortened?.messages).toHaveLength(1);
    expect(shortened?.messages[0].content).toBe('Short follow-up');
    expect(jar.cookie).not.toContain('strata_chat_L8_1=');

    // Chat-open & rail-width cookies round-trip and clearAllTutorCookies wipes every cookie
    saveTutorChatOpenCookie(true, jar);
    saveRailWidthCookie(520, jar);
    saveOpenRouterKey('sk-or-v1-abc', jar);
    expect(loadTutorChatOpenCookie(jar)).toBe(true);
    expect(loadRailWidthCookie(jar)).toBe(520);

    clearLessonChatCookie('L8', jar);
    expect(loadLessonChatCookie('L8', jar)).toBeNull();

    saveLessonChatCookie('boss-youtube', 'strata-yt-1', [{ id: 'u4', role: 'user', content: 'Hi' }], jar);
    clearAllTutorCookies(jar);
    expect(loadLessonChatCookie('boss-youtube', jar)).toBeNull();
    expect(loadOpenRouterKey(jar)).toBe('');
    expect(loadTutorChatOpenCookie(jar)).toBe(false);
    expect(loadRailWidthCookie(jar)).toBeNull();
  });

  it('handles reasoning deltas from reasoning models like DeepSeek V4.1 Flash without returning empty content', async () => {
    const encoder = new TextEncoder();
    const reasoningThenAnswer = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"reasoning":"Thinking about sharding..."}}]}\n\n'));
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"You spin up new shard clusters and dual-write."}}]}\n\n'));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });
    const onReasoning = vi.fn();
    const mission = getMissionById('L8');
    const state = createInitialSimulationState(mission, 'generic', false);
    const payload = buildOpenRouterRequestPayload({
      modelId: 'deepseek/deepseek-v4.1-flash',
      mission,
      state,
      inSolution: false,
      history: [],
      userQuestion: 'How do I migrate to sharded DB?',
      sessionId: 'ds-sess',
      stream: true,
    });

    const res = await sendOpenRouterTutorRequest({
      apiKey: 'sk-or-v1-test',
      payload,
      onReasoning,
      fetchImpl: vi.fn(async () =>
        new Response(reasoningThenAnswer, {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        }),
      ) as unknown as typeof fetch,
    });

    expect(onReasoning).toHaveBeenCalledTimes(1);
    expect(res.content).toBe('You spin up new shard clusters and dual-write.');

    // Fallback when a model exhausts output tokens inside reasoning without writing delta.content
    const reasoningOnly = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"reasoning_content":"First, spin up shards."},"finish_reason":"length"}]}\n\n'));
        controller.close();
      },
    });
    const fallbackRes = await sendOpenRouterTutorRequest({
      apiKey: 'sk-or-v1-test',
      payload,
      fetchImpl: vi.fn(async () =>
        new Response(reasoningOnly, {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        }),
      ) as unknown as typeof fetch,
    });
    expect(fallbackRes.content).toContain('First, spin up shards.');
  });
});
