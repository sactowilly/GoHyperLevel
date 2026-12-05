import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useSession } from '../session';
import { Badge, Check, Modal, Spinner, act, confirmAsk, toast, useLoad } from '../ui';
import './AiGallery.css';
import { SortableGrid } from '../sortable/Sortable';

/**
 * Settings → AI providers, top: "Use your subscription". Two big cards:
 *  - Sign in with ChatGPT – OpenAI's official "Sign in with ChatGPT" for open-source apps (modules/ai-subscriptions.ts): sign in at
 *    OpenAI, paste the address the browser lands on, done. Personal: only you can use it, for your own chats, assistant actions and
 *    Werkstatt builds; refreshes itself; disconnect revokes it.
 *  - Connect Claude – Anthropic does not allow third-party Claude sign-in, so the way is Claude Code on your own computer (the
 *    bridge: one command, pairing code, live status, your model) or a Console API key.
 * Codex CLI works the same way as Claude Code through the bridge (the fallback when the direct ChatGPT sign-in is not available).
 */

const USAGE_URL = 'https://chatgpt.com/settings/usage';
const POLICY_URL = 'https://code.claude.com/docs/en/legal-and-compliance#authentication-and-credential-use';
const OPENAI_POLICY_URL = 'https://developers.openai.com/siwc/token-sharing-open-source';

