import { AsYouType, type CountryCode } from 'libphonenumber-js';
import { formatAddress } from 'localized-address-format';

export interface AddressFields {
  addressLines: string[];
  locality: string;
  administrativeArea: string;
  postalCode: string;
  sortingCode: string;
}

export function formatPhoneForRegion(value: string, region: string): string {
  if (!value.trim()) return '';
  try {
    return new AsYouType(region as CountryCode).input(value);
  } catch {
    return value;
  }
}

export function formatAddressForRegion(fields: AddressFields, region: string): string {
  if (!region || ![...fields.addressLines, fields.locality, fields.administrativeArea, fields.postalCode, fields.sortingCode].some((v) => v.trim())) return '';
  return formatAddress({
    postalCountry: region,
    addressLines: fields.addressLines.map((line) => line.trim()).filter(Boolean),
    locality: fields.locality.trim(),
    administrativeArea: fields.administrativeArea.trim(),
    postalCode: fields.postalCode.trim(),
    sortingCode: fields.sortingCode.trim(),
  }, 'latin').join('\n');
}
