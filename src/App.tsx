import { useCallback, useEffect, useMemo, useState } from 'react';
import { CreatorView } from './components/CreatorView';
import { GameView } from './components/GameView';
import { HomeView } from './components/HomeView';
import { MultiplayerView } from './components/MultiplayerView';
import { ObstaclesView } from './components/ObstaclesView';
import { TopBar } from './components/TopBar';
import { WorldsView } from './components/WorldsView';
import { setAudioMuted } from './game/audio';
import { buildObstacleShowcaseLevel, getOfficialLevel } from './game/levelGenerator';
import {
  DEFAULT_MODIFIERS,
  loadLocalCustomLevels,
  loadSave,
  recordLevelCompletion,
  saveLocalCustomLevels,
  saveProgress,
} from './game/storage';
import type { AppView, GameModifiers, LevelData, PlayerSave } from './game/types';
import { useMultiplayer } from './game/useMultiplayer';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [save, setSave] = useState<PlayerSave>(() => loadSave());
  const [activeLevel, setActiveLevel] = useState<LevelData>(() => {
    const init = loadSave();
    return getOfficialLevel(1, init.modifiers?.difficulty ?? 'hard');
  });
  const [isPlaytest, setIsPlaytest] = useState(false);
  const [localLevels, setLocalLevels] = useState<LevelData[]>(() => loadLocalCustomLevels());
  const [communityLevels, setCommunityLevels] = useState<LevelData[]>([]);
  const [creatorPresetTypeId, setCreatorPresetTypeId] = useState<number>(1);

  const mp = useMultiplayer();

  // Sync audio mute state
  useEffect(() => {
    setAudioMuted(save.muted);
  }, [save.muted]);

  // Fetch published community levels from Express backend
  const refreshCommunityLevels = useCallback(async () => {
    try {
      const res = await fetch('/api/custom-levels');
      if (res.ok) {
        const data = (await res.json()) as { levels: LevelData[] };
        if (Array.isArray(data.levels)) {
          setCommunityLevels(data.levels);
        }
      }
    } catch {
      // ignore if offline
    }
  }, []);

  useEffect(() => {
    refreshCommunityLevels();
  }, [refreshCommunityLevels]);

  // Merge local + server community levels (deduped by id)
  const mergedCustomLevels = useMemo(() => {
    const map = new Map<string, LevelData>();
    for (const l of communityLevels) map.set(l.id, l);
    for (const l of localLevels) map.set(l.id, l);
    return Array.from(map.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [localLevels, communityLevels]);

  // Automatically jump into live GameView when a multiplayer room enters 'playing' or 'finished'
  const roomInGame = Boolean(mp.room && (mp.room.status === 'playing' || mp.room.status === 'finished'));
  const roomActiveLevel = useMemo(() => {
    if (!mp.room) return null;
    if (mp.room.levelSource === 'custom' && mp.room.customLevel) {
      return mp.room.customLevel;
    }
    return getOfficialLevel(mp.room.levelNumber);
  }, [mp.room]);

  const handleToggleMute = useCallback(() => {
    setSave((prev) => {
      const next = { ...prev, muted: !prev.muted };
      saveProgress(next);
      return next;
    });
  }, []);

  const handleUpdateProfile = useCallback((playerName: string, playerColor: string) => {
    setSave((prev) => {
      const next = { ...prev, playerName, playerColor };
      saveProgress(next);
      return next;
    });
  }, []);

  const handleUpdateModifiers = useCallback(
    (modifiers: GameModifiers) => {
      setSave((prev) => {
        const next = { ...prev, modifiers };
        saveProgress(next);
        return next;
      });
      setActiveLevel((prev) => {
        if (!prev.isCustom && prev.number && !isPlaytest) {
          return getOfficialLevel(prev.number, modifiers.difficulty);
        }
        return prev;
      });
    },
    [isPlaytest]
  );

  const activeModifiers = save.modifiers ?? DEFAULT_MODIFIERS;

  const handleStartOfficialLevel = useCallback(
    (levelNumber: number) => {
      const safeNum = Math.max(1, Math.floor(levelNumber) || 1);
      setActiveLevel(getOfficialLevel(safeNum, activeModifiers.difficulty));
      setIsPlaytest(false);
      setView('play');
      setSave((prev) => {
        const next = { ...prev, lastPlayedLevel: safeNum };
        saveProgress(next);
        return next;
      });
    },
    [activeModifiers.difficulty]
  );

  const handleLevelComplete = useCallback((levelNumber: number, deaths: number, timeMs: number) => {
    setSave((prev) => recordLevelCompletion(prev, levelNumber, deaths, timeMs));
  }, []);

  const handleSaveLocalLevel = useCallback((level: LevelData) => {
    setLocalLevels((prev) => {
      const filtered = prev.filter((l) => l.id !== level.id);
      const next = [level, ...filtered];
      saveLocalCustomLevels(next);
      return next;
    });
  }, []);

  const handlePublishCommunity = useCallback(async (level: LevelData) => {
    const res = await fetch('/api/custom-levels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(level),
    });
    if (!res.ok) throw new Error('Failed to publish');
    const data = (await res.json()) as { level: LevelData };
    setCommunityLevels((prev) => [data.level, ...prev.filter((l) => l.id !== data.level.id)]);
    handleSaveLocalLevel(data.level);
  }, [handleSaveLocalLevel]);

  const handleDeleteCustomLevel = useCallback(async (id: string) => {
    setLocalLevels((prev) => {
      const next = prev.filter((l) => l.id !== id);
      saveLocalCustomLevels(next);
      return next;
    });
    setCommunityLevels((prev) => prev.filter((l) => l.id !== id));
    fetch(`/api/custom-levels/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
  }, []);

  const handleTestPlayCustom = useCallback((level: LevelData) => {
    setActiveLevel(level);
    setIsPlaytest(true);
    setView('play');
  }, []);

  const handleHostCustomMultiplayer = useCallback(
    (level: LevelData) => {
      mp.createRoom({
        playerName: save.playerName,
        playerColor: save.playerColor,
        mode: 'race',
        isPublic: true,
        levelSource: 'custom',
        levelNumber: 1,
        customLevel: level,
      });
      setView('multiplayer');
    },
    [mp, save.playerName, save.playerColor]
  );

  const completedCount = Object.keys(save.completedMap).length;

  return (
    <div className="min-h-screen bg-[#0e1014] text-[#f1f3f5]">
      <TopBar
        currentView={roomInGame ? 'multiplayer' : view}
        onNavigate={(nextView) => {
          if (roomInGame) mp.leaveRoom();
          setIsPlaytest(false);
          setView(nextView);
        }}
        onPlayNow={() => {
          if (roomInGame) mp.leaveRoom();
          handleStartOfficialLevel(save.lastPlayedLevel);
        }}
        resumeLevel={save.lastPlayedLevel}
      />

      {roomInGame && mp.room && roomActiveLevel ? (
        <GameView
          level={roomActiveLevel}
          playerColor={save.playerColor}
          muted={save.muted}
          onToggleMute={handleToggleMute}
          onExit={() => {
            mp.leaveRoom();
            setView('multiplayer');
          }}
          room={mp.room}
          localPlayerId={mp.playerId}
          remotePositionsRef={mp.remotePositionsRef}
          getServerTimeMs={mp.getServerTimeMs}
          onEmitMove={mp.emitMove}
          onEmitDeath={mp.emitDeath}
          onEmitCoin={mp.emitCoin}
          onEmitFinish={mp.emitFinish}
          onHostRestart={mp.restartRoom}
          onHostNextLevel={(lvl) =>
            mp.updateRoomSettings({ levelSource: 'official', levelNumber: lvl })
          }
          onLeaveRoom={mp.leaveRoom}
          chatMessages={mp.messages}
          onSendChat={mp.sendChat}
          modifiers={activeModifiers}
          onUpdateModifiers={handleUpdateModifiers}
        />
      ) : view === 'play' ? (
        <GameView
          level={activeLevel}
          playerColor={save.playerColor}
          muted={save.muted}
          onToggleMute={handleToggleMute}
          onExit={() => setView(isPlaytest ? 'creator' : 'worlds')}
          onSelectLevelNumber={handleStartOfficialLevel}
          onLevelComplete={handleLevelComplete}
          isPlaytest={isPlaytest}
          modifiers={activeModifiers}
          onUpdateModifiers={handleUpdateModifiers}
        />
      ) : view === 'worlds' ? (
        <WorldsView
          completedMap={save.completedMap}
          onSelectLevel={handleStartOfficialLevel}
        />
      ) : view === 'obstacles' ? (
        <ObstaclesView
          onTestObstacle={(typeId) => {
            setActiveLevel(buildObstacleShowcaseLevel(typeId));
            setIsPlaytest(true);
            setView('play');
          }}
          onUseInCreator={(typeId) => {
            setCreatorPresetTypeId(typeId);
            setView('creator');
          }}
        />
      ) : view === 'multiplayer' ? (
        <MultiplayerView
          connected={mp.connected}
          playerName={save.playerName}
          playerColor={save.playerColor}
          onUpdateProfile={handleUpdateProfile}
          room={mp.room}
          localPlayerId={mp.playerId}
          error={mp.error}
          customLevels={mergedCustomLevels}
          onCreateRoom={mp.createRoom}
          onJoinRoom={mp.joinRoom}
          onLeaveRoom={mp.leaveRoom}
          onUpdateRoomSettings={mp.updateRoomSettings}
          onStartRoom={mp.startRoom}
        />
      ) : view === 'creator' ? (
        <CreatorView
          authorName={save.playerName}
          playerColor={save.playerColor}
          customLevels={mergedCustomLevels}
          presetObstacleTypeId={creatorPresetTypeId}
          onSaveLocal={handleSaveLocalLevel}
          onPublishCommunity={handlePublishCommunity}
          onDeleteLevel={handleDeleteCustomLevel}
          onTestPlay={handleTestPlayCustom}
          onHostMultiplayer={handleHostCustomMultiplayer}
        />
      ) : (
        <HomeView
          completedCount={completedCount}
          lastPlayedLevel={save.lastPlayedLevel}
          modifiers={activeModifiers}
          onUpdateModifiers={handleUpdateModifiers}
          onStartLevel={handleStartOfficialLevel}
          onNavigate={setView}
        />
      )}
    </div>
  );
}
