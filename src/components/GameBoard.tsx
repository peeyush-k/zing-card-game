import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Clock,
  Copy,
  Check,
  RotateCcw,
  RotateCw,
  ScrollText,
  Layers,
  Swords,
  Volume2,
  VolumeX,
  Trophy,
  Zap,
  AlertTriangle,
  ArrowUpDown,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  getCardDef,
  getCardImageUrl,
  getPlayableMap,
  getReasonLabel,
} from '../engine/rules.js';
import { COLOR_META, type CardColor, type ClientGameView, type PlayReason } from '../engine/types.js';
import { CardBack, CardZoom } from './CardZoom.js';
import { ColorPickerModal } from './ColorPickerModal.js';
import { Confetti } from './Confetti.js';
import { sound } from '../utils/sound.js';
import { useIsMobile } from '../utils/useIsMobile.js';
import type { VoiceChatController } from '../utils/useVoiceChat.js';
import { VoiceControls } from './VoiceControls.js';

interface FlyingCardAnim {
  id: number;
  kind: 'play' | 'draw';
  cardId?: number;
  fromX: number;
  fromY: number;
  fromW: number;
  fromH: number;
  fromRot: number;
  toX: number;
  toY: number;
  toW: number;
  toH: number;
  toRot: number;
  delayMs: number;
  durationMs: number;
  active: boolean;
}

function FlyingCard({ anim }: { anim: FlyingCardAnim }) {
  const x = anim.active ? anim.toX : anim.fromX;
  const y = anim.active ? anim.toY : anim.fromY;
  const w = anim.active ? anim.toW : anim.fromW;
  const h = anim.active ? anim.toH : anim.fromH;
  const rot = anim.active ? anim.toRot : anim.fromRot;
  const opacity = anim.active && anim.kind === 'draw' ? 0.18 : 1;

  return (
    <div
      className="fixed top-0 left-0 pointer-events-none z-50 rounded-2xl shadow-[0_22px_50px_rgba(0,0,0,0.65)]"
      style={{
        transform: `translate(${x}px, ${y}px) rotate(${rot}deg)`,
        width: `${w}px`,
        height: `${h}px`,
        opacity,
        transition: `transform ${anim.durationMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${anim.delayMs}ms, width ${anim.durationMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${anim.delayMs}ms, height ${anim.durationMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${anim.delayMs}ms, opacity ${anim.durationMs}ms ease ${anim.delayMs}ms`,
        willChange: 'transform, width, height, opacity',
      }}
    >
      {anim.kind === 'play' && anim.cardId !== undefined ? (
        <img
          src={getCardImageUrl(anim.cardId, 'md')}
          alt=""
          className="w-full h-full object-cover rounded-2xl border-2 border-[#fdf6e7]"
          draggable={false}
        />
      ) : (
        <CardBack className="w-full h-full" />
      )}
    </div>
  );
}

interface CircularLightArrowsProps {
  direction: 1 | -1;
  color: string;
  glow: string;
}

function CircularLightArrows({
  direction,
  color,
  glow,
  sizeClass = 'h-[min(64vh,520px)]',
}: CircularLightArrowsProps & { sizeClass?: string }) {
  // 4 sweeping curved arrow arcs arranged cleanly in a circle around the center card.
  // Each arc spans 62 degrees with a bold glowing chevron arrowhead pointing in the turn direction.
  const radius = 212;
  const cx = 250;
  const cy = 250;
  const polar = (deg: number, r = radius) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const arcStarts = [18, 108, 198, 288];
  const sweep = 56;

  return (
    <svg
      viewBox="0 0 500 500"
      className={`absolute ${sizeClass} aspect-square pointer-events-none select-none z-0 ${
        direction === 1 ? 'animate-spin-cw-slow' : 'animate-spin-ccw-slow'
      }`}
      style={{ filter: `drop-shadow(0 0 12px ${glow})` }}
    >
      {/* Flowing dashed light track */}
      <circle
        cx={cx}
        cy={cy}
        r={radius - 14}
        fill="none"
        stroke={color}
        strokeWidth="3"
        strokeOpacity="0.45"
        strokeDasharray="10 14"
        strokeLinecap="round"
        className={direction === 1 ? 'animate-light-flow' : 'animate-light-flow-rev'}
      />

      {/* 4 bold glowing curved direction arrows */}
      {arcStarts.map((startDeg, idx) => {
        const endDeg = startDeg + sweep;
        const p1 = polar(startDeg);
        const p2 = polar(endDeg);
        // Arrowhead sits at endDeg for clockwise, startDeg for counter-clockwise
        const tipDeg = direction === 1 ? endDeg + 6 : startDeg - 6;
        const baseDeg = direction === 1 ? endDeg - 4 : startDeg + 4;
        const tip = polar(tipDeg, radius);
        const bLeft = polar(baseDeg, radius - 11);
        const bRight = polar(baseDeg, radius + 11);

        return (
          <g key={idx}>
            <path
              d={`M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${radius} ${radius} 0 0 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`}
              fill="none"
              stroke={color}
              strokeWidth="6"
              strokeLinecap="round"
              strokeOpacity="0.82"
            />
            <polygon
              points={`${tip.x.toFixed(1)},${tip.y.toFixed(1)} ${bLeft.x.toFixed(1)},${bLeft.y.toFixed(1)} ${bRight.x.toFixed(1)},${bRight.y.toFixed(1)}`}
              fill="#fdf6e7"
              stroke={color}
              strokeWidth="2"
            />
          </g>
        );
      })}
    </svg>
  );
}

interface GameBoardProps {
  view: ClientGameView;
  mode: 'solo' | 'online';
  roomCode?: string;
  voice?: VoiceChatController;
  isHost: boolean;
  onPlayCard: (cardUid: string, chosenColor?: CardColor) => void;
  onDrawCard: () => void;
  onPassTurn: () => void;
  onCallZing: () => void;
  onCatchZing: (targetPlayerId: string) => void;
  onRematch: () => void;
  onLeave: () => void;
  onOpenRules: () => void;
}

const REASON_BADGE: Record<PlayReason, { bg: string; text: string }> = {
  counter: { bg: '#22c55e', text: '#052e16' },
  same_name: { bg: '#f9c846', text: '#1b0822' },
  stack: { bg: '#ef4444', text: '#ffffff' },
  wild: { bg: '#a855f7', text: '#ffffff' },
  action: { bg: '#38bdf8', text: '#082f49' },
  color: { bg: '#fdf6e7', text: '#1b0822' },
};

const COLOR_ORDER: Record<string, number> = {
  orange: 0,
  blue: 1,
  yellow: 2,
  red: 3,
  green: 4,
  pink: 5,
  wild: 6,
};

