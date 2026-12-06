/**
 * Umzug zu HyperLevel – small helpers of the wizard (web/src/pages/Umzug*.tsx): an API client bound to the chosen
 * target sub-account (the rest of the app talks to the sub-account selected in the menu), upload of export
 * files, and shared labels.
 */

export class UmzugApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(target: string, method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, {
    method,
    headers: { 'x-pghl': '1', 'x-location-id': target, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data: any = (r.headers.get('content-type') ?? '').includes('json') ? await r.json() : await r.text();
  if (!r.ok) {
    if (r.status === 401) window.dispatchEvent(new Event('pghl:logout'));
    throw new UmzugApiError(r.status, data?.error || `Error ${r.status}`);
  }
  return data as T;
}

/** An API client for one sub-account (every call carries its id). */
export function umzugApi(target: string) {
  return {
    get: <T = any>(p: string) => call<T>(target, 'GET', p),
    post: <T = any>(p: string, b: unknown = {}) => call<T>(target, 'POST', p, b),
    put: <T = any>(p: string, b: unknown = {}) => call<T>(target, 'PUT', p, b),
    patch: <T = any>(p: string, b: unknown = {}) => call<T>(target, 'PATCH', p, b),
    del: <T = any>(p: string) => call<T>(target, 'DELETE', p),
    /** The file's bytes as the body (up to the server's limit), name and source in the query. */
    upload: async (source: string, file: File, kind = ''): Promise<any> => {
      const q = new URLSearchParams({ source, name: file.name, ...(kind ? { kind } : {}) });
      const r = await fetch(`/api/umzug/files?${q}`, { method: 'POST', headers: { 'x-pghl': '1', 'x-location-id': target, 'content-type': 'application/octet-stream' }, body: file, credentials: 'same-origin' });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new UmzugApiError(r.status, data?.error || `Error ${r.status}`);
      return data;
    },
  };
}
export type UmzugApi = ReturnType<typeof umzugApi>;

export const JOB_STATUS: Record<string, [string, 'blue' | 'green' | 'red' | 'yellow' | 'gray' | 'purple']> = {
  running: ['Running', 'blue'],
  done: ['Complete', 'green'],
  failed: ['Failed', 'red'],
  interrupted: ['Paused', 'yellow'],
  undoing: ['Undoing', 'purple'],
  undone: ['Undone', 'gray'],
};

export const FIELD_TYPE_LABELS: [string, string][] = [
  ['text', 'Text'],
  ['textarea', 'Long text'],
  ['number', "Number"],
  ['date', "Date"],
  ['select', 'Selection'],
  ['checkbox', "Yes/No"],
  ['email', 'Email'],
  ['phone', "Phone"],
  ['url', 'Website URL'],
];

export const STD_FIELDS: [string, string][] = [
  ['first_name', "First name"],
  ['last_name', "Last name"],
  ['email', 'Email'],
  ['phone', "Phone"],
  ['company', "Company"],
  ['address', "Street"],
  ['city', 'City'],
  ['postal_code', "Postal code"],
  ['country', "Country"],
  ['website', "Website"],
  ['date_of_birth', "Birthday"],
  ['source', "Source"],
];

/** What a mapping target means, in words. */
export function targetLabel(t: string, custom: { key: string; label: string }[] = []): string {
  if (!t) return "Skip";
  const std = STD_FIELDS.find(([k]) => k === t);
  if (std) return std[1];
  if (t === 'tag') return 'As a tag';
  if (t.startsWith('tag:')) return `As tag “${t.slice(4)}…”`;
  if (t === 'note') return 'As a note';
  if (t.startsWith('custom:')) return `Custom field: ${custom.find((c) => c.key === t.slice(7))?.label ?? t.slice(7)}`;
  if (t.startsWith('new:')) {
    const [, type, ...label] = t.split(':');
    return `New field: ${label.join(':')} (${FIELD_TYPE_LABELS.find(([k]) => k === type)?.[1] ?? type})`;
  }
  return t;
}

export const PART_KIND: Record<string, string> = { contacts: 'contact', segments: 'smart_list', companies: 'company', deals: 'deal', notes: 'note', tasks: 'task', templates: 'template', products: 'product', courses: 'course', students: 'enrollment', forms: 'form', automations: 'workflow' };

export const EXISTING_LABELS: Record<string, string> = { contact: "Contacts", smart_list: "Smart lists", company: "Companies", deal: 'Deals', pipeline: 'Pipelines', note: "Notes", task: "Tasks", template: "Templates", product: "Products", course: "Courses", lesson: "Lessons", enrollment: 'Enrollments', form: "Forms", workflow: "Automations", reference: 'Reference lists', ticket: 'Tickets', article: "Help articles", kb_category: 'Help categories', conversation: 'Conversations', project: "Projects", pm_task: 'Project tasks', doc: "Wiki pages", object_type: "Custom objects", object_record: 'Custom object records', pm_section: '', pm_comment: '', object_prop: '', projects: "Projects", project_tasks: 'Project tasks', docs: "Wiki pages", object_types: "Custom objects", object_records: 'Custom object records', tickets: 'Tickets', articles: 'Help articles', kb_categories: 'Help categories', references: 'Reference lists', consent_events: 'Consent records', messages: 'Inbox messages', wiki_spaces: 'Wiki spaces', submission: 'Form submissions', submissions: 'Form submissions', calendar: "Calendars", calendars: "Calendars", appointment: "Appointments", appointments: "Appointments", activities: 'Activity entries', activity: 'Activity entries', form_submission: '' };

export const sizeLabel = (n: number) => (n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Status of a mail-domain check → badge text and tone. */
export const DOMAIN_STATUS: Record<string, [string, 'green' | 'yellow' | 'red' | 'gray']> = {
  ok: ["OK", 'green'],
  warn: ["Check", 'yellow'],
  fail: ["Error", 'red'],
  unknown: ['Unknown', 'gray'],
  new: ['Not checked yet', 'gray'],
};

export const PART_NAMES: Record<string, string> = {
  contacts: "Contacts",
  segments: "Segments",
  companies: "Companies",
  deals: 'Deals',
  notes: "Notes",
  tasks: "Tasks",
  templates: 'Email templates',
  campaigns: 'Campaign history',
  forms: "Forms",
  automations: "Automations",
  products: "Products",
  courses: "Courses",
  students: 'Students and enrollments',
  reference: 'Reference lists (Wiki)',
  tickets: 'Tickets',
  articles: "Help articles",
  conversations: 'Conversations',
  projects: 'Projects and tasks',
  comments: 'Task comments',
  docs: 'Documents (Wiki)',
  objects: 'Tables (custom objects)',
  submissions: 'Form submissions',
  calendars: "Calendars",
  appointments: "Appointments",
  documents: 'Receipts (activity history)',
};

// --- shapes of /api/umzug ------------------------------------------------------------------------------------------------------
export interface CredDef { key: string; label: string; secret: boolean; placeholder: string; hint: string; optional: boolean }
export interface PartDef { key: string; label: string; on?: boolean; note?: string }
export interface ExportDef { key: string; label: string; accept: string[]; describe: string; part: string }
export interface SourceInfo { key: string; label: string; tagline: string; credentials: CredDef[]; howto: string[]; limits: string[]; parts: PartDef[]; exports: ExportDef[] }
export interface Conn { connected: boolean; label?: string; hint?: string; account?: string; updated_at?: string }
export interface UFile { id: string; source: string; kind: string; name: string; size: number; created_at: string; detected?: string; rows?: number; tables?: { name: string; columns: number; rows: number; header: string[] }[] }
export interface ReportRow { key: string; label: string; created: number; updated: number; skipped: number; failed: number }
export interface UndoInfo { deleted: Record<string, number>; restored: number; kept: Record<string, number>; notes: string[] }
export interface Job {
  id: string;
  source: string;
  source_label: string;
  kind: 'import' | 'dry_run';
  status: string;
  origin: 'api' | 'file';
  parts: string[];
  error: string | null;
  created_at: string;
  finished_at: string | null;
  undone_at: string | null;
  step: string;
  step_label: string;
  processed: number;
  total: number | null;
  percent: number;
  steps: { id: string; label: string; done: boolean }[];
  notes: string[];
  report: ReportRow[];
  undo: UndoInfo | null;
  warnings?: string[];
  log?: string[];
}
