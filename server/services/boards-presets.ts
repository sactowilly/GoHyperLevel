/**
 * Living Boards: ready-made numbers and charts. A preset is a report query the report engine already understands
 * (services/report-sources.ts), with a name people (and the agent) can pick. The KPI and chart widgets also take a
 * saved report from the library or a free query – presets just make the common cases one click.
 */

export interface ReportQuery {
  source: string;
  measures: string[];
  group_by?: string[];
  filters?: { field: string; op: string; value?: unknown }[];
  date_field?: string;
  range?: string;
  compare?: boolean;
  sort?: { by: string; dir: 'asc' | 'desc' };
  limit?: number;
}

export interface KpiPreset {
  label: string;
  hint: string;
  query: ReportQuery;
  /** The range stays (e.g. "open pipeline value" is always over everything). */
  fixedRange?: boolean;
}
export interface ChartPreset {
  label: string;
  hint: string;
  viz: 'line' | 'area' | 'bar' | 'hbar' | 'pie' | 'donut' | 'funnel' | 'stacked';
  query: ReportQuery;
  fixedRange?: boolean;
}

const OPEN = { field: 'status', op: 'eq', value: 'open' };
const WON = { field: 'status', op: 'eq', value: 'won' };

export const KPI_PRESETS: Record<string, KpiPreset> = {
  open_pipeline_value: { label: "Open pipeline value", hint: 'Total value of all open deals', fixedRange: true, query: { source: 'opportunities', measures: ['calc:open_value'], range: 'all' } },
  pipeline_forecast: { label: "Revenue forecast (weighted)", hint: "Open deals × probability of their stage", fixedRange: true, query: { source: 'opportunities', measures: ['calc:forecast'], range: 'all' } },
  open_deals: { label: "Open deals", hint: 'Number of open opportunities', fixedRange: true, query: { source: 'opportunities', measures: ['count'], filters: [OPEN], range: 'all' } },
  win_rate: { label: "Win rate", hint: "Won ÷ (won + lost)", query: { source: 'opportunities', measures: ['calc:win_rate'], date_field: 'closed_at', range: 'last_90_days', compare: true } },
  won_revenue: { label: "Won revenue", hint: 'Total value of won deals', query: { source: 'opportunities', measures: ['calc:won_value'], date_field: 'won_at', range: 'this_month', compare: true } },
  new_contacts: { label: "New contacts", hint: 'Neu angelegte Kontakte', query: { source: 'contacts', measures: ['count'], range: 'last_30_days', compare: true } },
  open_tasks: { label: "Open tasks", hint: 'Alle Aufgaben, die noch nicht erledigt sind', fixedRange: true, query: { source: 'tasks', measures: ['calc:open_count'], range: 'all' } },
  overdue_tasks: { label: 'Overdue tasks', hint: 'Open tasks past their due date', fixedRange: true, query: { source: 'tasks', measures: ['count'], filters: [{ field: 'overdue', op: 'is_true' }], range: 'all' } },
  tasks_done: { label: "Completed tasks", hint: 'Tasks completed during the period', query: { source: 'tasks', measures: ['count'], date_field: 'completed_at', filters: [{ field: 'done', op: 'is_true' }], range: 'last_7_days', compare: true } },
  unread_conversations: { label: 'Unread conversations', hint: 'Conversations with unread messages', fixedRange: true, query: { source: 'conversations', measures: ['count'], filters: [{ field: 'unread', op: 'is_true' }], range: 'all' } },
  appointments: { label: "Appointments", hint: 'Appointments booked during the period', query: { source: 'appointments', measures: ['count'], range: 'last_30_days', compare: true } },
  no_show_rate: { label: "No-show rate", hint: "No-show ÷ (showed + no-show)", query: { source: 'appointments', measures: ['calc:no_show_rate'], range: 'last_90_days', compare: true } },
  paid_revenue: { label: "Paid revenue", hint: 'Paid invoices during the period (gross)', query: { source: 'invoices', measures: ['calc:paid_amount'], date_field: 'paid_at', range: 'this_month', compare: true } },
  open_invoices: { label: "Open invoices", hint: 'Sent invoices that have not been paid', fixedRange: true, query: { source: 'invoices', measures: ['calc:open_amount'], range: 'all' } },
  overdue_invoices: { label: "Overdue invoices", hint: 'Open invoices past their due date', fixedRange: true, query: { source: 'invoices', measures: ['calc:overdue_amount'], range: 'all' } },
  mrr: { label: 'MRR', hint: 'Monthly recurring revenue from active subscriptions', fixedRange: true, query: { source: 'subscriptions', measures: ['calc:mrr'], range: 'all' } },
  form_submissions: { label: "Form submissions", hint: 'Forms submitted during the period', query: { source: 'form_submissions', measures: ['count'], range: 'last_30_days', compare: true } },
  calls: { label: "Calls", hint: 'Calls during the period', query: { source: 'calls', measures: ['count'], range: 'last_30_days', compare: true } },
  messages_out: { label: "Outgoing messages", hint: 'Messages sent during the period', query: { source: 'messages', measures: ['calc:outbound'], range: 'last_30_days', compare: true } },
  tickets_open: { label: "Open tickets", hint: 'Tickets that still need attention', fixedRange: true, query: { source: 'tickets', measures: ['count'], filters: [{ field: 'open', op: 'is_true' }], range: 'all' } },
  ticket_sla: { label: "SLA rate", hint: 'Tickets answered within their deadlines', query: { source: 'tickets', measures: ['calc:sla_rate'], range: 'last_90_days', compare: true } },
  csat: { label: 'Customer satisfaction (CSAT)', hint: 'Average ticket rating from 1 to 5', query: { source: 'csat_responses', measures: ['avg:score'], range: 'last_90_days', compare: true } },
};

