import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { randomBytes } from 'node:crypto';
import type {
  ClientToServerMessage,
  LevelData,
  MultiplayerMode,
  PublicRoomSummary,
  RoomPlayerState,
  RoomSnapshot,
  ServerToClientMessage,
} from './src/game/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// ── Custom Levels File Persistence ──────────────────────────────────────────
const DATA_DIR = path.resolve(__dirname, 'data');
const CUSTOM_LEVELS_FILE = path.join(DATA_DIR, 'custom-levels.json');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readCustomLevels(): LevelData[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(CUSTOM_LEVELS_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(CUSTOM_LEVELS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCustomLevels(levels: LevelData[]): void {
  ensureDataDir();
  fs.writeFileSync(CUSTOM_LEVELS_FILE, JSON.stringify(levels, null, 2), 'utf-8');
}

function sanitizeLevelPayload(input: unknown): LevelData | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
  const author = typeof obj.author === 'string' ? obj.author.trim().slice(0, 32) : 'Anonymous';
  const worldId = Math.min(50, Math.max(1, Math.floor(Number(obj.worldId) || 1)));
  const cols = Math.min(34, Math.max(8, Math.floor(Number(obj.cols) || 0)));
  const rows = Math.min(20, Math.max(6, Math.floor(Number(obj.rows) || 0)));

  if (!name || !Array.isArray(obj.grid) || obj.grid.length !== rows) return null;
  const cleanGrid: (0 | 1 | 2 | 3 | 4)[][] = [];
  for (let r = 0; r < rows; r++) {
    const row = obj.grid[r];
    if (!Array.isArray(row) || row.length !== cols) return null;
    const cleanRow: (0 | 1 | 2 | 3 | 4)[] = [];
    for (let c = 0; c < cols; c++) {
      const val = Number(row[c]);
      cleanRow.push(val === 1 || val === 2 || val === 3 || val === 4 ? val : 0);
    }
    cleanGrid.push(cleanRow);
  }

  const spawnRaw = obj.spawn as { x?: number; y?: number } | undefined;
  const spawnX = Math.max(0.5, Math.min(cols - 0.5, Number(spawnRaw?.x) || 1.5));
  const spawnY = Math.max(0.5, Math.min(rows - 0.5, Number(spawnRaw?.y) || 1.5));

  const coins = Array.isArray(obj.coins)
    ? obj.coins.slice(0, 80).map((c, idx) => {
        const coin = c as Record<string, unknown>;
        return {
          id: typeof coin.id === 'string' ? coin.id.slice(0, 40) : `c-${idx}`,
          x: Math.max(0.3, Math.min(cols - 0.3, Number(coin.x) || 1.5)),
          y: Math.max(0.3, Math.min(rows - 0.3, Number(coin.y) || 1.5)),
        };
      })
    : [];

  const obstacles = Array.isArray(obj.obstacles)
    ? obj.obstacles.slice(0, 80).map((o, idx) => {
        const ob = o as Record<string, unknown>;
        const id = typeof ob.id === 'string' ? ob.id.slice(0, 40) : `o-${idx}`;
        const typeId = ob.typeId !== undefined ? Math.max(1, Math.min(1000, Math.floor(Number(ob.typeId) || 1))) : undefined;
        const radius = Math.max(0.12, Math.min(0.45, Number(ob.radius) || 0.24));
        const speed = Math.max(0.05, Math.min(2.5, Math.abs(Number(ob.speed) || 0.5)));
        const dir = Number(ob.speed) < 0 ? -1 : 1;
        const phase = Number(ob.phase) || 0;
        const angle = ob.angle !== undefined && Number.isFinite(Number(ob.angle)) ? Number(ob.angle) : undefined;

        if (ob.kind === 'orbit') {
          return {
            id,
            typeId,
            kind: 'orbit' as const,
            cx: Math.max(0, Math.min(cols, Number(ob.cx) || cols / 2)),
            cy: Math.max(0, Math.min(rows, Number(ob.cy) || rows / 2)),
            orbitRadius: Math.max(0.4, Math.min(10, Number(ob.orbitRadius) || 1.5)),
            speed: speed * dir,
            phase,
            radius,
            angle,
            showArm: Boolean(ob.showArm),
          };
        }
        if (ob.kind === 'figure8' || ob.kind === 'ellipse') {
          return {
            id,
            typeId,
            kind: ob.kind as 'figure8' | 'ellipse',
            cx: Math.max(0, Math.min(cols, Number(ob.cx) || cols / 2)),
            cy: Math.max(0, Math.min(rows, Number(ob.cy) || rows / 2)),
            rx: Math.max(0.4, Math.min(12, Number(ob.rx) || 2)),
            ry: Math.max(0.4, Math.min(8, Number(ob.ry) || 1.2)),
            speed: speed * dir,
            phase,
            radius,
            angle,
          };
        }
        if (
          ob.kind === 'lissajous' ||
          ob.kind === 'pendulum' ||
          ob.kind === 'square' ||
          ob.kind === 'diamond' ||
          ob.kind === 'spiral' ||
          ob.kind === 'rosette'
        ) {
          return {
            id,
            typeId,
            kind: ob.kind as 'lissajous' | 'pendulum' | 'square' | 'diamond' | 'spiral' | 'rosette',
            cx: Math.max(0, Math.min(cols, Number(ob.cx) || cols / 2)),
            cy: Math.max(0, Math.min(rows, Number(ob.cy) || rows / 2)),
            rx: Math.max(0.4, Math.min(12, Number(ob.rx) || 2)),
            ry: Math.max(0.4, Math.min(8, Number(ob.ry) || 1.6)),
            speed: speed * dir,
            phase,
            radius,
            angle,
            petals: ob.petals !== undefined ? Math.max(2, Math.min(8, Math.floor(Number(ob.petals) || 4))) : undefined,
          };
        }
        return {
          id,
          typeId,
          kind: 'linear' as const,
          x1: Math.max(0.2, Math.min(cols - 0.2, Number(ob.x1) || 2.5)),
          y1: Math.max(0.2, Math.min(rows - 0.2, Number(ob.y1) || 2.5)),
          x2: Math.max(0.2, Math.min(cols - 0.2, Number(ob.x2) || 2.5)),
          y2: Math.max(0.2, Math.min(rows - 0.2, Number(ob.y2) || 6.5)),
          speed,
          phase: ((phase % 1) + 1) % 1,
          radius,
          angle,
          mode: ob.mode === 'pingpong' ? ('pingpong' as const) : ('sine' as const),
        };
      })
    : [];

  const traps = Array.isArray(obj.traps) ? (obj.traps.slice(0, 60) as LevelData['traps']) : [];

  const rawId = typeof obj.id === 'string' && obj.id.startsWith('custom-')
    ? obj.id.slice(0, 64)
    : `custom-${Date.now()}-${randomBytes(4).toString('hex')}`;

  return {
    id: rawId,
    worldId,
    name,
    subtitle: typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 80) : undefined,
    cols,
    rows,
    grid: cleanGrid,
    spawn: { x: spawnX, y: spawnY },
    coins,
    obstacles,
    traps,
    author,
    isCustom: true,
    createdAt: Date.now(),
  };
}

// ── Multiplayer Room State ──────────────────────────────────────────────────
interface ConnectedClient {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
}

interface RoomState {
  code: string;
  isPublic: boolean;
  mode: MultiplayerMode;
  levelSource: 'official' | 'custom';
  levelNumber: number;
  customLevel?: LevelData;
  serverEpochMs: number;
  roundStartMs: number;
  sharedCoinsCollected: Set<string>;
  players: Map<string, RoomPlayerState>;
  status: 'lobby' | 'playing' | 'finished';
  winnerId: string | null;
  maxPlayers: number;
  createdAt: number;
}

const rooms = new Map<string, RoomState>();
const clients = new Map<string, ConnectedClient>();

function makeRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += alphabet[randomBytes(1)[0] % alphabet.length];
  }
  return rooms.has(code) ? makeRoomCode() : code;
}

