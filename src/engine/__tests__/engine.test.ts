import assert from 'node:assert/strict';
import {
  buildFreshDeck,
  callZing,
  catchZing,
  createGame,
  drawAction,
  handleTurnTimeout,
  passTurn,
  playCard,
} from '../engine.js';
import { ACTIVE_CARD_DEFS, CARD_DEFS, getCardDef, getPlayReason } from '../rules.js';
import { ALL_COLORS, DISABLED_COLORS, type GameState } from '../types.js';

function test(name: string, fn: () => void): void {
  fn();
  console.log(`  PASS  ${name}`);
}

console.log(`Loaded ${CARD_DEFS.length} cards from cards.json`);

test('Deck has 188 cards (140 character + 48 action/wild, balanced across 6 colors)', () => {
  assert.equal(CARD_DEFS.length, 188);
  assert.equal(CARD_DEFS.filter((c) => c.type === 'character').length, 140);
  assert.equal(CARD_DEFS.filter((c) => c.type === 'draw2').length, 12);
  assert.equal(CARD_DEFS.filter((c) => c.type === 'skip').length, 12);
  assert.equal(CARD_DEFS.filter((c) => c.type === 'reverse').length, 12);
  assert.equal(CARD_DEFS.filter((c) => c.type === 'wild_draw4').length, 6);
  assert.equal(CARD_DEFS.filter((c) => c.type === 'wild').length, 6);
  for (const color of ['orange', 'blue', 'yellow', 'red', 'green', 'pink'] as const) {
    assert.equal(CARD_DEFS.filter((c) => c.color === color && c.type === 'draw2').length, 2);
    assert.equal(CARD_DEFS.filter((c) => c.color === color && c.type === 'skip').length, 2);
    assert.equal(CARD_DEFS.filter((c) => c.color === color && c.type === 'reverse').length, 2);
  }
  // Every single one of the 140 character cards has exactly 5 unique counters
  for (const c of CARD_DEFS.filter((x) => x.type === 'character')) {
    assert.equal(c.counteredBy.length, 5, `Card #${c.id} (${c.name}) expected 5 counters`);
    assert.equal(new Set(c.counteredBy).size, 5, `Card #${c.id} (${c.name}) has duplicate counter`);
  }
});

test('Counter matching is one-way and works across colors', () => {
  const meteor = getCardDef(1); // orange METEOR <- GENIE, DINOSAUR, DIVINE INTERVENTION, MAD SCIENTIST, PANIC BUTTON
  const dinoGreen = getCardDef(108); // green DINOSAUR
  const reason = getPlayReason(dinoGreen, meteor, 'orange', 0, null, true);
  assert.equal(reason, 'counter');

  // Reverse direction: METEOR should NOT counter DINOSAUR unless listed on DINOSAUR
  const dinoCounters = getCardDef(108).counteredBy;
  const rev = getPlayReason(meteor, dinoGreen, 'green', 0, null, true);
  assert.equal(dinoCounters.includes('METEOR'), rev === 'counter');
});

test('Same character name matches across different colors', () => {
  const blueLawyer = getCardDef(29); // blue LAWYER
  const redLawyer = getCardDef(89); // red LAWYER
  assert.equal(getPlayReason(redLawyer, blueLawyer, 'blue', 0, null, true), 'same_name');
});

test('Game deals 7 cards each and starts on a character card', () => {
  const g = createGame([
    { id: 'p1', name: 'Alice', avatar: '😎', isBot: false },
    { id: 'p2', name: 'Bob', avatar: '🦊', isBot: true },
  ]);
  assert.equal(g.players[0].hand.length, 7);
  assert.equal(g.players[1].hand.length, 7);
  const top = getCardDef(g.discardPile[g.discardPile.length - 1].cardId);
  assert.equal(top.type, 'character');
});

