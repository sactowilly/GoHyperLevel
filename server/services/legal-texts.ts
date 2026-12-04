/**
 * Legal text generators (pure): legal notice (§ 5 DDG), privacy policy (Art. 13 GDPR) listing the services a sub-account
 * actually uses, data processing agreement (Art. 28 GDPR), and record of processing activities (Art. 30 GDPR), drafted
 * from company data. These are starting points, not legal advice: every document says so, gaps are marked
 * `[please complete: …]` and listed in `missing`. modules/legal-pages.ts collects the facts and serves them.
 */

export const LEGAL_NOTICE = 'Draft – not legal advice. This template was generated automatically from your information and the features you use. Review every section, complete the marked fields, and have a lawyer or data protection officer review the text before you publish or sign it.';

export const FORMS = ['einzel', 'gbr', 'ek', 'ug', 'gmbh', 'ag', 'verein', 'freiberuf', 'sonstige'] as const;
export type LegalForm = (typeof FORMS)[number];
export const FORM_LABEL: Record<LegalForm, string> = { einzel: 'Sole proprietorship / trade', gbr: 'Civil-law partnership (GbR)', ek: 'Registered merchant (e. K.)', ug: 'Entrepreneurial company (UG)', gmbh: 'Limited liability company (GmbH)', ag: 'Stock corporation (AG)', verein: 'Association', freiberuf: 'Freelancer', sonstige: 'Other' };
/** Forms that are entered in the Handelsregister / have representatives to name. */
const REGISTERED: LegalForm[] = ['ek', 'ug', 'gmbh', 'ag', 'verein'];

export interface LegalProfile {
  form: LegalForm;
  company: string;
  owner: string;
  street: string;
  zip: string;
  city: string;
  country: string;
  email: string;
  phone: string;
  website: string;
  register_court: string;
  register_no: string;
  vat_id: string;
  responsible: string;
  profession: string;
  authority: string;
  dispute: 'none' | 'willing' | 'unwilling';
  dispute_body: string;
  dpo_name: string;
  dpo_email: string;
  hosting: string;
  supervisory: string;
  /** Services the detection cannot see (outside this system) or got wrong: id → on/off. */
  overrides: Record<string, boolean>;
  /** Optional external text source (eRecht24): only a configurable placeholder, nothing is called without a provider module. */
  external: { enabled: boolean; provider: string; apiKey: string; project: string };
}

export const BLANK_PROFILE: LegalProfile = {
  form: 'einzel',
  company: '',
  owner: '',
  street: '',
  zip: '',
  city: '',
  country: 'Germany',
  email: '',
  phone: '',
  website: '',
  register_court: '',
  register_no: '',
  vat_id: '',
  responsible: '',
  profession: '',
  authority: '',
  dispute: 'unwilling',
  dispute_body: '',
  dpo_name: '',
  dpo_email: '',
  hosting: '',
  supervisory: '',
  overrides: {},
  external: { enabled: false, provider: 'erecht24', apiKey: '', project: '' },
};

