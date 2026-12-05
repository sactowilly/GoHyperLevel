/**
 * Living Boards: the built-in widgets. They register through the same `register()` any module uses (see
 * boards-widgets.ts) and read their data through the viewer's own API routes (`w.call`) – so member rights, the SaaS
 * plan and the sub-account filter of those routes apply exactly as on their own pages. Where a route does not offer
 * a filter the widget filters the (already permitted) rows itself.
 */

import type { App } from '../core/app.js';
import { addDaysYmd, hmInTz, ymdInTz, zonedToUtc } from '../core/time.js';
import { DEFAULT_EMBED_HOSTS, checkEmbedUrl } from './boards-embed.js';
import { CHART_PRESETS, KPI_PRESETS, RANGES, presetQuery, type ReportQuery } from './boards-presets.js';
import { loadPage } from './wiki-store.js';
import { WidgetRegistry, type ActionView, type ConfigField, type ListRow, type Tone, type View, type WidgetCtx, type WidgetDef } from './boards-widgets.js';

const euro = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v || 0);
const nameOf = (c: any) => [c?.first_name, c?.last_name].filter(Boolean).join(' ') || c?.contact_name || c?.email || c?.contact_email || c?.phone || "Unknown";
const clip = (s: unknown, n: number) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const qs = (o: Record<string, unknown>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '' && v !== false) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};
const opts = (...pairs: [string, string][]) => pairs;
const msg = (text: string, tone?: Tone): View => ({ kind: 'message', text, tone });

/** Pages a quick action may open, with the API route that decides who may use them. */
export const PAGE_TARGETS: Record<string, { label: string; access: string }> = {
  contacts: { label: "Contacts", access: '/api/contacts' },
  opportunities: { label: 'Opportunities', access: '/api/opportunities' },
  tasks: { label: "Tasks", access: '/api/tasks' },
  pm: { label: "Project planning", access: '/api/pm' },
  calendars: { label: "Calendars", access: '/api/appointments' },
  conversations: { label: "Conversations", access: '/api/conversations' },
  tickets: { label: 'Tickets', access: '/api/tickets' },
  reports: { label: "Reports", access: '/api/reports' },
  invoices: { label: "Invoices & quotes", access: '/api/invoices' },
  wiki: { label: 'Wiki', access: '/api/wiki' },
  canvas: { label: 'Canvas', access: '/api/canvas' },
  calc: { label: "Profit calculator", access: '/api/calc' },
  workflows: { label: "Automations", access: '/api/workflows' },
  'team-chat': { label: "Team chat", access: '/api/team-chat' },
};

// --- numbers and charts ---------------------------------------------------------------------------------------------

const rangeField = (): ConfigField => ({ key: 'range', label: "Period", type: 'select', options: RANGES, default: '' });
const compareField = (): ConfigField => ({ key: 'compare', label: 'Compare with previous period', type: 'select', options: opts(['', 'Use default'], ['yes', "With previous period"], ['no', 'No comparison']), default: '' });

/** The report query a kpi/chart config stands for: saved report, free query or preset, with range and comparison applied. */
async function reportQueryFor(w: WidgetCtx, config: Record<string, unknown>, kind: 'kpi' | 'chart'): Promise<{ query: ReportQuery; viz: string; title: string } | View> {
  let query: ReportQuery | undefined;
  let viz = '';
  let title = '';
  let fixed = false;
  const reportId = String(config.report_id ?? '');
  const free = config.query as ReportQuery | null | undefined;
  if (reportId) {
    const r = await w.call('GET', `/api/reports/library/${encodeURIComponent(reportId)}`).catch(() => null);
    if (!r?.config?.query) return msg('This saved report is no longer available.', 'yellow');
    query = r.config.query;
    viz = String(r.config.viz ?? '');
    title = String(r.name ?? '');
    fixed = !!r.config.fixed_range;
  } else if (free && typeof free === 'object' && free.source) {
    query = JSON.parse(JSON.stringify(free));
  } else {
    const p = presetQuery(kind, String(config.preset ?? ''));
    if (!p) return msg(kind === 'kpi' ? 'Choose a metric in settings.' : 'Choose a chart in settings.', 'gray');
    query = p.query;
    viz = p.viz ?? '';
    title = p.label;
    fixed = p.fixedRange;
  }
  const range = String(config.range ?? '');
  // The person's own choice of a range wins; a fixed range ("open pipeline value") otherwise stays.
  if (range) query!.range = range;
  else if (!fixed && !query!.range) query!.range = kind === 'kpi' ? 'last_30_days' : 'last_90_days';
  const cmp = String(config.compare ?? '');
  if (cmp === 'yes') query!.compare = true;
  else if (cmp === 'no') query!.compare = false;
  return { query: query!, viz, title };
}

async function reportView(w: WidgetCtx, config: Record<string, unknown>, kind: 'kpi' | 'chart'): Promise<View> {
  const q = await reportQueryFor(w, config, kind);
  if ('kind' in q) return q;
  const result = await w.call('POST', '/api/reports/run', { query: q.query });
  const viz = kind === 'kpi' ? 'kpi' : String(config.viz || q.viz || 'bar');
  return { kind: 'report', viz, result, title: q.title, url: '/app/reports' };
}

