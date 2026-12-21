import { evaluateObstaclePosition } from './levelGenerator';
import { getObstacleTypeById } from './obstacles';
import { drawTrapFloorLayer, drawTrapUpperLayer } from './traps';
import type { LevelData, ObstacleShape, RoomPlayerState, TextureKind, WorldTheme } from './types';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface TextureSet {
  tileA: HTMLCanvasElement;
  tileB: HTMLCanvasElement;
  wall: HTMLCanvasElement;
}

// ── Procedural PBR-like Surface Texture Cache ───────────────────────────────
const textureCache = new Map<string, TextureSet>();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeGrainCanvas(
  baseHex: string,
  kind: TextureKind,
  seed: number,
  size = 96,
  isWall = false
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rnd = seededRand(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (kind === 'marble' || kind === 'jade') {
    // Subtle organic mineral veining
    for (let v = 0; v < 5; v++) {
      ctx.beginPath();
      let x = rnd() * size;
      let y = 0;
      ctx.moveTo(x, y);
      while (y < size) {
        y += 8 + rnd() * 10;
        x += (rnd() - 0.5) * 14;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = isWall ? 'rgba(255,255,255,0.05)' : 'rgba(20,26,38,0.055)';
      ctx.lineWidth = 0.7 + rnd() * 1.4;
      ctx.stroke();
    }
  } else if (kind === 'wood') {
    // Fine architectural timber grain
    for (let y = 0; y < size; y += 2) {
      const alpha = 0.025 + rnd() * 0.035;
      ctx.fillStyle = rnd() > 0.5 ? `rgba(60,36,16,${alpha})` : `rgba(255,245,225,${alpha * 0.8})`;
      ctx.fillRect(0, y, size, 1 + (rnd() > 0.7 ? 1 : 0));
    }
  } else if (kind === 'brass' || kind === 'copper' || kind === 'slate') {
    // Brushed directional alloy micro-striations
    for (let i = 0; i < 42; i++) {
      const y = rnd() * size;
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(0, y, size, 1);
    }
  } else if (kind === 'ice') {
    // Frosted micro-facets
    for (let i = 0; i < 18; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const len = 8 + rnd() * 20;
      const ang = rnd() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }

  // Fine stone/matte micro-noise across every surface
  const specks = isWall ? 160 : 120;
  for (let i = 0; i < specks; i++) {
    const x = Math.floor(rnd() * size);
    const y = Math.floor(rnd() * size);
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(x, y, 2, 2);
  }

  return c;
}

function getTextures(world: WorldTheme): TextureSet {
  const key = `${world.id}-${world.tileA}-${world.tileB}-${world.wallTop}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const set: TextureSet = {
    tileA: makeGrainCanvas(world.tileA, world.texture, world.id * 101 + 1, 96, false),
    tileB: makeGrainCanvas(world.tileB, world.texture, world.id * 101 + 2, 96, false),
    wall: makeGrainCanvas(world.wallTop, world.texture, world.id * 101 + 3, 96, true),
  };
  textureCache.set(key, set);
  return set;
}

// ── Physics & Collision Helpers ─────────────────────────────────────────────
export function isTileWalkable(level: LevelData, x: number, y: number): boolean {
  const c = Math.floor(x);
  const r = Math.floor(y);
  if (r < 0 || r >= level.rows || c < 0 || c >= level.cols) return false;
  return level.grid[r][c] !== 0;
}

export function getTileAt(level: LevelData, x: number, y: number): number {
  const c = Math.floor(x);
  const r = Math.floor(y);
  if (r < 0 || r >= level.rows || c < 0 || c >= level.cols) return 0;
  return level.grid[r][c];
}

export function canSquareStandAt(level: LevelData, cx: number, cy: number, halfSize: number): boolean {
  const eps = 0.001;
  return (
    isTileWalkable(level, cx - halfSize + eps, cy - halfSize + eps) &&
    isTileWalkable(level, cx + halfSize - eps, cy - halfSize + eps) &&
    isTileWalkable(level, cx - halfSize + eps, cy + halfSize - eps) &&
    isTileWalkable(level, cx + halfSize - eps, cy + halfSize - eps)
  );
}

/**
 * Smooth wall-sliding movement with corner forgiveness:
 * if player hits a single axis corner slightly off, gently nudges past it.
 */
export function movePlayerWithCollision(
  level: LevelData,
  x: number,
  y: number,
  dx: number,
  dy: number,
  halfSize = 0.28
): { x: number; y: number } {
  let nx = x;
  let ny = y;

  // Sub-step to prevent tunneling
  const maxStep = 0.08;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / maxStep));
  const sx = dx / steps;
  const sy = dy / steps;

  for (let i = 0; i < steps; i++) {
    if (sx !== 0) {
      if (canSquareStandAt(level, nx + sx, ny, halfSize)) {
        nx += sx;
      } else {
        // Gentle corner slide assist if moving slightly into an opening
        const nudge = 0.06;
        if (canSquareStandAt(level, nx + sx, ny - nudge, halfSize)) ny -= Math.min(Math.abs(sx) * 0.85, nudge);
        else if (canSquareStandAt(level, nx + sx, ny + nudge, halfSize)) ny += Math.min(Math.abs(sx) * 0.85, nudge);
      }
    }
    if (sy !== 0) {
      if (canSquareStandAt(level, nx, ny + sy, halfSize)) {
        ny += sy;
      } else {
        const nudge = 0.06;
        if (canSquareStandAt(level, nx - nudge, ny + sy, halfSize)) nx -= Math.min(Math.abs(sy) * 0.85, nudge);
        else if (canSquareStandAt(level, nx + nudge, ny + sy, halfSize)) nx += Math.min(Math.abs(sy) * 0.85, nudge);
      }
    }
  }

  return { x: nx, y: ny };
}

export function squareHitsCircle(
  sqX: number,
  sqY: number,
  halfSize: number,
  cX: number,
  cY: number,
  radius: number
): boolean {
  const closestX = Math.max(sqX - halfSize, Math.min(cX, sqX + halfSize));
  const closestY = Math.max(sqY - halfSize, Math.min(cY, sqY + halfSize));
  const dx = cX - closestX;
  const dy = cY - closestY;
  return dx * dx + dy * dy < radius * radius;
}

// ── High-Realistic Board Renderer ───────────────────────────────────────────
export interface RenderOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  level: LevelData;
  world: WorldTheme;
  timeSec: number;
  player: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    color: string;
    alive: boolean;
    deathAlpha: number;
    halfSize: number;
  };
  collectedCoins: Set<string>;
  activeCheckpoint: { x: number; y: number } | null;
  particles: Particle[];
  remotePlayers?: RoomPlayerState[];
  localPlayerId?: string;
  showTracks?: boolean;
  showCoins?: boolean;
  goalUnlocked: boolean;
  flashAlpha?: number;
}

export interface BoardLayout {
  tileSize: number;
  offsetX: number;
  offsetY: number;
  boardW: number;
  boardH: number;
}

export function computeBoardLayout(width: number, height: number, cols: number, rows: number, pad = 28): BoardLayout {
  const availW = Math.max(200, width - pad * 2);
  const availH = Math.max(160, height - pad * 2);
  const tileSize = Math.floor(Math.min(availW / cols, availH / rows));
  const boardW = tileSize * cols;
  const boardH = tileSize * rows;
  return {
    tileSize,
    offsetX: Math.floor((width - boardW) / 2),
    offsetY: Math.floor((height - boardH) / 2),
    boardW,
    boardH,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function renderPlayerCube(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  size: number,
  color: string,
  vx: number,
  vy: number,
  alpha: number,
  label?: string,
  finished?: boolean
): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(px, py);

  // Subtle velocity tilt for tactile physical responsiveness
  const tilt = Math.max(-0.08, Math.min(0.08, vx * 0.012));
  const speedMag = Math.min(1, Math.hypot(vx, vy) / 6);
  const sx = 1 + (Math.abs(vx) > Math.abs(vy) ? speedMag * 0.045 : -speedMag * 0.025);
  const sy = 1 + (Math.abs(vy) > Math.abs(vx) ? speedMag * 0.045 : -speedMag * 0.025);
  ctx.rotate(tilt);
  ctx.scale(sx, sy);

  const half = size / 2;
  const radius = Math.max(3, size * 0.14);

  // Grounded contact shadow cast toward bottom-right
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  drawRoundedRect(ctx, -half + size * 0.1, -half + size * 0.14, size, size, radius);
  ctx.fill();

  // Extruded side skirt (gives 3D machined cube depth)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  drawRoundedRect(ctx, -half, -half + size * 0.06, size, size, radius);
  ctx.fill();

  // Enameled main body
  const grad = ctx.createLinearGradient(-half, -half, half, half);
  grad.addColorStop(0, lightenHex(color, 0.24));
  grad.addColorStop(0.45, color);
  grad.addColorStop(1, darkenHex(color, 0.34));
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, -half, -half, size, size, radius);
  ctx.fill();

  // Crisp bevel rim border
  ctx.strokeStyle = 'rgba(10, 12, 18, 0.72)';
  ctx.lineWidth = Math.max(1.5, size * 0.075);
  ctx.stroke();

  // Top-left specular lacquer glint
  const glintGrad = ctx.createLinearGradient(-half, -half, 0, 0);
  glintGrad.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
  glintGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glintGrad;
  drawRoundedRect(ctx, -half + size * 0.1, -half + size * 0.1, size * 0.8, size * 0.42, radius * 0.6);
  ctx.fill();

  if (finished) {
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, -half - 3, -half - 3, size + 6, size + 6, radius + 2);
    ctx.stroke();
  }

  ctx.restore();

  if (label) {
    ctx.save();
    ctx.globalAlpha = Math.max(0.75, alpha);
    ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const textW = ctx.measureText(label).width;
    const bx = px - textW / 2 - 5;
    const by = py - half - 22;
    ctx.fillStyle = 'rgba(14, 16, 20, 0.82)';
    drawRoundedRect(ctx, bx, by, textW + 10, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(label, px, by + 11.5);
    ctx.restore();
  }
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lightenHex(hex: string, amount: number): string {
  if (!hex.startsWith('#')) return hex;
  const [r, g, b] = parseHex(hex);
  const nr = Math.min(255, Math.round(r + (255 - r) * amount));
  const ng = Math.min(255, Math.round(g + (255 - g) * amount));
  const nb = Math.min(255, Math.round(b + (255 - b) * amount));
  return `rgb(${nr},${ng},${nb})`;
}

function darkenHex(hex: string, amount: number): string {
  if (!hex.startsWith('#')) return hex;
  const [r, g, b] = parseHex(hex);
  const nr = Math.max(0, Math.round(r * (1 - amount)));
  const ng = Math.max(0, Math.round(g * (1 - amount)));
  const nb = Math.max(0, Math.round(b * (1 - amount)));
  return `rgb(${nr},${ng},${nb})`;
}

export function renderGameFrame(opts: RenderOptions): BoardLayout {
  const {
    ctx,
    width,
    height,
    level,
    world,
    timeSec,
    player,
    collectedCoins,
    activeCheckpoint,
    particles,
    remotePlayers,
    localPlayerId,
    showTracks = true,
    showCoins = true,
    goalUnlocked,
    flashAlpha = 0,
  } = opts;

  const textures = getTextures(world);
  const layout = computeBoardLayout(width, height, level.cols, level.rows, 14);
  const { tileSize: ts, offsetX: ox, offsetY: oy, boardW, boardH } = layout;

  // 1. Atmospheric Gallery Backdrop
  const bgGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.42,
    Math.min(width, height) * 0.08,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  bgGrad.addColorStop(0, world.backdropTop);
  bgGrad.addColorStop(1, world.backdropBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient vignette light cone overhead
  const ambientLight = ctx.createRadialGradient(
    width * 0.35,
    height * 0.25,
    20,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.7
  );
  ambientLight.addColorStop(0, world.lightTint);
  ambientLight.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ambientLight;
  ctx.fillRect(0, 0, width, height);

  // 2. Outer Brushed Metal Board Pedestal Frame Shadow
  const framePad = Math.max(10, Math.floor(ts * 0.24));
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
  drawRoundedRect(ctx, ox - framePad + 6, oy - framePad + 14, boardW + framePad * 2, boardH + framePad * 2, 14);
  ctx.fill();

  // Metallic outer chamfered bezel
  const frameGrad = ctx.createLinearGradient(ox - framePad, oy - framePad, ox + boardW + framePad, oy + boardH + framePad);
  frameGrad.addColorStop(0, world.boardFrameHighlight);
  frameGrad.addColorStop(0.35, world.boardFrame);
  frameGrad.addColorStop(0.75, world.wallSide);
  frameGrad.addColorStop(1, world.boardFrame);
  ctx.fillStyle = frameGrad;
  drawRoundedRect(ctx, ox - framePad, oy - framePad, boardW + framePad * 2, boardH + framePad * 2, 12);
  ctx.fill();

  // Inner dark recessed lip
  ctx.fillStyle = world.wallSide;
  drawRoundedRect(ctx, ox - 3, oy - 3, boardW + 6, boardH + 6, 4);
  ctx.fill();
  ctx.restore();

  // 3. Draw Floor Tiles (Checkerboard / Frosted Glass Safe Zones)
  const patA = ctx.createPattern(textures.tileA, 'repeat');
  const patB = ctx.createPattern(textures.tileB, 'repeat');
  const patWall = ctx.createPattern(textures.wall, 'repeat');

  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      const tile = level.grid[r][c];
      const tx = ox + c * ts;
      const ty = oy + r * ts;

      if (tile === 0) {
        // Wall base surface
        ctx.fillStyle = patWall || world.wallTop;
        ctx.fillRect(tx, ty, ts + 0.5, ts + 0.5);
        continue;
      }

      if (tile === 1) {
        // Checkerboard honed stone / slate tile
        const isLight = (r + c) % 2 === 0;
        ctx.fillStyle = (isLight ? patA : patB) || (isLight ? world.tileA : world.tileB);
        ctx.fillRect(tx, ty, ts + 0.5, ts + 0.5);

        // Micro-bevel seam lines
        ctx.strokeStyle = world.tileGroove;
        ctx.lineWidth = 0.75;
        ctx.strokeRect(tx + 0.5, ty + 0.5, ts - 1, ts - 1);
      } else if (tile === 2) {
        // Frosted emerald Start sanctuary
        ctx.fillStyle = world.safeStartBg;
        ctx.fillRect(tx, ty, ts + 0.5, ts + 0.5);
        // Subtle frosted diagonal sheen
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(tx, ty, ts, ts * 0.48);
        ctx.strokeStyle = 'rgba(18, 120, 74, 0.14)';
        ctx.lineWidth = 0.75;
        ctx.strokeRect(tx + 0.5, ty + 0.5, ts - 1, ts - 1);
      } else if (tile === 3) {
        // Frosted emerald Goal sanctuary (pulses subtly when unlocked)
        ctx.fillStyle = world.safeGoalBg;
        ctx.fillRect(tx, ty, ts + 0.5, ts + 0.5);
        if (goalUnlocked) {
          const glow = 0.12 + 0.08 * Math.sin(timeSec * 3.5);
          ctx.fillStyle = `rgba(16, 185, 129, ${glow})`;
          ctx.fillRect(tx, ty, ts + 0.5, ts + 0.5);
        } else {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
          ctx.fillRect(tx, ty, ts + 0.5, ts + 0.5);
        }
        ctx.strokeStyle = goalUnlocked ? 'rgba(12, 130, 78, 0.25)' : 'rgba(15, 23, 42, 0.18)';
        ctx.lineWidth = 0.75;
        ctx.strokeRect(tx + 0.5, ty + 0.5, ts - 1, ts - 1);
      } else if (tile === 4) {
        // Intermediate Checkpoint sanctuary
        ctx.fillStyle = world.checkpointBg;
        ctx.fillRect(tx, ty, ts + 0.5, ts + 0.5);
        const isCurrent =
          activeCheckpoint &&
          Math.floor(activeCheckpoint.x) === c &&
          Math.floor(activeCheckpoint.y) === r;
        ctx.fillStyle = isCurrent ? 'rgba(16, 185, 129, 0.24)' : 'rgba(255, 255, 255, 0.12)';
        ctx.fillRect(tx, ty, ts, ts);
        // Subtle diamond inlay marker
        ctx.save();
        ctx.translate(tx + ts / 2, ty + ts / 2);
        ctx.rotate(Math.PI / 4);
        const d = ts * 0.16;
        ctx.strokeStyle = isCurrent ? world.safeGoalAccent : world.checkpointAccent;
        ctx.globalAlpha = isCurrent ? 0.85 : 0.45;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-d, -d, d * 2, d * 2);
        ctx.restore();
      }
    }
  }

  // Subtle zone labels embedded in Start / Goal areas (first cell center)
  drawZoneEmblem(ctx, level, 2, 'START', world.safeStartAccent, ox, oy, ts);
  drawZoneEmblem(
    ctx,
    level,
    3,
    goalUnlocked ? 'GOAL' : `${level.coins.length - collectedCoins.size} LEFT`,
    goalUnlocked ? world.safeGoalAccent : '#475569',
    ox,
    oy,
    ts
  );

  // 4. Cast Architectural Ambient Occlusion Shadows from Walls onto Walkable Tiles
  const aoDepth = Math.max(4, Math.floor(ts * 0.18));
  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      if (level.grid[r][c] === 0) continue;
      const tx = ox + c * ts;
      const ty = oy + r * ts;

      // Top wall shadow (strongest — overhead top-left light)
      if (r === 0 || level.grid[r - 1][c] === 0) {
        const g = ctx.createLinearGradient(0, ty, 0, ty + aoDepth);
        g.addColorStop(0, 'rgba(0,0,0,0.36)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(tx, ty, ts + 0.5, aoDepth);
      }
      // Left wall shadow
      if (c === 0 || level.grid[r][c - 1] === 0) {
        const g = ctx.createLinearGradient(tx, 0, tx + aoDepth, 0);
        g.addColorStop(0, 'rgba(0,0,0,0.28)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(tx, ty, aoDepth, ts + 0.5);
      }
      // Right soft bevel edge
      if (c === level.cols - 1 || level.grid[r][c + 1] === 0) {
        const g = ctx.createLinearGradient(tx + ts - aoDepth * 0.55, 0, tx + ts, 0);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,0.16)');
        ctx.fillStyle = g;
        ctx.fillRect(tx + ts - aoDepth * 0.55, ty, aoDepth * 0.55, ts + 0.5);
      }
      // Bottom soft bevel edge
      if (r === level.rows - 1 || level.grid[r + 1][c] === 0) {
        const g = ctx.createLinearGradient(0, ty + ts - aoDepth * 0.55, 0, ty + ts);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,0.16)');
        ctx.fillStyle = g;
        ctx.fillRect(tx, ty + ts - aoDepth * 0.55, ts + 0.5, aoDepth * 0.55);
      }
    }
  }

  // 5. Crisp Machined Wall Rim Borders (edges between wall and floor)
  ctx.save();
  ctx.strokeStyle = world.wallEdge;
  ctx.lineWidth = Math.max(2, Math.floor(ts * 0.07));
  ctx.lineCap = 'round';
  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      if (level.grid[r][c] === 0) continue;
      const tx = ox + c * ts;
      const ty = oy + r * ts;
      if (r === 0 || level.grid[r - 1][c] === 0) {
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + ts, ty); ctx.stroke();
      }
      if (r === level.rows - 1 || level.grid[r + 1][c] === 0) {
        ctx.beginPath(); ctx.moveTo(tx, ty + ts); ctx.lineTo(tx + ts, ty + ts); ctx.stroke();
      }
      if (c === 0 || level.grid[r][c - 1] === 0) {
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx, ty + ts); ctx.stroke();
      }
      if (c === level.cols - 1 || level.grid[r][c + 1] === 0) {
        ctx.beginPath(); ctx.moveTo(tx + ts, ty); ctx.lineTo(tx + ts, ty + ts); ctx.stroke();
      }
    }
  }
  ctx.restore();

  // 6. Machined Guide Rail Inlays (subtle etched tracks showing obstacle coordination!)
  if (showTracks) {
    ctx.save();
    ctx.strokeStyle = world.trackColor;
    ctx.lineWidth = Math.max(1.5, ts * 0.045);
    ctx.lineCap = 'round';

    const drawnOrbits = new Set<string>();
    for (const obs of level.obstacles) {
      if (obs.kind === 'linear') {
        const ptA = evaluateObstaclePosition({ ...obs, speed: 0, phase: 0, mode: 'pingpong' }, 0);
        const ptB = evaluateObstaclePosition({ ...obs, speed: 0, phase: 0.5, mode: 'pingpong' }, 0);
        ctx.beginPath();
        ctx.moveTo(ox + ptA.x * ts, oy + ptA.y * ts);
        ctx.lineTo(ox + ptB.x * ts, oy + ptB.y * ts);
        ctx.stroke();
      } else if (obs.kind === 'orbit') {
        const key = `${obs.cx.toFixed(1)}-${obs.cy.toFixed(1)}-${obs.orbitRadius.toFixed(2)}`;
        if (drawnOrbits.has(key)) continue;
        drawnOrbits.add(key);
        ctx.beginPath();
        ctx.arc(ox + obs.cx * ts, oy + obs.cy * ts, obs.orbitRadius * ts, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Unified parametric trace respects obs.angle for ellipse, figure8, lissajous, pendulum, square, diamond, spiral, rosette
        const key = `${obs.kind}-${obs.cx.toFixed(1)}-${obs.cy.toFixed(1)}-${obs.rx.toFixed(1)}-${obs.ry.toFixed(1)}-${(obs.angle || 0).toFixed(2)}-${obs.kind === 'rosette' ? obs.petals || 0 : 0}`;
        if (drawnOrbits.has(key)) continue;
        drawnOrbits.add(key);
        const period = Math.abs(obs.speed) > 0.001 ? 1 / Math.abs(obs.speed) : 1;
        const steps = 60;
        ctx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const tSample = (s / steps) * period * (obs.kind === 'spiral' ? 2 : 1);
          const pt = evaluateObstaclePosition({ ...obs, phase: 0 }, tSample);
          const px = ox + pt.x * ts;
          const py = oy + pt.y * ts;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 6b. Floor-layer Physical Traps (spike plates, recessed saw rails, flame burner grates)
  if (level.traps && level.traps.length > 0) {
    for (const trap of level.traps) {
      drawTrapFloorLayer(ctx, trap, ox, oy, ts, timeSec);
    }
  }

  // 7. Recessed 24k Gold Coin Medallions
  for (const coin of showCoins ? level.coins : []) {
    if (collectedCoins.has(coin.id)) continue;
    const cx = ox + coin.x * ts;
    const cy = oy + coin.y * ts;
    const bob = Math.sin(timeSec * 3.8 + coin.x + coin.y) * ts * 0.035;
    const r = ts * 0.21;

    ctx.save();
    // Recessed floor shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.14, cy + r * 0.22, r * 0.96, r * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outer bronze/dark gold rim
    ctx.fillStyle = world.coinEdge;
    ctx.beginPath();
    ctx.arc(cx, cy + bob, r, 0, Math.PI * 2);
    ctx.fill();

    // Inner gleaming gold disc
    const coinGrad = ctx.createRadialGradient(
      cx - r * 0.3,
      cy + bob - r * 0.32,
      r * 0.08,
      cx,
      cy + bob,
      r * 0.9
    );
    coinGrad.addColorStop(0, world.coinHighlight);
    coinGrad.addColorStop(0.55, world.coinFill);
    coinGrad.addColorStop(1, world.coinEdge);
    ctx.fillStyle = coinGrad;
    ctx.beginPath();
    ctx.arc(cx, cy + bob, r * 0.82, 0, Math.PI * 2);
    ctx.fill();

    // Subtle crisp inner milled ring
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy + bob, r * 0.56, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating specular glint dot
    const glintA = timeSec * 2.2 + coin.x;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(glintA) * r * 0.34, cy + bob + Math.sin(glintA) * r * 0.28, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 8. Remote Multiplayer Opponent Cubes (underneath local player for clarity)
  if (remotePlayers && remotePlayers.length > 0) {
    for (const rp of remotePlayers) {
      if (rp.id === localPlayerId) continue;
      renderPlayerCube(
        ctx,
        ox + rp.x * ts,
        oy + rp.y * ts,
        player.halfSize * 2 * ts,
        rp.color,
        0,
        0,
        0.78,
        rp.name,
        rp.finished
      );
    }
  }

  // 9. Local Player Enameled Steel Cube
  if (player.alive || player.deathAlpha > 0) {
    renderPlayerCube(
      ctx,
      ox + player.x * ts,
      oy + player.y * ts,
      player.halfSize * 2 * ts,
      player.color,
      player.vx,
      player.vy,
      player.alive ? 1 : player.deathAlpha
    );
  }

  // 10. Coordinated Metallic Hazards (1,000 types: 10 realistic shapes × 10 finishes × 10 motions)
  for (const obs of level.obstacles) {
    const pos = evaluateObstaclePosition(obs, timeSec);
    const sx = ox + pos.x * ts;
    const sy = oy + pos.y * ts;
    const r = obs.radius * ts;
    const typeDef = getObstacleTypeById(obs.typeId);
    const palette = obs.typeId && obs.typeId > 1 ? typeDef.finish : {
      core: world.orbCore,
      mid: world.orbMid,
      dark: world.orbDark,
      rim: world.orbRim,
    };

    drawObstacleShape(
      ctx,
      sx,
      sy,
      r,
      typeDef.shape,
      palette,
      (obs.angle || 0) + timeSec * typeDef.spinRate
    );
  }

  // 11. Center Hub Pins for Pinwheel Orbits
  const hubsDrawn = new Set<string>();
  for (const obs of level.obstacles) {
    if (obs.kind !== 'orbit' || !obs.showArm) continue;
    const key = `${obs.cx.toFixed(1)}-${obs.cy.toFixed(1)}`;
    if (hubsDrawn.has(key)) continue;
    hubsDrawn.add(key);
    const hx = ox + obs.cx * ts;
    const hy = oy + obs.cy * ts;
    const hr = ts * 0.13;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.arc(hx + 2, hy + 2, hr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = world.boardFrameHighlight;
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = world.wallSide;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // 11b. Upper-layer Physical Traps (laser beams, turret guns & bullets, buzzsaws, hydraulic crushers, flame jets, tesla arcs)
  if (level.traps && level.traps.length > 0) {
    for (const trap of level.traps) {
      drawTrapUpperLayer(ctx, trap, ox, oy, ts, timeSec);
    }
  }

  // 12. Particles (coin sparks, checkpoint chime burst, hit shatter)
  for (const pt of particles) {
    const ratio = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = ratio;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(ox + pt.x * ts, oy + pt.y * ts, pt.size * (0.4 + 0.6 * ratio), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 13. Subtle crimson impact flash on collision
  if (flashAlpha > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(214, 51, 61, ${flashAlpha * 0.28})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  return layout;
}

function buildShapePath(ctx: CanvasRenderingContext2D, shape: ObstacleShape, r: number): void {
  ctx.beginPath();
  if (shape === 'sphere') {
    ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
  } else if (shape === 'octa') {
    const pts = 8;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const rad = i % 2 === 0 ? r * 1.02 : r * 0.78;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
  } else if (shape === 'blade') {
    const teeth = 10;
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? r * 1.06 : r * 0.7;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
  } else if (shape === 'cube') {
    const s = r * 0.8;
    const rr = r * 0.16;
    ctx.moveTo(-s + rr, -s);
    ctx.arcTo(s, -s, s, s, rr);
    ctx.arcTo(s, s, -s, s, rr);
    ctx.arcTo(-s, s, -s, -s, rr);
    ctx.arcTo(-s, -s, s, -s, rr);
    ctx.closePath();
  } else if (shape === 'spike') {
    const spikes = 8;
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? r * 1.1 : r * 0.62;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
  } else if (shape === 'hex') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  } else if (shape === 'prism') {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r * 1.08, Math.sin(a) * r * 1.08);
      else ctx.lineTo(Math.cos(a) * r * 1.08, Math.sin(a) * r * 1.08);
    }
    ctx.closePath();
  } else if (shape === 'capsule') {
    const w = r * 1.05;
    const h = r * 0.6;
    ctx.moveTo(-w + h, -h);
    ctx.lineTo(w - h, -h);
    ctx.arc(w - h, 0, h, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(-w + h, h);
    ctx.arc(-w + h, 0, h, Math.PI / 2, -Math.PI / 2);
    ctx.closePath();
  } else if (shape === 'star') {
    const pts = 4;
    for (let i = 0; i < pts * 2; i++) {
      const a = (i / (pts * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? r * 1.12 : r * 0.42;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
  } else {
    // ring
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
  }
}

export function drawObstacleShape(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  r: number,
  shape: ObstacleShape,
  palette: { core: string; mid: string; dark: string; rim: string },
  angle: number
): void {
  // Grounded shadow
  ctx.save();
  ctx.translate(sx + r * 0.24, sy + r * 0.3);
  ctx.rotate(angle);
  buildShapePath(ctx, shape, r);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.fill();
  ctx.restore();

  // Main metallic body
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(angle);

  const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.08, 0, 0, r * 1.05);
  grad.addColorStop(0, palette.rim);
  grad.addColorStop(0.32, palette.core);
  grad.addColorStop(0.72, palette.mid);
  grad.addColorStop(1, palette.dark);

  buildShapePath(ctx, shape, r);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(6, 10, 18, 0.85)';
  ctx.lineWidth = Math.max(1.2, r * 0.12);
  ctx.stroke();

  if (shape === 'ring') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10, 14, 22, 0.82)';
    ctx.fill();
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.stroke();
  } else if (shape === 'blade') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = Math.max(1, r * 0.07);
    ctx.stroke();
  } else if (shape === 'sphere') {
    // crisp studio specular highlight unrotated in world space
    ctx.restore();
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, -r * 0.32, r * 0.22, r * 0.14, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Faceted specular dot for non-sphere shapes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.beginPath();
  ctx.arc(-r * 0.18, -r * 0.2, r * 0.13, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawZoneEmblem(
  ctx: CanvasRenderingContext2D,
  level: LevelData,
  tileType: number,
  text: string,
  color: string,
  ox: number,
  oy: number,
  ts: number
): void {
  let minC = Infinity, maxC = -1, minR = Infinity, maxR = -1;
  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      if (level.grid[r][c] === tileType) {
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
      }
    }
  }
  if (maxC < minC) return;
  const cx = ox + ((minC + maxC + 1) / 2) * ts;
  const cy = oy + (minR + 0.34) * ts;
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.62;
  ctx.font = `600 ${Math.max(9, Math.floor(ts * 0.22))}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy);
  ctx.restore();
}
