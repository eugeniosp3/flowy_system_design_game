import type { CityNode, MissionDefinition } from '../types/game';
import { isInsideGrid } from './isoMath';

export function canMoveBuilding(
  nodes: readonly CityNode[], board: Pick<MissionDefinition, 'gridCols' | 'gridRows'>,
  id: string, gridX: number, gridY: number,
) {
  return Number.isInteger(gridX) && Number.isInteger(gridY) &&
    isInsideGrid(gridX, gridY, board.gridCols, board.gridRows) &&
    nodes.some(node => node.id === id) &&
    !nodes.some(node => node.gridX === gridX && node.gridY === gridY);
}
