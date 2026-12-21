import type { LevelData, PlayerSave } from './types';

const SAVE_KEY = 'precision_gauntlet_save_v1';
const LOCAL_LEVELS_KEY = 'precision_gauntlet_custom_levels_v1';

export const PLAYER_COLORS = [
  { name: 'Crimson Enamel', hex: '#d6333d' },
  { name: 'Cobalt Lacquer', hex: '#2563eb' },
  { name: 'Amber Ceramic', hex: '#d97706' },
  { name: 'Emerald Jade', hex: '#059669' },
  { name: 'Violet Alloy', hex: '#7c3aed' },
  { name: 'Copper Rose', hex: '#c2410c' },
  { name: 'Slate Chrome', hex: '#475569' },
  { name: 'Pearl Ivory', hex: '#e2e8f0' },
];

export const DEFAULT_MODIFIERS = {
  difficulty: 'hard' as const,
  coinMode: 'required' as const,
  playerSpeed: 1,
  obstacleSpeed: 1,
  cubeScale: 1,
  checkpoints: true,
  livesLimit: 0,
  showTracks: true,
  invertedControls: false,
  ghostPractice: false,
};

const DEFAULT_SAVE: PlayerSave = {
  highestUnlocked: 1000, // Allow free exploration of all 50 worlds & 1000 levels while tracking completions
  completedMap: {},
  playerName: 'Player',
  playerColor: '#d6333d',
  muted: false,
  lastPlayedLevel: 1,
  modifiers: { ...DEFAULT_MODIFIERS },
};

export function loadSave(): PlayerSave {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, modifiers: { ...DEFAULT_MODIFIERS } };
    const parsed = JSON.parse(raw) as Partial<PlayerSave>;
    const pm = parsed.modifiers;
    const coinMode =
      pm?.coinMode === 'none' || pm?.coinMode === 'optional' || pm?.coinMode === 'required'
        ? pm.coinMode
        : 'required';
    const validDiffs = ['easy', 'medium', 'hard', 'extreme', 'nightmare', 'impossible'] as const;
    const difficulty = validDiffs.includes(pm?.difficulty as (typeof validDiffs)[number])
      ? (pm!.difficulty as (typeof validDiffs)[number])
      : 'hard';
    return {
      highestUnlocked: Number.MAX_SAFE_INTEGER,
      completedMap: parsed.completedMap && typeof parsed.completedMap === 'object' ? parsed.completedMap : {},
      playerName: typeof parsed.playerName === 'string' && parsed.playerName.trim() ? parsed.playerName.trim().slice(0, 18) : 'Player',
      playerColor: typeof parsed.playerColor === 'string' ? parsed.playerColor : '#d6333d',
      muted: Boolean(parsed.muted),
      lastPlayedLevel: Math.max(1, Math.floor(Number(parsed.lastPlayedLevel) || 1)),
      modifiers: {
        difficulty,
        coinMode,
        playerSpeed: [0.75, 1, 1.3, 1.6].includes(Number(pm?.playerSpeed)) ? Number(pm?.playerSpeed) : 1,
        obstacleSpeed: [0.5, 0.75, 1, 1.3, 1.6].includes(Number(pm?.obstacleSpeed)) ? Number(pm?.obstacleSpeed) : 1,
        cubeScale: [0.7, 1, 1.3].includes(Number(pm?.cubeScale)) ? Number(pm?.cubeScale) : 1,
        checkpoints: typeof pm?.checkpoints === 'boolean' ? pm.checkpoints : true,
        livesLimit: [0, 1, 3, 5, 10].includes(Number(pm?.livesLimit)) ? Number(pm?.livesLimit) : 0,
        showTracks: typeof pm?.showTracks === 'boolean' ? pm.showTracks : true,
        invertedControls: Boolean(pm?.invertedControls),
        ghostPractice: Boolean(pm?.ghostPractice),
      },
    };
  } catch {
    return { ...DEFAULT_SAVE, modifiers: { ...DEFAULT_MODIFIERS } };
  }
}

export function saveProgress(save: PlayerSave): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // ignore quota errors
  }
}

export function recordLevelCompletion(
  save: PlayerSave,
  levelNumber: number,
  deaths: number,
  timeMs: number
): PlayerSave {
  const prev = save.completedMap[levelNumber];
  const nextMap = {
    ...save.completedMap,
    [levelNumber]: {
      completed: true,
      bestDeaths: prev ? Math.min(prev.bestDeaths, deaths) : deaths,
      bestTimeMs: prev ? Math.min(prev.bestTimeMs, timeMs) : timeMs,
    },
  };
  const next: PlayerSave = {
    ...save,
    completedMap: nextMap,
    lastPlayedLevel: Math.max(1, Math.floor(levelNumber) + 1),
  };
  saveProgress(next);
  return next;
}

export function loadLocalCustomLevels(): LevelData[] {
  try {
    const raw = localStorage.getItem(LOCAL_LEVELS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCustomLevels(levels: LevelData[]): void {
  try {
    localStorage.setItem(LOCAL_LEVELS_KEY, JSON.stringify(levels.slice(0, 50)));
  } catch {
    // ignore quota errors
  }
}
