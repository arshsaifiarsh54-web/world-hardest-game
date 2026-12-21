import { useCallback, useEffect, useState } from 'react';
import { Copy, Check, Play, RefreshCw, Users } from 'lucide-react';
import { PLAYER_COLORS } from '../game/storage';
import type {
  LevelData,
  MultiplayerMode,
  PublicRoomSummary,
  RoomSnapshot,
} from '../game/types';

interface MultiplayerViewProps {
  connected: boolean;
  playerName: string;
  playerColor: string;
  onUpdateProfile: (name: string, color: string) => void;
  room: RoomSnapshot | null;
  localPlayerId: string | null;
  error: string | null;
  customLevels: LevelData[];
  onCreateRoom: (opts: {
    playerName: string;
    playerColor: string;
    mode: MultiplayerMode;
    isPublic: boolean;
    levelSource: 'official' | 'custom';
    levelNumber: number;
    customLevel?: LevelData;
  }) => void;
  onJoinRoom: (code: string, playerName: string, playerColor: string) => void;
  onLeaveRoom: () => void;
  onUpdateRoomSettings: (settings: {
    mode?: MultiplayerMode;
    levelSource?: 'official' | 'custom';
    levelNumber?: number;
    customLevel?: LevelData;
    isPublic?: boolean;
  }) => void;
  onStartRoom: () => void;
}

