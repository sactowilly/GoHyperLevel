import { JOURNEY, MODULE_TOURS, GROUPS } from './catalog';
import { HANDBOOK_EN } from './handbook.en';
import { slug } from './slug';
import type { Tour } from './types';

/**
 * The printable handbook: the whole journey „Firma übernehmen“ as Markdown, generated from the same
 * data as the tours – in German (the tours' own language) and in English (texts from handbook.en.ts).
 * The academy renders it (print → PDF); docs/handbook.de.md and docs/handbook.md are copies of it,
 * written by `npm run docs:gen` – tests/academy.test.ts makes sure the copies stay up to date.
 */

export type HandbookLang = 'de' | 'en';





/** The English names of the areas and tabs, as the English app shows them. */
const SECTIONS_EN: Record<string, string> = {
  agency: 'Agency',
  dashboard: 'Dashboard',
  boards: 'Boards',
  reports: 'Reports',
  project: 'Project',
  conversations: 'Conversations',
  calls: 'Calls',
  calendars: 'Calendar',
  contacts: 'Contacts',
  companies: 'Companies',
  objects: 'Objects',
  properties: 'Properties',
  opportunities: 'Opportunities',
  tasks: 'Tasks',
  campaigns: 'Campaigns',
  workflows: 'Automations',
  social: 'Social Planner',
  attribution: 'Attribution',
  'lead-scoring': 'Lead scoring',
  webinars: 'Webinars',
  funnels: 'Funnels & websites',
  forms: 'Forms & surveys',
  courses: 'Courses',
  community: 'Community',
  invoices: 'Invoices & quotes',
  contracts: 'Contracts',
  products: 'Products',
  affiliates: 'Affiliates',
  calc: 'Profit calculator',
  reviews: 'Reviews',
  accounting: 'Accounting',
  inventory: 'Inventory & purchasing',
  personal: 'People',
  tickets: 'Tickets',
  'help-center': 'Knowledge base',
  surveys: 'Surveys',
  apps: 'Apps',
  settings: 'Settings',
  academy: 'Academy',
};

const TABS_EN: Record<string, string> = {
  'agency/projects': 'Projects',
  'agency/contacts': 'Contacts',
  'agency/deals': 'Deals',
  'agency/tasks': 'Tasks',
  'agency/docs': 'Documents',
  'agency/clients': 'Clients',
  'agency/saas': 'SaaS',
  'agency/snapshots': 'Snapshots',
  'agency/domains': 'Domains',
  'agency/branding': 'White label',
  'agency/integrations': 'Integrations',
  'agency/api': 'API & MCP',
  'agency/audit': 'Log',
  'settings/company': 'Company',
  'settings/messaging': 'Email & SMS',
  'settings/channels': 'Channels',
  'settings/telephony': 'Telephony',
  'settings/billing': 'Invoices',
  'settings/stripe': 'Stripe',
  'settings/reviews': 'Reviews',
  'settings/chat': 'Live chat',
  'settings/ai': 'AI assistant',
  'settings/helpdesk': 'Service',
  'settings/fields': 'Fields & tags',
  'settings/consent': 'Consent & legal',
  'settings/api': 'API & webhooks',
  'settings/import': 'Import',
  'settings/team': 'Team',
  'settings/locations': 'Sub-accounts',
  'settings/account': 'My account',
  'social/calendar': 'Calendar',
  'social/stats': 'Statistics',
  'attribution/report': 'Report',
  'reports/templates': 'Templates',
  'reports/schedules': 'Schedules',
  'reports/new': 'Create report',
  'tickets/uebersicht': 'Overview',
  'tickets/auslastung': 'Workload',
  'surveys/csat': 'Satisfaction (CSAT)',
  'surveys/nps': 'Recommendation (NPS)',
  'properties/company': 'Companies',
  'affiliates/programs': 'Programmes',
  'community/settings': 'Settings',
  'accounting/receipts': 'Receipts',
  'accounting/entries': 'Entries',
  'accounting/bank': 'Bank',
  'accounting/reports': 'Reports',
  'accounting/export': 'Export & finalising',
  'accounting/settings': 'Settings',
  'inventory/movements': 'Movements',
  'inventory/orders': 'Orders',
  'inventory/counts': 'Stocktaking',
  'inventory/valuation': 'Valuation',
  'inventory/places': 'Locations',
  'inventory/settings': 'Settings',
  'personal/overview': 'Overview',
  'personal/employees': 'Staff',
  'personal/absences': 'Absences',
  'personal/time': 'Working time',
  'personal/checklists': 'Checklists',
  'personal/settings': 'Settings',
  'personal/me': 'My area',
  'academy/handbuch': 'Handbook',
  'apps/composio': 'Composio apps',
  'apps/events': 'App events',
  'apps/ai': 'AI & MCP',
  'apps/direct': 'Direct connections',
};

