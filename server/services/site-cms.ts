import { bad } from '../core/http.js';
import { fold } from './site-search.js';
import type { Block } from './site-blocks.js';
import { newSection } from './site-layout.js';

/**
 * Site builder: CMS collections (pure). A collection is a list of records with fields you define (team members, projects, products,
 * testimonials …). Each record gets its own page `/<collection>/<slug>` built from the collection's detail template – a list of
 * blocks whose texts may contain `{{field}}` placeholders – and the collection can be shown anywhere as a list ("collection" block)
 * with filters, sorting and paging.
 */

export const FIELD_TYPES = ['text', 'longtext', 'number', 'image', 'url', 'email', 'phone', 'date', 'bool', 'select', 'tags', 'product', 'rating'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
export const FIELD_LABEL: Record<FieldType, string> = {
  text: "Text (one line)",
  longtext: "Long text (Markdown)",
  number: "Number",
  image: "Image",
  url: 'Link',
  email: 'E-Mail',
  phone: "Phone",
  date: "Date",
  bool: "Yes/No",
  select: 'choice',
  tags: "Tags",
  product: "Product (buy button)",
  rating: "Rating (1–5 stars)",
};

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  filterable?: boolean;
}
export interface CollectionSettings {
  title_field: string;
  image_field: string;
  text_field: string;
  /** shown under the title on cards */
  meta_fields: string[];
  per_page: number;
  sort_field: string;
  sort_dir: 'asc' | 'desc';
  layout: 'grid' | 'list';
  columns: number;
  /** true: records have their own pages; false: only the list */
  detail_pages: boolean;
  /** true: the list is available at /<collection> */
  list_page: boolean;
  intro: string;
  indexable: boolean;
  seo_title: string;
  seo_description: string;
  button_text: string;
}

const KEY = /^[a-z][a-z0-9_]{0,29}$/;
export const RESERVED_KEYS = ['id', 'slug', 'status', 'url', 'collection', 'site', 'created_at', 'updated_at'];
export const MAX_FIELDS = 30;

const str = (v: unknown, max: number) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);

export function cleanFields(input: unknown): Field[] {
  if (!Array.isArray(input)) throw bad("Fields are missing");
  const seen = new Set<string>();
  const out: Field[] = [];
  for (const f of input.slice(0, MAX_FIELDS)) {
    const key = str(f?.key, 30).toLowerCase();
    if (!KEY.test(key) || RESERVED_KEYS.includes(key)) throw bad(`Field key “${key || '…'}”: lower-case letters, digits and _, starting with a letter (not ${RESERVED_KEYS.slice(0, 4).join(', ')} …)`);
    if (seen.has(key)) throw bad(`Field “${key}” appears twice`);
    seen.add(key);
    const type = (FIELD_TYPES as readonly string[]).includes(f?.type) ? (f.type as FieldType) : 'text';
    const field: Field = { key, label: str(f?.label, 60) || key, type };
    if (f?.required) field.required = true;
    if (type === 'select') {
      field.options = [...new Set((Array.isArray(f?.options) ? f.options : String(f?.options ?? '').split('\n')).map((o: unknown) => str(o, 60)).filter(Boolean))].slice(0, 40) as string[];
      if (!field.options.length) throw bad(`Field “${field.label}” (choice) needs at least one option`);
    }
    if (f?.filterable && ['select', 'tags', 'bool', 'text'].includes(type)) field.filterable = true;
    out.push(field);
  }
  if (!out.length) throw bad("At least one field");
  return out;
}

