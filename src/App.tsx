import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  callZing,
  catchZing,
  createGame,
  drawAction,
  handleTurnTimeout,
  passTurn,
  playCard,
  toClientView,
} from './engine/engine.js';
import { decideBotAction } from './engine/ai.js';
import { BOT_ROSTER } from './engine/protocol.js';
import type { CardColor, GameState } from './engine/types.js';
import { GameBoard } from './components/GameBoard.js';
import { HomeScreen, LobbyScreen } from './components/HomeAndLobby.js';
import { RulesDeckModal } from './components/RulesDeckModal.js';
import { useOnlineRoom } from './utils/useOnlineRoom.js';
import { useVoiceChat } from './utils/useVoiceChat.js';

export default function App() {
  const [soloState, setSoloState] = useState<GameState | null>(null);
  const [soloConfig, setSoloConfig] = useState<{
    name: string;
    avatar: string;
    botCount: number;
    stacking: boolean;
    botDelayMs: number;
    turnTimerSec: number;
    playUntilLast: boolean;
  } | null>(null);
  const [showRules, setShowRules] = useState(false);
  const online = useOnlineRoom();
  const voice = useVoiceChat({
    myId: online.room?.myId ?? null,
    roomCode: online.room?.code ?? null,
    voicePeers: online.room?.voicePeers ?? [],
    send: online.send,
    setVoiceHandlers: online.setVoiceHandlers,
  });
  const botTimerRef = useRef<number | null>(null);
  const soloTurnTimerRef = useRef<number | null>(null);

  const initialJoinCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase().slice(0, 6);
  }, []);

  const clearBotTimer = useCallback(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
  }, []);

  const startSolo = useCallback(
    (cfg: {
      name: string;
      avatar: string;
      botCount: number;
      stacking: boolean;
      botDelayMs: number;
      turnTimerSec: number;
      playUntilLast: boolean;
    }) => {
      clearBotTimer();
      setSoloConfig(cfg);
      const seeds = [
        { id: 'human', name: cfg.name, avatar: cfg.avatar, isBot: false },
        ...Array.from({ length: cfg.botCount }).map((_, idx) => ({
          id: `bot_${idx}`,
          name: BOT_ROSTER[idx]?.name ?? `Bot ${idx + 1}`,
          avatar: BOT_ROSTER[idx]?.avatar ?? '🤖',
          isBot: true,
        })),
      ];
      setSoloState(
        createGame(seeds, {
          stacking: cfg.stacking,
          startingHandSize: 7,
          botDelayMs: cfg.botDelayMs,
          turnTimerSec: cfg.turnTimerSec,
          playUntilLast: cfg.playUntilLast,
        })
      );
    },
    [clearBotTimer]
  );

  // Automatic bot loop for solo mode
  useEffect(() => {
    clearBotTimer();
    if (!soloState || soloState.phase !== 'playing') return;

    const current = soloState.players[soloState.currentPlayerIndex];
    const anyVulnerable = soloState.players.some((p) => p.zingVulnerable);
    if (!current.isBot && !anyVulnerable) return;

    const baseDelay = soloState.options.botDelayMs ?? 1800;
    const delay = current.isBot
      ? Math.max(400, baseDelay + Math.round((Math.random() - 0.5) * 350))
      : Math.max(1800, baseDelay + 900 + Math.round(Math.random() * 600));
    botTimerRef.current = window.setTimeout(() => {
      setSoloState((prev) => {
        if (!prev || prev.phase !== 'playing') return prev;
        const active = prev.players[prev.currentPlayerIndex];
        const bots = prev.players.filter((p) => p.isBot);
        if (bots.length === 0) return prev;
        const actor = active.isBot ? active : bots[Math.floor(Math.random() * bots.length)];
        const decision = decideBotAction(prev, actor.id);
        if (!decision) return prev;

        if (decision.type === 'catch' && decision.targetPlayerId) {
          return catchZing(prev, actor.id, decision.targetPlayerId).state;
        }
        if (decision.type === 'zing') {
          return callZing(prev, actor.id).state;
        }
        if (decision.type === 'play' && decision.cardUid) {
          return playCard(prev, actor.id, decision.cardUid, decision.chosenColor).state;
        }
        if (decision.type === 'draw' || decision.type === 'draw_penalty') {
          return drawAction(prev, actor.id).state;
        }
        if (decision.type === 'pass') {
          return passTurn(prev, actor.id).state;
        }
        return prev;
      });
    }, delay);

    return clearBotTimer;
  }, [soloState, clearBotTimer]);

  // Solo 30s turn timer for the human player
  useEffect(() => {
    if (soloTurnTimerRef.current !== null) {
      window.clearTimeout(soloTurnTimerRef.current);
      soloTurnTimerRef.current = null;
    }
    if (!soloState || soloState.phase !== 'playing') return;
    const timerSec = soloState.options.turnTimerSec ?? 0;
    if (timerSec <= 0) return;
    const current = soloState.players[soloState.currentPlayerIndex];
    if (current.isBot) return;

    const deadline = soloState.turnStartedAt + timerSec * 1000;
    const remaining = Math.max(200, deadline - Date.now());
    const expectedTurn = soloState.turnNumber;

    soloTurnTimerRef.current = window.setTimeout(() => {
      setSoloState((prev) => {
        if (!prev || prev.phase !== 'playing' || prev.turnNumber !== expectedTurn) return prev;
        return handleTurnTimeout(prev).state;
      });
    }, remaining);

    return () => {
      if (soloTurnTimerRef.current !== null) {
        window.clearTimeout(soloTurnTimerRef.current);
        soloTurnTimerRef.current = null;
      }
    };
  }, [soloState]);

  // Online Room active view
  if (online.room) {
    if (online.room.status === 'lobby' || !online.room.game) {
      return (
        <>
          <LobbyScreen
            room={online.room}
            error={online.error || voice.error}
            voice={voice}
            onUpdateOptions={(opts) =>
              void online.send({
                type: 'update_options',
                options: {
                  stacking: opts.stacking,
                  botDelayMs: opts.botDelayMs,
                  turnTimerSec: opts.turnTimerSec,
                  playUntilLast: opts.playUntilLast,
                },
                maxPlayers: opts.maxPlayers,
              })
            }
            onAddBot={() => void online.send({ type: 'add_bot' })}
            onRemovePlayer={(playerId) =>
              void online.send({ type: 'remove_player', playerId })
            }
            onStartGame={() => void online.send({ type: 'start_game' })}
            onLeave={() => void online.send({ type: 'leave_room' })}
            onOpenRules={() => setShowRules(true)}
          />
          {showRules && <RulesDeckModal onClose={() => setShowRules(false)} />}
        </>
      );
    }

    return (
      <>
        <GameBoard
          view={online.room.game}
          mode="online"
          roomCode={online.room.code}
          voice={voice}
          isHost={online.room.myId === online.room.hostId}
          onPlayCard={(cardUid: string, chosenColor?: CardColor) =>
            void online.send({ type: 'play_card', cardUid, chosenColor })
          }
          onDrawCard={() => void online.send({ type: 'draw_card' })}
          onPassTurn={() => void online.send({ type: 'pass_turn' })}
          onCallZing={() => void online.send({ type: 'call_zing' })}
          onCatchZing={(targetPlayerId) =>
            void online.send({ type: 'catch_zing', targetPlayerId })
          }
          onRematch={() => void online.send({ type: 'rematch' })}
          onLeave={() => void online.send({ type: 'leave_room' })}
          onOpenRules={() => setShowRules(true)}
        />
        {showRules && <RulesDeckModal onClose={() => setShowRules(false)} />}
      </>
    );
  }

  // Solo Mode active view
  if (soloState) {
    const view = toClientView(soloState, 'human');
    return (
      <>
        <GameBoard
          view={view}
          mode="solo"
          isHost={true}
          onPlayCard={(cardUid, chosenColor) =>
            setSoloState((prev) => (prev ? playCard(prev, 'human', cardUid, chosenColor).state : prev))
          }
          onDrawCard={() =>
            setSoloState((prev) => (prev ? drawAction(prev, 'human').state : prev))
          }
          onPassTurn={() =>
            setSoloState((prev) => (prev ? passTurn(prev, 'human').state : prev))
          }
          onCallZing={() =>
            setSoloState((prev) => (prev ? callZing(prev, 'human').state : prev))
          }
          onCatchZing={(targetPlayerId) =>
            setSoloState((prev) => (prev ? catchZing(prev, 'human', targetPlayerId).state : prev))
          }
          onRematch={() => soloConfig && startSolo(soloConfig)}
          onLeave={() => {
            clearBotTimer();
            setSoloState(null);
          }}
          onOpenRules={() => setShowRules(true)}
        />
        {showRules && <RulesDeckModal onClose={() => setShowRules(false)} />}
      </>
    );
  }

  return (
    <>
      <HomeScreen
        initialJoinCode={initialJoinCode}
        connecting={online.connecting}
        error={online.error}
        onStartSolo={startSolo}
        onCreateOnline={({ name, avatar, stacking, botDelayMs, turnTimerSec, playUntilLast }) =>
          void online.send({
            type: 'create_room',
            name,
            avatar,
            options: { stacking, startingHandSize: 7, botDelayMs, turnTimerSec, playUntilLast },
          })
        }
        onJoinOnline={({ name, avatar, code }) =>
          void online.send({ type: 'join_room', code, name, avatar })
        }
        onOpenRules={() => setShowRules(true)}
      />
      {showRules && <RulesDeckModal onClose={() => setShowRules(false)} />}
    </>
  );
}