// --- lists ------------------------------------------------------------------------------------------------------------

const dayDiff = (iso: string | null | undefined, now: Date) => (iso ? Math.floor((now.getTime() - new Date(iso).getTime()) / 864e5) : 0);

async function contactsList(w: WidgetCtx, c: Record<string, any>): Promise<View> {
  let tags: string[] = c.tag ? [String(c.tag)] : [];
  let q = String(c.q ?? '');
  let notTags: string[] = [];
  if (c.smart_list_id) {
    const lists: any[] = await w.call('GET', '/api/smart-lists').catch(() => []);
    const l = lists.find((x) => x.id === c.smart_list_id);
    if (!l) return msg('The saved list no longer exists.', 'yellow');
    tags = [...tags, ...((l.filter?.tags as string[]) ?? [])];
    notTags = (l.filter?.excludeTags as string[]) ?? [];
    q = q || String(l.filter?.q ?? '');
  }
  const sort = c.sort === 'name' ? 'name' : c.sort === 'activity' ? 'activity' : '';
  const params = new URLSearchParams({ limit: String(c.limit), ...(sort ? { sort } : {}), ...(q ? { q } : {}) });
  for (const t of tags) params.append('tag', t);
  for (const t of notTags) params.append('notTag', t);
  const r = await w.call('GET', `/api/contacts?${params}`);
  const rows: ListRow[] = (r.contacts as any[]).map((x) => ({ id: x.id, title: nameOf(x), subtitle: clip(x.company || x.email || x.phone, 60), at: x.created_at, badge: x.tags?.[0] ? { text: String(x.tags[0]), tone: 'blue' as Tone } : undefined, url: `contacts/${x.id}` }));
  return { kind: 'list', rows, total: r.total, empty: 'No contacts match this filter.', url: '/app/contacts' };
}

async function dealsList(w: WidgetCtx, c: Record<string, any>): Promise<View> {
  const status = ['open', 'won', 'lost'].includes(c.status) ? c.status : c.status === 'all' ? 'all' : 'open';
  const [deals, pipes] = await Promise.all([w.call('GET', `/api/opportunities${qs({ status, pipeline_id: c.pipeline_id })}`), w.call('GET', '/api/pipelines').catch(() => [])]);
  const stages = new Map<string, string>();
  for (const p of pipes as any[]) for (const s of p.stages ?? []) stages.set(`${p.id}:${s.id}`, s.name);
  let list = deals as any[];
  if (c.min_value) list = list.filter((d) => Number(d.value) >= Number(c.min_value));
  if (c.max_value) list = list.filter((d) => Number(d.value) <= Number(c.max_value));
  if (c.mine && w.user) list = list.filter((d) => d.assigned_to === w.user!.id);
  if (c.stale_days) list = list.filter((d) => dayDiff(d.stage_changed_at ?? d.updated_at, w.now) >= Number(c.stale_days));
  list = [...list].sort(c.sort === 'oldest' ? (a, b) => String(a.updated_at).localeCompare(String(b.updated_at)) : c.sort === 'recent' ? (a, b) => String(b.updated_at).localeCompare(String(a.updated_at)) : (a, b) => Number(b.value) - Number(a.value));
  const tone: Record<string, Tone> = { open: 'blue', won: 'green', lost: 'red', abandoned: 'gray' };
  const label: Record<string, string> = { open: "Open", won: "Won", lost: "Lost", abandoned: "Abandoned" };
  const rows: ListRow[] = list.slice(0, c.limit).map((d) => ({ id: d.id, title: d.name, subtitle: [nameOf(d), stages.get(`${d.pipeline_id}:${d.stage_id}`)].filter(Boolean).join(' · '), meta: euro(d.value), at: d.updated_at, badge: { text: label[d.status] ?? d.status, tone: tone[d.status] ?? 'gray' }, url: `opportunities?pipeline=${d.pipeline_id}` }));
  return { kind: 'list', rows, total: list.length, empty: 'No deals match this filter.', url: '/app/opportunities' };
}

async function ticketsList(w: WidgetCtx, c: Record<string, any>): Promise<View> {
  const r = await w.call('GET', `/api/tickets${qs({ state: c.ticket_state || 'open', priority: c.ticket_priority, owner: c.mine ? 'me' : '', sort: c.sort === 'priority' ? 'priority' : c.sort === 'oldest' ? 'created' : '', limit: c.limit })}`);
  const tone: Record<string, Tone> = { niedrig: 'gray', normal: 'blue', hoch: 'yellow', dringend: 'red' };
  const rows: ListRow[] = (r.tickets as any[]).map((t) => ({ id: t.id, title: `#${t.number} ${t.subject}`, subtitle: [t.contact_name, t.status].filter(Boolean).join(' · '), at: t.updated_at, badge: { text: String(t.priority), tone: tone[t.priority] ?? 'gray' }, url: `tickets/${t.id}` }));
  return { kind: 'list', rows, total: r.total, empty: 'No tickets match this filter.', url: '/app/tickets' };
}

