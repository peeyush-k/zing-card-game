import {
  ACTIVE_CARD_DEFS,
  getCardDef,
  getNextPlayerIndex,
  getPlayReason,
  getTopCard,
} from './rules.js';
import {
  ALL_COLORS,
  type CardColor,
  type CardInstance,
  type ClientGameView,
  type GameLogEntry,
  type GameOptions,
  type GameState,
  type PlayerState,
} from './types.js';

export const DEFAULT_OPTIONS: GameOptions = {
  stacking: true,
  startingHandSize: 7,
  botDelayMs: 1800,
  turnTimerSec: 30,
  playUntilLast: false,
};

export interface PlayerSeed {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  state: GameState;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildFreshDeck(): CardInstance[] {
  const deck = ACTIVE_CARD_DEFS.map((def, idx) => ({
    uid: `c_${def.id}_${idx}`,
    cardId: def.id,
  }));
  return shuffle(deck);
}

function addLog(
  state: GameState,
  entry: Omit<GameLogEntry, 'id' | 'timestamp'>
): void {
  state.log.push({
    ...entry,
    id: state.nextLogId++,
    timestamp: Date.now(),
  });
  if (state.log.length > 40) {
    state.log = state.log.slice(-40);
  }
}

function ensureDrawPile(state: GameState, count = 1): void {
  if (state.drawPile.length >= count) return;
  if (state.discardPile.length <= 1) return;
  const top = state.discardPile[state.discardPile.length - 1];
  const rest = state.discardPile.slice(0, -1);
  state.drawPile = [...shuffle(rest), ...state.drawPile];
  state.discardPile = [top];
  addLog(state, {
    actorName: 'Table',
    text: 'Reshuffled the discard pile into the deck.',
    kind: 'system',
  });
}

function drawCards(state: GameState, player: PlayerState, count: number): CardInstance[] {
  const drawn: CardInstance[] = [];
  for (let i = 0; i < count; i++) {
    ensureDrawPile(state, 1);
    const card = state.drawPile.pop();
    if (!card) break;
    player.hand.push(card);
    drawn.push(card);
  }
  if (player.hand.length > 1) {
    player.zingCalled = false;
    player.zingVulnerable = false;
  }
  return drawn;
}

export function createGame(
  seeds: PlayerSeed[],
  options: Partial<GameOptions> = {}
): GameState {
  if (seeds.length < 2) {
    throw new Error('At least 2 players are required to start a game.');
  }

  const opts: GameOptions = {
    stacking: options.stacking ?? DEFAULT_OPTIONS.stacking,
    startingHandSize: options.startingHandSize ?? DEFAULT_OPTIONS.startingHandSize,
    botDelayMs: options.botDelayMs ?? DEFAULT_OPTIONS.botDelayMs,
    turnTimerSec: options.turnTimerSec ?? DEFAULT_OPTIONS.turnTimerSec,
    playUntilLast: options.playUntilLast ?? DEFAULT_OPTIONS.playUntilLast,
  };

  const deck = buildFreshDeck();
  const players: PlayerState[] = seeds.map((s) => ({
    id: s.id,
    name: s.name,
    avatar: s.avatar,
    isBot: s.isBot,
    connected: true,
    hand: [],
    zingCalled: false,
    zingVulnerable: false,
  }));

  // Deal starting hands (7 cards each)
  for (let r = 0; r < opts.startingHandSize; r++) {
    for (const p of players) {
      const card = deck.pop();
      if (card) p.hand.push(card);
    }
  }

  // Pick a non-wild character card to start the discard pile
  let startIdx = deck.findIndex((c) => getCardDef(c.cardId).type === 'character');
  if (startIdx === -1) startIdx = deck.length - 1;
  const [firstCard] = deck.splice(startIdx, 1);
  const firstDef = getCardDef(firstCard.cardId);
  const activeColor: CardColor =
    firstDef.color === 'wild'
      ? ALL_COLORS[Math.floor(Math.random() * ALL_COLORS.length)]
      : firstDef.color;

  const state: GameState = {
    phase: 'playing',
    options: opts,
    players,
    drawPile: deck,
    discardPile: [firstCard],
    currentPlayerIndex: 0,
    direction: 1,
    activeColor,
    pendingDraw: 0,
    pendingDrawType: null,
    drawnCardUid: null,
    winnerId: null,
    finishedOrder: [],
    turnNumber: 1,
    turnStartedAt: Date.now(),
    lastPlay: null,
    log: [],
    nextLogId: 1,
  };

  addLog(state, {
    actorName: 'Dealer',
    text: `Game started! ${opts.stacking ? 'Stacking ON' : 'Stacking OFF'} · First card: ${firstDef.name} (${activeColor}).`,
    kind: 'system',
    cardId: firstCard.cardId,
    color: activeColor,
  });

  return state;
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    options: { ...state.options },
    players: state.players.map((p) => ({ ...p, hand: [...p.hand] })),
    drawPile: [...state.drawPile],
    discardPile: [...state.discardPile],
    finishedOrder: [...state.finishedOrder],
    lastPlay: state.lastPlay ? { ...state.lastPlay } : null,
    log: [...state.log],
  };
}

