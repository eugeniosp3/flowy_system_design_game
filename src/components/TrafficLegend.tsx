import React, { memo, useEffect, useMemo, useState } from 'react';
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
    dotClass: 'bg-[#1FBAC4]',
    hintClass: 'text-[#1FBAC4]',
  },
  write: {
    kind: 'write',
    label: 'DB Write',
    dotClass: 'bg-[#E86A24]',
    hintClass: 'text-[#E86A24]',
  },
  static: {
    kind: 'static',
    label: 'Static / Media',
    hint: 'wants CDN',
    dotClass: 'bg-[#4FB26B]',
    hintClass: 'text-[#4FB26B]',
  },
  freight_truck: {
    kind: 'freight_truck',
    label: 'Large File / 4K Truck',
    hint: 'route to Chunker!',
    dotClass: 'bg-[#E86A24]',
    hintClass: 'text-[#F1AA1C]',
    rowAccentClass: 'bg-[#1D1B18] border-l-2 border-l-[#E86A24]',
  },
  chunk: {
    kind: 'chunk',
    label: 'Split File Chunks',
    dotClass: 'bg-[#F1AA1C]',
    hintClass: 'text-[#F1AA1C]',
  },
  realtime: {
    kind: 'realtime',
    label: 'WebSocket Chat',
    dotClass: 'bg-[#28B8A8]',
    hintClass: 'text-[#28B8A8]',
  },
  celebrity: {
    kind: 'celebrity',
    label: 'Celebrity Hot-Key',
    dotClass: 'bg-[#D95574]',
    hintClass: 'text-[#D95574]',
  },
  payment: {
    kind: 'payment',
    label: 'ACID Payment',
    hint: '0% loss!',
    dotClass: 'bg-[#F1AA1C]',
    hintClass: 'text-[#F1AA1C]',
    rowAccentClass: 'bg-[#1F1D17] border-l-2 border-l-[#F1AA1C]',
  },
  attack: {
    kind: 'attack',
    label: 'DDoS Attack',
    hint: 'block at WAF Gateway!',
    dotClass: 'bg-[#DC3C32]',
    hintClass: 'text-[#DC3C32]',
    rowAccentClass: 'bg-[#22191A] border-l-2 border-l-[#DC3C32]',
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
}

