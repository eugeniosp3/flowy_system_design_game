import type { MissionDefinition } from '../types/game';
import { FOUNDATION_MISSIONS } from './missionsFoundations';
import { BOSS_AND_SANDBOX_MISSIONS } from './missionsBosses';

export const ALL_MISSIONS: MissionDefinition[] = [
  ...FOUNDATION_MISSIONS,
  ...BOSS_AND_SANDBOX_MISSIONS,
].sort((a, b) => a.order - b.order);

export function getMissionById(id: string): MissionDefinition {
  return ALL_MISSIONS.find((mission) => mission.id === id) ?? ALL_MISSIONS[0];
}
