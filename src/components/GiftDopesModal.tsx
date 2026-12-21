import { useEffect, useState, type FormEvent } from 'react';
import { Coins, Gift, Loader2, Search, X } from 'lucide-react';
import type { Profile } from '@/lib/types';
import { displayName } from '@/lib/types';
import {
  DAILY_GIFT_LIMIT,
  getDopesGiftedToday,
  getRemainingDailyGiftQuota,
} from '@/lib/dopesStore';
import { isOwnerProfile } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/Avatar';

interface GiftDopesModalProps {
  open: boolean;
  onClose: () => void;
  currentProfile: Profile;
  initialRecipientId?: string | null;
  onFetchUsers: () => Promise<Profile[]>;
  onGiftDopes: (recipientId: string, amount: number) => Promise<{ ok: boolean; message: string }>;
}

const QUICK_AMOUNTS = [10, 25, 50, 70];

export function GiftDopesModal({
  open,
  onClose,
  currentProfile,
  initialRecipientId,
  onFetchUsers,
  onGiftDopes,
}: GiftDopesModalProps) {
  const [users, setUsers] = useState<Profile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('10');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const isOwner = isOwnerProfile(currentProfile);
  const giftedToday = getDopesGiftedToday(currentProfile);
  const remainingQuota = getRemainingDailyGiftQuota(currentProfile);
  const balance = Math.max(0, Math.floor(currentProfile.dopes ?? 0));

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setNotice(null);

    const refreshUsers = async (showSpinner: boolean) => {
      if (showSpinner) setLoadingUsers(true);
      try {
        const list = await onFetchUsers();
        if (cancelled) return;
        const others = list.filter((u) => u.id !== currentProfile.id);
        setUsers(others);
        setSelectedId((prev) => {
          if (prev && others.some((u) => u.id === prev)) return prev;
          if (initialRecipientId && others.some((u) => u.id === initialRecipientId)) {
            return initialRecipientId;
          }
          return others[0]?.id ?? '';
        });
      } finally {
        if (!cancelled && showSpinner) setLoadingUsers(false);
      }
    };

    void refreshUsers(true);

    const channel = supabase
      .channel('gift-dopes-live-profiles')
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
      supabase.removeChannel(channel);
    };
  }, [open, currentProfile.id, initialRecipientId, onFetchUsers]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const filtered = users.filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.username.toLowerCase().includes(q) ||
      (u.display_name || '').toLowerCase().includes(q)
    );
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId || busy) return;
    const amount = Number(amountInput);
    setBusy(true);
    setNotice(null);
    const res = await onGiftDopes(selectedId, amount);
    setBusy(false);
    setNotice({ text: res.message, tone: res.ok ? 'ok' : 'err' });
  };

  return (
    <div
      className="fixed inset-0 z-[210] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Gift Dopes"
        data-testid="gift-dopes-modal"
        className="ios-liquid-panel ios-spring-pop w-full max-w-md max-h-[88vh] flex flex-col rounded-2xl border border-purple-400/40 shadow-2xl overflow-hidden text-[#eef5ec]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b border-purple-400/30 flex items-center justify-between gap-3 shrink-0"
          style={{
            background:
              'linear-gradient(135deg, rgba(44, 18, 72, 0.84) 0%, rgba(12, 42, 24, 0.90) 100%)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/45 flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5 text-[#fde047]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#eef5ec] truncate">Gift Dopes</h2>
              <p className="text-xs text-purple-200/80 truncate">
                {isOwner
                  ? 'Unlimited Owner gifting enabled'
                  : `Up to ${DAILY_GIFT_LIMIT} Dopes per day`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close gift dopes dialog"
            data-testid="gift-dopes-close-btn"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#b9c7b5] hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {/* Quota + Wallet Summary */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl p-3 bg-[#08130d]/90 border border-[#309C48]/35">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8fb889]">
                Your Wallet
              </p>
              <p
                data-testid="gift-wallet-balance"
                className="text-base font-extrabold text-[#fde047] flex items-center gap-1 mt-0.5 tabular-nums"
              >
                <Coins className="w-4 h-4" />
                <span>{isOwner ? '∞' : balance}</span>
              </p>
            </div>
            <div className="rounded-xl p-3 bg-[#140e24]/85 border border-purple-400/35">
              <p className="text-[10px] font-bold uppercase tracking-wider text-purple-200/80">
                Today&apos;s Gift Limit
              </p>
              <p
                data-testid="gift-daily-remaining"
                className="text-base font-extrabold text-[#e9d5ff] mt-0.5 tabular-nums"
              >
                {isOwner
                  ? '∞ Unlimited'
                  : `${remainingQuota}/${DAILY_GIFT_LIMIT} left`}
              </p>
              {!isOwner && (
                <p className="text-[10px] text-purple-300/70 tabular-nums">
                  {giftedToday} gifted today
                </p>
              )}
            </div>
          </div>

          {notice && (
            <div
              role="status"
              data-testid="gift-dopes-notice"
              className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                notice.tone === 'err'
                  ? 'bg-rose-950/60 border-rose-400/50 text-rose-200'
                  : 'bg-emerald-950/60 border-emerald-400/50 text-emerald-100'
              }`}
            >
              {notice.text}
            </div>
          )}

          {/* Recipient picker */}
          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-[#b9c7b5] uppercase tracking-wider block">
              Select Recipient
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#78967a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter users..."
                className="w-full pl-8 pr-3 py-1.5 bg-[#07110a] border border-purple-400/35 rounded-xl text-xs text-white placeholder-[#68846a] focus:outline-none"
              />
            </div>

            <div className="max-h-40 overflow-y-auto rounded-xl border border-[#309C48]/30 bg-[#07120b]/85 divide-y divide-[#309C48]/15">
              {loadingUsers ? (
                <div className="flex justify-center py-4">
                  <Loader2 className="w-4 h-4 animate-spin text-[#9CFC33]" />
                </div>
              ) : filtered.length === 0 ? (
                <p className="text-xs text-[#78967a] text-center py-4">
                  No other users available yet.
                </p>
              ) : (
                filtered.map((u) => {
                  const selected = selectedId === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      data-testid={`gift-recipient-${u.id}`}
                      onClick={() => setSelectedId(u.id)}
                      className={`w-full px-3 py-2 flex items-center gap-2.5 text-left transition-colors ${
                        selected ? 'bg-purple-500/20' : 'hover:bg-[#102618]'
                      }`}
                    >
                      <Avatar
                        username={u.username}
                        avatarUrl={u.avatar_url}
                        designId={u.equipped_design_id}
                        size={28}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#eef5ec] truncate">
                          {displayName(u)}
                        </p>
                        <p className="text-[10px] text-[#8fb889] truncate">@{u.username}</p>
                      </div>
                      {selected && (
                        <span className="text-[10px] font-bold text-[#c084fc]">Selected</span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Amount */}
          <div className="space-y-2">
            <label
              htmlFor="gift-dopes-amount"
              className="text-[11px] font-semibold text-[#b9c7b5] uppercase tracking-wider block"
            >
              Amount of Dopes
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmountInput(String(amt))}
                  className={`iphone-glass-btn px-3 py-1.5 rounded-lg text-xs font-bold tabular-nums ${
                    Number(amountInput) === amt
                      ? 'iphone-glass-btn-active text-white'
                      : 'iphone-glass-btn-subtle text-[#b9c7b5]'
                  }`}
                >
                  +{amt}
                </button>
              ))}
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setAmountInput('500')}
                  className={`iphone-glass-btn px-3 py-1.5 rounded-lg text-xs font-bold tabular-nums ${
                    Number(amountInput) === 500
                      ? 'iphone-glass-btn-active text-white'
                      : 'iphone-glass-btn-subtle text-[#fde047]'
                  }`}
                >
                  +500
                </button>
              )}
            </div>
            <input
              id="gift-dopes-amount"
              data-testid="gift-dopes-amount-input"
              type="number"
              min={1}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[#07110a]/90 border border-purple-400/40 rounded-xl text-sm text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-purple-400/50"
            />
          </div>

          <button
            type="submit"
            data-testid="gift-dopes-submit-btn"
            disabled={!selectedId || busy}
            className="w-full iphone-glass-btn iphone-glass-btn-primary py-3 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gift className="w-4 h-4 text-[#fde047]" />}
            <span>Send Dopes Gift</span>
          </button>
        </form>
      </div>
    </div>
  );
}
