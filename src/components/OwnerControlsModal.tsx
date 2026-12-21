import { useEffect, useState, type FormEvent } from 'react';
import {
  Crown,
  Disc3,
  Loader2,
  Search,
  Shield,
  Sparkles,
  Square,
  Timer,
  X,
} from 'lucide-react';
import type { Profile } from '@/lib/types';
import { displayName } from '@/lib/types';
import {
  formatAbuseCountdown,
  type AdminAbuseStatus,
} from '@/lib/adminAbuse';
import {
  getRoleBadge,
  isOwnerProfile,
  isPrimaryOwnerUsername,
} from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/Avatar';

interface OwnerControlsModalProps {
  open: boolean;
  onClose: () => void;
  currentProfile: Profile;
  adminAbuseStatus: AdminAbuseStatus;
  onScheduleAdminAbuse: (params: {
    title: string;
    startsAtIso: string;
    durationMinutes: number;
  }) => Promise<{ ok: boolean; message?: string }>;
  onStopAdminAbuse: (eventId?: string) => Promise<{ ok: boolean; message?: string }>;
  onSendBroadcast?: (params: {
    message: string;
    senderId: string;
    senderName: string;
    durationSeconds?: number;
  }) => Promise<{ ok: boolean; message?: string }>;
  onClearBroadcast?: () => Promise<{ ok: boolean }>;
  onFetchUsers: () => Promise<Profile[]>;
  onSetUserRole: (
    targetUserId: string,
    opts: { permanentOwner?: boolean; modDurationMinutes?: number | null },
  ) => Promise<{ ok: boolean; message?: string; profile?: Profile }>;
}

const DURATION_PRESETS = [
  { label: '2m', minutes: 2 },
  { label: '10m', minutes: 10 },
  { label: '30m', minutes: 30 },
  { label: '1h', minutes: 60 },
];

