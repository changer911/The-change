import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAudioProgress,
  computeElapsedSeconds,
  formatVoiceDuration,
  friendlyMicError,
  pickSupportedAudioMimeType,
} from './voiceUtils';

test('voiceUtils pure logic', async (t) => {
  await t.test('picks first supported MIME type and falls back to audio/webm', () => {
    const safari = pickSupportedAudioMimeType((m) => m === 'audio/mp4');
    assert.deepEqual(safari, { mimeType: 'audio/mp4', extension: 'm4a' });

    const chrome = pickSupportedAudioMimeType((m) => m.startsWith('audio/webm'));
    assert.deepEqual(chrome, { mimeType: 'audio/webm;codecs=opus', extension: 'webm' });

    const fallback = pickSupportedAudioMimeType(() => false);
    assert.deepEqual(fallback, { mimeType: 'audio/webm', extension: 'webm' });
  });

  await t.test('formats durations and handles invalid inputs safely', () => {
    assert.equal(formatVoiceDuration(0), '0:00');
    assert.equal(formatVoiceDuration(7), '0:07');
    assert.equal(formatVoiceDuration(65), '1:05');
    assert.equal(formatVoiceDuration(Infinity), '0:00');
    assert.equal(formatVoiceDuration(-5), '0:00');
  });

  await t.test('computes elapsed recording seconds with 1s minimum floor', () => {
    assert.equal(computeElapsedSeconds(1000, 1200), 1);
    assert.equal(computeElapsedSeconds(1000, 5600), 5);
    assert.equal(computeElapsedSeconds(5000, 4000), 1);
  });

  await t.test('computes progress even when WebM audio.duration is Infinity', () => {
    const webmLive = computeAudioProgress(2.5, Infinity, 5);
    assert.equal(webmLive.effectiveDuration, 5);
    assert.equal(webmLive.progressPct, 50);

    const standard = computeAudioProgress(3, 6, 5);
    assert.equal(standard.effectiveDuration, 6);
    assert.equal(standard.progressPct, 50);

    const clamped = computeAudioProgress(10, 5, 5);
    assert.equal(clamped.progressPct, 100);
  });

  await t.test('maps microphone errors to user-friendly messages', () => {
    assert.match(friendlyMicError({ name: 'NotAllowedError' }), /permission denied/i);
    assert.match(
      friendlyMicError({ name: 'NotAllowedError' }, { frameBlocked: true }),
      /preview frame/i,
    );
    assert.match(
      friendlyMicError({ name: 'NotAllowedError' }, { permissionState: 'granted' }),
      /allowed in browser settings/i,
    );
    assert.match(friendlyMicError({ name: 'NotFoundError' }), /No microphone/i);
    assert.match(friendlyMicError({ name: 'NotReadableError' }), /busy/i);
  });
});
