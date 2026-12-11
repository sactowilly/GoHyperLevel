import { useState } from 'react';
import { api, d as day, dt } from '../api';
import { Icon } from '../icons';
import { useSession } from '../session';
import { Badge, Empty, Field, Input, Link, MergeHint, Select, Spinner, Textarea, act, confirmAsk, toast, useLoad } from '../ui';
import { startOAuth, useOAuthReturn } from './OAuthConnect';
import { SuggestBar, isAiDraft, type ReplyCfg } from './ReviewReplies';

/** Google Business Profile: connection (Einstellungen → Bewertungen), replies, posts and the workflow step. */

const CTA: [string, string][] = [
  ['LEARN_MORE', "Learn more"],
  ['BOOK', "Book"],
  ['ORDER', 'Order'],
  ['SHOP', 'Shop'],
  ['SIGN_UP', 'Sign up'],
  ['CALL', 'Call'],
];

export function GoogleBusinessSettings() {
  const session = useSession();
  const s = useLoad(() => api.get<any>('/api/google-reviews/business'), []);
  const [locs, setLocs] = useState<any[] | null>(null);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  useOAuthReturn(() => void s.reload());
  if (!s.data) return <Spinner />;
  const v = s.data;
  const loadLocations = async () => {
    setBusy(true);
    const r = await act(() => api.get<any[]>('/api/google-reviews/business/locations'));
    setBusy(false);
    if (!r) return;
    setLocs(r);
    setPick(v.location ? `${v.account}|${v.location}` : r.length === 1 ? `${r[0].account}|${r[0].name}` : '');
  };
  const choose = async () => {
    const [account, location] = pick.split('|');
    setBusy(true);
    const r = await act(() => api.put('/api/google-reviews/business', { account, location }));
    setBusy(false);
    if (!r) return;
    s.setData(r);
    setLocs(null);
    if (r.sync?.error) toast(`Saved, but the sync failed: ${r.sync.error}`);
    else toast(`Connected: imported ${r.sync?.total ?? 0} reviews`);
  };
  return (
    <div className="card" style={{ maxWidth: 720 }} data-tour="google-business">
      <h2>
        <Icon name="place" size={18} /> Google Business Profile {v.ready ? <Badge tone="green">connected</Badge> : v.connected ? <Badge tone="yellow">Choose location</Badge> : null}
      </h2>
      <p className="muted small">
        Connect the Google account that manages your Business Profile to import all reviews and replies, respond here (including editing and deleting replies), and publish posts, including through workflows. Without an account connection, the app uses the Places API key below.
      </p>
      {!v.configured && !v.connected && (
        <p className="muted small">
          The agency has not configured a Google app yet{session.user.role === 'admin' ? (
            <>
              {' '}
              (<Link to="agency/integrations">Agency → Integrations</Link>)
            </>
          ) : null}
          .
        </p>
      )}
      {v.configured && !v.connected && (
        <button className="btn" onClick={() => startOAuth('google', 'business', session.locationId)}>
          Connect with Google
        </button>
      )}
      {v.connected && (
        <>
          <p>
            Account: <strong>{v.connection.account_email || 'Google account'}</strong>
            {v.location_title && (
              <>
                {' '}
                · Location: <strong>{v.location_title}</strong> <span className="muted small">{v.location_address}</span>
              </>
            )}
          </p>
          {v.needs_reconnect && <p style={{ color: 'var(--red)' }}>{v.connection.last_error}</p>}
          {locs ? (
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <div className="grow">
                <Field label="Location">
                  <Select value={pick} onChange={setPick} placeholder="– choose –" options={locs.map((l) => [`${l.account}|${l.name}`, `${l.title}${l.address ? ` – ${l.address}` : ''}${locs.some((x) => x.account !== l.account) ? ` (${l.account_title})` : ''}`])} />
                </Field>
              </div>
              <button className="btn" disabled={!pick || busy} onClick={choose} style={{ marginBottom: 12 }}>
                Apply
              </button>
              <button className="btn ghost" onClick={() => setLocs(null)} style={{ marginBottom: 12 }}>
                Cancel
              </button>
            </div>
          ) : null}
          {locs && !locs.length && <p className="muted small">This Google account has no Business Profile. Connect the account that manages the profile.</p>}
          <div className="actions">
            {v.needs_reconnect ? (
              <button className="btn" onClick={() => startOAuth('google', 'business', session.locationId)}>
                Reconnect
              </button>
            ) : (
              !locs && (
                <button className="btn secondary" disabled={busy} onClick={loadLocations}>
                  {v.location ? 'Change location' : 'Choose location'}
                </button>
              )
            )}
            <button
              className="btn danger"
              onClick={async () => confirmAsk('Disconnect this Business Profile? Saved reviews will remain, but replies and posts will only be available on Google.') && (await act(() => api.del(`/api/oauth/connections/${v.connection.id}`), "Disconnected")) && s.reload()}
            >
              Disconnect
            </button>
          </div>
        </>
      )}
      <p className="muted small" style={{ marginBottom: 0 }}>
        Google must approve access to the Business Profile APIs for the agency’s Cloud project. Approval is requested from Google and usually takes a few days.
      </p>
    </div>
  );
}

