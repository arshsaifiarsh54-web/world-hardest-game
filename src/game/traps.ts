import type { TrapDef } from './types';

/**
 * Deterministic cycle helper returning phase in [0, 1).
 */
function cyclePhase(timeSec: number, cycleSec: number, phase: number): number {
  const safe = Math.max(0.5, cycleSec);
  return (((timeSec / safe + phase) % 1) + 1) % 1;
}

/**
 * Evaluates active state for laser/spikes/flame/tesla:
 * - 'idle': safe
 * - 'warn': telegraphing before activation (safe!)
 * - 'active': lethal!
 */
export function getTimedTrapState(
  timeSec: number,
  cycleSec: number,
  onRatio: number,
  phase: number,
  warnFraction = 0.22
): { state: 'idle' | 'warn' | 'active'; p: number; progress: number } {
  const p = cyclePhase(timeSec, cycleSec, phase);
  const clampedOn = Math.max(0.18, Math.min(0.65, onRatio));
  const warnStart = 1 - clampedOn - warnFraction;
  const activeStart = 1 - clampedOn;

  if (p >= activeStart) {
    return { state: 'active', p, progress: (p - activeStart) / clampedOn };
  }
  if (p >= Math.max(0, warnStart)) {
    const denom = Math.max(0.01, activeStart - Math.max(0, warnStart));
    return { state: 'warn', p, progress: (p - Math.max(0, warnStart)) / denom };
  }
  return { state: 'idle', p, progress: p / Math.max(0.01, Math.max(0.01, warnStart)) };
}

export function getCrusherPosition(
  trap: Extract<TrapDef, { trap: 'crusher' }>,
  timeSec: number
): { x: number; y: number; slammed: boolean; ratio: number } {
  const p = cyclePhase(timeSec, trap.cycleSec, trap.phase);
  // 0..0.38 idle at rest, 0.38..0.52 fast slam out, 0.52..0.70 hold slammed, 0.70..0.95 retract
  let ratio = 0;
  let slammed = false;
  if (p < 0.38) {
    ratio = 0;
  } else if (p < 0.52) {
    const t = (p - 0.38) / 0.14;
    ratio = t * t; // accelerating hydraulic slam
    slammed = ratio > 0.75;
  } else if (p < 0.7) {
    ratio = 1;
    slammed = true;
  } else if (p < 0.96) {
    const t = (p - 0.7) / 0.26;
    ratio = 1 - t;
  }
  return {
    x: trap.x + trap.dx * ratio,
    y: trap.y + trap.dy * ratio,
    slammed,
    ratio,
  };
}

export function getSawPosition(
  trap: Extract<TrapDef, { trap: 'saw' }>,
  timeSec: number
): { x: number; y: number } {
  const raw = (((timeSec * trap.speed + trap.phase) % 1) + 1) % 1;
  const t = raw < 0.5 ? raw * 2 : (1 - raw) * 2;
  return {
    x: trap.x1 + (trap.x2 - trap.x1) * t,
    y: trap.y1 + (trap.y2 - trap.y1) * t,
  };
}

function getTrapScale(trap: { scale?: number }): number {
  return Math.max(0.4, Math.min(2.5, trap.scale ?? 1));
}

function pointInRotatedRect(
  px: number,
  py: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  angle: number,
  pad: number
): boolean {
  const cx = rx + rw / 2;
  const cy = ry + rh / 2;
  if (!angle) {
    return (
      px > cx - rw / 2 - pad &&
      px < cx + rw / 2 + pad &&
      py > cy - rh / 2 - pad &&
      py < cy + rh / 2 + pad
    );
  }
  const cos = Math.cos(-angle);
  const sin = Math.sin(-angle);
  const dx = px - cx;
  const dy = py - cy;
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  return Math.abs(lx) < rw / 2 + pad && Math.abs(ly) < rh / 2 + pad;
}

