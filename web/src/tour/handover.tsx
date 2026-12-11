import { useEffect, useState } from 'react';
import { api, d } from '../api';
import { Icon } from '../icons';
import { useSession } from '../session';
import { useAcademy } from './progress';
import { Badge, Link, Spinner } from '../ui';

/**
 * Handover status shows what is set up, who has access, and what needs
 * attention – read from the existing status endpoints (which never return secrets), so a successor
 * sees at a glance what is left to do. Agency only.
 */

type State = 'ok' | 'missing' | 'off' | 'unknown';
interface Check {
  key: string;
  label: string;
  scope: 'location' | 'agency';
  /** Where to set it up. */
  to: string;
  /** Not having it is fine (optional feature) – shown grey instead of red. */
  optional?: boolean;
  load: () => Promise<{ state: State; detail: string }>;
}

const ok = (detail: string) => ({ state: 'ok' as const, detail });
const missing = (detail: string) => ({ state: 'missing' as const, detail });
const off = (detail: string) => ({ state: 'off' as const, detail });

const CHECKS: Check[] = [
  {
    key: 'email',
    label: "Sending email",
    scope: 'location',
    to: 'settings/messaging',
    load: async () => {
      const l = await api.get('/api/location');
      const e = l.settings?.email ?? {};
      return e.provider && e.provider !== 'log' ? ok(`SMTP ${e.host ?? ''}`.trim()) : missing('Emails are saved without being sent');
    },
  },
  {
    key: 'sms',
    label: "Sending SMS",
    scope: 'location',
    to: 'settings/messaging',
    optional: true,
    load: async () => {
      const l = await api.get('/api/location');
      const p = l.settings?.sms?.provider;
      return p && p !== 'log' ? ok(p === 'twilio' ? 'Twilio' : 'HTTP gateway') : off('Texts are saved without being sent');
    },
  },
  {
    key: 'invoices',
    label: 'Invoice details (IBAN and tax number)',
    scope: 'location',
    to: 'settings/billing',
    load: async () => {
      const l = await api.get('/api/location');
      const s = l.settings?.invoices ?? {};
      return s.iban && (s.tax_id || s.small_business) ? ok('IBAN and tax details are on file') : missing(!s.iban ? 'IBAN is missing' : 'Tax number or VAT ID is missing');
    },
  },
  {
    key: 'channels',
    label: 'WhatsApp, Messenger, Instagram',
    scope: 'location',
    to: 'settings/channels',
    optional: true,
    load: async () => {
      const m = await api.get('/api/settings/meta');
      const on = [m.whatsapp?.configured && 'WhatsApp', m.messenger?.configured && 'Messenger', m.instagram?.configured && 'Instagram'].filter(Boolean);
      return on.length ? ok(on.join(', ')) : off('Disconnected');
    },
  },
  {
    key: 'telephony',
    label: 'Telephony (Twilio)',
    scope: 'location',
    to: 'settings/telephony',
    optional: true,
    load: async () => {
      const s = await api.get('/api/calls/status');
      return s.ready ? ok((s.numbers ?? []).join(', ') || 'Ready') : off(s.missing?.length ? `Missing: ${s.missing.join(', ')}` : 'Setup required');
    },
  },
  {
    key: 'phone',
    label: 'Browser phone',
    scope: 'location',
    to: 'settings/telephony',
    optional: true,
    load: async () => {
      const s = await api.get('/api/phone/status');
      return s.enabled && s.ready ? ok('Ready') : off(s.enabled ? `Missing: ${(s.missing ?? []).join(', ')}` : 'Off');
    },
  },
  {
    key: 'ai',
    label: "AI assistant",
    scope: 'location',
    to: 'settings/ai',
    optional: true,
    load: async () => {
      const s = await api.get('/api/ai/status');
      return s.enabled ? ok(s.assistant_name || 'On') : off('Disabled or missing the Anthropic key');
    },
  },
  {
    key: 'voice',
    label: "AI phone agent",
    scope: 'location',
    to: 'settings/telephony',
    optional: true,
    load: async () => {
      const s = await api.get('/api/voice-ai/settings');
      const mode = s.settings?.mode ?? 'off';
      return mode !== 'off' ? (s.ai_ready && s.telephony_ready ? ok(`Mode: ${mode}`) : missing(s.ai_problem || 'Telephony setup required')) : off('Off');
    },
  },
  {
    key: 'stripe',
    label: 'Stripe (online payments)',
    scope: 'location',
    to: 'settings/stripe',
    optional: true,
    load: async () => {
      const s = await api.get('/api/stripe');
      if (!s.connected) return off('Disconnected');
      return s.webhook_set ? ok(`${s.account?.name ?? 'Connected'}${s.live ? ' · Live' : ' · Test mode'}`) : missing('Set the webhook signing secret to record payments');
    },
  },
  {
    key: 'google',
    label: 'Google reviews and Business Profile',
    scope: 'location',
    to: 'settings/reviews',
    optional: true,
    load: async () => {
      const [b, p] = await Promise.all([api.get('/api/google-reviews/business').catch(() => ({})), api.get('/api/google-reviews/settings').catch(() => ({}))]);
      if (b.connected) return b.needs_reconnect ? missing('Reconnect the Business Profile') : ok(b.location_title || 'Business Profile connected');
      return p.api_key_set && p.place_id ? ok(p.place_name || 'Places API') : off('Disconnected');
    },
  },
  {
    key: 'livechat',
    label: "Website chat",
    scope: 'location',
    to: 'settings/chat',
    optional: true,
    load: async () => {
      const s = await api.get('/api/livechat');
      return s.enabled ? ok('On') : off('Off');
    },
  },
  {
    key: 'social',
    label: 'Social Planner (Postiz)',
    scope: 'location',
    to: 'social',
    optional: true,
    load: async () => {
      const s = await api.get('/api/social');
      return s.configured ? (s.channels?.length ? ok(`${s.channels.length} ${s.channels.length === 1 ? 'channel' : 'channels'}`) : missing('Postiz is connected. Add a channel to start using it.')) : off('Postiz is disconnected');
    },
  },
  {
    key: 'helpdesk',
    label: 'Help desk (tickets, assignment, support mailbox)',
    scope: 'location',
    to: 'settings/helpdesk',
    optional: true,
    load: async () => {
      const [h, open] = await Promise.all([api.get('/api/helpdesk/settings'), api.get('/api/tickets?state=open&owner=none&limit=1').catch(() => ({ total: 0 }))]);
      const s = h.settings ?? {};
      const on = [
        s.assignment?.mode && s.assignment.mode !== 'manual' && 'Automatic assignment',
        s.email_to_ticket?.mode && s.email_to_ticket.mode !== 'off' && "Email → ticket",
        s.help_center?.enabled && 'Public help center',
      ].filter(Boolean);
      if (open.total) return missing(`${open.total} unassigned open ${open.total === 1 ? 'ticket' : 'tickets'}`);
      return on.length ? ok(on.join(', ')) : off('Manual assignment with no support mailbox');
    },
  },
  {
    key: 'hubspot',
    label: "Moving over from HubSpot",
    scope: 'location',
    to: 'settings/import',
    optional: true,
    load: async () => {
      const s = await api.get('/api/import/hubspot');
      const job = s.job;
      if (job?.status === 'running') return ok('Import in progress');
      if (job && job.status !== 'done') return missing('Import interrupted. Resume it under Settings → Import.');
      if (job) return ok(`Imported on ${d(job.finished_at ?? job.updated_at)}${s.connection?.connected ? ' · Disconnect the token when the move is complete' : ''}`);
      return s.connection?.connected ? missing('Connected. Start the import when ready.') : off('No HubSpot import configured');
    },
  },
  {
    key: 'branding',
    label: 'White-label branding (name, logo, app domain)',
    scope: 'agency',
    to: 'agency/branding',
    load: async () => {
      const b = await api.get('/api/agency/branding');
      const dom = b.app_domain ? `${b.app_domain}${b.app_domain_status?.status === 'active' ? '' : ' (inactive)'}` : 'No custom domain';
      return b.name && b.name !== 'HyperLevel' ? ok(`${b.name} · ${dom}`) : missing('Agency name and logo are missing');
    },
  },
  {
    key: 'domains',
    label: 'Custom domains',
    scope: 'agency',
    to: 'agency/domains',
    optional: true,
    load: async () => {
      const s = await api.get('/api/agency/domains');
      const list: any[] = s.domains ?? [];
      if (!list.length) return off('No domains added');
      const bad = list.filter((x) => x.status !== 'active');
      return bad.length ? missing(`${bad.length} of ${list.length} inactive: ${bad.map((x) => x.domain).slice(0, 3).join(', ')}`) : ok(`${list.length} active`);
    },
  },
  {
    key: 'oauth',
    label: 'Google and Microsoft sign-in (OAuth)',
    scope: 'agency',
    to: 'agency/integrations/setup',
    optional: true,
    load: async () => {
      const s = await api.get('/api/agency/oauth');
      const on = [s.google?.configured && 'Google', s.microsoft?.configured && 'Microsoft'].filter(Boolean);
      return on.length ? ok(on.join(', ')) : off('No OAuth app configured');
    },
  },
  {
    key: 'mail',
    label: 'Mailbox sync (IMAP)',
    scope: 'agency',
    to: 'agency/integrations/setup',
    optional: true,
    load: async () => {
      const list: any[] = await api.get('/api/agency/mail-accounts');
      const on = list.filter((m) => m.enabled);
      return on.length ? ok(on.map((m) => m.own_address || m.username).join(', ')) : off('No mailbox configured');
    },
  },
  {
    key: 'supabase',
    label: "Supabase mirror",
    scope: 'agency',
    to: 'agency/integrations/setup',
    optional: true,
    load: async () => {
      const s = await api.get('/api/agency/supabase');
      return s.enabled && s.key_set ? ok(s.url) : off("Off");
    },
  },
  {
    key: 'todoist',
    label: "Todoist sync",
    scope: 'agency',
    to: 'agency/integrations/setup',
    optional: true,
    load: async () => {
      const s = await api.get('/api/agency/todoist');
      return s.enabled && s.token_set ? ok(s.account?.name ?? 'On') : off('Off');
    },
  },
  {
    key: 'saas',
    label: 'SaaS mode (agency Stripe account)',
    scope: 'agency',
    to: 'agency/saas',
    optional: true,
    load: async () => {
      const s = await api.get('/api/saas/settings');
      return s.connected ? (s.webhook_set ? ok(`${s.account?.name ?? 'Connected'}${s.live ? ' · Live' : ' · Test mode'}`) : missing('Webhook signing secret is missing')) : off('Unused');
    },
  },
  {
    key: 'backups',
    label: 'Daily backups',
    scope: 'agency',
    to: 'settings/locations',
    load: async () => {
      const s = await api.get('/api/admin/backups');
      if (!s.enabled) return missing('Automatic backups are disabled (PGHL_BACKUPS=0)');
      const latest = (s.backups ?? [])[0];
      if (!latest) return missing('No backups available yet');
      const age = (Date.now() - new Date(latest.at).getTime()) / 864e5;
      const detail = `Last backup: ${d(latest.at)}`;
      return age > 2 ? missing(detail) : ok(detail);
    },
  },
  {
    key: 'mcp',
    label: 'Agency API and MCP keys',
    scope: 'agency',
    to: 'agency/api',
    optional: true,
    load: async () => {
      const list: any[] = await api.get('/api/agency/api-keys');
      return list.length ? ok(`${list.length} ${list.length === 1 ? 'key' : 'keys'} (${list.map((k) => k.name).slice(0, 3).join(', ')})`) : off('No keys created');
    },
  },
  {
    key: 'mobile',
    label: 'Android app and paired phones',
    scope: 'agency',
    to: 'settings/account',
    optional: true,
    load: async () => {
      const [release, devices] = await Promise.all([api.get('/api/mobile/app').catch(() => null), api.get('/api/mobile/devices').catch(() => [])]);
      if (!release) return off('The app has not been uploaded yet');
      const list: any[] = Array.isArray(devices) ? devices : [];
      const version = release.version_name ? ` · App ${release.version_name}` : '';
      return list.length ? ok(`${list.length} paired ${list.length === 1 ? 'phone' : 'phones'}${version}`) : off(`No phones paired yet${version}`);
    },
  },
];

