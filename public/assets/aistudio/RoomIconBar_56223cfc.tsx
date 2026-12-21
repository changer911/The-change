import { useState } from 'react';
import { Plus, Globe, Hash, X, MessageSquareText, Bell } from 'lucide-react';
import type { Room, Profile } from '@/lib/types';
import { Avatar } from '@/components/Avatar';

interface RoomIconBarProps {
  rooms: Room[];
  activeRoom: Room | null;
  dmActive: boolean;
  profile: Profile;
  pendingRequests: number;
  onSelectRoom: (room: Room) => void;
  onCreateRoom: () => void;
  onOpenDMHub: () => void;
  onOpenProfile: () => void;
  onOpenNotifications: () => void;
  open: boolean;
  onClose: () => void;
}

export function RoomIconBar({
  rooms,
  activeRoom,
  dmActive,
  profile,
  pendingRequests,
  onSelectRoom,
  onCreateRoom,
  onOpenDMHub,
  onOpenProfile,
  onOpenNotifications,
  open,
  onClose,
}: RoomIconBarProps) {
  const [iconErrors, setIconErrors] = useState<Record<string, boolean>>({});
  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/50 z-30 md:hidden" onClick={onClose} />
      )}
      <aside
        className={`fixed md:relative z-40 md:z-auto inset-y-0 left-0 w-[76px] bg-slate-950 border-r border-slate-800 flex flex-col items-center py-3 gap-2 transition-transform duration-300 ${
          open ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <button
          onClick={onClose}
          className="md:hidden text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors absolute top-2 right-2"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Profile avatar button (replaces Hash icon) */}
        <button
          onClick={onOpenProfile}
          className="w-12 h-12 rounded-2xl hover:rounded-xl bg-slate-800 hover:bg-sky-500 transition-all duration-200 flex items-center justify-center shrink-0 mb-1 relative"
          aria-label="View profile"
          title="View profile"
        >
          <Avatar username={profile.username} avatarUrl={profile.avatar_url} size={48} className="rounded-2xl hover:rounded-xl transition-all duration-200" />
        </button>

        <div className="w-8 h-px bg-slate-800 my-1" />

        {/* Scrollable server list */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden flex flex-col items-center gap-2 w-full scrollbar-thin min-h-0">
          {rooms.map((room) => {
            const isActive = activeRoom?.id === room.id && !dmActive;
            const label = room.name.length <= 4 ? room.name : room.name.slice(0, 2).toUpperCase();
            return (
              <div key={room.id} className="relative group w-full flex justify-center">
                {isActive && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-10 rounded-r-full bg-sky-400" />
                )}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-[-10px] left-[calc(50%+14px)] z-10 flex flex-col items-center transition-all duration-300 ${
                    isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-50 group-hover:opacity-100 group-hover:scale-100'
                  }`}
                >
                  <span className="block w-2.5 h-4 rounded-full bg-gradient-to-t from-orange-500 via-amber-400 to-yellow-200 animate-diya-glow shadow-[0_0_10px_#f59e0b]" />
                  <span className="block w-3.5 h-1.5 rounded-b-full bg-amber-600 border-t border-amber-300" />
                </span>
                <button
                  onClick={() => onSelectRoom(room)}
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-sm transition-all duration-300 overflow-hidden ${
                    isActive
                      ? 'bg-sky-500 text-white rounded-xl ring-2 ring-amber-300/70 shadow-[0_0_22px_rgba(245,158,11,0.6)]'
                      : 'bg-slate-800 text-slate-300 hover:bg-sky-500 hover:text-white hover:rounded-xl group-hover:ring-2 group-hover:ring-amber-300/70 group-hover:shadow-[0_0_22px_rgba(245,158,11,0.75)]'
                  }`}
                  title={room.name}
                >
                  {room.icon_url && !iconErrors[room.id] ? (
                    <img src={room.icon_url} alt={room.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" onError={() => setIconErrors((prev) => ({ ...prev, [room.id]: true }))} />
                  ) : room.is_public ? (
                    <div className="relative flex items-center justify-center">
                      <Globe className="w-5 h-5" />
                      {room.name.length <= 4 && (
                        <span className="absolute inset-0 flex items-center justify-center text-[8px] font-extrabold text-white mix-blend-difference leading-none">
                          {room.name}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span>{label}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Notifications bell */}
        <button
          onClick={onOpenNotifications}
          className="w-12 h-12 rounded-2xl bg-slate-800 hover:bg-amber-500 text-slate-300 hover:text-white flex items-center justify-center transition-all duration-200 hover:rounded-xl shrink-0 relative"
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell className="w-5 h-5" />
          {pendingRequests > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-slate-950">
              {pendingRequests > 9 ? '9+' : pendingRequests}
            </span>
          )}
        </button>

        {/* DM Hub button */}
        <button
          onClick={onOpenDMHub}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-200 hover:rounded-xl shrink-0 ${
            dmActive
              ? 'bg-sky-500 text-white rounded-xl shadow-md shadow-sky-500/30'
              : 'bg-slate-800 hover:bg-sky-500 text-slate-300 hover:text-white'
          }`}
          aria-label="Direct Messages"
          title="Direct Messages"
        >
          <MessageSquareText className="w-5 h-5" />
        </button>

        <button
          onClick={onCreateRoom}
          className="w-12 h-12 rounded-2xl bg-slate-800 hover:bg-emerald-500 text-slate-300 hover:text-white flex items-center justify-center transition-all duration-200 hover:rounded-xl shrink-0"
          aria-label="Create server"
          title="Create server"
        >
          <Plus className="w-5 h-5" />
        </button>
      </aside>
    </>
  );
}
