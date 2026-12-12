import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChaosDeck } from '../components/ChaosDeck';
import { ScaleLab } from '../components/ScaleLab';
import { getMissionById } from '../data/missions';
import {
  createInitialSimulationState,
  stepSimulation,
  triggerChaosEvent,
} from '../engine/simulation';
import type { SimulationState, TrafficMix } from '../types/game';
import {
  DEFAULT_SCALE_INPUT,
  SCALE_PRESETS,
  SECONDS_PER_DAY,
  buildTrafficMixFromReadWrite,
  computeScaleEstimate,
  createDraftFromScaleInput,
  diagnoseScaleLabState,
  formatCompactNumber,
  formatInt,
  formatQpsDecimal,
  getChannelSliderStep,
  getExpandedSliderMax,
  getTotalMixQps,
  isValidTrafficMix,
  trafficMixesEqual,
  validateScaleDraft,
} from './scaleEstimate';

function advanceSandbox(
  initial: SimulationState,
  seconds: number,
  dtSec = 0.1
): SimulationState {
  const sandbox = getMissionById('sandbox');
  let cur = initial;
  const steps = Math.max(1, Math.ceil(seconds / dtSec));
  for (let i = 0; i < steps; i += 1) {
    cur = stepSimulation(cur, sandbox, dtSec);
  }
  return cur;
}

