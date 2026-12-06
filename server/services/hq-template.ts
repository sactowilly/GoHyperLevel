import type { SnapshotData } from './snapshots.js';
import { HQ_MAILS, type HqMailKey } from './hq-template-mails.js';

/**
 * „Software- & SaaS-Firma (HQ)“: the building blocks a small SaaS company runs on – plain data in the snapshot format
 * (services/snapshots.ts) plus a few extras snapshots do not carry (help-center skeleton, dashboard, recurring routines,
 * helpdesk settings). modules/hq-template.ts loads it into a sub-account in one click; docs/company-playbook.md explains
 * how to work with it. Ids here are template-local – applySnapshot gives everything new ids and rewires the references.
 *
 * The company it describes sells HyperLevel Cloud (Solo 49,99 €, Team & Company 99,99 €, Agency 199 € per month;
 * self-hosting is free). Everything is a starting point: workflows arrive as drafts, help articles as drafts.
 */

/** What a template brings beyond a snapshot. Applied through the normal API routes (same checks as a click in the app). */
export interface TemplateExtras {
  /** Partial body for PUT /api/helpdesk/settings. */
  helpdesk?: Record<string, any>;
  /** Help-center categories with draft articles (Markdown). */
  kb?: { name: string; description: string; articles: { title: string; excerpt: string; body: string; tags: string[] }[] }[];
  /** Report dashboards; a filter value `pipeline:<name>` is resolved to the copied pipeline's id. */
  dashboards?: { name: string; range: string; widgets: { title: string; w: number; h: number; config: Record<string, any> }[] }[];
  /** A project with recurring tasks (the founder's routines); `due_in_days` anchors the first date. */
  routines?: { project: string; description: string; tasks: { title: string; description: string; due_in_days: number; recurrence: Record<string, any> }[] };
}

export interface BuiltinTemplate {
  id: string;
  name: string;
  description: string;
  snapshot: SnapshotData;
  extras: TemplateExtras;
}

// --- pipelines -----------------------------------------------------------------------------------------------

const LIFECYCLE = 'p-lifecycle';
/** The lifecycle pipeline's name – the cloud → HQ bridge (modules/cloud-hq-bridge.ts) finds it by this name. */
export const LIFECYCLE_PIPELINE = 'Cloud customers';
export const STAGE = { wait: 's-warteliste', trial: 's-testphase', customer: 's-kunde', churn: 's-gekuendigt' } as const;

const pipelines: SnapshotData['pipelines'] = [
  {
    id: LIFECYCLE,
    name: LIFECYCLE_PIPELINE,
    stages: [
      { id: STAGE.wait, name: 'Waitlist' },
      { id: STAGE.trial, name: 'Trial' },
      { id: STAGE.customer, name: "Customer" },
      { id: STAGE.churn, name: 'Cancelled / Win-back' },
    ],
  },
  {
    id: 'p-partner',
    name: 'Agency partners',
    stages: [
      { id: 'ap-1', name: 'Interested' },
      { id: 'ap-2', name: "Discovery call" },
      { id: 'ap-3', name: 'Pilot customer' },
      { id: 'ap-4', name: 'Active partner' },
      { id: 'ap-5', name: "Paused" },
    ],
  },
  {
    id: 'p-press',
    name: 'Press & influencers',
    stages: [
      { id: 'pr-1', name: 'Researched' },
      { id: 'pr-2', name: 'Contacted' },
      { id: 'pr-3', name: 'In discussion' },
      { id: 'pr-4', name: "Published" },
      { id: 'pr-5', name: 'Not interested' },
    ],
  },
];

// --- fields and tags -----------------------------------------------------------------------------------------

/** Plan names only – the prices live in the products (and in the cloud's plan catalogue). */
export const PLANS = ['Solo', 'Team & Company', 'Agency', 'Self-hosted'];
const SOURCES = ['Landing page', 'Waitlist', 'Referral', 'Agency partner', 'Press', 'Social media', 'Community', 'GitHub', 'HighLevel migration', 'Cloud signup', 'Other'];

