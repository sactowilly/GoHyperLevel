import type { Module } from '../core/app.js';
import type { Lookup, ReportField, ReportSource } from '../services/report-engine.js';
import { contactJoin, lookupTable, userLookup } from '../services/report-sources.js';

/**
 * Helpdesk numbers in Berichte & Dashboards: report sources for tickets (status, priority, owner,
 * category, dates, first-response/resolution minutes, SLA breaches), CSAT answers, NPS answers and
 * customer health scores – registered through app.services.reportSources.
 */

const date = (key: string, label: string, sql: string): ReportField => ({ key, label, type: 'date', sql });
const flag = (key: string, label: string, sql: string, yes = "Yes", no = "No"): ReportField => ({ key, label, type: 'boolean', sql: `(CASE WHEN ${sql} THEN 1 ELSE 0 END)`, options: { 1: yes, 0: no } });
const minutes = (from: string, to: string) => `((julianday(${to}) - julianday(${from})) * 1440)`;

const PRIORITIES = { niedrig: "Low", normal: 'Normal', hoch: 'High', dringend: "Urgent" };
const KINDS = { new: "New", open: "Open", waiting: "Waiting", resolved: "Resolved", closed: "Closed" };
const CSAT = { 1: '1 – very dissatisfied', 2: '2 – dissatisfied', 3: '3 – neutral', 4: '4 – satisfied', 5: '5 – very satisfied' };

/** Ticket stages ("<pipeline>:<stage>", stage ids repeat across pipelines) in pipeline order. */
const ticketStageLookup: Lookup = (db, keys) => {
  const out = new Map<string, { label: string; order: number }>();
  const rows = db.all(
    `SELECT p.id pid, p.name pname, json_extract(s.value, '$.id') sid, json_extract(s.value, '$.name') sname, CAST(s.key AS INTEGER) pos
     FROM ticket_pipelines p, json_each(p.stages) s ORDER BY p.position, p.created_at, p.id`,
  );
  const wanted = new Set(keys);
  const hit = rows.filter((r) => wanted.has(`${r.pid}:${r.sid}`));
  const pipes = [...new Set(hit.map((r) => r.pid))];
  for (const r of hit) out.set(`${r.pid}:${r.sid}`, { label: pipes.length > 1 ? `${r.pname} · ${r.sname}` : String(r.sname), order: pipes.indexOf(r.pid) * 1000 + Number(r.pos) });
  return out;
};

const FIRST_LATE = `(t.first_response_due_at IS NOT NULL AND (t.sla_first_state = 'breached' OR t.first_response_at > t.first_response_due_at))`;
const RESOLUTION_LATE = `(t.resolution_due_at IS NOT NULL AND (t.sla_resolution_state = 'breached' OR t.resolved_at > t.resolution_due_at))`;