export const CHART_PRESETS: Record<string, ChartPreset> = {
  leads_by_week: { label: 'New contacts per week', hint: 'Trend in new contacts', viz: 'line', query: { source: 'contacts', measures: ['count'], group_by: ['created_at:week'], range: 'last_90_days', compare: true } },
  leads_by_source: { label: 'Contacts by source', hint: 'Where contacts came from', viz: 'hbar', query: { source: 'contacts', measures: ['count'], group_by: ['source'], range: 'last_90_days', limit: 8 } },
  pipeline_by_stage: { label: 'Pipeline by stage', hint: 'Value of open deals in each stage (funnel)', viz: 'funnel', fixedRange: true, query: { source: 'opportunities', measures: ['sum:value'], group_by: ['stage'], filters: [OPEN], range: 'all' } },
  won_by_month: { label: "Won revenue per month", hint: 'Deals won in the past 12 months', viz: 'bar', query: { source: 'opportunities', measures: ['sum:value'], group_by: ['won_at:month'], filters: [WON], date_field: 'won_at', range: 'last_12_months' } },
  forecast_by_close_month: { label: 'Forecast by close month', hint: 'Open deals by expected close date: weighted forecast and full value', viz: 'bar', fixedRange: true, query: { source: 'opportunities', measures: ['calc:forecast', 'sum:value'], group_by: ['expected_close_date:month'], filters: [OPEN], date_field: 'expected_close_date', range: 'all' } },
  lost_reasons: { label: "Loss reasons", hint: 'Why deals are lost (count and value)', viz: 'hbar', query: { source: 'opportunities', measures: ['count', 'calc:lost_value'], group_by: ['lost_reason'], filters: [{ field: 'status', op: 'eq', value: 'lost' }], date_field: 'lost_at', range: 'last_90_days', limit: 8 } },
  deals_by_owner: { label: 'Open deals by owner', hint: 'Number of open deals per owner', viz: 'hbar', fixedRange: true, query: { source: 'opportunities', measures: ['count'], group_by: ['assigned_to'], filters: [OPEN], range: 'all' } },
  revenue_by_month: { label: "Revenue per month", hint: 'Paid invoices in the past 12 months', viz: 'bar', query: { source: 'invoices', measures: ['calc:paid_amount'], group_by: ['paid_at:month'], date_field: 'paid_at', range: 'last_12_months' } },
  revenue_by_product: { label: "Revenue per product", hint: 'Products generating revenue', viz: 'hbar', query: { source: 'invoice_items', measures: ['calc:paid_revenue'], group_by: ['product'], date_field: 'paid_at', range: 'last_90_days', limit: 10 } },
  mrr_by_interval: { label: "MRR per interval", hint: 'Subscriptions by billing interval', viz: 'donut', fixedRange: true, query: { source: 'subscriptions', measures: ['calc:mrr'], group_by: ['interval'], range: 'all' } },
  appointments_by_week: { label: "Appointments per week", hint: 'Trend in booked appointments', viz: 'line', query: { source: 'appointments', measures: ['count'], group_by: ['start_at:week'], range: 'last_90_days', compare: true } },
  messages_by_channel: { label: "Messages per channel", hint: 'Email, SMS, chat, and more', viz: 'donut', query: { source: 'messages', measures: ['count'], group_by: ['channel'], range: 'last_30_days' } },
  tasks_by_user: { label: 'Open tasks by person', hint: 'Number of open tasks per person', viz: 'hbar', fixedRange: true, query: { source: 'tasks', measures: ['count'], group_by: ['assigned_to'], filters: [{ field: 'done', op: 'is_false' }], range: 'all' } },
  tickets_by_kind: { label: 'Tickets by status', hint: 'New, open, resolved, etc.', viz: 'donut', query: { source: 'tickets', measures: ['count'], group_by: ['status_kind'], range: 'last_90_days' } },
  tickets_by_week: { label: 'Tickets per week', hint: 'New tickets received', viz: 'line', query: { source: 'tickets', measures: ['count'], group_by: ['created_at:week'], range: 'last_90_days', compare: true } },
  calls_by_user: { label: 'Calls per person', hint: 'Calls per team member', viz: 'hbar', query: { source: 'calls', measures: ['count'], group_by: ['user'], range: 'last_30_days' } },
};

export const RANGES: [string, string][] = [
  ['', 'Use default'],
  ['today', "Today"],
  ['yesterday', "Yesterday"],
  ['this_week', "This week"],
  ['last_7_days', "Last 7 days"],
  ['last_30_days', "Last 30 days"],
  ['last_90_days', "Last 90 days"],
  ['this_month', "This month"],
  ['last_month', "Last month"],
  ['this_quarter', "This quarter"],
  ['last_12_months', "Last 12 months"],
  ['this_year', "This year"],
  ['all', "All time"],
];

/** The query a KPI or chart config stands for (before the range and comparison of the config are applied). */
export function presetQuery(kind: 'kpi' | 'chart', preset: string): { query: ReportQuery; viz?: string; label: string; fixedRange: boolean } | null {
  const p = kind === 'kpi' ? KPI_PRESETS[preset] : CHART_PRESETS[preset];
  if (!p) return null;
  return { query: JSON.parse(JSON.stringify(p.query)), viz: 'viz' in p ? (p as ChartPreset).viz : undefined, label: p.label, fixedRange: !!p.fixedRange };
}
