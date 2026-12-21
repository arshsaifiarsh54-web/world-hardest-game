import { RotateCcw } from 'lucide-react';
import { DEFAULT_MODIFIERS } from '../game/storage';
import type { CoinMode, DifficultyTier, GameModifiers } from '../game/types';

interface ModifiersPanelProps {
  modifiers: GameModifiers;
  onChange: (next: GameModifiers) => void;
  compact?: boolean;
  disabledInMultiplayer?: boolean;
}

const DIFFICULTIES: Array<{ id: DifficultyTier; label: string; hint: string }> = [
  { id: 'easy', label: 'Easy', hint: 'Gentle speed & fewer traps' },
  { id: 'medium', label: 'Medium', hint: 'Balanced pace & telegraphs' },
  { id: 'hard', label: 'Hard', hint: 'Full coordinated gauntlet' },
  { id: 'extreme', label: 'Extreme', hint: 'Dense lasers, guns & saws' },
  { id: 'nightmare', label: 'Nightmare', hint: 'Fast cycles & crossfire' },
  { id: 'impossible', label: 'Impossible', hint: 'Maximum speed & traps' },
];

const COIN_MODES: Array<{ id: CoinMode; label: string; hint: string }> = [
  { id: 'required', label: 'Required', hint: 'Collect all coins to unlock goal' },
  { id: 'optional', label: 'Optional', hint: 'Goal open, coins are bonus' },
  { id: 'none', label: 'No Coins', hint: 'Skip & hide all coins' },
];

const PLAYER_SPEEDS = [0.75, 1, 1.3, 1.6];
const TRAP_SPEEDS = [0.5, 0.75, 1, 1.3, 1.6];
const CUBE_SCALES: Array<{ value: number; label: string }> = [
  { value: 0.7, label: 'Tiny' },
  { value: 1, label: 'Normal' },
  { value: 1.3, label: 'Large' },
];
const LIVES_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: '∞' },
  { value: 1, label: '1' },
  { value: 3, label: '3' },
  { value: 5, label: '5' },
  { value: 10, label: '10' },
];

export function isModified(m: GameModifiers): boolean {
  return (
    m.difficulty !== DEFAULT_MODIFIERS.difficulty ||
    m.coinMode !== DEFAULT_MODIFIERS.coinMode ||
    m.playerSpeed !== DEFAULT_MODIFIERS.playerSpeed ||
    m.obstacleSpeed !== DEFAULT_MODIFIERS.obstacleSpeed ||
    m.cubeScale !== DEFAULT_MODIFIERS.cubeScale ||
    m.checkpoints !== DEFAULT_MODIFIERS.checkpoints ||
    m.livesLimit !== DEFAULT_MODIFIERS.livesLimit ||
    m.showTracks !== DEFAULT_MODIFIERS.showTracks ||
    m.invertedControls !== DEFAULT_MODIFIERS.invertedControls ||
    m.ghostPractice !== DEFAULT_MODIFIERS.ghostPractice
  );
}