export function playCard(
  inputState: GameState,
  playerId: string,
  cardUid: string,
  chosenColor?: CardColor
): ActionResult {
  const state = cloneState(inputState);
  if (state.phase !== 'playing') {
    return { ok: false, error: 'Game is already over.', state: inputState };
  }

  const playerIdx = state.currentPlayerIndex;
  const player = state.players[playerIdx];
  if (player.id !== playerId) {
    return { ok: false, error: 'Not your turn!', state: inputState };
  }

  if (state.drawnCardUid && state.drawnCardUid !== cardUid) {
    return { ok: false, error: 'You can only play the card you just drew, or pass.', state: inputState };
  }

  const cardPos = player.hand.findIndex((c) => c.uid === cardUid);
  if (cardPos === -1) {
    return { ok: false, error: 'Card not found in your hand.', state: inputState };
  }

  const cardInst = player.hand[cardPos];
  const cardDef = getCardDef(cardInst.cardId);
  const topCard = getTopCard(state);
  const topDef = getCardDef(topCard.cardId);

  const reason = getPlayReason(
    cardDef,
    topDef,
    state.activeColor,
    state.pendingDraw,
    state.pendingDrawType,
    state.options.stacking
  );

  if (!reason) {
    return { ok: false, error: 'That card cannot be played right now.', state: inputState };
  }

  if (cardDef.type === 'wild' || cardDef.type === 'wild_draw4') {
    if (!chosenColor || !ALL_COLORS.includes(chosenColor)) {
      return { ok: false, error: 'Please pick a color for the wild card.', state: inputState };
    }
  }

  // Commit play
  player.hand.splice(cardPos, 1);
  state.discardPile.push(cardInst);
  state.drawnCardUid = null;

  // Update ZING status
  if (player.hand.length === 1) {
    if (player.zingCalled) {
      player.zingVulnerable = false;
      addLog(state, {
        actorId: player.id,
        actorName: player.name,
        text: `is safe with ZING! (1 card left)`,
        kind: 'zing',
      });
    } else {
      player.zingVulnerable = true;
    }
  } else {
    player.zingCalled = false;
    player.zingVulnerable = false;
  }

  // Update color
  const newColor: CardColor =
    cardDef.type === 'wild' || cardDef.type === 'wild_draw4'
      ? chosenColor!
      : (cardDef.color as CardColor);
  state.activeColor = newColor;

  state.lastPlay = {
    playerId: player.id,
    cardId: cardDef.id,
    playedName: cardDef.name,
    reason,
    chosenColor: cardDef.type === 'wild' || cardDef.type === 'wild_draw4' ? chosenColor : undefined,
    targetName: reason === 'counter' || reason === 'same_name' ? topDef.name : undefined,
  };

  // Check if player just emptied their hand!
  const playerFinishedThisMove = player.hand.length === 0;
  if (playerFinishedThisMove) {
    player.zingCalled = false;
    player.zingVulnerable = false;
    if (!state.finishedOrder.includes(player.id)) {
      state.finishedOrder.push(player.id);
    }
    const activeRemaining = state.players.filter((p) => p.hand.length > 0).length;
    const endNow = !state.options.playUntilLast || activeRemaining <= 1;

    if (endNow) {
      state.phase = 'finished';
      state.winnerId = state.finishedOrder[0];
      const place = state.finishedOrder.indexOf(player.id) + 1;
      addLog(state, {
        actorId: player.id,
        actorName: player.name,
        text:
          state.options.playUntilLast && place > 1
            ? `finished #${place}! Round over.`
            : `played ${cardDef.name} and WON the game!`,
        kind: 'win',
        cardId: cardDef.id,
        color: newColor,
      });
      return { ok: true, state };
    }

    const place = state.finishedOrder.indexOf(player.id) + 1;
    addLog(state, {
      actorId: player.id,
      actorName: player.name,
      text: `emptied their hand and took #${place} place! Game continues!`,
      kind: 'win',
      cardId: cardDef.id,
      color: newColor,
    });
  }

  // Log message & apply action effects
  const activeCountNow = state.players.filter((p) => p.hand.length > 0).length;
  let steps = 1;
  if (cardDef.type === 'draw2') {
    if (state.options.stacking) {
      state.pendingDraw += 2;
      state.pendingDrawType = 'draw2';
      addLog(state, {
        actorId: player.id,
        actorName: player.name,
        text: reason === 'stack'
          ? `stacked +2! (${state.pendingDraw} pending)`
          : `played +2 (${cardDef.name})! Next player draws 2 or stacks.`,
        kind: 'draw',
        cardId: cardDef.id,
        color: newColor,
      });
    } else {
      const targetIdx = getNextPlayerIndex(state, 1);
      const target = state.players[targetIdx];
      drawCards(state, target, 2);
      steps = 2;
      addLog(state, {
        actorId: player.id,
        actorName: player.name,
        text: `hit ${target.name} with +2! Skipped their turn.`,
        kind: 'draw',
        cardId: cardDef.id,
        color: newColor,
      });
    }
  } else if (cardDef.type === 'wild_draw4') {
    if (state.options.stacking) {
      state.pendingDraw += 4;
      state.pendingDrawType = 'wild_draw4';
      addLog(state, {
        actorId: player.id,
        actorName: player.name,
        text: reason === 'stack'
          ? `stacked +4 → ${newColor.toUpperCase()}! (${state.pendingDraw} pending)`
          : `dropped +4 → ${newColor.toUpperCase()}! Next player draws 4 or stacks.`,
        kind: 'wild',
        cardId: cardDef.id,
        color: newColor,
      });
    } else {
      const targetIdx = getNextPlayerIndex(state, 1);
      const target = state.players[targetIdx];
      drawCards(state, target, 4);
      steps = 2;
      addLog(state, {
        actorId: player.id,
        actorName: player.name,
        text: `dropped +4 → ${newColor.toUpperCase()}! ${target.name} draws 4.`,
        kind: 'wild',
        cardId: cardDef.id,
        color: newColor,
      });
    }
  } else if (cardDef.type === 'wild') {
    addLog(state, {
      actorId: player.id,
      actorName: player.name,
      text: `changed color to ${newColor.toUpperCase()}!`,
      kind: 'wild',
      cardId: cardDef.id,
      color: newColor,
    });
  } else if (cardDef.type === 'skip') {
    const skipped = state.players[getNextPlayerIndex(state, 1)];
    steps = 2;
    addLog(state, {
      actorId: player.id,
      actorName: player.name,
      text: `skipped ${skipped.name}'s turn!`,
      kind: 'skip',
      cardId: cardDef.id,
      color: newColor,
    });
  } else if (cardDef.type === 'reverse') {
    state.direction = state.direction === 1 ? -1 : 1;
    if (activeCountNow === 2 && !playerFinishedThisMove) {
      steps = 2; // In 2-active-player UNO, Reverse acts like Skip
      addLog(state, {
        actorId: player.id,
        actorName: player.name,
        text: `reversed! Goes again.`,
        kind: 'reverse',
        cardId: cardDef.id,
        color: newColor,
      });
    } else {
      addLog(state, {
        actorId: player.id,
        actorName: player.name,
        text: `reversed the direction!`,
        kind: 'reverse',
        cardId: cardDef.id,
        color: newColor,
      });
    }
  } else if (!playerFinishedThisMove) {
    if (reason === 'counter') {
      addLog(state, {
        actorId: player.id,
        actorName: player.name,
        text: `COUNTERED ${topDef.name} with ${cardDef.name}!`,
        kind: 'counter',
        cardId: cardDef.id,
        color: newColor,
      });
    } else if (reason === 'same_name') {
      addLog(state, {
        actorId: player.id,
        actorName: player.name,
        text: `matched ${cardDef.name} in ${newColor.toUpperCase()}!`,
        kind: 'play',
        cardId: cardDef.id,
        color: newColor,
      });
    } else {
      addLog(state, {
        actorId: player.id,
        actorName: player.name,
        text: `played ${cardDef.name}.`,
        kind: 'play',
        cardId: cardDef.id,
        color: newColor,
      });
    }
  }

  state.currentPlayerIndex = getNextPlayerIndex(state, steps);
  state.turnNumber += 1;
  state.turnStartedAt = Date.now();
  return { ok: true, state };
}

