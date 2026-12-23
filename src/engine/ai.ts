import { getCardDef, getPlayableMap, getTopCard } from './rules.js';
import { ALL_COLORS, type CardColor, type GameState } from './types.js';

export interface BotDecision {
  type: 'play' | 'draw' | 'pass' | 'draw_penalty' | 'zing' | 'catch';
  cardUid?: string;
  chosenColor?: CardColor;
  targetPlayerId?: string;
}

function chooseBestColor(hand: { cardId: number }[]): CardColor {
  const counts: Record<CardColor, number> = {
    orange: 0, blue: 0, yellow: 0, red: 0, green: 0, pink: 0,
  };
  for (const inst of hand) {
    const def = getCardDef(inst.cardId);
    if (def.color !== 'wild') {
      counts[def.color] += 1;
    }
  }
  let best: CardColor = ALL_COLORS[Math.floor(Math.random() * ALL_COLORS.length)];
  let bestScore = -1;
  for (const col of ALL_COLORS) {
    if (counts[col] > bestScore) {
      bestScore = counts[col];
      best = col;
    }
  }
  return best;
}

/**
 * Smart, lively AI decision maker.
 * Can also catch vulnerable players who forgot to press ZING!
 */
export function decideBotAction(state: GameState, botId: string): BotDecision | null {
  if (state.phase !== 'playing') return null;

  // First, check if another player is vulnerable to a ZING catch (~65% chance bot notices right away)
  for (const p of state.players) {
    if (p.id !== botId && p.zingVulnerable && Math.random() < 0.65) {
      return { type: 'catch', targetPlayerId: p.id };
    }
  }

  const current = state.players[state.currentPlayerIndex];
  if (current.id !== botId) {
    // If bot itself forgot ZING, let it realize sometimes
    const self = state.players.find((p) => p.id === botId);
    if (self && self.zingVulnerable && Math.random() < 0.5) {
      return { type: 'zing' };
    }
    return null;
  }

  // If bot forgot to call ZING on its own 1-card turn
  if (current.zingVulnerable && Math.random() < 0.55) {
    return { type: 'zing' };
  }

  const topDef = getCardDef(getTopCard(state).cardId);
  const playable = getPlayableMap(
    current.hand,
    topDef,
    state.activeColor,
    state.pendingDraw,
    state.pendingDrawType,
    state.options.stacking,
    state.drawnCardUid
  );

  // Penalty draw pending and can't stack
  if (state.pendingDraw > 0 && playable.size === 0) {
    return { type: 'draw_penalty' };
  }

  // Already drew this turn
  if (state.drawnCardUid) {
    if (playable.has(state.drawnCardUid)) {
      const def = getCardDef(current.hand.find((c) => c.uid === state.drawnCardUid)!.cardId);
      // Pre-call ZING before going down to 1 card (80% of the time)
      if (current.hand.length === 2 && !current.zingCalled && Math.random() < 0.8) {
        return { type: 'zing' };
      }
      return {
        type: 'play',
        cardUid: state.drawnCardUid,
        chosenColor: (def.type === 'wild' || def.type === 'wild_draw4') ? chooseBestColor(current.hand) : undefined,
      };
    }
    return { type: 'pass' };
  }

  if (playable.size === 0) {
    return { type: 'draw' };
  }

  // Pre-call ZING before playing down to 1 card (80% reliable so humans can catch bots sometimes!)
  if (current.hand.length === 2 && !current.zingCalled && Math.random() < 0.8) {
    return { type: 'zing' };
  }

  // Score playable cards: prioritize counters & same-name, then actions, save wilds for late
  let bestUid = '';
  let bestScore = -999;

  // Count how many cards of each color the bot holds to prefer switching to strong colors
  const colorCount: Record<CardColor, number> = {
    orange: 0, blue: 0, yellow: 0, red: 0, green: 0, pink: 0,
  };
  for (const inst of current.hand) {
    const d = getCardDef(inst.cardId);
    if (d.color !== 'wild') colorCount[d.color]++;
  }

  for (const [uid, reason] of playable.entries()) {
    const inst = current.hand.find((c) => c.uid === uid)!;
    const def = getCardDef(inst.cardId);
    let score = Math.random() * 6;
    if (reason === 'stack') score += 50;
    if (reason === 'counter') score += 32;
    if (reason === 'same_name') score += 28;
    if (reason === 'action') score += 22;
    if (def.type === 'draw2') score += 16;
    if (def.type === 'skip') score += 14;
    if (def.type === 'reverse') score += 10;
    if (def.color !== 'wild') score += colorCount[def.color] * 3;
    if (def.type === 'wild') score -= current.hand.length > 3 ? 12 : -10;
    if (def.type === 'wild_draw4') score -= current.hand.length > 3 ? 18 : -15;

    if (score > bestScore) {
      bestScore = score;
      bestUid = uid;
    }
  }

  const chosenDef = getCardDef(current.hand.find((c) => c.uid === bestUid)!.cardId);
  const needsColor = chosenDef.type === 'wild' || chosenDef.type === 'wild_draw4';
  const remaining = current.hand.filter((c) => c.uid !== bestUid);
  return {
    type: 'play',
    cardUid: bestUid,
    chosenColor: needsColor ? chooseBestColor(remaining) : undefined,
  };
}
