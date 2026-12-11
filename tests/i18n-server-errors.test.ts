import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp } from './helpers.js';
import { ERRORS_EN, errorText } from '../server/i18n/errors-en.js';
import { PERMISSIONS } from '../server/core/permissions.js';
import { bad } from '../server/core/http.js';

/** Error answers are English for browser, API and legacy clients alike. */

let t: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  t = await startTestApp();
  await t.setup();
  t.app.router.get('/api/english-error-probe', 'public', () => { throw bad('Nicht angemeldet'); });
  t.app.router.get('/api/english-error-probe-unknown', 'public', () => { throw bad('Die Hausnummer der Firma fehlt'); });
});
afterAll(async () => {
  await t.close();
});

describe('error messages', () => {
  it('translates legacy source errors without requiring a language header', async () => {
    for (const headers of [{}, { 'x-pghl-lang': 'de' }]) {
      const r = await t.api.get('/api/english-error-probe', headers);
      expect(r.status).toBe(400);
      expect(r.data.error).toBe('Not signed in');
    }
  });
  it('keeps an uncatalogued German API error out of the response', async () => {
    for (const headers of [{}, { 'x-pghl-lang': 'de' }]) {
      const r = await t.api.get('/api/english-error-probe-unknown', headers);
      expect(r.status).toBe(400);
      expect(r.data.error).toBe('The request could not be completed. Please try again.');
    }
  });
  it('are English by default and for legacy German clients, field names included', async () => {
    const de = await t.api.get('/api/contacts/nope');
    expect(de.status).toBe(404);
    expect(de.data.error).toBe('Contact not found');
    const en = await t.api.get('/api/contacts/nope', { 'x-pghl-lang': 'en' });
    expect(en.data.error).toBe('Contact not found');
    const legacy = await t.api.get('/api/contacts/nope', { 'x-pghl-lang': 'de' });
    expect(legacy.data.error).toBe('Contact not found');
    const missing = await t.api.post('/api/tags', {}, { 'x-pghl-lang': 'en' });
    expect(missing.status).toBe(400);
    expect(missing.data.error).not.toMatch(/fehlt|[äöüß]/);
  });

  it('a request without sign-in gets “Not signed in” in English', async () => {
    const r = await fetch(t.base + '/api/me', { headers: { 'x-pghl': '1', 'x-pghl-lang': 'en' } });
    expect(r.status).toBe(401);
    expect((await r.json()).error).toBe('Not signed in');
  });

  it('translates exact texts, templates and field names, and never mixes the two languages', () => {
    expect(errorText('Betreff fehlt')).toBe('Subject is missing');
    expect(errorText('„Telefon“ muss eine Zahl sein')).toBe('“Phone” must be a number');
    expect(errorText('Nicht angemeldet')).toBe('Not signed in');
    expect(errorText('Zu viele Anfragen')).toBe('Too many requests');
    expect(errorText('Tage: 1 bis 90')).toBe('Days: 1 to 90');
    // Unknown German errors must not escape the English-only fork.
    expect(errorText('Die Hausnummer der Firma fehlt')).toBe('The request could not be completed. Please try again.');
    expect(errorText('Etwas völlig Unbekanntes')).toBe('The request could not be completed. Please try again.');
    expect(errorText('Connection reset by peer')).toBe('Connection reset by peer');
    // A very long German message is not matched against templates and also uses the English fallback.
    const long = `Kein Zugriff auf „${'a'.repeat(3000)}“`;
    expect(errorText(long)).toBe('The request could not be completed. Please try again.');
  });

  it('names every area of the access rights in English (a new area needs its line)', () => {
    const same = ['Dashboard', 'Opportunities', 'Social Planner'];
    for (const label of Object.values(PERMISSIONS)) {
      expect(Object.values(ERRORS_EN).includes(label) || same.includes(label), `${label}: add its English text to server/i18n/errors-en.ts`).toBe(true);
      expect(errorText(`Kein Zugriff auf „${label}“`), label).toMatch(/^No access to “.+”$/);
    }
    expect(errorText('Kein Zugriff auf „Aufgaben & Projekte“')).toBe('No access to “Tasks & projects”');
  });

  it('the catalogue keeps placeholders and has no long dashes', () => {
    for (const [de, en] of Object.entries(ERRORS_EN)) {
      expect(en.match(/\{v\d\}/g)?.sort(), de).toEqual(de.match(/\{v\d\}/g)?.sort());
      expect(en, de).not.toMatch(/—/);
    }
  });
});
