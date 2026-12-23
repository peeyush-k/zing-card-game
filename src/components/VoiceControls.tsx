import { Mic, MicOff, PhoneOff, Headphones } from 'lucide-react';
import type { VoiceChatController } from '../utils/useVoiceChat.js';

interface VoiceControlsProps {
  voice: VoiceChatController;
  compact?: boolean;
}

export function VoiceControls({ voice, compact = false }: VoiceControlsProps) {
  const peerCount = voice.voicePeers.length;

  if (!voice.joined) {
    return (
      <button
        onClick={() => void voice.joinVoice()}
        disabled={voice.joining}
        className={`flex items-center gap-1.5 rounded-xl border border-[#4ade80]/45 bg-[#22c55e]/15 hover:bg-[#22c55e]/25 text-[#bbf7d0] font-bold transition cursor-pointer disabled:opacity-60 shrink-0 ${
          compact ? 'px-2 py-1.5 text-[11px]' : 'px-3 py-1.5 text-xs'
        }`}
        title="Join live peer-to-peer voice chat"
      >
        <Headphones className="w-3.5 h-3.5" />
        <span className={compact ? 'hidden sm:inline' : ''}>
          {voice.joining ? 'Joining...' : 'Voice'}
        </span>
        {peerCount > 0 && (
          <span className="px-1.5 py-0.2 rounded-full bg-[#22c55e] text-[#052e16] text-[10px] font-extrabold">
            {peerCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1 shrink-0">
      <button
        onClick={voice.toggleMute}
        className={`flex items-center gap-1 rounded-xl border font-bold transition cursor-pointer ${
          compact ? 'px-2 py-1.5 text-[11px]' : 'px-2.5 py-1.5 text-xs'
        } ${
          voice.muted
            ? 'bg-[#ef4444]/20 border-[#f87171]/60 text-[#fecaca]'
            : 'bg-[#22c55e]/25 border-[#4ade80] text-[#dcfce7]'
        }`}
        title={voice.muted ? 'Unmute microphone' : 'Mute microphone'}
      >
        {voice.muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        <span className={compact ? 'hidden md:inline' : ''}>
          {voice.muted ? 'Muted' : 'Live'}
        </span>
      </button>
      <button
        onClick={voice.leaveVoice}
        className="p-1.5 rounded-xl bg-white/8 hover:bg-red-500/25 border border-white/15 hover:border-red-400/50 text-[#fdf6e7]/80 hover:text-red-200 transition cursor-pointer"
        title="Leave voice chat"
      >
        <PhoneOff className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
