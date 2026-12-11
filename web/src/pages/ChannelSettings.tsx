import { useEffect, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import { api, dt } from '../api';
import { Badge, Check, CodeBox, Field, Input, MergeHint, Spinner, Textarea, act, confirmAsk, useLoad } from '../ui';
import { SignupLink } from '../referrals';
import { MoreFields } from '../areas/fields';

/**
 * Settings → Additional channels: Telegram, Discord, Slack (team), and browser push to contacts,
 * plus the workflow step editors of these channels.
 */

type Result = { ok: boolean; info?: string; error?: string } | undefined;
const KEEP = '•••••• saved — leave blank to keep';
const INBOX_CHANNELS: [string, string][] = [['email', 'Email'], ['sms', 'SMS'], ['chat', "Website chat"], ['whatsapp', 'WhatsApp'], ['messenger', 'Messenger'], ['instagram', 'Instagram'], ['telegram', 'Telegram'], ['discord', 'Discord']];

function Line({ r }: { r: Result }) {
  if (!r) return null;
  return <div className={`meta-result ${r.ok ? 'ok' : 'err'}`}>{r.ok ? <><Icon name="ok" size={14} /> {r.info}</> : <><Icon name="fail" size={14} /> {r.error}</>}</div>;
}

function Head({ icon, title, on, label, children }: { icon: IconName; title: string; on: boolean; label?: string; children?: ReactNode }) {
  return (
    <div className="chan-head">
      <h2>
        <Icon name={icon} size={18} className={`ico chan-${icon}`} /> {title}
      </h2>
      {on ? <Badge tone="green">connected{label ? ` · ${label}` : ''}</Badge> : <Badge>not set up</Badge>}
      {children}
    </div>
  );
}

function Status({ at, error }: { at?: string | null; error?: string | null }) {
  if (!at && !error) return null;
  return (
    <p className="muted small">
      {at && <>Last received: {dt(at)}. </>}
      {error && <span style={{ color: 'var(--red)' }}>{error}</span>}
    </p>
  );
}

/** Runs a settings call and shows its answer under the card instead of a toast. */
async function attempt(fn: () => Promise<any>, set: (r: Result) => void, ok: (r: any) => string) {
  try {
    const r = await fn();
    set({ ok: true, info: ok(r) });
    return r;
  } catch (e) {
    set({ ok: false, error: (e as Error).message });
    return undefined;
  }
}

export function MoreChannelSettings() {
  return (
    <div className="meta-settings" data-tour="more-channels">
      <p className="muted">
        Additional inbox channels. Tokens are stored encrypted and are never shown again. Setup instructions, costs, and webhook URLs: <code>docs/channels.md</code>.
      </p>
      <TelegramCard />
      <DiscordCard />
      <SlackCard />
      <PushCard />
    </div>
  );
}

function TelegramCard() {
  const s = useLoad(() => api.get('/api/settings/channels/telegram'), []);
  const [f, setF] = useState({ bot_token: '', welcome: '', start_tags: '' });
  const [campaign, setCampaign] = useState('');
  const [res, setRes] = useState<Result>();
  useEffect(() => {
    if (s.data) setF({ bot_token: '', welcome: s.data.welcome ?? '', start_tags: (s.data.start_tags ?? []).join(', ') });
  }, [s.data]);
  if (!s.data) return <div className="card"><Spinner /></div>;
  const d = s.data;
  const save = async () => {
    const r = await act(() => api.put('/api/settings/channels/telegram', { ...f, bot_token: f.bot_token || undefined }), "Saved");
    if (r) (s.setData({ ...r, webhook_url: d.webhook_url }), setF((x) => ({ ...x, bot_token: '' })));
  };
  const link = d.bot ? `https://t.me/${d.bot.username}${/^[A-Za-z0-9_-]{1,64}$/.test(campaign) ? `?start=${campaign}` : ''}` : '';
  return (
    <div className="card" data-tour="channels-telegram">
      <Head icon="telegram" title="Telegram" on={d.configured} label={d.bot ? `@${d.bot.username}` : undefined}>
        {d.configured && !d.webhook_set && <Badge tone="yellow">Webhook missing</Badge>}
        <SignupLink id="telegram" />
      </Head>
      <p className="muted small">
        Create a bot with <b>@BotFather</b> (<code>/newbot</code>), enter its token here, save, then select <b>“Set webhook.”</b> Free. Private chats appear in Conversations.
      </p>
      <Field label="Bot token" tour="telegram-token">
        <Input type="password" autoComplete="new-password" value={f.bot_token} onChange={(v) => setF({ ...f, bot_token: v })} placeholder={d.token_set ? KEEP : '123456789:AA…'} />
      </Field>
      {d.bot && (
        <div className="grid2" data-tour="telegram-deeplink">
          <Field label="Campaign link (source for new leads)" hint="Anyone who opens the link and presses “Start” becomes a contact with source telegram / bot / campaign. Trigger: “Telegram bot started.”">
            <Input value={campaign} onChange={setCampaign} placeholder="e.g. trade-show-2026" maxLength={64} />
          </Field>
          <Field label="Link">
            <CodeBox text={link} />
          </Field>
        </div>
      )}
      <MoreFields id="channels-telegram" values={[d.start_tags, d.welcome]}>
        <Field label="Tags applied on start (comma-separated)">
          <Input value={f.start_tags} onChange={(v) => setF({ ...f, start_tags: v })} placeholder="telegram-lead" />
        </Field>
        <Field label="Greeting after /start (optional)" hint={<MergeHint />}>
          <Textarea value={f.welcome} onChange={(v) => setF({ ...f, welcome: v })} rows={2} placeholder="Hi {{contact.first_name|}}, thanks for your message! We’ll get back to you shortly." />
        </Field>
        <Field label="Webhook URL (set automatically when you select “Set webhook”)">
          <CodeBox text={d.webhook_url} />
        </Field>
      </MoreFields>
      <div className="row" data-tour="telegram-actions">
        <button className="btn" onClick={save}>
          Save
        </button>
        <button className="btn secondary" disabled={!d.configured} onClick={async () => (await attempt(() => api.post('/api/settings/channels/telegram/webhook'), setRes, () => 'Webhook set — messages will now arrive')) && s.reload()}>
          Set webhook
        </button>
        <button className="btn secondary" disabled={!d.configured} onClick={() => attempt(() => api.post('/api/settings/channels/telegram/test'), setRes, (r) => r.info)}>
          Test connection
        </button>
        {d.token_set && (
          <button className="btn ghost danger-text" onClick={async () => confirmAsk('Disconnect Telegram? Previous messages will be kept.') && (await act(() => api.del('/api/settings/channels/telegram'), "Disconnected")) && s.reload()}>
            Disconnect
          </button>
        )}
      </div>
      <Line r={res} />
      <Status at={d.last_webhook_at} error={d.last_error} />
    </div>
  );
}

function DiscordCard() {
  const s = useLoad(() => api.get('/api/settings/channels/discord'), []);
  const [f, setF] = useState({ bot_token: '', channel_ids: '', reply_in_channel: false, command_reply: '' });
  const [res, setRes] = useState<Result>();
  useEffect(() => {
    if (s.data) setF({ bot_token: '', channel_ids: (s.data.channel_ids ?? []).join(', '), reply_in_channel: !!s.data.reply_in_channel, command_reply: s.data.command_reply ?? '' });
  }, [s.data]);
  if (!s.data) return <div className="card"><Spinner /></div>;
  const d = s.data;
  const gw = d.gateway?.status;
  const save = async () => {
    const r = await act(() => api.put('/api/settings/channels/discord', { ...f, bot_token: f.bot_token || undefined }), "Saved");
    if (r) (s.setData(r), setF((x) => ({ ...x, bot_token: '' })));
  };
  return (
    <div className="card" data-tour="channels-discord">
      <Head icon="discord" title="Discord" on={d.configured} label={d.bot?.name}>
        {d.configured && <Badge tone={gw === 'ready' ? 'green' : gw === 'error' ? 'red' : 'yellow'}>{gw === 'ready' ? 'Gateway connected' : gw === 'error' ? 'Gateway error' : 'Connecting to gateway …'}</Badge>}
        <SignupLink id="discord" />
      </Head>
      <p className="muted small">
        Create an app with a bot in the <b>Discord Developer Portal</b>, enable the <b>Message Content Intent</b> under <b>Bot</b>, and copy the token. Direct messages to the bot and messages in selected channels appear in Conversations. Free.
      </p>
      <div className="grid2">
        <Field label="Bot token" tour="discord-token">
          <Input type="password" autoComplete="new-password" value={f.bot_token} onChange={(v) => setF({ ...f, bot_token: v })} placeholder={d.token_set ? KEEP : 'MTIz…'} />
        </Field>
        <Field label="Channel IDs to monitor (comma-separated)" hint="Right-click a channel → Copy ID (Developer Mode). Leave blank for direct messages only.">
          <Input value={f.channel_ids} onChange={(v) => setF({ ...f, channel_ids: v })} placeholder="1234567890123456789" />
        </Field>
      </div>
      {d.invite_url && (
        <p className="small">
          <a href={d.invite_url} target="_blank" rel="noreferrer">
            <Icon name="external" size={13} /> Invite bot to your server
          </a>
        </p>
      )}
      <MoreFields id="channels-discord" values={[d.reply_in_channel, d.command_reply]}>
        <Check checked={f.reply_in_channel} onChange={(v) => setF({ ...f, reply_in_channel: v })} label="Reply to channel messages in the channel (otherwise use a direct message)" />
        <Field label="Reply to /support (visible only to the user)">
          <Input value={f.command_reply} onChange={(v) => setF({ ...f, command_reply: v })} placeholder="Thanks! We’ll reply by direct message." />
        </Field>
        <Field label="Interactions Endpoint URL (Developer Portal → General Information, for /support)">
          <CodeBox text={d.interactions_url} />
        </Field>
      </MoreFields>
      <div className="row" data-tour="discord-actions">
        <button className="btn" onClick={save}>
          Save
        </button>
        <button className="btn secondary" disabled={!d.configured} onClick={() => attempt(() => api.post('/api/settings/channels/discord/test'), setRes, (r) => r.info).then(() => s.reload())}>
          Test connection
        </button>
        <button className="btn secondary" disabled={!d.configured} onClick={() => attempt(() => api.post('/api/settings/channels/discord/commands'), setRes, () => 'Registered /support command (may take a few minutes to appear)')}>
          Register /support
        </button>
        {d.token_set && (
          <button className="btn ghost danger-text" onClick={async () => confirmAsk('Disconnect Discord? Previous messages will be kept.') && (await act(() => api.del('/api/settings/channels/discord'), "Disconnected")) && s.reload()}>
            Disconnect
          </button>
        )}
      </div>
      <Line r={res} />
      <Status at={d.last_webhook_at} error={d.gateway?.error || d.last_error} />
    </div>
  );
}

function SlackCard() {
  const s = useLoad(() => api.get('/api/settings/channels/slack'), []);
  const [f, setF] = useState({ mode: 'bot', bot_token: '', signing_secret: '', channel: '', webhook_url: '', channels: [] as string[] });
  const [res, setRes] = useState<Result>();
  useEffect(() => {
    if (s.data) setF({ mode: s.data.mode, bot_token: '', signing_secret: '', webhook_url: '', channel: s.data.channel ?? '', channels: s.data.channels ?? [] });
  }, [s.data]);
  if (!s.data) return <div className="card"><Spinner /></div>;
  const d = s.data;
  const save = async () => {
    const body: Record<string, any> = { mode: f.mode, channel: f.channel, channels: f.channels };
    for (const k of ['bot_token', 'signing_secret', 'webhook_url'] as const) if (f[k]) body[k] = f[k];
    const r = await act(() => api.put('/api/settings/channels/slack', body), "Saved");
    if (r) s.setData(r);
  };
  const toggle = (ch: string, on: boolean) => setF({ ...f, channels: on ? [...f.channels, ch] : f.channels.filter((x) => x !== ch) });
  return (
    <div className="card" data-tour="channels-slack">
      <Head icon="slack" title="Slack (Team)" on={d.configured} label={d.team || (d.mode === 'webhook' ? 'Webhook' : undefined)}>
        {d.configured && d.mode === 'bot' && !d.replies && <Badge tone="yellow">Notifications only</Badge>}
        <SignupLink id="slack" />
      </Head>
      <p className="muted small">New customer messages appear as a thread in a Slack channel. Replies in the thread are sent to the customer through their channel (email, SMS, WhatsApp, Telegram, etc.). Messages starting with <code>//</code> stay internal.</p>
      <div className="seg" role="group" aria-label="Mode" style={{ marginBottom: 10 }}>
        <button type="button" className={f.mode === 'bot' ? 'on' : ''} onClick={() => setF({ ...f, mode: 'bot' })}>
          Slack app (with replies)
        </button>
        <button type="button" className={f.mode === 'webhook' ? 'on' : ''} onClick={() => setF({ ...f, mode: 'webhook' })}>
          Incoming webhook only
        </button>
      </div>
      {f.mode === 'bot' ? (
        <>
          <div className="grid2">
            <Field label="Bot User OAuth Token" tour="slack-token">
              <Input type="password" autoComplete="new-password" value={f.bot_token} onChange={(v) => setF({ ...f, bot_token: v })} placeholder={d.bot_token_set ? KEEP : 'xoxb-…'} />
            </Field>
            <Field label="Channel ID" hint="Channel → Details → at the bottom; invite the bot to the channel with /invite">
              <Input value={f.channel} onChange={(v) => setF({ ...f, channel: v })} placeholder="C0123ABCD" />
            </Field>
          </div>
          <MoreFields id="channels-slack-replies" label="Replies from Slack" values={[d.signing_secret_set]}>
            <Field label="Signing Secret (for replies from Slack)">
              <Input type="password" autoComplete="new-password" value={f.signing_secret} onChange={(v) => setF({ ...f, signing_secret: v })} placeholder={d.signing_secret_set ? KEEP : 'Basic Information → App Credentials'} />
            </Field>
            <Field label="Request URL for Event Subscriptions (bot events message.channels, message.groups)">
              <CodeBox text={d.events_url} />
            </Field>
          </MoreFields>
        </>
      ) : (
          <Field label="Incoming webhook URL">
          <Input type="password" autoComplete="new-password" value={f.webhook_url} onChange={(v) => setF({ ...f, webhook_url: v })} placeholder={d.webhook_url_set ? KEEP : 'https://hooks.slack.com/services/…'} />
        </Field>
      )}
      <MoreFields id="channels-slack-filter" values={[d.channels]}>
        <div className="field">
          <span>Which channels should be forwarded? (none selected = all)</span>
          <div className="chan-checks">
            {INBOX_CHANNELS.map(([k, l]) => (
              <Check key={k} checked={f.channels.includes(k)} onChange={(v) => toggle(k, v)} label={l} />
            ))}
          </div>
        </div>
      </MoreFields>
      <div className="row" data-tour="slack-actions">
        <button className="btn" onClick={save}>
          Save
        </button>
        <button className="btn secondary" disabled={!d.configured} onClick={() => attempt(() => api.post('/api/settings/channels/slack/test'), setRes, (r) => r.info)}>
          Send test message
        </button>
        {d.configured && (
          <button className="btn ghost danger-text" onClick={async () => confirmAsk('Disconnect Slack?') && (await act(() => api.del('/api/settings/channels/slack'), "Disconnected")) && s.reload()}>
            Disconnect
          </button>
        )}
      </div>
      <Line r={res} />
      <Status at={d.last_webhook_at} error={d.last_error} />
    </div>
  );
}

function PushCard() {
  const s = useLoad(() => api.get('/api/settings/channels/push'), []);
  const [f, setF] = useState({ enabled: false, button: '', title: '', text: '' });
  useEffect(() => {
    if (s.data) setF({ enabled: s.data.enabled, button: s.data.button, title: s.data.title, text: s.data.text });
  }, [s.data]);
  if (!s.data) return <div className="card"><Spinner /></div>;
  const d = s.data;
  return (
    <div className="card" data-tour="channels-push">
      <Head icon="push" title="Push notifications to contacts" on={d.enabled} label={`${d.subscribers} subscribers`} />
      <p className="muted small">
        Visitors to your funnels and websites can allow browser notifications (bell at the bottom left). Once they submit a form, the subscription is linked to their contact. The workflow action <b>“Push to contact”</b> can then send notifications. Free and no third-party service required.
      </p>
      <Check checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} label="Show the bell on funnels and websites" tour="push-enabled" />
      <div className="grid2">
        <Field label="Bell button text">
          <Input value={f.button} onChange={(v) => setF({ ...f, button: v })} maxLength={40} />
        </Field>
        <Field label="Notification title">
          <Input value={f.title} onChange={(v) => setF({ ...f, title: v })} maxLength={80} />
        </Field>
      </div>
      <Field label="Notification explanation">
        <Textarea value={f.text} onChange={(v) => setF({ ...f, text: v })} rows={2} maxLength={400} />
      </Field>
      <Field label="Subscription link (also for emails or external websites)" hint={`${d.linked} of ${d.subscribers} subscriptions are already linked to a contact.`}>
        <CodeBox text={d.subscribe_url} />
      </Field>
      <button className="btn" onClick={async () => { const r = await act(() => api.put('/api/settings/channels/push', f), "Saved"); if (r) s.setData(r); }}>
        Save
      </button>
    </div>
  );
}

