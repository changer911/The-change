import type { Profile } from './types.ts';
import { isOwnerProfile } from './roles.ts';

export const DOPE_MILESTONE_INTERVAL = 10;
export const DOPE_MILESTONE_REWARD = 10;
export const DAILY_GIFT_LIMIT = 70;
export const DEFAULT_PREVIEW_DESIGN_ID = 'design-nervous-emotion';

export type StoreDesignSlot = 'avatar' | 'island' | 'nameplate';

export interface StoreDesign {
  id: string;
  name: string;
  category: string;
  slot?: StoreDesignSlot;
  price: number;
  tag: string;
  description: string;
  accent: string;
  borderGlow: string;
}

export const STORE_DESIGNS: StoreDesign[] = [
  {
    id: 'design-ember-halo',
    name: 'Latverian Ember Halo',
    category: 'Avatar Decoration',
    slot: 'avatar',
    price: 50,
    tag: 'POPULAR',
    description:
      'Forged emerald runes and orbiting Latverian embers that encircle your avatar across every channel.',
    accent: 'linear-gradient(135deg, #1b5e32 0%, #3b7d4b 55%, #85701d 100%)',
    borderGlow: 'rgba(123, 216, 75, 0.7)',
  },
  {
    id: 'design-nervous-emotion',
    name: 'Sweating Nervous',
    category: 'Avatar Decoration',
    slot: 'avatar',
    price: 70,
    tag: 'EMOTION',
    description:
      'Break into an anxious cold sweat with shivering sky-blue shockwave arcs, flying sweat drops, and a flustered comic scribble bubble.',
    accent:
      'radial-gradient(circle at 50% 50%, rgba(92, 200, 255, 0.28) 0%, rgba(30, 31, 34, 0.95) 68%, rgba(18, 19, 22, 0.98) 100%)',
    borderGlow: 'rgba(92, 200, 255, 0.85)',
  },
  {
    id: 'design-anger-emotion',
    name: 'Fuming Anger',
    category: 'Avatar Decoration',
    slot: 'avatar',
    price: 80,
    tag: 'EMOTION',
    description:
      'Express pure unfiltered anger with trembling crimson shockwave arcs, a popping anger vein mark, and a bold comic exclamation bubble.',
    accent:
      'radial-gradient(circle at 50% 50%, rgba(239, 68, 68, 0.30) 0%, rgba(30, 31, 34, 0.95) 68%, rgba(18, 19, 22, 0.98) 100%)',
    borderGlow: 'rgba(239, 68, 68, 0.85)',
  },
  {
    id: 'design-soul-leaving-body',
    name: 'Soul Leaving Body',
    category: 'Avatar Decoration',
    slot: 'avatar',
    price: 80,
    tag: 'EMOTION',
    description: 'Can I just disappear right now?',
    accent:
      'radial-gradient(circle at 50% 42%, rgba(96, 165, 250, 0.34) 0%, rgba(37, 63, 102, 0.92) 62%, rgba(20, 32, 56, 0.98) 100%)',
    borderGlow: 'rgba(147, 197, 253, 0.85)',
  },
  {
    id: 'design-lovestruck-emotion',
    name: 'Starstruck Love',
    category: 'Avatar Decoration',
    slot: 'avatar',
    price: 90,
    tag: 'EMOTION',
    description:
      'Radiate pure adoration with twinkling white diamond sparkles, floating golden stars, a pink melody note, and a heart speech bubble.',
    accent:
      'radial-gradient(circle at 50% 50%, rgba(255, 92, 168, 0.28) 0%, rgba(30, 31, 34, 0.95) 68%, rgba(18, 19, 22, 0.98) 100%)',
    borderGlow: 'rgba(255, 92, 168, 0.85)',
  },
  {
    id: 'design-multiverse-crown',
    name: 'Multiverse Chaos Crown',
    category: 'Avatar Frame & Profile Effect',
    slot: 'avatar',
    price: 100,
    tag: 'MYTHIC',
    description:
      'A royal purple & neon-chartreuse dimensional crown with orbiting Infinity sparks and holographic profile aura.',
    accent:
      'radial-gradient(circle at 50% 35%, rgba(168, 85, 247, 0.58) 0%, rgba(44, 110, 59, 0.72) 55%, rgba(28, 16, 46, 0.95) 100%)',
    borderGlow: 'rgba(192, 132, 252, 0.85)',
  },
  {
    id: 'island-ink-companions',
    name: 'Ink Drip Owl & Pup',
    category: 'Dynamic Island',
    slot: 'island',
    price: 100,
    tag: 'ISLAND',
    description:
      'Matte-obsidian Dynamic Island with hanging ink drips, an owl perched on a side branch, and a silhouetted pup on top.',
    accent:
      'radial-gradient(circle at 50% 48%, rgba(209, 250, 229, 0.34) 0%, rgba(45, 92, 66, 0.56) 62%, rgba(12, 30, 20, 0.92) 100%)',
    borderGlow: 'rgba(134, 239, 172, 0.88)',
  },
  {
    id: 'island-prism-rainbow',
    name: 'Prism Rainbow Edge',
    category: 'Dynamic Island',
    slot: 'island',
    price: 100,
    tag: 'ISLAND',
    description:
      'A crisp white-edged cyan, solar gold, and electric magenta spectrum rim framing the island capsule.',
    accent:
      'linear-gradient(135deg, rgba(14, 165, 233, 0.32) 0%, rgba(250, 204, 21, 0.25) 50%, rgba(232, 121, 249, 0.34) 100%)',
    borderGlow: 'rgba(232, 121, 249, 0.88)',
  },
  {
    id: 'island-starry-rose',
    name: 'Starry Rose Neon',
    category: 'Dynamic Island',
    slot: 'island',
    price: 100,
    tag: 'ISLAND',
    description:
      'Hot-pink neon outline with a twinkling galaxy of gold and white micro-stars inside the island.',
    accent:
      'radial-gradient(circle at 50% 45%, rgba(244, 63, 142, 0.34) 0%, rgba(26, 12, 24, 0.96) 72%, rgba(10, 8, 12, 0.99) 100%)',
    borderGlow: 'rgba(244, 63, 142, 0.9)',
  },
  {
    id: 'island-tropical-lagoon',
    name: 'Tropical Palm Island',
    category: 'Dynamic Island',
    slot: 'island',
    price: 100,
    tag: 'ISLAND',
    description:
      'Turn your Dynamic Island into an actual miniature tropical isle with cyan water, golden sandbars, and palm trees.',
    accent:
      'linear-gradient(160deg, rgba(14, 116, 144, 0.45) 0%, rgba(6, 78, 92, 0.92) 55%, rgba(10, 32, 38, 0.98) 100%)',
    borderGlow: 'rgba(56, 189, 248, 0.88)',
  },
  {
    id: 'island-dark-knight',
    name: 'Dark Knight Bat',
    category: 'Dynamic Island',
    slot: 'island',
    price: 100,
    tag: 'ISLAND',
    description:
      'Full matte-black bat silhouette with pointed ears and sharp scalloped bat wings wrapping your Dynamic Island.',
    accent:
      'radial-gradient(circle at 50% 46%, rgba(203, 213, 225, 0.32) 0%, rgba(36, 54, 48, 0.65) 62%, rgba(10, 22, 16, 0.94) 100%)',
    borderGlow: 'rgba(167, 243, 208, 0.84)',
  },
  {
    id: 'island-shadow-drops',
    name: 'Shadow Crest Drops',
    category: 'Dynamic Island',
    slot: 'island',
    price: 100,
    tag: 'ISLAND',
    description:
      'Feathered dark crest silhouette with seven delicate hanging threads and obsidian teardrops suspended below the island.',
    accent:
      'radial-gradient(circle at 50% 42%, rgba(226, 232, 240, 0.32) 0%, rgba(40, 62, 68, 0.60) 64%, rgba(10, 22, 18, 0.94) 100%)',
    borderGlow: 'rgba(148, 163, 184, 0.88)',
  },
  {
    id: 'island-cyberpunk',
    name: 'Cyberpunk',
    category: 'Dynamic Island',
    slot: 'island',
    price: 110,
    tag: 'ISLAND',
    description:
      'Neon cyan-to-magenta cyberpunk rim featuring a top-left signal radar dish, HUD telemetry corners, circuit traces, and glowing cyan battery.',
    accent:
      'linear-gradient(135deg, rgba(6, 182, 212, 0.34) 0%, rgba(30, 27, 75, 0.88) 52%, rgba(217, 70, 239, 0.36) 100%)',
    borderGlow: 'rgba(34, 211, 238, 0.92)',
  },
  {
    id: 'island-cherry-blossom',
    name: 'Cherry Blossom',
    category: 'Dynamic Island',
    slot: 'island',
    price: 110,
    tag: 'ISLAND',
    description:
      'Warm sakura-pink glowing capsule draped with blossoming cherry branches, wind swirls, and drifting cherry blossom petals.',
    accent:
      'radial-gradient(circle at 50% 46%, rgba(251, 182, 206, 0.32) 0%, rgba(74, 26, 48, 0.78) 62%, rgba(20, 10, 18, 0.96) 100%)',
    borderGlow: 'rgba(249, 168, 212, 0.92)',
  },
  {
    id: 'island-deep-forest',
    name: 'Deep Forest',
    category: 'Dynamic Island',
    slot: 'island',
    price: 110,
    tag: 'ISLAND',
    description:
      'Emerald-to-amber forest capsule topped with evergreen pines, birds, and a golden crescent moon, with mossy vines and mushrooms below.',
    accent:
      'linear-gradient(145deg, rgba(34, 197, 94, 0.28) 0%, rgba(16, 42, 26, 0.88) 54%, rgba(202, 138, 4, 0.28) 100%)',
    borderGlow: 'rgba(134, 239, 172, 0.9)',
  },
  {
    id: 'island-midnight-voyager',
    name: 'Midnight Voyager',
    category: 'Dynamic Island',
    slot: 'island',
    price: 110,
    tag: 'ISLAND',
    description:
      'Luminous ultraviolet-violet rim over deep midnight navy with a silhouetted sailboat gliding across the top crest and glowing blue ocean waves below.',
    accent:
      'radial-gradient(circle at 50% 48%, rgba(168, 85, 247, 0.36) 0%, rgba(30, 12, 64, 0.88) 60%, rgba(9, 4, 24, 0.98) 100%)',
    borderGlow: 'rgba(192, 132, 252, 0.95)',
  },
  {
    id: 'nameplate-cat-beans',
    name: 'Cat Beans',
    category: 'Name Tag',
    slot: 'nameplate',
    price: 150,
    tag: 'NAME TAG',
    description:
      'Making biscuits: deep violet gradient, halftone dots, drifting dust motes, and animated clapping orange tabby paws with pink toe beans.',
    accent:
      'radial-gradient(circle at 82% 20%, rgba(192, 132, 252, 0.35) 0%, transparent 55%), linear-gradient(90deg, #0d0b1a 0%, #241042 42%, #43186e 72%, #63229c 100%)',
    borderGlow: 'rgba(192, 132, 252, 0.9)',
  },
  {
    id: 'nameplate-cityscape',
    name: 'Cityscape',
    category: 'Name Tag',
    slot: 'nameplate',
    price: 150,
    tag: 'NAME TAG',
    description:
      'Midnight synthwave cyberpunk skyline with drifting clouds, sweeping searchlight, shimmering tower windows, and blinking red beacons.',
    accent:
      'radial-gradient(circle at 82% 18%, rgba(217, 70, 239, 0.32) 0%, transparent 55%), linear-gradient(90deg, #0b081a 0%, #1d0d3b 42%, #3b1369 74%, #5b1b94 100%)',
    borderGlow: 'rgba(217, 70, 239, 0.9)',
  },
  {
    id: 'nameplate-spring-paradise',
    name: 'Spring Paradise',
    category: 'Name Tag',
    slot: 'nameplate',
    price: 150,
    tag: 'NAME TAG',
    description:
      'Sunlit meadow breeze with crepuscular rays, layered mountains, lotus blossoms, rippling grass blades, golden pollen, and a fluttering butterfly.',
    accent:
      'radial-gradient(circle at 90% 10%, rgba(254, 249, 195, 0.48) 0%, rgba(253, 224, 71, 0.14) 32%, transparent 56%), linear-gradient(90deg, #091522 0%, #163752 38%, #34739c 70%, #68b3db 100%)',
    borderGlow: 'rgba(134, 239, 172, 0.9)',
  },
  {
    id: 'nameplate-koi-pond',
    name: 'Koi Pond',
    category: 'Name Tag',
    slot: 'nameplate',
    price: 150,
    tag: 'NAME TAG',
    description:
      'Tranquil indigo water dance with submerged river stones, veined lily pads, shimmering caustics, ripples, and twin orbiting koi fish.',
    accent:
      'radial-gradient(circle at 85% 52%, rgba(56, 189, 248, 0.24) 0%, transparent 56%), linear-gradient(90deg, #071024 0%, #0d2142 44%, #13365e 75%, #194a78 100%)',
    borderGlow: 'rgba(56, 189, 248, 0.9)',
  },
  {
    id: 'nameplate-twilight',
    name: 'Twilight',
    category: 'Name Tag',
    slot: 'nameplate',
    price: 150,
    tag: 'NAME TAG',
    description:
      'Stargazing in deep cobalt with a pulsing nebula, diagonal Milky Way dust band, diffraction-spiked stars, and shooting stars.',
    accent:
      'radial-gradient(circle at 78% 48%, rgba(96, 165, 250, 0.34) 0%, transparent 58%), linear-gradient(90deg, #060b1f 0%, #0c1d4d 44%, #163782 75%, #2254b8 100%)',
    borderGlow: 'rgba(96, 165, 250, 0.9)',
  },
  {
    id: 'nameplate-cherry-blossoms',
    name: 'Cherry Blossoms',
    category: 'Name Tag',
    slot: 'nameplate',
    price: 150,
    tag: 'NAME TAG',
    description:
      'Spring night petals with a swaying moonlit cherry branch, soft bokeh blossoms, and 3D-tumbling falling sakura petals.',
    accent:
      'radial-gradient(circle at 88% 72%, rgba(244, 114, 182, 0.26) 0%, transparent 54%), linear-gradient(90deg, #100824 0%, #25114a 44%, #3d1b73 75%, #552599 100%)',
    borderGlow: 'rgba(244, 114, 182, 0.9)',
  },
  {
    id: 'nameplate-vengeance',
    name: 'Vengeance',
    category: 'Name Tag',
    slot: 'nameplate',
    price: 150,
    tag: 'NAME TAG',
    description:
      'Arcane neon-magenta and violet plasma soundwave flames with surging spectral crests and rising incandescent ember sparks.',
    accent:
      'radial-gradient(circle at 84% 92%, rgba(244, 114, 208, 0.46) 0%, rgba(192, 38, 211, 0.22) 38%, transparent 64%), linear-gradient(90deg, #0b0614 0%, #220b38 42%, #471369 73%, #701a9c 100%)',
    borderGlow: 'rgba(232, 121, 249, 0.92)',
  },
  {
    id: 'nameplate-angel',
    name: 'Angel',
    category: 'Name Tag',
    slot: 'nameplate',
    price: 150,
    tag: 'NAME TAG',
    description:
      'Floating in backlit heaven clouds with a sculpted rose-quartz heart, golden halo, flapping downy wings, drifting feathers, and stardust.',
    accent:
      'radial-gradient(circle at 86% 24%, rgba(251, 207, 232, 0.25) 0%, transparent 50%), linear-gradient(90deg, #151024 0%, #2f1940 42%, #4a265c 72%, #6e3978 100%)',
    borderGlow: 'rgba(249, 168, 212, 0.9)',
  },
];