export function GameBoard({
  view,
  mode,
  roomCode,
  voice,
  isHost,
  onPlayCard,
  onDrawCard,
  onPassTurn,
  onCallZing,
  onCatchZing,
  onRematch,
  onLeave,
  onOpenRules,
}: GameBoardProps) {
  const isMobile = useIsMobile(767);
  const [hoveredCardId, setHoveredCardId] = useState<number | null>(null);
  const [zoomCardId, setZoomCardId] = useState<number | null>(null);
  const [pendingWildUid, setPendingWildUid] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [sortMode, setSortMode] = useState<'none' | 'color' | 'playable'>('color');
  const [muted, setMuted] = useState(sound.muted);
  const [copied, setCopied] = useState(false);
  const [callout, setCallout] = useState<{ key: number; text: string; color: string } | null>(null);
  const [counterClash, setCounterClash] = useState<{
    key: number;
    attacker: string;
    defender: string;
    kind: 'counter' | 'same_name';
  } | null>(null);
  const [yourTurnFlash, setYourTurnFlash] = useState<number>(0);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [flyingCards, setFlyingCards] = useState<FlyingCardAnim[]>([]);
  const [slamKey, setSlamKey] = useState(0);

  const lastLogIdRef = useRef<number>(0);
  const prevIsMyTurnRef = useRef<boolean>(false);
  const lastBeepSecRef = useRef<number>(-1);
  const clockOffsetRef = useRef<number>(0);
  const prevTopUidRef = useRef<string>(view.topCard.uid);
  const prevCountsRef = useRef<Map<string, number>>(
    new Map(view.players.map((p) => [p.id, p.cardCount]))
  );
  const animIdRef = useRef<number>(1);
  const animTimersRef = useRef<Set<number>>(new Set());
  const discardRef = useRef<HTMLDivElement | null>(null);
  const drawPileRef = useRef<HTMLButtonElement | null>(null);
  const playerRefs = useRef<Record<string, HTMLElement | null>>({});
  const lastClickedCardRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);

  const meIndex = view.players.findIndex((p) => p.id === view.myId);
  const me = view.players[meIndex] ?? view.players[0];
  const isMyTurn = view.phase === 'playing' && view.players[view.currentPlayerIndex]?.id === view.myId;
  const finishedOrder = view.finishedOrder ?? [];
  const nextTurnPlayerId = useMemo(() => {
    if (view.phase !== 'playing') return null;
    const n = view.players.length;
    let idx = view.currentPlayerIndex;
    for (let i = 0; i < n; i++) {
      idx = (((idx + view.direction) % n) + n) % n;
      if (view.players[idx].cardCount > 0) return view.players[idx].id;
    }
    return null;
  }, [view.phase, view.players, view.currentPlayerIndex, view.direction]);
  const myRank = finishedOrder.indexOf(view.myId) + 1;
  const activeColorMeta = COLOR_META[view.activeColor];
  const topDef = getCardDef(view.topCard.cardId);

  const playableMap = useMemo(() => {
    if (!isMyTurn) return new Map<string, PlayReason>();
    return getPlayableMap(
      view.myHand,
      topDef,
      view.activeColor,
      view.pendingDraw,
      view.pendingDrawType,
      view.options.stacking,
      view.drawnCardUid
    );
  }, [
    isMyTurn,
    view.myHand,
    topDef,
    view.activeColor,
    view.pendingDraw,
    view.pendingDrawType,
    view.options.stacking,
    view.drawnCardUid,
  ]);

  const myHandNames = useMemo(() => {
    const s = new Set<string>();
    for (const c of view.myHand) {
      const d = getCardDef(c.cardId);
      if (d.type === 'character') s.add(d.name);
    }
    return s;
  }, [view.myHand]);

  const sortedHand = useMemo(() => {
    const list = [...view.myHand];
    if (sortMode === 'color') {
      list.sort((a, b) => {
        const da = getCardDef(a.cardId);
        const db = getCardDef(b.cardId);
        const ca = COLOR_ORDER[da.color] ?? 9;
        const cb = COLOR_ORDER[db.color] ?? 9;
        if (ca !== cb) return ca - cb;
        return da.name.localeCompare(db.name);
      });
    } else if (sortMode === 'playable') {
      list.sort((a, b) => {
        const pa = playableMap.has(a.uid) ? 0 : 1;
        const pb = playableMap.has(b.uid) ? 0 : 1;
        if (pa !== pb) return pa - pb;
        const da = getCardDef(a.cardId);
        const db = getCardDef(b.cardId);
        return (COLOR_ORDER[da.color] ?? 9) - (COLOR_ORDER[db.color] ?? 9);
      });
    }
    return list;
  }, [view.myHand, sortMode, playableMap]);

  // Arrange opponents clockwise starting after me
  const opponents = useMemo(() => {
    const ordered = [];
    const n = view.players.length;
    for (let i = 1; i < n; i++) {
      ordered.push(view.players[(meIndex + i) % n]);
    }
    return ordered;
  }, [view.players, meIndex]);

  // Sync client clock offset to serverNow whenever a fresh snapshot arrives
  useEffect(() => {
    if (typeof view.serverNow === 'number') {
      clockOffsetRef.current = view.serverNow - Date.now();
    }
  }, [view.serverNow, view.turnNumber]);

  // Live 30s countdown ticker
  useEffect(() => {
    if (view.phase !== 'playing' || !view.turnEndsAt) {
      setRemainingMs(null);
      return;
    }
    const update = () => {
      const serverNowEst = Date.now() + clockOffsetRef.current;
      const rem = Math.max(0, view.turnEndsAt! - serverNowEst);
      setRemainingMs(rem);
      // Gentle warning tick during the final 5 seconds of YOUR turn
      const sec = Math.ceil(rem / 1000);
      if (isMyTurn && sec <= 5 && sec >= 1 && sec !== lastBeepSecRef.current) {
        lastBeepSecRef.current = sec;
        sound.tick();
      }
    };
    lastBeepSecRef.current = -1;
    update();
    const id = window.setInterval(update, 150);
    return () => window.clearInterval(id);
  }, [view.phase, view.turnEndsAt, view.turnNumber, isMyTurn]);

  const timerTotalMs = Math.max(1000, (view.options.turnTimerSec ?? 0) * 1000);
  const remainingSec = remainingMs !== null ? Math.ceil(remainingMs / 1000) : null;
  const timerPct =
    remainingMs !== null ? Math.max(0, Math.min(100, (remainingMs / timerTotalMs) * 100)) : 0;
  const timerUrgent = remainingSec !== null && remainingSec <= 5;
  const timerWarn = remainingSec !== null && remainingSec <= 10 && !timerUrgent;
  const timerBarColor = timerUrgent ? '#ef4444' : timerWarn ? '#f59e0b' : '#f9c846';

  // Trigger unmistakable "YOUR TURN!" flash + chime when turn transitions to you
  useEffect(() => {
    if (isMyTurn && !prevIsMyTurnRef.current && view.phase === 'playing') {
      sound.yourTurn();
      setYourTurnFlash((k) => k + 1);
      const t = window.setTimeout(() => setYourTurnFlash(0), 1300);
      prevIsMyTurnRef.current = isMyTurn;
      return () => window.clearTimeout(t);
    }
    prevIsMyTurnRef.current = isMyTurn;
  }, [isMyTurn, view.phase]);

  // Trigger sound effects & callout banner on new events
  useEffect(() => {
    if (view.log.length === 0) return;
    const latest = view.log[view.log.length - 1];
    if (latest.id === lastLogIdRef.current) return;
    lastLogIdRef.current = latest.id;

    if (latest.kind === 'counter') {
      sound.counter();
      if (view.lastPlay?.playedName && view.lastPlay?.targetName) {
        setCounterClash({
          key: latest.id,
          attacker: view.lastPlay.playedName,
          defender: view.lastPlay.targetName,
          kind: 'counter',
        });
      } else {
        setCallout({ key: latest.id, text: 'COUNTERED!', color: '#22c55e' });
      }
    } else if (latest.kind === 'play' && view.lastPlay?.reason === 'same_name' && view.lastPlay.playedName) {
      sound.counter();
      setCounterClash({
        key: latest.id,
        attacker: view.lastPlay.playedName,
        defender: view.lastPlay.targetName || view.lastPlay.playedName,
        kind: 'same_name',
      });
    } else if (latest.kind === 'zing') {
      sound.zing();
      setCallout({ key: latest.id, text: 'ZING!', color: '#f9c846' });
    } else if (latest.kind === 'catch') {
      sound.caught();
      setCallout({ key: latest.id, text: 'CAUGHT! +2', color: '#ef4444' });
    } else if (latest.kind === 'skip') {
      sound.skip();
      setCallout({ key: latest.id, text: 'SKIPPED!', color: '#38bdf8' });
    } else if (latest.kind === 'reverse') {
      sound.reverse();
      setCallout({ key: latest.id, text: 'REVERSED!', color: '#f9c846' });
    } else if (latest.kind === 'wild') {
      sound.playCard();
      setCallout({
        key: latest.id,
        text: `COLOR → ${view.activeColor.toUpperCase()}`,
        color: COLOR_META[view.activeColor].hex,
      });
    } else if (latest.kind === 'draw') {
      if (view.pendingDraw > 0) {
        sound.penalty();
        setCallout({ key: latest.id, text: `STACK +${view.pendingDraw}!`, color: '#ef4444' });
      } else {
        sound.draw();
      }
    } else if (latest.kind === 'win') {
      sound.win();
      if (view.phase === 'playing') {
        const place = finishedOrder.length;
        setCallout({
          key: latest.id,
          text: `${place === 1 ? '🥇' : place === 2 ? '🥈' : place === 3 ? '🥉' : '🏁'} #${place} ${latest.actorName.toUpperCase()}!`,
          color: '#f9c846',
        });
      }
    } else if (latest.kind === 'play') {
      sound.playCard();
    }
  }, [view.log, view.activeColor, view.pendingDraw, view.lastPlay]);

  // Clear callout & counter clash after animation
  useEffect(() => {
    if (!callout) return;
    const t = setTimeout(() => setCallout(null), 1700);
    return () => clearTimeout(t);
  }, [callout]);

  useEffect(() => {
    if (!counterClash) return;
    const t = setTimeout(() => setCounterClash(null), 1950);
    return () => clearTimeout(t);
  }, [counterClash]);

  // Clean up any pending flying-card timers only when unmounting the board
  useEffect(() => {
    const timers = animTimersRef.current;
    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
      }
      timers.clear();
    };
  }, []);

  // Spawn flying card animations when someone plays a card or draws from the deck
  useEffect(() => {
    const newAnims: FlyingCardAnim[] = [];
    const discardRect = discardRef.current?.getBoundingClientRect();
    const drawRect = drawPileRef.current?.getBoundingClientRect();

    // 1. Played card flying from actor seat (or clicked hand card) -> center discard card
    if (view.topCard.uid !== prevTopUidRef.current) {
      prevTopUidRef.current = view.topCard.uid;
      if (discardRect && view.lastPlay) {
        const actorId = view.lastPlay.playerId;
        let fromRect: { x: number; y: number; w: number; h: number } | null = null;
        if (actorId === view.myId && lastClickedCardRef.current) {
          fromRect = lastClickedCardRef.current;
          lastClickedCardRef.current = null;
        } else {
          const el = playerRefs.current[actorId];
          if (el) {
            const r = el.getBoundingClientRect();
            fromRect = {
              x: r.left + r.width / 2 - 54,
              y: r.top + r.height / 2 - 74,
              w: 108,
              h: 147,
            };
          }
        }
        if (fromRect) {
          const fromRot = actorId === view.myId ? -8 : fromRect.x < discardRect.left ? -18 : 18;
          newAnims.push({
            id: animIdRef.current++,
            kind: 'play',
            cardId: view.topCard.cardId,
            fromX: fromRect.x,
            fromY: fromRect.y,
            fromW: fromRect.w,
            fromH: fromRect.h,
            fromRot,
            toX: discardRect.left,
            toY: discardRect.top,
            toW: discardRect.width,
            toH: discardRect.height,
            toRot: 0,
            delayMs: 0,
            durationMs: 460,
            active: false,
          });
          setSlamKey((k) => k + 1);
        }
      }
    }

    // 2. Drawn card(s) flying from top-left draw pile -> player seat
    if (drawRect) {
      for (const p of view.players) {
        const prevCount = prevCountsRef.current.get(p.id) ?? p.cardCount;
        const delta = p.cardCount - prevCount;
        if (delta > 0) {
          const el = playerRefs.current[p.id];
          if (el) {
            const r = el.getBoundingClientRect();
            const burst = Math.min(delta, 4);
            for (let i = 0; i < burst; i++) {
              newAnims.push({
                id: animIdRef.current++,
                kind: 'draw',
                fromX: drawRect.left,
                fromY: drawRect.top,
                fromW: drawRect.width,
                fromH: drawRect.height,
                fromRot: -6 + i * 3,
                toX: r.left + r.width / 2 - 42 + (i - 1) * 14,
                toY: r.top + r.height / 2 - 58,
                toW: 84,
                toH: 114,
                toRot: -12 + i * 8,
                delayMs: i * 95,
                durationMs: 440,
                active: false,
              });
            }
          }
        }
      }
    }

    prevCountsRef.current = new Map(view.players.map((p) => [p.id, p.cardCount]));

    if (newAnims.length > 0) {
      const ids = new Set(newAnims.map((a) => a.id));
      const hasNewPlay = newAnims.some((a) => a.kind === 'play');
      setFlyingCards((prev) => {
        // Evict any prior 'play' flying card immediately so cards can never stack stuck on top
        const kept = hasNewPlay ? prev.filter((a) => a.kind !== 'play') : prev;
        return [...kept, ...newAnims];
      });
      // Trigger CSS transition on next frame
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setFlyingCards((prev) =>
            prev.map((a) => (ids.has(a.id) ? { ...a, active: true } : a))
          );
        });
      });
      // Track timer in ref (NOT cancelled on unrelated state updates!) so flights ALWAYS clear
      const maxEnd = Math.max(...newAnims.map((a) => a.delayMs + a.durationMs)) + 60;
      const cleanup = window.setTimeout(() => {
        animTimersRef.current.delete(cleanup);
        setFlyingCards((prev) => prev.filter((a) => !ids.has(a.id)));
      }, maxEnd);
      animTimersRef.current.add(cleanup);
    }
  }, [view.topCard.uid, view.topCard.cardId, view.players, view.lastPlay, view.myId]);

  // Clear hover preview if the hovered card is played/removed, hand is empty, or game finishes
  useEffect(() => {
    if (hoveredCardId === null) return;
    if (
      view.phase === 'finished' ||
      myRank > 0 ||
      !view.myHand.some((c) => c.cardId === hoveredCardId)
    ) {
      setHoveredCardId(null);
    }
  }, [hoveredCardId, view.phase, myRank, view.myHand]);

  const handleCardClick = (uid: string, cardId: number, el?: HTMLElement | null) => {
    if (!isMyTurn) return;
    if (!playableMap.has(uid)) return;
    // Played card unmounts immediately so onMouseLeave never fires — clear hover preview now
    setHoveredCardId(null);
    if (el) {
      const r = el.getBoundingClientRect();
      lastClickedCardRef.current = { x: r.left, y: r.top, w: r.width, h: r.height };
    }
    const def = getCardDef(cardId);
    if (def.type === 'wild' || def.type === 'wild_draw4') {
      setPendingWildUid(uid);
      return;
    }
    onPlayCard(uid);
  };

  const pendingWildCard = pendingWildUid
    ? view.myHand.find((c) => c.uid === pendingWildUid)
    : null;

  const canCallZing =
    view.phase === 'playing' &&
    (view.myHand.length === 2 || view.myHand.length === 1) &&
    !(me.zingCalled && !me.zingVulnerable);

  const zingUrgent =
    view.phase === 'playing' &&
    (me.zingVulnerable || (isMyTurn && view.myHand.length === 2 && !me.zingCalled));

  const mustDrawPenalty = isMyTurn && view.pendingDraw > 0 && playableMap.size === 0;
  const mustDrawNormal = isMyTurn && view.pendingDraw === 0 && !view.drawnCardUid && playableMap.size === 0;
  const canPass = isMyTurn && Boolean(view.drawnCardUid);

  const handleToggleMute = () => {
    sound.muted = !sound.muted;
    setMuted(sound.muted);
  };

  const copyRoom = () => {
    if (!roomCode) return;
    navigator.clipboard?.writeText(roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  // True clockwise circle around the screen starting from YOU (bottom):
  //   You (bottom) -> Left side (bottom to top) -> Right side (top to bottom) -> Back to You!
  // So when direction === 1 (clockwise), play visibly flows around the table in a circle.
  const { leftOpponents, rightOpponents } = useMemo(() => {
    const n = opponents.length;
    if (n === 1) return { leftOpponents: [], rightOpponents: [opponents[0]] };
    const leftCount = Math.floor(n / 2);
    // First half goes UP the left rail (reverse order so seat #2 sits closest to bottom-left)
    const left = opponents.slice(0, leftCount).reverse();
    // Second half goes DOWN the right rail back to you
    const right = opponents.slice(leftCount);
    return { leftOpponents: left, rightOpponents: right };
  }, [opponents]);

  const renderOpponentCard = (opp: (typeof opponents)[number]) => {
    const seatIdx = view.players.findIndex((p) => p.id === opp.id);
    const finishRank = finishedOrder.indexOf(opp.id) + 1;
    const isFinished = finishRank > 0;
    const isOppTurn = view.phase === 'playing' && seatIdx === view.currentPlayerIndex && !isFinished;
    const isNext = view.phase === 'playing' && opp.id === nextTurnPlayerId && !isOppTurn && !isFinished;
    return (
      <div
        key={opp.id}
        ref={(el) => {
          playerRefs.current[opp.id] = el;
        }}
        className={`relative flex flex-col items-center rounded-2xl px-3 py-2.5 border transition-all duration-300 w-full ${
          isFinished
            ? 'bg-[#1f0a26]/70 border-[#f9c846]/50 opacity-85'
            : isOppTurn
            ? 'bg-[#3d1249]/95 border-[#f9c846] shadow-[0_0_26px_rgba(249,200,70,0.45)] scale-[1.04]'
            : isNext
              ? 'bg-[#2a0e36]/85 border-[#6BB8E4]/55'
              : 'bg-[#250b2e]/80 border-white/12'
        }`}
      >
        {/* Seat number badge */}
        <span
          className={`absolute -top-2 -left-2 w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center border border-[#1b0822] shadow ${
            isOppTurn
              ? 'bg-[#f9c846] text-[#1b0822]'
              : 'bg-[#3c0739] text-[#fdf6e7]/85 border-white/25'
          }`}
          title={`Seat #${seatIdx + 1}`}
        >
          {seatIdx + 1}
        </span>

        {isFinished && (
          <span className="absolute -top-2 right-2 px-1.5 py-0.5 rounded-full bg-[#f9c846] text-[#1b0822] text-[8px] font-extrabold tracking-wider uppercase shadow">
            #{finishRank}
          </span>
        )}
        {isNext && (
          <span className="absolute -top-2 right-2 px-1.5 py-0.5 rounded-full bg-[#3682AD] text-white text-[8px] font-extrabold tracking-wider uppercase shadow">
            Next
          </span>
        )}
        {isOppTurn && (
          <span className="absolute -top-2 right-2 px-1.5 py-0.5 rounded-full bg-[#f9c846] text-[#1b0822] text-[8px] font-extrabold tracking-wider uppercase shadow animate-pulse flex items-center gap-1">
            Turn
            {remainingSec !== null && <span>{remainingSec}s</span>}
          </span>
        )}

        {/* Active opponent shrinking timer bar */}
        {isOppTurn && remainingMs !== null && (
          <div className="absolute inset-x-2 top-0 h-[3px] rounded-b-full bg-white/10 overflow-hidden">
            <div
              className="h-full transition-[width] duration-150 ease-linear"
              style={{ width: `${timerPct}%`, backgroundColor: timerBarColor }}
            />
          </div>
        )}

        <div className="flex items-center gap-2 w-full mt-0.5">
          <span
            className={`text-2xl leading-none shrink-0 rounded-full transition ${
              voice?.speakingIds.has(opp.id)
                ? 'ring-[3px] ring-[#4ade80] shadow-[0_0_16px_rgba(74,222,128,0.85)]'
                : ''
            }`}
          >
            {opp.avatar}
          </span>
          <div className="leading-tight min-w-0">
            <div className="font-bold text-xs flex items-center gap-1">
              <span className="truncate">{opp.name}</span>
              {!opp.connected && !opp.isBot && (
                <span className="text-[8px] px-1 py-0.5 rounded bg-red-500/30 text-red-200 shrink-0">
                  OFF
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#fdf6e7]/65 font-semibold">
              {isFinished
                ? `${finishRank === 1 ? '🥇' : finishRank === 2 ? '🥈' : finishRank === 3 ? '🥉' : '🏁'} #${finishRank} Done!`
                : `${opp.cardCount} ${opp.cardCount === 1 ? 'card' : 'cards'}`}
            </div>
          </div>
        </div>

        {/* Mini card fan visual */}
        <div className="flex items-center justify-center mt-2 h-7">
          {Array.from({ length: Math.min(opp.cardCount, 8) }).map((_, i, arr) => {
            const mid = (arr.length - 1) / 2;
            const rot = (i - mid) * 7;
            return (
              <div
                key={i}
                className="w-4 h-6 rounded-sm border border-[#fdf6e7]/90 bg-[#3c0739] shadow -ml-1.5 first:ml-0"
                style={{ transform: `rotate(${rot}deg)` }}
              >
                <div className="w-full h-full flex items-center justify-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#f9c846]/70" />
                </div>
              </div>
            );
          })}
          {opp.cardCount > 8 && (
            <span className="ml-1.5 text-[10px] font-bold text-[#f9c846]">
              +{opp.cardCount - 8}
            </span>
          )}
        </div>

        {/* ZING status badges */}
        {opp.zingCalled && opp.cardCount === 1 && (
          <span className="absolute -bottom-2 -right-1.5 px-2 py-0.5 rounded-full bg-[#f9c846] text-[#1b0822] text-[9px] font-extrabold shadow border border-[#1b0822]">
            ZING!
          </span>
        )}
        {opp.zingVulnerable && (
          <button
            onClick={() => onCatchZing(opp.id)}
            className="mt-1.5 w-full py-1 px-2 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] text-white text-[11px] font-extrabold flex items-center justify-center gap-1 shadow-lg animate-pulse cursor-pointer"
          >
            <AlertTriangle className="w-3 h-3" />
            CATCH! +2
          </button>
        )}
      </div>
    );
  };
  const handCount = sortedHand.length;
  const overlapClass =
    handCount > 13
      ? '-ml-14'
      : handCount > 10
        ? '-ml-11'
        : handCount > 7
          ? '-ml-8'
          : '-ml-3';

  const winner = view.winnerId ? view.players.find((p) => p.id === view.winnerId) : null;
  const currentTurnPlayer = view.players[view.currentPlayerIndex];

  return (
    <div
      className={`zing-table-bg h-[100dvh] w-screen overflow-hidden flex flex-col select-none relative transition-shadow duration-300 ${
        isMyTurn ? 'ring-inset ring-[3px] ring-[#f9c846]/70 shadow-[inset_0_0_55px_rgba(249,200,70,0.22)]' : ''
      }`}
    >
      {/* Voice error toast */}
      {voice?.error && (
        <div
          onClick={voice.clearError}
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#ef4444]/95 border border-[#fecaca] text-white text-xs font-bold shadow-xl cursor-pointer"
        >
          {voice.error} (tap to dismiss)
        </div>
      )}

      {/* Win Confetti Burst */}
      <Confetti active={view.phase === 'finished'} />

      {/* Big "YOUR TURN!" flash banner */}
      {yourTurnFlash > 0 && (
        <div
          key={`yt_${yourTurnFlash}`}
          className="animate-your-turn-flash fixed top-[26%] left-1/2 z-50 pointer-events-none px-7 py-2.5 rounded-2xl bg-gradient-to-r from-[#f9c846] to-[#f2631f] border-2 border-[#fdf6e7] text-[#1b0822] font-display font-bold text-2xl sm:text-3xl tracking-wider shadow-[0_14px_45px_rgba(249,200,70,0.65)] whitespace-nowrap"
        >
          ⚡ YOUR TURN!
        </div>
      )}

      {/* Big Counter / Twin Clash VFX Overlay */}
      {counterClash && (
        <>
          <div
            key={`sw_${counterClash.key}`}
            className="animate-shockwave fixed top-[44%] left-1/2 w-[260px] h-[260px] rounded-full pointer-events-none z-40"
            style={{
              borderStyle: 'solid',
              borderColor: counterClash.kind === 'counter' ? '#4ade80' : '#f9c846',
              boxShadow:
                counterClash.kind === 'counter'
                  ? '0 0 60px rgba(74,222,128,0.85)'
                  : '0 0 60px rgba(249,200,70,0.85)',
            }}
          />
          <div
            key={`cl_${counterClash.key}`}
            className="animate-clash-pop fixed top-[44%] left-1/2 z-50 pointer-events-none flex flex-col items-center px-6 py-3 rounded-3xl border-2 border-[#fdf6e7] shadow-[0_20px_60px_rgba(0,0,0,0.75)] max-w-[92vw]"
            style={{
              background:
                counterClash.kind === 'counter'
                  ? 'linear-gradient(135deg, #16a34a 0%, #065f46 100%)'
                  : 'linear-gradient(135deg, #f59e0b 0%, #b45309 100%)',
            }}
          >
            <div className="flex items-center gap-2 font-display font-bold text-2xl sm:text-3xl tracking-wider text-[#fdf6e7]">
              <Swords className="w-6 h-6 sm:w-7 sm:h-7 text-[#fef08a]" />
              {counterClash.kind === 'counter' ? 'COUNTERED!' : 'TWIN MATCH!'}
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#fef9c3] tracking-wide whitespace-nowrap">
              <span className="bg-black/30 px-2 py-0.5 rounded-lg">{counterClash.attacker}</span>
              <span className="text-[#fdf6e7]">{counterClash.kind === 'counter' ? 'beats' : '×'}</span>
              <span className="bg-black/30 px-2 py-0.5 rounded-lg">{counterClash.defender}</span>
            </div>
          </div>
        </>
      )}

      {/* Top HUD Bar */}
      <header className="h-12 md:h-14 shrink-0 px-2.5 md:px-4 flex items-center justify-between gap-2 border-b border-white/10 bg-[#17051e]/75 backdrop-blur-md z-30">
        <div className="flex items-center gap-1.5 md:gap-3 min-w-0">
          <button
            onClick={onLeave}
            className="flex items-center gap-1 px-2.5 md:px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold transition cursor-pointer shrink-0"
            title="Exit game"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exit</span>
          </button>
          <span className="font-display font-bold text-lg md:text-xl tracking-wide text-[#f9c846] shrink-0">
            ZING!
          </span>
          {mode === 'online' && roomCode && (
            <button
              onClick={copyRoom}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#f9c846]/15 border border-[#f9c846]/35 text-[11px] md:text-xs font-mono font-bold text-[#f9c846] hover:bg-[#f9c846]/25 transition cursor-pointer shrink-0"
              title="Copy room code"
            >
              {copied ? <Check className="w-3 h-3 md:w-3.5 md:h-3.5" /> : <Copy className="w-3 h-3 md:w-3.5 md:h-3.5" />}
              {roomCode}
            </button>
          )}
          <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/8 text-[11px] font-semibold text-[#fdf6e7]/80">
            <Layers className="w-3.5 h-3.5 text-[#f9c846]" />
            Stacking: {view.options.stacking ? 'ON' : 'OFF'}
          </span>
          <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/8 text-[11px] font-semibold text-[#fdf6e7]/80">
            {view.direction === 1 ? (
              <RotateCw className="w-3.5 h-3.5 text-[#6EC299]" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5 text-[#FFA4B3]" />
            )}
            {view.direction === 1 ? 'CW' : 'CCW'}
          </span>
        </div>

        {/* Clear Turn Order Strip in Top Center (wide desktop) */}
        <div className="hidden xl:flex items-center gap-1 px-3 py-1 rounded-full bg-white/6 border border-white/10 max-w-[42%]">
          {view.players.map((p, idx) => {
            const isCur = idx === view.currentPlayerIndex;
            const label = p.id === view.myId ? 'You' : p.name.split(' ')[0];
            return (
              <div key={p.id} className="flex items-center gap-1">
                <span
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition ${
                    isCur
                      ? 'bg-[#f9c846] text-[#1b0822] shadow'
                      : 'text-[#fdf6e7]/70'
                  }`}
                >
                  <span className="opacity-65 text-[9px]">{idx + 1}</span>
                  <span className="truncate max-w-[68px]">{label}</span>
                </span>
                {idx < view.players.length - 1 &&
                  (view.direction === 1 ? (
                    <ArrowRight className="w-3 h-3 text-[#6EC299]/80 shrink-0" />
                  ) : (
                    <ArrowLeft className="w-3 h-3 text-[#FFA4B3]/80 shrink-0" />
                  ))}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
          <div
            className="flex items-center gap-1.5 px-2.5 md:px-3 py-1 rounded-full border text-[11px] md:text-xs font-bold"
            style={{
              backgroundColor: `${activeColorMeta.hex}2b`,
              borderColor: activeColorMeta.hex,
            }}
          >
            <span
              className="w-2.5 h-2.5 md:w-3 md:h-3 rounded-full border border-white/80 shrink-0"
              style={{ backgroundColor: activeColorMeta.hex }}
            />
            {isMyTurn ? (
              <span className="text-[#f9c846]">YOUR TURN</span>
            ) : (
              <span className="truncate max-w-[78px] md:max-w-none">
                {isMobile ? currentTurnPlayer?.name.split(' ')[0] : `${currentTurnPlayer?.name}'s turn`}
              </span>
            )}
          </div>
          <button
            onClick={onOpenRules}
            className="flex items-center gap-1.5 p-2 md:px-3 md:py-1.5 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold transition cursor-pointer"
            title="Rules & Deck"
          >
            <BookOpen className="w-4 h-4 md:w-3.5 md:h-3.5" />
            <span className="hidden md:inline">Rules</span>
          </button>
          {mode === 'online' && voice && <VoiceControls voice={voice} compact />}
          <button
            onClick={handleToggleMute}
            className="p-2 rounded-xl bg-white/8 hover:bg-white/15 transition cursor-pointer"
            title={muted ? 'Unmute sounds' : 'Mute sounds'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-white/50" /> : <Volume2 className="w-4 h-4 text-[#f9c846]" />}
          </button>
          <button
            onClick={() => setShowLog((v) => !v)}
            className={`p-2 rounded-xl transition cursor-pointer ${
              showLog ? 'bg-[#f9c846]/20 text-[#f9c846]' : 'bg-white/8 hover:bg-white/15'
            }`}
            title="Toggle Activity Log"
          >
            <ScrollText className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 flex relative">
        {isMobile ? (
          /* ================= DEDICATED MOBILE TABLETOP ================= */
          <div className="flex-1 min-w-0 min-h-0 flex flex-col justify-between px-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] relative zing-felt-ring">
            {/* Compact Opponents Strip */}
            <div className="shrink-0 flex items-stretch gap-2 overflow-x-auto pb-1 no-scrollbar">
              {opponents.map((opp) => {
                const seatIdx = view.players.findIndex((p) => p.id === opp.id);
                const finishRank = finishedOrder.indexOf(opp.id) + 1;
                const isFinished = finishRank > 0;
                const isOppTurn = view.phase === 'playing' && seatIdx === view.currentPlayerIndex && !isFinished;
                const isNext = view.phase === 'playing' && opp.id === nextTurnPlayerId && !isOppTurn && !isFinished;
                return (
                  <div
                    key={opp.id}
                    ref={(el) => {
                      playerRefs.current[opp.id] = el;
                    }}
                    className={`relative shrink-0 flex flex-col justify-between rounded-2xl px-2.5 py-1.5 border min-w-[104px] transition-all ${
                      isFinished
                        ? 'bg-[#1f0a26]/70 border-[#f9c846]/50 opacity-85'
                        : isOppTurn
                        ? 'bg-[#3d1249]/95 border-[#f9c846] shadow-[0_0_18px_rgba(249,200,70,0.45)]'
                        : isNext
                          ? 'bg-[#2a0e36]/85 border-[#6BB8E4]/55'
                          : 'bg-[#250b2e]/80 border-white/12'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-lg leading-none rounded-full transition ${
                          voice?.speakingIds.has(opp.id)
                            ? 'ring-2 ring-[#4ade80] shadow-[0_0_12px_rgba(74,222,128,0.85)]'
                            : ''
                        }`}
                      >
                        {opp.avatar}
                      </span>
                      <div className="leading-tight min-w-0">
                        <div className="text-[11px] font-bold truncate max-w-[66px] flex items-center gap-1">
                          <span className="opacity-55 text-[9px]">#{seatIdx + 1}</span>
                          <span className="truncate">{opp.name.split(' ')[0]}</span>
                        </div>
                        <div className="text-[10px] text-[#fdf6e7]/70 font-semibold">
                          {isFinished
                            ? `${finishRank === 1 ? '🥇' : finishRank === 2 ? '🥈' : finishRank === 3 ? '🥉' : '🏁'} #${finishRank} Done!`
                            : `${opp.cardCount} ${opp.cardCount === 1 ? 'card' : 'cards'}`}
                        </div>
                      </div>
                    </div>
                    {isFinished && (
                      <span className="absolute -top-1.5 right-1.5 px-1.5 py-0.2 rounded-full bg-[#f9c846] text-[#1b0822] text-[8px] font-extrabold">
                        #{finishRank}
                      </span>
                    )}
                    {opp.zingCalled && opp.cardCount === 1 && (
                      <span className="mt-1 inline-block text-center px-1.5 py-0.5 rounded-full bg-[#f9c846] text-[#1b0822] text-[9px] font-extrabold">
                        ZING!
                      </span>
                    )}
                    {isOppTurn && !opp.zingVulnerable && (
                      <span className="absolute -top-1.5 right-1.5 px-1.5 py-0.2 rounded-full bg-[#f9c846] text-[#1b0822] text-[8px] font-extrabold uppercase animate-pulse">
                        {remainingSec !== null ? `${remainingSec}s` : 'Turn'}
                      </span>
                    )}
                    {isOppTurn && remainingMs !== null && (
                      <div className="absolute inset-x-2 top-0 h-[2.5px] rounded-b-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full transition-[width] duration-150 ease-linear"
                          style={{ width: `${timerPct}%`, backgroundColor: timerBarColor }}
                        />
                      </div>
                    )}
                    {isNext && !opp.zingVulnerable && (
                      <span className="absolute -top-1.5 right-1.5 px-1.5 py-0.2 rounded-full bg-[#3682AD] text-white text-[8px] font-extrabold uppercase">
                        Next
                      </span>
                    )}
                    {opp.zingVulnerable && (
                      <button
                        onClick={() => onCatchZing(opp.id)}
                        className="mt-1 w-full py-0.5 px-1.5 rounded-lg bg-[#ef4444] text-white text-[10px] font-extrabold flex items-center justify-center gap-0.5 animate-pulse cursor-pointer"
                      >
                        <AlertTriangle className="w-2.5 h-2.5" />
                        CATCH +2
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Mobile Center Arena: Top-Left Corner Deck + Giant Center Card + Circular Arrows */}
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center relative my-1">
              {/* Top-left compact Draw Pile inside center arena */}
              <div className="absolute top-0 left-0 z-20 flex flex-col items-center gap-1">
                <button
                  ref={drawPileRef}
                  onClick={onDrawCard}
                  disabled={!isMyTurn || (Boolean(view.drawnCardUid) && view.pendingDraw === 0)}
                  className={`relative transition-transform active:scale-95 ${
                    isMyTurn && (!view.drawnCardUid || view.pendingDraw > 0)
                      ? 'cursor-pointer'
                      : 'opacity-80 cursor-default'
                  }`}
                >
                  <div className="absolute inset-0 translate-x-1 translate-y-1 rounded-xl bg-[#200523] border border-[#fdf6e7]/35" />
                  <CardBack
                    count={view.drawPileCount}
                    className={`w-[64px] h-[88px] ${
                      mustDrawPenalty || mustDrawNormal
                        ? 'ring-3 ring-[#f9c846] shadow-[0_0_20px_rgba(249,200,70,0.75)]'
                        : ''
                    }`}
                  />
                  {mustDrawPenalty && (
                    <div className="absolute inset-x-0.5 bottom-1 rounded bg-[#ef4444] text-white text-[8px] font-extrabold py-0.5 text-center animate-pulse">
                      +{view.pendingDraw}
                    </div>
                  )}
                  {mustDrawNormal && (
                    <div className="absolute inset-x-0.5 bottom-1 rounded bg-[#f9c846] text-[#1b0822] text-[8px] font-extrabold py-0.5 text-center animate-bounce">
                      DRAW
                    </div>
                  )}
                </button>
                <span className="text-[9px] font-bold uppercase tracking-wider text-[#fdf6e7]/60">
                  {view.pendingDraw > 0 ? `+${view.pendingDraw}` : 'Deck'}
                </span>
              </div>

              {/* Compact Direction Badge top-right of center arena */}
              <div className="absolute top-1 right-0 z-20 flex items-center gap-1 px-2 py-1 rounded-full bg-white/8 border border-white/15 text-[10px] font-bold">
                {view.direction === 1 ? (
                  <RotateCw className="w-3 h-3 text-[#6EC299]" />
                ) : (
                  <RotateCcw className="w-3 h-3 text-[#FFA4B3]" />
                )}
                {view.direction === 1 ? 'CW' : 'CCW'}
              </div>

              {/* Glowing Circular Light Arrows */}
              <CircularLightArrows
                direction={view.direction}
                color={activeColorMeta.light}
                glow={activeColorMeta.glow}
                sizeClass="h-[min(45vh,335px)] max-w-[92vw]"
              />

              {/* Floating Action Callout */}
              {callout && (
                <div
                  key={callout.key}
                  className="animate-callout absolute top-1/2 left-1/2 z-40 pointer-events-none px-5 py-2 rounded-2xl border-2 border-[#fdf6e7] font-display font-bold text-2xl tracking-wider shadow-2xl whitespace-nowrap"
                  style={{
                    backgroundColor: callout.color,
                    color: callout.color === '#f9c846' || callout.color === '#22c55e' ? '#1b0822' : '#fdf6e7',
                  }}
                >
                  {callout.text}
                </div>
              )}

              {/* Big Center Discard Card (tap to zoom!) */}
              <button
                onClick={() => setZoomCardId(view.topCard.cardId)}
                className="relative p-2 rounded-[24px] transition-all duration-300 z-10 flex items-center justify-center cursor-zoom-in focus:outline-none"
                style={{
                  background: `radial-gradient(circle, ${activeColorMeta.glow} 0%, transparent 74%)`,
                }}
                title="Tap to inspect card"
              >
                <div
                  ref={discardRef}
                  key={slamKey}
                  className={`relative h-[min(39vh,310px)] min-h-[185px] aspect-[827/1127] rounded-[18px] border-[3px] p-0.5 bg-[#1b0822]/45 ${
                    slamKey > 0 ? 'animate-card-slam' : ''
                  }`}
                  style={{
                    borderColor: activeColorMeta.hex,
                    boxShadow: `0 0 36px ${activeColorMeta.glow}, 0 16px 32px rgba(0,0,0,0.55)`,
                  }}
                >
                  {view.recentDiscard.map((inst, idx) => {
                    const isTop = idx === view.recentDiscard.length - 1;
                    const rot = isTop ? 0 : ((inst.cardId * 17) % 13) - 6;
                    return (
                      <img
                        key={inst.uid}
                        src={getCardImageUrl(inst.cardId, 'md')}
                        alt={getCardDef(inst.cardId).name}
                        className="absolute inset-0 w-full h-full object-cover rounded-[14px] shadow-xl border border-[#fdf6e7]/35"
                        style={{
                          transform: `rotate(${rot}deg) ${isTop ? 'scale(1)' : 'scale(0.95)'}`,
                          opacity: isTop ? 1 : 0.35,
                          zIndex: idx,
                        }}
                        draggable={false}
                      />
                    );
                  })}
                  <span className="absolute top-1.5 right-1.5 z-20 p-1 rounded-full bg-black/55 text-[#fdf6e7]/90">
                    <ZoomIn className="w-3 h-3" />
                  </span>
                </div>

                {/* Active Color Pill */}
                <div
                  className="absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border-2 border-[#1b0822] shadow-lg whitespace-nowrap"
                  style={{ backgroundColor: activeColorMeta.hex, color: '#1b0822' }}
                >
                  <span className="bg-[#fdf6e7]/95 px-2 py-0.5 rounded-full">
                    {activeColorMeta.label.toUpperCase()}
                  </span>
                </div>
              </button>

              {/* Mobile Counter Strip */}
              {topDef.type === 'character' && topDef.counteredBy.length > 0 && (
                <div className="mt-3.5 w-full flex items-center gap-1 overflow-x-auto px-1 pb-0.5 z-10">
                  <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider text-[#fdf6e7]/55 mr-0.5">
                    Counters:
                  </span>
                  {topDef.counteredBy.map((cName) => {
                    const owned = myHandNames.has(cName);
                    return (
                      <span
                        key={cName}
                        className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded-md border whitespace-nowrap ${
                          owned
                            ? 'bg-[#22c55e]/25 border-[#4ade80] text-[#dcfce7]'
                            : 'bg-white/6 border-white/10 text-[#fdf6e7]/75'
                        }`}
                      >
                        {owned ? '✓ ' : ''}
                        {cName}
                      </span>
                    );
                  })}
                </div>
              )}

              {view.pendingDraw > 0 && (
                <div className="mt-1.5 px-3 py-0.5 rounded-full bg-[#ef4444]/95 border border-[#fecaca] text-white text-[10px] font-extrabold shadow-lg z-10 animate-pulse">
                  {view.options.stacking
                    ? `Stack +${view.pendingDraw}: Play ${view.pendingDrawType === 'draw2' ? '+2/+4' : '+4'} or Draw`
                    : `Penalty: +${view.pendingDraw}`}
                </div>
              )}
            </div>

            {/* Mobile Bottom Controls + Touch Hand Fan */}
            <div
              className={`shrink-0 flex flex-col gap-1 z-20 rounded-t-2xl px-1.5 pt-2 transition-all duration-300 relative overflow-hidden ${
                isMyTurn
                  ? 'bg-[#2a0c35]/90 animate-dock-pulse'
                  : 'bg-[#180520]/55 border-t border-white/10'
              }`}
            >
              {/* Shrinking 30s turn timer bar on mobile hand dock */}
              {isMyTurn && remainingMs !== null && (
                <div className="absolute inset-x-0 top-0 h-[4px] bg-black/40 overflow-hidden">
                  <div
                    className="h-full transition-[width] duration-150 ease-linear"
                    style={{ width: `${timerPct}%`, backgroundColor: timerBarColor }}
                  />
                </div>
              )}
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-lg">{me.avatar}</span>
                  <div className="leading-tight min-w-0">
                    <div className="text-xs font-bold flex items-center gap-1.5 flex-wrap">
                      {isMyTurn ? (
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide ${
                            timerUrgent
                              ? 'bg-[#ef4444] text-white animate-pulse'
                              : 'bg-[#f9c846] text-[#1b0822]'
                          }`}
                        >
                          YOUR TURN
                          {remainingSec !== null && (
                            <span className="font-mono">· {remainingSec}s</span>
                          )}
                        </span>
                      ) : (
                        <span>{view.myHand.length} cards</span>
                      )}
                      {me.zingCalled && view.myHand.length === 1 && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#f9c846] text-[#1b0822] font-extrabold">
                          SAFE
                        </span>
                      )}
                      {me.zingVulnerable && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#ef4444] text-white font-extrabold animate-pulse">
                          ZING!
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-[#fdf6e7]/65 truncate">
                      {isMyTurn
                        ? playableMap.size > 0
                          ? `${playableMap.size} playable · ${view.myHand.length} left`
                          : 'Tap Deck to draw'
                        : `Waiting for ${currentTurnPlayer?.name.split(' ')[0]}...`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() =>
                      setSortMode((m) =>
                        m === 'color' ? 'playable' : m === 'playable' ? 'none' : 'color'
                      )
                    }
                    className="p-2 rounded-xl bg-white/10 active:bg-white/20 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    title="Sort hand"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    <span className="hidden xs:inline">
                      {sortMode === 'color' ? 'Color' : sortMode === 'playable' ? 'Play' : 'Deal'}
                    </span>
                  </button>

                  {canPass && (
                    <button
                      onClick={onPassTurn}
                      className="px-3 py-1.5 rounded-xl bg-[#3682AD] text-white text-xs font-extrabold shadow cursor-pointer"
                    >
                      Pass
                    </button>
                  )}

                  <button
                    onClick={onCallZing}
                    disabled={!canCallZing}
                    className={`flex items-center gap-1 px-3.5 py-1.5 rounded-2xl font-display font-bold text-sm tracking-wide border-2 transition-all ${
                      zingUrgent
                        ? 'bg-[#f9c846] border-[#fdf6e7] text-[#1b0822] animate-zing-pulse cursor-pointer'
                        : canCallZing
                          ? 'bg-gradient-to-r from-[#f9c846] to-[#f2631f] border-[#fdf6e7] text-[#1b0822] shadow cursor-pointer'
                          : 'bg-white/8 border-white/15 text-white/35 cursor-not-allowed'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5 fill-current" />
                    ZING!
                  </button>
                </div>
              </div>

              {/* Touch-scrollable Hand Fan */}
              <div
                ref={(el) => {
                  playerRefs.current[view.myId] = el;
                }}
                className="w-full overflow-x-auto pb-1 pt-3"
              >
                {myRank > 0 && view.phase === 'playing' ? (
                  <div className="py-6 px-3 text-center">
                    <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[#f9c846]/18 border border-[#f9c846]/55 text-[#fef3c7] font-display font-bold text-sm">
                      {myRank === 1 ? '🥇' : myRank === 2 ? '🥈' : myRank === 3 ? '🥉' : '🏁'} Finished #{myRank}! Watching the rest...
                    </div>
                  </div>
                ) : (
                <div className="flex items-end px-2 min-h-[138px] w-max mx-auto">
                  {sortedHand.map((inst) => {
                    const def = getCardDef(inst.cardId);
                    const reason = playableMap.get(inst.uid);
                    const isPlayable = Boolean(reason);
                    const isDrawn = view.drawnCardUid === inst.uid;
                    const badge = reason ? REASON_BADGE[reason] : null;
                    return (
                      <button
                        key={inst.uid}
                        onClick={(e) => {
                          if (isPlayable) {
                            handleCardClick(inst.uid, inst.cardId, e.currentTarget);
                          } else {
                            setZoomCardId(inst.cardId);
                          }
                        }}
                        className={`relative shrink-0 first:ml-0 -ml-2.5 rounded-xl transition-transform active:scale-95 focus:outline-none ${
                          isPlayable ? '-translate-y-2.5 z-10' : 'opacity-65'
                        } ${isDrawn ? 'ring-3 ring-[#6BB8E4]' : ''}`}
                      >
                        {isPlayable && badge && (
                          <span
                            className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 rounded-full text-[8px] font-extrabold tracking-wide shadow border border-black/25 z-20"
                            style={{ backgroundColor: badge.bg, color: badge.text }}
                          >
                            {reason === 'counter' ? 'COUNTER' : reason === 'same_name' ? 'TWIN' : reason === 'stack' ? 'STACK' : reason === 'wild' ? 'WILD' : reason === 'action' ? 'ACTION' : 'MATCH'}
                          </span>
                        )}
                        <img
                          src={getCardImageUrl(inst.cardId, 'sm')}
                          alt={def.name}
                          className={`w-[88px] h-[120px] object-cover rounded-xl shadow-lg border-2 block ${
                            isPlayable
                              ? 'border-[#f9c846] shadow-[0_0_14px_rgba(249,200,70,0.45)]'
                              : 'border-[#fdf6e7]/35'
                          }`}
                          draggable={false}
                        />
                      </button>
                    );
                  })}
                </div>
                )}
              </div>
            </div>
          </div>
        ) : (
        /* ================= DESKTOP TABLETOP (UNCHANGED) ================= */
        <div className="flex-1 min-w-0 flex flex-col justify-between px-4 py-2 relative zing-felt-ring">
          {/* Upper 3-Column Arena: [Left Corner Deck + Left Opponents] | [Giant Center Card] | [Right Opponents] */}
          <div className="flex-1 min-h-0 flex items-stretch gap-4 relative">
            {/* LEFT COLUMN: Draw Pile pinned to top-left corner + Left Opponents */}
            <div className="w-[172px] shrink-0 flex flex-col justify-start gap-4 pt-1 z-20">
              {/* Corner Draw Pile */}
              <div className="flex flex-col items-center gap-1.5 rounded-2xl bg-[#190521]/65 border border-white/10 p-2.5">
                <button
                  ref={drawPileRef}
                  onClick={onDrawCard}
                  disabled={!isMyTurn || (Boolean(view.drawnCardUid) && view.pendingDraw === 0)}
                  className={`relative transition-all duration-200 group ${
                    isMyTurn && (!view.drawnCardUid || view.pendingDraw > 0)
                      ? 'cursor-pointer hover:-translate-y-1 hover:scale-105'
                      : 'opacity-80 cursor-default'
                  }`}
                >
                  <div className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-xl bg-[#200523] border-2 border-[#fdf6e7]/35" />
                  <div className="absolute inset-0 translate-x-0.5 translate-y-0.5 rounded-xl bg-[#2c062e] border-2 border-[#fdf6e7]/55" />
                  <CardBack
                    count={view.drawPileCount}
                    className={`w-[98px] h-[134px] ${
                      mustDrawPenalty || mustDrawNormal
                        ? 'ring-4 ring-[#f9c846] shadow-[0_0_28px_rgba(249,200,70,0.7)]'
                        : ''
                    }`}
                  />
                  {mustDrawPenalty && (
                    <div className="absolute inset-x-1 bottom-1.5 rounded-lg bg-[#ef4444] text-white text-[10px] font-extrabold py-0.5 px-1.5 text-center shadow-lg animate-pulse">
                      DRAW +{view.pendingDraw}
                    </div>
                  )}
                  {mustDrawNormal && (
                    <div className="absolute inset-x-1.5 bottom-1.5 rounded-lg bg-[#f9c846] text-[#1b0822] text-[10px] font-extrabold py-0.5 px-1.5 text-center shadow-lg animate-bounce">
                      DRAW 1
                    </div>
                  )}
                </button>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#fdf6e7]/65 text-center">
                  {view.pendingDraw > 0
                    ? `Penalty: +${view.pendingDraw}`
                    : view.drawnCardUid
                      ? 'Play or Pass'
                      : 'Draw Pile'}
                </span>
              </div>

              {/* Left-side Opponents */}
              {leftOpponents.length > 0 && (
                <div className="flex-1 flex flex-col justify-center gap-3">
                  {leftOpponents.map(renderOpponentCard)}
                </div>
              )}
            </div>

            {/* CENTER STAGE: Giant Discard Card + Counter Chips */}
            <div className="flex-1 min-w-0 min-h-0 flex flex-col items-center justify-center relative py-1">
              {/* Glowing Circular Light Arrows Orbiting Center Card */}
              <CircularLightArrows
                direction={view.direction}
                color={activeColorMeta.light}
                glow={activeColorMeta.glow}
              />

              {/* Floating Action Callout */}
              {callout && (
                <div
                  key={callout.key}
                  className="animate-callout absolute top-1/2 left-1/2 z-40 pointer-events-none px-7 py-2.5 rounded-2xl border-2 border-[#fdf6e7] font-display font-bold text-3xl tracking-wider shadow-2xl"
                  style={{
                    backgroundColor: callout.color,
                    color: callout.color === '#f9c846' || callout.color === '#22c55e' ? '#1b0822' : '#fdf6e7',
                  }}
                >
                  {callout.text}
                </div>
              )}

              {/* Active Color Aura + Oversized Center Card */}
              <div
                className="relative p-2.5 rounded-[28px] transition-all duration-300 z-10 flex items-center justify-center"
                style={{
                  background: `radial-gradient(circle, ${activeColorMeta.glow} 0%, transparent 74%)`,
                }}
              >
                <div
                  ref={discardRef}
                  key={slamKey}
                  className={`relative h-[min(52vh,440px)] min-h-[240px] aspect-[827/1127] rounded-[22px] border-[4px] p-1 bg-[#1b0822]/45 transition-colors duration-300 ${
                    slamKey > 0 ? 'animate-card-slam' : ''
                  }`}
                  style={{
                    borderColor: activeColorMeta.hex,
                    boxShadow: `0 0 48px ${activeColorMeta.glow}, 0 20px 44px rgba(0,0,0,0.55)`,
                  }}
                >
                  {view.recentDiscard.map((inst, idx) => {
                    const isTop = idx === view.recentDiscard.length - 1;
                    const rot = isTop ? 0 : ((inst.cardId * 17) % 15) - 7;
                    return (
                      <img
                        key={inst.uid}
                        src={getCardImageUrl(inst.cardId, 'md')}
                        alt={getCardDef(inst.cardId).name}
                        className="absolute inset-0 w-full h-full object-cover rounded-[18px] shadow-2xl border border-[#fdf6e7]/35 transition-transform duration-200"
                        style={{
                          transform: `rotate(${rot}deg) ${isTop ? 'scale(1)' : 'scale(0.95)'}`,
                          opacity: isTop ? 1 : 0.4,
                          zIndex: idx,
                        }}
                        draggable={false}
                      />
                    );
                  })}
                </div>

                {/* Active Suit Color Pill anchored neatly on bottom-right corner of the frame */}
                <div
                  className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border-2 border-[#1b0822] shadow-xl whitespace-nowrap"
                  style={{ backgroundColor: activeColorMeta.hex, color: '#1b0822' }}
                >
                  <span className="bg-[#fdf6e7]/95 px-2 py-0.5 rounded-full">
                    {activeColorMeta.label.toUpperCase()}
                  </span>
                </div>
              </div>

              {/* Super-helpful Counter Strip right under the discard pile */}
              {topDef.type === 'character' && topDef.counteredBy.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 px-3 py-1 rounded-2xl bg-[#1a0621]/85 border border-white/12 max-w-2xl z-10">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#fdf6e7]/55 mr-1">
                    Counter {topDef.name}:
                  </span>
                  {topDef.counteredBy.map((cName) => {
                    const owned = myHandNames.has(cName);
                    return (
                      <span
                        key={cName}
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-lg border transition ${
                          owned
                            ? 'bg-[#22c55e]/25 border-[#4ade80] text-[#dcfce7] shadow-[0_0_10px_rgba(34,197,94,0.35)]'
                            : 'bg-white/6 border-white/10 text-[#fdf6e7]/75'
                        }`}
                      >
                        {owned ? '✓ ' : ''}
                        {cName}
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Pending Stack Banner */}
              {view.pendingDraw > 0 && (
                <div className="mt-2 px-4 py-1 rounded-full bg-[#ef4444]/95 border border-[#fecaca] text-white text-xs font-extrabold shadow-lg z-10 animate-pulse">
                  {view.options.stacking
                    ? `Active Stack: +${view.pendingDraw} — Play a ${
                        view.pendingDrawType === 'draw2' ? '+2 or +4' : '+4'
                      } or Draw ${view.pendingDraw}!`
                    : `Penalty: +${view.pendingDraw}`}
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Right-side Opponents */}
            <div className="w-[172px] shrink-0 flex flex-col justify-center gap-3 z-20">
              {rightOpponents.map(renderOpponentCard)}
            </div>

            {/* Floating Hover Card Zoom Inspector (for hand cards) */}
            {hoveredCardId !== null && myRank === 0 && view.phase === 'playing' && (
              <div className="hidden lg:block fixed left-5 bottom-[232px] z-40 animate-pop-in">
                <CardZoom cardId={hoveredCardId} label="Hand Card" />
              </div>
            )}
          </div>

          {/* Bottom Player Hand & Controls */}
          <div
            className={`shrink-0 pt-2 pb-0.5 px-2 -mx-2 rounded-t-3xl flex flex-col items-center gap-1 z-20 relative overflow-hidden transition-all duration-300 ${
              isMyTurn
                ? 'bg-gradient-to-t from-[#2a0c35]/95 to-[#3d144d]/75 animate-dock-pulse'
                : 'bg-[#17051e]/40 border-t border-white/10'
            }`}
          >
            {/* Shrinking 30s turn timer progress bar along top of hand dock */}
            {isMyTurn && remainingMs !== null && (
              <div className="absolute inset-x-0 top-0 h-[5px] bg-black/45 overflow-hidden">
                <div
                  className="h-full transition-[width] duration-150 ease-linear"
                  style={{ width: `${timerPct}%`, backgroundColor: timerBarColor }}
                />
              </div>
            )}

            {/* Action strip above hand */}
            <div className="w-full max-w-5xl flex items-center justify-between px-2">
              <div className="flex items-center gap-2.5">
                <span
                  className={`text-xl rounded-full transition ${
                    voice?.speakingIds.has(view.myId)
                      ? 'ring-[3px] ring-[#4ade80] shadow-[0_0_14px_rgba(74,222,128,0.85)]'
                      : ''
                  }`}
                >
                  {me.avatar}
                </span>
                <div>
                  <div className="font-bold text-sm flex items-center gap-2">
                    <span>{me.name} (You)</span>
                    {isMyTurn && (
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider shadow ${
                          timerUrgent
                            ? 'bg-[#ef4444] text-white animate-pulse'
                            : 'bg-[#f9c846] text-[#1b0822]'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        YOUR TURN{remainingSec !== null ? ` · ${remainingSec}s` : ''}
                      </span>
                    )}
                    <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-[#fdf6e7]/80">
                      {view.myHand.length} cards
                    </span>
                    {me.zingCalled && view.myHand.length === 1 && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#f9c846] text-[#1b0822] font-extrabold">
                        ZING! SAFE
                      </span>
                    )}
                    {me.zingVulnerable && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#ef4444] text-white font-extrabold animate-pulse">
                        PRESS ZING!
                      </span>
                    )}
                  </div>
                  <div className={`text-[11px] ${isMyTurn ? 'text-[#fef3c7]/85 font-semibold' : 'text-[#fdf6e7]/55'}`}>
                    {isMyTurn
                      ? playableMap.size > 0
                        ? `${playableMap.size} playable card${playableMap.size > 1 ? 's' : ''} highlighted — play a card or draw`
                        : view.pendingDraw > 0
                          ? `Click the Draw Pile to draw +${view.pendingDraw}`
                          : 'No match — click the Draw Pile to draw 1'
                      : `Waiting for ${currentTurnPlayer?.name}...`}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    setSortMode((m) =>
                      m === 'color' ? 'playable' : m === 'playable' ? 'none' : 'color'
                    )
                  }
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 text-xs font-bold transition cursor-pointer"
                  title="Cycle hand sort mode"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  Sort: {sortMode === 'color' ? 'Color' : sortMode === 'playable' ? 'Playable' : 'Deal'}
                </button>

                {canPass && (
                  <button
                    onClick={onPassTurn}
                    className="px-4 py-2 rounded-xl bg-[#3682AD] hover:bg-[#4696c4] text-white text-sm font-extrabold shadow-lg transition cursor-pointer"
                  >
                    Keep &amp; Pass
                  </button>
                )}

                <button
                  onClick={onCallZing}
                  disabled={!canCallZing}
                  className={`flex items-center gap-1.5 px-5 py-2 rounded-2xl font-display font-bold text-lg tracking-wider border-2 transition-all ${
                    zingUrgent
                      ? 'bg-[#f9c846] border-[#fdf6e7] text-[#1b0822] animate-zing-pulse cursor-pointer'
                      : canCallZing
                        ? 'bg-gradient-to-r from-[#f9c846] to-[#f2631f] border-[#fdf6e7] text-[#1b0822] shadow-lg hover:scale-105 cursor-pointer'
                        : 'bg-white/8 border-white/15 text-white/35 cursor-not-allowed'
                  }`}
                  title="Press ZING! before playing down to your last card"
                >
                  <Zap className="w-4 h-4 fill-current" />
                  ZING!
                </button>
              </div>
            </div>

            {/* Hand Cards Fan */}
            <div
              ref={(el) => {
                playerRefs.current[view.myId] = el;
              }}
              className="w-full overflow-x-auto pb-1.5 pt-4 flex justify-center"
            >
              {myRank > 0 && view.phase === 'playing' ? (
                <div className="w-full py-5 px-4 text-center">
                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#f9c846]/18 border border-[#f9c846]/55 text-[#fef3c7] font-display font-bold text-base">
                    {myRank === 1 ? '🥇' : myRank === 2 ? '🥈' : myRank === 3 ? '🥉' : '🏁'} You finished #{myRank}! Watching the remaining players finish...
                  </div>
                </div>
              ) : (
              <div className="flex items-end px-8 min-h-[168px]">
                {sortedHand.map((inst) => {
                  const def = getCardDef(inst.cardId);
                  const reason = playableMap.get(inst.uid);
                  const isPlayable = Boolean(reason);
                  const isDrawn = view.drawnCardUid === inst.uid;
                  const badge = reason ? REASON_BADGE[reason] : null;
                  return (
                    <button
                      key={inst.uid}
                      onClick={(e) => handleCardClick(inst.uid, inst.cardId, e.currentTarget)}
                      onMouseEnter={() => setHoveredCardId(inst.cardId)}
                      onMouseLeave={() => setHoveredCardId(null)}
                      disabled={!isPlayable}
                      className={`relative shrink-0 first:ml-0 ${overlapClass} rounded-xl transition-all duration-150 focus:outline-none ${
                        isPlayable
                          ? 'cursor-pointer hover:-translate-y-7 hover:scale-105 hover:z-30 -translate-y-3 z-10'
                          : 'cursor-default opacity-55 hover:opacity-95 hover:-translate-y-3 hover:z-20'
                      } ${isDrawn ? 'ring-4 ring-[#6BB8E4]' : ''}`}
                    >
                      {isPlayable && badge && (
                        <span
                          className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full text-[9px] font-extrabold tracking-wide shadow-md border border-black/25 z-20"
                          style={{ backgroundColor: badge.bg, color: badge.text }}
                        >
                          {getReasonLabel(reason!)}
                        </span>
                      )}
                      <img
                        src={getCardImageUrl(inst.cardId, 'sm')}
                        alt={def.name}
                        className={`w-[108px] h-[147px] object-cover rounded-xl shadow-xl border-2 block ${
                          isPlayable
                            ? 'border-[#f9c846] shadow-[0_0_18px_rgba(249,200,70,0.45)]'
                            : 'border-[#fdf6e7]/35'
                        }`}
                        draggable={false}
                      />
                    </button>
                  );
                })}
              </div>
              )}
            </div>
          </div>
        </div>

        )}

        {/* Right Activity Log Sidebar (overlay drawer on mobile, static sidebar on desktop) */}
        {showLog && (
          <>
            {isMobile && (
              <div
                onClick={() => setShowLog(false)}
                className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]"
              />
            )}
            <aside
              className={`${
                isMobile
                  ? 'fixed inset-y-0 right-0 z-50 w-72 max-w-[85vw] shadow-2xl'
                  : 'hidden md:flex w-64 shrink-0'
              } flex flex-col border-l border-white/10 bg-[#17051e]/95 md:bg-[#17051e]/65 backdrop-blur-md`}
            >
              <div className="px-4 py-3 border-b border-white/10 text-xs font-extrabold uppercase tracking-widest text-[#f9c846] flex items-center justify-between">
                <span>Live Feed</span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-white/45 font-semibold">
                    Turn {view.turnNumber}
                  </span>
                  {isMobile && (
                    <button
                      onClick={() => setShowLog(false)}
                      className="p-1 rounded-lg bg-white/10 text-white/80"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {[...view.log].reverse().map((entry) => (
                  <div
                    key={entry.id}
                    className={`text-xs rounded-xl px-2.5 py-2 border leading-snug ${
                      entry.kind === 'counter'
                        ? 'bg-[#22c55e]/15 border-[#4ade80]/35 text-[#dcfce7]'
                        : entry.kind === 'zing'
                          ? 'bg-[#f9c846]/15 border-[#f9c846]/40 text-[#fef3c7]'
                          : entry.kind === 'catch'
                            ? 'bg-[#ef4444]/15 border-[#f87171]/40 text-[#fee2e2]'
                            : entry.kind === 'win'
                              ? 'bg-[#f9c846]/25 border-[#f9c846] text-[#fef9c3] font-bold'
                              : 'bg-white/5 border-white/8 text-[#fdf6e7]/85'
                    }`}
                  >
                    <span className="font-bold text-white">{entry.actorName}</span>{' '}
                    {entry.text}
                  </div>
                ))}
              </div>
            </aside>
          </>
        )}
      </div>

      {/* Mobile Tap-to-Zoom Card Modal */}
      {zoomCardId !== null && (
        <div
          onClick={() => setZoomCardId(null)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div onClick={(e) => e.stopPropagation()} className="animate-pop-in">
            <CardZoom
              cardId={zoomCardId}
              label={zoomCardId === view.topCard.cardId ? 'Top Card' : 'Card Inspector'}
              myHandNames={zoomCardId === view.topCard.cardId ? myHandNames : undefined}
            />
          </div>
          <button
            onClick={() => setZoomCardId(null)}
            className="mt-4 px-5 py-2 rounded-full bg-white/15 text-sm font-bold text-[#fdf6e7]"
          >
            Tap anywhere to close
          </button>
        </div>
      )}

      {/* Flying Card Animation Layer */}
      {flyingCards.map((anim) => (
        <FlyingCard key={anim.id} anim={anim} />
      ))}

      {/* Wild 6-Color Picker Modal */}
      {pendingWildCard && (
        <ColorPickerModal
          cardId={pendingWildCard.cardId}
          onPick={(color) => {
            onPlayCard(pendingWildCard.uid, color);
            setPendingWildUid(null);
          }}
          onCancel={() => setPendingWildUid(null)}
        />
      )}

      {/* Victory Overlay */}
      {view.phase === 'finished' && winner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="animate-pop-in w-full max-w-md rounded-3xl border-2 border-[#f9c846] bg-[#2a0c34] p-7 text-center shadow-2xl">
            <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-[#f9c846]/20 border border-[#f9c846]/60 flex items-center justify-center">
              <Trophy className="w-9 h-9 text-[#f9c846]" />
            </div>
            <div className="text-4xl mb-1">{winner.avatar}</div>
            <h2 className="font-display text-3xl font-bold text-[#f9c846]">
              {winner.id === view.myId ? 'YOU WIN!' : `${winner.name} Wins!`}
            </h2>
            <p className="text-sm text-[#fdf6e7]/70 mt-1 mb-5">
              Finished in {view.turnNumber} turns
            </p>

            <div className="space-y-1.5 mb-6 text-left">
              {[...view.players]
                .sort((a, b) => {
                  const ra = finishedOrder.indexOf(a.id);
                  const rb = finishedOrder.indexOf(b.id);
                  if (ra !== -1 && rb !== -1) return ra - rb;
                  if (ra !== -1) return -1;
                  if (rb !== -1) return 1;
                  return a.cardCount - b.cardCount;
                })
                .map((p, i) => {
                  const place = finishedOrder.indexOf(p.id) + 1;
                  const medal = place === 1 ? '🥇' : place === 2 ? '🥈' : place === 3 ? '🥉' : place > 0 ? `#${place}` : '💀';
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl border text-sm ${
                        i === 0
                          ? 'bg-[#f9c846]/15 border-[#f9c846]/50 font-bold'
                          : 'bg-white/5 border-white/10'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="w-6 text-center">{medal}</span>
                        <span>{p.avatar}</span>
                        <span>{p.name}</span>
                      </span>
                      <span className="text-xs font-bold text-[#fdf6e7]/75">
                        {place > 0
                          ? `#${place} Place`
                          : view.options.playUntilLast
                            ? `Last · ${p.cardCount} left`
                            : `${p.cardCount} left`}
                      </span>
                    </div>
                  );
                })}
            </div>

            <div className="flex gap-3">
              {isHost ? (
                <button
                  onClick={onRematch}
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-[#f9c846] to-[#f2631f] text-[#1b0822] font-display font-bold text-lg shadow-lg hover:scale-[1.02] transition cursor-pointer"
                >
                  Play Again
                </button>
              ) : (
                <div className="flex-1 py-3 rounded-2xl bg-white/10 text-sm font-semibold text-[#fdf6e7]/75">
                  Waiting for host...
                </div>
              )}
              <button
                onClick={onLeave}
                className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-sm font-bold transition cursor-pointer"
              >
                Home
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
