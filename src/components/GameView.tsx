import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  playCheckpointSound,
  playCoinSound,
  playDeathSound,
  playGoalUnlockSound,
  playVictorySound,
} from '../game/audio';
import {
  getTileAt,
  movePlayerWithCollision,
  renderGameFrame,
  squareHitsCircle,
  type Particle,
} from '../game/engine';
import { evaluateObstaclePosition, getOfficialLevel } from '../game/levelGenerator';
import { DEFAULT_MODIFIERS } from '../game/storage';
import { playerHitsTrap } from '../game/traps';
import type { GameModifiers, LevelData, RoomSnapshot } from '../game/types';
import type { ChatMessage } from '../game/useMultiplayer';
import { getWorldById } from '../game/worlds';
import { isModified, ModifiersPanel } from './ModifiersPanel';

interface GameViewProps {
  level: LevelData;
  playerColor: string;
  muted: boolean;
  onToggleMute: () => void;
  onExit: () => void;
  onSelectLevelNumber?: (lvl: number) => void;
  onLevelComplete?: (levelNumber: number, deaths: number, timeMs: number) => void;
  // Multiplayer props (optional)
  room?: RoomSnapshot | null;
  localPlayerId?: string | null;
  remotePositionsRef?: React.MutableRefObject<Map<string, { x: number; y: number }>>;
  getServerTimeMs?: () => number;
  onEmitMove?: (x: number, y: number) => void;
  onEmitDeath?: (x: number, y: number, deaths: number, resetCoins: string[]) => void;
  onEmitCoin?: (coinId: string) => void;
  onEmitFinish?: (finishTimeMs: number) => void;
  onHostRestart?: () => void;
  onHostNextLevel?: (lvl: number) => void;
  onLeaveRoom?: () => void;
  chatMessages?: ChatMessage[];
  onSendChat?: (text: string) => void;
  isPlaytest?: boolean;
  modifiers?: GameModifiers;
  onUpdateModifiers?: (next: GameModifiers) => void;
}

const MOVE_SPEED = 4.95; // crisp responsive speed tailored for brutal high-density dodging
const HALF_SIZE = 0.26; // slightly trimmer precision hitbox for razor-close dodges

