import type { App, Module } from '../core/app.js';
import { parseRows } from '../core/db.js';
import { HttpError, notFound } from '../core/http.js';
import { addDaysYmd, isValidTz, zonedToUtc } from '../core/time.js';
import { id as newId, normalizeEmail, normalizePhone, now } from '../core/util.js';
import { sliceTimer } from '../core/perf.js';
import { VISITOR_COOKIE, verifyVisitor } from '../services/attribution.js';
import { addTags, getContact, upsertContact } from '../services/contacts.js';
import { wallClock } from '../services/formatters.js';
import { daysOverdue, overdueBefore } from '../services/invoice-model.js';
import { processRun, startWorkflow, triggerFiltersPass } from '../services/workflow-engine.js';
import { cronFires, diffContact, dueDays, fieldChangeMatches, fromWallMinute, monthDaysForToday, parseCron, wallMinute, yearOf } from '../services/wfx-triggers.js';
import { registerTriggers, type FieldDef, type TriggerMeta } from '../services/wfx-kit.js';

/**
 * Additional workflow triggers: field changed (old → new), birthday, anniversary, schedule (cron in the sub-account's
 * time zone), form abandoned, page visited, payment failed/refunded, subscription ended, appointment no-show/cancelled/
 * rescheduled/starts soon, conversation unanswered, invoice overdue, custom event (API/MCP/workflow) and
 * more events that already existed but were not offered as triggers. Every trigger also accepts the generic filters
 * (`filters`, `filter_expression`) that the engine checks. Docs: docs/workflow-actions.md#triggers.
 */

const SCAN_EVERY_MS = 55_000;

const F = {
  form: { key: 'form_id', label: 'Form', type: 'form', help: 'Leave blank for any form' } as FieldDef,
  calendar: { key: 'calendar_id', label: 'Calendars', type: 'calendar', help: 'Leave blank for any calendar' } as FieldDef,
  product: { key: 'product_id', label: 'Product', type: 'text', help: 'Product ID; leave blank for any product' } as FieldDef,
  time: { key: 'time', label: "Time", type: 'time', default: '09:00' } as FieldDef,
  tz: { key: 'tz', label: 'Time zone', type: 'tz', help: 'Leave blank to use the sub-account time zone' } as FieldDef,
};

const contactSample = { id: 'c1', first_name: 'Erica', last_name: 'Pattern', email: 'erica@example.com', tags: ['lead'], custom: {} };