const custom_fields: SnapshotData['custom_fields'] = [
  { key: 'plan', label: "Plan", type: 'select', options: PLANS, position: 0 },
  { key: 'mrr', label: 'MRR (€ / month)', type: 'number', options: [], position: 1 },
  { key: 'quelle', label: "Source", type: 'select', options: SOURCES, position: 2 },
  { key: 'betrieb', label: 'Hosting model', type: 'select', options: ['Cloud', 'Self-hosted'], position: 3 },
  { key: 'testphase_ende', label: 'Trial ends on', type: 'date', options: [], position: 4 },
  { key: 'kuendigungsgrund', label: 'Cancellation reason', type: 'text', options: [], position: 5 },
  { key: 'intervall', label: 'Billing interval', type: 'select', options: ["Monthly", "Yearly"], position: 6 },
  { key: 'cloud_konto', label: 'Cloud account (ID)', type: 'text', options: [], position: 7 },
];

export const TAG = {
  wait: 'status:waitlist',
  trial: 'status:trial',
  customer: 'status:customer',
  churn: 'status:cancelled',
  roadmap: 'roadmap:request',
  sla: 'support:sla-breached',
} as const;

const tags = [
  ...Object.values(TAG),
  'plan:solo',
  'plan:team',
  'plan:agency',
  'betrieb:cloud',
  'betrieb:selfhosted',
  'source:landing-page',
  'source:referral',
  'source:partner',
  'source:press',
  'newsletter',
  'demo-request',
  'partner:agentur',
  'presse',
];

// --- forms ---------------------------------------------------------------------------------------------------

const F = { waitlist: 'f-warteliste', demo: 'f-demo', support: 'f-support', feature: 'f-feature' } as const;
const field = (id: string, type: string, label: string, name: string, extra: Record<string, any> = {}) => ({ id, type, label, name, required: false, options: [], ...extra });
const first = (id = 'f1') => field(id, 'text', "First name", 'first_name', { required: true });
const mail = (id = 'f2') => field(id, 'email', 'Email', 'email', { required: true });
const privacy = (id: string) => field(id, 'consent', 'I have read the privacy notice and agree that my information will be stored to process my request.', 'consent', { required: true });

const forms: SnapshotData['forms'] = [
  {
    id: F.waitlist,
    name: 'Waitlist & newsletter',
    kind: 'form',
    fields: [
      first(),
      mail(),
      field('f3', 'select', 'Which plan are you interested in?', 'custom.plan', { options: PLANS }),
      field('f4', 'hidden', "Source", 'source'),
      field('f5', 'consent', 'Yes, I want to join the waitlist and receive the newsletter (about one email per week). I can unsubscribe at any time.', 'consent', { required: true }),
    ],
    settings: {
      title: 'Join the waitlist',
      submit_text: 'Join waitlist',
      thank_you: 'Almost there. Please confirm your signup using the email we just sent you.',
      tags: [TAG.wait, 'newsletter'],
      // Double opt-in, always: the welcome sequence only starts after the confirmation (consent.confirmed).
      consent: { marketing: true, field: 'consent', purposes: ['newsletter'], channels: [], doi: 'on' },
    },
  },
  {
    id: F.demo,
    name: 'Demo request',
    kind: 'form',
    fields: [
      first(),
      mail(),
      field('f3', 'text', "Company", 'company'),
      field('f4', 'select', 'How large is your team?', 'team_groesse', { options: ['Only me', '2–5', '6–20', 'More than 20', 'Agency with clients'] }),
      field('f5', 'textarea', 'What would you like to see in the demo?', 'wunsch'),
      privacy('f6'),
    ],
    settings: { title: 'Request a demo', submit_text: 'Request a demo', thank_you: 'Thank you! We will get back to you within one business day with suggested times.', tags: ['demo-anfrage'] },
  },
  {
    id: F.support,
    name: 'Support',
    kind: 'form',
    fields: [
      first(),
      mail(),
      field('f3', 'select', 'What is it about?', 'kategorie', { options: ['Technical issue', 'Billing & plan', 'Migration', 'Self-hosting', 'Privacy'] }),
      field('f4', 'text', "Subject", 'betreff', { required: true }),
      field('f5', 'textarea', 'Describe your request', 'anliegen', { required: true }),
      privacy('f6'),
    ],
    // Every submission becomes a ticket (modules/tickets.ts) – with SLA, auto-reply and the SLA workflows below.
    settings: { title: 'Support', submit_text: 'Submit', thank_you: 'Thank you – your ticket has been created. You will receive an email confirmation shortly.', create_ticket: true, ticket_priority: 'normal', ticket_category: 'Technical issue' },
  },
  {
    id: F.feature,
    name: 'Feature request',
    kind: 'form',
    fields: [
      first(),
      mail(),
      field('f3', 'text', 'What would you like us to add?', 'wunsch', { required: true }),
      field('f4', 'textarea', 'What problem would this solve for you?', 'problem'),
      field('f5', 'radio', 'How important is this to you?', 'wichtigkeit', { options: ['Nice to have', 'Important', 'I cannot switch without it'] }),
      privacy('f6'),
    ],
    settings: { title: 'Feature request', submit_text: 'Submit request', thank_you: 'Thank you! Your request has been added to our roadmap.' },
  },
];