const ticketContact = contactJoin('t.contact_id');
const TICKETS: ReportSource = {
  key: 'tickets',
  label: 'Tickets',
  description: "Helpdesk tickets with status, priority, assignees, response and resolution times and SLA",
  area: 'helpdesk',
  from: 'tickets t',
  location: 't.location_id',
  where: 't.merged_into IS NULL',
  dateField: 'created_at',
  requires: ['tickets'],
  countLabel: "Number of tickets",
  joins: ticketContact.joins,
  fields: [
    date('created_at', "Created on", 't.created_at'),
    date('first_response_at', 'First response on', 't.first_response_at'),
    date('resolved_at', 'Resolved on', 't.resolved_at'),
    date('closed_at', "Closed on", 't.closed_at'),
    { key: 'status', label: "Status (stage)", type: 'string', sql: `t.pipeline_id || ':' || t.stage_id`, lookup: ticketStageLookup },
    { key: 'status_kind', label: "Status type", type: 'enum', sql: 't.status_kind', options: KINDS },
    { key: 'priority', label: "Priority", type: 'enum', sql: 't.priority', options: PRIORITIES },
    { key: 'category', label: "Category", type: 'string', sql: 't.category', empty: "No category" },
    { key: 'source', label: "Source", type: 'string', sql: 't.source', empty: "Unknown" },
    { key: 'owner', label: 'Assignee', type: 'string', sql: 't.owner_id', lookup: userLookup, empty: "Unassigned" },
    { key: 'team', label: 'Team', type: 'string', sql: 't.team_id', lookup: lookupTable('helpdesk_teams', 'name'), empty: "No team" },
    { key: 'pipeline', label: "Ticket pipeline", type: 'string', sql: 't.pipeline_id', lookup: lookupTable('ticket_pipelines', 'name') },
    { key: 'tags', label: 'Tags', type: 'tags', sql: 't.tags' },
    { key: 'first_response_min', label: "First response (minutes)", type: 'number', sql: `(CASE WHEN t.first_response_at IS NOT NULL THEN ${minutes('t.created_at', 't.first_response_at')} END)`, format: 'minutes' },
    { key: 'resolution_min', label: "Resolution time (minutes)", type: 'number', sql: `(CASE WHEN t.resolved_at IS NOT NULL THEN ${minutes('t.created_at', 't.resolved_at')} END)`, format: 'minutes' },
    flag('sla_breached', "SLA breached", `${FIRST_LATE} OR ${RESOLUTION_LATE}`, "Breached", "Met"),
    flag('first_response_breached', "SLA first response breached", FIRST_LATE, "Breached", "Met"),
    flag('resolution_breached', "SLA resolution breached", RESOLUTION_LATE, "Breached", "Met"),
    flag('open', "Open", `t.status_kind IN ('new','open','waiting')`, "Open", 'Resolved'),
    { key: 'csat_score', label: "CSAT rating", type: 'number', sql: 't.csat_score', format: 'number' },
    ...ticketContact.fields,
  ],
  calcs: [
    { key: 'sla_rate', label: "SLA rate", sql: `100.0 * SUM(CASE WHEN (t.first_response_due_at IS NOT NULL OR t.resolution_due_at IS NOT NULL) AND NOT (${FIRST_LATE} OR ${RESOLUTION_LATE}) THEN 1 ELSE 0 END) / NULLIF(SUM(CASE WHEN t.first_response_due_at IS NOT NULL OR t.resolution_due_at IS NOT NULL THEN 1 ELSE 0 END), 0)`, format: 'percent', description: "Share of tickets with an SLA where neither the first response nor the resolution was late" },
    { key: 'resolve_rate', label: "Resolution rate", sql: `100.0 * SUM(CASE WHEN t.status_kind IN ('resolved','closed') THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0)`, format: 'percent' },
    { key: 'avg_first_response', label: "Avg. first response", sql: `AVG(CASE WHEN t.first_response_at IS NOT NULL THEN ${minutes('t.created_at', 't.first_response_at')} END)`, format: 'minutes' },
    { key: 'avg_resolution', label: "Avg. resolution time", sql: `AVG(CASE WHEN t.resolved_at IS NOT NULL THEN ${minutes('t.created_at', 't.resolved_at')} END)`, format: 'minutes' },
  ],
};

const csatContact = contactJoin('t.contact_id');
const CSAT_SOURCE: ReportSource = {
  key: 'csat_responses',
  label: "Satisfaction (CSAT)",
  description: "Ratings 1–5 after resolved tickets",
  area: 'helpdesk',
  from: 'tickets t',
  location: 't.location_id',
  where: 't.csat_score IS NOT NULL',
  dateField: 'csat_at',
  requires: ['tickets'],
  countLabel: "Number of ratings",
  joins: csatContact.joins,
  fields: [
    date('csat_at', "Rated on", 't.csat_at'),
    { key: 'score', label: "Rating", type: 'number', sql: 't.csat_score', format: 'number' },
    { key: 'score_label', label: "Rating (level)", type: 'enum', sql: 'CAST(t.csat_score AS TEXT)', options: CSAT },
    flag('satisfied', "Satisfied (4–5)", 't.csat_score >= 4', "Satisfied", "Not satisfied"),
    { key: 'comment', label: "Comment", type: 'string', sql: 't.csat_comment', noGroup: true },
    { key: 'owner', label: 'Assignee', type: 'string', sql: 't.owner_id', lookup: userLookup, empty: "Unassigned" },
    { key: 'category', label: "Category", type: 'string', sql: 't.category', empty: "No category" },
    { key: 'priority', label: "Priority", type: 'enum', sql: 't.priority', options: PRIORITIES },
    ...csatContact.fields,
  ],
  calcs: [
    { key: 'avg_score', label: "Avg. rating", sql: 'AVG(t.csat_score)', format: 'number' },
    { key: 'satisfied_rate', label: "Share satisfied", sql: '100.0 * SUM(CASE WHEN t.csat_score >= 4 THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0)', format: 'percent' },
  ],
};

