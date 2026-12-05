import { createHmac } from 'node:crypto';
import type { AppEvent } from '../core/events.js';
import { sha256 } from '../core/util.js';

/**
 * REST hooks (Zapier/Make/n8n "instant triggers"): the catalogue of triggers and actions, how an
 * app event becomes a payload, filters, retry timing and the signature. Pure – the module does I/O.
 */

export type FilterKey = 'tag' | 'pipeline_id' | 'stage_id' | 'form_id' | 'calendar_id' | 'product_id' | 'channel' | 'events';

export interface HookTrigger {
  key: string;
  label: string;
  description: string;
  /** App event types that feed this trigger ('*' = every event). */
  events: string[];
  /** Extra condition on the event data (e.g. status won). */
  when?: (data: Record<string, any>) => boolean;
  filters: FilterKey[];
  /** Example of `data` for the sample endpoint when nothing has happened yet. */
  sample: Record<string, any>;
}

export const FILTER_LABELS: Record<FilterKey, string> = {
  tag: 'Only this tag',
  pipeline_id: 'Only this pipeline (ID)',
  stage_id: 'Only this stage (ID)',
  form_id: 'Only this form (ID)',
  calendar_id: 'Only this calendar (ID)',
  product_id: 'Only this product (ID)',
  channel: 'Only this channel (email, sms, chat, whatsapp, messenger, instagram)',
  events: 'Only these events (list; empty means all)',
};

const SAMPLE_OPP = { id: 'opp_123', name: 'Website-Relaunch', value: 4500, status: 'open', pipeline_id: 'pip_1', stage_id: 'stg_2' };
const SAMPLE_APPT = { id: 'apt_123', title: "Discovery call", start_at: '2026-10-06T09:00:00.000Z', end_at: '2026-10-06T09:30:00.000Z', status: 'confirmed', calendar_id: 'cal_1' };