describe('scaleEstimate math and TrafficMix derivation', () => {
  it('matches the docs/learning-review.md 1M-user photo feed graduation example exactly', () => {
    const est = computeScaleEstimate(DEFAULT_SCALE_INPUT);

    expect(SECONDS_PER_DAY).toBe(86_400);
    expect(est.requestsPerDay).toBe(20_000_000);
    expect(est.averageQps).toBeCloseTo(231.481481, 5);
    expect(formatQpsDecimal(est.averageQps)).toBe('231.48');
    expect(est.averageReadQps).toBeCloseTo(208.333333, 5);
    expect(est.averageWriteQps).toBeCloseTo(23.148148, 5);

    // 231.48148 * 5 = 1157.4074 -> rounded up to 1,158 req/s
    expect(est.peakQps).toBe(1_158);
    expect(est.peakReadQps).toBe(1_042);
    expect(est.peakWriteQps).toBe(116);
    expect(est.peakReadQps + est.peakWriteQps).toBe(est.peakQps);

    // Photo feed split preserves exact read/write/total totals
    expect(est.peakTrafficMix).toEqual({
      read: 417,
      write: 104,
      static: 625,
      freight_truck: 12,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 0,
    });
    expect(est.peakTrafficMix.read + est.peakTrafficMix.static).toBe(est.peakReadQps);
    expect(est.peakTrafficMix.write + est.peakTrafficMix.freight_truck).toBe(
      est.peakWriteQps
    );
    expect(getTotalMixQps(est.peakTrafficMix)).toBe(est.peakQps);
    expect(isValidTrafficMix(est.peakTrafficMix)).toBe(true);

    // Rounded average traffic mix also conserves total QPS
    expect(est.averageQpsRounded).toBe(232);
    expect(getTotalMixQps(est.averageTrafficMix)).toBe(232);
    expect(isValidTrafficMix(est.averageTrafficMix)).toBe(true);
  });

  it('computes 2x graduation demand accurately without rounding drift', () => {
    const doublePreset = SCALE_PRESETS.find((p) => p.id === 'photo-feed-2m')!;
    const est = computeScaleEstimate(doublePreset.input);

    expect(est.requestsPerDay).toBe(40_000_000);
    expect(formatQpsDecimal(est.averageQps)).toBe('462.96');
    expect(est.peakQps).toBe(2_315);
    expect(est.peakReadQps + est.peakWriteQps).toBe(2_315);
    expect(getTotalMixQps(est.peakTrafficMix)).toBe(2_315);
    expect(est.peakTrafficMix.static + est.peakTrafficMix.read).toBe(est.peakReadQps);
    expect(est.peakTrafficMix.write + est.peakTrafficMix.freight_truck).toBe(
      est.peakWriteQps
    );
  });

  it('supports api-only mode with 100% reads in read and 100% writes in write', () => {
    const est = computeScaleEstimate({
      ...DEFAULT_SCALE_INPUT,
      profile: 'api-only',
    });

    expect(est.peakTrafficMix).toEqual({
      read: 1_042,
      write: 116,
      static: 0,
      freight_truck: 0,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 0,
    });
    expect(getTotalMixQps(est.peakTrafficMix)).toBe(1_158);
  });

  it('handles exact integer rates, 0%/100% read splits, and minimal demand cleanly', () => {
    // 288,000 * 1 * 3 / 86,400 === 10 exactly (must not round up to 11)
    const exactInt = computeScaleEstimate({
      dailyUsers: 288_000,
      requestsPerUserPerDay: 1,
      peakMultiplier: 3,
      readPercent: 100,
    });
    expect(exactInt.peakQps).toBe(10);
    expect(exactInt.peakReadQps).toBe(10);
    expect(exactInt.peakWriteQps).toBe(0);
    expect(exactInt.peakTrafficMix.write).toBe(0);
    expect(exactInt.peakTrafficMix.freight_truck).toBe(0);

    const writeOnly = computeScaleEstimate({
      dailyUsers: 86_400,
      requestsPerUserPerDay: 10,
      peakMultiplier: 2,
      readPercent: 0,
    });
    expect(writeOnly.peakQps).toBe(20);
    expect(writeOnly.peakReadQps).toBe(0);
    expect(writeOnly.peakWriteQps).toBe(20);
    expect(writeOnly.peakTrafficMix.read).toBe(0);
    expect(writeOnly.peakTrafficMix.static).toBe(0);
    expect(getTotalMixQps(writeOnly.peakTrafficMix)).toBe(20);

    const tiny = computeScaleEstimate({
      dailyUsers: 1,
      requestsPerUserPerDay: 1,
      peakMultiplier: 1,
      readPercent: 50,
    });
    expect(tiny.peakQps).toBe(1);
    expect(getTotalMixQps(tiny.peakTrafficMix)).toBe(1);
    expect(isValidTrafficMix(tiny.peakTrafficMix)).toBe(true);
  });

  it('validates user drafts and rejects empty, non-numeric, negative, or out-of-range inputs', () => {
    const validWithCommas = validateScaleDraft({
      dailyUsers: '1,000,000',
      requestsPerUserPerDay: '20',
      peakMultiplier: '5',
      readPercent: '90',
    });
    expect(validWithCommas.isValid).toBe(true);
    expect(validWithCommas.values?.dailyUsers).toBe(1_000_000);
    expect(validWithCommas.firstError).toBeNull();

    const emptyField = validateScaleDraft({
      ...createDraftFromScaleInput(DEFAULT_SCALE_INPUT),
      dailyUsers: '',
    });
    expect(emptyField.isValid).toBe(false);
    expect(emptyField.values).toBeNull();
    expect(emptyField.errors.dailyUsers).toBeTruthy();

    const invalidText = validateScaleDraft({
      ...createDraftFromScaleInput(DEFAULT_SCALE_INPUT),
      requestsPerUserPerDay: '20abc',
    });
    expect(invalidText.isValid).toBe(false);
    expect(invalidText.errors.requestsPerUserPerDay).toBeTruthy();

    const subOnePeak = validateScaleDraft({
      ...createDraftFromScaleInput(DEFAULT_SCALE_INPUT),
      peakMultiplier: '0.5',
    });
    expect(subOnePeak.isValid).toBe(false);
    expect(subOnePeak.errors.peakMultiplier).toBeTruthy();

    const badReadPct = validateScaleDraft({
      ...createDraftFromScaleInput(DEFAULT_SCALE_INPUT),
      readPercent: '110',
    });
    expect(badReadPct.isValid).toBe(false);
    expect(badReadPct.errors.readPercent).toBeTruthy();

    const tooManyUsers = validateScaleDraft({
      ...createDraftFromScaleInput(DEFAULT_SCALE_INPUT),
      dailyUsers: '999999999',
    });
    expect(tooManyUsers.isValid).toBe(false);
    expect(tooManyUsers.errors.dailyUsers).toBeTruthy();
  });

  it('guards TrafficMix validity and equality checks', () => {
    const valid = buildTrafficMixFromReadWrite(100, 20, 'photo-feed');
    expect(isValidTrafficMix(valid)).toBe(true);
    expect(trafficMixesEqual(valid, { ...valid })).toBe(true);
    expect(trafficMixesEqual(valid, { ...valid, read: valid.read + 1 })).toBe(false);

    const zeroMix: TrafficMix = {
      read: 0,
      write: 0,
      static: 0,
      freight_truck: 0,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 0,
    };
    expect(isValidTrafficMix(zeroMix)).toBe(false);
    expect(isValidTrafficMix({ ...valid, read: -5 })).toBe(false);
    expect(isValidTrafficMix({ ...valid, write: Number.NaN })).toBe(false);
    expect(formatCompactNumber(20_000_000)).toBe('20M');
    expect(formatInt(1_158)).toBe('1,158');
  });
});

