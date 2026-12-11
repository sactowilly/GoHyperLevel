/**
 * Knowledge memory (Cognee) – pure model: data types, dataset names, per-sub-account settings, address checks.
 * No imports from the app, so the rules that keep sub-accounts apart can be tested in isolation.
 */

export const TYPES = ['wiki', 'notes', 'tickets', 'courses', 'conversations', 'contacts', 'memory'] as const;
export type CogneeType = (typeof TYPES)[number];

export interface TypeInfo {
  key: CogneeType;
  label: string;
  /** Permission area a member needs to ask about this type (null: everybody in the sub-account). */
  area: string | null;
  /** Contains personal data: shown with a warning. */
  personal: boolean;
  /** On as soon as the sub-account opts in. Only the wiki is. */
  defaultOn: boolean;
  /** Redact e-mail addresses, phone numbers and IBANs before sending (default for this type). */
  redactDefault: boolean;
  description: string;
  warning?: string;
}

export const CATALOG: Record<CogneeType, TypeInfo> = {
  wiki: {
    key: 'wiki',
    label: "Wiki & documents",
    area: 'wiki',
    personal: false,
    defaultOn: true,
    redactDefault: false,
    description: 'Team wiki pages (excluding private areas and the trash) and document entries for this sub-account (title, type, summary).',
  },
  notes: {
    key: 'notes',
    label: "Notes",
    area: 'contacts',
    personal: true,
    defaultOn: false,
    redactDefault: true,
    description: 'Notes attached to contacts (note text and contact name).',
    warning: 'Notes often contain personal data.',
  },
  tickets: {
    key: 'tickets',
    label: 'Tickets, help desk, and knowledge base',
    area: 'helpdesk',
    personal: true,
    defaultOn: false,
    redactDefault: true,
    description: 'Tickets with their history and internal notes, plus published knowledge base articles.',
    warning: 'Tickets contain customer messages and therefore personal data.',
  },
  courses: {
    key: 'courses',
    label: 'Course content',
    area: 'courses',
    personal: false,
    defaultOn: false,
    redactDefault: false,
    description: 'Published course lessons (text only; no videos or participant data).',
  },
  conversations: {
    key: 'conversations',
    label: 'Conversation history (email/chat)',
    area: 'conversations',
    personal: true,
    defaultOn: false,
    redactDefault: true,
    description: 'Inbox messages (email, SMS, chat, WhatsApp, etc.), summarized by conversation and month, excluding drafts.',
    warning: 'Conversations contain personal data and may include confidential information.',
  },
  contacts: {
    key: 'contacts',
    label: 'Contacts (personal data)',
    area: 'contacts',
    personal: true,
    defaultOn: false,
    redactDefault: true,
    description: 'Contact details: name, company, city, country, source, tags, and custom fields (excluding street address and date of birth).',
    warning: 'Personal data. Enable only after confirming the data processing agreement and legal basis.',
  },
  memory: {
    key: 'memory',
    label: 'Saved notes (manual)',
    area: null,
    personal: false,
    defaultOn: false,
    redactDefault: false,
    description: 'Notes explicitly saved by a user through the ghl_memory_remember tool or the interface. They are also stored in HyperLevel and can be deleted there.',
  },
};

export const isType = (v: unknown): v is CogneeType => typeof v === 'string' && (TYPES as readonly string[]).includes(v);

// --- dataset names: the only place a name is made -------------------------------------------------------------------

const LOCATION_ID = /^[A-Za-z0-9]{6,64}$/;
const NAME = new RegExp(`^gh_([A-Za-z0-9]{6,64})_(${TYPES.join('|')})$`);

/** `gh_<locationId>_<type>`: one dataset per sub-account and data type. Throws for anything that could make two names collide. */
export function datasetName(locationId: string, type: CogneeType): string {
  if (!LOCATION_ID.test(locationId)) throw new Error("Invalid sub-account ID for the dataset name");
  if (!isType(type)) throw new Error("Unknown data type");
  return `gh_${locationId}_${type}`;
}

