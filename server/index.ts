import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  callZing,
  catchZing,
  createGame,
  DEFAULT_OPTIONS,
  drawAction,
  handleTurnTimeout,
  passTurn,
  playCard,
  toClientView,
} from '../src/engine/engine.js';
import { decideBotAction } from '../src/engine/ai.js';
import {
  BOT_ROSTER,
  type ClientMessage,
  type LobbyPlayer,
  type RoomSnapshot,
  type ServerMessage,
} from '../src/engine/protocol.js';
import type { GameOptions, GameState } from '../src/engine/types.js';

interface RoomMember {
  id: string;
  sessionToken: string;
  name: string;
  avatar: string;
  isBot: boolean;
  connected: boolean;
  ws: WebSocket | null;
}

interface Room {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  hostId: string;
  options: GameOptions;
  maxPlayers: number;
  members: RoomMember[];
  voicePeers: Set<string>;
  game: GameState | null;
  botTimer: NodeJS.Timeout | null;
  turnTimer: NodeJS.Timeout | null;
  lastActivity: number;
}

const PORT = Number(process.env.PORT || 3001);
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rooms = new Map<string, Room>();
const socketMeta = new Map<WebSocket, { roomCode: string; playerId: string }>();

function makeCode(): string {
  for (let i = 0; i < 100; i++) {
    let code = '';
    for (let j = 0; j < 5; j++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function makeId(prefix = 'p'): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function clampBotDelay(ms: number): number {
  return Math.max(500, Math.min(6000, Math.round(ms)));
}

function send(ws: WebSocket | null, msg: ServerMessage): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: Room): void {
  room.lastActivity = Date.now();
  const lobbyPlayers: LobbyPlayer[] = room.members.map((m) => ({
    id: m.id,
    name: m.name,
    avatar: m.avatar,
    isBot: m.isBot,
    isHost: m.id === room.hostId,
    connected: m.isBot ? true : m.connected,
  }));

  for (const member of room.members) {
    if (member.isBot || !member.ws) continue;
    const snapshot: RoomSnapshot = {
      code: room.code,
      status: room.status,
      hostId: room.hostId,
      options: room.options,
      players: lobbyPlayers,
      maxPlayers: room.maxPlayers,
      game: room.game ? toClientView(room.game, member.id) : null,
      myId: member.id,
      sessionToken: member.sessionToken,
      voicePeers: Array.from(room.voicePeers),
    };
    send(member.ws, { type: 'room_state', room: snapshot });
  }
}

function clearBotTimer(room: Room): void {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
}

function clearTurnTimer(room: Room): void {
  if (room.turnTimer) {
    clearTimeout(room.turnTimer);
    room.turnTimer = null;
  }
}

function scheduleTurnTimer(room: Room): void {
  clearTurnTimer(room);
  if (room.status !== 'playing' || !room.game || room.game.phase !== 'playing') return;
  const timerSec = room.game.options.turnTimerSec ?? 0;
  if (timerSec <= 0) return;

  const current = room.game.players[room.game.currentPlayerIndex];
  if (current.isBot) return; // bots act via botTimer

  const deadline = room.game.turnStartedAt + timerSec * 1000;
  const remaining = Math.max(250, deadline - Date.now());
  const expectedTurn = room.game.turnNumber;

  room.turnTimer = setTimeout(() => {
    room.turnTimer = null;
    if (!room.game || room.game.phase !== 'playing') return;
    if (room.game.turnNumber !== expectedTurn) return;
    const res = handleTurnTimeout(room.game);
    if (res.ok) {
      room.game = res.state;
      if (room.game.phase === 'finished') {
        room.status = 'finished';
      }
      broadcastRoom(room);
      scheduleBotStep(room);
      scheduleTurnTimer(room);
    }
  }, remaining);
}

function scheduleBotStep(room: Room): void {
  clearBotTimer(room);
  if (room.status !== 'playing' || !room.game || room.game.phase !== 'playing') return;

  const game = room.game;
  const current = game.players[game.currentPlayerIndex];
  const anyVulnerable = game.players.some((p) => p.zingVulnerable);
  const needsBotAction = current.isBot || anyVulnerable;

  if (!needsBotAction) return;

  const baseDelay = room.options.botDelayMs ?? DEFAULT_OPTIONS.botDelayMs;
  const delay = current.isBot
    ? Math.max(400, baseDelay + Math.round((Math.random() - 0.5) * 350))
    : Math.max(1800, baseDelay + 900 + Math.round(Math.random() * 600));

  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    if (!room.game || room.game.phase !== 'playing') return;

    // Pick which bot acts: prefer active bot, else random bot trying to catch a vulnerable player
    const activePlayer = room.game.players[room.game.currentPlayerIndex];
    const bots = room.game.players.filter((p) => p.isBot);
    if (bots.length === 0) return;

    const actor = activePlayer.isBot
      ? activePlayer
      : bots[Math.floor(Math.random() * bots.length)];

    const decision = decideBotAction(room.game, actor.id);
    if (!decision) {
      scheduleBotStep(room);
      return;
    }

    let result;
    if (decision.type === 'catch' && decision.targetPlayerId) {
      result = catchZing(room.game, actor.id, decision.targetPlayerId);
    } else if (decision.type === 'zing') {
      result = callZing(room.game, actor.id);
    } else if (decision.type === 'play' && decision.cardUid) {
      result = playCard(room.game, actor.id, decision.cardUid, decision.chosenColor);
    } else if (decision.type === 'draw' || decision.type === 'draw_penalty') {
      result = drawAction(room.game, actor.id);
    } else if (decision.type === 'pass') {
      result = passTurn(room.game, actor.id);
    } else {
      scheduleBotStep(room);
      return;
    }

    if (result.ok) {
      room.game = result.state;
      if (room.game.phase === 'finished') {
        room.status = 'finished';
      }
      broadcastRoom(room);
    }
    scheduleBotStep(room);
    scheduleTurnTimer(room);
  }, delay);
}

