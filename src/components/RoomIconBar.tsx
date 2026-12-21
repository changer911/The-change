import { useState } from 'react';
import { Globe, X, MessageSquareText, Bell, ShoppingBag, Clapperboard, Shield, Crown } from 'lucide-react';
import type { Room, Profile } from '@/lib/types';
import { Avatar } from '@/components/Avatar';
import { isSafeImageUrl } from '@/lib/security';

interface RoomIconBarProps {
  rooms: Room[];
  activeRoom: Room | null;
  dmActive: boolean;
  storeOpen: boolean;
  shortsOpen: boolean;
  profile: Profile;
  isOwnerUser: boolean;
  allRoomsCount: number;
  pendingRequests: number;
  adminAbuseActive?: boolean;
  onSelectRoom: (room: Room) => void;
  onOpenDMHub: () => void;
  onOpenStore: () => void;
  onOpenShorts: () => void;
  onOpenProfile: () => void;
  onOpenNotifications: () => void;
  onOpenModRooms: () => void;
  onOpenOwnerControls: () => void;
  open: boolean;
  onClose: () => void;
}

export function RoomIconBar({
  rooms,
  activeRoom,
  dmActive,
  storeOpen,
  shortsOpen,
  profile,
  isOwnerUser,
  allRoomsCount,
  pendingRequests,
  adminAbuseActive = false,
  onSelectRoom,
  onOpenDMHub,
  onOpenStore,
  onOpenShorts,
  onOpenProfile,
  onOpenNotifications,
  onOpenModRooms,
  onOpenOwnerControls,
  open,
  onClose,
}: RoomIconBarProps) {
  const [iconErrors, setIconErrors] = useState<Record<string, boolean>>({});
  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-30 md:hidden" onClick={onClose} />
      )}
      <aside
        className={`fixed md:relative z-40 md:z-auto inset-y-0 left-0 w-[76px] rounded-none md:rounded-2xl ios-liquid-panel border-r md:border border-purple-400/25 flex flex-col items-center py-3 gap-2 shadow-2xl transition-transform duration-400 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${
          open ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
        style={{
          background:
            'linear-gradient(180deg, rgba(16, 18, 34, 0.72) 0%, rgba(10, 36, 21, 0.66) 54%, rgba(16, 58, 33, 0.56) 100%)',
          boxShadow:
            'inset 0 1px 0 rgba(255, 255, 255, 0.24), inset 0 -1px 0 rgba(168, 85, 247, 0.16), 0 12px 32px rgba(0, 0, 0, 0.55)',
        }}
      >
        <button
          onClick={onClose}
          className="md:hidden text-[#8fb889] hover:text-white p-1 rounded-lg hover:bg-[#163322] transition-colors absolute top-2 right-2"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Profile avatar button */}
        <button
          onClick={onOpenProfile}
          className="w-12 h-12 rounded-2xl hover:rounded-xl bg-[#102619] hover:bg-[#1a3d28] transition-all duration-200 flex items-center justify-center shrink-0 mb-1 relative"
          aria-label="View profile"
          title="View profile"
        >
          <Avatar
            username={profile.username}
            avatarUrl={profile.avatar_url}
            designId={profile.equipped_design_id}
            size={44}
            className="rounded-2xl transition-all duration-200"
          />
        </button>

        <div className="w-8 h-px bg-purple-400/30 my-1" />

        {isOwnerUser && (
          <>
            <button
              type="button"
              data-testid="rail-owner-controls-btn"
              onClick={() => {
                onOpenOwnerControls();
                onClose();
              }}
              className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-200 hover:rounded-xl shrink-0 iphone-glass-btn ${
                adminAbuseActive
                  ? 'iphone-glass-btn-active text-[#fde047] ring-2 ring-fuchsia-400/60'
                  : 'iphone-glass-btn-subtle text-[#c084fc] hover:text-white'
              }`}
              aria-label="Owner Controls & Admin Abuse"
              title="Owner Controls & Admin Abuse"
            >
              <Crown className="w-5 h-5" />
            </button>
            <button
              type="button"
              data-testid="rail-mod-rooms-btn"
              onClick={() => {
                onOpenModRooms();
                onClose();
              }}
              className="w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-200 hover:rounded-xl shrink-0 iphone-glass-btn iphone-glass-btn-subtle text-[#9CFC33] hover:text-white relative"
              aria-label={`All Created Rooms (${allRoomsCount})`}
              title={`All Created Rooms (${allRoomsCount})`}
            >
              <Shield className="w-5 h-5" />
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#309C48] text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-[#09150d]">
                {allRoomsCount > 99 ? '99+' : allRoomsCount}
              </span>
            </button>
          </>
        )}

        {/* Scrollable server list */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden flex flex-col items-center gap-2 w-full scrollbar-thin min-h-0">
          {rooms.map((room) => {
            const isActive = activeRoom?.id === room.id && !dmActive && !storeOpen;
            const label = room.name.length <= 4 ? room.name : room.name.slice(0, 2).toUpperCase();
            return (
              <div key={room.id} className="relative group w-full flex justify-center">
                {isActive && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-9 rounded-r-full bg-[#9CFC33] shadow-[0_0_8px_#9CFC33]" />
                )}
                <button
                  onClick={() => onSelectRoom(room)}
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-sm transition-all duration-200 overflow-hidden iphone-glass-btn ${
                    isActive
                      ? 'iphone-glass-btn-active text-white rounded-xl'
                      : 'iphone-glass-btn-subtle text-[#b9c7b5] hover:text-white hover:rounded-xl'
                  }`}
                  title={room.name}
                >
                  {room.icon_url && isSafeImageUrl(room.icon_url) && !iconErrors[room.id] ? (
                    <img
                      src={room.icon_url}
                      alt={room.name}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                      onError={() => setIconErrors((prev) => ({ ...prev, [room.id]: true }))}
                    />
                  ) : room.is_public ? (
                    <div className="relative flex items-center justify-center">
                      <Globe className="w-5 h-5 text-[#9CFC33]" />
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

        {/* YouTube Shorts button */}
        <button
          data-testid="rail-shorts-btn"
          onClick={onOpenShorts}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-200 hover:rounded-xl shrink-0 iphone-glass-btn ${
            shortsOpen
              ? 'iphone-glass-btn-active text-[#9CFC33] rounded-xl'
              : 'iphone-glass-btn-subtle text-[#9CFC33] hover:text-white'
          }`}
          aria-label="YouTube Shorts"
          title="YouTube Shorts"
        >
          <Clapperboard className="w-5 h-5" />
        </button>

        {/* Dopes Store button */}
        <button
          data-testid="rail-dopes-store-btn"
          onClick={onOpenStore}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-200 hover:rounded-xl shrink-0 iphone-glass-btn ${
            storeOpen
              ? 'iphone-glass-btn-primary text-[#fde047] rounded-xl'
              : 'iphone-glass-btn-subtle text-[#fde047] hover:text-white'
          }`}
          aria-label="Dopes Store"
          title="Dopes Store"
        >
          <ShoppingBag className="w-5 h-5" />
        </button>

        {/* Notifications bell */}
        <button
          onClick={onOpenNotifications}
          className="w-12 h-12 rounded-2xl iphone-glass-btn iphone-glass-btn-subtle text-[#b9c7b5] hover:text-[#fde047] flex items-center justify-center transition-all duration-200 hover:rounded-xl shrink-0 relative"
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell className="w-5 h-5" />
          {pendingRequests > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[#09150d]">
              {pendingRequests > 9 ? '9+' : pendingRequests}
            </span>
          )}
        </button>

        {/* DM Hub button */}
        <button
          onClick={onOpenDMHub}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-200 hover:rounded-xl shrink-0 iphone-glass-btn ${
            dmActive
              ? 'iphone-glass-btn-active text-white rounded-xl'
              : 'iphone-glass-btn-subtle text-[#b9c7b5] hover:text-white'
          }`}
          aria-label="Direct Messages"
          title="Direct Messages"
        >
          <MessageSquareText className="w-5 h-5" />
        </button>
      </aside>
    </>
  );
}
