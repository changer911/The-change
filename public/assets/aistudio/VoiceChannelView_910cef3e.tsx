import { useEffect, useRef } from 'react';
import { Volume, Mic, MicOff, PhoneOff, Loader2, Users, Monitor, MonitorOff } from 'lucide-react';
import type { VoiceParticipant } from '@/hooks/useVoiceChannel';
import { Avatar } from '@/components/Avatar';
import { GlassButton } from '@/components/GlassButton';

interface VoiceChannelViewProps {
  channelName: string;
  roomName: string;
  connected: boolean;
  connecting: boolean;
  participants: VoiceParticipant[];
  muted: boolean;
  error: string | null;
  screenSharing: boolean;
  remoteScreens: Map<string, MediaStream>;
  onJoin: () => void;
  onLeave: () => void;
  onToggleMute: () => void;
  onToggleScreenShare: () => void;
}

export function VoiceChannelView({
  channelName,
  roomName,
  connected,
  connecting,
  participants,
  muted,
  error,
  screenSharing,
  remoteScreens,
  onJoin,
  onLeave,
  onToggleMute,
  onToggleScreenShare,
}: VoiceChannelViewProps) {
  const remoteScreenEntries = Array.from(remoteScreens.entries());
  const hasRemoteScreen = remoteScreenEntries.length > 0;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-slate-900">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md px-4 py-3 flex items-center gap-2 shrink-0">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-sky-400 flex items-center justify-center shadow-md shrink-0">
          <Volume className="w-5 h-5 text-white" strokeWidth={2.2} />
        </div>
        <div className="min-w-0">
          <h1 className="text-white font-semibold text-base leading-tight truncate">{channelName}</h1>
          <p className="text-slate-400 text-xs truncate">
            {roomName} · Voice Channel · {participants.length} {participants.length === 1 ? 'person' : 'people'}
          </p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-4xl mx-auto">
          {error && (
            <div className="mb-4 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          {!connected && !connecting && (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <div className="w-20 h-20 rounded-full bg-emerald-500/10 flex items-center justify-center">
                <Volume className="w-10 h-10 text-emerald-400" />
              </div>
              <div className="text-center">
                <p className="text-slate-200 text-sm font-medium mb-1">Join {channelName}</p>
                <p className="text-slate-500 text-xs mb-4">Connect to this voice channel and talk with others</p>
                <button
                  onClick={onJoin}
                  className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-sm font-medium transition-colors inline-flex items-center gap-2 shadow-lg shadow-emerald-500/20"
                >
                  <Volume className="w-4 h-4" />
                  Join Voice
                </button>
              </div>
            </div>
          )}

          {connecting && (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
              <p className="text-slate-400 text-sm">Connecting...</p>
            </div>
          )}

          {connected && (
            <>
              {/* Remote screen shares */}
              {hasRemoteScreen && (
                <div className={`mb-6 grid gap-4 ${remoteScreenEntries.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                  {remoteScreenEntries.map(([peerId, stream]) => {
                    const participant = participants.find((p) => p.userId === peerId);
                    return (
                      <RemoteScreen
                        key={peerId}
                        stream={stream}
                        username={participant?.username ?? 'Unknown'}
                      />
                    );
                  })}
                </div>
              )}

              {/* Local screen share preview */}
              {screenSharing && (
                <div className="mb-6">
                  <LocalScreenPreview onToggleScreenShare={onToggleScreenShare} />
                </div>
              )}

              {/* Participants grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6">
                {participants.map((p) => (
                  <div
                    key={p.userId}
                    className={`flex flex-col items-center gap-2 p-4 rounded-2xl bg-slate-800/60 border transition-all ${
                      p.speaking ? 'border-emerald-500/50 shadow-md shadow-emerald-500/10' : 'border-slate-700/50'
                    }`}
                  >
                    <div className="relative">
                      <Avatar username={p.username} avatarUrl={p.avatarUrl} size={64} />
                      {p.muted ? (
                        <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-red-500 ring-2 ring-slate-800 flex items-center justify-center">
                          <MicOff className="w-3 h-3 text-white" />
                        </span>
                      ) : (
                        <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 ring-2 ring-slate-800 flex items-center justify-center">
                          <Mic className="w-3 h-3 text-white" />
                        </span>
                      )}
                      {p.speaking && (
                        <span className="absolute inset-0 rounded-full ring-4 ring-emerald-400/60 animate-pulse" />
                      )}
                      {p.screenSharing && (
                        <span className="absolute -top-1 -left-1 w-6 h-6 rounded-full bg-sky-500 ring-2 ring-slate-800 flex items-center justify-center">
                          <Monitor className="w-3 h-3 text-white" />
                        </span>
                      )}
                    </div>
                    <span className="text-sm text-slate-200 font-medium truncate max-w-full">{p.username}</span>
                  </div>
                ))}
              </div>

              {participants.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 gap-2">
                  <Users className="w-8 h-8 text-slate-600" />
                  <p className="text-slate-500 text-sm">You're the only one here</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {connected && (
        <div className="border-t border-slate-800 bg-slate-900/80 backdrop-blur-md px-4 py-3 shrink-0">
          <div className="max-w-2xl mx-auto flex items-center justify-center gap-3">
            <button
              onClick={onToggleMute}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                muted
                  ? 'bg-red-500/20 text-red-300 hover:bg-red-500/30 border border-red-500/30'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
              }`}
            >
              {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {muted ? 'Unmute' : 'Mute'}
            </button>
            <button
              onClick={onToggleScreenShare}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                screenSharing
                  ? 'bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 border border-sky-500/30'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
              }`}
            >
              {screenSharing ? <MonitorOff className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
              {screenSharing ? 'Stop Sharing' : 'Share Screen'}
            </button>
            <button
              onClick={onLeave}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-500 hover:bg-red-400 text-white text-sm font-medium transition-colors shadow-lg shadow-red-500/20"
            >
              <PhoneOff className="w-4 h-4" />
              Leave
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function RemoteScreen({ stream, username }: { stream: MediaStream; username: string }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!videoRef.current || !stream) return;
    videoRef.current.srcObject = stream;
    videoRef.current.play().catch(() => {});
  }, [stream]);

  return (
    <div className="rounded-2xl overflow-hidden border border-sky-500/30 bg-black shadow-lg shadow-sky-500/10">
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-800/80">
        <Monitor className="w-4 h-4 text-sky-400" />
        <span className="text-sm text-slate-200 font-medium truncate">{username} is sharing</span>
      </div>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className="w-full max-h-[60vh] bg-black"
        style={{ objectFit: 'contain' }}
      />
    </div>
  );
}

function LocalScreenPreview({ onToggleScreenShare }: { onToggleScreenShare: () => void }) {
  return (
    <div className="rounded-2xl overflow-hidden border border-sky-500/40 bg-black shadow-lg shadow-sky-500/10">
      <div className="flex items-center justify-between px-3 py-2 bg-slate-800/80">
        <div className="flex items-center gap-2">
          <Monitor className="w-4 h-4 text-sky-400" />
          <span className="text-sm text-slate-200 font-medium">You are sharing your screen</span>
        </div>
        <button
          onClick={onToggleScreenShare}
          className="text-xs text-red-400 hover:text-red-300 font-medium transition-colors"
        >
          Stop sharing
        </button>
      </div>
    </div>
  );
}