const npsContact = contactJoin('r.contact_id');
const NPS_SOURCE: ReportSource = {
  key: 'nps_responses',
  label: "Recommendation (NPS)",
  description: "Answers 0–10 to NPS surveys",
  area: 'helpdesk',
  from: 'nps_responses r',
  location: 'r.location_id',
  dateField: 'updated_at',
  requires: ['nps_responses'],
  countLabel: "Number of answers",
  joins: npsContact.joins,
  fields: [
    date('updated_at', "Answered on", 'r.updated_at'),
    { key: 'score', label: "Rating", type: 'number', sql: 'r.score', format: 'number' },
    { key: 'group', label: "Group", type: 'enum', sql: `(CASE WHEN r.score >= 9 THEN 'promoter' WHEN r.score >= 7 THEN 'passive' ELSE 'detractor' END)`, options: { promoter: "Promoter (9–10)", passive: "Passive (7–8)", detractor: "Detractor (0–6)" } },
    { key: 'campaign', label: "Survey", type: 'string', sql: 'r.campaign_id', lookup: lookupTable('nps_campaigns', 'name') },
    { key: 'comment', label: "Comment", type: 'string', sql: 'r.comment', noGroup: true },
    ...npsContact.fields,
  ],
  calcs: [
    { key: 'nps', label: 'NPS', sql: '100.0 * (SUM(CASE WHEN r.score >= 9 THEN 1 ELSE 0 END) - SUM(CASE WHEN r.score <= 6 THEN 1 ELSE 0 END)) / NULLIF(COUNT(*), 0)', format: 'number', description: "% promoters minus % detractors" },
    { key: 'avg_score', label: "Avg. rating", sql: 'AVG(r.score)', format: 'number' },
  ],
};

const healthContact = contactJoin('h.contact_id');
const HEALTH_SOURCE: ReportSource = {
  key: 'health_scores',
  label: "Customer health score",
  description: "Current health score per contact (0–100, traffic light)",
  area: 'contacts',
  from: 'health_scores h',
  location: 'h.location_id',
  dateField: 'computed_at',
  requires: ['health_scores'],
  countLabel: "Number of contacts",
  joins: healthContact.joins,
  fields: [
    date('computed_at', "Calculated on", 'h.computed_at'),
    { key: 'score', label: "Health score", type: 'number', sql: 'h.score', format: 'number' },
    { key: 'band', label: "Traffic light", type: 'enum', sql: 'h.band', options: { green: "Green", yellow: "Yellow", red: "Red" } },
    { key: 'change', label: "Change", type: 'number', sql: '(h.score - COALESCE(h.previous_score, h.score))', format: 'number' },
    ...healthContact.fields,
  ],
  calcs: [{ key: 'avg_score', label: "Avg. health score", sql: 'AVG(h.score)', format: 'number' }],
};

export const HELPDESK_REPORT_SOURCES = [TICKETS, CSAT_SOURCE, NPS_SOURCE, HEALTH_SOURCE];

export const helpdeskReportsModule: Module = {
  name: 'helpdesk-reports',
  register(app) {
    app.services.reportSources = [...(app.services.reportSources ?? []), ...HELPDESK_REPORT_SOURCES];
  },
};
