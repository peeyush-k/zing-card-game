import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientMessage,
  RoomSnapshot,
  ServerMessage,
  VoiceSignalPayload,
} from '../engine/protocol.js';

export interface VoiceSignalHandlers {
  onSignal?: (fromPlayerId: string, signal: VoiceSignalPayload) => void;
  onPeerLeft?: (playerId: string) => void;
}

const TOKEN_KEY = 'zing_session_token';
const ROOM_KEY = 'zing_room_code';

export function useOnlineRoom() {
  const wsRef = useRef<WebSocket | null>(null);
  const voiceHandlersRef = useRef<VoiceSignalHandlers>({});
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  const ensureSocket = useCallback((): Promise<WebSocket> => {
    const existing = wsRef.current;
    if (existing && existing.readyState === WebSocket.OPEN) {
      return Promise.resolve(existing);
    }
    return new Promise((resolve, reject) => {
      setConnecting(true);
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      const timer = setTimeout(() => {
        ws.close();
        setConnecting(false);
        reject(new Error('Could not reach multiplayer server. Start the server with npm run dev.'));
      }, 6000);

      ws.onopen = () => {
        clearTimeout(timer);
        setConnected(true);
        setConnecting(false);
        resolve(ws);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as ServerMessage;
          if (msg.type === 'room_state') {
            setRoom(msg.room);
            setError(null);
            sessionStorage.setItem(TOKEN_KEY, msg.room.sessionToken);
            sessionStorage.setItem(ROOM_KEY, msg.room.code);
          } else if (msg.type === 'voice_signal') {
            voiceHandlersRef.current.onSignal?.(msg.fromPlayerId, msg.signal);
          } else if (msg.type === 'voice_peer_left') {
            voiceHandlersRef.current.onPeerLeft?.(msg.playerId);
          } else if (msg.type === 'left_room') {
            setRoom(null);
            sessionStorage.removeItem(TOKEN_KEY);
            sessionStorage.removeItem(ROOM_KEY);
          } else if (msg.type === 'error') {
            setError(msg.message);
          }
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        clearTimeout(timer);
        setConnected(false);
        setConnecting(false);
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
      };

      ws.onerror = () => {
        clearTimeout(timer);
        setConnecting(false);
        reject(new Error('Multiplayer server connection failed.'));
      };
    });
  }, []);

  const send = useCallback(
    async (msg: ClientMessage) => {
      try {
        setError(null);
        const ws = await ensureSocket();
        ws.send(JSON.stringify(msg));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Connection error.');
      }
    },
    [ensureSocket]
  );

  // Attempt silent reconnect on refresh if session exists
  useEffect(() => {
    const savedToken = sessionStorage.getItem(TOKEN_KEY);
    const savedRoom = sessionStorage.getItem(ROOM_KEY);
    if (savedToken && savedRoom) {
      void send({
        type: 'join_room',
        code: savedRoom,
        name: 'Player',
        avatar: '😎',
        sessionToken: savedToken,
      });
    }
    return () => {
      wsRef.current?.close();
    };
  }, [send]);

  const clearError = useCallback(() => setError(null), []);
  const setVoiceHandlers = useCallback((handlers: VoiceSignalHandlers) => {
    voiceHandlersRef.current = handlers;
  }, []);

  return { connected, connecting, room, error, send, clearError, setVoiceHandlers };
}