/** „Einstellungen → Telefonie“ (or „Settings → Telephony“) for `settings/telephony`. */
export function placeLabel(route: string, _lang: HandbookLang = 'en'): string {
  const [sections, tabs] = [SECTIONS_EN, TABS_EN];
  const [a, b] = route.split('/');
  const first = sections[a] ?? a;
  const tab = b ? (tabs[`${a}/${b}`] ?? null) : null;
  return tab ? `${first} → ${tab}` : first;
}

/** The fixed wording around the tour texts. */
const WORDS = {
  de: {
    chapter: (n: number, title: string) => `Kapitel ${n}: ${title}`,
    minutes: (m: number, admin?: boolean) => `ca. ${m} Minuten${admin ? ', nur für die Agentur' : ''}`,
    howTo: "*So geht's:*",
    learned: '**Das hast du gelernt:**',
    more: 'Mehr dazu:',
    title: (brand: string) => `Handbuch: Die Firma mit ${brand} übernehmen`,
    intro: (brand: string, chapters: number, hours: number) =>
      `Dieses Handbuch ist die gedruckte Fassung des Gesamt-Guides **„Firma übernehmen“** aus der **Akademie** (Menüpunkt *Akademie* in ${brand}). Es führt eine Nachfolgerin oder einen Nachfolger in ${chapters} Kapiteln durch alles, was man braucht, um die Firma zu führen – vom sicheren Zugang über die Tagesroutine bis zum Betrieb des Servers. Zusammen dauert das etwa ${hours} Stunden; jedes Kapitel lässt sich einzeln machen und später fortsetzen.`,
    tip: '> Am besten machst du die Kapitel direkt in der App: Die Tour markiert dort jedes Feld und jeden Knopf, erklärt ihn und wartet, bis du ihn ausprobiert hast. Zum Üben legt die Akademie auf Wunsch eine **Übungs-Firma** mit erfundenen Kunden an – dort kann nichts kaputtgehen und nichts wird verschickt.',
    contents: '**Inhalt**',
    appendix: '## Anhang: Alle Modul-Touren',
    appendixIntro: 'Neben dem Gesamt-Guide gibt es für jeden Bereich eine kurze Tour (5–15 Schritte). Du findest sie in der Akademie oder über das **?** oben rechts auf jeder Seite.',
    tour: (steps: number, m: number, admin?: boolean) => `${steps} Schritte, ca. ${m} Min.${admin ? ', Agentur' : ''}`,
  },
  en: {
    chapter: (n: number, title: string) => `Chapter ${n}: ${title}`,
    minutes: (m: number, admin?: boolean) => `about ${m} minutes${admin ? ', agency only' : ''}`,
    howTo: '*How to:*',
    learned: '**What you have learnt:**',
    more: 'More:',
    title: (brand: string) => `Handbook: Taking over the company with ${brand}`,
    intro: (brand: string, chapters: number, hours: number) =>
      `This handbook is the printed version of the complete guide **“Taking over the company”** from the **Academy** (the *Academy* menu item in ${brand}). In ${chapters} chapters it takes a successor through everything needed to run the company – from secure access and the daily routine to running the server. Altogether it takes about ${hours} hours; each chapter can be done on its own and resumed later.`,
    tip: '> The best way is to do the chapters directly in the app: there the tour highlights every field and button, explains it and waits until you have tried it. For practice, the Academy can create a **practice company** with made-up customers – nothing can break there and nothing is sent.',
    contents: '**Contents**',
    appendix: '## Appendix: All module tours',
    appendixIntro: 'Besides the complete guide, every area has a short tour (5–15 steps). You will find them in the Academy or via the **?** at the top right of every page.',
    tour: (steps: number, m: number, admin?: boolean) => `${steps} steps, about ${m} min.${admin ? ', agency' : ''}`,
  },
} satisfies Record<HandbookLang, unknown>;

