import type { Module } from '../core/app.js';
import { HttpError } from '../core/http.js';
import type { Tool } from './mcp.js';

/**
 * MCP tools of the Team-Kalender (HyperLevel Agent, Claude, ChatGPT, Codex): the booking calendars with their type, team, questions,
 * price and video setting, and booking a slot – with round robin, collective hosts, capacity and payment handled by the same rules as
 * the public booking page. Thin relays onto the REST routes of modules/teamcal.ts (key, member areas and audit log apply).
 */

const LOC = { location_id: { type: 'string', description: 'Sub-account/project ID (from ghl_list_projects)' } };
const obj = (props: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const RO = { readOnlyHint: true, openWorldHint: false };
const W = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };
const q = (params: Record<string, unknown>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  return s.toString() ? `?${s}` : '';
};

const NOTE =
  'Types: single (one person), round_robin (assigns bookings in turn to an available team member), collective (all team members must be available for the appointment), group (class or group with seats and an optional waiting list). Times are ISO timestamps (UTC); display them in the calendar time zone.';

export const TEAMCAL_TOOLS: Tool[] = [
  {
    name: 'ghl_calendar_types',
    title: 'Booking calendars and available times',
    description: `Booking calendars (“appointment types”) in a sub-account, including type, duration, team (members and weights), booking page questions (count), price (full or deposit, in cents), video setting (none, meet, zoom, teams, static), and booking link. With calendar_id and from (YYYY-MM-DD), also returns availability for upcoming days – including available team members for round robin and open seats for groups. ${NOTE}`,
    inputSchema: obj({ ...LOC, calendar_id: { type: 'string', description: 'Only this calendar, with available times' }, from: { type: 'string', description: 'First day of availability, YYYY-MM-DD (defaults to today)' }, days: { type: 'integer', minimum: 1, maximum: 14, description: 'Number of days (defaults to 7)' } }, ['location_id']),
    annotations: RO,
    run: async (call, a) => {
      if (a.calendar_id) {
        const [detail, slots] = await Promise.all([call.api('GET', `/api/team-calendars/${encodeURIComponent(a.calendar_id)}`, { location: a.location_id }), call.api('GET', `/api/team-calendars/${encodeURIComponent(a.calendar_id)}/slots${q({ from: a.from, days: a.days ?? 7 })}`, { location: a.location_id })]);
        const { config, ...summary } = detail;
        return { calendar: { ...summary, questions: (config.questions ?? []).map((x: any) => ({ id: x.id, label: x.label, type: x.type, required: x.required, options: x.options })), policy: config.policy_text, cancel_cutoff_hours: config.cancel_cutoff_hours }, ...slots, link: '/app/calendars' };
      }
      const types = await call.api('GET', '/api/team-calendars/types', { location: a.location_id });
      return { calendars: types, link: '/app/calendars' };
    },
  },
  {
    name: 'ghl_book_slot',
    title: 'Book appointments',
    description: `Books an available time in a booking calendar for a contact (email and first name are required; the contact is created or merged). start must be a time returned by ghl_calendar_types. For round robin, the system assigns a team member according to the calendar rules (use host_id only if the user requests a specific person); collective appointments include everyone. Answer booking page questions with answers ({question_id: answer}). The contact receives a confirmation email, so ask whether they want to book first. Paid calendars return a payment page (status payment_required; send checkout_url to the contact); the appointment is confirmed only after payment. payment=waive books without payment, only when explicitly requested. For a full group, set waitlist=true to add the contact to the waiting list. ${NOTE}`,
    inputSchema: obj(
      {
        ...LOC,
        calendar_id: { type: 'string', description: 'Calendar ID (from ghl_calendar_types)' },
        start: { type: 'string', description: 'ISO start time of an available appointment' },
        email: { type: 'string' },
        first_name: { type: 'string' },
        last_name: { type: 'string' },
        phone: { type: 'string' },
        notes: { type: 'string', description: 'Reason or note for the appointment' },
        answers: { type: 'object', description: 'Answers to booking page questions: {question_id: text | true/false | [choice]}' },
        host_id: { type: 'string', description: 'Assign a specific host (round robin), only when requested' },
        payment: { type: 'string', enum: ['require', 'waive'], description: 'require (default): payment page for paid appointments; waive: book without payment' },
        waitlist: { type: 'boolean', description: 'Add to the waiting list for a full group' },
      },
      ['location_id', 'calendar_id', 'start', 'email', 'first_name'],
    ),
    annotations: W,
    run: async (call, a) => {
      const r = await call.api('POST', `/api/team-calendars/${encodeURIComponent(a.calendar_id)}/book`, { location: a.location_id, body: { start: a.start, email: a.email, first_name: a.first_name, last_name: a.last_name, phone: a.phone, notes: a.notes, answers: a.answers, host_id: a.host_id, payment: a.payment, waitlist: a.waitlist } });
      if (r.status === 'confirmed') {
        const ap = r.appointment;
        return { status: 'confirmed', appointment_id: ap.id, start_at: ap.start_at, end_at: ap.end_at, host: ap.assignee_name || null, hosts: (r.hosts ?? []).map((h: any) => h.name), meeting_url: r.meeting_url || null, manage_url: r.manage_url, link: '/app/calendars' };
      }
      if (r.status === 'payment_required') return { status: 'payment_required', checkout_url: r.checkout_url, expires_at: r.expires_at, due_cents: r.due_cents, currency: r.currency, hint: 'Send the link to the contact. The appointment is confirmed after payment; the time is held until then.' };
      if (r.status === 'waitlisted') return { status: 'waitlisted', hint: 'If a seat opens, the contact will receive an email with a booking link.' };
      throw new HttpError(500, "Unexpected answer");
    },
  },
];

export const teamCalToolsModule: Module = {
  name: 'teamcal-tools',
  register(app) {
    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...TEAMCAL_TOOLS];
  },
};