export function ModifiersPanel({
  modifiers,
  onChange,
  compact = false,
  disabledInMultiplayer = false,
}: ModifiersPanelProps) {
  const update = <K extends keyof GameModifiers>(key: K, value: GameModifiers[K]) => {
    onChange({ ...modifiers, [key]: value });
  };

  const btnCls = (active: boolean) =>
    `rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'bg-[#d6333d] text-white'
        : 'border border-white/12 bg-[#0e1014] text-slate-300 hover:border-white/30 hover:text-white'
    }`;

  return (
    <div className={compact ? 'space-y-4 text-xs' : 'space-y-5 text-xs'}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-semibold text-white">
            Game Modes &amp; Modifiers
          </h3>
          {disabledInMultiplayer && (
            <p className="mt-0.5 text-[11px] text-amber-300">
              Visual &amp; control options apply locally in multiplayer.
            </p>
          )}
        </div>
        {isModified(modifiers) && (
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_MODIFIERS })}
            className="inline-flex items-center gap-1 rounded border border-white/12 px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        )}
      </div>

      {/* Level Difficulty (regenerates infinite levels immediately) */}
      <div className={disabledInMultiplayer ? 'opacity-50 pointer-events-none' : ''}>
        <div className="mb-1.5 flex items-center justify-between text-slate-400">
          <span>Level Difficulty</span>
          <span className="text-[11px] text-slate-500">
            {DIFFICULTIES.find((d) => d.id === modifiers.difficulty)?.hint}
          </span>
        </div>
        <div className={`grid ${compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-6'} gap-1.5`}>
          {DIFFICULTIES.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => update('difficulty', d.id)}
              className={btnCls(modifiers.difficulty === d.id)}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Coin Mode */}
      <div className={disabledInMultiplayer ? 'opacity-50 pointer-events-none' : ''}>
        <div className="mb-1.5 flex items-center justify-between text-slate-400">
          <span>Coin Mode</span>
          <span className="text-[11px] text-slate-500">
            {COIN_MODES.find((c) => c.id === modifiers.coinMode)?.hint}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {COIN_MODES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => update('coinMode', c.id)}
              className={btnCls(modifiers.coinMode === c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Speed Controls */}
      <div className={`grid ${compact ? 'grid-cols-1 gap-3.5' : 'grid-cols-1 sm:grid-cols-2 gap-4'}`}>
        <div className={disabledInMultiplayer ? 'opacity-50 pointer-events-none' : ''}>
          <div className="mb-1.5 flex items-center justify-between text-slate-400">
            <span>Player Speed</span>
            <span className="font-mono tabular-nums text-white">{modifiers.playerSpeed}×</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {PLAYER_SPEEDS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => update('playerSpeed', spd)}
                className={btnCls(modifiers.playerSpeed === spd)}
              >
                {spd}×
              </button>
            ))}
          </div>
        </div>

        <div className={disabledInMultiplayer ? 'opacity-50 pointer-events-none' : ''}>
          <div className="mb-1.5 flex items-center justify-between text-slate-400">
            <span>Trap Speed</span>
            <span className="font-mono tabular-nums text-white">{modifiers.obstacleSpeed}×</span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {TRAP_SPEEDS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => update('obstacleSpeed', spd)}
                className={btnCls(modifiers.obstacleSpeed === spd)}
              >
                {spd}×
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Cube Size & Lives */}
      <div className={`grid ${compact ? 'grid-cols-1 gap-3.5' : 'grid-cols-1 sm:grid-cols-2 gap-4'}`}>
        <div className={disabledInMultiplayer ? 'opacity-50 pointer-events-none' : ''}>
          <div className="mb-1.5 text-slate-400">Cube Size</div>
          <div className="grid grid-cols-3 gap-1.5">
            {CUBE_SCALES.map((cs) => (
              <button
                key={cs.value}
                type="button"
                onClick={() => update('cubeScale', cs.value)}
                className={btnCls(modifiers.cubeScale === cs.value)}
              >
                {cs.label}
              </button>
            ))}
          </div>
        </div>

        <div className={disabledInMultiplayer ? 'opacity-50 pointer-events-none' : ''}>
          <div className="mb-1.5 flex items-center justify-between text-slate-400">
            <span>Lives Limit</span>
            <span className="text-[11px] text-slate-500">
              {modifiers.livesLimit === 0 ? 'Unlimited' : `${modifiers.livesLimit} max deaths`}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {LIVES_OPTIONS.map((lv) => (
              <button
                key={lv.value}
                type="button"
                onClick={() => update('livesLimit', lv.value)}
                className={btnCls(modifiers.livesLimit === lv.value)}
              >
                {lv.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Toggle Switches */}
      <div className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'} gap-1.5 pt-2 border-t border-white/10`}>
        <button
          type="button"
          onClick={() => update('checkpoints', !modifiers.checkpoints)}
          className={`${btnCls(modifiers.checkpoints)} ${disabledInMultiplayer ? 'opacity-50 pointer-events-none' : ''}`}
        >
          Checkpoints: {modifiers.checkpoints ? 'On' : 'Off'}
        </button>
        <button
          type="button"
          onClick={() => update('showTracks', !modifiers.showTracks)}
          className={btnCls(modifiers.showTracks)}
        >
          Tracks: {modifiers.showTracks ? 'On' : 'Off'}
        </button>
        <button
          type="button"
          onClick={() => update('invertedControls', !modifiers.invertedControls)}
          className={btnCls(modifiers.invertedControls)}
        >
          Mirror: {modifiers.invertedControls ? 'On' : 'Off'}
        </button>
        <button
          type="button"
          onClick={() => update('ghostPractice', !modifiers.ghostPractice)}
          className={`${btnCls(modifiers.ghostPractice)} ${disabledInMultiplayer ? 'opacity-50 pointer-events-none' : ''}`}
        >
          Practice: {modifiers.ghostPractice ? 'On' : 'Off'}
        </button>
      </div>
    </div>
  );
}