/** Reply box under a Google review (Business Profile connected). A KI suggestion lands here as an editable draft – only "Öffentlich antworten" posts. */
export function GoogleReply({ review, onSaved, cfg }: { review: any; onSaved: (r: any) => void; cfg?: ReplyCfg | null }) {
  const draft: string = review.reply_draft ?? '';
  const [edit, setEdit] = useState(!review.reply_text && !!draft);
  const [text, setText] = useState<string>(review.reply_text || draft);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await act(() => api.post(`/api/google-reviews/${review.id}/reply`, { comment: text }), "Reply published");
    setBusy(false);
    if (r) {
      setEdit(false);
      onSaved(r);
    }
  };
  const saveDraft = async () => {
    setBusy(true);
    const r = await act(() => api.put(`/api/google-reviews/${review.id}/reply-draft`, { text }), "Draft saved");
    setBusy(false);
    if (r) onSaved(r);
  };
  const cancel = async () => {
    setEdit(false);
    setText(review.reply_text || draft);
  };
  const dropDraft = async () => {
    const r = await act(() => api.del(`/api/google-reviews/${review.id}/reply-draft`));
    if (r) {
      setEdit(false);
      setText(review.reply_text ?? '');
      onSaved(r);
    }
  };
  const remove = async () => {
    if (!confirmAsk('Delete this reply on Google?')) return;
    const r = await act(() => api.del(`/api/google-reviews/${review.id}/reply`), 'Reply deleted');
    if (r) {
      setText('');
      onSaved(r);
    }
  };
  if (edit)
    return (
      <div className="g-reply g-draft">
        {!review.reply_text && draft && (
          <div className="muted small" style={{ marginBottom: 4 }}>
            {isAiDraft(review, text) ? <Badge tone="purple">AI draft – review before posting</Badge> : <Badge>Draft</Badge>} Not published yet.
          </div>
        )}
        <Textarea value={text} onChange={setText} rows={4} placeholder={`Hi ${review.author.split(' ')[0]}, thanks for …`} autoFocus aria-label="Reply to the review" />
        <div className="actions" style={{ marginTop: 6 }}>
          <button className="btn small" disabled={busy || !text.trim()} onClick={save}>
            Reply publicly
          </button>
          {!review.reply_text && (
            <button className="btn small secondary" disabled={busy || !text.trim() || text.trim() === draft.trim()} onClick={saveDraft}>
              Save draft
            </button>
          )}
        <SuggestBar review={review} cfg={cfg} hasText={!!text.trim() && text !== review.reply_text} onText={(t, r) => (setText(t), onSaved(r))} label={text.trim() ? 'New AI suggestion' : "Suggest AI reply"} />
          {!review.reply_text && draft && (
            <button className="btn small ghost" onClick={dropDraft}>
              Discard draft
            </button>
          )}
          <button className="btn small ghost" onClick={cancel}>
            Cancel
          </button>
          <span className="muted small">{text.length}/4096 · visible to everyone on Google</span>
        </div>
      </div>
    );
  if (!review.reply_text)
    return (
      <div className="actions" style={{ marginTop: 6 }}>
        <button className="btn small secondary" onClick={() => setEdit(true)}>
          Reply
        </button>
        <SuggestBar review={review} cfg={cfg} hasText={false} onText={(t, r) => (setText(t), setEdit(true), onSaved(r))} />
      </div>
    );
  return (
    <div className="g-reply">
      <div className="muted small">
        Your reply{review.reply_at ? ` · ${day(review.reply_at)}` : ''}{' '}
        <button className="btn small ghost" onClick={() => setEdit(true)}>
          Edit
        </button>
        <button className="btn small ghost" onClick={remove}>
          Delete
        </button>
      </div>
      <p style={{ margin: '2px 0 0', whiteSpace: 'pre-wrap' }}>{review.reply_text}</p>
    </div>
  );
}