type Result = { state: State; detail: string };
const ICON: Record<State, string> = { ok: '✓', missing: '!', off: '–', unknown: '?' };

export function Handover() {
  const session = useSession();
  const sandbox = useAcademy()?.sandbox?.id;
  const [res, setRes] = useState<Record<string, Result>>({});
  const [users, setUsers] = useState<any[] | null>(null);
  const [projects, setProjects] = useState<any[] | null>(null);
  useEffect(() => {
    setRes({});
    for (const c of CHECKS)
      c.load()
        .catch(() => ({ state: 'unknown' as const, detail: 'Unable to check' }))
        .then((r) => setRes((cur) => ({ ...cur, [c.key]: r })));
    api.get<any[]>('/api/users').then(setUsers).catch(() => setUsers([]));
    api.get<any[]>('/api/agency/projects').then(setProjects).catch(() => setProjects([]));
  }, [session.locationId]);
  // The practice company's made-up tasks and messages are not real open items.
  const real = (projects ?? []).filter((p) => p.id !== sandbox);

  const admins = (users ?? []).filter((u) => u.role === 'admin');
  const no2fa = admins.filter((u) => !u.totp_enabled);
  const down = real.filter((p) => p.profile?.website && p.profile?.uptime?.last && !p.profile.uptime.last.ok);
  const overdue = real.reduce((s, p) => s + (p.stats?.overdue_tasks ?? 0), 0);
  const unread = real.reduce((s, p) => s + (p.stats?.unread ?? 0), 0);
  const required = CHECKS.filter((c) => !c.optional);
  const crit: { text: string; to: string }[] = [
    ...no2fa.map((u) => ({ text: `${u.name} (admin) has not enabled two-factor authentication`, to: 'settings/account' })),
    ...required.filter((c) => res[c.key]?.state === 'missing').map((c) => ({ text: `${c.label}: ${res[c.key].detail}`, to: c.to })),
    ...CHECKS.filter((c) => c.optional && res[c.key]?.state === 'missing').map((c) => ({ text: `${c.label}: ${res[c.key].detail}`, to: c.to })),
    ...down.map((p) => ({ text: `The website for “${p.name}” is unreachable`, to: 'agency/projects' })),
    ...(overdue ? [{ text: `${overdue} overdue ${overdue === 1 ? 'task' : 'tasks'} across all projects`, to: 'agency/tasks' }] : []),
    ...(unread > 20 ? [{ text: `${unread} unread messages across all projects`, to: 'agency/projects' }] : []),
  ];
  const loc = session.locations.find((l) => l.id === session.locationId)?.name ?? '';
  const done = CHECKS.filter((c) => res[c.key]?.state === 'ok').length;

  const Row = ({ c }: { c: Check }) => {
    const r = res[c.key];
    const st = r?.state ?? 'unknown';
    const tone = st === 'ok' ? 'ok' : st === 'missing' ? 'bad' : 'off';
    return (
      <li className={`ho-row ${tone}`}>
        <span className="ho-ico" aria-label={st}>{r ? ICON[st] : '…'}</span>
        <span className="grow">
          {c.label}
          <small>{r ? r.detail : 'Checking…'}</small>
        </span>
        <Link to={c.to} className="small">
          {st === 'ok' ? 'View' : 'Set up'}
        </Link>
      </li>
    );
  };

  return (
    <div className="card handover" data-tour="academy-handover">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h2>
          <Icon name="shield" size={18} /> Handover status
        </h2>
        <span className="muted small">
          {done} of {CHECKS.length} items set up · Secrets stay hidden
        </span>
      </div>
      <div className="ho-grid">
        <div>
          <h3>Needs attention</h3>
          {users === null || projects === null ? (
            <Spinner />
          ) : crit.length ? (
            <ul className="ho-list">
              {crit.map((c, i) => (
                <li key={i} className="ho-row bad">
                  <span className="ho-ico">!</span>
                  <span className="grow">{c.text}</span>
                  <Link to={c.to} className="small">
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="tour-ok">
              <Icon name="ok" size={15} /> Nothing urgent.
            </p>
          )}
          <h3 style={{ marginTop: 14 }}>Who has access?</h3>
          {users === null ? (
            <Spinner />
          ) : (
            <ul className="ho-list">
              {users.map((u) => (
                <li key={u.id} className="ho-row">
                  <span className="ho-ico">{u.role === 'admin' ? <Icon name="lock" size={14} /> : <Icon name="contact" size={14} />}</span>
                  <span className="grow">
                    {u.name} <span className="muted small">{u.email}</span>
                    <small>
                      {u.role === 'admin' ? 'Agency admin · Full access' : `Member · ${u.locations?.length ?? 0} sub-accounts · ${u.permissions ? `${u.permissions.length} areas` : 'all areas'}`}
                    </small>
                  </span>
                  {u.totp_enabled ? <Badge tone="green">2FA</Badge> : <Badge tone={u.role === 'admin' ? 'red' : 'gray'}>No 2FA</Badge>}
                </li>
              ))}
            </ul>
          )}
          <p className="muted small">
            Manage team access under <Link to="settings/team">Settings → Team</Link> and client sign-ins under <Link to="agency/clients">Agency → Clients</Link>.
          </p>
        </div>
        <div>
          <h3>This sub-account{loc ? `: ${loc}` : ''}</h3>
          <ul className="ho-list">
            {CHECKS.filter((c) => c.scope === 'location').map((c) => (
              <Row key={c.key} c={c} />
            ))}
          </ul>
        </div>
        <div>
          <h3>Agency & server</h3>
          <ul className="ho-list">
            {CHECKS.filter((c) => c.scope === 'agency').map((c) => (
              <Row key={c.key} c={c} />
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
