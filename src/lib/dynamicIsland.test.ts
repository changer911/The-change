import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INCOMING_MESSAGE_DISPLAY_MS,
  formatIslandTimer,
  getCalendarClockSummary,
  resolveDynamicIslandMode,
  shouldPlayIncomingSound,
  shouldShowIncomingIslandPreview,
} from './dynamicIsland.ts';

describe('Dynamic Island pure logic', () => {
  it('resolves priority modes accurately across call, voice, expanded, message, charging, dnd, and idle', () => {
    const base = {
      callState: 'idle' as const,
      hasCallInfo: false,
      voiceRecording: false,
      expanded: false,
      hasIncomingMessage: false,
      chargingNoticeActive: false,
      isDnd: false,
    };

    assert.equal(resolveDynamicIslandMode(base), 'idle');
    assert.equal(resolveDynamicIslandMode({ ...base, isDnd: true }), 'dnd');
    assert.equal(resolveDynamicIslandMode({ ...base, isDnd: true, chargingNoticeActive: true }), 'charging_notice');
    assert.equal(
      resolveDynamicIslandMode({ ...base, isDnd: true, chargingNoticeActive: true, hasIncomingMessage: true }),
      'incoming_message',
    );
    assert.equal(
      resolveDynamicIslandMode({ ...base, hasIncomingMessage: true, expanded: true }),
      'expanded',
    );
    assert.equal(
      resolveDynamicIslandMode({ ...base, expanded: true, voiceRecording: true }),
      'voice_recording',
    );
    assert.equal(
      resolveDynamicIslandMode({ ...base, voiceRecording: true, callState: 'connected', hasCallInfo: true }),
      'active_call',
    );
    assert.equal(
      resolveDynamicIslandMode({ ...base, expanded: true, callState: 'incoming', hasCallInfo: true }),
      'incoming_call',
    );
    assert.equal(
      resolveDynamicIslandMode({ ...base, adminAbusePhase: 'scheduled' }),
      'admin_abuse_scheduled',
    );
    assert.equal(
      resolveDynamicIslandMode({ ...base, isDnd: true, adminAbusePhase: 'scheduled' }),
      'dnd',
    );
    assert.equal(
      resolveDynamicIslandMode({ ...base, isDnd: true, adminAbusePhase: 'active' }),
      'admin_abuse_active',
    );
    assert.equal(
      resolveDynamicIslandMode({ ...base, chargingNoticeActive: true, adminAbusePhase: 'active' }),
      'charging_notice',
    );
    assert.equal(
      resolveDynamicIslandMode({ ...base, voiceChannelConnected: true, isDnd: true }),
      'voice_channel',
    );
    assert.equal(
      resolveDynamicIslandMode({ ...base, voiceChannelConnected: true, expanded: true }),
      'voice_channel',
    );
    assert.equal(
      resolveDynamicIslandMode({
        ...base,
        voiceChannelConnected: true,
        callState: 'connected',
        hasCallInfo: true,
      }),
      'active_call',
    );
  });

  it('formats mm:ss island timers cleanly with leading zeros', () => {
    assert.equal(formatIslandTimer(0), '00:00');
    assert.equal(formatIslandTimer(9), '00:09');
    assert.equal(formatIslandTimer(51), '00:51');
    assert.equal(formatIslandTimer(125), '02:05');
    assert.equal(formatIslandTimer(-3), '00:00');
  });

  it('computes Monday-first 7-day week strip and live 24h clock summary', () => {
    // 2026-04-23 is a Thursday
    const date = new Date(2026, 3, 23, 16, 34, 0);
    const summary = getCalendarClockSummary(date);

    assert.equal(summary.monthShort, 'Apr');
    assert.equal(summary.weekdayShort, 'THU');
    assert.equal(summary.dayOfMonth, 23);
    assert.equal(summary.time24, '16:34');
    assert.equal(summary.weekDays.length, 7);
    assert.deepEqual(
      summary.weekDays.map((d) => d.dayNumber),
      [20, 21, 22, 23, 24, 25, 26],
    );
    assert.equal(summary.weekDays[3].isToday, true);
    assert.equal(summary.weekDays[5].isWeekend, true);
    assert.equal(summary.weekDays[6].isWeekend, true);
  });

  it('suppresses notification sound and message preview during DND or self messages', () => {
    assert.equal(INCOMING_MESSAGE_DISPLAY_MS, 5000);

    assert.equal(shouldPlayIncomingSound({ isSelf: false, isDnd: false, soundEnabled: true }), true);
    assert.equal(shouldPlayIncomingSound({ isSelf: true, isDnd: false, soundEnabled: true }), false);
    assert.equal(shouldPlayIncomingSound({ isSelf: false, isDnd: true, soundEnabled: true }), false);
    assert.equal(shouldPlayIncomingSound({ isSelf: false, isDnd: false, soundEnabled: false }), false);

    assert.equal(shouldShowIncomingIslandPreview({ isSelf: false, isDnd: false }), true);
    assert.equal(shouldShowIncomingIslandPreview({ isSelf: true, isDnd: false }), false);
    assert.equal(shouldShowIncomingIslandPreview({ isSelf: false, isDnd: true }), false);
  });
});