function addBotToRoom(room: Room): boolean {
  if (room.members.length >= room.maxPlayers) return false;
  const usedNames = new Set(room.members.map((m) => m.name));
  const pick = BOT_ROSTER.find((b) => !usedNames.has(b.name)) ?? {
    name: `Bot ${room.members.filter((m) => m.isBot).length + 1}`,
    avatar: '🤖',
  };
  room.members.push({
    id: makeId('bot'),
    sessionToken: '',
    name: pick.name,
    avatar: pick.avatar,
    isBot: true,
    connected: true,
    ws: null,
  });
  return true;
}

function removeFromVoice(room: Room, playerId: string): void {
  if (!room.voicePeers.delete(playerId)) return;
  for (const m of room.members) {
    if (!m.isBot && m.ws && m.id !== playerId) {
      send(m.ws, { type: 'voice_peer_left', playerId });
    }
  }
}

function detachSocket(ws: WebSocket, permanent = false): void {
  const meta = socketMeta.get(ws);
  if (!meta) return;
  socketMeta.delete(ws);

  const room = rooms.get(meta.roomCode);
  if (!room) return;
  const member = room.members.find((m) => m.id === meta.playerId);
  if (!member) return;

  removeFromVoice(room, meta.playerId);

  if (permanent) {
    room.members = room.members.filter((m) => m.id !== meta.playerId);
    if (room.game) {
      const gp = room.game.players.find((p) => p.id === meta.playerId);
      if (gp) gp.connected = false;
    }
  } else {
    member.connected = false;
    member.ws = null;
    if (room.game) {
      const gp = room.game.players.find((p) => p.id === meta.playerId);
      if (gp) gp.connected = false;
    }
  }

  // Reassign host if needed
  const activeHumans = room.members.filter((m) => !m.isBot && m.connected);
  if (activeHumans.length === 0) {
    // Keep room alive for 5 mins in case of refresh; clean up if empty permanently
    if (permanent && room.members.filter((m) => !m.isBot).length === 0) {
      clearBotTimer(room);
      clearTurnTimer(room);
      rooms.delete(room.code);
      return;
    }
  } else if (!room.members.some((m) => m.id === room.hostId && !m.isBot && m.connected)) {
    room.hostId = activeHumans[0].id;
  }

  broadcastRoom(room);
}