describe('slider scaling helpers for high custom QPS', () => {
  it('expands slider max with headroom and avoids step-mismatch snapping on exact values', () => {
    expect(getExpandedSliderMax(260, 60)).toBe(260);
    expect(getExpandedSliderMax(260, 260)).toBe(260);

    const testValues = [12, 104, 116, 240, 417, 625, 834, 1_042, 1_250, 2_315, 18_000];
    for (const val of testValues) {
      const effectiveMax = getExpandedSliderMax(260, val);
      const effectiveStep = getChannelSliderStep(260, 5, effectiveMax, val);
      expect(effectiveMax).toBeGreaterThanOrEqual(val);
      if (val > 260) {
        expect(effectiveMax).toBeGreaterThan(val);
      }
      expect(val % effectiveStep).toBe(0);
    }

    // Standard multiples under baseMax keep baseStep
    expect(getChannelSliderStep(260, 5, 260, 60)).toBe(5);
    // Exact non-multiples switch to step=1 so browsers never snap them
    expect(getChannelSliderStep(180, 5, 180, 104)).toBe(1);
  });
});

describe('Sandbox simulation integration and live diagnosis', () => {
  it('simulates 1M peak photo feed cleanly, detects real bottlenecks, and responds to server crash', () => {
    const sandbox = getMissionById('sandbox');
    const estimate = computeScaleEstimate(DEFAULT_SCALE_INPUT);

    // 1. Starter sandbox topology under 1M peak (1,158 req/s)
    const starterInit: SimulationState = {
      ...createInitialSimulationState(sandbox, 'generic', false),
      running: true,
      sandboxTraffic: { ...estimate.peakTrafficMix },
    };
    expect(diagnoseScaleLabState(starterInit, estimate, 'peak').tone).toBe('info');
    const starterAfter = advanceSandbox(starterInit, 4, 0.1);

    expect(Math.round(starterAfter.telemetry.incomingQps)).toBe(1_158);
    expect(Number.isFinite(starterAfter.telemetry.availabilityPct)).toBe(true);
    expect(Number.isFinite(starterAfter.telemetry.p99LatencyMs)).toBe(true);

    const starterFeedback = diagnoseScaleLabState(starterAfter, estimate, 'peak');
    expect(['warn', 'danger']).toContain(starterFeedback.tone);
    expect(starterFeedback.headline.length).toBeGreaterThan(4);
    expect(starterFeedback.action.length).toBeGreaterThan(10);

    // 2. Reference blueprint under 1M peak + Lose a Server failure exercise
    const refInit: SimulationState = {
      ...createInitialSimulationState(sandbox, 'generic', true),
      running: true,
      sandboxTraffic: { ...estimate.peakTrafficMix },
    };
    const refSteady = advanceSandbox(refInit, 4, 0.1);
    expect(Math.round(refSteady.telemetry.incomingQps)).toBe(1_158);
    expect(refSteady.telemetry.availabilityPct).toBeGreaterThan(95);

    const refCrashed = triggerChaosEvent(refSteady, 'node_crash');
    const refDuringCrash = advanceSandbox(refCrashed, 1, 0.1);
    const crashFeedback = diagnoseScaleLabState(refDuringCrash, estimate, 'peak');
    expect(refDuringCrash.activeChaos.some((ev) => ev.type === 'node_crash')).toBe(true);
    expect(['ok', 'danger']).toContain(crashFeedback.tone);

    // 3. 2x demand (2,315 req/s) stays finite and diagnosable
    const doubleEst = computeScaleEstimate({
      ...DEFAULT_SCALE_INPUT,
      dailyUsers: 2_000_000,
    });
    const refDouble = advanceSandbox(
      { ...refSteady, sandboxTraffic: { ...doubleEst.peakTrafficMix } },
      3,
      0.1
    );
    expect(Math.round(refDouble.telemetry.incomingQps)).toBe(2_315);
    expect(Number.isFinite(refDouble.telemetry.availabilityPct)).toBe(true);
    expect(Number.isFinite(refDouble.telemetry.p99LatencyMs)).toBe(true);
  });
});