// --- workflows -----------------------------------------------------------------------------------------------

let n = 0;
const sid = () => `s${++n}`;
const send = (key: HqMailKey) => ({ id: sid(), type: 'send_email', subject: HQ_MAILS[key].subject, body: HQ_MAILS[key].body, isHtml: false });
const wait = (days: number) => ({ id: sid(), type: 'wait', amount: days, unit: 'days' });
const addTag = (...t: string[]) => ({ id: sid(), type: 'add_tag', tags: t });
const removeTag = (...t: string[]) => ({ id: sid(), type: 'remove_tag', tags: t });
const stage = (stage_id: string) => ({ id: sid(), type: 'move_opportunity', pipeline_id: LIFECYCLE, stage_id, create_if_missing: true });
const task = (title: string, description: string, due_in_days = 0) => ({ id: sid(), type: 'create_task', title, description, due_in_days });
const notify = (subject: string, body: string) => ({ id: sid(), type: 'notify', subject, body });
/** Leaves the sequence once the person is a customer (goal step). */
const untilCustomer = () => ({ id: sid(), type: 'goal', conditions: [{ field: 'tag', op: 'has', value: TAG.customer }], match: 'all' });
const flow = (id: string, name: string, trigger: Record<string, any>, steps: any[]) => ({ id, name, status: 'active', trigger, steps, settings: {} });

const workflows: SnapshotData['workflows'] = [
  flow('w-waitlist', 'Waitlist: confirmed double opt-in → welcome series', { type: 'consent.confirmed', config: { channel: 'email', purpose: 'newsletter', filters: [{ field: 'tag', op: 'has', value: TAG.wait }] } }, [stage(STAGE.wait), send('waitlistWelcome'), wait(3), send('waitlistWhy')]),
  flow('w-trial', 'Trial onboarding (days 0/1/3/7/12) with check-in', { type: 'contact.tag_added', config: { tag: TAG.trial } }, [
    removeTag(TAG.wait),
    stage(STAGE.trial),
    send('trialDay0'),
    wait(1),
    untilCustomer(),
    send('trialDay1'),
    wait(2),
    untilCustomer(),
    send('trialDay3'),
    wait(4),
    untilCustomer(),
    send('trialDay7'),
    task('Trial check-in call: {{contact.first_name}} {{contact.last_name}}', 'Midpoint of the trial. Spend 15 minutes reviewing what works, what is missing, and whether the plan fits. Save the outcome as a contact note.', 1),
    wait(5),
    untilCustomer(),
    send('trialDay12'),
  ]),
  flow('w-trial-end', 'Trial ending (3 days before) → offer', { type: 'date.reached', config: { field: 'custom.testphase_ende', offset_days: -3, yearly: false, time: '09:00' } }, [
    untilCustomer(),
    send('trialOffer'),
    task('Follow up before trial ends: {{contact.first_name}}', 'Did the offer work for them? Call if they have questions; otherwise, update the status to Customer or Cancelled.', 2),
  ]),
  flow('w-customer', 'New customer → clean up pipeline and tags', { type: 'contact.tag_added', config: { tag: TAG.customer } }, [removeTag(TAG.trial, TAG.wait, TAG.churn), stage(STAGE.customer), notify('New customer: {{contact.first_name}} {{contact.last_name}}', 'Plan: {{contact.custom.plan|unknown}} – MRR: €{{contact.custom.mrr|?}}')]),
  flow('w-churn', 'Cancellation → thank them, ask why, and win them back after 45 days', { type: 'contact.tag_added', config: { tag: TAG.churn } }, [
    removeTag(TAG.customer),
    stage(STAGE.churn),
    send('churnSorry'),
    task('Record cancellation reason: {{contact.first_name}} {{contact.last_name}}', 'Enter the reason in the Cancellation reason field; it is included in the monthly report.', 3),
    wait(45),
    { id: sid(), type: 'goal', conditions: [{ field: 'tag', op: 'has', value: TAG.customer }], match: 'all' },
    send('winback'),
  ]),
  flow('w-sla-warning', 'Support: SLA at risk → notify the team', { type: 'sla.warning', config: {} }, [
    notify('SLA at risk: {{event.ticket.subject|Ticket}}', 'A ticket is approaching its deadline. Reply now or reassign it.'),
    task('SLA at risk: {{event.ticket.subject|Ticket}}', 'Reply to the customer (an update is enough) or reassign the ticket.', 0),
  ]),
  flow('w-sla-breached', 'Support: SLA breached → tag and escalate', { type: 'sla.breached', config: {} }, [addTag(TAG.sla), notify('SLA breached: {{event.ticket.subject|Ticket}}', 'The deadline has passed. Apologize to the customer and discuss the reason in the weekly review.')]),
  flow('w-feature', 'Feature request → add roadmap tag and say thanks', { type: 'form.submitted', config: { form_id: F.feature } }, [addTag(TAG.roadmap), send('featureThanks'), notify('New feature request from {{contact.first_name}}', 'See the Feature request form submissions. Review it in the Friday roadmap meeting.')]),
  flow('w-demo', 'Demo request → task to suggest meeting times', { type: 'form.submitted', config: { form_id: F.demo } }, [task('Schedule demo: {{contact.first_name}} ({{contact.company|no company}})', 'Send two suggested meeting times within one business day.', 1)]),
];

