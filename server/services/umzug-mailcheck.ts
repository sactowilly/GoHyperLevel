import { Resolver } from 'node:dns/promises';
import { domainToASCII } from 'node:url';

/**
 * Check email delivery: DNS checks for a sending domain – SPF (one record, ends in an "all", at most 10
 * lookups, contains the provider), DKIM (selector per provider, key present and strong enough), DMARC (record,
 * policy, reports), MX (and a provider's return-path record) – with English fix steps and copyable records.
 * Pure: the resolver and the provider facts come in as arguments, so tests run without a network.
 */

export type Status = 'ok' | 'warn' | 'fail' | 'unknown';
export type CheckKey = 'spf' | 'dkim' | 'dmarc' | 'mx' | 'return_path';

export interface DnsResolver {
  resolveTxt(name: string): Promise<string[][]>;
  resolveMx(name: string): Promise<{ exchange: string; priority: number }[]>;
  resolveCname(name: string): Promise<string[]>;
  resolve4(name: string): Promise<string[]>;
}

export class DnsFailure extends Error {}

/** The system resolver: missing names are empty answers, everything else (timeouts, SERVFAIL) is a DnsFailure. */
export function systemResolver(): DnsResolver {
  const r = new Resolver({ timeout: 3500, tries: 2 });
  const guard =
    <T>(fn: (n: string) => Promise<T>, empty: T) =>
    async (name: string): Promise<T> => {
      try {
        return await fn(name);
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code;
        if (code === 'ENODATA' || code === 'ENOTFOUND' || code === 'NXDOMAIN' || code === 'NOTFOUND') return empty;
        throw new DnsFailure(`${code ?? 'DNS'}: ${(e as Error).message}`);
      }
    };
  return { resolveTxt: guard((n) => r.resolveTxt(n), []), resolveMx: guard((n) => r.resolveMx(n), []), resolveCname: guard((n) => r.resolveCname(n), []), resolve4: guard((n) => r.resolve4(n), []) };
}

export interface DnsRecord {
  type: 'TXT' | 'CNAME' | 'MX';
  /** Host as DNS panels want it: "@" for the domain itself, otherwise relative ("_dmarc", "resend._domainkey"). */
  host: string;
  fqdn: string;
  value: string;
  priority?: number;
  note?: string;
}

export interface Check {
  key: CheckKey;
  label: string;
  status: Status;
  summary: string;
  found: string[];
  problems: string[];
  /** What to do, in plain English, in order. */
  steps: string[];
  /** Records to create or change – copyable. */
  records: DnsRecord[];
  /** A recommendation (not part of the overall verdict when it only warns). */
  optional?: boolean;
}

export interface DomainResult {
  domain: string;
  provider: string;
  checked_at: string;
  status: Status;
  summary: string;
  checks: Check[];
  notes: string[];
}

// --- providers ---------------------------------------------------------------------------------------------

export const MAIL_PROVIDER_KEYS = ['ses', 'postmark', 'resend', 'brevo', 'mailgun', 'smtp'] as const;
export type MailProviderKey = (typeof MAIL_PROVIDER_KEYS)[number];

export const PROVIDER_LABELS: Record<MailProviderKey, string> = { ses: 'Amazon SES', postmark: 'Postmark', resend: 'Resend', brevo: 'Brevo', mailgun: 'Mailgun', smtp: 'SMTP (custom server)' };
export const isMailProviderKey = (v: unknown): v is MailProviderKey => typeof v === 'string' && (MAIL_PROVIDER_KEYS as readonly string[]).includes(v);

/** Facts the provider's API gave us about this domain (expected records), if the account is connected. */
export interface ProviderFacts {
  /** DKIM records the provider wants: host (FQDN), type, expected value. */
  dkim?: { fqdn: string; type: 'TXT' | 'CNAME'; value: string }[];
  /** Other records of the provider: SPF/return path/verification, as the provider lists them. */
  other?: { fqdn: string; type: 'TXT' | 'CNAME' | 'MX'; value: string; priority?: number; note?: string }[];
  /** The provider's own verdict ("verified"). */
  verified?: boolean;
  note?: string;
}

