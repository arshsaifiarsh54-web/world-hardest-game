import { getObstacleTypeById } from './obstacles';
import type { CoinDef, DifficultyTier, LevelData, ObstacleDef, TileType, TrapDef } from './types';
import { getStageInWorld, getWorldById, getWorldIdForLevel } from './worlds';

/**
 * Shared deterministic obstacle evaluator used identically by:
 * - Single-player engine
 * - Multiplayer clients (synced to room serverEpochMs)
 * - Custom level creator live preview
 */
function rotateAround(x: number, y: number, cx: number, cy: number, angle?: number): { x: number; y: number } {
  if (!angle) return { x, y };
  const dx = x - cx;
  const dy = y - cy;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    x: cx + dx * c - dy * s,
    y: cy + dx * s + dy * c,
  };
}

export function evaluateObstaclePosition(obs: ObstacleDef, timeSec: number): { x: number; y: number } {
  if (obs.kind === 'linear') {
    const rawPhase = ((timeSec * obs.speed + obs.phase) % 1 + 1) % 1;
    const t = obs.mode === 'pingpong'
      ? (rawPhase < 0.5 ? rawPhase * 2 : (1 - rawPhase) * 2)
      : 0.5 - 0.5 * Math.cos(rawPhase * Math.PI * 2);
    const px = obs.x1 + (obs.x2 - obs.x1) * t;
    const py = obs.y1 + (obs.y2 - obs.y1) * t;
    return rotateAround(px, py, (obs.x1 + obs.x2) / 2, (obs.y1 + obs.y2) / 2, obs.angle);
  }

  if (obs.kind === 'orbit') {
    const angle = obs.phase + (obs.angle || 0) + timeSec * obs.speed * Math.PI * 2;
    return {
      x: obs.cx + Math.cos(angle) * obs.orbitRadius,
      y: obs.cy + Math.sin(angle) * obs.orbitRadius,
    };
  }

  if (obs.kind === 'ellipse') {
    const angle = obs.phase + timeSec * obs.speed * Math.PI * 2;
    return rotateAround(
      obs.cx + Math.cos(angle) * obs.rx,
      obs.cy + Math.sin(angle) * obs.ry,
      obs.cx,
      obs.cy,
      obs.angle
    );
  }

  if (obs.kind === 'figure8') {
    const angle = obs.phase + timeSec * obs.speed * Math.PI * 2;
    return rotateAround(
      obs.cx + Math.sin(angle) * obs.rx,
      obs.cy + Math.sin(angle * 2) * obs.ry,
      obs.cx,
      obs.cy,
      obs.angle
    );
  }

  if (obs.kind === 'lissajous') {
    const a = obs.phase + timeSec * obs.speed * Math.PI * 2;
    return rotateAround(
      obs.cx + Math.sin(a * 3) * obs.rx,
      obs.cy + Math.sin(a * 2) * obs.ry,
      obs.cx,
      obs.cy,
      obs.angle
    );
  }

  if (obs.kind === 'pendulum') {
    const a = obs.phase + timeSec * obs.speed * Math.PI * 2;
    const swing = Math.sin(a) * 1.15;
    return rotateAround(
      obs.cx + Math.sin(swing) * obs.rx,
      obs.cy - Math.cos(swing * 0.65) * obs.ry * 0.25 + Math.cos(swing) * obs.ry,
      obs.cx,
      obs.cy,
      obs.angle
    );
  }

  if (obs.kind === 'square') {
    const t = (((timeSec * obs.speed + obs.phase / (Math.PI * 2)) % 1) + 1) % 1;
    const seg = t * 4;
    let px = obs.cx;
    let py = obs.cy;
    if (seg < 1) { px = obs.cx - obs.rx + seg * 2 * obs.rx; py = obs.cy - obs.ry; }
    else if (seg < 2) { px = obs.cx + obs.rx; py = obs.cy - obs.ry + (seg - 1) * 2 * obs.ry; }
    else if (seg < 3) { px = obs.cx + obs.rx - (seg - 2) * 2 * obs.rx; py = obs.cy + obs.ry; }
    else { px = obs.cx - obs.rx; py = obs.cy + obs.ry - (seg - 3) * 2 * obs.ry; }
    return rotateAround(px, py, obs.cx, obs.cy, obs.angle);
  }

  if (obs.kind === 'diamond') {
    const t = (((timeSec * obs.speed + obs.phase / (Math.PI * 2)) % 1) + 1) % 1;
    const seg = t * 4;
    let px = obs.cx;
    let py = obs.cy;
    if (seg < 1) { px = obs.cx + seg * obs.rx; py = obs.cy - obs.ry + seg * obs.ry; }
    else if (seg < 2) { const f = seg - 1; px = obs.cx + obs.rx - f * obs.rx; py = obs.cy + f * obs.ry; }
    else if (seg < 3) { const f = seg - 2; px = obs.cx - f * obs.rx; py = obs.cy + obs.ry - f * obs.ry; }
    else { const f = seg - 3; px = obs.cx - obs.rx + f * obs.rx; py = obs.cy - f * obs.ry; }
    return rotateAround(px, py, obs.cx, obs.cy, obs.angle);
  }

  if (obs.kind === 'spiral') {
    const a = obs.phase + timeSec * obs.speed * Math.PI * 2;
    const breath = 0.56 + 0.44 * Math.sin(a * 0.5);
    return rotateAround(
      obs.cx + Math.cos(a) * obs.rx * breath,
      obs.cy + Math.sin(a) * obs.ry * breath,
      obs.cx,
      obs.cy,
      obs.angle
    );
  }

  const k = obs.petals || 4;
  const a = obs.phase + timeSec * obs.speed * Math.PI * 2;
  const rScale = 0.6 + 0.4 * Math.cos(k * a);
  return rotateAround(
    obs.cx + Math.cos(a) * obs.rx * rScale,
    obs.cy + Math.sin(a) * obs.ry * rScale,
    obs.cx,
    obs.cy,
    obs.angle
  );
}

// Fast deterministic PRNG (Mulberry32)
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function emptyGrid(cols: number, rows: number): TileType[][] {
  return Array.from({ length: rows }, () => Array<TileType>(cols).fill(0));
}

function fillRect(grid: TileType[][], x1: number, y1: number, x2: number, y2: number, tile: TileType): void {
  const rows = grid.length;
  const cols = grid[0].length;
  for (let r = Math.max(0, y1); r <= Math.min(rows - 1, y2); r++) {
    for (let c = Math.max(0, x1); c <= Math.min(cols - 1, x2); c++) {
      grid[r][c] = tile;
    }
  }
}