/** Posts in the Google Business Profile (on the Bewertungen page). */
export function GooglePostsPanel() {
  const posts = useLoad(() => api.get<any[]>('/api/google-reviews/posts'), []);
  const empty = { summary: '', image_url: '', cta_type: '', cta_url: '' };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const publish = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/google-reviews/posts', f), 'Post published');
    setBusy(false);
    if (r) {
      setF(empty);
      posts.reload();
    }
  };
  return (
    <div className="card">
      <h2>
        <Icon name="send" /> Google post
      </h2>
      <Field label="Text" hint={`${f.summary.length}/1500 characters`}>
        <Textarea value={f.summary} onChange={(v) => setF({ ...f, summary: v })} rows={4} placeholder="New from us: …" />
      </Field>
      <div className="grid3">
        <Field label="Image URL (optional)" hint="Publicly accessible URL, https://">
          <Input value={f.image_url} onChange={(v) => setF({ ...f, image_url: v })} placeholder="https://…/bild.jpg" />
        </Field>
        <Field label="Button">
          <Select value={f.cta_type} onChange={(v) => setF({ ...f, cta_type: v })} placeholder="No button" options={CTA} />
        </Field>
        {f.cta_type && f.cta_type !== 'CALL' && (
          <Field label="Button link">
            <Input value={f.cta_url} onChange={(v) => setF({ ...f, cta_url: v })} placeholder="https://…" />
          </Field>
        )}
      </div>
      <button className="btn" disabled={busy || !f.summary.trim()} onClick={publish}>
        Publish now
      </button>
      {posts.data?.length ? (
        <table className="t" style={{ marginTop: 12 }}>
          <tbody>
            {posts.data.map((p) => (
              <tr key={p.id}>
                <td style={{ width: 120 }} className="muted small">
                  {dt(p.created_at)}
                </td>
                <td>
                  {p.summary.length > 140 ? `${p.summary.slice(0, 140)}…` : p.summary}
                  <div className="muted small">
                    {p.source}
                    {p.cta_type ? ` · Button: ${CTA.find(([k]) => k === p.cta_type)?.[1] ?? p.cta_type}` : ''}
                    {p.image_url ? ' · with image' : ''}
                  </div>
                </td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <Badge tone={p.state === 'LIVE' ? 'green' : p.state === 'REJECTED' ? 'red' : 'gray'}>{p.state === 'LIVE' ? 'online' : p.state === 'REJECTED' ? 'rejected' : p.state || 'sent'}</Badge>{' '}
                  {p.search_url && (
                    <a className="btn small ghost" href={p.search_url} target="_blank" rel="noopener noreferrer" aria-label="View on Google">
                      <Icon name="external" size={14} />
                    </a>
                  )}
                  <button className="btn small ghost" onClick={async () => confirmAsk('Delete this Google post?') && (await act(() => api.del(`/api/google-reviews/posts/${p.id}`), "Deleted")) && posts.reload()}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : posts.data ? (
        <Empty>No posts yet. Tip: use the “Create Google post” workflow action.</Empty>
      ) : null}
    </div>
  );
}

/** Workflow step "Google-Beitrag erstellen". */
export function GooglePostStep({ step, set }: { step: any; set: (patch: any) => void }) {
  return (
    <>
      <Field label="Post text" hint={`${(step.body ?? '').length}/1500 characters`}>
        <Textarea value={step.body} onChange={(v) => set({ body: v })} rows={6} />
      </Field>
      <Field label="Image URL (optional)" hint="Publicly accessible URL, https://">
        <Input value={step.image_url} onChange={(v) => set({ image_url: v })} placeholder="https://…/bild.jpg" />
      </Field>
      <div className="grid2">
        <Field label="Button">
          <Select value={step.cta_type ?? ''} onChange={(v) => set({ cta_type: v })} placeholder="No button" options={CTA} />
        </Field>
        {step.cta_type && step.cta_type !== 'CALL' && (
          <Field label="Button-Link (Platzhalter erlaubt)">
            <Input value={step.cta_url} onChange={(v) => set({ cta_url: v })} placeholder="https://…" />
          </Field>
        )}
      </div>
      <p className="muted small">
        Publishes immediately to this sub-account’s Google Business Profile (connect it under <Link to="settings/reviews">Settings → Reviews</Link>).
      </p>
      <MergeHint />
    </>
  );
}
