import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { constraintError, str, ymdParam } from '../server/core/http.js';
import { noscriptNotice, publicPage } from '../server/core/page.js';
import { formatInTz } from '../server/core/time.js';
import { SYSTEM_MAILS } from '../server/modules/system-mails.js';
import { domainList } from '../server/services/login-policy.js';

const root = process.cwd();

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

  it('keeps uncatalogued public-route errors in English', () => {
    const cases = [
      ['server/modules/app-discovery.ts', 'Too many requests. Please wait a moment.', 'Zu viele Anfragen'],
      ['server/modules/buy-offers.ts', 'Too many attempts. Please try again shortly.', 'Zu viele Versuche'],
      ['server/modules/call-scorecards.ts', 'must be a number from 1 to 5', 'eine Zahl von 1 bis 5'],
      ['server/modules/meta-channels.ts', 'Message is required.', 'Nachricht fehlt'],
      ['server/modules/passkeys.ts', 'Too many attempts. Please try again shortly.', 'Zu viele Versuche'],
      ['server/modules/quotes.ts', 'Too many attempts. Please try again shortly.', 'Zu viele Versuche'],
      ['server/services/werkstatt/frame.ts', 'Too many concurrent calls.', 'Zu viele gleichzeitige Aufrufe'],
      ['server/services/community-client.ts', 'Starting upload…', 'Upload startet'],
      ['server/services/community-client.ts', 'Uploading…', 'Lädt hoch'],
      ['server/services/community-client.ts', 'is uploaded and will be published with the post.', 'ist hochgeladen und wird mit dem Beitrag veröffentlicht'],
      ['server/services/sequence-model.ts', 'Sending window: “from” must be before “to”.', 'Sendezeitraum:'],
      ['server/services/expr.ts', 'Syntax error', 'Syntaxfehler'],
      ['server/services/voice-ws.ts', 'Protocol error', 'Protokollfehler'],
      ['server/services/werkstatt/runner-source.ts', 'Script syntax error:', 'Syntaxfehler im Skript'],
    ] as const;
    for (const [file, english, german] of cases) {
      const source = readFileSync(join(root, file), 'utf8');
      expect(source, file).toContain(english);
      expect(source, file).not.toContain(german);
    }
  });
});
