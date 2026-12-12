import { describe, expect, it } from 'vitest';
import { createInitialSimulationState, stepSimulation } from '../engine/simulation';
import { createWorkedExample } from '../engine/workedExample';
import type { MissionDefinition, SimulationState } from '../types/game';
import { computeScaleEstimate, DEFAULT_SCALE_INPUT } from '../utils/scaleEstimate';
import { getMissionGuidedSteps } from './componentGuides';
import { LESSON_GUIDES } from './lessonGuides';
import { ALL_MISSIONS, getMissionById } from './missions';

function run(mission: MissionDefinition, initial: SimulationState, seconds: number) {
  let state = initial;
  for (let tick = 0; tick < seconds * 10; tick++) {
    state = stepSimulation(state, mission, 0.1);
    if (mission.act !== 'sandbox' && state.missionComplete) break;
  }
  return state;
}

describe('Learning path', () => {
  it.each(ALL_MISSIONS)('$id has a guide and the worked example clears the checklist', (mission) => {
    const guide = LESSON_GUIDES[mission.id];
    expect(guide.guidePoints.length).toBeGreaterThan(0);
    expect(guide.challengeSummary.trim()).not.toBe('');
    expect(guide.solutionPoints.length).toBeGreaterThan(0);
    const state = run(mission, createWorkedExample(mission, 'generic'), 60);
    const steps = getMissionGuidedSteps(mission, state, 'generic');
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.filter(step => !step.passed).map(step => step.title)).toEqual([]);
  });

  it('lets a beginner solve lesson one without optional DNS', () => {
    const mission = getMissionById('L1');
    const initial = createInitialSimulationState({
      ...mission,
      starterNodes: [
        ...mission.starterNodes,
        { id: 'app', kind: 'app_server', gridX: 5, gridY: 3 },
        { id: 'db', kind: 'sql_db', gridX: 8, gridY: 3 },
      ],
      starterEdges: [{ from: 'l1-net', to: 'app' }, { from: 'app', to: 'db' }],
    }, 'generic');
    const state = run(mission, initial, 15);
    expect(state.missionComplete).toBe(true);
    expect(state.telemetry.deliveredQps).toBe(75);
    expect(getMissionGuidedSteps(mission, state, 'generic').every(step => step.passed)).toBe(true);
  });

  it('serves the photo-feed peak when images and uploads have their own paths', () => {
    const sandbox = getMissionById('sandbox');
    const { peakTrafficMix } = computeScaleEstimate(DEFAULT_SCALE_INPUT);
    const measure = (mission: MissionDefinition) => {
      const state = createInitialSimulationState(mission, 'generic');
      state.sandboxTraffic = peakTrafficMix;
      return run(mission, state, 15).telemetry;
    };
    const initial = measure(sandbox);
    const improved = run(sandbox, createWorkedExample(sandbox, 'generic'), 15).telemetry;
    expect(initial.deliveredQps).toBeLessThan(initial.incomingQps);
    expect(improved.deliveredQps).toBe(1158);
    expect(improved.costPerHour).toBeGreaterThan(initial.costPerHour);
  });

  it('reproduces the API-only peak and the suggested fix without using the sample design', () => {
    const sandbox = getMissionById('sandbox');
    const measure = (mission: MissionDefinition, read: number, write: number) => {
      const state = createInitialSimulationState(mission, 'generic');
      state.sandboxTraffic = { read, write, static: 0, freight_truck: 0, realtime: 0, celebrity: 0, payment: 0, attack: 0 };
      return run(mission, state, 15).telemetry;
    };
    const scaled: MissionDefinition = {
      ...sandbox,
      starterNodes: [
        ...sandbox.starterNodes.map(node => ['load_balancer', 'cache', 'sql_db'].includes(node.kind)
          ? { ...node, tier: 3 as const } : node),
        { id: 'second-gateway', kind: 'gateway', gridX: 3, gridY: 6 },
      ],
      starterEdges: [
        ...sandbox.starterEdges,
        { from: 'sb-net', to: 'second-gateway' },
        { from: 'second-gateway', to: 'sb-lb' },
      ],
    };
    expect(measure(sandbox, 209, 23).deliveredQps).toBe(232);
    const peak = measure(sandbox, 1042, 116);
    const improved = measure(scaled, 1042, 116);
    expect(peak.deliveredQps).toBeLessThan(peak.incomingQps);
    expect(improved.deliveredQps).toBe(1158);
    expect(improved.costPerHour).toBeGreaterThan(peak.costPerHour);
  });
});