export const NEW_TRIGGERS: TriggerMeta[] = [
  { type: 'field.changed', label: 'Field changed (old → new)', category: 'contact', summary: 'A contact field or custom field receives a new value.', doc: 'Starts when a field actually changes, whether in the contact, through a form, import, API, or workflow. Leave the field blank to match any field. Use “from” and “to” to match a specific transition (for example, status from “open” to “paid”). The old and new values are {{event.old}} and {{event.new}}; the field name is {{event.field}}. A workflow does not trigger itself through its own changes, and chains are limited to four levels.', fields: [{ key: 'field', label: 'Field', type: 'contact_field', help: 'Leave blank or use * for any field; custom fields use custom.<key>' }, { key: 'from', label: 'Old value (optional)', type: 'text' }, { key: 'to', label: 'New value (optional)', type: 'text' }, { key: 'to_empty', label: 'Only when the field is now empty', type: 'bool' }], sample: { field: 'custom.status', old: 'open', new: 'paid', contact: contactSample }, keywords: 'field changed old new value custom' },
  { type: 'contact.owner_changed', label: 'Owner changed', category: 'contact', summary: 'A contact is assigned to a different owner.', doc: 'Starts whenever the assigned owner changes, for example to send the new owner a task or notification. {{event.old}} and {{event.new}} contain user IDs.', fields: [], sample: { field: 'assigned_to', old: '', new: 'u1', contact: contactSample }, keywords: 'owner assigned reassigned' },
  { type: 'contact.birthday', label: 'Birthday', category: 'time', summary: 'At the contact’s birthday, or X days before or after, at the selected time.', doc: 'Reads the contact’s Birthday field (YYYY-MM-DD or DD.MM.YYYY). A negative offset means days before the birthday; a positive offset means days after. Runs once per contact each year in the sub-account time zone. In non-leap years, February 29 is observed on February 28. {{event.age}} contains the age when the birth year is known. If the server was offline at the scheduled time, it catches up for up to three days, never runs twice, and only applies to contacts and dates eligible while the workflow was active. {{event.late_days}} reports how many days late it ran.', fields: [{ key: 'offset_days', label: 'Days before (−) / after (+)', type: 'number', default: 0 }, F.time, F.tz], sample: { date: '1990-11-02', age: 36, contact: contactSample }, keywords: 'birthday anniversary' },
  { type: 'contact.anniversary', label: 'Anniversary (customer since …)', category: 'time', summary: 'Runs each year on a date anniversary, defaulting to “Contact since”.', doc: 'Date field: Contact created (default), birthday, or a custom date field (custom.<key>). The minimum number of years defaults to 1 so it does not run on the creation date. {{event.years}} contains the number of years. If the server was offline, it catches up for up to three days; {{event.late_days}} reports the delay.', fields: [{ key: 'field', label: 'Date field', type: 'text', default: 'created_at', placeholder: 'created_at  ·  date_of_birth  ·  custom.contract_start' }, { key: 'min_years', label: 'Minimum years', type: 'number', default: 1 }, { key: 'offset_days', label: 'Days before (−) / after (+)', type: 'number', default: 0 }, F.time, F.tz], sample: { years: 2, date: '2024-11-02', contact: contactSample }, keywords: 'anniversary customer since' },
  { type: 'schedule.cron', label: 'Schedule (cron)', category: 'time', summary: 'Runs on a schedule for matching contacts, for example Mondays at 9 a.m.', doc: 'Five fields: minute, hour, day, month, weekday. Examples: “0 9 * * 1-5” (weekdays at 9:00), “*/30 * * * *” (every 30 minutes), “0 8 1 * *” (first day of the month at 8:00), or shortcuts such as @daily. Times use the sub-account time zone (or the selected zone) and adjust for daylight saving: a skipped time runs immediately after the transition, and a repeated time runs only once. Each run processes matching contacts (tags and additional filters), up to the maximum of 5,000. Each contact runs through the workflow once unless re-entry is allowed. Missed runs are caught up for up to 10 minutes when the server was offline.', fields: [{ key: 'cron', label: 'Schedule', type: 'text', default: '0 9 * * 1-5', required: true, placeholder: '0 9 * * 1-5' }, F.tz, { key: 'tags', label: 'Only contacts with all tags', type: 'tags' }, { key: 'any_tags', label: 'Only contacts with any of these tags', type: 'tags' }, { key: 'exclude_tags', label: 'Exclude contacts with these tags', type: 'tags' }, { key: 'max', label: 'Maximum contacts per run', type: 'number', default: 1000 }], sample: { cron: '0 9 * * 1', scheduled_for: '2026-11-02T08:00:00.000Z' }, keywords: 'cron schedule recurring' },
  { type: 'form.abandoned', label: 'Form abandoned', category: 'marketing', summary: 'Someone entered an email address or phone number in a form but did not submit it.', doc: 'When this trigger is used in an active workflow, the form records a name, email, and phone number as soon as they are entered (only these fields). If the form is not submitted within the configured time, the workflow starts for the existing contact or a new contact tagged “formular-abgebrochen”. Contact-created workflows do not run for that new contact. Privacy: use this only if your form discloses this behavior in its notice. Partial submissions are deleted after three days.', fields: [F.form, { key: 'minutes', label: 'Abandoned after … minutes without submission', type: 'number', default: 30 }], sample: { formId: 'f1', form: { id: 'f1', name: 'Contact form' }, partial: { email: 'erica@example.com', first_name: 'Erica' } }, keywords: 'abandoned form cart' },
  { type: 'page.visited', label: 'Page visited', category: 'marketing', summary: 'A known contact visits a funnel or website page.', doc: 'The visitor cookie from attribution identifies the contact (it is set only with consent), usually after an earlier form submission, appointment, or purchase. Filter by funnel, page, or part of the path. Triggers at most once per contact and page every 30 minutes.', fields: [{ key: 'funnel_id', label: 'Funnel', type: 'text', help: 'Funnel ID; leave blank for any funnel' }, { key: 'page_id', label: 'Page', type: 'text', help: 'Page ID; leave blank for any page' }, { key: 'path_contains', label: 'Path contains', type: 'text', placeholder: '/pricing' }], sample: { funnelId: 'fn1', pageId: 'p1', page: { name: 'Pricing', path: '/pricing' }, url: '/p/my-funnel/pricing' }, keywords: 'page visit website funnel tracking' },
  { type: 'payment.failed', label: 'Payment failed', category: 'payments', summary: 'A Stripe payment or subscription renewal fails.', doc: 'Sent by Stripe. Enable the checkout.session.async_payment_failed and invoice.payment_failed webhook events in Stripe. Useful for a payment reminder or update email. {{event.amount_cents}}, {{event.reason}}, and (for subscriptions) {{event.attempt}} are available.', fields: [F.product], sample: { amount_cents: 4900, currency: 'EUR', reason: 'card_declined', attempt: 1, productId: 'p1' }, keywords: 'payment failed stripe subscription reminder' },
  { type: 'payment.refunded', label: 'Payment refunded', category: 'payments', summary: 'A Stripe payment is fully or partially refunded.', doc: 'Stripe webhook event charge.refunded. “Full refunds only” excludes partial refunds. {{event.amount_cents}} contains the refunded amount.', fields: [F.product, { key: 'full_only', label: 'Full refunds only', type: 'bool' }], sample: { amount_cents: 4900, currency: 'EUR', full: true, productId: 'p1' }, keywords: 'refund refunded' },
  { type: 'product.subscription_ended', label: 'Subscription cancelled / ended', category: 'payments', summary: 'A Stripe subscription ends because it was cancelled or too many payments failed.', doc: 'Stripe webhook event customer.subscription.deleted. The purchase link (tag and course access) has already been removed. Use this trigger to send a win-back email, for example.', fields: [F.product], sample: { productId: 'p1', subscription: 'sub_123' }, keywords: 'subscription cancelled ended churn' },
  { type: 'appointment.noshow', label: 'Appointment no-show', category: 'sales', summary: 'An appointment is marked as a no-show.', doc: 'Shortcut for the “appointment status changed → no-show” trigger, with a calendar filter. {{appointment.*}} is available.', fields: [F.calendar], sample: { status: 'noshow', calendarId: 'k1', appointment: { id: 'a1', title: 'Discovery call', start_at: '2026-11-02T09:00:00.000Z' } }, keywords: 'noshow no-show' },
  { type: 'appointment.cancelled', label: 'Appointment cancelled', category: 'sales', summary: 'An appointment is cancelled by the contact or team.', doc: 'Shortcut for the “appointment status changed → cancelled” trigger, with a calendar filter.', fields: [F.calendar], sample: { status: 'cancelled', calendarId: 'k1', appointment: { id: 'a1', title: 'Discovery call' } }, keywords: 'cancelled appointment' },
  { type: 'appointment.rescheduled', label: 'Appointment rescheduled', category: 'sales', summary: 'An appointment is moved to a new time.', doc: '{{event.previousStart}} is the original start time, and {{appointment.start_at}} is the new time.', fields: [F.calendar], sample: { previousStart: '2026-11-02T09:00:00.000Z', calendarId: 'k1', appointment: { id: 'a1', title: 'Discovery call', start_at: '2026-11-03T09:00:00.000Z' } }, keywords: 'rescheduled appointment' },
  { type: 'appointment.starts_soon', label: 'Appointment starts soon', category: 'sales', summary: 'Runs X minutes before a confirmed appointment for custom reminders.', doc: 'Runs once per appointment when its start time is within the configured number of minutes (default 60). Complements the built-in appointment reminder, for example with SMS or WhatsApp.', fields: [F.calendar, { key: 'minutes_before', label: 'Minutes before start', type: 'number', default: 60 }], sample: { minutesToStart: 58, calendarId: 'k1', appointment: { id: 'a1', title: 'Discovery call', start_at: '2026-11-02T09:00:00.000Z' } }, keywords: 'reminder appointment starts soon' },
  { type: 'task.overdue', label: 'Task overdue', category: 'sales', summary: 'A task linked to a contact is not completed on time.', doc: 'Sent by project management once per task and due date when the task remains open past its deadline. Deadlines without a time count from the following day. Only tasks linked to a contact start the workflow. {{event.task.title}} is the task title; {{event.projectId}} is the project. Typical follow-up: remind or escalate to the owner.', fields: [], sample: { task: { id: 't1', title: 'Follow up on quote', due_at: '2026-11-02T09:00:00.000Z', assigned_to: 'u1' }, projectId: 'p1' }, keywords: 'task overdue deadline project' },
  { type: 'conversation.unanswered', label: 'Message unanswered', category: 'messages', summary: 'An incoming message has not received a reply for X minutes.', doc: 'Checks whether the latest message in a conversation came from the contact and no one has replied within the configured time (default 60 minutes). Runs once per message. Conversations older than seven days are ignored. Typical follow-up: remind the team or send a “we will get back to you” message.', fields: [{ key: 'minutes', label: 'Unanswered for … minutes', type: 'number', default: 60 }, { key: 'channel', label: 'Channel', type: 'select', options: [['', 'Any'], ['email', 'Email'], ['sms', 'SMS'], ['chat', 'Live chat'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram']] }], sample: { minutes: 65, message: { id: 'm1', channel: 'email', subject: 'Question', body: 'Hello, do you have a moment?' }, conversationId: 'cv1' }, keywords: 'unanswered response time sla' },
  { type: 'invoice.overdue', label: 'Invoice overdue', category: 'payments', summary: 'A sent invoice is X days past its due date.', doc: 'Runs once per invoice if it remains unpaid and is past its due date by the configured number of days (default 1). It uses calendar days in the sub-account time zone; 1 means starting the day after the due date, regardless of time. {{event.invoice.number}} and {{event.invoice.total_cents}} are available for reminders and multi-step dunning workflows.', fields: [{ key: 'days_overdue', label: 'Days past due', type: 'number', default: 1 }], sample: { invoice: { id: 'i1', number: 'INV-1001', total_cents: 11900, currency: 'EUR', due_at: '2026-10-20T00:00:00.000Z' }, daysOverdue: 3 }, keywords: 'invoice overdue payment reminder dunning' },
  { type: 'event.custom', label: 'Custom event', category: 'system', summary: 'A custom event from the API, MCP, Zapier/Make, or another workflow.', doc: 'Trigger with POST /api/custom-events {name, contact_id|email|phone, data}, the MCP tool ghl_emit_event, or the “Emit custom event” workflow step. Leave the name blank to match any event. Data is available under {{event.<field>}}.', fields: [{ key: 'name', label: 'Event name', type: 'text', placeholder: 'order_shipped' }], sample: { name: 'order_shipped', data: { order_number: 'B-4711', total: 129 }, order_number: 'B-4711', total: 129 }, keywords: 'custom event api webhook mcp' },
  { type: 'invoice.created', label: 'Recurring invoice created', category: 'payments', summary: 'A subscription or recurring invoice is created automatically.', doc: 'Runs when a recurring invoice reaches its next billing date. {{event.invoice.*}} is available.', fields: [], sample: { recurring: true, invoice: { id: 'i2', number: 'INV-1002', total_cents: 4900 } }, keywords: 'invoice recurring subscription created' },
  { type: 'estimate.accepted', label: 'Quote accepted', category: 'payments', summary: 'A contact accepts a quote.', doc: 'Runs when the contact clicks “Accept” in the quote link. {{event.invoice.*}} contains the quote.', fields: [], sample: { invoice: { id: 'a2', number: 'Q-1001', total_cents: 250000 } }, keywords: 'quote estimate accepted' },
  { type: 'csat.received', label: 'Satisfaction rated (CSAT)', category: 'service', summary: 'A customer rates the support they received for a ticket.', doc: '{{event.score}} is 1–5 and {{event.comment}} contains the response. Use an additional filter such as “event.score less than 3” to create a callback task.', fields: [], sample: { score: 2, comment: 'It took too long', ticketId: 't1' }, keywords: 'csat satisfaction survey ticket' },
  { type: 'nps.received', label: 'NPS response received', category: 'service', summary: 'A contact responds to an NPS survey.', doc: '{{event.score}} is 0–10 and {{event.comment}} contains the response. Use additional filters to separate promoters and detractors.', fields: [], sample: { score: 9, comment: 'Would gladly return', campaignId: 'n1' }, keywords: 'nps net promoter score survey' },
  { type: 'ads.lead', label: 'New lead from an ad (Meta Lead Ads)', category: 'marketing', summary: 'A lead from a Facebook or Instagram instant form is added as a contact.', doc: 'Sent by Ads Manager (Marketing → Ads) when a lead is imported. Filter by form, campaign, and platform; leave blank to match any lead. {{event.campaignName}}, {{event.adName}}, {{event.formName}}, and form answers ({{event.answers}}) are included. {{event.created}} indicates whether the contact is new.', fields: [{ key: 'form_id', label: 'Form ID', type: 'text', help: 'Leave blank for any form' }, { key: 'campaign_id', label: 'Campaign ID', type: 'text', help: 'Leave blank for any campaign' }, { key: 'platform', label: 'Platform', type: 'select', options: [['', 'All'], ['facebook', 'Facebook'], ['instagram', 'Instagram']] }], sample: { created: true, leadgenId: 'l1', platform: 'facebook', formId: 'f1', formName: 'Consultation form', campaignId: 'c1', campaignName: 'Fall promotion', adId: 'a1', adName: 'Ad A', adsetName: 'Audience 1', organic: false, answers: { Name: 'Erica Pattern' }, contact: contactSample }, keywords: 'ad lead meta facebook instagram instant form ads' },
  { type: 'course.access_revoked', label: 'Course access revoked', category: 'content', summary: 'Access to a course ends.', doc: 'Runs when access is revoked manually, by a workflow, or because a subscription ended. Filter by course with the additional filters (event.courseId).', fields: [], sample: { courseId: 'k1', course: { id: 'k1', title: 'Onboarding' } }, keywords: 'course access revoked' },
];

/** Event type → trigger filter (besides the generic `filters`). */
const FILTERS: Record<string, (c: Record<string, any>, d: Record<string, any>) => boolean> = {
  'field.changed': (c, d) => fieldChangeMatches(c, d),
  'event.custom': (c, d) => !String(c.name ?? '').trim() || String(c.name).trim().toLowerCase().replace(/[^a-z0-9_.-]+/g, '_') === d.name,
  'page.visited': (c, d) => (!c.funnel_id || c.funnel_id === d.funnelId) && (!c.page_id || c.page_id === d.pageId) && (!c.path_contains || String(d.url ?? d.page?.path ?? '').includes(String(c.path_contains))),
  'payment.failed': (c, d) => !c.product_id || c.product_id === d.productId,
  'payment.refunded': (c, d) => (!c.product_id || c.product_id === d.productId) && (!c.full_only || d.full === true),
  'product.subscription_ended': (c, d) => !c.product_id || c.product_id === d.productId,
  'appointment.noshow': (c, d) => !c.calendar_id || c.calendar_id === d.calendarId,
  'appointment.cancelled': (c, d) => !c.calendar_id || c.calendar_id === d.calendarId,
  'appointment.rescheduled': (c, d) => !c.calendar_id || c.calendar_id === d.calendarId,
};

const flowsOf = (app: App, type: string): any[] => parseRows(app.db.all(`SELECT * FROM workflows WHERE status = 'active' AND json_extract(trigger, '$.type') = ?`, type), ['steps', 'trigger', 'settings']);

export const wfxTriggersModule: Module = {
  name: 'wfx-triggers',
  migrations: [
    [
      '001-init',
      `
      CREATE TABLE wfx_fired (kind TEXT NOT NULL, key TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (kind, key));
      CREATE INDEX wfx_fired_at ON wfx_fired(at);
      CREATE TABLE wfx_cron (
        workflow_id TEXT PRIMARY KEY REFERENCES workflows(id) ON DELETE CASCADE,
        last_wall INTEGER NOT NULL, pending TEXT, updated_at TEXT NOT NULL
      );
      CREATE TABLE wfx_form_partials (
        id TEXT PRIMARY KEY, location_id TEXT NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
        form_id TEXT NOT NULL REFERENCES forms(id) ON DELETE CASCADE, key TEXT NOT NULL,
        data TEXT NOT NULL, page TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open',
        started_at TEXT NOT NULL, last_at TEXT NOT NULL, UNIQUE (form_id, key)
      );
      CREATE INDEX wfx_form_partials_open ON wfx_form_partials(status, last_at);
      CREATE INDEX IF NOT EXISTS tasks_open_due ON tasks(done, due_at);
      CREATE INDEX IF NOT EXISTS appointments_status_start ON appointments(status, start_at);
      CREATE INDEX IF NOT EXISTS invoices_status_due ON invoices(status, due_at);
      CREATE INDEX IF NOT EXISTS conversations_loc_last ON conversations(location_id, last_message_at);
      `,
    ],
  ],
  register(app) {
    const { db, router } = app;
    registerTriggers(app, NEW_TRIGGERS);
    app.services.workflowTriggerFilters = { ...(app.services.workflowTriggerFilters ?? {}), ...FILTERS };
    const clock = () => (app.services.wfxNow ? new Date(Number(app.services.wfxNow())) : new Date());
    const tzOf = (loc: string, override?: unknown) => (typeof override === 'string' && override && isValidTz(override) ? override : app.location(loc)?.timezone || 'Europe/Berlin');

    /** Starts one workflow for one contact (filters, re-entry rules and the run included). */
    const fire = async (wf: any, contactId: string, data: Record<string, unknown>): Promise<boolean> => {
      const type = wf.trigger?.type;
      const e = { locationId: wf.location_id, type, data: { contactId, ...data }, at: now() };
      if (!triggerFiltersPass(app, wf.trigger, e)) return false;
      const rid = startWorkflow(app, wf, contactId, e.data);
      if (!rid) return false;
      await processRun(app, rid);
      return true;
    };
    /** Remembers that something fired (one run per record); false when it had fired before. */
    const once = (kind: string, key: string): boolean => db.run('INSERT OR IGNORE INTO wfx_fired (kind, key, at) VALUES (?, ?, ?)', kind, key, now()).changes > 0;

    // --- events derived from existing ones --------------------------------------------------------
    app.events.on('contact.updated', (e) => {
      const prev = e.data.previous;
      const cur = e.data.contact;
      const contactId = e.data.contactId;
      if (!prev || !cur || !contactId) return;
      const changes = diffContact(prev, cur);
      if (!changes.length) return;
      const carry = { ...(e.data.viaWorkflow ? { viaWorkflow: e.data.viaWorkflow } : {}), wfDepth: Number(e.data.wfDepth ?? 0) };
      for (const ch of changes.slice(0, 25)) {
        app.events.emit(e.locationId, 'field.changed', { contactId, contact: cur, field: ch.field, old: ch.old, new: ch.new, ...carry });
        if (ch.field === 'assigned_to') app.events.emit(e.locationId, 'contact.owner_changed', { contactId, contact: cur, field: ch.field, old: ch.old, new: ch.new, ...carry });
      }
    });
    app.events.on('appointment.status_changed', (e) => {
      const derived = e.data.status === 'noshow' ? 'appointment.noshow' : e.data.status === 'cancelled' ? 'appointment.cancelled' : '';
      if (derived && e.data.contactId) app.events.emit(e.locationId, derived, { ...e.data });
    });

    // --- page visited -----------------------------------------------------------------------------
    const seen = new Map<string, number>();
    app.services.pageVisit = [
      ...(app.services.pageVisit ?? []),
      (ctx: any, funnel: any, page: any, html: string) => {
        try {
          const vid = verifyVisitor(app.config.secret, ctx.cookies?.[VISITOR_COOKIE]);
          if (!vid) return html;
          const row = db.get<{ contact_id: string | null }>('SELECT contact_id FROM attribution_visitors WHERE location_id = ? AND visitor_id = ?', funnel.location_id, vid);
          if (!row?.contact_id) return html;
          const k = `${row.contact_id}:${page.id}`;
          if (Date.now() - (seen.get(k) ?? 0) < 30 * 60_000) return html;
          seen.set(k, Date.now());
          if (seen.size > 5000) seen.clear();
          app.events.emit(funnel.location_id, 'page.visited', { contactId: row.contact_id, funnelId: funnel.id, funnel: { id: funnel.id, name: funnel.name }, pageId: page.id, page: { id: page.id, name: page.name, path: page.path ?? page.slug ?? '' }, url: ctx.url?.pathname ?? '' });
        } catch {
          /* tracking must never break a page */
        }
        return html;
      },
    ];

    // --- form abandoned: partial entries -----------------------------------------------------------
    const partialKey = (data: { email?: string; phone?: string }) => (data.email ? `e:${normalizeEmail(data.email)}` : data.phone ? `p:${normalizePhone(data.phone)}` : '');
    const hits = new Map<string, number[]>();
    // Does an active workflow wait for abandoned entries of this form? The form page (forms.ts) only reports them then.
    const listening = (locationId: string, formId: string) => flowsOf(app, 'form.abandoned').some((w) => w.location_id === locationId && (!w.trigger.config?.form_id || w.trigger.config.form_id === formId));
    app.services.formAbandonListening = listening;
    router.post('/api/public/forms/:id/partial', 'public', (ctx) => {
      const list = (hits.get(ctx.ip) ?? []).filter((t) => Date.now() - t < 60_000);
      list.push(Date.now());
      hits.set(ctx.ip, list);
      if (hits.size > 5000) hits.clear();
      if (list.length > 30) throw new HttpError(429, "Too many requests");
      const form = db.get<any>('SELECT id, location_id, name FROM forms WHERE id = ?', ctx.params.id);
      if (!form) throw notFound();
      // Only while a workflow listens: no workflow, nothing is stored.
      if (!listening(form.location_id, form.id)) return { ok: true, tracked: false };
      const b = ctx.body ?? {};
      const email = typeof b.email === 'string' ? normalizeEmail(b.email) : '';
      const phone = typeof b.phone === 'string' ? normalizePhone(b.phone) : '';
      const okEmail = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email);
      const okPhone = phone.replace(/\D/g, '').length >= 7 && phone.length <= 20;
      if (!okEmail && !okPhone) return { ok: true, tracked: false };
      const data: Record<string, string> = {};
      if (okEmail) data.email = email;
      if (okPhone) data.phone = phone;
      for (const k of ['first_name', 'last_name', 'name', 'company']) if (typeof b[k] === 'string' && b[k].trim()) data[k] = b[k].trim().slice(0, 120);
      const key = partialKey(data);
      db.run(
        `INSERT INTO wfx_form_partials (id, location_id, form_id, key, data, page, status, started_at, last_at) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)
         ON CONFLICT(form_id, key) DO UPDATE SET data = excluded.data, page = excluded.page, last_at = excluded.last_at, status = CASE WHEN status = 'fired' THEN 'fired' ELSE 'open' END`,
        newId(),
        form.location_id,
        form.id,
        key,
        JSON.stringify(data),
        typeof b._page === 'string' ? b._page.slice(0, 300) : '',
        clock().toISOString(),
        clock().toISOString(),
      );
      return { ok: true, tracked: true };
    });
    // A submitted form is not abandoned (matched by the contact's e-mail/phone).
    app.events.on('form.submitted', (e) => {
      const c = e.data.contactId ? getContact(app, e.locationId, e.data.contactId) : undefined;
      const keys = [c?.email ? `e:${normalizeEmail(c.email)}` : '', c?.phone ? `p:${normalizePhone(c.phone)}` : ''].filter(Boolean);
      for (const k of keys) db.run(`UPDATE wfx_form_partials SET status = 'submitted' WHERE form_id = ? AND key = ? AND status = 'open'`, e.data.formId, k);
    });

    // --- scheduled scans ----------------------------------------------------------------------------
    const dateScan = async (type: string, at: Date) => {
      for (const wf of flowsOf(app, type)) {
        const c = wf.trigger.config ?? {};
        const tz = tzOf(wf.location_id, c.tz);
        const time = /^\d{2}:\d{2}$/.test(c.time ?? '') ? c.time : '09:00';
        // today once its time has come, and the days the scanner missed (server off) – see dueDays for the rule
        const seen = db.get<{ at: string }>(`SELECT at FROM wfx_fired WHERE kind = 'date-seen' AND key = ?`, wf.id)?.at;
        for (const run of dueDays(at, tz, time, seen, wf.updated_at)) await dateScanDay(type, wf, run.day, run.late);
        db.run(`INSERT INTO wfx_fired (kind, key, at) VALUES ('date-seen', ?, ?) ON CONFLICT(kind, key) DO UPDATE SET at = excluded.at`, wf.id, at.toISOString());
      }
    };
    /** One day of a birthday/anniversary workflow (`today`: the day it runs for; `late`: days it comes late, 0 = on time). */
    const dateScanDay = async (type: string, wf: any, today: string, late: number) => {
      const c = wf.trigger.config ?? {};
      if (!once('date-run', `${wf.id}:${today}`)) return;
      const offset = Math.trunc(Number(c.offset_days) || 0);
      // the day the date itself falls on: today minus the offset (3 days before → the date is 3 days ahead)
      const day = addDaysYmd(today, -offset);
      const mds = monthDaysForToday(day);
      const field = type === 'contact.birthday' ? 'date_of_birth' : String(c.field || 'created_at');
      const key = field.startsWith('custom.') ? field.slice(7) : '';
      if (key ? !/^[\w-]{1,60}$/.test(key) : !['date_of_birth', 'created_at'].includes(field)) return;
      const col = key ? `json_extract(custom, '$.${key}')` : field;
      const isoMd = `substr(${col}, 6, 5)`;
      const deMd = `substr(${col}, 4, 2) || '-' || substr(${col}, 1, 2)`;
      const rows = db.all<any>(
        `SELECT id, created_at, ${key ? `${col} AS d` : `${field} AS d`} FROM contacts WHERE location_id = ? AND COALESCE(${col}, '') != '' AND ((${col} LIKE '____-__-__%' AND ${isoMd} IN (${mds.map(() => '?').join(',')})) OR (${col} LIKE '__.__.____' AND ${deMd} IN (${mds.map(() => '?').join(',')}))) LIMIT 5000`,
        wf.location_id,
        ...mds,
        ...mds,
      );
      // a day caught up late only counts for contacts that existed on it
      const due = late ? zonedToUtc(today, /^\d{2}:\d{2}$/.test(c.time ?? '') ? c.time : '09:00', tzOf(wf.location_id, c.tz)).toISOString() : '';
      const pause = sliceTimer(40);
      for (const r of rows) {
        if (late && String(r.created_at) > due) continue;
        const born = yearOf(r.d);
        const years = born ? Number(day.slice(0, 4)) - born : null;
        if (type === 'contact.anniversary' && (years === null || years < Math.max(0, Number(c.min_years ?? 1)))) continue;
        if (type === 'contact.birthday' && years !== null && (years < 0 || years > 130)) continue;
        if (!once(`${type}`, `${wf.id}:${r.id}:${day.slice(0, 4)}`)) continue;
        // every year the same contact runs through again
        await fire({ ...wf, settings: { ...wf.settings, allow_reentry: true } }, r.id, { date: String(r.d).slice(0, 10), [type === 'contact.birthday' ? 'age' : 'years']: years, day, ...(late ? { late_days: late } : {}) });
        await pause();
      }
    };

    const unanswered = async (at: Date) => {
      for (const wf of flowsOf(app, 'conversation.unanswered')) {
        const minutes = Math.max(1, Number(wf.trigger.config?.minutes) || 60);
        const ch = String(wf.trigger.config?.channel ?? '');
        const rows = db.all<any>(
          `SELECT c.id AS conversation_id, c.contact_id, c.last_message_at, m.id AS message_id, m.channel, m.subject, m.body
           FROM conversations c JOIN messages m ON m.id = (SELECT id FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC, rowid DESC LIMIT 1)
           WHERE c.location_id = ? AND c.last_message_at <= ? AND c.last_message_at > ? AND m.direction = 'in' ${ch ? 'AND m.channel = ?' : ''} ORDER BY c.last_message_at LIMIT 200`,
          wf.location_id,
          new Date(at.getTime() - minutes * 60_000).toISOString(),
          new Date(at.getTime() - 7 * 864e5).toISOString(),
          ...(ch ? [ch] : []),
        );
        for (const r of rows) {
          if (!once('conversation.unanswered', `${wf.id}:${r.message_id}`)) continue;
          await fire(wf, r.contact_id, { conversationId: r.conversation_id, message: { id: r.message_id, channel: r.channel, subject: r.subject, body: r.body }, minutes: Math.round((at.getTime() - Date.parse(r.last_message_at)) / 60_000) });
        }
      }
    };

    const startsSoon = async (at: Date) => {
      for (const wf of flowsOf(app, 'appointment.starts_soon')) {
        const c = wf.trigger.config ?? {};
        const minutes = Math.max(1, Number(c.minutes_before) || 60);
        const rows = db.all<any>(`SELECT * FROM appointments WHERE location_id = ? AND status = 'confirmed' AND contact_id IS NOT NULL AND start_at > ? AND start_at <= ? ${c.calendar_id ? 'AND calendar_id = ?' : ''} ORDER BY start_at LIMIT 200`, wf.location_id, at.toISOString(), new Date(at.getTime() + minutes * 60_000).toISOString(), ...(c.calendar_id ? [c.calendar_id] : []));
        for (const a of rows) {
          if (!once('appointment.starts_soon', `${wf.id}:${a.id}:${a.start_at}`)) continue;
          await fire(wf, a.contact_id, { appointment: a, calendarId: a.calendar_id, minutesToStart: Math.round((Date.parse(a.start_at) - at.getTime()) / 60_000) });
        }
      }
    };

    const invoicesOverdue = async (at: Date) => {
      for (const wf of flowsOf(app, 'invoice.overdue')) {
        const days = Math.max(0, Math.floor(Number(wf.trigger.config?.days_overdue ?? 1)) || 0);
        // Days are calendar days of the sub-account: "1 day" is from midnight after the due day, not 24 hours after the due time
        // (an invoice due yesterday 23:00 is 1 day overdue at 08:00). 0 days = as soon as the due time has passed.
        const tz = tzOf(wf.location_id);
        const cutoff = days > 0 ? overdueBefore(tz, at, days) : at.toISOString();
        // something must still be open: an invoice settled by payments and a credit note stays "sent" but is not overdue
        const rows = db.all<any>(`SELECT * FROM invoices WHERE location_id = ? AND kind = 'invoice' AND status = 'sent' AND total_cents - paid_cents - credited_cents - deducted_cents > 0 AND contact_id IS NOT NULL AND due_at ${days > 0 ? '<' : '<='} ? AND due_at > ? ORDER BY due_at LIMIT 200`, wf.location_id, cutoff, new Date(at.getTime() - 120 * 864e5).toISOString());
        for (const i of rows) {
          if (!once('invoice.overdue', `${wf.id}:${i.id}`)) continue;
          await fire(wf, i.contact_id, { invoice: { ...i, items: undefined }, invoiceId: i.id, daysOverdue: daysOverdue(i.due_at, at, tz) });
        }
      }
    };

    const formsAbandoned = async (at: Date) => {
      db.run(`DELETE FROM wfx_form_partials WHERE last_at < ?`, new Date(at.getTime() - 3 * 864e5).toISOString());
      for (const wf of flowsOf(app, 'form.abandoned')) {
        const c = wf.trigger.config ?? {};
        const minutes = Math.max(1, Number(c.minutes) || 30);
        const rows = db.all<any>(`SELECT * FROM wfx_form_partials WHERE location_id = ? AND status = 'open' AND last_at <= ? ${c.form_id ? 'AND form_id = ?' : ''} ORDER BY last_at LIMIT 100`, wf.location_id, new Date(at.getTime() - minutes * 60_000).toISOString(), ...(c.form_id ? [c.form_id] : []));
        for (const p of rows) {
          if (!once('form.abandoned', `${wf.id}:${p.id}:${p.last_at}`)) continue;
          const data = JSON.parse(p.data);
          const form = db.get<any>('SELECT id, name FROM forms WHERE id = ?', p.form_id);
  // an existing contact is found, never changed; a new one is created quietly (no "Contact created" workflows) and tagged
          // (public input: a phone number only counts when the visitor gave no e-mail address – services/contacts.ts)
          let contactId = (data.email ? db.get<any>('SELECT id FROM contacts WHERE location_id = ? AND email = ?', p.location_id, data.email)?.id : undefined) ?? (data.phone && !data.email ? db.get<any>('SELECT id FROM contacts WHERE location_id = ? AND phone = ?', p.location_id, data.phone)?.id : undefined);
          if (!contactId) {
      contactId = upsertContact(app, p.location_id, data, { source: `Abandoned form: ${form?.name ?? ''}`, quiet: true, publicInput: true }).contact.id;
            addTags(app, p.location_id, contactId, ['formular-abgebrochen']);
          }
          await fire(wf, contactId, { formId: p.form_id, form: { id: p.form_id, name: form?.name ?? '' }, partial: data, page: p.page });
          db.run(`UPDATE wfx_form_partials SET status = 'fired' WHERE id = ?`, p.id);
        }
      }
    };

    // --- cron ---------------------------------------------------------------------------------------
    const cronBatch = async (wf: any, state: { key: string; last: string; count: number; fired_at: string }) => {
      const c = wf.trigger.config ?? {};
      const max = Math.min(5000, Math.max(1, Number(c.max) || 1000));
      const where = ['location_id = ?', 'id > ?'];
      const params: any[] = [wf.location_id, state.last];
      for (const t of Array.isArray(c.tags) ? c.tags : []) (where.push(`EXISTS (SELECT 1 FROM json_each(contacts.tags) WHERE value = ?)`), params.push(String(t)));
      if (Array.isArray(c.any_tags) && c.any_tags.length) (where.push(`EXISTS (SELECT 1 FROM json_each(contacts.tags) WHERE value IN (${c.any_tags.map(() => '?').join(',')}))`), params.push(...c.any_tags.map(String)));
      for (const t of Array.isArray(c.exclude_tags) ? c.exclude_tags : []) (where.push(`NOT EXISTS (SELECT 1 FROM json_each(contacts.tags) WHERE value = ?)`), params.push(String(t)));
      const rows = db.all<{ id: string }>(`SELECT id FROM contacts WHERE ${where.join(' AND ')} ORDER BY id LIMIT ?`, ...params, Math.min(25, max - state.count));
      const pause = sliceTimer(40);
      for (const r of rows) {
        await fire(wf, r.id, { cron: String(c.cron), schedule_key: state.key, scheduled_for: state.fired_at });
        state.last = r.id;
        state.count++;
        await pause();
      }
      return rows.length === 0 || state.count >= max;
    };

    const runCron = async (at: Date) => {
      for (const wf of flowsOf(app, 'schedule.cron')) {
        const c = wf.trigger.config ?? {};
        let cron;
        try {
          cron = parseCron(String(c.cron ?? ''));
        } catch {
          continue;
        }
        const tz = tzOf(wf.location_id, c.tz);
        const W = wallMinute(wallClock(at, tz));
        const row = db.get<{ last_wall: number; pending: string | null }>('SELECT last_wall, pending FROM wfx_cron WHERE workflow_id = ?', wf.id);
        let pending = row?.pending ? JSON.parse(row.pending) : null;
        if (!row) db.run('INSERT INTO wfx_cron (workflow_id, last_wall, pending, updated_at) VALUES (?, ?, NULL, ?)', wf.id, W, now());
        else if (W > row.last_wall) {
          const fires = cronFires(cron, Math.max(row.last_wall, W - 10), W);
          if (fires.length && !pending) {
            const m = fromWallMinute(fires[fires.length - 1]);
            const key = `${m.y}-${String(m.mo).padStart(2, '0')}-${String(m.d).padStart(2, '0')}T${String(m.h).padStart(2, '0')}:${String(m.mi).padStart(2, '0')}`;
            pending = { key, last: '', count: 0, fired_at: zonedToUtc(key.slice(0, 10), key.slice(11), tz).toISOString() };
          }
          db.run('UPDATE wfx_cron SET last_wall = ?, updated_at = ? WHERE workflow_id = ?', W, now(), wf.id);
        }
        if (pending) {
          const done = await cronBatch(wf, pending);
          db.run('UPDATE wfx_cron SET pending = ?, updated_at = ? WHERE workflow_id = ?', done ? null : JSON.stringify(pending), now(), wf.id);
        }
      }
    };

    let lastScan = 0;
    /** All scheduled triggers once (also what the tests call with a moved clock). */
    const runScans = async (at: Date = clock()) => {
      await runCron(at);
      await dateScan('contact.birthday', at);
      await dateScan('contact.anniversary', at);
      await unanswered(at);
      await startsSoon(at);
      await invoicesOverdue(at);
      await formsAbandoned(at);
      db.run(`DELETE FROM wfx_fired WHERE at < ? AND kind IN ('date-run')`, new Date(at.getTime() - 3 * 864e5).toISOString());
      // "Already fired" marks are only needed while the scan can still see the record (unanswered: 7 days back, abandoned forms:
      // 3 days, overdue invoices: 120 days, appointments: until they start) – then they would only pile up.
      for (const [kind, days] of [['conversation.unanswered', 10], ['form.abandoned', 7], ['invoice.overdue', 150], ['appointment.starts_soon', 400]] as const) {
        db.run('DELETE FROM wfx_fired WHERE kind = ? AND at < ?', kind, new Date(at.getTime() - days * 864e5).toISOString());
      }
    };
    app.services.wfxRunScans = runScans;
    app.onTick(async () => {
      // the cron minute is checked on every tick, the rest about once a minute
      if (Date.now() - lastScan >= SCAN_EVERY_MS) {
        lastScan = Date.now();
        await runScans();
      } else await runCron(clock());
    });
  },
};