/** SMTP hosts → their SPF include and DKIM selectors (a hint, never a promise). */
const SMTP_HINTS: [RegExp, { include: string; selectors: string[]; name: string }][] = [
  [/(gmail|google)/i, { include: '_spf.google.com', selectors: ['google'], name: 'Google Workspace' }],
  [/(office365|outlook|microsoft)/i, { include: 'spf.protection.outlook.com', selectors: ['selector1', 'selector2'], name: 'Microsoft 365' }],
  [/(ionos|1und1|1and1)/i, { include: '_spf-eu.ionos.com', selectors: ['s1', 's2'], name: 'IONOS' }],
  [/strato/i, { include: 'spf.strato.de', selectors: ['strato'], name: 'Strato' }],
  [/mailbox\.org/i, { include: 'mailbox.org', selectors: ['mbo0001', 'mbo0002'], name: 'mailbox.org' }],
  [/sendgrid/i, { include: 'sendgrid.net', selectors: ['s1', 's2'], name: 'SendGrid' }],
  [/mailjet/i, { include: 'spf.mailjet.com', selectors: ['mailjet'], name: 'Mailjet' }],
  [/(zoho)/i, { include: 'zoho.eu', selectors: ['zoho', 'zmail'], name: 'Zoho' }],
  [/(all-inkl|kasserver)/i, { include: 'spf.kasserver.com', selectors: ['default'], name: 'all-inkl' }],
];
const PROBE_SELECTORS = ['default', 'mail', 'dkim', 'selector1', 'selector2', 'google', 'k1', 'k2', 's1', 's2', 'smtp', 'mandrill'];

export function smtpHint(host: string | undefined) {
  return host ? SMTP_HINTS.find(([re]) => re.test(host))?.[1] : undefined;
}

export const SPF_INCLUDE: Partial<Record<MailProviderKey, string>> = { postmark: 'spf.mtasv.net', brevo: 'spf.brevo.com', mailgun: 'mailgun.org', ses: 'amazonses.com', resend: 'amazonses.com' };

// --- helpers --------------------------------------------------------------------------------------------------

/** Domain as an ASCII hostname, or undefined when it cannot be a sending domain. */
export function cleanDomain(input: unknown): string | undefined {
  let s = String(input ?? '').trim().toLowerCase();
  s = s.replace(/^[^@]*@/, '').replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, '');
  const a = domainToASCII(s);
  if (!a || a.length > 253 || !/^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(a)) return undefined;
  if (/^(localhost|example\.(com|org|net)|invalid|test|local)$/i.test(a) || /\.(local|localhost|internal|invalid|test|lan|home|corp)$/i.test(a)) return undefined;
  return a;
}

const SECOND_LEVEL = /^(co|com|org|net|ac|gov|edu|or|ne)\.[a-z]{2}$/;
/** The registrable parent of a subdomain (a heuristic: node ships no public-suffix list). */
export function parentDomain(domain: string): string | undefined {
  const parts = domain.split('.');
  const keep = SECOND_LEVEL.test(parts.slice(-2).join('.')) ? 3 : 2;
  return parts.length > keep ? parts.slice(1).join('.') : undefined;
}

const rel = (fqdn: string, domain: string) => (fqdn === domain ? '@' : fqdn.endsWith(`.${domain}`) ? fqdn.slice(0, -domain.length - 1) : fqdn);
const rec = (domain: string, type: DnsRecord['type'], fqdn: string, value: string, extra: Partial<DnsRecord> = {}): DnsRecord => ({ type, host: rel(fqdn, domain), fqdn, value, ...extra });
const joinTxt = (chunks: string[]) => chunks.join('');

async function txt(r: DnsResolver, name: string): Promise<string[]> {
  return (await r.resolveTxt(name)).map(joinTxt);
}

// --- SPF -----------------------------------------------------------------------------------------------------------

const SPF_TERM = /^([+\-~?]?)(all|include|a|mx|ptr|ip4|ip6|exists|redirect|exp)([:=/].*)?$/i;

