import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CloudOff,
  CreditCard,
  Flame,
  Image,
  Radio,
  ServerCrash,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import type {
  ActiveChaosEvent,
  ChaosEventType,
  MissionDefinition,
  SimulationState,
  TrafficMix,
} from '../types/game';

export interface ChaosDeckProps {
  mission: MissionDefinition;
  state: SimulationState;
  onTriggerChaos: (type: ChaosEventType) => void;
  onUpdateSandboxTraffic: (mix: TrafficMix) => void;
  onClose: () => void;
}

interface ChaosCardSpec {
  type: ChaosEventType;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  accentColor: string;
  tagBg: string;
  tagText: string;
  hoverBorder: string;
  badgeText: string;
  fullWidth?: boolean;
}

const CHAOS_CARDS: readonly ChaosCardSpec[] = [
  {
    type: 'node_crash',
    title: 'Kill Random Node',
    subtitle: 'Terminates a live node to expose SPOFs & test failover',
    icon: ServerCrash,
    accentColor: '#DC3C32',
    tagBg: '#DC3C32',
    tagText: '#ECE2D0',
    hoverBorder: 'hover:border-[#DC3C32] hover:bg-[#231B1C]',
    badgeText: 'FAULT',
  },
  {
    type: 'celebrity_spike',
    title: 'Celebrity 3x Spike',
    subtitle: 'Viral hot-key flood hammering edge caches & databases',
    icon: Flame,
    accentColor: '#F1AA1C',
    tagBg: '#F1AA1C',
    tagText: '#111216',
    hoverBorder: 'hover:border-[#F1AA1C] hover:bg-[#222019]',
    badgeText: 'HOT-KEY',
  },
  {
    type: 'ddos_wave',
    title: 'DDoS Attack Wave',
    subtitle: 'Abusive botnet surge testing WAF & rate limiters',
    icon: ShieldAlert,
    accentColor: '#DC3C32',
    tagBg: '#DC3C32',
    tagText: '#ECE2D0',
    hoverBorder: 'hover:border-[#DC3C32] hover:bg-[#231B1C]',
    badgeText: 'SEC',
  },
  {
    type: 'freight_surge',
    title: '4K Freight Truck Surge',
    subtitle: 'Heavy 4MB+ upload wave stressing chunkers & storage',
    icon: Truck,
    accentColor: '#E86A24',
    tagBg: '#E86A24',
    tagText: '#111216',
    hoverBorder: 'hover:border-[#F1AA1C] hover:bg-[#231D19]',
    badgeText: 'MEDIA',
  },
  {
    type: 'region_brownout',
    title: 'Region Brownout',
    subtitle: 'Degrades AZ latency & drains node health across the city grid',
    icon: CloudOff,
    accentColor: '#F1AA1C',
    tagBg: '#F1AA1C',
    tagText: '#111216',
    hoverBorder: 'hover:border-[#F1AA1C] hover:bg-[#222019]',
    badgeText: 'AZ-LOSS',
    fullWidth: true,
  },
];

interface TrafficChannelSpec {
  key: keyof TrafficMix;
  label: string;
  tag: string;
  colorHex: string;
  maxQps: number;
  step: number;
  icon: LucideIcon;
}

const TRAFFIC_CHANNELS: readonly TrafficChannelSpec[] = [
  {
    key: 'read',
    label: 'Reads',
    tag: 'GET',
    colorHex: '#1FBAC4',
    maxQps: 260,
    step: 5,
    icon: ArrowDownToLine,
  },
  {
    key: 'write',
    label: 'Writes',
    tag: 'POST',
    colorHex: '#E86A24',
    maxQps: 180,
    step: 5,
    icon: ArrowUpFromLine,
  },
  {
    key: 'static',
    label: 'Static',
    tag: 'CDN',
    colorHex: '#4FB26B',
    maxQps: 220,
    step: 5,
    icon: Image,
  },
  {
    key: 'freight_truck',
    label: '4K Freight Trucks',
    tag: '4MB+',
    colorHex: '#F1AA1C',
    maxQps: 60,
    step: 1,
    icon: Truck,
  },
  {
    key: 'realtime',
    label: 'Realtime WS',
    tag: 'WSS',
    colorHex: '#28B8A8',
    maxQps: 180,
    step: 5,
    icon: Radio,
  },
  {
    key: 'celebrity',
    label: 'Celebrity Hot-Keys',
    tag: 'HOT',
    colorHex: '#D95574',
    maxQps: 160,
    step: 5,
    icon: Sparkles,
  },
  {
    key: 'payment',
    label: 'Payments',
    tag: 'ACID',
    colorHex: '#ECE2D0',
    maxQps: 90,
    step: 2,
    icon: CreditCard,
  },
  {
    key: 'attack',
    label: 'Attacks',
    tag: 'DDoS',
    colorHex: '#DC3C32',
    maxQps: 160,
    step: 5,
    icon: ShieldAlert,
  },
];

