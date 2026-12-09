import { describe, expect, it } from 'vitest';
import { COUNTRY_REGION_OPTIONS, defaultCurrencyForRegion, isCountryRegion } from '../shared/region-options';
import { formatAddressForRegion, formatPhoneForRegion } from '../web/src/regional-format';
import { fmtMoney, intlLocale, setFormattingRegion } from '../web/src/i18n';

describe('country and region formats', () => {
  it('offers recognized country/region codes and their default currencies', () => {
    expect(COUNTRY_REGION_OPTIONS.length).toBeGreaterThan(240);
    for (const code of ['US', 'GB', 'CA', 'AU', 'DE', 'IN', 'JP']) expect(isCountryRegion(code)).toBe(true);
    expect(isCountryRegion('ZZ')).toBe(false);
    expect(defaultCurrencyForRegion('US')).toBe('USD');
    expect(defaultCurrencyForRegion('GB')).toBe('GBP');
    expect(defaultCurrencyForRegion('DE')).toBe('EUR');
  });

  it('formats national phone numbers using the selected country/region', () => {
    expect(formatPhoneForRegion('4155552671', 'US')).toBe('(415) 555-2671');
    expect(formatPhoneForRegion('02079460018', 'GB')).toBe('020 7946 0018');
    expect(formatPhoneForRegion('0301234567', 'DE')).toBe('030 1234567');
    expect(formatPhoneForRegion('+1 415 555 2671', 'GB')).toBe('+1 415 555 2671');
  });

  it('orders address fields by the selected country/region', () => {
    const fields = { addressLines: ['123 Main St'], locality: 'Springfield', administrativeArea: 'CA', postalCode: '94105', sortingCode: '' };
    expect(formatAddressForRegion(fields, 'US')).toBe('123 Main St\nSpringfield, CA 94105');
    expect(formatAddressForRegion(fields, 'DE')).toBe('123 Main St\n94105 Springfield');
    expect(formatAddressForRegion(fields, 'GB')).toBe('123 Main St\nSpringfield\n94105');
  });

  it('uses the selected region for English date and default-currency conventions', () => {
    setFormattingRegion(undefined);
    expect(intlLocale()).toBe('en-DE');
    expect(fmtMoney(12345)).toContain('€');
    setFormattingRegion('GB', 'GBP');
    expect(intlLocale()).toBe('en-GB');
    expect(fmtMoney(12345)).toContain('£');
    setFormattingRegion('US', 'USD');
    expect(intlLocale()).toBe('en-US');
    expect(fmtMoney(12345)).toContain('$');
  });
});
