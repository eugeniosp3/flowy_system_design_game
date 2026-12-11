const SPRITE_SIZE = 64;

const spriteCache = new Map<string, HTMLCanvasElement>();
let shadowSpriteCache: HTMLCanvasElement | null = null;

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
  // Fallback to matte warm slate
  return { r: 31, g: 186, b: 196 };
}

/**
 * Returns a cached 64x64 subtle matte tint disc sprite for a given hex color.
 * Uses clean non-additive matte falloff (no neon bloom core, no shadowBlur).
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
  const half = SPRITE_SIZE * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, 0.28)`);
  grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.12)`);
  grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

  spriteCache.set(key, canvas);
  return canvas;
}

/**
 * Returns a cached soft dark matte ambient occlusion shadow sprite.
 */
function getShadowSprite(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  if (shadowSpriteCache) {
    return shadowSpriteCache;
  }

  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  const half = SPRITE_SIZE * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(7, 8, 11, 0.85)');
  grad.addColorStop(0.52, 'rgba(7, 8, 11, 0.42)');
  grad.addColorStop(0.82, 'rgba(7, 8, 11, 0.12)');
  grad.addColorStop(1.0, 'rgba(7, 8, 11, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

  shadowSpriteCache = canvas;
  return canvas;
}

/**
 * Stamps a subtle matte radial highlight using standard source-over blending (no additive neon bloom).
 * Preserved for backwards compatibility.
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

  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.45));
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = prevAlpha;
}

/**
 * Stamps a subtle matte elliptical tile highlight using standard source-over blending (no neon bloom).
 * Preserved for backwards compatibility.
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

  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.45));
  ctx.drawImage(sprite, x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = prevAlpha;
}

/**
 * Stamps a grounded soft dark ambient occlusion shadow beneath slabs and heavy industrial hardware.
 */
export function drawMatteShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha = 0.45,
): void {
  if (alpha <= 0.005 || rx <= 0.5 || ry <= 0.5) {
    return;
  }
  const sprite = getShadowSprite();
  if (!sprite) {
    return;
  }

  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = prevAlpha;
}

export function clearGlowCache(): void {
  spriteCache.clear();
  shadowSpriteCache = null;
}