/** Number of DNS lookups an SPF record causes (include/redirect followed), capped when it is clearly too many. */
export async function spfLookups(r: DnsResolver, record: string, seen = new Set<string>(), depth = 0, budget = { queries: 0 }): Promise<number> {
  let n = 0;
  for (const raw of record.trim().split(/\s+/).slice(1)) {
    const m = SPF_TERM.exec(raw);
    if (!m) continue;
    const mech = m[2].toLowerCase();
    if (['a', 'mx', 'ptr', 'exists'].includes(mech)) n++;
    if (mech === 'include' || mech === 'redirect') {
      n++;
      const target = (m[3] ?? '').replace(/^[:=]/, '').toLowerCase();
      if (!target || seen.has(target) || depth >= 6 || budget.queries >= 24) continue;
      seen.add(target);
      budget.queries++;
      let inner: string[] = [];
      try {
        inner = (await txt(r, target)).filter((x) => /^v=spf1\b/i.test(x));
      } catch {
        /* a failing include is counted as one lookup, nothing more */
      }
      if (inner[0]) n += await spfLookups(r, inner[0], seen, depth + 1, budget);
    }
  }
  return n;
}

const hasInclude = async (r: DnsResolver, record: string, include: string, depth = 0, seen = new Set<string>()): Promise<boolean> => {
  const want = include.toLowerCase();
  for (const raw of record.trim().split(/\s+/).slice(1)) {
    const m = /^[+\-~?]?(include|redirect)[:=](.+)$/i.exec(raw);
    if (!m) continue;
    const target = m[2].toLowerCase();
    if (target === want) return true;
    if (depth < 4 && !seen.has(target)) {
      seen.add(target);
      try {
        const inner = (await txt(r, target)).find((x) => /^v=spf1\b/i.test(x));
        if (inner && (await hasInclude(r, inner, include, depth + 1, seen))) return true;
      } catch {
        /* ignore */
      }
    }
  }
  return false;
};

/** An SPF record with `include:<x>` added before its closing "all". */
export function mergeSpf(record: string | undefined, include: string): string {
  if (!record) return `v=spf1 include:${include} ~all`;
  const parts = record.trim().split(/\s+/);
  const at = parts.findIndex((p) => /^[+\-~?]?all$/i.test(p));
  const add = `include:${include}`;
  if (parts.includes(add)) return record;
  if (at < 0) return `${record.trim()} ${add} ~all`;
  return [...parts.slice(0, at), add, ...parts.slice(at)].join(' ');
}

const GENERIC_STEPS = (what: string, host: string, type: string) => [
  'Open your domain’s DNS settings where it is registered or where its nameservers are managed, such as your domain provider or Cloudflare.',
  `Add ${what}: type ${type}, host/name “${host}”, and the value shown below. If your provider appends the domain automatically, enter only the short host.`,
  'Save, wait a few minutes (up to a few hours), then click **Check again**.',
];

