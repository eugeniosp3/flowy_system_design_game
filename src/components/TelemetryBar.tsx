import { BookOpen, CircleHelp, FileCode2, Lightbulb, LightbulbOff, Pause, Play, SlidersHorizontal, Undo2 } from 'lucide-react';
import { CLOUD_PROVIDER_LIST } from '../data/cloudProviders';
import { trafficColors, type Flow } from '../canvas/traffic';
import type { CloudProviderId, MissionDefinition, SimulationState, ThemeMode } from '../types/game';

const trafficLabels: Record<Flow, string> = {
  clear: 'Free flowing',
  busy: 'Busy · 65% or more',
  slow: 'Congested · 90% or more, or degraded',
  jam: 'At capacity',
  idle: 'No traffic',
  broken: 'Connection down',
};

export interface TelemetryBarProps {
  mission: MissionDefinition;
  state: SimulationState;
  soundEnabled: boolean;
  theme?: ThemeMode;
  showTriangleOverlay: boolean;
  isSyllabusOpen?: boolean;
  isIacOpen?: boolean;
  isLessonRailOpen?: boolean;
  onToggleLessonRail?: () => void;
  onToggleTriangleOverlay: () => void;
  onChangeCloud: (cloud: CloudProviderId) => void;
  onToggleRunning: () => void;
  onChangeSpeed: (speed: 1 | 2 | 4) => void;
  onToggleSound: () => void;
  onToggleTheme?: () => void;
  onOpenCampaign: () => void;
  onOpenIac?: () => void;
  onOpenDebrief?: () => void;
  onToggleChaos?: () => void;
  inSolution: boolean;
  onToggleSolution: () => void;
  canUndo: boolean;
  onUndo: () => void;
}

