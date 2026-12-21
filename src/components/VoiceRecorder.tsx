import { useState, useRef, useEffect, useCallback, type MouseEvent } from 'react';
import { Mic, Square, Loader2, Play, Pause, X, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Message } from '@/lib/types';
import {
  computeAudioProgress,
  computeElapsedSeconds,
  formatVoiceDuration,
  friendlyMicError,
  pickSupportedAudioMimeType,
} from '@/lib/voiceUtils';
import { isSafeAudioUrl, sanitizeStorageFilename } from '@/lib/security';

interface VoiceRecorderProps {
  roomId: string;
  profileId: string;
  username: string;
  canSend: boolean;
  subRoomId: string | null;
  replyToId?: string | null;
  onSent: (insertedMessage?: Message | null) => void | Promise<void>;
  onRecordingStateChange?: (recording: boolean, duration: number) => void;
}

export function VoiceRecorder({
  roomId,
  profileId,
  username,
  canSend,
  subRoomId,
  replyToId,
  onSent,
  onRecordingStateChange,
}: VoiceRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [duration, setDuration] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const startedAtRef = useRef<number>(0);
  const discardedRef = useRef<boolean>(false);

  const cleanupRecordingHandles = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startRecording = useCallback(async () => {
    setErrorMsg(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const isSupported =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? (mime: string) => MediaRecorder.isTypeSupported(mime)
          : undefined;
      const choice = pickSupportedAudioMimeType(isSupported);

      let mr: MediaRecorder;
      try {
        mr = new MediaRecorder(stream, {
          mimeType: choice.mimeType,
          audioBitsPerSecond: 48000,
        });
      } catch {
        try {
          mr = new MediaRecorder(stream, { mimeType: choice.mimeType });
        } catch {
          mr = new MediaRecorder(stream);
        }
      }

      mediaRecorderRef.current = mr;
      chunksRef.current = [];
      discardedRef.current = false;
      startedAtRef.current = Date.now();

      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mr.onerror = () => {
        cleanupRecordingHandles();
        setRecording(false);
        setErrorMsg('Recording error occurred. Please try again.');
      };

      mr.onstop = async () => {
        cleanupRecordingHandles();
        setRecording(false);

        if (discardedRef.current) {
          chunksRef.current = [];
          return;
        }

        const elapsed = computeElapsedSeconds(startedAtRef.current);
        const resolvedMime =
          mr.mimeType && mr.mimeType.startsWith('audio/')
            ? mr.mimeType
            : choice.mimeType;
        const ext = resolvedMime.includes('mp4')
          ? 'm4a'
          : resolvedMime.includes('ogg')
            ? 'ogg'
            : choice.extension;

        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        chunksRef.current = [];

        if (blob.size === 0) {
          setErrorMsg('No audio was captured. Try recording a bit longer.');
          return;
        }

        setUploading(true);
        try {
          const safeExt = sanitizeStorageFilename(ext).replace(/[^a-z0-9]/gi, '') || 'webm';
          const fileName = sanitizeStorageFilename(`${profileId}-${Date.now()}.${safeExt}`);
          const { error: upErr } = await supabase.storage
            .from('chat-voice')
            .upload(fileName, blob, { contentType: resolvedMime });
          if (upErr) {
            throw new Error(upErr.message || 'Voice upload failed.');
          }

          const { data: urlData } = supabase.storage
            .from('chat-voice')
            .getPublicUrl(fileName);
          const voiceUrl = urlData?.publicUrl;
          if (!voiceUrl || !isSafeAudioUrl(voiceUrl)) {
            throw new Error('Could not generate valid audio URL.');
          }

          const insertPayload: Record<string, unknown> = {
            room_id: roomId,
            user_id: profileId,
            username,
            content: '',
            voice_url: voiceUrl,
            voice_duration: elapsed,
          };
          if (subRoomId) insertPayload.sub_room_id = subRoomId;
          if (replyToId) insertPayload.reply_to = replyToId;

          const { data: inserted, error: msgErr } = await supabase
            .from('messages')
            .insert(insertPayload)
            .select(
              'id, user_id, username, content, created_at, room_id, sub_room_id, image_url, voice_url, voice_duration, poll_id, meeting_id, reply_to',
            )
            .maybeSingle();

          if (msgErr) {
            throw new Error(msgErr.message || 'Could not send voice message.');
          }

          await onSent((inserted as Message | null) ?? null);
        } catch (err) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Failed to send voice message.',
          );
        } finally {
          setUploading(false);
        }
      };

      mr.start(250);
      setRecording(true);
      setDuration(0);
      timerRef.current = setInterval(() => {
        setDuration((d) => d + 1);
      }, 1000);
    } catch (err) {
      cleanupRecordingHandles();
      setRecording(false);
      let frameBlocked = false;
      let permissionState: string | undefined;
      try {
        const docWithPolicy = document as unknown as {
          permissionsPolicy?: { allowsFeature?: (f: string) => boolean };
          featurePolicy?: { allowsFeature?: (f: string) => boolean };
        };
        const policy = docWithPolicy.permissionsPolicy ?? docWithPolicy.featurePolicy;
        if (policy?.allowsFeature && policy.allowsFeature('microphone') === false) {
          frameBlocked = true;
        }
        if (navigator.permissions?.query) {
          const permStatus = await navigator.permissions.query({
            name: 'microphone' as PermissionName,
          });
          permissionState = permStatus.state;
        }
      } catch {
        // Ignore diagnostic check errors
      }
      setErrorMsg(friendlyMicError(err, { frameBlocked, permissionState }));
    }
  }, [roomId, profileId, username, subRoomId, replyToId, onSent, cleanupRecordingHandles]);

  const stopAndSendRecording = useCallback(() => {
    discardedRef.current = false;
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      try {
        mr.requestData();
      } catch {
        // Not all browsers allow requestData right before stop
      }
      mr.stop();
    } else {
      cleanupRecordingHandles();
      setRecording(false);
    }
  }, [cleanupRecordingHandles]);

  const cancelRecording = useCallback(() => {
    discardedRef.current = true;
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      mr.stop();
    } else {
      cleanupRecordingHandles();
      setRecording(false);
    }
  }, [cleanupRecordingHandles]);

  useEffect(() => {
    onRecordingStateChange?.(recording, duration);
  }, [recording, duration, onRecordingStateChange]);

  useEffect(() => {
    return () => {
      onRecordingStateChange?.(false, 0);
      discardedRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupRecordingHandles();
    };
  }, [cleanupRecordingHandles, onRecordingStateChange]);

  if (!canSend) return null;

  return (
    <div className="relative shrink-0 flex items-center">
      {errorMsg && (
        <div
          role="alert"
          data-testid="voice-error-banner"
          className="absolute bottom-full left-0 mb-2 z-50 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-950/95 border border-rose-500/50 text-rose-100 text-xs shadow-xl w-max max-w-[260px]"
        >
          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span className="leading-snug">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-300 hover:text-white shrink-0"
            aria-label="Dismiss voice error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {uploading ? (
        <div
          data-testid="voice-uploading"
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#102b1b] border border-[#48C078]/40 flex items-center justify-center"
          aria-label="Sending voice message"
        >
          <Loader2 className="w-4 h-4 animate-spin text-[#9CFC33]" />
        </div>
      ) : recording ? (
        <div
          data-testid="voice-recording-controls"
          className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-[#13291b]/95 border border-rose-500/50 shadow-lg"
        >
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse ml-1" />
          <span
            data-testid="voice-recording-timer"
            className="text-xs text-rose-200 font-mono tabular-nums px-1"
          >
            {formatVoiceDuration(duration)}
          </span>
          <button
            type="button"
            data-testid="voice-cancel-btn"
            onClick={cancelRecording}
            className="w-7 h-7 rounded-full bg-[#1d3927] hover:bg-[#274b34] text-[#b9c7b5] hover:text-white flex items-center justify-center transition-colors"
            aria-label="Cancel voice recording"
            title="Cancel recording"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="voice-send-btn"
            onClick={stopAndSendRecording}
            className="w-7 h-7 rounded-full bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center shadow-md transition-transform hover:scale-105 active:scale-95"
            aria-label="Stop recording"
            title="Stop and send voice message"
          >
            <Square className="w-3 h-3" fill="currentColor" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          data-testid="voice-record-btn"
          onClick={startRecording}
          className="shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-full iphone-glass-btn iphone-glass-btn-subtle text-[#b9c7b5] hover:text-white flex items-center justify-center transition-colors"
          aria-label="Record voice message"
          title="Record voice message"
        >
          <Mic className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export function VoicePlayer({ url, duration }: { url: string; duration: number | null }) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [resolvedDuration, setResolvedDuration] = useState<number>(duration || 0);
  const [playError, setPlayError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setResolvedDuration(duration || 0);
  }, [duration]);

  useEffect(() => {
    setPlaying(false);
    setProgress(0);
    setCurrentSec(0);
    setPlayError(null);
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
    };
  }, [url]);

  const ensureAudio = useCallback(() => {
    if (!isSafeAudioUrl(url)) {
      setPlayError('Invalid or unsupported audio URL');
      return null;
    }
    if (audioRef.current) {
      return audioRef.current;
    }
    const a = new Audio(url);
    a.preload = 'metadata';

    a.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(a.duration) && a.duration > 0) {
        setResolvedDuration(a.duration);
      }
    });

    a.addEventListener('durationchange', () => {
      if (Number.isFinite(a.duration) && a.duration > 0) {
        setResolvedDuration(a.duration);
      }
    });

    a.addEventListener('timeupdate', () => {
      const { progressPct, effectiveDuration } = computeAudioProgress(
        a.currentTime,
        a.duration,
        duration,
      );
      if (effectiveDuration > 0) {
        setResolvedDuration(effectiveDuration);
      }
      setCurrentSec(a.currentTime);
      setProgress(progressPct);
    });

    a.addEventListener('ended', () => {
      setPlaying(false);
      setProgress(0);
      setCurrentSec(0);
    });

    a.addEventListener('error', () => {
      setPlaying(false);
      setPlayError('Unable to play audio');
    });

    audioRef.current = a;
    return a;
  }, [url, duration]);

  const toggle = async () => {
    setPlayError(null);
    const a = ensureAudio();
    if (!a) return;
    if (playing) {
      a.pause();
      setPlaying(false);
      return;
    }
    try {
      await a.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
      setPlayError('Playback blocked or unsupported audio format');
    }
  };

  const handleSeek = (e: MouseEvent<HTMLDivElement>) => {
    const a = audioRef.current;
    if (!a) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const targetDur =
      Number.isFinite(a.duration) && a.duration > 0 ? a.duration : resolvedDuration;
    if (targetDur > 0) {
      a.currentTime = ratio * targetDur;
      setCurrentSec(a.currentTime);
      setProgress(ratio * 100);
    }
  };

  const label = playing
    ? `${formatVoiceDuration(currentSec)} / ${formatVoiceDuration(resolvedDuration)}`
    : formatVoiceDuration(resolvedDuration);

  return (
    <div data-testid="voice-player" className="flex flex-col gap-1 min-w-[190px]">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          data-testid="voice-play-btn"
          onClick={toggle}
          className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center shrink-0 transition-colors"
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>
        <div className="flex-1 min-w-0">
          <div
            onClick={handleSeek}
            className="h-2 rounded-full bg-white/20 overflow-hidden cursor-pointer"
          >
            <div
              className="h-full bg-[#9CFC33]/90 rounded-full transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span
            data-testid="voice-duration-label"
            className="text-[10px] text-white/80 mt-0.5 block font-mono tabular-nums"
          >
            {label}
          </span>
        </div>
      </div>
      {playError && (
        <span className="text-[10px] text-rose-300">{playError}</span>
      )}
    </div>
  );
}