export function drawAction(inputState: GameState, playerId: string): ActionResult {
  const state = cloneState(inputState);
  if (state.phase !== 'playing') {
    return { ok: false, error: 'Game is already over.', state: inputState };
  }

  const player = state.players[state.currentPlayerIndex];
  if (player.id !== playerId) {
    return { ok: false, error: 'Not your turn!', state: inputState };
  }

  // If drawing a pending penalty stack (+2 / +4)
  if (state.pendingDraw > 0) {
    const count = state.pendingDraw;
    drawCards(state, player, count);
    state.pendingDraw = 0;
    state.pendingDrawType = null;
    state.drawnCardUid = null;
    addLog(state, {
      actorId: player.id,
      actorName: player.name,
      text: `drew ${count} penalty cards and lost their turn.`,
      kind: 'draw',
    });
    state.currentPlayerIndex = getNextPlayerIndex(state, 1);
    state.turnNumber += 1;
    state.turnStartedAt = Date.now();
    return { ok: true, state };
  }

  if (state.drawnCardUid) {
    return { ok: false, error: 'You already drew a card this turn. Play it or pass!', state: inputState };
  }

  const drawn = drawCards(state, player, 1);
  if (drawn.length === 0) {
    addLog(state, {
      actorId: player.id,
      actorName: player.name,
      text: `deck is empty — passed turn.`,
      kind: 'system',
    });
    state.currentPlayerIndex = getNextPlayerIndex(state, 1);
    state.turnNumber += 1;
    state.turnStartedAt = Date.now();
    return { ok: true, state };
  }

  const drawnCard = drawn[0];
  state.drawnCardUid = drawnCard.uid;
  const topDef = getCardDef(getTopCard(state).cardId);
  const drawnDef = getCardDef(drawnCard.cardId);
  const canPlayDrawn = getPlayReason(
    drawnDef,
    topDef,
    state.activeColor,
    0,
    null,
    state.options.stacking
  );

  if (!canPlayDrawn) {
    addLog(state, {
      actorId: player.id,
      actorName: player.name,
      text: `drew 1 card and passed.`,
      kind: 'draw',
    });
    state.drawnCardUid = null;
    state.currentPlayerIndex = getNextPlayerIndex(state, 1);
    state.turnNumber += 1;
    state.turnStartedAt = Date.now();
  } else {
    addLog(state, {
      actorId: player.id,
      actorName: player.name,
      text: `drew a playable card...`,
      kind: 'draw',
    });
  }

  return { ok: true, state };
}