export function isDynamicIslandDesign(design: StoreDesign | string | null | undefined): boolean {
  if (!design) return false;
  if (typeof design === 'string') {
    const found = getDesignById(design);
    return found ? (found.slot === 'island' || found.category === 'Dynamic Island') : design.startsWith('island-');
  }
  return design.slot === 'island' || design.category === 'Dynamic Island';
}

export function isNameplateDesign(design: StoreDesign | string | null | undefined): boolean {
  if (!design) return false;
  if (typeof design === 'string') {
    const found = getDesignById(design);
    return found ? (found.slot === 'nameplate' || found.category === 'Name Tag') : design.startsWith('nameplate-');
  }
  return design.slot === 'nameplate' || design.category === 'Name Tag';
}

export interface DopeWalletState {
  dopes: number;
  sentMessagesCount: number;
  ownedDesigns: string[];
  equippedDesignId: string | null;
  equippedIslandId?: string | null;
  equippedNameplateId?: string | null;
}

export function getDesignById(id: string | null | undefined): StoreDesign | undefined {
  if (!id) return undefined;
  return STORE_DESIGNS.find((d) => d.id === id);
}

export function getDopeProgress(sentMessagesCount: number) {
  const safeCount = Math.max(0, Math.floor(sentMessagesCount));
  const progressInCycle = safeCount % DOPE_MILESTONE_INTERVAL;
  const remainingToReward = DOPE_MILESTONE_INTERVAL - progressInCycle;
  const percentage = (progressInCycle / DOPE_MILESTONE_INTERVAL) * 100;
  return { progressInCycle, remainingToReward, percentage };
}

