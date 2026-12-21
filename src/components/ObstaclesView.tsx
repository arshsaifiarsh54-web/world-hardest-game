import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, Search, Wrench } from 'lucide-react';
import { drawObstacleShape } from '../game/engine';
import { evaluateObstaclePosition } from '../game/levelGenerator';
import {
  OBSTACLE_FINISHES,
  OBSTACLE_SHAPES,
  OBSTACLE_TYPES,
  TRAP_CATEGORIES,
} from '../game/obstacles';
import { drawTrapFloorLayer, drawTrapUpperLayer } from '../game/traps';
import type {
  ObstacleDef,
  ObstacleShape,
  ObstacleTypeDef,
  TrapCategory,
  TrapDef,
} from '../game/types';

function makePreviewObstacle(def: ObstacleTypeDef): ObstacleDef {
  if (def.motion === 'linear') {
    return { id: `p-${def.id}`, typeId: def.id, kind: 'linear', x1: 0.9, y1: 2.0, x2: 5.1, y2: 2.0, speed: def.defaultSpeed * 0.95, phase: 0, radius: 0.42, mode: 'sine' };
  }
  if (def.motion === 'orbit') {
    return { id: `p-${def.id}`, typeId: def.id, kind: 'orbit', cx: 3.0, cy: 2.0, orbitRadius: 1.25, speed: def.defaultSpeed * 0.8, phase: 0, radius: 0.4 };
  }
  if (def.motion === 'ellipse') {
    return { id: `p-${def.id}`, typeId: def.id, kind: 'ellipse', cx: 3.0, cy: 2.0, rx: 1.9, ry: 1.1, speed: def.defaultSpeed * 0.75, phase: 0, radius: 0.4 };
  }
  if (def.motion === 'figure8') {
    return { id: `p-${def.id}`, typeId: def.id, kind: 'figure8', cx: 3.0, cy: 2.0, rx: 2.0, ry: 1.05, speed: def.defaultSpeed * 0.65, phase: 0, radius: 0.38 };
  }
  if (def.motion === 'pendulum') {
    return { id: `p-${def.id}`, typeId: def.id, kind: 'pendulum', cx: 3.0, cy: 1.4, rx: 1.8, ry: 1.35, speed: def.defaultSpeed * 0.85, phase: 0, radius: 0.4 };
  }
  return { id: `p-${def.id}`, typeId: def.id, kind: def.motion, cx: 3.0, cy: 2.0, rx: 1.8, ry: 1.15, speed: def.defaultSpeed * 0.65, phase: 0, radius: 0.38, petals: def.petals };
}

function makePreviewTrap(def: ObstacleTypeDef): TrapDef | null {
  if (def.trap === 'laser') {
    return { id: `pt-${def.id}`, trap: 'laser', x1: 0.7, y1: 2.0, x2: 5.3, y2: 2.0, cycleSec: 2.8, onRatio: 0.48, warnSec: 0.55, phase: 0.15, color: def.finish.core };
  }
  if (def.trap === 'spikes') {
    return { id: `pt-${def.id}`, trap: 'spikes', x: 1.5, y: 1.0, w: 3, h: 2, cycleSec: 2.6, onRatio: 0.52, phase: 0.2 };
  }
  if (def.trap === 'gun') {
    return { id: `pt-${def.id}`, trap: 'gun', x: 0.9, y: 2.0, angle: 0, range: 4.8, fireInterval: 1.1, bulletSpeed: 4.4, phase: 0.1, color: def.finish.core };
  }
  if (def.trap === 'saw') {
    return { id: `pt-${def.id}`, trap: 'saw', x1: 0.9, y1: 2.0, x2: 5.1, y2: 2.0, speed: 0.45, phase: 0.1, radius: 0.55 };
  }
  if (def.trap === 'crusher') {
    return { id: `pt-${def.id}`, trap: 'crusher', x: 2.0, y: 0.4, w: 2, h: 1.3, dx: 0, dy: 1.9, cycleSec: 2.8, phase: 0.2 };
  }
  if (def.trap === 'flame') {
    return { id: `pt-${def.id}`, trap: 'flame', x: 0.9, y: 2.0, angle: 0, length: 4.2, width: 0.75, cycleSec: 2.6, onRatio: 0.52, phase: 0.15 };
  }
  if (def.trap === 'tesla') {
    return { id: `pt-${def.id}`, trap: 'tesla', x1: 0.9, y1: 2.0, x2: 5.1, y2: 2.0, cycleSec: 2.6, onRatio: 0.5, phase: 0.15 };
  }
  return null;
}

function ObstaclePreviewCanvas({ def }: { def: ObstacleTypeDef }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const trap = makePreviewTrap(def);
    const obs = trap ? null : makePreviewObstacle(def);
    let raf = 0;
    const start = performance.now();

    const w = 180;
    const h = 112;
    const ts = 28;
    const ox = (w - 6 * ts) / 2;
    const oy = (h - 4 * ts) / 2;

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, w, h);

      // Honed dark stone checkerboard studio floor
      const tile = 20;
      for (let r = 0; r < Math.ceil(h / tile); r++) {
        for (let c = 0; c < Math.ceil(w / tile); c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#1d222d' : '#161a23';
          ctx.fillRect(c * tile, r * tile, tile, tile);
        }
      }

      if (trap) {
        drawTrapFloorLayer(ctx, trap, ox, oy, ts, t);
        drawTrapUpperLayer(ctx, trap, ox, oy, ts, t);
      } else if (obs) {
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const period = Math.abs(obs.speed) > 0.001 ? 1 / Math.abs(obs.speed) : 1;
        const steps = 44;
        for (let i = 0; i <= steps; i++) {
          const pt = evaluateObstaclePosition(obs, (i / steps) * period * (obs.kind === 'spiral' ? 2 : 1));
          const px = ox + pt.x * ts;
          const py = oy + pt.y * ts;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        const pos = evaluateObstaclePosition(obs, t);
        drawObstacleShape(ctx, ox + pos.x * ts, oy + pos.y * ts, 13, def.shape, def.finish, t * def.spinRate);
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [def]);

  return (
    <canvas
      ref={ref}
      width={180}
      height={112}
      className="h-28 w-full rounded border border-white/10 bg-[#151921] block"
    />
  );
}

