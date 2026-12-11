export const TILE_SIZE = 92;
export const TILE_W = TILE_SIZE;
export const TILE_H = TILE_SIZE;
export const UNIT_Z = 0;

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
 * Pure top-down 2D orthogonal X/Y grid projection.
 * Maps tile center (gx, gy) directly onto flat screen coordinates where
 * tile (0, 0) occupies [originX, originX + TILE_SIZE * zoom] x
 * [originY, originY + TILE_SIZE * zoom].
 * The `_gz` parameter is retained for signature compatibility.
 */
export function gridToScreen(
  gx: number,
  gy: number,
  _gz: number,
  originX: number,
  originY: number,
  zoom: number,
): ScreenPoint {
  const step = TILE_SIZE * zoom;
  return {
    x: originX + (gx + 0.5) * step,
    y: originY + (gy + 0.5) * step,
  };
}

/**
 * Exact inverse projection from screen coordinates to continuous 2D grid coordinates,
 * where integer (gx, gy) corresponds to the center of tile (gx, gy).
 */
export function screenToGrid(
  sx: number,
  sy: number,
  originX: number,
  originY: number,
  zoom: number,
): GridPoint {
  const safeZoom = Math.max(zoom, 0.001);
  const step = TILE_SIZE * safeZoom;
  const gx = (sx - originX) / step - 0.5;
  const gy = (sy - originY) / step - 0.5;
  return {
    gx: Object.is(gx, -0) ? 0 : gx,
    gy: Object.is(gy, -0) ? 0 : gy,
  };
}

/**
 * Snaps screen coordinates to the enclosing integer tile index (gx, gy).
 */
export function screenToTile(
  sx: number,
  sy: number,
  originX: number,
  originY: number,
  zoom: number,
): GridPoint {
  const safeZoom = Math.max(zoom, 0.001);
  const step = TILE_SIZE * safeZoom;
  const gx = Math.floor((sx - originX) / step);
  const gy = Math.floor((sy - originY) / step);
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
 * Computes an auto-fit camera transform that frames the rectangular cols x rows
 * 2D factory floor cleanly inside the viewport with breathing room for the
 * X/Y axis rulers, top HUD bar (Traffic Key / Status / Zoom), and bottom BuildDock.
 */
export function computeAutoFitCamera(
  cols: number,
  rows: number,
  viewportW: number,
  viewportH: number,
  paddingX = 52,
  paddingY = 74,
): CameraTransform {
  const boardW = Math.max(1, cols * TILE_SIZE);
  const boardH = Math.max(1, rows * TILE_SIZE);

  // Reserve explicit clearance for left/top X-Y axis rulers, top floating controls, and bottom BuildDock
  const leftPad = Math.max(paddingX, 56);
  const rightPad = Math.max(Math.round(paddingX * 0.72), 36);
  const topPad = Math.max(paddingY, 78);
  const bottomPad = Math.max(paddingY + 34, 112);

  const availW = Math.max(120, viewportW - leftPad - rightPad);
  const availH = Math.max(120, viewportH - topPad - bottomPad);

  const zoom = Math.max(
    0.42,
    Math.min(1.38, Math.min(availW / boardW, availH / boardH)),
  );

  const scaledW = boardW * zoom;
  const scaledH = boardH * zoom;

  return {
    originX: leftPad + (availW - scaledW) * 0.5,
    originY: topPad + (availH - scaledH) * 0.5,
    zoom,
  };
}
