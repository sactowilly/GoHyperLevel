import { describe, expect, it } from 'vitest';
import { constraintError, str, ymdParam } from '../server/core/http.js';
import { noscriptNotice, publicPage } from '../server/core/page.js';
import { formatInTz } from '../server/core/time.js';
import { SYSTEM_MAILS } from '../server/modules/system-mails.js';
import { domainList } from '../server/services/login-policy.js';

describe('English validation at the source', () => {
  it('translates legacy date field labels before filling an English validation frame', () => {
    expect(() => ymdParam('invalid', 'Bis')).toThrow('To: please enter as YYYY-MM-DD');
  });
  it('translates a legacy field label inside a missing-field error', () => {
    expect(() => str('', 'Betreff', { required: true })).toThrow('Subject is missing');
  });

  it('translates a legacy field label inside a length error', () => {
    expect(() => str('long', 'Betreff', { max: 2 })).toThrow('Subject is too long');
  });

  it('uses English for a missing linked record', () => {
    expect(constraintError({ code: 'ERR_SQLITE_ERROR', errcode: 787, message: 'FOREIGN KEY constraint failed' })?.message).toBe('The linked record no longer exists');
  });

  it('marks public pages as English and gives English JavaScript guidance', () => {
    expect(publicPage({ title: 'Booking', body: '<p>Welcome</p>' })).toContain('<html lang="en">');
    expect(noscriptNotice('book an appointment')).toContain('Please enable JavaScript to book an appointment.');
  });

  it('formats weekday names in English while preserving the requested time zone', () => {
    expect(formatInTz('2026-12-02T15:00:00Z', 'America/Los_Angeles')).toMatch(/^Wed.*07:00/);
  });

  it('offers English system email subjects and preserves their merge fields', () => {
    expect(Object.values(SYSTEM_MAILS).map(m => m.subject)).toEqual([
      'Invitation to {{brand.name}}',
      'Your sign-in link for {{brand.name}}',
      'Welcome to {{brand.name}} – set your password',
      'Your new account at {{brand.name}}',
    ]);
    for (const mail of Object.values(SYSTEM_MAILS)) expect(mail.body).toContain('{{link}}');
  });

  it('uses English for invalid sign-in policy domains', () => {
    expect(() => domainList('invalid domain')).toThrow('Invalid domain: invalid');
  });
});