interface SandboxPreset {
  id: string;
  label: string;
  mix: TrafficMix;
}

const SANDBOX_PRESETS: readonly SandboxPreset[] = [
  {
    id: 'balanced',
    label: 'Steady',
    mix: {
      read: 60,
      write: 25,
      static: 40,
      freight_truck: 4,
      realtime: 20,
      celebrity: 10,
      payment: 10,
      attack: 5,
    },
  },
  {
    id: 'youtube',
    label: '4K Media',
    mix: {
      read: 90,
      write: 20,
      static: 140,
      freight_truck: 32,
      realtime: 15,
      celebrity: 25,
      payment: 4,
      attack: 5,
    },
  },
  {
    id: 'viral',
    label: 'Viral Storm',
    mix: {
      read: 160,
      write: 55,
      static: 90,
      freight_truck: 6,
      realtime: 110,
      celebrity: 120,
      payment: 30,
      attack: 15,
    },
  },
  {
    id: 'siege',
    label: 'DDoS Siege',
    mix: {
      read: 70,
      write: 30,
      static: 50,
      freight_truck: 4,
      realtime: 20,
      celebrity: 20,
      payment: 24,
      attack: 135,
    },
  },
];

function ActiveChaosCard({ event }: { event: ActiveChaosEvent }) {
  const ratio =
    event.durationSeconds > 0
      ? Math.max(0, Math.min(1, event.remainingSeconds / event.durationSeconds))
      : 0;
  const pct = Math.round(ratio * 100);
  const barHex = pct <= 35 ? '#DC3C32' : '#F1AA1C';

  return (
    <div className="overflow-hidden rounded-[3px] border border-[#DC3C32] bg-[#1E1718] px-3 py-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 shrink-0 rounded-[1px] bg-[#DC3C32] animate-pulse" />
          <span className="truncate font-display text-xs font-bold uppercase tracking-wide text-[#ECE2D0]">
            {event.title}
          </span>
        </div>
        <span className="shrink-0 rounded-[2px] bg-[#DC3C32] px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#ECE2D0] tabular-nums">
          {Math.max(0, event.remainingSeconds).toFixed(1)}s
        </span>
      </div>

      <p className="mt-1 text-[11px] leading-snug text-[#9A9589]">
        {event.description}
      </p>

      <div className="relative mt-2 h-2 w-full overflow-hidden rounded-[2px] border border-[#303440] bg-[#101216]">
        <div
          className="h-full transition-[width] duration-150 ease-linear"
          style={{ width: `${pct}%`, backgroundColor: barHex }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to right, transparent 0%, transparent calc(10% - 2px), #1E1718 calc(10% - 2px), #1E1718 10%)',
          }}
        />
      </div>
    </div>
  );
}

