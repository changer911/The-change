import { useState } from 'react';
import { Check, Coins, Crown, Gift, Sparkles, X } from 'lucide-react';
import { displayName, type Profile } from '@/lib/types';
import { isOwnerProfile } from '@/lib/roles';
import {
  DEFAULT_PREVIEW_DESIGN_ID,
  STORE_DESIGNS,
  getDesignById,
  getDopeProgress,
  isDynamicIslandDesign,
  isNameplateDesign,
  type StoreDesign,
} from '@/lib/dopesStore';
import { Avatar } from '@/components/Avatar';
import { DynamicIslandShell } from '@/components/doomsday/DynamicIsland';
import { NAMEPLATE_SUBSTATUS, ProfileNameplate } from '@/components/doomsday/ProfileNameplate';

interface DopesStoreViewProps {
  profile: Profile;
  onBuyOrToggleDesign: (designId: string) => Promise<{
    ok: boolean;
    message: string;
    tone: 'success' | 'error';
  }>;
  onBackToChat: () => void;
  onOpenGiftDopes?: () => void;
}

type StoreFilter = 'all' | 'avatar' | 'nameplate' | 'island';

export function DopesStoreView({
  profile,
  onBuyOrToggleDesign,
  onBackToChat,
  onOpenGiftDopes,
}: DopesStoreViewProps) {
  const isOwner = isOwnerProfile(profile);
  const dopes = profile.dopes ?? 0;
  const sentMessagesCount = profile.sent_messages_count ?? 0;
  const ownedDesigns = profile.owned_designs ?? [];
  const equippedDesignId = profile.equipped_design_id ?? null;
  const equippedIslandId = profile.equipped_island_id ?? null;
  const equippedNameplateId = profile.equipped_nameplate_id ?? null;

  const [filter, setFilter] = useState<StoreFilter>('all');
  const [previewDesignId, setPreviewDesignId] = useState<string>(
    equippedNameplateId || equippedDesignId || equippedIslandId || DEFAULT_PREVIEW_DESIGN_ID,
  );
  const [storeNotice, setStoreNotice] = useState<{
    text: string;
    tone: 'success' | 'error';
  } | null>(null);

  const previewDesignObj =
    getDesignById(previewDesignId) || STORE_DESIGNS[1] || STORE_DESIGNS[0];
  const previewingIsland = isDynamicIslandDesign(previewDesignObj);
  const previewingNameplate = isNameplateDesign(previewDesignObj);
  const progress = getDopeProgress(sentMessagesCount);
  const userName = displayName(profile);

  const visibleDesigns = STORE_DESIGNS.filter((d) => {
    if (filter === 'island') return isDynamicIslandDesign(d);
    if (filter === 'nameplate') return isNameplateDesign(d);
    if (filter === 'avatar') return !isDynamicIslandDesign(d) && !isNameplateDesign(d);
    return true;
  });

  const handleBuyDesign = async (design: StoreDesign) => {
    setPreviewDesignId(design.id);
    const res = await onBuyOrToggleDesign(design.id);
    setStoreNotice({ text: res.message, tone: res.tone });
  };

  return (
    <div
      data-testid="dopes-store-view"
      className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6"
    >
      {/* Store Hero Banner & Live Preview */}
      <div
        className="ios-liquid-panel rounded-2xl p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 items-center relative overflow-hidden"
        style={{
          background:
            'linear-gradient(145deg, rgba(34, 18, 56, 0.66) 0%, rgba(14, 48, 28, 0.62) 55%, rgba(18, 66, 36, 0.54) 100%)',
          border: '1px solid rgba(192, 132, 252, 0.28)',
        }}
      >
        <div className="lg:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-[#9cf58e] uppercase tracking-widest font-black">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Doomsday Cosmetics</span>
            </span>
            <span className="hidden sm:inline text-white/25">•</span>
            <span className="text-[#fde047] tabular-nums">
              {isOwner
                ? '∞ Unlimited Owner Dopes'
                : `${progress.progressInCycle}/10 msgs to +10 Dopes`}
            </span>
            <span className="hidden sm:inline text-white/25">•</span>
            <span className="text-[#bbf7d0] tabular-nums">
              {ownedDesigns.length}/{STORE_DESIGNS.length} Unlocked
            </span>
          </div>

          <h2 className="text-2xl font-black tracking-wide text-[#eef5ec]">
            Customize Avatar, Name Tag & Dynamic Island
          </h2>
          <p className="text-xs sm:text-sm text-[#a6c4a4] leading-relaxed max-w-2xl">
            Every 10th message sent in chat rewards{' '}
            <span className="font-extrabold text-[#fde047]">+10 Dopes</span>. Unlock animated Name
            Tags so everyone sees your style when browsing DMs, plus avatar frames and Dynamic
            Island themes.
          </p>

          <div className="max-w-md pt-1">
            <div className="flex justify-between text-[11px] font-bold text-[#8fb889] mb-1 tabular-nums">
              <span>Messages Sent: {sentMessagesCount}</span>
              <span className={isOwner ? 'text-[#fde047]' : ''}>
                {isOwner ? '∞ Unlimited Owner Dopes' : `${progress.remainingToReward} msgs until +10 Dopes`}
              </span>
            </div>
            <div
              className="h-2.5 rounded-full overflow-hidden p-0.5"
              style={{
                backgroundColor: '#09150d',
                border: '1px solid rgba(56, 102, 68, 0.65)',
              }}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${isOwner ? 100 : progress.percentage}%`,
                  background: 'linear-gradient(90deg, #309C48, #9CFC33, #fde047)',
                }}
              />
            </div>
          </div>

          {/* Interactive Category Filter Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            {(
              [
                { id: 'all', label: `All Designs (${STORE_DESIGNS.length})` },
                {
                  id: 'nameplate',
                  label: `Name Tags (${STORE_DESIGNS.filter((d) => isNameplateDesign(d)).length})`,
                },
                {
                  id: 'avatar',
                  label: `Avatar Decorations (${STORE_DESIGNS.filter((d) => !isDynamicIslandDesign(d) && !isNameplateDesign(d)).length})`,
                },
                {
                  id: 'island',
                  label: `Dynamic Island (${STORE_DESIGNS.filter((d) => isDynamicIslandDesign(d)).length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-testid={`store-filter-${tab.id}`}
                onClick={() => setFilter(tab.id)}
                className={`iphone-glass-btn px-3.5 py-1.5 rounded-full text-xs font-bold ${
                  filter === tab.id
                    ? 'iphone-glass-btn-active text-[#eef5ec]'
                    : 'iphone-glass-btn-subtle text-[#9cb89a] hover:text-[#eef5ec]'
                }`}
              >
                {tab.label}
              </button>
            ))}
            {onOpenGiftDopes && (
              <button
                type="button"
                data-testid="store-gift-dopes-btn"
                onClick={onOpenGiftDopes}
                className="iphone-glass-btn iphone-glass-btn-subtle px-3.5 py-1.5 rounded-full text-xs font-bold text-[#e9d5ff] hover:text-white border border-purple-400/35 inline-flex items-center gap-1.5"
              >
                <Gift className="w-3.5 h-3.5 text-[#c084fc]" />
                <span>Gift Dopes</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Profile / Nameplate / Island Preview Card */}
        <div
          data-testid="store-live-preview"
          className="ios-liquid-panel rounded-2xl p-4 flex flex-col items-center text-center relative min-h-[192px] justify-center"
          style={{
            background:
              'linear-gradient(168deg, rgba(8, 24, 15, 0.72) 0%, rgba(14, 46, 27, 0.58) 100%)',
            border: '1px solid rgba(167, 243, 208, 0.28)',
          }}
        >
          <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#86efac] mb-3">
            {previewingIsland
              ? 'Live Dynamic Island Preview'
              : previewingNameplate
              ? 'Live DM Name Tag Preview'
              : 'Live Profile Preview'}
          </div>

          {previewingIsland ? (
            <div className="my-6 py-2 flex items-center justify-center">
              <DynamicIslandShell
                themeId={previewDesignObj.id}
                width={204}
                minHeight={42}
                borderRadius={9999}
                compactPreview
              >
                <div className="w-full px-3.5 py-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-white/80 truncate max-w-[125px]">
                    {previewDesignObj.name}
                  </span>
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1b2742] ring-1 ring-white/15 shrink-0" />
                </div>
              </DynamicIslandShell>
            </div>
          ) : previewingNameplate ? (
            <div className="my-3 w-full max-w-[350px] text-left">
              <ProfileNameplate
                themeId={previewDesignObj.id}
                label={userName}
                substatus={
                  profile.custom_status ||
                  NAMEPLATE_SUBSTATUS[previewDesignObj.id] ||
                  previewDesignObj.name
                }
                leftSlot={
                  <Avatar
                    username={profile.username}
                    avatarUrl={profile.avatar_url}
                    designId={equippedDesignId}
                    size={36}
                  />
                }
                variant="full"
              />
            </div>
          ) : (
            <div className="my-2">
              <Avatar
                username={profile.username}
                avatarUrl={profile.avatar_url}
                size={64}
                designId={previewDesignObj.id}
              />
            </div>
          )}

          <div className="mt-2 text-sm font-extrabold text-[#eef5ec] truncate max-w-full">
            {userName}
          </div>
          <div className="text-[11px] font-semibold text-[#8fb889]">
            Previewing: {previewDesignObj.name}
          </div>
          <div className="mt-2 text-[11px] font-extrabold text-[#fde047] flex items-center gap-1 tabular-nums">
            <Coins className="w-3.5 h-3.5 text-[#facc15]" />
            <span>{previewDesignObj.price} Dopes</span>
          </div>
        </div>
      </div>

      {/* Store Feedback Toast */}
      {storeNotice && (
        <div
          data-testid="store-feedback-toast"
          role="status"
          className="px-4 py-3 rounded-xl text-xs font-extrabold flex items-center justify-between"
          style={{
            backgroundColor:
              storeNotice.tone === 'error'
                ? 'rgba(127, 29, 29, 0.55)'
                : 'rgba(20, 83, 45, 0.60)',
            border:
              storeNotice.tone === 'error'
                ? '1px solid rgba(248, 113, 113, 0.65)'
                : '1px solid rgba(123, 216, 75, 0.65)',
            color: storeNotice.tone === 'error' ? '#fecaca' : '#dcfce7',
          }}
        >
          <span>{storeNotice.text}</span>
          <button
            type="button"
            onClick={() => setStoreNotice(null)}
            className="p-1 rounded-lg hover:bg-white/10"
            aria-label="Dismiss store notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Store Design Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {visibleDesigns.map((design) => {
          const isIsland = isDynamicIslandDesign(design);
          const isNameplate = isNameplateDesign(design);
          const isOwned = ownedDesigns.includes(design.id);
          const isEquipped = isIsland
            ? equippedIslandId === design.id
            : isNameplate
            ? equippedNameplateId === design.id
            : equippedDesignId === design.id;
          const isPreviewing = previewDesignId === design.id;
          const canAfford = isOwner || dopes >= design.price;

          return (
            <div
              key={design.id}
              data-testid={`store-card-${design.id}`}
              onClick={() => setPreviewDesignId(design.id)}
              className="ios-liquid-panel rounded-2xl p-5 flex flex-col justify-between transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 cursor-pointer relative overflow-hidden"
              style={{
                background:
                  'linear-gradient(168deg, rgba(10, 32, 19, 0.70) 0%, rgba(7, 20, 13, 0.76) 100%)',
                border: isPreviewing
                  ? `1.5px solid ${design.borderGlow}`
                  : '1px solid rgba(167, 243, 208, 0.20)',
                boxShadow: isPreviewing
                  ? `0 12px 32px rgba(0, 0, 0, 0.6), 0 0 18px ${design.borderGlow}`
                  : 'inset 0 1px 0 rgba(255,255,255,0.22), 0 8px 24px rgba(0, 0, 0, 0.45)',
              }}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#86efac]">
                    {design.tag}
                  </span>

                  <span className="text-xs font-black flex items-center gap-1 tabular-nums text-[#fde047]">
                    <Coins className="w-3.5 h-3.5 text-[#facc15]" />
                    <span>{design.price} Dopes</span>
                  </span>
                </div>

                <div
                  className={`h-36 rounded-xl mb-4 flex items-center justify-center relative ${
                    isNameplate ? 'px-2.5 overflow-hidden' : isIsland ? 'px-4 py-3 overflow-visible' : 'overflow-visible'
                  }`}
                  style={{
                    background: design.accent,
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                  }}
                >
                  {isIsland ? (
                    <DynamicIslandShell
                      themeId={design.id}
                      width={186}
                      minHeight={38}
                      borderRadius={9999}
                      compactPreview
                    >
                      <div className="w-full px-3 py-1 flex items-center justify-between">
                        <span className="text-[10px] font-semibold text-white/85 truncate max-w-[116px]">
                          {design.name}
                        </span>
                        <span className="w-2.5 h-2.5 rounded-full bg-[#1b2742] ring-1 ring-white/15 shrink-0" />
                      </div>
                    </DynamicIslandShell>
                  ) : isNameplate ? (
                    <div className="w-full text-left">
                      <ProfileNameplate
                        themeId={design.id}
                        label={design.name}
                        substatus={NAMEPLATE_SUBSTATUS[design.id]}
                        variant="full"
                      />
                    </div>
                  ) : (
                    <Avatar
                      username={profile.username}
                      avatarUrl={profile.avatar_url}
                      size={64}
                      designId={design.id}
                    />
                  )}
                </div>

                <div className="text-[11px] font-bold uppercase tracking-wider text-[#7fb580]">
                  {design.category}
                </div>
                <h3 className="text-base font-extrabold text-[#eef5ec] mt-0.5">
                  {design.name}
                </h3>
                <p className="text-xs text-[#9cb89a] mt-1.5 leading-relaxed">
                  {design.description}
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-[#23422b] flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPreviewDesignId(design.id);
                  }}
                  className="iphone-glass-btn iphone-glass-btn-subtle px-3 py-2.5 rounded-xl text-xs font-bold text-[#d9e6d5] whitespace-nowrap"
                >
                  Preview
                </button>

                <button
                  type="button"
                  data-testid={`buy-btn-${design.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleBuyDesign(design);
                  }}
                  className={`iphone-glass-btn ${
                    isEquipped
                      ? 'iphone-glass-btn-active'
                      : isOwned || canAfford
                      ? 'iphone-glass-btn-primary'
                      : 'iphone-glass-btn-subtle opacity-80'
                  } flex-1 py-2.5 px-4 rounded-xl text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 text-[#f2faf0] whitespace-nowrap`}
                >
                  {isEquipped ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#9cf58e]" />
                      <span>Equipped</span>
                    </>
                  ) : isOwned ? (
                    <span>
                      {isIsland
                        ? 'Equip Island'
                        : isNameplate
                        ? 'Equip Name Tag'
                        : 'Equip Design'}
                    </span>
                  ) : isOwner ? (
                    <>
                      <Coins className="w-3.5 h-3.5 text-[#fde047]" />
                      <span>Unlock • ∞ Dopes</span>
                    </>
                  ) : (
                    <>
                      <Coins className="w-3.5 h-3.5 text-[#fde047]" />
                      <span>Buy • {design.price} Dopes</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Store Showcase Footer Card */}
      <div
        className="rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4"
        style={{
          backgroundColor: 'rgba(10, 20, 14, 0.85)',
          border: '1px solid rgba(56, 102, 68, 0.5)',
        }}
      >
        <div className="flex items-center gap-3.5">
          <div
            className="w-20 h-14 rounded-xl border border-[#86efac]/40 flex items-center justify-center shrink-0"
            style={{
              background:
                'linear-gradient(145deg, rgba(20, 74, 42, 0.92) 0%, rgba(12, 42, 24, 0.92) 100%)',
            }}
          >
            <Crown className="w-6 h-6 text-[#fde047]" />
          </div>
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#9cf58e]">
              Independent Avatar, Name Tag & Dynamic Island Slots
            </div>
            <p className="text-xs text-[#8fb889] mt-0.5">
              Equip an avatar decoration, an animated Name Tag visible in DMs, and a Dynamic Island theme simultaneously.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackToChat}
          className="iphone-glass-btn iphone-glass-btn-primary px-4 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider text-[#f2faf0] whitespace-nowrap shrink-0"
        >
          Back to Chat
        </button>
      </div>
    </div>
  );
}
