import { useState } from 'react';
import {
  Bot,
  BookOpen,
  Check,
  Clock,
  Copy,
  Crown,
  Layers,
  LogIn,
  Play,
  Plus,
  Trash2,
  Users,
  Wifi,
  ArrowLeft,
} from 'lucide-react';
import { AVATAR_CHOICES, type RoomSnapshot } from '../engine/protocol.js';
import { getCardImageUrl } from '../engine/rules.js';
import type { VoiceChatController } from '../utils/useVoiceChat.js';
import { VoiceControls } from './VoiceControls.js';

export const BOT_DELAY_PRESETS = [
  { label: '0.9s', title: 'Fast', ms: 900 },
  { label: '1.8s', title: 'Normal', ms: 1800 },
  { label: '3s', title: 'Relaxed', ms: 3000 },
  { label: '4.5s', title: 'Slow', ms: 4500 },
] as const;

interface HomeScreenProps {
  initialJoinCode?: string;
  onStartSolo: (config: {
    name: string;
    avatar: string;
    botCount: number;
    stacking: boolean;
    botDelayMs: number;
    turnTimerSec: number;
    playUntilLast: boolean;
  }) => void;
  onCreateOnline: (config: {
    name: string;
    avatar: string;
    stacking: boolean;
    botDelayMs: number;
    turnTimerSec: number;
    playUntilLast: boolean;
  }) => void;
  onJoinOnline: (config: { name: string; avatar: string; code: string }) => void;
  onOpenRules: () => void;
  connecting: boolean;
  error: string | null;
}

const SHOWCASE_CARDS = [1, 24, 47, 173, 163];

