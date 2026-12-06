import { useEffect, useRef, useState } from 'react';
import { api, dt } from '../api';
import { Badge, Check, CodeBox, Empty, Field, Input, Select, Spinner, Textarea, act, confirmAsk, toast, useLoad } from '../ui';
import { LegalNotice } from './ConsentKit';

/** Settings → Consent & Legal → Cookie Banner: editor, live preview, script blocking guide, and consent log. */

const CATS: [string, string][] = [['statistics', 'Statistics'], ['marketing', 'Marketing'], ['external_media', 'External media']];
const CHOICE: Record<string, string> = { accept_all: 'Accepted all', reject_all: 'Necessary only', custom: 'Custom selection' };

const SNIPPET = `<!-- Statistics: loaded only after consent -->
<script type="text/plain" data-category="statistics" src="https://stats.example.com/script.js"></script>

<!-- Marketing: inline code works the same way -->
<script type="text/plain" data-category="marketing">
  /* e.g. an advertising pixel */
</script>

<!-- External media: embeds are replaced by a placeholder -->
<iframe data-category="external_media" data-src="https://www.youtube-nocookie.com/embed/VIDEO_ID"></iframe>

<!-- Link to reopen settings, e.g. in the footer -->
<a href="#cookie-settings">Cookie settings</a>`;

function Preview({ settings }: { settings: any }) {
  const [doc, setDoc] = useState('');
  const seq = useRef(0);
  useEffect(() => {
    const mine = ++seq.current;
    const t = setTimeout(() => {
      api
        .text('POST', '/api/cmp/preview', { settings })
        .then((h) => mine === seq.current && setDoc(h))
        .catch(() => undefined);
    }, 350);
    return () => clearTimeout(t);
  }, [JSON.stringify(settings)]);
  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }} data-tour="cmp-preview">
      <div className="muted small" style={{ padding: '8px 12px' }}>Preview (how visitors see the banner)</div>
      <iframe title="Cookie banner preview" srcDoc={doc} sandbox="allow-scripts" style={{ width: '100%', height: 460, border: 0, background: '#f3f4f6' }} />
    </div>
  );
}

