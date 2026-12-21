import { useState, useRef, useEffect, useCallback } from 'react';
import { Mic, Square, Loader2, Play, Pause } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface VoiceRecorderProps {
  roomId: string;
  profileId: string;
  username: string;
  canSend: boolean;
  subRoomId: string | null;
  onSent: () => void;
}

export function VoiceRecorder({ roomId, profileId, username, canSend, subRoomId, onSent }: VoiceRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [duration, setDuration] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        if (blob.size < 100) return;
        setUploading(true);
        const fileName = `${profileId}-${Date.now()}.webm`;
        const { error: upErr } = await supabase.storage
          .from('chat-voice')
          .upload(fileName, blob, { contentType: 'audio/webm' });
        if (upErr) {
          console.error('Voice upload failed:', upErr.message);
          setUploading(false);
          return;
        }
        const { data: urlData } = supabase.storage.from('chat-voice').getPublicUrl(fileName);
        const voiceUrl = urlData.publicUrl;
        const dur = duration;
        const insertPayload: Record<string, unknown> = {
          room_id: roomId,
          user_id: profileId,
          username,
          content: '',
          voice_url: voiceUrl,
          voice_duration: dur,
        };
        if (subRoomId) insertPayload.sub_room_id = subRoomId;
        const { error: msgErr } = await supabase.from('messages').insert(insertPayload);
        if (msgErr) console.error('Voice message insert failed:', msgErr.message);
        setUploading(false);
        onSent();
      };
      mr.start();
      setRecording(true);
      setDuration(0);
      timerRef.current = setInterval(() => {
        setDuration((d) => d + 1);
      }, 1000);
    } catch {
      console.error('Could not access microphone for voice recording');
    }
  }, [roomId, profileId, username, subRoomId, duration, onSent]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(false);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (!canSend) return null;

  if (uploading) {
    return (
      <div className="shrink-0 w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center">
        <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
      </div>
    );
  }

  if (recording) {
    return (
      <div className="shrink-0 flex items-center gap-2">
        <span className="text-xs text-red-400 font-mono tabular-nums">
          {Math.floor(duration / 60)}:{(duration % 60).toString().padStart(2, '0')}
        </span>
        <button
          onClick={stopRecording}
          className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-400 text-white flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95"
          aria-label="Stop recording"
        >
          <Square className="w-4 h-4" fill="currentColor" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={startRecording}
      className="shrink-0 w-10 h-10 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
      aria-label="Record voice message"
    >
      <Mic className="w-4 h-4" />
    </button>
  );
}

export function VoicePlayer({ url, duration }: { url: string; duration: number | null }) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const toggle = () => {
    if (!audioRef.current) {
      const a = new Audio(url);
      audioRef.current = a;
      a.addEventListener('timeupdate', () => {
        if (a.duration) setProgress((a.currentTime / a.duration) * 100);
      });
      a.addEventListener('ended', () => {
        setPlaying(false);
        setProgress(0);
      });
    }
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current.play();
      setPlaying(true);
    }
  };

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const dur = duration || 0;
  const label = `${Math.floor(dur / 60)}:${(dur % 60).toString().padStart(2, '0')}`;

  return (
    <div className="flex items-center gap-2 min-w-[180px]">
      <button
        onClick={toggle}
        className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center shrink-0 transition-colors"
        aria-label={playing ? 'Pause' : 'Play'}
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>
      <div className="flex-1">
        <div className="h-1.5 rounded-full bg-white/20 overflow-hidden">
          <div
            className="h-full bg-white/60 rounded-full transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className="text-[10px] text-white/70 mt-0.5 block">{label}</span>
      </div>
    </div>
  );
}