/** The planner's tasks (the CRM task list is the same table): due filter, "mine", project. */
async function tasksList(w: WidgetCtx, c: Record<string, any>): Promise<View> {
  if (c.mine && !w.user) return msg('"My tasks" requires a personal sign-in.', 'gray');
  const due = String(c.due || 'today_overdue');
  const base = { done: c.show_done ? '' : 'open', assignee: c.mine ? 'me' : '', project_id: c.project_id, sort: 'due', limit: c.limit };
  const get = (extra: Record<string, unknown>) => w.call('GET', `/api/pm/tasks${qs({ ...base, ...extra })}`).then((r: any) => r as { tasks: any[]; total: number });
  let tasks: any[];
  let total: number;
  if (due === 'today_overdue') {
    const [late, today] = await Promise.all([get({ due: 'overdue' }), get({ due: 'today' })]);
    tasks = [...late.tasks, ...today.tasks.filter((t) => !late.tasks.some((l) => l.id === t.id))];
    total = late.total + today.total;
  } else {
    const r = await get(due === 'any' ? {} : { due });
    tasks = r.tasks;
    total = r.total;
  }
  const projects: any[] = await w.call('GET', '/api/pm/projects').catch(() => []);
  const pname = new Map(projects.map((p) => [p.id, p.name]));
  const today = ymdInTz(w.now, w.tz);
  const rows: ListRow[] = tasks.slice(0, c.limit).map((t) => {
    const day = t.due_at ? (/^\d{4}-\d{2}-\d{2}$/.test(String(t.due_at).slice(0, 10)) && String(t.due_at).length <= 10 ? String(t.due_at) : ymdInTz(new Date(t.due_at), w.tz)) : '';
    const late = !t.done && day && day < today;
    return {
      id: t.id,
      title: t.title,
      subtitle: [pname.get(t.project_id), t.contact_name].filter(Boolean).join(' · '),
      meta: day ? (day === today ? "Today" : new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', timeZone: 'UTC' })) : '',
      badge: late ? { text: "Overdue", tone: 'red' as Tone } : t.priority >= 2 ? { text: String(t.priority_label), tone: 'yellow' as Tone } : undefined,
      check: { task_id: t.id, done: !!t.done },
      url: `pm/task/${t.id}`,
    };
  });
  return { kind: 'list', rows, total, empty: due === 'any' ? 'No open tasks.' : 'Nothing to do. Nice work!', url: '/app/pm/my' };
}

const LIST_ACCESS: Record<string, { path: string; label: string }> = {
  contacts: { path: '/api/contacts', label: 'Contacts and tasks' },
  deals: { path: '/api/opportunities', label: 'Opportunities' },
  tasks: { path: '/api/pm/tasks', label: 'Contacts and tasks' },
  tickets: { path: '/api/tickets', label: 'Service' },
};

// --- pipeline, agenda, inbox --------------------------------------------------------------------------------------------

async function pipelineView(w: WidgetCtx, c: Record<string, any>): Promise<View> {
  const pipes: any[] = await w.call('GET', '/api/pipelines');
  const pipe = pipes.find((p) => p.id === c.pipeline_id) ?? pipes[0];
  if (!pipe) return msg('There are no pipelines yet.', 'gray');
  const status = ['open', 'won', 'lost'].includes(c.status) ? c.status : 'open';
  const deals: any[] = await w.call('GET', `/api/opportunities${qs({ pipeline_id: pipe.id, status })}`);
  const columns = (pipe.stages as any[]).map((s) => {
    const mine = deals.filter((d) => d.stage_id === s.id);
    const sorted = [...mine].sort(c.sort === 'recent' ? (a, b) => String(b.updated_at).localeCompare(String(a.updated_at)) : (a, b) => Number(b.value) - Number(a.value));
    return {
      id: s.id,
      title: s.name,
      count: mine.length,
      sum: mine.reduce((n, d) => n + Number(d.value || 0), 0),
      cards: sorted.slice(0, c.cards).map((d) => ({ id: d.id, title: d.name, subtitle: nameOf(d), meta: euro(d.value), url: `opportunities?pipeline=${pipe.id}` })),
    };
  });
  return { kind: 'kanban', columns, title: pipe.name, url: `/app/opportunities?pipeline=${pipe.id}`, empty: 'No deals in this pipeline.' };
}

const dayLabel = (ymd: string, today: string) => {
  if (ymd === today) return "Today";
  if (ymd === addDaysYmd(today, 1)) return "Tomorrow";
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: '2-digit', day: '2-digit', timeZone: 'UTC' });
};