export const HOOK_TRIGGERS: HookTrigger[] = [
  { key: 'contact.created', label: "New contact", description: 'A contact was created through a form, API, import, chat, or another source.', events: ['contact.created'], filters: [], sample: {} },
  { key: 'contact.updated', label: "Contact updated", description: 'One or more contact fields changed.', events: ['contact.updated'], filters: [], sample: { changed: ['phone'] } },
  { key: 'contact.tagged', label: "Tag added", description: 'A tag was added to a contact.', events: ['contact.tag_added'], filters: ['tag'], sample: { tag: 'lead' } },
  { key: 'opportunity.created', label: "New opportunity", description: 'A deal was created.', events: ['opportunity.created'], filters: ['pipeline_id'], sample: { opportunity: SAMPLE_OPP, pipelineId: 'pip_1', stageId: 'stg_1' } },
  { key: 'opportunity.stage_changed', label: "Pipeline stage changed", description: 'A deal moved to another stage.', events: ['opportunity.stage_changed'], filters: ['pipeline_id', 'stage_id'], sample: { opportunity: SAMPLE_OPP, fromStageId: 'stg_1', stageId: 'stg_2', pipelineId: 'pip_1' } },
  { key: 'opportunity.won', label: "Deal won", description: 'A deal was marked as won.', events: ['opportunity.status_changed'], when: (d) => d.status === 'won', filters: ['pipeline_id'], sample: { opportunity: { ...SAMPLE_OPP, status: 'won' }, status: 'won', pipelineId: 'pip_1' } },
  { key: 'opportunity.lost', label: "Deal lost", description: 'A deal was marked as lost.', events: ['opportunity.status_changed'], when: (d) => d.status === 'lost', filters: ['pipeline_id'], sample: { opportunity: { ...SAMPLE_OPP, status: 'lost' }, status: 'lost', pipelineId: 'pip_1' } },
  { key: 'form.submitted', label: 'Form submitted', description: 'A form or survey was submitted.', events: ['form.submitted'], filters: ['form_id'], sample: { formId: 'frm_1', answers: { email: 'anna@example.com', message: 'Please call me back' } } },
  { key: 'appointment.booked', label: 'Appointment booked', description: 'An appointment was booked.', events: ['appointment.booked'], filters: ['calendar_id'], sample: { appointment: SAMPLE_APPT, calendarId: 'cal_1' } },
  { key: 'appointment.cancelled', label: "Appointment cancelled", description: 'An appointment was cancelled, including through Google or Outlook.', events: ['appointment.status_changed'], when: (d) => d.status === 'cancelled', filters: ['calendar_id'], sample: { appointment: { ...SAMPLE_APPT, status: 'cancelled' }, status: 'cancelled', calendarId: 'cal_1' } },
  { key: 'invoice.paid', label: "Invoice paid", description: 'An invoice was paid manually or through Stripe.', events: ['invoice.paid'], filters: [], sample: { invoice: { id: 'inv_1', number: 'INV-1001', total_cents: 119000, currency: 'EUR', status: 'paid' } } },
  { key: 'product.purchased', label: "Product purchased", description: 'A product was paid for through a purchase link.', events: ['product.purchased'], filters: ['product_id'], sample: { productId: 'prd_1', product: { id: 'prd_1', name: 'Online course' }, invoiceId: 'inv_1', amount_cents: 19900, currency: 'EUR' } },
  { key: 'task.completed', label: "Task completed", description: 'A task was marked as complete.', events: ['task.completed'], filters: [], sample: { task: { id: 'tsk_1', title: 'Follow up on quote', done: 1, completed_at: '2026-10-04T10:00:00.000Z' } } },
  { key: 'message.inbound', label: "Message received", description: 'An email, SMS, chat, or WhatsApp message was received.', events: ['message.inbound'], filters: ['channel'], sample: { message: { id: 'msg_1', channel: 'email', subject: 'Inquiry', body: 'Hello, I have a question …' } } },
  { key: 'call.missed', label: "Call missed", description: 'An incoming call was not answered.', events: ['call.missed'], filters: [], sample: { callId: 'call_1', direction: 'in', status: 'missed', from: '+4915112345678', to: '+4930123456' } },
  { key: 'review.received', label: "Review received", description: 'A review arrived through a request, Google, or another platform such as Trustpilot.', events: ['review.received', 'google_review.received'], filters: [], sample: { rating: 5, comment: 'Great service!' } },
  { key: 'any', label: 'Any event', description: 'Any event in the sub-account, optionally limited to a list of event types.', events: ['*'], filters: ['events'], sample: {} },
];

export const triggerByKey = (key: string) => HOOK_TRIGGERS.find((t) => t.key === key);

/** Trigger keys an app event feeds (before subscription filters). */
export function triggersForEvent(e: Pick<AppEvent, 'type' | 'data'>): HookTrigger[] {
  return HOOK_TRIGGERS.filter((t) => (t.events.includes('*') || t.events.includes(e.type)) && (!t.when || t.when(e.data ?? {})));
}

/** Cleans the filters of a subscription to the ones its trigger supports. */
export function cleanFilters(trigger: HookTrigger, input: Record<string, any> = {}): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of trigger.filters) {
    const v = input[k];
    if (v === undefined || v === null || v === '') continue;
    if (k === 'events') {
      const list = (Array.isArray(v) ? v : String(v).split(',')).map((s) => String(s).trim()).filter((s) => /^[a-z_]+\.[a-z_.]+$/.test(s));
      if (list.length) out.events = list.slice(0, 50);
    } else out[k] = String(v).trim().slice(0, 200);
  }
  return out;
}

