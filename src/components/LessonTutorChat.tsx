import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  buildOpenRouterRequestPayload,
  clearOpenRouterKey,
  loadOpenRouterKey,
  loadOpenRouterModel,
  OPENROUTER_MODELS,
  saveOpenRouterKey,
  saveOpenRouterModel,
  sendOpenRouterTutorRequest,
  type TutorChatMessage,
  type TutorUsageStats,
} from '../engine/openRouterChat';
import type { MissionDefinition, SimulationState } from '../types/game';

export const COMPOSER_LINE_HEIGHT_PX = 20;
export const COMPOSER_VERTICAL_CHROME_PX = 18; // py-2 (16px) + border (2px)
export const COMPOSER_MIN_LINES = 2;
export const COMPOSER_MAX_LINES = 10;

export function computeComposerHeight(
  scrollHeight: number,
  minLines = COMPOSER_MIN_LINES,
  maxLines = COMPOSER_MAX_LINES,
  lineHeight = COMPOSER_LINE_HEIGHT_PX,
  verticalChrome = COMPOSER_VERTICAL_CHROME_PX,
): { height: number; overflowY: 'hidden' | 'auto' } {
  const minHeight = minLines * lineHeight + verticalChrome;
  const maxHeight = maxLines * lineHeight + verticalChrome;
  const safeScroll = Number.isFinite(scrollHeight) ? Math.ceil(scrollHeight) : minHeight;
  if (safeScroll <= minHeight) {
    return { height: minHeight, overflowY: 'hidden' };
  }
  if (safeScroll > maxHeight) {
    return { height: maxHeight, overflowY: 'auto' };
  }
  return { height: safeScroll, overflowY: 'hidden' };
}

export interface LessonTutorChatProps {
  mission: MissionDefinition;
  state: SimulationState;
  inSolution: boolean;
  messages: TutorChatMessage[];
  sessionId: string;
  onMessagesChange: React.Dispatch<React.SetStateAction<TutorChatMessage[]>>;
}

function renderInlineFormatted(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`b-${key++}`} className="font-semibold text-ink">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`c-${key++}`}
          className="rounded border border-line bg-panel px-1 py-0.5 font-mono-tech text-[12px] text-cyan"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function TutorMarkdown({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const out: Array<{ type: 'code'; lang: string; content: string } | { type: 'text'; content: string }> = [];
    const fenceRe = /```([\w-]*)\n([\s\S]*?)```/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = fenceRe.exec(text)) !== null) {
      if (match.index > last) {
        out.push({ type: 'text', content: text.slice(last, match.index) });
      }
      out.push({ type: 'code', lang: match[1] || '', content: match[2].replace(/\n$/, '') });
      last = match.index + match[0].length;
    }
    if (last < text.length) {
      out.push({ type: 'text', content: text.slice(last) });
    }
    return out;
  }, [text]);

  return (
    <div className="space-y-2 text-[13.5px] leading-relaxed text-ink-body [overflow-wrap:anywhere]">
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return (
            <pre
              key={`code-${bIdx}`}
              className="overflow-x-auto rounded-lg border border-line bg-void p-2.5 font-mono-tech text-[11.5px] leading-snug text-ink"
            >
              <code>{block.content}</code>
            </pre>
          );
        }

        const lines = block.content.split('\n');
        const elements: React.ReactNode[] = [];
        let listItems: string[] = [];

        const flushList = (keyBase: string) => {
          if (listItems.length === 0) return;
          elements.push(
            <ul
              key={keyBase}
              className="list-disc space-y-1 pl-4 marker:text-volt-ink"
            >
              {listItems.map((item, idx) => (
                <li key={`${keyBase}-${idx}`}>{renderInlineFormatted(item)}</li>
              ))}
            </ul>,
          );
          listItems = [];
        };

        lines.forEach((rawLine, lIdx) => {
          const trimmed = rawLine.trim();
          if (!trimmed) {
            flushList(`ul-${bIdx}-${lIdx}`);
            return;
          }
          const bulletMatch = trimmed.match(/^(?:[-*•]|\d+\.)\s+(.*)$/);
          if (bulletMatch) {
            listItems.push(bulletMatch[1]);
            return;
          }
          flushList(`ul-${bIdx}-${lIdx}`);
          if (trimmed.startsWith('### ')) {
            elements.push(
              <h4 key={`h-${bIdx}-${lIdx}`} className="pt-1 font-semibold text-ink">
                {renderInlineFormatted(trimmed.slice(4))}
              </h4>,
            );
          } else if (trimmed.startsWith('## ')) {
            elements.push(
              <h3 key={`h-${bIdx}-${lIdx}`} className="pt-1 font-semibold text-ink">
                {renderInlineFormatted(trimmed.slice(3))}
              </h3>,
            );
          } else {
            elements.push(
              <p key={`p-${bIdx}-${lIdx}`}>{renderInlineFormatted(trimmed)}</p>,
            );
          }
        });
        flushList(`ul-${bIdx}-end`);

        return <div key={`txt-${bIdx}`} className="space-y-1.5">{elements}</div>;
      })}
    </div>
  );
}