const MOD_DURATION_PRESETS = [
  { label: '15m', minutes: 15 },
  { label: '1h', minutes: 60 },
  { label: '6h', minutes: 360 },
  { label: '24h', minutes: 1440 },
];

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function OwnerControlsModal({
  open,
  onClose,
  currentProfile,
  adminAbuseStatus,
  onScheduleAdminAbuse,
  onStopAdminAbuse,
  onSendBroadcast,
  onClearBroadcast,
  onFetchUsers,
  onSetUserRole,
}: OwnerControlsModalProps) {
  const [tab, setTab] = useState<'abuse' | 'roles'>('abuse');

  // Admin Abuse scheduler state
  const [title, setTitle] = useState('Admin Abuse Party');
  const [startMode, setStartMode] = useState<'now' | 'scheduled'>('now');
  const [scheduledLocal, setScheduledLocal] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 5 * 60_000)),
  );
  const [durationMinutes, setDurationMinutes] = useState(10);
  const [abuseBusy, setAbuseBusy] = useState(false);
  const [abuseNotice, setAbuseNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcastDurationSec, setBroadcastDurationSec] = useState(15);
  const [broadcastBusy, setBroadcastBusy] = useState(false);

  // Role management state
  const [users, setUsers] = useState<Profile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [search, setSearch] = useState('');
  const [customModMinutes, setCustomModMinutes] = useState('30');
  const [roleBusyId, setRoleBusyId] = useState<string | null>(null);
  const [roleNotice, setRoleNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  useEffect(() => {
    if (!open) return;
    setAbuseNotice(null);
    setRoleNotice(null);
    setScheduledLocal(toLocalDateTimeInput(new Date(Date.now() + 5 * 60_000)));
  }, [open]);

  useEffect(() => {
    if (!open || tab !== 'roles') return;
    let cancelled = false;

    const refreshUsers = async (showSpinner: boolean) => {
      if (showSpinner) setLoadingUsers(true);
      try {
        const list = await onFetchUsers();
        if (!cancelled) setUsers(list);
      } finally {
        if (!cancelled && showSpinner) setLoadingUsers(false);
      }
    };

    void refreshUsers(true);

    const ch = supabase
      .channel('owner-roles-live-profiles')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        () => {
          void refreshUsers(false);
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(ch);
    };
  }, [open, tab, onFetchUsers]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !isOwnerProfile(currentProfile)) return null;

  const handleScheduleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (abuseBusy) return;
    setAbuseBusy(true);
    setAbuseNotice(null);

    const startsAtIso =
      startMode === 'now'
        ? new Date().toISOString()
        : new Date(scheduledLocal).toISOString();

    const res = await onScheduleAdminAbuse({
      title: title.trim() || 'Admin Abuse Party',
      startsAtIso,
      durationMinutes,
    });
    setAbuseBusy(false);
    if (!res.ok) {
      setAbuseNotice({ text: res.message || 'Could not schedule Admin Abuse.', tone: 'err' });
      return;
    }
    setAbuseNotice({
      text:
        startMode === 'now'
          ? 'Disco Ball Admin Abuse event is now LIVE!'
          : 'Admin Abuse event scheduled!',
      tone: 'ok',
    });
  };

  const handleStopAbuse = async (eventId?: string) => {
    setAbuseBusy(true);
    const res = await onStopAdminAbuse(eventId);
    setAbuseBusy(false);
    if (!res.ok) {
      setAbuseNotice({ text: res.message || 'Failed to stop event.', tone: 'err' });
    } else {
      setAbuseNotice({ text: 'Admin Abuse event stopped.', tone: 'ok' });
    }
  };

  const handleSendBroadcast = async () => {
    if (!onSendBroadcast || broadcastBusy) return;
    setBroadcastBusy(true);
    setAbuseNotice(null);
    const res = await onSendBroadcast({
      message: broadcastText,
      senderId: currentProfile.id,
      senderName: displayName(currentProfile),
      durationSeconds: broadcastDurationSec,
    });
    setBroadcastBusy(false);
    if (!res.ok) {
      setAbuseNotice({ text: res.message || 'Could not send broadcast.', tone: 'err' });
      return;
    }
    setBroadcastText('');
    setAbuseNotice({ text: 'Broadcast displayed across everyone’s screen!', tone: 'ok' });
  };

  const handleClearBroadcast = async () => {
    if (!onClearBroadcast || broadcastBusy) return;
    setBroadcastBusy(true);
    await onClearBroadcast();
    setBroadcastBusy(false);
    setAbuseNotice({ text: 'Cleared live screen broadcast.', tone: 'ok' });
  };

  const handleTogglePermanentOwner = async (user: Profile) => {
    if (roleBusyId) return;
    setRoleBusyId(user.id);
    setRoleNotice(null);
    const nextOwner = user.is_permanent_owner !== true;
    const res = await onSetUserRole(user.id, { permanentOwner: nextOwner });
    setRoleBusyId(null);
    if (!res.ok) {
      setRoleNotice({ text: res.message || 'Failed to update owner role.', tone: 'err' });
      return;
    }
    setUsers((prev) =>
      prev.map((u) =>
        u.id === user.id ? { ...u, ...(res.profile ?? {}), is_permanent_owner: nextOwner } : u,
      ),
    );
    setRoleNotice({
      text: nextOwner
        ? `${displayName(user)} granted Permanent Owner access.`
        : `Revoked Owner access from ${displayName(user)}.`,
      tone: 'ok',
    });
  };

  const handleSetTimedMod = async (user: Profile, minutes: number | null) => {
    if (roleBusyId) return;
    setRoleBusyId(user.id);
    setRoleNotice(null);
    const res = await onSetUserRole(user.id, { modDurationMinutes: minutes });
    setRoleBusyId(null);
    if (!res.ok) {
      setRoleNotice({ text: res.message || 'Failed to update mod access.', tone: 'err' });
      return;
    }
    const nextExpires =
      minutes === null || minutes <= 0
        ? null
        : res.profile?.mod_expires_at ?? new Date(Date.now() + minutes * 60_000).toISOString();
    setUsers((prev) =>
      prev.map((u) =>
        u.id === user.id ? { ...u, ...(res.profile ?? {}), mod_expires_at: nextExpires } : u,
      ),
    );
    setRoleNotice({
      text:
        minutes === null || minutes <= 0
          ? `Revoked timed Mod access from ${displayName(user)}.`
          : `Granted ${minutes}m Timed Mod access to ${displayName(user)} (chat mod only).`,
      tone: 'ok',
    });
  };

  const filteredUsers = users.filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.username.toLowerCase().includes(q) ||
      (u.display_name || '').toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Owner Controls"
        data-testid="owner-controls-modal"
        className="ios-liquid-panel ios-spring-pop w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-purple-400/40 shadow-2xl overflow-hidden text-[#eef5ec]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b border-purple-400/30 flex items-center justify-between gap-3 shrink-0"
          style={{
            background:
              'linear-gradient(135deg, rgba(44, 18, 72, 0.85) 0%, rgba(12, 40, 24, 0.92) 100%)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/45 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-[#fde047]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#eef5ec] truncate">
                Owner Controls & Admin Abuse
              </h2>
              <p className="text-xs text-purple-200/80 truncate">
                Schedule Disco Party events and assign Owner or Timed Mod roles
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close owner controls"
            data-testid="owner-controls-close-btn"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#b9c7b5] hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 py-2.5 border-b border-[#309C48]/30 flex items-center gap-2 bg-[#0a1610]/90 shrink-0">
          <button
            type="button"
            data-testid="owner-tab-abuse"
            onClick={() => setTab('abuse')}
            className={`iphone-glass-btn px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 ${
              tab === 'abuse'
                ? 'iphone-glass-btn-active text-white'
                : 'iphone-glass-btn-subtle text-[#b9c7b5]'
            }`}
          >
            <Disc3 className="w-3.5 h-3.5 text-[#c084fc]" />
            <span>Admin Abuse 🪩</span>
          </button>
          <button
            type="button"
            data-testid="owner-tab-roles"
            onClick={() => setTab('roles')}
            className={`iphone-glass-btn px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 ${
              tab === 'roles'
                ? 'iphone-glass-btn-active text-white'
                : 'iphone-glass-btn-subtle text-[#b9c7b5]'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-[#fde047]" />
            <span>Roles & Access</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          {tab === 'abuse' ? (
            <>
              {/* Current status card */}
              <div
                className="rounded-2xl p-4 border border-purple-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{
                  background:
                    adminAbuseStatus.phase === 'active'
                      ? 'linear-gradient(135deg, rgba(112, 26, 117, 0.55) 0%, rgba(16, 62, 34, 0.72) 100%)'
                      : 'linear-gradient(135deg, rgba(30, 18, 50, 0.65) 0%, rgba(10, 28, 18, 0.75) 100%)',
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-2xl shrink-0" aria-hidden="true">
                    🪩
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-purple-200">
                      {adminAbuseStatus.phase === 'active'
                        ? 'Live Disco Event Active'
                        : adminAbuseStatus.phase === 'scheduled'
                          ? 'Upcoming Scheduled Event'
                          : 'No Active Event'}
                    </p>
                    <p className="text-sm font-semibold text-white truncate">
                      {adminAbuseStatus.activeEvent
                        ? `${adminAbuseStatus.activeEvent.title} · ${formatAbuseCountdown(
                            adminAbuseStatus.remainingMs,
                          )} left`
                        : adminAbuseStatus.nextScheduledEvent
                          ? `${adminAbuseStatus.nextScheduledEvent.title} · starts in ${formatAbuseCountdown(
                              adminAbuseStatus.startsInMs,
                            )}`
                          : 'Schedule or launch an Admin Abuse disco party below.'}
                    </p>
                  </div>
                </div>
                {(adminAbuseStatus.phase === 'active' ||
                  adminAbuseStatus.phase === 'scheduled') && (
                  <button
                    type="button"
                    data-testid="owner-stop-abuse-btn"
                    disabled={abuseBusy}
                    onClick={() =>
                      handleStopAbuse(
                        adminAbuseStatus.activeEvent?.id ??
                          adminAbuseStatus.nextScheduledEvent?.id,
                      )
                    }
                    className="iphone-glass-btn iphone-glass-btn-danger px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {adminAbuseStatus.phase === 'active' ? 'Stop Event' : 'Cancel'}
                    </span>
                  </button>
                )}
              </div>

              {abuseNotice && (
                <div
                  role="status"
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                    abuseNotice.tone === 'err'
                      ? 'bg-rose-950/60 border-rose-400/50 text-rose-200'
                      : 'bg-emerald-950/60 border-emerald-400/50 text-emerald-100'
                  }`}
                >
                  {abuseNotice.text}
                </div>
              )}

              <form onSubmit={handleScheduleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="abuse-title-input"
                    className="text-[11px] font-semibold text-[#b9c7b5] uppercase tracking-wider block mb-1.5"
                  >
                    Event Name
                  </label>
                  <input
                    id="abuse-title-input"
                    data-testid="abuse-title-input"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={60}
                    placeholder="Admin Abuse Party"
                    className="w-full px-3.5 py-2.5 bg-[#07110a]/90 border border-purple-400/40 rounded-xl text-sm text-white placeholder-[#68846a] focus:outline-none focus:ring-2 focus:ring-purple-400/50"
                  />
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-[#b9c7b5] uppercase tracking-wider block mb-1.5">
                    When to Start
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="abuse-start-now-radio"
                      onClick={() => setStartMode('now')}
                      className={`iphone-glass-btn px-3.5 py-2 rounded-xl text-xs font-bold ${
                        startMode === 'now'
                          ? 'iphone-glass-btn-active text-white'
                          : 'iphone-glass-btn-subtle text-[#b9c7b5]'
                      }`}
                    >
                      Start Immediately
                    </button>
                    <button
                      type="button"
                      data-testid="abuse-start-later-radio"
                      onClick={() => setStartMode('scheduled')}
                      className={`iphone-glass-btn px-3.5 py-2 rounded-xl text-xs font-bold ${
                        startMode === 'scheduled'
                          ? 'iphone-glass-btn-active text-white'
                          : 'iphone-glass-btn-subtle text-[#b9c7b5]'
                      }`}
                    >
                      Schedule Date & Time
                    </button>
                  </div>
                  {startMode === 'scheduled' && (
                    <input
                      type="datetime-local"
                      data-testid="abuse-datetime-input"
                      value={scheduledLocal}
                      onChange={(e) => setScheduledLocal(e.target.value)}
                      className="mt-2.5 w-full px-3.5 py-2 bg-[#07110a]/90 border border-purple-400/40 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-purple-400/50"
                    />
                  )}
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-[#b9c7b5] uppercase tracking-wider block mb-1.5">
                    Duration (minutes)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {DURATION_PRESETS.map((p) => (
                      <button
                        key={p.minutes}
                        type="button"
                        onClick={() => setDurationMinutes(p.minutes)}
                        className={`iphone-glass-btn px-3 py-1.5 rounded-xl text-xs font-bold ${
                          durationMinutes === p.minutes
                            ? 'iphone-glass-btn-active text-white'
                            : 'iphone-glass-btn-subtle text-[#b9c7b5]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={1440}
                      value={durationMinutes}
                      onChange={(e) =>
                        setDurationMinutes(Math.max(1, Number(e.target.value) || 1))
                      }
                      aria-label="Custom duration in minutes"
                      className="w-24 px-3 py-1.5 bg-[#07110a]/90 border border-purple-400/40 rounded-xl text-xs text-white tabular-nums focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  data-testid="launch-admin-abuse-btn"
                  disabled={abuseBusy}
                  className="w-full iphone-glass-btn iphone-glass-btn-primary py-3 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {abuseBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-[#fde047]" />
                  )}
                  <span>
                    {startMode === 'now'
                      ? 'Start Admin Abuse Now 🪩'
                      : 'Schedule Admin Abuse Event 🪩'}
                  </span>
                </button>
              </form>

              {onSendBroadcast && (
                <div className="rounded-2xl p-4 border border-[#fde047]/35 bg-[#120b1f]/85 space-y-3">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#fde047] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Live Center-Screen Broadcast</span>
                    </h3>
                    <p className="text-[11px] text-purple-200/75 mt-0.5">
                      Whatever you type shows up in huge bold glowing text in the middle of the screen.
                    </p>
                  </div>

                  <input
                    type="text"
                    data-testid="owner-broadcast-input"
                    value={broadcastText}
                    onChange={(e) => setBroadcastText(e.target.value)}
                    maxLength={180}
                    placeholder="Type announcement to flash across the screen..."
                    className="w-full px-3.5 py-2.5 bg-[#07110a]/90 border border-[#fde047]/35 rounded-xl text-sm text-white placeholder-[#68846a] focus:outline-none focus:ring-2 focus:ring-[#fde047]/45"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-[#9eb6a0]">Show for:</span>
                      {[10, 15, 30, 60].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setBroadcastDurationSec(sec)}
                          className={`iphone-glass-btn px-2.5 py-1 rounded-lg text-[11px] font-bold tabular-nums ${
                            broadcastDurationSec === sec
                              ? 'iphone-glass-btn-active text-white'
                              : 'iphone-glass-btn-subtle text-[#b9c7b5]'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      {onClearBroadcast && (
                        <button
                          type="button"
                          data-testid="owner-broadcast-clear-btn"
                          disabled={broadcastBusy}
                          onClick={handleClearBroadcast}
                          className="iphone-glass-btn iphone-glass-btn-subtle px-3 py-1.5 rounded-xl text-xs font-semibold text-purple-200 hover:text-white disabled:opacity-50"
                        >
                          Clear
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="owner-broadcast-send-btn"
                        disabled={broadcastBusy || !broadcastText.trim()}
                        onClick={handleSendBroadcast}
                        className="iphone-glass-btn iphone-glass-btn-primary px-4 py-1.5 rounded-xl text-xs font-bold text-white disabled:opacity-50"
                      >
                        Show on Screen
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl p-3 bg-[#091510]/85 border border-purple-400/30 text-xs text-[#b9c7b5] leading-relaxed">
                <strong className="text-[#eef5ec]">Permanent Owner</strong> grants full owner
                powers (unlimited Dopes, All Created Rooms, delete any room, Admin Abuse, and
                roles). <strong className="text-[#c084fc]">Timed Mod</strong> grants chat
                message moderation for a chosen duration — without unlimited Dopes or All
                Created Rooms access.
              </div>

              {roleNotice && (
                <div
                  role="status"
                  data-testid="owner-role-notice"
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                    roleNotice.tone === 'err'
                      ? 'bg-rose-950/60 border-rose-400/50 text-rose-200'
                      : 'bg-emerald-950/60 border-emerald-400/50 text-emerald-100'
                  }`}
                >
                  {roleNotice.text}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#78967a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search registered users..."
                    className="w-full pl-9 pr-3 py-2 bg-[#07110a] border border-purple-400/35 rounded-xl text-sm text-white placeholder-[#68846a] focus:outline-none focus:ring-2 focus:ring-purple-400/40"
                  />
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  <Timer className="w-3.5 h-3.5 text-[#c084fc] shrink-0" />
                  <span className="text-[#9eb6a0] whitespace-nowrap">Custom Mod (m):</span>
                  <input
                    type="number"
                    min={1}
                    max={43200}
                    value={customModMinutes}
                    onChange={(e) => setCustomModMinutes(e.target.value)}
                    className="w-16 px-2 py-1.5 bg-[#07110a] border border-purple-400/35 rounded-lg text-white text-xs tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              {loadingUsers ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="w-5 h-5 animate-spin text-[#9CFC33]" />
                </div>
              ) : filteredUsers.length === 0 ? (
                <p className="text-center text-xs text-[#78967a] py-6">
                  No users found.
                </p>
              ) : (
                <ul className="divide-y divide-[#309C48]/20 rounded-xl border border-[#309C48]/30 overflow-hidden bg-[#07120b]/80">
                  {filteredUsers.map((u) => {
                    const badge = getRoleBadge(u);
                    const isPrimary = isPrimaryOwnerUsername(u.username);
                    const isPermOwner = u.is_permanent_owner === true;
                    const busy = roleBusyId === u.id;
                    const customMinsNum = Math.max(1, Math.round(Number(customModMinutes) || 30));

                    return (
                      <li
                        key={u.id}
                        data-testid={`role-user-row-${u.id}`}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar
                            username={u.username}
                            avatarUrl={u.avatar_url}
                            designId={u.equipped_design_id}
                            size={36}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-[#eef5ec] truncate">
                                {displayName(u)}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  badge.kind === 'primary-owner' ||
                                  badge.kind === 'permanent-owner'
                                    ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                                    : badge.kind === 'timed-mod' || badge.kind === 'legacy-mod'
                                      ? 'bg-purple-500/25 border-purple-400/50 text-purple-200'
                                      : 'bg-white/5 border-white/15 text-[#9eb6a0]'
                                }`}
                              >
                                {badge.label}
                              </span>
                            </div>
                            <p className="text-xs text-[#8fb889] truncate">@{u.username}</p>
                          </div>
                        </div>

                        {!isPrimary && u.id !== currentProfile.id && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              data-testid={`toggle-perm-owner-${u.id}`}
                              disabled={busy}
                              onClick={() => handleTogglePermanentOwner(u)}
                              className={`iphone-glass-btn px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${
                                isPermOwner
                                  ? 'iphone-glass-btn-danger text-rose-100'
                                  : 'iphone-glass-btn-primary text-white'
                              } disabled:opacity-50`}
                            >
                              {isPermOwner ? 'Revoke Owner' : 'Make Owner'}
                            </button>

                            {MOD_DURATION_PRESETS.map((preset) => (
                              <button
                                key={preset.minutes}
                                type="button"
                                data-testid={`grant-mod-${preset.minutes}-${u.id}`}
                                disabled={busy}
                                onClick={() => handleSetTimedMod(u, preset.minutes)}
                                className="iphone-glass-btn iphone-glass-btn-subtle px-2 py-1.5 rounded-lg text-[11px] font-semibold text-purple-200 hover:text-white disabled:opacity-50"
                              >
                                Mod {preset.label}
                              </button>
                            ))}

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSetTimedMod(u, customMinsNum)}
                              className="iphone-glass-btn iphone-glass-btn-subtle px-2 py-1.5 rounded-lg text-[11px] font-semibold text-purple-200 hover:text-white disabled:opacity-50"
                            >
                              +{customMinsNum}m
                            </button>

                            {badge.kind === 'timed-mod' && (
                              <button
                                type="button"
                                data-testid={`revoke-mod-${u.id}`}
                                disabled={busy}
                                onClick={() => handleSetTimedMod(u, null)}
                                className="iphone-glass-btn iphone-glass-btn-danger px-2 py-1.5 rounded-lg text-[11px] font-semibold text-rose-100 disabled:opacity-50"
                              >
                                Revoke Mod
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