const s = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const urlOrEmpty = (v: unknown) => (/^https?:\/\/[^\s"'<>]{3,300}$/i.test(String(v ?? '').trim()) ? String(v).trim() : '');

/** Stored profile (anything a client could have written) → complete, clamped profile. */
export function cleanProfile(raw: unknown, base: Partial<LegalProfile> = {}): LegalProfile {
  const r: any = { ...BLANK_PROFILE, ...base, ...(raw && typeof raw === 'object' ? raw : {}) };
  const overrides: Record<string, boolean> = {};
  if (r.overrides && typeof r.overrides === 'object') for (const [k, v] of Object.entries(r.overrides)) if (/^[a-z0-9_]{1,40}$/.test(k) && typeof v === 'boolean') overrides[k] = v;
  return {
    form: (FORMS as readonly string[]).includes(r.form) ? r.form : 'einzel',
    company: s(r.company, 200),
    owner: s(r.owner, 300),
    street: s(r.street, 200),
    zip: s(r.zip, 20),
    city: s(r.city, 120),
    country: s(r.country, 80) || 'Germany',
    email: s(r.email, 200),
    phone: s(r.phone, 60),
    website: urlOrEmpty(r.website),
    register_court: s(r.register_court, 120),
    register_no: s(r.register_no, 60),
    vat_id: s(r.vat_id, 40),
    responsible: s(r.responsible, 300),
    profession: s(r.profession, 600),
    authority: s(r.authority, 400),
    dispute: r.dispute === 'willing' || r.dispute === 'none' ? r.dispute : 'unwilling',
    dispute_body: s(r.dispute_body, 400),
    dpo_name: s(r.dpo_name, 200),
    dpo_email: s(r.dpo_email, 200),
    hosting: s(r.hosting, 400),
    supervisory: s(r.supervisory, 400),
    overrides,
    external: { enabled: r.external?.enabled === true, provider: /^[a-z0-9_-]{1,30}$/.test(String(r.external?.provider ?? '')) ? String(r.external.provider) : 'erecht24', apiKey: s(r.external?.apiKey, 200), project: s(r.external?.project, 100) },
  };
}

/** "Street 1\n10115 Berlin" (the sub-account's address field) → street, zip, city. */
export function splitAddress(address: string): { street: string; zip: string; city: string } {
  const lines = String(address ?? '').split(/\r?\n|,\s*(?=\d{5}\s)/).map((x) => x.trim()).filter(Boolean);
  const last = lines[lines.length - 1] ?? '';
  const m = last.match(/^(\d{4,5})\s+(.+)$/);
  if (m && lines.length >= 2) return { street: lines.slice(0, -1).join(', '), zip: m[1], city: m[2] };
  if (m) return { street: '', zip: m[1], city: m[2] };
  return { street: lines.join(', '), zip: '', city: '' };
}

// --- document model --------------------------------------------------------------------------------------------------------

export interface Section {
  heading: string;
  /** Plain text: paragraphs separated by a blank line, lines starting with "- " are list items; **bold**, [text](url). */
  body: string;
}
export interface LegalDoc {
  kind: string;
  title: string;
  /** Short line under the title (date, parties). */
  subtitle: string;
  sections: Section[];
  /** Gaps the user must fill: field label → what is missing. */
  missing: string[];
  notice: string;
  /** Ids of the services the text covers (Datenschutzerklärung) – shown in the wizard. */
  services: string[];
}

const TODO = (what: string) => `[please complete: ${what}]`;
const or = (v: string, what: string, missing: string[], label = what) => {
  if (v.trim()) return v.trim();
  if (!missing.includes(label)) missing.push(label);
  return TODO(what);
};
const addr = (p: LegalProfile, missing: string[]) => [or(p.street, 'Street and number', missing), `${or(p.zip, 'Postcode', missing)} ${or(p.city, 'City', missing)}`, p.country].join('\n');
const dateEn = (at: Date) => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Berlin' }).format(at);

// --- Legal notice --------------------------------------------------------------------------------------------------------------

export function impressum(p: LegalProfile, now = new Date()): LegalDoc {
  const missing: string[] = [];
  const reg = REGISTERED.includes(p.form);
  const sections: Section[] = [];
  sections.push({ heading: 'Information required by § 5 DDG', body: `**${or(p.company, 'Company name and legal form', missing, 'Company name')}**\n${addr(p, missing)}` });
  if (p.form === 'einzel' || p.form === 'gbr' || p.form === 'freiberuf' || p.form === 'sonstige' || p.owner) sections.push({ heading: p.form === 'einzel' || p.form === 'freiberuf' ? 'Owner' : 'Authorized representatives', body: or(p.owner, 'Name of the owner or authorized representatives', missing, 'Owner / representative') });
  else if (reg) sections.push({ heading: 'Authorized representatives', body: or(p.owner, 'Managing director(s) or board member(s)', missing, 'Owner / representative') });
  const contact = [`Email: ${or(p.email, 'Email address', missing, 'Email')}`, p.phone ? `Phone: ${p.phone}` : '', p.website ? `Website: ${p.website}` : ''].filter(Boolean).join('\n');
  sections.push({ heading: "Contact", body: contact });
  if (reg || p.register_no || p.register_court) {
    sections.push({ heading: p.form === 'verein' ? 'Register of associations' : 'Register entry', body: `Registry court: ${or(p.register_court, 'Registry court', missing)}\nRegistration number: ${or(p.register_no, 'Registration number', missing)}` });
  }
  if (p.vat_id) sections.push({ heading: 'VAT ID', body: `VAT identification number under § 27a of the German VAT Act: ${p.vat_id}` });
  if (p.form === 'freiberuf' || p.profession) sections.push({ heading: 'Professional title and regulations', body: or(p.profession, 'Professional title, responsible chamber, country where the title was granted, and applicable professional regulations with source', missing, 'Professional regulations') });
  if (p.authority) sections.push({ heading: 'Supervisory authority', body: p.authority });
  sections.push({ heading: 'Responsible for content under § 18(2) MStV', body: `${p.responsible || p.owner || TODO('Name')}\n${p.street ? `${p.street}, ` : ''}${p.zip} ${p.city}`.trim() });
  if (!p.responsible && !p.owner) missing.push('Person responsible for content');
  sections.push({
    heading: 'Consumer dispute resolution',
    body:
      p.dispute === 'willing'
        ? `We are willing to participate in dispute resolution proceedings before a consumer arbitration board. The responsible board is: ${or(p.dispute_body, 'Name and address of the consumer arbitration board', missing, 'Arbitration board')}.`
        : p.dispute === 'none'
          ? 'Notice under § 36 VSBG: not required (fewer than 11 employees or no consumer business). Please verify.'
          : 'We are neither willing nor required to participate in dispute resolution proceedings before a consumer arbitration board.',
  });
  sections.push({
    heading: 'Liability for content',
    body: 'As a service provider, we are responsible for our own content on these pages under general law. We are not required, however, to monitor transmitted or stored third-party information or investigate circumstances that indicate unlawful activity. Obligations to remove or block the use of information under general law remain unaffected. Liability may arise only from the time we become aware of a specific legal violation; once we become aware of such violations, we will remove the content promptly.',
  });
  sections.push({
    heading: 'Liability for links',
    body: 'Our website contains links to external third-party websites whose content we cannot control. We therefore cannot accept responsibility for that content. The respective provider is always responsible for the content of linked pages. No legal violations were apparent when the links were added; if we become aware of violations, we will remove the links promptly.',
  });
  sections.push({
    heading: 'Copyright',
    body: 'Content and works created by us on these pages are subject to German copyright law. Reproduction, editing, distribution, and any use beyond the limits of copyright law require written consent. We respect the copyrights of third parties for content we did not create. If you become aware of a copyright violation, please let us know.',
  });
  return { kind: 'impressum', title: 'Legal notice', subtitle: `As of: ${dateEn(now)}`, sections, missing, notice: LEGAL_NOTICE, services: [] };
}

// --- services the privacy policy talks about ----------------------------------------------------------------------------------

/** What the detection found (modules/legal-pages.ts fills it from the database; `overrides` of the profile are applied on top). */
export interface Facts {
  forms: boolean;
  newsletter: boolean;
  doi: boolean;
  email_provider: string;
  sms_provider: string;
  stripe: boolean;
  invoices: boolean;
  calendars: boolean;
  calendar_sync: string[];
  webinars: boolean;
  video_hosts: string[];
  chat: boolean;
  community: boolean;
  courses: boolean;
  telephony: boolean;
  voice_ai: boolean;
  ai_provider: string;
  attribution: boolean;
  cmp: boolean;
  trackers: string[];
  embeds: string[];
  whatsapp: boolean;
  tickets: boolean;
  affiliates: boolean;
  google_reviews: boolean;
  mailbox: boolean;
  email_tracking: boolean;
  employees: boolean;
}

export const EMPTY_FACTS: Facts = {
  forms: false, newsletter: false, doi: false, email_provider: '', sms_provider: '', stripe: false, invoices: false, calendars: false, calendar_sync: [], webinars: false,
  video_hosts: [], chat: false, community: false, courses: false, telephony: false, voice_ai: false, ai_provider: '', attribution: false, cmp: false, trackers: [], embeds: [],
  whatsapp: false, tickets: false, affiliates: false, google_reviews: false, mailbox: false, email_tracking: false, employees: false,
};

/** Every service with a section of its own: id, label for the wizard, and whether the facts say it is in use. */
export const SERVICES: { id: string; label: string; on: (f: Facts) => boolean }[] = [
  { id: 'forms', label: 'Contact forms and inquiries', on: (f) => f.forms },
  { id: 'newsletter', label: 'Newsletter and email marketing', on: (f) => f.newsletter },
  { id: 'email', label: 'Email delivery through a provider', on: (f) => !!f.email_provider && f.email_provider !== 'smtp' && f.email_provider !== 'log' },
  { id: 'sms', label: "Sending SMS", on: (f) => !!f.sms_provider && f.sms_provider !== 'log' },
  { id: 'whatsapp', label: 'WhatsApp / Facebook Messenger / Instagram (Meta)', on: (f) => f.whatsapp },
  { id: 'stripe', label: 'Payments through Stripe', on: (f) => f.stripe },
  { id: 'invoices', label: 'Invoices and accounting', on: (f) => f.invoices },
  { id: 'calendars', label: 'Online appointment booking', on: (f) => f.calendars },
  { id: 'calendar_sync', label: 'Calendar sync (Google / Microsoft)', on: (f) => f.calendar_sync.length > 0 },
  { id: 'webinars', label: "Webinars", on: (f) => f.webinars },
  { id: 'chat', label: "Live chat", on: (f) => f.chat },
  { id: 'community', label: 'Community and membership area', on: (f) => f.community || f.courses },
  { id: 'telephony', label: 'Telephony (Twilio)', on: (f) => f.telephony },
  { id: 'voice_ai', label: "AI phone agent", on: (f) => f.voice_ai },
  { id: 'ai', label: 'AI features (writing, assistant)', on: (f) => !!f.ai_provider },
  { id: 'tickets', label: 'Support tickets', on: (f) => f.tickets },
  { id: 'affiliates', label: 'Partner program', on: (f) => f.affiliates },
  { id: 'google_reviews', label: "Google reviews", on: (f) => f.google_reviews },
  { id: 'attribution', label: 'First-party attribution (cookie, no third party)', on: (f) => f.attribution },
  { id: 'cmp', label: 'Cookie banner and consent management', on: (f) => f.cmp },
  { id: 'hr', label: 'Employee data (HR)', on: (f) => f.employees },
  { id: 'ga', label: 'Google Analytics / Google Tag Manager', on: (f) => f.trackers.includes('ga') },
  { id: 'meta_pixel', label: 'Meta Pixel (Facebook / Instagram)', on: (f) => f.trackers.includes('meta_pixel') },
  { id: 'google_ads', label: 'Google Ads (Conversion-Tracking)', on: (f) => f.trackers.includes('google_ads') },
  { id: 'tiktok', label: 'TikTok Pixel', on: (f) => f.trackers.includes('tiktok') },
  { id: 'linkedin', label: 'LinkedIn Insight Tag', on: (f) => f.trackers.includes('linkedin') },
  { id: 'hotjar', label: 'Hotjar / Microsoft Clarity', on: (f) => f.trackers.includes('hotjar') },
  { id: 'youtube', label: 'YouTube videos', on: (f) => f.embeds.includes('youtube') || f.video_hosts.includes('youtube') },
  { id: 'vimeo', label: 'Vimeo videos', on: (f) => f.embeds.includes('vimeo') || f.video_hosts.includes('vimeo') },
  { id: 'gmaps', label: 'Google Maps', on: (f) => f.embeds.includes('gmaps') },
  { id: 'gfonts', label: 'Google Fonts (loaded from Google)', on: (f) => f.embeds.includes('gfonts') },
  { id: 'calendly', label: 'Calendly / Typeform / other embeds', on: (f) => f.embeds.includes('other') },
];

/** The ids that are on: what was detected, then the owner's overrides. */
export function activeServices(f: Facts, overrides: Record<string, boolean> = {}): string[] {
  return SERVICES.filter((x) => (x.id in overrides ? overrides[x.id] : x.on(f))).map((x) => x.id);
}

const PROVIDER: Record<string, string> = {
  resend: 'Resend (Resend, Inc., USA)',
  sendgrid: 'SendGrid (Twilio Inc., USA)',
  mailgun: 'Mailgun (Mailgun Technologies, Inc., USA)',
  postmark: 'Postmark (ActiveCampaign, LLC, USA)',
  brevo: 'Brevo (Sendinblue SAS, France)',
  ses: 'Amazon SES (Amazon Web Services EMEA SARL, Luxembourg)',
  mailjet: 'Mailjet (Mailjet SAS, France)',
  seven: 'seven.io (seven communications GmbH, Germany)',
  twilio: 'Twilio (Twilio Inc., USA)',
  sinch: 'Sinch (Sinch Sweden AB, Sweden)',
  messagebird: 'MessageBird / Bird (Bird B.V., Netherlands)',
};
const providerName = (id: string) => PROVIDER[id.toLowerCase()] ?? id;

// --- Datenschutzerklärung -----------------------------------------------------------------------------------------------------

export function datenschutz(p: LegalProfile, f: Facts, now = new Date()): LegalDoc {
  const missing: string[] = [];
  const on = new Set(activeServices(f, p.overrides));
  const has = (id: string) => on.has(id);
  const S: Section[] = [];
  const controller = [`**${or(p.company, 'Company name', missing, 'Company name')}**`, addr(p, missing), `Email: ${or(p.email, 'Email address', missing, 'Email')}`, p.phone ? `Phone: ${p.phone}` : ''].filter(Boolean).join('\n');

  S.push({ heading: '1. Data controller', body: `The controller responsible for processing personal data on this website and in our services is:\n\n${controller}${p.dpo_name || p.dpo_email ? `\n\nData protection officer: ${[p.dpo_name, p.dpo_email].filter(Boolean).join(', ')}` : ''}` });
  S.push({
    heading: '2. General information about data processing',
    body: 'We process personal data only when necessary to provide our services, perform contracts, respond to inquiries, or where you have given consent. The legal bases are:\n\n- Art. 6(1)(a) GDPR (consent),\n- Art. 6(1)(b) GDPR (contract or pre-contractual measures),\n- Art. 6(1)(c) GDPR (legal obligation, such as retention requirements),\n- Art. 6(1)(f) GDPR (legitimate interest, such as secure operation).\n\nWhere information is stored on or accessed from your device (for example, cookies), this is done under § 25 TDDDG only with your consent or where strictly necessary. We delete data when its purpose has ended and no statutory retention period applies.',
  });
  S.push({
    heading: '3. Hosting and server logs',
    body: `This website is hosted by ${or(p.hosting, 'hosting provider and address', missing, 'Hosting provider')}, with whom we have a data processing agreement under Art. 28 GDPR. When you visit the site, the server automatically collects information sent by your browser: IP address, date and time, page requested, referrer URL, browser, and operating system. This is technically necessary to deliver the site and secure its operation (Art. 6(1)(f) GDPR). Log data is deleted after a short period ${TODO('retention period, e.g. 14 days')}. The connection is encrypted using TLS.`,
  });
  if (has('cmp')) {
    S.push({
      heading: 'Cookies and consent management',
      body: 'We use a cookie banner. It stores your choice in a cookie (`pghl_cmp`, for up to 180 days; technically necessary) and records your decision as evidence (time, banner version, your choice, truncated IP address, and a browser fingerprint). The legal basis is Art. 6(1)(c) together with Art. 7(1) GDPR and Art. 6(1)(f) GDPR. The record is deleted after three years.\n\nOptional services (analytics, marketing, and external media) load only after you consent. You can change or withdraw your choice at any time with effect for the future: [Open cookie settings](#cookie-settings).',
    });
  }
  if (has('attribution')) {
    S.push({
      heading: 'First-party attribution',
      body: 'Without using third parties, we measure how visitors find us (for example, through an ad, search engine, or link). We store attribution parameters (UTM, referrer, and landing page without the query string) on our own server. A cookie (`pghl_vid`, for up to 90 days) that recognizes you if you return or sign in is set only with your consent (Art. 6(1)(a) GDPR, § 25(1) TDDDG). Without consent, attribution is performed once without a cookie.',
    });
  }
  if (has('forms')) {
    S.push({
      heading: 'Contact forms and inquiries',
      body: 'When you contact us through a form or by email, we process the information you provide (such as your name, email address, phone number, and message) to handle your inquiry (Art. 6(1)(b) or (f) GDPR). The data is stored in our customer management system. We delete it when your inquiry is resolved and no retention obligation applies, no later than three years afterward if no business relationship is formed.',
    });
  }
  if (has('newsletter')) {
    S.push({
      heading: 'Newsletter and email marketing',
      body: `When you sign up for our newsletter or email updates, we process your email address (and, optionally, your name) to send you the requested information. The legal basis is your consent (Art. 6(1)(a) GDPR and § 7(2)(3) UWG).\n\n${has('forms') || f.doi ? 'Sign-up uses **double opt-in**: after registering, we send you an email with a confirmation link; registration takes effect only after you click it. ' : ''}To document your consent, we store the time, source, text shown when you consent (including its version), a truncated portion of your IP address, and a browser fingerprint (Art. 6(1)(c) and (f), together with Art. 7(1) GDPR).\n\nYou can withdraw your consent at any time through the unsubscribe link in each email, the linked preferences page, or by sending us a message. Withdrawal does not affect the lawfulness of processing before withdrawal.${f.email_tracking ? '\n\nWe measure whether emails are opened and links are clicked. The analysis is pseudonymous and runs on our server; automatic preloading by email clients is filtered out.' : ''}`,
    });
  }
  if (has('email')) {
    S.push({ heading: 'Email delivery', body: `We use ${providerName(f.email_provider)} to deliver email. Your email address and message content are sent to this provider. We have a data processing agreement with the provider (Art. 28 GDPR); transfers to third countries rely on standard contractual clauses or an adequacy decision (EU-US Data Privacy Framework).` });
  }
  if (has('sms')) {
    S.push({ heading: 'SMS messages', body: `We send SMS messages through ${providerName(f.sms_provider || 'our SMS provider')}. Your phone number and message text are transmitted. We send marketing SMS only with your consent (Art. 6(1)(a) GDPR, § 7 UWG); service messages (such as appointment reminders) rely on Art. 6(1)(b) GDPR. You can reply “STOP” at any time.` });
  }
  if (has('whatsapp')) {
    S.push({ heading: 'WhatsApp, Messenger, and Instagram', body: 'If you contact us through WhatsApp, Facebook Messenger, or Instagram, or we reply to you there, messages are transmitted through platforms operated by Meta Platforms Ireland Limited (Merrion Road, Dublin 4, Ireland). We receive your profile name, phone number or user ID, and message content, and store them in our customer management system (Art. 6(1)(b) or (f) GDPR). We send marketing WhatsApp messages using templates only with your consent. Meta’s privacy notice also applies.' });
  }
  if (has('stripe')) {
    S.push({ heading: 'Payments through Stripe', body: 'We use Stripe for card payments, SEPA direct debit, and other payment methods (Stripe Payments Europe, Ltd., 1 Grand Canal Street Lower, Grand Canal Dock, Dublin, Ireland; and, where applicable, Stripe, Inc., USA). Payment information required to process a transaction (name, email, amount, payment details, and order information) is sent directly to Stripe; payment details do not reach our servers. The legal basis is Art. 6(1)(b) GDPR (performance of a contract), and Art. 6(1)(f) GDPR for fraud prevention. Stripe also processes data as an independent controller; see Stripe’s privacy notice (stripe.com/privacy). Transfers to the USA rely on standard contractual clauses or the EU-US Data Privacy Framework.' });
  }
  if (has('invoices')) {
    S.push({ heading: 'Invoices, accounting, and retention', body: 'For quotes, invoices, and accounting, we process your name, address, email address, service details, and payment data (Art. 6(1)(b) and (c) GDPR). Under § 147 AO and § 257 HGB, we retain accounting records for eight years, books and annual financial statements for ten years, and business correspondence for six years. We share data with our tax advisers when needed for accounting.' });
  }
  if (has('calendars')) {
    S.push({ heading: 'Online appointment booking', body: 'When you book an appointment through our booking page, we process your name, email address, phone number if provided, selected time, and form responses to arrange and confirm the appointment (Art. 6(1)(b) GDPR). We send confirmations and reminders by email or SMS. You can reschedule or cancel using the link in the confirmation.' });
  }
  if (has('calendar_sync')) {
    const names = [f.calendar_sync.includes('google') ? 'Google Calendar (Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Ireland)' : '', f.calendar_sync.includes('microsoft') ? 'Microsoft 365 / Outlook (Microsoft Ireland Operations Limited, One Microsoft Place, Dublin, Ireland)' : ''].filter(Boolean);
    S.push({ heading: 'Calendar synchronization', body: `To show booked appointments in our calendar and keep your availability up to date, we synchronize appointments with ${names.join(' and ') || 'an external calendar service'}. Appointment details (time, title, and, where applicable, participants) are transferred. The legal basis is Art. 6(1)(b) and (f) GDPR.` });
  }
  if (has('webinars')) {
    S.push({ heading: 'Webinars', body: `To register you for our webinars, we process your name, email address (and optionally phone number), selected session, and time zone to provide access, reminders, and, where applicable, a recording (Art. 6(1)(b) GDPR; SMS reminders require your consent). During a webinar, we record attendance, viewing time, questions, and polls to run and evaluate the webinar (Art. 6(1)(f) GDPR).${f.video_hosts.length ? ` Video is embedded through ${f.video_hosts.map((h) => (h === 'youtube' ? 'YouTube' : h === 'vimeo' ? 'Vimeo' : h)).join(' or ')} (see below).` : ' Video is delivered from our own server; no data is sent to third parties.'}` });
  }
  if (has('chat')) {
    S.push({ heading: 'Live chat', body: 'When you use the chat on our website, we store your messages, your name and email address if provided, and the page you visited so we can answer your questions (Art. 6(1)(b) or (f) GDPR). The chat is provided by our own system. We delete messages when your inquiry has been resolved.' });
  }
  if (has('community')) {
    S.push({ heading: 'Community, courses, and membership area', body: 'To provide access to courses and the community, we process your name, email address, posts, comments, progress, and activity (Art. 6(1)(b) GDPR). Sign-in uses an emailed link and a technically necessary session cookie. Posts are visible to other members of the relevant group. You can request deletion of your account at any time.' });
  }
  if (has('telephony')) {
    S.push({ heading: 'Telephony', body: 'Calls through our system are routed via Twilio (Twilio Inc., USA, or Twilio Ireland Limited, Dublin). Phone numbers, time, and call duration are processed. Calls are recorded only after notice and with your consent (Art. 6(1)(a) and (b) GDPR). We have a data processing agreement with Twilio; transfers to third countries rely on standard contractual clauses or the EU-US Data Privacy Framework.' });
  }
  if (has('voice_ai')) {
    S.push({ heading: 'AI phone agent', body: 'Our phone agent answers calls using artificial intelligence. At the start of the call, you are told that you are speaking with an AI. The conversation is transcribed and processed by an AI provider (see AI features); calls are recorded only with explicit notice (Art. 6(1)(a) or (f) GDPR). We can connect you to a person on request.' });
  }
  if (has('ai')) {
    S.push({ heading: 'AI features', body: `We use AI features (such as suggested replies, summaries, and writing assistance) powered by ${f.ai_provider ? providerNameAi(f.ai_provider) : TODO('AI provider')}. Message or inquiry content may be sent to the provider (Art. 6(1)(b) or (f) GDPR). We do not make decisions with legal effects solely through automated processing. We have a data processing agreement with the provider; transfers to third countries rely on standard contractual clauses.` });
  }
  if (has('tickets')) {
    S.push({ heading: 'Support tickets', body: 'For support requests, we store your messages, attachments, and contact details in a ticket so we can handle the request and measure service quality (Art. 6(1)(b) or (f) GDPR). Satisfaction surveys after a ticket are optional.' });
  }
  if (has('affiliates')) {
    S.push({ heading: 'Partner program', body: 'If you reach us through a partner link, we attribute your visit or purchase to that partner so their commission can be calculated (Art. 6(1)(f) GDPR). We store the partner code; a cookie is set only with your consent. We do not share personal data with the partner.' });
  }
  if (has('google_reviews')) {
    S.push({ heading: 'Google reviews', body: 'We retrieve reviews you post about us on Google through the Google interface (Google Business Profile / Places API) and may display them. We process your name, review text, and review date (Art. 6(1)(f) GDPR). Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Ireland.' });
  }
  if (has('hr')) {
    S.push({ heading: 'Employee data', body: 'For employment purposes, we process employee records, absences, working hours, and documents (§ 26 BDSG, Art. 6(1)(b) GDPR). Employees receive separate information; this data is not relevant to visitors of this website. Remove this section if you do not want to provide a separate employee privacy notice.' });
  }
  // Tools of other providers.
  const third: { id: string; heading: string; body: string }[] = [
    { id: 'ga', heading: 'Google Analytics / Google Tag Manager', body: 'With your consent, we use Google Analytics or Google Tag Manager (Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Ireland; and, where applicable, Google LLC, USA) to analyze use of our website. Cookies or identifiers may be set and data (including IP address, page views, and device information) sent to Google. We use Google Consent Mode: no analytics data is sent without your consent. Legal basis: Art. 6(1)(a) GDPR, § 25(1) TDDDG. Transfers to the USA rely on the EU-US Data Privacy Framework. You can withdraw consent at any time in [cookie settings](#cookie-settings).' },
    { id: 'google_ads', heading: 'Google Ads', body: 'With your consent, we use Google Ads (Google Ireland Limited, Dublin, Ireland) to measure ad performance (conversion tracking) and, where applicable, display ads. Cookies may be set and data sent to Google (Art. 6(1)(a) GDPR, § 25(1) TDDDG). Withdraw consent in [cookie settings](#cookie-settings).' },
    { id: 'meta_pixel', heading: 'Meta Pixel (Facebook / Instagram)', body: 'With your consent, we use the Meta Pixel operated by Meta Platforms Ireland Limited (Merrion Road, Dublin 4, Ireland) to measure ad performance and build audiences. Cookies may be set and data (including IP address, pages visited, and events) sent to Meta. Meta and we are joint controllers for collection (Art. 26 GDPR). Legal basis: Art. 6(1)(a) GDPR, § 25(1) TDDDG. Withdraw consent in [cookie settings](#cookie-settings).' },
    { id: 'tiktok', heading: 'TikTok Pixel', body: 'With your consent, we use the TikTok Pixel (TikTok Technology Limited, Dublin, Ireland) to measure advertising. Cookies may be set and data sent to TikTok, potentially in third countries. Legal basis: Art. 6(1)(a) GDPR, § 25(1) TDDDG. Withdraw consent in [cookie settings](#cookie-settings).' },
    { id: 'linkedin', heading: 'LinkedIn Insight Tag', body: 'With your consent, we use the LinkedIn Insight Tag (LinkedIn Ireland Unlimited Company, Wilton Plaza, Dublin 2, Ireland) for conversion measurement and audience building. Cookies may be set and data sent to LinkedIn (Art. 6(1)(a) GDPR, § 25(1) TDDDG). Withdraw consent in [cookie settings](#cookie-settings).' },
    { id: 'hotjar', heading: 'Hotjar / Microsoft Clarity', body: 'With your consent, we use an analytics tool (Hotjar Ltd., Malta, or Microsoft Corporation, USA) that records mouse movements, clicks, and scrolling to help improve the site. Form field entries are masked. Legal basis: Art. 6(1)(a) GDPR, § 25(1) TDDDG. Withdraw consent in [cookie settings](#cookie-settings).' },
    { id: 'youtube', heading: 'YouTube', body: 'We embed YouTube videos (Google Ireland Limited, Dublin, Ireland) using enhanced privacy mode (youtube-nocookie.com). Videos load only after you consent to the “External media” category. Your IP address is sent to YouTube, and information may be stored on or accessed from your device (Art. 6(1)(a) GDPR, § 25(1) TDDDG).' },
    { id: 'vimeo', heading: 'Vimeo', body: 'We embed videos from Vimeo (Vimeo.com, Inc., USA). They load only after you consent to the “External media” category. Your IP address is sent to Vimeo, and information may be stored on or accessed from your device (Art. 6(1)(a) GDPR, § 25(1) TDDDG). Transfers to the USA rely on standard contractual clauses or the EU-US Data Privacy Framework.' },
    { id: 'gmaps', heading: 'Google Maps', body: 'We embed Google Maps (Google Ireland Limited, Dublin, Ireland), which loads only after you consent to the “External media” category. Your IP address is sent to Google (Art. 6(1)(a) GDPR, § 25(1) TDDDG).' },
    { id: 'gfonts', heading: 'Google Fonts', body: 'Fonts are loaded from Google Fonts (Google Ireland Limited, Dublin, Ireland) only after you consent to the “External media” category. Your IP address is sent to Google. Without consent, we use system fonts. We recommend hosting fonts locally.' },
    { id: 'calendly', heading: 'Other embedded services', body: `Some pages embed third-party services (such as appointment booking, forms, or media). They load only after you consent; your IP address is then sent to the relevant provider (Art. 6(1)(a) GDPR, § 25(1) TDDDG). ${TODO('Name each provider and purpose')}` },
  ];
  for (const t of third) if (has(t.id)) S.push({ heading: t.heading, body: t.body });

  S.push({
    heading: 'Your rights',
    body: 'You have the following rights regarding your personal data:\n\n- Access (Art. 15 GDPR),\n- Rectification (Art. 16 GDPR),\n- Erasure (Art. 17 GDPR),\n- Restriction of processing (Art. 18 GDPR),\n- Data portability (Art. 20 GDPR),\n- Objection to processing based on legitimate interests (Art. 21 GDPR); you may object to direct marketing at any time.\n\n**Withdrawal of consent:** You may withdraw consent at any time with effect for the future. Withdrawal does not affect the lawfulness of processing before withdrawal.\n\nTo exercise your rights, send a message to the address above.',
  });
  S.push({
    heading: 'Right to lodge a complaint',
    body: `You have the right to lodge a complaint with a data protection supervisory authority (Art. 77 GDPR). The responsible authority is ${p.supervisory ? p.supervisory : TODO('data protection authority for your German state')}.`,
  });
  if (!p.supervisory) missing.push('Supervisory authority');
  S.push({ heading: 'Changes', body: `We update this privacy policy if our services or applicable law change. The current version applies. As of: ${dateEn(now)}.` });
  return { kind: 'datenschutz', title: 'Privacy policy', subtitle: `As of: ${dateEn(now)}`, sections: S, missing, notice: LEGAL_NOTICE, services: [...on] };
}

function providerNameAi(id: string): string {
  const k = id.toLowerCase();
  if (k.includes('anthropic') || k.includes('claude')) return 'Claude (Anthropic PBC, USA)';
  if (k.includes('openai') || k.includes('chatgpt')) return 'OpenAI (OpenAI Ireland Ltd. / OpenAI, L.L.C., USA)';
  return id;
}

// --- AVV ---------------------------------------------------------------------------------------------------------------------------

export interface Party {
  name: string;
  address: string;
  representative?: string;
}
export interface AvvInput {
  /** Auftraggeber (Verantwortlicher). */
  controller: Party;
  /** Auftragnehmer (Auftragsverarbeiter) – by default the company of the profile. */
  processor: Party;
  /** Short description of the service (what the processor does for the controller). */
  service?: string;
  /** Sub-processors: name, task, place. */
  subprocessors?: { name: string; task: string; place: string }[];
}

const TOMS = [
  'Physical access control: Data centers restrict physical access; data is not stored on local devices except in encrypted temporary storage.',
  'System access control: Sign-in with a personal account and strong password; optional two-factor authentication and passkeys; sessions expire; repeated failed attempts trigger a lockout.',
  'Data access control: Roles and permissions by area and sub-account; tenant separation limits every query to the controller’s sub-account; API keys are scoped to a sub-account.',
  'Data transfer control: TLS encryption in transit; credentials and keys are encrypted (AES-256-GCM) in the database; webhooks are signed.',
  'Input control: Audit log for write access and an undo function for records.',
  'Instruction control: Data is processed only under the controller’s documented instructions; subprocessors are bound by contract.',
  'Availability control: Regular backups, separate backup storage, restoration tests, and system monitoring.',
  'Separation: Data for different controllers is logically separated by sub-account and processed only for its stated purpose.',
  'Data minimization and deletion: A deletion policy is in place; contacts can be fully exported (Art. 15) and erased (Art. 17); IP addresses in consent records are stored in truncated form.',
  'Organization: Staff are bound to confidentiality and receive data protection training; a process reports data breaches within 24 hours.',
];

export function avv(p: LegalProfile, input: Partial<AvvInput>, f: Facts, now = new Date()): LegalDoc {
  const missing: string[] = [];
  const proc = input.processor ?? { name: p.company, address: [p.street, `${p.zip} ${p.city}`.trim()].filter(Boolean).join(', '), representative: p.owner };
  const ctrl = input.controller ?? { name: '', address: '' };
  const pname = or(proc.name, 'Processor name', missing, 'Processor');
  const cname = or(ctrl.name, 'Controller name', missing, 'Controller');
  const on = new Set(activeServices(f, p.overrides));
  const subs = input.subprocessors ?? defaultSubprocessors(p, f, on);
  const dataKinds = ['Contact data (name, email, phone, address, company)', 'Communication data (emails, SMS, chat messages)', 'Contract and billing data', 'Usage and log data (IP address, timestamp, source)', 'Consent records (time, source, text version, truncated IP address)'];
  if (on.has('calendars') || on.has('webinars')) dataKinds.push('Appointment and registration data');
  if (on.has('hr')) dataKinds.push('Employee data (only under a separate agreement)');
  const S: Section[] = [
    { heading: 'Parties to the agreement', body: `**Controller:**\n${cname}\n${or(ctrl.address, 'Controller address', missing, 'Controller address')}${ctrl.representative ? `\nRepresented by: ${ctrl.representative}` : ''}\n\n**Processor:**\n${pname}\n${or(proc.address, 'Processor address', missing, 'Processor address')}${proc.representative ? `\nRepresented by: ${proc.representative}` : ''}` },
    { heading: '§ 1 Scope and term', body: `(1) The processor processes personal data on behalf of the controller. The subject matter is ${input.service?.trim() || 'providing and operating customer management, communications, and marketing software (CRM, forms, pages, email/SMS, appointments, and payments) for the controller'} (the main agreement).\n\n(2) This agreement has the same term as the main agreement.` },
    { heading: '§ 2 Type, purpose, data, and data subjects', body: `(1) Type and purpose of processing: storing, retrieving, transmitting, analyzing, and deleting data to provide the agreed service.\n\n(2) Types of personal data:\n${dataKinds.map((x) => `- ${x}`).join('\n')}\n\n(3) Categories of data subjects: customers, prospects, newsletter subscribers, appointment and webinar participants, community members, business customer contacts, and the controller’s employees.` },
    { heading: '§ 3 Processor obligations', body: '(1) The processor processes personal data only on the controller’s documented instructions, including instructions concerning transfers to a third country, unless Union or Member State law requires the processor to process the data. The processor will inform the controller if it believes an instruction violates applicable law.\n\n(2) The processor ensures that persons authorized to process personal data have committed to confidentiality.\n\n(3) The processor implements and maintains the technical and organizational measures described in **Schedule 1** (Art. 32 GDPR).\n\n(4) The processor assists the controller in responding to data subject requests (Arts. 15–22 GDPR; the software supports access and deletion for each contact), meeting obligations under Arts. 32–36 GDPR, and conducting data protection impact assessments.\n\n(5) The processor reports personal data breaches without undue delay and no later than 24 hours after becoming aware of them.\n\n(6) When the services end, the processor, at the controller’s choice, deletes or returns all data (by export), unless a legal retention obligation applies.' },
    { heading: '§ 4 Controller’s rights and obligations', body: 'The controller is responsible for the lawfulness of processing and safeguarding data subject rights. Instructions must be given in text form (email is sufficient). The controller may verify compliance before and during the term through information, evidence, and inspections arranged with reasonable notice. The processor will permit and support such inspections.' },
    { heading: '§ 5 Subprocessing', body: `(1) The controller authorizes the subprocessors listed in **Schedule 2**. The processor binds them by contract to the same obligations as those in this agreement.\n\n(2) The processor will give at least 14 days’ written notice of intended changes; the controller may object for good cause.` },
    { heading: '§ 6 International transfers', body: 'Processing outside the EU/EEA may take place only if the requirements of Arts. 44 et seq. GDPR are met (an adequacy decision, such as the EU-US Data Privacy Framework, or standard contractual clauses with supplementary measures).' },
    { heading: '§ 7 Liability', body: 'Art. 82 GDPR governs liability. The liability provisions of the main agreement apply otherwise.' },
    { heading: '§ 8 Final provisions', body: 'Amendments and supplements must be made in text form. If any provision is invalid, the remainder of the agreement remains effective. German law applies. For data protection matters, this agreement takes precedence over the main agreement in case of conflict.\n\nPlace, date: ____________\n\n______________________ (Controller)        ______________________ (Processor)' },
    { heading: 'Schedule 1 – Technical and organizational measures', body: TOMS.map((x) => `- ${x}`).join('\n') },
    { heading: 'Schedule 2 – Subprocessors', body: subs.length ? subs.map((x) => `- **${x.name}** – ${x.task} (${x.place})`).join('\n') : '- none' },
  ];
  return { kind: 'avv', title: 'Data processing agreement (Art. 28 GDPR)', subtitle: `Draft dated ${dateEn(now)}`, sections: S, missing, notice: LEGAL_NOTICE, services: [...on] };
}

function defaultSubprocessors(p: LegalProfile, f: Facts, on: Set<string>): { name: string; task: string; place: string }[] {
  const out: { name: string; task: string; place: string }[] = [{ name: p.hosting || TODO('hosting provider'), task: 'Hosting, server operation, and backups', place: 'EU/EEA' }];
  if (on.has('email')) out.push({ name: providerName(f.email_provider), task: 'Email delivery', place: 'See provider' });
  if (on.has('sms')) out.push({ name: providerName(f.sms_provider), task: 'SMS delivery', place: 'See provider' });
  if (on.has('telephony')) out.push({ name: 'Twilio', task: 'Telephony', place: 'EU/US (DPF/SCC)' });
  if (on.has('ai')) out.push({ name: providerNameAi(f.ai_provider), task: 'AI features (only when enabled)', place: 'US (DPF/SCC)' });
  if (on.has('whatsapp')) out.push({ name: 'Meta Platforms Ireland Limited', task: 'WhatsApp, Messenger, and Instagram messages', place: 'Ireland/US' });
  if (on.has('calendar_sync')) out.push({ name: f.calendar_sync.includes('microsoft') ? 'Google / Microsoft' : 'Google Ireland Limited', task: 'Calendar synchronization', place: 'Ireland' });
  return out;
}

// --- VVT ---------------------------------------------------------------------------------------------------------------------------

interface Activity {
  id: string;
  name: string;
  purpose: string;
  basis: string;
  subjects: string;
  data: string;
  recipients: string;
  third: string;
  deletion: string;
}

export function vvt(p: LegalProfile, f: Facts, now = new Date()): LegalDoc {
  const missing: string[] = [];
  const on = new Set(activeServices(f, p.overrides));
  const A: Activity[] = [
    { id: 'crm', name: 'Customer management (CRM) and communications', purpose: 'Managing customer and prospect records, conversations, tasks, and pipelines', basis: 'Art. 6(1)(b), (f) GDPR', subjects: 'Customers, prospects, business contacts', data: 'Name, contact details, company, notes, communication history, source', recipients: 'Hosting provider (processor)', third: 'No', deletion: 'When the purpose ends; business correspondence: 6 years (§ 257 HGB)' },
  ];
  if (on.has('forms')) A.push({ id: 'forms', name: 'Contact forms and inquiries', purpose: 'Responding to inquiries', basis: 'Art. 6(1)(b), (f) GDPR', subjects: 'Prospects', data: 'Name, email, phone, message, form responses', recipients: 'Hosting provider', third: 'No', deletion: 'No later than 3 years after resolution' });
  if (on.has('newsletter')) A.push({ id: 'newsletter', name: 'Newsletter and email marketing', purpose: 'Sending updates and offers', basis: 'Art. 6(1)(a) GDPR, § 7 UWG; proof under Art. 6(1)(c), (f) and Art. 7(1)', subjects: 'Subscribers', data: 'Email, name, consent record (time, source, text version, truncated IP, browser fingerprint), opens/clicks', recipients: `Hosting provider${on.has('email') ? `, ${providerName(f.email_provider)}` : ''}`, third: on.has('email') ? 'Possibly US (DPF/SCC)' : 'No', deletion: 'Until consent is withdrawn; proof retained for 3 years afterward (limitation period)' });
  if (on.has('invoices') || on.has('stripe')) A.push({ id: 'billing', name: 'Invoicing, accounting, and payments', purpose: 'Billing, bookkeeping, and payment processing', basis: 'Art. 6(1)(b), (c) GDPR', subjects: 'Customers, suppliers', data: 'Name, address, invoice and payment data', recipients: `Tax adviser${on.has('stripe') ? ', Stripe (payment provider)' : ''}, tax authorities`, third: on.has('stripe') ? 'Possibly US (DPF/SCC)' : 'No', deletion: 'Receipts: 8 years; accounting records: 10 years (§ 147 AO)' });
  if (on.has('calendars')) A.push({ id: 'calendars', name: 'Appointment booking', purpose: 'Scheduling and appointment reminders', basis: 'Art. 6(1)(b) GDPR', subjects: 'Customers, prospects', data: 'Name, contact details, appointment, responses', recipients: `Hosting provider${on.has('calendar_sync') ? ', calendar provider (Google/Microsoft)' : ''}`, third: on.has('calendar_sync') ? 'Possibly US' : 'No', deletion: '3 years after the appointment' });
  if (on.has('webinars')) A.push({ id: 'webinars', name: 'Webinars', purpose: 'Registration, delivery, reminders, and evaluation', basis: 'Art. 6(1)(a), (b), (f) GDPR', subjects: 'Participants', data: 'Name, email, optional phone, attendance, viewing duration, questions, polls', recipients: 'Hosting provider', third: f.video_hosts.length ? 'Possibly US (video provider)' : 'No', deletion: '1 year after the webinar or withdrawal of consent' });
  if (on.has('community')) A.push({ id: 'community', name: 'Courses, community, and membership area', purpose: 'Providing access, content, and interaction', basis: 'Art. 6(1)(b) GDPR', subjects: 'Members, course participants', data: 'Name, email, posts, progress, activity', recipients: 'Hosting provider', third: 'No', deletion: 'Until access is terminated, then 6 months' });
  if (on.has('tickets')) A.push({ id: 'tickets', name: 'Support and tickets', purpose: 'Handling support requests', basis: 'Art. 6(1)(b), (f) GDPR', subjects: 'Customers', data: 'Name, contact details, messages, attachments', recipients: 'Hosting provider', third: 'No', deletion: '2 years after resolution' });
  if (on.has('telephony') || on.has('voice_ai')) A.push({ id: 'phone', name: 'Telephony', purpose: 'Calls, call logs, possible recordings and AI phone agent', basis: 'Art. 6(1)(a), (b), (f) GDPR', subjects: 'Callers, customers', data: 'Phone number, time, duration, possible recording/transcript', recipients: 'Twilio (telephony provider)', third: 'EU/US (DPF/SCC)', deletion: 'Recordings after 30 days; logs after 1 year' });
  if (on.has('attribution') || on.has('cmp') || on.has('ga')) A.push({ id: 'tracking', name: 'Analytics and consent management', purpose: 'Traffic attribution, cookie consent, and proof', basis: 'Art. 6(1)(a) GDPR, § 25 TDDDG; proof under (c), (f)', subjects: 'Website visitors', data: 'Attribution parameters, cookie ID, consent record (truncated IP, browser fingerprint)', recipients: `Hosting provider${on.has('ga') ? ', Google' : ''}${on.has('meta_pixel') ? ', Meta' : ''}`, third: on.has('ga') || on.has('meta_pixel') ? 'US (DPF)' : 'No', deletion: 'Cookie: 90 days; log: 3 years' });
  if (on.has('ai')) A.push({ id: 'ai', name: 'AI features', purpose: 'Suggested replies, summaries, and writing assistance', basis: 'Art. 6(1)(b), (f) GDPR', subjects: 'Customers, prospects', data: 'Message content and contextual contact details', recipients: providerNameAi(f.ai_provider), third: 'US (DPF/SCC)', deletion: 'By the provider under contract (no use for training agreed)' });
  if (on.has('hr')) A.push({ id: 'hr', name: 'Human resources', purpose: 'Employment administration, absences, and working hours', basis: '§ 26 BDSG, Art. 6(1)(b), (c) GDPR', subjects: 'Employees', data: 'Master data, absences, working hours, records', recipients: 'Tax adviser/payroll provider, social security agencies', third: 'No', deletion: 'As required by law (3–10 years)' });

  const head = `**Controller:** ${or(p.company, 'Company name', missing, 'Company name')}\n${addr(p, missing)}\nEmail: ${or(p.email, 'email address', missing, 'Email')}${p.phone ? `\nPhone: ${p.phone}` : ''}\nRepresentative: ${or(p.owner, 'Owner / management', missing, 'Representative')}\nData protection officer: ${p.dpo_name || p.dpo_email ? [p.dpo_name, p.dpo_email].filter(Boolean).join(', ') : 'Not appointed (verify whether appointment is required under § 38 BDSG)'}`;
  const S: Section[] = [{ heading: 'Controller information (Art. 30(1)(a))', body: head }];
  A.forEach((a, i) => S.push({ heading: `${i + 1}. ${a.name}`, body: `- **Purpose:** ${a.purpose}\n- **Legal basis:** ${a.basis}\n- **Data subjects:** ${a.subjects}\n- **Data categories:** ${a.data}\n- **Recipients:** ${a.recipients}\n- **International transfers:** ${a.third}\n- **Retention periods:** ${a.deletion}\n- **Technical and organizational measures:** see schedule` }));
  S.push({ heading: 'Schedule – Technical and organizational measures (Art. 32)', body: TOMS.map((x) => `- ${x}`).join('\n') });
  return { kind: 'vvt', title: 'Record of processing activities (Art. 30 GDPR)', subtitle: `As of ${dateEn(now)}`, sections: S, missing, notice: LEGAL_NOTICE, services: [...on] };
}

// --- Widerrufsbelehrung (Muster nach Anlage 1 zu Art. 246a § 1 Abs. 2 Satz 2 EGBGB) ----------------------------------------------------

export type SaleKind = 'digital' | 'service' | 'physical';

/** The model withdrawal notice and form, with the company's data filled in. Keep the wording: deviations lose the protection of the model. */
export function widerruf(p: LegalProfile, kind: SaleKind = 'digital', now = new Date()): LegalDoc {
  const missing: string[] = [];
  const who = [or(p.company, 'Company name', missing, 'Company name'), [or(p.street, 'Street and number', missing), `${or(p.zip, 'Postcode', missing)} ${or(p.city, 'City', missing)}`].join(', '), p.phone ? `Phone: ${p.phone}` : '', `Email: ${or(p.email, 'Email address', missing, 'Email')}`].filter(Boolean).join(', ');
  const start = kind === 'physical' ? 'The withdrawal period is fourteen days from the day on which you, or a third party named by you who is not the carrier, took possession of the goods.' : 'The withdrawal period is fourteen days from the day the contract was concluded.';
  const S: Section[] = [
    { heading: 'Right of withdrawal', body: `You have the right to withdraw from this contract within fourteen days without giving any reason. ${start}\n\nTo exercise your right of withdrawal, you must inform us (${who}) of your decision by an unequivocal statement (for example, a letter sent by post or an email). You may use the attached model withdrawal form, but this is not required.\n\nTo meet the withdrawal deadline, it is sufficient to send your notice exercising the right of withdrawal before the withdrawal period expires.` },
    { heading: 'Effects of withdrawal', body: `If you withdraw from this contract, we will reimburse all payments received from you${kind === 'physical' ? ', including delivery costs (except for additional costs resulting from your choice of a delivery method other than the least expensive standard delivery we offer)' : ''}, without undue delay and no later than fourteen days from the day we receive notice of your withdrawal from this contract. We will use the same means of payment that you used for the original transaction unless we have expressly agreed otherwise; you will not be charged any fees for this reimbursement.${kind === 'physical' ? '\n\nWe may withhold reimbursement until we have received the goods back or you have provided evidence that you have sent the goods back, whichever occurs first.\n\nYou must send back or hand over the goods to us without undue delay and in any event no later than fourteen days from the day on which you notify us of your withdrawal from this contract. The deadline is met if you send the goods before the fourteen-day period expires. You bear the direct cost of returning the goods. You are liable for any diminished value of the goods only if that loss in value results from handling them in a way that was not necessary to establish their nature, characteristics, and functioning.' : ''}` },
  ];
  if (kind === 'service') S.push({ heading: 'Services started during the withdrawal period', body: 'If you asked us to begin the services during the withdrawal period, you must pay an amount proportionate to the services already provided by the time you notify us that you are exercising your right of withdrawal, compared with the full scope of services under the contract.\n\nFor a contract for services, your right of withdrawal expires early if we have fully performed the service and began performance only after you gave your express consent and acknowledged that you would lose your right of withdrawal once we had fully performed the contract.' });
  if (kind === 'digital') S.push({ heading: 'Early expiry of the right of withdrawal for digital content', body: 'Your right of withdrawal expires early if we have begun performing the contract after you expressly consented to performance beginning before the withdrawal period expires and acknowledged that, by consenting, you would lose your right of withdrawal when performance begins.' });
  S.push({ heading: 'Model withdrawal form', body: `(If you wish to withdraw from the contract, please complete this form and return it.)\n\nTo: ${who}\n\nI/We (*) hereby give notice that I/We (*) withdraw from my/our (*) contract for the ${kind === 'physical' ? 'purchase of the following goods (*)' : kind === 'service' ? 'purchase of the following goods (*)/provision of the following service (*)' : 'purchase of the following digital content (*)/provision of the following service (*)'}\n\n- Ordered on (*) / received on (*)\n- Name of consumer(s)\n- Address of consumer(s)\n- Signature of consumer(s) (only if this form is submitted on paper)\n- Date\n\n(*) Delete as applicable.` });
  return { kind: 'widerruf', title: 'Withdrawal information', subtitle: `As of ${dateEn(now)}`, sections: S, missing, notice: LEGAL_NOTICE, services: [] };
}

// --- output -----------------------------------------------------------------------------------------------------------------------

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Inline markdown: **bold**, [text](url) (http, https, #, mailto, /). */
function inline(v: string): string {
  return esc(v)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:|#|\/)[^)\s]*)\)/g, (_m, t, u) => `<a href="${u.replace(/&amp;/g, '&amp;')}">${t}</a>`);
}

export function bodyToHtml(body: string): string {
  return body
    .split(/\n{2,}/)
    .map((para) => {
      const lines = para.split('\n');
      if (lines.every((l) => /^\s*- /.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*- /, ''))}</li>`).join('')}</ul>`;
      return `<p>${lines.map((l) => (/^\s*- /.test(l) ? `• ${inline(l.replace(/^\s*- /, ''))}` : inline(l))).join('<br>')}</p>`;
    })
    .join('\n');
}

export function docToHtml(doc: LegalDoc, o: { notice?: boolean } = {}): string {
  return `${o.notice ? `<p class="legal-notice" style="background:#fef3c7;color:#92400e;padding:12px 14px;border-radius:8px"><strong>${esc(doc.notice)}</strong></p>\n` : ''}<h1>${esc(doc.title)}</h1>\n${doc.subtitle ? `<p class="muted">${esc(doc.subtitle)}</p>\n` : ''}${doc.sections.map((s) => `<h2>${esc(s.heading)}</h2>\n${bodyToHtml(s.body)}`).join('\n')}`;
}

export function docToMarkdown(doc: LegalDoc, o: { notice?: boolean } = {}): string {
  return `${o.notice ? `> ${doc.notice}\n\n` : ''}# ${doc.title}\n\n${doc.subtitle ? `_${doc.subtitle}_\n\n` : ''}${doc.sections.map((s) => `## ${s.heading}\n\n${s.body}`).join('\n\n')}\n`;
}

export function docToText(doc: LegalDoc, o: { notice?: boolean } = {}): string {
  const plain = (v: string) => v.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)');
  return `${o.notice ? `${doc.notice}\n\n` : ''}${doc.title.toUpperCase()}\n${doc.subtitle}\n\n${doc.sections.map((s) => `${s.heading}\n${'-'.repeat(Math.min(s.heading.length, 60))}\n${plain(s.body)}`).join('\n\n')}\n`;
}

/**
 * Blocks for a funnel page (heading + text per section): the page builder renders them with its own mini-markdown. Every block
 * is a section of its own, so each one says how much room it takes – with the builder's default (48 px above and below) a
 * heading stood 96 px away from its own text.
 */
export function docToBlocks(doc: LegalDoc): { type: string; [k: string]: unknown }[] {
  const out: { type: string; [k: string]: unknown }[] = [{ type: 'heading', text: doc.title, level: 1, padding: 32 }];
  if (doc.subtitle) out.push({ type: 'text', text: doc.subtitle, padding: 0 });
  for (const sec of doc.sections) {
    out.push({ type: 'heading', text: sec.heading, level: 2, padding: 12 });
    out.push({ type: 'text', text: sec.body.replace(/`([^`]+)`/g, '$1'), padding: 0 });
  }
  return out;
}

export const DOC_KINDS = ['impressum', 'datenschutz', 'widerruf', 'avv', 'vvt'] as const;
export type DocKind = (typeof DOC_KINDS)[number];
export const DOC_LABEL: Record<DocKind, string> = { impressum: 'Legal notice', datenschutz: 'Privacy policy', widerruf: 'Withdrawal information', avv: 'Data processing agreement (DPA)', vvt: 'Record of processing activities (RoPA)' };