async function agendaView(w: WidgetCtx, c: Record<string, any>): Promise<View> {
  const today = ymdInTz(w.now, w.tz);
  const from = zonedToUtc(today, '00:00', w.tz).toISOString();
  const to = zonedToUtc(addDaysYmd(today, Number(c.days)), '00:00', w.tz).toISOString();
  const list: any[] = await w.call('GET', `/api/appointments${qs({ from, to, calendar_id: c.calendar_id })}`);
  const days = new Map<string, any[]>();
  for (const a of list) {
    if (['cancelled', 'canceled', 'blocked'].includes(a.status)) continue;
    const day = ymdInTz(new Date(a.start_at), w.tz);
    if (day < today) continue;
    (days.get(day) ?? days.set(day, []).get(day)!).push(a);
  }
  const out = [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, items]) => ({
      date,
      label: dayLabel(date, today),
      items: items.slice(0, 8).map((a) => ({ id: a.id, time: hmInTz(new Date(a.start_at), w.tz), title: a.title || nameOf(a), subtitle: [a.calendar_name, a.contact_id ? nameOf(a) : ''].filter(Boolean).join(' · '), url: 'calendars', tone: (a.status === 'confirmed' ? 'blue' : 'gray') as Tone })),
    }));
  return { kind: 'agenda', days: out, empty: `No appointments in the next ${c.days} days.`, url: '/app/calendars' };
}

async function inboxView(w: WidgetCtx, c: Record<string, any>): Promise<View> {
  const list: any[] = await w.call('GET', `/api/conversations${qs({ filter: c.only_unread ? 'unread' : '', channel: c.channel, limit: c.limit })}`);
  const rows: ListRow[] = list.slice(0, c.limit).map((v) => ({
    id: v.id,
    title: nameOf(v),
    // Message text is untrusted: the browser shows it as plain text only.
    subtitle: clip(v.last_message, 120),
    at: v.last_message_at,
    badge: v.unread > 0 ? { text: `${v.unread} neu`, tone: 'blue' as Tone } : undefined,
    url: `conversations/${v.id}`,
  }));
  return { kind: 'list', rows, empty: c.only_unread ? 'You are all caught up.' : 'No conversations yet.', url: '/app/conversations' };
}

// --- knowledge, notes, embed ---------------------------------------------------------------------------------------------

async function wikiView(w: WidgetCtx, c: Record<string, any>): Promise<View> {
  if (!c.page_id) return msg('Choose a wiki page in settings.', 'gray');
  try {
    const { page } = loadPage(w.app, w.ctx, String(c.page_id));
    return { kind: 'markdown', text: page.body.slice(0, 6000), title: page.title, url: `/app/wiki/${page.id}` };
  } catch {
    // Never a hint whether the page exists in another space or sub-account.
    return msg('This page is unavailable (deleted or access denied).', 'yellow');
  }
}

/** The hosts the embed widget may show: the built-in list plus the agency's own (the board module provides `app.services.boardsEmbedHosts`). */
const hostsOf = (app: App): string[] => (app.services.boardsEmbedHosts as (() => string[]) | undefined)?.() ?? DEFAULT_EMBED_HOSTS;

// --- actions --------------------------------------------------------------------------------------------------------------

async function actionsView(w: WidgetCtx, c: Record<string, any>): Promise<View> {
  const list = (c.actions as Record<string, any>[]) ?? [];
  let workflows: any[] | null = null;
  let forms: any[] | null = null;
  const out: ActionView[] = [];
  for (const [i, a] of list.entries()) {
    const base = { id: String(i), label: String(a.label), icon: String(a.icon || ''), kind: a.kind as ActionView['kind'] };
    if (a.kind === 'workflow') {
      if (!w.allowed('/api/workflows')) {
        out.push({ ...base, target: '', enabled: false, why: 'You do not have permission to use automations.' });
        continue;
      }
      workflows ??= await w.call('GET', '/api/workflows').catch(() => []);
      const wf = workflows!.find((x) => x.id === a.workflow_id);
      out.push({ ...base, target: String(a.workflow_id), enabled: !!wf && wf.status === 'active', why: !wf ? 'The automation no longer exists.' : wf.status !== 'active' ? 'The automation is not active.' : undefined });
    } else if (a.kind === 'form') {
      forms ??= await w.call('GET', '/api/forms').catch(() => []);
      const f = forms!.find((x) => x.id === a.form_id);
      out.push({ ...base, target: String(a.form_id), enabled: !!f, why: f ? undefined : 'The form no longer exists.', href: f ? `${w.app.baseUrl()}/f/${f.id}` : undefined });
    } else if (a.kind === 'page') {
      const t = PAGE_TARGETS[String(a.page)];
      out.push({ ...base, target: String(a.page), href: t ? `/app/${a.page}` : undefined, enabled: !!t && w.allowed(t.access), why: !t ? 'Unknown page.' : w.allowed(t.access) ? undefined : `You do not have permission to access “${t.label}”.` });
    } else if (a.kind === 'task') {
      out.push({ ...base, target: '', enabled: w.allowed('/api/tasks'), why: w.allowed('/api/tasks') ? undefined : 'You do not have permission to access contacts and tasks.' });
    } else if (a.kind === 'contact') {
      out.push({ ...base, target: '', enabled: w.allowed('/api/contacts'), why: w.allowed('/api/contacts') ? undefined : 'You do not have permission to access contacts and tasks.' });
    }
  }
  return { kind: 'actions', actions: out };
}