export function getGunBullets(
  trap: Extract<TrapDef, { trap: 'gun' }>,
  timeSec: number
): Array<{ x: number; y: number; dist: number }> {
  const sc = getTrapScale(trap);
  const interval = Math.max(0.45, trap.fireInterval);
  const life = trap.range / Math.max(1, trap.bulletSpeed);
  const bullets: Array<{ x: number; y: number; dist: number }> = [];
  const offset = trap.phase * interval;
  const tAdj = timeSec + offset;
  const currentShot = Math.floor(tAdj / interval);
  const cos = Math.cos(trap.angle);
  const sin = Math.sin(trap.angle);

  for (let i = 0; i < 4; i++) {
    const shotIndex = currentShot - i;
    if (shotIndex < 0) continue;
    const age = tAdj - shotIndex * interval;
    if (age >= 0 && age <= life) {
      const dist = 0.42 * sc + age * trap.bulletSpeed;
      if (dist <= trap.range) {
        bullets.push({
          x: trap.x + cos * dist,
          y: trap.y + sin * dist,
          dist,
        });
      }
    }
  }
  return bullets;
}

// Point-to-segment distance helper for lasers, tesla arcs, and flame cones
function distPointToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.00001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/**
 * Checks whether the player square collides with ANY active physical trap.
 */
export function playerHitsTrap(
  px: number,
  py: number,
  halfSize: number,
  trap: TrapDef,
  timeSec: number
): boolean {
  const fair = halfSize * 0.84;

  if (trap.trap === 'laser') {
    const { state } = getTimedTrapState(timeSec, trap.cycleSec, trap.onRatio, trap.phase, 0.2);
    if (state !== 'active') return false;
    const sc = getTrapScale(trap);
    return distPointToSegment(px, py, trap.x1, trap.y1, trap.x2, trap.y2) < fair + 0.1 * sc;
  }

  if (trap.trap === 'tesla') {
    const { state } = getTimedTrapState(timeSec, trap.cycleSec, trap.onRatio, trap.phase, 0.22);
    if (state !== 'active') return false;
    const sc = getTrapScale(trap);
    return distPointToSegment(px, py, trap.x1, trap.y1, trap.x2, trap.y2) < fair + 0.14 * sc;
  }

  if (trap.trap === 'spikes') {
    const { state } = getTimedTrapState(timeSec, trap.cycleSec, trap.onRatio, trap.phase, 0.22);
    if (state !== 'active') return false;
    const sc = getTrapScale(trap);
    const sw = trap.w * sc;
    const sh = trap.h * sc;
    const rx = trap.x + (trap.w - sw) / 2;
    const ry = trap.y + (trap.h - sh) / 2;
    return pointInRotatedRect(px, py, rx, ry, sw, sh, trap.angle || 0, fair - 0.12);
  }

  if (trap.trap === 'gun') {
    const sc = getTrapScale(trap);
    const bullets = getGunBullets(trap, timeSec);
    for (const b of bullets) {
      if (Math.hypot(px - b.x, py - b.y) < fair + 0.16 * sc) return true;
    }
    return false;
  }

  if (trap.trap === 'saw') {
    const pos = getSawPosition(trap, timeSec);
    return Math.hypot(px - pos.x, py - pos.y) < fair + trap.radius * 0.88;
  }

  if (trap.trap === 'crusher') {
    const pos = getCrusherPosition(trap, timeSec);
    const sc = getTrapScale(trap);
    const sw = trap.w * sc;
    const sh = trap.h * sc;
    const rx = pos.x + (trap.w - sw) / 2;
    const ry = pos.y + (trap.h - sh) / 2;
    return pointInRotatedRect(px, py, rx, ry, sw, sh, trap.angle || 0, fair - 0.08);
  }

  // flame jet
  const sc = getTrapScale(trap);
  const { state, progress } = getTimedTrapState(timeSec, trap.cycleSec, trap.onRatio, trap.phase, 0.2);
  if (state !== 'active') return false;
  const reach = trap.length * sc * Math.min(1, progress * 3.5);
  const ex = trap.x + Math.cos(trap.angle) * reach;
  const ey = trap.y + Math.sin(trap.angle) * reach;
  return distPointToSegment(px, py, trap.x, trap.y, ex, ey) < fair + trap.width * sc * 0.52;
}

