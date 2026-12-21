import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudUpload,
  Copy,
  Eye,
  EyeOff,
  MousePointer2,
  Play,
  Save,
  Trash2,
} from 'lucide-react';
import { computeBoardLayout, renderGameFrame } from '../game/engine';
import { evaluateObstaclePosition } from '../game/levelGenerator';
import { getObstacleTypeById } from '../game/obstacles';
import type { LevelData, ObstacleDef, TileType, TrapDef } from '../game/types';
import { getWorldById, WORLDS } from '../game/worlds';

const ANGLE_SNAPS = [0, 45, 90, 135, 180, 270];

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function radToDeg(rad: number): number {
  const d = Math.round((rad * 180) / Math.PI) % 360;
  return d < 0 ? d + 360 : d;
}

function rotateSegment(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  newAngleRad: number
): { x1: number; y1: number; x2: number; y2: number } {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const halfLen = Math.hypot(x2 - x1, y2 - y1) / 2;
  const dx = Math.cos(newAngleRad) * halfLen;
  const dy = Math.sin(newAngleRad) * halfLen;
  return { x1: mx - dx, y1: my - dy, x2: mx + dx, y2: my + dy };
}

type EditorTool =
  | 'select'
  | 'floor'
  | 'wall'
  | 'start'
  | 'goal'
  | 'checkpoint'
  | 'coin'
  | 'obs-place'
  | 'trap-laser'
  | 'trap-spikes'
  | 'trap-gun'
  | 'trap-saw'
  | 'trap-crusher'
  | 'trap-flame'
  | 'trap-tesla'
  | 'erase';

const DEFAULT_COLS = 24;
const DEFAULT_ROWS = 12;

function makeStarterLevel(): LevelData {
  const grid: TileType[][] = Array.from({ length: DEFAULT_ROWS }, () =>
    Array<TileType>(DEFAULT_COLS).fill(0)
  );
  for (let r = 2; r <= 9; r++) {
    for (let c = 1; c <= 2; c++) grid[r][c] = 2;
    for (let c = 21; c <= 22; c++) grid[r][c] = 3;
    for (let c = 3; c <= 20; c++) grid[r][c] = 1;
  }
  return {
    id: `custom-${Date.now()}`,
    worldId: 1,
    name: 'Untitled Vault',
    cols: DEFAULT_COLS,
    rows: DEFAULT_ROWS,
    grid,
    spawn: { x: 2.0, y: 6.0 },
    coins: [{ id: 'c-1', x: 12.0, y: 6.0 }],
    obstacles: [
      {
        id: 'o-1',
        typeId: 1,
        kind: 'linear',
        x1: 8.5,
        y1: 2.5,
        x2: 8.5,
        y2: 9.5,
        speed: 0.48,
        phase: 0,
        radius: 0.24,
        mode: 'sine',
      },
      {
        id: 'o-2',
        typeId: 1,
        kind: 'linear',
        x1: 15.5,
        y1: 9.5,
        x2: 15.5,
        y2: 2.5,
        speed: 0.48,
        phase: 0.25,
        radius: 0.24,
        mode: 'sine',
      },
    ],
    traps: [
      {
        id: 't-las-init',
        trap: 'laser',
        x1: 12.0,
        y1: 2.1,
        x2: 12.0,
        y2: 9.9,
        cycleSec: 3.6,
        onRatio: 0.35,
        warnSec: 0.75,
        phase: 0,
        color: '#ef4444',
      },
    ],
    isCustom: true,
  };
}

interface CreatorViewProps {
  authorName: string;
  playerColor: string;
  customLevels: LevelData[];
  presetObstacleTypeId?: number;
  onSaveLocal: (level: LevelData) => void;
  onPublishCommunity: (level: LevelData) => Promise<void>;
  onDeleteLevel: (id: string) => void;
  onTestPlay: (level: LevelData) => void;
  onHostMultiplayer: (level: LevelData) => void;
}

