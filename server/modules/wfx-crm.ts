import type { App } from '../core/app.js';
import { parseJson } from '../core/db.js';
import { render } from '../core/template.js';
import { id as newId, now, token } from '../core/util.js';
import { addTags, getContact, logActivity, removeTags } from '../services/contacts.js';
import { deliverSms, notifyTeam, sendToContact } from '../services/messaging.js';
import { AUTO_LOST_REASON, createOpportunity, updateOpportunity } from '../services/opportunities.js';
import { joinGroup } from '../services/community-actions.js';
import { contactVars } from '../services/contacts.js';
import { addToDate, fromWall, parseDate, parseNumber, wallClock } from '../services/formatters.js';
import { evalConditions, type ActionOutcome } from '../services/workflow-engine.js';
import { preview, requireText, rowsOf, text, tzOf, type ActionDef, type FieldDef } from '../services/wfx-kit.js';
import { bookAppointment, type CalendarRow } from './calendars.js';
import { createInvoice, sendInvoice } from './payments.js';
import { ensureFinal } from '../services/invoice-flow.js';

/**
 * CRM and business steps in their own module: update deal/task/appointment, DND per channel, tags with conditions,
 * assigning users (round robin with weights), internal notifications, invoices and payment links, contracts from a
 * template, community membership, social drafts and custom events. Everything goes through the same helpers the
 * regular screens use, so activity entries and events behave the same.
 */

const CONDITIONS: FieldDef[] = [
  { key: 'conditions', label: "Conditions", type: 'conditions' },
  { key: 'expression', label: 'Oder Ausdruck', type: 'code', placeholder: 'contact.custom.budget > 1000' },
];
const gate = (step: any, vars: Record<string, any>) => evalConditions({ id: step.id, type: step.type, conditions: step.conditions, match: step.match, expression: step.expression }, vars);

/** Users who work in a sub-account: members assigned to it, plus admins when nobody else is. */
export function teamOf(app: App, locationId: string): { id: string; name: string; email: string; role: string }[] {
  const all = app.db.all<any>('SELECT id, name, email, role, locations FROM users ORDER BY created_at');
  const members = all.filter((u) => u.role !== 'admin' && JSON.parse(u.locations || '[]').includes(locationId));
  return (members.length ? members : all.filter((u) => u.role === 'admin')).map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role }));
}

/** Smooth weighted round robin (the algorithm nginx uses): picks the next of `candidates` and remembers the state. */
export function nextWeighted(app: App, locationId: string, key: string, candidates: { id: string; weight: number }[]): string | null {
  const list = candidates.filter((c) => c.weight > 0);
  if (!list.length) return null;
  const db = app.db;
  const total = list.reduce((a, c) => a + c.weight, 0);
  let best: { id: string; cur: number } | null = null;
  db.tx(() => {
    for (const c of list) {
      const row = db.get<{ current: number }>('SELECT current FROM wfx_rr WHERE location_id = ? AND key = ? AND user_id = ?', locationId, key, c.id);
      const cur = (row?.current ?? 0) + c.weight;
      db.run('INSERT INTO wfx_rr (location_id, key, user_id, current) VALUES (?, ?, ?, ?) ON CONFLICT(location_id, key, user_id) DO UPDATE SET current = excluded.current', locationId, key, c.id, cur);
      if (!best || cur > best.cur) best = { id: c.id, cur };
    }
    if (best) db.run('UPDATE wfx_rr SET current = current - ? WHERE location_id = ? AND key = ? AND user_id = ?', total, locationId, key, best.id);
  });
  return (best as { id: string } | null)?.id ?? null;
}

