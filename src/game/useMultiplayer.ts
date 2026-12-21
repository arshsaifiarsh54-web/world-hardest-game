import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientToServerMessage,
  LevelData,
  MultiplayerMode,
  RoomSnapshot,
  ServerToClientMessage,
} from './types';

export interface ChatMessage {
  id: string;
  playerName: string;
  color: string;
  text: string;
  timestamp: number;
}

export function useMultiplayer() {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const clockOffsetRef = useRef<number>(0); // serverTimeMs - localTimeMs
  const lastMoveSentRef = useRef<number>(0);

  const [connected, setConnected] = useState(false);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const remotePositionsRef = useRef<Map<string, { x: number; y: number }>>(new Map());

  const send = useCallback((msg: ClientToServerMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const connect = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setError(null);
      ws.send(JSON.stringify({ type: 'ping' }));
    };

    ws.onmessage = (event) => {
      let msg: ServerToClientMessage;
      try {
        msg = JSON.parse(String(event.data)) as ServerToClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'welcome') {
        setPlayerId(msg.playerId);
        clockOffsetRef.current = msg.serverTimeMs - Date.now();
      } else if (msg.type === 'pong') {
        clockOffsetRef.current = msg.serverTimeMs - Date.now();
      } else if (msg.type === 'room:snapshot') {
        setRoom(msg.room);
        setError(null);
        // Sync remote position cache
        for (const p of msg.room.players) {
          remotePositionsRef.current.set(p.id, { x: p.x, y: p.y });
        }
      } else if (msg.type === 'room:error') {
        setError(msg.message);
      } else if (msg.type === 'room:left') {
        setRoom(null);
        setMessages([]);
        remotePositionsRef.current.clear();
      } else if (msg.type === 'player:moved') {
        remotePositionsRef.current.set(msg.playerId, { x: msg.x, y: msg.y });
      } else if (msg.type === 'player:died') {
        setRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            players: prev.players.map((p) => (p.id === msg.playerId ? { ...p, deaths: msg.deaths } : p)),
          };
        });
      } else if (msg.type === 'coin:collected') {
        setRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            sharedCoinsCollected: msg.sharedCoins,
            players: prev.players.map((p) =>
              p.id === msg.playerId && !p.coinsCollected.includes(msg.coinId)
                ? { ...p, coinsCollected: [...p.coinsCollected, msg.coinId] }
                : p
            ),
          };
        });
      } else if (msg.type === 'chat:message') {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev.slice(-49), { id: msg.id, playerName: msg.playerName, color: msg.color, text: msg.text, timestamp: msg.timestamp }];
        });
      }
    };

    ws.onclose = () => {
      setConnected(false);
      wsRef.current = null;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = window.setTimeout(() => {
        connect();
      }, 2500);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  const getServerTimeMs = useCallback(() => {
    return Date.now() + clockOffsetRef.current;
  }, []);

  const createRoom = useCallback(
    (opts: {
      playerName: string;
      playerColor: string;
      mode: MultiplayerMode;
      isPublic: boolean;
      levelSource: 'official' | 'custom';
      levelNumber: number;
      customLevel?: LevelData;
    }) => {
      setError(null);
      setMessages([]);
      send({ type: 'room:create', ...opts });
    },
    [send]
  );

  const joinRoom = useCallback(
    (code: string, playerName: string, playerColor: string) => {
      setError(null);
      setMessages([]);
      send({ type: 'room:join', code: code.toUpperCase(), playerName, playerColor });
    },
    [send]
  );

  const leaveRoom = useCallback(() => {
    send({ type: 'room:leave' });
    setRoom(null);
    setMessages([]);
    remotePositionsRef.current.clear();
  }, [send]);

  const updateRoomSettings = useCallback(
    (settings: {
      mode?: MultiplayerMode;
      levelSource?: 'official' | 'custom';
      levelNumber?: number;
      customLevel?: LevelData;
      isPublic?: boolean;
    }) => {
      send({ type: 'room:updateSettings', ...settings });
    },
    [send]
  );

  const startRoom = useCallback(() => send({ type: 'room:start' }), [send]);
  const restartRoom = useCallback(() => send({ type: 'room:restart' }), [send]);

  const emitMove = useCallback(
    (x: number, y: number) => {
      const now = performance.now();
      if (now - lastMoveSentRef.current < 32) return; // ~30Hz throttle
      lastMoveSentRef.current = now;
      send({ type: 'player:move', x, y });
    },
    [send]
  );

  const emitDeath = useCallback(
    (x: number, y: number, deaths: number, resetCoins: string[]) => {
      send({ type: 'player:death', x, y, deaths, resetCoins });
    },
    [send]
  );

  const emitCoin = useCallback(
    (coinId: string) => {
      send({ type: 'player:coin', coinId });
    },
    [send]
  );

  const emitFinish = useCallback(
    (finishTimeMs: number) => {
      send({ type: 'player:finish', finishTimeMs });
    },
    [send]
  );

  const sendChat = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      send({ type: 'chat:send', text: trimmed });
    },
    [send]
  );

  return {
    connected,
    playerId,
    room,
    error,
    setError,
    messages,
    remotePositionsRef,
    getServerTimeMs,
    createRoom,
    joinRoom,
    leaveRoom,
    updateRoomSettings,
    startRoom,
    restartRoom,
    emitMove,
    emitDeath,
    emitCoin,
    emitFinish,
    sendChat,
  };
}