export function passTurn(inputState: GameState, playerId: string): ActionResult {
  const state = cloneState(inputState);
  if (state.phase !== 'playing') {
    return { ok: false, error: 'Game is already over.', state: inputState };
  }
  const player = state.players[state.currentPlayerIndex];
  if (player.id !== playerId) {
    return { ok: false, error: 'Not your turn!', state: inputState };
  }
  if (!state.drawnCardUid) {
    return { ok: false, error: 'Draw a card first before passing.', state: inputState };
  }
  state.drawnCardUid = null;
  addLog(state, {
    actorId: player.id,
    actorName: player.name,
    text: `kept the drawn card and passed.`,
    kind: 'system',
  });
  state.currentPlayerIndex = getNextPlayerIndex(state, 1);
  state.turnNumber += 1;
  state.turnStartedAt = Date.now();
  return { ok: true, state };
}

/**
 * Resolves a turn timeout: auto-passes if player already drew, otherwise draws (penalty or 1 card).
 */
export function handleTurnTimeout(inputState: GameState): ActionResult {
  if (inputState.phase !== 'playing') {
    return { ok: false, error: 'Game is over.', state: inputState };
  }
  const current = inputState.players[inputState.currentPlayerIndex];
  if (inputState.drawnCardUid && inputState.pendingDraw === 0) {
    const res = passTurn(inputState, current.id);
    if (res.ok) {
      addLog(res.state, {
        actorId: current.id,
        actorName: current.name,
        text: `ran out of time — auto-passed.`,
        kind: 'system',
      });
    }
    return res;
  }
  const res = drawAction(inputState, current.id);
  if (res.ok) {
    // If drawing 1 yielded a playable card, auto-pass so turn doesn't stall
    if (res.state.drawnCardUid && res.state.pendingDraw === 0) {
      const passed = passTurn(res.state, current.id);
      if (passed.ok) {
        addLog(passed.state, {
          actorId: current.id,
          actorName: current.name,
          text: `ran out of time — auto-drew & passed.`,
          kind: 'system',
        });
      }
      return passed;
    }
    addLog(res.state, {
      actorId: current.id,
      actorName: current.name,
      text: `ran out of time — auto-drew.`,
      kind: 'system',
    });
  }
  return res;
}

