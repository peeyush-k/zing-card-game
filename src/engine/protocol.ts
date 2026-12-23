import type { CardColor, ClientGameView, GameOptions } from './types.js';

export interface LobbyPlayer {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
}

export interface RoomSnapshot {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  hostId: string;
  options: GameOptions;
  players: LobbyPlayer[];
  maxPlayers: number;
  game: ClientGameView | null;
  myId: string;
  sessionToken: string;
}

export type ClientMessage =
  | { type: 'create_room'; name: string; avatar: string; options?: Partial<GameOptions> }
  | { type: 'join_room'; code: string; name: string; avatar: string; sessionToken?: string }
  | { type: 'leave_room' }
  | { type: 'update_options'; options: Partial<GameOptions>; maxPlayers?: number }
  | { type: 'add_bot' }
  | { type: 'remove_player'; playerId: string }
  | { type: 'start_game' }
  | { type: 'rematch' }
  | { type: 'play_card'; cardUid: string; chosenColor?: CardColor }
  | { type: 'draw_card' }
  | { type: 'pass_turn' }
  | { type: 'call_zing' }
  | { type: 'catch_zing'; targetPlayerId: string };

export type ServerMessage =
  | { type: 'room_state'; room: RoomSnapshot }
  | { type: 'error'; message: string }
  | { type: 'left_room' };

export const BOT_ROSTER = [
  { name: 'Chingam Bot', avatar: '👮' },
  { name: 'Babuska AI', avatar: '👵' },
  { name: 'Vidhayak Bot', avatar: '🐶' },
  { name: 'Dracula AI', avatar: '🧛' },
  { name: 'Ninja Bot', avatar: '🥷' },
  { name: 'Alien AI', avatar: '👽' },
  { name: 'Genie Bot', avatar: '🧞' },
  { name: 'Witch AI', avatar: '🧙‍♀️' },
];

export const AVATAR_CHOICES = [
  '😎', '🤠', '🥷', '🦊', '🐱', '🐶', '🐸', '👽', '🤖', '🧛', '🧙', '👑',
];
