import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_GIFT_LIMIT,
  STORE_DESIGNS,
  applyDesignAction,
  getDopeProgress,
  getRemainingDailyGiftQuota,
  recordSentMessageReward,
  validateAndApplyDopeGift,
  type DopeWalletState,
} from './dopesStore.ts';

describe('Dopes currency & store logic', () => {
  it('awards +10 Dopes only on every 10th message sent', () => {
    let count = 0;
    let dopes = 0;

    for (let i = 1; i <= 9; i++) {
      const step = recordSentMessageReward(count, dopes);
      assert.equal(step.nextCount, i);
      assert.equal(step.earnedBonus, false);
      assert.equal(step.dopes, 0);
      count = step.nextCount;
      dopes = step.dopes;
    }

    const tenth = recordSentMessageReward(count, dopes);
    assert.equal(tenth.nextCount, 10);
    assert.equal(tenth.earnedBonus, true);
    assert.equal(tenth.dopes, 10);

    const twentieth = recordSentMessageReward(19, 10);
    assert.equal(twentieth.nextCount, 20);
    assert.equal(twentieth.earnedBonus, true);
    assert.equal(twentieth.dopes, 20);
  });

  it('computes progress bar metrics accurately', () => {
    assert.deepEqual(getDopeProgress(0), {
      progressInCycle: 0,
      remainingToReward: 10,
      percentage: 0,
    });
    assert.deepEqual(getDopeProgress(14), {
      progressInCycle: 4,
      remainingToReward: 6,
      percentage: 40,
    });
  });

  it('prevents purchase when Dopes balance is too low and buys/equips when sufficient', () => {
    assert.equal(STORE_DESIGNS.length, 24);
    const initial: DopeWalletState = {
      dopes: 30,
      sentMessagesCount: 30,
      ownedDesigns: [],
      equippedDesignId: null,
      equippedIslandId: null,
    };

    const fail = applyDesignAction(initial, 'design-ember-halo');
    assert.equal(fail.ok, false);
    assert.equal(fail.tone, 'error');
    assert.equal(fail.nextState.dopes, 30);

    const funded: DopeWalletState = { ...initial, dopes: 120 };
    const bought = applyDesignAction(funded, 'design-ember-halo');
    assert.equal(bought.ok, true);
    assert.equal(bought.nextState.dopes, 70);
    assert.deepEqual(bought.nextState.ownedDesigns, ['design-ember-halo']);
    assert.equal(bought.nextState.equippedDesignId, 'design-ember-halo');

    // Clicking an equipped owned item unequips it without spending Dopes
    const unequipped = applyDesignAction(bought.nextState, 'design-ember-halo');
    assert.equal(unequipped.ok, true);
    assert.equal(unequipped.nextState.dopes, 70);
    assert.equal(unequipped.nextState.equippedDesignId, null);

    // Re-equipping equips it again
    const reequipped = applyDesignAction(unequipped.nextState, 'design-ember-halo');
    assert.equal(reequipped.ok, true);
    assert.equal(reequipped.nextState.equippedDesignId, 'design-ember-halo');
  });

  it('grants owner unlimited dopes to unlock any design regardless of balance', () => {
    const ownerWallet: DopeWalletState = {
      dopes: 0,
      sentMessagesCount: 0,
      ownedDesigns: [],
      equippedDesignId: null,
      equippedIslandId: null,
    };

    const unlocked = applyDesignAction(ownerWallet, 'design-multiverse-crown', true);
    assert.equal(unlocked.ok, true);
    assert.equal(unlocked.tone, 'success');
    assert.equal(unlocked.nextState.dopes, 0);
    assert.deepEqual(unlocked.nextState.ownedDesigns, ['design-multiverse-crown']);
    assert.equal(unlocked.nextState.equippedDesignId, 'design-multiverse-crown');
  });

  it('includes Soul Leaving Body for 80 Dopes and requires at least 80 Dopes to purchase', () => {
    const soulDesign = STORE_DESIGNS.find((d) => d.id === 'design-soul-leaving-body');
    assert.ok(soulDesign);
    assert.equal(soulDesign.name, 'Soul Leaving Body');
    assert.equal(soulDesign.price, 80);
    assert.equal(soulDesign.description, 'Can I just disappear right now?');

    const tooLow: DopeWalletState = {
      dopes: 70,
      sentMessagesCount: 70,
      ownedDesigns: [],
      equippedDesignId: null,
      equippedIslandId: null,
    };
    const denied = applyDesignAction(tooLow, 'design-soul-leaving-body');
    assert.equal(denied.ok, false);
    assert.equal(denied.nextState.dopes, 70);

    const enough: DopeWalletState = { ...tooLow, dopes: 80, sentMessagesCount: 80 };
    const bought = applyDesignAction(enough, 'design-soul-leaving-body');
    assert.equal(bought.ok, true);
    assert.equal(bought.nextState.dopes, 0);
    assert.equal(bought.nextState.equippedDesignId, 'design-soul-leaving-body');
  });

  it('includes 10 Dynamic Island themes (6 at 100 Dopes + 4 new at 110 Dopes) and preserves equipped avatar decoration', () => {
    const islandDesigns = STORE_DESIGNS.filter((d) => d.category === 'Dynamic Island');
    assert.equal(islandDesigns.length, 10);
    const islandIds = islandDesigns.map((d) => d.id);
    assert.ok(islandIds.includes('island-ink-companions'));
    assert.ok(islandIds.includes('island-dark-knight'));
    assert.ok(islandIds.includes('island-shadow-drops'));
    assert.ok(islandIds.includes('island-cyberpunk'));
    assert.ok(islandIds.includes('island-cherry-blossom'));
    assert.ok(islandIds.includes('island-deep-forest'));
    assert.ok(islandIds.includes('island-midnight-voyager'));
    assert.ok(!islandIds.includes('island-neon-emerald'));
    assert.ok(!islandIds.includes('island-cosmic-streaks'));
    const expected110 = new Set([
      'island-cyberpunk',
      'island-cherry-blossom',
      'island-deep-forest',
      'island-midnight-voyager',
    ]);
    for (const d of islandDesigns) {
      assert.equal(d.price, expected110.has(d.id) ? 110 : 100);
    }

    const walletWithAvatar: DopeWalletState = {
      dopes: 150,
      sentMessagesCount: 150,
      ownedDesigns: ['design-soul-leaving-body'],
      equippedDesignId: 'design-soul-leaving-body',
      equippedIslandId: null,
    };

    const boughtIsland = applyDesignAction(walletWithAvatar, 'island-starry-rose');
    assert.equal(boughtIsland.ok, true);
    assert.equal(boughtIsland.nextState.dopes, 50);
    assert.equal(boughtIsland.nextState.equippedIslandId, 'island-starry-rose');
    assert.equal(boughtIsland.nextState.equippedDesignId, 'design-soul-leaving-body');

    const unequippedIsland = applyDesignAction(boughtIsland.nextState, 'island-starry-rose');
    assert.equal(unequippedIsland.ok, true);
    assert.equal(unequippedIsland.nextState.equippedIslandId, null);
    assert.equal(unequippedIsland.nextState.equippedDesignId, 'design-soul-leaving-body');
  });

  it('includes all 8 animated Name Tags at 150 Dopes each and equips independently from Avatar and Island', () => {
    const nameplates = STORE_DESIGNS.filter((d) => d.slot === 'nameplate');
    assert.equal(nameplates.length, 8);
    const expectedIds = [
      'nameplate-cat-beans',
      'nameplate-cityscape',
      'nameplate-spring-paradise',
      'nameplate-koi-pond',
      'nameplate-twilight',
      'nameplate-cherry-blossoms',
      'nameplate-vengeance',
      'nameplate-angel',
    ];
    for (const id of expectedIds) {
      assert.ok(nameplates.some((n) => n.id === id), `Expected nameplate ${id}`);
    }
    for (const n of nameplates) {
      assert.equal(n.price, 150);
    }

    const lowBalance: DopeWalletState = {
      dopes: 140,
      sentMessagesCount: 140,
      ownedDesigns: ['design-ember-halo', 'island-dark-knight'],
      equippedDesignId: 'design-ember-halo',
      equippedIslandId: 'island-dark-knight',
      equippedNameplateId: null,
    };
    const denied = applyDesignAction(lowBalance, 'nameplate-cat-beans');
    assert.equal(denied.ok, false);
    assert.equal(denied.tone, 'error');
    assert.equal(denied.nextState.dopes, 140);
    assert.equal(denied.nextState.equippedNameplateId, null);

    const funded: DopeWalletState = { ...lowBalance, dopes: 200 };
    const bought = applyDesignAction(funded, 'nameplate-vengeance');
    assert.equal(bought.ok, true);
    assert.equal(bought.nextState.dopes, 50);
    assert.equal(bought.nextState.equippedNameplateId, 'nameplate-vengeance');
    assert.equal(bought.nextState.equippedDesignId, 'design-ember-halo');
    assert.equal(bought.nextState.equippedIslandId, 'island-dark-knight');

    const unequipped = applyDesignAction(bought.nextState, 'nameplate-vengeance');
    assert.equal(unequipped.ok, true);
    assert.equal(unequipped.nextState.dopes, 50);
    assert.equal(unequipped.nextState.equippedNameplateId, null);
    assert.equal(unequipped.nextState.equippedDesignId, 'design-ember-halo');
    assert.equal(unequipped.nextState.equippedIslandId, 'island-dark-knight');

    const ownerUnlocked = applyDesignAction(lowBalance, 'nameplate-angel', true);
    assert.equal(ownerUnlocked.ok, true);
    assert.equal(ownerUnlocked.nextState.dopes, 140);
    assert.equal(ownerUnlocked.nextState.equippedNameplateId, 'nameplate-angel');
  });

  it('enforces 70 Dopes/day gifting cap for normal users and timed mods, resets next day, and allows unlimited gifting for Owners', () => {
    const day1 = '2026-12-17';
    const day2 = '2026-12-18';

    const alice = {
      id: 'u-alice',
      username: 'alice',
      is_permanent_owner: false,
      dopes: 200,
      dopes_gifted_today: 0,
      dopes_gift_date: day1,
    };
    const bob = { id: 'u-bob', username: 'bob', dopes: 10 };

    assert.equal(DAILY_GIFT_LIMIT, 70);
    assert.equal(getRemainingDailyGiftQuota(alice, day1), 70);

    // Gift 40 Dopes -> succeeds, 30 left today
    const first = validateAndApplyDopeGift({ sender: alice, recipient: bob, amount: 40, dateKey: day1 });
    assert.equal(first.ok, true);
    assert.equal(first.nextSender.dopes, 160);
    assert.equal(first.nextRecipient.dopes, 50);
    assert.equal(getRemainingDailyGiftQuota(first.nextSender, day1), 30);

    // Attempt 40 more on same day -> blocked because only 30 left today
    const overCap = validateAndApplyDopeGift({
      sender: first.nextSender,
      recipient: first.nextRecipient,
      amount: 40,
      dateKey: day1,
    });
    assert.equal(overCap.ok, false);
    assert.equal(overCap.nextSender.dopes, 160);

    // Exact remaining 30 -> succeeds, 0 left today
    const finishDay = validateAndApplyDopeGift({
      sender: first.nextSender,
      recipient: first.nextRecipient,
      amount: 30,
      dateKey: day1,
    });
    assert.equal(finishDay.ok, true);
    assert.equal(finishDay.nextSender.dopes, 130);
    assert.equal(finishDay.nextRecipient.dopes, 80);
    assert.equal(getRemainingDailyGiftQuota(finishDay.nextSender, day1), 0);

    // Next calendar day resets the 70-Dope quota
    assert.equal(getRemainingDailyGiftQuota(finishDay.nextSender, day2), 70);
    const nextDayGift = validateAndApplyDopeGift({
      sender: finishDay.nextSender,
      recipient: finishDay.nextRecipient,
      amount: 50,
      dateKey: day2,
    });
    assert.equal(nextDayGift.ok, true);
    assert.equal(nextDayGift.nextSender.dopes, 80);
    assert.equal(nextDayGift.nextRecipient.dopes, 130);

    // Permanent Owner (and primary owner) has unlimited gifting even with 0 balance & >70 amount
    const promotedOwner = {
      id: 'u-owner2',
      username: 'elena',
      is_permanent_owner: true,
      dopes: 0,
      dopes_gifted_today: 0,
      dopes_gift_date: day1,
    };
    assert.equal(getRemainingDailyGiftQuota(promotedOwner, day1), Infinity);
    const ownerGift = validateAndApplyDopeGift({
      sender: promotedOwner,
      recipient: nextDayGift.nextRecipient,
      amount: 500,
      dateKey: day1,
    });
    assert.equal(ownerGift.ok, true);
    assert.equal(ownerGift.nextSender.dopes, 0);
    assert.equal(ownerGift.nextRecipient.dopes, 630);
  });
});
