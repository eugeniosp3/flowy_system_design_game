import React, { memo, useEffect, useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { PacketKind, TrafficMix, TrafficPacket } from '../types/game';

export interface TrafficLegendProps {
  packets: TrafficPacket[];
  traffic: TrafficMix;
  collapsed?: boolean;
}

interface PacketLegendSpec {
  kind: PacketKind;
  label: string;
  hint?: string;
  dotClass: string;
  hintClass: string;
  rowAccentClass?: string;
}

const PACKET_ORDER: readonly PacketKind[] = [
  'read',
  'write',
  'static',
  'freight_truck',
  'chunk',
  'realtime',
  'celebrity',
  'payment',
  'attack',
] as const;

const PACKET_SPECS: Readonly<Record<PacketKind, PacketLegendSpec>> = {
  read: {
    kind: 'read',
    label: 'API Read',
    dotClass: 'bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.85)]',
    hintClass: 'text-cyan-300/80',
  },
  write: {
    kind: 'write',
    label: 'DB Write',
    dotClass: 'bg-violet-400 shadow-[0_0_6px_rgba(167,139,250,0.85)]',
    hintClass: 'text-violet-300/80',
  },
  static: {
    kind: 'static',
    label: 'Static / Media',
    hint: 'wants CDN',
    dotClass: 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]',
    hintClass: 'text-emerald-300/90',
  },
  freight_truck: {
    kind: 'freight_truck',
    label: 'Large File / 4K Truck',
    hint: 'route to Chunker!',
    dotClass: 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)]',
    hintClass: 'text-amber-300',
    rowAccentClass: 'bg-amber-500/[0.06] border border-amber-500/15',
  },
  chunk: {
    kind: 'chunk',
    label: 'Split File Chunks',
    dotClass: 'bg-yellow-300 shadow-[0_0_6px_rgba(253,224,71,0.85)]',
    hintClass: 'text-yellow-200/85',
  },
  realtime: {
    kind: 'realtime',
    label: 'WebSocket Chat',
    dotClass: 'bg-teal-300 shadow-[0_0_6px_rgba(45,212,191,0.9)]',
    hintClass: 'text-teal-300/85',
  },
  celebrity: {
    kind: 'celebrity',
    label: 'Celebrity Hot-Key',
    dotClass: 'bg-fuchsia-400 shadow-[0_0_6px_rgba(232,121,249,0.9)]',
    hintClass: 'text-fuchsia-300/90',
  },
  payment: {
    kind: 'payment',
    label: 'ACID Payment',
    hint: '0% loss!',
    dotClass: 'bg-amber-100 shadow-[0_0_6px_rgba(254,240,138,0.95)]',
    hintClass: 'text-yellow-200',
    rowAccentClass: 'bg-yellow-400/[0.06] border border-yellow-400/15',
  },
  attack: {
    kind: 'attack',
    label: 'DDoS Attack',
    hint: 'block at WAF Gateway!',
    dotClass: 'bg-rose-500 shadow-[0_0_7px_rgba(244,63,94,0.95)]',
    hintClass: 'text-rose-300',
    rowAccentClass: 'bg-rose-500/[0.08] border border-rose-500/20',
  },
};

function createEmptyPacketCounts(): Record<PacketKind, number> {
  return {
    read: 0,
    write: 0,
    static: 0,
    freight_truck: 0,
    chunk: 0,
    realtime: 0,
    celebrity: 0,
    payment: 0,
    attack: 0,
  };
}

function getConfiguredQps(traffic: TrafficMix, kind: PacketKind): number {
  if (kind === 'chunk') {
    return 0;
  }
  return traffic[kind];
}

function isKindConfiguredActive(traffic: TrafficMix, kind: PacketKind): boolean {
  if (kind === 'chunk') {
    return traffic.freight_truck > 0;
  }
  return traffic[kind] > 0;
}

function formatQps(qps: number): string {
  if (qps >= 1000) {
    const thousands = qps / 1000;
    return Number.isInteger(thousands) ? `${thousands}k` : `${thousands.toFixed(1)}k`;
  }
  return Number.isInteger(qps) ? `${qps}` : qps.toFixed(1);
}

interface PacketGlyphProps {
  kind: PacketKind;
  compact?: boolean;
  paymentGradientId: string;
}

