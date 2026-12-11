const SPRITE_SIZE = 64;

const spriteCache = new Map<string, HTMLCanvasElement>();

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function parseHexColor(hex: string): RgbColor {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = Number.parseInt(cleaned[0] + cleaned[0], 16);
    const g = Number.parseInt(cleaned[1] + cleaned[1], 16);
    const b = Number.parseInt(cleaned[2] + cleaned[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  } else if (cleaned.length === 6 || cleaned.length === 8) {
    const r = Number.parseInt(cleaned.slice(0, 2), 16);
    const g = Number.parseInt(cleaned.slice(2, 4), 16);
    const b = Number.parseInt(cleaned.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  // Fallback to signature electric cyan
  return { r: 34, g: 211, b: 238 };
}

/**
 * Returns a cached 64x64 pre-rendered radial neon glow sprite for a given hex color.
 * Never invokes ctx.shadowBlur so additive blooms run smoothly at 60fps.
 */
export function getGlowSprite(color: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const key = color.trim().toLowerCase();
  const cached = spriteCache.get(key);
  if (cached) {
    return cached;
  }

  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  const { r, g, b } = parseHexColor(key);
  const coreR = Math.min(255, Math.round(r + (255 - r) * 0.45));
  const coreG = Math.min(255, Math.round(g + (255 - g) * 0.45));
  const coreB = Math.min(255, Math.round(b + (255 - b) * 0.45));

  const half = SPRITE_SIZE * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, `rgba(${coreR}, ${coreG}, ${coreB}, 0.98)`);
  grad.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, 0.72)`);
  grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.28)`);
  grad.addColorStop(0.76, `rgba(${r}, ${g}, ${b}, 0.08)`);
  grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

  spriteCache.set(key, canvas);
  return canvas;
}

/**
 * Stamps a cached radial neon glow sprite at (x, y) using fast additive blending.
 */
export function drawGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha = 1,
): void {
  if (alpha <= 0.005 || radius <= 0.5) {
    return;
  }
  const sprite = getGlowSprite(color);
  if (!sprite) {
    return;
  }

  const prevOp = ctx.globalCompositeOperation;
  const prevAlpha = ctx.globalAlpha;

  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);

  ctx.globalAlpha = prevAlpha;
  ctx.globalCompositeOperation = prevOp;
}

/**
 * Stamps an elliptical isometric floor glow (e.g. rx, ry = rx * 0.5) using the same cached sprite.
 */
export function drawIsoFloorGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  alpha = 1,
): void {
  if (alpha <= 0.005 || rx <= 0.5 || ry <= 0.5) {
    return;
  }
  const sprite = getGlowSprite(color);
  if (!sprite) {
    return;
  }

  const prevOp = ctx.globalCompositeOperation;
  const prevAlpha = ctx.globalAlpha;

  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, x - rx, y - ry, rx * 2, ry * 2);

  ctx.globalAlpha = prevAlpha;
  ctx.globalCompositeOperation = prevOp;
}

export function clearGlowCache(): void {
  spriteCache.clear();
}