export function TelemetryBar(props: TelemetryBarProps) {
  const { state, inSolution } = props;
  const stats = state.telemetry;
  const format = (value: number) => Math.round(value).toLocaleString('en-US', { notation: value >= 10000 ? 'compact' : 'standard' });
  const hasBudget = props.mission.act !== 'sandbox' && props.mission.budgetPerHour > 0;
  const overBudget = hasBudget && stats.costPerHour > props.mission.budgetPerHour;
  const formatCost = (value: number) => `$${Number.isInteger(value) ? value : value.toFixed(1)}`;
  const hasSpeedSample = stats.totalCompleted > 0 || stats.deliveredQps > 0;
  const isLightMode = props.theme === 'light';
  const menuAction = (action?: () => void) => () => {
    document.getElementById('workspace-tools')?.hidePopover();
    action?.();
  };
  return (
    <header className="workspace-header flex shrink-0 flex-wrap items-center gap-x-1 border-b border-line bg-panel px-2 py-1 text-sm font-semibold sm:gap-x-2 lg:px-4 lg:py-2">
      <span className="mr-3 hidden text-lg font-semibold tracking-tight xl:block">System Design</span>
      <button onClick={props.onOpenCampaign} aria-expanded={props.isSyllabusOpen}><BookOpen size={17}/> Lessons</button>
      {props.onOpenIac && (
        <button onClick={props.onOpenIac} aria-expanded={props.isIacOpen} title="View Infrastructure as Code for this setup">
          <FileCode2 size={17} className="hidden min-[380px]:inline" aria-hidden="true" /> IaC
        </button>
      )}
      {!props.isLessonRailOpen && <button className="hidden lg:flex" onClick={props.onToggleLessonRail}>{inSolution ? 'Why it works' : 'Open lesson'}</button>}
      <button popoverTarget="metric-help" className="order-last mx-auto w-full justify-center gap-3 sm:gap-4 text-xs tabular-nums sm:text-sm lg:order-none lg:w-auto" aria-label="Explain live numbers">
        <span>Traffic <b>{format(stats.deliveredQps)}/{format(stats.incomingQps)}</b></span>
        <span>Speed <b>{hasSpeedSample ? `${format(stats.p99LatencyMs)} ms` : '—'}</b></span>
        <span>Uptime <b>{stats.incomingQps ? `${stats.availabilityPct.toFixed(1)}%` : '—'}</b></span>
        <span>
          Cost{' '}
          <b className={overBudget ? 'text-danger' : undefined}>
            {formatCost(stats.costPerHour)}
            {hasBudget ? `/${formatCost(props.mission.budgetPerHour)}` : '/hr'}
          </b>
        </span>
        <CircleHelp size={15}/>
      </button>
      <div id="metric-help" popover="auto" className="mx-auto mt-24 space-y-3 lg:mt-16">
        <h2 className="text-lg font-bold text-ink">Reading the live numbers</h2>
        <p><b>Traffic</b> · {format(stats.deliveredQps)} handled out of {format(stats.incomingQps)} arriving each second. Check your wires if requests go missing.</p>
        <section className="space-y-1.5">
          <h3 className="font-semibold text-ink">Request flow</h3>
          {(Object.keys(trafficLabels) as Flow[]).map(flow => (
            <div key={flow} className="flex items-center gap-2">
              <span aria-hidden="true" className="w-8 rounded-full" style={{ borderTop: `5px ${flow === 'broken' ? 'dashed' : 'solid'} ${trafficColors[props.theme ?? 'dark'][flow]}` }} />
              {trafficLabels[flow]}
            </div>
          ))}
          <p>If only the end turns orange or red, check the component receiving the traffic.</p>
        </section>
        <p><b>Speed</b> · 99 out of 100 responses finish within this time. Lower is faster.</p>
        <p><b>Uptime</b> · The share of requests that succeed in this model, not time online.</p>
        <p><b>Cost</b> · ${stats.costPerHour.toFixed(2)} per hour in the model. Budget: ${props.mission.budgetPerHour}.</p>
      </div>
      <button className="ml-auto lg:ml-0" onClick={props.onToggleRunning} aria-label={state.running ? 'Pause traffic' : 'Resume traffic'} title={state.running ? 'Pause traffic' : 'Resume traffic'}>{state.running ? <Pause size={17}/> : <Play size={17}/>}</button>
      <button disabled={!props.canUndo} onClick={props.onUndo} aria-label="Undo last edit" title="Undo last edit"><Undo2 size={17}/></button>
      {props.onToggleTheme && (
        <button
          onClick={props.onToggleTheme}
          aria-pressed={isLightMode}
          aria-label={isLightMode ? 'Light mode on — switch to dark mode' : 'Light mode off — switch to light mode'}
          title={isLightMode ? 'Lights on — switch to dark mode' : 'Lights off — switch to light mode'}
          data-theme-bulb={isLightMode ? 'on' : 'off'}
        >
          {isLightMode ? (
            <Lightbulb size={17} className="text-warn" fill="currentColor" fillOpacity={0.28} aria-hidden="true" />
          ) : (
            <LightbulbOff size={17} aria-hidden="true" />
          )}
        </button>
      )}
      <button popoverTarget="workspace-tools" aria-label="Tools and settings"><SlidersHorizontal size={17}/><span className="hidden sm:inline">Tools</span></button>
      <div id="workspace-tools" popover="auto" className="ml-auto mr-3 mt-14">
        <h2 className="mb-2 text-lg font-bold text-ink">Tools</h2>
        <button onClick={menuAction(props.onToggleChaos)}>Stress tests</button>
        <button onClick={menuAction(props.onToggleTriangleOverlay)}>{props.showTriangleOverlay ? 'Hide' : 'Show'} system health · {stats.overallGrade}</button>
        <button onClick={menuAction(props.onOpenDebrief)}>Report &amp; interview practice</button>
        <label className="my-2 flex items-center justify-between border-t border-line pt-3">Cloud
          <select disabled={inSolution} value={state.cloudProvider} onChange={event => props.onChangeCloud(event.target.value as CloudProviderId)}>
            {CLOUD_PROVIDER_LIST.map(provider => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
          </select>
        </label>
        {inSolution && <p className="mb-2 text-xs">Switch clouds from your own build.</p>}
        <label className="flex items-center justify-between">Playback
          <select value={state.speed} onChange={event => props.onChangeSpeed(Number(event.target.value) as 1 | 2 | 4)}>
            {[1, 2, 4].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
          </select>
        </label>
        <button
          onClick={props.onToggleTheme}
          aria-pressed={isLightMode}
          aria-label={isLightMode ? 'Light mode: on. Switch to dark mode' : 'Light mode: off. Switch to light mode'}
          data-theme-toggle={isLightMode ? 'on' : 'off'}
        >
          {isLightMode ? (
            <Lightbulb size={17} className="shrink-0 text-warn" fill="currentColor" fillOpacity={0.28} aria-hidden="true" />
          ) : (
            <LightbulbOff size={17} className="shrink-0 text-ink-secondary" aria-hidden="true" />
          )}
          <span>Light mode</span>
          <span className={`ml-auto font-mono-tech text-xs font-semibold uppercase tracking-[0.06em] ${isLightMode ? 'text-warn' : 'text-ink-muted'}`}>
            {isLightMode ? 'On' : 'Off'}
          </span>
        </button>
        <button onClick={props.onToggleSound}>Turn sound {props.soundEnabled ? 'off' : 'on'}</button>
      </div>
      <button className="solution-switch" onClick={props.onToggleSolution}>{inSolution ? 'Try it yourself' : 'Show solution'}</button>
    </header>
  );
}
