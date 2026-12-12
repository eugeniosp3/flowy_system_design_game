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
    label: 'Page & Data Reads',
    dotClass: 'bg-[#00E5FF]',
    hintClass: 'text-[#00E5FF]',
  },
  write: {
    kind: 'write',
    label: 'Saves & Updates',
    dotClass: 'bg-[#FF6B1A]',
    hintClass: 'text-[#FF6B1A]',
  },
  static: {
    kind: 'static',
    label: 'Images & Videos',
    hint: 'send to CDN',
    dotClass: 'bg-[#22E584]',
    hintClass: 'text-[#22E584]',
  },
  freight_truck: {
    kind: 'freight_truck',
    label: 'Large Video Uploads',
    hint: 'send to File Splitter',
    dotClass: 'bg-[#FF6B1A]',
    hintClass: 'text-[#FF6B1A]',
  },
  chunk: {
    kind: 'chunk',
    label: 'Split File Pieces',
    dotClass: 'bg-[#FFD000]',
    hintClass: 'text-[#FFD000]',
  },
  realtime: {
    kind: 'realtime',
    label: 'Live Chat Messages',
    dotClass: 'bg-[#00E5FF]',
    hintClass: 'text-[#00E5FF]',
  },
  celebrity: {
    kind: 'celebrity',
    label: 'Viral Celebrity Spike',
    dotClass: 'bg-[#FF3B9A]',
    hintClass: 'text-[#FF3B9A]',
  },
  payment: {
    kind: 'payment',
    label: 'Checkout Payments',
    hint: 'must never drop',
    dotClass: 'bg-[#FFD000]',
    hintClass: 'text-[#FFD000]',
  },
  attack: {
    kind: 'attack',
    label: 'Bot Attack Flood',
    hint: 'block at Firewall',
    dotClass: 'bg-[#FF2E4C]',
    hintClass: 'text-[#FF2E4C]',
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
    return Number.isInteger(thousands)
      ? `${thousands}k`
      : `${thousands.toFixed(1)}k`;
  }
  return Number.isInteger(qps) ? `${qps}` : qps.toFixed(1);
}

interface PacketGlyphProps {
  kind: PacketKind;
}