// Compute flood-fill reachable walkable tiles from spawn so every coin & goal is GUARANTEED reachable
function getReachableFloorSet(grid: TileType[][], sx: number, sy: number): Set<string> {
  const rows = grid.length;
  const cols = grid[0].length;
  const visited = new Set<string>();
  const q: Array<[number, number]> = [[Math.floor(sx), Math.floor(sy)]];
  while (q.length > 0) {
    const [c, r] = q.shift()!;
    const key = `${c},${r}`;
    if (visited.has(key)) continue;
    if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
    if (grid[r][c] === 0) continue;
    visited.add(key);
    q.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
  }
  return visited;
}

const STAGE_NOUNS = [
  'Crucible', 'Gauntlet', 'Sanctum', 'Citadel', 'Bastion',
  'Labyrinth', 'Foundry', 'Vault', 'Corridor', 'Monolith',
  'Cathedral', 'Conduit', 'Reliquary', 'Rampart', 'Atrium',
  'Spire', 'Lockgate', 'Bunker', 'Tribunal', 'Abyss',
];

const STAGE_ADJECTIVES = [
  'Razor', 'Shattered', 'Twin', 'Iron', 'Crimson',
  'Relentless', 'Obsidian', 'Gilded', 'Severed', 'Crossfire',
  'Vortex', 'Searing', 'Fractured', 'Clockwork', 'Voltage',
  'Merciless', 'Mirrored', 'Blind', 'Silent', 'Sovereign',
];

interface DifficultyProfile {
  label: string;
  baseDiff: number;
  speedMult: number;
  trapDensity: number;
  cycleMult: number;
  warnSec: number;
  gunRateMult: number;
  bulletMult: number;
  minCoins: number;
  maxCoins: number;
  sentryLayer: boolean;
  onRatioBoost: number;
}

export const DIFFICULTY_PROFILES: Record<DifficultyTier, DifficultyProfile> = {
  easy: {
    label: 'Easy',
    baseDiff: 0.05,
    speedMult: 0.52,
    trapDensity: 0.35,
    cycleMult: 1.55,
    warnSec: 1.05,
    gunRateMult: 1.85,
    bulletMult: 0.62,
    minCoins: 2,
    maxCoins: 3,
    sentryLayer: false,
    onRatioBoost: -0.14,
  },
  medium: {
    label: 'Medium',
    baseDiff: 0.25,
    speedMult: 0.78,
    trapDensity: 0.62,
    cycleMult: 1.25,
    warnSec: 0.85,
    gunRateMult: 1.35,
    bulletMult: 0.82,
    minCoins: 3,
    maxCoins: 4,
    sentryLayer: true,
    onRatioBoost: -0.06,
  },
  hard: {
    label: 'Hard',
    baseDiff: 0.48,
    speedMult: 1.0,
    trapDensity: 0.88,
    cycleMult: 1.0,
    warnSec: 0.68,
    gunRateMult: 1.0,
    bulletMult: 1.0,
    minCoins: 4,
    maxCoins: 6,
    sentryLayer: true,
    onRatioBoost: 0,
  },
  extreme: {
    label: 'Extreme',
    baseDiff: 0.72,
    speedMult: 1.22,
    trapDensity: 1.08,
    cycleMult: 0.84,
    warnSec: 0.54,
    gunRateMult: 0.82,
    bulletMult: 1.18,
    minCoins: 5,
    maxCoins: 8,
    sentryLayer: true,
    onRatioBoost: 0.05,
  },
  nightmare: {
    label: 'Nightmare',
    baseDiff: 0.9,
    speedMult: 1.44,
    trapDensity: 1.25,
    cycleMult: 0.72,
    warnSec: 0.44,
    gunRateMult: 0.68,
    bulletMult: 1.35,
    minCoins: 6,
    maxCoins: 9,
    sentryLayer: true,
    onRatioBoost: 0.1,
  },
  impossible: {
    label: 'Impossible',
    baseDiff: 1.05,
    speedMult: 1.68,
    trapDensity: 1.4,
    cycleMult: 0.62,
    warnSec: 0.36,
    gunRateMult: 0.58,
    bulletMult: 1.5,
    minCoins: 7,
    maxCoins: 10,
    sentryLayer: true,
    onRatioBoost: 0.14,
  },
};

function difficultyLabel(difficulty: DifficultyTier, num: number): string {
  const base = DIFFICULTY_PROFILES[difficulty].label;
  return num > 1000 ? `${base} · Endless` : base;
}

/**
 * Generates 16 genuinely distinct architectural floor topologies so consecutive levels NEVER repeat silhouettes!
 */