const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '–');
const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { dateStyle: 'medium' }) : '–');
export function ago(iso?: string | null, nowMs = Date.now()) {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((nowMs - Date.parse(iso)) / 1000));
  if (s < 10) return 'just now';
  if (s < 90) return `${s}s ago`;
  if (s < 5400) return `${Math.round(s / 60)}m ago`;
  if (s < 129_600) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86_400)}d ago`;
}

function CopyBtn({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn secondary aisub-btn"
      aria-label={`${label}: ${text.slice(0, 40)}`}
      onClick={async () => {
        try {
          await navigator.clipboard?.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch {
          toast('Unable to copy. Please select and copy the text manually.');
        }
      }}
    >
      {done ? "Copied ✓" : label}
    </button>
  );
}
const Code = ({ text, label }: { text: string; label?: string }) => (
  <div className="aisub-code">
    <code>{text}</code>
    <CopyBtn text={text} label={label} />
  </div>
);

// ---------------------------------------------------------------------------------------------------------------
// Sign in with ChatGPT
// ---------------------------------------------------------------------------------------------------------------

function ChatGptConnect({ onClose, onDone, again }: { onClose: () => void; onDone: () => void; again: boolean }) {
  const [step, setStep] = useState<'intro' | 'paste' | 'done'>('intro');
  const [url, setUrl] = useState('');
  const [expires, setExpires] = useState('');
  const [paste, setPaste] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api.post('/api/ai-subscriptions/chatgpt/start', {});
      setUrl(r.authorize_url);
      setExpires(r.expires_at);
      setStep('paste');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const finish = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post('/api/ai-subscriptions/chatgpt/complete', { callback: paste });
      setStep('done');
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={again ? 'Sign in to ChatGPT again' : 'Sign in with ChatGPT'} onClose={onClose} wide>
      {step === 'done' ? (
        <>
          <div className="aisub-callout ok">
            <strong>Your ChatGPT plan is now connected.</strong>
            Eligible requests in HyperLevel use your ChatGPT plan. Manage usage and limits in ChatGPT under{' '}
            <a href={USAGE_URL} target="_blank" rel="noopener noreferrer">
            Settings → Usage ↗
            </a>
            .
          </div>
          <button className="btn aisub-btn" onClick={onClose}>
            Got it
          </button>
        </>
      ) : (
        <>
          <div className="aisub-callout">
            <strong>How it works</strong>
            Sign in to ChatGPT and allow HyperLevel to send model requests through your plan (Plus, Pro, or Team). HyperLevel never receives your conversations, an API key, or your password. This connection belongs to you alone; other people, agency admins, API keys, workflows, and automated runs cannot use it.
          </div>
          <ol className="aisub-steps">
            <li className={step === 'paste' ? 'done' : ''}>
              <div>
                <h4>Open ChatGPT sign-in</h4>
                {step === 'intro' ? (
                  <>
                    <p className="aisub-note">A new tab opens OpenAI's sign-in page. Choose your account and workspace, then allow use of your plan.</p>
                    <button className="btn aisub-btn" onClick={start} disabled={busy}>
                      {busy ? 'Starting…' : 'Start sign-in'}
                    </button>
                  </>
                ) : (
                  <div className="aisub-row">
                    <a className="btn aisub-btn" href={url} target="_blank" rel="noopener noreferrer">
                      Open ChatGPT ↗
                    </a>
                    <CopyBtn text={url} label="Copy link" />
                    <span className="aisub-note">Valid until {new Date(expires).toLocaleTimeString('en-US', { timeStyle: 'short' })}.</span>
                  </div>
                )}
              </div>
            </li>
            <li>
              <div>
                <h4>Copy the address</h4>
                <p className="aisub-note">
                  After you grant access, the browser shows an error page (“This site can’t be reached”). That is expected: OpenAI only allows redirects to <code>127.0.0.1</code>, your own computer. Copy the <strong>full address from the address bar</strong>; it starts with <code>http://127.0.0.1:1455/auth/callback?code=…</code>.
                </p>
              </div>
            </li>
            <li>
              <div>
                <h4>Paste it here</h4>
                <textarea className="aisub-paste" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="http://127.0.0.1:1455/auth/callback?code=…&state=…&client_id=…" disabled={step !== 'paste'} aria-label="Address after sign-in" spellCheck={false} />
                {error && <p className="aisub-err" role="alert">{error}</p>}
                <div className="aisub-row" style={{ marginTop: 8 }}>
                  <button className="btn aisub-btn" onClick={finish} disabled={step !== 'paste' || busy || !paste.trim()}>
                    {busy ? 'Connecting…' : "Connect"}
                  </button>
                  <button className="btn secondary aisub-btn" onClick={onClose}>
                    Cancel
                  </button>
                </div>
              </div>
            </li>
          </ol>
          {step === 'intro' && error && <p className="aisub-err" role="alert">{error}</p>}
          <p className="aisub-note" style={{ marginTop: 14 }}>
            The code in the address can be used once and only with a secret key that stays on the HyperLevel server (PKCE). This uses OpenAI's “Sign in with ChatGPT” for open-source apps (
            <a href={OPENAI_POLICY_URL} target="_blank" rel="noopener noreferrer">
              documentation ↗
            </a>
            ).
          </p>
        </>
      )}
    </Modal>
  );
}

function ChatGptCard({ data, reload, onBridge, open, setOpen }: { data: any; reload: () => void; onBridge: () => void; open: boolean; setOpen: (v: boolean) => void }) {
  const session = useSession();
  const admin = session.user.role === 'admin';
  const f = data.features.chatgpt;
  const c = data.chatgpt;
  const [models, setModels] = useState<{ slug: string; name: string }[] | null>(null);
  const [testing, setTesting] = useState(false);
  const connected = !!c?.connected;
  useEffect(() => {
    if (!connected) return setModels(null);
    let live = true;
    api.get('/api/ai-subscriptions/chatgpt/models').then((r) => live && setModels(r.models), () => live && setModels(null));
    return () => {
      live = false;
    };
  }, [connected]);
  const patch = async (body: any) => (await act(() => api.patch('/api/ai-subscriptions/chatgpt', body))) && reload();
  const modelSelect = (key: 'model' | 'werkstatt_model', label: string) => {
    const value = c[key] ?? '';
    return (
      <label>
        {label}
        {models ? (
          <select value={value} onChange={(e) => void patch({ [key]: e.target.value })}>
            {key === 'werkstatt_model' && <option value="">Same as above</option>}
            {value && !models.some((m) => m.slug === value) && <option value={value}>{value}</option>}
            {models.map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.name}
              </option>
            ))}
          </select>
        ) : (
          <input defaultValue={value} onBlur={(e) => e.target.value !== value && void patch({ [key]: e.target.value.trim() })} placeholder="Model ID" />
        )}
      </label>
    );
  };
  return (
    <div className={`aisub-card${f.available || connected ? '' : ' off'}`} data-tour="aisub-chatgpt">
      <div className="aisub-title">
        <span>ChatGPT plan</span>
        {connected ? <Badge tone="green">Connected</Badge> : c?.status === 'expired' ? <Badge tone="red">Expired</Badge> : c?.status === 'plan_disabled' ? <Badge tone="yellow">Plan not allowed</Badge> : !f.available ? <Badge>Unavailable</Badge> : null}
      </div>
      {!connected && (
        <>
          <p className="aisub-sub">Plus, Pro, or Team: the AI agent, assistant, and workshop use your own ChatGPT plan without an API key, for your personal use only.</p>
          {f.available ? (
            <button className="aisub-big" onClick={() => setOpen(true)} data-tour="aisub-chatgpt-btn">
              {c?.status === 'expired' || c?.status === 'plan_disabled' ? 'Sign in to ChatGPT again' : 'Sign in with ChatGPT'}
            </button>
          ) : (
            <>
              <button className="aisub-big" aria-disabled="true" disabled>
                Sign in with ChatGPT
              </button>
              <div className="aisub-callout warn" style={{ margin: 0 }}>
                <strong>Currently unavailable</strong>
                {f.reason}
                {admin && f.state === 'off_admin' && (
                  <div style={{ marginTop: 8 }}>
                    <button className="btn aisub-btn" onClick={async () => (await act(() => api.put('/api/ai-subscriptions/admin', { chatgpt: true }), 'Enabled')) && reload()}>
                      Re-enable for agency
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
          {c?.status_message && <p className="aisub-note">{c.status_message}</p>}
        </>
      )}
      {connected && (
        <>
          <dl className="aisub-facts">
            <dt>Account</dt>
            <dd>{c.account_email || '–'}</dd>
            <dt>Plan</dt>
            <dd>{c.plan_label || 'Managed by ChatGPT (see Usage)'}</dd>
            <dt>Sign-in</dt>
            <dd>Valid until {day(c.refresh_valid_until)} – renewed with each use</dd>
            <dt>Access</dt>
            <dd>Automatically renewed · expires {when(c.access_expires_at)}</dd>
            <dt>Last used</dt>
            <dd>
              {ago(c.last_used_at)} · Last 30 days: {c.last30.calls} requests, {(c.last30.input_tokens + c.last30.output_tokens).toLocaleString('en-US')} tokens
            </dd>
          </dl>
          {c.status_message && <div className="aisub-callout warn" style={{ margin: 0 }}>{c.status_message}</div>}
          <div className="aisub-device-fields">
            {modelSelect('model', "Model")}
            {modelSelect('werkstatt_model', 'Workshop model')}
          </div>
          <div className="aisub-uses" role="group" aria-label="What can your plan be used for?">
            {data.uses.map((u: any) => (
              <Check key={u.id} checked={!!c.uses[u.id]} onChange={(v) => void patch({ uses: { [u.id]: v } })} label={<span title={u.hint}>{u.label}</span>} />
            ))}
          </div>
          <div className="aisub-row">
            <button
              className="btn secondary aisub-btn"
              disabled={testing}
              onClick={async () => {
                setTesting(true);
                const r = await act(() => api.post('/api/ai-subscriptions/chatgpt/test', {}));
                setTesting(false);
                if (r) toast(r.message);
                reload();
              }}
            >
              {testing ? "Testing…" : 'Test connection'}
            </button>
            <button className="btn secondary aisub-btn" onClick={() => setOpen(true)}>
              Sign in again
            </button>
            <button
              className="btn ghost aisub-btn"
              onClick={async () => {
                if (!confirmAsk('Disconnect your ChatGPT plan? HyperLevel will revoke access with OpenAI and delete the credentials.')) return;
                const r = await act(() => api.del('/api/ai-subscriptions/chatgpt'));
                if (r) toast(r.revoked ? 'Disconnected – access revoked with OpenAI' : r.note);
                reload();
              }}
            >
              Disconnect
            </button>
          </div>
          <a className="aisub-link" href={USAGE_URL} target="_blank" rel="noopener noreferrer">
            Manage usage and limits in ChatGPT ↗
          </a>
        </>
      )}
      <p className="aisub-note">Usage counts toward your plan limit (on Plus, all apps share a 5-hour limit). OpenAI's plan terms apply.</p>
      <div className="aisub-row">
        <button type="button" className="btn secondary aisub-btn" onClick={onBridge} data-tour="aisub-codex">
          Or use the Codex CLI on your computer
        </button>
      </div>
      {open && (
        <ChatGptConnect
          again={connected}
          onClose={() => {
            setOpen(false);
            reload();
          }}
          onDone={reload}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Connect Claude (and Codex): the local bridge
// ---------------------------------------------------------------------------------------------------------------

export function BridgeConnect({ cli, onClose }: { cli: 'claude' | 'codex'; onClose: () => void }) {
  const session = useSession();
  const admin = session.user.role === 'admin';
  const st = useLoad(() => api.get('/api/agent/bridge'), []);
  const [code, setCode] = useState<any>(null);
  const [left, setLeft] = useState(0);
  const [os, setOs] = useState<'unix' | 'windows'>(/Windows/i.test(navigator.userAgent) ? 'windows' : 'unix');
  const [tick, setTick] = useState(Date.now());
  const reload = st.reload;
  useEffect(() => {
    // live status: ask again every few seconds while this window is open and visible
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void reload();
      setTick(Date.now());
    }, 4000);
    return () => clearInterval(t);
  }, [reload]);
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => setLeft(Math.max(0, Math.round((Date.parse(code.expires_at) - Date.now()) / 1000))), 1000);
    setLeft(Math.max(0, Math.round((Date.parse(code.expires_at) - Date.now()) / 1000)));
    return () => clearInterval(t);
  }, [code]);
  const name = cli === 'claude' ? 'Claude Code' : 'Codex CLI';
  const install = cli === 'claude' ? ['npm i -g @anthropic-ai/claude-code', 'claude'] : ['npm i -g @openai/codex', 'codex login'];
  const enabled = !!st.data?.enabled;
  const devices: any[] = st.data?.devices ?? [];
  const generate = async () => {
    const r = await act(() => api.post('/api/agent/bridge/code', {}));
    if (r) setCode(r);
  };
  const cmd = code ? (os === 'windows' ? code.command_windows : code.command_oneline) : '';
  return (
    <Modal title={cli === 'claude' ? 'Connect Claude' : 'Connect ChatGPT through the Codex CLI'} onClose={onClose} wide>
      {cli === 'claude' ? (
        <div className="aisub-callout">
          <strong>Why does this run through your computer?</strong>
          Anthropic does not allow third-party apps to offer “Sign in with Claude” or send requests through Free, Pro, or Max plans. Instead, sign in to <strong>Claude Code on your own computer</strong>. Your plan login stays there, and HyperLevel never sees it. The bridge only forwards your chat requests to Claude Code (
          <a href={POLICY_URL} target="_blank" rel="noopener noreferrer">
            Anthropic's policy ↗
          </a>
          ).
        </div>
      ) : (
        <div className="aisub-callout">
          <strong>An alternative to direct sign-in</strong>
          The official Codex CLI uses your ChatGPT plan on your own computer. HyperLevel sends it requests, and your login stays on your computer. This also works when “Sign in with ChatGPT” is unavailable on this installation.
        </div>
      )}
      <div className="aisub-callout warn">
        <strong>Good to know</strong>
        This works only while your computer and the bridge are running · for your personal use only (not for automations, workflows, or other people) · counts toward your {cli === 'claude' ? 'Claude' : 'ChatGPT'} plan limit.
      </div>
      {!enabled && st.data && (
        <div className="aisub-callout warn">
          <strong>The bridge is turned off for this agency.</strong>
          {admin ? (
            <div style={{ marginTop: 8 }}>
              <button className="btn aisub-btn" onClick={async () => (await act(() => api.put('/api/agent/agency-settings', { bridge_enabled: true }), 'Bridge enabled')) && reload()}>
                Enable bridge for this agency
              </button>
            </div>
          ) : (
            ' Ask an agency admin to enable it under AI agents → ChatGPT & Claude.'
          )}
        </div>
      )}
      <ol className="aisub-steps">
        <li className={devices.length ? 'done' : ''}>
          <div>
            <h4>Install and sign in to {name}</h4>
            <p className="aisub-note">Run this once on your computer (Node.js 18 or later). Sign in there with your {cli === 'claude' ? 'Claude' : 'ChatGPT'} account.</p>
            {install.map((c) => (
              <Code key={c} text={c} />
            ))}
          </div>
        </li>
        <li className={devices.length ? 'done' : ''}>
          <div>
            <h4>Connect your computer</h4>
            {!code || left === 0 ? (
              <>
                <p className="aisub-note">{code ? 'The code has expired.' : 'Generate a code that is valid for 10 minutes and can only be used once.'}</p>
                <button className="btn aisub-btn" onClick={generate} disabled={!enabled}>
                  {code ? 'Generate a new code' : 'Generate connection code'}
                </button>
              </>
            ) : (
              <>
                <div className="aisub-pair">
                  <div>
                    <div className="big-code" aria-label={`Code ${code.code}`}>
                      {code.code}
                    </div>
                    <div className="aisub-note">
                      Valid for {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} · can only be used once
                    </div>
                  </div>
                  <img alt="QR code for the pairing command" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(code.qr_svg)}`} />
                </div>
                <div className="aisub-tabs" role="group" aria-label="Betriebssystem">
                  <button type="button" aria-pressed={os === 'unix'} onClick={() => setOs('unix')}>
                    macOS / Linux
                  </button>
                  <button type="button" aria-pressed={os === 'windows'} onClick={() => setOs('windows')}>
                    Windows (PowerShell)
                  </button>
                </div>
                <Code text={cmd} label="Copy command" />
                <p className="aisub-note">
                  This command downloads the bridge from your HyperLevel instance, pairs it, and starts it. Keep the terminal open afterward. The QR code contains the pairing command; scan it with your phone and send it to your computer. To pair without downloading: <code>{code.command}</code>
                </p>
              </>
            )}
          </div>
        </li>
        <li className={devices.some((d) => d.online) ? 'done' : ''}>
          <div>
            <h4>Status</h4>
            {st.loading && !st.data ? (
              <Spinner />
            ) : !devices.length ? (
              <div className="aisub-row">
              <span className="dot wait" aria-hidden="true" /> <span className="aisub-note">No computer connected yet – waiting for the command…</span>
              </div>
            ) : (
              devices.map((d) => (
                <div key={d.id} className="aisub-device">
                  <div className="aisub-device-head">
                    <span className={`dot ${d.online ? 'on' : ''}`} aria-hidden="true" />
                    <span className="grow">{d.name}</span>
                    <Badge tone={d.online ? 'green' : 'gray'}>{d.online ? "Connected" : 'Offline'}</Badge>
                    <span className="aisub-note">Last seen {ago(d.last_seen_at, tick)}</span>
                  </div>
                  <div className="aisub-device-fields">
                    <label>
                      Programme
                      <select value={d.cli} onChange={async (e) => (await act(() => api.patch(`/api/agent/bridge/devices/${d.id}`, { cli: e.target.value }))) && reload()}>
                        <option value="claude" disabled={!d.clis.includes('claude')}>
                          Claude Code{d.clis.includes('claude') ? '' : ' (not found)'}
                        </option>
                        <option value="codex" disabled={!d.clis.includes('codex')}>
                          Codex CLI{d.clis.includes('codex') ? '' : ' (not found)'}
                        </option>
                      </select>
                    </label>
                    <label>
                      Model (leave blank to use the CLI default)
                      <input key={`${d.id}:${d.model}`} defaultValue={d.model} placeholder={d.cli === 'claude' ? 'e.g. claude-sonnet-5-5' : 'e.g. gpt-6.1-sol'} onBlur={async (e) => e.target.value.trim() !== d.model && (await act(() => api.patch(`/api/agent/bridge/devices/${d.id}`, { model: e.target.value.trim() }), 'Model saved')) && reload()} />
                    </label>
                    <label>
                      Bridge version
                      <input value={d.version || '–'} readOnly />
                    </label>
                  </div>
                  <div className="aisub-row">
                    <span className="aisub-note grow">In the AI agent chat, select “My subscription through bridge” as the model.</span>
                    <button className="btn ghost aisub-btn" onClick={async () => confirmAsk(`„${d.name}“ entfernen?`) && (await act(() => api.del(`/api/agent/bridge/devices/${d.id}`))) && reload()}>
                      Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </li>
      </ol>
      <p className="aisub-note" style={{ marginTop: 12 }}>
        The bridge reconnects after network problems and HyperLevel restarts. To start it when you sign in to your computer, see the “AI providers → Bridge” documentation.
      </p>
    </Modal>
  );
}

function ClaudeCard({ bridge, onOpen, onAdd }: { bridge: any; onOpen: () => void; onAdd: (id: string) => void }) {
  const devices: any[] = bridge?.devices ?? [];
  const live = devices.find((d) => d.online);
  return (
    <div className="aisub-card" data-tour="aisub-claude">
      <div className="aisub-title">
        <span>Claude plan</span>
        {live ? <Badge tone="green">Connected</Badge> : devices.length ? <Badge>Offline</Badge> : null}
      </div>
      <p className="aisub-sub">With Pro or Max, Claude Code runs on your computer using your plan and handles requests from your AI agent. Your plan login stays there.</p>
      <button className="aisub-big claude" onClick={onOpen} data-tour="aisub-claude-btn">
        Connect Claude
      </button>
      {devices.length > 0 && (
        <p className="aisub-note">
          <span className={`dot ${live ? 'on' : ''}`} aria-hidden="true" /> {live ? `${live.name} · ${live.cli === 'claude' ? 'Claude Code' : 'Codex CLI'}${live.model ? ` · ${live.model}` : ''}` : `${devices[0].name} – last seen ${ago(devices[0].last_seen_at)}`}
        </p>
      )}
      <p className="aisub-note">
        Anthropic does not allow Claude sign-in in third-party apps (
        <a href={POLICY_URL} target="_blank" rel="noopener noreferrer">
          source ↗
        </a>
        ), so your plan runs through Claude Code on your computer.
      </p>
      <div className="aisub-row">
        <button type="button" className="btn secondary aisub-btn" onClick={() => onAdd('anthropic')}>
          Or use Claude with an API key (Console)
        </button>
      </div>
    </div>
  );
}

export function AiSubscriptions({ onAddProvider }: { onAddProvider: (presetId: string) => void }) {
  const subs = useLoad(() => api.get('/api/ai-subscriptions'), []);
  const [modal, setModal] = useState<'claude' | 'codex' | null>(null);
  const [chatgpt, setChatgpt] = useState(false);
  const reload = subs.reload;
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  useEffect(() => {
    // the provider gallery opens the same dialogs
    const on = (e: Event) => {
      const kind = (e as CustomEvent).detail;
      if (kind === 'claude' || kind === 'codex') setModal(kind);
      if (kind === 'chatgpt') {
        setChatgpt(true);
        document.querySelector('[data-tour="aisub-chatgpt"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    };
    window.addEventListener('pghl:ai-subscription', on);
    return () => window.removeEventListener('pghl:ai-subscription', on);
  }, []);
  useEffect(() => {
    if (!modal) void reloadRef.current();
  }, [modal]);
  if (subs.error && !subs.data) return null;
  if (!subs.data) return <Spinner />;
  const d = subs.data;
  return (
    <section className="aisub" data-tour="aisub">
      <h2>Use your subscription</h2>
      <p className="muted">
        Use your ChatGPT or Claude plan instead of an API key. The sign-in belongs to you personally; other people, workflows, and automated runs cannot use it.
      </p>
      <SortableGrid id="ai-subscriptions" className="aisub-grid">
        <ChatGptCard data={d} reload={reload} onBridge={() => setModal('codex')} open={chatgpt && d.features.chatgpt.available} setOpen={setChatgpt} />
        <ClaudeCard bridge={d.bridge} onOpen={() => setModal('claude')} onAdd={onAddProvider} />
      </SortableGrid>
      {d.can_admin && (
        <div className="aisub-alt">
          <Check
            checked={d.features.chatgpt.state !== 'off_admin'}
            onChange={async (v) => (await act(() => api.put('/api/ai-subscriptions/admin', { chatgpt: v }), v ? '“Sign in with ChatGPT” enabled' : '“Sign in with ChatGPT” disabled')) && reload()}
            label="Allow this agency to use “Sign in with ChatGPT” (agency admin)"
          />
        </div>
      )}
      {modal && (
        <BridgeConnect
          cli={modal}
          onClose={() => {
            setModal(null);
            void reload();
          }}
        />
      )}
    </section>
  );
}
