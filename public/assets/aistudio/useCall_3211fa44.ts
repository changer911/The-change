import { useState, useRef, useCallback, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import type { VoiceChannelApi } from '@/hooks/useVoiceChannel';

export type CallState = 'idle' | 'calling' | 'incoming' | 'connected' | 'ended';

export interface CallInfo {
  roomId: string;
  peerId: string;
  peerName: string;
  peerAvatar: string | null;
  isInitiator: boolean;
}

interface UseCallOptions {
  profileId: string | null;
  profileName: string;
  isDnd: boolean;
  voice: VoiceChannelApi;
}

interface RingMessage {
  type: 'ring' | 'reject' | 'end' | 'busy';
  from: string;
  to: string;
  roomId: string;
  peerName?: string;
  callChannelId?: string;
}

type PeerChannel = {
  ch: ReturnType<typeof supabase.channel>;
  subscribed: boolean;
  queue: RingMessage[];
};

const CALL_END_DELAY_MS = 1500;

let ringtoneCtx: AudioContext | null = null;
let ringtoneInterval: ReturnType<typeof setInterval> | null = null;

function startRingtone() {
  stopRingtone();
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ringtoneCtx = new AudioCtx();
  } catch {
    return;
  }
  const playTone = () => {
    if (!ringtoneCtx) return;
    if (ringtoneCtx.state === 'suspended') ringtoneCtx.resume();
    for (const freq of [440, 550]) {
      const osc = ringtoneCtx.createOscillator();
      const gain = ringtoneCtx.createGain();
      osc.connect(gain);
      gain.connect(ringtoneCtx.destination);
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ringtoneCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.15, ringtoneCtx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ringtoneCtx.currentTime + 0.4);
      osc.start(ringtoneCtx.currentTime);
      osc.stop(ringtoneCtx.currentTime + 0.4);
    }
  };
  playTone();
  ringtoneInterval = setInterval(playTone, 2000);
}

function stopRingtone() {
  if (ringtoneInterval) {
    clearInterval(ringtoneInterval);
    ringtoneInterval = null;
  }
  if (ringtoneCtx) {
    ringtoneCtx.close().catch(() => {});
    ringtoneCtx = null;
  }
}

const peerChannels = new Map<string, PeerChannel>();

function sendToPeer(peerId: string, msg: RingMessage) {
  let entry = peerChannels.get(peerId);
  if (!entry) {
    const ch = supabase.channel(`incoming-calls-${peerId}`, {
      config: { broadcast: { self: false } },
    });
    entry = { ch, subscribed: false, queue: [] };
    peerChannels.set(peerId, entry);
    ch.subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      const e = peerChannels.get(peerId);
      if (!e) return;
      e.subscribed = true;
      for (const queued of e.queue) {
        e.ch.send({ type: 'broadcast', event: 'signal', payload: queued });
      }
      e.queue = [];
    });
  }
  if (entry.subscribed) {
    entry.ch.send({ type: 'broadcast', event: 'signal', payload: msg });
  } else {
    entry.queue.push(msg);
  }
}

function cleanupPeerChannels() {
  for (const [id, entry] of peerChannels) {
    supabase.removeChannel(entry.ch);
    peerChannels.delete(id);
  }
}

function callChannelIdFor(a: string, b: string): string {
  return `call-${[a, b].sort().join('-')}`;
}