// --- templates, products, community ----------------------------------------------------------------------------

const templates: SnapshotData['templates'] = Object.values(HQ_MAILS).map((m) => ({ name: m.name, channel: 'email', subject: m.subject, body: m.body, is_html: 0 }));

const products: SnapshotData['products'] = [
  { id: 'pr-solo', name: 'HyperLevel Cloud – Solo', description: 'For independent professionals: one login, every feature.', price_cents: 4999, currency: 'EUR', tax_rate: 19, recurring: 'month' },
  { id: 'pr-team', name: 'HyperLevel Cloud – Team & Company', description: 'For teams and small businesses.', price_cents: 9999, currency: 'EUR', tax_rate: 19, recurring: 'month' },
  { id: 'pr-agency', name: 'HyperLevel Cloud – Agency', description: 'For agencies with client sub-accounts.', price_cents: 19900, currency: 'EUR', tax_rate: 19, recurring: 'month' },
];

const community_groups = [
  {
    id: 'cg-hq',
    name: 'HyperLevel Community',
    slug: 'community',
    description: 'A place for customers, self-hosters, and agency partners to share questions, tips, templates, and requests.',
    status: 'active',
    position: 0,
    access: { mode: 'join' },
    settings: {},
    channels: [
      { name: 'Announcements', emoji: '📣', admin_only: 1, position: 0 },
      { name: 'Welcome & introductions', emoji: '👋', position: 1 },
      { name: 'Questions & help', emoji: '❓', category: 'Help', position: 2 },
      { name: 'Self-hosting', emoji: '🖥️', category: 'Help', position: 3 },
      { name: 'HighLevel migration', emoji: '🚚', category: 'Help', position: 4 },
      { name: 'Templates & automations', emoji: '🧩', category: 'Community', position: 5 },
      { name: "Feature requests", emoji: '💡', category: 'Community', position: 6 },
      { name: 'Agency partners', emoji: '🤝', category: 'Community', position: 7 },
    ],
  },
];

// --- extras --------------------------------------------------------------------------------------------------

const article = (title: string, excerpt: string, body: string, tags: string[] = []) => ({ title, excerpt, body, tags });

