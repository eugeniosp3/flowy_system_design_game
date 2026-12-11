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
    accentColor: '#fb7185',
    hoverBorder: 'hover:border-rose-400/60 hover:bg-rose-500/10',
    badgeText: 'FAULT',
  },
  {
    type: 'celebrity_spike',
    title: 'Celebrity 3x Spike',
    subtitle: 'Viral hot-key flood hammering edge caches & databases',
    icon: Flame,
    accentColor: '#fbbf24',
    hoverBorder: 'hover:border-amber-400/60 hover:bg-amber-500/10',
    badgeText: 'HOT-KEY',
  },
  {
    type: 'ddos_wave',
    title: 'DDoS Attack Wave',
    subtitle: 'Abusive botnet surge testing WAF & rate limiters',
    icon: ShieldAlert,
    accentColor: '#f43f5e',
    hoverBorder: 'hover:border-rose-500/60 hover:bg-rose-500/10',
    badgeText: 'SEC',
  },
  {
    type: 'freight_surge',
    title: '4K Freight Truck Surge',
    subtitle: 'Heavy 4MB+ upload wave stressing chunkers & storage',
    icon: Truck,
    accentColor: '#fb923c',
    hoverBorder: 'hover:border-orange-400/60 hover:bg-orange-500/10',
    badgeText: 'MEDIA',
  },
  {
    type: 'region_brownout',
    title: 'Region Brownout',
    subtitle: 'Degrades AZ latency & drains node health across the city grid',
    icon: CloudOff,
    accentColor: '#facc15',
    hoverBorder: 'hover:border-yellow-400/60 hover:bg-yellow-500/10',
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
    colorHex: '#22d3ee',
    maxQps: 260,
    step: 5,
    icon: ArrowDownToLine,
  },
  {
    key: 'write',
    label: 'Writes',
    tag: 'POST',
    colorHex: '#a78bfa',
    maxQps: 180,
    step: 5,
    icon: ArrowUpFromLine,
  },
  {
    key: 'static',
    label: 'Static',
    tag: 'CDN',
    colorHex: '#34d399',
    maxQps: 220,
    step: 5,
    icon: Image,
  },
  {
    key: 'freight_truck',
    label: '4K Freight Trucks',
    tag: '4MB+',
    colorHex: '#fbbf24',
    maxQps: 60,
    step: 1,
    icon: Truck,
  },
  {
    key: 'realtime',
    label: 'Realtime WS',
    tag: 'WSS',
    colorHex: '#2dd4bf',
    maxQps: 180,
    step: 5,
    icon: Radio,
  },
  {
    key: 'celebrity',
    label: 'Celebrity Hot-Keys',
    tag: 'HOT',
    colorHex: '#e879f9',
    maxQps: 160,
    step: 5,
    icon: Sparkles,
  },
  {
    key: 'payment',
    label: 'Payments',
    tag: 'ACID',
    colorHex: '#fef08a',
    maxQps: 90,
    step: 2,
    icon: CreditCard,
  },
  {
    key: 'attack',
    label: 'Attacks',
    tag: 'DDoS',
    colorHex: '#f43f5e',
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

  return (
    <div className="relative overflow-hidden rounded-xl border border-rose-500/45 bg-gradient-to-r from-rose-950/65 via-amber-950/35 to-[#0d1428]/90 px-3 py-2 shadow-[0_0_20px_rgba(244,63,94,0.18)]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
          </span>
          <span className="truncate font-display text-xs font-semibold text-rose-100">
            {event.title}
          </span>
        </div>
        <span className="shrink-0 rounded-md border border-rose-500/35 bg-rose-500/15 px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold text-rose-200 tabular-nums">
          {Math.max(0, event.remainingSeconds).toFixed(1)}s
        </span>
      </div>

      <p className="mt-1 text-[11px] leading-snug text-slate-300/90">
        {event.description}
      </p>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
        <div
          className="h-full rounded-full bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300 transition-[width] duration-150 ease-linear shadow-[0_0_10px_rgba(251,113,133,0.65)]"
          style={{ width: `${pct}%` }}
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
      className="pointer-events-auto absolute bottom-24 right-3 z-30 flex w-[392px] max-w-[calc(100%-1.5rem)] max-h-[calc(100%-172px)] flex-col overflow-hidden rounded-2xl border border-slate-700/65 bg-[#070d1d]/92 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.88),0_0_0_1px_rgba(56,189,248,0.08)] backdrop-blur-xl"
    >
      {/* Top hairline glow */}
      <div
        className={`h-[2px] w-full shrink-0 ${
          activeChaosCount > 0
            ? 'bg-gradient-to-r from-rose-500 via-amber-400 to-rose-500'
            : 'bg-gradient-to-r from-amber-500/70 via-cyan-400/70 to-indigo-500/70'
        }`}
      />

      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800/80 px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
              activeChaosCount > 0
                ? 'border-rose-400/50 bg-rose-500/20 text-rose-300 shadow-[0_0_16px_rgba(244,63,94,0.35)]'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-300'
            }`}
          >
            <Flame className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate font-display text-sm font-semibold tracking-tight text-slate-100">
                GameDay Chaos Deck
              </h2>
              {activeChaosCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/50 bg-rose-500/20 px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider text-rose-200">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
                  {activeChaosCount} Active
                </span>
              )}
            </div>
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-slate-400">
              Fault Injection · Traffic Mix
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Chaos Deck"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-900/70 text-slate-400 transition hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100"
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
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
              <h3
                id="chaos-injector-heading"
                className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-300"
              >
                GameDay Chaos Injector
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-mono-tech text-[10px] text-emerald-300">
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
                  className={`group relative flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition-all duration-150 active:scale-[0.98] ${
                    card.fullWidth ? 'col-span-2' : ''
                  } ${
                    isActive
                      ? 'border-rose-400/70 bg-rose-500/15 shadow-[0_0_16px_rgba(244,63,94,0.22)]'
                      : `border-slate-800/90 bg-slate-900/65 ${card.hoverBorder}`
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-slate-950/80"
                        style={{ color: card.accentColor }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate font-display text-xs font-semibold text-slate-100">
                        {card.title}
                      </span>
                    </div>

                    <span
                      className={`shrink-0 rounded px-1 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider ${
                        isActive
                          ? 'bg-rose-500/30 text-rose-200 animate-pulse'
                          : 'bg-slate-800/90 text-slate-400 group-hover:bg-slate-800 group-hover:text-slate-200'
                      }`}
                    >
                      {isActive ? 'LIVE' : card.badgeText}
                    </span>
                  </div>

                  <p className="mt-1.5 text-[10.5px] leading-snug text-slate-400 group-hover:text-slate-300">
                    {card.subtitle}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <div className="border-t border-slate-800/80" />

        {/* SECTION B: TRAFFIC MIX & SANDBOX SLIDERS */}
        <section aria-labelledby="traffic-mix-heading" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {isSandbox ? (
                <Sliders className="h-3.5 w-3.5 text-cyan-400" />
              ) : (
                <Activity className="h-3.5 w-3.5 text-cyan-400" />
              )}
              <h3
                id="traffic-mix-heading"
                className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-300"
              >
                {isSandbox ? 'Sandbox Traffic Storm' : 'Live Traffic Mix'}
              </h3>
            </div>

            <div className="flex items-center gap-1.5">
              <span
                className={`rounded-md border px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider ${
                  isSandbox
                    ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700/80 bg-slate-800/70 text-slate-400'
                }`}
              >
                {isSandbox ? 'Interactive' : 'Mission'}
              </span>
              <span className="font-mono-tech text-[11px] font-semibold text-cyan-300 tabular-nums">
                {Math.round(totalConfiguredQps)} QPS
              </span>
            </div>
          </div>

          {/* Stacked proportional distribution bar */}
          <div className="space-y-1">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-900/95 ring-1 ring-slate-800">
              {totalConfiguredQps > 0 ? (
                TRAFFIC_CHANNELS.map((ch) => {
                  const val = Math.max(0, activeMix[ch.key]);
                  if (val <= 0) return null;
                  const share = (val / totalConfiguredQps) * 100;
                  return (
                    <div
                      key={ch.key}
                      title={`${ch.label}: ${val} QPS (${Math.round(share)}%)`}
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${share}%`,
                        backgroundColor: ch.colorHex,
                      }}
                    />
                  );
                })
              ) : (
                <div className="h-full w-full bg-slate-800/70" />
              )}
            </div>

            {Math.abs(state.telemetry.incomingQps - totalConfiguredQps) >= 3 && (
              <div className="flex items-center justify-between font-mono-tech text-[10px] text-amber-300/90">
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
                  className="rounded-lg border border-slate-700/75 bg-slate-900/75 px-2 py-1 font-mono-tech text-[10px] font-medium text-slate-300 transition hover:border-cyan-400/60 hover:bg-cyan-500/15 hover:text-cyan-200"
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
                    className="rounded-xl border border-slate-800/80 bg-slate-900/50 px-2.5 py-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor: ch.colorHex,
                            boxShadow: value > 0 ? `0 0 8px ${ch.colorHex}` : 'none',
                          }}
                        />
                        <Icon
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: ch.colorHex }}
                        />
                        <span className="truncate text-xs font-medium text-slate-200">
                          {ch.label}
                        </span>
                        <span className="rounded bg-slate-800/90 px-1 py-0.5 font-mono-tech text-[9px] text-slate-400">
                          {ch.tag}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 font-mono-tech text-[11px] tabular-nums">
                        <span className="font-semibold text-slate-100">
                          {value}
                        </span>
                        <span className="text-[10px] text-slate-500">QPS</span>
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
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-800 focus:outline-none focus:ring-1 focus:ring-cyan-400/60"
                        style={{
                          accentColor: ch.colorHex,
                          background: `linear-gradient(to right, ${ch.colorHex} ${sliderPct}%, rgba(30, 41, 59, 0.9) ${sliderPct}%)`,
                        }}
                      />
                      <span className="w-8 text-right font-mono-tech text-[10px] text-slate-400 tabular-nums">
                        {sharePct}%
                      </span>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={ch.key}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 transition ${
                    value > 0
                      ? 'border-slate-800/85 bg-slate-900/55'
                      : 'border-slate-900/70 bg-slate-950/35 opacity-55'
                  }`}
                >
                  <Icon
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: value > 0 ? ch.colorHex : '#64748b' }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11.5px] font-medium text-slate-200">
                        {ch.label}
                      </span>
                      <span className="shrink-0 font-mono-tech text-[10.5px] text-slate-200 tabular-nums">
                        {value}{' '}
                        <span className="text-slate-500">
                          QPS · {sharePct}%
                        </span>
                      </span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800/90">
                      <div
                        className="h-full rounded-full transition-all duration-300"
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
            <p className="rounded-lg border border-slate-800/70 bg-slate-900/40 px-2.5 py-1.5 text-[10.5px] leading-snug text-slate-400">
              Mission traffic profile is fixed for objective scoring. Switch to{' '}
              <span className="font-medium text-cyan-300">Sandbox</span> to unlock
              custom storm sliders.
            </p>
          )}
        </section>
      </div>
    </aside>
  );
}

export default ChaosDeck;