export function recordSentMessageReward(sentMessagesCount: number, currentDopes: number) {
  const nextCount = Math.max(0, Math.floor(sentMessagesCount)) + 1;
  const earnedBonus = nextCount % DOPE_MILESTONE_INTERVAL === 0;
  const dopes = Math.max(0, Math.floor(currentDopes)) + (earnedBonus ? DOPE_MILESTONE_REWARD : 0);
  return { nextCount, dopes, earnedBonus };
}

export function applyDesignAction(
  state: DopeWalletState,
  designId: string,
  isUnlimited = false,
): {
  nextState: DopeWalletState;
  ok: boolean;
  message: string;
  tone: 'success' | 'error';
} {
  const design = getDesignById(designId);
  if (!design) {
    return {
      nextState: state,
      ok: false,
      message: 'Unknown cosmetic design.',
      tone: 'error',
    };
  }

  const isIslandSlot = isDynamicIslandDesign(design);
  const isNameplateSlot = isNameplateDesign(design);
  const currentEquippedIslandId = state.equippedIslandId ?? null;
  const currentEquippedNameplateId = state.equippedNameplateId ?? null;
  const isOwned = state.ownedDesigns.includes(design.id);

  if (isOwned) {
    if (isIslandSlot) {
      const unequipping = currentEquippedIslandId === design.id;
      const equippedIslandId = unequipping ? null : design.id;
      return {
        nextState: { ...state, equippedIslandId },
        ok: true,
        message: unequipping
          ? `Reset Dynamic Island back to classic look (unequipped "${design.name}").`
          : `Equipped "${design.name}" on your Dynamic Island!`,
        tone: 'success',
      };
    }

    if (isNameplateSlot) {
      const unequipping = currentEquippedNameplateId === design.id;
      const equippedNameplateId = unequipping ? null : design.id;
      return {
        nextState: { ...state, equippedNameplateId },
        ok: true,
        message: unequipping
          ? `Unequipped "${design.name}" Name Tag.`
          : `Equipped "${design.name}" Name Tag!`,
        tone: 'success',
      };
    }

    const unequipping = state.equippedDesignId === design.id;
    const equippedDesignId = unequipping ? null : design.id;
    return {
      nextState: { ...state, equippedDesignId },
      ok: true,
      message: unequipping
        ? `Unequipped "${design.name}".`
        : `Equipped "${design.name}" on your profile!`,
      tone: 'success',
    };
  }

  const slotPatch = isIslandSlot
    ? { equippedIslandId: design.id }
    : isNameplateSlot
    ? { equippedNameplateId: design.id }
    : { equippedDesignId: design.id };

  if (isUnlimited) {
    return {
      nextState: {
        ...state,
        ownedDesigns: [...state.ownedDesigns, design.id],
        ...slotPatch,
      },
      ok: true,
      message: `Unlocked and equipped "${design.name}" (Unlimited Owner Dopes)!`,
      tone: 'success',
    };
  }

  if (state.dopes < design.price) {
    const needed = design.price - state.dopes;
    const msgsNeeded = Math.ceil(needed / DOPE_MILESTONE_REWARD) * DOPE_MILESTONE_INTERVAL;
    return {
      nextState: state,
      ok: false,
      message: `Need ${needed} more Dopes to buy "${design.name}". Send ${msgsNeeded} more messages!`,
      tone: 'error',
    };
  }

  return {
    nextState: {
      ...state,
      dopes: state.dopes - design.price,
      ownedDesigns: [...state.ownedDesigns, design.id],
      ...slotPatch,
    },
    ok: true,
    message: `Unlocked and equipped "${design.name}"!`,
    tone: 'success',
  };
}