export function cleanSettings(input: any, fields: Field[], cur?: Partial<CollectionSettings>): CollectionSettings {
  const i = { ...(cur ?? {}), ...(input && typeof input === 'object' ? input : {}) };
  const keys = new Set(fields.map((f) => f.key));
  const pick = (v: unknown, types: FieldType[], d: string) => (typeof v === 'string' && keys.has(v) && types.includes(fields.find((f) => f.key === v)!.type) ? v : d);
  const firstOf = (types: FieldType[]) => fields.find((f) => types.includes(f.type))?.key ?? '';
  const sort = typeof i.sort_field === 'string' && (i.sort_field === 'position' || i.sort_field === 'published_at' || keys.has(i.sort_field)) ? i.sort_field : 'position';
  return {
    title_field: pick(i.title_field, ['text'], firstOf(['text'])),
    image_field: pick(i.image_field, ['image'], firstOf(['image'])),
    text_field: pick(i.text_field, ['text', 'longtext'], fields.find((f) => f.type === 'longtext')?.key ?? ''),
    meta_fields: (Array.isArray(i.meta_fields) ? i.meta_fields : []).filter((k: unknown) => typeof k === 'string' && keys.has(k)).slice(0, 3),
    per_page: Math.min(48, Math.max(3, Math.round(Number(i.per_page) || 12))),
    sort_field: sort,
    sort_dir: i.sort_dir === 'desc' ? 'desc' : 'asc',
    layout: i.layout === 'list' ? 'list' : 'grid',
    columns: Math.min(4, Math.max(1, Math.round(Number(i.columns) || 3))),
    detail_pages: i.detail_pages !== false,
    list_page: i.list_page !== false,
    intro: str(i.intro, 1000),
    indexable: i.indexable !== false,
    seo_title: str(i.seo_title, 200),
    seo_description: str(i.seo_description, 400),
    button_text: str(i.button_text, 40) || "Learn more",
  };
}

// --- values ---------------------------------------------------------------------------------------------------------

const URLISH = /^(https?:\/\/[^\s"'<>]+|\/[^\s"'<>]*)$/i;
const MAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

/** One value of a record, checked and shaped by its field type. `products` tells whether a product id exists in this sub-account. */
export function cleanValue(f: Field, raw: unknown, products?: (id: string) => boolean): unknown {
  const empty = raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && !raw.length);
  if (empty) {
    if (f.required && f.type !== 'bool') throw bad(`Please fill in “${f.label}”`);
    return f.type === 'bool' ? false : f.type === 'tags' ? [] : f.type === 'number' || f.type === 'rating' ? null : '';
  }
  switch (f.type) {
    case 'text':
      return str(raw, 500).replace(/\n/g, ' ');
    case 'longtext':
      return String(raw).replace(/\r/g, '').slice(0, 20_000);
    case 'number': {
      const n = Number(String(raw).replace(',', '.'));
      if (!Number.isFinite(n)) throw bad(`“${f.label}” must be a number`);
      return n;
    }
    case 'rating': {
      const n = Math.round(Number(raw));
      if (!Number.isFinite(n) || n < 0 || n > 5) throw bad(`“${f.label}”: 1 to 5 stars`);
      return n || null;
    }
    case 'image':
    case 'url': {
      const s = str(raw, 1000);
      if (!URLISH.test(s)) throw bad(`“${f.label}”: please give an address with https:// (or an image from the media library)`);
      return s;
    }
    case 'email': {
      const s = str(raw, 200);
      if (!MAIL.test(s)) throw bad(`“${f.label}”: not a valid email address`);
      return s;
    }
    case 'phone': {
      const s = str(raw, 40);
      if (!/^[+\d\s()/.-]{3,40}$/.test(s)) throw bad(`“${f.label}”: not a valid phone number`);
      return s;
    }
    case 'date': {
      const s = str(raw, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) throw bad(`“${f.label}”: date as YYYY-MM-DD`);
      return s;
    }
    case 'bool':
      return raw === true || raw === 'true' || raw === 1 || raw === '1' || raw === 'ja';
    case 'select': {
      const s = str(raw, 60);
      if (!f.options?.includes(s)) throw bad(`“${f.label}”: please choose one of the options`);
      return s;
    }
    case 'tags':
      return [...new Set((Array.isArray(raw) ? raw : String(raw).split(',')).map((t) => str(t, 40)).filter(Boolean))].slice(0, 20);
    case 'product': {
      const s = str(raw, 60);
      if (products && !products(s)) throw bad(`“${f.label}”: product not found`);
      return s;
    }
  }
}

export function cleanData(fields: Field[], data: unknown, products?: (id: string) => boolean, cur: Record<string, unknown> = {}): Record<string, unknown> {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = { ...cur };
  for (const f of fields) {
    if (f.key in d || !(f.key in cur)) out[f.key] = cleanValue(f, d[f.key], products);
  }
  // keys of fields that no longer exist stay out of the record
  for (const k of Object.keys(out)) if (!fields.some((f) => f.key === k)) delete out[k];
  return out;
}

const EN_DATE = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
};

