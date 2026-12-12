import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  FileCode2,
  Layers,
  Terminal,
  X,
} from 'lucide-react';
import { CLOUD_PROVIDER_LIST } from '../data/cloudProviders';
import {
  generateIacForSetup,
  getIacStackOptions,
  type IacStackId,
} from '../engine/iacGenerator';
import {
  tokenizeIacCode,
  type IacTokenKind,
} from '../engine/iacHighlight';
import type {
  CloudProviderId,
  MissionDefinition,
  SimulationState,
} from '../types/game';

const TOKEN_CLASSES: Record<IacTokenKind, string> = {
  comment: 'text-ink-secondary/85 italic',
  keyword: 'text-cyan font-semibold',
  key: 'text-volt-ink',
  string: 'text-ok',
  literal: 'text-warn',
  plain: 'text-ink',
};

export interface IacModalProps {
  mission: MissionDefinition;
  state: SimulationState;
  inSolution?: boolean;
  onChangeCloud?: (cloud: CloudProviderId) => void;
  onClose: () => void;
}

export function IacModal({
  mission,
  state,
  inSolution = false,
  onChangeCloud,
  onClose,
}: IacModalProps) {
  const [selectedStack, setSelectedStack] = useState<IacStackId>('terraform');
  const [previewCloud, setPreviewCloud] = useState<CloudProviderId>(
    state.cloudProvider,
  );
  const [copied, setCopied] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  // Keep synced whenever the user switches clouds in the main app
  useEffect(() => {
    setPreviewCloud(state.cloudProvider);
  }, [state.cloudProvider]);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeButtonRef.current?.focus({ preventScroll: true });

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      const prev = previousFocusRef.current;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  const activeCloud = previewCloud;
  const stackOptions = useMemo(
    () => getIacStackOptions(activeCloud),
    [activeCloud],
  );
  const generated = useMemo(
    () => generateIacForSetup(mission, state, selectedStack, activeCloud),
    [mission, state, selectedStack, activeCloud],
  );
  const highlightedLines = useMemo(
    () => tokenizeIacCode(generated.code, generated.stack.language),
    [generated.code, generated.stack.language],
  );

  const handleSelectCloud = (cloud: CloudProviderId) => {
    setPreviewCloud(cloud);
    if (!inSolution && onChangeCloud && cloud !== state.cloudProvider) {
      onChangeCloud(cloud);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generated.code);
      setCopied(true);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copiedTimerRef.current = null;
      }, 2000);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const lineCount = highlightedLines.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--t-scrim)] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="iac-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[min(92dvh,860px)] w-[min(960px,100%)] flex-col overflow-hidden rounded-[4px] border border-line-strong bg-panel shadow-[var(--t-shadow-panel)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className="h-[2px] w-full shrink-0 marathon-signal-bar"
          aria-hidden="true"
        />

        {/* Header */}
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <FileCode2
                className="h-4 w-4 shrink-0 text-volt-ink"
                aria-hidden="true"
              />
              <h2
                id="iac-modal-title"
                className="font-display text-base sm:text-lg font-bold tracking-tight text-ink"
              >
                Infrastructure as Code (IaC)
              </h2>
              <span className="rounded-[2px] border border-line bg-card px-2 py-0.5 font-mono-tech text-[10.5px] font-semibold text-ink-secondary tabular-nums">
                {mission.code} · {generated.resourceCount}{' '}
                {generated.resourceCount === 1 ? 'component' : 'components'} ·{' '}
                {generated.connectionCount}{' '}
                {generated.connectionCount === 1 ? 'wire' : 'wires'}
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-[13px] text-ink-secondary">
              Live blueprint generated from your current board for{' '}
              <strong className="font-semibold text-ink">
                {generated.provider.cloudName}
              </strong>
              .
            </p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close Infrastructure as Code viewer"
            title="Close (Esc)"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px] border border-transparent text-ink-secondary transition-colors hover:border-line hover:bg-card hover:text-ink cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Stack & Cloud Selector Bar */}
        <div className="shrink-0 space-y-2.5 border-b border-line bg-bar px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Select IaC stack">
              <span className="mr-1 font-mono-tech text-[10px] font-bold uppercase tracking-[0.1em] text-ink-muted">
                Stack
              </span>
              {stackOptions.map((option) => {
                const active = option.id === generated.stack.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedStack(option.id)}
                    className={`min-h-[34px] rounded-[2px] border px-2.5 py-1 font-mono-tech text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink ${
                      active
                        ? 'border-volt-ink bg-volt text-volt-on'
                        : 'border-line bg-panel text-ink-secondary hover:border-line-strong hover:bg-card hover:text-ink'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <label className="flex items-center gap-2 font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
              <Cloud className="h-3.5 w-3.5 text-cyan" aria-hidden="true" />
              <span>Cloud</span>
              <select
                aria-label="Cloud environment for IaC"
                value={activeCloud}
                onChange={(event) =>
                  handleSelectCloud(event.target.value as CloudProviderId)
                }
                className="min-h-[34px] rounded-[2px] border border-line-strong bg-panel px-2.5 py-1 font-sans text-xs font-semibold normal-case tracking-normal text-ink cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink"
              >
                {CLOUD_PROVIDER_LIST.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Scrollable Body: Stack Explainer -> Provider Explainer -> Live Code */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {/* 1. Stack explanation, followed by 2. Providers explanation */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <section
              aria-label="What is a stack"
              className="rounded-[2px] border border-line border-l-2 border-l-volt-ink bg-card p-3.5"
            >
              <div className="flex items-center gap-2 font-mono-tech text-[10.5px] font-bold uppercase tracking-[0.1em] text-volt-ink">
                <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>1. What is a Stack? · {generated.stack.shortLabel}</span>
              </div>
              <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-ink-body">
                {generated.stack.whatIsStack}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                <strong className="font-semibold text-ink">
                  {generated.stack.label}:{' '}
                </strong>
                {generated.stack.stackNotes}
              </p>
            </section>

            <section
              aria-label="Cloud providers"
              className="rounded-[2px] border border-line border-l-2 border-l-cyan bg-card p-3.5"
            >
              <div className="flex items-center gap-2 font-mono-tech text-[10.5px] font-bold uppercase tracking-[0.1em] text-cyan">
                <Cloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>2. Providers · {generated.provider.cloudName}</span>
              </div>
              <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-ink-body">
                {generated.provider.whatIsProvider}
              </p>
              <div className="mt-2 rounded-[2px] border border-line bg-panel px-2.5 py-1.5 font-mono-tech text-[11px] text-ink">
                <div className="font-semibold text-ink">
                  {generated.provider.providerLabel}
                </div>
                <div className="mt-0.5 text-[10.5px] text-ink-secondary">
                  {generated.provider.providerPackage}
                </div>
              </div>
            </section>
          </div>

          {/* Code Container */}
          <section
            aria-label="Generated Infrastructure as Code"
            className="overflow-hidden rounded-[2px] border border-line-strong bg-void"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-bar px-3.5 py-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0 font-mono-tech text-xs">
                <span className="font-bold text-ink truncate">
                  {generated.stack.filename}
                </span>
                <span className="text-ink-muted">·</span>
                <span className="text-ink-secondary tabular-nums">
                  {lineCount} lines
                </span>
                <span className="hidden sm:inline text-ink-muted">·</span>
                <span className="hidden sm:inline-flex items-center gap-2 text-[10.5px]">
                  <span className="text-ink-secondary/85 italic">Comments</span>
                  <span className="text-cyan font-semibold">Keywords</span>
                  <span className="text-ok">Values</span>
                </span>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[2px] border border-line-strong bg-card px-2.5 py-1 font-mono-tech text-[11px] font-semibold text-ink transition-colors hover:border-volt-ink hover:text-volt-ink cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-ink"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
                    <span className="text-ok">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy code</span>
                  </>
                )}
              </button>
            </div>

            <pre className="overflow-x-auto py-3.5 sm:py-4 font-mono-tech text-[12px] sm:text-[12.5px] leading-relaxed text-ink">
              <code className="block min-w-max">
                {highlightedLines.map((tokens, lineIndex) => {
                  const isCommentOnly =
                    tokens.length === 1 && tokens[0].kind === 'comment';
                  return (
                    <div
                      key={lineIndex}
                      data-iac-line={isCommentOnly ? 'comment' : 'code'}
                      className={`flex px-3.5 sm:px-4 ${
                        isCommentOnly ? 'bg-panel/45' : ''
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="mr-4 w-7 shrink-0 select-none text-right text-[11px] text-ink-muted/60 tabular-nums"
                      >
                        {lineIndex + 1}
                      </span>
                      <span className="whitespace-pre">
                        {tokens.map((token, tokenIndex) => (
                          <span
                            key={tokenIndex}
                            data-token={token.kind}
                            className={TOKEN_CLASSES[token.kind]}
                          >
                            {token.text}
                          </span>
                        ))}
                      </span>
                    </div>
                  );
                })}
              </code>
            </pre>

            <div className="flex flex-wrap items-center gap-2 border-t border-line bg-bar px-3.5 py-2 font-mono-tech text-[11px] text-ink-secondary">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-volt-ink" aria-hidden="true" />
              <span className="text-ink-muted">Deploy:</span>
              <code className="text-ink break-all">
                {generated.stack.deployCommand}
              </code>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default IacModal;
