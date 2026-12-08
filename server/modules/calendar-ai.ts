import type { App, Module } from '../core/app.js';
import { bad, notFound } from '../core/http.js';
import { addDaysYmd, formatInTz, ymdInTz } from '../core/time.js';
import { busyFor, computeSlots, type CalendarRow } from './calendars.js';
import type { Tool } from './mcp.js';
import { checkTime, type Issue } from '../services/calview.js';
import { getConfig, membersOf, slotsOfDay } from '../services/teamcal-engine.js';
import { calendarById } from '../services/teamcal-book.js';

/**
 * Calendar AI (HighLevel "Calendar AI", docs/booking.md#calendar-ai): the agent sets up a calendar from a sentence and explains why a
 * time is (not) bookable. The diagnosis reuses the calendar's own rules – the free slots of the day (team calendars: per person), the
 * conflict check of the calendar view (other appointments, buffers, the person's other calendars, Google/Outlook busy times, hours,
 * day/week limits, absences) – plus minimum notice, booking horizon and the slot grid. `GET /api/calendar-ai/explain`, MCP
 * `ghl_calendar_explain_slot` and `ghl_calendar_create` (a relay onto POST /api/calendars, so every check of that route applies).
 */

const REASON: Record<Issue['kind'] | 'notice' | 'horizon' | 'grid' | 'past' | 'team' | 'inactive', string> = {
  appointment: 'Another appointment is scheduled at this time',
  blocked: 'This time is blocked',
  buffer: 'A buffer before or after another appointment applies',
  person: 'This person has an appointment in another calendar',
  busy: 'Busy in the connected Google, Outlook, or iCal calendar',
  hours: 'Outside available booking hours',
  limit: 'The daily or weekly limit has been reached',
  absence: "The person is away",
  notice: 'Too soon (minimum notice period)',
  horizon: 'Too far in the future (booking window)',
  grid: 'Does not match the calendar start-time interval',
  past: 'This time is in the past',
  team: 'No team member is available',
  inactive: 'The calendar is inactive',
};

/** Why `start` is (not) bookable on `cal`: the day's free starts and the reasons that apply. Pure reads. */
export function explainSlot(app: App, cal: CalendarRow, startIso: string, at = new Date()) {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) throw bad("Invalid start time");
  const end = new Date(start.getTime() + cal.duration * 60_000);
  const ymd = ymdInTz(start, cal.timezone);
  const cfg = getConfig(app, cal.id);
  const team = slotsOfDay(app, cal, cfg, ymd, at);
  const free = team ? team.slots.map((s) => s.start) : computeSlots(cal, ymd, busyFor(app, cal, ymd), at);
  const iso = start.toISOString();
  const bookable = !!cal.active && free.includes(iso);
  const reasons: { kind: string; text: string; detail?: string; start_at?: string; end_at?: string }[] = [];
  const add = (kind: keyof typeof REASON, extra: { detail?: string; start_at?: string; end_at?: string } = {}) => {
    if (!reasons.some((r) => r.kind === kind && r.detail === extra.detail && r.start_at === extra.start_at)) reasons.push({ kind, text: REASON[kind], ...extra });
  };
  if (!cal.active) add('inactive');
  if (!bookable) {
    if (start.getTime() < at.getTime()) add('past');
    else if (start.getTime() < at.getTime() + cal.min_notice * 3600_000) add('notice', { detail: `${cal.min_notice} hours' notice required` });
    if (ymd > addDaysYmd(ymdInTz(at, cal.timezone), cal.max_days)) add('horizon', { detail: `${cal.max_days} Tage` });
    const people = cfg.kind === 'single' ? [] : membersOf(app, cal.id).map((m) => m.user_id);
    for (const i of checkTime(app, cal, iso, end.toISOString(), { people })) add(i.kind, { detail: i.label || undefined, start_at: i.start_at, end_at: i.end_at });
    if (!reasons.length) {
      if (!computeSlots(cal, ymd, [], at).includes(iso)) add('grid', { detail: `Every ${cal.interval} minutes` });
      else if (team) add('team');
    }
  }
  const fmt = (v: string) => formatInTz(v, cal.timezone, { weekday: undefined });
  let next: string | null = free.find((s) => s > iso) ?? null;
  for (let i = 1; !next && i <= 14; i++) {
    const d = addDaysYmd(ymd, i);
    const day = slotsOfDay(app, cal, cfg, d, at);
    next = (day ? day.slots.map((s) => s.start) : computeSlots(cal, d, busyFor(app, cal, d), at))[0] ?? null;
  }
  return {
    calendar: { id: cal.id, name: cal.name, timezone: cal.timezone, duration: cal.duration, kind: cfg.kind },
    start: iso,
    start_local: fmt(iso),
    bookable,
    reasons,
    free_that_day: free.slice(0, 24).map((s) => ({ start: s, local: fmt(s) })),
    next_free: next ? { start: next, local: fmt(next) } : null,
  };
}