/**
 * Renders floor-layer traps (spikes plate, saw trench, flame grate) underneath the player cube.
 */
export function drawTrapFloorLayer(
  ctx: CanvasRenderingContext2D,
  trap: TrapDef,
  ox: number,
  oy: number,
  ts: number,
  timeSec: number
): void {
  if (trap.trap === 'spikes') {
    const sc = getTrapScale(trap);
    const { state, progress } = getTimedTrapState(timeSec, trap.cycleSec, trap.onRatio, trap.phase, 0.22);
    const w = trap.w * ts * sc;
    const h = trap.h * ts * sc;
    const cxPlate = ox + (trap.x + trap.w / 2) * ts;
    const cyPlate = oy + (trap.y + trap.h / 2) * ts;

    ctx.save();
    ctx.translate(cxPlate, cyPlate);
    if (trap.angle) ctx.rotate(trap.angle);
    const x = -w / 2;
    const y = -h / 2;
    // Recessed bolted steel plate
    ctx.fillStyle = '#1d222c';
    ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    ctx.strokeStyle = state === 'warn' ? '#f59e0b' : state === 'active' ? '#ef4444' : '#475569';
    ctx.lineWidth = state === 'idle' ? 1.5 : 2.5;
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);

    // Draw individual spike sockets per tile
    const sts = ts * sc;
    for (let ry = 0; ry < trap.h; ry++) {
      for (let rx = 0; rx < trap.w; rx++) {
        for (let sy = 0; sy < 2; sy++) {
          for (let sx = 0; sx < 2; sx++) {
            const cx = x + (rx + (sx === 0 ? 0.3 : 0.7)) * sts;
            const cy = y + (ry + (sy === 0 ? 0.3 : 0.7)) * sts;

            // Dark socket hole
            ctx.fillStyle = '#090b10';
            ctx.beginPath();
            ctx.arc(cx, cy, sts * 0.11, 0, Math.PI * 2);
            ctx.fill();

            if (state === 'warn') {
              // Glinting amber/silver tip peeking out
              ctx.fillStyle = progress > 0.5 ? '#fbbf24' : '#94a3b8';
              ctx.beginPath();
              ctx.arc(cx, cy, sts * 0.065, 0, Math.PI * 2);
              ctx.fill();
            } else if (state === 'active') {
              // Sharp gleaming pyramid steel spike popping up
              const r = sts * 0.15;
              const hOff = sts * 0.09;
              ctx.fillStyle = 'rgba(0,0,0,0.4)';
              ctx.beginPath();
              ctx.ellipse(cx + 3, cy + 4, r, r * 0.7, 0, 0, Math.PI * 2);
              ctx.fill();

              // Faceted metallic pyramid
              ctx.fillStyle = '#cbd5e1';
              ctx.beginPath();
              ctx.moveTo(cx, cy - r - hOff);
              ctx.lineTo(cx + r, cy + r * 0.5);
              ctx.lineTo(cx, cy + r * 0.85);
              ctx.closePath();
              ctx.fill();

              ctx.fillStyle = '#64748b';
              ctx.beginPath();
              ctx.moveTo(cx, cy - r - hOff);
              ctx.lineTo(cx - r, cy + r * 0.5);
              ctx.lineTo(cx, cy + r * 0.85);
              ctx.closePath();
              ctx.fill();

              // Blood-crimson sharp tip accent for unmistakable hazard readability
              ctx.fillStyle = '#ef4444';
              ctx.beginPath();
              ctx.arc(cx, cy - r - hOff + 2, Math.max(1.8, sts * 0.032), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
    }
    ctx.restore();
  } else if (trap.trap === 'saw') {
    const x1 = ox + trap.x1 * ts;
    const y1 = oy + trap.y1 * ts;
    const x2 = ox + trap.x2 * ts;
    const y2 = oy + trap.y2 * ts;
    ctx.save();
    // Recessed bolted rail trench
    ctx.strokeStyle = '#0c0f14';
    ctx.lineWidth = Math.max(7, ts * 0.22);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(2, ts * 0.06);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // End bumpers
    [
      [x1, y1],
      [x2, y2],
    ].forEach(([bx, by]) => {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(bx, by, ts * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    ctx.restore();
  } else if (trap.trap === 'flame') {
    const sc = getTrapScale(trap);
    const vx = ox + trap.x * ts;
    const vy = oy + trap.y * ts;
    const sts = ts * sc;
    const { state } = getTimedTrapState(timeSec, trap.cycleSec, trap.onRatio, trap.phase, 0.2);
    ctx.save();
    ctx.translate(vx, vy);
    ctx.rotate(trap.angle);
    // Brass burner nozzle plate
    ctx.fillStyle = '#1f1916';
    ctx.fillRect(-sts * 0.28, -sts * 0.28, sts * 0.56, sts * 0.56);
    ctx.strokeStyle = state === 'active' ? '#f97316' : state === 'warn' ? '#fbbf24' : '#9a3412';
    ctx.lineWidth = 2;
    ctx.strokeRect(-sts * 0.28, -sts * 0.28, sts * 0.56, sts * 0.56);
    // Grate slits
    ctx.fillStyle = state === 'active' ? '#fdba74' : state === 'warn' ? '#ea580c' : '#451a03';
    for (let i = -1; i <= 1; i++) {
      ctx.fillRect(-sts * 0.18, i * sts * 0.12 - 2, sts * 0.36, 4);
    }
    ctx.restore();
  }
}

/**
 * Renders upper-layer traps (laser beams, turret guns & bullets, buzzsaws, hydraulic crushers, flame jets, tesla arcs).
 */
export function drawTrapUpperLayer(
  ctx: CanvasRenderingContext2D,
  trap: TrapDef,
  ox: number,
  oy: number,
  ts: number,
  timeSec: number
): void {
  if (trap.trap === 'laser') {
    const sc = getTrapScale(trap);
    const { state, progress } = getTimedTrapState(timeSec, trap.cycleSec, trap.onRatio, trap.phase, 0.2);
    const x1 = ox + trap.x1 * ts;
    const y1 = oy + trap.y1 * ts;
    const x2 = ox + trap.x2 * ts;
    const y2 = oy + trap.y2 * ts;

    ctx.save();
    if (state === 'warn') {
      // Dashed amber/red targeting beam telegraph
      ctx.strokeStyle = trap.color;
      ctx.globalAlpha = 0.28 + 0.5 * Math.abs(Math.sin(progress * Math.PI * 6));
      ctx.lineWidth = Math.max(1.5, 2 * sc);
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (state === 'active') {
      // Outer plasma glow
      ctx.strokeStyle = trap.color;
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = Math.max(8, ts * 0.34 * sc);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Intense mid beam
      ctx.globalAlpha = 0.92;
      ctx.lineWidth = Math.max(4, ts * 0.16 * sc);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Hot white core
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.8, ts * 0.065 * sc);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // Emitter housings bolted at both ends
    ctx.globalAlpha = 1;
    [
      [x1, y1],
      [x2, y2],
    ].forEach(([ex, ey]) => {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex, ey, ts * 0.22 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = state === 'active' ? '#ffffff' : '#64748b';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = state === 'active' ? trap.color : state === 'warn' ? '#fbbf24' : '#334155';
      ctx.beginPath();
      ctx.arc(ex, ey, ts * 0.1 * sc, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  } else if (trap.trap === 'tesla') {
    const sc = getTrapScale(trap);
    const { state, progress } = getTimedTrapState(timeSec, trap.cycleSec, trap.onRatio, trap.phase, 0.22);
    const x1 = ox + trap.x1 * ts;
    const y1 = oy + trap.y1 * ts;
    const x2 = ox + trap.x2 * ts;
    const y2 = oy + trap.y2 * ts;

    ctx.save();
    if (state === 'warn') {
      ctx.strokeStyle = '#a78bfa';
      ctx.globalAlpha = 0.25 + 0.45 * progress;
      ctx.lineWidth = Math.max(1.5, 1.5 * sc);
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (state === 'active') {
      // Jagged animated crackling electric arc
      const segs = 12;
      for (let bolt = 0; bolt < 2; bolt++) {
        ctx.beginPath();
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          let px = x1 + (x2 - x1) * t;
          let py = y1 + (y2 - y1) * t;
          if (i > 0 && i < segs) {
            const perp = Math.hypot(x2 - x1, y2 - y1) || 1;
            const nx = -(y2 - y1) / perp;
            const ny = (x2 - x1) / perp;
            const jitter = Math.sin(timeSec * 42 + i * 3.7 + bolt * 9.1) * ts * 0.22 * sc;
            px += nx * jitter;
            py += ny * jitter;
          }
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = bolt === 0 ? 'rgba(139, 92, 246, 0.85)' : '#f5f3ff';
        ctx.lineWidth = bolt === 0 ? Math.max(5, ts * 0.18 * sc) : Math.max(1.8, ts * 0.06 * sc);
        ctx.stroke();
      }
    }

    // Twin copper Tesla pylons
    [
      [x1, y1],
      [x2, y2],
    ].forEach(([px, py]) => {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.arc(px + 3, py + 4, ts * 0.25 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      ctx.arc(px, py, ts * 0.24 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = state === 'active' ? '#ede9fe' : '#a78bfa';
      ctx.beginPath();
      ctx.arc(px, py, ts * 0.1 * sc, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  } else if (trap.trap === 'gun') {
    const sc = getTrapScale(trap);
    const sts = ts * sc;
    const gx = ox + trap.x * ts;
    const gy = oy + trap.y * ts;
    const bullets = getGunBullets(trap, timeSec);

    // Draw flying tracer bullets first
    ctx.save();
    for (const b of bullets) {
      const bx = ox + b.x * ts;
      const by = oy + b.y * ts;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(trap.angle);
      // Glowing tracer tail
      const tailGrad = ctx.createLinearGradient(-sts * 0.35, 0, sts * 0.12, 0);
      tailGrad.addColorStop(0, 'rgba(255,255,255,0)');
      tailGrad.addColorStop(0.65, trap.color);
      tailGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = tailGrad;
      ctx.beginPath();
      ctx.ellipse(-sts * 0.08, 0, sts * 0.24, sts * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bullet core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sts * 0.05, 0, sts * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Turret base & rotating barrel
    const interval = Math.max(0.45, trap.fireInterval);
    const localAge = ((timeSec + trap.phase * interval) % interval + interval) % interval;
    const recoil = localAge < 0.12 ? (1 - localAge / 0.12) * sts * 0.12 : 0;

    ctx.translate(gx, gy);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.arc(3, 4, sts * 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, sts * 0.29, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.rotate(trap.angle);
    // Machined cannon barrel
    ctx.fillStyle = '#334155';
    ctx.fillRect(-recoil, -sts * 0.11, sts * 0.44, sts * 0.22);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-recoil, -sts * 0.11, sts * 0.44, sts * 0.22);

    // Muzzle flash
    if (localAge < 0.09) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.beginPath();
      ctx.arc(sts * 0.46 - recoil, 0, sts * 0.16 * (1 - localAge / 0.09), 0, Math.PI * 2);
      ctx.fill();
    }

    // Center cap bolt
    ctx.fillStyle = trap.color;
    ctx.beginPath();
    ctx.arc(0, 0, sts * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (trap.trap === 'saw') {
    const pos = getSawPosition(trap, timeSec);
    const sx = ox + pos.x * ts;
    const sy = oy + pos.y * ts;
    const r = trap.radius * ts;
    const angle = timeSec * 12;

    ctx.save();
    ctx.translate(sx + 3, sy + 4);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.02, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);

    // 14-tooth industrial steel circular buzzsaw blade
    const teeth = 14;
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? r * 1.08 : r * 0.72;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r * 1.08);
    grad.addColorStop(0, '#f1f5f9');
    grad.addColorStop(0.55, '#94a3b8');
    grad.addColorStop(1, '#334155');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Crimson spinning warning rim + central arbor bolt
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = Math.max(2, r * 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (trap.trap === 'crusher') {
    const sc = getTrapScale(trap);
    const pos = getCrusherPosition(trap, timeSec);
    const w = trap.w * ts * sc;
    const h = trap.h * ts * sc;
    const cxTarget = ox + (trap.x + trap.dx + trap.w / 2) * ts;
    const cyTarget = oy + (trap.y + trap.dy + trap.h / 2) * ts;
    const cxBlock = ox + (pos.x + trap.w / 2) * ts;
    const cyBlock = oy + (pos.y + trap.h / 2) * ts;
    const angle = trap.angle || 0;

    ctx.save();
    // Draw slam track shadow region
    ctx.save();
    ctx.translate(cxTarget, cyTarget);
    if (angle) ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
    ctx.restore();

    ctx.translate(cxBlock, cyBlock);
    if (angle) ctx.rotate(angle);

    // Block drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-w / 2 + 4, -h / 2 + 6, w, h);

    // Heavy machined steel anvil block
    const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    g.addColorStop(0, '#475569');
    g.addColorStop(0.5, '#334155');
    g.addColorStop(1, '#0f172a');
    ctx.fillStyle = g;
    ctx.fillRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);

    // Hazard diagonal yellow/black chevron border stripes
    ctx.strokeStyle = pos.slammed ? '#ef4444' : '#f59e0b';
    ctx.lineWidth = 3;
    ctx.strokeRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6);

    // Cross X structural steel brace
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 6, -h / 2 + 6);
    ctx.lineTo(w / 2 - 6, h / 2 - 6);
    ctx.moveTo(w / 2 - 6, -h / 2 + 6);
    ctx.lineTo(-w / 2 + 6, h / 2 - 6);
    ctx.stroke();
    ctx.restore();
  } else if (trap.trap === 'flame') {
    const sc = getTrapScale(trap);
    const { state, progress } = getTimedTrapState(timeSec, trap.cycleSec, trap.onRatio, trap.phase, 0.2);
    if (state === 'idle') return;
    const vx = ox + trap.x * ts;
    const vy = oy + trap.y * ts;
    const fLen = trap.length * sc * ts;
    const fWidth = trap.width * sc * ts;

    ctx.save();
    ctx.translate(vx, vy);
    ctx.rotate(trap.angle);
    if (state === 'warn') {
      // Hissing pilot embers warning
      for (let i = 0; i < 4; i++) {
        const d = ((timeSec * 3.5 + i * 0.25) % 1) * fLen * 0.45;
        ctx.fillStyle = `rgba(251, 146, 60, ${0.7 - d / fLen})`;
        ctx.beginPath();
        ctx.arc(d, Math.sin(timeSec * 14 + i * 2) * ts * 0.14 * sc, ts * 0.06 * sc, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Billowing layered flame jet cone
      const len = fLen * Math.min(1, progress * 3.5) * (0.94 + 0.06 * Math.sin(timeSec * 28));
      const hw = fWidth;

      const outer = ctx.createLinearGradient(0, 0, len, 0);
      outer.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
      outer.addColorStop(0.35, 'rgba(249, 115, 22, 0.9)');
      outer.addColorStop(0.8, 'rgba(220, 38, 38, 0.72)');
      outer.addColorStop(1, 'rgba(153, 27, 27, 0)');
      ctx.fillStyle = outer;

      ctx.beginPath();
      ctx.moveTo(0, -hw * 0.28);
      ctx.quadraticCurveTo(len * 0.55, -hw * 1.15, len, Math.sin(timeSec * 24) * hw * 0.18);
      ctx.quadraticCurveTo(len * 0.55, hw * 1.15, 0, hw * 0.28);
      ctx.closePath();
      ctx.fill();

      // White-hot inner torch core
      const inner = ctx.createLinearGradient(0, 0, len * 0.65, 0);
      inner.addColorStop(0, '#ffffff');
      inner.addColorStop(0.6, 'rgba(253, 224, 71, 0.85)');
      inner.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.moveTo(0, -hw * 0.14);
      ctx.lineTo(len * 0.65, Math.sin(timeSec * 31) * hw * 0.08);
      ctx.lineTo(0, hw * 0.14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