/** Where a chapter's „Mehr dazu“ link points in the English handbook when the English page has other headings. */
const DOCS_EN: Record<string, string> = {
  'README#funktionen': '../README.md#features',
  'README#als-agentur': '../README.md#features',
  'README#blog--kurse': 'courses.md',
  'README#community': 'community.md',
  'README#backup': 'backups.md',
  'self-hosting.de#google-bewertungen': 'self-hosting.md#google-reviews',
  'bug-reports.de#fehler-melden': 'bug-reports.md#reporting-a-bug',
};

export function docTarget(docs: NonNullable<Tour['docs']>, lang: HandbookLang): string {
  const anchor = docs.anchor ? `#${docs.anchor}` : '';
  const mapped = DOCS_EN[`${docs.file}${anchor}`];
  if (mapped) return mapped;
  const legacyChapter = docs.file === 'handbook.de' && /^kapitel-(\d+)-/.exec(docs.anchor ?? '');
  if (legacyChapter) {
    const number = Number(legacyChapter[1]);
    const tour = JOURNEY.find((item) => item.chapter === number);
    if (tour) return `handbook.md#${slug(WORDS.en.chapter(number, tourText(tour.title, 'en')))}`;
  }
  // Legacy tour definitions often name a German README anchor. Keep those links useful in
  // this English-only build by taking readers to the English feature index instead.
  if (docs.file === 'README') return '../README.md#features';
  // German pages (`growth.de`) have their English twin next to them (`growth.md`).
  const file = `${docs.file.replace(/\.de$/, '')}.md`;
  // A German fragment may have a different slug after translation; avoid emitting a dead link.
  return `${file}${docs.file.endsWith('.de') ? '' : anchor}`;
}

/** The German texts the handbook prints – what handbook.en.ts has to translate. */
export function handbookTexts(): string[] {
  const texts = new Set<string>();
  // The same translation map renders both the printed handbook and live guided tours.
  // Include every tour field that can reach a user, not only handbook chapter titles.
  for (const t of [...JOURNEY, ...MODULE_TOURS]) {
    for (const s of [t.title, t.summary, ...t.steps.flatMap((st) => [st.title, st.text, st.do ?? '', st.missing ?? '']), ...t.learned, t.docs?.label ?? '']) if (s) texts.add(s);
  }
  for (const g of GROUPS) {
    const list = MODULE_TOURS.filter((t) => t.group === g.id);
    if (!list.length) continue;
    texts.add(g.label);
    for (const t of list) texts.add(t.title).add(t.summary);
  }
  return [...texts];
}

const looksGerman = (text: string) => /[äöüß]/i.test(text) || /\b(der|die|das|ein|eine|einer|einem|einen|und|oder|nicht|noch|mit|für|aus|auf|bei|im|zum|zur|von|nach|über|keine|keinen|keinem|hier|wird|werden|kann|können|klicke|klicken|wähle|öffne|deine|deiner|deinem|deinen|dein|du|euch|steht|hast|haben|wurde|sind|ist|was|wenn|dann|diese|dieser|dieses|dem|den|des|alle|mehr|schon|damit|dazu|durch|einmal|direkt|sofort|bitte|jeder|jede|jedes|jeden|wer|wie|welche|welcher|welches)\b/i.test(text);