async function checkSpf(r: DnsResolver, domain: string, provider: MailProviderKey, facts: ProviderFacts | undefined, smtpHost: string | undefined): Promise<Check> {
  const c: Check = { key: 'spf', label: 'SPF', status: 'ok', summary: '', found: [], problems: [], steps: [], records: [] };
  const all = (await txt(r, domain)).filter((x) => /^v=spf1\b/i.test(x));
  c.found = all;
  const include = SPF_INCLUDE[provider] ?? smtpHint(smtpHost)?.include;
  // SES and Resend send with their own return-path domain: the SPF that counts is on that subdomain, not on the main domain.
  const subdomainOnly = provider === 'ses' || provider === 'resend';
  if (!all.length) {
    c.status = 'fail';
    c.summary = 'No SPF record found';
    c.problems.push('Without SPF, recipients cannot verify that your provider is allowed to send for this domain. Gmail and Yahoo may filter these messages.');
    const value = subdomainOnly ? 'v=spf1 ~all' : mergeSpf(undefined, include ?? 'YOUR-PROVIDER.example');
    c.records.push(rec(domain, 'TXT', domain, value, include ? undefined : { note: 'Replace YOUR-PROVIDER.example with the include value from your email provider’s SPF documentation.' }));
    c.steps = GENERIC_STEPS('a TXT record', '@', 'TXT');
    return c;
  }
  if (all.length > 1) {
    c.status = 'fail';
    c.summary = `${all.length} SPF records found; only one is allowed`;
    c.problems.push('Multiple SPF records make SPF invalid (permerror). Combine them into a single record.');
    const merged = all.flatMap((x) => x.split(/\s+/).slice(1).filter((p) => /^[+]?(include|a|mx|ip4|ip6)/i.test(p))).filter((p, i, l) => l.indexOf(p) === i);
    c.records.push(rec(domain, 'TXT', domain, `v=spf1 ${merged.join(' ')} ${include && !merged.includes(`include:${include}`) ? `include:${include} ` : ''}~all`.replace(/\s+/g, ' ').trim()));
    c.steps = ['Delete all but one SPF record (TXT records that start with “v=spf1”).', 'Replace the remaining record with the combined value below.', 'Save, wait briefly, then check again.'];
    return c;
  }
  const record = all[0];
  const lookups = await spfLookups(r, record);
  const parts = record.trim().split(/\s+/);
  const allTerm = parts.find((p) => /^[+\-~?]?all$/i.test(p));
  const problems: string[] = [];
  let status: Status = 'ok';
  const lift = (s: Status) => {
    if (s === 'fail' || (s === 'warn' && status === 'ok')) status = s;
  };
  if (lookups > 10) {
    lift('fail');
    problems.push(`This record triggers ${lookups} DNS lookups; the limit is 10. SPF fails above that limit. Remove providers you no longer use (include:).`);
  } else if (lookups >= 9) {
    lift('warn');
    problems.push(`This record triggers ${lookups} of the maximum 10 DNS lookups. Adding another provider could exceed the limit.`);
  }
  if (!allTerm) {
    lift('warn');
    problems.push('The record does not end with “~all” or “-all”, so it is unclear what to do with other senders.');
  } else if (/^\+?all$/i.test(allTerm)) {
    lift('fail');
    problems.push('“+all” lets anyone send as your domain. Change it to “~all” or “-all”.');
  } else if (/^\?all$/i.test(allTerm)) {
    lift('warn');
    problems.push('“?all” is neutral. Use “~all” (soft fail) or “-all” (fail) instead.');
  }
  if (parts.some((p) => /^[+\-~?]?ptr/i.test(p))) {
    lift('warn');
    problems.push('The “ptr” mechanism is deprecated and slow; remove it.');
  }
  let fixed = record;
  if (include && !subdomainOnly && !(await hasInclude(r, record, include))) {
    lift('warn');
    problems.push(`“include:${include}” is missing; messages sent through ${PROVIDER_LABELS[provider] ?? 'your provider'} may fail SPF.`);
    fixed = mergeSpf(record, include);
  }
  if (!allTerm && fixed === record) fixed = `${record.trim()} ~all`;
  c.status = status;
  c.problems = problems;
  c.summary = status === 'ok' ? `SPF is valid (${lookups} of 10 lookups)` : problems[0];
  if (subdomainOnly && status === 'ok') c.summary += ` — the sending SPF record for ${PROVIDER_LABELS[provider]} is on a subdomain (see Return path)`;
  if (fixed !== record) {
    c.records.push(rec(domain, 'TXT', domain, fixed, { note: 'Replace the existing SPF record; do not add another one.' }));
    c.steps = ['Open your domain’s DNS settings and find the TXT record that starts with “v=spf1”.', 'Replace its value with the one shown below; do not add a second record.', 'Save, wait briefly, then check again.'];
  }
  void facts;
  return c;
}

// --- DKIM -----------------------------------------------------------------------------------------------------------------

/** Approximate RSA modulus size from the base64 public key (SPKI adds about 38 bytes). */
export function dkimBits(p: string): number {
  const bytes = Math.floor((p.replace(/[^A-Za-z0-9+/]/g, '').length * 3) / 4) - 38;
  return Math.round((bytes * 8) / 256) * 256;
}

interface Probe {
  fqdn: string;
  found: 'key' | 'cname-nokey' | 'revoked' | 'none';
  bits?: number;
  record?: string;
}
async function probeDkim(r: DnsResolver, fqdn: string): Promise<Probe> {
  const records = (await txt(r, fqdn)).filter((x) => /v=DKIM1|p=/i.test(x));
  const key = records.find((x) => /(^|;)\s*p=([A-Za-z0-9+/=\s]+)/i.test(x));
  if (key) {
    const p = /(?:^|;)\s*p=([A-Za-z0-9+/=\s]*)/i.exec(key)?.[1]?.replace(/\s/g, '') ?? '';
    if (p) return { fqdn, found: 'key', bits: dkimBits(p), record: key.slice(0, 120) };
    return { fqdn, found: 'revoked', record: key.slice(0, 120) };
  }
  if (records.some((x) => /(^|;)\s*p=\s*(;|$)/i.test(x))) return { fqdn, found: 'revoked' };
  const cn = await r.resolveCname(fqdn);
  return cn.length ? { fqdn, found: 'cname-nokey', record: `CNAME ${cn[0]}` } : { fqdn, found: 'none' };
}