/** A value as text for a placeholder or a card. */
export function display(f: Field | undefined, v: unknown): string {
  if (v === undefined || v === null || v === '') return '';
  switch (f?.type) {
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? EN_DATE(String(v)) : String(v);
    case 'bool':
      return v ? "Yes" : "No";
    case 'number':
      return new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(Number(v));
    case 'tags':
      return Array.isArray(v) ? v.join(', ') : String(v);
    case 'rating':
      return '★'.repeat(Number(v)) + '☆'.repeat(5 - Number(v));
    default:
      return String(v);
  }
}

// --- templates ---------------------------------------------------------------------------------------------------------

export interface ItemView {
  id: string;
  slug: string;
  data: Record<string, unknown>;
  url: string;
  product?: (id: string) => { name: string; price: string; url: string } | undefined;
}

/**
 * Fills `{{field}}` placeholders in every text of a block tree (never in keys, never in `html` blocks). Also `{{title}}`, `{{url}}`,
 * `{{slug}}`, `{{collection}}`, `{{site}}`, and for a product field `{{field.id}}`, `{{field.name}}`, `{{field.price}}` and `{{field}}` / `{{field.url}}` (the buy link).
 */
export function fillTemplate<T>(tpl: T, view: ItemView, fields: Field[], settings: CollectionSettings, extra: { collection: string; site: string }): T {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const lookup = (path: string): string => {
    const [head, sub] = path.split('.');
    if (head === 'title') return display(byKey.get(settings.title_field), view.data[settings.title_field]);
    if (head === 'url') return view.url;
    if (head === 'slug') return view.slug;
    if (head === 'collection') return extra.collection;
    if (head === 'site') return extra.site;
    const f = byKey.get(head);
    if (!f) return '';
    if (f.type === 'product') {
      if (sub === 'id') return String(view.data[head] ?? '');
      const p = view.product?.(String(view.data[head] ?? ''));
      if (!p) return '';
      return sub === 'name' ? p.name : sub === 'price' ? p.price : p.url;
    }
    return display(f, view.data[head]);
  };
  const fill = (s: string) => (s.includes('{{') ? s.replace(/\{\{\s*([a-z][a-z0-9_.]{0,40})\s*\}\}/gi, (_m, k: string) => lookup(k)) : s);
  const walk = (v: any, inHtml = false): any => {
    if (typeof v === 'string') return inHtml ? v : fill(v);
    if (Array.isArray(v)) return v.map((x) => walk(x, inHtml));
    if (v && typeof v === 'object') {
      const html = inHtml || v.type === 'html';
      const out: Record<string, any> = {};
      for (const [k, x] of Object.entries(v)) out[k] = walk(x, html);
      return out;
    }
    return v;
  };
  return walk(tpl);
}

