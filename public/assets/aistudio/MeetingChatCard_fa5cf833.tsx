import { useState } from 'react';
import { Calendar, Clock, Video, MapPin, Users, Copy, Check, ExternalLink } from 'lucide-react';
import type { Meeting, MeetingRsvpStatus } from '@/lib/types';

interface MeetingChatCardProps {
  meeting: Meeting;
  profileId: string;
  onRsvp: (status: MeetingRsvpStatus) => Promise<boolean>;
}

function formatStart(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
    time: d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
  };
}

function isLink(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

export function MeetingChatCard({ meeting, profileId, onRsvp }: MeetingChatCardProps) {
  const [busy, setBusy] = useState<MeetingRsvpStatus | null>(null);
  const [rsvpError, setRsvpError] = useState(false);
  const [copied, setCopied] = useState(false);

  const isOnline = meeting.meeting_type === 'online';
  const { date, time } = formatStart(meeting.starts_at);
  const myStatus = meeting.rsvps.find((r) => r.user_id === profileId)?.status ?? null;
  const acceptedCount = meeting.rsvps.filter((r) => r.status === 'accepted').length;
  const declinedCount = meeting.rsvps.filter((r) => r.status === 'declined').length;

  const handleRsvp = async (status: MeetingRsvpStatus) => {
    if (busy) return;
    setBusy(status);
    setRsvpError(false);
    const ok = await onRsvp(status);
    setBusy(null);
    if (!ok) setRsvpError(true);
  };

  const copyLocation = async () => {
    try {
      await navigator.clipboard.writeText(meeting.location);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="w-full sm:w-[300px] rounded-2xl border border-slate-700 bg-slate-900 shadow-lg overflow-hidden">
      <div className="px-4 pt-4 pb-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
              isOnline ? 'bg-sky-500/15 text-sky-300' : 'bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {isOnline ? <Video className="w-3 h-3" /> : <MapPin className="w-3 h-3" />}
            {isOnline ? 'Online' : 'Offline'}
          </span>
          <span className="text-[11px] text-slate-400">Meeting</span>
        </div>
        <h3 className="text-sm font-semibold text-slate-100 leading-snug break-words">{meeting.title}</h3>
        {meeting.description && (
          <p className="text-xs text-slate-400 leading-relaxed line-clamp-3 break-words">{meeting.description}</p>
        )}
      </div>

      <div className="px-4 py-3 space-y-2 border-t border-slate-800 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>{date}</span>
        </div>
        <div className="flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>{time}</span>
        </div>
        <div className="flex items-center gap-2 min-w-0">
          {isOnline ? (
            <Video className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          ) : (
            <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          )}
          {isOnline && isLink(meeting.location) ? (
            <a
              href={meeting.location}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 min-w-0 text-sky-300 hover:text-sky-200 underline underline-offset-2 truncate"
            >
              <span className="truncate">Join meeting</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          ) : (
            <span className="truncate">{meeting.location}</span>
          )}
          <button
            onClick={copyLocation}
            className="ml-auto shrink-0 p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label={isOnline ? 'Copy meeting link' : 'Copy address'}
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
        <div className="flex items-center gap-2">
          <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>
            {acceptedCount} going · {declinedCount} declined
          </span>
        </div>
      </div>

      <div className="px-4 pb-4 pt-2 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => handleRsvp('accepted')}
            disabled={busy !== null}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all disabled:opacity-50 ${
              myStatus === 'accepted'
                ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {myStatus === 'accepted' && <Check className="w-3.5 h-3.5" />}
            Accept
          </button>
          <button
            onClick={() => handleRsvp('declined')}
            disabled={busy !== null}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all disabled:opacity-50 ${
              myStatus === 'declined'
                ? 'bg-red-500/80 text-white'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            Decline
          </button>
        </div>
        {rsvpError && <p className="text-[11px] text-red-400">Could not update your response. Try again.</p>}
      </div>
    </div>
  );
}