export function filtersMatch(filters: Record<string, any>, e: Pick<AppEvent, 'type' | 'data'>): boolean {
  const d = e.data ?? {};
  for (const [k, v] of Object.entries(filters ?? {})) {
    if (v === undefined || v === null || v === '') continue;
    switch (k as FilterKey) {
      case 'tag':
        if (d.tag !== v) return false;
        break;
      case 'pipeline_id':
        if ((d.pipelineId ?? d.opportunity?.pipeline_id) !== v) return false;
        break;
      case 'stage_id':
        if ((d.stageId ?? d.opportunity?.stage_id) !== v) return false;
        break;
      case 'form_id':
        if (d.formId !== v) return false;
        break;
      case 'calendar_id':
        if ((d.calendarId ?? d.appointment?.calendar_id) !== v) return false;
        break;
      case 'product_id':
        if (d.productId !== v) return false;
        break;
      case 'channel':
        if ((d.message?.channel ?? d.channel) !== v) return false;
        break;
      case 'events':
        if (Array.isArray(v) && v.length && !v.includes(e.type)) return false;
        break;
    }
  }
  return true;
}

const MAX_DATA_BYTES = 200_000;

/** The JSON a subscriber receives: flat top level (Zapier/Make map these fields), the raw event under `data`. */
export function buildPayload(triggerKey: string, e: AppEvent, eventId: string, contact?: Record<string, any> | null) {
  const { contact: _c, ...rest } = e.data ?? {};
  let data: Record<string, any> = rest;
  let truncated = false;
  if (JSON.stringify(rest).length > MAX_DATA_BYTES) {
    data = {};
    truncated = true;
  }
  return {
    id: eventId,
    event: triggerKey,
    type: e.type,
    location_id: e.locationId,
    occurred_at: e.at,
    contact_id: e.data?.contactId ?? null,
    contact: contact ?? null,
    data,
    ...(truncated ? { data_truncated: true } : {}),
  };
}

export const SAMPLE_CONTACT = {
  id: 'con_123',
  first_name: 'Anna',
  last_name: 'Beispiel',
  email: 'anna@example.com',
  phone: '+4915112345678',
  company: 'Beispiel GmbH',
  city: 'Berlin',
  country: 'DE',
  tags: ['lead'],
  custom: { budget: '5000' },
  source: 'Formular',
  created_at: '2026-10-04T09:00:00.000Z',
  updated_at: '2026-10-04T09:00:00.000Z',
};

/** A made-up payload for setup screens (Zapier "test trigger", Make "sample"). */
export function staticSample(trigger: HookTrigger, locationId: string) {
  return {
    id: `sample_${trigger.key.replace(/\W/g, '_')}`,
    event: trigger.key,
    type: trigger.events[0] === '*' ? 'contact.created' : trigger.events[0],
    location_id: locationId,
    occurred_at: '2026-10-04T09:00:00.000Z',
    contact_id: SAMPLE_CONTACT.id,
    contact: SAMPLE_CONTACT,
    data: { contactId: SAMPLE_CONTACT.id, ...trigger.sample },
    sample: true,
  };
}

/** Delays before attempt 2, 3, … (attempt 1 is immediate). */
export const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 3600_000, 6 * 3600_000];
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;
/** After this many 410 Gone answers in a row the subscription is switched off. */
export const GONE_LIMIT = 3;

export function retryDelayMs(attemptsDone: number): number | null {
  return attemptsDone >= MAX_ATTEMPTS ? null : RETRY_DELAYS_MS[Math.max(0, attemptsDone - 1)];
}

/** Network errors (0), timeouts, rate limits and server errors are worth another try; other 4xx are not. */
export const shouldRetry = (status: number) => status === 0 || status === 408 || status === 429 || status >= 500;

/** Same scheme as the outgoing webhooks: hex sha256(secret + body) in x-pghl-signature (kept for existing receivers). */
export const signBody = (secret: string, body: string) => sha256(secret + body);
/** Preferred: `sha256=<hex HMAC-SHA256(secret, body)>` in x-pghl-signature-256 (no length-extension, standard tooling). */
export const hmacSignature = (secret: string, body: string) => `sha256=${createHmac('sha256', secret).update(body, 'utf8').digest('hex')}`;