export function HomeScreen({
  initialJoinCode = '',
  onStartSolo,
  onCreateOnline,
  onJoinOnline,
  onOpenRules,
  connecting,
  error,
}: HomeScreenProps) {
  const [name, setName] = useState(() => localStorage.getItem('zing_name') || 'Player');
  const [avatar, setAvatar] = useState(() => localStorage.getItem('zing_avatar') || '😎');
  const [botCount, setBotCount] = useState(3);
  const [botDelayMs, setBotDelayMs] = useState<number>(() => {
    const saved = Number(localStorage.getItem('zing_bot_delay'));
    return Number.isFinite(saved) && saved >= 500 ? saved : 1800;
  });
  const [stacking, setStacking] = useState(true);
  const [turnTimerSec, setTurnTimerSec] = useState<number>(30);
  const [playUntilLast, setPlayUntilLast] = useState(false);
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [showProfileModal, setShowProfileModal] = useState<boolean>(
    () => !localStorage.getItem('zing_profile_set')
  );
  const [draftName, setDraftName] = useState<string>(() => localStorage.getItem('zing_name') || '');
  const [draftAvatar, setDraftAvatar] = useState<string>(
    () => localStorage.getItem('zing_avatar') || '😎'
  );

  const persist = () => {
    localStorage.setItem('zing_name', name.trim() || 'Player');
    localStorage.setItem('zing_avatar', avatar);
    localStorage.setItem('zing_bot_delay', String(botDelayMs));
    localStorage.setItem('zing_profile_set', '1');
  };

  const saveProfileModal = () => {
    const cleanName = draftName.trim() || 'Player';
    setName(cleanName);
    setAvatar(draftAvatar);
    localStorage.setItem('zing_name', cleanName);
    localStorage.setItem('zing_avatar', draftAvatar);
    localStorage.setItem('zing_profile_set', '1');
    setShowProfileModal(false);
  };

  return (
    <div className="zing-table-bg min-h-[100dvh] w-full flex flex-col items-center justify-center px-3.5 sm:px-6 py-5 sm:py-8 relative overflow-hidden">
      {/* Subtle fanned card showcase in background */}
      <div className="hidden lg:flex items-center justify-center gap-3 mb-4 pointer-events-none">
        {SHOWCASE_CARDS.map((cid, i) => {
          const rot = (i - 2) * 8;
          const yOffset = Math.abs(i - 2) * 10;
          return (
            <img
              key={cid}
              src={getCardImageUrl(cid, 'sm')}
              alt=""
              className="animate-float-card w-24 rounded-xl border-2 border-[#fdf6e7]/80 shadow-2xl"
              style={
                {
                  '--rot': `${rot}deg`,
                  marginTop: `${yOffset}px`,
                  animationDelay: `${i * 0.25}s`,
                } as React.CSSProperties
              }
            />
          );
        })}
      </div>

      {/* Title */}
      <div className="text-center mb-6">
        <h1 className="font-display text-5xl sm:text-7xl font-bold tracking-tight text-[#fdf6e7] drop-shadow-[0_6px_28px_rgba(249,200,70,0.35)]">
          ZING<span className="text-[#f9c846]">!</span>
        </h1>
      </div>

      {/* Main Card */}
      <div className="w-full max-w-3xl rounded-3xl border border-[#f9c846]/30 bg-[#250a2e]/85 backdrop-blur-xl p-4 sm:p-6 shadow-2xl overflow-hidden">
        {/* Player Identity & Shared Rules Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/10">
          <div className="flex-1 min-w-0">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#fdf6e7]/60 mb-1.5">
              Your Name &amp; Avatar
            </label>
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-3xl w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                {avatar}
              </span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={18}
                placeholder="Enter your name"
                className="flex-1 min-w-0 w-full px-4 py-2.5 rounded-xl bg-white/10 border border-white/15 text-base font-bold outline-none focus:border-[#f9c846]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {AVATAR_CHOICES.map((a) => (
                <button
                  key={a}
                  onClick={() => setAvatar(a)}
                  className={`w-8 h-8 rounded-lg text-lg flex items-center justify-center transition cursor-pointer ${
                    avatar === a
                      ? 'bg-[#f9c846] scale-110 shadow'
                      : 'bg-white/6 hover:bg-white/15'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 md:w-56 shrink-0">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#fdf6e7]/60">
              House Rule
            </label>
            <button
              onClick={() => setStacking((s) => !s)}
              className={`flex items-center justify-between px-4 py-2.5 rounded-xl border font-bold text-sm transition cursor-pointer ${
                stacking
                  ? 'bg-[#22c55e]/20 border-[#4ade80] text-[#dcfce7]'
                  : 'bg-white/8 border-white/15 text-[#fdf6e7]/75'
              }`}
            >
              <span className="flex items-center gap-2">
                <Layers className="w-4 h-4" />
                Stack +2 / +4
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-black/30">
                {stacking ? 'ON' : 'OFF'}
              </span>
            </button>
            <button
              onClick={() => setTurnTimerSec((t) => (t === 30 ? 0 : 30))}
              className={`flex items-center justify-between px-4 py-2 rounded-xl border font-bold text-sm transition cursor-pointer ${
                turnTimerSec > 0
                  ? 'bg-[#f9c846]/18 border-[#f9c846]/60 text-[#fef3c7]'
                  : 'bg-white/8 border-white/15 text-[#fdf6e7]/75'
              }`}
            >
              <span className="flex items-center gap-2">
                <Clock className="w-4 h-4" />
                Turn Timer
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-black/30">
                {turnTimerSec > 0 ? `${turnTimerSec}s` : 'OFF'}
              </span>
            </button>
            <button
              onClick={() => setPlayUntilLast((v) => !v)}
              className={`flex items-center justify-between px-4 py-2 rounded-xl border font-bold text-sm transition cursor-pointer ${
                playUntilLast
                  ? 'bg-[#3682AD]/30 border-[#6BB8E4] text-[#e0f2fe]'
                  : 'bg-white/8 border-white/15 text-[#fdf6e7]/75'
              }`}
              title="Keep playing until only 1 player still holds cards"
            >
              <span className="flex items-center gap-2 truncate">
                <Users className="w-4 h-4 shrink-0" />
                <span className="truncate">Play Until Last</span>
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-black/30 shrink-0">
                {playUntilLast ? 'ON' : 'OFF'}
              </span>
            </button>
            <button
              onClick={onOpenRules}
              className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold transition cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-[#f9c846]" />
              View Rules &amp; All 188 Cards
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 px-4 py-2.5 rounded-xl bg-[#ef4444]/20 border border-[#f87171]/50 text-sm text-[#fee2e2] font-semibold">
            {error}
          </div>
        )}

        {/* Game Mode Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
          {/* Solo vs Bots */}
          <div className="min-w-0 rounded-2xl bg-white/5 border border-white/10 p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-[#f9c846] font-display text-xl font-bold mb-1">
                <Bot className="w-5 h-5" />
                Quick Play vs Bots
              </div>
              <p className="text-xs text-[#fdf6e7]/65 mb-4">
                Start instantly right in your browser — no waiting needed.
              </p>

              <label className="text-[11px] font-bold uppercase tracking-wider text-[#fdf6e7]/60">
                Number of Bots: <span className="text-[#f9c846]">{botCount}</span>
              </label>
              <div className="flex gap-1.5 mt-1.5 mb-3">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    onClick={() => setBotCount(n)}
                    className={`flex-1 py-1.5 rounded-lg text-sm font-bold border cursor-pointer transition ${
                      botCount === n
                        ? 'bg-[#f9c846] text-[#1b0822] border-[#f9c846]'
                        : 'bg-white/8 border-white/10 hover:bg-white/15'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>

              <label className="text-[11px] font-bold uppercase tracking-wider text-[#fdf6e7]/60 flex items-center gap-1">
                <Clock className="w-3 h-3 text-[#f9c846]" />
                Bot Turn Delay: <span className="text-[#f9c846]">{(botDelayMs / 1000).toFixed(1)}s</span>
              </label>
              <div className="flex gap-1.5 mt-1.5 mb-4">
                {BOT_DELAY_PRESETS.map((p) => (
                  <button
                    key={p.ms}
                    onClick={() => setBotDelayMs(p.ms)}
                    title={p.title}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition ${
                      botDelayMs === p.ms
                        ? 'bg-[#6EC299] text-[#052e16] border-[#6EC299]'
                        : 'bg-white/8 border-white/10 hover:bg-white/15 text-[#fdf6e7]/85'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => {
                persist();
                onStartSolo({
                  name: name.trim() || 'Player',
                  avatar,
                  botCount,
                  stacking,
                  botDelayMs,
                  turnTimerSec,
                  playUntilLast,
                });
              }}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#f9c846] to-[#f2631f] text-[#1b0822] font-display font-bold text-lg shadow-lg hover:scale-[1.02] active:scale-[0.99] transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              Play Now
            </button>
          </div>

          {/* Online Multiplayer */}
          <div className="min-w-0 rounded-2xl bg-white/5 border border-white/10 p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-[#6BB8E4] font-display text-xl font-bold mb-1">
                <Wifi className="w-5 h-5" />
                Online Room + Bots
              </div>
              <p className="text-xs text-[#fdf6e7]/65 mb-4">
                Invite friends with a room code and fill any empty seats with AI bots.
              </p>

              <button
                disabled={connecting}
                onClick={() => {
                  persist();
                  onCreateOnline({
                    name: name.trim() || 'Player',
                    avatar,
                    stacking,
                    botDelayMs,
                    turnTimerSec,
                    playUntilLast,
                  });
                }}
                className="w-full py-2.5 rounded-xl bg-[#3682AD] hover:bg-[#4696c4] text-white font-display font-bold text-base shadow-lg transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 mb-3"
              >
                <Users className="w-4 h-4" />
                {connecting ? 'Connecting...' : 'Create Online Room'}
              </button>
            </div>

            <div className="pt-3 border-t border-white/10">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#fdf6e7]/60 mb-1.5">
                Have a Room Code?
              </label>
              <div className="flex gap-2 min-w-0">
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  maxLength={6}
                  placeholder="ABCDE"
                  className="flex-1 min-w-0 w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 font-mono font-bold tracking-widest uppercase outline-none focus:border-[#6BB8E4]"
                />
                <button
                  disabled={!joinCode.trim() || connecting}
                  onClick={() => {
                    persist();
                    onJoinOnline({
                      name: name.trim() || 'Player',
                      avatar,
                      code: joinCode.trim().toUpperCase(),
                    });
                  }}
                  className="shrink-0 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 font-bold text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition"
                >
                  <LogIn className="w-4 h-4" />
                  Join
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* First-visit Name & Avatar Welcome Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="animate-pop-in w-full max-w-sm rounded-3xl border-2 border-[#f9c846]/55 bg-[#2a0c34] p-6 shadow-2xl">
            <div className="text-center mb-4">
              <div className="w-16 h-16 mx-auto mb-2 rounded-2xl bg-white/10 border border-[#f9c846]/40 flex items-center justify-center text-4xl shadow-inner">
                {draftAvatar}
              </div>
              <h2 className="font-display text-2xl font-bold text-[#f9c846]">
                Welcome to ZING!
              </h2>
              <p className="text-xs text-[#fdf6e7]/65 mt-0.5">
                Enter your name and pick an avatar to get started.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveProfileModal();
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#fdf6e7]/60 mb-1.5">
                  Your Name
                </label>
                <input
                  autoFocus
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={18}
                  placeholder="Enter your name..."
                  className="w-full min-w-0 px-4 py-2.5 rounded-xl bg-white/10 border border-white/20 text-base font-bold outline-none focus:border-[#f9c846]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#fdf6e7]/60 mb-1.5">
                  Choose Avatar
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {AVATAR_CHOICES.map((a) => (
                    <button
                      type="button"
                      key={a}
                      onClick={() => setDraftAvatar(a)}
                      className={`h-10 rounded-xl text-xl flex items-center justify-center transition cursor-pointer ${
                        draftAvatar === a
                          ? 'bg-[#f9c846] scale-110 shadow-lg ring-2 ring-[#fdf6e7]'
                          : 'bg-white/8 hover:bg-white/18'
                      }`}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#f9c846] to-[#f2631f] text-[#1b0822] font-display font-bold text-lg shadow-lg hover:scale-[1.02] active:scale-[0.98] transition cursor-pointer"
              >
                Save &amp; Continue
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

interface LobbyScreenProps {
  room: RoomSnapshot;
  voice?: VoiceChatController;
  onUpdateOptions: (opts: {
    stacking?: boolean;
    maxPlayers?: number;
    botDelayMs?: number;
    turnTimerSec?: number;
    playUntilLast?: boolean;
  }) => void;
  onAddBot: () => void;
  onRemovePlayer: (playerId: string) => void;
  onStartGame: () => void;
  onLeave: () => void;
  onOpenRules: () => void;
  error: string | null;
}

export function LobbyScreen({
  room,
  voice,
  onUpdateOptions,
  onAddBot,
  onRemovePlayer,
  onStartGame,
  onLeave,
  onOpenRules,
  error,
}: LobbyScreenProps) {
  const isHost = room.myId === room.hostId;
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const copyCode = () => {
    navigator.clipboard?.writeText(room.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1500);
  };

  const copyInviteLink = () => {
    const url = `${window.location.origin}?room=${room.code}`;
    navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1500);
  };

  return (
    <div className="zing-table-bg min-h-[100dvh] w-full flex flex-col items-center justify-center p-3.5 sm:p-6">
      <div className="w-full max-w-2xl rounded-3xl border border-[#f9c846]/35 bg-[#250a2e]/90 backdrop-blur-xl p-4 sm:p-7 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={onLeave}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Leave
          </button>
          <span className="font-display text-2xl font-bold text-[#f9c846]">Game Lobby</span>
          <div className="flex items-center gap-1.5">
            {voice && <VoiceControls voice={voice} compact />}
            <button
              onClick={onOpenRules}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer transition"
            >
              <BookOpen className="w-4 h-4" />
              Rules
            </button>
          </div>
        </div>

        {/* Room Code Card */}
        <div className="rounded-2xl bg-[#1a0520] border border-[#f9c846]/35 p-5 flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#fdf6e7]/55">
              Share Room Code
            </div>
            <div className="font-mono text-4xl font-extrabold tracking-[0.22em] text-[#f9c846] mt-0.5">
              {room.code}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 justify-center">
            <button
              onClick={copyCode}
              className="px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-[#f9c846]/20 hover:bg-[#f9c846]/30 border border-[#f9c846]/40 text-[#f9c846] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
            >
              {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedCode ? 'Copied!' : 'Copy Code'}
            </button>
            <button
              onClick={copyInviteLink}
              className="px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
            >
              {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedLink ? 'Link Copied!' : 'Invite Link'}
            </button>
          </div>
        </div>

        {/* Players List */}
        <div className="mb-5">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#fdf6e7]/65">
              Players ({room.players.length} / {room.maxPlayers})
            </span>
            {isHost && room.players.length < room.maxPlayers && (
              <button
                onClick={onAddBot}
                className="flex items-center gap-1 px-3 py-1 rounded-lg bg-[#6BB8E4]/20 hover:bg-[#6BB8E4]/30 border border-[#6BB8E4]/40 text-[#bae6fd] text-xs font-bold cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add AI Bot
              </button>
            )}
          </div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {room.players.map((p) => {
              const inVoice = room.voicePeers?.includes(p.id);
              const isSpeaking = voice?.speakingIds.has(p.id);
              return (
              <div
                key={p.id}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/6 border transition ${
                  isSpeaking
                    ? 'border-[#4ade80] shadow-[0_0_16px_rgba(74,222,128,0.45)]'
                    : 'border-white/12'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`text-2xl rounded-full transition ${
                      isSpeaking ? 'ring-2 ring-[#4ade80]' : ''
                    }`}
                  >
                    {p.avatar}
                  </span>
                  <div>
                    <div className="text-sm font-bold flex items-center gap-1.5">
                      {p.name}
                      {p.isHost && <Crown className="w-3.5 h-3.5 text-[#f9c846]" />}
                      {inVoice && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#22c55e]/25 border border-[#4ade80]/60 text-[#bbf7d0] font-extrabold">
                          {isSpeaking ? 'SPEAKING' : 'MIC'}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[#fdf6e7]/55">
                      {p.isBot ? 'AI Bot' : p.connected ? 'Online' : 'Reconnecting...'}
                    </div>
                  </div>
                </div>
                {isHost && !p.isHost && (
                  <button
                    onClick={() => onRemovePlayer(p.id)}
                    className="p-1.5 rounded-lg hover:bg-red-500/20 text-white/45 hover:text-red-300 cursor-pointer transition"
                    title="Remove"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              );
            })}
          </div>
        </div>

        {/* Settings */}
        <div className="grid sm:grid-cols-2 gap-3 mb-6">
          <button
            disabled={!isHost}
            onClick={() => onUpdateOptions({ stacking: !room.options.stacking })}
            className={`flex items-center justify-between px-4 py-3 rounded-xl border text-sm font-bold transition ${
              isHost ? 'cursor-pointer' : 'cursor-default opacity-80'
            } ${
              room.options.stacking
                ? 'bg-[#22c55e]/20 border-[#4ade80] text-[#dcfce7]'
                : 'bg-white/6 border-white/15 text-[#fdf6e7]/80'
            }`}
          >
            <span className="flex items-center gap-2">
              <Layers className="w-4 h-4" />
              Stack +2 / +4
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-black/30">
              {room.options.stacking ? 'ON' : 'OFF'}
            </span>
          </button>

          <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-white/6 border border-white/15 text-sm font-bold">
            <span>Max Seats</span>
            <div className="flex gap-1">
              {[2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  disabled={!isHost}
                  onClick={() => onUpdateOptions({ maxPlayers: n })}
                  className={`w-7 h-7 rounded-lg text-xs font-bold transition ${
                    room.maxPlayers === n
                      ? 'bg-[#f9c846] text-[#1b0822]'
                      : 'bg-white/10 hover:bg-white/20'
                  } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <button
            disabled={!isHost}
            onClick={() =>
              onUpdateOptions({
                turnTimerSec: (room.options.turnTimerSec ?? 30) > 0 ? 0 : 30,
              })
            }
            className={`sm:col-span-2 flex items-center justify-between px-4 py-2.5 rounded-xl border text-sm font-bold transition ${
              isHost ? 'cursor-pointer' : 'cursor-default opacity-80'
            } ${
              (room.options.turnTimerSec ?? 30) > 0
                ? 'bg-[#f9c846]/18 border-[#f9c846]/60 text-[#fef3c7]'
                : 'bg-white/6 border-white/15 text-[#fdf6e7]/80'
            }`}
          >
            <span className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#f9c846]" />
              Turn Timer (auto-draws on timeout)
            </span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-black/30">
              {(room.options.turnTimerSec ?? 30) > 0 ? `${room.options.turnTimerSec}s` : 'OFF'}
            </span>
          </button>

          <button
            disabled={!isHost}
            onClick={() =>
              onUpdateOptions({
                playUntilLast: !room.options.playUntilLast,
              })
            }
            className={`sm:col-span-2 flex items-center justify-between px-4 py-2.5 rounded-xl border text-sm font-bold transition ${
              isHost ? 'cursor-pointer' : 'cursor-default opacity-80'
            } ${
              room.options.playUntilLast
                ? 'bg-[#3682AD]/30 border-[#6BB8E4] text-[#e0f2fe]'
                : 'bg-white/6 border-white/15 text-[#fdf6e7]/80'
            }`}
          >
            <span className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#6BB8E4]" />
              Play Until Last (2nd-last empties hand)
            </span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-black/30">
              {room.options.playUntilLast ? 'ON' : 'OFF'}
            </span>
          </button>

          <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 rounded-xl bg-white/6 border border-white/15 text-sm font-bold">
            <span className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#f9c846]" />
              Bot Turn Delay
              <span className="text-[11px] font-semibold text-[#fdf6e7]/55">
                ({((room.options.botDelayMs ?? 1800) / 1000).toFixed(1)}s per move)
              </span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {BOT_DELAY_PRESETS.map((p) => (
                <button
                  key={p.ms}
                  disabled={!isHost}
                  onClick={() => onUpdateOptions({ botDelayMs: p.ms })}
                  title={p.title}
                  className={`flex-1 sm:flex-initial px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                    (room.options.botDelayMs ?? 1800) === p.ms
                      ? 'bg-[#6EC299] text-[#052e16]'
                      : 'bg-white/10 hover:bg-white/20 text-[#fdf6e7]/85'
                  } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {p.title} ({p.label})
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-4 px-4 py-2 rounded-xl bg-[#ef4444]/20 border border-[#f87171]/50 text-xs text-[#fee2e2] font-semibold">
            {error}
          </div>
        )}

        {isHost ? (
          <button
            onClick={onStartGame}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#f9c846] to-[#f2631f] text-[#1b0822] font-display font-bold text-xl shadow-lg hover:scale-[1.01] transition cursor-pointer"
          >
            {room.players.length < 2
              ? 'Start Game (auto-adds 1 Bot)'
              : 'Start Game!'}
          </button>
        ) : (
          <div className="w-full py-3.5 rounded-2xl bg-white/8 text-center text-sm font-semibold text-[#fdf6e7]/75">
            Waiting for the host to start the game...
          </div>
        )}
      </div>
    </div>
  );
}