const kb: TemplateExtras['kb'] = [
  {
    name: 'Cloud vs. self-hosting',
    description: 'Learn the difference and choose the right option for you.',
    articles: [
      article(
        'Cloud or self-hosting – which is right for me?',
        'Use HyperLevel as a hosted cloud service or run it yourself. The features are the same, but the work is different.',
        `## In short\n\n- **Cloud:** We manage servers, updates, backups, and email delivery. You pay monthly.\n- **Self-hosting:** You run HyperLevel on your own server with Docker. The software is open source (AGPL) and free; you manage the server, maintenance, and backups.\n\n## When should I choose the cloud?\n\nWhen you want to focus on your business instead of managing servers.\n\n## When should I self-host?\n\nWhen you have server experience or your data must stay on your own infrastructure.\n\n## Switching\n\nYou can switch at any time. The data export includes everything.`,
        ['cloud', 'self-hosting'],
      ),
    ],
  },
  {
    name: 'Pricing & plans',
    description: 'Plans, trials, and cancellations.',
    articles: [
      article(
        'How much does HyperLevel cost?',
        'Solo €49.99, Team & Company €99.99, and Agency €199 per month. Self-hosting is free.',
        `| Plan | Monthly price | For |\n| --- | --- | --- |\n| Solo | €49.99 | Independent professionals |\n| Team & Company | €99.99 | Teams and small businesses |\n| Agency | €199 | Agencies with client sub-accounts |\n| Self-hosted | €0 | Self-hosters |\n\nBefore publishing, confirm whether prices include tax, the annual discount, and cancellation terms against your pricing page.\n\n## Trial\n\n14 days free, no credit card required. You decide what to do afterward.`,
        ['preise'],
      ),
    ],
  },
  {
    name: 'Migration',
    description: 'Move from HighLevel, HubSpot, and other tools.',
    articles: [
      article(
        'Migrate from HighLevel',
        'Import contacts, pipelines, appointments, and more with a preview, then review the imported data.',
        `## How to migrate\n\n1. In HyperLevel, open **Migration** and choose HighLevel.\n2. Enter the API key for your HighLevel sub-account.\n3. Review the preview and field mapping, then start the migration. You can undo a migration.\n\n## Review after migration\n\n- Workflows arrive as drafts and should be tested before activation.\n- Reconnect domains and email delivery.\n- Consent records that could not be verified in HighLevel cannot be verified here either.\n\nNeed help migrating? Contact us through the support form.`,
        ['umzug', 'highlevel'],
      ),
    ],
  },
  {
    name: 'Privacy',
    description: 'GDPR, data processing agreements, and where your data is stored.',
    articles: [
      article(
        'GDPR & data processing agreements',
        'Where your data is stored, how to request a data processing agreement, and what HyperLevel records.',
        `## Where is my data stored?\n\nCloud: on EU servers (add the specific provider and location here). Self-hosting: on the infrastructure you operate.\n\n## Data processing agreement\n\nFor the cloud service, we enter into a data processing agreement under Article 28 of the GDPR. You receive it when you subscribe or can request it through the support form.\n\n## What the app provides\n\nDouble opt-in records, a consent log, contact-level data export and deletion, retention periods, and a log of changes.\n\n*This article is not legal advice.*`,
        ['dsgvo', 'avv'],
      ),
    ],
  },
];

const PIPE = `pipeline:${pipelines[0].name}`;
const kpi = (title: string, query: Record<string, any>, fixed = false) => ({ title, w: 3, h: 2, config: { viz: 'kpi', query: { compare: !fixed, ...query }, ...(fixed ? { fixed_range: true } : {}) } });
const chart = (title: string, viz: string, query: Record<string, any>, fixed = false, w = 6) => ({ title, w, h: 4, config: { viz, query, ...(fixed ? { fixed_range: true } : {}) } });

