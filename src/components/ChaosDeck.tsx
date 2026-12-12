import { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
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
import { ScaleLab } from './ScaleLab';
import {
  formatInt,
  getChannelSliderStep,
  getExpandedSliderMax,
} from '../utils/scaleEstimate';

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
  accentClass: string;
  badgeText: string;
  fullWidth?: boolean;
}

const CHAOS_CARDS: readonly ChaosCardSpec[] = [
  {
    type: 'node_crash',
    title: 'Crash a Random Server',
    subtitle: 'Takes one component offline to test if your backups keep traffic running',
    icon: ServerCrash,
    accentClass: 'text-danger',
    badgeText: 'CRASH',
  },
  {
    type: 'celebrity_spike',
    title: 'Viral Traffic Spike (3x)',
    subtitle: 'A sudden viral post floods your caches and databases with 3x traffic',
    icon: Flame,
    accentClass: 'text-warn',
    badgeText: 'SPIKE',
  },
  {
    type: 'ddos_wave',
    title: 'Bot Attack Wave',
    subtitle: 'A flood of fake bot traffic tests your Firewall and traffic limits',
    icon: ShieldAlert,
    accentClass: 'text-danger',
    badgeText: 'ATTACK',
  },
  {
    type: 'freight_surge',
    title: 'Heavy Video Upload Surge',
    subtitle: 'Huge video uploads hit at once, testing your file splitters and storage',
    icon: Truck,
    accentClass: 'text-orange',
    badgeText: 'UPLOADS',
  },
  {
    type: 'region_brownout',
    title: 'Region Slowdown',
    subtitle: 'Slows down your data center and reduces capacity across your system',
    icon: CloudOff,
    accentClass: 'text-warn',
    badgeText: 'OUTAGE',
    fullWidth: true,
  },
];

interface TrafficChannelSpec {
  key: keyof TrafficMix;
  label: string;
  tag: string;
  textClass: string;
  bgClass: string;
  maxQps: number;
  step: number;
  icon: LucideIcon;
}