export function parseDatasetName(name: string): { locationId: string; type: CogneeType } | null {
  const m = NAME.exec(String(name ?? ''));
  return m ? { locationId: m[1], type: m[2] as CogneeType } : null;
}

/** A Cognee dataset that provably belongs to one sub-account (built by LocationClient only). */
export interface OwnedDataset {
  readonly locationId: string;
  readonly type: CogneeType;
  readonly name: string;
  /** Cognee's dataset id (UUID). */
  readonly id: string;
}

const UUID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

export function ownedDataset(locationId: string, type: CogneeType, id: string): OwnedDataset {
  if (!isUuid(id)) throw new Error("Invalid dataset ID from Cognee");
  return Object.freeze({ locationId, type, name: datasetName(locationId, type), id });
}

// --- per-sub-account settings -----------------------------------------------------------------------------------------

export interface CogneeSettings {
  enabled: boolean;
  types: Record<CogneeType, boolean>;
  redact: Record<CogneeType, boolean>;
  /** Members (client logins) may ask the memory – limited to the types their areas allow. */
  members_ask: boolean;
}

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : v === 1 || v === 0 ? v === 1 : fallback);

export function defaultSettings(): CogneeSettings {
  return {
    enabled: false,
    types: Object.fromEntries(TYPES.map((t) => [t, CATALOG[t].defaultOn])) as Record<CogneeType, boolean>,
    redact: Object.fromEntries(TYPES.map((t) => [t, CATALOG[t].redactDefault])) as Record<CogneeType, boolean>,
    members_ask: true,
  };
}

/** Settings from a stored row (or nothing): missing keys fall back to the safe defaults (off, only the wiki, redaction on for personal data). */
export function readSettings(row: { enabled?: unknown; types?: unknown; redact?: unknown; members_ask?: unknown } | undefined | null): CogneeSettings {
  const d = defaultSettings();
  if (!row) return d;
  const parse = (v: unknown): Record<string, unknown> => {
    if (typeof v === 'string') {
      try {
        const p = JSON.parse(v);
        return p && typeof p === 'object' ? p : {};
      } catch {
        return {};
      }
    }
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  };
  const types = parse(row.types);
  const redact = parse(row.redact);
  for (const t of TYPES) {
    d.types[t] = bool(types[t], d.types[t]);
    d.redact[t] = bool(redact[t], d.redact[t]);
  }
  d.enabled = bool(row.enabled, false);
  d.members_ask = bool(row.members_ask, true);
  return d;
}

/** The types data is shared for right now: none unless the sub-account opted in. */
export const activeTypes = (s: CogneeSettings): CogneeType[] => (s.enabled ? TYPES.filter((t) => s.types[t]) : []);

/**
 * The types a person may ask about: what is shared, narrowed to the permission areas they hold.
 * `areas` null = unrestricted (agency admins, unrestricted members, API keys of the sub-account).
 */
export function askableTypes(s: CogneeSettings, areas: string[] | null): CogneeType[] {
  return activeTypes(s).filter((t) => areas === null || CATALOG[t].area === null || areas.includes(CATALOG[t].area!));
}

// --- the server address -----------------------------------------------------------------------------------------------

/** Hosts that are normally only reachable inside a network (docker service names, .local, private IPv4). */
export function looksInternal(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h === '::1' || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.lan') || h.endsWith('.localdomain')) return true;
  if (!h.includes('.') && !h.includes(':')) return true; // single label: a docker/compose service name
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
  }
  return h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80');
}

/** Normalises the Cognee address: http(s) only, no credentials/query/fragment, no trailing slash; plain http only inside a network. */
export function cleanBaseUrl(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) throw new Error("Cognee server address is missing");
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new Error("Invalid address, e.g. https://cognee.example.com or http://cognee:8000");
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error("Only http:// or https://");
  if (u.username || u.password) throw new Error("No credentials in the address; they go in the fields below");
  if (u.search || u.hash) throw new Error("Give the address without ? and #");
  if (u.protocol === 'http:' && !looksInternal(u.hostname)) throw new Error("Outside your own network please use https://, otherwise credentials would be sent unencrypted");
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
}