/** Filters, text query, sort and paging of a list (items already hold their `data`). */
export interface ListQuery {
  filters?: Record<string, string>;
  q?: string;
  page?: number;
  per?: number;
  sort?: string;
  dir?: 'asc' | 'desc';
}
export function listItems<T extends { data: Record<string, any>; position: number; published_at?: string | null }>(items: T[], fields: Field[], q: ListQuery): { rows: T[]; total: number; pages: number; page: number } {
  let rows = items;
  for (const [k, v] of Object.entries(q.filters ?? {})) {
    const f = fields.find((x) => x.key === k && x.filterable);
    if (!f || !v) continue;
    rows = rows.filter((it) => {
      const x = it.data[k];
      if (f.type === 'tags') return Array.isArray(x) && x.includes(v);
      if (f.type === 'bool') return (v === '1' || v === 'ja') === !!x;
      return String(x ?? '') === v;
    });
  }
  const needle = fold(q.q ?? '').trim();
  if (needle) rows = rows.filter((it) => fold(Object.values(it.data).map((v) => (Array.isArray(v) ? v.join(' ') : String(v ?? ''))).join(' ')).includes(needle));
  const dir = q.dir === 'desc' ? -1 : 1;
  const key = q.sort ?? 'position';
  const val = (it: T) => (key === 'position' ? it.position : key === 'published_at' ? Date.parse(it.published_at ?? '') || 0 : it.data[key]);
  rows = [...rows].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'de', { numeric: true });
    return c * dir || a.position - b.position;
  });
  const per = Math.min(48, Math.max(1, q.per ?? 12));
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const page = Math.min(Math.max(1, Math.round(q.page ?? 1)), pages);
  return { rows: rows.slice((page - 1) * per, page * per), total: rows.length, pages, page };
}

// --- presets -----------------------------------------------------------------------------------------------------------

export interface Preset {
  key: string;
  name: string;
  singular: string;
  description: string;
  slug: string;
  fields: Field[];
  settings: Partial<CollectionSettings>;
  detail: () => Block[];
  samples: Record<string, unknown>[];
}

const h = (text: string, level = 1) => ({ id: 'h' + level, type: 'heading', text, level });
const detailLayout = (title: string, image: string, body: Block[], extra: Block[] = []): Block[] => [
  newSection(
    [5, 7],
    [
      [{ id: 'i1', type: 'image', src: image, alt: title, radius: 16 } as Block],
      [h(title), ...body],
    ],
    { pad_y: 56, id: 'sec_detail' },
  ),
  ...extra,
];

