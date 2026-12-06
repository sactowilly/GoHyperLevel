import type { Module } from '../core/app.js';
import { HttpError } from '../core/http.js';
import { text as renderText, registerActions, registerTriggers, type ActionDef, type FieldDef, type TriggerMeta } from '../services/wfx-kit.js';
import type { ReportField, ReportSource } from '../services/report-engine.js';
import { contactJoin, lookupTable, userLookup } from '../services/report-sources.js';
import { getOrCreateConversation } from '../services/messaging.js';
import { autoAssign } from '../services/teaminbox-assign.js';
import { PRIORITY_LABEL, STATUS_LABEL, isStatus } from '../services/teaminbox-model.js';
import { addNote, getConv, setAssignee, setPriority, setStatus, settingsOf, type Who } from '../services/teaminbox-store.js';

/**
 * Team-Posteingang in the automations and in Berichte:
 * - triggers: conversation.assigned, conversation.status_changed, conversation.sla_breached (emitted by teaminbox-store / -engine);
 * - steps: assign the conversation, set its status (also snooze) and add an internal note;
 * - report sources: conversations per person and status, and the answers (response times, SLA rate, volume per person).
 */

const sample = {
  conversationId: 'v1',
  conversation: { id: 'v1', contact_name: 'Erika Example', channel: 'email', status: 'open', priority: 'normal', assignee_id: 'u1', assignee_name: 'Anna', last_message: 'Are you available tomorrow?', url: 'https://example.com/app/conversations/v1' },
};

const USER: FieldDef = { key: 'assignee_id', label: "Assigned to", type: 'user', help: 'Leave blank for any person' };

export const INBOX_TRIGGERS: TriggerMeta[] = [
  {
    type: 'conversation.assigned',
    label: "Conversation assigned",
    category: 'messages',
    summary: 'A conversation in the inbox is assigned manually, by a rule, or through round robin.',
    doc: 'Runs on each assignment change, including when an assignment is cleared (then {{event.assigneeId}} is empty). {{event.conversation.assignee_name}}, {{event.by}} (who changed it), and {{event.via}} (user, rule, workflow, etc.) are available. The workflow contact is the conversation’s contact.',
    fields: [USER],
    sample: { ...sample, assigneeId: 'u1', previousAssigneeId: null, teamId: null, by: 'Anna', via: 'user' },
    keywords: 'posteingang inbox zuweisen zugewiesen bearbeiter team konversation round robin',
  },
  {
    type: 'conversation.status_changed',
    label: "Conversation: status changed",
    category: 'messages',
    summary: 'A conversation is closed, waiting for the contact, reopened, or snoozed.',
    doc: 'Runs when the status or snooze time changes. {{event.status}} is open, waiting, or closed; {{event.previous}} is the previous status; and {{event.snoozedUntil}} is the time until which it was snoozed. For example, send a satisfaction survey two days after a conversation is closed. Filter by status to avoid starting on every change.',
    fields: [{ key: 'status', label: "New status", type: 'select', options: [['', 'Any'], ['open', 'Open'], ['waiting', 'Waiting for contact'], ['closed', 'Closed']] }],
    sample: { ...sample, status: 'closed', previous: 'open', snoozedUntil: null, by: 'Anna', via: 'user', reason: '' },
    keywords: 'posteingang inbox status erledigt geschlossen wartet zurückgestellt snooze konversation',
  },
  {
    type: 'conversation.sla_breached',
    label: "Inbox reply deadline missed",
    category: 'messages',
    summary: 'A reply is overdue during business hours (first reply or a follow-up reply).',
    doc: 'Runs once for each overdue timer. {{event.slaKind}} is first (initial reply) or next (follow-up reply), and {{event.dueAt}} is the missed deadline. Typical actions include notifying a manager, raising priority, or assigning the conversation to someone else. Reply deadlines must be enabled under Settings → Team inbox.',
    fields: [{ key: 'sla_kind', label: 'Deadline type', type: 'select', options: [['', 'Both'], ['first', "First response"], ['next', 'Follow-up response']] }],
    sample: { ...sample, slaKind: 'first', dueAt: '2026-11-05T15:00:00.000Z', assigneeId: 'u1' },
    keywords: 'posteingang inbox sla antwortfrist überfällig überschritten antwortzeit',
  },
];