const TRAFFIC_CHANNELS: readonly TrafficChannelSpec[] = [
  {
    key: 'read',
    label: 'Page & Data Reads',
    tag: 'READ',
    textClass: 'text-cyan',
    bgClass: 'bg-cyan',
    maxQps: 260,
    step: 5,
    icon: ArrowDownToLine,
  },
  {
    key: 'write',
    label: 'Saves & Updates',
    tag: 'SAVE',
    textClass: 'text-orange',
    bgClass: 'bg-orange',
    maxQps: 180,
    step: 5,
    icon: ArrowUpFromLine,
  },
  {
    key: 'static',
    label: 'Images & Videos',
    tag: 'MEDIA',
    textClass: 'text-ok',
    bgClass: 'bg-ok',
    maxQps: 300,
    step: 5,
    icon: Image,
  },
  {
    key: 'freight_truck',
    label: 'Large Video Uploads',
    tag: 'BIG FILE',
    textClass: 'text-warn',
    bgClass: 'bg-warn',
    maxQps: 60,
    step: 1,
    icon: Truck,
  },
  {
    key: 'realtime',
    label: 'Live Chat',
    tag: 'CHAT',
    textClass: 'text-[#38F2D6]',
    bgClass: 'bg-[#38F2D6]',
    maxQps: 180,
    step: 5,
    icon: Radio,
  },
  {
    key: 'celebrity',
    label: 'Viral Spikes',
    tag: 'VIRAL',
    textClass: 'text-[#FF3B9A]',
    bgClass: 'bg-[#FF3B9A]',
    maxQps: 160,
    step: 5,
    icon: Sparkles,
  },
  {
    key: 'payment',
    label: 'Checkout Payments',
    tag: 'SAFE',
    textClass: 'text-ink',
    bgClass: 'bg-[var(--t-ink)]',
    maxQps: 90,
    step: 2,
    icon: CreditCard,
  },
  {
    key: 'attack',
    label: 'Bot Attacks',
    tag: 'BOTS',
    textClass: 'text-danger',
    bgClass: 'bg-danger',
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
    label: 'Heavy Video',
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
    label: 'Bot Attack',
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

function mixesMatch(a: TrafficMix, b: TrafficMix): boolean {
  return (
    a.read === b.read &&
    a.write === b.write &&
    a.static === b.static &&
    a.freight_truck === b.freight_truck &&
    a.realtime === b.realtime &&
    a.celebrity === b.celebrity &&
    a.payment === b.payment &&
    a.attack === b.attack
  );
}

function buildFittedSliderCeilings(
  mix: TrafficMix
): Record<keyof TrafficMix, number> {
  const ceilings = {} as Record<keyof TrafficMix, number>;
  for (const ch of TRAFFIC_CHANNELS) {
    ceilings[ch.key] = getExpandedSliderMax(ch.maxQps, mix[ch.key]);
  }
  return ceilings;
}

function ActiveChaosCard({ event }: { event: ActiveChaosEvent }) {
  const ratio =
    event.durationSeconds > 0
      ? Math.max(0, Math.min(1, event.remainingSeconds / event.durationSeconds))
      : 0;
  const pct = Math.round(ratio * 100);
  const isCritical = pct <= 35;

  return (
    <div
      className={`rounded-[2px] border p-3 ${
        isCritical
          ? 'border-danger bg-danger-surface'
          : 'border-warn bg-warn-surface'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full animate-pulse ${
              isCritical ? 'bg-danger' : 'bg-warn'
            }`}
          />
          <span className="truncate font-display text-[12.5px] font-bold tracking-tight text-ink">
            {event.title}
          </span>
        </div>

        <span
          className={`shrink-0 rounded-[2px] px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-panel tabular-nums ${
            isCritical ? 'bg-danger' : 'bg-warn'
          }`}
        >
          {Math.max(0, event.remainingSeconds).toFixed(1)}s
        </span>
      </div>

      <p className="mt-1.5 text-[11px] leading-snug text-ink-secondary">
        {event.description}
      </p>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-[2px] bg-bar">
        <div
          className={`h-full transition-[width] duration-150 ease-linear ${
            isCritical ? 'bg-danger' : 'bg-warn'
          }`}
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
  const activeTypes = new Set<ChaosEventType>(
    state.activeChaos.map((ev) => ev.type)
  );

  const [sliderCeilings, setSliderCeilings] = useState<
    Record<keyof TrafficMix, number>
  >(() => buildFittedSliderCeilings(activeMix));

  // Keep high-water slider ceilings above externally updated traffic rates
  // without shrinking the track under the user's pointer while dragging down.
  useEffect(() => {
    setSliderCeilings((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const ch of TRAFFIC_CHANNELS) {
        const val = Math.max(0, activeMix[ch.key]);
        if (val > next[ch.key]) {
          next[ch.key] = getExpandedSliderMax(ch.maxQps, val);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeMix]);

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

  const handleApplyMixAndFitSliders = (nextMix: TrafficMix) => {
    setSliderCeilings(buildFittedSliderCeilings(nextMix));
    onUpdateSandboxTraffic({ ...nextMix });
  };

  return (
    <aside
      aria-label={
        isSandbox
          ? 'Scale Lab, Stress Tests, and Traffic Mix'
          : 'Stress Tests and Traffic Mix'
      }
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-40 flex w-full max-h-[72dvh] flex-col overflow-hidden rounded-t-[4px] border-t border-line-strong bg-panel shadow-[var(--t-shadow-panel)] sm:inset-x-3 sm:bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:w-auto sm:max-h-[min(60dvh,450px)] sm:rounded-[2px] sm:border md:absolute md:inset-x-auto md:bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:right-3 md:z-30 md:w-[356px] xl:w-[376px] 2xl:w-[404px] md:max-h-[calc(100%-8.5rem-env(safe-area-inset-bottom,0px))]"
    >
      {/* Top 2px Marathon accent bar */}
      <div
        className={`h-[2px] w-full shrink-0 ${
          activeChaosCount > 0 || !isSandbox ? 'bg-danger' : 'marathon-signal-bar'
        }`}
      />

      {/* Header */}
      <header className="shrink-0 border-b border-line bg-panel px-3 sm:px-4 py-2.5 sm:py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Flame className="h-4 w-4 shrink-0 text-danger" />
            <h2 className="truncate font-display text-[15px] font-bold leading-tight tracking-[-0.01em] text-ink">
              {isSandbox ? 'Scale Lab & Stress Tests' : 'Stress Tests'}
            </h2>
            {activeChaosCount > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] bg-danger px-1.5 py-0.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-wider text-panel">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-panel" />
                {activeChaosCount} Live
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Stress Tests"
            className="flex h-9 w-9 lg:h-7 lg:w-7 shrink-0 items-center justify-center rounded-[2px] border border-line bg-card text-ink-secondary transition-colors hover:border-ink hover:bg-hover hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
          </button>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono-tech text-[10px] leading-none">
          <span className="uppercase tracking-[0.14em] text-ink-muted">
            {isSandbox
              ? '1M-User Lab · Failure Tests · Traffic Mix'
              : 'Failure Tests · Traffic Mix'}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-ok tabular-nums">
            <ShieldCheck className="h-3 w-3" />
            Passed: {state.chaosSurvivedCount}
          </span>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] md:pb-4 overscroll-contain">
        {/* SANDBOX FEATURED: 1M-USER SCALE LAB */}
        {isSandbox && (
          <>
            <ScaleLab
              state={state}
              onApplyTraffic={handleApplyMixAndFitSliders}
              onTriggerChaos={onTriggerChaos}
            />
            <div className="border-t border-line" />
          </>
        )}
        {/* SECTION A: FAULT INJECTION */}
        <section aria-labelledby="chaos-injector-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3
              id="chaos-injector-heading"
              className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
            >
              Trigger a Stress Test
            </h3>
            <span className="font-mono-tech text-[10px] text-ink-muted">
              1-Click Tests
            </span>
          </div>

          {/* Active Chaos Countdown Cards */}
          {activeChaosCount > 0 && (
            <div className="space-y-2">
              {state.activeChaos.map((event) => (
                <ActiveChaosCard key={event.id} event={event} />
              ))}
            </div>
          )}

          {/* Calm Marathon Fault Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 gap-2">
            {CHAOS_CARDS.map((card) => {
              const Icon = card.icon;
              const isActive = activeTypes.has(card.type);

              return (
                <button
                  key={card.type}
                  type="button"
                  onClick={() => onTriggerChaos(card.type)}
                  className={`group flex flex-col items-start rounded-[2px] border p-2.5 sm:p-3 text-left transition-colors cursor-pointer ${
                    card.fullWidth ? 'col-span-2' : ''
                  } ${
                    isActive
                      ? 'border-danger bg-danger-surface'
                      : 'border-line bg-card hover:border-danger hover:bg-hover'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1.5">
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${card.accentClass}`}
                    />

                    <span
                      className={`shrink-0 rounded-[2px] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider ${
                        isActive
                          ? 'bg-danger text-panel'
                          : 'border border-line bg-panel text-ink-secondary group-hover:border-danger group-hover:text-ink'
                      }`}
                    >
                      {isActive ? 'LIVE' : card.badgeText}
                    </span>
                  </div>

                  <span className="mt-2 font-display text-[12.5px] font-bold leading-snug text-ink">
                    {card.title}
                  </span>

                  <p className="mt-1 text-[10.5px] leading-snug text-ink-secondary group-hover:text-ink-body">
                    {card.subtitle}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <div className="border-t border-line" />

        {/* SECTION B: TRAFFIC MIX & SANDBOX SLIDERS */}
        <section aria-labelledby="traffic-mix-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3
              id="traffic-mix-heading"
              className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
            >
              {isSandbox ? 'Custom Traffic Mix' : 'Lesson Traffic Mix'}
            </h3>

            <div className="flex items-center gap-2">
              <span
                className={`rounded-[2px] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider ${
                  isSandbox
                    ? 'bg-volt text-volt-on'
                    : 'border border-line bg-card text-ink-secondary'
                }`}
              >
                {isSandbox ? 'Custom' : 'Fixed'}
              </span>
              <span className="font-mono-tech text-[11px] font-bold text-ink tabular-nums">
                {formatInt(totalConfiguredQps)} req/s
              </span>
            </div>
          </div>

          {/* Stacked proportional distribution bar */}
          <div className="space-y-1.5">
            <div className="flex h-2 w-full overflow-hidden rounded-[2px] border border-line bg-bar">
              {totalConfiguredQps > 0 ? (
                TRAFFIC_CHANNELS.map((ch) => {
                  const val = Math.max(0, activeMix[ch.key]);
                  if (val <= 0) return null;
                  const share = (val / totalConfiguredQps) * 100;
                  return (
                    <div
                      key={ch.key}
                      title={`${ch.label}: ${val} req/s (${Math.round(share)}%)`}
                      className={`h-full transition-[width] duration-200 ${ch.bgClass}`}
                      style={{ width: `${share}%` }}
                    />
                  );
                })
              ) : (
                <div className="h-full w-full bg-card" />
              )}
            </div>

            {Math.abs(state.telemetry.incomingQps - totalConfiguredQps) >= 3 && (
              <div className="flex items-center justify-between font-mono-tech text-[10px] font-semibold text-warn">
                <span>Live traffic with active stress tests</span>
                <span className="tabular-nums">
                  {formatInt(state.telemetry.incomingQps)} req/s
                </span>
              </div>
            )}
          </div>

          {/* Sandbox quick storm presets */}
          {isSandbox && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {SANDBOX_PRESETS.map((preset) => {
                const isPresetActive = mixesMatch(activeMix, preset.mix);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyMixAndFitSliders(preset.mix)}
                    className={`min-h-[38px] lg:min-h-[32px] rounded-[2px] border px-2 py-1.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      isPresetActive
                        ? 'border-volt bg-volt text-volt-on'
                        : 'border-line bg-card text-ink-body hover:border-volt-ink hover:bg-hover hover:text-ink'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Traffic Channels */}
          {isSandbox ? (
            <div className="space-y-2 sm:grid sm:grid-cols-2 sm:gap-2.5 sm:space-y-0 md:block md:space-y-2">
              {TRAFFIC_CHANNELS.map((ch) => {
                const Icon = ch.icon;
                const value = Math.max(0, activeMix[ch.key]);
                const effectiveMax = Math.max(
                  ch.maxQps,
                  sliderCeilings[ch.key] ?? ch.maxQps,
                  getExpandedSliderMax(ch.maxQps, value)
                );
                const effectiveStep = getChannelSliderStep(
                  ch.maxQps,
                  ch.step,
                  effectiveMax,
                  value
                );
                const isExpandedScale = effectiveMax > ch.maxQps;
                const sharePct =
                  totalConfiguredQps > 0
                    ? Math.round((value / totalConfiguredQps) * 100)
                    : 0;
                const sliderPct =
                  effectiveMax > 0
                    ? Math.min(100, (value / effectiveMax) * 100)
                    : 0;

                return (
                  <div
                    key={ch.key}
                    className="min-w-0 rounded-[2px] border border-line bg-card px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${ch.textClass}`}
                        />
                        <span className="truncate text-[12px] font-medium text-ink">
                          {ch.label}
                        </span>
                        <span className="shrink-0 whitespace-nowrap font-mono-tech text-[9px] font-semibold uppercase tracking-wider text-ink-muted">
                          {ch.tag}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-baseline gap-1 font-mono-tech text-[11px] tabular-nums">
                        <span className="font-bold text-ink">
                          {formatInt(value)}
                        </span>
                        <span className="text-[9.5px] text-ink-muted">
                          {isExpandedScale
                            ? `/ ${formatInt(effectiveMax)}`
                            : 'req/s'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-1 flex items-center gap-2.5">
                      <div className="flex min-w-0 flex-1 items-center py-2 touch-pan-x">
                        <input
                          type="range"
                          aria-label={`${ch.label} requests per second`}
                          aria-valuetext={`${formatInt(value)} requests per second`}
                          min={0}
                          max={effectiveMax}
                          step={effectiveStep}
                          value={value}
                          onChange={(e) =>
                            handleSliderChange(ch.key, Number(e.target.value))
                          }
                          className={`marathon-range h-1.5 w-full cursor-pointer appearance-none rounded-[2px] focus:outline-none focus:ring-1 focus:ring-volt-ink ${ch.textClass}`}
                          style={{
                            accentColor: 'currentColor',
                            backgroundImage: `linear-gradient(to right, currentColor ${sliderPct}%, transparent ${sliderPct}%)`,
                          }}
                        />
                      </div>
                      <span className="w-8 shrink-0 text-right font-mono-tech text-[10px] text-ink-secondary tabular-nums">
                        {sharePct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-line rounded-[2px] border border-line bg-card">
              {TRAFFIC_CHANNELS.map((ch) => {
                const Icon = ch.icon;
                const value = Math.max(0, activeMix[ch.key]);
                const sharePct =
                  totalConfiguredQps > 0
                    ? Math.round((value / totalConfiguredQps) * 100)
                    : 0;

                return (
                  <div
                    key={ch.key}
                    className={`flex items-center gap-2.5 px-3 py-2 ${
                      value > 0 ? '' : 'opacity-45'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        value > 0 ? ch.textClass : 'text-ink-muted'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11.5px] font-medium text-ink">
                          {ch.label}
                        </span>
                        <span className="shrink-0 font-mono-tech text-[10.5px] font-bold text-ink tabular-nums">
                          {value}{' '}
                          <span className="font-normal text-ink-secondary">
                            req/s · {sharePct}%
                          </span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-[2px] bg-bar">
                        <div
                          className={`h-full transition-[width] duration-300 ${ch.bgClass}`}
                          style={{ width: `${sharePct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!isSandbox && (
            <p className="rounded-[2px] border border-line border-l-2 border-l-warn bg-card px-3 py-2 text-[11px] leading-snug text-ink-secondary">
              Traffic levels are locked in lessons so scoring stays fair. Switch
              to <span className="font-semibold text-volt-ink">Sandbox</span>{' '}
              to unlock the 1M-User Scale Lab and custom traffic sliders.
            </p>
          )}
        </section>
      </div>
    </aside>
  );
}

export default ChaosDeck;