const LOC = { location_id: { type: 'string', description: 'Sub-account/project ID (from ghl_list_projects)' } };
const obj = (props: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const DAY = { type: 'array', items: { type: 'array', items: { type: 'string' } }, description: 'Time ranges such as [["09:00","12:00"],["13:00","17:00"]]; empty means closed' };

export const CALENDAR_AI_TOOLS: Tool[] = [
  {
    name: 'ghl_calendar_explain_slot',
    title: 'Why is this time (not) bookable?',
    description:
      'Explains whether a start time can be booked in a booking calendar and why: another appointment, buffer, the person’s appointment in another calendar, Google or Outlook busy time, outside available hours, daily or weekly limit, absence, minimum notice, booking window, time interval, or no team member available. Also returns the day’s available times and the next available time. start is an ISO timestamp; report times in the calendar timezone (start_local).',
    inputSchema: obj({ ...LOC, calendar_id: { type: 'string', description: 'Calendar ID (from ghl_calendar_types)' }, start: { type: 'string', description: 'Start time in ISO format, e.g. 2026-11-03T09:00:00+01:00' } }, ['location_id', 'calendar_id', 'start']),
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: (call, a) => call.api('GET', `/api/calendar-ai/explain?calendar_id=${encodeURIComponent(a.calendar_id)}&start=${encodeURIComponent(a.start)}`, { location: a.location_id }),
  },
  {
    name: 'ghl_calendar_create',
    title: 'Create booking calendar',
    description:
      'Creates a booking calendar from a description, for example “30-minute introductory call, Monday–Friday 9:00–17:00, 24 hours’ notice, 15-minute buffer.” Returns a booking link (url). Configure the team, questions, and payment later in the app (Calendar → Edit). Ask before creating the calendar if the duration or hours are unclear.',
    inputSchema: obj(
      {
        ...LOC,
        name: { type: 'string' },
        description: { type: 'string', description: 'Text shown on the booking page' },
        duration: { type: 'integer', minimum: 5, maximum: 720, description: 'Duration in minutes' },
        interval: { type: 'integer', minimum: 5, maximum: 720, description: 'Start-time interval in minutes (defaults to duration)' },
        buffer: { type: 'integer', minimum: 0, maximum: 240, description: 'Buffer before or after appointments, in minutes' },
        min_notice: { type: 'integer', minimum: 0, maximum: 720, description: 'Minimum notice in hours (default: 4)' },
        max_days: { type: 'integer', minimum: 1, maximum: 730, description: 'How many days ahead bookings are allowed (default: 60)' },
        timezone: { type: 'string', description: 'IANA timezone; defaults to the sub-account timezone' },
        availability: { type: 'object', properties: Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, DAY])), additionalProperties: false, description: 'Available times by weekday (mon … sun); omitted days are closed' },
      },
      ['location_id', 'name', 'duration'],
    ),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    run: async (call, a) => {
      const { location_id, ...body } = a;
      const r = await call.api('POST', '/api/calendars', { location: location_id, body });
      return { id: r.id, name: r.name, duration: r.duration, interval: r.interval, buffer: r.buffer, min_notice: r.min_notice, max_days: r.max_days, timezone: r.timezone, availability: r.availability, url: r.url, link: '/app/calendars' };
    },
  },
];

export const calendarAiModule: Module = {
  name: 'calendar-ai',
  register(app) {
    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...CALENDAR_AI_TOOLS];
    app.router.get('/api/calendar-ai/explain', 'location', (ctx) => {
      const cal = calendarById(app, String(ctx.query.get('calendar_id') ?? ''));
      if (!cal || cal.location_id !== ctx.locationId) throw notFound("Calendar not found");
      return explainSlot(app, cal, String(ctx.query.get('start') ?? ''));
    });
  },
};