const PacketGlyph: React.FC<PacketGlyphProps> = memo(({ kind }) => {
  const sizeClass = 'h-[16px] w-[20px] shrink-0';

  switch (kind) {
    case 'read':
      return (
        <svg viewBox="0 0 24 20" className={sizeClass} aria-hidden="true">
          <rect
            x="6.5"
            y="4.5"
            width="11"
            height="11"
            rx="1"
            fill="#00E5FF"
            stroke="#090A0D"
            strokeWidth="1.25"
          />
        </svg>
      );

    case 'write':
      return (
        <svg viewBox="0 0 24 20" className={sizeClass} aria-hidden="true">
          <rect
            x="6.5"
            y="4.5"
            width="11"
            height="11"
            rx="1"
            fill="#FF6B1A"
            stroke="#090A0D"
            strokeWidth="1.25"
          />
        </svg>
      );

    case 'static':
      return (
        <svg viewBox="0 0 24 20" className={sizeClass} aria-hidden="true">
          <polygon
            points="12,2.4 19.6,10 12,17.6 4.4,10"
            fill="#22E584"
            stroke="#090A0D"
            strokeWidth="1.25"
            strokeLinejoin="miter"
          />
        </svg>
      );

    case 'freight_truck':
      return (
        <svg viewBox="0 0 24 20" className={sizeClass} aria-hidden="true">
          <rect
            x="1.2"
            y="5.6"
            width="5.8"
            height="7.4"
            rx="0.5"
            fill="#FF6B1A"
            stroke="#090A0D"
            strokeWidth="1.1"
          />
          <rect x="7" y="8.8" width="1.4" height="2" fill="#6E778B" />
          <rect
            x="8.4"
            y="5.6"
            width="5.8"
            height="7.4"
            rx="0.5"
            fill="#FF6B1A"
            stroke="#090A0D"
            strokeWidth="1.1"
          />
          <rect x="14.2" y="8.8" width="1.4" height="2" fill="#6E778B" />
          <path
            d="M15.6 5.2 H20.4 L22.8 8 V13 H15.6 Z"
            fill="#F0F1EC"
            stroke="#090A0D"
            strokeWidth="1.1"
            strokeLinejoin="miter"
          />
          <rect x="16.2" y="9.8" width="6" height="2.6" fill="#FFD000" />
          <polygon
            points="18.6,6.4 20.1,6.4 21.4,8.2 18.6,8.2"
            fill="#090A0D"
          />
          <circle
            cx="4.1"
            cy="14.6"
            r="1.4"
            fill="#9BA3B4"
            stroke="#090A0D"
            strokeWidth="0.9"
          />
          <circle
            cx="11.3"
            cy="14.6"
            r="1.4"
            fill="#9BA3B4"
            stroke="#090A0D"
            strokeWidth="0.9"
          />
          <circle
            cx="19.1"
            cy="14.6"
            r="1.4"
            fill="#FFD000"
            stroke="#090A0D"
            strokeWidth="0.9"
          />
        </svg>
      );

    case 'chunk':
      return (
        <svg viewBox="0 0 24 20" className={sizeClass} aria-hidden="true">
          <rect
            x="3.8"
            y="4.2"
            width="4.8"
            height="4.8"
            rx="0.5"
            fill="#FFD000"
            stroke="#090A0D"
            strokeWidth="1.05"
          />
          <rect
            x="11.2"
            y="3.2"
            width="4.8"
            height="4.8"
            rx="0.5"
            fill="#FFD000"
            stroke="#090A0D"
            strokeWidth="1.05"
          />
          <rect
            x="7.4"
            y="10.8"
            width="4.8"
            height="4.8"
            rx="0.5"
            fill="#FFD000"
            stroke="#090A0D"
            strokeWidth="1.05"
          />
          <rect
            x="15.2"
            y="9.8"
            width="4.8"
            height="4.8"
            rx="0.5"
            fill="#FFD000"
            stroke="#090A0D"
            strokeWidth="1.05"
          />
        </svg>
      );

    case 'realtime':
      return (
        <svg viewBox="0 0 24 20" className={sizeClass} aria-hidden="true">
          <rect x="9.6" y="9" width="4.8" height="2" fill="#6E778B" />
          <rect
            x="2.6"
            y="6"
            width="7.6"
            height="8"
            rx="0.7"
            fill="#00E5FF"
            stroke="#090A0D"
            strokeWidth="1.15"
          />
          <rect
            x="13.8"
            y="6"
            width="7.6"
            height="8"
            rx="0.7"
            fill="#F0F1EC"
            stroke="#090A0D"
            strokeWidth="1.15"
          />
        </svg>
      );

    case 'celebrity':
      return (
        <svg viewBox="0 0 24 20" className={sizeClass} aria-hidden="true">
          <polygon
            points="12,1.5 14.3,7.5 20.5,10 14.3,12.5 12,18.5 9.7,12.5 3.5,10 9.7,7.5"
            fill="#FF3B9A"
            stroke="#090A0D"
            strokeWidth="1.1"
            strokeLinejoin="miter"
          />
          <rect
            x="8.2"
            y="6.2"
            width="7.6"
            height="7.6"
            rx="0.5"
            fill="#FF3B9A"
            stroke="#090A0D"
            strokeWidth="1.1"
          />
          <rect x="10.8" y="8.8" width="2.4" height="2.4" fill="#F0F1EC" />
        </svg>
      );

    case 'payment':
      return (
        <svg viewBox="0 0 24 20" className={sizeClass} aria-hidden="true">
          <rect
            x="5.2"
            y="3.2"
            width="13.6"
            height="13.6"
            rx="1"
            fill="#FFD000"
            stroke="#090A0D"
            strokeWidth="1.15"
          />
          <rect
            x="8.1"
            y="6.1"
            width="7.8"
            height="7.8"
            rx="0.5"
            fill="#F0F1EC"
          />
        </svg>
      );

    case 'attack':
      return (
        <svg viewBox="0 0 24 20" className={sizeClass} aria-hidden="true">
          <polygon
            points="12,1.8 19.6,17 12,13.2 4.4,17"
            fill="#FF2E4C"
            stroke="#090A0D"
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
  collapsed = true,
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
      (kind) => isKindConfiguredActive(traffic, kind) || liveCounts[kind] > 0
    );
  }, [traffic, liveCounts]);

  const visibleKinds: readonly PacketKind[] = showAllKinds
    ? PACKET_ORDER
    : activeKinds;
  const totalLivePackets = packets.length;
  const hasHiddenKinds = activeKinds.length < PACKET_ORDER.length;

  if (isCollapsed) {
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
          className="group flex h-9 lg:h-8 items-center gap-1.5 rounded-[2px] border border-[#282D3A] bg-[#111318] px-2 sm:px-2.5 transition-colors duration-100 hover:border-[#3D4457] hover:bg-[#181B22] cursor-pointer"
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${
              totalLivePackets > 0 ? 'bg-[#22E584]' : 'bg-[#00E5FF]'
            }`}
            aria-hidden="true"
          />
          <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9BA3B4] transition-colors group-hover:text-[#F4F6F9]">
            <span className="min-[380px]:hidden">LIVE</span>
            <span className="hidden min-[380px]:inline">TRAFFIC</span>
          </span>
          <span className="font-mono-tech text-[10.5px] font-semibold tabular-nums text-[#F4F6F9]">
            {totalLivePackets}
          </span>
          <ChevronDown className="h-3 w-3 shrink-0 text-[#6E778B] transition-colors group-hover:text-[#F4F6F9]" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Live traffic legend"
      className="pointer-events-auto absolute top-3 left-3 z-20 w-[min(232px,calc(100vw-1.5rem))] 2xl:w-[252px] select-none overflow-hidden rounded-[2px] border border-[#3D4457] bg-[#111318] shadow-[0_12px_28px_rgba(0,0,0,0.72)]"
    >
      {/* Header */}
      <div className="flex min-h-[38px] lg:min-h-0 lg:h-8 items-center justify-between gap-2 border-b border-[#282D3A] px-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${
              totalLivePackets > 0 ? 'bg-[#22E584]' : 'bg-[#00E5FF]'
            }`}
            aria-hidden="true"
          />
          <span className="truncate font-mono-tech text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9BA3B4]">
            TRAFFIC
          </span>
          <span className="font-mono-tech text-[10.5px] font-semibold tabular-nums text-[#F4F6F9]">
            {totalLivePackets}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {(hasHiddenKinds || showAllKinds) && (
            <button
              type="button"
              onClick={() => setShowAllKinds((prev) => !prev)}
              aria-pressed={showAllKinds}
              className={`inline-flex min-h-[28px] items-center rounded-[2px] border px-2 py-0.5 font-mono-tech text-[9.5px] leading-none transition-colors cursor-pointer ${
                showAllKinds
                  ? 'border-[#D8FF00] bg-[#D8FF00] font-bold text-[#090A0D]'
                  : 'border-[#282D3A] bg-[#181B22] font-medium text-[#9BA3B4] hover:border-[#3D4457] hover:text-[#F4F6F9]'
              }`}
            >
              {showAllKinds ? 'Active' : `All ${PACKET_ORDER.length}`}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsCollapsed(true)}
            aria-expanded={true}
            aria-label="Collapse traffic legend"
            title="Collapse traffic legend"
            className="flex h-8 w-8 lg:h-6 lg:w-6 items-center justify-center rounded-[2px] text-[#9BA3B4] transition-colors hover:bg-[#181B22] hover:text-[#F4F6F9] cursor-pointer"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Hairline-Divided Packet Rows (Zero Tinted Row Backgrounds) */}
      <div className="max-h-[min(280px,42dvh)] divide-y divide-[#282D3A] overflow-y-auto overscroll-contain px-2.5">
        {visibleKinds.length === 0 ? (
          <div className="flex items-center justify-between py-2 text-[11px] text-[#9BA3B4]">
            <span>No active traffic</span>
            <button
              type="button"
              onClick={() => setShowAllKinds(true)}
              className="inline-flex min-h-[28px] items-center px-1 font-mono-tech text-[10px] text-[#D8FF00] underline underline-offset-2 hover:text-[#F4F6F9] cursor-pointer"
            >
              All {PACKET_ORDER.length}
            </button>
          </div>
        ) : (
          visibleKinds.map((kind) => {
            const spec = PACKET_SPECS[kind];
            const qps = getConfiguredQps(traffic, kind);
            const liveCount = liveCounts[kind];
            const isActive =
              isKindConfiguredActive(traffic, kind) || liveCount > 0;

            const tooltipText =
              kind === 'chunk'
                ? `${spec.label} • ${liveCount} active now`
                : `${spec.label}${spec.hint ? ` (${spec.hint})` : ''} • ${liveCount} active now • ${formatQps(qps)} req/s`;

            return (
              <div
                key={kind}
                title={tooltipText}
                className={`flex items-center gap-2 py-1.5 ${
                  isActive ? '' : 'opacity-45 hover:opacity-80'
                }`}
              >
                <div className="flex w-5 shrink-0 items-center justify-center">
                  <PacketGlyph kind={kind} />
                </div>

                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate text-[11px] font-medium text-[#F4F6F9]">
                    {spec.label}
                  </div>
                  {spec.hint && (
                    <div
                      className={`truncate font-mono-tech text-[9px] ${spec.hintClass}`}
                    >
                      {spec.hint}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5 pl-1">
                  {isActive ? (
                    liveCount > 0 ? (
                      <>
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${spec.dotClass}`}
                        />
                        <span className="min-w-[16px] text-right font-mono-tech text-[10px] font-semibold tabular-nums text-[#F4F6F9]">
                          {liveCount}
                        </span>
                      </>
                    ) : qps > 0 ? (
                      <span className="font-mono-tech text-[9.5px] tabular-nums text-[#9BA3B4]">
                        {formatQps(qps)}/s
                      </span>
                    ) : (
                      <span className="font-mono-tech text-[9.5px] tabular-nums text-[#6E778B]">
                        0
                      </span>
                    )
                  ) : (
                    <span className="font-mono-tech text-[9px] uppercase tracking-[0.08em] text-[#5C6475]">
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
