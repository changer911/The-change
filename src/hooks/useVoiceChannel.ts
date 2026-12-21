import { useState, useRef, useCallback, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { clampVolume, classifyIncomingTrack, type VideoStreamKind } from '@/lib/meetLayout';

export interface VoiceParticipant {
  userId: string;
  username: string;
  avatarUrl: string | null;
  muted: boolean;
  cameraEnabled: boolean;
  speaking: boolean;
  screenSharing: boolean;
}

interface UseVoiceChannelOptions {
  profileId: string | null;
  profileName: string;
  profileAvatar: string | null;
}

interface VoiceSignalMessage {
  type:
    | 'offer'
    | 'answer'
    | 'ice'
    | 'screen-start'
    | 'screen-stop'
    | 'camera-start'
    | 'camera-stop'
    | 'stream-meta'
    | 'renegotiate';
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

interface PeerStreamMeta {
  streamKinds: Map<string, VideoStreamKind>;
  cameraStreamId?: string;
  screenStreamId?: string;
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

async function boostScreenVideoSender(sender: RTCRtpSender) {
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    params.encodings[0].maxBitrate = 3_500_000;
    params.encodings[0].maxFramerate = 30;
    (params as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference =
      'maintain-resolution';
    await sender.setParameters(params);
  } catch {
    // Some browsers disallow manual sender parameter tuning
  }
}

export function useVoiceChannel({ profileId, profileName, profileAvatar }: UseVoiceChannelOptions) {
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [participants, setParticipants] = useState<VoiceParticipant[]>([]);
  const [muted, setMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [screenSharing, setScreenSharing] = useState(false);
  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [localScreenHasAudio, setLocalScreenHasAudio] = useState(false);
  const [remoteScreens, setRemoteScreens] = useState<Map<string, MediaStream>>(new Map());
  const [remoteScreenAudioIds, setRemoteScreenAudioIds] = useState<Set<string>>(new Set());
  const [remoteCameras, setRemoteCameras] = useState<Map<string, MediaStream>>(new Map());
  const [screenAudioVolume, setScreenAudioVolumeState] = useState(1);
  const [screenAudioMuted, setScreenAudioMuted] = useState(false);
  const [voiceDuration, setVoiceDuration] = useState(0);
  const [occupancy, setOccupancy] = useState<Record<string, VoiceOccupant[]>>({});

  // Synchronized refs to avoid stale closures across async WebRTC callbacks
  const connectedRef = useRef(false);
  connectedRef.current = connected;
  const connectingRef = useRef(false);
  connectingRef.current = connecting;
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const cameraEnabledRef = useRef(false);
  cameraEnabledRef.current = cameraEnabled;
  const screenSharingRef = useRef(false);
  screenSharingRef.current = screenSharing;
  const profileNameRef = useRef(profileName);
  profileNameRef.current = profileName;
  const profileAvatarRef = useRef(profileAvatar);
  profileAvatarRef.current = profileAvatar;
  const screenAudioVolumeRef = useRef(1);
  screenAudioVolumeRef.current = screenAudioVolume;
  const screenAudioMutedRef = useRef(false);
  screenAudioMutedRef.current = screenAudioMuted;

  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const makingOfferRef = useRef<Set<string>>(new Set());
  const retryCountsRef = useRef<Map<string, number>>(new Map());
  const retryTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const remoteScreensRef = useRef<Map<string, MediaStream>>(new Map());
  const remoteScreenAudiosRef = useRef<Map<string, MediaStream>>(new Map());
  const remoteCamerasRef = useRef<Map<string, MediaStream>>(new Map());
  const peerMetaRef = useRef<Map<string, PeerStreamMeta>>(new Map());
  const cameraSendersRef = useRef<Map<string, RTCRtpSender>>(new Map());
  const screenSendersRef = useRef<Map<string, RTCRtpSender>>(new Map());
  const screenAudioSendersRef = useRef<Map<string, RTCRtpSender>>(new Map());
  const channelIdRef = useRef<string | null>(null);
  const signalChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const presenceChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const speakingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const participantsRef = useRef<VoiceParticipant[]>([]);
  const statusChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const getOrCreatePeerMeta = useCallback((peerId: string): PeerStreamMeta => {
    let meta = peerMetaRef.current.get(peerId);
    if (!meta) {
      meta = { streamKinds: new Map() };
      peerMetaRef.current.set(peerId, meta);
    }
    return meta;
  }, []);

  const syncRemoteMediaState = useCallback(() => {
    setRemoteScreens(new Map(remoteScreensRef.current));
    setRemoteCameras(new Map(remoteCamerasRef.current));
    setRemoteScreenAudioIds(new Set(remoteScreenAudiosRef.current.keys()));
  }, []);

  const removeAudioElement = useCallback((elementId: string) => {
    if (typeof document === 'undefined') return;
    const el = document.getElementById(elementId) as HTMLAudioElement | null;
    if (el) {
      el.pause();
      el.srcObject = null;
      el.remove();
    }
  }, []);

  const attachAudioElement = useCallback(
    (elementId: string, stream: MediaStream, volume = 1, isMuted = false) => {
      if (typeof document === 'undefined') return;
      let audio = document.getElementById(elementId) as HTMLAudioElement | null;
      if (!audio) {
        audio = document.createElement('audio');
        audio.id = elementId;
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        document.body.appendChild(audio);
      }
      audio.srcObject = stream;
      audio.volume = clampVolume(volume);
      audio.muted = isMuted;
      audio.play().catch(() => {});
    },
    [],
  );

  const setScreenAudioVolume = useCallback((vol: number) => {
    const clamped = clampVolume(vol);
    setScreenAudioVolumeState(clamped);
    screenAudioVolumeRef.current = clamped;
    if (clamped > 0 && screenAudioMutedRef.current) {
      setScreenAudioMuted(false);
      screenAudioMutedRef.current = false;
    }
    remoteScreenAudiosRef.current.forEach((_, peerId) => {
      const el = document.getElementById(`voice-screen-audio-${peerId}`) as HTMLAudioElement | null;
      if (el) {
        el.volume = clamped;
        el.muted = clamped === 0;
      }
    });
  }, []);

  const toggleScreenAudioMute = useCallback(() => {
    const nextMuted = !screenAudioMutedRef.current;
    screenAudioMutedRef.current = nextMuted;
    setScreenAudioMuted(nextMuted);
    remoteScreenAudiosRef.current.forEach((_, peerId) => {
      const el = document.getElementById(`voice-screen-audio-${peerId}`) as HTMLAudioElement | null;
      if (el) {
        el.muted = nextMuted;
        el.volume = screenAudioVolumeRef.current;
      }
    });
  }, []);

  const syncPresenceMeta = useCallback(() => {
    const ch = presenceChannelRef.current;
    if (!ch) return;
    ch.track({
      username: profileNameRef.current,
      avatarUrl: profileAvatarRef.current,
      muted: mutedRef.current,
      cameraEnabled: cameraEnabledRef.current,
      screenSharing: screenSharingRef.current,
    }).catch(() => {});
  }, []);

  const cleanupPeerConnection = useCallback(
    (peerId: string) => {
      const pc = pcsRef.current.get(peerId);
      if (pc) {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
        pcsRef.current.delete(peerId);
      }
      pendingIceRef.current.delete(peerId);
      makingOfferRef.current.delete(peerId);
      remoteStreamsRef.current.delete(peerId);
      remoteScreensRef.current.delete(peerId);
      remoteScreenAudiosRef.current.delete(peerId);
      remoteCamerasRef.current.delete(peerId);
      peerMetaRef.current.delete(peerId);
      cameraSendersRef.current.delete(peerId);
      screenSendersRef.current.delete(peerId);
      screenAudioSendersRef.current.delete(peerId);
      removeAudioElement(`voice-audio-${peerId}`);
      removeAudioElement(`voice-screen-audio-${peerId}`);
      syncRemoteMediaState();
    },
    [removeAudioElement, syncRemoteMediaState],
  );

  const cleanupPeer = useCallback(
    (peerId: string) => {
      const retryTimer = retryTimersRef.current.get(peerId);
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimersRef.current.delete(peerId);
      }
      retryCountsRef.current.delete(peerId);
      cleanupPeerConnection(peerId);
      setParticipants((prev) => {
        const next = prev.filter((p) => p.userId !== peerId);
        participantsRef.current = next;
        return next;
      });
    },
    [cleanupPeerConnection],
  );

  const cleanupAll = useCallback(() => {
    retryTimersRef.current.forEach((timer) => clearTimeout(timer));
    retryTimersRef.current.clear();
    retryCountsRef.current.clear();
    pcsRef.current.forEach((pc, peerId) => {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      removeAudioElement(`voice-audio-${peerId}`);
      removeAudioElement(`voice-screen-audio-${peerId}`);
    });
    pcsRef.current.clear();
    remoteStreamsRef.current.forEach((_, peerId) => {
      removeAudioElement(`voice-audio-${peerId}`);
      removeAudioElement(`voice-screen-audio-${peerId}`);
    });
    remoteStreamsRef.current.clear();
    remoteScreensRef.current.clear();
    remoteScreenAudiosRef.current.clear();
    remoteCamerasRef.current.clear();
    peerMetaRef.current.clear();
    cameraSendersRef.current.clear();
    screenSendersRef.current.clear();
    screenAudioSendersRef.current.clear();
    makingOfferRef.current.clear();
    pendingIceRef.current.clear();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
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
    setRemoteCameras(new Map());
    setRemoteScreenAudioIds(new Set());
    setLocalCameraStream(null);
    setLocalScreenStream(null);
    setLocalScreenHasAudio(false);
    setConnected(false);
    connectedRef.current = false;
    setConnecting(false);
    connectingRef.current = false;
    setMuted(false);
    mutedRef.current = false;
    setCameraEnabled(false);
    cameraEnabledRef.current = false;
    setScreenSharing(false);
    screenSharingRef.current = false;
    setChannelId(null);
    channelIdRef.current = null;
  }, [removeAudioElement]);

  const sendSignal = useCallback(
    (to: string, msg: Omit<VoiceSignalMessage, 'from' | 'to'>) => {
      if (!profileId) return;
      const ch = signalChannelRef.current;
      if (!ch) return;
      void ch.send({
        type: 'broadcast',
        event: 'signal',
        payload: { ...msg, from: profileId, to } as VoiceSignalMessage,
      });
    },
    [profileId],
  );

  const sendStreamMetaToPeer = useCallback(
    (peerId: string, chId: string, streamId: string, kind: VideoStreamKind) => {
      sendSignal(peerId, {
        type: 'stream-meta',
        channelId: chId,
        payload: { streamId, kind },
      });
    },
    [sendSignal],
  );

  const renegotiateWithPeer = useCallback(
    async (peerId: string, chId: string) => {
      const pc = pcsRef.current.get(peerId);
      if (!pc || pc.signalingState === 'closed') return;
      if (makingOfferRef.current.has(peerId)) return;
      makingOfferRef.current.add(peerId);
      try {
        const offer = await pc.createOffer();
        if (pc.connectionState === 'closed') return;
        await pc.setLocalDescription(offer);
        sendSignal(peerId, { type: 'offer', channelId: chId, payload: offer });
      } catch (e) {
        console.error('Voice renegotiation failed:', e);
      } finally {
        makingOfferRef.current.delete(peerId);
      }
    },
    [sendSignal],
  );

  const handleTrackForPeer = useCallback(
    (peerId: string, event: RTCTrackEvent) => {
      const stream = event.streams[0] || new MediaStream([event.track]);
      const meta = getOrCreatePeerMeta(peerId);
      const participant = participantsRef.current.find((p) => p.userId === peerId);
      const kind = classifyIncomingTrack({
        trackKind: event.track.kind,
        streamId: stream.id,
        metaKind: meta.streamKinds.get(stream.id),
        knownCameraStreamId: meta.cameraStreamId,
        knownScreenStreamId: meta.screenStreamId,
        hasExistingCamera: remoteCamerasRef.current.has(peerId),
        isPeerScreenSharing: participant?.screenSharing,
      });

      if (kind === 'screen') {
        meta.screenStreamId = stream.id;
        remoteScreensRef.current.set(peerId, stream);
        setParticipants((prev) =>
          prev.map((p) => (p.userId === peerId ? { ...p, screenSharing: true } : p)),
        );
        syncRemoteMediaState();
      } else if (kind === 'screen-audio') {
        meta.screenStreamId = stream.id;
        remoteScreenAudiosRef.current.set(peerId, stream);
        attachAudioElement(
          `voice-screen-audio-${peerId}`,
          stream,
          screenAudioVolumeRef.current,
          screenAudioMutedRef.current,
        );
        syncRemoteMediaState();
      } else if (kind === 'camera') {
        meta.cameraStreamId = stream.id;
        remoteCamerasRef.current.set(peerId, stream);
        setParticipants((prev) =>
          prev.map((p) => (p.userId === peerId ? { ...p, cameraEnabled: true } : p)),
        );
        syncRemoteMediaState();
      } else {
        remoteStreamsRef.current.set(peerId, stream);
        attachAudioElement(`voice-audio-${peerId}`, stream, 1, false);
      }

      event.track.onended = () => {
        if (kind === 'screen') {
          if (remoteScreensRef.current.get(peerId) === stream) {
            remoteScreensRef.current.delete(peerId);
            syncRemoteMediaState();
          }
        } else if (kind === 'screen-audio') {
          if (remoteScreenAudiosRef.current.get(peerId) === stream) {
            remoteScreenAudiosRef.current.delete(peerId);
            removeAudioElement(`voice-screen-audio-${peerId}`);
            syncRemoteMediaState();
          }
        } else if (kind === 'camera') {
          if (remoteCamerasRef.current.get(peerId) === stream) {
            remoteCamerasRef.current.delete(peerId);
            syncRemoteMediaState();
          }
        }
      };
    },
    [attachAudioElement, getOrCreatePeerMeta, removeAudioElement, syncRemoteMediaState],
  );

  const createPeerConnection = useCallback(
    (peerId: string, chId: string): RTCPeerConnection => {
      const existing = pcsRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      pc.ontrack = (event) => {
        handleTrackForPeer(peerId, event);
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && profileId) {
          sendSignal(peerId, {
            type: 'ice',
            channelId: chId,
            payload: event.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          retryCountsRef.current.delete(peerId);
          return;
        }
        if (pc.connectionState === 'failed') {
          // Reset only the WebRTC transport — keep the participant visible while in presence
          cleanupPeerConnection(peerId);
          const attempts = (retryCountsRef.current.get(peerId) ?? 0) + 1;
          if (attempts <= 3 && channelIdRef.current === chId && participantsRef.current.some((p) => p.userId === peerId)) {
            retryCountsRef.current.set(peerId, attempts);
            const existingTimer = retryTimersRef.current.get(peerId);
            if (existingTimer) clearTimeout(existingTimer);
            const timer = setTimeout(() => {
              retryTimersRef.current.delete(peerId);
              if (channelIdRef.current !== chId) return;
              if (!participantsRef.current.some((p) => p.userId === peerId)) return;
              if (profileId && profileId < peerId) {
                createPeerConnection(peerId, chId);
                void renegotiateWithPeer(peerId, chId);
              } else {
                sendSignal(peerId, { type: 'renegotiate', channelId: chId });
              }
            }, 800 * attempts);
            retryTimersRef.current.set(peerId, timer);
          }
        }
      };

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      } else {
        try {
          pc.addTransceiver('audio', { direction: 'recvonly' });
        } catch {
          // Ignore transceiver fallback errors
        }
      }

      if (cameraStreamRef.current) {
        const camStream = cameraStreamRef.current;
        const camTrack = camStream.getVideoTracks()[0];
        if (camTrack) {
          const sender = pc.addTrack(camTrack, camStream);
          cameraSendersRef.current.set(peerId, sender);
          sendStreamMetaToPeer(peerId, chId, camStream.id, 'camera');
        }
      }

      if (screenStreamRef.current) {
        const scrStream = screenStreamRef.current;
        const scrVideo = scrStream.getVideoTracks()[0];
        if (scrVideo) {
          const sender = pc.addTrack(scrVideo, scrStream);
          screenSendersRef.current.set(peerId, sender);
          void boostScreenVideoSender(sender);
          sendStreamMetaToPeer(peerId, chId, scrStream.id, 'screen');
        }
        const scrAudio = scrStream.getAudioTracks()[0];
        if (scrAudio) {
          const audioSender = pc.addTrack(scrAudio, scrStream);
          screenAudioSendersRef.current.set(peerId, audioSender);
          sendStreamMetaToPeer(peerId, chId, scrStream.id, 'screen-audio');
        }
      }

      pcsRef.current.set(peerId, pc);
      return pc;
    },
    [profileId, cleanupPeerConnection, handleTrackForPeer, renegotiateWithPeer, sendSignal, sendStreamMetaToPeer],
  );

  const stopScreenShareInternal = useCallback(() => {
    const chId = channelIdRef.current;
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
    }
    screenSendersRef.current.forEach((sender, peerId) => {
      const pc = pcsRef.current.get(peerId);
      if (pc && sender && pc.signalingState !== 'closed') {
        try {
          pc.removeTrack(sender);
        } catch {
          // Ignore already removed sender
        }
      }
    });
    screenAudioSendersRef.current.forEach((sender, peerId) => {
      const pc = pcsRef.current.get(peerId);
      if (pc && sender && pc.signalingState !== 'closed') {
        try {
          pc.removeTrack(sender);
        } catch {
          // Ignore already removed sender
        }
      }
    });
    screenSendersRef.current.clear();
    screenAudioSendersRef.current.clear();
    setScreenSharing(false);
    screenSharingRef.current = false;
    setLocalScreenStream(null);
    setLocalScreenHasAudio(false);
    syncPresenceMeta();

    setParticipants((prev) =>
      prev.map((p) => (p.userId === profileId ? { ...p, screenSharing: false } : p)),
    );

    if (chId) {
      pcsRef.current.forEach((_, peerId) => {
        sendSignal(peerId, { type: 'screen-stop', channelId: chId });
        void renegotiateWithPeer(peerId, chId);
      });
    }
  }, [profileId, renegotiateWithPeer, sendSignal, syncPresenceMeta]);

  const stopCameraInternal = useCallback(() => {
    const chId = channelIdRef.current;
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      cameraStreamRef.current = null;
    }
    cameraSendersRef.current.forEach((sender, peerId) => {
      const pc = pcsRef.current.get(peerId);
      if (pc && sender && pc.signalingState !== 'closed') {
        try {
          pc.removeTrack(sender);
        } catch {
          // Ignore already removed sender
        }
      }
    });
    cameraSendersRef.current.clear();
    setCameraEnabled(false);
    cameraEnabledRef.current = false;
    setLocalCameraStream(null);
    syncPresenceMeta();

    setParticipants((prev) =>
      prev.map((p) => (p.userId === profileId ? { ...p, cameraEnabled: false } : p)),
    );

    if (chId) {
      pcsRef.current.forEach((_, peerId) => {
        sendSignal(peerId, { type: 'camera-stop', channelId: chId });
        void renegotiateWithPeer(peerId, chId);
      });
    }
  }, [profileId, renegotiateWithPeer, sendSignal, syncPresenceMeta]);

  const startCameraInternal = useCallback(async (): Promise<boolean> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera is not supported on this browser.');
      return false;
    }
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: false,
      });
      const camTrack = camStream.getVideoTracks()[0];
      if (!camTrack) {
        camStream.getTracks().forEach((t) => t.stop());
        return false;
      }
      camTrack.contentHint = 'motion';
      camTrack.onended = () => {
        stopCameraInternal();
      };
      cameraStreamRef.current = camStream;
      setLocalCameraStream(camStream);
      setCameraEnabled(true);
      cameraEnabledRef.current = true;
      syncPresenceMeta();

      setParticipants((prev) =>
        prev.map((p) => (p.userId === profileId ? { ...p, cameraEnabled: true } : p)),
      );

      const chId = channelIdRef.current;
      if (chId) {
        pcsRef.current.forEach((pc, peerId) => {
          const sender = pc.addTrack(camTrack, camStream);
          cameraSendersRef.current.set(peerId, sender);
          sendStreamMetaToPeer(peerId, chId, camStream.id, 'camera');
          sendSignal(peerId, { type: 'camera-start', channelId: chId });
          void renegotiateWithPeer(peerId, chId);
        });
      }
      return true;
    } catch (e) {
      const errName = e instanceof DOMException ? e.name : (e as Error | undefined)?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errName === 'SecurityError') {
        setError('Camera access was blocked. Allow camera permission in your browser settings or open this app in a new tab.');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setError('No camera was found on this device.');
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        setError('Your camera is currently in use by another app or tab.');
      } else {
        setError('Could not turn on camera. Please check your browser permissions.');
      }
      console.error('Camera start failed:', e);
      return false;
    }
  }, [profileId, renegotiateWithPeer, sendSignal, sendStreamMetaToPeer, stopCameraInternal, syncPresenceMeta]);

  const joinVoice = useCallback(
    async (
      chId: string,
      options?: { allowListenOnlyFallback?: boolean; startWithVideo?: boolean },
    ) => {
      if (!profileId || connectedRef.current || connectingRef.current) return false;
      setError(null);
      setConnecting(true);
      connectingRef.current = true;
      channelIdRef.current = chId;

      let localStream: MediaStream | null = null;
      let micUnavailable = false;
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('getUserMedia unavailable');
        }
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        localStreamRef.current = localStream;
        setMuted(false);
        mutedRef.current = false;
      } catch {
        if (!options?.allowListenOnlyFallback) {
          setError('Could not access microphone. Please allow microphone permissions.');
          setConnecting(false);
          connectingRef.current = false;
          return false;
        }
        micUnavailable = true;
        localStreamRef.current = null;
        setMuted(true);
        mutedRef.current = true;
        setError('Microphone unavailable — joined in listen-only mode.');
      }

      if (options?.startWithVideo && navigator.mediaDevices?.getUserMedia) {
        try {
          const camStream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
            audio: false,
          });
          const camTrack = camStream.getVideoTracks()[0];
          if (camTrack) {
            camTrack.contentHint = 'motion';
            camTrack.onended = () => stopCameraInternal();
            cameraStreamRef.current = camStream;
            setLocalCameraStream(camStream);
            setCameraEnabled(true);
            cameraEnabledRef.current = true;
          }
        } catch {
          setError('Camera unavailable — joined with audio only.');
        }
      }

      if (localStream) {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
              prev.map((p) =>
                p.userId === profileId ? { ...p, speaking: avg > 20 && !p.muted } : p,
              ),
            );
          }, 200);
        } catch {
          // Audio analysis optional
        }
      }

      const signalCh = supabase.channel(`voice-signal-${chId}`, {
        config: { broadcast: { self: false } },
      });

      signalCh.on('broadcast', { event: 'signal' }, ({ payload }: { payload: VoiceSignalMessage }) => {
        if (!payload || payload.to !== profileId || payload.from === profileId || payload.channelId !== chId) {
          return;
        }

        if (payload.type === 'stream-meta') {
          const data = payload.payload as { streamId?: string; kind?: VideoStreamKind } | undefined;
          if (data?.streamId && data?.kind) {
            const meta = getOrCreatePeerMeta(payload.from);
            meta.streamKinds.set(data.streamId, data.kind);
            if (data.kind === 'camera') meta.cameraStreamId = data.streamId;
            if (data.kind === 'screen' || data.kind === 'screen-audio') {
              meta.screenStreamId = data.streamId;
            }
          }
          return;
        }

        if (payload.type === 'screen-start' || payload.type === 'screen-stop') {
          setParticipants((prev) =>
            prev.map((p) =>
              p.userId === payload.from ? { ...p, screenSharing: payload.type === 'screen-start' } : p,
            ),
          );
          if (payload.type === 'screen-stop') {
            remoteScreensRef.current.delete(payload.from);
            remoteScreenAudiosRef.current.delete(payload.from);
            removeAudioElement(`voice-screen-audio-${payload.from}`);
            syncRemoteMediaState();
          }
          return;
        }

        if (payload.type === 'camera-start' || payload.type === 'camera-stop') {
          setParticipants((prev) =>
            prev.map((p) =>
              p.userId === payload.from ? { ...p, cameraEnabled: payload.type === 'camera-start' } : p,
            ),
          );
          if (payload.type === 'camera-stop') {
            remoteCamerasRef.current.delete(payload.from);
            syncRemoteMediaState();
          }
          return;
        }

        if (payload.type === 'renegotiate') {
          const pcExisting = createPeerConnection(payload.from, chId);
          if (pcExisting && profileId < payload.from) {
            void renegotiateWithPeer(payload.from, chId);
          }
          return;
        }

        const pc = createPeerConnection(payload.from, chId);
        const isPolite = profileId < payload.from;

        if (payload.type === 'offer') {
          const desc = new RTCSessionDescription(payload.payload as RTCSessionDescriptionInit);
          const offerCollision = makingOfferRef.current.has(payload.from) || pc.signalingState !== 'stable';

          if (offerCollision && !isPolite) {
            // Impolite peer ignores colliding offer to resolve glare cleanly
            return;
          }

          const applyOffer = async () => {
            if (offerCollision && isPolite) {
              await pc.setLocalDescription({ type: 'rollback' });
            }
            await pc.setRemoteDescription(desc);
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
          };
          applyOffer().catch((e) => console.error('Voice offer handling failed:', e));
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
            pc.addIceCandidate(new RTCIceCandidate(payload.payload as RTCIceCandidateInit)).catch((e) =>
              console.error('Voice ICE add failed:', e),
            );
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
        const state = presenceCh.presenceState() as Record<
          string,
          {
            username: string;
            avatarUrl: string | null;
            muted: boolean;
            cameraEnabled?: boolean;
            screenSharing?: boolean;
          }[]
        >;
        const next: VoiceParticipant[] = [];
        Object.entries(state).forEach(([userId, metas]) => {
          if (metas.length > 0) {
            const existing = participantsRef.current.find((p) => p.userId === userId);
            next.push({
              userId,
              username: metas[0].username,
              avatarUrl: metas[0].avatarUrl ?? null,
              muted: metas[0].muted ?? false,
              cameraEnabled: metas[0].cameraEnabled ?? false,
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
              makingOfferRef.current.add(peerId);
              pc.createOffer()
                .then(async (offer) => {
                  await pc.setLocalDescription(offer);
                  sendSignal(peerId, { type: 'offer', channelId: chId, payload: offer });
                })
                .catch((e) => console.error('Voice offer creation failed:', e))
                .finally(() => {
                  makingOfferRef.current.delete(peerId);
                });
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

      presenceChannelRef.current = presenceCh;
      setChannelId(chId);

      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        const seedSelfParticipant = () => {
          setParticipants((prev) => {
            if (prev.some((p) => p.userId === profileId)) return prev;
            const next = [
              ...prev,
              {
                userId: profileId,
                username: profileNameRef.current || 'You',
                avatarUrl: profileAvatarRef.current,
                muted: micUnavailable,
                cameraEnabled: cameraEnabledRef.current,
                speaking: false,
                screenSharing: screenSharingRef.current,
              },
            ];
            participantsRef.current = next;
            return next;
          });
        };
        const timer = setTimeout(() => {
          seedSelfParticipant();
          setConnected(true);
          connectedRef.current = true;
          setConnecting(false);
          connectingRef.current = false;
          finish();
        }, 1800);
        presenceCh.subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            clearTimeout(timer);
            await presenceCh.track({
              username: profileNameRef.current,
              avatarUrl: profileAvatarRef.current,
              muted: micUnavailable,
              cameraEnabled: cameraEnabledRef.current,
              screenSharing: screenSharingRef.current,
            });
            statusChannelRef.current
              ?.track({
                channelId: chId,
                username: profileNameRef.current,
                avatarUrl: profileAvatarRef.current,
              })
              .catch(() => {});
            seedSelfParticipant();
            setConnected(true);
            connectedRef.current = true;
            setConnecting(false);
            connectingRef.current = false;
            finish();
          }
        });
      });

      return true;
    },
    [
      profileId,
      createPeerConnection,
      sendSignal,
      cleanupPeer,
      getOrCreatePeerMeta,
      removeAudioElement,
      renegotiateWithPeer,
      stopCameraInternal,
      syncRemoteMediaState,
    ],
  );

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
      mutedRef.current = newMuted;
      syncPresenceMeta();
      setParticipants((prev) =>
        prev.map((p) => (p.userId === profileId ? { ...p, muted: newMuted } : p)),
      );
    }
  }, [profileId, syncPresenceMeta]);

  const toggleCamera = useCallback(async () => {
    if (!channelIdRef.current) return;
    if (cameraEnabledRef.current) {
      stopCameraInternal();
      return;
    }
    await startCameraInternal();
  }, [startCameraInternal, stopCameraInternal]);

  const toggleScreenShare = useCallback(async () => {
    if (!channelIdRef.current) return;
    if (screenSharingRef.current) {
      stopScreenShareInternal();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError(
        'Screen sharing is unavailable in this browser or preview frame. Open the app in a new browser tab to share your screen.',
      );
      return;
    }

    const featurePolicy = (document as unknown as {
      featurePolicy?: { allowsFeature?: (name: string) => boolean };
      permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
    }).featurePolicy ?? (document as unknown as {
      permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
    }).permissionsPolicy;
    if (featurePolicy?.allowsFeature && featurePolicy.allowsFeature('display-capture') === false) {
      setError(
        'Screen sharing is blocked inside this embedded preview frame. Open the app in its own browser tab to share your screen.',
      );
      return;
    }

    const getErrName = (err: unknown) =>
      err instanceof DOMException ? err.name : (err as Error | undefined)?.name || '';

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30, max: 60 },
        },
        audio: true,
      });
    } catch (firstErr) {
      const name = getErrName(firstErr);
      if (name === 'AbortError') {
        // User dismissed the browser screen-share picker
        return;
      }
      if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
        setError(
          'Screen sharing was blocked. Allow screen capture permission or open the app in a new browser tab to share your screen.',
        );
        return;
      }
      // Retry with minimal constraints only when the first constraint object is unsupported
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
      } catch (retryErr) {
        const retryName = getErrName(retryErr);
        if (retryName === 'AbortError') return;
        setScreenSharing(false);
        screenSharingRef.current = false;
        setError(
          'Could not start screen sharing. Open the app in a new browser tab and try again.',
        );
        console.error('Voice screen share failed:', retryErr);
        return;
      }
    }

    if (!stream) return;
    setError(null);
    screenStreamRef.current = stream;
    setLocalScreenStream(stream);

    const screenVideoTrack = stream.getVideoTracks()[0];
    const screenAudioTrack = stream.getAudioTracks()[0] ?? null;
    setLocalScreenHasAudio(Boolean(screenAudioTrack));

    if (screenVideoTrack) {
      screenVideoTrack.contentHint = 'detail';
      screenVideoTrack.onended = () => {
        stopScreenShareInternal();
      };
    }
    if (screenAudioTrack) {
      try {
        screenAudioTrack.contentHint = 'music';
      } catch {
        // Optional hint
      }
    }

    const chId = channelIdRef.current;
    pcsRef.current.forEach((pc, peerId) => {
      if (screenVideoTrack) {
        const videoSender = pc.addTrack(screenVideoTrack, stream!);
        screenSendersRef.current.set(peerId, videoSender);
        void boostScreenVideoSender(videoSender);
        sendStreamMetaToPeer(peerId, chId, stream!.id, 'screen');
      }
      if (screenAudioTrack) {
        const audioSender = pc.addTrack(screenAudioTrack, stream!);
        screenAudioSendersRef.current.set(peerId, audioSender);
        sendStreamMetaToPeer(peerId, chId, stream!.id, 'screen-audio');
      }
      sendSignal(peerId, { type: 'screen-start', channelId: chId });
      void renegotiateWithPeer(peerId, chId);
    });

    setScreenSharing(true);
    screenSharingRef.current = true;
    syncPresenceMeta();
    setParticipants((prev) =>
      prev.map((p) => (p.userId === profileId ? { ...p, screenSharing: true } : p)),
    );
  }, [profileId, renegotiateWithPeer, sendSignal, sendStreamMetaToPeer, stopScreenShareInternal, syncPresenceMeta]);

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
    if (!connected) {
      setVoiceDuration(0);
      return;
    }
    setVoiceDuration(0);
    const id = setInterval(() => {
      setVoiceDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [connected, channelId]);

  useEffect(() => {
    return () => {
      cleanupAll();
    };
  }, [cleanupAll]);

  const clearError = useCallback(() => setError(null), []);

  return {
    connected,
    connecting,
    channelId,
    occupancy,
    participants,
    muted,
    cameraEnabled,
    error,
    voiceDuration,
    screenSharing,
    localCameraStream,
    localScreenStream,
    localScreenHasAudio,
    remoteScreens,
    remoteScreenAudioIds,
    remoteCameras,
    screenAudioVolume,
    screenAudioMuted,
    setScreenAudioVolume,
    toggleScreenAudioMute,
    clearError,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
  };
}

export type VoiceChannelApi = ReturnType<typeof useVoiceChannel>;
