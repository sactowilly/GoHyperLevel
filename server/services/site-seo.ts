/**
 * SEO-Check and schema markup for site pages (pure, no imports from the app).
 *
 * - `checkSeo(html, ctx)` reads a rendered page the way a search engine gets it – title, meta description, headings, alt texts,
 *   links, amount of text, indexing, social preview – and returns findings with a fix hint and a score (0–100).
 * - `siteSeoIssues(pages)` adds what only shows across pages: duplicate titles and descriptions.
 * - `buildSchema(type, data, page)` turns a few form fields (and the page's FAQ blocks) into JSON-LD; `schemaScript` prints it
 *   safely for a `<script type="application/ld+json">` (no `</script>` break-out).
 */

export type SeoLevel = 'error' | 'warning' | 'info';
export interface SeoIssue {
  rule: string;
  level: SeoLevel;
  message: string;
  hint: string;
}
export interface SeoFacts {
  title: string;
  description: string;
  h1: number;
  words: number;
  images: number;
  images_without_alt: number;
  links_internal: number;
  links_external: number;
  noindex: boolean;
  og_image: boolean;
  schema: boolean;
}

const decode = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
const attr = (tag: string, name: string): string | undefined => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? decode(m[2] ?? m[3] ?? m[4] ?? '') : undefined;
};
const textOf = (html: string) =>
  decode(
    html
      .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();

/** The facts of one rendered page. `host` decides which links count as internal. */
export function seoFacts(html: string, host = ''): SeoFacts {
  const head = html.match(/<head\b[\s\S]*?<\/head>/i)?.[0] ?? '';
  const body = html.match(/<body\b[\s\S]*<\/body>/i)?.[0] ?? html;
  const title = textOf(head.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  const metaDesc = [...head.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]).find((t) => /name\s*=\s*["']?description/i.test(t));
  const robots = [...head.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]).find((t) => /name\s*=\s*["']?robots/i.test(t));
  const ogImage = /property\s*=\s*["']og:image["']/i.test(head);
  const imgs = [...body.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  let internal = 0;
  let external = 0;
  for (const m of body.matchAll(/<a\b[^>]*>/gi)) {
    const href = attr(m[0], 'href') ?? '';
    if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href)) continue;
    if (/^https?:\/\//i.test(href)) {
      try {
        if (host && new URL(href).hostname === host) internal++;
        else external++;
      } catch {
        external++;
      }
    } else internal++;
  }
  const words = textOf(body.replace(/<(header|footer|nav)\b[\s\S]*?<\/\1>/gi, ' ')).split(' ').filter((w) => /\p{L}/u.test(w)).length;
  return {
    title,
    description: metaDesc ? (attr(metaDesc, 'content') ?? '').trim() : '',
    h1: (body.match(/<h1\b/gi) ?? []).length,
    words,
    images: imgs.length,
    images_without_alt: imgs.filter((t) => attr(t, 'alt') === undefined || (attr(t, 'alt') === '' && !/role\s*=\s*["']presentation/i.test(t) && !/aria-hidden/i.test(t))).length,
    links_internal: internal,
    links_external: external,
    noindex: !!robots && /noindex/i.test(attr(robots, 'content') ?? ''),
    og_image: ogImage,
    schema: /application\/ld\+json/i.test(html),
  };
}

/** Findings for one page, most important first. */
export function checkSeo(html: string, o: { host?: string; slug?: string } = {}): { facts: SeoFacts; issues: SeoIssue[] } {
  const f = seoFacts(html, o.host);
  const out: SeoIssue[] = [];
  const add = (rule: string, level: SeoLevel, message: string, hint: string) => out.push({ rule, level, message, hint });
  if (f.noindex) add('noindex', 'warning', 'This page is set to “noindex.”', 'Search engines will not show it. If that is not intended, clear “Hide from search engines” in SEO settings.');
  if (!f.title) add('title_missing', 'error', 'Page title is missing.', 'Add a 30–60 character title in SEO settings that includes the main search term.');
  else if (f.title.length < 15) add('title_short', 'warning', `Page title is very short (${f.title.length} characters).`, 'A 30–60 character title describes the page better and is more likely to get clicks.');
  else if (f.title.length > 65) add('title_long', 'warning', `Page title is too long (${f.title.length} characters).`, 'Search engines may truncate it after about 60 characters; put the key information first.');
  if (!f.description) add('description_missing', 'error', 'Meta description is missing.', 'Add 1–2 sentences (50–160 characters) in SEO settings; they appear in search results.');
  else if (f.description.length < 50) add('description_short', 'warning', `Meta description is short (${f.description.length} characters).`, 'Use 50–160 characters to explain the value, offer, and next step.');
  else if (f.description.length > 165) add('description_long', 'info', `Meta description is long (${f.description.length} characters).`, 'Search engines may truncate it after about 160 characters.');
  if (f.h1 === 0) add('h1_missing', 'error', 'Main heading (H1) is missing.', 'Add one level-one heading that describes the page, for example in the hero block.');
  else if (f.h1 > 1) add('h1_many', 'warning', `${f.h1} main headings (H1).`, 'Use exactly one H1 per page; use H2 or H3 for other headings.');
  if (f.images_without_alt > 0) add('img_alt', 'warning', `${f.images_without_alt} of ${f.images} images have no alt text.`, 'Add a short, descriptive alt text in the image block. This helps image search and accessibility.');
  if (f.words < 120) add('thin', 'warning', `Very little text (${f.words} words).`, 'Pages with at least 300 words often rank better. Add services, questions, and answers.');
  else if (f.words < 300) add('thin', 'info', `Limited text (${f.words} words).`, 'More content (300+ words) can help with competitive search terms.');
  if (f.links_internal === 0) add('links_internal', 'info', 'No internal links.', 'Link to other pages on your site, such as services or contact, so search engines can find them.');
  if (!f.og_image) add('og_image', 'info', 'No social sharing image.', 'Set a preview image in SEO settings or add an image to the page.');
  if (!f.schema) add('schema', 'info', 'No structured data (Schema.org).', 'Choose a type under “Structured data,” such as Local Business or FAQ, to help search engines show rich results.');
  if (o.slug && (o.slug.length > 60 || /[^a-z0-9-]/.test(o.slug))) add('slug', 'info', 'The page path is long or contains special characters.', 'Use short paths with lowercase letters and hyphens (for example, /services).');
  const order: Record<SeoLevel, number> = { error: 0, warning: 1, info: 2 };
  out.sort((a, b) => order[a.level] - order[b.level]);
  return { facts: f, issues: out };
}

/** Extra findings for a page of any website (the SEO audit of external sites): transport, mobile viewport, language. */
export function externalSeoIssues(html: string, o: { url: string; status: number; ms: number; bytes: number }): SeoIssue[] {
  const out: SeoIssue[] = [];
  const add = (rule: string, level: SeoLevel, message: string, hint: string) => out.push({ rule, level, message, hint });
  if (o.status >= 400) add('status', 'error', `The page returned status ${o.status}.`, 'Search engines index reachable pages. Check the URL and server.');
  if (!o.url.startsWith('https://')) add('https', 'error', 'The page does not use HTTPS.', 'Set up an SSL certificate, usually available free from your host, to avoid browser security warnings.');
  if (!/<meta[^>]+name\s*=\s*["']?viewport/i.test(html)) add('viewport', 'error', 'Mobile viewport setting is missing.', 'Without `<meta name="viewport">`, the page may appear tiny on phones. Search engines index mobile pages first.');
  if (!/<html[^>]*\slang\s*=/i.test(html)) add('lang', 'info', 'The page language is not specified.', '`<html lang="en">` helps search engines and screen readers.');
  if (o.ms > 3000) add('slow', 'warning', `The page loads slowly (${(o.ms / 1000).toFixed(1)} s to respond).`, 'Check hosting, image sizes, and plugins. Under 1 second is good.');
  if (o.bytes > 1_500_000) add('heavy', 'warning', `The HTML is very large (${Math.round(o.bytes / 1024)} KB).`, 'Move embedded images and scripts into separate files.');
  return out;
}

/** 100 minus 15 per error, 6 per warning, 1 per hint – never below 0. */
export const seoScore = (issues: SeoIssue[]) => Math.max(0, 100 - issues.reduce((n, i) => n + (i.level === 'error' ? 15 : i.level === 'warning' ? 6 : 1), 0));

/** Findings across pages: the same title or description on several pages. */
export function siteSeoIssues(pages: { name: string; facts: SeoFacts }[]): SeoIssue[] {
  const out: SeoIssue[] = [];
  const dupes = (key: 'title' | 'description', label: string) => {
    const by = new Map<string, string[]>();
    for (const p of pages) {
      const v = p.facts[key].trim().toLowerCase();
      if (v) by.set(v, [...(by.get(v) ?? []), p.name]);
    }
    for (const [, names] of by) if (names.length > 1) out.push({ rule: `${key}_duplicate`, level: 'warning', message: `The same ${label} appears on ${names.length} pages: ${names.join(', ')}.`, hint: `Give each page a unique ${label} so the pages do not compete with each other.` });
  };
  dupes('title', "Page title");
  dupes('description', "Description");
  return out;
}

// --- schema markup ---------------------------------------------------------------------------------------------------------------

export const SCHEMA_TYPES: Record<string, { label: string; fields: { key: string; label: string; required?: boolean }[] }> = {
  LocalBusiness: {
    label: 'Local business',
    fields: [
      { key: 'name', label: 'Name', required: true },
      { key: 'telephone', label: "Phone" },
      { key: 'email', label: 'E-Mail' },
      { key: 'street', label: "Street" },
      { key: 'zip', label: "Postcode" },
      { key: 'city', label: 'City' },
      { key: 'country', label: 'Country (for example, US)' },
      { key: 'opening_hours', label: 'Opening hours (for example, Mon-Fri 09:00-18:00)' },
      { key: 'price_range', label: 'Price range (for example, $$)' },
      { key: 'image', label: "Image URL" },
    ],
  },
  Organization: {
    label: 'Organization',
    fields: [
      { key: 'name', label: 'Name', required: true },
      { key: 'logo', label: "Logo URL" },
      { key: 'telephone', label: "Phone" },
      { key: 'email', label: 'E-Mail' },
      { key: 'same_as', label: 'Profiles (comma-separated URLs)' },
    ],
  },
  FAQPage: { label: 'FAQ (from the page FAQ blocks)', fields: [] },
  Service: {
    label: 'Service',
    fields: [
      { key: 'name', label: "Service", required: true },
      { key: 'description', label: "Description" },
      { key: 'provider', label: "Provider" },
      { key: 'area_served', label: 'Service area' },
    ],
  },
  Product: {
    label: 'Product',
    fields: [
      { key: 'name', label: 'Product name', required: true },
      { key: 'description', label: "Description" },
      { key: 'image', label: "Image URL" },
      { key: 'brand', label: "Brand" },
      { key: 'price', label: 'Price (for example, 49.00)' },
      { key: 'currency', label: 'Currency (for example, USD)' },
    ],
  },
  Event: {
    label: 'Event',
    fields: [
      { key: 'name', label: "Title", required: true },
      { key: 'start', label: 'Start (YYYY-MM-DDTHH:MM)', required: true },
      { key: 'end', label: 'End (YYYY-MM-DDTHH:MM)' },
      { key: 'location', label: 'Location or “online”' },
      { key: 'description', label: "Description" },
    ],
  },
  Article: {
    label: 'Article',
    fields: [
      { key: 'headline', label: "Heading", required: true },
      { key: 'author', label: "Author" },
      { key: 'published', label: 'Published on (YYYY-MM-DD)' },
      { key: 'image', label: "Image URL" },
    ],
  },
};

const clean = (v: unknown, max = 300) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const isUrl = (v: string) => /^https:\/\/[^\s<>"]+$/i.test(v);
const strip = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim();

/** Question/answer pairs of the FAQ blocks of a page (also inside sections). */
export function faqOf(blocks: unknown): { q: string; a: string }[] {
  const out: { q: string; a: string }[] = [];
  const walk = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const b of list as any[]) {
      if (!b || typeof b !== 'object') continue;
      if (b.type === 'faq' && Array.isArray(b.items)) for (const it of b.items) if (it?.q && it?.a) out.push({ q: strip(clean(it.q, 300)), a: strip(clean(it.a, 2000)) });
      for (const k of ['blocks', 'children', 'columns', 'rows']) if (Array.isArray(b[k])) walk(b[k]);
    }
  };
  walk(blocks);
  return out.slice(0, 50);
}

/** JSON-LD for a type and its form fields; `url` is the page's address. Returns null when required fields are missing. */
export function buildSchema(type: string, data: Record<string, unknown>, page: { url: string; blocks?: unknown; title?: string; description?: string }): Record<string, unknown> | null {
  const spec = SCHEMA_TYPES[type];
  if (!spec) return null;
  const d: Record<string, string> = {};
  for (const f of spec.fields) d[f.key] = clean(data?.[f.key], f.key === 'description' ? 1000 : 300);
  if (!d.name && 'name' in d) d.name = clean(page.title);
  if (!d.headline && 'headline' in d) d.headline = clean(page.title);
  if (!d.description && 'description' in d) d.description = clean(page.description, 1000);
  if (spec.fields.some((f) => f.required && !d[f.key])) return null;
  const base: Record<string, unknown> = { '@context': 'https://schema.org', '@type': type, url: page.url };
  const img = (k: string) => (d[k] && isUrl(d[k]) ? d[k] : undefined);
  const put = (o: Record<string, unknown>) => Object.fromEntries(Object.entries({ ...base, ...o }).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
  switch (type) {
    case 'LocalBusiness':
      return put({
        name: d.name,
        telephone: d.telephone,
        email: d.email,
        image: img('image'),
        priceRange: d.price_range,
        openingHours: d.opening_hours ? d.opening_hours.split(/[;,]\s*/).filter(Boolean) : undefined,
        address: d.street || d.city ? { '@type': 'PostalAddress', streetAddress: d.street || undefined, postalCode: d.zip || undefined, addressLocality: d.city || undefined, addressCountry: d.country || 'DE' } : undefined,
      });
    case 'Organization':
      return put({ name: d.name, logo: img('logo'), telephone: d.telephone, email: d.email, sameAs: d.same_as ? d.same_as.split(/[,\s]+/).filter(isUrl) : undefined });
    case 'FAQPage': {
      const qa = faqOf(page.blocks);
      if (!qa.length) return null;
      return put({ mainEntity: qa.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })) });
    }
    case 'Service':
      return put({ name: d.name, description: d.description, serviceType: d.name, provider: d.provider ? { '@type': 'Organization', name: d.provider } : undefined, areaServed: d.area_served });
    case 'Product': {
      const price = d.price && /^\d+([.,]\d{1,2})?$/.test(d.price) ? d.price.replace(',', '.') : '';
      return put({
        name: d.name,
        description: d.description,
        image: img('image'),
        brand: d.brand ? { '@type': 'Brand', name: d.brand } : undefined,
        offers: price ? { '@type': 'Offer', price, priceCurrency: /^[A-Z]{3}$/.test(d.currency) ? d.currency : 'EUR', availability: 'https://schema.org/InStock', url: page.url } : undefined,
      });
    }
    case 'Event': {
      const when = (v: string) => (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/.test(v) ? v : undefined);
      if (!when(d.start)) return null;
      const online = /^online$/i.test(d.location);
      return put({
        name: d.name,
        startDate: when(d.start),
        endDate: when(d.end),
        description: d.description,
        eventAttendanceMode: online ? 'https://schema.org/OnlineEventAttendanceMode' : 'https://schema.org/OfflineEventAttendanceMode',
        location: online ? { '@type': 'VirtualLocation', url: page.url } : d.location ? { '@type': 'Place', name: d.location, address: d.location } : undefined,
      });
    }
    case 'Article':
      return put({ headline: d.headline.slice(0, 110), author: d.author ? { '@type': 'Person', name: d.author } : undefined, datePublished: /^\d{4}-\d{2}-\d{2}$/.test(d.published) ? d.published : undefined, image: img('image') });
  }
  return null;
}

/** A `<script type="application/ld+json">` that cannot end early: `<`, `>`, `&` and line separators are escaped. */
export const schemaScript = (json: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(json)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')}</script>`;