async function checkDkim(r: DnsResolver, domain: string, provider: MailProviderKey, selector: string, facts: ProviderFacts | undefined, smtpHost: string | undefined): Promise<Check> {
  const c: Check = { key: 'dkim', label: 'DKIM', status: 'ok', summary: '', found: [], problems: [], steps: [], records: [] };
  const sel = selector.trim().toLowerCase().replace(/\._domainkey.*$/, '');
  const hosts: string[] = [];
  let required = 1;
  let probing = false;
  if (facts?.dkim?.length) {
    for (const d of facts.dkim) hosts.push(d.fqdn);
    required = hosts.length;
    c.records.push(...facts.dkim.map((d) => rec(domain, d.type, d.fqdn, d.value)));
  } else if (sel) {
    hosts.push(`${sel}._domainkey.${domain}`);
  } else if (provider === 'resend') {
    hosts.push(`resend._domainkey.${domain}`);
    c.records.push(rec(domain, 'TXT', `resend._domainkey.${domain}`, 'p=… (value from your Resend account: Domains → your domain → DKIM)', { note: 'Resend displays the long value; copy it exactly.' }));
  } else if (provider === 'brevo') {
    required = 2;
    hosts.push(`brevo1._domainkey.${domain}`, `brevo2._domainkey.${domain}`);
    c.records.push(rec(domain, 'CNAME', `brevo1._domainkey.${domain}`, `b1.${domain.replace(/\./g, '-')}.dkim.brevo.com`), rec(domain, 'CNAME', `brevo2._domainkey.${domain}`, `b2.${domain.replace(/\./g, '-')}.dkim.brevo.com`));
  } else if (provider === 'mailgun') {
    hosts.push(`smtp._domainkey.${domain}`, `mx._domainkey.${domain}`, `k1._domainkey.${domain}`);
    probing = true;
  } else if (provider === 'ses') {
    required = 3;
    c.records.push(rec(domain, 'CNAME', `TOKEN1._domainkey.${domain}`, 'TOKEN1.dkim.amazonses.com', { note: 'Three records (TOKEN1–3): find the values in SES under “Verified identities → your domain → DKIM”, or connect SES here to display them.' }));
  } else if (provider === 'postmark') {
    c.records.push(rec(domain, 'TXT', `SELECTOR._domainkey.${domain}`, 'k=rsa; p=… (value from Postmark: Sender Signatures → DNS Settings)', { note: 'The selector looks like 20240101120000pm and is shown in Postmark. Enter it in the DKIM selector field above so it can be checked.' }));
  } else {
    const hint = smtpHint(smtpHost);
    for (const s of hint?.selectors ?? PROBE_SELECTORS) hosts.push(`${s}._domainkey.${domain}`);
    probing = true;
  }
  if (!hosts.length) {
    c.status = 'unknown';
    c.summary = provider === 'postmark' ? 'Selector missing; enter the value from Postmark' : 'Selector unknown';
    c.problems.push('The DKIM key cannot be checked without your provider’s selector.');
    c.steps = ['Open your provider’s DKIM or domain verification page and copy the selector (the part before “._domainkey”).', 'Enter it in the DKIM selector field here, then check again.'];
    return c;
  }
  const probes: Probe[] = [];
  for (const h of hosts.slice(0, 14)) probes.push(await probeDkim(r, h));
  const good = probes.filter((p) => p.found === 'key');
  c.found = probes.filter((p) => p.found !== 'none').map((p) => `${p.fqdn}: ${p.found === 'key' ? `Key found (≈ ${p.bits} bits)` : p.found === 'revoked' ? 'Key revoked (p is empty)' : (p.record ?? 'CNAME without a key')}`);
  if (probing) {
    if (good.length) {
      c.status = 'ok';
      c.summary = `DKIM key found (${good.map((g) => g.fqdn.split('._domainkey')[0]).join(', ')})`;
    } else {
      c.status = 'warn';
      c.summary = `No DKIM key found for the common selectors (${hosts.map((h) => h.split('._domainkey')[0]).join(', ')})`;
      c.problems.push('Your provider may use a different selector, or DKIM may not be configured. Without DKIM, messages are more likely to land in spam.');
      c.steps = ['Open your provider’s DKIM settings and copy the selector and record.', 'Enter the selector in the DKIM selector field here so it can be checked.', 'If the record is missing from DNS, add it as a TXT record (host: SELECTOR._domainkey).'];
    }
  } else if (good.length >= required) c.summary = required > 1 ? `All ${required} DKIM records are present` : `DKIM key present (≈ ${good[0].bits} bits)`;
  else if (good.length) {
    c.status = 'warn';
    c.summary = `${good.length} of ${required} DKIM records are present`;
  } else {
    c.status = 'fail';
    c.summary = probes.some((p) => p.found === 'revoked') ? 'DKIM key has been revoked' : 'No DKIM key found';
  }
  if (!probing && c.status !== 'ok') {
    c.problems.push(...probes.filter((p) => p.found !== 'key').map((p) => `${p.fqdn}: ${p.found === 'revoked' ? 'key is empty (revoked)' : p.found === 'cname-nokey' ? 'points to a target without a key' : 'not found'}`));
    c.steps = GENERIC_STEPS(required > 1 ? `the ${required} records` : 'the record', hosts[0] ? rel(hosts[0], domain) : '…', facts?.dkim?.[0]?.type ?? 'TXT/CNAME');
  }
  const weak = good.filter((g) => (g.bits ?? 0) > 0 && (g.bits ?? 0) < 1024);
  if (weak.length) {
    c.status = c.status === 'ok' ? 'warn' : c.status;
    c.problems.push(`The key is only ≈ ${weak[0].bits} bits long. Generate a 2048-bit key with your provider.`);
  } else if (good.some((g) => (g.bits ?? 0) === 1024) && c.status === 'ok') {
    c.problems.push('The key is ≈ 1024 bits. It is valid, but 2048 bits is standard today.');
  }
  if (c.status === 'ok' && !c.records.length) c.records = [];
  return c;
}