test('Stacking ON chains +2 -> +2 -> +4 and applies total penalty', () => {
  let g: GameState = createGame(
    [
      { id: 'p1', name: 'A', avatar: '😎', isBot: false },
      { id: 'p2', name: 'B', avatar: '🦊', isBot: false },
      { id: 'p3', name: 'C', avatar: '🐱', isBot: false },
    ],
    { stacking: true }
  );
  // Force controlled top + hands
  g.discardPile = [{ uid: 'top', cardId: 1 }]; // orange METEOR
  g.activeColor = 'orange';
  g.players[0].hand = [{ uid: 'a1', cardId: 146 }, { uid: 'a2', cardId: 2 }]; // orange +2
  g.players[1].hand = [{ uid: 'b1', cardId: 141 }, { uid: 'b2', cardId: 47 }]; // yellow +2
  g.players[2].hand = [{ uid: 'c1', cardId: 173 }, { uid: 'c2', cardId: 94 }]; // wild +4

  let r = playCard(g, 'p1', 'a1');
  assert.ok(r.ok);
  assert.equal(r.state.pendingDraw, 2);

  r = playCard(r.state, 'p2', 'b1');
  assert.ok(r.ok);
  assert.equal(r.state.pendingDraw, 4);

  r = playCard(r.state, 'p3', 'c1', 'green');
  assert.ok(r.ok);
  assert.equal(r.state.pendingDraw, 8);
  assert.equal(r.state.activeColor, 'green');

  // p1 can't stack -> draws 8 penalty cards
  r = drawAction(r.state, 'p1');
  assert.ok(r.ok);
  assert.equal(r.state.players[0].hand.length, 9);
  assert.equal(r.state.pendingDraw, 0);
});

test('Stacking OFF forces immediate +2 draw and skips victim', () => {
  let g = createGame(
    [
      { id: 'p1', name: 'A', avatar: '😎', isBot: false },
      { id: 'p2', name: 'B', avatar: '🦊', isBot: false },
      { id: 'p3', name: 'C', avatar: '🐱', isBot: false },
    ],
    { stacking: false }
  );
  g.discardPile = [{ uid: 'top', cardId: 1 }];
  g.activeColor = 'orange';
  g.players[0].hand = [{ uid: 'a1', cardId: 146 }, { uid: 'a2', cardId: 2 }];
  g.players[1].hand = [{ uid: 'b1', cardId: 141 }];

  const r = playCard(g, 'p1', 'a1');
  assert.ok(r.ok);
  assert.equal(r.state.players[1].hand.length, 3); // 1 + 2 drawn
  assert.equal(r.state.currentPlayerIndex, 2); // skipped p2
});

test('ZING safe vs forgot + caught (+2 penalty)', () => {
  let g = createGame([
    { id: 'p1', name: 'A', avatar: '😎', isBot: false },
    { id: 'p2', name: 'B', avatar: '🦊', isBot: false },
  ]);
  g.discardPile = [{ uid: 'top', cardId: 1 }];
  g.activeColor = 'orange';
  g.players[0].hand = [{ uid: 'a1', cardId: 2 }, { uid: 'a2', cardId: 3 }];

  // Play down to 1 WITHOUT calling ZING
  let r = playCard(g, 'p1', 'a1');
  assert.ok(r.ok);
  assert.equal(r.state.players[0].zingVulnerable, true);

  // p2 catches p1!
  r = catchZing(r.state, 'p2', 'p1');
  assert.ok(r.ok);
  assert.equal(r.state.players[0].hand.length, 3);
  assert.equal(r.state.players[0].zingVulnerable, false);

  // Now test pre-arming ZING with 2 cards
  g.players[0].hand = [{ uid: 'a1', cardId: 2 }, { uid: 'a2', cardId: 3 }];
  g.currentPlayerIndex = 0;
  r = callZing(g, 'p1');
  assert.ok(r.ok);
  r = playCard(r.state, 'p1', 'a1');
  assert.ok(r.ok);
  assert.equal(r.state.players[0].zingVulnerable, false);
  assert.equal(r.state.players[0].zingCalled, true);
});

test('2-player Reverse acts like Skip', () => {
  let g = createGame([
    { id: 'p1', name: 'A', avatar: '😎', isBot: false },
    { id: 'p2', name: 'B', avatar: '🦊', isBot: false },
  ]);
  g.discardPile = [{ uid: 'top', cardId: 94 }]; // green
  g.activeColor = 'green';
  g.players[0].hand = [{ uid: 'a1', cardId: 163 }, { uid: 'a2', cardId: 95 }]; // green reverse
  const r = playCard(g, 'p1', 'a1');
  assert.ok(r.ok);
  assert.equal(r.state.currentPlayerIndex, 0); // p1 goes again
});

