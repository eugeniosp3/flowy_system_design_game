import { describe, expect, it } from 'vitest';
import {
  TILE_SIZE,
  computeAutoFitCamera,
  gridToScreen,
  screenToTile,
} from './isoMath';

interface DeviceViewportCase {
  name: string;
  canvasW: number;
  canvasH: number;
}

const TARGET_DEVICE_VIEWPORTS: readonly DeviceViewportCase[] = [
  // Galaxy Z Fold 8 (cover & unfolded, minus 2-row < lg TelemetryBar ~80px)
  { name: 'Galaxy Z Fold 8 Cover (416x657)', canvasW: 416, canvasH: 577 },
  { name: 'Galaxy Z Fold 8 Narrow Cover (344x882)', canvasW: 344, canvasH: 802 },
  { name: 'Galaxy Z Fold 8 Unfolded Landscape (816x616)', canvasW: 816, canvasH: 536 },
  { name: 'Galaxy Z Fold 8 Unfolded Portrait (616x816)', canvasW: 616, canvasH: 736 },

  // Galaxy Z Fold 8 Ultra (cover & unfolded)
  { name: 'Galaxy Z Fold 8 Ultra Cover (412x960)', canvasW: 412, canvasH: 880 },
  { name: 'Galaxy Z Fold 8 Ultra Unfolded (880x820)', canvasW: 880, canvasH: 740 },
  { name: 'Galaxy Z Fold 8 Ultra Wide (1080x840 w/ docked rail)', canvasW: 784, canvasH: 792 },

  // iPad Mini (portrait overlay rail & landscape docked 296px rail)
  { name: 'iPad Mini Portrait (744x1133)', canvasW: 744, canvasH: 1053 },
  { name: 'iPad Mini Landscape (1133x744 w/ docked rail)', canvasW: 837, canvasH: 696 },

  // iPad Ultra / Pro 13"-16" (portrait & landscape w/ docked rail)
  { name: 'iPad Ultra Portrait (1032x1376 w/ docked rail)', canvasW: 736, canvasH: 1328 },
  { name: 'iPad Ultra Landscape (1376x1032 w/ docked rail)', canvasW: 1056, canvasH: 980 },
  { name: 'iPad Ultra 15"+ Landscape (1536x1152 w/ docked rail)', canvasW: 1180, canvasH: 1096 },
];

describe('computeAutoFitCamera across Fold 8 / 8 Ultra, iPad Mini, and iPad Ultra', () => {
  for (const device of TARGET_DEVICE_VIEWPORTS) {
    for (const [cols, rows] of [
      [12, 8],
      [14, 9],
    ] as const) {
      it(`frames full ${cols}x${rows} board cleanly on ${device.name}`, () => {
        const cam = computeAutoFitCamera(cols, rows, device.canvasW, device.canvasH);
        const boardLeft = cam.originX;
        const boardTop = cam.originY;
        const boardRight = cam.originX + cols * TILE_SIZE * cam.zoom;
        const boardBottom = cam.originY + rows * TILE_SIZE * cam.zoom;

        expect(cam.zoom).toBeGreaterThanOrEqual(0.22);
        expect(cam.zoom).toBeLessThanOrEqual(1.28);
        expect(boardLeft).toBeGreaterThanOrEqual(0);
        expect(boardTop).toBeGreaterThanOrEqual(0);
        expect(boardRight).toBeLessThanOrEqual(device.canvasW);
        expect(boardBottom).toBeLessThanOrEqual(device.canvasH);

        // Verify exact round-trip hit-testing for corner tiles at this device's zoom
        const firstCenter = gridToScreen(0, 0, 0, cam.originX, cam.originY, cam.zoom);
        const lastCenter = gridToScreen(
          cols - 1,
          rows - 1,
          0,
          cam.originX,
          cam.originY,
          cam.zoom,
        );
        expect(
          screenToTile(firstCenter.x, firstCenter.y, cam.originX, cam.originY, cam.zoom),
        ).toEqual({ gx: 0, gy: 0 });
        expect(
          screenToTile(lastCenter.x, lastCenter.y, cam.originX, cam.originY, cam.zoom),
        ).toEqual({ gx: cols - 1, gy: rows - 1 });
      });
    }
  }
});
