import { useState, useRef, useCallback, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

export interface VoiceParticipant {
  userId: string;
  username: string;
  avatarUrl: string | null;
  muted: boolean;
  speaking: boolean;
  screenSharing: boolean;
}

interface UseVoiceChannelOptions {
  profileId: string | null;
  profileName: string;
  profileAvatar: string | null;
}

interface VoiceSignalMessage {
  type: 'offer' | 'answer' | 'ice' | 'screen-start' | 'screen-stop';
  from: string;
  to: string;
  channelId: string;
  payload?: unknown;
}

export interface VoiceOccupant {
  userId: string;
  username: string;
  avatarUrl: string | null;
}

interface VoiceStatusMeta {
  channelId: string;
  username: string;
  avatarUrl: string | null;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  {
    urls: 'turn:openrelay.metered.ca:80',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

export function useVoiceChannel({ profileId, profileName, profileAvatar }: UseVoiceChannelOptions) {
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [participants, setParticipants] = useState<VoiceParticipant[]>([]);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [screenSharing, setScreenSharing] = useState(false);
  const [remoteScreens, setRemoteScreens] = useState<Map<string, MediaStream>>(new Map());
  const [occupancy, setOccupancy] = useState<Record<string, VoiceOccupant[]>>({});

  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const remoteScreensRef = useRef<Map<string, MediaStream>>(new Map());
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenSendersRef = useRef<Map<string, RTCRtpSender>>(new Map());
  const channelIdRef = useRef<string | null>(null);
  const signalChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const presenceChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const speakingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const renegotiatingRef = useRef<Set<string>>(new Set());
  const participantsRef = useRef<VoiceParticipant[]>([]);
  const statusChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const updateRemoteScreens = useCallback(() => {
    setRemoteScreens(new Map(remoteScreensRef.current));
  }, []);

  const cleanupPeer = useCallback((peerId: string) => {
    const pc = pcsRef.current.get(peerId);
    if (pc) {
      pc.close();
      pcsRef.current.delete(peerId);
    }
    pendingIceRef.current.delete(peerId);
    remoteStreamsRef.current.delete(peerId);
    remoteScreensRef.current.delete(peerId);
    screenSendersRef.current.delete(peerId);
    renegotiatingRef.current.delete(peerId);
    setParticipants((prev) => {
      const next = prev.filter((p) => p.userId !== peerId);
      participantsRef.current = next;
      return next;
    });
    updateRemoteScreens();
  }, [updateRemoteScreens]);

  const cleanupAll = useCallback(() => {
    pcsRef.current.forEach((pc) => pc.close());
    pcsRef.current.clear();
    remoteStreamsRef.current.clear();
    remoteScreensRef.current.clear();
    screenSendersRef.current.clear();
    renegotiatingRef.current.clear();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (speakingIntervalRef.current) {
      clearInterval(speakingIntervalRef.current);
      speakingIntervalRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    pendingIceRef.current.clear();
    if (signalChannelRef.current) {
      supabase.removeChannel(signalChannelRef.current);
      signalChannelRef.current = null;
    }
    statusChannelRef.current?.untrack().catch(() => {});
    if (presenceChannelRef.current) {
      const ch = presenceChannelRef.current;
      ch.untrack().catch(() => {});
      supabase.removeChannel(ch);
      presenceChannelRef.current = null;
    }
    setParticipants([]);
    participantsRef.current = [];
    setRemoteScreens(new Map());
    setConnected(false);
    setConnecting(false);
    setMuted(false);
    setScreenSharing(false);
    setChannelId(null);
    channelIdRef.current = null;
  }, []);

  const sendSignal = useCallback((to: string, msg: Omit<VoiceSignalMessage, 'from' | 'to'>) => {
    if (!profileId) return;
    const ch = signalChannelRef.current;
    if (!ch) return;
    ch.send({
      type: 'broadcast',
      event: 'signal',
      payload: { ...msg, from: profileId, to } as VoiceSignalMessage,
    });
  }, [profileId]);

  const renegotiateWithPeer = useCallback(async (peerId: string, chId: string) => {
    const pc = pcsRef.current.get(peerId);
    if (!pc || renegotiatingRef.current.has(peerId)) return;
    renegotiatingRef.current.add(peerId);
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendSignal(peerId, { type: 'offer', channelId: chId, payload: offer });
    } catch (e) {
      console.error('Voice renegotiation failed:', e);
    } finally {
      renegotiatingRef.current.delete(peerId);
    }
  }, [sendSignal]);

  const createPeerConnection = useCallback(
    (peerId: string, chId: string): RTCPeerConnection => {
      const existing = pcsRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      pc.ontrack = (event) => {
        const stream = event.streams[0] || new MediaStream([event.track]);
        if (event.track.kind === 'video') {
          remoteScreensRef.current.set(peerId, stream);
          updateRemoteScreens();
        } else {
          remoteStreamsRef.current.set(peerId, stream);
          const audio = document.getElementById(`voice-audio-${peerId}`) as HTMLAudioElement | null;
          if (audio) {
            audio.srcObject = stream;
            audio.play().catch(() => {});
          } else {
            const newAudio = document.createElement('audio');
            newAudio.id = `voice-audio-${peerId}`;
            newAudio.autoplay = true;
            newAudio.srcObject = stream;
            document.body.appendChild(newAudio);
          }
        }
        event.track.onended = () => {
          if (event.track.kind === 'video') {
            remoteScreensRef.current.delete(peerId);
            updateRemoteScreens();
          }
        };
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && profileId) {
          const signalCh = signalChannelRef.current;
          if (signalCh) {
            signalCh.send({
              type: 'broadcast',
              event: 'signal',
              payload: {
                type: 'ice',
                from: profileId,
                to: peerId,
                channelId: chId,
                payload: event.candidate.toJSON(),
              } as VoiceSignalMessage,
            });
          }
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
          cleanupPeer(peerId);
        }
      };

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pcsRef.current.set(peerId, pc);
      return pc;
    },
    [profileId, cleanupPeer, updateRemoteScreens],
  );

  const joinVoice = useCallback(async (chId: string) => {
    if (!profileId || connected || connecting) return false;
    setError(null);
    setConnecting(true);
    channelIdRef.current = chId;

    let localStream: MediaStream | null = null;
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      localStreamRef.current = localStream;
    } catch {
      setError('Could not access microphone. Please allow microphone permissions.');
      setConnecting(false);
      return false;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioContextRef.current = new AudioCtx();
      const source = audioContextRef.current.createMediaStreamSource(localStream);
      const analyser = audioContextRef.current.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      speakingIntervalRef.current = setInterval(() => {
        if (!analyserRef.current) return;
        const data = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(data);
        const avg = data.reduce((sum, v) => sum + v, 0) / data.length;
        setParticipants((prev) =>
          prev.map((p) => (p.userId === profileId ? { ...p, speaking: avg > 20 && !p.muted } : p)),
        );
      }, 200);
    } catch {
      // Audio analysis optional
    }

    const signalCh = supabase.channel(`voice-signal-${chId}`, {
      config: { broadcast: { self: false } },
    });

    signalCh.on('broadcast', { event: 'signal' }, ({ payload }: { payload: VoiceSignalMessage }) => {
      if (payload.to !== profileId || payload.from === profileId || payload.channelId !== chId) return;

      if (payload.type === 'screen-start' || payload.type === 'screen-stop') {
        setParticipants((prev) =>
          prev.map((p) =>
            p.userId === payload.from ? { ...p, screenSharing: payload.type === 'screen-start' } : p,
          ),
        );
        if (payload.type === 'screen-stop') {
          remoteScreensRef.current.delete(payload.from);
          updateRemoteScreens();
        }
        return;
      }

      const pc = createPeerConnection(payload.from, chId);

      if (payload.type === 'offer') {
        pc.setRemoteDescription(new RTCSessionDescription(payload.payload as RTCSessionDescriptionInit))
          .then(async () => {
            const pending = pendingIceRef.current.get(payload.from);
            if (pending) {
              for (const cand of pending) {
                pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
              pendingIceRef.current.delete(payload.from);
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendSignal(payload.from, {
              type: 'answer',
              channelId: chId,
              payload: answer,
            });
          })
          .catch((e) => console.error('Voice offer handling failed:', e));
      } else if (payload.type === 'answer') {
        pc.setRemoteDescription(new RTCSessionDescription(payload.payload as RTCSessionDescriptionInit))
          .then(() => {
            const pending = pendingIceRef.current.get(payload.from);
            if (pending) {
              for (const cand of pending) {
                pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
              pendingIceRef.current.delete(payload.from);
            }
          })
          .catch((e) => console.error('Voice answer handling failed:', e));
      } else if (payload.type === 'ice') {
        if (pc.remoteDescription) {
          pc.addIceCandidate(new RTCIceCandidate(payload.payload as RTCIceCandidateInit))
            .catch((e) => console.error('Voice ICE add failed:', e));
        } else {
          const pending = pendingIceRef.current.get(payload.from) || [];
          pending.push(payload.payload as RTCIceCandidateInit);
          pendingIceRef.current.set(payload.from, pending);
        }
      }
    });

    signalCh.subscribe();
    signalChannelRef.current = signalCh;

    const presenceCh = supabase.channel(`voice-presence-${chId}`, {
      config: { presence: { key: profileId } },
    });

    presenceCh.on('presence', { event: 'sync' }, () => {
      const state = presenceCh.presenceState() as Record<string, { username: string; avatarUrl: string | null; muted: boolean; screenSharing?: boolean }[]>;
      const next: VoiceParticipant[] = [];
      Object.entries(state).forEach(([userId, metas]) => {
        if (metas.length > 0) {
          const existing = participantsRef.current.find((p) => p.userId === userId);
          next.push({
            userId,
            username: metas[0].username,
            avatarUrl: metas[0].avatarUrl ?? null,
            muted: metas[0].muted ?? false,
            speaking: existing?.speaking ?? false,
            screenSharing: metas[0].screenSharing ?? false,
          });
        }
      });
      setParticipants(next);
      participantsRef.current = next;

      const peerIds = Object.keys(state).filter((id) => id !== profileId);
      peerIds.forEach((peerId) => {
        if (!pcsRef.current.has(peerId)) {
          const pc = createPeerConnection(peerId, chId);
          if (profileId < peerId) {
            pc.createOffer()
              .then(async (offer) => {
                await pc.setLocalDescription(offer);
                sendSignal(peerId, { type: 'offer', channelId: chId, payload: offer });
              })
              .catch((e) => console.error('Voice offer creation failed:', e));
          }
        }
      });

      const currentPeerIds = new Set(peerIds);
      pcsRef.current.forEach((_, peerId) => {
        if (!currentPeerIds.has(peerId)) {
          cleanupPeer(peerId);
        }
      });
    });

    presenceCh.on('presence', { event: 'leave' }, ({ key }) => {
      if (key && key !== profileId) {
        cleanupPeer(key);
      }
    });

    presenceCh.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await presenceCh.track({
          username: profileName,
          avatarUrl: profileAvatar,
          muted: false,
          screenSharing: false,
        });
        statusChannelRef.current?.track({ channelId: chId, username: profileName, avatarUrl: profileAvatar }).catch(() => {});
        setConnected(true);
        setConnecting(false);
      }
    });

    presenceChannelRef.current = presenceCh;
    setChannelId(chId);
    return true;
  }, [profileId, profileName, profileAvatar, connected, connecting, createPeerConnection, sendSignal, cleanupPeer, updateRemoteScreens]);

  const leaveVoice = useCallback(() => {
    cleanupAll();
  }, [cleanupAll]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const audioTrack = localStreamRef.current.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      const newMuted = !audioTrack.enabled;
      setMuted(newMuted);
      const ch = presenceChannelRef.current;
      if (ch) {
        ch.track({ username: profileName, avatarUrl: profileAvatar, muted: newMuted, screenSharing }).catch(() => {});
      }
      setParticipants((prev) => prev.map((p) => (p.userId === profileId ? { ...p, muted: newMuted } : p)));
    }
  }, [profileId, profileName, profileAvatar, screenSharing]);

  const toggleScreenShare = useCallback(async () => {
    if (!channelIdRef.current) return;

    if (screenSharing) {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      screenSendersRef.current.forEach((sender, peerId) => {
        const pc = pcsRef.current.get(peerId);
        if (pc && sender) {
          pc.removeTrack(sender);
        }
      });
      screenSendersRef.current.clear();
      setScreenSharing(false);

      const ch = presenceChannelRef.current;
      if (ch) {
        ch.track({ username: profileName, avatarUrl: profileAvatar, muted, screenSharing: false }).catch(() => {});
      }
      setParticipants((prev) => prev.map((p) => (p.userId === profileId ? { ...p, screenSharing: false } : p)));

      pcsRef.current.forEach((_, peerId) => {
        sendSignal(peerId, { type: 'screen-stop', channelId: channelIdRef.current! });
        renegotiateWithPeer(peerId, channelIdRef.current!);
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 15 },
        audio: false,
      });
      screenStreamRef.current = stream;
      const screenTrack = stream.getVideoTracks()[0];

      if (screenTrack) {
        screenTrack.onended = async () => {
          screenSendersRef.current.forEach((sender, peerId) => {
            const pc = pcsRef.current.get(peerId);
            if (pc && sender) {
              pc.removeTrack(sender);
            }
          });
          screenSendersRef.current.clear();
          screenStreamRef.current = null;
          setScreenSharing(false);

          const ch = presenceChannelRef.current;
          if (ch) {
            ch.track({ username: profileName, avatarUrl: profileAvatar, muted, screenSharing: false }).catch(() => {});
          }
          setParticipants((prev) => prev.map((p) => (p.userId === profileId ? { ...p, screenSharing: false } : p)));

          pcsRef.current.forEach((_, peerId) => {
            sendSignal(peerId, { type: 'screen-stop', channelId: channelIdRef.current! });
            renegotiateWithPeer(peerId, channelIdRef.current!);
          });
        };

        pcsRef.current.forEach((pc, peerId) => {
          const sender = pc.addTrack(screenTrack, stream);
          screenSendersRef.current.set(peerId, sender);
          sendSignal(peerId, { type: 'screen-start', channelId: channelIdRef.current! });
          renegotiateWithPeer(peerId, channelIdRef.current!);
        });
      }

      setScreenSharing(true);
      const ch = presenceChannelRef.current;
      if (ch) {
        ch.track({ username: profileName, avatarUrl: profileAvatar, muted, screenSharing: true }).catch(() => {});
      }
      setParticipants((prev) => prev.map((p) => (p.userId === profileId ? { ...p, screenSharing: true } : p)));
    } catch (e) {
      console.error('Voice screen share failed:', e);
      setScreenSharing(false);
    }
  }, [screenSharing, muted, profileName, profileAvatar, sendSignal, renegotiateWithPeer]);

  useEffect(() => {
    if (!profileId) return;
    const statusCh = supabase.channel('voice-status', {
      config: { presence: { key: profileId } },
    });

    statusCh.on('presence', { event: 'sync' }, () => {
      const state = statusCh.presenceState() as Record<string, VoiceStatusMeta[]>;
      const next: Record<string, VoiceOccupant[]> = {};
      Object.entries(state).forEach(([userId, metas]) => {
        const meta = metas[0];
        if (!meta) return;
        const list = next[meta.channelId] ?? [];
        list.push({ userId, username: meta.username, avatarUrl: meta.avatarUrl ?? null });
        next[meta.channelId] = list;
      });
      setOccupancy(next);
    });

    statusCh.subscribe();
    statusChannelRef.current = statusCh;
    return () => {
      statusChannelRef.current = null;
      supabase.removeChannel(statusCh);
    };
  }, [profileId]);

  useEffect(() => {
    return () => { cleanupAll(); };
  }, [cleanupAll]);

  return {
    connected,
    connecting,
    channelId,
    occupancy,
    participants,
    muted,
    error,
    screenSharing,
    remoteScreens,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleScreenShare,
  };
}

export type VoiceChannelApi = ReturnType<typeof useVoiceChannel>;
