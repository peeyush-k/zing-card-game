export type CardColor = 'orange' | 'blue' | 'yellow' | 'red' | 'green' | 'pink';
export type CardSuit = CardColor | 'wild';
export type CardType = 'character' | 'draw2' | 'skip' | 'reverse' | 'wild' | 'wild_draw4';

// Temporarily disabled suits — clear this array (e.g. `[]`) to restore all 6 colors.
export const DISABLED_COLORS: CardColor[] = ['orange', 'red'];

export const ALL_COLORS: CardColor[] = (
  ['orange', 'blue', 'yellow', 'red', 'green', 'pink'] as CardColor[]
).filter((c) => !DISABLED_COLORS.includes(c));

export const COLOR_META: Record<CardColor, { label: string; hex: string; light: string; glow: string }> = {
  orange: { label: 'Orange', hex: '#F2631F', light: '#FF9A62', glow: 'rgba(242,99,31,0.55)' },
  blue:   { label: 'Blue',   hex: '#3682AD', light: '#6BB8E4', glow: 'rgba(54,130,173,0.55)' },
  yellow: { label: 'Yellow', hex: '#F9C846', light: '#FFE184', glow: 'rgba(249,200,70,0.55)' },
  red:    { label: 'Red',    hex: '#C43214', light: '#F06A4D', glow: 'rgba(196,50,20,0.55)' },
  green:  { label: 'Green',  hex: '#428765', light: '#6EC299', glow: 'rgba(66,135,101,0.55)' },
  pink:   { label: 'Pink',   hex: '#F17488', light: '#FFA4B3', glow: 'rgba(241,116,136,0.55)' },
};

export interface CardDef {
  id: number;
  name: string;
  color: CardSuit;
  type: CardType;
  counteredBy: string[];
}

export interface CardInstance {
  uid: string;
  cardId: number;
}

export type PlayReason = 'counter' | 'same_name' | 'color' | 'action' | 'wild' | 'stack';

export interface GameOptions {
  stacking: boolean;
  startingHandSize: number;
  botDelayMs: number;
  turnTimerSec: number; // 0 = off, default 30
  playUntilLast: boolean; // true = keep playing until 2nd-last player empties hand
}

export interface PlayerState {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  connected: boolean;
  hand: CardInstance[];
  zingCalled: boolean;
  zingVulnerable: boolean;
}

export interface PublicPlayerState {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  connected: boolean;
  cardCount: number;
  zingCalled: boolean;
  zingVulnerable: boolean;
}

export interface GameLogEntry {
  id: number;
  actorId?: string;
  actorName: string;
  text: string;
  kind: 'play' | 'counter' | 'draw' | 'skip' | 'reverse' | 'wild' | 'zing' | 'catch' | 'system' | 'win';
  cardId?: number;
  color?: CardColor;
  timestamp: number;
}

export type GamePhase = 'playing' | 'finished';

export interface GameState {
  phase: GamePhase;
  options: GameOptions;
  players: PlayerState[];
  drawPile: CardInstance[];
  discardPile: CardInstance[];
  currentPlayerIndex: number;
  direction: 1 | -1;
  activeColor: CardColor;
  pendingDraw: number;
  pendingDrawType: 'draw2' | 'wild_draw4' | null;
  drawnCardUid: string | null; // card drawn this turn (can only play this or pass)
  winnerId: string | null;
  finishedOrder: string[];
  turnNumber: number;
  turnStartedAt: number;
  lastPlay: {
    playerId: string;
    cardId: number;
    playedName: string;
    reason: PlayReason;
    chosenColor?: CardColor;
    targetName?: string;
  } | null;
  log: GameLogEntry[];
  nextLogId: number;
}

/**
 * Sanitized view sent to a specific player in multiplayer (hides other players' hands and draw pile order)
 */
export interface ClientGameView {
  phase: GamePhase;
  options: GameOptions;
  players: PublicPlayerState[];
  myId: string;
  myHand: CardInstance[];
  drawPileCount: number;
  topCard: CardInstance;
  recentDiscard: CardInstance[];
  currentPlayerIndex: number;
  direction: 1 | -1;
  activeColor: CardColor;
  pendingDraw: number;
  pendingDrawType: 'draw2' | 'wild_draw4' | null;
  drawnCardUid: string | null;
  winnerId: string | null;
  finishedOrder: string[];
  turnNumber: number;
  turnEndsAt: number | null;
  serverNow: number;
  lastPlay: GameState['lastPlay'];
  log: GameLogEntry[];
}
