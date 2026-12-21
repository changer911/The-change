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
  video?: boolean;
}

interface UseCallOptions {
  profileId: string | null;
  profileName: string;
  profileAvatar?: string | null;
  isDnd: boolean;
  voice: VoiceChannelApi;
}

interface RingMessage {
  type: 'ring' | 'accept' | 'reject' | 'end' | 'busy' | 'dnd';
  from: string;
  to: string;
  roomId: string;
  peerName?: string;
  peerAvatar?: string | null;
  callChannelId?: string;
  video?: boolean;
}

type PeerChannel = {
  ch: ReturnType<typeof supabase.channel>;
  subscribed: boolean;
  queue: RingMessage[];
};

const CALL_END_DELAY_MS = 1500;
const CALL_RING_TIMEOUT_MS = 40_000;
const PEER_LEAVE_GRACE_MS = 3_500;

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
    if (ringtoneCtx.state === 'suspended') ringtoneCtx.resume().catch(() => {});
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

function callChannelIdFor(a: string, b: string): string {
  return `call-${[a, b].sort().join('-')}`;
}

export function useCall({
  profileId,
  profileName,
  profileAvatar = null,
  isDnd,
  voice,
}: UseCallOptions) {
  const [callState, setCallState] = useState<CallState>('idle');
  const [callInfo, setCallInfo] = useState<CallInfo | null>(null);
  const [callDuration, setCallDuration] = useState(0);
  const [callError, setCallError] = useState<string | null>(null);
  const [callExpanded, setCallExpanded] = useState(false);

  const callStateRef = useRef<CallState>('idle');
  callStateRef.current = callState;
  const callInfoRef = useRef<CallInfo | null>(null);
  callInfoRef.current = callInfo;
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const isDndRef = useRef(isDnd);
  isDndRef.current = isDnd;
  const profileAvatarRef = useRef(profileAvatar);
  profileAvatarRef.current = profileAvatar;

  const outgoingChannelsRef = useRef<Map<string, PeerChannel>>(new Map());
  const pendingChannelIdRef = useRef<string | null>(null);
  const peerJoinedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endDelayTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peerLeaveGraceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearRingTimeout = useCallback(() => {
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
  }, []);

  const clearPeerLeaveGrace = useCallback(() => {
    if (peerLeaveGraceRef.current) {
      clearTimeout(peerLeaveGraceRef.current);
      peerLeaveGraceRef.current = null;
    }
  }, []);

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

  const cleanupOutgoingChannels = useCallback(() => {
    for (const [id, entry] of outgoingChannelsRef.current) {
      supabase.removeChannel(entry.ch);
      outgoingChannelsRef.current.delete(id);
    }
  }, []);

  const sendToPeer = useCallback((peerId: string, msg: RingMessage) => {
    let entry = outgoingChannelsRef.current.get(peerId);
    if (!entry) {
      const ch = supabase.channel(`incoming-calls-${peerId}`, {
        config: { broadcast: { self: false } },
      });
      entry = { ch, subscribed: false, queue: [] };
      outgoingChannelsRef.current.set(peerId, entry);
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          const e = outgoingChannelsRef.current.get(peerId);
          if (!e) return;
          e.subscribed = true;
          for (const queued of e.queue) {
            void e.ch.send({ type: 'broadcast', event: 'signal', payload: queued });
          }
          e.queue = [];
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          outgoingChannelsRef.current.delete(peerId);
        }
      });
    }
    if (entry.subscribed) {
      void entry.ch.send({ type: 'broadcast', event: 'signal', payload: msg });
    } else {
      entry.queue.push(msg);
    }
  }, []);

  const hangUp = useCallback(() => {
    clearRingTimeout();
    clearPeerLeaveGrace();
    if (endDelayTimeoutRef.current) {
      clearTimeout(endDelayTimeoutRef.current);
      endDelayTimeoutRef.current = null;
    }
    stopRingtone();
    stopTimer();
    voiceRef.current.leaveVoice();
    peerJoinedRef.current = false;
    pendingChannelIdRef.current = null;
    setCallDuration(0);
    setCallInfo(null);
    setCallState('idle');
    setCallExpanded(false);
  }, [clearRingTimeout, clearPeerLeaveGrace, stopTimer]);

  const peerLeft = useCallback(
    (reason?: string) => {
      clearRingTimeout();
      clearPeerLeaveGrace();
      stopRingtone();
      stopTimer();
      voiceRef.current.leaveVoice();
      peerJoinedRef.current = false;
      pendingChannelIdRef.current = null;
      if (reason) setCallError(reason);
      setCallState('ended');
      setCallExpanded(false);
      if (endDelayTimeoutRef.current) clearTimeout(endDelayTimeoutRef.current);
      endDelayTimeoutRef.current = setTimeout(hangUp, CALL_END_DELAY_MS);
    },
    [clearRingTimeout, clearPeerLeaveGrace, stopTimer, hangUp],
  );

  const startCall = useCallback(
    async (
      roomId: string,
      peerId: string,
      peerName: string,
      peerAvatar: string | null,
      options?: { video?: boolean },
    ) => {
      const voiceNow = voiceRef.current;
      if (!profileId || !peerId || peerId === profileId) return;
      if (callStateRef.current !== 'idle' || voiceNow.connected || voiceNow.connecting) {
        setCallError('Already in a voice channel or call.');
        return;
      }

      const startWithVideo = Boolean(options?.video);
      setCallError(null);

      // Block calling users who are currently in Do Not Disturb mode
      const { data: peerProfile } = await supabase
        .from('profiles')
        .select('status')
        .eq('id', peerId)
        .maybeSingle();
      if (peerProfile?.status === 'dnd') {
        setCallError(`${peerName} is in Do Not Disturb mode and cannot be called right now.`);
        return;
      }

      const chId = callChannelIdFor(profileId, peerId);
      pendingChannelIdRef.current = chId;
      peerJoinedRef.current = false;
      setCallInfo({
        roomId,
        peerId,
        peerName,
        peerAvatar,
        isInitiator: true,
        video: startWithVideo,
      });
      setCallState('calling');
      setCallExpanded(startWithVideo);

      const joined = await voiceNow.joinVoice(chId, {
        allowListenOnlyFallback: true,
        startWithVideo,
      });
      if (!joined) {
        setCallError('Could not start call session.');
        hangUp();
        return;
      }

      sendToPeer(peerId, {
        type: 'ring',
        from: profileId,
        to: peerId,
        roomId,
        peerName: profileName,
        peerAvatar: profileAvatarRef.current ?? null,
        callChannelId: chId,
        video: startWithVideo,
      });

      clearRingTimeout();
      ringTimeoutRef.current = setTimeout(() => {
        if (callStateRef.current === 'calling') {
          sendToPeer(peerId, { type: 'end', from: profileId, to: peerId, roomId });
          peerLeft('No answer');
        }
      }, CALL_RING_TIMEOUT_MS);
    },
    [profileId, profileName, hangUp, sendToPeer, clearRingTimeout, peerLeft],
  );

  const acceptCall = useCallback(
    async (options?: { video?: boolean }) => {
      const info = callInfoRef.current;
      const chId = pendingChannelIdRef.current;
      if (!profileId || !info || !chId) return;
      const startWithVideo = options?.video ?? Boolean(info.video);
      stopRingtone();
      clearRingTimeout();
      setCallError(null);

      const joined = await voiceRef.current.joinVoice(chId, {
        allowListenOnlyFallback: true,
        startWithVideo,
      });
      if (!joined) {
        sendToPeer(info.peerId, { type: 'reject', from: profileId, to: info.peerId, roomId: info.roomId });
        setCallError('Unable to join call audio.');
        hangUp();
        return;
      }

      sendToPeer(info.peerId, {
        type: 'accept',
        from: profileId,
        to: info.peerId,
        roomId: info.roomId,
        callChannelId: chId,
        video: startWithVideo,
      });
      setCallState('connected');
      if (startWithVideo) setCallExpanded(true);
      startTimer();
    },
    [profileId, clearRingTimeout, sendToPeer, hangUp, startTimer],
  );

  const rejectCall = useCallback(() => {
    const info = callInfoRef.current;
    if (info && profileId) {
      sendToPeer(info.peerId, { type: 'reject', from: profileId, to: info.peerId, roomId: info.roomId });
    }
    hangUp();
  }, [profileId, sendToPeer, hangUp]);

  const endCall = useCallback(() => {
    const info = callInfoRef.current;
    if (info && profileId) {
      sendToPeer(info.peerId, { type: 'end', from: profileId, to: info.peerId, roomId: info.roomId });
    }
    hangUp();
  }, [profileId, sendToPeer, hangUp]);

  const clearCallError = useCallback(() => setCallError(null), []);

  // Auto-expand Meet stage if remote video/screen or local video/screen activates during a connected call
  useEffect(() => {
    if (callState !== 'connected') return;
    if (
      voice.remoteScreens.size > 0 ||
      voice.remoteCameras.size > 0 ||
      voice.screenSharing ||
      voice.cameraEnabled
    ) {
      setCallExpanded(true);
    }
  }, [
    callState,
    voice.remoteScreens.size,
    voice.remoteCameras.size,
    voice.screenSharing,
    voice.cameraEnabled,
  ]);

  // Re-sync call status with voice presence participants (with grace period against brief presence flickers)
  useEffect(() => {
    const info = callInfo;
    if (!info) return;
    const peerHere = voice.participants.some((p) => p.userId === info.peerId);
    if (peerHere) {
      peerJoinedRef.current = true;
      clearPeerLeaveGrace();
      if (callState === 'calling') {
        clearRingTimeout();
        setCallState('connected');
        startTimer();
      }
      return;
    }

    if (callState === 'connected' && peerJoinedRef.current && !peerLeaveGraceRef.current) {
      peerLeaveGraceRef.current = setTimeout(() => {
        peerLeaveGraceRef.current = null;
        if (
          callStateRef.current === 'connected' &&
          !voiceRef.current.participants.some((p) => p.userId === info.peerId)
        ) {
          peerLeft();
        }
      }, PEER_LEAVE_GRACE_MS);
    }
  }, [voice.participants, callInfo, callState, startTimer, peerLeft, clearRingTimeout, clearPeerLeaveGrace]);

  // Subscribe to incoming call signaling channel
  useEffect(() => {
    if (!profileId) return;

    const incomingChannel = supabase.channel(`incoming-calls-${profileId}`, {
      config: { broadcast: { self: false } },
    });

    incomingChannel.on('broadcast', { event: 'signal' }, ({ payload }: { payload: RingMessage }) => {
      if (!payload || payload.to !== profileId || payload.from === profileId) return;

      if (payload.type === 'ring') {
        const voiceNow = voiceRef.current;
        if (callStateRef.current !== 'idle' || voiceNow.connected || voiceNow.connecting) {
          sendToPeer(payload.from, { type: 'busy', from: profileId, to: payload.from, roomId: payload.roomId });
          return;
        }
        if (isDndRef.current) {
          sendToPeer(payload.from, { type: 'dnd', from: profileId, to: payload.from, roomId: payload.roomId });
          return;
        }
        pendingChannelIdRef.current = payload.callChannelId || callChannelIdFor(payload.from, profileId);
        peerJoinedRef.current = false;
        setCallError(null);
        setCallInfo({
          roomId: payload.roomId,
          peerId: payload.from,
          peerName: payload.peerName || 'Unknown',
          peerAvatar: payload.peerAvatar ?? null,
          isInitiator: false,
          video: Boolean(payload.video),
        });
        setCallState('incoming');
        startRingtone();

        if (!payload.peerAvatar) {
          void supabase
            .from('profiles')
            .select('avatar_url, display_name, username')
            .eq('id', payload.from)
            .maybeSingle()
            .then(({ data }) => {
              if (!data) return;
              setCallInfo((prev) =>
                prev && prev.peerId === payload.from
                  ? {
                      ...prev,
                      peerAvatar: prev.peerAvatar ?? data.avatar_url ?? null,
                      peerName:
                        prev.peerName === 'Unknown'
                          ? data.display_name || data.username
                          : prev.peerName,
                    }
                  : prev,
              );
            });
        }
        return;
      }

      const info = callInfoRef.current;
      if (!info || info.peerId !== payload.from || callStateRef.current === 'idle') return;

      if (payload.type === 'accept' && callStateRef.current === 'calling') {
        clearRingTimeout();
        setCallState('connected');
        startTimer();
        return;
      }

      if (payload.type === 'busy') {
        peerLeft(`${info.peerName} is on another call`);
        return;
      }

      if (payload.type === 'dnd') {
        peerLeft(`${info.peerName} is in Do Not Disturb mode and cannot be called right now.`);
        return;
      }

      if (payload.type === 'reject') {
        peerLeft(`${info.peerName} declined the call`);
        return;
      }

      if (payload.type === 'end') {
        peerLeft();
      }
    });

    incomingChannel.subscribe();
    return () => {
      supabase.removeChannel(incomingChannel);
      cleanupOutgoingChannels();
    };
  }, [profileId, peerLeft, sendToPeer, clearRingTimeout, startTimer, cleanupOutgoingChannels]);

  useEffect(() => {
    return () => {
      clearRingTimeout();
      clearPeerLeaveGrace();
      if (endDelayTimeoutRef.current) clearTimeout(endDelayTimeoutRef.current);
      stopRingtone();
      stopTimer();
      cleanupOutgoingChannels();
    };
  }, [clearRingTimeout, clearPeerLeaveGrace, stopTimer, cleanupOutgoingChannels]);

  return {
    callState,
    callInfo,
    callDuration,
    callError,
    callExpanded,
    setCallExpanded,
    clearCallError,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
  };
}