function buildTopology(
  topoIndex: number,
  cols: number,
  rows: number,
  rng: () => number
): { grid: TileType[][]; spawn: { x: number; y: number }; label: string } {
  const grid = emptyGrid(cols, rows);
  const midC = Math.floor(cols / 2);
  const midR = Math.floor(rows / 2);

  // Base Start & Goal sanctuaries varied per topology
  const invertStart = topoIndex % 5 === 2;
  const startTop = invertStart ? 2 : 3;
  const startBot = invertStart ? 6 : rows - 4;
  const goalTop = invertStart ? rows - 7 : 3;
  const goalBot = invertStart ? rows - 3 : rows - 4;

  fillRect(grid, 1, startTop, 3, startBot, 2);
  fillRect(grid, cols - 4, goalTop, cols - 2, goalBot, 3);
  const spawn = { x: 2.5, y: Math.floor((startTop + startBot) / 2) + 0.5 };

  let label = 'Arena';

  switch (topoIndex) {
    case 0: {
      // Wide Crucible with staggered bulkhead choke walls (prevents straight wall-hugging!)
      fillRect(grid, 4, 2, cols - 5, rows - 3, 1);
      fillRect(grid, 8, 2, 8, midR + 1, 0);
      fillRect(grid, midC, midR - 1, midC, rows - 3, 0);
      fillRect(grid, cols - 9, 2, cols - 9, midR + 1, 0);
      label = 'Bulkhead Crucible';
      break;
    }
    case 1: {
      // Narrow Zigzag Slalom with 4 vertical chambers
      fillRect(grid, 4, 1, cols - 5, rows - 2, 1);
      fillRect(grid, 7, 1, 7, rows - 5, 0);
      fillRect(grid, 12, 4, 12, rows - 2, 0);
      fillRect(grid, 17, 1, 17, rows - 5, 0);
      fillRect(grid, 21, 4, 21, rows - 2, 0);
      grid[midR][14] = 4; // Tiny checkpoint island
      label = 'Zigzag Slalom';
      break;
    }
    case 2: {
      // Split Dual-Wing Parallel Tunnels (upper & lower lanes separated by thick spine)
      fillRect(grid, 4, 1, cols - 5, rows - 2, 1);
      fillRect(grid, 6, midR - 1, cols - 7, midR + 1, 0);
      // Open narrow vertical crossover shafts
      fillRect(grid, 10, midR - 1, 11, midR + 1, 1);
      fillRect(grid, cols - 12, midR - 1, cols - 11, midR + 1, 1);
      grid[midR][midC] = 4;
      grid[midR - 1][midC] = 1;
      grid[midR + 1][midC] = 1;
      label = 'Twin Tunnels';
      break;
    }
    case 3: {
      // Central Monolith Fortress Ring
      fillRect(grid, 4, 1, cols - 5, rows - 2, 1);
      fillRect(grid, midC - 4, midR - 2, midC + 4, midR + 2, 0);
      // Carve narrow inner sanctum hole reachable through top/bottom gates
      fillRect(grid, midC - 2, midR - 1, midC + 2, midR + 1, 1);
      grid[midR - 2][midC] = 1;
      grid[midR + 2][midC] = 1;
      label = 'Monolith Ring';
      break;
    }
    case 4: {
      // Comb-Tooth Alcove Maze (coins hidden deep inside deadly teeth!)
      fillRect(grid, 4, 2, cols - 5, rows - 3, 1);
      for (let c = 6; c <= cols - 7; c += 4) {
        fillRect(grid, c, 2, c, 4, 0);
        fillRect(grid, c + 2, rows - 5, c + 2, rows - 3, 0);
      }
      label = 'Comb-Tooth Maze';
      break;
    }
    case 5: {
      // Double-Choke Hourglass Arena
      fillRect(grid, 4, 1, cols - 5, rows - 2, 1);
      fillRect(grid, midC - 2, 1, midC + 2, 3, 0);
      fillRect(grid, midC - 2, rows - 4, midC + 2, rows - 2, 0);
      fillRect(grid, 7, 1, 8, 2, 0);
      fillRect(grid, 7, rows - 3, 8, rows - 2, 0);
      fillRect(grid, cols - 9, 1, cols - 8, 2, 0);
      fillRect(grid, cols - 9, rows - 3, cols - 8, rows - 2, 0);
      label = 'Hourglass Choke';
      break;
    }
    case 6: {
      // Cross-Shaped Cathedral Plaza
      fillRect(grid, 4, midR - 3, cols - 5, midR + 3, 1);
      fillRect(grid, 8, 1, cols - 9, rows - 2, 1);
      // Four symmetrical buttress pillars
      grid[midR - 2][midC - 4] = 0;
      grid[midR + 2][midC - 4] = 0;
      grid[midR - 2][midC + 4] = 0;
      grid[midR + 2][midC + 4] = 0;
      label = 'Cathedral Cross';
      break;
    }
    case 7: {
      // Asymmetric Pillar Bunker Grid (dense cover pillars with lethal crossfire!)
      fillRect(grid, 4, 1, cols - 5, rows - 2, 1);
      for (let r = 3; r <= rows - 4; r += 3) {
        for (let c = 6; c <= cols - 7; c += 3) {
          if (rng() > 0.25) {
            grid[r][c] = 0;
          }
        }
      }
      label = 'Pillar Bunker';
      break;
    }
    case 8: {
      // Three-Bay Airlock Fortress
      fillRect(grid, 4, 2, cols - 5, rows - 3, 1);
      fillRect(grid, 10, 2, 10, rows - 3, 0);
      fillRect(grid, 17, 2, 17, rows - 3, 0);
      // Narrow alternating doorways forcing diagonal crossings
      grid[3][10] = 1; grid[4][10] = 1;
      grid[rows - 5][10] = 1; grid[rows - 4][10] = 1;
      grid[midR][17] = 1; grid[midR + 1][17] = 1;
      grid[midR][13] = 4;
      label = 'Three-Bay Airlock';
      break;
    }
    case 9: {
      // Spiral Vault Labyrinth
      fillRect(grid, 4, 1, cols - 5, rows - 2, 1);
      fillRect(grid, 6, 3, cols - 7, 3, 0);
      fillRect(grid, cols - 7, 3, cols - 7, rows - 4, 0);
      fillRect(grid, 8, rows - 4, cols - 7, rows - 4, 0);
      fillRect(grid, 8, 5, 8, rows - 4, 0);
      // Open exit breach on right inner edge
      grid[5][cols - 7] = 1;
      grid[midR][6] = 1;
      label = 'Spiral Vault';
      break;
    }
    case 10: {
      // Diamond Island Moat
      fillRect(grid, 4, 1, cols - 5, rows - 2, 1);
      for (let r = 1; r < rows - 1; r++) {
        for (let c = 4; c < cols - 4; c++) {
          const dist = Math.abs(c - midC) + Math.abs(r - midR) * 1.4;
          if (dist < 2.2) grid[r][c] = 0;
        }
      }
      label = 'Diamond Moat';
      break;
    }
    case 11: {
      // Stepped Switchback Canyon
      fillRect(grid, 4, 1, 9, rows - 4, 1);
      fillRect(grid, 8, 3, 14, rows - 2, 1);
      fillRect(grid, 13, 1, 19, rows - 4, 1);
      fillRect(grid, 18, 3, cols - 5, rows - 2, 1);
      grid[midR][13] = 4;
      label = 'Switchback Canyon';
      break;
    }
    case 12: {
      // Four-Quadrant Vault (4 guarded mini-rooms sharing tight central junction)
      fillRect(grid, 4, 1, cols - 5, rows - 2, 1);
      fillRect(grid, midC, 1, midC, rows - 2, 0);
      fillRect(grid, 4, midR, cols - 5, midR, 0);
      // Central cross gates
      fillRect(grid, midC - 1, midR - 1, midC + 1, midR + 1, 1);
      grid[3][midC] = 1;
      grid[rows - 4][midC] = 1;
      grid[midR][7] = 1;
      grid[midR][cols - 8] = 1;
      label = 'Four-Quadrant Vault';
      break;
    }
    case 13: {
      // Diagonal Shear Trench
      fillRect(grid, 4, 1, cols - 5, rows - 2, 1);
      for (let i = 0; i < 6; i++) {
        const c1 = 7 + i * 2;
        const r1 = 2 + i;
        if (r1 < rows - 2 && c1 < cols - 5) grid[r1][c1] = 0;
        const c2 = cols - 8 - i * 2;
        if (r1 < rows - 2 && c2 >= 5) grid[r1][c2] = 0;
      }
      label = 'Diagonal Trench';
      break;
    }
    case 14: {
      // Twin Courtyard Fortress
      fillRect(grid, 4, 2, 12, rows - 3, 1);
      fillRect(grid, 15, 2, cols - 5, rows - 3, 1);
      // Two narrow killer bridges connecting left & right courtyards
      fillRect(grid, 12, 3, 15, 4, 1);
      fillRect(grid, 12, rows - 5, 15, rows - 4, 1);
      // Pillars inside each courtyard
      grid[midR][8] = 0;
      grid[midR][19] = 0;
      label = 'Twin Courtyards';
      break;
    }
    default: {
      // Grand Obsidian Keystone Crucible (massive open boss arena with symmetrical shields)
      fillRect(grid, 4, 1, cols - 5, rows - 2, 1);
      fillRect(grid, 7, midR - 1, 7, midR + 1, 0);
      fillRect(grid, cols - 8, midR - 1, cols - 8, midR + 1, 0);
      grid[3][midC] = 0;
      grid[rows - 4][midC] = 0;
      grid[midR][midC] = 4;
      label = 'Keystone Crucible';
      break;
    }
  }

  // Guarantee start & goal sanctuaries stay cleanly connected to the floor
  for (let r = startTop; r <= startBot; r++) {
    grid[r][4] = 1;
  }
  for (let r = goalTop; r <= goalBot; r++) {
    grid[r][cols - 5] = 1;
  }

  // Remove any accidental disconnected pockets by turning unreachable cells into wall
  const reachable = getReachableFloorSet(grid, spawn.x, spawn.y);
  // Ensure goal is connected via direct horizontal tunnel if random pillar blocked it
  let goalConnected = false;
  for (let r = goalTop; r <= goalBot; r++) {
    if (reachable.has(`${cols - 4},${r}`) || reachable.has(`${cols - 5},${r}`)) {
      goalConnected = true;
      break;
    }
  }
  if (!goalConnected) {
    fillRect(grid, 4, midR, cols - 5, midR, 1);
  }

  return { grid, spawn, label };
}