// --- calc, plugin ----------------------------------------------------------------------------------------------------------

async function calcView(w: WidgetCtx, c: Record<string, any>): Promise<View> {
  if (!c.scenario_id) return msg('Choose a calculator scenario in settings.', 'gray');
  const list: any[] = await w.call('GET', '/api/calc/scenarios').catch(() => []);
  const s = list.find((x) => x.id === c.scenario_id);
  if (!s) return msg('This scenario is no longer available.', 'yellow');
  const k = s.summary ?? {};
  return {
    kind: 'numbers',
    title: String(s.name),
    items: [
      { label: 'Net profit / month', value: k.net_profit_month ?? null, format: 'money', tone: (k.net_profit_month ?? 0) >= 0 ? 'green' : 'red' },
      { label: 'Net revenue / month', value: k.revenue_net_month ?? null, format: 'money' },
      { label: "Margin", value: k.margin_pct ?? null, format: 'percent' },
      { label: 'Break-even', value: k.breakeven_customers != null ? `${k.breakeven_customers} customers` : '–' },
    ],
    hint: 'Estimate, not tax advice',
    url: `/app/calc/${s.id}`,
  };
}

async function pluginView(w: WidgetCtx, c: Record<string, any>): Promise<View> {
  const ref = String(c.ref ?? '');
  const [slug, widgetId] = ref.split(':');
  if (!slug || !widgetId) return msg('Choose a plugin widget in settings.', 'gray');
  const svc = w.app.services.plugins;
  if (!svc || !w.ctx.user) return msg('Plugin widgets require a personal sign-in.', 'gray');
  const active: any[] = svc.activeFor(w.ctx.user, w.locationId);
  const a = active.find((x) => x.plugin.slug === slug && (x.manifest.entries.widgets ?? []).some((wd: any) => wd.id === widgetId));
  if (!a) return { kind: 'message', text: 'This plugin is not installed or active here.', tone: 'yellow', action: { label: 'Open marketplace', url: '/app/marketplace' } };
  const wd = a.manifest.entries.widgets.find((x: any) => x.id === widgetId);
  return { kind: 'frame', plugin_id: a.plugin.id, entry: `widget:${widgetId}`, title: wd.title };
}

// --- definitions --------------------------------------------------------------------------------------------------------------

const pick = (o: Record<string, { label: string }>): [string, string][] => Object.entries(o).map(([k, v]) => [k, v.label]);
const SORTS = opts(['', 'Use default'], ['value', 'Highest value first'], ['recent', "Last changed"], ['oldest', 'Longest inactive'], ['name', 'Name'], ['activity', "Last activity"], ['priority', "Priority"]);