// --- DMARC ---------------------------------------------------------------------------------------------------------------------

export function parseDmarc(record: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of record.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
  }
  return out;
}

async function checkDmarc(r: DnsResolver, domain: string): Promise<Check> {
  const c: Check = { key: 'dmarc', label: 'DMARC', status: 'ok', summary: '', found: [], problems: [], steps: [], records: [] };
  let name = `_dmarc.${domain}`;
  let recs = (await txt(r, name)).filter((x) => /^v=DMARC1\b/i.test(x.trim()));
  let inherited = '';
  const parent = parentDomain(domain);
  if (!recs.length && parent) {
    const p = (await txt(r, `_dmarc.${parent}`)).filter((x) => /^v=DMARC1\b/i.test(x.trim()));
    if (p.length) {
      recs = p;
      inherited = parent;
      name = `_dmarc.${parent}`;
    }
  }
  c.found = recs;
  if (!recs.length) {
    c.status = 'fail';
    c.summary = 'No DMARC record found';
    c.problems.push('Gmail and Yahoo require a DMARC record for high-volume senders. Without one, messages may be delivered less reliably.');
    c.records.push(rec(domain, 'TXT', `_dmarc.${domain}`, `v=DMARC1; p=none; rua=mailto:dmarc@${domain}; fo=1`, { note: 'Starts in monitoring mode (p=none). Create a dmarc@… mailbox or replace the address with one you use.' }));
    c.steps = GENERIC_STEPS('a TXT record', '_dmarc', 'TXT');
    return c;
  }
  if (recs.length > 1) {
    c.status = 'fail';
    c.summary = 'Multiple DMARC records found; only one is allowed';
    c.problems.push('Recipients ignore DMARC when multiple records exist. Delete all but one.');
    c.steps = ['Open your DNS settings and delete the extra TXT records under “_dmarc” (hosts whose values start with v=DMARC1). Keep one record.', 'Save, wait briefly, then check again.'];
    return c;
  }
  const t = parseDmarc(recs[0]);
  const p = (t.p ?? '').toLowerCase();
  const where = inherited ? ` (inherited from ${inherited})` : '';
  if (!['none', 'quarantine', 'reject'].includes(p)) {
    c.status = 'fail';
    c.summary = `DMARC policy is missing or invalid${where}`;
    c.problems.push('The record needs p=none, p=quarantine, or p=reject.');
    c.records.push(rec(domain, 'TXT', name, `v=DMARC1; p=none; rua=mailto:dmarc@${domain}; fo=1`));
    c.steps = ['Replace the DMARC record value with the one shown below.', 'Save, wait briefly, then check again.'];
    return c;
  }
  if (p === 'none') {
    c.status = 'warn';
    c.summary = `DMARC is in monitoring mode (p=none)${where}`;
    c.problems.push('p=none meets Gmail/Yahoo requirements but does not protect your domain from abuse. Once reports look good, move to p=quarantine and later p=reject.');
    c.records.push(rec(domain, 'TXT', name, `v=DMARC1; p=quarantine; pct=25; rua=${t.rua || `mailto:dmarc@${domain}`}; fo=1`, { note: 'Optional: once SPF and DKIM are working, tighten the policy gradually.' }));
  } else c.summary = `DMARC is active: p=${p}${where}`;
  if (!t.rua) {
    c.problems.push('No reporting address (rua=): you will not see who sends as your domain or why delivery fails.');
    if (c.status === 'ok') c.status = 'warn';
    if (!c.records.length) c.records.push(rec(domain, 'TXT', name, `${recs[0].replace(/;\s*$/, '')}; rua=mailto:dmarc@${domain}`));
  }
  if (t.pct && Number(t.pct) < 100 && p !== 'none') c.problems.push(`The policy applies to only ${t.pct}% of messages (pct=${t.pct}).`);
  if (c.records.length && !c.steps.length) c.steps = ['Open your DNS settings and change the existing TXT record under “_dmarc” to the value below.', 'Save, wait briefly, then check again.'];
  return c;
}

