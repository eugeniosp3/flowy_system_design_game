import type { CityNode, MissionDefinition } from '../types/game';
import { isInsideGrid, screenToTile } from './isoMath';

export function canMoveBuilding(
  nodes: readonly CityNode[], board: Pick<MissionDefinition, 'gridCols' | 'gridRows'>,
  id: string, gridX: number, gridY: number,
) {
  return Number.isInteger(gridX) && Number.isInteger(gridY) &&
    isInsideGrid(gridX, gridY, board.gridCols, board.gridRows) &&
    nodes.some(node => node.id === id) &&
    !nodes.some(node => node.gridX === gridX && node.gridY === gridY);
}

export interface CanvasRectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CameraLike {
  originX: number;
  originY: number;
  zoom: number;
}

export function resolveCanvasDropTile(
  clientX: number,
  clientY: number,
  canvasRect: CanvasRectLike,
  camera: CameraLike,
  board: Pick<MissionDefinition, 'gridCols' | 'gridRows'>,
): { gx: number; gy: number } | null {
  if (
    canvasRect.width <= 0 ||
    canvasRect.height <= 0 ||
    clientX < canvasRect.left ||
    clientX > canvasRect.left + canvasRect.width ||
    clientY < canvasRect.top ||
    clientY > canvasRect.top + canvasRect.height
  ) {
    return null;
  }

  const sx = clientX - canvasRect.left;
  const sy = clientY - canvasRect.top;
  const tile = screenToTile(sx, sy, camera.originX, camera.originY, camera.zoom);
  return isInsideGrid(tile.gx, tile.gy, board.gridCols, board.gridRows) ? tile : null;
}

export type DockDragIntent = 'pending' | 'drag' | 'scroll';
export type DockOrientation = 'horizontal' | 'vertical';

export function classifyDockDragIntent(
  pointerType: string,
  dx: number,
  dy: number,
  clientY: number,
  dockTop: number,
  orientation: DockOrientation = 'horizontal',
  clientX = 0,
  dockRight = 0,
): DockDragIntent {
  if (pointerType === 'touch') {
    if (orientation === 'vertical') {
      if (
        (dockRight > 0 && clientX > dockRight + 4) ||
        (dx >= 10 && Math.abs(dx) >= Math.abs(dy) * 0.85)
      ) {
        return 'drag';
      }
      if (Math.abs(dy) >= 10 && Math.abs(dy) > Math.abs(dx) * 1.25) {
        return 'scroll';
      }
      return 'pending';
    }
    if (clientY < dockTop - 4 || (dy <= -10 && Math.abs(dy) >= Math.abs(dx) * 0.85)) {
      return 'drag';
    }
    if (Math.abs(dx) >= 10 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      return 'scroll';
    }
    return 'pending';
  }
  return Math.hypot(dx, dy) >= 6 ? 'drag' : 'pending';
}
