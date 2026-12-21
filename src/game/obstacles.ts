import type {
  ObstacleFinish,
  ObstacleMotionKind,
  ObstacleShape,
  ObstacleTypeDef,
  TrapCategory,
} from './types';

export const TRAP_CATEGORIES: Array<{ id: TrapCategory; label: string; desc: string }> = [
  { id: 'orb', label: 'Orb / Blade', desc: 'Kinetic patrolling steel hazard' },
  { id: 'laser', label: 'Laser Beam', desc: 'Charging emitter beam gate' },
  { id: 'spikes', label: 'Floor Spikes', desc: 'Retractable steel spike plate' },
  { id: 'gun', label: 'Turret Gun', desc: 'Auto-firing plasma cannon' },
  { id: 'saw', label: 'Track Saw', desc: 'Recessed rail buzzsaw carriage' },
  { id: 'crusher', label: 'Crusher Block', desc: 'Hydraulic slamming anvil' },
  { id: 'flame', label: 'Flame Jet', desc: 'Thermal erupting floor vent' },
  { id: 'tesla', label: 'Tesla Coil', desc: 'Crackling dual-pylon arc' },
];

export const OBSTACLE_MOTIONS: Array<{ kind: ObstacleMotionKind; label: string; desc: string }> = [
  { kind: 'linear', label: 'Linear', desc: 'Smooth harmonic slider' },
  { kind: 'orbit', label: 'Orbit', desc: 'Circular orbital rotor' },
  { kind: 'ellipse', label: 'Ellipse', desc: 'Stretched racing lane' },
  { kind: 'figure8', label: 'Figure-8', desc: 'Double-loop Lissajous weave' },
  { kind: 'lissajous', label: 'Lissajous', desc: 'Tri-loop harmonic knot' },
  { kind: 'pendulum', label: 'Pendulum', desc: 'Gravity arc swing' },
  { kind: 'square', label: 'Square', desc: 'Perimeter box patrol' },
  { kind: 'diamond', label: 'Diamond', desc: 'Four-point angled sweep' },
  { kind: 'spiral', label: 'Spiral', desc: 'Breathing radial orbit' },
  { kind: 'rosette', label: 'Rosette', desc: 'Multi-petal polar path' },
];

export const OBSTACLE_SHAPES: Array<{ shape: ObstacleShape; label: string; spin: number }> = [
  { shape: 'sphere', label: 'Sphere', spin: 0 },
  { shape: 'octa', label: 'Octahedron', spin: 1.8 },
  { shape: 'blade', label: 'Saw Blade', spin: 5.2 },
  { shape: 'cube', label: 'Tungsten Cube', spin: 1.5 },
  { shape: 'spike', label: 'Spike Mine', spin: 1.2 },
  { shape: 'ring', label: 'Gyro Ring', spin: 2.6 },
  { shape: 'hex', label: 'Hex Prism', spin: 1.9 },
  { shape: 'prism', label: 'Shard Prism', spin: 2.4 },
  { shape: 'capsule', label: 'Rotor Capsule', spin: 3.1 },
  { shape: 'star', label: 'Shuriken Star', spin: 4.5 },
];

export const OBSTACLE_FINISHES: ObstacleFinish[] = [
  { id: 0, name: 'Cobalt Steel', core: '#60a5fa', mid: '#1d4ed8', dark: '#0b1e5e', rim: '#bae6fd' },
  { id: 1, name: 'Crimson Iron', core: '#f87171', mid: '#b91c1c', dark: '#450a0a', rim: '#fecaca' },
  { id: 2, name: 'Amber Brass', core: '#fbbf24', mid: '#b45309', dark: '#451a03', rim: '#fde68a' },
  { id: 3, name: 'Jade Chrome', core: '#34d399', mid: '#047857', dark: '#022c22', rim: '#a7f3d0' },
  { id: 4, name: 'Violet Alloy', core: '#a78bfa', mid: '#6d28d9', dark: '#2e1065', rim: '#ddd6fe' },
  { id: 5, name: 'Copper Forge', core: '#fb923c', mid: '#9a3412', dark: '#431407', rim: '#fed7aa' },
  { id: 6, name: 'Obsidian Mirror', core: '#94a3b8', mid: '#334155', dark: '#0f172a', rim: '#e2e8f0' },
  { id: 7, name: 'Glacier Quartz', core: '#38bdf8', mid: '#0369a1', dark: '#082f49', rim: '#e0f2fe' },
  { id: 8, name: 'Rose Bronze', core: '#fb7185', mid: '#9f1239', dark: '#4c0519', rim: '#ffe4e6' },
  { id: 9, name: 'Gilded Onyx', core: '#facc15', mid: '#854d0e', dark: '#1c1917', rim: '#fef08a' },
];

/**
 * 1,000 genuinely distinct obstacle & trap variants spanning 8 physical trap families:
 * Orbs, Laser Beams, Retractable Floor Spikes, Turret Guns, Track Buzzsaws,
 * Hydraulic Crushers, Thermal Flame Jets, and Dual-Pylon Tesla Coils.
 */
export const OBSTACLE_TYPES: ObstacleTypeDef[] = Array.from({ length: 1000 }, (_, idx) => {
  const finishIdx = idx % 10;
  const shapeIdx = Math.floor(idx / 10) % 10;
  const motionIdx = Math.floor(idx / 100) % 10;
  // Distribute physical trap families clearly right from the first page (#1–#24 shows ALL 8 trap types!)
  const trapOrder: TrapCategory[] = [
    'orb',
    'laser',
    'spikes',
    'gun',
    'saw',
    'crusher',
    'flame',
    'tesla',
  ];
  const trapIdx = idx === 0 ? 0 : idx % trapOrder.length;
  const trapDef = TRAP_CATEGORIES[trapIdx];

  const finish = OBSTACLE_FINISHES[finishIdx];
  const shapeDef = OBSTACLE_SHAPES[shapeIdx];
  const motionDef = OBSTACLE_MOTIONS[motionIdx];

  const defaultSpeed = Number((0.36 + (motionIdx % 4) * 0.06 + (shapeIdx % 3) * 0.04).toFixed(2));
  const defaultRadius = Number((0.21 + ((shapeIdx + finishIdx) % 3) * 0.015).toFixed(3));
  const petals = motionDef.kind === 'rosette' ? 3 + (shapeIdx % 4) : undefined;
  const pulseAmp = motionDef.kind === 'spiral' ? 0.35 + (finishIdx % 3) * 0.1 : undefined;

  const displayName =
    trapDef.id === 'orb'
      ? `${finish.name} ${motionDef.label} ${shapeDef.label}`
      : `${finish.name} ${trapDef.label} Mk.${Math.floor(idx / 8) + 1}`;

  return {
    id: idx + 1,
    name: displayName,
    trap: trapDef.id,
    trapLabel: trapDef.label,
    motion: motionDef.kind,
    motionLabel: motionDef.label,
    shape: shapeDef.shape,
    shapeLabel: shapeDef.label,
    finish,
    defaultSpeed,
    defaultRadius,
    spinRate: shapeDef.spin * (finishIdx % 2 === 0 ? 1 : -1),
    pulseAmp,
    petals,
  };
});

export function getObstacleTypeById(typeId?: number): ObstacleTypeDef {
  if (!typeId || !Number.isFinite(typeId)) return OBSTACLE_TYPES[0];
  const clamped = Math.max(1, Math.min(1000, Math.floor(typeId)));
  return OBSTACLE_TYPES[clamped - 1];
}