type Filter = (c: Record<string, any>, d: Record<string, any>) => boolean;

/** The sub-account's person who hears about a workflow change (the step names the author "Workflow"). */
const workflow = (name = "workflow"): Who => ({ userId: null, name, via: 'workflow' });

const PRIORITY_OPTIONS = (Object.entries(PRIORITY_LABEL) as [string, string][]).map(([k, v]) => [k, v] as [string, string]);
const STATUS_EN: Record<string, string> = STATUS_LABEL;

const date = (key: string, label: string, sql: string): ReportField => ({ key, label, type: 'date', sql });
const flag = (key: string, label: string, sql: string, yes = "Yes", no = "No"): ReportField => ({ key, label, type: 'boolean', sql: `(CASE WHEN ${sql} THEN 1 ELSE 0 END)`, options: { 1: yes, 0: no } });
const minutesBetween = (from: string, to: string) => `((julianday(${to}) - julianday(${from})) * 1440)`;

const convContact = contactJoin('v.contact_id');
const respContact = contactJoin('r.contact_id');

const CONVERSATIONS: ReportSource = {
  key: 'inbox_conversations',
  label: "Team inbox: conversations",
  description: "Conversations with assignee, team, status, priority, response deadline and the time to the first response – for volume per person.",
  area: 'conversations',
  from: 'conversations v',
  location: 'v.location_id',
  dateField: 'created_at',
  countLabel: "Number of conversations",
  joins: convContact.joins,
  fields: [
    date('created_at', "Started on", 'v.created_at'),
    date('last_message_at', "Last message", 'v.last_message_at'),
    date('first_response_at', 'First response at', 'v.first_response_at'),
    date('closed_at', "Done on", 'v.closed_at'),
    { key: 'assignee', label: "Assignee", type: 'string', sql: 'v.assignee_id', lookup: userLookup, empty: "Unassigned" },
    { key: 'team', label: 'Team', type: 'string', sql: 'v.team_id', lookup: lookupTable('helpdesk_teams', 'name'), empty: "No team" },
    { key: 'status', label: 'Status', type: 'enum', sql: 'v.inbox_status', options: STATUS_LABEL },
    { key: 'priority', label: "Priority", type: 'enum', sql: 'v.priority', options: PRIORITY_LABEL },
    flag('sla_breached', "Response deadline missed", `v.sla_state = 'breached'`, 'Missed', "OK"),
    flag('awaiting', "Waiting for our reply", 'v.awaiting_since IS NOT NULL', "Waiting", "Answered"),
    flag('snoozed', "Snoozed", `v.snoozed_until IS NOT NULL AND v.snoozed_until > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`),
    { key: 'first_response_min', label: "To the first response (minutes)", type: 'number', sql: `(CASE WHEN v.first_response_at IS NOT NULL THEN ${minutesBetween('v.created_at', 'v.first_response_at')} END)`, format: 'minutes' },
    ...convContact.fields,
  ],
  calcs: [{ key: 'open_rate', label: "Share open", sql: `100.0 * SUM(CASE WHEN v.inbox_status != 'closed' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0)`, format: 'percent' }],
};

