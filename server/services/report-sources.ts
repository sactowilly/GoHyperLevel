import type { Db } from '../core/db.js';
import { creditClosedSql, paidRevenueSql } from './invoice-model.js';
import type { Lookup, ReportField, ReportJoin, ReportSource } from './report-engine.js';

/**
 * Built-in report sources. Each is a plain object: FROM clause, the column that holds the
 * sub-account, fields (dimensions, date fields, numbers) and calculated measures. All SQL here is
 * fixed code; user input only ever reaches the engine as bound parameters.
 *
 * Other modules add their own with a few lines (see docs/architecture.md → Berichte):
 *   app.services.reportSources = [...(app.services.reportSources ?? []), MY_SOURCE];
 */

// --- lookups ------------------------------------------------------------------------------------

const chunks = <T>(xs: T[], n = 400): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** id → label from a table (table and column names are constants in code). */
export function lookupTable(table: string, labelSql = 'name', idCol = 'id'): Lookup {
  return (db: Db, keys: string[]) => {
    const out = new Map<string, { label: string }>();
    for (const part of chunks(keys)) {
      for (const r of db.all(`SELECT ${idCol} AS id, ${labelSql} AS label FROM ${table} WHERE ${idCol} IN (${part.map(() => '?').join(', ')})`, ...part)) {
        out.set(String(r.id), { label: String(r.label ?? '') || String(r.id) });
      }
    }
    return out;
  };
}

export const userLookup = lookupTable('users', 'name');
export const contactLookup = lookupTable('contacts', `COALESCE(NULLIF(TRIM(first_name || ' ' || last_name), ''), NULLIF(email, ''), NULLIF(phone, ''), 'Unbekannt')`);
export const locationLookup = lookupTable('locations', 'name');

/** Pipeline stages in their pipeline order (funnels and stage charts keep that order). */
export const stageLookup: Lookup = (db, keys) => {
  const out = new Map<string, { label: string; order: number }>();
  const rows = db.all(
    `SELECT p.id pid, p.name pname, json_extract(s.value, '$.id') sid, json_extract(s.value, '$.name') sname, CAST(s.key AS INTEGER) pos
     FROM pipelines p, json_each(p.stages) s ORDER BY p.created_at, p.id`,
  );
  const wanted = new Set(keys);
  const hit = rows.filter((r) => wanted.has(String(r.sid)));
  const pipes = [...new Set(hit.map((r) => r.pid))];
  for (const r of hit) {
    out.set(String(r.sid), { label: pipes.length > 1 ? `${r.pname} · ${r.sname}` : String(r.sname), order: pipes.indexOf(r.pid) * 1000 + Number(r.pos) });
  }
  return out;
};

/** Default probability of the stage at `index` of `count` stages when none is set (e.g. 25/50/75 %). */
export const defaultStageProbability = (index: number, count: number) => Math.round(((index + 1) * 100) / (count + 1));

/** Probability (0–100) of an opportunity row aliased `o`: won 100, lost/abandoned 0, open = its stage's value. */
const PROB = `(CASE o.status WHEN 'won' THEN 100.0 WHEN 'lost' THEN 0.0 WHEN 'abandoned' THEN 0.0 ELSE COALESCE((
  SELECT COALESCE(json_extract(s.value, '$.probability'), ROUND((CAST(s.key AS INTEGER) + 1) * 100.0 / (json_array_length(p.stages) + 1)))
  FROM pipelines p, json_each(p.stages) s WHERE p.id = o.pipeline_id AND json_extract(s.value, '$.id') = o.stage_id), 0) END)`;

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;
/** Midnight of today in the sub-account's zone (report-engine.ts): an invoice is overdue from the day after its due day. */
const TODAY = 'rpt_day_start()';

/** A recurring invoice (alias `s`) as monthly amount in euros, and whether it still runs. */
const MONTHLY = `(s.total_cents / 100.0 * CASE json_extract(s.recurring, '$.interval') WHEN 'week' THEN 52.0 / 12 WHEN 'quarter' THEN 1 / 3.0 WHEN 'year' THEN 1 / 12.0 ELSE 1 END)`;
const ACTIVE_SUB = `(COALESCE(json_extract(s.recurring, '$.active'), 0) = 1 AND (json_extract(s.recurring, '$.end_at') IS NULL OR json_extract(s.recurring, '$.end_at') > ${NOW}))`;

// --- field helpers ------------------------------------------------------------------------------