const PacketGlyph: React.FC<PacketGlyphProps> = memo(({ kind, compact = false, paymentGradientId }) => {
  const sizeClass = compact ? 'w-[17px] h-[14px]' : 'w-[24px] h-[19px]';

  switch (kind) {
    case 'read':
      return (
        <svg
          viewBox="0 0 24 20"
          className={`${sizeClass} shrink-0 drop-shadow-[0_0_4px_rgba(34,211,238,0.7)]`}
          aria-hidden="true"
        >
          <rect
            x="6.5"
            y="4.5"
            width="11"
            height="11"
            rx="1.8"
            fill="#22d3ee"
            stroke="#a5f3fc"
            strokeWidth="1.2"
          />
          <rect x="9.5" y="7.5" width="5" height="5" rx="0.7" fill="#ecfeff" opacity="0.55" />
        </svg>
      );

    case 'write':
      return (
        <svg
          viewBox="0 0 24 20"
          className={`${sizeClass} shrink-0 drop-shadow-[0_0_4px_rgba(139,92,246,0.75)]`}
          aria-hidden="true"
        >
          <rect
            x="6.5"
            y="4.5"
            width="11"
            height="11"
            rx="1.8"
            fill="#8b5cf6"
            stroke="#ddd6fe"
            strokeWidth="1.2"
          />
          <rect x="9.5" y="7.5" width="5" height="5" rx="0.7" fill="#f5f3ff" opacity="0.45" />
        </svg>
      );

    case 'static':
      return (
        <svg
          viewBox="0 0 24 20"
          className={`${sizeClass} shrink-0 drop-shadow-[0_0_4px_rgba(16,185,129,0.75)]`}
          aria-hidden="true"
        >
          <polygon
            points="12,2.5 19.5,10 12,17.5 4.5,10"
            fill="#10b981"
            stroke="#a7f3d0"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <polygon points="12,6.2 15.8,10 12,13.8 8.2,10" fill="#d1fae5" opacity="0.5" />
        </svg>
      );

    case 'freight_truck':
      return (
        <svg
          viewBox="0 0 24 20"
          className={`${sizeClass} shrink-0 drop-shadow-[0_0_5px_rgba(245,158,11,0.8)]`}
          aria-hidden="true"
        >
          {/* Rear cargo block */}
          <rect
            x="1.2"
            y="5.8"
            width="5.6"
            height="7.2"
            rx="1"
            fill="#d97706"
            stroke="#fde68a"
            strokeWidth="0.9"
          />
          {/* Articulation coupler 1 */}
          <rect x="6.8" y="8.8" width="1.6" height="1.8" fill="#fbbf24" />
          {/* Mid cargo block */}
          <rect
            x="8.4"
            y="5.8"
            width="5.6"
            height="7.2"
            rx="1"
            fill="#f59e0b"
            stroke="#fde68a"
            strokeWidth="0.9"
          />
          {/* Articulation coupler 2 */}
          <rect x="14" y="8.8" width="1.6" height="1.8" fill="#fbbf24" />
          {/* Front tractor cab */}
          <path
            d="M15.6 5.4 H20.2 L22.6 8 V13 H15.6 Z"
            fill="#fbbf24"
            stroke="#fef3c7"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          {/* Windshield glint */}
          <polygon points="18.6,6.6 20.1,6.6 21.4,8.2 18.6,8.2" fill="#fffbeb" opacity="0.9" />
          {/* Undercarriage wheels */}
          <circle cx="4" cy="14.5" r="1.2" fill="#fde68a" />
          <circle cx="11.2" cy="14.5" r="1.2" fill="#fde68a" />
          <circle cx="19" cy="14.5" r="1.2" fill="#fef3c7" />
        </svg>
      );

    case 'chunk':
      return (
        <svg
          viewBox="0 0 24 20"
          className={`${sizeClass} shrink-0 drop-shadow-[0_0_4px_rgba(250,204,21,0.75)]`}
          aria-hidden="true"
        >
          <rect
            x="4"
            y="4.5"
            width="4.4"
            height="4.4"
            rx="0.8"
            fill="#facc15"
            stroke="#fef9c3"
            strokeWidth="0.8"
          />
          <rect
            x="11.2"
            y="3.5"
            width="4.4"
            height="4.4"
            rx="0.8"
            fill="#fbbf24"
            stroke="#fef9c3"
            strokeWidth="0.8"
          />
          <rect
            x="7.6"
            y="11"
            width="4.4"
            height="4.4"
            rx="0.8"
            fill="#eab308"
            stroke="#fef08a"
            strokeWidth="0.8"
          />
          <rect
            x="15.2"
            y="10"
            width="4.4"
            height="4.4"
            rx="0.8"
            fill="#facc15"
            stroke="#fef9c3"
            strokeWidth="0.8"
          />
        </svg>
      );

    case 'realtime':
      return (
        <svg
          viewBox="0 0 24 20"
          className={`${sizeClass} shrink-0 drop-shadow-[0_0_4px_rgba(45,212,191,0.8)]`}
          aria-hidden="true"
        >
          <line
            x1="9.8"
            y1="10"
            x2="14.2"
            y2="10"
            stroke="#99f6e4"
            strokeWidth="1.4"
            strokeDasharray="1.6 1"
          />
          <rect
            x="2.8"
            y="6.2"
            width="7.4"
            height="7.4"
            rx="1.3"
            fill="#14b8a6"
            stroke="#99f6e4"
            strokeWidth="1.1"
          />
          <rect
            x="13.8"
            y="6.2"
            width="7.4"
            height="7.4"
            rx="1.3"
            fill="#2dd4bf"
            stroke="#ccfbf1"
            strokeWidth="1.1"
          />
        </svg>
      );

    case 'celebrity':
      return (
        <svg
          viewBox="0 0 24 20"
          className={`${sizeClass} shrink-0 drop-shadow-[0_0_5px_rgba(232,121,249,0.85)]`}
          aria-hidden="true"
        >
          <polygon
            points="12,1.4 14.2,7.6 20.6,10 14.2,12.4 12,18.6 9.8,12.4 3.4,10 9.8,7.6"
            fill="#e879f9"
            stroke="#fae8ff"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <rect
            x="8.2"
            y="6.2"
            width="7.6"
            height="7.6"
            rx="1"
            fill="#d946ef"
            stroke="#f5d0fe"
            strokeWidth="1"
          />
          <circle cx="12" cy="10" r="1.4" fill="#ffffff" />
        </svg>
      );

    case 'payment':
      return (
        <svg
          viewBox="0 0 24 20"
          className={`${sizeClass} shrink-0 drop-shadow-[0_0_5px_rgba(253,224,71,0.85)]`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={paymentGradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="55%" stopColor="#fef9c3" />
              <stop offset="100%" stopColor="#facc15" />
            </linearGradient>
          </defs>
          <rect
            x="6.2"
            y="4.2"
            width="11.6"
            height="11.6"
            rx="1.8"
            fill={`url(#${paymentGradientId})`}
            stroke="#f59e0b"
            strokeWidth="1.4"
          />
          <rect x="9.5" y="7.5" width="5" height="5" rx="0.7" fill="#ffffff" />
        </svg>
      );

    case 'attack':
      return (
        <svg
          viewBox="0 0 24 20"
          className={`${sizeClass} shrink-0 drop-shadow-[0_0_5px_rgba(244,63,94,0.9)]`}
          aria-hidden="true"
        >
          <polygon
            points="12,1.8 19.6,16.8 12,13 4.4,16.8"
            fill="#e11d48"
            stroke="#fda4af"
            strokeWidth="1.15"
            strokeLinejoin="miter"
          />
          <polygon points="12,6.2 15,12.2 12,10.7 9,12.2" fill="#ffe4e6" opacity="0.65" />
        </svg>
      );
  }
});

PacketGlyph.displayName = 'PacketGlyph';

export const TrafficLegend: React.FC<TrafficLegendProps> = ({
  packets,
  traffic,
  collapsed = false,
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(collapsed);
  const [showAllKinds, setShowAllKinds] = useState<boolean>(false);
  const gradientBaseId = useId();
  const paymentGradientId = `${gradientBaseId}-payment-grad`;

  useEffect(() => {
    setIsCollapsed(collapsed);
  }, [collapsed]);

  const liveCounts = useMemo<Record<PacketKind, number>>(() => {
    const counts = createEmptyPacketCounts();
    for (let i = 0; i < packets.length; i += 1) {
      counts[packets[i].kind] += 1;
    }
    return counts;
  }, [packets]);

  const activeKinds = useMemo<PacketKind[]>(() => {
    return PACKET_ORDER.filter(
      (kind) => isKindConfiguredActive(traffic, kind) || liveCounts[kind] > 0,
    );
  }, [traffic, liveCounts]);

  const visibleKinds: readonly PacketKind[] = showAllKinds ? PACKET_ORDER : activeKinds;
  const totalLivePackets = packets.length;
  const hasHiddenKinds = activeKinds.length < PACKET_ORDER.length;

  if (isCollapsed) {
    const previewKinds = activeKinds.slice(0, 5);
    return (
      <aside
        aria-label="Live traffic legend"
        className="absolute top-3 left-3 z-20 pointer-events-auto select-none"
      >
        <button
          type="button"
          onClick={() => setIsCollapsed(false)}
          aria-expanded={false}
          aria-label="Expand traffic legend"
          className="group flex items-center gap-2 rounded-xl border border-cyan-500/25 bg-[#070d1d]/80 px-2.5 py-1.5 backdrop-blur-md shadow-[0_8px_28px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)] transition-all duration-150 hover:border-cyan-400/50 hover:bg-[#0a1329]/90 cursor-pointer"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              totalLivePackets > 0
                ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.95)] animate-pulse'
                : 'bg-slate-500'
            }`}
          />
          <span className="font-display text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-200">
            Traffic
          </span>

          {previewKinds.length > 0 && (
            <span className="flex items-center gap-0.5 pl-0.5">
              {previewKinds.map((kind) => (
                <PacketGlyph
                  key={kind}
                  kind={kind}
                  compact
                  paymentGradientId={`${paymentGradientId}-pill`}
                />
              ))}
              {activeKinds.length > previewKinds.length && (
                <span className="font-mono-tech text-[9px] text-slate-400 pl-0.5">
                  +{activeKinds.length - previewKinds.length}
                </span>
              )}
            </span>
          )}

          <span className="font-mono-tech text-[10px] tabular-nums text-cyan-300/90 border-l border-slate-700/70 pl-1.5">
            {totalLivePackets}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400 transition-colors group-hover:text-cyan-300" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Live traffic legend"
      className="absolute top-3 left-3 z-20 w-[244px] pointer-events-auto select-none rounded-xl border border-cyan-500/20 bg-[#070d1d]/82 backdrop-blur-md shadow-[0_12px_36px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.07)] overflow-hidden"
    >
      {/* Top micro highlight bar */}
      <div className="h-[1.5px] w-full bg-gradient-to-r from-cyan-400/60 via-sky-400/20 to-transparent" />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
              totalLivePackets > 0
                ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.95)] animate-pulse'
                : 'bg-slate-500'
            }`}
          />
          <span className="font-display text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-200 truncate">
            Traffic Key
          </span>
          <span className="font-mono-tech text-[9.5px] tabular-nums text-cyan-300/85 bg-cyan-500/10 border border-cyan-500/20 rounded px-1 py-[1px]">
            {totalLivePackets} live
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {hasHiddenKinds && (
            <button
              type="button"
              onClick={() => setShowAllKinds((prev) => !prev)}
              aria-pressed={showAllKinds}
              className={`rounded-md border px-1.5 py-0.5 font-mono-tech text-[9.5px] transition-colors cursor-pointer ${
                showAllKinds
                  ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-700/80 bg-slate-900/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
              }`}
            >
              {showAllKinds ? `Active (${activeKinds.length})` : `All ${PACKET_ORDER.length}`}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsCollapsed(true)}
            aria-expanded={true}
            aria-label="Collapse traffic legend"
            title="Collapse traffic legend"
            className="flex h-5 w-5 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800/80 hover:text-cyan-300 cursor-pointer"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Packet rows */}
      <div className="max-h-[280px] overflow-y-auto px-2 py-1.5 space-y-0.5">
        {visibleKinds.length === 0 ? (
          <div className="flex items-center justify-between px-1.5 py-2 text-[11px] text-slate-400">
            <span>No active traffic</span>
            <button
              type="button"
              onClick={() => setShowAllKinds(true)}
              className="font-mono-tech text-[10px] text-cyan-300 hover:text-cyan-200 underline underline-offset-2 cursor-pointer"
            >
              Show all
            </button>
          </div>
        ) : (
          visibleKinds.map((kind) => {
            const spec = PACKET_SPECS[kind];
            const qps = getConfiguredQps(traffic, kind);
            const liveCount = liveCounts[kind];
            const isActive = isKindConfiguredActive(traffic, kind) || liveCount > 0;

            const tooltipText =
              kind === 'chunk'
                ? `${spec.label} • ${liveCount} in flight`
                : `${spec.label}${spec.hint ? ` (${spec.hint})` : ''} • ${liveCount} in flight • ${formatQps(qps)} QPS`;

            return (
              <div
                key={kind}
                title={tooltipText}
                className={`flex items-center gap-2 rounded-lg px-1.5 py-1 transition-colors ${
                  isActive
                    ? spec.rowAccentClass ?? 'hover:bg-slate-800/45'
                    : 'opacity-45 hover:opacity-75'
                }`}
              >
                <div className="flex w-6 shrink-0 items-center justify-center">
                  <PacketGlyph kind={kind} paymentGradientId={paymentGradientId} />
                </div>

                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate text-[11px] font-medium text-slate-100">
                    {spec.label}
                  </div>
                  {spec.hint && (
                    <div className={`truncate text-[9.5px] font-medium ${spec.hintClass}`}>
                      {spec.hint}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1 pl-1">
                  {isActive ? (
                    liveCount > 0 ? (
                      <>
                        <span className={`h-1.5 w-1.5 rounded-full ${spec.dotClass}`} />
                        <span className="font-mono-tech text-[10px] tabular-nums text-slate-200 min-w-[16px] text-right">
                          {liveCount}
                        </span>
                      </>
                    ) : qps > 0 ? (
                      <span className="font-mono-tech text-[9.5px] tabular-nums text-slate-400">
                        {formatQps(qps)}/s
                      </span>
                    ) : (
                      <span className="font-mono-tech text-[9.5px] tabular-nums text-amber-300/65">
                        0
                      </span>
                    )
                  ) : (
                    <span className="font-mono-tech text-[9px] uppercase tracking-wider text-slate-600">
                      off
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};

export default TrafficLegend;
