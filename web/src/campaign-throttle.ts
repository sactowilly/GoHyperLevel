/** Helpers for the sending-speed box of campaigns (pure, tested without a browser). */

/** Speeds offered in the list (messages per hour); anything between 10 and 50 000 can be typed. */
export const SPEEDS = [50, 100, 250, 500, 1000, 2500, 5000];
export const MIN_SPEED = 10;
export const MAX_SPEED = 50_000;

// This text is English, so its numbers and dates must stay English even when
// the browser or stored user locale is German.
const ENGLISH_LOCALE = 'en-US';
const number = (n: number) => n.toLocaleString(ENGLISH_LOCALE);

/** A short English estimate of how long sending takes. */
export function durationText(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 1) return 'under 1 min';
  if (m < 60) return `${m} min`;
  if (m < 60 * 24) return m % 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${Math.floor(m / 60)} hr`;
  const days = Math.floor(m / 1440);
  const hours = Math.round((m % 1440) / 60);
  return hours ? `${days} ${days === 1 ? 'day' : 'days'} ${hours} hr` : `${days} ${days === 1 ? 'day' : 'days'}`;
}

/** Estimated completion time, including the date when it is not today. */
export function etaText(remaining: number, perHour: number, at: Date = new Date()): string {
  if (!(remaining > 0) || !(perHour > 0)) return '';
  const minutes = Math.ceil((remaining / perHour) * 60);
  const end = new Date(at.getTime() + minutes * 60_000);
  const sameDay = end.toDateString() === at.toDateString();
  const when = sameDay ? end.toLocaleTimeString(ENGLISH_LOCALE, { hour: '2-digit', minute: '2-digit' }) : end.toLocaleString(ENGLISH_LOCALE, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return sameDay
    ? `About ${durationText(minutes)} for ${number(remaining)} recipients — done around ${when}.`
    : `About ${durationText(minutes)} for ${number(remaining)} recipients — done on ${when}.`;
}

/** The value of the speed field as the server wants it: null for the standard, a whole number otherwise (NaN when invalid). */
export function speedValue(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= MIN_SPEED && n <= MAX_SPEED ? n : Number.NaN;
}