export type DopeGiftProfileLike = Pick<
  Profile,
  'id' | 'username' | 'is_permanent_owner' | 'dopes' | 'dopes_gifted_today' | 'dopes_gift_date'
>;

export function getLocalDateKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDopesGiftedToday(
  profile: Pick<Profile, 'dopes_gifted_today' | 'dopes_gift_date'> | null | undefined,
  dateKey = getLocalDateKey(),
): number {
  if (!profile) return 0;
  if (profile.dopes_gift_date !== dateKey) return 0;
  return Math.max(0, Math.floor(profile.dopes_gifted_today ?? 0));
}

export function getRemainingDailyGiftQuota(
  profile: Pick<Profile, 'username' | 'is_permanent_owner' | 'dopes_gifted_today' | 'dopes_gift_date'> | null | undefined,
  dateKey = getLocalDateKey(),
): number {
  if (!profile) return 0;
  if (isOwnerProfile(profile)) return Infinity;
  return Math.max(0, DAILY_GIFT_LIMIT - getDopesGiftedToday(profile, dateKey));
}

export function validateAndApplyDopeGift<
  TSender extends DopeGiftProfileLike,
  TRecipient extends Pick<Profile, 'id' | 'username' | 'dopes'>,
>(params: {
  sender: TSender;
  recipient: TRecipient;
  amount: number;
  dateKey?: string;
}): {
  ok: boolean;
  message: string;
  nextSender: TSender;
  nextRecipient: TRecipient;
} {
  const { sender, recipient, amount } = params;
  const dateKey = params.dateKey ?? getLocalDateKey();
  const cleanAmount = Math.floor(amount);

  if (!Number.isFinite(amount) || cleanAmount < 1 || cleanAmount !== amount) {
    return {
      ok: false,
      message: 'Enter a whole number of at least 1 Dope.',
      nextSender: sender,
      nextRecipient: recipient,
    };
  }

  if (sender.id === recipient.id) {
    return {
      ok: false,
      message: 'You cannot gift Dopes to yourself.',
      nextSender: sender,
      nextRecipient: recipient,
    };
  }

  const senderIsOwner = isOwnerProfile(sender);
  const currentBalance = Math.max(0, Math.floor(sender.dopes ?? 0));
  const giftedToday = getDopesGiftedToday(sender, dateKey);

  if (!senderIsOwner) {
    const remainingQuota = Math.max(0, DAILY_GIFT_LIMIT - giftedToday);
    if (cleanAmount > remainingQuota) {
      return {
        ok: false,
        message:
          remainingQuota === 0
            ? `Daily gift limit reached (${DAILY_GIFT_LIMIT}/${DAILY_GIFT_LIMIT} Dopes gifted today).`
            : `Daily gift limit is ${DAILY_GIFT_LIMIT} Dopes/day (${remainingQuota} remaining today).`,
        nextSender: sender,
        nextRecipient: recipient,
      };
    }
    if (cleanAmount > currentBalance) {
      return {
        ok: false,
        message: `Not enough Dopes. You have ${currentBalance} Dopes available.`,
        nextSender: sender,
        nextRecipient: recipient,
      };
    }
  }

  const nextSender: TSender = senderIsOwner
    ? {
        ...sender,
        dopes_gifted_today: giftedToday + cleanAmount,
        dopes_gift_date: dateKey,
      }
    : {
        ...sender,
        dopes: currentBalance - cleanAmount,
        dopes_gifted_today: giftedToday + cleanAmount,
        dopes_gift_date: dateKey,
      };

  const nextRecipient: TRecipient = {
    ...recipient,
    dopes: Math.max(0, Math.floor(recipient.dopes ?? 0)) + cleanAmount,
  };

  return {
    ok: true,
    message: `Gifted ${cleanAmount} Dopes to ${recipient.username}!`,
    nextSender,
    nextRecipient,
  };
}