const PacketGlyph: React.FC<PacketGlyphProps> = memo(({ kind, compact = false }) => {
  const sizeClass = compact ? 'w-[17px] h-[14px]' : 'w-[22px] h-[18px]';

  switch (kind) {
    case 'read':
      return (
        <svg viewBox="0 0 24 20" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <rect
            x="6.5"
            y="4.5"
            width="11"
            height="11"
            rx="1"
            fill="#1FBAC4"
            stroke="#111216"
            strokeWidth="1.25"
          />
        </svg>
      );

    case 'write':
      return (
        <svg viewBox="0 0 24 20" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <rect
            x="6.5"
            y="4.5"
            width="11"
            height="11"
            rx="1"
            fill="#E86A24"
            stroke="#111216"
            strokeWidth="1.25"
          />
        </svg>
      );

    case 'static':
      return (
        <svg viewBox="0 0 24 20" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <polygon
            points="12,2.4 19.6,10 12,17.6 4.4,10"
            fill="#4FB26B"
            stroke="#111216"
            strokeWidth="1.25"
            strokeLinejoin="miter"
          />
        </svg>
      );

    case 'freight_truck':
      return (
        <svg viewBox="0 0 24 20" className={`${sizeClass} shrink-0`} aria-hidden="true">
          {/* Rear orange shipping container */}
          <rect
            x="1.2"
            y="5.6"
            width="5.8"
            height="7.4"
            rx="0.6"
            fill="#E86A24"
            stroke="#111216"
            strokeWidth="1.1"
          />
          {/* Coupler 1 */}
          <rect x="7" y="8.8" width="1.4" height="2" fill="#9A9589" />
          {/* Mid orange shipping container */}
          <rect
            x="8.4"
            y="5.6"
            width="5.8"
            height="7.4"
            rx="0.6"
            fill="#E86A24"
            stroke="#111216"
            strokeWidth="1.1"
          />
          {/* Coupler 2 */}
          <rect x="14.2" y="8.8" width="1.4" height="2" fill="#9A9589" />
          {/* Chunky solid cream/gold cab */}
          <path
            d="M15.6 5.2 H20.4 L22.8 8 V13 H15.6 Z"
            fill="#ECE2D0"
            stroke="#111216"
            strokeWidth="1.1"
            strokeLinejoin="miter"
          />
          {/* Gold lower cab stripe */}
          <rect x="16.2" y="9.8" width="6" height="2.6" fill="#F1AA1C" />
          {/* Dark matte windshield */}
          <polygon points="18.6,6.4 20.1,6.4 21.4,8.2 18.6,8.2" fill="#111216" />
          {/* Solid matte wheels */}
          <circle cx="4.1" cy="14.6" r="1.4" fill="#9A9589" stroke="#111216" strokeWidth="0.9" />
          <circle cx="11.3" cy="14.6" r="1.4" fill="#9A9589" stroke="#111216" strokeWidth="0.9" />
          <circle cx="19.1" cy="14.6" r="1.4" fill="#F1AA1C" stroke="#111216" strokeWidth="0.9" />
        </svg>
      );

    case 'chunk':
      return (
        <svg viewBox="0 0 24 20" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <rect
            x="3.8"
            y="4.2"
            width="4.8"
            height="4.8"
            rx="0.5"
            fill="#F1AA1C"
            stroke="#111216"
            strokeWidth="1.05"
          />
          <rect
            x="11.2"
            y="3.2"
            width="4.8"
            height="4.8"
            rx="0.5"
            fill="#F1AA1C"
            stroke="#111216"
            strokeWidth="1.05"
          />
          <rect
            x="7.4"
            y="10.8"
            width="4.8"
            height="4.8"
            rx="0.5"
            fill="#F1AA1C"
            stroke="#111216"
            strokeWidth="1.05"
          />
          <rect
            x="15.2"
            y="9.8"
            width="4.8"
            height="4.8"
            rx="0.5"
            fill="#F1AA1C"
            stroke="#111216"
            strokeWidth="1.05"
          />
        </svg>
      );

    case 'realtime':
      return (
        <svg viewBox="0 0 24 20" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <rect x="9.6" y="9" width="4.8" height="2" fill="#9A9589" />
          <rect
            x="2.6"
            y="6"
            width="7.6"
            height="8"
            rx="0.8"
            fill="#28B8A8"
            stroke="#111216"
            strokeWidth="1.15"
          />
          <rect
            x="13.8"
            y="6"
            width="7.6"
            height="8"
            rx="0.8"
            fill="#ECE2D0"
            stroke="#111216"
            strokeWidth="1.15"
          />
        </svg>
      );

    case 'celebrity':
      return (
        <svg viewBox="0 0 24 20" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <polygon
            points="12,1.5 14.3,7.5 20.5,10 14.3,12.5 12,18.5 9.7,12.5 3.5,10 9.7,7.5"
            fill="#D95574"
            stroke="#111216"
            strokeWidth="1.1"
            strokeLinejoin="miter"
          />
          <rect
            x="8.2"
            y="6.2"
            width="7.6"
            height="7.6"
            rx="0.6"
            fill="#D95574"
            stroke="#111216"
            strokeWidth="1.1"
          />
          <rect x="10.8" y="8.8" width="2.4" height="2.4" fill="#ECE2D0" />
        </svg>
      );

    case 'payment':
      return (
        <svg viewBox="0 0 24 20" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <rect
            x="5.2"
            y="3.2"
            width="13.6"
            height="13.6"
            rx="1.2"
            fill="#F1AA1C"
            stroke="#111216"
            strokeWidth="1.15"
          />
          <rect x="8.1" y="6.1" width="7.8" height="7.8" rx="0.5" fill="#ECE2D0" />
        </svg>
      );

    case 'attack':
      return (
        <svg viewBox="0 0 24 20" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <polygon
            points="12,1.8 19.6,17 12,13.2 4.4,17"
            fill="#DC3C32"
            stroke="#111216"
            strokeWidth="1.25"
            strokeLinejoin="miter"
          />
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
        className="pointer-events-auto absolute top-3 left-3 z-20 select-none"
      >
        <button
          type="button"
          onClick={() => setIsCollapsed(false)}
          aria-expanded={false}
          aria-label="Expand traffic legend"
          className="group flex items-center gap-2 rounded-[4px] border border-[#2D313D] bg-[#15171D] px-2.5 py-1.5 shadow-[0_6px_18px_rgba(0,0,0,0.58)] transition-colors duration-100 hover:border-[#464C5E] hover:bg-[#1C1F27] cursor-pointer"
        >
          <span
            className={`h-1.5 w-1.5 rounded-[1px] ${
              totalLivePackets > 0 ? 'bg-[#4FB26B]' : 'bg-[#545968]'
            }`}
          />
          <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9A9589] group-hover:text-[#ECE2D0]">
            Traffic Key
          </span>

          {previewKinds.length > 0 && (
            <span className="flex items-center gap-0.5 pl-0.5">
              {previewKinds.map((kind) => (
                <PacketGlyph key={kind} kind={kind} compact />
              ))}
              {activeKinds.length > previewKinds.length && (
                <span className="pl-0.5 font-mono-tech text-[9px] text-[#9A9589]">
                  +{activeKinds.length - previewKinds.length}
                </span>
              )}
            </span>
          )}

          <span className="border-l border-[#2D313D] pl-1.5 font-mono-tech text-[10px] tabular-nums text-[#ECE2D0]">
            {totalLivePackets}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-[#9A9589] transition-colors group-hover:text-[#ECE2D0]" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Live traffic legend"
      className="pointer-events-auto absolute top-3 left-3 z-20 w-[238px] select-none overflow-hidden rounded-[4px] border border-[#2D313D] bg-[#15171D] shadow-[0_10px_24px_rgba(0,0,0,0.62)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#262A35] px-2.5 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${
              totalLivePackets > 0 ? 'bg-[#4FB26B]' : 'bg-[#545968]'
            }`}
          />
          <span className="truncate font-mono-tech text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9A9589]">
            TRAFFIC KEY
          </span>
          <span className="rounded-[2px] border border-[#2D313D] bg-[#1C1F27] px-1 py-[1px] font-mono-tech text-[9.5px] tabular-nums text-[#ECE2D0]">
            {totalLivePackets}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {hasHiddenKinds && (
            <button
              type="button"
              onClick={() => setShowAllKinds((prev) => !prev)}
              aria-pressed={showAllKinds}
              className={`rounded-[2px] border px-1.5 py-0.5 font-mono-tech text-[9.5px] transition-colors cursor-pointer ${
                showAllKinds
                  ? 'border-[#F1AA1C] bg-[#24211A] text-[#F1AA1C]'
                  : 'border-[#2D313D] bg-[#1C1F27] text-[#9A9589] hover:border-[#464C5E] hover:text-[#ECE2D0]'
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
            className="flex h-5 w-5 items-center justify-center rounded-[2px] text-[#9A9589] transition-colors hover:bg-[#232732] hover:text-[#ECE2D0] cursor-pointer"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Flat Matte Packet Rows */}
      <div className="max-h-[280px] space-y-0.5 overflow-y-auto px-2 py-1.5">
        {visibleKinds.length === 0 ? (
          <div className="flex items-center justify-between px-1.5 py-2 text-[11px] text-[#9A9589]">
            <span>No active traffic</span>
            <button
              type="button"
              onClick={() => setShowAllKinds(true)}
              className="font-mono-tech text-[10px] text-[#F1AA1C] underline underline-offset-2 hover:text-[#ECE2D0] cursor-pointer"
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
                className={`flex items-center gap-2 rounded-[2px] px-1.5 py-1 transition-colors ${
                  isActive
                    ? spec.rowAccentClass ?? 'hover:bg-[#1C1F27]'
                    : 'opacity-45 hover:opacity-80'
                }`}
              >
                <div className="flex w-6 shrink-0 items-center justify-center">
                  <PacketGlyph kind={kind} />
                </div>

                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate text-[11px] font-medium text-[#ECE2D0]">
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
                        <span className={`h-1.5 w-1.5 rounded-[1px] ${spec.dotClass}`} />
                        <span className="min-w-[16px] text-right font-mono-tech text-[10px] tabular-nums text-[#ECE2D0]">
                          {liveCount}
                        </span>
                      </>
                    ) : qps > 0 ? (
                      <span className="font-mono-tech text-[9.5px] tabular-nums text-[#9A9589]">
                        {formatQps(qps)}/s
                      </span>
                    ) : (
                      <span className="font-mono-tech text-[9.5px] tabular-nums text-[#9A9589]">
                        0
                      </span>
                    )
                  ) : (
                    <span className="font-mono-tech text-[9px] uppercase tracking-wider text-[#5A5F6E]">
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