/**
 * Generates a unique, difficulty-scaled level for ANY positive integer level number (1 .. Infinity).
 */
function buildBrutalLevel(levelNumber: number, difficulty: DifficultyTier = 'hard'): LevelData {
  const safeNum = Math.max(1, Math.floor(levelNumber) || 1);
  const profile = DIFFICULTY_PROFILES[difficulty];
  const worldId = getWorldIdForLevel(safeNum);
  const stage = getStageInWorld(safeNum);
  const world = getWorldById(worldId);

  // Unique seed per level + difficulty variation ensures zero repetition across infinite levels
  const diffSalt = { easy: 11, medium: 23, hard: 37, extreme: 53, nightmare: 71, impossible: 97 }[difficulty];
  const rng = mulberry32((safeNum * 104729 + worldId * 7919 + diffSalt * 1301 + 4241) >>> 0);

  // Spacious arena dimensions (26–28 cols × 13–14 rows)
  const cols = 26 + ((safeNum * 3) % 3); // 26, 27, or 28
  const rows = 13 + (safeNum % 2 === 0 ? 1 : 0); // 13 or 14
  const midC = cols / 2;
  const midR = rows / 2;

  // Cycle through all 16 distinct topologies using a coprime stride so neighbors are always distinct
  const topoIndex = ((safeNum - 1) * 5 + Math.floor((safeNum - 1) / 16) * 3) % 16;
  const { grid, spawn, label } = buildTopology(topoIndex, cols, rows, rng);
  const reachable = getReachableFloorSet(grid, spawn.x, spawn.y);

  // Combine chosen DifficultyTier with subtle progressive endless ramp for level 1..∞
  const stageProgress = Math.min(0.35, ((safeNum - 1) % 200) / 570);
  const endlessBoost = Math.min(0.45, Math.max(0, (safeNum - 200) / 2500));
  const diff = Math.max(0.02, Math.min(1.35, profile.baseDiff + stageProgress * 0.45 + endlessBoost * 0.45));
  const baseSpeed = (0.58 + diff * 0.48 + rng() * 0.12) * profile.speedMult;
  const primaryTypeId = ((safeNum - 1) % 1000) + 1;
  const secondaryTypeId = ((safeNum * 37 + 111) % 1000) + 1;
  const tertiaryTypeId = ((safeNum * 73 + 523) % 1000) + 1;

  const obstacles: ObstacleDef[] = [];
  const traps: TrapDef[] = [];
  const coins: CoinDef[] = [];

  // ── Layer 1: Dense Coordinated Primary Hazard Wave ────────────────────────
  const patternA = (levelNumber * 7 + topoIndex) % 8;

  if (patternA === 0) {
    // Tightly packed horizontal counter-sweeping gauntlet (NO empty lanes!)
    const rowCount = Math.min(rows - 4, 7 + Math.floor(diff * 3));
    for (let i = 0; i < rowCount; i++) {
      const y = 2.0 + ((i + 0.5) / rowCount) * (rows - 4);
      const rev = i % 2 === 1;
      obstacles.push({
        id: `pA-${levelNumber}-${i}`,
        typeId: primaryTypeId,
        kind: 'linear',
        x1: rev ? cols - 4.8 : 4.8,
        y1: y,
        x2: rev ? 4.8 : cols - 4.8,
        y2: y,
        speed: baseSpeed * (0.85 + (i % 3) * 0.08),
        phase: (i * 0.17 + rng() * 0.1) % 1,
        radius: 0.25,
        mode: 'pingpong',
      });
    }
  } else if (patternA === 1) {
    // Rapid alternating vertical guillotine curtains (tight 1.5–2 tile spacing!)
    const step = diff > 0.35 ? 1.5 : 2;
    let idx = 0;
    for (let x = 5.5; x <= cols - 5.5; x += step) {
      const fromTop = idx % 2 === 0;
      obstacles.push({
        id: `pA-${levelNumber}-${idx}`,
        typeId: primaryTypeId,
        kind: 'linear',
        x1: x,
        y1: fromTop ? 1.8 : rows - 1.8,
        x2: x,
        y2: fromTop ? rows - 1.8 : 1.8,
        speed: baseSpeed * 0.96,
        phase: (idx * (0.11 + rng() * 0.09)) % 1,
        radius: 0.24,
        mode: rng() > 0.5 ? 'sine' : 'pingpong',
      });
      idx++;
    }
  } else if (patternA === 2) {
    // Heavy multi-arm sweeping pinwheel blades spanning full arena height
    const arms = 4 + (diff > 0.4 ? 1 : 0);
    const rings = 4 + (diff > 0.65 ? 1 : 0);
    const rotSpeed = (rng() > 0.5 ? 1 : -1) * (0.28 + diff * 0.22);
    for (let a = 0; a < arms; a++) {
      const ph = (a * Math.PI * 2) / arms;
      for (let r = 1; r <= rings; r++) {
        obstacles.push({
          id: `pA-${levelNumber}-${a}-${r}`,
          typeId: r % 2 === 0 ? secondaryTypeId : primaryTypeId,
          kind: 'orbit',
          cx: midC,
          cy: midR,
          orbitRadius: r * (4.3 / rings),
          speed: rotSpeed,
          phase: ph,
          radius: 0.23,
          showArm: r === rings,
        });
      }
    }
  } else if (patternA === 3) {
    // Triple counter-rotating orbital shredder hubs across the whole floor
    const hubs = [
      { cx: 7.5, cy: midR, dir: 1 },
      { cx: midC, cy: midR, dir: -1 },
      { cx: cols - 7.5, cy: midR, dir: 1 },
    ];
    const perHub = 4 + Math.floor(diff * 3);
    hubs.forEach((h, hIdx) => {
      for (let i = 0; i < perHub; i++) {
        obstacles.push({
          id: `pA-${levelNumber}-h${hIdx}-${i}`,
          typeId: hIdx === 1 ? secondaryTypeId : primaryTypeId,
          kind: 'orbit',
          cx: h.cx,
          cy: h.cy,
          orbitRadius: 2.9 + (hIdx === 1 ? 0.6 : 0),
          speed: (0.31 + diff * 0.22) * h.dir,
          phase: (i * Math.PI * 2) / perHub,
          radius: 0.23,
          showArm: i === 0,
        });
      }
    });
  } else if (patternA === 4) {
    // Double counter-flowing elliptical race rings (fast & merciless!)
    const racers = 10 + Math.floor(diff * 8);
    const spd = 0.24 + diff * 0.18;
    for (let i = 0; i < racers; i++) {
      obstacles.push({
        id: `pA-${levelNumber}-e1-${i}`,
        typeId: primaryTypeId,
        kind: 'ellipse',
        cx: midC,
        cy: midR,
        rx: cols * 0.31,
        ry: rows * 0.32,
        speed: spd,
        phase: (i * Math.PI * 2) / racers,
        radius: 0.23,
      });
      if (i % 2 === 0) {
        obstacles.push({
          id: `pA-${levelNumber}-e2-${i}`,
          typeId: secondaryTypeId,
          kind: 'ellipse',
          cx: midC,
          cy: midR,
          rx: cols * 0.21,
          ry: rows * 0.21,
          speed: -spd * 1.25,
          phase: (i * Math.PI * 2) / racers,
          radius: 0.22,
        });
      }
    }
  } else if (patternA === 5) {
    // Dense Lissajous + Figure-8 storm cloud
    const count = 8 + Math.floor(diff * 6);
    for (let i = 0; i < count; i++) {
      obstacles.push({
        id: `pA-${levelNumber}-f-${i}`,
        typeId: i % 2 === 0 ? primaryTypeId : secondaryTypeId,
        kind: i % 3 === 0 ? 'lissajous' : 'figure8',
        cx: midC,
        cy: midR,
        rx: cols * 0.29,
        ry: rows * 0.3,
        speed: 0.22 + diff * 0.16,
        phase: (i * Math.PI * 2) / count,
        radius: 0.23,
      });
    }
  } else if (patternA === 6) {
    // Breathing spiral & polar rosette vortex
    const count = 8 + Math.floor(diff * 6);
    for (let i = 0; i < count; i++) {
      obstacles.push({
        id: `pA-${levelNumber}-sp-${i}`,
        typeId: i % 2 === 0 ? primaryTypeId : secondaryTypeId,
        kind: i % 2 === 0 ? 'spiral' : 'rosette',
        cx: midC,
        cy: midR,
        rx: cols * 0.28,
        ry: rows * 0.31,
        speed: (0.24 + diff * 0.16) * (i % 2 === 0 ? 1 : -1),
        phase: (i * Math.PI * 2) / count,
        radius: 0.23,
        petals: 3 + (levelNumber % 4),
      });
    }
  } else {
    // Square & Diamond interlocking patrol grid
    const count = 8 + Math.floor(diff * 6);
    for (let i = 0; i < count; i++) {
      obstacles.push({
        id: `pA-${levelNumber}-sq-${i}`,
        typeId: i % 2 === 0 ? primaryTypeId : secondaryTypeId,
        kind: i % 2 === 0 ? 'square' : 'diamond',
        cx: midC,
        cy: midR,
        rx: cols * 0.27,
        ry: rows * 0.3,
        speed: (0.26 + diff * 0.18) * (i % 2 === 0 ? 1 : -1),
        phase: (i * Math.PI * 2) / count,
        radius: 0.23,
      });
    }
  }

  // ── Layer 2: Secondary Counter-Directional Sentries (scaled by difficulty tier) ──
  const patternB = (safeNum * 3 + 1) % 4;
  if (profile.sentryLayer && patternB === 0) {
    // Top & bottom border sweepers policing the outer walls!
    obstacles.push(
      { id: `pB-${safeNum}-t`, typeId: tertiaryTypeId, kind: 'linear', x1: 5, y1: 1.75, x2: cols - 5, y2: 1.75, speed: baseSpeed * 0.92, phase: 0, radius: 0.24, mode: 'pingpong' },
      { id: `pB-${safeNum}-b`, typeId: tertiaryTypeId, kind: 'linear', x1: cols - 5, y1: rows - 1.75, x2: 5, y2: rows - 1.75, speed: baseSpeed * 0.92, phase: 0.25, radius: 0.24, mode: 'pingpong' }
    );
  } else if (profile.sentryLayer && patternB === 1) {
    // Fast diagonal X-shear crossers
    obstacles.push(
      { id: `pB-${safeNum}-d1`, typeId: tertiaryTypeId, kind: 'linear', x1: 5, y1: 2, x2: cols - 5, y2: rows - 2, speed: baseSpeed * 0.88, phase: 0, radius: 0.25, mode: 'pingpong' },
      { id: `pB-${safeNum}-d2`, typeId: tertiaryTypeId, kind: 'linear', x1: 5, y1: rows - 2, x2: cols - 5, y2: 2, speed: baseSpeed * 0.88, phase: 0.5, radius: 0.25, mode: 'pingpong' },
      ...(difficulty === 'extreme' || difficulty === 'nightmare' || difficulty === 'impossible'
        ? [{ id: `pB-${safeNum}-d3`, typeId: tertiaryTypeId, kind: 'linear' as const, x1: cols - 5, y1: 2, x2: 5, y2: rows - 2, speed: baseSpeed * 0.88, phase: 0.25, radius: 0.25, mode: 'pingpong' as const }]
        : [])
    );
  } else if (profile.sentryLayer && patternB === 2) {
    // Guarding pendulums across the entrance & exit chokepoints
    obstacles.push(
      { id: `pB-${safeNum}-p1`, typeId: tertiaryTypeId, kind: 'pendulum', cx: 6.5, cy: midR - 1, rx: 1.9, ry: 2.9, speed: baseSpeed * 0.72, phase: 0, radius: 0.25 },
      { id: `pB-${safeNum}-p2`, typeId: tertiaryTypeId, kind: 'pendulum', cx: cols - 6.5, cy: midR - 1, rx: 1.9, ry: 2.9, speed: baseSpeed * 0.72, phase: Math.PI, radius: 0.25 }
    );
  } else if (profile.sentryLayer) {
    // Rapid left/right flanking vertical guards
    [5.0, cols - 5.0].forEach((x, idx) => {
      obstacles.push({
        id: `pB-${safeNum}-g${idx}`,
        typeId: tertiaryTypeId,
        kind: 'linear',
        x1: x, y1: 1.8, x2: x, y2: rows - 1.8,
        speed: baseSpeed * 1.12,
        phase: idx * 0.5,
        radius: 0.25,
        mode: 'pingpong',
      });
    });
  }

  // ── Layer 3: Physical Trap Battery scaled by DifficultyTier ──
  const floorCells: Array<{ c: number; r: number }> = [];
  for (let r = 2; r < rows - 2; r++) {
    for (let c = 5; c < cols - 5; c++) {
      if (grid[r][c] === 1 && reachable.has(`${c},${r}`)) {
        floorCells.push({ c, r });
      }
    }
  }

  // Difficulty-driven timing & projectile speed
  const cycleFast = Math.max(1.25, (3.0 - Math.min(1, diff) * 1.0) * profile.cycleMult);
  const gunRate = Math.max(0.45, (1.3 - Math.min(1, diff) * 0.5) * profile.gunRateMult);
  const bulletSpd = (7.2 + Math.min(1.2, diff) * 3.4) * profile.bulletMult;
  const clampedOn = (base: number) => Math.max(0.22, Math.min(0.62, base + profile.onRatioBoost));

  // 1) Laser beam gates
  const laserCount = Math.max(
    difficulty === 'easy' ? 1 : 2,
    Math.round((2 + (safeNum % 3 === 0 ? 1 : 0)) * profile.trapDensity)
  );
  const laserColors = ['#ef4444', '#38bdf8', '#a855f7', '#fb923c', '#22c55e'];
  for (let i = 0; i < laserCount; i++) {
    const col = Math.floor(6 + ((i + 0.5) / laserCount) * (cols - 12));
    traps.push({
      id: `t-las-${safeNum}-${i}`,
      trap: 'laser',
      x1: col + 0.5,
      y1: 1.6,
      x2: col + 0.5,
      y2: rows - 1.6,
      cycleSec: cycleFast * (0.95 + (i % 2) * 0.15),
      onRatio: clampedOn(0.42),
      warnSec: profile.warnSec,
      phase: (i / laserCount + rng() * 0.15) % 1,
      color: laserColors[(safeNum + i) % laserColors.length],
    });
  }

  // 2) Crossfire Auto-Turret Gun Batteries
  const gunRows =
    difficulty === 'easy'
      ? [Math.floor(midR) + 0.5]
      : difficulty === 'medium'
        ? [2.5, rows - 2.5]
        : [2.5, rows - 2.5, Math.floor(midR) + 0.5];
  if (difficulty === 'impossible') {
    gunRows.push(Math.max(3.5, Math.floor(midR) - 1.5), Math.min(rows - 3.5, Math.floor(midR) + 2.5));
  }
  gunRows.forEach((gy, gi) => {
    const fromLeft = gi % 2 === 0;
    traps.push({
      id: `t-gun-${safeNum}-${gi}`,
      trap: 'gun',
      x: fromLeft ? 4.5 : cols - 4.5,
      y: gy,
      angle: fromLeft ? 0 : Math.PI,
      range: cols - 8.5,
      fireInterval: gunRate * (0.92 + (gi % 2) * 0.16),
      bulletSpeed: bulletSpd,
      phase: (gi * 0.37 + rng() * 0.2) % 1,
      color: fromLeft ? '#f97316' : '#facc15',
    });
  });

  // 3) Retractable Steel Floor Spike Fields
  const spikeCount = Math.max(1, Math.round((2 + Math.min(3, Math.floor(diff * 2.5))) * profile.trapDensity));
  for (let i = 0; i < spikeCount && floorCells.length > 0; i++) {
    const pick = floorCells[Math.floor(((i + 0.4) / spikeCount) * floorCells.length * 0.9)];
    if (!pick) continue;
    traps.push({
      id: `t-sp-${safeNum}-${i}`,
      trap: 'spikes',
      x: Math.max(4, Math.min(cols - 7, pick.c)),
      y: Math.max(2, Math.min(rows - 4, pick.r)),
      w: 2,
      h: 2,
      cycleSec: cycleFast * 0.92,
      onRatio: clampedOn(0.45),
      phase: (i * 0.27 + rng() * 0.2) % 1,
    });
  }

  // 4) Buzzsaws, Hydraulic Crushers, Flame Jets & Tesla Coils (scaled by difficulty)
  if (difficulty !== 'easy' && (safeNum % 2 === 1 || profile.trapDensity >= 0.9)) {
    traps.push({
      id: `t-saw-${safeNum}-0`,
      trap: 'saw',
      x1: 5.5,
      y1: Math.floor(midR) + 0.5,
      x2: cols - 5.5,
      y2: Math.floor(midR) + 0.5,
      speed: (0.44 + Math.min(0.45, diff * 0.28)) * profile.speedMult,
      phase: rng() * 0.5,
      radius: 0.48,
    });
  }

  if (difficulty !== 'easy' && (safeNum % 3 === 0 || profile.trapDensity >= 1.0)) {
    const cPos = Math.floor(midC) - 1;
    traps.push({
      id: `t-cr-${safeNum}-0`,
      trap: 'crusher',
      x: cPos - 3,
      y: 1.8,
      w: 2,
      h: 2,
      dx: 0,
      dy: Math.max(4, rows - 6.6),
      cycleSec: Math.max(1.5, 3.1 * profile.cycleMult),
      phase: 0.1,
    });
    if (profile.trapDensity >= 0.85) {
      traps.push({
        id: `t-cr-${safeNum}-1`,
        trap: 'crusher',
        x: cPos + 3,
        y: rows - 3.8,
        w: 2,
        h: 2,
        dx: 0,
        dy: -Math.max(4, rows - 6.6),
        cycleSec: Math.max(1.5, 3.1 * profile.cycleMult),
        phase: 0.6,
      });
    }
  }

  if (safeNum % 3 === 1 || profile.trapDensity >= 1.05) {
    [7.5, cols - 7.5].forEach((fx, fi) => {
      if (difficulty === 'easy' && fi === 1) return;
      const fromTop = fi === 0;
      traps.push({
        id: `t-fl-${safeNum}-${fi}`,
        trap: 'flame',
        x: fx,
        y: fromTop ? 1.8 : rows - 1.8,
        angle: fromTop ? Math.PI / 2 : -Math.PI / 2,
        length: Math.min(6.4, rows - 4.5),
        width: 0.85,
        cycleSec: cycleFast * 0.96,
        onRatio: clampedOn(0.42),
        phase: fi * 0.5,
      });
    });
  }

  if (difficulty !== 'easy' && (safeNum % 2 === 0 || profile.trapDensity >= 1.15)) {
    const spread = 3.2 + (safeNum % 3) * 0.9;
    traps.push({
      id: `t-ts-${safeNum}-0`,
      trap: 'tesla',
      x1: midC - spread,
      y1: 2.2,
      x2: midC + spread,
      y2: rows - 2.2,
      cycleSec: cycleFast * 0.95,
      onRatio: clampedOn(0.36),
      phase: rng(),
    });
    if (profile.trapDensity >= 1.05) {
      traps.push({
        id: `t-ts-${safeNum}-1`,
        trap: 'tesla',
        x1: midC + spread,
        y1: 2.2,
        x2: midC - spread,
        y2: rows - 2.2,
        cycleSec: cycleFast * 0.95,
        onRatio: clampedOn(0.36),
        phase: 0.5,
      });
    }
  }

  // ── Mandatory Guarded Gold Coin Hunt (scaled by DifficultyTier!) ──
  const targetCoins = Math.min(
    profile.maxCoins,
    profile.minCoins + Math.floor((safeNum % 5 === 0 ? 1 : 0) + (diff > 0.7 ? 1 : 0))
  );
  const candidates = floorCells.filter((fc) => {
    const dCenter = Math.hypot(fc.c + 0.5 - midC, fc.r + 0.5 - midR);
    return dCenter > 1.0 && fc.c >= 5 && fc.c <= cols - 6;
  });

  for (let attempt = 0; attempt < 220 && coins.length < targetCoins && candidates.length > 0; attempt++) {
    const pick = candidates[Math.floor(rng() * candidates.length)];
    const cx = pick.c + 0.5;
    const cy = pick.r + 0.5;
    if (coins.every((existing) => Math.hypot(existing.x - cx, existing.y - cy) >= 3.0)) {
      coins.push({ id: `c-${safeNum}-${coins.length}`, x: cx, y: cy });
    }
  }

  const adj = STAGE_ADJECTIVES[(safeNum * 7 + worldId) % STAGE_ADJECTIVES.length];
  const noun = STAGE_NOUNS[(stage - 1 + worldId * 3) % STAGE_NOUNS.length];

  return {
    id: `official-${safeNum}-${difficulty}`,
    number: safeNum,
    worldId,
    name: `${adj} ${noun}`,
    subtitle: `${difficultyLabel(difficulty, safeNum)} · ${label} · ${traps.length} active traps · ${coins.length} coins`,
    cols,
    rows,
    grid,
    spawn,
    coins,
    obstacles,
    traps,
    parDeaths: Math.max(1, Math.round((2 + diff * 14) * profile.trapDensity)),
  };
}