// --- MX and return path ----------------------------------------------------------------------------------------------------------

async function checkMx(r: DnsResolver, domain: string): Promise<Check> {
  const c: Check = { key: 'mx', label: 'MX (inbound mail)', status: 'ok', summary: '', found: [], problems: [], steps: [], records: [] };
  const mx = await r.resolveMx(domain);
  c.found = mx.sort((a, b) => a.priority - b.priority).map((m) => `${m.priority} ${m.exchange}`);
  if (mx.length) {
    c.summary = `${mx.length} mail server${mx.length === 1 ? '' : 's'} configured`;
    if (mx.some((m) => !m.exchange || m.exchange === '.')) {
      c.status = 'fail';
      c.summary = 'An MX record points to “.”; the domain does not accept email';
      c.problems.push('A “Null MX” record means the domain does not receive email. Replies and bounced messages cannot arrive.');
    }
    return c;
  }
  const a = await r.resolve4(domain);
  if (a.length) {
    c.status = 'warn';
    c.summary = 'No MX record; only an A record is present';
    c.problems.push('Without an MX record, other servers may send email to your web server. Replies and bounced messages usually will not arrive.');
  } else {
    c.status = 'fail';
    c.summary = 'No MX record found';
    c.problems.push('The domain cannot receive email. Replies, bounces, and email unsubscribe requests will be lost, and some recipients may reject messages from domains like this.');
  }
  c.records.push(rec(domain, 'MX', domain, 'YOUR-PROVIDER-MAILSERVER.example', { priority: 10, note: 'Your mailbox provider (such as Google Workspace, Microsoft 365, or IONOS) supplies this mail server value.' }));
  c.steps = GENERIC_STEPS('an MX record', '@', 'MX');
  return c;
}

