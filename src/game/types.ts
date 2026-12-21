export type TileType = 0 | 1 | 2 | 3 | 4;
// 0 = wall (solid architectural border)
// 1 = floor (checkerboard playable arena)
// 2 = start zone (safe sanctuary)
// 3 = goal zone (safe finish sanctuary)
// 4 = checkpoint zone (intermediate safe sanctuary)

export type TextureKind =
  | 'marble'
  | 'slate'
  | 'wood'
  | 'ice'
  | 'sandstone'
  | 'brass'
  | 'basalt'
  | 'jade'
  | 'copper'
  | 'travertine';

export type ObstacleShape =
  | 'sphere'
  | 'octa'
  | 'blade'
  | 'cube'
  | 'spike'
  | 'ring'
  | 'hex'
  | 'prism'
  | 'capsule'
  | 'star';

export type ObstacleMotionKind =
  | 'linear'
  | 'orbit'
  | 'ellipse'
  | 'figure8'
  | 'lissajous'
  | 'pendulum'
  | 'square'
  | 'diamond'
  | 'spiral'
  | 'rosette';

export interface ObstacleFinish {
  id: number;
  name: string;
  core: string;
  mid: string;
  dark: string;
  rim: string;
}

export type TrapCategory =
  | 'orb'
  | 'laser'
  | 'spikes'
  | 'gun'
  | 'saw'
  | 'crusher'
  | 'flame'
  | 'tesla';

export interface ObstacleTypeDef {
  id: number; // 1..1000
  name: string;
  trap: TrapCategory;
  trapLabel: string;
  motion: ObstacleMotionKind;
  motionLabel: string;
  shape: ObstacleShape;
  shapeLabel: string;
  finish: ObstacleFinish;
  defaultSpeed: number;
  defaultRadius: number;
  spinRate: number;
  pulseAmp?: number;
  petals?: number;
}

export interface WorldTheme {
  id: number; // 1..50
  name: string;
  materialLabel: string;
  texture: TextureKind;
  backdropTop: string;
  backdropBottom: string;
  boardFrame: string;
  boardFrameHighlight: string;
  wallTop: string;
  wallSide: string;
  wallEdge: string;
  tileA: string;
  tileB: string;
  tileGroove: string;
  safeStartBg: string;
  safeStartAccent: string;
  safeGoalBg: string;
  safeGoalAccent: string;
  checkpointBg: string;
  checkpointAccent: string;
  orbCore: string;
  orbMid: string;
  orbDark: string;
  orbRim: string;
  coinFill: string;
  coinHighlight: string;
  coinEdge: string;
  trackColor: string;
  lightTint: string;
  playerAccent: string;
}

export interface LinearObstacle {
  id: string;
  kind: 'linear';
  typeId?: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  speed: number;
  phase: number;
  radius: number;
  angle?: number; // radians rotation of trajectory & shape
  mode?: 'sine' | 'pingpong';
  colorShift?: number;
}

export interface OrbitObstacle {
  id: string;
  kind: 'orbit';
  typeId?: number;
  cx: number;
  cy: number;
  orbitRadius: number;
  speed: number;
  phase: number;
  radius: number;
  angle?: number;
  showArm?: boolean;
}

export interface Figure8Obstacle {
  id: string;
  kind: 'figure8';
  typeId?: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  speed: number;
  phase: number;
  radius: number;
  angle?: number;
}

export interface EllipticalObstacle {
  id: string;
  kind: 'ellipse';
  typeId?: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  speed: number;
  phase: number;
  radius: number;
  angle?: number;
}

export interface ParametricObstacle {
  id: string;
  kind: 'lissajous' | 'pendulum' | 'square' | 'diamond' | 'spiral' | 'rosette';
  typeId?: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  speed: number;
  phase: number;
  radius: number;
  angle?: number;
  petals?: number;
}

export type ObstacleDef =
  | LinearObstacle
  | OrbitObstacle
  | Figure8Obstacle
  | EllipticalObstacle
  | ParametricObstacle;

// ── Distinct Physical Traps (Laser, Spikes, Turret Gun, Buzzsaw, Crusher, Flame, Tesla) ──
export interface LaserTrap {
  id: string;
  trap: 'laser';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cycleSec: number;
  onRatio: number;
  warnSec: number;
  phase: number;
  color: string;
  scale?: number; // beam thickness multiplier
  angle?: number; // rotation radians around midpoint
}

export interface SpikeTrap {
  id: string;
  trap: 'spikes';
  x: number;
  y: number;
  w: number;
  h: number;
  cycleSec: number;
  onRatio: number;
  phase: number;
  scale?: number;
  angle?: number;
}

export interface GunTrap {
  id: string;
  trap: 'gun';
  x: number;
  y: number;
  angle: number;
  range: number;
  fireInterval: number;
  bulletSpeed: number;
  phase: number;
  color: string;
  scale?: number;
}

export interface SawTrap {
  id: string;
  trap: 'saw';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  speed: number;
  phase: number;
  radius: number;
  angle?: number;
}

