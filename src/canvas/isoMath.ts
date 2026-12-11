export const TILE_W = 84;
export const TILE_H = 42;
export const UNIT_Z = 22;

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface GridPoint {
  gx: number;
  gy: number;
}

export interface CameraTransform {
  originX: number;
  originY: number;
  zoom: number;
}

/**
 * Classic 2:1 pixel-crisp isometric projection.
 * Tile (gx, gy) is centered at (gx, gy) in continuous grid space;
 * elevation gz rises vertically along -Y in screen space.
 */
export function gridToScreen(
  gx: number,
  gy: number,
  gz: number,
  originX: number,
  originY: number,
  zoom: number,
): ScreenPoint {
  const halfW = TILE_W * 0.5 * zoom;
  const halfH = TILE_H * 0.5 * zoom;
  return {
    x: originX + (gx - gy) * halfW,
    y: originY + (gx + gy) * halfH - gz * UNIT_Z * zoom,
  };
}

/**
 * Inverse projection from screen coordinates to continuous grid coordinates on the gz = 0 plane.
 * Use Math.round(gx) / Math.round(gy) (or screenToTile) to snap to the enclosing tile center.
 */
export function screenToGrid(
  sx: number,
  sy: number,
  originX: number,
  originY: number,
  zoom: number,
): GridPoint {
  const safeZoom = Math.max(zoom, 0.001);
  const halfW = TILE_W * 0.5 * safeZoom;
  const halfH = TILE_H * 0.5 * safeZoom;
  const dx = sx - originX;
  const dy = sy - originY;
  const gx = 0.5 * (dx / halfW + dy / halfH);
  const gy = 0.5 * (dy / halfH - dx / halfW);
  return {
    gx: Object.is(gx, -0) ? 0 : gx,
    gy: Object.is(gy, -0) ? 0 : gy,
  };
}

/**
 * Snaps screen coordinates to the nearest integer tile coordinates.
 */
export function screenToTile(
  sx: number,
  sy: number,
  originX: number,
  originY: number,
  zoom: number,
): GridPoint {
  const raw = screenToGrid(sx, sy, originX, originY, zoom);
  const gx = Math.round(raw.gx);
  const gy = Math.round(raw.gy);
  return {
    gx: gx === 0 ? 0 : gx,
    gy: gy === 0 ? 0 : gy,
  };
}

/**
 * Clamps grid coordinates to valid tile indices [0, cols - 1] x [0, rows - 1].
 */
export function clampGrid(
  gx: number,
  gy: number,
  cols: number,
  rows: number,
): GridPoint {
  const maxCol = Math.max(0, cols - 1);
  const maxRow = Math.max(0, rows - 1);
  const clampedX = Math.max(0, Math.min(maxCol, Math.round(gx)));
  const clampedY = Math.max(0, Math.min(maxRow, Math.round(gy)));
  return {
    gx: clampedX === 0 ? 0 : clampedX,
    gy: clampedY === 0 ? 0 : clampedY,
  };
}

/**
 * Checks whether integer tile coordinates lie within [0, cols) x [0, rows).
 */
export function isInsideGrid(
  gx: number,
  gy: number,
  cols: number,
  rows: number,
): boolean {
  return gx >= 0 && gx < cols && gy >= 0 && gy < rows;
}

/**
 * Computes an auto-fit camera transform that cleanly frames the entire isometric plinth
 * with vertical headroom for tall architecture and slab depth.
 */
export function computeAutoFitCamera(
  cols: number,
  rows: number,
  viewportW: number,
  viewportH: number,
  paddingX = 56,
  paddingY = 54,
): CameraTransform {
  const halfW = TILE_W * 0.5;
  const halfH = TILE_H * 0.5;

  // Plinth top boundary spans [-0.5, cols - 0.5] x [-0.5, rows - 0.5]
  const minX = -rows * halfW;
  const maxX = cols * halfW;
  const minY = -halfH - 3.6 * UNIT_Z; // headroom for tier-3 monoliths and beacons
  const maxY = (cols + rows - 1) * halfH + 38; // plinth bevel + bottom labels

  const boardW = Math.max(1, maxX - minX);
  const boardH = Math.max(1, maxY - minY);
  const availW = Math.max(120, viewportW - paddingX * 2);
  const availH = Math.max(120, viewportH - paddingY * 2);

  const zoom = Math.max(0.45, Math.min(1.45, Math.min(availW / boardW, availH / boardH)));
  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;

  return {
    originX: viewportW * 0.5 - centerX * zoom,
    originY: viewportH * 0.5 - centerY * zoom,
    zoom,
  };
}
