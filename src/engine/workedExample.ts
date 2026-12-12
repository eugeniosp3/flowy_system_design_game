import type { CloudProviderId, MissionDefinition, SimulationState } from '../types/game';
import { computeScaleEstimate, DEFAULT_SCALE_INPUT } from '../utils/scaleEstimate';
import { createInitialSimulationState } from './simulation';

export function createWorkedExample(mission: MissionDefinition, cloud: CloudProviderId): SimulationState {
  if (mission.act !== 'sandbox') return createInitialSimulationState(mission, cloud, true);

  const photoFeed = createInitialSimulationState({
    ...mission,
    starterNodes: [
      ...mission.starterNodes,
      { id: 'store', kind: 'object_storage', gridX: 9, gridY: 1 },
      { id: 'split', kind: 'chunker', gridX: 6, gridY: 1 },
    ],
    starterEdges: [
      ...mission.starterEdges,
      { from: 'sb-cdn', to: 'store' },
      { from: 'sb-gw', to: 'split' },
      { from: 'split', to: 'store' },
    ],
  }, cloud);
  return { ...photoFeed, sandboxTraffic: computeScaleEstimate(DEFAULT_SCALE_INPUT).peakTrafficMix };
}
