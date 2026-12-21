import { X, Users, Circle } from 'lucide-react';
import type { RoomMemberWithProfile, Profile } from '@/lib/types';
import { displayName } from '@/lib/types';
import { Avatar } from '@/components/Avatar';
import {
  NAMEPLATE_SUBSTATUS,
  ProfileNameplate,
  resolveNameplateKey,
} from '@/components/doomsday/ProfileNameplate';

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

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={onClose} />
      <aside
        className="fixed lg:relative z-40 lg:z-auto inset-y-0 right-0 w-64 shrink-0 bg-[#0b1811]/94 backdrop-blur-md border-l border-[#309C48]/30 flex flex-col shadow-2xl lg:shadow-none"
      >
        <div className="px-4 py-3 border-b border-[#309C48]/30 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#9CFC33]" />
            <h2 className="text-[#eef5ec] font-semibold text-sm">Members</h2>
            <span className="text-xs text-[#78967a]">({members.length})</span>
          </div>
          <button
            onClick={onClose}
            className="text-[#8fb889] hover:text-white p-1 rounded-lg hover:bg-[#163322] transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <ul className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {sorted.length === 0 && (
            <li className="text-[#78967a] text-xs px-3 py-2">No members</li>
          )}
          {sorted.map((m) => {
            const isMe = m.user_id === profile.id;
            const name = displayName({
              username: m.username,
              display_name: m.display_name,
            } as Profile);
            const activeDesignId = isMe ? profile.equipped_design_id : m.equipped_design_id;
            const activeNameplateId = isMe
              ? profile.equipped_nameplate_id ?? null
              : m.equipped_nameplate_id ?? null;

            if (activeNameplateId && resolveNameplateKey(activeNameplateId)) {
              return (
                <li key={m.user_id}>
                  <ProfileNameplate
                    themeId={activeNameplateId}
                    variant="compact"
                    testId={`member-nameplate-${m.user_id}`}
                    leftSlot={
                      <span className="relative shrink-0">
                        <Avatar username={m.username} avatarUrl={m.avatar_url} designId={activeDesignId} size={28} />
                        <span className="absolute -bottom-0.5 -right-0.5 z-20">
                          <StatusDot status={m.status} />
                        </span>
                      </span>
                    }
                    label={name}
                    substatus={
                      isMe
                        ? 'You'
                        : NAMEPLATE_SUBSTATUS[activeNameplateId] || statusLabel(m.status)
                    }
                    rightSlot={
                      isMe ? (
                        <span className="text-[10px] text-[#9CFC33] font-semibold shrink-0">you</span>
                      ) : undefined
                    }
                  />
                </li>
              );
            }

            return (
              <li
                key={m.user_id}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[#142d1e]/70 transition-colors"
              >
                <span className="relative shrink-0">
                  <Avatar username={m.username} avatarUrl={m.avatar_url} designId={activeDesignId} size={28} />
                  <span className="absolute -bottom-0.5 -right-0.5 z-20">
                    <StatusDot status={m.status} />
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-[#eef5ec] truncate">{name}</p>
                  <p className="text-[10px] text-[#78967a] truncate">
                    {isMe ? 'You' : statusLabel(m.status)}
                  </p>
                </div>
                {isMe && (
                  <span className="text-[10px] text-[#9CFC33] font-semibold shrink-0">you</span>
                )}
              </li>
            );
          })}
        </ul>
      </aside>
    </>
  );
}