export function useCall({ profileId, profileName, isDnd, voice }: UseCallOptions) {
  const [callState, setCallState] = useState<CallState>('idle');
  const [callInfo, setCallInfo] = useState<CallInfo | null>(null);
  const [callDuration, setCallDuration] = useState(0);

  const callStateRef = useRef<CallState>('idle');
  callStateRef.current = callState;
  const callInfoRef = useRef<CallInfo | null>(null);
  callInfoRef.current = callInfo;
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const pendingChannelIdRef = useRef<string | null>(null);
  const peerJoinedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    setCallDuration(0);
    timerRef.current = setInterval(() => setCallDuration((d) => d + 1), 1000);
  }, [stopTimer]);

  const hangUp = useCallback(() => {
    stopRingtone();
    stopTimer();
    voiceRef.current.leaveVoice();
    peerJoinedRef.current = false;
    pendingChannelIdRef.current = null;
    setCallDuration(0);
    setCallInfo(null);
    setCallState('idle');
  }, [stopTimer]);

  const peerLeft = useCallback(() => {
    stopRingtone();
    stopTimer();
    voiceRef.current.leaveVoice();
    peerJoinedRef.current = false;
    pendingChannelIdRef.current = null;
    setCallState('ended');
    setTimeout(hangUp, CALL_END_DELAY_MS);
  }, [stopTimer, hangUp]);

  const startCall = useCallback(
    async (roomId: string, peerId: string, peerName: string, peerAvatar: string | null) => {
      const voiceNow = voiceRef.current;
      if (!profileId || callStateRef.current !== 'idle' || voiceNow.connected || voiceNow.connecting) return;

      const chId = callChannelIdFor(profileId, peerId);
      pendingChannelIdRef.current = chId;
      setCallInfo({ roomId, peerId, peerName, peerAvatar, isInitiator: true });
      setCallState('calling');

      const joined = await voiceNow.joinVoice(chId);
      if (!joined) {
        hangUp();
        return;
      }
      sendToPeer(peerId, {
        type: 'ring',
        from: profileId,
        to: peerId,
        roomId,
        peerName: profileName,
        callChannelId: chId,
      });
    },
    [profileId, profileName, hangUp],
  );

  const acceptCall = useCallback(async () => {
    const info = callInfoRef.current;
    const chId = pendingChannelIdRef.current;
    if (!profileId || !info || !chId) return;
    stopRingtone();

    const joined = await voiceRef.current.joinVoice(chId);
    if (!joined) {
      sendToPeer(info.peerId, { type: 'reject', from: profileId, to: info.peerId, roomId: info.roomId });
      hangUp();
      return;
    }
    setCallState('connected');
    startTimer();
  }, [profileId, hangUp, startTimer]);

  const rejectCall = useCallback(() => {
    const info = callInfoRef.current;
    if (info && profileId) {
      sendToPeer(info.peerId, { type: 'reject', from: profileId, to: info.peerId, roomId: info.roomId });
    }
    hangUp();
  }, [profileId, hangUp]);

  const endCall = useCallback(() => {
    const info = callInfoRef.current;
    if (info && profileId) {
      sendToPeer(info.peerId, { type: 'end', from: profileId, to: info.peerId, roomId: info.roomId });
    }
    hangUp();
  }, [profileId, hangUp]);

  useEffect(() => {
    const info = callInfo;
    if (!info) return;
    const peerHere = voice.participants.some((p) => p.userId === info.peerId);
    if (peerHere) peerJoinedRef.current = true;
    if (callState === 'calling' && peerHere) {
      setCallState('connected');
      startTimer();
    } else if (callState === 'connected' && peerJoinedRef.current && !peerHere) {
      peerLeft();
    }
  }, [voice.participants, callInfo, callState, startTimer, peerLeft]);

  useEffect(() => {
    if (!profileId) return;

    const incomingChannel = supabase.channel(`incoming-calls-${profileId}`, {
      config: { broadcast: { self: false } },
    });

    incomingChannel.on('broadcast', { event: 'signal' }, ({ payload }: { payload: RingMessage }) => {
      if (payload.to !== profileId || payload.from === profileId) return;

      if (payload.type === 'ring') {
        const voiceNow = voiceRef.current;
        if (callStateRef.current !== 'idle' || voiceNow.connected || voiceNow.connecting) {
          sendToPeer(payload.from, { type: 'busy', from: profileId, to: payload.from, roomId: payload.roomId });
          return;
        }
        if (isDnd) {
          sendToPeer(payload.from, { type: 'reject', from: profileId, to: payload.from, roomId: payload.roomId });
          return;
        }
        pendingChannelIdRef.current = callChannelIdFor(payload.from, profileId);
        setCallInfo({
          roomId: payload.roomId,
          peerId: payload.from,
          peerName: payload.peerName || 'Unknown',
          peerAvatar: null,
          isInitiator: false,
        });
        setCallState('incoming');
        startRingtone();
        return;
      }

      const info = callInfoRef.current;
      if (!info || info.peerId !== payload.from || callStateRef.current === 'idle') return;
      peerLeft();
    });

    incomingChannel.subscribe();
    return () => {
      supabase.removeChannel(incomingChannel);
    };
  }, [profileId, isDnd, peerLeft]);

  useEffect(() => {
    return () => {
      stopRingtone();
      stopTimer();
      cleanupPeerChannels();
    };
  }, [stopTimer]);

  return {
    callState,
    callInfo,
    callDuration,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
  };
}
