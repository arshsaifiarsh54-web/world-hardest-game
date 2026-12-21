import { useMemo, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import type { LevelProgress } from '../game/types';
import { WORLDS } from '../game/worlds';

interface WorldsViewProps {
  completedMap: Record<number, LevelProgress>;
  onSelectLevel: (levelNumber: number) => void;
}

export function WorldsView({ completedMap, onSelectLevel }: WorldsViewProps) {
  const [query, setQuery] = useState('');
  const [jumpValue, setJumpValue] = useState('');
  const [expandedWorldId, setExpandedWorldId] = useState<number>(1);

  const filteredWorlds = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WORLDS;
    return WORLDS.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.materialLabel.toLowerCase().includes(q) ||
        String(w.id).includes(q)
    );
  }, [query]);

  const totalCompleted = Object.keys(completedMap).length;

  function handleJumpSubmit(e: React.FormEvent) {
    e.preventDefault();
    const num = Math.floor(Number(jumpValue));
    if (num >= 1) {
      onSelectLevel(num);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10">
        <div>
          <p className="text-xs font-medium text-slate-400 tabular-nums">
            50 Worlds · Infinite Levels · {totalCompleted} Cleared
          </p>
          <h1 className="mt-2 font-display text-3xl md:text-4xl font-semibold text-white tracking-tight">
            World Atlas
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search worlds or materials..."
              className="w-60 rounded-md border border-white/12 bg-[#14171e] pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-white/30 focus:outline-none"
            />
          </div>

          <form onSubmit={handleJumpSubmit} className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              value={jumpValue}
              onChange={(e) => setJumpValue(e.target.value)}
              placeholder="Any Level (1–∞)"
              className="w-36 rounded-md border border-white/12 bg-[#14171e] px-3 py-2 text-sm font-mono tabular-nums text-white placeholder:text-slate-500 focus:border-white/30 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-md bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap cursor-pointer"
            >
              Go
            </button>
            <button
              type="button"
              onClick={() => onSelectLevel(1001)}
              className="rounded-md bg-[#d6333d] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#be2933] transition-colors whitespace-nowrap cursor-pointer"
            >
              Endless 1001+
            </button>
          </form>
        </div>
      </div>

      {/* Expandable 50-World Grid */}
      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredWorlds.map((world) => {
          const startLvl = (world.id - 1) * 20 + 1;
          const endLvl = world.id * 20;
          let clearedInWorld = 0;
          for (let l = startLvl; l <= endLvl; l++) {
            if (completedMap[l]?.completed) clearedInWorld++;
          }
          const isExpanded = expandedWorldId === world.id;

          return (
            <div
              key={world.id}
              className={`rounded-lg border transition-colors bg-[#14171e] overflow-hidden ${
                isExpanded ? 'border-white/30 md:col-span-2 lg:col-span-3' : 'border-white/10 hover:border-white/20'
              }`}
            >
              <button
                type="button"
                onClick={() => setExpandedWorldId(isExpanded ? -1 : world.id)}
                className="w-full text-left flex items-stretch gap-4 p-4 cursor-pointer"
              >
                {/* Realistic Material Preview Swatch */}
                <div
                  className="relative h-16 w-24 shrink-0 overflow-hidden rounded border"
                  style={{ borderColor: world.boardFrame, background: world.wallTop }}
                >
                  <div className="absolute inset-1 grid grid-cols-4 grid-rows-2 gap-0">
                    {Array.from({ length: 8 }).map((_, i) => {
                      const r = Math.floor(i / 4);
                      const c = i % 4;
                      const isStart = c === 0;
                      const isGoal = c === 3;
                      const bg = isStart
                        ? world.safeStartBg
                        : isGoal
                        ? world.safeGoalBg
                        : (r + c) % 2 === 0
                        ? world.tileA
                        : world.tileB;
                      return <div key={i} style={{ backgroundColor: bg }} />;
                    })}
                  </div>
                  <div
                    className="absolute left-[46%] top-[34%] h-3.5 w-3.5 rounded-full shadow-md"
                    style={{
                      background: `radial-gradient(circle at 32% 30%, ${world.orbRim}, ${world.orbCore} 35%, ${world.orbMid} 75%, ${world.orbDark})`,
                    }}
                  />
                  <div
                    className="absolute left-[22%] top-[52%] h-2.5 w-2.5 rounded-[2px] shadow"
                    style={{ backgroundColor: world.playerAccent }}
                  />
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono tabular-nums text-slate-400">
                        World {String(world.id).padStart(2, '0')} · Lvl {startLvl}–{endLvl}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 transition-transform ${
                          isExpanded ? 'rotate-180 text-white' : ''
                        }`}
                      />
                    </div>
                    <h2 className="mt-0.5 font-display text-lg font-semibold text-white truncate">
                      {world.name}
                    </h2>
                  </div>

                  <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                    <span className="truncate">{world.materialLabel}</span>
                    <span className="font-mono tabular-nums shrink-0 text-slate-300">
                      {clearedInWorld}/20
                    </span>
                  </div>
                </div>
              </button>

              {isExpanded && (
                <div className="border-t border-white/10 bg-[#101218] p-5">
                  <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-10 gap-2">
                    {Array.from({ length: 20 }).map((_, idx) => {
                      const lvlNum = startLvl + idx;
                      const prog = completedMap[lvlNum];
                      return (
                        <button
                          key={lvlNum}
                          type="button"
                          onClick={() => onSelectLevel(lvlNum)}
                          className={`group flex flex-col items-center justify-center rounded-md border py-2.5 px-1 transition-colors cursor-pointer ${
                            prog?.completed
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                              : 'border-white/10 bg-[#171a22] text-slate-200 hover:border-white/30 hover:bg-[#1e222d]'
                          }`}
                        >
                          <span className="font-mono text-sm font-semibold tabular-nums flex items-center gap-1">
                            {lvlNum}
                            {prog?.completed && <Check className="w-3 h-3 text-emerald-400" />}
                          </span>
                          <span className="mt-0.5 text-[10px] text-slate-400 tabular-nums">
                            {prog?.completed ? `${prog.bestDeaths}d` : `S${idx + 1}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {filteredWorlds.length === 0 && (
        <div className="mt-16 text-center text-sm text-slate-400">
          No worlds match &ldquo;{query}&rdquo;.
        </div>
      )}
    </main>
  );
}