export function MultiplayerView({
  connected,
  playerName,
  playerColor,
  onUpdateProfile,
  room,
  localPlayerId,
  error,
  customLevels,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateRoomSettings,
  onStartRoom,
}: MultiplayerViewProps) {
  const [nameInput, setNameInput] = useState(playerName);
  const [colorInput, setColorInput] = useState(playerColor);
  const [joinCode, setJoinCode] = useState('');
  const [createMode, setCreateMode] = useState<MultiplayerMode>('race');
  const [createPublic, setCreatePublic] = useState(true);
  const [createLevelSource, setCreateLevelSource] = useState<'official' | 'custom'>('official');
  const [createLevelNumber, setCreateLevelNumber] = useState(1);
  const [createCustomId, setCreateCustomId] = useState<string>(customLevels[0]?.id || '');
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [copied, setCopied] = useState(false);

  const fetchRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms: PublicRoomSummary[] };
        setPublicRooms(data.rooms || []);
      }
    } catch {
      // ignore transient network error
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    fetchRooms();
    const timer = window.setInterval(fetchRooms, 5000);
    return () => window.clearInterval(timer);
  }, [fetchRooms]);

  function commitProfile(): { name: string; color: string } {
    const cleanName = nameInput.trim().slice(0, 18) || 'Player';
    onUpdateProfile(cleanName, colorInput);
    return { name: cleanName, color: colorInput };
  }

  function handleCreate() {
    const profile = commitProfile();
    const selectedCustom = customLevels.find((l) => l.id === createCustomId);
    const useCustom = createLevelSource === 'custom' && Boolean(selectedCustom);
    onCreateRoom({
      playerName: profile.name,
      playerColor: profile.color,
      mode: createMode,
      isPublic: createPublic,
      levelSource: useCustom ? 'custom' : 'official',
      levelNumber: Math.max(1, Math.floor(createLevelNumber) || 1),
      customLevel: useCustom ? selectedCustom : undefined,
    });
  }

  function handleJoin(codeToJoin?: string) {
    const profile = commitProfile();
    const target = (codeToJoin ?? joinCode).trim().toUpperCase();
    if (!target) return;
    onJoinRoom(target, profile.name, profile.color);
  }

  function copyRoomCode(code: string) {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  // Active Room Lobby View (when waiting for host to start)
  if (room && room.status === 'lobby') {
    const isHost = Boolean(room.players.find((p) => p.id === localPlayerId)?.isHost);

    return (
      <main className="mx-auto max-w-4xl px-6 py-10">
        <div className="rounded-lg border border-white/12 bg-[#14171e] p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-6">
            <div>
              <p className="text-xs font-medium text-slate-400">
                {room.isPublic ? 'Public Room' : 'Private Room'} · {room.mode === 'coop' ? 'Co-op Relay' : 'Speed Race'}
              </p>
              <div className="mt-1 flex items-center gap-3">
                <h1 className="font-display text-3xl font-semibold text-white tracking-wider tabular-nums">
                  {room.code}
                </h1>
                <button
                  type="button"
                  onClick={() => copyRoomCode(room.code)}
                  className="inline-flex items-center gap-1.5 rounded border border-white/15 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Code'}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="rounded-md border border-white/15 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Leave
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={onStartRoom}
                  className="inline-flex items-center gap-2 rounded-md bg-[#d6333d] px-5 py-2 text-xs font-semibold text-white hover:bg-[#be2933] cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Start Match
                </button>
              )}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h2 className="text-xs font-semibold text-slate-400 mb-3 tabular-nums">
                Players ({room.players.length}/{room.maxPlayers})
              </h2>
              <div className="divide-y divide-white/10 rounded-md border border-white/10 bg-[#0f1218]">
                {room.players.map((p) => (
                  <div key={p.id} className="flex items-center justify-between px-4 py-3 text-sm">
                    <div className="flex items-center gap-3">
                      <span
                        className="h-4 w-4 rounded-[3px] border border-black/40"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="font-medium text-white">{p.name}</span>
                    </div>
                    <span className="text-xs text-slate-400">
                      {p.isHost ? 'Host' : 'Ready'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-xs font-semibold text-slate-400 mb-3">Match Settings</h2>
              <div className="space-y-4 rounded-md border border-white/10 bg-[#0f1218] p-4 text-sm">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Mode</label>
                  {isHost ? (
                    <div className="flex gap-1 p-1 rounded bg-[#171b24]">
                      <button
                        type="button"
                        onClick={() => onUpdateRoomSettings({ mode: 'race' })}
                        className={`flex-1 rounded py-1.5 text-xs font-medium cursor-pointer ${
                          room.mode === 'race' ? 'bg-white text-[#0e1014]' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Speed Race
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateRoomSettings({ mode: 'coop' })}
                        className={`flex-1 rounded py-1.5 text-xs font-medium cursor-pointer ${
                          room.mode === 'coop' ? 'bg-white text-[#0e1014]' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Co-op Relay
                      </button>
                    </div>
                  ) : (
                    <p className="text-white font-medium">
                      {room.mode === 'race' ? 'Speed Race (independent coins)' : 'Co-op Relay (shared coins)'}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Selected Level</label>
                  {isHost ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        value={room.levelNumber}
                        onChange={(e) =>
                          onUpdateRoomSettings({
                            levelSource: 'official',
                            levelNumber: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                          })
                        }
                        className="w-28 rounded border border-white/15 bg-[#171b24] px-3 py-1.5 font-mono text-sm text-white"
                      />
                      <span className="text-xs text-slate-400">Infinite (1–∞)</span>
                    </div>
                  ) : (
                    <p className="text-white font-mono">
                      {room.levelSource === 'custom' && room.customLevel
                        ? room.customLevel.name
                        : `Level ${room.levelNumber}`}
                    </p>
                  )}
                </div>

                {!isHost && (
                  <p className="pt-2 text-xs text-slate-400">
                    Waiting for host to start the match…
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-8">
        <div>
          <p className="text-xs font-medium text-slate-400 flex items-center gap-2">
            <span>Real-Time WebSocket Sync</span>
            <span aria-hidden="true">·</span>
            <span className={connected ? 'text-emerald-400' : 'text-amber-400'}>
              {connected ? 'Connected' : 'Connecting…'}
            </span>
          </p>
          <h1 className="mt-2 font-display text-3xl md:text-4xl font-semibold text-white tracking-tight">
            Multiplayer Lobby
          </h1>
        </div>
      </div>

      {error && (
        <div className="mt-6 rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Player Identity Row */}
      <section className="mt-8 rounded-lg border border-white/10 bg-[#14171e] p-6">
        <div className="flex flex-col md:flex-row md:items-center gap-6">
          <div className="flex-1 max-w-xs">
            <label className="block text-xs font-medium text-slate-400 mb-2">Your Name</label>
            <input
              type="text"
              maxLength={18}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onBlur={commitProfile}
              placeholder="Enter display name"
              className="w-full rounded-md border border-white/15 bg-[#0e1014] px-3 py-2 text-sm text-white focus:border-white/35 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-2">Cube Finish</label>
            <div className="flex flex-wrap items-center gap-2">
              {PLAYER_COLORS.map((swatch) => (
                <button
                  key={swatch.hex}
                  type="button"
                  title={swatch.name}
                  onClick={() => {
                    setColorInput(swatch.hex);
                    onUpdateProfile(nameInput.trim() || 'Player', swatch.hex);
                  }}
                  className={`h-8 w-8 rounded border-2 transition-transform cursor-pointer ${
                    colorInput === swatch.hex
                      ? 'border-white scale-110'
                      : 'border-black/40 hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Create & Join Split */}
      <section className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Create Room */}
        <div className="lg:col-span-7 rounded-lg border border-white/10 bg-[#14171e] p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">Create a Room</h2>
            <p className="mt-1 text-xs text-slate-400">
              All players see synchronized obstacle positions locked to the server clock.
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Game Mode</label>
                <div className="flex gap-1 rounded-md bg-[#0e1014] p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setCreateMode('race')}
                    className={`flex-1 rounded py-2 text-xs font-medium cursor-pointer ${
                      createMode === 'race' ? 'bg-white text-[#0e1014]' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Speed Race
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateMode('coop')}
                    className={`flex-1 rounded py-2 text-xs font-medium cursor-pointer ${
                      createMode === 'coop' ? 'bg-white text-[#0e1014]' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Co-op Relay
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Visibility</label>
                <div className="flex gap-1 rounded-md bg-[#0e1014] p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setCreatePublic(true)}
                    className={`flex-1 rounded py-2 text-xs font-medium cursor-pointer ${
                      createPublic ? 'bg-white text-[#0e1014]' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Public
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatePublic(false)}
                    className={`flex-1 rounded py-2 text-xs font-medium cursor-pointer ${
                      !createPublic ? 'bg-white text-[#0e1014]' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Private
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Level Source</label>
                <select
                  value={createLevelSource}
                  onChange={(e) => setCreateLevelSource(e.target.value as 'official' | 'custom')}
                  className="w-full rounded-md border border-white/15 bg-[#0e1014] px-3 py-2 text-sm text-white focus:outline-none"
                >
                  <option value="official">Official Campaign (Infinite 1–∞)</option>
                  <option value="custom" disabled={customLevels.length === 0}>
                    Custom Levels ({customLevels.length})
                  </option>
                </select>
              </div>

              <div>
                {createLevelSource === 'official' ? (
                  <>
                    <label className="block text-xs text-slate-400 mb-1.5">Starting Level</label>
                    <input
                      type="number"
                      min={1}
                      value={createLevelNumber}
                      onChange={(e) => setCreateLevelNumber(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                      className="w-full rounded-md border border-white/15 bg-[#0e1014] px-3 py-2 font-mono text-sm text-white focus:outline-none"
                    />
                  </>
                ) : (
                  <>
                    <label className="block text-xs text-slate-400 mb-1.5">Custom Level</label>
                    <select
                      value={createCustomId}
                      onChange={(e) => setCreateCustomId(e.target.value)}
                      className="w-full rounded-md border border-white/15 bg-[#0e1014] px-3 py-2 text-sm text-white focus:outline-none"
                    >
                      {customLevels.map((cl) => (
                        <option key={cl.id} value={cl.id}>
                          {cl.name}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-white/10">
            <button
              type="button"
              disabled={!connected}
              onClick={handleCreate}
              className="rounded-md bg-[#d6333d] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#be2933] disabled:opacity-40 cursor-pointer"
            >
              Create Room
            </button>
          </div>
        </div>

        {/* Join by Code */}
        <div className="lg:col-span-5 rounded-lg border border-white/10 bg-[#14171e] p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">Join by Code</h2>
            <p className="mt-1 text-xs text-slate-400">
              Enter a 4-letter room code shared by another player.
            </p>
            <div className="mt-6 flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ABCD"
                className="flex-1 rounded-md border border-white/15 bg-[#0e1014] px-4 py-2.5 font-mono text-lg tracking-widest text-white uppercase placeholder:text-slate-600 focus:border-white/35 focus:outline-none"
              />
              <button
                type="button"
                disabled={!connected || joinCode.trim().length < 2}
                onClick={() => handleJoin()}
                className="rounded-md bg-white px-5 py-2.5 text-sm font-semibold text-[#0e1014] hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
              >
                Join
              </button>
            </div>
          </div>

          <p className="mt-6 text-xs text-slate-500">
            Tip: Open a second browser tab to test real-time multiplayer side by side.
          </p>
        </div>
      </section>

      {/* Active Public Rooms */}
      <section className="mt-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-semibold text-white">Active Public Rooms</h2>
          <button
            type="button"
            onClick={fetchRooms}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {publicRooms.length === 0 ? (
          <div className="rounded-lg border border-white/10 bg-[#14171e] px-6 py-10 text-center text-sm text-slate-400">
            No public rooms open right now. Create one above to start playing.
          </div>
        ) : (
          <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#14171e]">
            {publicRooms.map((r) => (
              <div key={r.code} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                <div>
                  <div className="flex items-center gap-3 text-sm">
                    <span className="font-mono font-semibold text-white">{r.code}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-200">{r.hostName}&apos;s Room</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400">{r.levelLabel}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {r.mode === 'coop' ? 'Co-op Relay' : 'Speed Race'} · {r.status}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-slate-300">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    {r.playerCount}/{r.maxPlayers}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleJoin(r.code)}
                    className="rounded-md bg-white/10 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
                  >
                    Join Room
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