const RESPONSE_MIN = `COALESCE(r.business_min, ${minutesBetween('r.inbound_at', 'r.responded_at')})`;
const RESPONSES: ReportSource = {
  key: 'inbox_responses',
  label: "Team inbox: replies",
  description: "Every answered message with response time (in business hours), person, deadline and SLA – for response times, volume per person and SLA rate.",
  area: 'conversations',
  from: 'inbox_response_log r',
  location: 'r.location_id',
  dateField: 'responded_at',
  countLabel: "Number of answers",
  joins: respContact.joins,
  fields: [
    date('responded_at', "Answered on", 'r.responded_at'),
    date('inbound_at', "Message received on", 'r.inbound_at'),
    { key: 'kind', label: 'Type', type: 'enum', sql: 'r.kind', options: { first: "First response", next: 'Follow-up response' } },
    { key: 'responder', label: "Answered by", type: 'string', sql: 'r.responder_id', lookup: userLookup, empty: "Unknown" },
    { key: 'assignee', label: "Assignee", type: 'string', sql: 'r.assignee_id', lookup: userLookup, empty: "Unassigned" },
    { key: 'outcome', label: "Result", type: 'enum', sql: 'r.outcome', options: { replied: "Answered", closed: "Closed without a reply", auto_closed: "Closed automatically" } },
    flag('breached', "Deadline missed", 'r.due_at IS NOT NULL AND r.breached = 1', "Missed", "Met"),
    { key: 'response_min', label: "Response time (minutes)", type: 'number', sql: RESPONSE_MIN, format: 'minutes' },
    ...respContact.fields,
  ],
  calcs: [
    { key: 'avg_response', label: "Avg. response time", sql: `AVG(${RESPONSE_MIN})`, format: 'minutes' },
    { key: 'max_response', label: "Longest response time", sql: `MAX(${RESPONSE_MIN})`, format: 'minutes' },
    { key: 'sla_rate', label: "SLA rate", sql: `100.0 * SUM(CASE WHEN r.due_at IS NOT NULL AND r.breached = 0 THEN 1 ELSE 0 END) / NULLIF(SUM(CASE WHEN r.due_at IS NOT NULL THEN 1 ELSE 0 END), 0)`, format: 'percent' },
  ],
};

export const INBOX_REPORT_SOURCES: ReportSource[] = [CONVERSATIONS, RESPONSES];

const same =
  (key: string, ...paths: string[]): Filter =>
  (c, d) =>
    !c[key] || paths.some((p) => String(p.split('.').reduce((o: any, k) => o?.[k], d) ?? '') === String(c[key]));

