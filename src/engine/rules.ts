import cardsJson from '../data/cards.json' with { type: 'json' };
import {
  DISABLED_COLORS,
  type CardColor,
  type CardDef,
  type CardInstance,
  type GameState,
  type PlayReason,
} from './types.js';

export const CARD_DEFS: CardDef[] = cardsJson as CardDef[];

/** Active playable deck (excludes temporarily disabled suits in DISABLED_COLORS). */
export const ACTIVE_CARD_DEFS: CardDef[] = CARD_DEFS.filter(
  (c) => c.color === 'wild' || !DISABLED_COLORS.includes(c.color)
);

export const CARD_BY_ID: ReadonlyMap<number, CardDef> = new Map(
  CARD_DEFS.map((c) => [c.id, c])
);

export function getCardDef(cardId: number): CardDef {
  const def = CARD_BY_ID.get(cardId);
  if (!def) {
    throw new Error(`Unknown cardId: ${cardId}`);
  }
  return def;
}

export function getCardImageUrl(cardId: number, size: 'sm' | 'md' = 'sm'): string {
  return `/cards/${size}/${cardId}.webp`;
}

/**
 * Returns the reason a card is legal to play on top of the current discard pile,
 * or null if it cannot be played.
 *
 * Matching rules:
 * - While a +2/+4 penalty is pending:
 *   - If stacking is enabled: +2 can stack on +2; +4 can stack on +2 or +4.
 *   - Otherwise nothing can be played (must draw the pending stack).
 * - Otherwise:
 *   1. Wild / Wild +4 can always be played.
 *   2. Matches activeColor.
 *   3. Character matches one of the top card's "COUNTERED BY" names (one-way, any color).
 *   4. Character matches the top card's exact character name (any color).
 *   5. Action card matches the same action type (Skip/Reverse/+2) in any color.
 */
export function getPlayReason(
  cardDef: CardDef,
  topDef: CardDef,
  activeColor: CardColor,
  pendingDraw: number,
  pendingDrawType: 'draw2' | 'wild_draw4' | null,
  stackingEnabled: boolean
): PlayReason | null {
  if (pendingDraw > 0) {
    if (!stackingEnabled) return null;
    if (pendingDrawType === 'draw2' && (cardDef.type === 'draw2' || cardDef.type === 'wild_draw4')) {
      return 'stack';
    }
    if (pendingDrawType === 'wild_draw4' && cardDef.type === 'wild_draw4') {
      return 'stack';
    }
    return null;
  }

  // Wild cards are always playable
  if (cardDef.type === 'wild' || cardDef.type === 'wild_draw4') {
    return 'wild';
  }

  // Character-specific matches (Countered By OR Same Name — higher excitement priority for callouts)
  if (topDef.type === 'character' && cardDef.type === 'character') {
    if (topDef.counteredBy.includes(cardDef.name)) {
      return 'counter';
    }
    if (cardDef.name === topDef.name) {
      return 'same_name';
    }
  }

  // Color match
  if (cardDef.color === activeColor) {
    return 'color';
  }

  // Action symbol match (skip on skip, reverse on reverse, draw2 on draw2)
  if (topDef.type !== 'character' && topDef.type !== 'wild' && topDef.type !== 'wild_draw4') {
    if (cardDef.type === topDef.type) {
      return 'action';
    }
  }

  return null;
}

export function getPlayableMap(
  hand: CardInstance[],
  topDef: CardDef,
  activeColor: CardColor,
  pendingDraw: number,
  pendingDrawType: 'draw2' | 'wild_draw4' | null,
  stackingEnabled: boolean,
  drawnCardUid: string | null
): Map<string, PlayReason> {
  const map = new Map<string, PlayReason>();
  for (const inst of hand) {
    // After drawing 1 card, you may only play that newly drawn card (or pass)
    if (drawnCardUid && inst.uid !== drawnCardUid) continue;
    const def = getCardDef(inst.cardId);
    const reason = getPlayReason(def, topDef, activeColor, pendingDraw, pendingDrawType, stackingEnabled);
    if (reason) {
      map.set(inst.uid, reason);
    }
  }
  return map;
}

export function getTopCard(state: GameState): CardInstance {
  return state.discardPile[state.discardPile.length - 1];
}

export function getNextPlayerIndex(state: GameState, steps = 1): number {
  const n = state.players.length;
  const activeCount = state.players.filter((p) => p.hand.length > 0).length;
  if (activeCount === 0) {
    return (((state.currentPlayerIndex + state.direction * steps) % n) + n) % n;
  }
  let idx = state.currentPlayerIndex;
  let remaining = steps;
  let safety = 0;
  while (remaining > 0 && safety < n * 4) {
    idx = (((idx + state.direction) % n) + n) % n;
    safety++;
    if (state.players[idx].hand.length > 0) {
      remaining--;
    }
  }
  return idx;
}

export function getReasonLabel(reason: PlayReason): string {
  switch (reason) {
    case 'counter': return 'COUNTER!';
    case 'same_name': return 'TWIN MATCH!';
    case 'stack': return 'STACKED!';
    case 'wild': return 'WILD!';
    case 'action': return 'ACTION MATCH';
    case 'color': return 'COLOR MATCH';
  }
}