test('Draw 1 playable card allows pass or play only that card', () => {
  let g = createGame([
    { id: 'p1', name: 'A', avatar: '😎', isBot: false },
    { id: 'p2', name: 'B', avatar: '🦊', isBot: false },
  ]);
  g.discardPile = [{ uid: 'top', cardId: 1 }]; // orange
  g.activeColor = 'orange';
  g.players[0].hand = [{ uid: 'a1', cardId: 118 }]; // pink
  g.drawPile = [{ uid: 'd1', cardId: 2 }]; // orange card on top of draw pile

  let r = drawAction(g, 'p1');
  assert.ok(r.ok);
  assert.equal(r.state.drawnCardUid, 'd1');
  // Pass keeps card and moves turn
  const rPass = passTurn(r.state, 'p1');
  assert.ok(rPass.ok);
  assert.equal(rPass.state.currentPlayerIndex, 1);
  assert.equal(rPass.state.players[0].hand.length, 2);
});

test('30s turn timeout auto-draws or auto-passes cleanly', () => {
  let g = createGame(
    [
      { id: 'p1', name: 'A', avatar: '😎', isBot: false },
      { id: 'p2', name: 'B', avatar: '🦊', isBot: false },
    ],
    { turnTimerSec: 30 }
  );
  assert.equal(g.options.turnTimerSec, 30);
  g.discardPile = [{ uid: 'top', cardId: 1 }]; // orange
  g.activeColor = 'orange';
  g.players[0].hand = [{ uid: 'a1', cardId: 118 }]; // pink
  g.drawPile = [{ uid: 'd1', cardId: 2 }]; // orange playable card

  const r = handleTurnTimeout(g);
  assert.ok(r.ok);
  assert.equal(r.state.currentPlayerIndex, 1);
  assert.equal(r.state.players[0].hand.length, 2); // auto-drew d1 and passed
  assert.equal(r.state.drawnCardUid, null);
});

test('Play Until Last continues until 2nd-last player empties hand', () => {
  let g = createGame(
    [
      { id: 'p1', name: 'A', avatar: '😎', isBot: false },
      { id: 'p2', name: 'B', avatar: '🦊', isBot: false },
      { id: 'p3', name: 'C', avatar: '🐱', isBot: false },
    ],
    { playUntilLast: true, stacking: false }
  );
  g.discardPile = [{ uid: 'top', cardId: 1 }]; // orange
  g.activeColor = 'orange';
  g.players[0].hand = [{ uid: 'a1', cardId: 2 }]; // orange (will finish #1)
  g.players[1].hand = [{ uid: 'b1', cardId: 3 }]; // orange (will finish #2)
  g.players[2].hand = [{ uid: 'c1', cardId: 4 }, { uid: 'c2', cardId: 5 }]; // left last

  // P1 empties hand -> game continues!
  let r = playCard(g, 'p1', 'a1');
  assert.ok(r.ok);
  assert.equal(r.state.phase, 'playing');
  assert.deepEqual(r.state.finishedOrder, ['p1']);
  assert.equal(r.state.currentPlayerIndex, 1);

  // P2 empties hand -> only P3 left -> game ends!
  r = playCard(r.state, 'p2', 'b1');
  assert.ok(r.ok);
  assert.equal(r.state.phase, 'finished');
  assert.equal(r.state.winnerId, 'p1');
  assert.deepEqual(r.state.finishedOrder, ['p1', 'p2']);
});

test('Active deck excludes temporarily disabled colors (orange & red)', () => {
  const deck = buildFreshDeck();
  assert.equal(deck.length, ACTIVE_CARD_DEFS.length);
  assert.equal(ACTIVE_CARD_DEFS.length, 129);
  for (const inst of deck) {
    const def = getCardDef(inst.cardId);
    assert.ok(
      def.color === 'wild' || !DISABLED_COLORS.includes(def.color),
      `Unexpected disabled-color card #${def.id} (${def.color}) in active deck`
    );
  }
  assert.deepEqual(ALL_COLORS, ['blue', 'yellow', 'green', 'pink']);
});

console.log('All engine tests passed!');