function sendJson(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function toRoomSnapshot(room: RoomState): RoomSnapshot {
  return {
    code: room.code,
    isPublic: room.isPublic,
    mode: room.mode,
    levelSource: room.levelSource,
    levelNumber: room.levelNumber,
    customLevel: room.customLevel,
    serverEpochMs: room.serverEpochMs,
    roundStartMs: room.roundStartMs,
    sharedCoinsCollected: Array.from(room.sharedCoinsCollected),
    players: Array.from(room.players.values()),
    status: room.status,
    winnerId: room.winnerId,
    maxPlayers: room.maxPlayers,
  };
}

function broadcastRoom(room: RoomState, msg: ServerToClientMessage, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const playerId of room.players.keys()) {
    if (playerId === excludeId) continue;
    const client = clients.get(playerId);
    if (client && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function removeClientFromRoom(client: ConnectedClient): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  const leaving = room.players.get(client.id);
  room.players.delete(client.id);

  if (room.players.size === 0) {
    rooms.delete(room.code);
    return;
  }

  if (leaving?.isHost) {
    const nextHost = room.players.values().next().value;
    if (nextHost) {
      nextHost.isHost = true;
    }
  }

  broadcastRoom(room, { type: 'room:snapshot', room: toRoomSnapshot(room) });
}

function resetRoomRound(room: RoomState, startImmediately: boolean): void {
  room.sharedCoinsCollected.clear();
  room.winnerId = null;
  room.serverEpochMs = Date.now();
  room.roundStartMs = Date.now();
  room.status = startImmediately ? 'playing' : 'lobby';
  for (const p of room.players.values()) {
    p.deaths = 0;
    p.coinsCollected = [];
    p.finished = false;
    p.finishTimeMs = null;
  }
}

function sanitizeText(input: unknown, maxLen: number, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim().slice(0, maxLen);
  return trimmed || fallback;
}

function sanitizeColor(input: unknown): string {
  if (typeof input === 'string' && /^#[0-9a-fA-F]{6}$/.test(input)) {
    return input;
  }
  return '#d6333d';
}

// ── Express & HTTP Server ───────────────────────────────────────────────────
const app = express();
app.use(express.json({ limit: '512kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, players: clients.size, serverTimeMs: Date.now() });
});

app.get('/api/rooms', (_req, res) => {
  const summaries: PublicRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (!room.isPublic) continue;
    const host = Array.from(room.players.values()).find((p) => p.isHost) || Array.from(room.players.values())[0];
    summaries.push({
      code: room.code,
      hostName: host?.name ?? 'Host',
      mode: room.mode,
      levelLabel:
        room.levelSource === 'custom' && room.customLevel
          ? `Custom: ${room.customLevel.name}`
          : `Level ${room.levelNumber}`,
      playerCount: room.players.size,
      maxPlayers: room.maxPlayers,
      status: room.status,
    });
  }
  res.json({ rooms: summaries });
});

app.get('/api/custom-levels', (_req, res) => {
  const levels = readCustomLevels().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  res.json({ levels });
});

app.post('/api/custom-levels', (req, res) => {
  const sanitized = sanitizeLevelPayload(req.body);
  if (!sanitized) {
    res.status(400).json({ error: 'Invalid level data payload.' });
    return;
  }
  const existing = readCustomLevels();
  const idx = existing.findIndex((l) => l.id === sanitized.id);
  if (idx >= 0) {
    existing[idx] = sanitized;
  } else {
    existing.unshift(sanitized);
  }
  writeCustomLevels(existing.slice(0, 100));
  res.status(201).json({ level: sanitized });
});

app.delete('/api/custom-levels/:id', (req, res) => {
  const targetId = req.params.id;
  const existing = readCustomLevels();
  const next = existing.filter((l) => l.id !== targetId);
  if (next.length === existing.length) {
    res.status(404).json({ error: 'Level not found.' });
    return;
  }
  writeCustomLevels(next);
  res.json({ ok: true });
});

const server = http.createServer(app);

// ── WebSocket Multiplayer Server ────────────────────────────────────────────
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const clientId = `p-${randomBytes(6).toString('hex')}`;
  const client: ConnectedClient = { id: clientId, ws, roomCode: null };
  clients.set(clientId, client);

  sendJson(ws, { type: 'welcome', playerId: clientId, serverTimeMs: Date.now() });

  ws.on('message', (raw) => {
    let msg: ClientToServerMessage;
    try {
      msg = JSON.parse(String(raw)) as ClientToServerMessage;
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'ping': {
        sendJson(ws, { type: 'pong', serverTimeMs: Date.now() });
        break;
      }

      case 'room:create': {
        removeClientFromRoom(client);
        const code = makeRoomCode();
        const safeName = sanitizeText(msg.playerName, 18, 'Player');
        const safeColor = sanitizeColor(msg.playerColor);
        const mode: MultiplayerMode = msg.mode === 'coop' ? 'coop' : 'race';
        const levelNumber = Math.min(1000000, Math.max(1, Math.floor(Number(msg.levelNumber) || 1)));
        const customLevel =
          msg.levelSource === 'custom' && msg.customLevel ? sanitizeLevelPayload(msg.customLevel) || undefined : undefined;
        const levelSource = customLevel ? 'custom' : 'official';

        const player: RoomPlayerState = {
          id: clientId,
          name: safeName,
          color: safeColor,
          isHost: true,
          x: customLevel?.spawn.x ?? 1.5,
          y: customLevel?.spawn.y ?? 3.5,
          deaths: 0,
          coinsCollected: [],
          finished: false,
          finishTimeMs: null,
          connected: true,
        };

        const room: RoomState = {
          code,
          isPublic: Boolean(msg.isPublic),
          mode,
          levelSource,
          levelNumber,
          customLevel,
          serverEpochMs: Date.now(),
          roundStartMs: Date.now(),
          sharedCoinsCollected: new Set(),
          players: new Map([[clientId, player]]),
          status: 'lobby',
          winnerId: null,
          maxPlayers: 8,
          createdAt: Date.now(),
        };

        rooms.set(code, room);
        client.roomCode = code;
        sendJson(ws, { type: 'room:snapshot', room: toRoomSnapshot(room) });
        break;
      }

      case 'room:join': {
        const code = sanitizeText(msg.code, 6, '').toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: `Room ${code} was not found.` });
          return;
        }
        if (room.players.size >= room.maxPlayers) {
          sendJson(ws, { type: 'room:error', message: `Room ${code} is full (${room.maxPlayers}/${room.maxPlayers}).` });
          return;
        }
        removeClientFromRoom(client);
        const safeName = sanitizeText(msg.playerName, 18, 'Player');
        const safeColor = sanitizeColor(msg.playerColor);

        const player: RoomPlayerState = {
          id: clientId,
          name: safeName,
          color: safeColor,
          isHost: room.players.size === 0,
          x: room.customLevel?.spawn.x ?? 1.5,
          y: room.customLevel?.spawn.y ?? 3.5,
          deaths: 0,
          coinsCollected: [],
          finished: false,
          finishTimeMs: null,
          connected: true,
        };

        room.players.set(clientId, player);
        client.roomCode = code;
        broadcastRoom(room, { type: 'room:snapshot', room: toRoomSnapshot(room) });
        break;
      }

      case 'room:leave': {
        removeClientFromRoom(client);
        sendJson(ws, { type: 'room:left' });
        break;
      }

      case 'room:updateSettings': {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room) return;
        const player = room.players.get(clientId);
        if (!player?.isHost) return;

        if (msg.mode === 'coop' || msg.mode === 'race') room.mode = msg.mode;
        if (typeof msg.isPublic === 'boolean') room.isPublic = msg.isPublic;
        if (typeof msg.levelNumber === 'number') {
          room.levelNumber = Math.min(1000000, Math.max(1, Math.floor(msg.levelNumber)));
        }
        if (msg.levelSource === 'custom' && msg.customLevel) {
          const valid = sanitizeLevelPayload(msg.customLevel);
          if (valid) {
            room.levelSource = 'custom';
            room.customLevel = valid;
          }
        } else if (msg.levelSource === 'official') {
          room.levelSource = 'official';
          room.customLevel = undefined;
        }
        resetRoomRound(room, room.status === 'playing');
        broadcastRoom(room, { type: 'room:snapshot', room: toRoomSnapshot(room) });
        break;
      }

      case 'room:start': {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room) return;
        const player = room.players.get(clientId);
        if (!player?.isHost) return;
        resetRoomRound(room, true);
        broadcastRoom(room, { type: 'room:snapshot', room: toRoomSnapshot(room) });
        break;
      }

      case 'room:restart': {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room) return;
        const player = room.players.get(clientId);
        if (!player?.isHost) return;
        resetRoomRound(room, true);
        broadcastRoom(room, { type: 'room:snapshot', room: toRoomSnapshot(room) });
        break;
      }

      case 'player:move': {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room) return;
        const player = room.players.get(clientId);
        if (!player) return;
        const x = Number(msg.x);
        const y = Number(msg.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        player.x = x;
        player.y = y;
        broadcastRoom(room, { type: 'player:moved', playerId: clientId, x, y }, clientId);
        break;
      }

      case 'player:death': {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room) return;
        const player = room.players.get(clientId);
        if (!player) return;
        player.deaths = Math.max(player.deaths + 1, Number(msg.deaths) || 0);
        player.x = Number(msg.x) || player.x;
        player.y = Number(msg.y) || player.y;
        if (room.mode === 'race' && Array.isArray(msg.resetCoins)) {
          player.coinsCollected = msg.resetCoins.slice(0, 80).map(String);
        }
        broadcastRoom(room, { type: 'player:died', playerId: clientId, deaths: player.deaths });
        break;
      }

      case 'player:coin': {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room) return;
        const player = room.players.get(clientId);
        if (!player) return;
        const coinId = sanitizeText(msg.coinId, 48, '');
        if (!coinId) return;

        if (!player.coinsCollected.includes(coinId)) {
          player.coinsCollected.push(coinId);
        }
        if (room.mode === 'coop') {
          room.sharedCoinsCollected.add(coinId);
        }
        broadcastRoom(room, {
          type: 'coin:collected',
          playerId: clientId,
          coinId,
          sharedCoins: Array.from(room.sharedCoinsCollected),
        });
        break;
      }

      case 'player:finish': {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room) return;
        const player = room.players.get(clientId);
        if (!player || player.finished) return;
        player.finished = true;
        player.finishTimeMs = Math.max(100, Date.now() - room.roundStartMs);

        if (room.mode === 'race') {
          if (!room.winnerId) {
            room.winnerId = clientId;
            room.status = 'finished';
          }
        } else {
          const allFinished = Array.from(room.players.values()).every((p) => p.finished);
          if (allFinished) {
            room.status = 'finished';
            room.winnerId = clientId;
          }
        }
        broadcastRoom(room, { type: 'room:snapshot', room: toRoomSnapshot(room) });
        break;
      }

      case 'chat:send': {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room) return;
        const player = room.players.get(clientId);
        if (!player) return;
        const text = sanitizeText(msg.text, 160, '');
        if (!text) return;
        broadcastRoom(room, {
          type: 'chat:message',
          id: `m-${Date.now()}-${randomBytes(2).toString('hex')}`,
          playerName: player.name,
          color: player.color,
          text,
          timestamp: Date.now(),
        });
        break;
      }
    }
  });

  ws.on('close', () => {
    removeClientFromRoom(client);
    clients.delete(clientId);
  });

  ws.on('error', () => {
    removeClientFromRoom(client);
    clients.delete(clientId);
  });
});

// ── Vite Dev Middleware / Production Static Serve ───────────────────────────
async function start(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Precision Gauntlet server listening on http://0.0.0.0:${PORT}`);
  });
}

start();
