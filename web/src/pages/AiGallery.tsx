import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { Badge, Modal, Spinner, act } from '../ui';
import { SignupLink } from '../referrals';
import { FILTERS, PINNED, SUB_PRESETS, filterPresets } from './ai-gallery-filter';
import './AiGallery.css';

/**
 * The provider gallery under Settings → AI providers: search and filters (EU hosting, low cost, fast, local, subscription) and the
 * kind of provider, a card per preset with "Konto anlegen ↗" (the partner-link mechanism of modules/referrals.ts), an "EU-Hosting"
 * badge where the provider's own documentation says where data is processed, and the live model list with prices per million tokens.
 */

const KINDS: [string, string][] = [
  ['', "All"],
  ['text', 'Text models'],
  ['local', 'Local & proxy'],
  ['media', 'Image, video & audio'],
  ['voice', "Language"],
  ['custom', 'Custom'],
];
const usd = (v?: number) => (v === undefined || v === null ? '–' : `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`);
const tokens = (n?: number) => (n ? (n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 1 })}M` : `${Math.round(n / 1000).toLocaleString('en-US')}K`) : '–');

export function Gallery({ presets, capLabels, onPick, onSubscription }: { presets: any[]; capLabels: Record<string, string>; onPick: (p: any) => void; onSubscription: (kind: 'chatgpt' | 'claude') => void }) {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const shown = useMemo(() => filterPresets(presets, { q, kind, tags }), [presets, q, kind, tags]);
  const toggle = (t: string) => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));
  const subCards = (!kind || kind === 'text') && tags.every((t) => t === 'sub') && !q.trim();
  return (
    <>
      <div className="aig-toolbar" data-tour="aig-filters">
        <input type="search" className="aig-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search providers …" aria-label="Search providers" />
      </div>
      <div className="aig-chips" role="group" aria-label="Filters">
        <span className="lbl">Filters</span>
        {FILTERS.map(([k, l]) => (
          <button key={k} type="button" className={`aig-chip${k === 'eu' ? ' eu' : ''}`} aria-pressed={tags.includes(k)} onClick={() => toggle(k)} data-tour={k === 'eu' ? 'aig-eu' : undefined}>
            {l}
          </button>
        ))}
      </div>
      <div className="aig-chips" role="group" aria-label="Provider type">
        <span className="lbl">Type</span>
        {KINDS.map(([k, l]) => (
          <button key={k} type="button" className="aig-chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
            {l}
          </button>
        ))}
      </div>
      <div className="aig-count" aria-live="polite">
        {shown.length} of {presets.length} providers
      </div>
      <div className="aig-grid" data-tour="aic-presets">
        {subCards && (
          <>
            <div className="aig-card pinned">
              <button type="button" className="aig-main" onClick={() => onSubscription('chatgpt')}>
                <span className="aig-name">
                  Sign in with ChatGPT
                  <span className="aig-badges">
                    <span className="aig-badge sub">Subscription sign-in</span>
                  </span>
                </span>
                <span className="aig-meta">Use your ChatGPT plan instead of an API key for your personal agent, assistant, and workshop.</span>
              </button>
            </div>
            <div className="aig-card pinned">
              <button type="button" className="aig-main" onClick={() => onSubscription('claude')}>
                <span className="aig-name">
                  Connect Claude
                  <span className="aig-badges">
                    <span className="aig-badge sub">Subscription sign-in</span>
                  </span>
                </span>
                <span className="aig-meta">Use Claude Code on your computer with your Pro or Max subscription (Bridge).</span>
              </button>
            </div>
          </>
        )}
        {shown.map((p) => (
          <div key={p.id} className={`aig-card${PINNED.includes(p.id) ? ' pinned' : ''}`}>
            <button type="button" className="aig-main" onClick={() => onPick(p)}>
              <span className="aig-name">
                {p.label}
                <span className="aig-badges">
                  {PINNED.includes(p.id) && <span className="aig-badge pin">Recommended</span>}
                  {p.eu && (
                    <span className="aig-badge eu" title={`${p.eu.note} Quelle: ${p.eu.source}`} data-tour="aig-eu-badge">
                      EU hosting · {p.eu.region}
                    </span>
                  )}
                  {SUB_PRESETS.has(p.id) && <span className="aig-badge sub">Subscription available</span>}
                  {p.local && <span className="aig-badge">Local</span>}
                  {(p.tags ?? []).includes('cheap') && <span className="aig-badge">Low cost</span>}
                  {(p.tags ?? []).includes('fast') && <span className="aig-badge">Fast</span>}
                  {(p.tags ?? []).includes('gateway') && <span className="aig-badge">Gateway</span>}
                  {(p.realtime?.audio_tts || p.realtime?.stt) && <span className="aig-badge">Live</span>}
                </span>
              </span>
              <span className="aic-caps">
                {p.capabilities.map((c: string) => (
                  <span key={c} className="aic-cap">
                    {capLabels[c] ?? c}
                  </span>
                ))}
              </span>
              <span className="aig-meta">
                {p.group === 'text' || p.group === 'local' ? `Approx. ${usd(p.price.input)} / ${usd(p.price.output)} per 1M tokens · ` : ''}
                {p.key_required ? p.key_hint : 'API key optional'}
              </span>
            </button>
            <div className="aig-foot">
              <SignupLink id={p.referral || p.id} />
              {p.docs && (
                <a href={p.docs} target="_blank" rel="noopener noreferrer">
                  Docs ↗
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
      {!shown.length && !subCards && <div className="aig-empty">No providers match your search. Any OpenAI-compatible endpoint also works with “Custom”.</div>}
    </>
  );
}

/** Live model list of a connection with context size and prices per million tokens (where the provider's list has them). */
export function ModelsModal({ conn, preset, onClose, onChanged }: { conn: any; preset: any; onClose: () => void; onChanged: () => void }) {
  const [q, setQ] = useState('');
  const [r, setR] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const load = async (refresh = false, text = q) => {
    setLoading(true);
    try {
      setR(await api.get(`/api/ai-connections/${conn.id}/models?${refresh ? 'refresh=1&' : ''}q=${encodeURIComponent(text)}`));
    } catch (e) {
      setR({ models: [], details: [], total: 0, live: false, error: (e as Error).message });
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    const t = setTimeout(() => void load(false, q), q ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const rows: any[] = r ? (r.details?.length ? r.details : (r.models ?? []).map((id: string) => ({ id }))) : [];
  const priced = rows.some((m) => m.in !== undefined);
  const current = conn.models?.text;
  const use = async (id: string) => {
    if (await act(() => api.patch(`/api/ai-connections/${conn.id}`, { models: { ...conn.models, text: id } }), `“${id}” is now the default model`)) onChanged();
  };
  return (
    <Modal title={`Models from ${conn.label || preset?.label || conn.provider}`} onClose={onClose} wide>
      <div className="aim-bar">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search models …" aria-label="Search models" />
        <button className="btn secondary aisub-btn" onClick={() => void load(true)} disabled={loading}>
          {loading ? 'Loading…' : "Reload"}
        </button>
      </div>
      {r?.error && <p className="aisub-err">Model list unavailable: {r.error}</p>}
      {r && !r.live && !r.error && <p className="aisub-note">This provider does not offer a model list through its API, so suggestions are shown here. You can enter any model ID in the connection form.</p>}
      {r?.live && !priced && <p className="aisub-note">This provider does not list prices. Enter your own prices for cost estimates under “Advanced” in the form.</p>}
      {!r ? (
        <Spinner />
      ) : (
        <>
          <div className="aim-wrap">
            <table className="aim-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th className="num">Context</th>
                  <th className="num">Input per 1M</th>
                  <th className="num">Output per 1M</th>
                  <th>Features</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td className="id aim-id">
                      {m.id}
                      {m.name && m.name !== m.id && <div className="aisub-note">{m.name}</div>}
                    </td>
                    <td className="num">{tokens(m.context)}</td>
                    <td className="num">{m.free ? 'free' : usd(m.in)}</td>
                    <td className="num">{m.free ? 'free' : usd(m.out)}</td>
                    <td>
                      {m.vision && <Badge tone="blue">Images</Badge>} {m.tools && <Badge tone="green">Tools</Badge>}
                    </td>
                    <td className="num">
                      {conn.editable && (m.id === current ? <Badge tone="green">Default</Badge> : <button className="btn secondary aisub-btn" onClick={() => void use(m.id)}>Set as default</button>)}
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={6} className="muted">
                      No results.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="aisub-note" style={{ marginTop: 8 }}>
            {r.total > rows.length ? `${rows.length} of ${r.total} models — search above to narrow the list. ` : `${rows.length} models. `}
            Prices are in USD per million tokens as reported by the provider. HyperLevel uses these prices in cost estimates unless you enter your own.
          </p>
        </>
      )}
    </Modal>
  );
}