async function checkReturnPath(r: DnsResolver, domain: string, provider: MailProviderKey, facts: ProviderFacts | undefined): Promise<Check | undefined> {
  const items = (facts?.other ?? []).filter((o) => o.type !== 'TXT' || /spf1/i.test(o.value) === false);
  const defaults: { fqdn: string; type: 'CNAME' | 'MX'; value: string; priority?: number }[] = [];
  if (!items.length) {
    if (provider === 'postmark') defaults.push({ fqdn: `pm-bounces.${domain}`, type: 'CNAME', value: 'pm.mtasv.net' });
    else if (provider === 'mailgun') defaults.push({ fqdn: `email.${domain}`, type: 'CNAME', value: 'mailgun.org' });
  }
  const wanted = items.length ? items.filter((o) => o.type === 'CNAME' || o.type === 'MX') : defaults;
  if (!wanted.length) return undefined;
  const c: Check = { key: 'return_path', label: 'Return path (bounces)', status: 'ok', summary: '', found: [], problems: [], steps: [], records: [], optional: true };
  let present = 0;
  for (const w of wanted) {
    let ok = false;
    if (w.type === 'CNAME') {
      const cn = await r.resolveCname(w.fqdn);
      ok = cn.some((x) => x.replace(/\.$/, '').toLowerCase() === w.value.replace(/\.$/, '').toLowerCase());
      if (cn.length) c.found.push(`${w.fqdn}: CNAME ${cn[0]}`);
    } else {
      const mx = await r.resolveMx(w.fqdn);
      ok = mx.length > 0;
      if (mx.length) c.found.push(`${w.fqdn}: MX ${mx[0].priority} ${mx[0].exchange}`);
    }
    if (ok) present++;
    else c.records.push(rec(domain, w.type, w.fqdn, w.value, { priority: (w as any).priority }));
  }
  if (present === wanted.length) {
    c.summary = 'Return path is configured';
    c.records = [];
    return c;
  }
  c.status = 'warn';
  c.summary = `${wanted.length - present} of ${wanted.length} return path records are missing`;
  c.problems.push('Optional but recommended: a custom return path aligns the sending domain in SPF and DMARC for better delivery.');
  c.steps = GENERIC_STEPS('the records', rel(c.records[0].fqdn, domain), c.records[0].type);
  return c;
}

// --- the whole check --------------------------------------------------------------------------------------------------------------------

const ORDER: Record<Status, number> = { ok: 0, unknown: 1, warn: 2, fail: 3 };
export const worst = (list: Status[]): Status => list.reduce<Status>((w, s) => (ORDER[s] > ORDER[w] ? s : w), 'ok');

export interface CheckInput {
  domain: string;
  provider: MailProviderKey;
  selector?: string;
  smtpHost?: string;
  facts?: ProviderFacts;
}

async function safe(key: CheckKey, label: string, fn: () => Promise<Check | undefined>): Promise<Check | undefined> {
  try {
    return await fn();
  } catch (e) {
    return { key, label, status: 'unknown', summary: 'DNS lookup failed', found: [], problems: [`The lookup failed (${(e as Error).message}). Try again in a minute.`], steps: ['Click “Check again”. If it keeps failing, the domain’s name servers may not be responding; check the name server settings with your domain provider.'], records: [] };
  }
}

export async function checkDomain(r: DnsResolver, input: CheckInput, at = new Date()): Promise<DomainResult> {
  const { domain, provider } = input;
  const checks = (
    await Promise.all([
      safe('spf', 'SPF', () => checkSpf(r, domain, provider, input.facts, input.smtpHost)),
      safe('dkim', 'DKIM', () => checkDkim(r, domain, provider, input.selector ?? '', input.facts, input.smtpHost)),
      safe('dmarc', 'DMARC', () => checkDmarc(r, domain)),
      safe('mx', 'MX (inbound mail)', () => checkMx(r, domain)),
      safe('return_path', 'Return path (bounces)', () => checkReturnPath(r, domain, provider, input.facts)),
    ])
  ).filter((c): c is Check => !!c);
  const status = worst(checks.filter((c) => !c.optional || c.status === 'unknown').map((c) => c.status));
  const bad = checks.filter((c) => c.status === 'fail' && !c.optional);
  const warn = checks.filter((c) => c.status === 'warn' && !c.optional);
  const notes: string[] = [];
  if (input.facts?.note) notes.push(input.facts.note);
  if (input.facts?.verified === false) notes.push(`${PROVIDER_LABELS[provider]} has not confirmed this domain yet.`);
  return {
    domain,
    provider,
    checked_at: at.toISOString(),
    status,
    summary: status === 'ok' ? 'Everything looks good — SPF, DKIM, DMARC, and MX are configured.' : bad.length ? `${bad.map((c) => c.label).join(', ')} ${bad.length > 1 ? 'need' : 'needs'} attention.` : warn.length ? `${warn.map((c) => c.label).join(', ')} ${warn.length > 1 ? 'should' : 'should'} be improved.` : 'Some lookups failed. Please check again.',
    checks,
    notes,
  };
}