export const teamInboxAutomationModule: Module = {
  name: 'teaminbox-automation',
  register(app) {
    registerTriggers(app, INBOX_TRIGGERS);
    app.services.workflowTriggerFilters = {
      ...(app.services.workflowTriggerFilters ?? {}),
      'conversation.assigned': same('assignee_id', 'assigneeId'),
      'conversation.status_changed': same('status', 'status'),
      'conversation.sla_breached': same('sla_kind', 'slaKind'),
    };
    app.services.reportSources = [...(app.services.reportSources ?? []), ...INBOX_REPORT_SOURCES];

    /** The conversation of the run's contact (created when the contact has none yet), and the steps' author. */
    const convOf = (run: { location_id: string; contact_id: string }) => {
      if (!run.contact_id) throw new Error("This step needs a contact");
      const cid = getOrCreateConversation(app, run.location_id, run.contact_id);
      return getConv(app, run.location_id, cid);
    };
    const fail = (e: unknown): never => {
      if (e instanceof HttpError) throw new Error(e.message);
      throw e;
    };

    const assign: ActionDef = {
      meta: {
        type: 'inbox_assign',
        label: "Assign conversation",
        category: 'messaging',
        icon: 'user',
        summary: 'Assign the contact’s conversation to a person, use the inbox assignment rules, or clear its assignment.',
        doc: 'Specific person assigns it to that person. Round robin uses the same rules as a new message (contact owner, rules, round robin, or lowest workload; unavailable people are skipped). Automatic assignment must be enabled under Settings → Team inbox. The person is not notified automatically; use an “Internal notification” step for that. The assignee name is available as {{var.inbox_assignee}}.',
        fields: [
          { key: 'mode', label: "How", type: 'select', options: [['user', 'Specific person'], ['auto', 'Round robin using inbox rules'], ['none', 'Clear assignment']], default: 'user' },
          { ...USER, label: 'Person', help: undefined, showIf: { field: 'mode', in: ['user'] } },
        ],
        provides: ['var.inbox_assignee'],
        keywords: 'posteingang inbox zuweisen bearbeiter round robin reihum konversation',
        needs: 'The person needs access to conversations in this sub-account',
        sample: { mode: 'auto' },
      },
      run: (run, step) => {
        try {
          const conv = convOf(run);
          const who = workflow();
          let next = conv;
          if (step.mode === 'none') next = setAssignee(app, who, conv, { userId: null, teamId: null, quiet: true });
          else if (step.mode === 'auto') {
            const s = settingsOf(app, run.location_id);
            if (s.assignment.mode === 'manual') throw new Error("Automatic assignment is turned off (Settings → Team inbox)");
            next = autoAssign(app, conv.id, run.location_id, s, { ...who, via: 'workflow' });
          } else {
            const uid = String(step.assignee_id ?? '').trim();
            if (!uid) throw new Error("Please choose a person");
            next = setAssignee(app, who, conv, { userId: uid, quiet: true });
          }
          const name = next.assignee_id ? (app.db.get<{ name: string }>('SELECT name FROM users WHERE id = ?', next.assignee_id)?.name ?? '') : '';
          return { result: next.assignee_id ? `Assigned to ${name}` : 'No one assigned', vars: { inbox_assignee: name } };
        } catch (e) {
          return fail(e);
        }
      },
    };

    const status: ActionDef = {
      meta: {
        type: 'inbox_set_status',
        label: "Conversation: set status",
        category: 'messaging',
        icon: 'flag',
        summary: 'Set the contact’s conversation to open, waiting, closed, or snoozed.',
        doc: 'Snoozing hides the conversation from the lists until the selected time; a new contact message brings it back immediately. Closing also ends the active reply deadline. You can also change the priority.',
        fields: [
          { key: 'status', label: 'Status', type: 'select', options: [...(Object.entries(STATUS_LABEL) as [string, string][]), ['snooze', "Snooze"]], default: 'closed' },
          { key: 'snooze_hours', label: 'Snooze for (hours)', type: 'number', default: 24, showIf: { field: 'status', in: ['snooze'] } },
          { key: 'priority', label: "Set priority", type: 'select', options: [['', 'Do not change'], ...PRIORITY_OPTIONS], default: '' },
        ],
        keywords: 'posteingang inbox status erledigt schließen warten zurückstellen snooze priorität konversation',
        sample: { status: 'closed' },
      },
      run: (run, step) => {
        try {
          let conv = convOf(run);
          const who = workflow();
          const st = String(step.status ?? 'closed');
          if (st === 'snooze') {
            const hours = Math.min(24 * 365, Math.max(1, Number(step.snooze_hours) || 24));
            conv = setStatus(app, who, conv, { snoozeUntil: new Date(Date.now() + hours * 3600_000).toISOString() });
          } else if (isStatus(st)) conv = setStatus(app, who, conv, { status: st, snoozeUntil: null });
          else throw new Error("Unknown status");
          if (step.priority) conv = setPriority(app, who, conv, step.priority);
          return { result: st === 'snooze' ? `Snoozed until ${conv.snoozed_until}` : `Status: ${STATUS_EN[conv.inbox_status] ?? conv.inbox_status}` };
        } catch (e) {
          return fail(e);
        }
      },
    };
    const note: ActionDef = {
      meta: {
        type: 'inbox_note',
        label: "Internal note on conversation",
        category: 'messaging',
        icon: 'note',
        summary: 'Write an internal note on the contact’s conversation. Only the team can see it; it is never sent to the contact.',
        doc: 'The text can include merge fields. Mention teammates with @FirstName or @FirstName LastName; they receive an in-app and push notification, plus email if enabled. The note appears with a distinct style in the inbox as “Internal note.”',
        fields: [{ key: 'body', label: "Note", type: 'textarea', required: true, placeholder: '@Anna please follow up: {{contact.first_name}} asked about the quote' }],
        keywords: 'posteingang inbox interne notiz erwähnung mention team kommentar konversation',
        sample: { body: '@Anna bitte nachfassen' },
      },
      run: (run, step, vars) => {
        try {
          const conv = convOf(run);
          const body = renderText(step.body, vars).trim();
          if (!body) throw new Error("The note is empty");
          const r = addNote(app, workflow(), conv, body);
          return { result: `Note saved${r.mentioned.length ? ` (${r.mentioned.length} mentioned)` : ''}` };
        } catch (e) {
          return fail(e);
        }
      },
    };
    registerActions(app, [assign, status, note]);
  },
};