export function crmActions(app: App): ActionDef[] {
  const db = app.db;
  const defs: ActionDef[] = [];
  const add = (d: ActionDef) => defs.push(d);
  const userMap = (loc: string) => new Map(teamOf(app, loc).map((u) => [u.id, u]));

  /** When something should happen "in X minutes/…" or "at <date>" – shared by appointment steps. */
  const whenFields = (prefix = ''): FieldDef[] => [
    { key: `${prefix}when`, label: "Time", type: 'select', options: [['in', 'In … from now'], ['at', 'At a date']], default: 'in' },
    { key: `${prefix}amount`, label: 'Menge', type: 'number', default: 1, showIf: { field: `${prefix}when`, in: ['in'] } },
    { key: `${prefix}unit`, label: "Unit", type: 'select', options: [['hours', "Hours"], ['days', 'Tage'], ['weeks', "weeks"], ['business_days', 'Werktage']], default: 'days', showIf: { field: `${prefix}when`, in: ['in'] } },
    { key: `${prefix}date`, label: "Date / time", type: 'text', placeholder: '{{var.slot}}  ·  2026-12-01 14:00', showIf: { field: `${prefix}when`, in: ['at'] } },
    { key: `${prefix}time`, label: 'Uhrzeit (HH:mm)', type: 'time', default: '10:00', help: 'Wird auf den berechneten Tag gesetzt (Zeitzone des Sub-Accounts).' },
  ];
  const whenDate = (run: any, step: any, vars: Record<string, any>, prefix = ''): Date => {
    const tz = tzOf(app, run.location_id);
    let d: Date | null;
    if (step[`${prefix}when`] === 'at') {
      d = parseDate(text(step[`${prefix}date`], vars), tz);
      if (!d) throw new Error("Invalid date/time");
    } else {
      d = addToDate(new Date(), Number(step[`${prefix}amount`] ?? 1) || 0, String(step[`${prefix}unit`] ?? 'days'), tz);
    }
    const time = String(step[`${prefix}time`] ?? '');
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      const w = wallClock(d, tz);
      const [h, m] = time.split(':').map(Number);
      d = fromWall({ ...w, h, mi: m, s: 0 }, tz);
    }
    return d;
  };

  // --- deal ---------------------------------------------------------------------------------------
  add({
    meta: {
      type: 'update_opportunity',
      label: "Update deal",
      category: 'sales',
      icon: 'deal',
      summary: 'Updates a contact’s deal name, value, stage, status, or owner.',
      doc: 'Finds the contact’s newest open deal (optionally in a pipeline) or uses a deal ID (for example, {{var.deal.id}} after “Find deal”). The value can be set, increased, or multiplied by a factor. Stage and status changes trigger the usual events.',
      keywords: 'deal opportunity update value stage',
      fields: [
        { key: 'source', label: "Which deal", type: 'select', options: [['current', 'Neuester offener Deal des Kontakts'], ['id', 'Deal-ID']], default: 'current' },
        { key: 'deal_id', label: 'Deal-ID', type: 'text', placeholder: '{{var.deal.id}}', showIf: { field: 'source', in: ['id'] } },
        { key: 'pipeline_id', label: 'Pipeline', type: 'pipeline' },
        { key: 'stage_id', label: "New stage", type: 'stage' },
        { key: 'status', label: "New status", type: 'select', options: [['', 'Unchanged'], ['open', "Open"], ['won', "Won"], ['lost', "Lost"], ['abandoned', "Abandoned"]] },
        { key: 'lost_reason', label: 'Verlustgrund', type: 'text', placeholder: 'Preis zu hoch', showIf: { field: 'status', in: ['lost'] } },
        { key: 'name', label: "New name", type: 'text' },
        { key: 'value', label: "Value", type: 'text', placeholder: '{{var.summe}}' },
        { key: 'currency', label: "Currency", type: 'text', placeholder: 'EUR' },
        { key: 'expected_close_date', label: 'Erwarteter Abschluss (JJJJ-MM-TT)', type: 'text', placeholder: '{{var.abschluss}}' },
        { key: 'value_mode', label: "Value", type: 'select', options: [['set', 'Set'], ['add', 'Increase by this amount'], ['multiply', 'Multiply by this factor']], default: 'set' },
        { key: 'assigned_to', label: 'Besitzer', type: 'user' },
        { key: 'if_missing', label: 'If no deal is found', type: 'select', options: [['continue', "Continue"], ['error', "Error"], ['create', "Create deal"]], default: 'continue' },
      ],
      sample: { source: 'current', value: '{{var.summe}}', value_mode: 'set' },
    },
    run: (run, step, vars) => {
      const loc = run.location_id;
      let opp: any;
      if (step.source === 'id') opp = db.get('SELECT * FROM opportunities WHERE id = ? AND location_id = ?', text(step.deal_id, vars).trim(), loc);
      else {
        opp = db.get(`SELECT * FROM opportunities WHERE contact_id = ? AND location_id = ? AND status = 'open' ${step.pipeline_id ? 'AND pipeline_id = ?' : ''} ORDER BY updated_at DESC LIMIT 1`, run.contact_id, loc, ...(step.pipeline_id ? [step.pipeline_id] : []));
      }
      const patch: Record<string, any> = {};
      if (step.name) patch.name = text(step.name, vars);
      if (step.status) patch.status = step.status;
      // A lost deal needs a reason: the step's own, otherwise one that says "automation".
      if (step.status === 'lost') patch.lost_reason = text(step.lost_reason, vars).trim() || AUTO_LOST_REASON;
      if (step.currency) patch.currency = text(step.currency, vars).trim();
      if (step.expected_close_date) patch.expected_close_date = text(step.expected_close_date, vars).trim();
      if (step.assigned_to) patch.assigned_to = step.assigned_to;
      if (step.stage_id) patch.stage_id = step.stage_id;
      // A cleared field (null, as the editor saves it) means "leave the value alone".
      if (step.value !== undefined && step.value !== null && String(step.value).trim() !== '') {
        const n = parseNumber(text(step.value, vars));
        if (Number.isNaN(n)) throw new Error(text(step.value, vars).trim() ? `Value “${preview(text(step.value, vars), 30)}” is not a number` : "Value is empty");
        patch.value = step.value_mode === 'add' ? Number(opp?.value ?? 0) + n : step.value_mode === 'multiply' ? Number(opp?.value ?? 0) * n : n;
      }
      if (!opp) {
        if (step.if_missing === 'create' && step.pipeline_id) {
          const o = createOpportunity(app, loc, { pipeline_id: step.pipeline_id, stage_id: step.stage_id, contact_id: run.contact_id, name: patch.name, value: patch.value, status: patch.status, lost_reason: patch.lost_reason, currency: patch.currency, expected_close_date: patch.expected_close_date, assigned_to: patch.assigned_to, source: 'Workflow' });
          return { result: `Deal angelegt: ${o.name}`, vars: { deal_id: o.id }, output: o };
        }
        if (step.if_missing === 'error') throw new Error("No deal found");
        return { result: 'No deal found; skipped' };
      }
      if (!Object.keys(patch).length) return { result: 'No changes specified' };
      const next = updateOpportunity(app, loc, opp.id, patch);
      return { result: `Deal “${next.name}” updated: ${Object.keys(patch).join(', ')}`, vars: { deal_id: next.id }, output: next };
    },
  });

  // --- task ---------------------------------------------------------------------------------------
  add({
    meta: {
      type: 'update_task',
      label: "Update / complete task",
      category: 'crm',
      icon: 'todo',
      summary: 'Completes or reopens a contact’s tasks, or updates their title, due date, or assignee.',
      doc: 'Selects the contact’s tasks: all open tasks, tasks whose title contains text, or a specific task ID. Completing a task triggers the “Task completed” event.',
      keywords: 'task aufgabe erledigen complete update frist',
      fields: [
        { key: 'match', label: 'Tasks to match', type: 'select', options: [['open', 'All open tasks for the contact'], ['title', 'Title contains…'], ['id', 'Task ID']], default: 'open' },
        { key: 'title_contains', label: "Title contains", type: 'text', showIf: { field: 'match', in: ['title'] } },
        { key: 'task_id', label: 'Aufgaben-ID', type: 'text', showIf: { field: 'match', in: ['id'] } },
        { key: 'action', label: "Action", type: 'select', options: [['complete', 'Abhaken'], ['reopen', "Reopen"], ['update', "Change"]], default: 'complete' },
        { key: 'new_title', label: 'Neuer Titel', type: 'text', showIf: { field: 'action', in: ['update'] } },
        { key: 'due_in_days', label: 'Neue Frist in Tagen', type: 'number', showIf: { field: 'action', in: ['update'] } },
        { key: 'assigned_to', label: 'Assignee', type: 'user', showIf: { field: 'action', in: ['update'] } },
      ],
      sample: { match: 'title', title_contains: "Quote", action: 'complete' },
    },
    run: (run, step, vars) => {
      const loc = run.location_id;
      let tasks: any[];
      if (step.match === 'id') tasks = db.all('SELECT * FROM tasks WHERE id = ? AND location_id = ?', text(step.task_id, vars).trim(), loc);
      else {
        tasks = db.all('SELECT * FROM tasks WHERE contact_id = ? AND location_id = ? ORDER BY created_at DESC LIMIT 200', run.contact_id, loc);
        if (step.match === 'title') tasks = tasks.filter((t) => String(t.title).toLowerCase().includes(text(step.title_contains, vars).toLowerCase()));
        if (step.action !== 'reopen') tasks = tasks.filter((t) => !t.done);
        else tasks = tasks.filter((t) => t.done);
      }
      if (!tasks.length) return { result: 'Keine passende Aufgabe' };
      let n = 0;
      for (const t of tasks) {
        const patch: Record<string, any> = {};
        if (step.action === 'complete') (patch.done = 1), (patch.completed_at = now());
        else if (step.action === 'reopen') (patch.done = 0), (patch.completed_at = null);
        else {
          if (step.new_title) patch.title = text(step.new_title, vars).slice(0, 300);
          if (step.due_in_days !== undefined && step.due_in_days !== '') patch.due_at = new Date(Date.now() + Number(step.due_in_days) * 864e5).toISOString();
          if (step.assigned_to) patch.assigned_to = step.assigned_to;
        }
        if (!Object.keys(patch).length) continue;
        db.update('tasks', t.id, patch, loc);
        n++;
        if (step.action === 'complete') app.events.emit(loc, 'task.completed', { contactId: t.contact_id ?? undefined, task: { ...t, ...patch }, viaWorkflow: run.workflow_id, wfDepth: Number(run.event?.wfDepth ?? 0) + 1 });
      }
      return { result: `${n} task${n === 1 ? '' : 's'} ${step.action === 'complete' ? 'completed' : step.action === 'reopen' ? 'reopened' : 'updated'}` };
    },
  });

  // --- appointments -------------------------------------------------------------------------------
  add({
    meta: {
      type: 'create_appointment',
      label: "Create appointment",
      category: 'sales',
      icon: 'calendars',
      summary: 'Books an appointment for the contact on a calendar.',
      doc: 'Choose a time in X hours, days, or business days, or enter a date (for example, {{var.slot}}) using the sub-account’s time zone. The calendar sets the duration. If “Check availability” is off, the appointment can be booked outside normal hours. The calendar’s confirmation email and tags work as they do for a regular booking; {{var.appointment_id}} stores the appointment ID.',
      keywords: 'termin appointment buchen calendar kalender',
      fields: [
        { key: 'calendar_id', label: "Calendars", type: 'calendar', required: true },
        ...whenFields(),
        { key: 'notes', label: "Notes", type: 'textarea' },
        { key: 'check', label: 'Check availability (otherwise always book)', type: 'bool' },
      ],
      provides: ['var.appointment_id'],
      sample: { when: 'in', amount: 2, unit: 'business_days', time: '10:00' },
    },
    run: (run, step, vars) => {
      const cal = parseJson(db.get<any>('SELECT * FROM calendars WHERE id = ? AND location_id = ?', step.calendar_id, run.location_id), ['availability', 'settings']) as CalendarRow | undefined;
      if (!cal) throw new Error("Calendar not found");
      const start = whenDate(run, step, vars);
      const appt = bookAppointment(app, cal, { start: start.toISOString(), contact: { id: run.contact_id }, notes: text(step.notes, vars), source: 'Workflow', skipCheck: !step.check });
      return { result: `Appointment booked: ${start.toISOString()}`, vars: { appointment_id: appt.id }, output: { id: appt.id, start_at: appt.start_at } };
    },
  });

  add({
    meta: {
      type: 'update_appointment',
      label: "Update / cancel appointment",
      category: 'sales',
      icon: 'calendars',
      summary: 'Cancels, confirms, marks, or reschedules the contact’s next appointment.',
      doc: 'Choose the contact’s next upcoming (or most recent) appointment, or provide an appointment ID. Available actions are cancel, confirm, mark as showed, mark as no-show, or reschedule. Rescheduling triggers “Appointment rescheduled”; other actions trigger “Appointment status changed.”',
      keywords: 'termin appointment absagen cancel verschieben reschedule noshow',
      fields: [
        { key: 'which', label: 'Appointment to update', type: 'select', options: [['next', 'Next upcoming'], ['last', 'Most recent'], ['id', 'Appointment ID']], default: 'next' },
        { key: 'appointment_id', label: 'Appointment ID', type: 'text', placeholder: '{{var.appointment_id}}', showIf: { field: 'which', in: ['id'] } },
        { key: 'action', label: "Action", type: 'select', options: [['cancelled', 'Cancel'], ['confirmed', "Confirm"], ['showed', 'Mark as showed'], ['noshow', 'Mark as no-show'], ['reschedule', 'Reschedule']], default: 'cancelled' },
        ...whenFields('new_').map((f) => ({ ...f, showIf: { field: 'action', in: ['reschedule'] } })),
      ],
      sample: { which: 'next', action: 'cancelled' },
    },
    run: (run, step, vars) => {
      const loc = run.location_id;
      let a: any;
      if (step.which === 'id') a = db.get('SELECT * FROM appointments WHERE id = ? AND location_id = ?', text(step.appointment_id, vars).trim(), loc);
      else if (step.which === 'last') a = db.get(`SELECT * FROM appointments WHERE contact_id = ? AND location_id = ? AND status != 'blocked' ORDER BY start_at DESC LIMIT 1`, run.contact_id, loc);
      else a = db.get(`SELECT * FROM appointments WHERE contact_id = ? AND location_id = ? AND status = 'confirmed' AND start_at >= ? ORDER BY start_at LIMIT 1`, run.contact_id, loc, now());
      if (!a) return { result: 'No matching appointment found' };
      const action = String(step.action ?? 'cancelled');
      if (action === 'reschedule') {
        const start = whenDate(run, step, vars, 'new_');
        const dur = Date.parse(a.end_at) - Date.parse(a.start_at);
        db.update('appointments', a.id, { start_at: start.toISOString(), end_at: new Date(start.getTime() + dur).toISOString(), reminder_sent: 0 });
        const next = db.get<any>('SELECT * FROM appointments WHERE id = ?', a.id)!;
        logActivity(app, loc, a.contact_id, 'appointment.rescheduled', `Appointment rescheduled to ${start.toISOString()}`);
        app.events.emit(loc, 'appointment.rescheduled', { contactId: a.contact_id, appointment: next, previousStart: a.start_at, calendarId: a.calendar_id, viaWorkflow: run.workflow_id, wfDepth: Number(run.event?.wfDepth ?? 0) + 1 });
        return { result: `Appointment rescheduled to ${start.toISOString()}`, output: next };
      }
      if (!['cancelled', 'confirmed', 'showed', 'noshow'].includes(action)) throw new Error("Unknown action");
      if (a.status === action) return { result: `Appointment is already “${action}”` };
      db.update('appointments', a.id, { status: action });
      logActivity(app, loc, a.contact_id, 'appointment.status_changed', `Appointment: ${action}`);
      app.events.emit(loc, 'appointment.status_changed', { contactId: a.contact_id, appointment: { ...a, status: action }, status: action, calendarId: a.calendar_id, viaWorkflow: run.workflow_id, wfDepth: Number(run.event?.wfDepth ?? 0) + 1 });
      return { result: `Appointment: ${action}` };
    },
  });

  // --- DND per channel ----------------------------------------------------------------------------
  const DND_CHANNELS: [string, string][] = [['all', "All channels"], ['email', 'Email'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['call', "Calls"], ['chat', "Live chat"]];
  add({
    meta: {
      type: 'update_dnd',
      label: "DND per channel",
      category: 'crm',
      icon: 'dnd',
      summary: 'Turns Do Not Disturb on or off for selected channels or all channels.',
      doc: '“All channels” updates the contact’s general Do Not Disturb setting. Individual channels (email, SMS, WhatsApp) are checked when sending from workflows, campaigns, and the inbox; calls are recorded in the contact timeline. A manually sent message can override DND.',
      keywords: 'dnd do not disturb opt out unsubscribe',
      fields: [
        { key: 'value', label: "Action", type: 'select', options: [['on', 'Turn on Do Not Disturb'], ['off', 'Turn off Do Not Disturb']], default: 'on' },
        { key: 'channels', label: "Channels", type: 'tags', default: ['all'], help: 'Comma-separated: all, email, sms, whatsapp, call, chat' },
      ],
      sample: { value: 'on', channels: ['sms', 'whatsapp'] },
    },
    run: (run, step) => {
      const on = step.value !== 'off';
      const chosen: string[] = (Array.isArray(step.channels) && step.channels.length ? step.channels : ['all']).map((c: unknown) => String(c).trim().toLowerCase()).filter((c: string) => DND_CHANNELS.some((d) => d[0] === c));
      if (!chosen.length) throw new Error("No valid channel selected (all, email, sms, whatsapp, call, chat)");
      for (const ch of chosen) {
        if (ch === 'all') {
          db.update('contacts', run.contact_id, { dnd: on ? 1 : 0, updated_at: now() }, run.location_id);
          if (!on) db.run('DELETE FROM wfx_dnd WHERE contact_id = ?', run.contact_id);
        } else if (on) db.run('INSERT OR REPLACE INTO wfx_dnd (contact_id, channel, at) VALUES (?, ?, ?)', run.contact_id, ch, now());
        else db.run('DELETE FROM wfx_dnd WHERE contact_id = ? AND channel = ?', run.contact_id, ch);
      }
      logActivity(app, run.location_id, run.contact_id, 'dnd.changed', `Do Not Disturb ${on ? 'on' : 'off'}: ${chosen.join(', ')}`);
      return { result: `Do Not Disturb ${on ? 'on' : 'off'} (${chosen.join(', ')})` };
    },
  });

  // --- tags with conditions -----------------------------------------------------------------------
  add({
    meta: {
      type: 'tag_if',
      label: "Tags by condition",
      category: 'crm',
      icon: 'tag',
      summary: 'Adds or removes tags when a condition matches, and applies different tags otherwise.',
      doc: 'When the condition matches, the action applies “Add” and “Remove”; otherwise, it applies “Add if false” and “Remove if false.” This avoids a separate if/else step for segments such as “budget over 1000 → vip, otherwise standard.”',
      keywords: 'tag segment bedingung conditional',
      fields: [
        ...CONDITIONS,
        { key: 'add', label: "Add", type: 'tags' },
        { key: 'remove', label: "Remove", type: 'tags' },
        { key: 'else_add', label: 'Add if false', type: 'tags' },
        { key: 'else_remove', label: 'Remove if false', type: 'tags' },
      ],
      sample: { expression: 'number(contact.custom.budget) > 1000', add: ['vip'], else_add: ['standard'] },
    },
    run: (run, step, vars) => {
      const ok = !((Array.isArray(step.conditions) && step.conditions.length) || String(step.expression ?? '').trim()) ? true : gate(step, vars);
      const addT = (ok ? step.add : step.else_add) ?? [];
      const rem = (ok ? step.remove : step.else_remove) ?? [];
      const clean = (l: unknown[]) => l.map((t) => text(t, vars).trim()).filter(Boolean);
      if (clean(addT).length) addTags(app, run.location_id, run.contact_id, clean(addT));
      if (clean(rem).length) removeTags(app, run.location_id, run.contact_id, clean(rem));
      return { result: `${ok ? 'Condition matched' : 'Condition did not match'}: +${clean(addT).join(', ') || '–'} −${clean(rem).join(', ') || '–'}` };
    },
  });

  // --- assign user (round robin with weights) -----------------------------------------------------
  add({
    meta: {
      type: 'assign_user',
      label: "Assign user (round robin)",
      category: 'crm',
      icon: 'contact',
      summary: 'Assigns the contact and/or deal to a team member using weighted round-robin.',
      doc: 'If no members are selected, all sub-account team members participate with a weight of 1. Weights control each member’s share (2 = twice as often). Each step remembers its position, so assignments stay balanced across restarts. {{var.assigned_user.name}} contains the selected member.',
      keywords: 'round robin assign owner distribute',
      fields: [
        { key: 'rows', label: 'Team members and weights (blank = all, weight 1)', type: 'rows', addLabel: '+ Member', rows: [{ key: 'user_id', label: 'User', type: 'user' }, { key: 'weight', label: "Weight", type: 'number', default: 1 }] },
        { key: 'target', label: "Assign to", type: 'select', options: [['contact', "Contact"], ['opportunity', 'Contact’s open deals'], ['both', 'Contact and deal']], default: 'contact' },
        { key: 'skip_if_assigned', label: 'Do not change if already assigned', type: 'bool' },
        { key: 'task_notify', label: 'Send the selected member a push notification', type: 'bool' },
      ],
      provides: ['var.assigned_user'],
      sample: { target: 'both' },
    },
    run: async (run, step, vars) => {
      const loc = run.location_id;
      const team = userMap(loc);
      const rows = rowsOf<{ user_id: string; weight: number }>(step.rows, ['user_id']);
      const cands = (rows.length ? rows.map((r) => ({ id: String(r.user_id), weight: Math.max(0, Number(r.weight ?? 1)) })) : [...team.keys()].map((id) => ({ id, weight: 1 }))).filter((c) => team.has(c.id) || db.get('SELECT 1 FROM users WHERE id = ?', c.id));
      if (!cands.length) throw new Error("No team member to assign");
      const contact = getContact(app, loc, run.contact_id);
      if (step.skip_if_assigned && contact?.assigned_to) return { result: 'Already assigned; no changes made' };
      const uid = nextWeighted(app, loc, `${run.workflow_id}:${step.id}`, cands);
      if (!uid) throw new Error("All weights are 0");
      const user = db.get<any>('SELECT id, name, email FROM users WHERE id = ?', uid)!;
      const target = String(step.target ?? 'contact');
      if (target === 'contact' || target === 'both') db.update('contacts', run.contact_id, { assigned_to: uid, updated_at: now() }, loc);
      if (target === 'opportunity' || target === 'both') db.run(`UPDATE opportunities SET assigned_to = ?, updated_at = ? WHERE contact_id = ? AND location_id = ? AND status = 'open'`, uid, now(), run.contact_id, loc);
      logActivity(app, loc, run.contact_id, 'assigned', `Assigned to ${user.name}`);
      if (step.task_notify) void Promise.resolve(app.services.pushNotify?.({ userIds: [uid], kind: 'tasks', title: 'New assignment', body: String(vars.contact?.name ?? ''), url: `/app/contacts/${run.contact_id}`, tag: `assign-${run.contact_id}` })).catch(() => {});
      return { result: `Assigned to ${user.name}`, vars: { assigned_user: { id: user.id, name: user.name, email: user.email } }, output: { id: user.id, name: user.name } };
    },
  });

  // --- remove from all workflows ------------------------------------------------------------------
  add({
    meta: {
      type: 'remove_all_workflows',
      label: "Remove from all workflows",
      category: 'flow',
      icon: 'stop',
      summary: 'Stops all active and waiting workflows for the contact.',
      doc: 'Useful after a purchase, unsubscribe, or appointment booking: all other follow-up sequences stop immediately. The current workflow is left unchanged by default.',
      keywords: 'stop all workflows remove unsubscribe',
      fields: [{ key: 'keep_current', label: 'Keep this workflow running', type: 'bool', default: true }],
      sample: { keep_current: true },
    },
    run: (run, step) => {
      const keep = step.keep_current !== false;
      const r = db.run(`UPDATE workflow_runs SET status = 'stopped', updated_at = ? WHERE contact_id = ? AND location_id = ? AND status IN ('active','waiting') ${keep ? 'AND id != ?' : ''}`, now(), run.contact_id, run.location_id, ...(keep ? [run.id] : []));
      return { result: `${r.changes} workflow run${r.changes === 1 ? '' : 's'} stopped` };
    },
  });

  // --- internal notification ----------------------------------------------------------------------
  add({
    meta: {
      type: 'notify_user',
      label: "Internal notification",
      category: 'messaging',
      icon: 'notify',
      summary: 'Notifies the team in the app, by push, email, or SMS—for example, the contact’s assignee.',
      doc: 'Choose the contact’s assignee (or everyone if unassigned), specific team members, or the entire team. Channels include in-app notifications, web push, email, and SMS to fixed numbers. Add placeholders to the title and message; the notification links to the contact.',
      keywords: 'internal notification team members push sms email',
      fields: [
        { key: 'recipients', label: 'Recipients', type: 'select', options: [['owner', 'Contact assignee (or everyone)'], ['users', 'Selected team members'], ['all', 'Entire team']], default: 'owner' },
        { key: 'user_ids', label: 'Team members', type: 'users', showIf: { field: 'recipients', in: ['users'] } },
        { key: 'channels', label: "Channels", type: 'tags', default: ['app', 'push'], help: 'app, push, email, sms' },
        { key: 'sms_to', label: 'SMS numbers (comma-separated)', type: 'text', showIf: { field: 'channels', in: ['sms'] } },
        { key: 'title', label: "Title", type: 'text', default: 'New lead: {{contact.name}}' },
        { key: 'body', label: 'Message', type: 'textarea', default: '{{contact.name}} ({{contact.email}})' },
      ],
      sample: { recipients: 'owner', channels: ['app', 'push', 'email'], title: 'New lead: {{contact.name}}', body: '{{contact.email}}' },
    },
    run: async (run, step, vars) => {
      const loc = run.location_id;
      const title = text(step.title, vars).slice(0, 120) || 'Notification';
      const body = text(step.body, vars);
      const channels: string[] = (Array.isArray(step.channels) && step.channels.length ? step.channels : ['app']).map((c: unknown) => String(c).trim().toLowerCase());
      const team = userMap(loc);
      let ids: string[];
      if (step.recipients === 'users') ids = (Array.isArray(step.user_ids) ? step.user_ids : []).map(String).filter((u: string) => team.has(u));
      else if (step.recipients === 'all') ids = [...team.keys()];
      else {
        const owner = getContact(app, loc, run.contact_id)?.assigned_to;
        ids = owner && db.get('SELECT 1 FROM users WHERE id = ?', owner) ? [owner] : [...team.keys()];
      }
      const done: string[] = [];
      const link = `/app/contacts/${run.contact_id}`;
      if (channels.includes('app') && ids.length) {
        let n = 0;
        for (const u of ids) n += Number(app.services.mobileFeed?.({ locationId: loc, type: 'workflow', area: '', userId: u, title, body, link, ref: `wf:${run.id}:${step.id}:${u}` }) ?? 0);
        done.push(`App (${n})`);
      }
      if (channels.includes('push') && ids.length) {
        const r = await Promise.resolve(app.services.pushNotify?.({ userIds: ids, kind: 'tasks', title, body, url: link, tag: `wf-${run.id}` })).catch(() => undefined);
        done.push(`Push (${r?.sent ?? 0})`);
      }
      if (channels.includes('email')) {
        const emails = ids.map((u) => team.get(u)?.email ?? db.get<any>('SELECT email FROM users WHERE id = ?', u)?.email).filter(Boolean);
        for (const e of emails.length ? emails : [undefined]) await notifyTeam(app, loc, title, `${body}\n\n${app.baseUrl()}${link}`, e);
        done.push(`E-Mail (${emails.length || 1})`);
      }
      if (channels.includes('sms')) {
        const numbers = text(step.sms_to, vars).split(/[,;\s]+/).filter(Boolean);
        const l = app.location(loc);
        let sent = 0;
        for (const n of numbers.slice(0, 5)) {
          try {
            await deliverSms(l!, n, `${title}: ${body}`.slice(0, 480));
            sent++;
          } catch (e) {
            throw new Error(`SMS to ${n}: ${(e as Error).message}`);
          }
        }
        done.push(`SMS (${sent})`);
      }
      return { result: done.length ? `Notified via ${done.join(', ')}` : 'No recipients to notify', output: { users: ids.length, channels: done } };
    },
  });

  // --- custom event -------------------------------------------------------------------------------
  add({
    meta: {
      type: 'emit_event',
      label: "Fire custom event",
      category: 'flow',
      icon: 'trigger',
      summary: 'Fires a custom event that other workflows can listen for.',
      doc: 'Provide a name (for example, “onboarding_complete”) and optional JSON data. Other workflows with the “Custom event” trigger start for this contact, so sequences can be linked and shared. Chains are limited to four levels, and a workflow cannot trigger itself.',
      keywords: 'event custom webhook trigger chain',
      fields: [
        { key: 'name', label: 'Event name', type: 'text', placeholder: 'onboarding_complete', required: true },
        { key: 'data', label: 'Data (optional JSON)', type: 'code', placeholder: '{"plan": "{{var.plan}}"}' },
      ],
      sample: { name: 'onboarding_complete', data: '{"plan":"pro"}' },
    },
    run: (run, step, vars) => {
      const name = requireText(text(step.name, vars), 'Name').toLowerCase().replace(/[^a-z0-9_.-]+/g, '_').slice(0, 60);
      let data: Record<string, unknown> = {};
      const raw = text(step.data, vars).trim();
      if (raw) {
        try {
          const j = JSON.parse(raw);
          if (j && typeof j === 'object' && !Array.isArray(j)) data = j;
          else throw new Error('x');
        } catch {
          throw new Error("The data is not a valid JSON object");
        }
      }
      app.events.emit(run.location_id, 'event.custom', { ...data, name, data, contactId: run.contact_id, viaWorkflow: run.workflow_id, wfDepth: Number(run.event?.wfDepth ?? 0) + 1 });
      return { result: `Event “${name}” fired`, output: { name, data } };
    },
  });

  // --- invoices & payment links -------------------------------------------------------------------
  const euro = (v: unknown, vars: Record<string, any>) => {
    const n = parseNumber(text(v, vars));
    if (Number.isNaN(n)) throw new Error(text(v, vars).trim() ? `“${preview(text(v, vars), 30)}” is not a number` : "Amount is missing");
    return Math.round(n * 100);
  };
  const invoiceUrl = (inv: any) => `${app.baseUrl()}/i/${inv.public_token}`;
  add({
    meta: {
      type: 'invoice_create',
      label: "Create invoice / quote",
      category: 'payments',
      icon: 'invoices',
      summary: 'Creates an invoice or quote for the contact and can send it immediately.',
      doc: 'Add line items with a name, quantity, net price (€), and tax rate (blank uses the sub-account default). Invoice numbers come from the invoice counter. “Send” emails or texts a link; online payment is available with Stripe. The action provides {{var.invoice_url}}, {{var.invoice_number}}, and {{var.invoice_id}}.',
      keywords: 'invoice quote payment send',
      fields: [
        { key: 'kind', label: 'Art', type: 'select', options: [['invoice', "Invoice"], ['estimate', "Quote"]], default: 'invoice' },
        { key: 'title', label: "Title", type: 'text', placeholder: 'Consulting for {{contact.company}}' },
        { key: 'rows', label: 'Line items', type: 'rows', addLabel: '+ Line item', rows: [{ key: 'name', label: 'Name', type: 'text' }, { key: 'qty', label: 'Quantity', type: 'number', default: 1 }, { key: 'price', label: "Net price (€)", type: 'text' }, { key: 'tax', label: 'Tax %', type: 'text' }] },
        { key: 'due_days', label: 'Payment due in (days)', type: 'number' },
        { key: 'send', label: 'Send immediately', type: 'bool', default: true },
        { key: 'channel', label: "Channel", type: 'select', options: [['email', 'Email'], ['sms', 'SMS']], default: 'email', showIf: { field: 'send', in: ['true'] } },
        { key: 'subject', label: 'Subject (optional)', type: 'text' },
        { key: 'message', label: 'Message (optional)', type: 'textarea', help: '{{invoice.url}}, {{invoice.number}}, and {{invoice.total}} are available.' },
      ],
      provides: ['var.invoice_url', 'var.invoice_number', 'var.invoice_id'],
      sample: { kind: 'invoice', title: 'Consulting', rows: [{ name: 'Initial consultation', qty: 1, price: '149', tax: '19' }], send: true },
    },
    run: async (run, step, vars) => {
      const loc = run.location_id;
      const items = rowsOf<any>(step.rows, ['name']).map((r) => ({ name: text(r.name, vars), qty: Number(text(r.qty ?? 1, vars)) || 1, price_cents: euro(r.price ?? 0, vars), ...(r.tax !== undefined && String(r.tax).trim() !== '' ? { tax_rate: Number(parseNumber(text(r.tax, vars))) } : {}) }));
      if (!items.length) throw new Error("Give at least one line item");
      const issued = now();
      let inv: any = createInvoice(app, loc, { kind: step.kind === 'estimate' ? 'estimate' : 'invoice', contact_id: run.contact_id, title: text(step.title, vars), items, due_at: step.due_days ? new Date(Date.now() + Number(step.due_days) * 864e5).toISOString() : undefined, issued_at: issued });
      // Sending finalises the invoice (it gets its number then), so the outcome is read afterwards.
      if (step.send !== false) inv = await sendInvoice(app, loc, inv, { channel: step.channel, subject: step.subject ? text(step.subject, vars) : undefined, body: step.message ? text(step.message, vars) : undefined });
      const out: ActionOutcome = { result: `${inv.kind === 'estimate' ? "Quote" : "Invoice"}${inv.number ? ` ${inv.number}` : ''} created${step.send !== false ? ' and sent' : ''}`, vars: { invoice_url: invoiceUrl(inv), invoice_number: inv.number, invoice_id: inv.id }, output: { id: inv.id, number: inv.number, total_cents: inv.total_cents } };
      return out;
    },
  });

  add({
    meta: {
      type: 'payment_link',
      label: "Create payment link",
      category: 'payments',
      icon: 'card',
      summary: 'Creates a payment link to a product checkout page or an invoice for an amount.',
      doc: '“Product” uses a product checkout page (/buy/…) or its external payment link. “Amount” creates an invoice; its link shows “Pay now” once Stripe is configured. The link is available as {{var.payment_url}}; “Send” sends it to the contact as a message.',
      keywords: 'payment link stripe checkout',
      fields: [
        { key: 'mode', label: 'Type', type: 'select', options: [['amount', 'Amount (invoice)'], ['product', "Product"]], default: 'amount' },
        { key: 'product_id', label: "Product", type: 'product', showIf: { field: 'mode', in: ['product'] } },
        { key: 'title', label: "Description", type: 'text', placeholder: 'Deposit', showIf: { field: 'mode', in: ['amount'] } },
        { key: 'amount', label: 'Amount (gross, €)', type: 'text', showIf: { field: 'mode', in: ['amount'] } },
        { key: 'send', label: 'Send payment link in a message', type: 'bool' },
        { key: 'channel', label: "Channel", type: 'select', options: [['email', 'Email'], ['sms', 'SMS']], default: 'email', showIf: { field: 'send', in: ['true'] } },
        { key: 'message', label: "Message", type: 'textarea', default: 'Hi {{contact.first_name|}},\n\nYou can pay securely here: {{var.payment_url}}\n\n{{location.name}}', showIf: { field: 'send', in: ['true'] } },
      ],
      provides: ['var.payment_url'],
      sample: { mode: 'amount', title: 'Deposit', amount: '250' },
    },
    run: async (run, step, vars) => {
      const loc = run.location_id;
      let url: string;
      const out: ActionOutcome = { result: '' };
      if (step.mode === 'product') {
        const p = db.get<any>('SELECT * FROM products WHERE (id = ? OR id = ?) AND location_id = ?', text(step.product_id, vars).trim(), String(step.product_id ?? ''), loc);
        if (!p) throw new Error("Product not found");
        url = p.payment_link || `${app.baseUrl()}/buy/${encodeURIComponent(p.id)}`;
      } else {
        const gross = euro(step.amount, vars);
        if (gross <= 0) throw new Error("The amount must be greater than 0");
        const settings = app.location(loc)?.settings.invoices ?? {};
        const rate = settings.small_business ? 0 : Number(settings.tax_rate ?? 19);
        const draft = createInvoice(app, loc, { kind: 'invoice', contact_id: run.contact_id, title: text(step.title, vars) || "Payment", items: [{ name: text(step.title, vars) || "Payment", qty: 1, price_cents: Math.round(gross / (1 + rate / 100)), tax_rate: rate }] });
        // The customer sees this invoice: it is finalised now (number, freeze).
        const inv = ensureFinal(app, loc, draft.id);
        url = invoiceUrl(inv);
        out.vars = { payment_url: url, invoice_id: inv.id, invoice_number: inv.number };
        app.db.run(`UPDATE invoices SET sent_at = ? WHERE id = ?`, now(), inv.id);
      }
      out.vars = { ...(out.vars ?? {}), payment_url: url };
      if (step.send) {
        const vv = { ...vars, var: { ...(vars.var ?? {}), payment_url: url } };
        const m = await sendToContact(app, loc, { contactId: run.contact_id, channel: step.channel === 'sms' ? 'sms' : 'email', subject: "Payment link", body: render(String(step.message ?? 'You can pay here: {{var.payment_url}}'), vv), source: 'Payment link' });
        if (m.status === 'failed') throw new Error(m.error);
      }
      out.result = `Payment link created${step.send ? ' and sent' : ''}`;
      out.output = { url };
      return out;
    },
  });

  // --- contract from template ---------------------------------------------------------------------
  add({
    meta: {
      type: 'contract_send',
      label: "Create contract from template",
      category: 'payments',
      icon: 'contracts',
      summary: 'Creates a contract from a template for the contact and can send it for signature.',
      doc: 'The template (Contracts → Templates) is filled with contact placeholders ({{contact.name}}, {{contact.company}}, {{var.…}}) and saved as a new contract. “Send” gives the contact a link to review and sign; otherwise, the contract remains a draft. {{var.contract_url}} contains the link.',
      keywords: 'contract document template signature sign',
      fields: [
        { key: 'template_id', label: "Template", type: 'contract_template', help: 'Find contract templates under Contracts → Templates.', required: true },
        { key: 'title', label: 'Title (blank uses the template title)', type: 'text' },
        { key: 'send', label: 'Send for signature', type: 'bool', default: true },
        { key: 'channel', label: "Channel", type: 'select', options: [['email', 'Email'], ['sms', 'SMS']], default: 'email', showIf: { field: 'send', in: ['true'] } },
      ],
      provides: ['var.contract_url', 'var.contract_id'],
      sample: { template_id: '', send: true },
    },
    run: async (run, step, vars) => {
      const loc = run.location_id;
      const tpl = db.get<any>(`SELECT * FROM contracts WHERE id = ? AND location_id = ? AND kind = 'template'`, String(step.template_id ?? ''), loc);
      if (!tpl) throw new Error("Contract template not found");
      const contact = getContact(app, loc, run.contact_id)!;
      const url = (c: any) => `${app.baseUrl()}/s/${c.public_token}`;
      const row = { id: newId(), location_id: loc, kind: 'contract', contact_id: contact.id, title: text(step.title || tpl.title, vars).slice(0, 200), content: render(tpl.content, vars), status: 'draft', public_token: token(24), created_at: now(), updated_at: now() };
      db.insert('contracts', row);
      const out: ActionOutcome = { result: `Contract “${row.title}” created`, vars: { contract_url: url(row), contract_id: row.id }, output: { id: row.id, url: url(row) } };
      if (step.send !== false) {
        db.update('contracts', row.id, { status: 'sent', sent_at: now(), updated_at: now() });
        const v = { contact: contactVars(contact), location: app.location(loc), contract: { title: row.title, url: url(row) } };
        const m = await sendToContact(app, loc, { contactId: contact.id, channel: step.channel === 'sms' ? 'sms' : 'email', subject: render('Please sign: {{contract.title}}', v), body: render('Hi {{contact.first_name|}},\n\nReview and sign your contract here:\n{{contract.url}}\n\nBest,\n{{location.name}}', v), source: 'Contract' });
        if (m.status === 'failed') throw new Error(m.error);
        logActivity(app, loc, contact.id, 'contract.sent', `Contract “${row.title}” sent`);
        out.result += ' and sent';
      }
      return out;
    },
  });

  // --- community ----------------------------------------------------------------------------------
  const group = (loc: string, gid: unknown) => db.get<any>('SELECT * FROM community_groups WHERE id = ? AND location_id = ?', String(gid ?? ''), loc);
  add({
    meta: {
      type: 'community_join',
      label: "Add to community",
      category: 'content',
      icon: 'community',
      summary: 'Adds the contact to a community group.',
      doc: 'The contact becomes a member and triggers “Member joined group.” Group access (tag or course) controls whether they can view it. For groups that allow joining from the community page, this creates a free membership at the selected tier (blank uses the first active tier) and starts the welcome automation.',
      keywords: 'community group member add tier invite',
      fields: [{ key: 'group_id', label: "Group", type: 'group', required: true }, { key: 'tier', label: 'Tier (name or ID; for join-enabled groups)', type: 'text', placeholder: 'Blank uses the first active tier' }],
      sample: { group_id: '', tier: '' },
    },
    run: (run, step) => {
      const g = group(run.location_id, step.group_id);
      if (!g) throw new Error("Community group not found");
      const contact = getContact(app, run.location_id, run.contact_id)!;
      // Groups that let people in by joining (page, tiers, payments) take a real membership.
      const kit = app.services.communityMembers;
      if (kit?.joinMode(g)) return { result: `${g.name}: ${kit.add(g, contact, String(step.tier ?? '').trim())}` };
      const joined = joinGroup(app, g, contact);
      return { result: joined ? `Added to “${g.name}”` : `Already a member of “${g.name}”` };
    },
  });
  add({
    meta: {
      type: 'community_leave',
      label: "Remove from community",
      category: 'content',
      icon: 'community',
      summary: 'Removes the contact from a community group.',
      doc: 'Posts and points are kept; the contact can no longer see the group until they are added again. For join-enabled groups, the membership ends and triggers “Member left the community.”',
      keywords: 'community group remove leave',
      fields: [{ key: 'group_id', label: "Group", type: 'group', required: true }],
      sample: { group_id: '' },
    },
    run: (run, step) => {
      const g = group(run.location_id, step.group_id);
      if (!g) throw new Error("Community group not found");
      const kit = app.services.communityMembers;
      if (kit?.joinMode(g)) return { result: kit.remove(g, { id: run.contact_id }) };
      const r = db.run('DELETE FROM community_members WHERE group_id = ? AND contact_id = ? AND location_id = ?', g.id, run.contact_id, run.location_id);
      return { result: r.changes ? `Removed from “${g.name}”` : `Not a member of “${g.name}”` };
    },
  });

  // --- social draft -------------------------------------------------------------------------------
  add({
    meta: {
      type: 'social_draft',
      label: "Social post draft (with AI)",
      category: 'content',
      icon: 'social',
      summary: 'Creates a Social Planner draft with text you write or generate with AI.',
      doc: 'With "Write with AI," the assistant creates text from your prompt (for example, "Thank {{contact.first_name}} for their five-star review: {{event.comment}}"). The draft is sent to Postiz for approval and is not published. Connected Social Planner channels are required; AI usage counts toward the monthly limit.',
      keywords: 'social post entwurf draft instagram linkedin ki',
      fields: [
        { key: 'channels', label: "Channels", type: 'social_channels' },
        { key: 'mode', label: 'Text', type: 'select', options: [['text', 'Write it yourself'], ['ai', 'Write with AI']], default: 'text' },
        { key: 'body', label: 'Text', type: 'textarea', showIf: { field: 'mode', in: ['text'] } },
        { key: 'prompt', label: 'AI prompt', type: 'textarea', showIf: { field: 'mode', in: ['ai'] } },
      ],
      sample: { mode: 'ai', prompt: 'Write a short thank-you post for this review: {{event.comment}}' },
    },
    run: async (run, step, vars) => {
      if (!app.services.socialPost) throw new Error("The Social Planner is not available");
      let body = text(step.body, vars).trim();
      if (step.mode === 'ai') {
        if (!app.services.aiRun) throw new Error("The AI assistant is not available");
        const prompt = requireText(text(step.prompt, vars), 'Prompt');
        const r = await app.services.aiRun({ locationId: run.location_id, purpose: 'workflow', user: `Write a social media post in English. Return only the finished post, without explanation.\n\n${prompt}`, maxTokens: 700, contactId: run.contact_id });
        body = String(r.text ?? '').trim();
      }
      if (!body) throw new Error("No text for the post");
      const post = await app.services.socialPost(run.location_id, { integrationIds: Array.isArray(step.channels) ? step.channels : [], content: body, type: 'draft', source: 'Workflow' });
      return { result: `Draft created: ${preview(body, 60)}`, output: { id: post?.id, content: body } };
    },
  });

  return defs;
}