export function CreatorView({
  authorName,
  playerColor,
  customLevels,
  presetObstacleTypeId = 1,
  onSaveLocal,
  onPublishCommunity,
  onDeleteLevel,
  onTestPlay,
  onHostMultiplayer,
}: CreatorViewProps) {
  const [level, setLevel] = useState<LevelData>(() => makeStarterLevel());
  const [tool, setTool] = useState<EditorTool>('select');
  const [selectedTypeId, setSelectedTypeId] = useState<number>(presetObstacleTypeId);
  const [previewLive, setPreviewLive] = useState(true);
  const [obsSpeed, setObsSpeed] = useState(0.5);
  const [obsSpan, setObsSpan] = useState(2.2);
  const [obsPhase, setObsPhase] = useState(0);
  const [obsScale, setObsScale] = useState(1.0);
  const [obsAngleDeg, setObsAngleDeg] = useState(0);
  const [selectedItem, setSelectedItem] = useState<{ kind: 'obstacle' | 'trap'; id: string } | null>({
    kind: 'obstacle',
    id: 'o-1',
  });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const selectedObstacle = useMemo(
    () =>
      selectedItem?.kind === 'obstacle'
        ? level.obstacles.find((o) => o.id === selectedItem.id) ?? null
        : null,
    [level.obstacles, selectedItem]
  );

  const selectedTrap = useMemo(
    () =>
      selectedItem?.kind === 'trap'
        ? (level.traps || []).find((t) => t.id === selectedItem.id) ?? null
        : null,
    [level.traps, selectedItem]
  );

  const lastTimeRef = useRef(0);

  const selectedObstacleType = useMemo(() => getObstacleTypeById(selectedTypeId), [selectedTypeId]);

  useEffect(() => {
    if (presetObstacleTypeId >= 1 && presetObstacleTypeId <= 1000) {
      setSelectedTypeId(presetObstacleTypeId);
      const t = getObstacleTypeById(presetObstacleTypeId);
      if (t.trap === 'laser') setTool('trap-laser');
      else if (t.trap === 'spikes') setTool('trap-spikes');
      else if (t.trap === 'gun') setTool('trap-gun');
      else if (t.trap === 'saw') setTool('trap-saw');
      else if (t.trap === 'crusher') setTool('trap-crusher');
      else if (t.trap === 'flame') setTool('trap-flame');
      else if (t.trap === 'tesla') setTool('trap-tesla');
      else setTool('obs-place');
    }
  }, [presetObstacleTypeId]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const isPointerDownRef = useRef(false);

  const world = useMemo(() => getWorldById(level.worldId), [level.worldId]);

  const showNotice = (text: string) => {
    setStatusMessage(text);
    window.setTimeout(() => setStatusMessage((prev) => (prev === text ? null : prev)), 2600);
  };

  // Live animated preview canvas inside the creator
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const startMs = performance.now();

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(240, Math.floor(rect.height * dpr));
      canvas.style.width = `${Math.floor(rect.width)}px`;
      canvas.style.height = `${Math.floor(rect.height)}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const draw = (now: number) => {
      const rect = wrap.getBoundingClientRect();
      const timeSec = previewLive ? (now - startMs) / 1000 : 0;
      lastTimeRef.current = timeSec;
      const layout = renderGameFrame({
        ctx,
        width: rect.width,
        height: rect.height,
        level,
        world,
        timeSec,
        player: {
          x: level.spawn.x,
          y: level.spawn.y,
          vx: 0,
          vy: 0,
          color: playerColor,
          alive: true,
          deathAlpha: 1,
          halfSize: 0.27,
        },
        collectedCoins: new Set(),
        activeCheckpoint: null,
        particles: [],
        showTracks: true,
        goalUnlocked: true,
      });

      // Subtle architectural grid lines while editing
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      for (let c = 0; c <= level.cols; c++) {
        const x = layout.offsetX + c * layout.tileSize;
        ctx.beginPath();
        ctx.moveTo(x, layout.offsetY);
        ctx.lineTo(x, layout.offsetY + layout.boardH);
        ctx.stroke();
      }
      for (let r = 0; r <= level.rows; r++) {
        const y = layout.offsetY + r * layout.tileSize;
        ctx.beginPath();
        ctx.moveTo(layout.offsetX, y);
        ctx.lineTo(layout.offsetX + layout.boardW, y);
        ctx.stroke();
      }

      // Highlight selected obstacle or trap with a crisp dashed selection ring
      if (selectedItem) {
        let hx: number | null = null;
        let hy: number | null = null;
        let hr = layout.tileSize * 0.55;
        if (selectedItem.kind === 'obstacle') {
          const ob = level.obstacles.find((o) => o.id === selectedItem.id);
          if (ob) {
            const p = evaluateObstaclePosition(ob, timeSec);
            hx = layout.offsetX + p.x * layout.tileSize;
            hy = layout.offsetY + p.y * layout.tileSize;
            hr = Math.max(16, (ob.radius + 0.25) * layout.tileSize);
          }
        } else {
          const tr = (level.traps || []).find((t) => t.id === selectedItem.id);
          if (tr) {
            if (tr.trap === 'laser' || tr.trap === 'tesla' || tr.trap === 'saw') {
              hx = layout.offsetX + ((tr.x1 + tr.x2) / 2) * layout.tileSize;
              hy = layout.offsetY + ((tr.y1 + tr.y2) / 2) * layout.tileSize;
              hr = Math.max(18, (Math.hypot(tr.x2 - tr.x1, tr.y2 - tr.y1) / 2 + 0.25) * layout.tileSize);
            } else if (tr.trap === 'spikes' || tr.trap === 'crusher') {
              hx = layout.offsetX + (tr.x + tr.w / 2) * layout.tileSize;
              hy = layout.offsetY + (tr.y + tr.h / 2) * layout.tileSize;
              hr = Math.max(20, Math.max(tr.w, tr.h) * (tr.scale ?? 1) * 0.68 * layout.tileSize);
            } else {
              hx = layout.offsetX + tr.x * layout.tileSize;
              hy = layout.offsetY + tr.y * layout.tileSize;
              hr = Math.max(18, 0.72 * (tr.scale ?? 1) * layout.tileSize);
            }
          }
        }
        if (hx !== null && hy !== null) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.arc(hx, hy, hr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(hx, hy, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [level, world, previewLive, playerColor, selectedItem]);

  function getWorldPointFromPointer(
    e: React.PointerEvent<HTMLCanvasElement>
  ): { col: number; row: number; wx: number; wy: number } | null {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return null;
    const rect = wrap.getBoundingClientRect();
    const layout = computeBoardLayout(rect.width, rect.height, level.cols, level.rows, 26);
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const wx = (x - layout.offsetX) / layout.tileSize;
    const wy = (y - layout.offsetY) / layout.tileSize;
    const col = Math.floor(wx);
    const row = Math.floor(wy);
    if (col < 0 || col >= level.cols || row < 0 || row >= level.rows) return null;
    return { col, row, wx, wy };
  }

  function findClosestItem(wx: number, wy: number): { kind: 'obstacle' | 'trap'; id: string } | null {
    let best: { kind: 'obstacle' | 'trap'; id: string } | null = null;
    let bestDist = 1.6;
    const t = lastTimeRef.current;

    for (const ob of level.obstacles) {
      const p = evaluateObstaclePosition(ob, t);
      const d = Math.hypot(p.x - wx, p.y - wy);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'obstacle', id: ob.id };
      }
      if (ob.kind === 'linear') {
        const md = Math.hypot((ob.x1 + ob.x2) / 2 - wx, (ob.y1 + ob.y2) / 2 - wy);
        if (md < bestDist) {
          bestDist = md;
          best = { kind: 'obstacle', id: ob.id };
        }
      } else {
        const cd = Math.hypot(ob.cx - wx, ob.cy - wy);
        if (cd < bestDist) {
          bestDist = cd;
          best = { kind: 'obstacle', id: ob.id };
        }
      }
    }

    for (const tr of level.traps || []) {
      let d = Infinity;
      if (tr.trap === 'laser' || tr.trap === 'tesla' || tr.trap === 'saw') {
        const mx = (tr.x1 + tr.x2) / 2;
        const my = (tr.y1 + tr.y2) / 2;
        d = Math.min(
          Math.hypot(mx - wx, my - wy),
          Math.hypot(tr.x1 - wx, tr.y1 - wy),
          Math.hypot(tr.x2 - wx, tr.y2 - wy)
        );
      } else if (tr.trap === 'spikes' || tr.trap === 'crusher') {
        d = Math.hypot(tr.x + tr.w / 2 - wx, tr.y + tr.h / 2 - wy);
      } else {
        d = Math.hypot(tr.x - wx, tr.y - wy);
      }
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'trap', id: tr.id };
      }
    }

    return best;
  }

  function updateSelectedObstacle(patch: Partial<ObstacleDef>) {
    if (!selectedItem || selectedItem.kind !== 'obstacle') return;
    setLevel((prev) => ({
      ...prev,
      obstacles: prev.obstacles.map((o) =>
        o.id === selectedItem.id ? ({ ...o, ...patch } as ObstacleDef) : o
      ),
    }));
  }

  function updateSelectedTrap(updater: (tr: TrapDef) => TrapDef) {
    if (!selectedItem || selectedItem.kind !== 'trap') return;
    setLevel((prev) => ({
      ...prev,
      traps: (prev.traps || []).map((t) => (t.id === selectedItem.id ? updater(t) : t)),
    }));
  }

  function duplicateSelected() {
    if (!selectedItem) return;
    const newId = `${selectedItem.kind === 'obstacle' ? 'o' : 't'}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    if (selectedItem.kind === 'obstacle') {
      const src = level.obstacles.find((o) => o.id === selectedItem.id);
      if (!src) return;
      const copy: ObstacleDef =
        src.kind === 'linear'
          ? { ...src, id: newId, x1: src.x1 + 1, x2: src.x2 + 1 }
          : { ...src, id: newId, cx: src.cx + 1 };
      setLevel((prev) => ({ ...prev, obstacles: [...prev.obstacles, copy] }));
      setSelectedItem({ kind: 'obstacle', id: newId });
    } else {
      const src = (level.traps || []).find((t) => t.id === selectedItem.id);
      if (!src) return;
      let copy: TrapDef;
      if (src.trap === 'laser' || src.trap === 'tesla' || src.trap === 'saw') {
        copy = { ...src, id: newId, x1: src.x1 + 1, x2: src.x2 + 1 };
      } else {
        copy = { ...src, id: newId, x: src.x + 1 };
      }
      setLevel((prev) => ({ ...prev, traps: [...(prev.traps || []), copy] }));
      setSelectedItem({ kind: 'trap', id: newId });
    }
  }

  function deleteSelected() {
    if (!selectedItem) return;
    if (selectedItem.kind === 'obstacle') {
      setLevel((prev) => ({
        ...prev,
        obstacles: prev.obstacles.filter((o) => o.id !== selectedItem.id),
      }));
    } else {
      setLevel((prev) => ({
        ...prev,
        traps: (prev.traps || []).filter((t) => t.id !== selectedItem.id),
      }));
    }
    setSelectedItem(null);
  }

  function resizeSelectedSegment(newHalfLen: number) {
    if (!selectedItem) return;
    if (selectedItem.kind === 'obstacle') {
      setLevel((prev) => ({
        ...prev,
        obstacles: prev.obstacles.map((o) => {
          if (o.id !== selectedItem.id) return o;
          if (o.kind === 'linear') {
            const mx = (o.x1 + o.x2) / 2;
            const my = (o.y1 + o.y2) / 2;
            const baseAng = Math.atan2(o.y2 - o.y1, o.x2 - o.x1);
            return {
              ...o,
              x1: mx - Math.cos(baseAng) * newHalfLen,
              y1: my - Math.sin(baseAng) * newHalfLen,
              x2: mx + Math.cos(baseAng) * newHalfLen,
              y2: my + Math.sin(baseAng) * newHalfLen,
            };
          }
          if (o.kind === 'orbit') return { ...o, orbitRadius: Math.max(0.5, newHalfLen) };
          return { ...o, rx: Math.max(0.5, newHalfLen), ry: Math.max(0.4, newHalfLen * 0.65) };
        }),
      }));
    } else {
      setLevel((prev) => ({
        ...prev,
        traps: (prev.traps || []).map((t) => {
          if (t.id !== selectedItem.id) return t;
          if (t.trap === 'laser' || t.trap === 'tesla' || t.trap === 'saw') {
            const mx = (t.x1 + t.x2) / 2;
            const my = (t.y1 + t.y2) / 2;
            const baseAng = Math.atan2(t.y2 - t.y1, t.x2 - t.x1);
            return {
              ...t,
              x1: mx - Math.cos(baseAng) * newHalfLen,
              y1: my - Math.sin(baseAng) * newHalfLen,
              x2: mx + Math.cos(baseAng) * newHalfLen,
              y2: my + Math.sin(baseAng) * newHalfLen,
            };
          }
          if (t.trap === 'flame') {
            return { ...t, length: Math.max(1.2, newHalfLen * 2) };
          }
          return t;
        }),
      }));
    }
  }

  function applyCurrentSizeAngleToAll() {
    let targetScale = obsScale;
    let targetAngleRad = degToRad(obsAngleDeg);
    if (selectedObstacle) {
      targetScale = Math.max(0.5, Math.min(2.5, selectedObstacle.radius / 0.24));
      targetAngleRad = selectedObstacle.angle ?? 0;
    } else if (selectedTrap) {
      targetScale =
        selectedTrap.trap === 'saw'
          ? Math.max(0.5, Math.min(2.5, selectedTrap.radius / 0.45))
          : selectedTrap.scale ?? 1;
      targetAngleRad = selectedTrap.angle ?? 0;
    }
    setLevel((prev) => ({
      ...prev,
      obstacles: prev.obstacles.map((o) => ({
        ...o,
        radius: Math.max(0.12, Math.min(1.2, 0.24 * targetScale)),
        angle: targetAngleRad,
      })),
      traps: (prev.traps || []).map((t) => {
        if (t.trap === 'laser' || t.trap === 'tesla' || t.trap === 'saw') {
          const seg = rotateSegment(t.x1, t.y1, t.x2, t.y2, targetAngleRad);
          return t.trap === 'saw'
            ? { ...t, ...seg, radius: Math.max(0.22, Math.min(1.3, 0.45 * targetScale)), angle: targetAngleRad }
            : { ...t, ...seg, scale: targetScale, angle: targetAngleRad };
        }
        return { ...t, scale: targetScale, angle: targetAngleRad };
      }),
    }));
    showNotice(`Applied size & ${radToDeg(targetAngleRad)}° angle to all obstacles and traps.`);
  }

  function applyTool(col: number, row: number, wx: number, wy: number, isDrag: boolean) {
    if (tool === 'select') {
      if (!isDrag) {
        const hit = findClosestItem(wx, wy);
        setSelectedItem(hit);
      }
      return;
    }

    const cx = col + 0.5;
    const cy = row + 0.5;

    setLevel((prev) => {
      const nextGrid = prev.grid.map((r) => [...r]);

      if (tool === 'floor' || tool === 'wall' || tool === 'start' || tool === 'goal' || tool === 'checkpoint') {
        const val: TileType =
          tool === 'wall' ? 0 : tool === 'floor' ? 1 : tool === 'start' ? 2 : tool === 'goal' ? 3 : 4;
        nextGrid[row][col] = val;
        const spawn = tool === 'start' ? { x: cx, y: cy } : prev.spawn;
        return { ...prev, grid: nextGrid, spawn };
      }

      if (isDrag && tool !== 'erase') return prev;

      if (tool === 'coin') {
        if (prev.coins.some((c) => Math.hypot(c.x - cx, c.y - cy) < 0.45)) return prev;
        return {
          ...prev,
          coins: [...prev.coins, { id: `c-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, x: cx, y: cy }],
        };
      }

      if (tool === 'erase') {
        const coins = prev.coins.filter((c) => Math.hypot(c.x - cx, c.y - cy) > 0.65);
        const obstacles = prev.obstacles.filter((o) => {
          if (o.kind === 'linear') {
            return (
              Math.hypot(o.x1 - cx, o.y1 - cy) > 0.65 &&
              Math.hypot(o.x2 - cx, o.y2 - cy) > 0.65 &&
              Math.hypot((o.x1 + o.x2) / 2 - cx, (o.y1 + o.y2) / 2 - cy) > 0.75
            );
          }
          return Math.hypot(o.cx - cx, o.cy - cy) > 0.85;
        });
        const traps = (prev.traps || []).filter((tr) => {
          if (tr.trap === 'spikes' || tr.trap === 'crusher') {
            return Math.hypot(tr.x + tr.w / 2 - cx, tr.y + tr.h / 2 - cy) > 1.3;
          }
          if (tr.trap === 'laser' || tr.trap === 'tesla' || tr.trap === 'saw') {
            return (
              Math.hypot((tr.x1 + tr.x2) / 2 - cx, (tr.y1 + tr.y2) / 2 - cy) > 1.1 &&
              Math.hypot(tr.x1 - cx, tr.y1 - cy) > 0.9
            );
          }
          return Math.hypot(tr.x - cx, tr.y - cy) > 0.9;
        });
        return { ...prev, coins, obstacles, traps };
      }

      // Direct physical trap placement (honors default Size & Angle)
      if (tool.startsWith('trap-')) {
        const tid = `t-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
        const angRad = degToRad(obsAngleDeg);
        let newTrap: TrapDef | null = null;
        if (tool === 'trap-laser') {
          const laserRad = obsAngleDeg === 0 ? Math.PI / 2 : angRad;
          const seg = rotateSegment(cx - obsSpan, cy, cx + obsSpan, cy, laserRad);
          newTrap = { id: tid, trap: 'laser', ...seg, cycleSec: 3.4, onRatio: 0.36, warnSec: 0.75, phase: obsPhase, color: '#ef4444', scale: obsScale, angle: laserRad };
        } else if (tool === 'trap-spikes') {
          newTrap = { id: tid, trap: 'spikes', x: col, y: row, w: 2, h: 2, cycleSec: 3.0, onRatio: 0.42, phase: obsPhase, scale: obsScale, angle: angRad };
        } else if (tool === 'trap-gun') {
          newTrap = { id: tid, trap: 'gun', x: cx, y: cy, angle: angRad, range: Math.max(4, prev.cols - 4), fireInterval: 1.5, bulletSpeed: 6.4, phase: obsPhase, color: '#f97316', scale: obsScale };
        } else if (tool === 'trap-saw') {
          const seg = rotateSegment(cx - obsSpan, cy, cx + obsSpan, cy, angRad);
          newTrap = { id: tid, trap: 'saw', ...seg, speed: obsSpeed * 0.7, phase: obsPhase, radius: 0.45 * obsScale, angle: angRad };
        } else if (tool === 'trap-crusher') {
          newTrap = { id: tid, trap: 'crusher', x: col, y: Math.max(1, row - 2), w: 2, h: 2, dx: 0, dy: Math.min(5, prev.rows - row - 2), cycleSec: 3.6, phase: obsPhase, scale: obsScale, angle: angRad };
        } else if (tool === 'trap-flame') {
          newTrap = { id: tid, trap: 'flame', x: cx, y: cy, angle: angRad, length: Math.min(4.8, Math.max(2, obsSpan * 1.6)), width: 0.72, cycleSec: 3.0, onRatio: 0.4, phase: obsPhase, scale: obsScale };
        } else if (tool === 'trap-tesla') {
          const seg = rotateSegment(cx - obsSpan, cy, cx + obsSpan, cy, angRad);
          newTrap = { id: tid, trap: 'tesla', ...seg, cycleSec: 3.4, onRatio: 0.34, phase: obsPhase, scale: obsScale, angle: angRad };
        }
        if (!newTrap) return prev;
        setSelectedItem({ kind: 'trap', id: tid });
        return { ...prev, traps: [...(prev.traps || []), newTrap] };
      }

      // Place selected obstacle (supports all 1,000 types, Size & Angle)
      let newObs: ObstacleDef | null = null;
      const oid = `o-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
      const tDef = selectedObstacleType;
      const scaledRadius = Math.max(0.12, Math.min(1.2, tDef.defaultRadius * obsScale));
      const angRad = degToRad(obsAngleDeg);
      if (tool === 'obs-place') {
        if (tDef.motion === 'linear') {
          newObs = {
            id: oid,
            typeId: tDef.id,
            kind: 'linear',
            x1: cx,
            y1: Math.max(0.5, cy - obsSpan),
            x2: cx,
            y2: Math.min(prev.rows - 0.5, cy + obsSpan),
            speed: obsSpeed,
            phase: obsPhase,
            radius: scaledRadius,
            angle: angRad,
            mode: 'sine',
          };
        } else if (tDef.motion === 'orbit') {
          newObs = {
            id: oid,
            typeId: tDef.id,
            kind: 'orbit',
            cx,
            cy,
            orbitRadius: Math.max(0.7, obsSpan * 0.75),
            speed: obsSpeed * 0.6,
            phase: obsPhase * Math.PI * 2,
            radius: scaledRadius,
            angle: angRad,
            showArm: true,
          };
        } else if (tDef.motion === 'ellipse' || tDef.motion === 'figure8') {
          newObs = {
            id: oid,
            typeId: tDef.id,
            kind: tDef.motion,
            cx,
            cy,
            rx: Math.max(1.0, obsSpan),
            ry: Math.max(0.7, obsSpan * 0.55),
            speed: obsSpeed * 0.45,
            phase: obsPhase * Math.PI * 2,
            radius: scaledRadius,
            angle: angRad,
          };
        } else {
          newObs = {
            id: oid,
            typeId: tDef.id,
            kind: tDef.motion,
            cx,
            cy,
            rx: Math.max(1.0, obsSpan),
            ry: Math.max(0.7, obsSpan * 0.65),
            speed: obsSpeed * 0.45,
            phase: obsPhase * Math.PI * 2,
            radius: scaledRadius,
            angle: angRad,
            petals: tDef.petals,
          };
        }
      }

      if (!newObs) return prev;
      setSelectedItem({ kind: 'obstacle', id: oid });
      return { ...prev, obstacles: [...prev.obstacles, newObs] };
    });
  }

  function validateLevel(): boolean {
    let hasStart = false;
    let hasGoal = false;
    for (const row of level.grid) {
      for (const cell of row) {
        if (cell === 2) hasStart = true;
        if (cell === 3) hasGoal = true;
      }
    }
    if (!hasStart || !hasGoal) {
      showNotice('Paint at least one Start zone and one Goal zone before playing or publishing.');
      return false;
    }
    return true;
  }

  function handleSaveLocal() {
    if (!validateLevel()) return;
    const finalized: LevelData = {
      ...level,
      name: level.name.trim() || 'Untitled Vault',
      author: authorName || 'Creator',
      isCustom: true,
      createdAt: Date.now(),
    };
    setLevel(finalized);
    onSaveLocal(finalized);
    showNotice('Saved locally.');
  }

  async function handlePublish() {
    if (!validateLevel()) return;
    setPublishing(true);
    try {
      const finalized: LevelData = {
        ...level,
        name: level.name.trim() || 'Untitled Vault',
        author: authorName || 'Creator',
        isCustom: true,
        createdAt: Date.now(),
      };
      await onPublishCommunity(finalized);
      setLevel(finalized);
      showNotice('Published to Community & Multiplayer.');
    } catch {
      showNotice('Could not reach server to publish level.');
    } finally {
      setPublishing(false);
    }
  }

  const tools: Array<{ id: EditorTool; label: string }> = [
    { id: 'select', label: 'Select / Edit' },
    { id: 'floor', label: 'Floor' },
    { id: 'wall', label: 'Wall' },
    { id: 'start', label: 'Start' },
    { id: 'goal', label: 'Goal' },
    { id: 'checkpoint', label: 'Checkpoint' },
    { id: 'coin', label: 'Coin' },
    { id: 'trap-laser', label: 'Laser' },
    { id: 'trap-spikes', label: 'Spikes' },
    { id: 'trap-gun', label: 'Turret Gun' },
    { id: 'trap-saw', label: 'Buzzsaw' },
    { id: 'trap-crusher', label: 'Crusher' },
    { id: 'trap-flame', label: 'Flame Jet' },
    { id: 'trap-tesla', label: 'Tesla Coil' },
    { id: 'obs-place', label: `Orb #${selectedTypeId}` },
    { id: 'erase', label: 'Erase Trap' },
  ];

  return (
    <main className="mx-auto max-w-[1440px] px-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <p className="text-xs text-slate-400">Custom Level Creator · 50 World Materials</p>
            <input
              type="text"
              maxLength={48}
              value={level.name}
              onChange={(e) => setLevel((prev) => ({ ...prev, name: e.target.value }))}
              className="mt-0.5 bg-transparent font-display text-2xl font-semibold text-white focus:outline-none border-b border-transparent focus:border-white/30"
              aria-label="Level name"
            />
          </div>
          {statusMessage && (
            <span className="text-xs font-medium text-emerald-300">{statusMessage}</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewLive((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            {previewLive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {previewLive ? 'Freeze Orbs' : 'Live Orbs'}
          </button>
          <button
            type="button"
            onClick={handleSaveLocal}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={handlePublish}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-40 cursor-pointer"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            {publishing ? 'Publishing…' : 'Publish'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (validateLevel()) onTestPlay(level);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#d6333d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#be2933] cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Test Play
          </button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Tool Palette */}
        <aside className="xl:col-span-3 space-y-5">
          <div className="rounded-lg border border-white/10 bg-[#14171e] p-4">
            <h2 className="text-xs font-semibold text-slate-400 mb-3">Brush & Obstacle Tools</h2>
            <div className="grid grid-cols-2 gap-1.5">
              {tools.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTool(t.id)}
                  className={`rounded-md px-3 py-2 text-xs font-medium text-left transition-colors cursor-pointer ${
                    tool === t.id
                      ? 'bg-[#d6333d] text-white'
                      : 'bg-[#0e1014] text-slate-300 border border-white/10 hover:border-white/25'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#14171e] p-4 space-y-4">
            <h2 className="text-xs font-semibold text-slate-400">Obstacle Type (1–1,000)</h2>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={selectedTypeId}
                  onChange={(e) => {
                    const v = Math.max(1, Math.min(1000, Math.floor(Number(e.target.value) || 1)));
                    setSelectedTypeId(v);
                    setTool('obs-place');
                  }}
                  className="w-24 rounded-md border border-white/15 bg-[#0e1014] px-2.5 py-1.5 font-mono text-xs tabular-nums text-white focus:outline-none"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-white truncate">{selectedObstacleType.name}</p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {selectedObstacleType.motionLabel} · {selectedObstacleType.shapeLabel}
                  </p>
                </div>
              </div>
              <input
                type="range"
                min={1}
                max={1000}
                step={1}
                value={selectedTypeId}
                onChange={(e) => {
                  setSelectedTypeId(Number(e.target.value));
                  setTool('obs-place');
                }}
                className="w-full accent-[#d6333d]"
              />
            </div>

            <div className="pt-3 border-t border-white/10 space-y-3">
              <h2 className="text-xs font-semibold text-slate-400">World Material (1–50)</h2>
              <select
                value={level.worldId}
                onChange={(e) => setLevel((prev) => ({ ...prev, worldId: Number(e.target.value) }))}
                className="w-full rounded-md border border-white/15 bg-[#0e1014] px-3 py-2 text-xs text-white focus:outline-none"
              >
                {WORLDS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {String(w.id).padStart(2, '0')} · {w.name} ({w.materialLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-3 text-xs">
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Orb Speed</span>
                  <span className="font-mono tabular-nums text-white">{obsSpeed.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={1.4}
                  step={0.05}
                  value={obsSpeed}
                  onChange={(e) => setObsSpeed(Number(e.target.value))}
                  className="w-full accent-[#d6333d]"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Span / Radius</span>
                  <span className="font-mono tabular-nums text-white">{obsSpan.toFixed(1)} tiles</span>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={5.5}
                  step={0.25}
                  value={obsSpan}
                  onChange={(e) => setObsSpan(Number(e.target.value))}
                  className="w-full accent-[#d6333d]"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Phase Offset</span>
                  <span className="font-mono tabular-nums text-white">{Math.round(obsPhase * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.95}
                  step={0.05}
                  value={obsPhase}
                  onChange={(e) => setObsPhase(Number(e.target.value))}
                  className="w-full accent-[#d6333d]"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Default Size</span>
                  <span className="font-mono tabular-nums text-white">{obsScale.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.5}
                  step={0.05}
                  value={obsScale}
                  onChange={(e) => setObsScale(Number(e.target.value))}
                  className="w-full accent-[#d6333d]"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Default Angle</span>
                  <span className="font-mono tabular-nums text-white">{obsAngleDeg}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={obsAngleDeg}
                  onChange={(e) => setObsAngleDeg(Number(e.target.value))}
                  className="w-full accent-[#d6333d]"
                />
                <div className="mt-1.5 grid grid-cols-6 gap-1">
                  {ANGLE_SNAPS.map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => setObsAngleDeg(deg)}
                      className={`rounded py-1 text-[10px] font-mono tabular-nums cursor-pointer ${
                        obsAngleDeg === deg
                          ? 'bg-[#d6333d] text-white'
                          : 'border border-white/10 bg-[#0e1014] text-slate-400 hover:text-white'
                      }`}
                    >
                      {deg}°
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setLevel((prev) => ({ ...prev, obstacles: [], traps: [] }));
                  setSelectedItem(null);
                }}
                className="flex-1 rounded border border-white/15 py-1.5 text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Clear Traps
              </button>
              <button
                type="button"
                onClick={() => {
                  setLevel(makeStarterLevel());
                  setSelectedItem(null);
                }}
                className="flex-1 rounded border border-white/15 py-1.5 text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Reset Grid
              </button>
            </div>
          </div>
        </aside>

        {/* Live Editable Realistic Board Canvas + Always-Visible Transform Bar */}
        <div className="xl:col-span-9 flex flex-col gap-4">
          {/* Always-Visible Obstacle / Trap Size & Angle Studio Bar */}
          <div className="rounded-lg border border-amber-400/35 bg-[#14171e] p-4">
            {selectedObstacle || selectedTrap ? (
              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <MousePointer2 className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="font-display text-sm font-semibold text-white">
                      {selectedObstacle
                        ? `Editing Orb · ${selectedObstacle.kind}`
                        : `Editing Trap · ${selectedTrap!.trap}`}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      (adjust Size, Angle &amp; Span live)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={applyCurrentSizeAngleToAll}
                      className="rounded border border-amber-400/35 bg-amber-400/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-400/20 cursor-pointer whitespace-nowrap"
                    >
                      Apply to All
                    </button>
                    <button
                      type="button"
                      onClick={duplicateSelected}
                      className="inline-flex items-center gap-1 rounded border border-white/15 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
                    >
                      <Copy className="w-3 h-3" />
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={deleteSelected}
                      className="inline-flex items-center gap-1 rounded border border-red-500/35 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/15 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                  {/* Size Slider */}
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Size</span>
                      <span className="font-mono tabular-nums text-amber-300 font-semibold">
                        {selectedObstacle
                          ? `${selectedObstacle.radius.toFixed(2)}r`
                          : selectedTrap!.trap === 'saw'
                            ? `${selectedTrap!.radius.toFixed(2)}r`
                            : `${(selectedTrap!.scale ?? 1).toFixed(2)}×`}
                      </span>
                    </div>
                    {selectedObstacle ? (
                      <input
                        type="range"
                        min={0.12}
                        max={1.2}
                        step={0.02}
                        value={selectedObstacle.radius}
                        onChange={(e) => updateSelectedObstacle({ radius: Number(e.target.value) })}
                        className="w-full accent-amber-400"
                      />
                    ) : selectedTrap!.trap === 'saw' ? (
                      <input
                        type="range"
                        min={0.22}
                        max={1.3}
                        step={0.04}
                        value={selectedTrap!.radius}
                        onChange={(e) => {
                          const r = Number(e.target.value);
                          updateSelectedTrap((t) => (t.trap === 'saw' ? { ...t, radius: r } : t));
                        }}
                        className="w-full accent-amber-400"
                      />
                    ) : (
                      <input
                        type="range"
                        min={0.4}
                        max={2.5}
                        step={0.05}
                        value={selectedTrap!.scale ?? 1}
                        onChange={(e) => {
                          const sc = Number(e.target.value);
                          updateSelectedTrap((t) => ({ ...t, scale: sc }));
                        }}
                        className="w-full accent-amber-400"
                      />
                    )}
                  </div>

                  {/* Angle Slider + Quick Snaps */}
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Angle</span>
                      <span className="font-mono tabular-nums text-amber-300 font-semibold">
                        {radToDeg(selectedObstacle ? (selectedObstacle.angle ?? 0) : (selectedTrap!.angle ?? 0))}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={1}
                      value={radToDeg(selectedObstacle ? (selectedObstacle.angle ?? 0) : (selectedTrap!.angle ?? 0))}
                      onChange={(e) => {
                        const rad = degToRad(Number(e.target.value));
                        if (selectedObstacle) {
                          updateSelectedObstacle({ angle: rad });
                        } else {
                          updateSelectedTrap((t) => {
                            if (t.trap === 'laser' || t.trap === 'tesla' || t.trap === 'saw') {
                              const seg = rotateSegment(t.x1, t.y1, t.x2, t.y2, rad);
                              return { ...t, ...seg, angle: rad };
                            }
                            return { ...t, angle: rad };
                          });
                        }
                      }}
                      className="w-full accent-amber-400"
                    />
                    <div className="mt-1.5 grid grid-cols-6 gap-1">
                      {ANGLE_SNAPS.map((deg) => {
                        const curDeg = radToDeg(
                          selectedObstacle ? (selectedObstacle.angle ?? 0) : (selectedTrap!.angle ?? 0)
                        );
                        return (
                          <button
                            key={deg}
                            type="button"
                            onClick={() => {
                              const rad = degToRad(deg);
                              if (selectedObstacle) {
                                updateSelectedObstacle({ angle: rad });
                              } else {
                                updateSelectedTrap((t) => {
                                  if (t.trap === 'laser' || t.trap === 'tesla' || t.trap === 'saw') {
                                    const seg = rotateSegment(t.x1, t.y1, t.x2, t.y2, rad);
                                    return { ...t, ...seg, angle: rad };
                                  }
                                  return { ...t, angle: rad };
                                });
                              }
                            }}
                            className={`rounded py-0.5 text-[10px] font-mono tabular-nums cursor-pointer ${
                              curDeg === deg
                                ? 'bg-amber-400 text-[#0e1014] font-semibold'
                                : 'border border-white/10 bg-[#0e1014] text-slate-400 hover:text-white'
                            }`}
                          >
                            {deg}°
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Length / Span or Speed */}
                  <div>
                    {selectedObstacle ? (
                      <>
                        <div className="flex justify-between text-slate-400 mb-1">
                          <span>Speed</span>
                          <span className="font-mono tabular-nums text-white">
                            {selectedObstacle.speed.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.1}
                          max={1.8}
                          step={0.05}
                          value={selectedObstacle.speed}
                          onChange={(e) => updateSelectedObstacle({ speed: Number(e.target.value) })}
                          className="w-full accent-amber-400"
                        />
                        <div className="mt-2 flex justify-between text-slate-400 mb-1">
                          <span>Path Span</span>
                          <span className="font-mono tabular-nums text-white">
                            {(
                              selectedObstacle.kind === 'linear'
                                ? Math.hypot(
                                    selectedObstacle.x2 - selectedObstacle.x1,
                                    selectedObstacle.y2 - selectedObstacle.y1
                                  ) / 2
                                : selectedObstacle.kind === 'orbit'
                                  ? selectedObstacle.orbitRadius
                                  : selectedObstacle.rx
                            ).toFixed(1)}t
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={6}
                          step={0.25}
                          value={
                            selectedObstacle.kind === 'linear'
                              ? Math.hypot(
                                  selectedObstacle.x2 - selectedObstacle.x1,
                                  selectedObstacle.y2 - selectedObstacle.y1
                                ) / 2
                              : selectedObstacle.kind === 'orbit'
                                ? selectedObstacle.orbitRadius
                                : selectedObstacle.rx
                          }
                          onChange={(e) => resizeSelectedSegment(Number(e.target.value))}
                          className="w-full accent-amber-400"
                        />
                      </>
                    ) : selectedTrap!.trap === 'laser' ||
                      selectedTrap!.trap === 'tesla' ||
                      selectedTrap!.trap === 'saw' ||
                      selectedTrap!.trap === 'flame' ? (
                      <>
                        <div className="flex justify-between text-slate-400 mb-1">
                          <span>Length / Span</span>
                          <span className="font-mono tabular-nums text-white">
                            {(
                              selectedTrap!.trap === 'flame'
                                ? selectedTrap!.length / 2
                                : Math.hypot(
                                    selectedTrap!.x2 - selectedTrap!.x1,
                                    selectedTrap!.y2 - selectedTrap!.y1
                                  ) / 2
                            ).toFixed(1)}t
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.8}
                          max={8}
                          step={0.25}
                          value={
                            selectedTrap!.trap === 'flame'
                              ? selectedTrap!.length / 2
                              : Math.hypot(
                                  selectedTrap!.x2 - selectedTrap!.x1,
                                  selectedTrap!.y2 - selectedTrap!.y1
                                ) / 2
                          }
                          onChange={(e) => resizeSelectedSegment(Number(e.target.value))}
                          className="w-full accent-amber-400"
                        />
                      </>
                    ) : (
                      <div className="text-[11px] text-slate-400 pt-5">
                        Drag Size &amp; Angle to transform this {selectedTrap!.trap} trap live.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <MousePointer2 className="w-3.5 h-3.5 text-amber-400" />
                  Select any obstacle or trap on the board (or in the list below) to change its Size &amp; Angle live.
                </span>
                <button
                  type="button"
                  onClick={() => setTool('select')}
                  className="rounded border border-white/15 px-2.5 py-1 text-[11px] text-white hover:bg-white/10 cursor-pointer"
                >
                  Use Select Tool
                </button>
              </div>
            )}
          </div>

          <div
            ref={wrapRef}
            className="h-[440px] md:h-[500px] w-full overflow-hidden rounded-lg border border-white/15 bg-[#0c0e12]"
          >
            <canvas
              ref={canvasRef}
              className={`block h-full w-full ${tool === 'select' ? 'cursor-pointer' : 'cursor-crosshair'}`}
              onPointerDown={(e) => {
                isPointerDownRef.current = true;
                const pt = getWorldPointFromPointer(e);
                if (pt) applyTool(pt.col, pt.row, pt.wx, pt.wy, false);
              }}
              onPointerMove={(e) => {
                if (!isPointerDownRef.current) return;
                const pt = getWorldPointFromPointer(e);
                if (pt) applyTool(pt.col, pt.row, pt.wx, pt.wy, true);
              }}
              onPointerUp={() => {
                isPointerDownRef.current = false;
              }}
              onPointerLeave={() => {
                isPointerDownRef.current = false;
              }}
            />
          </div>

          {/* Clickable Quick-Picker Strip for Every Placed Obstacle & Trap */}
          {(level.obstacles.length > 0 || (level.traps || []).length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500 mr-1">Edit:</span>
              {level.obstacles.map((ob, idx) => {
                const active = selectedItem?.kind === 'obstacle' && selectedItem.id === ob.id;
                return (
                  <button
                    key={ob.id}
                    type="button"
                    onClick={() => {
                      setSelectedItem({ kind: 'obstacle', id: ob.id });
                      setTool('select');
                    }}
                    className={`rounded px-2.5 py-1 text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                      active
                        ? 'bg-amber-400 text-[#0e1014] font-semibold'
                        : 'border border-white/12 bg-[#14171e] text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    Orb {idx + 1} · {ob.kind} · {radToDeg(ob.angle ?? 0)}°
                  </button>
                );
              })}
              {(level.traps || []).map((tr, idx) => {
                const active = selectedItem?.kind === 'trap' && selectedItem.id === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => {
                      setSelectedItem({ kind: 'trap', id: tr.id });
                      setTool('select');
                    }}
                    className={`rounded px-2.5 py-1 text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                      active
                        ? 'bg-amber-400 text-[#0e1014] font-semibold'
                        : 'border border-white/12 bg-[#14171e] text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    {tr.trap} {idx + 1} · {radToDeg(tr.angle ?? 0)}°
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              Click any orb/trap chip above (or use Select / Edit) to customize Size, Angle &amp; Span.
            </span>
            <span className="font-mono tabular-nums">
              {level.cols}×{level.rows} · {level.coins.length} coins · {level.obstacles.length} orbs · {(level.traps || []).length} traps
            </span>
          </div>

          {/* Saved & Community Levels Shelf */}
          <section className="rounded-lg border border-white/10 bg-[#14171e] p-5">
            <h2 className="font-display text-base font-semibold text-white mb-3">
              Saved &amp; Community Levels ({customLevels.length})
            </h2>
            {customLevels.length === 0 ? (
              <p className="text-xs text-slate-400">
                No custom levels yet. Save or publish your first creation above.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {customLevels.map((cl) => {
                  const w = getWorldById(cl.worldId);
                  return (
                    <div
                      key={cl.id}
                      className="flex flex-col justify-between rounded-md border border-white/10 bg-[#0f1218] p-3.5"
                    >
                      <div>
                        <p className="text-xs text-slate-400 truncate">
                          W{String(w.id).padStart(2, '0')} {w.name} · {cl.author || 'Local'}
                        </p>
                        <h3 className="mt-0.5 font-display text-sm font-semibold text-white truncate">
                          {cl.name}
                        </h3>
                        <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                          {cl.coins.length} coins · {cl.obstacles.length} orbs
                        </p>
                      </div>

                      <div className="mt-3 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onTestPlay(cl)}
                          className="flex-1 rounded bg-[#d6333d] py-1.5 text-xs font-semibold text-white hover:bg-[#be2933] cursor-pointer"
                        >
                          Play
                        </button>
                        <button
                          type="button"
                          onClick={() => setLevel(cl)}
                          className="rounded border border-white/15 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onHostMultiplayer(cl)}
                          className="rounded border border-white/15 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
                        >
                          Host
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteLevel(cl.id)}
                          aria-label="Delete custom level"
                          className="rounded border border-white/10 p-1.5 text-slate-400 hover:text-red-400 hover:border-red-400/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
