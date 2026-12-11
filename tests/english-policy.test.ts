import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fmtMoney, getLocale, initialLocale, intlLocale, localeNames, setFormattingRegion, setLocale, tr } from '../web/src/i18n';

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  setFormattingRegion('DE');
});
afterEach(() => vi.unstubAllGlobals());

describe('the English UI policy', () => {
  it('starts in English before fetching the session', () => {
    vi.stubGlobal('navigator', { language: 'de-DE', languages: ['de-DE', 'de'] });
    setFormattingRegion('DE');
    expect(getLocale()).toBe('en');
    expect(initialLocale()).toBe('en');
    expect(intlLocale()).toBe('en-DE');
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

  it('uses the selected location region for formatting while keeping English UI text', () => {
    vi.stubGlobal('navigator', { language: 'de-DE', languages: ['de-DE', 'en-US'] });
    setFormattingRegion('US', 'USD');
    expect(getLocale()).toBe('en');
    expect(intlLocale()).toBe('en-US');
    expect(fmtMoney(123450)).toBe('$1,234.50');
    setFormattingRegion('GB', 'GBP');
    expect(intlLocale()).toBe('en-GB');
    expect(fmtMoney(123450)).toBe('£1,234.50');
    setFormattingRegion('DE', 'EUR');
    expect(intlLocale()).toBe('en-DE');
    expect(fmtMoney(123450)).toBe('€1,234.50');
  });

  it('falls back to the default region for an invalid formatting region', () => {
    setFormattingRegion('ZZ');
    expect(intlLocale()).toBe('en-DE');
    expect(fmtMoney(123450)).toBe('€1,234.50');
  });
});