interface ObstaclesViewProps {
  onTestObstacle: (typeId: number) => void;
  onUseInCreator: (typeId: number) => void;
}

const PAGE_SIZE = 24;

export function ObstaclesView({ onTestObstacle, onUseInCreator }: ObstaclesViewProps) {
  const [query, setQuery] = useState('');
  const [trapFilter, setTrapFilter] = useState<TrapCategory | 'all'>('all');
  const [shapeFilter, setShapeFilter] = useState<ObstacleShape | 'all'>('all');
  const [finishFilter, setFinishFilter] = useState<number | 'all'>('all');
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OBSTACLE_TYPES.filter((o) => {
      if (trapFilter !== 'all' && o.trap !== trapFilter) return false;
      if (shapeFilter !== 'all' && o.shape !== shapeFilter) return false;
      if (finishFilter !== 'all' && o.finish.id !== finishFilter) return false;
      if (q) {
        return (
          o.name.toLowerCase().includes(q) ||
          String(o.id).includes(q) ||
          o.trapLabel.toLowerCase().includes(q) ||
          o.motionLabel.toLowerCase().includes(q) ||
          o.shapeLabel.toLowerCase().includes(q) ||
          o.finish.name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [query, trapFilter, shapeFilter, finishFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visible = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <main className="mx-auto max-w-7xl px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-white/10 pb-8">
        <div>
          <p className="text-xs font-medium text-slate-400 tabular-nums">
            8 Trap Families · Lasers · Floor Spikes · Turret Guns · Buzzsaws · Crushers · Flame Jets · Tesla Coils
          </p>
          <h1 className="mt-2 font-display text-3xl md:text-4xl font-semibold text-white tracking-tight">
            Trap &amp; Obstacle Codex
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search laser, gun, spike…"
              className="w-56 rounded-md border border-white/12 bg-[#14171e] pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-white/30 focus:outline-none"
            />
          </div>
          <select
            value={trapFilter}
            onChange={(e) => {
              setTrapFilter(e.target.value as TrapCategory | 'all');
              setPage(0);
            }}
            className="rounded-md border border-white/12 bg-[#14171e] px-3 py-2 text-xs text-white focus:outline-none"
          >
            <option value="all">All Traps (8 Families)</option>
            {TRAP_CATEGORIES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <select
            value={shapeFilter}
            onChange={(e) => {
              setShapeFilter(e.target.value as ObstacleShape | 'all');
              setPage(0);
            }}
            className="rounded-md border border-white/12 bg-[#14171e] px-3 py-2 text-xs text-white focus:outline-none"
          >
            <option value="all">All Shapes (10)</option>
            {OBSTACLE_SHAPES.map((s) => (
              <option key={s.shape} value={s.shape}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            value={finishFilter}
            onChange={(e) => {
              setFinishFilter(e.target.value === 'all' ? 'all' : Number(e.target.value));
              setPage(0);
            }}
            className="rounded-md border border-white/12 bg-[#14171e] px-3 py-2 text-xs text-white focus:outline-none"
          >
            <option value="all">All Finishes (10)</option>
            {OBSTACLE_FINISHES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Results meta + Pagination */}
      <div className="mt-6 flex items-center justify-between text-xs text-slate-400">
        <span className="tabular-nums">
          Showing {filtered.length === 0 ? 0 : safePage * PAGE_SIZE + 1}–{Math.min(filtered.length, (safePage + 1) * PAGE_SIZE)} of {filtered.length} traps
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="inline-flex items-center gap-1 rounded border border-white/15 px-2.5 py-1 text-slate-200 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <span className="font-mono tabular-nums text-slate-300 px-1">
            {safePage + 1}/{totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            className="inline-flex items-center gap-1 rounded border border-white/15 px-2.5 py-1 text-slate-200 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Animated Trap & Obstacle Grid */}
      <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {visible.map((def) => (
          <div
            key={def.id}
            className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#14171e] p-3.5 hover:border-white/25 transition-colors"
          >
            <div>
              <ObstaclePreviewCanvas def={def} />
              <p className="mt-3 text-[11px] font-mono tabular-nums text-slate-400">
                #{String(def.id).padStart(3, '0')} · {def.trapLabel}
              </p>
              <h2 className="mt-0.5 font-display text-sm font-semibold text-white truncate">
                {def.name}
              </h2>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onTestObstacle(def.id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded bg-[#d6333d] py-1.5 text-xs font-semibold text-white hover:bg-[#be2933] cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                Test
              </button>
              <button
                type="button"
                onClick={() => onUseInCreator(def.id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded border border-white/15 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                <Wrench className="w-3 h-3" />
                Creator
              </button>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
