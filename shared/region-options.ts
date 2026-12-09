import { getCountries } from 'libphonenumber-js';
import { REGION_DATA } from './regions.js';

const regionData = new Map<string, (typeof REGION_DATA)[number]>(REGION_DATA.map((region) => [region.code, region]));
const regionCodes = new Set<string>([...regionData.keys(), ...getCountries(), 'AQ']);
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

/** ISO 3166-1 alpha-2 regions with phone metadata; XK is included because the phone metadata supports it. */
export const COUNTRY_REGION_OPTIONS: [string, string][] = [...regionCodes]
  .map((code) => [code, `${regionNames.of(code) || regionData.get(code)?.name || code} (${code})`] as [string, string])
  .sort((a, b) => a[1].localeCompare(b[1], 'en'));

export function isCountryRegion(code: unknown): code is string {
  return typeof code === 'string' && regionCodes.has(code);
}

/** The current primary currency for a country/region, when it has one. */
export function defaultCurrencyForRegion(code: string | undefined): string | undefined {
  return code ? regionData.get(code)?.currency : undefined;
}