const levelCache = new Map<string, LevelData>();
const MAX_CACHE_ENTRIES = 120;

export function getOfficialLevel(levelNumber: number, difficulty: DifficultyTier = 'hard'): LevelData {
  const num = Math.max(1, Math.floor(levelNumber) || 1);
  const key = `${num}:${difficulty}`;
  const cached = levelCache.get(key);
  if (cached) return cached;

  const level = buildBrutalLevel(num, difficulty);
  if (levelCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = levelCache.keys().next().value;
    if (firstKey !== undefined) levelCache.delete(firstKey);
  }
  levelCache.set(key, level);
  return level;
}

/**
 * Builds a spacious 26×13 marble showcase arena featuring the REAL physical trap type for any ID (#1–#1000).
 */
export function buildObstacleShowcaseLevel(typeId: number): LevelData {
  const def = getObstacleTypeById(typeId);
  const cols = 26;
  const rows = 13;
  const grid = emptyGrid(cols, rows);
  fillRect(grid, 1, 3, 3, 9, 2);
  fillRect(grid, 22, 3, 24, 9, 3);
  fillRect(grid, 4, 2, 21, 10, 1);

  const obstacles: ObstacleDef[] = [];
  const traps: TrapDef[] = [];

  if (def.trap === 'laser') {
    for (let i = 0; i < 5; i++) {
      const col = 6.5 + i * 3.1;
      traps.push({
        id: `sc-las-${i}`,
        trap: 'laser',
        x1: col,
        y1: 2.0,
        x2: col,
        y2: 11.0,
        cycleSec: 2.4,
        onRatio: 0.42,
        warnSec: 0.55,
        phase: (i * 0.2) % 1,
        color: def.finish.core,
      });
    }
  } else if (def.trap === 'spikes') {
    for (let i = 0; i < 4; i++) {
      traps.push({
        id: `sc-sp-${i}`,
        trap: 'spikes',
        x: 6 + i * 4,
        y: i % 2 === 0 ? 3 : 6,
        w: 3,
        h: 4,
        cycleSec: 2.3,
        onRatio: 0.48,
        phase: (i * 0.25) % 1,
      });
    }
  } else if (def.trap === 'gun') {
    [3.0, 5.5, 8.0, 10.0].forEach((y, i) => {
      traps.push({
        id: `sc-gun-l-${i}`,
        trap: 'gun',
        x: 4.5,
        y,
        angle: 0,
        range: 17,
        fireInterval: 0.95,
        bulletSpeed: 8.2,
        phase: i * 0.24,
        color: def.finish.core,
      });
    });
    [4.2, 6.8, 9.2].forEach((y, i) => {
      traps.push({
        id: `sc-gun-r-${i}`,
        trap: 'gun',
        x: 21.5,
        y,
        angle: Math.PI,
        range: 17,
        fireInterval: 0.95,
        bulletSpeed: 8.2,
        phase: i * 0.3 + 0.15,
        color: def.finish.rim,
      });
    });
  } else if (def.trap === 'saw') {
    [3.2, 5.5, 7.8, 9.8].forEach((y, i) => {
      traps.push({
        id: `sc-saw-${i}`,
        trap: 'saw',
        x1: 5.5,
        y1: y,
        x2: 20.5,
        y2: y,
        speed: 0.55 + i * 0.08,
        phase: i * 0.23,
        radius: 0.54,
      });
    });
  } else if (def.trap === 'crusher') {
    for (let i = 0; i < 4; i++) {
      traps.push({
        id: `sc-cr-${i}`,
        trap: 'crusher',
        x: 6 + i * 4,
        y: 2,
        w: 2,
        h: 2,
        dx: 0,
        dy: 7,
        cycleSec: 2.5,
        phase: i * 0.25,
      });
    }
  } else if (def.trap === 'flame') {
    for (let i = 0; i < 5; i++) {
      const fromTop = i % 2 === 0;
      traps.push({
        id: `sc-fl-${i}`,
        trap: 'flame',
        x: 6.5 + i * 3.2,
        y: fromTop ? 2.5 : 10.5,
        angle: fromTop ? Math.PI / 2 : -Math.PI / 2,
        length: 6.8,
        width: 0.9,
        cycleSec: 2.3,
        onRatio: 0.48,
        phase: i * 0.2,
      });
    }
  } else if (def.trap === 'tesla') {
    for (let i = 0; i < 4; i++) {
      const cx = 6.5 + i * 4.2;
      traps.push({
        id: `sc-ts-${i}`,
        trap: 'tesla',
        x1: cx - 1.5,
        y1: 2.4,
        x2: cx + 1.5,
        y2: 10.6,
        cycleSec: 2.5,
        onRatio: 0.42,
        phase: i * 0.25,
      });
    }
  } else {
    const count = def.motion === 'linear' ? 8 : def.motion === 'pendulum' ? 6 : 8;
    for (let i = 0; i < count; i++) {
      const id = `sc-${def.id}-${i}`;
      if (def.motion === 'linear') {
        const col = 5.5 + i * 2.0;
        obstacles.push({
          id,
          typeId: def.id,
          kind: 'linear',
          x1: col,
          y1: i % 2 === 0 ? 2.2 : 10.8,
          x2: col,
          y2: i % 2 === 0 ? 10.8 : 2.2,
          speed: def.defaultSpeed * 1.45,
          phase: (i * 0.14) % 1,
          radius: def.defaultRadius + 0.05,
          mode: 'pingpong',
        });
      } else if (def.motion === 'orbit') {
        obstacles.push({
          id,
          typeId: def.id,
          kind: 'orbit',
          cx: 13.0,
          cy: 6.5,
          orbitRadius: 3.6,
          speed: def.defaultSpeed * 0.95,
          phase: (i * Math.PI * 2) / count,
          radius: def.defaultRadius + 0.05,
          showArm: i === 0,
        });
      } else if (def.motion === 'ellipse') {
        obstacles.push({
          id,
          typeId: def.id,
          kind: 'ellipse',
          cx: 13.0,
          cy: 6.5,
          rx: 6.4,
          ry: 3.4,
          speed: def.defaultSpeed * 0.85,
          phase: (i * Math.PI * 2) / count,
          radius: def.defaultRadius + 0.05,
        });
      } else if (def.motion === 'figure8') {
        obstacles.push({
          id,
          typeId: def.id,
          kind: 'figure8',
          cx: 13.0,
          cy: 6.5,
          rx: 6.6,
          ry: 3.3,
          speed: def.defaultSpeed * 0.72,
          phase: (i * Math.PI * 2) / count,
          radius: def.defaultRadius + 0.05,
        });
      } else if (def.motion === 'pendulum') {
        obstacles.push({
          id,
          typeId: def.id,
          kind: 'pendulum',
          cx: 6.0 + i * 2.8,
          cy: 5.5,
          rx: 2.3,
          ry: 3.1,
          speed: def.defaultSpeed * 0.92,
          phase: (i * Math.PI) / 3,
          radius: def.defaultRadius + 0.05,
        });
      } else {
        obstacles.push({
          id,
          typeId: def.id,
          kind: def.motion,
          cx: 13.0,
          cy: 6.5,
          rx: 5.8,
          ry: 3.5,
          speed: def.defaultSpeed * 0.72,
          phase: (i * Math.PI * 2) / count,
          radius: def.defaultRadius + 0.05,
          petals: def.petals,
        });
      }
    }
  }

  return {
    id: `showcase-obs-${def.id}`,
    worldId: ((def.id - 1) % 50) + 1,
    name: `#${String(def.id).padStart(3, '0')} ${def.name}`,
    subtitle: `${def.trapLabel} · Hardcore Showcase`,
    cols,
    rows,
    grid,
    spawn: { x: 2.5, y: 6.5 },
    coins: [
      { id: `sc-c-0`, x: 8.5, y: 3.0 },
      { id: `sc-c-1`, x: 17.5, y: 10.0 },
      { id: `sc-c-2`, x: 13.0, y: 6.5 },
      { id: `sc-c-3`, x: 17.5, y: 3.0 },
    ],
    obstacles,
    traps,
  };
}
