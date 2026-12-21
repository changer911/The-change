import { useEffect, useRef } from 'react';
import { Phone, PhoneOff, Mic, MicOff, Loader2, UserRound, Monitor, MonitorOff } from 'lucide-react';
import type { CallState, CallInfo } from '@/hooks/useCall';
import { Avatar } from '@/components/Avatar';

interface CallUIProps {
  callState: CallState;
  callInfo: CallInfo | null;
  muted: boolean;
  callDuration: number;
  screenSharing: boolean;
  remoteScreens: Map<string, MediaStream>;
  onAccept: () => void;
  onReject: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
  onToggleScreenShare: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function CallUI({
  callState,
  callInfo,
  muted,
  callDuration,
  screenSharing,
  remoteScreens,
  onAccept,
  onReject,
  onEnd,
  onToggleMute,
  onToggleScreenShare,
}: CallUIProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const remoteScreen = remoteScreens.values().next().value ?? null;
  const hasRemoteVideo = remoteScreen !== null;

  useEffect(() => {
    if (!remoteScreen || !videoRef.current) return;
    videoRef.current.srcObject = remoteScreen;
    videoRef.current.play().catch(() => {});
  }, [remoteScreen, hasRemoteVideo]);

  if (callState === 'idle' || !callInfo) return null;

  const isConnecting = callState === 'calling';
  const isIncoming = callState === 'incoming';
  const isConnected = callState === 'connected';
  const isEnded = callState === 'ended';

  // Incoming call: compact notification card in top-right corner
  if (isIncoming) {
    return (
      <>
        <div className="fixed top-4 right-4 z-50 animate-in slide-in-from-top-5 fade-in duration-300">
        <div className="bg-slate-900 border border-sky-500/40 rounded-2xl shadow-2xl shadow-sky-500/20 w-80 overflow-hidden">
          <div className="flex items-center gap-3 p-4">
            <div className="relative shrink-0">
              <div className="absolute inset-0 rounded-full bg-sky-500/30 animate-ping" />
              <Avatar
                username={callInfo.peerName}
                avatarUrl={callInfo.peerAvatar}
                size={48}
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-white font-semibold text-sm truncate">{callInfo.peerName}</p>
              <p className="text-sky-400 text-xs flex items-center gap-1">
                <Phone className="w-3 h-3" />
                Incoming voice call...
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 px-4 pb-4">
            <button
              onClick={onReject}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-rose-500/90 hover:bg-rose-500 text-white text-sm font-medium transition-all hover:scale-[1.02] active:scale-95"
            >
              <PhoneOff className="w-4 h-4" />
              Decline
            </button>
            <button
              onClick={onAccept}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-sm font-medium transition-all hover:scale-[1.02] active:scale-95"
            >
              <Phone className="w-4 h-4" />
              Accept
            </button>
          </div>
        </div>
      </div>
      </>
    );
  }

  // When remote screen share is active: full-screen view with video centered and controls at bottom
  if (isConnected && hasRemoteVideo) {
    return (
      <>
        <div className="fixed inset-0 z-50 flex flex-col bg-black animate-in fade-in duration-200">
          {/* Top bar: caller info */}
          <div className="flex items-center gap-3 px-5 py-3 bg-black/60 backdrop-blur-sm">
            <Avatar
              username={callInfo.peerName}
              avatarUrl={callInfo.peerAvatar}
              size={36}
            />
            <div className="min-w-0 flex-1">
              <p className="text-white font-semibold text-sm truncate">{callInfo.peerName}</p>
              <p className="text-sky-400 text-xs flex items-center gap-1">
                <Monitor className="w-3 h-3" />
                Sharing screen • {formatDuration(callDuration)}
              </p>
            </div>
            {screenSharing && (
              <span className="text-xs text-sky-400 flex items-center gap-1 shrink-0">
                <Monitor className="w-3.5 h-3.5" />
                You're sharing too
              </span>
            )}
          </div>

          {/* Center: shared screen video */}
          <div className="flex-1 flex items-center justify-center p-4 min-h-0">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              className="max-w-full max-h-full rounded-xl shadow-2xl"
              style={{ objectFit: 'contain' }}
            />
          </div>

          {/* Bottom: call controls */}
          <div className="flex items-center justify-center gap-4 px-5 py-5 bg-black/60 backdrop-blur-sm">
            <button
              onClick={onToggleMute}
              className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 ${
                muted
                  ? 'bg-rose-500 hover:bg-rose-400 text-white'
                  : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
              }`}
              aria-label={muted ? 'Unmute' : 'Mute'}
            >
              {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <button
              onClick={onToggleScreenShare}
              className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 ${
                screenSharing
                  ? 'bg-sky-500 hover:bg-sky-400 text-white'
                  : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
              }`}
              aria-label={screenSharing ? 'Stop screen share' : 'Share screen'}
            >
              {screenSharing ? <MonitorOff className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
            </button>
            <button
              onClick={onEnd}
              className="w-14 h-14 rounded-full bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95"
              aria-label="End call"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        </div>
      </>
    );
  }

  // Active/connected/connecting/ended: standard call overlay (no remote screen share)
  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
        <div className="relative bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl w-full max-w-md mx-4 p-8 flex flex-col items-center gap-6">
          {/* Pulse ring animation when calling */}
          {isConnecting && (
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-sky-500/20 animate-ping" />
              <div className="absolute inset-0 rounded-full bg-sky-500/10 animate-pulse" />
            </div>
          )}

          {/* Avatar */}
          <div className="relative">
            <Avatar
              username={callInfo.peerName}
              avatarUrl={callInfo.peerAvatar}
              size={96}
            />
            {isConnected && (
              <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 ring-4 ring-slate-900 flex items-center justify-center">
                <UserRound className="w-3.5 h-3.5 text-white" />
              </span>
            )}
          </div>

          {/* Name + status */}
          <div className="text-center space-y-1">
            <h2 className="text-white text-xl font-semibold">{callInfo.peerName}</h2>
            <p className="text-slate-400 text-sm">
              {isConnecting && 'Calling...'}
              {isConnected && formatDuration(callDuration)}
              {isEnded && 'Call ended'}
            </p>
            {screenSharing && isConnected && (
              <p className="text-sky-400 text-xs flex items-center justify-center gap-1">
                <Monitor className="w-3 h-3" />
                You are sharing your screen
              </p>
            )}
          </div>

          {/* Controls */}
          {isConnecting && (
            <div className="flex items-center gap-6">
              <button
                onClick={onEnd}
                className="w-16 h-16 rounded-full bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95"
                aria-label="Cancel call"
              >
                <PhoneOff className="w-6 h-6" />
              </button>
            </div>
          )}

          {isConnected && (
            <div className="flex items-center gap-4">
              <button
                onClick={onToggleMute}
                className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 ${
                  muted
                    ? 'bg-rose-500 hover:bg-rose-400 text-white'
                    : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                }`}
                aria-label={muted ? 'Unmute' : 'Mute'}
              >
                {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <button
                onClick={onToggleScreenShare}
                className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 ${
                  screenSharing
                    ? 'bg-sky-500 hover:bg-sky-400 text-white'
                    : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                }`}
                aria-label={screenSharing ? 'Stop screen share' : 'Share screen'}
              >
                {screenSharing ? <MonitorOff className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
              </button>
              <button
                onClick={onEnd}
                className="w-14 h-14 rounded-full bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95"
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
    </>
  );
}
