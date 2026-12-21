import { ArrowRight } from 'lucide-react';
import { ModifiersPanel } from './ModifiersPanel';
import type { AppView, GameModifiers } from '../game/types';

interface HomeViewProps {
  completedCount: number;
  lastPlayedLevel: number;
  modifiers: GameModifiers;
  onUpdateModifiers: (next: GameModifiers) => void;
  onStartLevel: (levelNumber: number) => void;
  onNavigate: (view: AppView) => void;
}

export function HomeView({
  completedCount,
  lastPlayedLevel,
  modifiers,
  onUpdateModifiers,
  onStartLevel,
  onNavigate,
}: HomeViewProps) {
  return (
    <main className="mx-auto max-w-7xl px-6 pb-20 pt-10 md:pt-14">
      {/* Dramatic Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-5 flex flex-col justify-between py-2">
          <div>
            <p className="text-xs font-medium text-slate-400 mb-4">
              Classic reflex precision · Rebuilt in realistic materials
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-semibold leading-[1.04] tracking-tight text-white [text-wrap:balance]">
              One cube. A thousand coordinated trials.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-slate-300 max-w-lg">
              Navigate honed stone boards, dodge synchronized metallic spheres, collect every inlaid gold medallion, and reach the emerald sanctuary. Built with smooth wall-sliding physics, real-time multiplayer rooms, and a live level creator.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onStartLevel(lastPlayedLevel)}
                className="inline-flex items-center gap-2 rounded-md bg-[#d6333d] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#be2933] whitespace-nowrap cursor-pointer"
              >
                {lastPlayedLevel > 1 ? `Resume Level ${lastPlayedLevel}` : 'Start Level 1'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('multiplayer')}
                className="rounded-md border border-white/15 bg-white/5 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-white/10 whitespace-nowrap cursor-pointer"
              >
                Multiplayer Lobby
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 tabular-nums">
              <span>50 worlds</span>
              <span aria-hidden="true">·</span>
              <span>Infinite levels</span>
              <span aria-hidden="true">·</span>
              <span>1,000 obstacle types</span>
              <span aria-hidden="true">·</span>
              <span>{completedCount} cleared</span>
            </div>
          </div>
        </div>

        {/* Photographic Marble Arena Showcase */}
        <div className="lg:col-span-7">
          <div className="relative h-full min-h-[300px] lg:min-h-[440px] overflow-hidden rounded-lg border border-white/10 bg-[#151821]">
            <img
              src="/src/assets/images/arena_marble_hero_1797778870348.jpg"
              alt="Overhead photograph of Precision Gauntlet crafted from honed marble, slate checkerboard tiles, frosted emerald sanctuary zones, and metallic cobalt spheres"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0e1014]/85 via-transparent to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-300">World 01 · Carrara Lab</p>
                <p className="font-display text-xl font-semibold text-white">Honed Marble & Brushed Steel</p>
              </div>
              <button
                type="button"
                onClick={() => onStartLevel(1)}
                className="rounded-md bg-white/95 px-4 py-2 text-xs font-semibold text-[#0e1014] transition-colors hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Try Level 1
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Play Mode & Rules Selector */}
      <section className="mt-10 rounded-lg border border-white/10 bg-[#14171e] p-5 md:p-6">
        <ModifiersPanel modifiers={modifiers} onChange={onUpdateModifiers} />
      </section>

      {/* Clean Mode Navigation Strip */}
      <section className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-white/10 pt-10">
        <button
          type="button"
          onClick={() => onNavigate('worlds')}
          className="group text-left rounded-lg border border-white/10 bg-[#14171e] p-6 transition-colors hover:border-white/25 hover:bg-[#181c25] cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-400 tabular-nums">01 · 50 Environments</p>
          <h2 className="mt-2 font-display text-xl font-semibold text-white">World Atlas</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Jump into any of the 1,000 coordinated levels spanning marble, slate, cedar, glacier quartz, basalt, brass, and obsidian.
          </p>
          <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-white group-hover:translate-x-0.5 transition-transform">
            Browse 50 Worlds
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('multiplayer')}
          className="group text-left rounded-lg border border-white/10 bg-[#14171e] p-6 transition-colors hover:border-white/25 hover:bg-[#181c25] cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-400">02 · Live Sync Rooms</p>
          <h2 className="mt-2 font-display text-xl font-semibold text-white">Multiplayer Mode</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Create or join a 4-letter room for Co-op Relay or Speed Race. Every obstacle runs in exact lockstep with the room clock.
          </p>
          <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-white group-hover:translate-x-0.5 transition-transform">
            Open Lobby
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('creator')}
          className="group text-left rounded-lg border border-white/10 bg-[#14171e] p-6 transition-colors hover:border-white/25 hover:bg-[#181c25] cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-400">03 · Custom Architecture</p>
          <h2 className="mt-2 font-display text-xl font-semibold text-white">Level Creator</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Sculpt custom corridors, place linear, orbital, and figure-eight spheres, preview movement live, and share levels with friends.
          </p>
          <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-white group-hover:translate-x-0.5 transition-transform">
            Open Creator
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      </section>

      {/* Secondary Atmospheric Showcase */}
      <section className="mt-14 overflow-hidden rounded-lg border border-white/10 bg-[#14171e] grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-6 relative min-h-[240px]">
          <img
            src="/src/assets/images/arena_obsidian_vault_1797778872948.jpg"
            alt="Dark obsidian and brushed bronze labyrinth board with jade safe zones"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="lg:col-span-6 p-8 md:p-10 flex flex-col justify-center">
          <p className="text-xs font-medium text-slate-400">World 50 · Finale Collection</p>
          <h2 className="mt-2 font-display text-2xl md:text-3xl font-semibold text-white">
            Obsidian Sovereign
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-300 max-w-md">
            Every world transforms the material surface, groove inlays, wall bevels, and ambient gallery lighting. Classic Level 1 opens in honed Carrara marble; Level 1,000 culminates in black marble and machined gold.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onStartLevel(981)}
              className="rounded-md border border-white/20 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10 cursor-pointer"
            >
              Preview World 50
            </button>
            <button
              type="button"
              onClick={() => onStartLevel(3)}
              className="rounded-md px-4 py-2 text-xs font-medium text-slate-300 transition-colors hover:text-white cursor-pointer"
            >
              Jump to Pinwheel Vault (Lvl 3)
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