export function GameView({
  level,
  playerColor,
  muted,
  onToggleMute,
  onExit,
  onSelectLevelNumber,
  onLevelComplete,
  room,
  localPlayerId,
  remotePositionsRef,
  getServerTimeMs,
  onEmitMove,
  onEmitDeath,
  onEmitCoin,
  onEmitFinish,
  onHostRestart,
  onHostNextLevel,
  onLeaveRoom,
  chatMessages = [],
  onSendChat,
  isPlaytest = false,
  modifiers = DEFAULT_MODIFIERS,
  onUpdateModifiers,
}: GameViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const world = useMemo(() => getWorldById(level.worldId), [level.worldId]);
  const isMultiplayer = Boolean(room);
  const isHost = Boolean(room?.players.find((p) => p.id === localPlayerId)?.isHost);

  const effectiveModifiers: GameModifiers = useMemo(
    () =>
      isMultiplayer
        ? {
            ...DEFAULT_MODIFIERS,
            showTracks: modifiers.showTracks,
            invertedControls: modifiers.invertedControls,
          }
        : modifiers,
    [isMultiplayer, modifiers]
  );

  // HUD display state (updated only when discrete values change, keeping 60fps loop out of React!)
  const [deaths, setDeaths] = useState(0);
  const [coinsDisplay, setCoinsDisplay] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [cleared, setCleared] = useState(false);
  const [outOfLives, setOutOfLives] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [showSidebar, setShowSidebar] = useState(isMultiplayer);
  const [showModesDrawer, setShowModesDrawer] = useState(false);

  // Keep latest modifiers in a ref so the 60fps loop reacts immediately without resetting the level
  const modsRef = useRef<GameModifiers>(effectiveModifiers);
  useEffect(() => {
    modsRef.current = effectiveModifiers;
  }, [effectiveModifiers]);

  // Mutable simulation refs
  const keysRef = useRef<Set<string>>(new Set());
  const touchVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const simRef = useRef({
    px: level.spawn.x,
    py: level.spawn.y,
    vx: 0,
    vy: 0,
    alive: true,
    deathTimer: 0,
    deathAlpha: 1,
    flashAlpha: 0,
    deaths: 0,
    ghostCooldown: 0,
    outOfLives: false,
    startTimeMs: performance.now(),
    checkpoint: { x: level.spawn.x, y: level.spawn.y },
    checkpointCoins: new Set<string>(),
    collectedCoins: new Set<string>(),
    particles: [] as Particle[],
    finished: false,
    simTimeSec: 0,
    lastHudTick: 0,
  });

  // Smoothed interpolation state for remote multiplayer cubes
  const smoothedRemoteRef = useRef<Map<string, { x: number; y: number }>>(new Map());

  // Reset level simulation when level or multiplayer round restarts
  const roundKey = room ? `${room.code}-${room.roundStartMs}-${level.id}` : level.id;

  useEffect(() => {
    const s = simRef.current;
    s.px = level.spawn.x;
    s.py = level.spawn.y;
    s.vx = 0;
    s.vy = 0;
    s.alive = true;
    s.deathTimer = 0;
    s.deathAlpha = 1;
    s.flashAlpha = 0;
    s.deaths = 0;
    s.ghostCooldown = 0;
    s.outOfLives = false;
    s.startTimeMs = performance.now();
    s.checkpoint = { x: level.spawn.x, y: level.spawn.y };
    s.checkpointCoins = new Set();
    s.collectedCoins = new Set();
    s.particles = [];
    s.finished = false;
    s.simTimeSec = 0;
    setDeaths(0);
    setCoinsDisplay(0);
    setElapsedMs(0);
    setCleared(false);
    setOutOfLives(false);
  }, [roundKey, level.spawn.x, level.spawn.y]);

  // Sync shared coins in Co-op multiplayer
  useEffect(() => {
    if (room?.mode === 'coop') {
      const s = simRef.current;
      for (const cid of room.sharedCoinsCollected) {
        s.collectedCoins.add(cid);
      }
      setCoinsDisplay(s.collectedCoins.size);
    }
  }, [room?.mode, room?.sharedCoinsCollected]);

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 14) => {
    const s = simRef.current;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 3.8;
      s.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.28 + Math.random() * 0.25,
        maxLife: 0.5,
        size: 2.5 + Math.random() * 3.5,
        color,
      });
    }
  }, []);

  const resetLocalRun = useCallback(() => {
    if (isMultiplayer && isHost && onHostRestart) {
      onHostRestart();
      return;
    }
    const s = simRef.current;
    s.px = level.spawn.x;
    s.py = level.spawn.y;
    s.vx = 0;
    s.vy = 0;
    s.alive = true;
    s.deathTimer = 0;
    s.deathAlpha = 1;
    s.flashAlpha = 0;
    s.deaths = 0;
    s.ghostCooldown = 0;
    s.outOfLives = false;
    s.startTimeMs = performance.now();
    s.checkpoint = { x: level.spawn.x, y: level.spawn.y };
    s.checkpointCoins = new Set();
    if (!room || room.mode === 'race') {
      s.collectedCoins = new Set();
      setCoinsDisplay(0);
    }
    s.particles = [];
    s.finished = false;
    setDeaths(0);
    setElapsedMs(0);
    setCleared(false);
    setOutOfLives(false);
  }, [isMultiplayer, isHost, onHostRestart, level.spawn.x, level.spawn.y, room]);

  // Keyboard bindings
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const code = e.code;
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }
      if (code === 'KeyR') {
        resetLocalRun();
        return;
      }
      if (code === 'Enter' && cleared && level.number && !isMultiplayer && onSelectLevelNumber) {
        onSelectLevelNumber(level.number + 1);
        return;
      }
      keysRef.current.add(code);
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    const blur = () => {
      keysRef.current.clear();
      touchVecRef.current = { x: 0, y: 0 };
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [resetLocalRun, cleared, level.number, isMultiplayer, onSelectLevelNumber]);

  // Main 60 FPS Canvas Simulation Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastFrame = performance.now();

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(240, Math.floor(rect.height * dpr));
      canvas.style.width = `${Math.floor(rect.width)}px`;
      canvas.style.height = `${Math.floor(rect.height)}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
      lastFrame = now;

      const s = simRef.current;
      const m = modsRef.current;
      s.simTimeSec += dt * m.obstacleSpeed;
      const timeSec =
        room && getServerTimeMs
          ? (getServerTimeMs() - room.serverEpochMs) / 1000
          : s.simTimeSec;

      // Update particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.92;
        pt.vy *= 0.92;
        pt.life -= dt;
        if (pt.life <= 0) s.particles.splice(i, 1);
      }

      if (s.flashAlpha > 0) s.flashAlpha = Math.max(0, s.flashAlpha - dt * 3.2);
      if (s.ghostCooldown > 0) s.ghostCooldown = Math.max(0, s.ghostCooldown - dt);

      const activeHalf = HALF_SIZE * m.cubeScale;
      const activeSpeed = MOVE_SPEED * m.playerSpeed;
      const showCoins = m.coinMode !== 'none';
      const goalUnlockedNow = m.coinMode !== 'required' || s.collectedCoins.size >= level.coins.length;

      // Handle active simulation
      const lobbyHold = room && room.status === 'lobby';
      if (!s.finished && !s.outOfLives && !lobbyHold) {
        if (!s.alive) {
          s.deathTimer -= dt;
          s.deathAlpha = Math.max(0, s.deathTimer / 0.34);
          if (s.deathTimer <= 0) {
            s.alive = true;
            s.deathAlpha = 1;
            const respawnPt = m.checkpoints ? s.checkpoint : level.spawn;
            s.px = respawnPt.x;
            s.py = respawnPt.y;
            s.vx = 0;
            s.vy = 0;
            if (!room || room.mode === 'race') {
              s.collectedCoins = m.checkpoints ? new Set(s.checkpointCoins) : new Set();
              setCoinsDisplay(s.collectedCoins.size);
            }
          }
        } else {
          // Read directional input
          let ix = touchVecRef.current.x;
          let iy = touchVecRef.current.y;
          const k = keysRef.current;
          if (k.has('ArrowLeft') || k.has('KeyA')) ix -= 1;
          if (k.has('ArrowRight') || k.has('KeyD')) ix += 1;
          if (k.has('ArrowUp') || k.has('KeyW')) iy -= 1;
          if (k.has('ArrowDown') || k.has('KeyS')) iy += 1;

          if (m.invertedControls) {
            ix = -ix;
            iy = -iy;
          }

          const mag = Math.hypot(ix, iy);
          if (mag > 0.01) {
            ix /= Math.max(1, mag);
            iy /= Math.max(1, mag);
          }

          // Smooth instant response (tight classic feel with tiny inertial polish)
          const targetVx = ix * activeSpeed;
          const targetVy = iy * activeSpeed;
          const blend = 1 - Math.exp(-dt * 28);
          s.vx += (targetVx - s.vx) * blend;
          s.vy += (targetVy - s.vy) * blend;
          if (mag < 0.01 && Math.hypot(s.vx, s.vy) < 0.08) {
            s.vx = 0;
            s.vy = 0;
          }

          const moved = movePlayerWithCollision(
            level,
            s.px,
            s.py,
            s.vx * dt,
            s.vy * dt,
            activeHalf
          );
          s.px = moved.x;
          s.py = moved.y;

          if (onEmitMove && room) {
            onEmitMove(s.px, s.py);
          }

          // Check tile under player center (checkpoint & goal)
          const tile = getTileAt(level, s.px, s.py);
          if (tile === 4 && m.checkpoints) {
            const cx = Math.floor(s.px) + 0.5;
            const cy = Math.floor(s.py) + 0.5;
            if (Math.hypot(cx - s.checkpoint.x, cy - s.checkpoint.y) > 0.5) {
              s.checkpoint = { x: cx, y: cy };
              s.checkpointCoins = new Set(s.collectedCoins);
              playCheckpointSound();
              spawnBurst(cx, cy, '#34d399', 10);
            }
          }

          // Check gold coins pickup (skipped in No-Coins mode)
          if (showCoins) {
            for (const coin of level.coins) {
              if (s.collectedCoins.has(coin.id)) continue;
              if (squareHitsCircle(s.px, s.py, activeHalf + 0.04, coin.x, coin.y, 0.28)) {
                s.collectedCoins.add(coin.id);
                const remaining = level.coins.length - s.collectedCoins.size;
                setCoinsDisplay(s.collectedCoins.size);
                spawnBurst(coin.x, coin.y, '#fcd34d', 12);
                if (remaining === 0 && m.coinMode === 'required') {
                  playGoalUnlockSound();
                } else {
                  playCoinSound(s.collectedCoins.size);
                }
                if (onEmitCoin && room) onEmitCoin(coin.id);
              }
            }
          }

          // Check obstacle & physical trap collisions (generous 88% hitbox fairness!)
          const inSafeZone = tile === 2 || tile === 3 || tile === 4;
          if (!inSafeZone) {
            let hitHazard = false;
            for (const obs of level.obstacles) {
              const pos = evaluateObstaclePosition(obs, timeSec);
              if (squareHitsCircle(s.px, s.py, activeHalf * 0.88, pos.x, pos.y, obs.radius * 0.88)) {
                hitHazard = true;
                break;
              }
            }
            if (!hitHazard && level.traps && level.traps.length > 0) {
              for (const trap of level.traps) {
                if (playerHitsTrap(s.px, s.py, activeHalf, trap, timeSec)) {
                  hitHazard = true;
                  break;
                }
              }
            }
            if (hitHazard) {
              if (m.ghostPractice) {
                if (s.ghostCooldown <= 0) {
                  s.ghostCooldown = 0.45;
                  s.flashAlpha = 0.7;
                  s.deaths += 1;
                  setDeaths(s.deaths);
                  playDeathSound();
                  spawnBurst(s.px, s.py, '#f59e0b', 10);
                }
              } else {
                s.alive = false;
                s.deathTimer = 0.34;
                s.deathAlpha = 1;
                s.flashAlpha = 1;
                s.deaths += 1;
                setDeaths(s.deaths);
                playDeathSound();
                spawnBurst(s.px, s.py, playerColor, 18);
                if (onEmitDeath && room) {
                  onEmitDeath(s.checkpoint.x, s.checkpoint.y, s.deaths, Array.from(s.checkpointCoins));
                }
                if (m.livesLimit > 0 && s.deaths >= m.livesLimit) {
                  s.outOfLives = true;
                  setOutOfLives(true);
                }
              }
            }
          }

          // Check goal zone completion
          if (tile === 3 && goalUnlockedNow) {
            s.finished = true;
            const totalMs = Math.max(100, Math.round(performance.now() - s.startTimeMs));
            setElapsedMs(totalMs);
            setCleared(true);
            playVictorySound();
            spawnBurst(s.px, s.py, '#34d399', 26);
            if (room && onEmitFinish) {
              onEmitFinish(totalMs);
            } else if (!isPlaytest && level.number && onLevelComplete) {
              onLevelComplete(level.number, s.deaths, totalMs);
            }
          }
        }
      }

      // Throttled timer readout update (~10Hz)
      if (now - s.lastHudTick > 90 && !s.finished && !s.outOfLives && !lobbyHold) {
        s.lastHudTick = now;
        setElapsedMs(Math.round(now - s.startTimeMs));
      }

      // Build interpolated remote players list for rendering
      let renderRemotes = undefined;
      if (room && remotePositionsRef) {
        renderRemotes = room.players.map((p) => {
          if (p.id === localPlayerId) return p;
          const target = remotePositionsRef.current.get(p.id) || { x: p.x, y: p.y };
          const prev = smoothedRemoteRef.current.get(p.id) || target;
          const k = 1 - Math.exp(-dt * 18);
          const nx = prev.x + (target.x - prev.x) * k;
          const ny = prev.y + (target.y - prev.y) * k;
          smoothedRemoteRef.current.set(p.id, { x: nx, y: ny });
          return { ...p, x: nx, y: ny };
        });
      }

      const rect = container.getBoundingClientRect();
      renderGameFrame({
        ctx,
        width: rect.width,
        height: rect.height,
        level,
        world,
        timeSec,
        player: {
          x: s.px,
          y: s.py,
          vx: s.vx,
          vy: s.vy,
          color: playerColor,
          alive: s.alive,
          deathAlpha: m.ghostPractice ? 0.72 : s.deathAlpha,
          halfSize: activeHalf,
        },
        collectedCoins: s.collectedCoins,
        activeCheckpoint: m.checkpoints ? s.checkpoint : null,
        particles: s.particles,
        remotePlayers: renderRemotes,
        localPlayerId: localPlayerId ?? undefined,
        showTracks: m.showTracks,
        showCoins,
        goalUnlocked: goalUnlockedNow,
        flashAlpha: s.flashAlpha,
      });

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [
    level,
    world,
    playerColor,
    room,
    localPlayerId,
    remotePositionsRef,
    getServerTimeMs,
    onEmitMove,
    onEmitDeath,
    onEmitCoin,
    onEmitFinish,
    onLevelComplete,
    spawnBurst,
    isPlaytest,
  ]);

  const formatTime = (ms: number) => {
    const secs = ms / 1000;
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return m > 0 ? `${m}:${s.toFixed(1).padStart(4, '0')}` : `${s.toFixed(1)}s`;
  };

  function setTouchDir(dx: number, dy: number) {
    touchVecRef.current = { x: dx, y: dy };
  }

  function handleChatSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim() || !onSendChat) return;
    onSendChat(chatInput);
    setChatInput('');
  }

  const roomWinner = room?.winnerId ? room.players.find((p) => p.id === room.winnerId) : null;
  const isRoomFinished = Boolean(room && room.status === 'finished');

  return (
    <div className="flex h-[calc(100vh-4rem)] w-full flex-col bg-[#0c0e12]">
      {/* Minimal Focused Game Bar */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-[#12151c] px-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (room && onLeaveRoom) onLeaveRoom();
              onExit();
            }}
            className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {isPlaytest ? 'Back to Editor' : room ? 'Leave Room' : 'Back'}
          </button>

          <span className="h-4 w-px bg-white/15 shrink-0" aria-hidden="true" />

          <div className="flex items-center gap-2 min-w-0 text-xs">
            <span className="font-display text-sm font-semibold text-white truncate">
              {level.number ? `Level ${level.number}` : level.name}
            </span>
            <span className="hidden sm:inline text-slate-500">·</span>
            <span className="hidden sm:inline text-slate-400 truncate">
              W{String(world.id).padStart(2, '0')} {world.name}
            </span>
            {room && (
              <>
                <span className="text-slate-500">·</span>
                <span className="font-mono text-amber-300 shrink-0">
                  Room {room.code}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Clean Unboxed Telemetry Counters */}
        <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
          <span className="text-slate-300">
            <span className="text-slate-500 font-sans mr-1">
              {effectiveModifiers.ghostPractice ? 'Hits' : 'Deaths'}
            </span>
            {deaths}
            {effectiveModifiers.livesLimit > 0 ? `/${effectiveModifiers.livesLimit}` : ''}
          </span>
          {level.coins.length > 0 && effectiveModifiers.coinMode !== 'none' && (
            <span className="text-amber-300">
              <span className="text-slate-500 font-sans mr-1">
                {effectiveModifiers.coinMode === 'optional' ? 'Bonus' : 'Coins'}
              </span>
              {coinsDisplay}/{level.coins.length}
            </span>
          )}
          <span className="hidden sm:inline text-slate-300">{formatTime(elapsedMs)}</span>

          <div className="flex items-center gap-1 pl-2 border-l border-white/10">
            {!room && !isPlaytest && level.number && onSelectLevelNumber && (
              <>
                <button
                  type="button"
                  disabled={level.number <= 1}
                  onClick={() => onSelectLevelNumber(level.number! - 1)}
                  title="Previous level"
                  className="p-1.5 rounded text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectLevelNumber(level.number! + 1)}
                  title="Next level"
                  className="p-1.5 rounded text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={resetLocalRun}
              title="Restart (R)"
              className="p-1.5 rounded text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Unmute audio' : 'Mute audio'}
              className="p-1.5 rounded text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            {onUpdateModifiers && (
              <button
                type="button"
                onClick={() => setShowModesDrawer((v) => !v)}
                title="Game Modes & Modifiers"
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-sans font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showModesDrawer || isModified(effectiveModifiers)
                    ? 'bg-[#d6333d]/20 text-white border border-[#d6333d]/50'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Modes</span>
              </button>
            )}
            {room && (
              <button
                type="button"
                onClick={() => setShowSidebar((v) => !v)}
                className="p-1.5 rounded text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                title="Toggle players & chat"
              >
                <Users className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Playfield + Optional Multiplayer Drawer */}
      <div className="relative flex flex-1 min-h-0">
        <div ref={containerRef} className="relative flex-1 min-w-0 h-full overflow-hidden">
          <canvas ref={canvasRef} className="block h-full w-full" />

          {/* Touch Controls on Coarse / Mobile Devices */}
          <div className="md:hidden fixed bottom-5 left-5 z-20 grid grid-cols-3 gap-1.5 no-callout opacity-85">
            <div />
            <button
              type="button"
              onPointerDown={() => setTouchDir(0, -1)}
              onPointerUp={() => setTouchDir(0, 0)}
              onPointerCancel={() => setTouchDir(0, 0)}
              className="h-12 w-12 rounded-md border border-white/20 bg-black/60 text-white font-semibold"
            >
              ↑
            </button>
            <div />
            <button
              type="button"
              onPointerDown={() => setTouchDir(-1, 0)}
              onPointerUp={() => setTouchDir(0, 0)}
              onPointerCancel={() => setTouchDir(0, 0)}
              className="h-12 w-12 rounded-md border border-white/20 bg-black/60 text-white font-semibold"
            >
              ←
            </button>
            <button
              type="button"
              onPointerDown={() => setTouchDir(0, 1)}
              onPointerUp={() => setTouchDir(0, 0)}
              onPointerCancel={() => setTouchDir(0, 0)}
              className="h-12 w-12 rounded-md border border-white/20 bg-black/60 text-white font-semibold"
            >
              ↓
            </button>
            <button
              type="button"
              onPointerDown={() => setTouchDir(1, 0)}
              onPointerUp={() => setTouchDir(0, 0)}
              onPointerCancel={() => setTouchDir(0, 0)}
              className="h-12 w-12 rounded-md border border-white/20 bg-black/60 text-white font-semibold"
            >
              →
            </button>
          </div>

          {/* Single-Player / Custom Level Completion Overlay */}
          {cleared && !room && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4">
              <div className="w-full max-w-sm rounded-lg border border-white/15 bg-[#14171f] p-7 text-center shadow-2xl">
                <Trophy className="mx-auto h-8 w-8 text-amber-400" />
                <h2 className="mt-3 font-display text-2xl font-semibold text-white">
                  Level Clear
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  {level.number ? `Level ${level.number} · ${level.name}` : level.name}
                </p>
                {isModified(effectiveModifiers) && (
                  <p className="mt-1.5 text-[11px] font-mono text-amber-300/90">
                    {[
                      effectiveModifiers.coinMode === 'none'
                        ? 'No Coins'
                        : effectiveModifiers.coinMode === 'optional'
                          ? 'Optional Coins'
                          : null,
                      effectiveModifiers.playerSpeed !== 1 ? `${effectiveModifiers.playerSpeed}× Move` : null,
                      effectiveModifiers.obstacleSpeed !== 1 ? `${effectiveModifiers.obstacleSpeed}× Traps` : null,
                      effectiveModifiers.cubeScale !== 1
                        ? effectiveModifiers.cubeScale < 1
                          ? 'Tiny Cube'
                          : 'Large Cube'
                        : null,
                      effectiveModifiers.livesLimit > 0 ? `${effectiveModifiers.livesLimit} Lives` : null,
                      !effectiveModifiers.checkpoints ? 'No Checkpoints' : null,
                      !effectiveModifiers.showTracks ? 'Hidden Tracks' : null,
                      effectiveModifiers.invertedControls ? 'Mirror Controls' : null,
                      effectiveModifiers.ghostPractice ? 'Practice Mode' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}

                <div className="mt-6 flex items-center justify-center gap-6 border-y border-white/10 py-4 text-sm font-mono tabular-nums">
                  <div>
                    <div className="text-[11px] font-sans text-slate-400">
                      {effectiveModifiers.ghostPractice ? 'Hits' : 'Deaths'}
                    </div>
                    <div className="mt-0.5 font-semibold text-white">{deaths}</div>
                  </div>
                  <div className="h-8 w-px bg-white/10" />
                  <div>
                    <div className="text-[11px] font-sans text-slate-400">Time</div>
                    <div className="mt-0.5 font-semibold text-white">{formatTime(elapsedMs)}</div>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetLocalRun}
                    className="rounded-md border border-white/15 px-4 py-2 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
                  >
                    Retry
                  </button>
                  {isPlaytest ? (
                    <button
                      type="button"
                      onClick={onExit}
                      className="rounded-md bg-[#d6333d] px-5 py-2 text-xs font-semibold text-white hover:bg-[#be2933] cursor-pointer"
                    >
                      Back to Editor
                    </button>
                  ) : level.number && onSelectLevelNumber ? (
                    <button
                      type="button"
                      onClick={() => onSelectLevelNumber(level.number! + 1)}
                      className="rounded-md bg-[#d6333d] px-5 py-2 text-xs font-semibold text-white hover:bg-[#be2933] cursor-pointer"
                    >
                      Next Level
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onExit}
                      className="rounded-md bg-[#d6333d] px-5 py-2 text-xs font-semibold text-white hover:bg-[#be2933] cursor-pointer"
                    >
                      Return to Atlas
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Multiplayer Round Finished Overlay */}
          {isRoomFinished && room && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4">
              <div className="w-full max-w-md rounded-lg border border-white/15 bg-[#14171f] p-7 text-center shadow-2xl">
                <Trophy className="mx-auto h-8 w-8 text-amber-400" />
                <h2 className="mt-3 font-display text-2xl font-semibold text-white">
                  {room.mode === 'race' ? `${roomWinner?.name ?? 'Player'} Wins` : 'Team Clear'}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  {room.mode === 'race' ? 'Speed Race' : 'Co-op Relay'} · Room {room.code}
                </p>

                <div className="mt-5 divide-y divide-white/10 rounded-md border border-white/10 bg-[#0f1218] text-left">
                  {[...room.players]
                    .sort((a, b) => (a.finishTimeMs ?? Infinity) - (b.finishTimeMs ?? Infinity))
                    .map((p) => (
                      <div key={p.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="h-3 w-3 rounded-[2px] shrink-0" style={{ backgroundColor: p.color }} />
                          <span className="font-medium text-white truncate">{p.name}</span>
                        </div>
                        <span className="font-mono tabular-nums text-slate-300 shrink-0">
                          {p.finishTimeMs ? formatTime(p.finishTimeMs) : 'Racing'} · {p.deaths}d
                        </span>
                      </div>
                    ))}
                </div>

                <div className="mt-6 flex items-center justify-center gap-3">
                  {isHost ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onHostRestart?.()}
                        className="rounded-md border border-white/15 px-4 py-2 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
                      >
                        Rematch
                      </button>
                      {room.levelSource === 'official' && onHostNextLevel && (
                        <button
                          type="button"
                          onClick={() => onHostNextLevel(room.levelNumber + 1)}
                          className="rounded-md bg-[#d6333d] px-5 py-2 text-xs font-semibold text-white hover:bg-[#be2933] cursor-pointer"
                        >
                          Next Level
                        </button>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-slate-400">Waiting for host to launch next round…</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Out of Lives Overlay */}
          {outOfLives && !room && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4">
              <div className="w-full max-w-sm rounded-lg border border-white/15 bg-[#14171f] p-7 text-center shadow-2xl">
                <h2 className="font-display text-2xl font-semibold text-white">
                  Out of Lives
                </h2>
                <p className="mt-2 text-xs text-slate-400">
                  Reached the {effectiveModifiers.livesLimit}-death limit on{' '}
                  {level.number ? `Level ${level.number}` : level.name}.
                </p>
                <div className="mt-6 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowModesDrawer(true)}
                    className="rounded-md border border-white/15 px-4 py-2 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
                  >
                    Change Mode
                  </button>
                  <button
                    type="button"
                    onClick={resetLocalRun}
                    className="rounded-md bg-[#d6333d] px-5 py-2 text-xs font-semibold text-white hover:bg-[#be2933] cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Subtle keyboard hint bottom-right */}
          <div className="hidden md:flex pointer-events-none absolute bottom-3 right-4 items-center gap-2 text-[11px] text-slate-400/75">
            <span>Move: WASD / Arrows</span>
            <span>·</span>
            <span>Restart: R</span>
          </div>
        </div>

        {/* Slide-Over Modes & Modifiers Drawer */}
        {showModesDrawer && onUpdateModifiers && (
          <aside className="absolute right-0 top-0 bottom-0 z-40 w-80 max-w-full overflow-y-auto border-l border-white/15 bg-[#12151c]/98 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowModesDrawer(false)}
                aria-label="Close modes panel"
                className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ModifiersPanel
              modifiers={modifiers}
              onChange={onUpdateModifiers}
              compact
              disabledInMultiplayer={isMultiplayer}
            />
          </aside>
        )}

        {/* Multiplayer Roster & Chat Drawer */}
        {room && showSidebar && (
          <aside className="hidden md:flex w-72 shrink-0 flex-col border-l border-white/10 bg-[#12151c]">
            <div className="border-b border-white/10 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-white">Room {room.code}</span>
                <span className="text-slate-400">
                  {room.mode === 'coop' ? 'Co-op Relay' : 'Speed Race'}
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {room.players.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 rounded-[2px] shrink-0 border border-black/40"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="truncate text-slate-200 font-medium">
                        {p.name}
                        {p.isHost ? ' (Host)' : ''}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-400 shrink-0">
                      {p.finished ? 'Goal' : `${p.deaths}d`}
                    </span>
                  </div>
                ))}
              </div>
              {isHost && (
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onHostRestart?.()}
                    className="flex-1 rounded border border-white/15 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
                  >
                    Restart Round
                  </button>
                  {room.levelSource === 'official' && onHostNextLevel && (
                    <button
                      type="button"
                      onClick={() => {
                        getOfficialLevel(room.levelNumber + 1);
                        onHostNextLevel(room.levelNumber + 1);
                      }}
                      className="flex-1 rounded bg-[#d6333d] py-1.5 text-xs font-semibold text-white hover:bg-[#be2933] cursor-pointer"
                    >
                      Lvl {room.levelNumber + 1}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 text-xs">
              {chatMessages.length === 0 ? (
                <p className="text-slate-500">No messages yet.</p>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id}>
                    <span className="font-semibold" style={{ color: m.color }}>
                      {m.playerName}:
                    </span>{' '}
                    <span className="text-slate-200">{m.text}</span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleChatSubmit} className="border-t border-white/10 p-3 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Say something…"
                maxLength={160}
                className="flex-1 min-w-0 rounded border border-white/12 bg-[#0e1014] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-white/30"
              />
              <button
                type="submit"
                className="rounded bg-white/10 px-2.5 py-1.5 text-white hover:bg-white/20 cursor-pointer"
                aria-label="Send message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </aside>
        )}
      </div>
    </div>
  );
}
