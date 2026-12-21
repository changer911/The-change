import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cryptoRandomCode,
  isSafeAudioUrl,
  isSafeHttpUrl,
  isSafeImageUrl,
  isValidBearerTokenFormat,
  isValidLoginIdFormat,
  isValidUsername,
  normalizeLoginId,
  sanitizeStorageFilename,
  validateImageUpload,
} from './security';

describe('security URL & upload validators', () => {
  it('accepts safe http/https URLs and blocks javascript/data/control-char URLs', () => {
    assert.equal(isSafeHttpUrl('https://example.com/meet/123'), true);
    assert.equal(isSafeHttpUrl('http://localhost:3000/room'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('JAVASCRIPT:alert(document.cookie)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeHttpUrl('vbscript:msgbox(1)'), false);
    assert.equal(isSafeHttpUrl('https://example.com\r\nInjected: bad'), false);
    assert.equal(isSafeHttpUrl('not-a-url'), false);
    assert.equal(isSafeHttpUrl(''), false);
  });

  it('allows safe raster image URLs and blocks SVG data URLs or script schemes', () => {
    assert.equal(isSafeImageUrl('https://cdn.example.com/avatar.png'), true);
    assert.equal(isSafeImageUrl('data:image/png;base64,iVBORw0KGgo='), true);
    assert.equal(isSafeImageUrl('data:image/jpeg;base64,/9j/4AAQ='), true);
    assert.equal(
      isSafeImageUrl('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+'),
      false,
    );
    assert.equal(isSafeImageUrl('data:text/html;base64,PHNjcmlwdD4='), false);
    assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  });

  it('validates audio URLs strictly', () => {
    assert.equal(isSafeAudioUrl('data:audio/webm;codecs=opus;base64,GkXfo59ChoEB'), true);
    assert.equal(isSafeAudioUrl('https://cdn.example.com/voice.ogg'), true);
    assert.equal(isSafeAudioUrl('blob:http://localhost:3000/abc-123'), true);
    assert.equal(isSafeAudioUrl('javascript:alert(1)'), false);
    assert.equal(isSafeAudioUrl('data:text/html,<script>alert(1)</script>'), false);
  });

  it('rejects SVG, oversized, empty, and non-image uploads', () => {
    assert.equal(
      validateImageUpload({ name: 'pic.png', type: 'image/png', size: 1024 }).ok,
      true,
    );
    assert.equal(
      validateImageUpload({ name: 'evil.svg', type: 'image/svg+xml', size: 256 }).ok,
      false,
    );
    assert.equal(
      validateImageUpload({ name: 'renamed.svg', type: '', size: 256 }).ok,
      false,
    );
    assert.equal(
      validateImageUpload({ name: 'huge.png', type: 'image/png', size: 9 * 1024 * 1024 }).ok,
      false,
    );
    assert.equal(
      validateImageUpload({ name: 'empty.png', type: 'image/png', size: 0 }).ok,
      false,
    );
    assert.equal(
      validateImageUpload({ name: 'script.html', type: 'text/html', size: 120 }).ok,
      false,
    );
  });

  it('sanitizes filenames against traversal and special characters', () => {
    assert.equal(sanitizeStorageFilename('../../etc/passwd'), 'passwd');
    assert.equal(sanitizeStorageFilename('my cool<img src=x>.png'), 'my_cool_img_src_x_.png');
    assert.equal(sanitizeStorageFilename('...hidden'), 'hidden');
  });

  it('validates login IDs, usernames, bearer tokens, and random codes', () => {
    assert.equal(normalizeLoginId('ab cd-1234\n'), 'ABCD1234');
    assert.equal(isValidLoginIdFormat('OWNER126'), true);
    assert.equal(isValidLoginIdFormat('ab cd-1234'), true);
    assert.equal(isValidLoginIdFormat('ab'), false);
    assert.equal(isValidLoginIdFormat('ABC$1234'), false);

    assert.equal(isValidUsername('alex_99'), true);
    assert.equal(isValidUsername('a'), false);
    assert.equal(isValidUsername('bad<script>'), false);

    assert.equal(isValidBearerTokenFormat('ya29.a0AfH6SMValidToken12345'), true);
    assert.equal(isValidBearerTokenFormat('ya29.bad\r\nX-Inject: 1'), false);
    assert.equal(isValidBearerTokenFormat('short'), false);

    const code = cryptoRandomCode(8);
    assert.equal(code.length, 8);
    assert.match(code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
  });
});
