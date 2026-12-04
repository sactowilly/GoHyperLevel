import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLocale, initialLocale, intlLocale, localeNames, setLocale, tr } from '../web/src/i18n';

beforeEach(() => vi.stubGlobal('localStorage', { getItem: () => null }));
afterEach(() => vi.unstubAllGlobals());

describe('the English UI policy', () => {
  it('starts in English before fetching the session', () => {
    vi.stubGlobal('navigator', { language: 'de-DE', languages: ['de-DE', 'de'] });
    expect(getLocale()).toBe('en');
    expect(initialLocale()).toBe('en');
    expect(intlLocale()).toBe('en-GB');
  });

  it('loads the English sign-in text with a German device preference', async () => {
    const legacyPreferences = new Map([['pghl.lang', 'de']]);
    vi.stubGlobal('localStorage', { getItem: (key: string) => legacyPreferences.get(key) ?? null });
    const document = { documentElement: { lang: 'de' } };
    vi.stubGlobal('document', document);
    const { startSignedOut } = await import('../web/src/i18n/session');

    await startSignedOut(['login']);

    expect(document.documentElement.lang).toBe('en');
    expect(tr('login')('Anmelden')).toBe('Sign in');
  });

  it('loads English catalogs when the signed-in profile still has German saved', async () => {
    vi.stubGlobal('navigator', { language: 'de-DE', languages: ['de-DE'] });
    const { startSignedIn } = await import('../web/src/i18n/session');

    await startSignedIn({ lang: 'de' }, ['contacts']);

    expect(getLocale()).toBe('en');
    expect(tr('contacts')('Neuer Kontakt')).toBe('New contact');
  });

  it('offers only English and ignores attempted switches to German', async () => {
    await setLocale('en', { remember: false });
    await setLocale('de', { remember: false });

    expect(localeNames()).toEqual([{ id: 'en', name: 'English' }]);
    expect(getLocale()).toBe('en');
  });

  it('honors a browser’s English region for formatting', () => {
    vi.stubGlobal('navigator', { language: 'de-DE', languages: ['de-DE', 'en-US'] });
    expect(intlLocale()).toBe('en-US');
  });
});