export type HookSource = 'zapier' | 'make' | 'n8n' | 'api';
export const HOOK_SOURCES: HookSource[] = ['zapier', 'make', 'n8n', 'api'];

export function detectSource(url: string, userAgent = '', explicit?: unknown): HookSource {
  if (typeof explicit === 'string' && (HOOK_SOURCES as string[]).includes(explicit)) return explicit as HookSource;
  let host = '';
  let path = '';
  try {
    const u = new URL(url);
    host = u.hostname.toLowerCase();
    path = u.pathname;
  } catch {
    /* validated elsewhere */
  }
  const ua = userAgent.toLowerCase();
  if (host.endsWith('zapier.com') || ua.includes('zapier')) return 'zapier';
  if (host.endsWith('make.com') || host.endsWith('integromat.com') || ua.includes('make.com') || ua.includes('integromat')) return 'make';
  if (host.includes('n8n') || ua.includes('n8n') || /\/webhook(-test)?\//.test(path)) return 'n8n';
  return 'api';
}

// --- actions ------------------------------------------------------------------------

export interface HookField {
  key: string;
  label: string;
  type: 'string' | 'text' | 'number' | 'boolean' | 'datetime' | 'array' | 'object';
  required?: boolean;
  help?: string;
  choices?: string[];
}

export interface HookAction {
  key: string;
  label: string;
  description: string;
  fields: HookField[];
}

const WHO: HookField[] = [
  { key: 'contact_id', label: 'Contact ID', type: 'string', help: 'Or provide an email address or phone number' },
  { key: 'email', label: 'Email', type: 'string' },
  { key: 'phone', label: "Phone", type: 'string' },
];
const CONTACT_FIELDS: HookField[] = [
  { key: 'first_name', label: "First name", type: 'string' },
  { key: 'last_name', label: "Last name", type: 'string' },
  { key: 'company', label: "Company", type: 'string' },
  { key: 'address', label: "Address", type: 'string' },
  { key: 'city', label: 'City', type: 'string' },
  { key: 'postal_code', label: "Postcode", type: 'string' },
  { key: 'country', label: "Country", type: 'string' },
  { key: 'website', label: 'Website', type: 'string' },
  { key: 'source', label: "Source", type: 'string' },
  { key: 'tags', label: 'Tags', type: 'array', help: 'A list or comma-separated values' },
  { key: 'custom', label: "Custom fields", type: 'object', help: 'Object of { field_key: value } pairs' },
];

export const HOOK_ACTIONS: HookAction[] = [
  { key: 'create_contact', label: 'Create or update contact', description: 'Create a contact, or update the existing contact when the email address or phone number already exists.', fields: [WHO[1], WHO[2], ...CONTACT_FIELDS] },
  { key: 'update_contact', label: 'Update contact', description: 'Update an existing contact found by ID, email address, or phone number.', fields: [...WHO, { key: 'new_email', label: 'New email', type: 'string' }, ...CONTACT_FIELDS] },
  { key: 'add_tag', label: "Add tag", description: 'Add tags; create the contact if it does not exist and an email address is provided.', fields: [...WHO, { key: 'tags', label: 'Tags', type: 'array', required: true }] },
  { key: 'remove_tag', label: "Remove tag", description: 'Remove tags from a contact.', fields: [...WHO, { key: 'tags', label: 'Tags', type: 'array', required: true }] },
  {
    key: 'create_opportunity',
    label: "Create opportunity",
    description: 'Create a deal. Specify a pipeline and stage by ID or name; defaults to the first pipeline and stage.',
    fields: [...WHO, { key: 'first_name', label: 'First name (if new)', type: 'string' }, { key: 'last_name', label: 'Last name (if new)', type: 'string' }, { key: 'pipeline', label: 'Pipeline (ID or name)', type: 'string' }, { key: 'stage', label: 'Stage (ID or name)', type: 'string' }, { key: 'name', label: 'Name', type: 'string' }, { key: 'value', label: "Value", type: 'number' }, { key: 'currency', label: 'Currency (EUR, USD, etc.)', type: 'string' }, { key: 'expected_close_date', label: 'Expected close date (YYYY-MM-DD)', type: 'string' }, { key: 'status', label: 'Status', type: 'string', choices: ['open', 'won', 'lost', 'abandoned'] }, { key: 'lost_reason', label: 'Reason for loss (required when lost)', type: 'string' }],
  },
  { key: 'move_stage', label: "Move opportunity", description: 'Set a deal stage and/or status. A reason is required when marking it as lost.', fields: [{ key: 'opportunity_id', label: 'Opportunity ID', type: 'string', required: true }, { key: 'stage', label: 'Stage (ID or name)', type: 'string' }, { key: 'status', label: 'Status', type: 'string', choices: ['open', 'won', 'lost', 'abandoned'] }, { key: 'lost_reason', label: 'Reason for loss (required when lost)', type: 'string' }, { key: 'expected_close_date', label: 'Expected close date (YYYY-MM-DD)', type: 'string' }] },
  { key: 'create_task', label: 'Create task', description: 'Create a task, optionally for a contact.', fields: [...WHO, { key: 'title', label: "Title", type: 'string', required: true }, { key: 'description', label: "Description", type: 'text' }, { key: 'due_at', label: "Due on", type: 'datetime' }] },
  { key: 'add_note', label: "Add note", description: 'Add a note to a contact; create the contact if it does not exist and an email address is provided.', fields: [...WHO, { key: 'body', label: "Note", type: 'text', required: true }] },
  { key: 'send_message', label: 'Send message', description: 'Send an email, SMS, chat, or WhatsApp message to a contact.', fields: [...WHO, { key: 'channel', label: "Channel", type: 'string', choices: ['email', 'sms', 'chat', 'whatsapp', 'messenger', 'instagram'] }, { key: 'subject', label: 'Subject (email)', type: 'string' }, { key: 'body', label: 'Message', type: 'text', required: true }] },
  {
    key: 'create_invoice_draft',
    label: "Create draft invoice",
    description: 'Create an invoice draft without sending it.',
    fields: [...WHO, { key: 'title', label: "Title", type: 'string' }, { key: 'items', label: 'Line items', type: 'array', required: true, help: '[{ "name": "Consulting", "qty": 2, "price": 120 }] – price in EUR, or use price_cents' }, { key: 'due_at', label: "Due on", type: 'datetime' }, { key: 'notes', label: "Notes", type: 'text' }, { key: 'currency', label: "Currency", type: 'string' }],
  },
];

export const actionByKey = (key: string) => HOOK_ACTIONS.find((a) => a.key === key);

/** "a, b" or ["a","b"] → ["a","b"]. */
export function toList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (typeof v === 'string') return v.split(',').map((x) => x.trim()).filter(Boolean);
  return [];
}

/** Invoice lines from Zapier/Make: price in euros (or price_cents), qty defaults to 1. */
export function invoiceItems(v: unknown): { name: string; description: string; qty: number; price_cents: number; tax_rate?: number }[] {
  let list: any[] = [];
  if (Array.isArray(v)) list = v;
  else if (typeof v === 'string' && v.trim().startsWith('[')) {
    try {
      list = JSON.parse(v);
    } catch {
      list = [];
    }
  } else if (v && typeof v === 'object') list = [v];
  return list.slice(0, 200).map((it: any) => {
    const cents = it?.price_cents !== undefined ? Number(it.price_cents) : Math.round(Number(String(it?.price ?? 0).replace(',', '.')) * 100);
    return {
      name: String(it?.name ?? it?.title ?? "Item"),
      description: String(it?.description ?? ''),
      qty: Number(it?.qty ?? it?.quantity ?? 1) || 1,
      price_cents: Number.isFinite(cents) ? Math.round(cents) : 0,
      ...(it?.tax_rate !== undefined ? { tax_rate: Number(it.tax_rate) } : {}),
    };
  });
}
