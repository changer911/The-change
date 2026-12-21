import { X, Users, Circle } from 'lucide-react';
import type { RoomMemberWithProfile, Profile } from '@/lib/types';
import { displayName } from '@/lib/types';
import { Avatar } from '@/components/Avatar';

interface RoomMembersPanelProps {
  members: RoomMemberWithProfile[];
  profile: Profile;
  open: boolean;
  onClose: () => void;
}

function StatusDot({ status }: { status: RoomMemberWithProfile['status'] }) {
  const color =
    status === 'online'
      ? 'bg-emerald-500'
      : status === 'dnd'
        ? 'bg-amber-500'
        : 'bg-slate-500';
  return <span className={`w-2.5 h-2.5 rounded-full ${color} ring-2 ring-slate-900`} />;
}

function statusLabel(status: RoomMemberWithProfile['status']): string {
  return status === 'online'
    ? 'Online'
    : status === 'dnd'
      ? 'Do Not Disturb'
      : 'Offline';
}

export function RoomMembersPanel({ members, profile, open, onClose }: RoomMembersPanelProps) {
  const sorted = [...members].sort((a, b) => {
    const order = { online: 0, dnd: 1, offline: 2 };
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    const nameA = (a.display_name || a.username).toLowerCase();
    const nameB = (b.display_name || b.username).toLowerCase();
    return nameA.localeCompare(nameB);
  });

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/50 z-30" onClick={onClose} />
      )}
      <aside
        className={`fixed md:relative z-40 md:z-auto inset-y-0 right-0 w-64 bg-slate-900/95 backdrop-blur-md border-l border-slate-800 flex flex-col transition-transform duration-300 ${
          open ? 'translate-x-0' : 'translate-x-full md:translate-x-0'
        }`}
      >
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-400" />
            <h2 className="text-white font-semibold text-sm">Members</h2>
            <span className="text-xs text-slate-500">({members.length})</span>
          </div>
          <button
            onClick={onClose}
            className="md:hidden text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <ul className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {sorted.length === 0 && (
            <li className="text-slate-500 text-xs px-3 py-2">No members</li>
          )}
          {sorted.map((m) => {
            const isMe = m.user_id === profile.id;
            const name = displayName({
              username: m.username,
              display_name: m.display_name,
            } as Profile);
            return (
              <li
                key={m.user_id}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-800/60 transition-colors"
              >
                <span className="relative shrink-0">
                  <Avatar username={m.username} avatarUrl={m.avatar_url} size={28} />
                  <span className="absolute -bottom-0.5 -right-0.5">
                    <StatusDot status={m.status} />
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-200 truncate">{name}</p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {isMe ? 'You' : statusLabel(m.status)}
                  </p>
                </div>
                {isMe && (
                  <span className="text-[10px] text-slate-500 shrink-0">you</span>
                )}
              </li>
            );
          })}
        </ul>
      </aside>
    </>
  );
}
