import { useState, useEffect } from 'react';
import { X, MessageCircle, UserPlus, Check, Loader2, UserMinus } from 'lucide-react';
import type { Profile } from '@/lib/types';
import { displayName, isModerator } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/Avatar';
import { getBannerStyle } from '@/lib/bannerDesigns';

interface UserProfileCardProps {
  userId: string | null;
  onClose: () => void;
  onSendMessage?: (userId: string) => void;
  friendStatus?: 'friend' | 'incoming' | 'outgoing' | 'none';
  onAcceptFriend?: () => void;
  onDeclineFriend?: () => void;
  onSendFriend?: () => void;
  onRemoveFriend?: () => void;
  friendId?: string | null;
}

export function UserProfileCard({
  userId, onClose, onSendMessage,
  friendStatus = 'none', onAcceptFriend, onDeclineFriend, onSendFriend, onRemoveFriend, friendId,
}: UserProfileCardProps) {
  const [userProfile, setUserProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) {
      setUserProfile(null);
      return;
    }
    setLoading(true);
    supabase
      .from('profiles')
      .select('id, username, created_at, avatar_url, status, display_name, bio, banner_design, custom_status, login_id, quote, profile_image_url, pronouns, location, bg_design')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        setUserProfile(data as Profile | null);
        setLoading(false);
      });
  }, [userId]);

  if (!userId) return null;

  const statusColor =
    userProfile?.status === 'online' ? 'bg-emerald-500' :
    userProfile?.status === 'dnd' ? 'bg-amber-500' : 'bg-slate-500';
  const statusLabel =
    userProfile?.status === 'online' ? 'Online' :
    userProfile?.status === 'dnd' ? 'Do Not Disturb' : 'Offline';
  const mod = userProfile ? isModerator(userProfile.username) : false;
  const modLabel = userProfile ? (MOD_LABELS[userProfile.username.toLowerCase()] || (userProfile.username.toLowerCase() === 'owner' ? 'Owner' : 'Mod')) : '';

  const handleAction = async (fn?: () => Promise<boolean> | void) => {
    if (!fn) return;
    setBusy(true);
    await fn();
    setBusy(false);
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-[200]" onClick={onClose} />
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] max-w-[92vw] max-h-[90vh] bg-slate-900 border border-slate-700 rounded-2xl z-[200] flex flex-col shadow-2xl overflow-hidden">
        {/* Banner */}
        <div className="relative h-28 shrink-0" style={getBannerStyle(userProfile?.banner_design ?? null)}>
          <button onClick={onClose} className="absolute top-2 right-2 bg-black/40 hover:bg-black/60 text-white p-1.5 rounded-lg transition-colors z-10">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Avatar */}
        <div className="px-6 -mt-10 relative shrink-0">
          <div className="relative inline-block">
            <Avatar
              username={userProfile?.username || ''}
              avatarUrl={userProfile?.avatar_url ?? null}
              size={72}
              className="ring-4 ring-slate-900"
            />
            <span className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full ring-2 ring-slate-900 ${statusColor}`} />
          </div>
        </div>

        <div className="px-6 py-4 space-y-3 overflow-y-auto">
          {loading ? (
            <div className="flex justify-center py-6">
              <div className="w-6 h-6 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : userProfile ? (
            <>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-white font-bold text-lg">{displayName(userProfile)}</p>
                  {mod && (
                    <span className="text-[9px] bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded font-bold uppercase tracking-wide">{modLabel}</span>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                  <p className="text-slate-400 text-sm">{userProfile.username}</p>
                  {userProfile.pronouns && (
                    <span className="text-[11px] text-slate-500">• {userProfile.pronouns}</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">{statusLabel}</p>
              </div>

              {userProfile.custom_status && (
                <div className="bg-slate-800/60 rounded-lg px-3 py-2">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Status</p>
                  <p className="text-sm text-slate-200">{userProfile.custom_status}</p>
                </div>
              )}

              {userProfile.quote && (
                <div className="bg-slate-800/60 rounded-lg px-3 py-2">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Quote</p>
                  <p className="text-sm text-slate-200 italic whitespace-pre-wrap">"{userProfile.quote}"</p>
                </div>
              )}

              {userProfile.bio && (
                <div className="bg-slate-800/60 rounded-lg px-3 py-2">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">About Me</p>
                  <p className="text-sm text-slate-200 whitespace-pre-wrap">{userProfile.bio}</p>
                </div>
              )}

              {userProfile.profile_image_url && (
                <div className="bg-slate-800/60 rounded-lg p-2">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Profile Image</p>
                  <img src={userProfile.profile_image_url} alt="Profile" className="w-full rounded-lg max-h-60 object-cover" />
                </div>
              )}

              {userProfile.location && (
                <div className="bg-slate-800/60 rounded-lg px-3 py-2">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Location</p>
                  <p className="text-sm text-slate-200">{userProfile.location}</p>
                </div>
              )}

              <div className="bg-slate-800/60 rounded-lg px-3 py-2">
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Member Since</p>
                <p className="text-sm text-slate-300">
                  {new Date(userProfile.created_at).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}
                </p>
              </div>

              {/* Action buttons */}
              {onSendMessage && (
                <button
                  onClick={() => onSendMessage(userProfile.id)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-sm font-medium transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Send Message
                </button>
              )}

              {friendStatus === 'incoming' && onAcceptFriend && onDeclineFriend && (
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAction(onAcceptFriend)}
                    disabled={busy}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-sm font-medium transition-colors disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    Accept
                  </button>
                  <button
                    onClick={() => handleAction(onDeclineFriend)}
                    disabled={busy}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-sm font-medium transition-colors disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                    Decline
                  </button>
                </div>
              )}

              {friendStatus === 'none' && onSendFriend && (
                <button
                  onClick={() => handleAction(onSendFriend)}
                  disabled={busy}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                  Send Friend Request
                </button>
              )}

              {friendStatus === 'outgoing' && (
                <div className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-800 text-slate-400 text-sm font-medium">
                  Friend Request Sent
                </div>
              )}

              {friendStatus === 'friend' && onRemoveFriend && (
                <button
                  onClick={() => handleAction(onRemoveFriend)}
                  disabled={busy}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-400 text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserMinus className="w-4 h-4" />}
                  Remove Friend
                </button>
              )}
            </>
          ) : (
            <p className="text-slate-500 text-sm text-center py-6">Profile not found</p>
          )}
        </div>
      </div>
    </>
  );
}

const MOD_LABELS: Record<string, string> = {
  owner: 'Owner',
  u00t: 'U00T',
  zr2: 'ZR2',
  prygz_24: 'Prygz_24',
};