const buildDoomsdayCursorUri = (isPointer = false) =>
  encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="steelFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#c4ccc7"/>
      <stop offset="32%" stop-color="#7c8580"/>
      <stop offset="58%" stop-color="#9ca6a0"/>
      <stop offset="82%" stop-color="#5a635e"/>
      <stop offset="100%" stop-color="#7c8781"/>
    </linearGradient>
    <linearGradient id="emeraldEdge" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#0b301c"/>
      <stop offset="35%" stop-color="${isPointer ? '#5ef29a' : '#2ea862'}"/>
      <stop offset="50%" stop-color="${isPointer ? '#d8ffe8' : '#a9ffd0'}"/>
      <stop offset="72%" stop-color="#1d7843"/>
      <stop offset="100%" stop-color="#0a2917"/>
    </linearGradient>
  </defs>
  <g transform="translate(3.5, 1.5)">
    <path d="M36 4 L47 4 L47 41 L37 31 L37 18 L27 38 L37 38 L37 33 L47 43 L37 52 L37 46 L23 46 L17 60 L6 60 Z"
          fill="url(#emeraldEdge)" stroke="#061a0e" stroke-width="2" stroke-linejoin="round"/>
    <path d="M39 54 L48 45 L48 56 L39 56 Z"
          fill="url(#emeraldEdge)" stroke="#061a0e" stroke-width="2" stroke-linejoin="round"/>
  </g>
  <path d="M36 4 L47 4 L47 41 L37 31 L37 18 L27 38 L37 38 L37 33 L47 43 L37 52 L37 46 L23 46 L17 60 L6 60 Z"
        fill="url(#steelFace)" stroke="#0e3820" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M39 54 L48 45 L48 56 L39 56 Z"
        fill="url(#steelFace)" stroke="#0e3820" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M37.5 6.5 L45 6.5 L45 37 M37.5 6.5 L9.5 57.5 L15.5 57.5"
        fill="none" stroke="rgba(225, 245, 232, 0.55)" stroke-width="1.2" stroke-linecap="round"/>
  <path d="M29 40 L39 40 L39 36.5 L44.5 42.5"
        fill="none" stroke="rgba(210, 245, 222, 0.5)" stroke-width="1.1" stroke-linecap="round"/>
</svg>
`);

export const DOOMSDAY_CURSOR_URL = `url("data:image/svg+xml,${buildDoomsdayCursorUri(false)}") 19 2, auto`;
export const DOOMSDAY_POINTER_URL = `url("data:image/svg+xml,${buildDoomsdayCursorUri(true)}") 19 2, pointer`;