export const PRESETS: Preset[] = [
  {
    key: 'team',
    name: 'Team',
    singular: 'Team member',
    description: 'Team contacts with a photo, role, and short bio for an About page.',
    slug: 'team',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'role', label: "Role", type: 'text' },
      { key: 'department', label: 'Department', type: 'select', options: ['Leadership', 'Consulting', 'Service'], filterable: true },
      { key: 'photo', label: 'Photo', type: 'image' },
      { key: 'bio', label: 'Short bio', type: 'longtext' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'phone', label: "Phone", type: 'phone' },
    ],
    settings: { meta_fields: ['role'], columns: 3, button_text: 'More about me' },
    detail: () => detailLayout('{{name}}', '{{photo}}', [{ id: 'r', type: 'text', text: '**{{role}}**' } as Block, { id: 'b', type: 'text', text: '{{bio}}' } as Block, { id: 'm', type: 'button', text: 'Email me', url: 'mailto:{{email}}' } as Block]),
    samples: [
      { name: 'Anna Example', role: 'Founder', department: 'Leadership', bio: 'Your main contact for questions about your project. Add a short, personal introduction here.', email: 'anna@example.com' },
      { name: 'Ben Sample', role: 'Consultant', department: 'Consulting', bio: 'Helps customers move from the first idea to a finished result.', email: 'ben@example.com' },
      { name: 'Clara Taylor', role: 'Customer support', department: 'Service', bio: 'Makes sure every inquiry receives a prompt response.', email: 'clara@example.com' },
    ],
  },
  {
    key: 'projects',
    name: 'Projects & case studies',
    singular: "Project",
    description: 'Case studies with an image, category, and description, filterable by category.',
    slug: 'projekte',
    fields: [
      { key: 'title', label: "Title", type: 'text', required: true },
      { key: 'category', label: 'Category', type: 'select', options: ['New build', 'Renovation', 'Remodel'], filterable: true },
      { key: 'image', label: 'Cover image', type: 'image' },
      { key: 'summary', label: 'Summary', type: 'text' },
      { key: 'description', label: "Description", type: 'longtext' },
      { key: 'date', label: 'Completion date', type: 'date' },
      { key: 'client', label: "Customer", type: 'text' },
    ],
    settings: { text_field: 'summary', meta_fields: ['category', 'date'], columns: 3, sort_field: 'date', sort_dir: 'desc', button_text: 'View project' },
    detail: () =>
      detailLayout('{{title}}', '{{image}}', [{ id: 's', type: 'text', text: '**{{category}}** · {{date}} · {{client}}' } as Block, { id: 'd', type: 'text', text: '{{description}}' } as Block], [
        newSection([12], [[{ id: 'cta', type: 'cta', heading: 'Could this be your next project?', text: 'We would be glad to discuss your project, with no obligation.', button_text: 'Send an inquiry', button_url: 'page:kontakt' } as Block]], { pad_y: 40, id: 'sec_cta' }),
      ]),
    samples: [
      { title: 'Energy-efficient family home', category: 'New build', summary: 'A bright home with an open kitchen and garden.', description: 'Describe the project: challenge, solution, and result.\n\n- Construction time: 9 months\n- Feature: timber frame', date: '2026-06-15', client: 'The Example family' },
      { title: 'Historic villa renovation', category: 'Renovation', summary: 'A careful renovation of a historic villa.', description: 'Project description.', date: '2026-03-01', client: 'Sample Homes Ltd.' },
      { title: 'Attic conversion', category: 'Remodel', summary: 'A bright new apartment created from an attic.', description: 'Project description.', date: '2025-11-20', client: 'Taylor Sample' },
    ],
  },
  {
    key: 'products',
    name: "Products",
    singular: "Product",
    description: 'Offers with an image, price, and purchase button connected to your products and Stripe.',
    slug: 'angebote',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'category', label: "Category", type: 'select', options: ['Consulting', "Course", "Package"], filterable: true },
      { key: 'image', label: "Image", type: 'image' },
      { key: 'summary', label: 'Summary', type: 'text' },
      { key: 'description', label: "Description", type: 'longtext' },
      { key: 'product', label: 'Product for purchase button', type: 'product' },
      { key: 'badge', label: 'Badge (for example “New”)', type: 'text' },
    ],
    settings: { text_field: 'summary', meta_fields: ['category', 'badge'], columns: 3, button_text: 'View offer' },
    detail: () =>
      detailLayout('{{name}}', '{{image}}', [
        { id: 's', type: 'text', text: '**{{category}}** {{badge}}' } as Block,
        { id: 'd', type: 'text', text: '{{description}}' } as Block,
        { id: 'p', type: 'product', product_id: '{{product.id}}' } as Block,
      ]),
    samples: [
      { name: 'Introductory consultation', category: 'Consulting', summary: 'Get clarity on your project in a 60-minute call.', description: 'Describe what is included and who this offer is for.', badge: 'Popular' },
      { name: 'Online course', category: 'Course', summary: 'Move step by step toward your goal, at your own pace.', description: 'Topics, duration, and prerequisites.' },
      { name: 'Complete package', category: 'Package', summary: 'Everything you need at one fixed price.', description: 'Scope of work and process.', badge: 'New' },
    ],
  },
  {
    key: 'testimonials',
    name: "Testimonials",
    singular: "Testimonial",
    description: 'Customer quotes with a name, photo, and rating for home and offer pages.',
    slug: 'kundenstimmen',
    fields: [
      { key: 'author', label: 'Name', type: 'text', required: true },
      { key: 'role', label: 'Role / location', type: 'text' },
      { key: 'quote', label: "Quote", type: 'longtext', required: true },
      { key: 'rating', label: 'Rating', type: 'rating' },
      { key: 'photo', label: 'Photo', type: 'image' },
    ],
    settings: { title_field: 'author', text_field: 'quote', meta_fields: ['role', 'rating'], columns: 3, detail_pages: false, layout: 'grid' },
    detail: () => [],
    samples: [
      { author: 'S. Morgan', role: 'Founder', quote: 'Fast, thoughtful service and exactly what we needed. We would happily work together again.', rating: 5 },
      { author: 'M. Turner', role: 'Independent consultant', quote: 'The process was clear and well organized, and the results exceeded our expectations.', rating: 5 },
      { author: 'J. Reed', role: 'Customer since 2023', quote: 'At last, a team that listens and thinks ahead. Highly recommended.', rating: 4 },
    ],
  },
  {
    key: 'faq',
    name: "Frequently asked questions",
    singular: "Question",
    description: 'Questions and answers grouped by topic, managed in one place for multiple pages.',
    slug: 'fragen',
    fields: [
      { key: 'question', label: "Question", type: 'text', required: true },
      { key: 'answer', label: 'Answer', type: 'longtext', required: true },
      { key: 'topic', label: 'Topic', type: 'select', options: ['General', 'Pricing', 'Process'], filterable: true },
    ],
    settings: { title_field: 'question', text_field: 'answer', meta_fields: ['topic'], layout: 'list', columns: 1, per_page: 24, detail_pages: false },
    detail: () => [],
    samples: [
      { question: 'How does the project work?', answer: 'We start with an introductory call and then prepare a proposal.', topic: 'Process' },
      { question: 'How much does it cost?', answer: 'It depends on the scope. We will discuss a price range during the introductory call.', topic: 'Pricing' },
    ],
  },
  {
    key: 'jobs',
    name: 'Open positions',
    singular: 'Position',
    description: 'Job openings with a location, type, and description, each with its own page.',
    slug: 'karriere',
    fields: [
      { key: 'title', label: 'Job title', type: 'text', required: true },
      { key: 'location', label: 'Location', type: 'text' },
      { key: 'type', label: 'Type', type: 'select', options: ['Full-time', 'Part-time', 'Internship', 'Contract'], filterable: true },
      { key: 'description', label: "Description", type: 'longtext' },
      { key: 'apply_email', label: 'Apply by email', type: 'email' },
    ],
    settings: { text_field: 'description', meta_fields: ['location', 'type'], layout: 'list', columns: 1, button_text: 'View position' },
    detail: () => [
      newSection([12], [[h('{{title}}'), { id: 'm', type: 'text', text: '**{{type}}** · {{location}}' } as Block, { id: 'd', type: 'text', text: '{{description}}' } as Block, { id: 'b', type: 'button', text: 'Apply now', url: 'mailto:{{apply_email}}' } as Block]], { pad_y: 56, width: 'narrow', id: 'sec_job' }),
    ],
    samples: [{ title: 'Customer success specialist', location: 'Berlin', type: 'Full-time', description: 'What you will do:\n\n- Support and advise customers\n- Own your work and projects', apply_email: 'jobs@example.com' }],
  },
];

export const presetOf = (key: unknown) => PRESETS.find((p) => p.key === key);

/** Detail template used when a collection has none: title, picture, all text fields. */
export function defaultDetail(fields: Field[], s: CollectionSettings): Block[] {
  const title = s.title_field ? `{{${s.title_field}}}` : '{{title}}';
  const body: Block[] = fields.filter((f) => f.key !== s.title_field && f.key !== s.image_field && ['text', 'longtext', 'select', 'date', 'number', 'tags'].includes(f.type)).slice(0, 8).map((f, i) => ({ id: `df${i}`, type: 'text', text: f.type === 'longtext' ? `{{${f.key}}}` : `**${f.label}:** {{${f.key}}}` }) as Block);
  return detailLayout(title, s.image_field ? `{{${s.image_field}}}` : '', body);
}
