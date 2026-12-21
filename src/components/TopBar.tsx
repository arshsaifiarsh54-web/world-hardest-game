import type { AppView } from '../game/types';

interface TopBarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  onPlayNow: () => void;
  resumeLevel: number;
}

export function TopBar({ currentView, onNavigate, onPlayNow, resumeLevel }: TopBarProps) {
  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'worlds', label: 'Worlds' },
    { id: 'obstacles', label: 'Obstacles' },
    { id: 'multiplayer', label: 'Multiplayer' },
    { id: 'creator', label: 'Creator' },
  ];

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-white/10 bg-[#0e1014]/92 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-8 px-6">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d6333d]"
        >
          Precision Gauntlet
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {navItems.map((item) => {
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#d6333d]" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onPlayNow}
            className="rounded-md bg-[#d6333d] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#be2933] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {resumeLevel > 1 ? `Play Level ${resumeLevel}` : 'Play Now'}
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row only when < md */}
      <div className="flex md:hidden items-center justify-center gap-5 border-t border-white/10 bg-[#0e1014] px-4 py-2 text-xs font-medium">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`whitespace-nowrap shrink-0 ${
              currentView === item.id ? 'text-white font-semibold' : 'text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </header>
  );
}