const dashboards: TemplateExtras['dashboards'] = [
  {
    name: 'CEO dashboard (SaaS)',
    range: 'last_30_days',
    widgets: [
      kpi('MRR', { source: 'subscriptions', measures: ['calc:mrr'], range: 'all' }, true),
      kpi('ARR', { source: 'subscriptions', measures: ['calc:arr'], range: 'all' }, true),
      kpi("Active subscriptions", { source: 'subscriptions', measures: ['calc:active_count'], range: 'all' }, true),
      kpi('Active trials', { source: 'contacts', measures: ['count'], filters: [{ field: 'tags', op: 'has', value: TAG.trial }], range: 'all' }, true),
      kpi("Lead → customer", { source: 'contacts', measures: ['calc:customer_rate'] }),
      kpi("New leads", { source: 'contacts', measures: ['count'] }),
      kpi('Cancellations', { source: 'opportunities', measures: ['count'], filters: [{ field: 'pipeline', op: 'eq', value: PIPE }, { field: 'stage', op: 'eq', value: STAGE.churn }], date_field: 'stage_changed_at' }),
      kpi('Support SLA rate', { source: 'tickets', measures: ['calc:sla_rate'] }),
      chart('Customer lifecycle', 'funnel', { source: 'opportunities', measures: ['count'], group_by: ['stage'], filters: [{ field: 'pipeline', op: 'eq', value: PIPE }], range: 'all' }, true),
      chart("Leads per source", 'hbar', { source: 'contacts', measures: ['count'], group_by: ['source'], limit: 10 }),
      chart("MRR per interval", 'donut', { source: 'subscriptions', measures: ['calc:mrr'], group_by: ['interval'], range: 'all' }, true),
      chart('Support: first response and resolution', 'table', { source: 'tickets', measures: ['count', 'calc:avg_first_response', 'calc:avg_resolution', 'calc:sla_rate'], group_by: ['category'] }),
    ],
  },
];

const weekly = (weekday: number) => ({ freq: 'weekly', interval: 1, weekdays: [weekday], mode: 'due', end: { type: 'never' } });
const routines: TemplateExtras['routines'] = {
  project: 'CEO routines',
  description: 'Recurring tasks from docs/company-playbook.md: daily, weekly, monthly, quarterly, and yearly.',
  tasks: [
    { title: 'Morning review (15 min): inbox, SLA tickets, tasks, trials', description: 'Order: tickets nearing SLA → new messages → tasks due today → trials at days 3, 7, or 12 today.', due_in_days: 1, recurrence: { freq: 'daily', interval: 1, mode: 'due', end: { type: 'never' } } },
    { title: 'Weekly review (30 min) with the CEO dashboard', description: 'Review MRR, trials, lead-to-customer conversion, cancellations, and SLA rate. Record three decisions for the week.', due_in_days: 1, recurrence: weekly(1) },
    { title: 'Roadmap review: feature requests', description: 'Review contacts tagged roadmap:request and Feature request submissions, choose the top three, and send replies.', due_in_days: 4, recurrence: weekly(5) },
    { title: 'Month-end close: invoices, reminders, DATEV export, metrics', description: 'Review open invoices and reminder stages, check that receipts are complete, export records for accounting, and add monthly metrics to the wiki.', due_in_days: 3, recurrence: { freq: 'monthly', interval: 1, day_of_month: 3, mode: 'due', end: { type: 'never' } } },
    { title: 'Quarterly review: pricing, channels, goals, permissions', description: 'Update the profit calculator with actual figures, compare channels by cost per customer, set goals for next quarter, and review team permissions and API keys.', due_in_days: 30, recurrence: { freq: 'monthly', interval: 3, mode: 'due', end: { type: 'never' } } },
    { title: 'Annual review: financial close, data processing agreements, retention, insurance', description: 'Send documents to accounting, review data processing agreements and deletion deadlines, and update privacy documentation.', due_in_days: 60, recurrence: { freq: 'yearly', interval: 1, mode: 'due', end: { type: 'never' } } },
  ],
};

const helpdesk: TemplateExtras['helpdesk'] = {
  categories: ['Technical issue', 'Billing & plan', 'Migration', 'Self-hosting', 'Privacy', 'Feature request'],
  auto_reply: { enabled: true, subject: `${HQ_MAILS.supportReceived.subject} [Ticket #{{ticket.number}}]`, body: HQ_MAILS.supportReceived.body },
  help_center: { title: 'Help Center', intro: 'How can we help? Find answers about cloud, self-hosting, pricing, migration, and privacy.' },
};

export const HQ_TEMPLATE: BuiltinTemplate = {
  id: 'saas-hq',
  name: 'Software & SaaS Company (HQ)',
  description:
    'For a small software company that runs itself with the app: customer lifecycle (waitlist → trial → customer → cancelled), agency partners and press, forms with double opt-in, onboarding and win-back workflows, support SLAs and a Help Center, community, CEO dashboard, and recurring routines.',
  snapshot: { version: 1, custom_fields, tags, pipelines, calendars: [], forms, funnels: [], workflows, templates, products, community_groups },
  extras: { helpdesk, kb, dashboards, routines },
};