// --- workflow steps -----------------------------------------------------------------------------

export function TelegramStep({ step, set }: { step: any; set: (p: any) => void }) {
  return (
    <>
      <Field label="Text">
        <Textarea value={step.body} onChange={(v) => set({ body: v })} rows={4} />
      </Field>
      <Field label="File URL (optional)" hint="HTTPS link to an image, PDF, audio, or video. The message becomes its caption (max. 1,024 characters).">
        <Input value={step.media_url} onChange={(v) => set({ media_url: v })} placeholder="https://…" />
      </Field>
      <MergeHint />
      <p className="muted small">Sent only to contacts who have started the Telegram bot.</p>
    </>
  );
}

export function DiscordStep({ step, set }: { step: any; set: (p: any) => void }) {
  return (
    <>
      <Field label="Message (max. 2,000 characters)">
        <Textarea value={step.body} onChange={(v) => set({ body: v })} rows={4} />
      </Field>
      <MergeHint />
      <p className="muted small">Sent only to contacts who have already messaged the bot on Discord.</p>
    </>
  );
}

export function PushStep({ step, set }: { step: any; set: (p: any) => void }) {
  return (
    <>
      <Field label="Title (blank = company name)">
        <Input value={step.title} onChange={(v) => set({ title: v })} />
      </Field>
      <Field label="Message (max. 300 characters)">
        <Textarea value={step.body} onChange={(v) => set({ body: v })} rows={3} />
      </Field>
      <Field label="Link to open on tap (optional)">
        <Input value={step.url} onChange={(v) => set({ url: v })} placeholder="https://…" />
      </Field>
      <MergeHint />
      <p className="muted small">Sent to every device where the contact allowed notifications (Settings → Additional channels → Push).</p>
    </>
  );
}

export function TelegramTriggerFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Campaign only (blank = every campaign)" hint="The value after ?start= in the t.me/<bot>?start=… link">
      <Input value={value} onChange={onChange} placeholder="messe-2026" />
    </Field>
  );
}