export function ChaosDeck({
  mission,
  state,
  onTriggerChaos,
  onUpdateSandboxTraffic,
  onClose,
}: ChaosDeckProps) {
  const isSandbox = mission.act === 'sandbox';
  const activeMix: TrafficMix = isSandbox ? state.sandboxTraffic : mission.traffic;
  const activeChaosCount = state.activeChaos.length;
  const activeTypes = new Set<ChaosEventType>(state.activeChaos.map((ev) => ev.type));

  const totalConfiguredQps = TRAFFIC_CHANNELS.reduce(
    (sum, ch) => sum + Math.max(0, activeMix[ch.key]),
    0
  );

  const handleSliderChange = (key: keyof TrafficMix, nextValue: number) => {
    onUpdateSandboxTraffic({
      ...activeMix,
      [key]: Math.max(0, nextValue),
    });
  };

  return (
    <aside
      aria-label="GameDay Chaos and Traffic Deck"
      className="pointer-events-auto absolute bottom-24 right-3 z-30 flex w-[392px] max-w-[calc(100%-1.5rem)] max-h-[calc(100%-172px)] flex-col overflow-hidden rounded-[4px] border border-[#303440] bg-[#15171D] ring-1 ring-[#0B0C10]"
    >
      {/* Crisp industrial vermilion/gold top stripe */}
      <div
        className="h-[3px] w-full shrink-0"
        style={{
          backgroundImage:
            activeChaosCount > 0
              ? 'linear-gradient(90deg, #DC3C32 0%, #DC3C32 76%, #F1AA1C 76%, #F1AA1C 100%)'
              : 'linear-gradient(90deg, #DC3C32 0%, #DC3C32 50%, #F1AA1C 50%, #F1AA1C 100%)',
        }}
      />

      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#303440] bg-[#15171D] px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border ${
              activeChaosCount > 0
                ? 'border-[#DC3C32] bg-[#DC3C32] text-[#ECE2D0]'
                : 'border-[#303440] bg-[#1C1F27] text-[#F1AA1C]'
            }`}
          >
            <Flame className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate font-display text-sm font-bold uppercase tracking-wide text-[#ECE2D0]">
                GameDay Chaos Deck
              </h2>
              {activeChaosCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-[2px] bg-[#DC3C32] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider text-[#ECE2D0]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-[1px] bg-[#ECE2D0]" />
                  {activeChaosCount} Active
                </span>
              )}
            </div>
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#9A9589]">
              Fault Injection · Traffic Mix
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Chaos Deck"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] border border-[#303440] bg-[#1C1F27] text-[#9A9589] transition-colors hover:border-[#ECE2D0] hover:text-[#ECE2D0] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-3.5 py-3">
        {/* SECTION A: GAMEDAY CHAOS INJECTOR */}
        <section aria-labelledby="chaos-injector-heading" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-[#F1AA1C]" />
              <h3
                id="chaos-injector-heading"
                className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] text-[#ECE2D0]"
              >
                GameDay Chaos Injector
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#4FB26B] bg-[#1C1F27] px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#4FB26B]">
              <ShieldCheck className="h-3 w-3" />
              Survived: {state.chaosSurvivedCount}
            </span>
          </div>

          {/* Active Chaos Events with Live Countdowns */}
          {activeChaosCount > 0 && (
            <div className="space-y-1.5">
              {state.activeChaos.map((event) => (
                <ActiveChaosCard key={event.id} event={event} />
              ))}
            </div>
          )}

          {/* 5 One-Click Fault Injection Cards */}
          <div className="grid grid-cols-2 gap-2">
            {CHAOS_CARDS.map((card) => {
              const Icon = card.icon;
              const isActive = activeTypes.has(card.type);

              return (
                <button
                  key={card.type}
                  type="button"
                  onClick={() => onTriggerChaos(card.type)}
                  className={`group relative flex flex-col items-start rounded-[3px] border px-2.5 py-2 text-left transition-colors duration-150 active:translate-y-[1px] cursor-pointer ${
                    card.fullWidth ? 'col-span-2' : ''
                  } ${
                    isActive
                      ? 'border-[#DC3C32] bg-[#1E1718]'
                      : `border-[#303440] bg-[#1C1F27] ${card.hoverBorder}`
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1.5">
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border border-[#303440] bg-[#101216]"
                      style={{ color: card.accentColor }}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>

                    <span
                      className={`shrink-0 rounded-[2px] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider ${
                        isActive ? 'bg-[#DC3C32] text-[#ECE2D0] animate-pulse' : ''
                      }`}
                      style={
                        isActive
                          ? undefined
                          : {
                              backgroundColor: card.tagBg,
                              color: card.tagText,
                            }
                      }
                    >
                      {isActive ? 'LIVE' : card.badgeText}
                    </span>
                  </div>

                  <span className="mt-2 font-display text-[11.5px] font-bold uppercase leading-tight tracking-wide text-[#ECE2D0]">
                    {card.title}
                  </span>

                  <p className="mt-1 text-[10.5px] leading-snug text-[#9A9589] group-hover:text-[#ECE2D0]">
                    {card.subtitle}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <div className="border-t border-[#303440]" />

        {/* SECTION B: TRAFFIC MIX & SANDBOX SLIDERS */}
        <section aria-labelledby="traffic-mix-heading" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {isSandbox ? (
                <Sliders className="h-3.5 w-3.5 text-[#1FBAC4]" />
              ) : (
                <Activity className="h-3.5 w-3.5 text-[#1FBAC4]" />
              )}
              <h3
                id="traffic-mix-heading"
                className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] text-[#ECE2D0]"
              >
                {isSandbox ? 'Sandbox Traffic Storm' : 'Live Traffic Mix'}
              </h3>
            </div>

            <div className="flex items-center gap-1.5">
              <span
                className={`rounded-[2px] border px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider ${
                  isSandbox
                    ? 'border-[#1FBAC4] bg-[#1FBAC4] text-[#111216]'
                    : 'border-[#303440] bg-[#1C1F27] text-[#9A9589]'
                }`}
              >
                {isSandbox ? 'Interactive' : 'Mission'}
              </span>
              <span className="font-mono-tech text-[11px] font-bold text-[#ECE2D0] tabular-nums">
                {Math.round(totalConfiguredQps)} QPS
              </span>
            </div>
          </div>

          {/* Stacked proportional distribution bar */}
          <div className="space-y-1">
            <div className="flex h-2.5 w-full overflow-hidden rounded-[2px] border border-[#303440] bg-[#101216]">
              {totalConfiguredQps > 0 ? (
                TRAFFIC_CHANNELS.map((ch) => {
                  const val = Math.max(0, activeMix[ch.key]);
                  if (val <= 0) return null;
                  const share = (val / totalConfiguredQps) * 100;
                  return (
                    <div
                      key={ch.key}
                      title={`${ch.label}: ${val} QPS (${Math.round(share)}%)`}
                      className="h-full transition-[width] duration-200"
                      style={{
                        width: `${share}%`,
                        backgroundColor: ch.colorHex,
                      }}
                    />
                  );
                })
              ) : (
                <div className="h-full w-full bg-[#1C1F27]" />
              )}
            </div>

            {Math.abs(state.telemetry.incomingQps - totalConfiguredQps) >= 3 && (
              <div className="flex items-center justify-between font-mono-tech text-[10px] font-semibold text-[#F1AA1C]">
                <span>Live chaos-adjusted ingress</span>
                <span className="tabular-nums">
                  {Math.round(state.telemetry.incomingQps)} QPS
                </span>
              </div>
            )}
          </div>

          {/* Sandbox quick storm presets */}
          {isSandbox && (
            <div className="flex flex-wrap items-center gap-1.5">
              {SANDBOX_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onUpdateSandboxTraffic({ ...preset.mix })}
                  className="rounded-[3px] border border-[#303440] bg-[#1C1F27] px-2 py-1 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#ECE2D0] transition-colors hover:border-[#F1AA1C] hover:bg-[#F1AA1C] hover:text-[#111216] cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}

          {/* Traffic Channels */}
          <div className="space-y-1.5">
            {TRAFFIC_CHANNELS.map((ch) => {
              const Icon = ch.icon;
              const value = Math.max(0, activeMix[ch.key]);
              const sharePct =
                totalConfiguredQps > 0
                  ? Math.round((value / totalConfiguredQps) * 100)
                  : 0;
              const sliderPct = Math.min(100, (value / ch.maxQps) * 100);

              if (isSandbox) {
                return (
                  <div
                    key={ch.key}
                    className="rounded-[3px] border border-[#303440] bg-[#1C1F27] px-2.5 py-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="h-2 w-2 shrink-0 rounded-[1px]"
                          style={{ backgroundColor: ch.colorHex }}
                        />
                        <Icon
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: ch.colorHex }}
                        />
                        <span className="truncate text-xs font-semibold text-[#ECE2D0]">
                          {ch.label}
                        </span>
                        <span className="rounded-[2px] border border-[#303440] bg-[#101216] px-1 py-0.5 font-mono-tech text-[9px] font-bold text-[#9A9589]">
                          {ch.tag}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 font-mono-tech text-[11px] tabular-nums">
                        <span className="font-bold text-[#ECE2D0]">
                          {value}
                        </span>
                        <span className="text-[10px] text-[#9A9589]">QPS</span>
                      </div>
                    </div>

                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="range"
                        aria-label={`${ch.label} QPS`}
                        min={0}
                        max={ch.maxQps}
                        step={ch.step}
                        value={value}
                        onChange={(e) =>
                          handleSliderChange(ch.key, Number(e.target.value))
                        }
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-[2px] bg-[#101216] focus:outline-none focus:ring-1 focus:ring-[#ECE2D0]"
                        style={{
                          accentColor: ch.colorHex,
                          background: `linear-gradient(to right, ${ch.colorHex} ${sliderPct}%, #101216 ${sliderPct}%)`,
                        }}
                      />
                      <span className="w-8 text-right font-mono-tech text-[10px] text-[#9A9589] tabular-nums">
                        {sharePct}%
                      </span>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={ch.key}
                  className={`flex items-center gap-2 rounded-[3px] border px-2.5 py-1.5 transition-colors ${
                    value > 0
                      ? 'border-[#303440] bg-[#1C1F27]'
                      : 'border-[#262A35] bg-[#101216] opacity-60'
                  }`}
                >
                  <Icon
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: value > 0 ? ch.colorHex : '#6E6B64' }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11.5px] font-semibold text-[#ECE2D0]">
                        {ch.label}
                      </span>
                      <span className="shrink-0 font-mono-tech text-[10.5px] font-bold text-[#ECE2D0] tabular-nums">
                        {value}{' '}
                        <span className="font-normal text-[#9A9589]">
                          QPS · {sharePct}%
                        </span>
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-[2px] bg-[#101216]">
                      <div
                        className="h-full transition-[width] duration-300"
                        style={{
                          width: `${sharePct}%`,
                          backgroundColor: ch.colorHex,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {!isSandbox && (
            <p className="rounded-[3px] border border-[#303440] bg-[#101216] px-2.5 py-1.5 text-[10.5px] leading-snug text-[#9A9589]">
              Mission traffic profile is fixed for objective scoring. Switch to{' '}
              <span className="font-bold text-[#F1AA1C]">Sandbox</span> to unlock
              custom storm sliders.
            </p>
          )}
        </section>
      </div>
    </aside>
  );
}

export default ChaosDeck;