export interface CrusherTrap {
  id: string;
  trap: 'crusher';
  x: number;
  y: number;
  w: number;
  h: number;
  dx: number;
  dy: number;
  cycleSec: number;
  phase: number;
  scale?: number;
  angle?: number;
}

export interface FlameTrap {
  id: string;
  trap: 'flame';
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  cycleSec: number;
  onRatio: number;
  phase: number;
  scale?: number;
}

export interface TeslaTrap {
  id: string;
  trap: 'tesla';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cycleSec: number;
  onRatio: number;
  phase: number;
  scale?: number;
  angle?: number;
}

export type TrapDef =
  | LaserTrap
  | SpikeTrap
  | GunTrap
  | SawTrap
  | CrusherTrap
  | FlameTrap
  | TeslaTrap;

export interface CoinDef {
  id: string;
  x: number;
  y: number;
}

export interface LevelData {
  id: string;
  number?: number;
  worldId: number;
  name: string;
  subtitle?: string;
  cols: number;
  rows: number;
  grid: TileType[][];
  spawn: { x: number; y: number };
  coins: CoinDef[];
  obstacles: ObstacleDef[];
  traps?: TrapDef[];
  parDeaths?: number;
  author?: string;
  isCustom?: boolean;
  createdAt?: number;
}

export interface LevelProgress {
  completed: boolean;
  bestDeaths: number;
  bestTimeMs: number;
}

export type CoinMode = 'required' | 'optional' | 'none';

export type DifficultyTier = 'easy' | 'medium' | 'hard' | 'extreme' | 'nightmare' | 'impossible';

export interface GameModifiers {
  difficulty: DifficultyTier;
  coinMode: CoinMode;
  playerSpeed: number; // 0.75 | 1 | 1.3 | 1.6
  obstacleSpeed: number; // 0.5 | 0.75 | 1 | 1.3 | 1.6
  cubeScale: number; // 0.7 | 1 | 1.3
  checkpoints: boolean;
  livesLimit: number; // 0 = unlimited, or 1, 3, 5, 10
  showTracks: boolean;
  invertedControls: boolean;
  ghostPractice: boolean;
}

export interface PlayerSave {
  highestUnlocked: number;
  completedMap: Record<number, LevelProgress>;
  playerName: string;
  playerColor: string;
  muted: boolean;
  lastPlayedLevel: number;
  modifiers?: GameModifiers;
}

export type MultiplayerMode = 'coop' | 'race';

export interface RoomPlayerState {
  id: string;
  name: string;
  color: string;
  isHost: boolean;
  x: number;
  y: number;
  deaths: number;
  coinsCollected: string[];
  finished: boolean;
  finishTimeMs: number | null;
  connected: boolean;
}

export interface RoomSnapshot {
  code: string;
  isPublic: boolean;
  mode: MultiplayerMode;
  levelSource: 'official' | 'custom';
  levelNumber: number;
  customLevel?: LevelData;
  serverEpochMs: number;
  roundStartMs: number;
  sharedCoinsCollected: string[];
  players: RoomPlayerState[];
  status: 'lobby' | 'playing' | 'finished';
  winnerId: string | null;
  maxPlayers: number;
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  mode: MultiplayerMode;
  levelLabel: string;
  playerCount: number;
  maxPlayers: number;
  status: 'lobby' | 'playing' | 'finished';
}

export type ClientToServerMessage =
  | { type: 'ping' }
  | {
      type: 'room:create';
      playerName: string;
      playerColor: string;
      mode: MultiplayerMode;
      isPublic: boolean;
      levelSource: 'official' | 'custom';
      levelNumber: number;
      customLevel?: LevelData;
    }
  | {
      type: 'room:join';
      code: string;
      playerName: string;
      playerColor: string;
    }
  | { type: 'room:leave' }
  | {
      type: 'room:updateSettings';
      mode?: MultiplayerMode;
      levelSource?: 'official' | 'custom';
      levelNumber?: number;
      customLevel?: LevelData;
      isPublic?: boolean;
    }
  | { type: 'room:start' }
  | { type: 'room:restart' }
  | { type: 'player:move'; x: number; y: number }
  | { type: 'player:death'; x: number; y: number; deaths: number; resetCoins: string[] }
  | { type: 'player:coin'; coinId: string }
  | { type: 'player:finish'; finishTimeMs: number }
  | { type: 'chat:send'; text: string };

export type ServerToClientMessage =
  | { type: 'pong'; serverTimeMs: number }
  | { type: 'welcome'; playerId: string; serverTimeMs: number }
  | { type: 'room:snapshot'; room: RoomSnapshot }
  | { type: 'room:error'; message: string }
  | { type: 'room:left' }
  | { type: 'player:moved'; playerId: string; x: number; y: number }
  | { type: 'player:died'; playerId: string; deaths: number }
  | { type: 'coin:collected'; playerId: string; coinId: string; sharedCoins: string[] }
  | { type: 'chat:message'; id: string; playerName: string; color: string; text: string; timestamp: number };

export type AppView = 'home' | 'worlds' | 'obstacles' | 'play' | 'multiplayer' | 'creator';