const date = (key: string, label: string, sql: string, extra: Partial<ReportField> = {}): ReportField => ({ key, label, type: 'date', sql, ...extra });
const text = (key: string, label: string, sql: string, extra: Partial<ReportField> = {}): ReportField => ({ key, label, type: 'string', sql, ...extra });
const choice = (key: string, label: string, sql: string, options: Record<string, string>, extra: Partial<ReportField> = {}): ReportField => ({ key, label, type: 'enum', sql, options, ...extra });
const flag = (key: string, label: string, sql: string, yes = "Yes", no = "No", extra: Partial<ReportField> = {}): ReportField => ({ key, label, type: 'boolean', sql: `(CASE WHEN ${sql} THEN 1 ELSE 0 END)`, options: { 1: yes, 0: no }, ...extra });
const number = (key: string, label: string, sql: string, format: ReportField['format'] = 'number', extra: Partial<ReportField> = {}): ReportField => ({ key, label, type: 'number', sql, format, ...extra });
const user = (key: string, label: string, sql: string, empty = "Unassigned"): ReportField => ({ key, label, type: 'string', sql, lookup: userLookup, empty });
const looked = (key: string, label: string, sql: string, lookup: Lookup, empty = "(none)"): ReportField => ({ key, label, type: 'string', sql, lookup, empty });

/** Join on the contact of a row + the contact's fields as "Kontakt: …". */
export function contactJoin(fk: string): { joins: Record<string, ReportJoin>; fields: ReportField[] } {
  const g = { join: 'contact', group: "Contact" };
  return {
    joins: { contact: { sql: `LEFT JOIN contacts jc ON jc.id = ${fk}` } },
    fields: [
      looked('contact', "Contact", fk, contactLookup, "No contact"),
      text('contact_source', "Contact: source", `jc.source`, { ...g, empty: "Unknown" }),
      { key: 'contact_tags', label: "Contact: tags", type: 'tags', sql: 'jc.tags', ...g },
      text('contact_city', 'Kontakt: Stadt', 'jc.city', g),
      text('contact_country', "Contact: country", 'jc.country', g),
      text('contact_company', "Contact: company", 'jc.company', g),
      { ...user('contact_owner', "Contact: owner", 'jc.assigned_to'), ...g },
      date('contact_created_at', "Contact: created on", 'jc.created_at', g),
    ],
  };
}

const MSG_STATUS = { queued: "Waiting", sent: "Sent", delivered: "Delivered", read: "Read", logged: "Saved", failed: "Failed", received: "Received" };
const CHANNELS = { email: 'E-Mail', sms: 'SMS', chat: "Live chat", whatsapp: 'WhatsApp', messenger: 'Messenger', instagram: 'Instagram', call: "Call" };
const INVOICE_STATUS = { draft: 'Entwurf', sent: "Open", paid: "Paid", accepted: 'Angenommen', void: "Cancelled", credited: 'Gutgeschrieben' };
/** The stored status, with an invoice closed by its credit notes (stored `void`) as `credited` – not "Storniert". */
const INVOICE_STATUS_SQL = `CASE WHEN ${creditClosedSql('i.')} THEN 'credited' ELSE i.status END`;

// --- sources ------------------------------------------------------------------------------------

const oppContact = contactJoin('o.contact_id');
const taskContact = contactJoin('t.contact_id');
const apptContact = contactJoin('a.contact_id');
const msgContact = contactJoin('m.contact_id');
const convContact = contactJoin('v.contact_id');
const callContact = contactJoin('k.contact_id');
const invContact = contactJoin('i.contact_id');
const formContact = contactJoin('f.contact_id');

