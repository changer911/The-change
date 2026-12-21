import { useEffect, useRef, useState } from 'react';
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Loader2,
  Monitor,
  MonitorOff,
  Maximize2,
  Minimize2,
  Minimize,
} from 'lucide-react';
import type { CallState, CallInfo } from '@/hooks/useCall';
import { Avatar } from '@/components/Avatar';

interface CallUIProps {
  callState: CallState;
  callInfo: CallInfo | null;
  callError?: string | null;
  callExpanded: boolean;
  muted: boolean;
  cameraEnabled: boolean;
  callDuration: number;
  screenSharing: boolean;
  localCameraStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  localScreenHasAudio: boolean;
  remoteScreens: Map<string, MediaStream>;
  remoteScreenAudioIds: Set<string>;
  remoteCameras: Map<string, MediaStream>;
  screenAudioVolume: number;
  screenAudioMuted: boolean;
  onSetScreenAudioVolume: (volume: number) => void;
  onToggleScreenAudioMute: () => void;
  onAccept: (options?: { video?: boolean }) => void;
  onReject: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onSetExpanded: (expanded: boolean) => void;
  onClearError?: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function CallUI({
  callState,
  callInfo,
  callError,
  callExpanded,
  muted,
  cameraEnabled,
  callDuration,
  screenSharing,
  localCameraStream,
  localScreenStream,
  localScreenHasAudio,
  remoteScreens,
  remoteScreenAudioIds,
  remoteCameras,
  screenAudioVolume,
  screenAudioMuted,
  onSetScreenAudioVolume,
  onToggleScreenAudioMute,
  onAccept,
  onReject,
  onEnd,
  onToggleMute,
  onToggleCamera,
  onToggleScreenShare,
  onSetExpanded,
  onClearError,
}: CallUIProps) {
  const [preferLocalScreen, setPreferLocalScreen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const remoteScreenEntry = remoteScreens.entries().next().value as
    | [string, MediaStream]
    | undefined;
  const remoteScreenPeerId = remoteScreenEntry?.[0] ?? null;
  const remoteScreen = remoteScreenEntry?.[1] ?? null;
  const remoteCamera = remoteCameras.values().next().value ?? null;
  const hasRemoteScreen = remoteScreen !== null;
  const hasLocalScreen = screenSharing && localScreenStream !== null;
  const hasRemoteScreenAudio = Boolean(
    remoteScreenPeerId && remoteScreenAudioIds.has(remoteScreenPeerId),
  );
  const hasAnyScreen = hasRemoteScreen || hasLocalScreen;
  const hasAnyVideo =
    hasAnyScreen || remoteCamera !== null || (cameraEnabled && localCameraStream !== null);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!hasLocalScreen) setPreferLocalScreen(false);
  }, [hasLocalScreen]);

  const toggleFullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  if ((callState === 'idle' || !callInfo) && !callError) return null;

  if (callState === 'idle' || !callInfo) {
    return (
      <div
        role="status"
        data-testid="call-error-toast"
        className="ios-liquid-panel ios-spring-pop fixed bottom-4 right-4 z-50 flex items-center gap-2 px-3.5 py-2.5 rounded-2xl border border-rose-500/45 text-rose-200 text-xs shadow-2xl"
      >
        <span>{callError}</span>
        {onClearError && (
          <button
            type="button"
            onClick={onClearError}
            className="text-rose-300 hover:text-white underline ml-1"
          >
            Dismiss
          </button>
        )}
      </div>
    );
  }

  const isConnecting = callState === 'calling';
  const isIncoming = callState === 'incoming';
  const isConnected = callState === 'connected';
  const isEnded = callState === 'ended';

  // Incoming call card on mobile (Desktop uses Dynamic Island)
  if (isIncoming) {
    return (
      <div className="md:hidden fixed top-4 right-4 left-4 sm:left-auto z-50 ios-spring-pop">
        <div className="ios-liquid-panel border border-[#86efac]/40 rounded-3xl shadow-2xl sm:w-80 overflow-hidden">
          <div className="flex items-center gap-3 p-4">
            <div className="relative shrink-0">
              <div className="absolute inset-0 rounded-full bg-[#4ade80]/30 animate-ping" />
              <Avatar
                username={callInfo.peerName}
                avatarUrl={callInfo.peerAvatar}
                size={48}
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-white font-semibold text-sm truncate">{callInfo.peerName}</p>
              <p className="text-[#86efac] text-xs flex items-center gap-1">
                {callInfo.video ? <Video className="w-3 h-3" /> : <Phone className="w-3 h-3" />}
                {callInfo.video ? 'Incoming video call...' : 'Incoming voice call...'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 px-4 pb-4">
            <button
              type="button"
              onClick={onReject}
              className="iphone-glass-btn iphone-glass-btn-danger flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-full text-white text-sm font-medium"
            >
              <PhoneOff className="w-4 h-4" />
              Decline
            </button>
            <button
              type="button"
              onClick={() => onAccept({ video: Boolean(callInfo.video) })}
              className="iphone-glass-btn iphone-glass-btn-primary flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-full text-white text-sm font-medium"
            >
              {callInfo.video ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
              Accept
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Full Google Meet-style DM call stage on BOTH desktop & mobile when video/screen is active or user expands
  const showMeetStage = (isConnected || isConnecting) && (hasAnyVideo || callExpanded);
  if (showMeetStage) {
    const showingLocalScreen = hasLocalScreen && (!hasRemoteScreen || preferLocalScreen);
    const stageScreenStream = showingLocalScreen ? localScreenStream : remoteScreen;

    return (
      <div
        ref={stageRef}
        data-testid="dm-call-stage"
        className="fixed inset-0 z-50 flex flex-col bg-[#060f09]/98 backdrop-blur-md animate-in fade-in duration-200"
      >
        {/* Top bar */}
        <header className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 bg-black/50 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar
              username={callInfo.peerName}
              avatarUrl={callInfo.peerAvatar}
              size={36}
            />
            <div className="min-w-0">
              <p className="text-white font-semibold text-sm truncate">{callInfo.peerName}</p>
              <p className="text-xs flex items-center gap-1.5 text-[#86efac]">
                {hasAnyScreen ? (
                  <>
                    <Monitor className="w-3 h-3 text-sky-400" />
                    <span className="text-sky-300">
                      {showingLocalScreen ? 'You are sharing' : 'Sharing screen'}
                    </span>
                    <span className="text-white/40">·</span>
                  </>
                ) : isConnecting ? (
                  <span className="animate-pulse">Calling...</span>
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#9CFC33] animate-pulse" />
                )}
                {isConnected && (
                  <span className="tabular-nums font-medium">{formatDuration(callDuration)}</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasRemoteScreen && hasLocalScreen && (
              <div className="flex items-center gap-1 p-0.5 rounded-full bg-white/10">
                <button
                  type="button"
                  onClick={() => setPreferLocalScreen(false)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                    !preferLocalScreen ? 'bg-sky-500 text-white' : 'text-slate-200'
                  }`}
                >
                  {callInfo.peerName}
                </button>
                <button
                  type="button"
                  onClick={() => setPreferLocalScreen(true)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                    preferLocalScreen ? 'bg-sky-500 text-white' : 'text-slate-200'
                  }`}
                >
                  You
                </button>
              </div>
            )}

            {hasAnyScreen && !showingLocalScreen && hasRemoteScreenAudio && (
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/10 border border-white/10">
                <button
                  type="button"
                  onClick={onToggleScreenAudioMute}
                  aria-label={screenAudioMuted ? 'Unmute screen audio' : 'Mute screen audio'}
                  className="text-white"
                >
                  {screenAudioMuted || screenAudioVolume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5 text-red-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={screenAudioMuted ? 0 : screenAudioVolume}
                  onChange={(e) => onSetScreenAudioVolume(Number(e.target.value))}
                  aria-label="Screen share audio volume"
                  className="w-16 accent-emerald-400 cursor-pointer"
                />
              </div>
            )}

            {hasAnyScreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => onSetExpanded(false)}
              aria-label="Minimize call window"
              className="hidden md:flex h-9 px-3 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold items-center gap-1.5 transition-colors"
            >
              <Minimize className="w-3.5 h-3.5" />
              <span>Minimize</span>
            </button>
          </div>
        </header>

        {/* Center stage */}
        <div className="relative flex-1 min-h-0 p-3 sm:p-5 flex items-center justify-center overflow-hidden">
          {hasAnyScreen && stageScreenStream ? (
            <>
              <div className="w-full h-full rounded-2xl overflow-hidden bg-black border border-sky-400/25 shadow-2xl flex items-center justify-center relative">
                <CallVideo stream={stageScreenStream} fit="contain" />
                {showingLocalScreen && (
                  <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/70 border border-white/15 text-[11px] text-sky-200">
                    {localScreenHasAudio
                      ? 'Sharing screen with audio'
                      : 'Tip: Check "Share tab audio" so your friend can hear sound'}
                  </div>
                )}
              </div>

              {/* Picture-in-picture camera strip */}
              <div className="absolute bottom-6 right-6 flex flex-col gap-2.5 z-10">
                {remoteCamera && (
                  <div className="w-36 h-24 sm:w-48 sm:h-28 rounded-xl overflow-hidden bg-black border border-white/20 shadow-2xl relative">
                    <CallVideo stream={remoteCamera} fit="cover" />
                    <span className="absolute bottom-1.5 left-2 px-1.5 py-0.5 rounded bg-black/60 text-[10px] text-white font-medium">
                      {callInfo.peerName}
                    </span>
                  </div>
                )}
                {cameraEnabled && localCameraStream && (
                  <div className="w-32 h-20 sm:w-40 sm:h-24 rounded-xl overflow-hidden bg-black border border-emerald-400/35 shadow-2xl relative">
                    <CallVideo stream={localCameraStream} fit="cover" mirrored />
                    <span className="absolute bottom-1.5 left-2 px-1.5 py-0.5 rounded bg-black/60 text-[10px] text-white font-medium">
                      You
                    </span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="w-full h-full max-w-5xl grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              {/* Peer tile */}
              <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#0e1f15] border border-white/15 flex items-center justify-center shadow-2xl md:col-span-1">
                {remoteCamera ? (
                  <CallVideo stream={remoteCamera} fit="cover" />
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <Avatar
                      username={callInfo.peerName}
                      avatarUrl={callInfo.peerAvatar}
                      size={92}
                    />
                    <span className="text-sm font-medium text-slate-300">
                      {isConnecting ? 'Ringing...' : callInfo.peerName}
                    </span>
                  </div>
                )}
                <span className="absolute bottom-2.5 left-3 px-2 py-0.5 rounded-md bg-black/60 text-xs text-white font-medium">
                  {callInfo.peerName}
                </span>
              </div>

              {/* Local tile */}
              <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#0e1f15] border border-emerald-400/25 flex items-center justify-center shadow-2xl">
                {cameraEnabled && localCameraStream ? (
                  <CallVideo stream={localCameraStream} fit="cover" mirrored />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-slate-400">
                    <VideoOff className="w-8 h-8" />
                    <span className="text-xs font-medium">Your camera is off</span>
                  </div>
                )}
                <span className="absolute bottom-2.5 left-3 px-2 py-0.5 rounded-md bg-black/60 text-xs text-white font-medium">
                  You
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Bottom controls */}
        <footer className="flex items-center justify-center gap-3 sm:gap-4 px-5 py-4 bg-black/55 border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 ${
              muted
                ? 'bg-rose-500 hover:bg-rose-400 text-white'
                : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
            }`}
            aria-label={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={onToggleCamera}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 ${
              cameraEnabled
                ? 'bg-emerald-500 hover:bg-emerald-400 text-white'
                : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
            }`}
            aria-label={cameraEnabled ? 'Turn off camera' : 'Turn on camera'}
          >
            {cameraEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={onToggleScreenShare}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 ${
              screenSharing
                ? 'bg-sky-500 hover:bg-sky-400 text-white'
                : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
            }`}
            aria-label={screenSharing ? 'Stop screen share' : 'Share screen with audio'}
          >
            {screenSharing ? <MonitorOff className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={onEnd}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95"
            aria-label="End call"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
        </footer>
      </div>
    );
  }

  // Voice-only active/connecting/ended mobile overlay (Desktop uses Dynamic Island)
  return (
    <div className="md:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md">
      <div className="ios-liquid-panel ios-spring-pop relative border border-[#86efac]/35 rounded-3xl shadow-2xl w-full max-w-md mx-4 p-8 flex flex-col items-center gap-6">
        <div className="relative">
          {isConnecting && (
            <div className="absolute -inset-2 rounded-full bg-[#4ade80]/20 animate-ping" />
          )}
          <Avatar
            username={callInfo.peerName}
            avatarUrl={callInfo.peerAvatar}
            size={96}
          />
        </div>

        <div className="text-center space-y-1">
          <h2 className="text-white text-xl font-semibold">{callInfo.peerName}</h2>
          <p className="text-slate-400 text-sm">
            {isConnecting && 'Calling...'}
            {isConnected && formatDuration(callDuration)}
            {isEnded && 'Call ended'}
          </p>
        </div>

        {isConnecting && (
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={onEnd}
              className="w-16 h-16 rounded-full bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95"
              aria-label="Cancel call"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </div>
        )}

        {isConnected && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleMute}
              className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all ${
                muted ? 'bg-rose-500 text-white' : 'bg-slate-700 text-slate-200'
              }`}
              aria-label={muted ? 'Unmute' : 'Mute'}
            >
              {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={onToggleCamera}
              className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all ${
                cameraEnabled ? 'bg-emerald-500 text-white' : 'bg-slate-700 text-slate-200'
              }`}
              aria-label={cameraEnabled ? 'Turn off camera' : 'Turn on camera'}
            >
              {cameraEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={onToggleScreenShare}
              className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all ${
                screenSharing ? 'bg-sky-500 text-white' : 'bg-slate-700 text-slate-200'
              }`}
              aria-label={screenSharing ? 'Stop screen share' : 'Share screen'}
            >
              {screenSharing ? <MonitorOff className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={onEnd}
              className="w-12 h-12 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-lg transition-all"
              aria-label="End call"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        )}

        {isEnded && (
          <div className="flex items-center gap-2 text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm">Hanging up...</span>
          </div>
        )}
      </div>
    </div>
  );
}

function CallVideo({
  stream,
  fit = 'contain',
  mirrored = false,
}: {
  stream: MediaStream;
  fit?: 'contain' | 'cover';
  mirrored?: boolean;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !stream) return;
    el.srcObject = stream;
    el.play().catch(() => {});
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      className={`w-full h-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${
        mirrored ? '-scale-x-100' : ''
      }`}
    />
  );
}