/** German tour or handbook texts without an English line – they would be rendered in German. */
export const missingTranslations = () => {
  const english = new Set(Object.values(HANDBOOK_EN));
  return handbookTexts().filter((s) => looksGerman(s) && !Object.prototype.hasOwnProperty.call(HANDBOOK_EN, s) && !english.has(s));
};
/** Lines of handbook.en.ts whose German text is no longer used by a tour or handbook. */
export const unusedTranslations = () => {
  const used = new Set(handbookTexts());
  return Object.keys(HANDBOOK_EN).filter((k) => !used.has(k) && !used.has(HANDBOOK_EN[k]));
};

function chapter(t: Tour, brand: string, lang: HandbookLang): string {
  const w = WORDS[lang];
  const tr = translator(lang);
  const plain = (s: string) => tr(s).replace(/\{brand\}/g, brand).replace(/\s+/g, ' ').trim();
  const out: string[] = [];
  out.push(`## ${w.chapter(t.chapter!, tr(t.title))}`, '', `${plain(t.summary)} *(${w.minutes(t.minutes, t.admin)})*`, '');
  let place = '';
  t.steps.forEach((s, i) => {
    const here = s.route ? placeLabel(s.route, lang) : '';
    const where = here && here !== place ? ` *(${here})*` : '';
    if (here) place = here;
    const extra = s.do ? ` – ${w.howTo} ${plain(s.do)}` : '';
    out.push(`${i + 1}. **${plain(s.title)}**${where} – ${plain(s.text)}${extra}`);
  });
  out.push('', w.learned, '');
  for (const l of t.learned) out.push(`- ${plain(l)}`);
  if (t.docs) out.push('', `${w.more} [${tr(t.docs.label)}](${docTarget(t.docs, lang)})`);
  out.push('');
  return out.join('\n');
}

/** German stays as written; English comes from handbook.en.ts (a text without a line falls back to German). */
const translator = (_lang: HandbookLang) => (s: string) => HANDBOOK_EN[s] ?? s;

/** A tour text (title, summary, group, chapter step) in the UI language – what the handbook translates; the rest stays German. */
export const tourText = (s: string, lang: HandbookLang): string => translator(lang)(s);

export function handbookMarkdown(brand = 'HyperLevel', lang: HandbookLang = 'en'): string {
  // Keep legacy call signatures and document paths while always publishing the English guide.
  lang = 'en';
  const w = WORDS[lang];
  const tr = translator(lang);
  const plain = (s: string) => tr(s).replace(/\{brand\}/g, brand).replace(/\s+/g, ' ').trim();
  const minutes = JOURNEY.reduce((s, t) => s + t.minutes, 0);
  const out: string[] = [
    `# ${w.title(brand)}`,
    '',
    w.intro(brand, JOURNEY.length, Math.round(minutes / 60)),
    '',
    w.tip,
    '',
    w.contents,
    '',
    ...JOURNEY.map((t) => `${t.chapter}. [${tr(t.title)}](#${slug(w.chapter(t.chapter!, tr(t.title)))}) – ${plain(t.summary)}`),
    '',
    '---',
    '',
  ];
  for (const t of JOURNEY) out.push(chapter(t, brand, lang), '---', '');
  out.push(w.appendix, '', w.appendixIntro, '');
  for (const g of GROUPS) {
    const list = MODULE_TOURS.filter((t) => t.group === g.id);
    if (!list.length) continue;
    out.push(`### ${tr(g.label)}`, '');
    for (const t of list) out.push(`- **${plain(t.title)}** (${w.tour(t.steps.length, t.minutes, t.admin)}) – ${plain(t.summary)}`);
    out.push('');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** The handbook's files in docs/, written by `npm run docs:gen`. */
export const HANDBOOK_FILES: Record<HandbookLang, string> = { en: 'docs/handbook.md', de: 'docs/handbook.de.md' };

/** A file in docs/: the handbook with the language switcher on top (docs/self-hosting.md does the same by hand). */
export function handbookDoc(_lang: HandbookLang, brand = 'HyperLevel'): string {
  return handbookMarkdown(brand, 'en');
}
