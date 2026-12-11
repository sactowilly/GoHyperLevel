import { describe, expect, it } from 'vitest';
import { knownError, metaErrorText } from '../server/services/meta.js';
import { tgErrorText } from '../server/services/telegram.js';

describe('English connector errors', () => {
  it('maps common Meta delivery failures to English', () => {
    expect(knownError(131047)).toBe('Outside the 24-hour window. Send a template message instead.');
    expect(knownError(131026)).toBe('Message could not be delivered. Is the number registered with WhatsApp?');
    expect(metaErrorText(400, { code: 200, error_user_msg: 'German upstream text' })).toBe('Missing permission in Meta (code 200).');
  });

  it('keeps unknown Meta and Telegram errors English while preserving their numeric codes', () => {
    expect(metaErrorText(502, { code: 999, message: 'German upstream text' })).toBe('Meta error (HTTP 502, code 999).');
    expect(tgErrorText(500, 'German upstream text')).toBe('Telegram error 500.');
    expect(tgErrorText(429, 'Too Many Requests', 7)).toBe('Too many messages. Telegram asks you to pause for 7 seconds.');
  });
});