export const BUILTIN_SOURCES: ReportSource[] = [
  {
    key: 'contacts',
    label: "Contacts",
    description: "Leads and customers: source, owners, tags, origin.",
    area: 'contacts',
    from: 'contacts c',
    location: 'c.location_id',
    dateField: 'created_at',
    countLabel: "Number of contacts",
    joins: { attr: { sql: 'LEFT JOIN attribution_contacts jac ON jac.contact_id = c.id', requires: ['attribution_contacts'] } },
    fields: [
      date('created_at', "Created on", 'c.created_at'),
      date('last_activity_at', "Last activity", 'c.last_activity_at'),
      text('source', "Source", 'c.source', { empty: "Unknown" }),
      user('assigned_to', 'Zuständig', 'c.assigned_to'),
      text('city', 'Stadt', 'c.city'),
      text('country', "Country", 'c.country'),
      text('company', "Company", 'c.company'),
      { key: 'tags', label: 'Tags', type: 'tags', sql: 'c.tags' },
      flag('dnd', "Do not disturb", 'c.dnd = 1'),
      flag('has_email', "Has email", `c.email != ''`),
      flag('has_phone', "Has phone", `c.phone != ''`),
      flag('has_opportunity', "Has opportunity", 'EXISTS (SELECT 1 FROM opportunities xo WHERE xo.contact_id = c.id)'),
      flag('customer', "Is customer", `EXISTS (SELECT 1 FROM invoices xi WHERE xi.contact_id = c.id AND xi.status = 'paid')`, "Customer", "Not a customer"),
      text('first_source', "First source (attribution)", 'jac.first_source', { join: 'attr', group: 'Attribution', empty: "Unknown" }),
      text('first_medium', "First medium (attribution)", 'jac.first_medium', { join: 'attr', group: 'Attribution', empty: "Unknown" }),
      text('first_campaign', "First campaign (attribution)", 'jac.first_campaign', { join: 'attr', group: 'Attribution', empty: "(none)" }),
      text('last_source', "Last source (attribution)", 'jac.last_source', { join: 'attr', group: 'Attribution', empty: "Unknown" }),
    ],
    calcs: [
      { key: 'deal_rate', label: "Lead → deal", sql: '100.0 * SUM(CASE WHEN EXISTS (SELECT 1 FROM opportunities xo WHERE xo.contact_id = c.id) THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0)', format: 'percent', description: "Share of contacts with at least one opportunity" },
      { key: 'customer_rate', label: "Lead → customer", sql: `100.0 * SUM(CASE WHEN EXISTS (SELECT 1 FROM invoices xi WHERE xi.contact_id = c.id AND xi.status = 'paid') THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0)`, format: 'percent' },
    ],
  },
  {
    key: 'opportunities',
    label: 'Opportunities',
    description: "Deals with pipeline, stage, status, value (currency is not converted), expected close, loss reason, won/lost date and probability.",
    area: 'opportunities',
    from: 'opportunities o',
    location: 'o.location_id',
    dateField: 'created_at',
    countLabel: "Number of deals",
    joins: oppContact.joins,
    fields: [
      date('created_at', "Created on", 'o.created_at'),
      date('closed_at', 'Abgeschlossen am', `COALESCE(o.closed_at, CASE WHEN o.status != 'open' THEN o.updated_at END)`),
      date('won_at', "Won on", `CASE WHEN o.status = 'won' THEN COALESCE(o.closed_at, o.updated_at) END`),
      date('lost_at', "Lost on", `CASE WHEN o.status = 'lost' THEN COALESCE(o.closed_at, o.updated_at) END`),
      date('stage_changed_at', "Stage changed on", 'COALESCE(o.stage_changed_at, o.created_at)'),
      // Entered as a day; read as noon so ranges and month buckets never slip across midnight in any time zone.
      date('expected_close_date', "Expected close", `CASE WHEN o.expected_close_date IS NOT NULL THEN o.expected_close_date || 'T12:00:00.000Z' END`),
      looked('pipeline', 'Pipeline', 'o.pipeline_id', lookupTable('pipelines', 'name')),
      looked('stage', "Stage", 'o.stage_id', stageLookup),
      choice('status', 'Status', 'o.status', { open: "Open", won: "Won", lost: "Lost", abandoned: "Abandoned" }),
      text('source', "Source", 'o.source', { empty: "Unknown" }),
      text('lost_reason', 'Verlustgrund', `CASE WHEN o.status = 'lost' THEN NULLIF(o.lost_reason, '') END`, { empty: "Not specified" }),
      text('currency', "Currency", `COALESCE(NULLIF(o.currency, ''), 'EUR')`),
      flag('close_overdue', 'Abschluss überfällig', `o.status = 'open' AND o.expected_close_date IS NOT NULL AND o.expected_close_date < date('now')`, "Overdue", "On schedule"),
      user('assigned_to', 'Zuständig', 'o.assigned_to'),
      number('value', "Value", 'o.value', 'money'),
      number('weighted_value', "Weighted value", `(o.value * ${PROB} / 100.0)`, 'money'),
      number('probability', "Probability", PROB, 'percent'),
      number('days_to_expected_close', "Days to expected close", `(CASE WHEN o.status = 'open' AND o.expected_close_date IS NOT NULL THEN julianday(o.expected_close_date) - julianday('now') END)`, 'days'),
      number('days_to_close', "Days to close", `(CASE WHEN o.status != 'open' THEN julianday(COALESCE(o.closed_at, o.updated_at)) - julianday(o.created_at) END)`, 'days'),
      number('age_days', "Age", `(julianday('now') - julianday(o.created_at))`, 'days'),
      number('days_in_stage', "Days in the current stage", `(julianday('now') - julianday(COALESCE(o.stage_changed_at, o.created_at)))`, 'days'),
      ...oppContact.fields,
    ],
    calcs: [
      { key: 'win_rate', label: "Win rate", sql: `100.0 * SUM(o.status = 'won') / NULLIF(SUM(o.status IN ('won', 'lost')), 0)`, format: 'percent', description: "Won ÷ (won + lost)" },
      { key: 'won_value', label: "Won revenue", sql: `COALESCE(SUM(CASE WHEN o.status = 'won' THEN o.value END), 0)`, format: 'money' },
      { key: 'open_value', label: "Open pipeline value", sql: `COALESCE(SUM(CASE WHEN o.status = 'open' THEN o.value END), 0)`, format: 'money' },
      { key: 'forecast', label: "Revenue forecast (weighted)", sql: `COALESCE(SUM(CASE WHEN o.status = 'open' THEN o.value * ${PROB} / 100.0 END), 0)`, format: 'money', description: "Open deals × probability of their stage" },
      { key: 'lost_value', label: "Lost revenue", sql: `COALESCE(SUM(CASE WHEN o.status = 'lost' THEN o.value END), 0)`, format: 'money', description: "Sum of the lost deals – group by loss reason" },
      { key: 'avg_won_value', label: "Avg. value of won deals", sql: `AVG(CASE WHEN o.status = 'won' THEN o.value END)`, format: 'money' },
      { key: 'velocity', label: "Deal velocity", sql: `AVG(CASE WHEN o.status = 'won' THEN julianday(COALESCE(o.closed_at, o.updated_at)) - julianday(o.created_at) END)`, format: 'days', description: "Avg. days from creation to win" },
      { key: 'won_count', label: "Won deals", sql: `SUM(o.status = 'won')` },
      { key: 'lost_count', label: "Lost deals", sql: `SUM(o.status = 'lost')` },
    ],
  },
  {
    key: 'tasks',
    label: "Tasks",
    description: "Tasks per user, open/done, overdue.",
    area: 'contacts',
    from: 'tasks t',
    location: 't.location_id',
    dateField: 'created_at',
    countLabel: "Number of tasks",
    joins: taskContact.joins,
    fields: [
      date('created_at', "Created on", 't.created_at'),
      date('due_at', "Due on", 't.due_at'),
      date('completed_at', "Done on", 't.completed_at'),
      user('assigned_to', 'Zuständig', 't.assigned_to'),
      flag('done', 'Status', 't.done = 1', 'Erledigt', "Open"),
      flag('overdue', "Overdue", `t.done = 0 AND t.due_at IS NOT NULL AND t.due_at < ${NOW}`, "Overdue", "On schedule"),
      text('title', "Title", 't.title', { noGroup: true }),
      number('days_to_complete', "Days to done", '(julianday(t.completed_at) - julianday(t.created_at))', 'days'),
      ...taskContact.fields,
    ],
    calcs: [
      { key: 'done_count', label: 'Erledigt', sql: 'SUM(t.done = 1)' },
      { key: 'open_count', label: "Open", sql: 'SUM(t.done = 0)' },
      { key: 'completion_rate', label: "Completion rate", sql: '100.0 * SUM(t.done = 1) / NULLIF(COUNT(*), 0)', format: 'percent' },
    ],
  },
  {
    key: 'appointments',
    label: "Appointments",
    description: "Booked appointments per calendar and status, no-show rate.",
    area: 'calendars',
    from: 'appointments a',
    location: 'a.location_id',
    where: `a.status != 'blocked'`,
    dateField: 'start_at',
    countLabel: "Number of appointments",
    joins: apptContact.joins,
    fields: [
      date('start_at', "Appointment on", 'a.start_at'),
      date('created_at', "Booked on", 'a.created_at'),
      looked('calendar', "Calendars", 'a.calendar_id', lookupTable('calendars', 'name')),
      choice('status', 'Status', 'a.status', { confirmed: "Confirmed", showed: "Showed", noshow: "No-show", cancelled: "Cancelled" }),
      text('source', 'Herkunft', 'a.source', { empty: "Unknown" }),
      number('duration', "Duration", '((julianday(a.end_at) - julianday(a.start_at)) * 1440)', 'minutes'),
      number('lead_days', "Lead time", '(julianday(a.start_at) - julianday(a.created_at))', 'days'),
      ...apptContact.fields,
    ],
    calcs: [
      { key: 'no_show_rate', label: "No-show rate", sql: `100.0 * SUM(a.status = 'noshow') / NULLIF(SUM(a.status IN ('showed', 'noshow')), 0)`, format: 'percent', description: "No-show ÷ (showed + no-show)" },
      { key: 'show_rate', label: "Show rate", sql: `100.0 * SUM(a.status = 'showed') / NULLIF(SUM(a.status IN ('showed', 'noshow')), 0)`, format: 'percent' },
      { key: 'cancel_rate', label: "Cancellation rate", sql: `100.0 * SUM(a.status = 'cancelled') / NULLIF(COUNT(*), 0)`, format: 'percent' },
      { key: 'noshow_count', label: "No-show", sql: `SUM(a.status = 'noshow')` },
    ],
  },
  {
    key: 'messages',
    label: "Messages",
    description: "Incoming and outgoing messages per channel and user, opens and clicks.",
    area: 'conversations',
    from: 'messages m',
    location: 'm.location_id',
    where: `m.status != 'draft'`,
    dateField: 'created_at',
    countLabel: "Number of messages",
    joins: msgContact.joins,
    fields: [
      date('created_at', "Sent/received on", 'm.created_at'),
      choice('channel', "Channel", 'm.channel', CHANNELS),
      choice('direction', "Direction", 'm.direction', { in: "Incoming", out: "Outgoing" }),
      choice('status', 'Status', 'm.status', MSG_STATUS),
      user('user', "Sent by", 'm.user_id', "Automatic/system"),
      text('source', 'Herkunft', 'm.source', { empty: "Direct" }),
      // Opened / clicked are people; Apple Mail, mail-provider proxies and security scanners are counted apart (docs/email-tracking.md).
      flag('opened', "Opened", 'm.opened_at IS NOT NULL'),
      flag('clicked', "Clicked", 'm.clicked_at IS NOT NULL'),
      flag('machine_opened', "Opened by machines (not counted)", 'm.machine_open_count > 0'),
      ...msgContact.fields,
    ],
    calcs: [
      { key: 'inbound', label: "Incoming", sql: `SUM(m.direction = 'in')` },
      { key: 'outbound', label: "Outgoing", sql: `SUM(m.direction = 'out')` },
      { key: 'open_rate', label: "Open rate (email)", sql: `100.0 * SUM(m.opened_at IS NOT NULL) / NULLIF(SUM(m.direction = 'out' AND m.channel = 'email'), 0)`, format: 'percent' },
      { key: 'click_rate', label: "Click rate (email)", sql: `100.0 * SUM(m.clicked_at IS NOT NULL) / NULLIF(SUM(m.direction = 'out' AND m.channel = 'email'), 0)`, format: 'percent' },
      { key: 'machine_opened', label: "Opened by machines (not counted)", sql: `SUM(m.direction = 'out' AND m.channel = 'email' AND m.machine_open_count > 0)` },
    ],
  },
  {
    key: 'conversations',
    label: "Conversations",
    description: "Conversations per contact: new, unread, starred.",
    area: 'conversations',
    from: 'conversations v',
    location: 'v.location_id',
    dateField: 'created_at',
    countLabel: "Number of conversations",
    joins: convContact.joins,
    fields: [
      date('created_at', "Started on", 'v.created_at'),
      date('last_message_at', "Last message", 'v.last_message_at'),
      flag('unread', "Unread", 'v.unread > 0', "Unread", "Read"),
      flag('starred', "Starred", 'v.starred = 1'),
      number('unread_count', "Unread messages", 'v.unread'),
      ...convContact.fields,
    ],
  },
  {
    key: 'calls',
    label: "Calls",
    description: "Calls per direction, user and status with call duration.",
    area: 'conversations',
    from: 'calls k',
    location: 'k.location_id',
    requires: ['calls'],
    dateField: 'started_at',
    countLabel: "Number of calls",
    joins: callContact.joins,
    fields: [
      date('started_at', "Call on", 'k.started_at'),
      choice('direction', "Direction", 'k.direction', { in: "Incoming", out: "Outgoing" }),
      choice('status', 'Status', 'k.status', { completed: 'Angenommen', missed: "Missed", voicemail: 'Voicemail', busy: "Busy", 'no-answer': 'Nicht erreicht', canceled: 'Abgebrochen', failed: "Failed", ringing: "Ringing", 'in-progress': 'Läuft', initiated: "Connecting" }),
      flag('answered', 'Angenommen', 'k.answered = 1', 'Angenommen', "Not answered"),
      user('user', 'Mitarbeiter', 'k.user_id', "Unassigned"),
      number('duration', "Call duration", '(k.duration / 60.0)', 'minutes'),
      ...callContact.fields,
    ],
    calcs: [
      { key: 'answer_rate', label: "Answer rate", sql: '100.0 * SUM(k.answered = 1) / NULLIF(COUNT(*), 0)', format: 'percent' },
      { key: 'minutes', label: "Call minutes", sql: 'COALESCE(SUM(k.duration), 0) / 60.0', format: 'minutes' },
      { key: 'missed', label: "Missed", sql: `SUM(k.direction = 'in' AND k.answered = 0)` },
    ],
  },
  {
    key: 'invoices',
    label: "Invoices & payments",
    description: "Invoices and quotes: paid and open amounts, subscription invoices.",
    area: 'payments',
    from: 'invoices i',
    location: 'i.location_id',
    dateField: 'issued_at',
    countLabel: "Number of documents",
    joins: invContact.joins,
    fields: [
      date('issued_at', "Invoice date", 'i.issued_at'),
      date('paid_at', "Paid on", 'i.paid_at'),
      date('due_at', "Due on", 'i.due_at'),
      choice('kind', 'Art', 'i.kind', { invoice: "Invoice", estimate: "Quote" }),
      choice('status', 'Status', INVOICE_STATUS_SQL, INVOICE_STATUS),
      flag('overdue', "Overdue", `i.kind = 'invoice' AND i.status = 'sent' AND i.total_cents - i.paid_cents - i.credited_cents - i.deducted_cents > 0 AND i.due_at < ${TODAY}`, "Overdue", "Not overdue"),
      flag('recurring', "Subscription invoice", 'i.parent_id IS NOT NULL', "Subscription", "One-off"),
      text('currency', "Currency", 'i.currency'),
      number('total', "Amount (gross)", '(i.total_cents / 100.0)', 'money'),
      number('net', "Amount (net)", '(i.subtotal_cents / 100.0)', 'money'),
      number('tax', "Tax", '(i.tax_cents / 100.0)', 'money'),
      number('days_to_pay', "Days to payment", '(julianday(i.paid_at) - julianday(i.issued_at))', 'days'),
      ...invContact.fields,
    ],
    calcs: [
      { key: 'paid_amount', label: "Paid revenue", sql: `COALESCE(SUM(CASE WHEN i.status = 'paid' THEN ${paidRevenueSql('i.')} END), 0) / 100.0`, format: 'money' },
      { key: 'open_amount', label: "Open invoices", sql: `COALESCE(SUM(CASE WHEN i.kind = 'invoice' AND i.status = 'sent' THEN MAX(0, i.total_cents - i.paid_cents - i.credited_cents - i.deducted_cents) END), 0) / 100.0`, format: 'money' },
      { key: 'overdue_amount', label: "Overdue amounts", sql: `COALESCE(SUM(CASE WHEN i.kind = 'invoice' AND i.status = 'sent' AND i.due_at < ${TODAY} THEN MAX(0, i.total_cents - i.paid_cents - i.credited_cents - i.deducted_cents) END), 0) / 100.0`, format: 'money' },
      { key: 'open_count', label: "Number open", sql: `SUM(i.kind = 'invoice' AND i.status = 'sent' AND i.total_cents - i.paid_cents - i.credited_cents - i.deducted_cents > 0)` },
    ],
  },
  {
    key: 'invoice_items',
    label: "Revenue per product",
    description: "Invoice lines (products/services) with quantity and net revenue.",
    area: 'payments',
    from: 'invoices i JOIN json_each(i.items) it',
    location: 'i.location_id',
    where: `i.kind = 'invoice' AND i.status != 'void'`,
    dateField: 'paid_at',
    countLabel: "Number of lines",
    fields: [
      date('paid_at', "Paid on", 'i.paid_at'),
      date('issued_at', "Invoice date", 'i.issued_at'),
      text('product', 'Produkt/Position', `json_extract(it.value, '$.name')`, { empty: "(no name)" }),
      choice('status', "Invoice status", INVOICE_STATUS_SQL, INVOICE_STATUS),
      number('qty', 'Menge', `COALESCE(json_extract(it.value, '$.qty'), 1)`),
      number('revenue', "Revenue (net)", `(COALESCE(json_extract(it.value, '$.qty'), 1) * COALESCE(json_extract(it.value, '$.price_cents'), 0) / 100.0)`, 'money'),
    ],
    calcs: [{ key: 'paid_revenue', label: "Paid revenue (net)", sql: `COALESCE(SUM(CASE WHEN i.status = 'paid' THEN COALESCE(json_extract(it.value, '$.qty'), 1) * COALESCE(json_extract(it.value, '$.price_cents'), 0) END), 0) / 100.0`, format: 'money' }],
  },
  {
    key: 'subscriptions',
    label: "Subscriptions (MRR)",
    description: "Recurring invoices, converted to a month.",
    area: 'payments',
    from: 'invoices s',
    location: 's.location_id',
    where: 's.recurring IS NOT NULL',
    dateField: 'created_at',
    countLabel: "Number of subscriptions",
    fields: [
      date('created_at', "Created on", 's.created_at'),
      date('next_at', "Next invoice", `json_extract(s.recurring, '$.next_at')`),
      choice('interval', "Interval", `json_extract(s.recurring, '$.interval')`, { week: "Weekly", month: "Monthly", quarter: "Quarterly", year: "Yearly" }),
      flag('active', 'Status', ACTIVE_SUB, "Active", "Ended"),
      looked('contact', "Customer", 's.contact_id', contactLookup, "No contact"),
      number('monthly', "Monthly value", MONTHLY, 'money'),
    ],
    calcs: [
      { key: 'mrr', label: 'MRR', sql: `COALESCE(SUM(CASE WHEN ${ACTIVE_SUB} THEN ${MONTHLY} END), 0)`, format: 'money', description: "Monthly recurring revenue of active subscriptions (gross)" },
      { key: 'arr', label: 'ARR', sql: `COALESCE(SUM(CASE WHEN ${ACTIVE_SUB} THEN ${MONTHLY} END), 0) * 12`, format: 'money' },
      { key: 'active_count', label: "Active subscriptions", sql: `SUM(CASE WHEN ${ACTIVE_SUB} THEN 1 ELSE 0 END)` },
    ],
  },
  {
    key: 'campaigns',
    label: "Campaigns",
    description: "Recipients per campaign: sent, opened, clicked.",
    area: 'campaigns',
    from: 'campaign_recipients r JOIN campaigns cp ON cp.id = r.campaign_id LEFT JOIN messages rm ON rm.id = r.message_id',
    location: 'cp.location_id',
    dateField: 'sent_at',
    countLabel: 'Empfänger',
    fields: [
      date('sent_at', "Sent on", 'COALESCE(r.sent_at, cp.sent_at, cp.started_at, cp.created_at)'),
      looked('campaign', "Campaign", 'r.campaign_id', lookupTable('campaigns', 'name')),
      choice('channel', "Channel", 'cp.channel', CHANNELS),
      choice('status', "Recipient status", 'r.status', { pending: "Waiting", sent: "Sent", failed: "Failed", skipped: "Skipped" }),
      flag('opened', "Opened", 'rm.opened_at IS NOT NULL'),
      flag('clicked', "Clicked", 'rm.clicked_at IS NOT NULL'),
    ],
    calcs: [
      { key: 'sent', label: "Sent", sql: `SUM(r.status = 'sent')` },
      { key: 'opened', label: "Opened", sql: 'SUM(rm.opened_at IS NOT NULL)' },
      { key: 'clicked', label: "Clicked", sql: 'SUM(rm.clicked_at IS NOT NULL)' },
      { key: 'open_rate', label: "Open rate", sql: `100.0 * SUM(rm.opened_at IS NOT NULL) / NULLIF(SUM(r.status = 'sent'), 0)`, format: 'percent' },
      { key: 'click_rate', label: "Click rate", sql: `100.0 * SUM(rm.clicked_at IS NOT NULL) / NULLIF(SUM(r.status = 'sent'), 0)`, format: 'percent' },
      { key: 'machine_opened', label: "Opened by machines (not counted)", sql: 'SUM(rm.machine_open_count > 0)' },
      { key: 'machine_clicked', label: "Clicked by machines (not counted)", sql: 'SUM(rm.machine_click_count > 0)' },
    ],
  },
  {
    key: 'form_submissions',
    label: "Form submissions",
    description: "Submissions per form and how many became deals and customers.",
    area: 'forms',
    from: 'form_submissions f',
    location: 'f.location_id',
    dateField: 'created_at',
    countLabel: "Submissions",
    joins: formContact.joins,
    fields: [date('created_at', "Received on", 'f.created_at'), looked('form', "Form", 'f.form_id', lookupTable('forms', 'name')), ...formContact.fields],
    calcs: [
      { key: 'contacts', label: "Contacts (unique)", sql: 'COUNT(DISTINCT f.contact_id)' },
      { key: 'deal_rate', label: "Conversion to deal", sql: '100.0 * COUNT(DISTINCT CASE WHEN EXISTS (SELECT 1 FROM opportunities xo WHERE xo.contact_id = f.contact_id) THEN f.contact_id END) / NULLIF(COUNT(DISTINCT f.contact_id), 0)', format: 'percent', description: "Share of submitters with an opportunity" },
      { key: 'customer_rate', label: "Conversion to customer", sql: `100.0 * COUNT(DISTINCT CASE WHEN EXISTS (SELECT 1 FROM opportunities xo WHERE xo.contact_id = f.contact_id AND xo.status = 'won') OR EXISTS (SELECT 1 FROM invoices xi WHERE xi.contact_id = f.contact_id AND xi.status = 'paid') THEN f.contact_id END) / NULLIF(COUNT(DISTINCT f.contact_id), 0)`, format: 'percent', description: "Share of submitters with a won deal or a paid invoice" },
    ],
  },
  {
    key: 'attribution',
    label: "Attribution (touchpoints)",
    description: "Visits, forms, appointments and purchases per channel, source, campaign and funnel.",
    area: 'dashboard',
    from: 'attribution_touches at',
    location: 'at.location_id',
    requires: ['attribution_touches'],
    dateField: 'created_at',
    countLabel: "Touchpoints",
    fields: [
      date('created_at', "Time", 'at.created_at'),
      choice('kind', 'Art', 'at.kind', { visit: "Visit", form: "Form", booking: 'Termin', chat: 'Chat', purchase: 'Kauf' }),
      choice('channel', "Channel", 'at.channel', { direct: "Direct", referral: "Referrer", campaign: "Campaign" }),
      text('source', "Source", 'at.source', { empty: "Unknown" }),
      text('medium', 'Medium', 'at.medium', { empty: "(none)" }),
      text('campaign', "Campaign", 'at.campaign', { empty: "(none)" }),
      text('landing_page', "Landing page", 'at.landing_page', { empty: "(none)" }),
      looked('funnel', 'Funnel', 'at.funnel_id', lookupTable('funnels', 'name')),
      flag('has_contact', "With contact", 'at.contact_id IS NOT NULL'),
    ],
    calcs: [
      { key: 'visitors', label: "Visitors (unique)", sql: 'COUNT(DISTINCT at.visitor_id)' },
      { key: 'contacts', label: "Contacts (unique)", sql: 'COUNT(DISTINCT at.contact_id)' },
    ],
  },
  {
    key: 'affiliate_commissions',
    label: "Affiliate commissions",
    description: "Commissions per partner, programme and status.",
    area: 'payments',
    from: 'affiliate_commissions ac',
    location: 'ac.location_id',
    requires: ['affiliate_commissions'],
    dateField: 'created_at',
    countLabel: "Commissions",
    fields: [
      date('created_at', "Created on", 'ac.created_at'),
      date('approved_at', "Approved on", 'ac.approved_at'),
      date('paid_at', "Paid out on", 'ac.paid_at'),
      looked('affiliate', 'Partner', 'ac.affiliate_id', lookupTable('affiliates', `COALESCE(NULLIF(name, ''), email)`)),
      looked('program', "Programme", 'ac.program_id', lookupTable('affiliate_programs', 'name')),
      choice('status', 'Status', 'ac.status', { pending: "Pending", approved: "Approved", paid: "Paid out", reversed: "Cancelled", void: "Invalid" }),
      choice('kind', 'Art', 'ac.kind', { sale: "Sale", recurring: "Recurring", clawback: "Chargeback", manual: "Manual" }),
      number('amount', "Commission", '(ac.amount_cents / 100.0)', 'money'),
      number('base', "Revenue base", '(ac.base_cents / 100.0)', 'money'),
    ],
  },
  {
    key: 'course_enrollments',
    label: "Course enrolments",
    description: "Participants per course, started and completed.",
    area: 'courses',
    from: 'course_enrollments ce',
    location: 'ce.location_id',
    requires: ['course_enrollments'],
    dateField: 'enrolled_at',
    countLabel: "Enrolments",
    fields: [
      date('enrolled_at', "Enrolled on", 'ce.enrolled_at'),
      date('completed_at', 'Abgeschlossen am', 'ce.completed_at'),
      date('last_seen_at', "Last active", 'ce.last_seen_at'),
      looked('course', "Course", 'ce.course_id', lookupTable('courses', 'title')),
      choice('status', 'Status', 'ce.status', { active: "Active", revoked: "Revoked" }),
      text('source', "Access via", 'ce.source', { empty: "Unknown" }),
      flag('started', "Started", 'ce.started_at IS NOT NULL', "Started", "Not started"),
      flag('completed', "Completed", 'ce.completed_at IS NOT NULL', "Completed", "Not completed"),
    ],
    calcs: [
      { key: 'completion_rate', label: 'Abschlussquote', sql: '100.0 * SUM(ce.completed_at IS NOT NULL) / NULLIF(COUNT(*), 0)', format: 'percent' },
      { key: 'start_rate', label: "Start rate", sql: '100.0 * SUM(ce.started_at IS NOT NULL) / NULLIF(COUNT(*), 0)', format: 'percent' },
    ],
  },
];

/** Every source also gets a "Sub-Account" group (agency reports). */
export function withLocationField(src: ReportSource): ReportSource {
  if (src.fields.some((f) => f.key === 'location')) return src;
  return { ...src, fields: [...src.fields, { key: 'location', label: "Sub-account", type: 'string', sql: src.location, lookup: locationLookup }] };
}