describe('ScaleLab and ChaosDeck SSR rendering and accessibility', () => {
  it('renders ScaleLab prominently in sandbox Stress Test panel with review math and expanded sliders', () => {
    const sandbox = getMissionById('sandbox');
    const estimate = computeScaleEstimate(DEFAULT_SCALE_INPUT);
    const state: SimulationState = {
      ...createInitialSimulationState(sandbox, 'generic', false),
      running: true,
      sandboxTraffic: { ...estimate.peakTrafficMix },
    };

    const html = renderToStaticMarkup(
      createElement(ChaosDeck, {
        mission: sandbox,
        state,
        onTriggerChaos: () => {},
        onUpdateSandboxTraffic: () => {},
        onClose: () => {},
      })
    );

    // Prominent ordering: Scale Lab appears before Trigger a Stress Test and Custom Traffic Mix
    const scaleLabIdx = html.indexOf('1M-User Scale Lab');
    const stressHeadingIdx = html.indexOf('Trigger a Stress Test');
    const customMixIdx = html.indexOf('Custom Traffic Mix');
    expect(scaleLabIdx).toBeGreaterThan(-1);
    expect(stressHeadingIdx).toBeGreaterThan(scaleLabIdx);
    expect(customMixIdx).toBeGreaterThan(stressHeadingIdx);

    // Editable inputs with labels and default graduation example values
    expect(html).toContain('for="scale-lab-daily-users"');
    expect(html).toContain('id="scale-lab-daily-users"');
    expect(html).toContain('value="1000000"');
    expect(html).toContain('for="scale-lab-req-per-user"');
    expect(html).toContain('for="scale-lab-peak-mult"');
    expect(html).toContain('for="scale-lab-read-pct"');

    // Review example math and reality framing
    expect(html).toContain('20M');
    expect(html).toContain('231.48');
    expect(html).toContain('1,158');
    expect(html).toContain('1,042');
    expect(html).toContain('116');
    expect(html).toContain('concurrent');
    expect(html).toContain('benchmarks');

    // Failure & 2x exercise buttons
    expect(html).toContain('Lose a Server');
    expect(html).toContain('Apply 2× Peak');

    // Sliders expanded beyond old 260/220 caps to support 417 reads and 625 static cleanly
    expect(html).toContain('aria-label="Page &amp; Data Reads requests per second"');
    expect(html).toContain('max="550"');
    expect(html).toContain('value="417"');
    expect(html).toContain('aria-label="Images &amp; Videos requests per second"');
    expect(html).toContain('max="800"');
    expect(html).toContain('value="625"');
  });

  it('supports expanded sliders cleanly for 2x demand and 1,042 req/s API-only peak without clamping', () => {
    const sandbox = getMissionById('sandbox');
    const apiOnlyEst = computeScaleEstimate({
      ...DEFAULT_SCALE_INPUT,
      profile: 'api-only',
    });
    const apiState: SimulationState = {
      ...createInitialSimulationState(sandbox, 'generic', false),
      running: true,
      sandboxTraffic: { ...apiOnlyEst.peakTrafficMix },
    };

    const apiHtml = renderToStaticMarkup(
      createElement(ChaosDeck, {
        mission: sandbox,
        state: apiState,
        onTriggerChaos: () => {},
        onUpdateSandboxTraffic: () => {},
        onClose: () => {},
      })
    );

    expect(apiHtml).toContain('max="1400"');
    expect(apiHtml).toContain('step="1"');
    expect(apiHtml).toContain('value="1042"');
    expect(apiHtml).toContain('value="116"');

    const doubleEst = computeScaleEstimate({
      ...DEFAULT_SCALE_INPUT,
      dailyUsers: 2_000_000,
    });
    const doubleState: SimulationState = {
      ...createInitialSimulationState(sandbox, 'generic', true),
      running: true,
      sandboxTraffic: { ...doubleEst.peakTrafficMix },
    };

    const doubleHtml = renderToStaticMarkup(
      createElement(ChaosDeck, {
        mission: sandbox,
        state: doubleState,
        onTriggerChaos: () => {},
        onUpdateSandboxTraffic: () => {},
        onClose: () => {},
      })
    );

    expect(doubleHtml).toContain('max="1600"');
    expect(doubleHtml).toContain('value="1250"');
    expect(doubleHtml).toContain('max="1100"');
    expect(doubleHtml).toContain('value="834"');
    expect(doubleHtml).toContain('max="300"');
    expect(doubleHtml).toContain('value="208"');
  });

  it('diagnoses paused, unwired, unapplied-healthy, and active-overload states accurately', () => {
    const sandbox = getMissionById('sandbox');
    const estimate = computeScaleEstimate(DEFAULT_SCALE_INPUT);

    const paused: SimulationState = {
      ...createInitialSimulationState(sandbox, 'generic', false),
      running: false,
    };
    expect(diagnoseScaleLabState(paused, estimate, null).headline).toBe(
      'Simulation paused'
    );

    const unwired: SimulationState = {
      ...paused,
      running: true,
      edges: [],
    };
    expect(diagnoseScaleLabState(unwired, estimate, null).headline).toBe(
      'No path wired yet'
    );

    // Healthy unapplied reference setup invites user to apply peak
    const healthyRef = advanceSandbox(
      {
        ...createInitialSimulationState(sandbox, 'generic', true),
        running: true,
        sandboxTraffic: { ...estimate.averageTrafficMix },
      },
      2,
      0.1
    );
    const unappliedDiag = diagnoseScaleLabState(healthyRef, estimate, null);
    expect(unappliedDiag.tone).toBe('info');
    expect(unappliedDiag.headline).toBe('Estimate ready to apply');
  });

  it('keeps non-sandbox Stress Test panels uncluttered while pointing learners to Sandbox Scale Lab', () => {
    const lesson1 = getMissionById('L1');
    const state = createInitialSimulationState(lesson1, 'generic', false);

    const html = renderToStaticMarkup(
      createElement(ChaosDeck, {
        mission: lesson1,
        state,
        onTriggerChaos: () => {},
        onUpdateSandboxTraffic: () => {},
        onClose: () => {},
      })
    );

    expect(html).not.toContain('id="scale-lab-daily-users"');
    expect(html).toContain('1M-User Scale Lab');
    expect(html).toContain('Sandbox');
  });

  it('renders ScaleLab standalone with accessible status and controls', () => {
    const sandbox = getMissionById('sandbox');
    const state = createInitialSimulationState(sandbox, 'generic', false);
    const html = renderToStaticMarkup(
      createElement(ScaleLab, {
        state,
        onApplyTraffic: () => {},
        onTriggerChaos: () => {},
      })
    );

    expect(html).toContain('aria-labelledby="scale-lab-heading"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('Apply Peak (1,158/s)');
  });
});