function formatUsageBadge(usage: TutorUsageStats): string {
  const parts: string[] = [];
  if (usage.cachedTokens > 0 && usage.promptTokens > 0) {
    const pct = Math.min(100, Math.round((usage.cachedTokens / usage.promptTokens) * 100));
    parts.push(`Cache hit ${usage.cachedTokens.toLocaleString()}/${usage.promptTokens.toLocaleString()} (${pct}%)`);
  } else if (usage.cacheWriteTokens > 0) {
    parts.push(`Cached ${usage.cacheWriteTokens.toLocaleString()} tok`);
  } else if (usage.promptTokens > 0) {
    parts.push(`${usage.promptTokens.toLocaleString()} in · ${usage.completionTokens.toLocaleString()} out`);
  }
  if (usage.costUsd !== undefined && usage.costUsd > 0) {
    parts.push(`$${usage.costUsd < 0.001 ? usage.costUsd.toFixed(5) : usage.costUsd.toFixed(4)}`);
  }
  return parts.join(' · ');
}

export function LessonTutorChat({
  mission,
  state,
  inSolution,
  messages,
  sessionId,
  onMessagesChange,
}: LessonTutorChatProps) {
  const [apiKey, setApiKey] = useState<string>(() => loadOpenRouterKey());
  const [keyDraft, setKeyDraft] = useState<string>(() => loadOpenRouterKey());
  const [editingKey, setEditingKey] = useState<boolean>(() => !loadOpenRouterKey());
  const [showKey, setShowKey] = useState<boolean>(false);
  const [modelId, setModelId] = useState<string>(() => loadOpenRouterModel());
  const [question, setQuestion] = useState<string>('');
  const [sending, setSending] = useState<boolean>(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const syncComposerHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = '0px';
    const { height, overflowY } = computeComposerHeight(el.scrollHeight);
    el.style.height = `${height}px`;
    el.style.overflowY = overflowY;
  }, []);

  useLayoutEffect(() => {
    syncComposerHeight();
  }, [question, syncComposerHeight]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let prevW = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - prevW) >= 2) {
        prevW = el.clientWidth;
        syncComposerHeight();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [syncComposerHeight]);

  const selectedModel = useMemo(
    () => OPENROUTER_MODELS.find((m) => m.id === modelId) ?? OPENROUTER_MODELS[0],
    [modelId],
  );

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleSaveKey = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = keyDraft.trim();
    if (!cleaned) {
      clearOpenRouterKey();
      setApiKey('');
      setEditingKey(true);
      return;
    }
    saveOpenRouterKey(cleaned);
    setApiKey(cleaned);
    setKeyDraft(cleaned);
    setEditingKey(false);
    setShowKey(false);
  };

  const handleClearKey = () => {
    clearOpenRouterKey();
    setApiKey('');
    setKeyDraft('');
    setEditingKey(true);
    setShowKey(false);
  };

  const handleModelChange = (nextModelId: string) => {
    setModelId(nextModelId);
    saveOpenRouterModel(nextModelId);
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
  };

  const submitQuestion = useCallback(
    async (rawText: string) => {
      const prompt = rawText.trim();
      if (!prompt || sending) return;

      const currentKey = loadOpenRouterKey() || apiKey;
      if (!currentKey) {
        setApiKey('');
        setEditingKey(true);
        return;
      }

      const userMsgId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const assistantMsgId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const historySnapshot = messages;

      onMessagesChange((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', content: prompt },
        { id: assistantMsgId, role: 'assistant', content: '', modelId },
      ]);
      setQuestion('');
      setSending(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const payload = buildOpenRouterRequestPayload({
          modelId,
          mission,
          state,
          inSolution,
          history: historySnapshot,
          userQuestion: prompt,
          sessionId,
          stream: true,
        });

        const result = await sendOpenRouterTutorRequest({
          apiKey: currentKey,
          payload,
          signal: controller.signal,
          onToken: (delta) => {
            onMessagesChange((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, content: m.content + delta } : m,
              ),
            );
          },
        });

        onMessagesChange((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: result.content || m.content || '(No response text returned)',
                  usage: result.usage,
                }
              : m,
          ),
        );
      } catch (err) {
        const isAbort = err instanceof DOMException && err.name === 'AbortError';
        const messageText = isAbort
          ? 'Stopped response.'
          : err instanceof Error
            ? err.message
            : 'Request to OpenRouter failed.';
        onMessagesChange((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: isAbort && m.content ? `${m.content}\n\n_(Stopped)_` : messageText,
                  error: !isAbort,
                }
              : m,
          ),
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setSending(false);
      }
    },
    [apiKey, inSolution, messages, mission, modelId, onMessagesChange, sending, sessionId, state],
  );

  const starterPrompts = useMemo(
    () => [
      'Why is my current build bottlenecking or failing?',
      `Explain "${mission.title}" in plain English`,
      'Which node config settings should I test here?',
    ],
    [mission.title],
  );

  const hasKey = apiKey.length > 0;

  return (
    <div
      aria-label="Lesson AI Tutor"
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      {/* Model Selector + Cookie-Only OpenRouter Key Slot */}
      <div className="shrink-0 space-y-2.5 border-b border-line bg-panel px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles size={15} className="shrink-0 text-volt-ink" aria-hidden="true" />
            <h2 className="truncate font-display text-[15px] font-bold tracking-tight text-ink">
              Ask AI Tutor
            </h2>
          </div>
          <span
            title="Static lesson guide & catalog stay cached across turns while your live nodes and metrics attach dynamically."
            className="inline-flex shrink-0 items-center gap-1 rounded border border-ok/40 bg-ok-surface px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.06em] text-ok"
          >
            <Zap size={10} aria-hidden="true" />
            Prompt Cache
          </span>
        </div>

        {/* 5-Model OpenRouter Dropdown */}
        <div>
          <label
            htmlFor="tutor-model-select"
            className="mb-1 flex items-center justify-between font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-secondary"
          >
            <span>OpenRouter Model</span>
            <span className="tabular-nums text-ink-muted">
              {selectedModel.inputPerM}/{selectedModel.outputPerM} · cache {selectedModel.cacheReadPerM}
            </span>
          </label>
          <select
            id="tutor-model-select"
            aria-label="Select OpenRouter model"
            value={modelId}
            onChange={(e) => handleModelChange(e.target.value)}
            className="h-9 w-full rounded-lg border border-line bg-card px-2.5 font-mono-tech text-[12px] font-medium text-ink focus:border-volt-ink focus:outline-none cursor-pointer"
          >
            {OPENROUTER_MODELS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label} ({opt.provider}) — {opt.inputPerM} in / {opt.cacheReadPerM} cache
              </option>
            ))}
          </select>
        </div>

        {/* OpenRouter API Key Slot (Cookies Only) */}
        {editingKey || !hasKey ? (
          <form
            onSubmit={handleSaveKey}
            className="rounded-lg border border-line bg-card p-2.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="openrouter-key-input"
                className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.08em] text-ink"
              >
                <KeyRound size={12} className="text-cyan" aria-hidden="true" />
                <span>OpenRouter Key Slot</span>
              </label>
              {hasKey && (
                <button
                  type="button"
                  onClick={() => {
                    setKeyDraft(apiKey);
                    setEditingKey(false);
                  }}
                  className="font-mono-tech text-[10px] text-ink-secondary hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <input
                  id="openrouter-key-input"
                  type={showKey ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="sk-or-v1-..."
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  className="h-8 w-full rounded border border-line bg-panel pl-2.5 pr-8 font-mono-tech text-[11.5px] text-ink placeholder:text-ink-muted focus:border-volt-ink focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-ink-secondary hover:text-ink cursor-pointer"
                >
                  {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
              <button
                type="submit"
                disabled={!keyDraft.trim()}
                className="h-8 shrink-0 rounded bg-volt px-2.5 font-mono-tech text-[10.5px] font-bold uppercase tracking-[0.06em] text-volt-on transition hover:bg-volt-hover disabled:opacity-40 cursor-pointer"
              >
                Save
              </button>
            </div>

            <p className="font-mono-tech text-[10px] leading-snug text-ink-secondary">
              Key &amp; lesson chats are saved in <strong className="text-ink">cookies only</strong>. Clearing cookies removes both and requires re-entering your key.
            </p>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-card px-2.5 py-1.5">
            <span className="flex min-w-0 items-center gap-1.5 font-mono-tech text-[10.5px] text-ok">
              <Check size={12} className="shrink-0" aria-hidden="true" />
              <span className="truncate">OpenRouter key saved (cookie only)</span>
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setKeyDraft(apiKey);
                  setEditingKey(true);
                }}
                className="rounded border border-line bg-panel px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold text-ink-secondary hover:border-volt-ink hover:text-ink cursor-pointer"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={handleClearKey}
                aria-label="Remove OpenRouter key cookie"
                title="Remove key cookie"
                className="rounded border border-line bg-panel p-1 text-ink-secondary hover:border-danger hover:text-danger cursor-pointer"
              >
                <Trash2 size={11} />
              </button>
            </div>
          </div>
        )}

        {/* Live Context Indicator + Clear Thread */}
        <div className="flex items-center justify-between gap-2 font-mono-tech text-[10.5px] text-ink-secondary">
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <Database size={11} className="shrink-0 text-cyan" aria-hidden="true" />
            <span className="truncate">
              L{mission.code} · {state.nodes.length} nodes · {state.edges.length} wires synced
            </span>
          </span>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                handleStop();
                onMessagesChange([]);
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-ink-secondary hover:bg-hover hover:text-ink cursor-pointer"
            >
              <RotateCcw size={10} />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Chat Transcript */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 space-y-3">
        {messages.length === 0 ? (
          <div className="space-y-3 pt-1">
            <div className="rounded-xl border border-line bg-card p-3.5 text-[13.5px] leading-relaxed text-ink-body">
              <p className="font-semibold text-ink">
                Full context for Lesson {mission.code}: {mission.title}
              </p>
              <p className="mt-1 text-[12.5px] text-ink-secondary">
                I can see the lesson brief, component specs, your placed nodes, configs, wires, and live telemetry. The lesson guide stays cached across turns to keep spend tiny.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Quick questions
              </div>
              {starterPrompts.map((promptText) => (
                <button
                  key={promptText}
                  type="button"
                  onClick={() => {
                    if (hasKey) {
                      void submitQuestion(promptText);
                    } else {
                      setQuestion(promptText);
                      setEditingKey(true);
                    }
                  }}
                  className="block w-full rounded-lg border border-line bg-card px-3 py-2 text-left text-[13px] font-medium text-ink transition hover:border-volt-ink/70 hover:bg-hover cursor-pointer"
                >
                  {promptText}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[88%] rounded-xl rounded-br-sm border border-line-strong/30 bg-volt px-3 py-2 text-[13.5px] font-medium leading-snug text-volt-on [overflow-wrap:anywhere]">
                    {msg.content}
                  </div>
                </div>
              );
            }

            const modelMeta = OPENROUTER_MODELS.find((m) => m.id === msg.modelId);
            const usageLine = msg.usage ? formatUsageBadge(msg.usage) : '';

            return (
              <div
                key={msg.id}
                className={`rounded-xl border p-3 ${
                  msg.error
                    ? 'border-danger/50 bg-card text-danger'
                    : 'border-line bg-card text-ink-body'
                }`}
              >
                {msg.error ? (
                  <div className="flex items-start gap-2 text-[12.5px]">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0 text-danger" />
                    <span className="[overflow-wrap:anywhere]">{msg.content}</span>
                  </div>
                ) : msg.content ? (
                  <TutorMarkdown text={msg.content} />
                ) : (
                  <span className="font-mono-tech text-[11.5px] text-ink-secondary">
                    Thinking…
                  </span>
                )}

                {!msg.error && (modelMeta || usageLine) && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-line pt-1.5 font-mono-tech text-[10px] text-ink-muted">
                    <span>{modelMeta?.label ?? msg.modelId}</span>
                    {usageLine && (
                      <span
                        className={
                          msg.usage && msg.usage.cachedTokens > 0
                            ? 'font-semibold text-ok'
                            : 'text-ink-secondary'
                        }
                      >
                        {usageLine}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Bottom Question Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(question);
        }}
        className="shrink-0 border-t border-line bg-panel p-3"
      >
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            rows={COMPOSER_MIN_LINES}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void submitQuestion(question);
              }
            }}
            disabled={!hasKey || sending}
            placeholder={
              hasKey
                ? 'Ask about this lesson, your nodes, or trade-offs…'
                : 'Add your OpenRouter key above to ask questions…'
            }
            aria-label="Ask a question about this lesson"
            style={{
              minHeight: `${COMPOSER_MIN_LINES * COMPOSER_LINE_HEIGHT_PX + COMPOSER_VERTICAL_CHROME_PX}px`,
              maxHeight: `${COMPOSER_MAX_LINES * COMPOSER_LINE_HEIGHT_PX + COMPOSER_VERTICAL_CHROME_PX}px`,
            }}
            className="flex-1 resize-none overflow-y-hidden rounded-lg border border-line bg-card px-3 py-2 text-[13.5px] leading-[20px] text-ink placeholder:text-ink-muted focus:border-volt-ink focus:outline-none disabled:opacity-60"
          />
          {sending ? (
            <button
              type="button"
              onClick={handleStop}
              aria-label="Stop response"
              title="Stop response"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-danger bg-danger text-white transition hover:bg-danger/90 cursor-pointer"
            >
              <Square size={14} />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!hasKey || !question.trim()}
              aria-label="Send question"
              title="Send (Enter)"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-volt text-volt-on transition hover:bg-volt-hover disabled:opacity-40 cursor-pointer"
            >
              <Send size={15} />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

export default LessonTutorChat;