export function CmpEditor() {
  const { data, reload } = useLoad(() => api.get('/api/cmp/settings'), []);
  const log = useLoad(() => api.get('/api/cmp/log?limit=50'), []);
  const [s, setS] = useState<any>();
  useEffect(() => {
    if (data) setS(data.settings);
  }, [data]);
  if (!s) return <Spinner />;
  const set = (patch: any) => setS({ ...s, ...patch });
  const cat = (k: string, patch: any) => set({ categories: { ...s.categories, [k]: { ...s.categories[k], ...patch } } });
  const color = (k: string, v: string) => set({ colors: { ...s.colors, [k]: v } });
  const save = async () => {
    const r = await act(() => api.put('/api/cmp/settings', s));
    if (r) {
      setS(r.settings);
      void reload();
      void log.reload();
      toast(r.settings.version !== data.settings.version ? 'Saved. The wording changed, so all visitors will be asked again.' : 'Saved');
    }
  };
  const reask = async () => {
    if (!confirmAsk('Ask all visitors to choose again on their next visit?')) return;
    const r = await act(() => api.post('/api/cmp/reask'), 'All visitors will be asked again');
    if (r) (setS(r.settings), void reload());
  };
  const stats = log.data?.last_30_days ?? {};
  return (
    <>
      <LegalNotice />
      <div className="card" data-tour="cmp-intro">
        <h2>Cookie banner (consent management)</h2>
        <p className="muted">
          Built-in consent management for funnels, websites, booking pages, customer portals, and community portals, with no third-party service. Scripts with <code>type="text/plain"</code> and <code>data-category</code> run only after consent; embedded videos and maps
          are replaced by a placeholder until then. The banner replaces the existing visitor analytics notice, so only one notice is shown.
        </p>
        <Check checked={s.enabled} onChange={(v) => set({ enabled: v })} label={<strong>Show the cookie banner on all public pages</strong>} tour="cmp-enabled" />
        <p className="muted small">Version {s.version} · Changing the wording or categories creates a new version and asks all visitors again.</p>
      </div>

      <div className="grid2" style={{ alignItems: 'start' }}>
        <div>
          <div className="card" data-tour="cmp-texts">
            <h3>Texte</h3>
            <Field label="Heading"><Input value={s.title} onChange={(v) => set({ title: v })} /></Field>
            <Field label="Text"><Textarea rows={5} value={s.text} onChange={(v) => set({ text: v })} /></Field>
            <div className="grid2">
              <Field label="Button “Accept all”"><Input value={s.accept_all} onChange={(v) => set({ accept_all: v })} /></Field>
              <Field label="Button “Necessary only”" hint="Give this button equal prominence to Accept all; declining must be just as easy."><Input value={s.reject_all} onChange={(v) => set({ reject_all: v })} /></Field>
              <Field label="Button “Settings”"><Input value={s.customize} onChange={(v) => set({ customize: v })} /></Field>
              <Field label="Button “Save selection”"><Input value={s.save} onChange={(v) => set({ save: v })} /></Field>
            </div>
            <div className="grid2">
              <Field label="Privacy policy (URL)" hint="Leave blank to omit this link."><Input value={s.policy_url} onChange={(v) => set({ policy_url: v })} placeholder="https://… or /privacy" /></Field>
              <Field label="Link text"><Input value={s.policy_label} onChange={(v) => set({ policy_label: v })} /></Field>
              <Field label="Imprint (URL)"><Input value={s.imprint_url} onChange={(v) => set({ imprint_url: v })} placeholder="https://… or /imprint" /></Field>
            </div>
          </div>

          <div className="card" data-tour="cmp-categories">
            <h3>Categories</h3>
            <p className="muted small">“Necessary” is always enabled. The other categories are disabled by default and turn on only when a visitor selects them.</p>
            <Field label="Necessary — description"><Textarea rows={2} value={s.categories.necessary.description} onChange={(v) => cat('necessary', { description: v })} /></Field>
            {CATS.map(([k, l]) => (
              <div key={k} className="grid2">
                <Field label={`${l} name`}><Input value={s.categories[k].label} onChange={(v) => cat(k, { label: v })} /></Field>
                <Field label={`${l} description`}><Textarea rows={2} value={s.categories[k].description} onChange={(v) => cat(k, { description: v })} /></Field>
              </div>
            ))}
          </div>

          <div className="card" data-tour="cmp-look">
            <h3>Appearance</h3>
            <div className="grid2">
              <Field label="Layout"><Select value={s.layout} onChange={(v) => set({ layout: v })} options={[['box', "Card"], ['bar', 'Bottom bar'], ['center', 'Centered dialog']]} /></Field>
              <Field label="Position (for card)"><Select value={s.position} onChange={(v) => set({ position: v })} options={[['left', 'Bottom left'], ['right', 'Bottom right'], ['middle', 'Bottom center']]} /></Field>
            </div>
            <div className="grid2">
              {([['bg', "Background"], ['text', 'Text'], ['accent', 'Accent (buttons)'], ['accent_text', 'Text on accent']] as [string, string][]).map(([k, l]) => (
                <Field key={k} label={l}>
                  <span className="row" style={{ gap: 8 }}>
                    <input type="color" value={s.colors[k]} onChange={(e) => color(k, e.target.value)} aria-label={l} />
                    <Input value={s.colors[k]} onChange={(v) => color(k, v)} />
                  </span>
                </Field>
              ))}
            </div>
            <Check checked={s.reopen.enabled} onChange={(v) => set({ reopen: { ...s.reopen, enabled: v } })} label="Show a small button to reopen settings (visitors must always be able to withdraw consent)" />
            {s.reopen.enabled && <Field label="Button label"><Input value={s.reopen.label} onChange={(v) => set({ reopen: { ...s.reopen, label: v } })} /></Field>}
          </div>

          <div className="card" data-tour="cmp-tech">
            <h3>Technical settings</h3>
            <Check checked={s.consent_mode} onChange={(v) => set({ consent_mode: v })} label="Google Consent Mode v2: start everything as “denied” and update after selection" />
            <Field label="Uncategorized scripts" hint="Third-party scripts that are not marked with data-category.">
              <Select value={s.unknown_scripts} onChange={(v) => set({ unknown_scripts: v })} options={[['block', 'Block until “Marketing” is allowed (recommended)'], ['allow', 'Do not interfere (only marked scripts are controlled)']]} />
            </Field>
            <Field label="Remember selection for … days"><Input type="number" value={s.expiry_days} onChange={(v) => set({ expiry_days: Number(v) })} /></Field>
          </div>

          <p className="row" style={{ gap: 8 }}>
            <button className="btn" onClick={save} data-tour="cmp-save">Save</button>
            <button className="btn secondary" onClick={reask} data-tour="cmp-reask">Ask everyone again</button>
          </p>
        </div>

        <div style={{ position: 'sticky', top: 12 }}>
          <Preview settings={s} />
          <div className="card" data-tour="cmp-howto">
            <h3>Control custom scripts</h3>
            <p className="muted small">Add scripts to the page head or HTML blocks using this format. HyperLevel's own analytics cookies automatically follow the visitor's selection.</p>
            <CodeBox text={SNIPPET} />
          </div>
        </div>
      </div>

      <div className="card" data-tour="cmp-log">
        <h3>Consent records</h3>
        <p className="muted small">Each decision is logged pseudonymously with its version, selection, page, and truncated IP address, and retained for 3 years.</p>
        <p className="row small" style={{ gap: 14 }}>
          {Object.keys(stats).length ? Object.entries(stats).map(([k, n]) => <span key={k}><Badge>{String(n)}</Badge> {CHOICE[k] ?? k}</span>) : <span className="muted">No selections in the last 30 days</span>}
        </p>
        {!log.data?.rows?.length ? (
          <Empty>No selections recorded yet.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>When</th><th>Selection</th><th>Statistics</th><th>Marketing</th><th>Media</th><th>Page</th><th>Version</th></tr></thead>
              <tbody>
                {log.data.rows.map((r: any) => (
                  <tr key={r.id}>
                    <td className="small" style={{ whiteSpace: 'nowrap' }}>{dt(r.created_at)}</td>
                    <td>{CHOICE[r.choice] ?? r.choice}</td>
                    <td>{r.statistics ? 'Yes' : 'No'}</td>
                    <td>{r.marketing ? 'Yes' : 'No'}</td>
                    <td>{r.external_media ? 'Yes' : 'No'}</td>
                    <td className="small muted">{r.page}</td>
                    <td className="small">{r.version}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
