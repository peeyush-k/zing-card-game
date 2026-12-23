import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMessage, VoiceSignalPayload } from '../engine/protocol.js';
import type { VoiceSignalHandlers } from './useOnlineRoom.js';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

// Optional TURN server env vars if configured in Render later
const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
if (env.VITE_TURN_URL) {
  ICE_SERVERS.push({
    urls: env.VITE_TURN_URL,
    username: env.VITE_TURN_USER,
    credential: env.VITE_TURN_PASS,
  });
}

export interface VoiceChatController {
  joined: boolean;
  joining: boolean;
  muted: boolean;
  error: string | null;
  voicePeers: string[];
  speakingIds: Set<string>;
  joinVoice: () => Promise<void>;
  leaveVoice: () => void;
  toggleMute: () => void;
  clearError: () => void;
}

interface UseVoiceChatParams {
  myId: string | null;
  roomCode: string | null;
  voicePeers: string[];
  send: (msg: ClientMessage) => Promise<void>;
  setVoiceHandlers: (handlers: VoiceSignalHandlers) => void;
}

export function useVoiceChat({
  myId,
  roomCode,
  voicePeers,
  send,
  setVoiceHandlers,
}: UseVoiceChatParams): VoiceChatController {
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speakingIds, setSpeakingIds] = useState<Set<string>>(() => new Set());

  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const analysersRef = useRef<Map<string, { ctx: AudioContext; analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> }>>(
    new Map()
  );
  const mutedRef = useRef(false);
  const joinedRef = useRef(false);
  const myIdRef = useRef<string | null>(myId);

  myIdRef.current = myId;
  mutedRef.current = muted;
  joinedRef.current = joined;

  const stopAnalyser = useCallback((peerId: string) => {
    const entry = analysersRef.current.get(peerId);
    if (entry) {
      void entry.ctx.close().catch(() => {});
      analysersRef.current.delete(peerId);
    }
  }, []);

  const attachAnalyser = useCallback((peerId: string, stream: MediaStream) => {
    stopAnalyser(peerId);
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      analysersRef.current.set(peerId, { ctx, analyser, data });
    } catch {
      // Ignore analyser errors gracefully
    }
  }, [stopAnalyser]);

  const closePeer = useCallback(
    (peerId: string) => {
      const pc = peersRef.current.get(peerId);
      if (pc) {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
        peersRef.current.delete(peerId);
      }
      const audio = audioElsRef.current.get(peerId);
      if (audio) {
        audio.pause();
        audio.srcObject = null;
        audio.remove();
        audioElsRef.current.delete(peerId);
      }
      pendingCandidatesRef.current.delete(peerId);
      stopAnalyser(peerId);
    },
    [stopAnalyser]
  );

  const cleanupAll = useCallback(() => {
    for (const peerId of Array.from(peersRef.current.keys())) {
      closePeer(peerId);
    }
    for (const id of Array.from(analysersRef.current.keys())) {
      stopAnalyser(id);
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setSpeakingIds(new Set());
  }, [closePeer, stopAnalyser]);

  const getOrCreatePeer = useCallback(
    (peerId: string): RTCPeerConnection => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      // Attach local mic tracks
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (evt) => {
        if (evt.candidate) {
          void send({
            type: 'voice_signal',
            toPlayerId: peerId,
            signal: { candidate: evt.candidate.toJSON() },
          });
        }
      };

      pc.ontrack = (evt) => {
        const [stream] = evt.streams;
        if (!stream) return;
        let audio = audioElsRef.current.get(peerId);
        if (!audio) {
          audio = document.createElement('audio');
          audio.autoplay = true;
          audio.setAttribute('playsinline', 'true');
          audio.style.display = 'none';
          document.body.appendChild(audio);
          audioElsRef.current.set(peerId, audio);
        }
        audio.srcObject = stream;
        void audio.play().catch(() => {});
        attachAnalyser(peerId, stream);
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          closePeer(peerId);
        }
      };

      peersRef.current.set(peerId, pc);
      return pc;
    },
    [send, attachAnalyser, closePeer]
  );

  // Register signaling callbacks with useOnlineRoom
  useEffect(() => {
    setVoiceHandlers({
      onSignal: async (fromPlayerId: string, signal: VoiceSignalPayload) => {
        if (!joinedRef.current || !localStreamRef.current) return;
        const pc = getOrCreatePeer(fromPlayerId);
        try {
          if (signal.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            // Flush any queued ICE candidates
            const queued = pendingCandidatesRef.current.get(fromPlayerId) ?? [];
            pendingCandidatesRef.current.delete(fromPlayerId);
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            }
            if (signal.sdp.type === 'offer') {
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await send({
                type: 'voice_signal',
                toPlayerId: fromPlayerId,
                signal: { sdp: pc.localDescription?.toJSON() },
              });
            }
          } else if (signal.candidate) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
            } else {
              const list = pendingCandidatesRef.current.get(fromPlayerId) ?? [];
              list.push(signal.candidate);
              pendingCandidatesRef.current.set(fromPlayerId, list);
            }
          }
        } catch {
          // Ignore transient negotiation race errors
        }
      },
      onPeerLeft: (peerId: string) => {
        closePeer(peerId);
      },
    });
  }, [setVoiceHandlers, getOrCreatePeer, closePeer, send]);

  // Connect to peers already in voice (deterministic initiator avoids offer glare)
  useEffect(() => {
    if (!joined || !myId) return;
    const remoteVoice = voicePeers.filter((id) => id !== myId);

    // Close connections for peers no longer in voice
    for (const pid of Array.from(peersRef.current.keys())) {
      if (!remoteVoice.includes(pid)) {
        closePeer(pid);
      }
    }

    // Create offers when myId > peerId (collision-free!)
    for (const pid of remoteVoice) {
      if (!peersRef.current.has(pid) && myId > pid) {
        const pc = getOrCreatePeer(pid);
        void (async () => {
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await send({
              type: 'voice_signal',
              toPlayerId: pid,
              signal: { sdp: pc.localDescription?.toJSON() },
            });
          } catch {
            // ignore offer error
          }
        })();
      }
    }
  }, [joined, myId, voicePeers, getOrCreatePeer, closePeer, send]);

  // Speaking volume level polling (lightweight, every 140ms)
  useEffect(() => {
    if (!joined) return;
    const timer = window.setInterval(() => {
      const next = new Set<string>();
      for (const [id, entry] of analysersRef.current.entries()) {
        if (id === myIdRef.current && mutedRef.current) continue;
        entry.analyser.getByteFrequencyData(entry.data);
        let sum = 0;
        for (let i = 0; i < entry.data.length; i++) sum += entry.data[i];
        const avg = sum / entry.data.length;
        if (avg > 14) next.add(id);
      }
      setSpeakingIds((prev) => {
        if (prev.size === next.size && Array.from(prev).every((x) => next.has(x))) return prev;
        return next;
      });
    }, 140);
    return () => window.clearInterval(timer);
  }, [joined]);

  // Tear down voice automatically when leaving the room
  useEffect(() => {
    if (!roomCode && joinedRef.current) {
      setJoined(false);
      setMuted(false);
      cleanupAll();
    }
  }, [roomCode, cleanupAll]);

  useEffect(() => {
    return () => {
      cleanupAll();
    };
  }, [cleanupAll]);

  const joinVoice = useCallback(async () => {
    if (joinedRef.current || joining) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Voice chat requires HTTPS or localhost.');
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      localStreamRef.current = stream;
      setMuted(false);
      mutedRef.current = false;
      setJoined(true);
      joinedRef.current = true;
      if (myIdRef.current) {
        attachAnalyser(myIdRef.current, stream);
      }
      await send({ type: 'voice_join' });
    } catch {
      setError('Microphone permission denied.');
    } finally {
      setJoining(false);
    }
  }, [joining, send, attachAnalyser]);

  const leaveVoice = useCallback(() => {
    if (!joinedRef.current) return;
    setJoined(false);
    joinedRef.current = false;
    setMuted(false);
    cleanupAll();
    void send({ type: 'voice_leave' });
  }, [cleanupAll, send]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = !next;
        });
      }
      return next;
    });
  }, []);

  return {
    joined,
    joining,
    muted,
    error,
    voicePeers,
    speakingIds,
    joinVoice,
    leaveVoice,
    toggleMute,
    clearError: () => setError(null),
  };
}
