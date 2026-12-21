import { useEffect, useRef, useState } from 'react';
import {
  Volume,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Loader2,
  Users,
  Monitor,
  MonitorOff,
  Maximize2,
  Minimize2,
  Pin,
  PinOff,
} from 'lucide-react';
import type { VoiceParticipant } from '@/hooks/useVoiceChannel';
import { Avatar } from '@/components/Avatar';
import { getGalleryGridClass, resolveMeetStage } from '@/lib/meetLayout';

interface VoiceChannelViewProps {
  channelName: string;
  roomName: string;
  localUserId: string;
  connected: boolean;
  connecting: boolean;
  participants: VoiceParticipant[];
  muted: boolean;
  cameraEnabled: boolean;
  error: string | null;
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
  onJoin: (options?: { startWithVideo?: boolean }) => void;
  onLeave: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onClearError?: () => void;
}

export function VoiceChannelView({
  channelName,
  roomName,
  localUserId,
  connected,
  connecting,
  participants,
  muted,
  cameraEnabled,
  error,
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
  onJoin,
  onLeave,
  onToggleMute,
  onToggleCamera,
  onToggleScreenShare,
  onClearError,
}: VoiceChannelViewProps) {
  const [pinnedStageId, setPinnedStageId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const remoteScreenEntries = Array.from(remoteScreens.entries());
  const remoteScreenIds = remoteScreenEntries.map(([id]) => id);
  const participantIds = participants.map((p) => p.userId);
  const hasLocalScreen = screenSharing && localScreenStream !== null;

  const stage = resolveMeetStage({
    remoteScreenIds,
    hasLocalScreen,
    localUserId,
    pinnedStageId,
    participantIds,
  });

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    const el = stageContainerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const getStreamForParticipant = (userId: string): MediaStream | null => {
    if (userId === localUserId) return localCameraStream;
    return remoteCameras.get(userId) ?? null;
  };

  const activeRemoteScreenStream =
    stage.stageType === 'remote-screen' && stage.stageId
      ? remoteScreens.get(stage.stageId) ?? null
      : null;
  const activeRemotePresenter =
    stage.stageType === 'remote-screen' && stage.stageId
      ? participants.find((p) => p.userId === stage.stageId) ?? null
      : null;
  const activeRemoteHasAudio =
    stage.stageType === 'remote-screen' && stage.stageId
      ? remoteScreenAudioIds.has(stage.stageId)
      : false;
  const spotlightParticipant =
    stage.stageType === 'participant' && stage.stageId
      ? participants.find((p) => p.userId === stage.stageId) ?? null
      : null;

  const activeShareCount = remoteScreenEntries.length + (hasLocalScreen ? 1 : 0);

  return (
    <div
      data-testid="voice-channel-view"
      className="flex-1 flex flex-col min-w-0 min-h-0 rounded-none md:rounded-2xl bg-[#07110b]/95 backdrop-blur-md border border-[#309C48]/35 shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <header className="border-b border-[#309C48]/25 bg-[#0b1811]/90 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#309C48] to-[#7c4ba8] flex items-center justify-center shadow-md shrink-0">
            <Volume className="w-4 h-4 text-white" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[#eef5ec] font-semibold text-sm sm:text-base leading-tight truncate">
              {channelName}
            </h1>
            <p className="text-[#8fb889] text-[11px] truncate">
              {roomName} · {participants.length} {participants.length === 1 ? 'person' : 'people'}
              {stage.mode === 'presentation' && ' · Presenting'}
            </p>
          </div>
        </div>

        {connected && stage.mode === 'presentation' && activeShareCount > 1 && (
          <div className="hidden sm:flex items-center gap-1.5 overflow-x-auto max-w-[50%]">
            {remoteScreenEntries.map(([peerId]) => {
              const p = participants.find((x) => x.userId === peerId);
              const selected = stage.stageType === 'remote-screen' && stage.stageId === peerId;
              return (
                <button
                  key={peerId}
                  type="button"
                  onClick={() => setPinnedStageId(`screen:${peerId}`)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                    selected
                      ? 'bg-sky-500 text-white'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  <Monitor className="w-3 h-3" />
                  <span className="truncate max-w-[110px]">{p?.username ?? 'Presenter'}</span>
                </button>
              );
            })}
            {hasLocalScreen && (
              <button
                type="button"
                onClick={() => setPinnedStageId('local-screen')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                  stage.stageType === 'local-screen'
                    ? 'bg-sky-500 text-white'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                <Monitor className="w-3 h-3" />
                <span>Your Screen</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main stage area */}
      <div className="flex-1 flex flex-col min-h-0 p-3 sm:p-4 overflow-hidden">
        {error && (
          <div
            data-testid="voice-error-banner"
            className="mb-3 bg-red-500/12 border border-red-500/35 rounded-xl px-3.5 py-2.5 text-xs text-red-100 shrink-0 flex flex-wrap items-center justify-between gap-2"
          >
            <span className="flex-1 min-w-[200px] leading-snug">{error}</span>
            <div className="flex items-center gap-2 shrink-0">
              {/new tab|preview frame|blocked/i.test(error) && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-full bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/40 text-sky-100 font-semibold transition-colors"
                >
                  Open in New Tab
                </a>
              )}
              {onClearError && (
                <button
                  type="button"
                  onClick={onClearError}
                  className="text-red-200/80 hover:text-white underline font-medium"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}

        {!connected && !connecting && (
          <div className="flex-1 flex flex-col items-center justify-center gap-5 py-10">
            <div className="w-20 h-20 rounded-full bg-emerald-500/12 border border-emerald-400/25 flex items-center justify-center shadow-lg">
              <Volume className="w-9 h-9 text-emerald-400" />
            </div>
            <div className="text-center max-w-sm">
              <p className="text-[#eef5ec] text-base font-semibold mb-1">Join {channelName}</p>
              <p className="text-[#8fb889] text-xs mb-5">
                Talk with voice, turn on your camera for video, or share your screen with audio like Google Meet.
              </p>
              <div className="flex items-center justify-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  data-testid="join-voice-btn"
                  onClick={() => onJoin({ startWithVideo: false })}
                  className="px-5 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 shadow-lg shadow-emerald-500/25"
                >
                  <Mic className="w-4 h-4" />
                  Join Voice
                </button>
                <button
                  type="button"
                  data-testid="join-video-btn"
                  onClick={() => onJoin({ startWithVideo: true })}
                  className="px-5 py-2.5 rounded-full bg-purple-600/85 hover:bg-purple-500 text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 border border-purple-300/25 shadow-lg shadow-purple-600/25"
                >
                  <Video className="w-4 h-4" />
                  Join with Video
                </button>
              </div>
            </div>
          </div>
        )}

        {connecting && (
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
            <p className="text-[#8fb889] text-sm font-medium">Connecting to {channelName}...</p>
          </div>
        )}

        {connected && (
          <div className="flex-1 flex flex-col min-h-0 gap-3">
            {/* PRESENTATION MODE: Giant Google Meet shared screen + compact participant filmstrip */}
            {stage.mode === 'presentation' && (
              <>
                <div
                  ref={stageContainerRef}
                  data-testid="meet-presentation-stage"
                  className="relative flex-1 min-h-[260px] rounded-2xl overflow-hidden bg-black border border-sky-400/30 shadow-2xl flex flex-col"
                >
                  {/* Top overlay pill */}
                  <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
                    <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15">
                      <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
                      <Monitor className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="text-xs font-semibold text-white truncate max-w-[200px]">
                        {stage.stageType === 'local-screen'
                          ? 'You are presenting your screen'
                          : `${activeRemotePresenter?.username ?? 'Someone'} is presenting`}
                      </span>
                      {stage.stageType === 'local-screen' ? (
                        <span className="hidden sm:inline text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-sky-500/25 text-sky-200">
                          {localScreenHasAudio ? 'Audio shared' : 'No tab audio'}
                        </span>
                      ) : activeRemoteHasAudio ? (
                        <span className="hidden sm:inline text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200">
                          Audio Live
                        </span>
                      ) : null}
                    </div>

                    <div className="pointer-events-auto flex items-center gap-1.5">
                      {stage.stageType === 'remote-screen' && activeRemoteHasAudio && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15">
                          <button
                            type="button"
                            onClick={onToggleScreenAudioMute}
                            aria-label={screenAudioMuted ? 'Unmute screen audio' : 'Mute screen audio'}
                            className="text-white hover:text-sky-300 transition-colors"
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
                            className="w-16 sm:w-20 accent-emerald-400 cursor-pointer"
                          />
                        </div>
                      )}
                      {stage.stageType === 'local-screen' && (
                        <button
                          type="button"
                          onClick={onToggleScreenShare}
                          className="px-3 py-1.5 rounded-full bg-red-500/90 hover:bg-red-500 text-white text-xs font-semibold transition-colors"
                        >
                          Stop Presenting
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={toggleFullscreen}
                        aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen shared screen'}
                        className="w-8 h-8 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-white hover:bg-white/20 flex items-center justify-center transition-colors"
                      >
                        {isFullscreen ? (
                          <Minimize2 className="w-3.5 h-3.5" />
                        ) : (
                          <Maximize2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Shared screen video fills the stage cleanly */}
                  <div className="flex-1 min-h-0 flex items-center justify-center bg-black">
                    {stage.stageType === 'remote-screen' && activeRemoteScreenStream ? (
                      <VideoSurface
                        stream={activeRemoteScreenStream}
                        muted={true}
                        fit="contain"
                        className="w-full h-full"
                      />
                    ) : stage.stageType === 'local-screen' && localScreenStream ? (
                      <VideoSurface
                        stream={localScreenStream}
                        muted={true}
                        fit="contain"
                        className="w-full h-full opacity-95"
                      />
                    ) : (
                      <div className="text-slate-400 text-sm">Waiting for shared screen...</div>
                    )}
                  </div>

                  {stage.stageType === 'local-screen' && !localScreenHasAudio && (
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[11px] text-slate-200 pointer-events-none">
                      Tip: Enable &ldquo;Share tab audio&rdquo; or &ldquo;Share system audio&rdquo; in your browser picker so others can hear sound.
                    </div>
                  )}
                </div>

                {/* Participant filmstrip */}
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1 shrink-0">
                  {participants.map((p) => {
                    const camStream = getStreamForParticipant(p.userId);
                    const isLocal = p.userId === localUserId;
                    const isPresentingThis =
                      (p.userId === localUserId && hasLocalScreen) || remoteScreens.has(p.userId);
                    return (
                      <ParticipantTile
                        key={p.userId}
                        participant={p}
                        videoStream={camStream}
                        isLocal={isLocal}
                        compact
                        pinned={
                          isPresentingThis &&
                          ((stage.stageType === 'local-screen' && isLocal) ||
                            (stage.stageType === 'remote-screen' && stage.stageId === p.userId))
                        }
                        onClick={() => {
                          if (isPresentingThis) {
                            setPinnedStageId(isLocal ? 'local-screen' : `screen:${p.userId}`);
                          }
                        }}
                      />
                    );
                  })}
                </div>
              </>
            )}

            {/* SPOTLIGHT MODE: Pinned participant large + compact filmstrip */}
            {stage.mode === 'spotlight' && spotlightParticipant && (
              <>
                <div className="relative flex-1 min-h-[260px] flex items-center justify-center">
                  <div className="w-full h-full max-w-5xl">
                    <ParticipantTile
                      participant={spotlightParticipant}
                      videoStream={getStreamForParticipant(spotlightParticipant.userId)}
                      isLocal={spotlightParticipant.userId === localUserId}
                      pinned
                      fillStage
                      onClick={() => setPinnedStageId(null)}
                    />
                  </div>
                </div>
                {participants.length > 1 && (
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1 shrink-0">
                    {participants
                      .filter((p) => p.userId !== spotlightParticipant.userId)
                      .map((p) => (
                        <ParticipantTile
                          key={p.userId}
                          participant={p}
                          videoStream={getStreamForParticipant(p.userId)}
                          isLocal={p.userId === localUserId}
                          compact
                          onClick={() => setPinnedStageId(p.userId)}
                        />
                      ))}
                  </div>
                )}
              </>
            )}

            {/* GALLERY MODE: Responsive Google Meet tile grid */}
            {stage.mode === 'gallery' && (
              <div className="flex-1 min-h-0 overflow-y-auto flex items-center justify-center">
                {participants.length > 0 ? (
                  <div
                    data-testid="meet-gallery-grid"
                    className={`w-full mx-auto grid gap-3 ${getGalleryGridClass(participants.length)}`}
                  >
                    {participants.map((p) => (
                      <ParticipantTile
                        key={p.userId}
                        participant={p}
                        videoStream={getStreamForParticipant(p.userId)}
                        isLocal={p.userId === localUserId}
                        onClick={() => setPinnedStageId(p.userId)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 gap-2">
                    <Users className="w-8 h-8 text-slate-600" />
                    <p className="text-slate-400 text-sm">You&apos;re the only one here</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Google Meet style control dock */}
      {connected && (
        <footer className="border-t border-[#309C48]/25 bg-[#0b1811]/95 backdrop-blur-md px-3 sm:px-4 py-3 shrink-0">
          <div className="max-w-3xl mx-auto flex items-center justify-center gap-2 sm:gap-3 flex-wrap">
            <button
              type="button"
              data-testid="voice-toggle-mute"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
              className={`h-11 px-4 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all ${
                muted
                  ? 'bg-red-500 hover:bg-red-400 text-white shadow-md shadow-red-500/25'
                  : 'bg-[#162a1d] hover:bg-[#1f3b29] text-[#eef5ec] border border-[#309C48]/30'
              }`}
            >
              {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span className="hidden sm:inline">{muted ? 'Unmute' : 'Mute'}</span>
            </button>

            <button
              type="button"
              data-testid="voice-toggle-camera"
              onClick={onToggleCamera}
              aria-label={cameraEnabled ? 'Turn off camera' : 'Turn on camera'}
              className={`h-11 px-4 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all ${
                cameraEnabled
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-md shadow-emerald-500/25'
                  : 'bg-[#162a1d] hover:bg-[#1f3b29] text-[#eef5ec] border border-[#309C48]/30'
              }`}
            >
              {cameraEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              <span className="hidden sm:inline">{cameraEnabled ? 'Camera On' : 'Camera'}</span>
            </button>

            <button
              type="button"
              data-testid="voice-toggle-screen"
              onClick={onToggleScreenShare}
              aria-label={screenSharing ? 'Stop sharing screen' : 'Share screen with audio'}
              className={`h-11 px-4 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all ${
                screenSharing
                  ? 'bg-sky-500 hover:bg-sky-400 text-white shadow-md shadow-sky-500/25'
                  : 'bg-[#162a1d] hover:bg-[#1f3b29] text-[#eef5ec] border border-[#309C48]/30'
              }`}
            >
              {screenSharing ? <MonitorOff className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
              <span className="hidden sm:inline">
                {screenSharing ? 'Stop Share' : 'Share Screen'}
              </span>
              {screenSharing && localScreenHasAudio && (
                <Volume2 className="w-3.5 h-3.5 text-sky-100" />
              )}
            </button>

            {pinnedStageId && (
              <button
                type="button"
                onClick={() => setPinnedStageId(null)}
                aria-label="Reset layout"
                className="h-11 px-3.5 rounded-full bg-purple-600/35 hover:bg-purple-600/50 text-purple-100 border border-purple-400/30 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <PinOff className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Unpin</span>
              </button>
            )}

            <button
              type="button"
              data-testid="voice-leave-btn"
              onClick={onLeave}
              className="h-11 px-5 rounded-full bg-red-500 hover:bg-red-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors shadow-lg shadow-red-500/25"
            >
              <PhoneOff className="w-4 h-4" />
              <span>Leave</span>
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}

function ParticipantTile({
  participant,
  videoStream,
  isLocal,
  compact = false,
  pinned = false,
  fillStage = false,
  onClick,
}: {
  participant: VoiceParticipant;
  videoStream: MediaStream | null;
  isLocal: boolean;
  compact?: boolean;
  pinned?: boolean;
  fillStage?: boolean;
  onClick?: () => void;
}) {
  const hasVideo = videoStream !== null && (participant.cameraEnabled || !isLocal);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative overflow-hidden rounded-2xl bg-[#0e1f15] border transition-all text-left flex items-center justify-center ${
        compact
          ? 'w-40 h-24 sm:w-44 sm:h-28 shrink-0'
          : fillStage
            ? 'w-full h-full min-h-[260px]'
            : 'aspect-video w-full min-h-[160px]'
      } ${
        participant.speaking
          ? 'border-[#9CFC33] ring-2 ring-[#9CFC33]/40 shadow-lg shadow-emerald-500/15'
          : pinned
            ? 'border-sky-400/70 ring-1 ring-sky-400/40'
            : 'border-white/10 hover:border-[#86efac]/40'
      }`}
    >
      {hasVideo ? (
        <VideoSurface
          stream={videoStream}
          muted={true}
          fit="cover"
          mirrored={isLocal}
          className="absolute inset-0 w-full h-full"
        />
      ) : (
        <div className="relative flex items-center justify-center">
          <Avatar
            username={participant.username}
            avatarUrl={participant.avatarUrl}
            size={compact ? 42 : fillStage ? 112 : 76}
          />
          {participant.speaking && (
            <span className="absolute inset-0 rounded-full ring-4 ring-[#9CFC33]/55 animate-pulse" />
          )}
        </div>
      )}

      {/* Top-right pin/screen indicators */}
      <div className="absolute top-2 right-2 flex items-center gap-1">
        {participant.screenSharing && (
          <span className="px-1.5 py-0.5 rounded-full bg-sky-500/90 text-white text-[10px] font-semibold flex items-center gap-1 shadow">
            <Monitor className="w-2.5 h-2.5" />
            {!compact && <span>Presenting</span>}
          </span>
        )}
        <span
          className={`w-6 h-6 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center transition-opacity ${
            pinned ? 'opacity-100 text-sky-300' : 'opacity-0 group-hover:opacity-100 text-white/80'
          }`}
        >
          {pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
        </span>
      </div>

      {/* Bottom name & mic badge */}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1.5 pointer-events-none">
        <span className="px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-sm text-[11px] font-medium text-white truncate max-w-[75%]">
          {participant.username}
          {isLocal ? ' (You)' : ''}
        </span>
        <span
          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
            participant.muted ? 'bg-red-500/90' : 'bg-emerald-500/85'
          }`}
        >
          {participant.muted ? (
            <MicOff className="w-3 h-3 text-white" />
          ) : (
            <Mic className="w-3 h-3 text-white" />
          )}
        </span>
      </div>
    </button>
  );
}

function VideoSurface({
  stream,
  muted,
  fit = 'contain',
  mirrored = false,
  className = '',
}: {
  stream: MediaStream;
  muted: boolean;
  fit?: 'contain' | 'cover';
  mirrored?: boolean;
  className?: string;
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
      muted={muted}
      className={`${className} ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${
        mirrored ? '-scale-x-100' : ''
      }`}
    />
  );
}