export const CORE_WIDGETS: WidgetDef[] = [
  {
    type: 'kpi',
    label: 'Metric',
    description: 'A prominent number with comparison to the previous period, such as open pipeline value, new contacts, or paid revenue.',
    icon: 'gauge',
    category: 'zahlen',
    keywords: ['metric', 'kpi', 'revenue', 'pipeline', 'contacts', 'value'],
    access: '/api/reports',
    accessLabel: 'Dashboard',
    size: { w: 3, h: 2, minW: 2, minH: 2, maxW: 6, maxH: 4 },
    fields: [
      { key: 'preset', label: 'Metric', type: 'select', options: pick(KPI_PRESETS), default: 'open_pipeline_value', hint: 'Or choose a saved report below.' },
      { key: 'report_id', label: 'Saved report', type: 'select', optionsFrom: 'reports', local: true, default: '', hint: 'Replaces the metric above.' },
      rangeField(),
      compareField(),
      { key: 'query', label: 'Custom query', type: 'json', hidden: true, default: null, maxLength: 3000 },
    ],
    validate: (c) => (c.preset && !KPI_PRESETS[String(c.preset)] && !c.report_id && !c.query ? [`Unknown metric “${String(c.preset)}”`] : []),
    data: (w, c) => reportView(w, c, 'kpi'),
  },
  {
    type: 'chart',
    label: "Chart",
    description: 'A line, column, bar, or pie chart of report data, such as revenue per month, contacts by source, or pipeline by stage.',
    icon: 'vizLine',
    category: 'zahlen',
    keywords: ['chart', 'line', 'bar', 'column', 'pie', 'trend', 'report', 'revenue'],
    access: '/api/reports',
    accessLabel: 'Dashboard',
    size: { w: 6, h: 4, minW: 3, minH: 3 },
    fields: [
      { key: 'preset', label: "Chart", type: 'select', options: pick(CHART_PRESETS), default: 'revenue_by_month', hint: 'Or choose a saved report below.' },
      { key: 'report_id', label: 'Saved report', type: 'select', optionsFrom: 'reports', local: true, default: '', hint: 'Replaces the chart above.' },
      { key: 'viz', label: 'Display', type: 'select', options: opts(['', 'Use default'], ['line', "Line"], ['area', 'Area'], ['bar', "Columns"], ['hbar', "Bars"], ['pie', "Pie"], ['donut', "Donut"], ['funnel', "Funnel"]), default: '', cosmetic: true },
      rangeField(),
      compareField(),
      { key: 'query', label: 'Custom query', type: 'json', hidden: true, default: null, maxLength: 3000 },
    ],
    validate: (c) => (c.preset && !CHART_PRESETS[String(c.preset)] && !c.report_id && !c.query ? [`Unknown chart “${String(c.preset)}”`] : []),
    data: (w, c) => reportView(w, c, 'chart'),
  },
  {
    type: 'list',
    label: "List",
    description: 'Contacts, deals, tasks, or tickets as a list or table, with optional filters such as open deals over €5,000.',
    icon: 'list',
    category: 'listen',
    keywords: ['liste', 'tabelle', 'kontakte', 'deals', 'opportunities', 'aufgaben', 'tickets', 'filter', 'offene deals'],
    // Which area applies depends on the entity; the data function checks the one of the chosen entity.
    size: { w: 6, h: 4, minW: 3, minH: 2 },
    fields: [
      { key: 'entity', label: 'Show', type: 'select', options: opts(['deals', 'Deals'], ['contacts', "Contacts"], ['tasks', "Tasks"], ['tickets', 'Tickets']), default: 'deals' },
      { key: 'limit', label: 'Rows', type: 'number', min: 3, max: 30, default: 8, cosmetic: true },
      { key: 'display', label: 'Display', type: 'select', options: opts(['list', "List"], ['table', 'Table']), default: 'list', cosmetic: true },
      { key: 'sort', label: "Sorting", type: 'select', options: SORTS, default: '', showIf: { key: 'entity', in: ['deals', 'contacts', 'tickets'] } },
      { key: 'status', label: 'Status', type: 'select', options: opts(['open', "Open"], ['won', "Won"], ['lost', "Lost"], ['all', "All"]), default: 'open', showIf: { key: 'entity', in: ['deals'] } },
      { key: 'pipeline_id', label: 'Pipeline', type: 'select', optionsFrom: 'pipelines', local: true, default: '', showIf: { key: 'entity', in: ['deals'] } },
      { key: 'min_value', label: 'Minimum value (€)', type: 'number', min: 0, max: 1e9, default: null, showIf: { key: 'entity', in: ['deals'] } },
      { key: 'max_value', label: 'Maximum value (€)', type: 'number', min: 0, max: 1e9, default: null, showIf: { key: 'entity', in: ['deals'] } },
      { key: 'stale_days', label: 'Inactive for at least … days', type: 'number', min: 1, max: 365, default: null, showIf: { key: 'entity', in: ['deals'] } },
      { key: 'tag', label: 'Tag', type: 'text', maxLength: 60, default: '', showIf: { key: 'entity', in: ['contacts'] } },
      { key: 'q', label: 'Search text', type: 'text', maxLength: 80, default: '', showIf: { key: 'entity', in: ['contacts'] } },
      { key: 'smart_list_id', label: 'Saved list', type: 'select', optionsFrom: 'smart_lists', local: true, default: '', showIf: { key: 'entity', in: ['contacts'] } },
      { key: 'due', label: "Due", type: 'select', options: opts(['today_overdue', 'Today & overdue'], ['today', "Today"], ['overdue', "Overdue"], ['week', "Next 7 days"], ['any', 'All open']), default: 'today_overdue', showIf: { key: 'entity', in: ['tasks'] } },
      { key: 'project_id', label: "Project", type: 'select', optionsFrom: 'projects', local: true, default: '', showIf: { key: 'entity', in: ['tasks'] } },
      { key: 'ticket_state', label: 'Status', type: 'select', options: opts(['open', "Open"], ['resolved', "Resolved"], ['done', 'Resolved or closed'], ['all', "All"]), default: 'open', showIf: { key: 'entity', in: ['tickets'] } },
      { key: 'ticket_priority', label: "Priority", type: 'select', options: opts(['', "All"], ['dringend', "Urgent"], ['hoch', 'High'], ['normal', 'Normal'], ['niedrig', "Low"]), default: '', showIf: { key: 'entity', in: ['tickets'] } },
      { key: 'mine', label: 'Mine only', type: 'bool', default: false, showIf: { key: 'entity', in: ['deals', 'tasks', 'tickets'] } },
    ],
    async data(w, c) {
      const a = LIST_ACCESS[String(c.entity)];
      if (!a) return msg('Unknown list.', 'yellow');
      if (!w.allowed(a.path)) return { kind: 'locked', reason: `You do not have permission to access “${a.label}”.` };
      let v: View;
      if (c.entity === 'contacts') v = await contactsList(w, c);
      else if (c.entity === 'deals') v = await dealsList(w, c);
      else if (c.entity === 'tickets') v = await ticketsList(w, c);
      else v = await tasksList(w, c);
      return { ...v, title: { contacts: "Contacts", deals: 'Deals', tasks: "Tasks", tickets: 'Tickets' }[String(c.entity)] } as View;
    },
  },
  {
    type: 'pipeline',
    label: 'Pipeline',
    description: 'A mini Kanban board showing stages, deal counts, total value, and the largest deals in each stage.',
    icon: 'kanban',
    category: 'listen',
    keywords: ['pipeline', 'kanban', 'phasen', 'deals', 'verkauf', 'trichter'],
    access: '/api/opportunities',
    accessLabel: 'Opportunities',
    size: { w: 12, h: 5, minW: 4, minH: 3 },
    fields: [
      { key: 'pipeline_id', label: 'Pipeline', type: 'select', optionsFrom: 'pipelines', local: true, default: '', hint: 'Empty uses the first pipeline.' },
      { key: 'status', label: 'Status', type: 'select', options: opts(['open', "Open"], ['won', "Won"], ['lost', "Lost"]), default: 'open' },
      { key: 'cards', label: 'Deals per stage', type: 'number', min: 1, max: 6, default: 3, cosmetic: true },
      { key: 'sort', label: "Sorting", type: 'select', options: opts(['value', 'Highest value first'], ['recent', "Last changed"]), default: 'value' },
    ],
    data: pipelineView,
  },
  {
    type: 'agenda',
    label: "Appointments",
    description: 'Upcoming appointments grouped by day.',
    icon: 'calendars',
    category: 'planung',
    keywords: ['termine', 'kalender', 'agenda', 'heute', 'woche'],
    access: '/api/appointments',
    accessLabel: "Calendars",
    size: { w: 4, h: 4, minW: 3, minH: 3 },
    fields: [
      { key: 'days', label: 'Days ahead', type: 'number', min: 1, max: 14, default: 7 },
      { key: 'calendar_id', label: "Calendars", type: 'select', optionsFrom: 'calendars', local: true, default: '', hint: 'Empty includes all calendars.' },
    ],
    data: agendaView,
  },
  {
    type: 'inbox',
    label: 'Inbox',
    description: 'Recent conversations with a preview. Click one to open it.',
    icon: 'inbox',
    category: 'planung',
    keywords: ['inbox', 'messages', 'conversations', 'unread', 'email'],
    access: '/api/conversations',
    accessLabel: "Conversations",
    size: { w: 4, h: 4, minW: 3, minH: 3 },
    fields: [
      { key: 'limit', label: 'Conversations', type: 'number', min: 3, max: 15, default: 6, cosmetic: true },
      { key: 'only_unread', label: 'Unread only', type: 'bool', default: false },
      { key: 'channel', label: "Channel", type: 'select', options: opts(['', "All"], ['email', 'Email'], ['sms', 'SMS'], ['chat', "Website chat"], ['whatsapp', 'WhatsApp'], ['messenger', 'Messenger'], ['instagram', 'Instagram']), default: '' },
    ],
    data: inboxView,
  },
  {
    type: 'tasks',
    label: "Tasks",
    description: 'Project tasks such as "my tasks for today," overdue items, or tasks due next week, with checkboxes to complete them.',
    icon: 'tasks',
    category: 'planung',
    keywords: ['tasks', 'to-do', 'today', 'overdue', 'planner', 'projects', 'complete'],
    access: '/api/pm/tasks',
    accessLabel: 'Contacts & tasks',
    size: { w: 4, h: 4, minW: 3, minH: 3 },
    fields: [
      { key: 'due', label: "Due", type: 'select', options: opts(['today_overdue', 'Today & overdue'], ['today', "Today"], ['overdue', "Overdue"], ['week', "Next 7 days"], ['any', 'All open']), default: 'today_overdue' },
      { key: 'mine', label: 'My tasks only', type: 'bool', default: true },
      { key: 'project_id', label: "Project", type: 'select', optionsFrom: 'projects', local: true, default: '', hint: 'Empty includes all projects.' },
      { key: 'limit', label: "Tasks", type: 'number', min: 3, max: 30, default: 8, cosmetic: true },
      { key: 'show_done', label: 'Include completed', type: 'bool', default: false },
    ],
    data: tasksList,
  },
  {
    type: 'wiki',
    label: "Wiki page",
    description: 'Display a wiki page on the board, such as a checklist, rules, or weekly goals.',
    icon: 'wiki',
    category: 'wissen',
    keywords: ['wiki', 'page', 'document', 'knowledge', 'checklist', 'guide'],
    access: '/api/wiki',
    accessLabel: "Wiki & documents",
    size: { w: 4, h: 4, minW: 3, minH: 2 },
    fields: [{ key: 'page_id', label: "Wiki page", type: 'select', optionsFrom: 'wiki_pages', local: true, default: '' }],
    data: wikiView,
  },
  {
    type: 'notes',
    label: "Note",
    description: 'Free-form Markdown text for goals, notes, links, or a message to the team.',
    icon: 'note',
    category: 'wissen',
    keywords: ['note', 'text', 'markdown', 'memo', 'goal'],
    size: { w: 4, h: 3, minW: 2, minH: 2 },
    fields: [{ key: 'text', label: 'Text', type: 'textarea', maxLength: 8000, default: '', placeholder: '**Fett**, *kursiv*, - Listen, [Links](https://…)' }],
    data: (_w, c) => ({ kind: 'markdown', text: String(c.text ?? '') }),
  },
  {
    type: 'embed',
    label: 'Embed',
    description: 'Embed a page (video, document, calendar, Looker Studio, etc.) from an address approved by an administrator.',
    icon: 'monitor',
    category: 'extern',
    keywords: ['embed', 'iframe', 'video', 'youtube', 'google', 'looker', 'page', 'url'],
    risk: 'high',
    size: { w: 6, h: 5, minW: 3, minH: 3 },
    fields: [{ key: 'url', label: 'Address (https)', type: 'url', default: '', placeholder: 'https://www.youtube.com/watch?v=…' }],
    validate: (c, env) => {
      if (!c.url) return [];
      const r = checkEmbedUrl(c.url, hostsOf(env.app));
      return r.ok ? [] : [`Einbettung: ${r.problem}`];
    },
    data: (w, c) => {
      if (!c.url) return msg('Enter an address in settings.', 'gray');
      const r = checkEmbedUrl(c.url, hostsOf(w.app));
      return r.ok ? { kind: 'embed', url: r.url!, title: r.host } : { kind: 'locked', reason: r.problem! };
    },
  },
  {
    type: 'actions',
    label: 'Quick actions',
    description: 'Buttons that start an automation, open a form or page, or quickly create a task or contact.',
    icon: 'trigger',
    category: 'aktionen',
    keywords: ['quick action', 'button', 'action', 'automation', 'workflow', 'form', 'create'],
    risk: 'high',
    size: { w: 4, h: 2, minW: 2, minH: 2 },
    fields: [
      {
        key: 'actions',
        label: 'Buttons',
        type: 'list',
        maxItems: 8,
        default: [],
        item: [
          { key: 'label', label: "Label", type: 'text', maxLength: 40, default: '' },
          { key: 'kind', label: "Action", type: 'select', options: opts(['task', 'Create task'], ['contact', "Add contact"], ['workflow', 'Start automation'], ['form', 'Open form'], ['page', "Open page"]), default: 'task' },
          { key: 'workflow_id', label: 'Automation', type: 'select', optionsFrom: 'workflows', local: true, default: '', showIf: { key: 'kind', in: ['workflow'] } },
          { key: 'form_id', label: "Form", type: 'select', optionsFrom: 'forms', local: true, default: '', showIf: { key: 'kind', in: ['form'] } },
          { key: 'page', label: "Page", type: 'select', options: pick(PAGE_TARGETS), default: 'contacts', showIf: { key: 'kind', in: ['page'] } },
          { key: 'icon', label: "Icon", type: 'text', maxLength: 20, default: '', hidden: true },
        ],
      },
    ],
    validate: (c) => {
      const problems: string[] = [];
      for (const [i, a] of ((c.actions as Record<string, any>[]) ?? []).entries()) {
        if (!String(a.label ?? '').trim()) problems.push(`Button ${i + 1}: label is required`);
        if (a.kind === 'workflow' && !a.workflow_id) problems.push(`Button ${i + 1}: choose an automation`);
        if (a.kind === 'form' && !a.form_id) problems.push(`Button ${i + 1}: choose a form`);
      }
      return problems;
    },
    data: actionsView,
  },
  {
    type: 'calc',
    label: "Profit calculator",
    description: 'Results from a saved profit calculator scenario: net profit, revenue, margin, and break-even.',
    icon: 'calculator',
    category: 'zahlen',
    keywords: ['profit calculator', 'profit', 'margin', 'break-even', 'scenario', 'pricing'],
    access: '/api/calc',
    accessLabel: "Invoices & products",
    size: { w: 4, h: 3, minW: 3, minH: 2 },
    fields: [{ key: 'scenario_id', label: 'Scenario', type: 'select', optionsFrom: 'scenarios', local: true, default: '' }],
    data: calcView,
  },
  {
    type: 'plugin',
    label: 'Plugin widget',
    description: 'A widget from an installed plugin, running in an isolated sandbox.',
    icon: 'puzzle',
    category: 'extern',
    keywords: ['plugin', 'workshop', 'marketplace', 'mini-app', 'widget'],
    size: { w: 4, h: 3, minW: 2, minH: 2 },
    fields: [{ key: 'ref', label: 'Plugin widget', type: 'select', optionsFrom: 'plugin_widgets', default: '' }],
    data: pluginView,
  },
];

/** Registers the built-in widgets. */
export function registerCoreWidgets(reg: WidgetRegistry) {
  for (const d of CORE_WIDGETS) reg.register({ ...d, source: 'core' });
  reg.lock();
}