export function callZing(inputState: GameState, playerId: string): ActionResult {
  const state = cloneState(inputState);
  if (state.phase !== 'playing') {
    return { ok: false, error: 'Game is already over.', state: inputState };
  }
  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, error: 'Player not found.', state: inputState };
  }
  if (player.hand.length > 2) {
    return { ok: false, error: 'You can only call ZING! when you have 1 or 2 cards left.', state: inputState };
  }
  if (player.zingCalled && !player.zingVulnerable) {
    return { ok: true, state };
  }
  player.zingCalled = true;
  player.zingVulnerable = false;
  addLog(state, {
    actorId: player.id,
    actorName: player.name,
    text: `shouted ZING!`,
    kind: 'zing',
  });
  return { ok: true, state };
}

export function catchZing(
  inputState: GameState,
  catcherId: string,
  targetPlayerId: string
): ActionResult {
  const state = cloneState(inputState);
  if (state.phase !== 'playing') {
    return { ok: false, error: 'Game is already over.', state: inputState };
  }
  const catcher = state.players.find((p) => p.id === catcherId);
  const target = state.players.find((p) => p.id === targetPlayerId);
  if (!catcher || !target || catcher.id === target.id) {
    return { ok: false, error: 'Invalid catch target.', state: inputState };
  }
  if (!target.zingVulnerable) {
    return { ok: false, error: 'That player is already safe!', state: inputState };
  }

  target.zingVulnerable = false;
  target.zingCalled = false;
  drawCards(state, target, 2);
  addLog(state, {
    actorId: catcher.id,
    actorName: catcher.name,
    text: `CAUGHT ${target.name} without ZING! (+2 penalty cards)`,
    kind: 'catch',
  });
  return { ok: true, state };
}

export function toClientView(state: GameState, viewerId: string): ClientGameView {
  const viewer = state.players.find((p) => p.id === viewerId);
  const recentDiscard = state.discardPile.slice(-4);
  const now = Date.now();
  const timerSec = state.options.turnTimerSec ?? 0;
  const turnEndsAt =
    state.phase === 'playing' && timerSec > 0
      ? state.turnStartedAt + timerSec * 1000
      : null;
  return {
    phase: state.phase,
    options: state.options,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      isBot: p.isBot,
      connected: p.connected,
      cardCount: p.hand.length,
      zingCalled: p.zingCalled,
      zingVulnerable: p.zingVulnerable,
    })),
    myId: viewerId,
    myHand: viewer ? viewer.hand : [],
    drawPileCount: state.drawPile.length,
    topCard: getTopCard(state),
    recentDiscard,
    currentPlayerIndex: state.currentPlayerIndex,
    direction: state.direction,
    activeColor: state.activeColor,
    pendingDraw: state.pendingDraw,
    pendingDrawType: state.pendingDrawType,
    drawnCardUid: state.drawnCardUid,
    winnerId: state.winnerId,
    finishedOrder: state.finishedOrder,
    turnNumber: state.turnNumber,
    turnEndsAt,
    serverNow: now,
    lastPlay: state.lastPlay,
    log: state.log,
  };
}
