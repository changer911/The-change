import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AdminAbuseEvent } from './types';
import {
  formatAbuseCountdown,
  getAdminAbuseStatus,
  validateAdminAbuseSchedule,
} from './adminAbuse.ts';

const NOW = Date.parse('2026-12-17T18:00:00.000Z');

describe('Admin Abuse scheduling & live status helpers', () => {
  it('validates schedule inputs and rejects invalid durations or past end times', () => {
    const past = validateAdminAbuseSchedule({
      title: 'Late party',
      startsAtMs: NOW - 20 * 60_000,
      durationMinutes: 5,
      nowMs: NOW,
    });
    assert.equal(past.ok, false);

    const zeroDur = validateAdminAbuseSchedule({
      title: 'Zero',
      startsAtMs: NOW,
      durationMinutes: 0,
      nowMs: NOW,
    });
    assert.equal(zeroDur.ok, false);

    const valid = validateAdminAbuseSchedule({
      title: 'Disco Chaos',
      startsAtMs: NOW,
      durationMinutes: 15,
      nowMs: NOW,
    });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.title, 'Disco Chaos');
      assert.equal(Date.parse(valid.endsAtIso) - Date.parse(valid.startsAtIso), 15 * 60_000);
    }
  });

  it('resolves idle, scheduled, active, and cancelled Admin Abuse events accurately', () => {
    const events: AdminAbuseEvent[] = [
      {
        id: 'e-cancelled',
        title: 'Cancelled',
        starts_at: new Date(NOW - 60_000).toISOString(),
        ends_at: new Date(NOW + 10 * 60_000).toISOString(),
        created_by: 'owner-1',
        created_at: new Date(NOW - 120_000).toISOString(),
        cancelled_at: new Date(NOW - 10_000).toISOString(),
      },
      {
        id: 'e-upcoming',
        title: 'Later Wave',
        starts_at: new Date(NOW + 10 * 60_000).toISOString(),
        ends_at: new Date(NOW + 25 * 60_000).toISOString(),
        created_by: 'owner-1',
        created_at: new Date(NOW - 60_000).toISOString(),
        cancelled_at: null,
      },
    ];

    const scheduled = getAdminAbuseStatus(events, NOW);
    assert.equal(scheduled.phase, 'scheduled');
    assert.equal(scheduled.nextScheduledEvent?.id, 'e-upcoming');
    assert.equal(scheduled.startsInMs, 10 * 60_000);

    const activeRes = getAdminAbuseStatus(events, NOW + 12 * 60_000);
    assert.equal(activeRes.phase, 'active');
    assert.equal(activeRes.activeEvent?.id, 'e-upcoming');
    assert.equal(activeRes.remainingMs, 13 * 60_000);

    const endedRes = getAdminAbuseStatus(events, NOW + 30 * 60_000);
    assert.equal(endedRes.phase, 'idle');
  });

  it('formats countdown timers cleanly', () => {
    assert.equal(formatAbuseCountdown(65_000), '01:05');
    assert.equal(formatAbuseCountdown(3661_000), '1:01:01');
    assert.equal(formatAbuseCountdown(0), '00:00');
  });
});
