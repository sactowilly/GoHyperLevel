/**
 * A translator for texts the server builds in German, with values inside. Keys are the German texts; `{v0}`,
 * `{v1}` … stand for the values of a template literal (in order). A text matches a key exactly, or a key's fixed parts
 * with anything in the gaps (known values are translated recursively; an unknown German value uses the generic error).
 * Lines joined
 * with " · " are translated part by part. Unknown English texts pass through; unknown German text uses a generic English error.
 */
export type Translator = (de: string) => string;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Longer texts are not matched against the patterns (exact keys still are). */
const MAX_LENGTH = 2000;
/** A value left in German prose: filling it into an English frame would give a half-German sentence. */
const GERMAN = /[äöüÄÖÜß]|\b(der|die|das|des|dem|den|ein|eine|einen|einer|eines|und|oder|nicht|ist|sind|für|von|vom|mit|im|zum|zur|bei|kein|keine|fehlt|ungültig)\b/i;
const UNKNOWN_GERMAN_ERROR = 'The request could not be completed. Please try again.';
const fallback = (s: string) => (GERMAN.test(s) ? UNKNOWN_GERMAN_ERROR : s);

export function makeTranslator(map: Record<string, string>): Translator {
  let patterns: { re: RegExp; en: string; frame: number }[] | undefined;
  const compiled = () =>
    (patterns ??= Object.entries(map)
      .filter(([de]) => /\{v\d\}/.test(de))
      // a frame like "{v0} über {v1}" would match whole sentences, so open-ended patterns need enough fixed text
      .filter(([de]) => !(/^\{v\d\}/.test(de) && /\{v\d\}$/.test(de) && de.replace(/\{v\d\}/g, '').length < 12))
      .map(([de, en]) => ({
        re: new RegExp(`^${de.split(/(\{v\d\})/).map((p) => (/^\{v\d\}$/.test(p) ? '([\\s\\S]*?)' : escape(p))).join('')}$`),
        en,
        frame: de.replace(/\{v\d\}/g, '').length,
      }))
      // more fixed text first, so the most specific pattern wins
      .sort((x, y) => y.frame - x.frame));
  const t = (de: string, depth: number): string => {
    if (!de) return de;
    const exact = map[de];
    if (exact !== undefined) return exact;
    // Long messages skip pattern matching; German-looking ones use the generic English error.
    if (depth > 3 || de.length > MAX_LENGTH) return fallback(de);
    for (const p of compiled()) {
      const m = p.re.exec(de);
      if (!m) continue;
      const vals = m.slice(1).map((v) => {
        const en = t(v ?? '', depth + 1);
        return { en, german: en === UNKNOWN_GERMAN_ERROR && GERMAN.test(v) };
      });
      // An unknown German value replaces the whole error instead of mixing languages.
      if (vals.some((v) => v.german)) continue;
      return p.en.replace(/\{v(\d)\}/g, (_, i: string) => vals[Number(i)]?.en ?? '');
    }
    if (de.includes(' · ')) {
      const parts = de.split(' · ').map((x) => t(x, depth + 1));
      return parts.includes(UNKNOWN_GERMAN_ERROR) ? UNKNOWN_GERMAN_ERROR : parts.join(' · ');
    }
    return fallback(de);
  };
  return (de: string) => t(de, 0);
}