function startRoomGame(room: Room): void {
  if (room.members.length < 2) {
    addBotToRoom(room);
  }
  const seeds = room.members.map((m) => ({
    id: m.id,
    name: m.name,
    avatar: m.avatar,
    isBot: m.isBot,
  }));
  room.game = createGame(seeds, room.options);
  // Sync connected state
  for (const m of room.members) {
    const gp = room.game.players.find((p) => p.id === m.id);
    if (gp) gp.connected = m.isBot ? true : m.connected;
  }
  room.status = 'playing';
  broadcastRoom(room);
  scheduleBotStep(room);
  scheduleTurnTimer(room);
}

// Cleanup stale rooms every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    const anyHuman = room.members.some((m) => !m.isBot && m.connected);
    if (!anyHuman && now - room.lastActivity > 10 * 60 * 1000) {
      clearBotTimer(room);
      clearTurnTimer(room);
      rooms.delete(code);
    }
  }
}, 5 * 60 * 1000);

const app = express();
app.use(express.json());
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

// Serve production frontend build if present
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(String(raw)) as ClientMessage;
    } catch {
      send(ws, { type: 'error', message: 'Invalid message payload.' });
      return;
    }

    if (msg.type === 'create_room') {
      detachSocket(ws, true);
      const code = makeCode();
      const playerId = makeId('p');
      const token = crypto.randomBytes(12).toString('hex');
      const room: Room = {
        code,
        status: 'lobby',
        hostId: playerId,
        options: {
          stacking: msg.options?.stacking ?? DEFAULT_OPTIONS.stacking,
          startingHandSize: msg.options?.startingHandSize ?? DEFAULT_OPTIONS.startingHandSize,
          botDelayMs: clampBotDelay(msg.options?.botDelayMs ?? DEFAULT_OPTIONS.botDelayMs),
          turnTimerSec: msg.options?.turnTimerSec ?? DEFAULT_OPTIONS.turnTimerSec,
          playUntilLast: msg.options?.playUntilLast ?? DEFAULT_OPTIONS.playUntilLast,
        },
        maxPlayers: 4,
        members: [
          {
            id: playerId,
            sessionToken: token,
            name: (msg.name || 'Player 1').trim().slice(0, 18),
            avatar: msg.avatar || '😎',
            isBot: false,
            connected: true,
            ws,
          },
        ],
        voicePeers: new Set<string>(),
        game: null,
        botTimer: null,
        turnTimer: null,
        lastActivity: Date.now(),
      };
      rooms.set(code, room);
      socketMeta.set(ws, { roomCode: code, playerId });
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'join_room') {
      const code = (msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        send(ws, { type: 'error', message: `Room "${code}" not found.` });
        return;
      }

      // Check reconnection via sessionToken
      if (msg.sessionToken) {
        const existing = room.members.find(
          (m) => !m.isBot && m.sessionToken === msg.sessionToken
        );
        if (existing) {
          detachSocket(ws, true);
          existing.connected = true;
          existing.ws = ws;
          if (room.game) {
            const gp = room.game.players.find((p) => p.id === existing.id);
            if (gp) gp.connected = true;
          }
          socketMeta.set(ws, { roomCode: code, playerId: existing.id });
          broadcastRoom(room);
          return;
        }
      }

      if (room.status !== 'lobby') {
        send(ws, { type: 'error', message: 'That game has already started.' });
        return;
      }

      if (room.members.length >= room.maxPlayers) {
        // Replace a bot slot if one exists so friends can always join
        const botIdx = room.members.findIndex((m) => m.isBot);
        if (botIdx !== -1) {
          room.members.splice(botIdx, 1);
        } else {
          send(ws, { type: 'error', message: 'Room is full!' });
          return;
        }
      }

      detachSocket(ws, true);
      const playerId = makeId('p');
      const token = crypto.randomBytes(12).toString('hex');
      room.members.push({
        id: playerId,
        sessionToken: token,
        name: (msg.name || `Player ${room.members.length + 1}`).trim().slice(0, 18),
        avatar: msg.avatar || '🦊',
        isBot: false,
        connected: true,
        ws,
      });
      socketMeta.set(ws, { roomCode: code, playerId });
      broadcastRoom(room);
      return;
    }

    const meta = socketMeta.get(ws);
    if (!meta) {
      send(ws, { type: 'error', message: 'Join or create a room first.' });
      return;
    }
    const room = rooms.get(meta.roomCode);
    if (!room) {
      send(ws, { type: 'error', message: 'Room no longer exists.' });
      return;
    }

    if (msg.type === 'leave_room') {
      detachSocket(ws, true);
      send(ws, { type: 'left_room' });
      return;
    }

    // WebRTC Voice Chat signaling (pure text relay — zero audio flows through the server)
    if (msg.type === 'voice_join') {
      room.voicePeers.add(meta.playerId);
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'voice_leave') {
      removeFromVoice(room, meta.playerId);
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'voice_signal') {
      const target = room.members.find(
        (m) => !m.isBot && m.id === msg.toPlayerId && m.connected
      );
      if (target && target.ws) {
        send(target.ws, {
          type: 'voice_signal',
          fromPlayerId: meta.playerId,
          signal: msg.signal,
        });
      }
      return;
    }

    const isHost = meta.playerId === room.hostId;

    if (msg.type === 'update_options') {
      if (!isHost || room.status !== 'lobby') return;
      room.options = {
        stacking: msg.options.stacking ?? room.options.stacking,
        startingHandSize: msg.options.startingHandSize ?? room.options.startingHandSize,
        botDelayMs: clampBotDelay(msg.options.botDelayMs ?? room.options.botDelayMs),
        turnTimerSec: msg.options.turnTimerSec ?? room.options.turnTimerSec,
        playUntilLast: msg.options.playUntilLast ?? room.options.playUntilLast,
      };
      if (typeof msg.maxPlayers === 'number') {
        room.maxPlayers = Math.max(2, Math.min(6, Math.round(msg.maxPlayers)));
      }
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'add_bot') {
      if (!isHost || room.status !== 'lobby') return;
      if (!addBotToRoom(room)) {
        send(ws, { type: 'error', message: 'Room is at max players.' });
        return;
      }
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'remove_player') {
      if (!isHost || room.status !== 'lobby') return;
      if (msg.playerId === room.hostId) return;
      const target = room.members.find((m) => m.id === msg.playerId);
      if (!target) return;
      if (!target.isBot && target.ws) {
        socketMeta.delete(target.ws);
        send(target.ws, { type: 'left_room' });
      }
      removeFromVoice(room, msg.playerId);
      room.members = room.members.filter((m) => m.id !== msg.playerId);
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'start_game' || msg.type === 'rematch') {
      if (!isHost) return;
      startRoomGame(room);
      return;
    }

    if (!room.game) {
      send(ws, { type: 'error', message: 'Game has not started yet.' });
      return;
    }

    let result;
    switch (msg.type) {
      case 'play_card':
        result = playCard(room.game, meta.playerId, msg.cardUid, msg.chosenColor);
        break;
      case 'draw_card':
        result = drawAction(room.game, meta.playerId);
        break;
      case 'pass_turn':
        result = passTurn(room.game, meta.playerId);
        break;
      case 'call_zing':
        result = callZing(room.game, meta.playerId);
        break;
      case 'catch_zing':
        result = catchZing(room.game, meta.playerId, msg.targetPlayerId);
        break;
    }

    if (!result.ok) {
      send(ws, { type: 'error', message: result.error || 'Action not allowed.' });
      return;
    }

    room.game = result.state;
    if (room.game.phase === 'finished') {
      room.status = 'finished';
    }
    broadcastRoom(room);
    scheduleBotStep(room);
    scheduleTurnTimer(room);
  });

  ws.on('close', () => {
    detachSocket(ws, false);
  });
});

server.listen(PORT, () => {
  console.log(`ZING server listening on http://localhost:${PORT} (ws path /ws)`);
});
