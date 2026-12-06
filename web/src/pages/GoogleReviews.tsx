import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { api, d as day, dt } from '../api';
import { Badge, Field, Input, Link, Spinner, Stat, act, confirmAsk, toast, useLoad } from '../ui';
import { GooglePostsPanel, GoogleReply } from './GoogleBusiness';
import { SignupLink } from '../referrals';
import { ShareLink } from '../QrCode';
import { DraftOnly, ReplySettingsPanel, useReplyCfg } from './ReviewReplies';
import { SortableGrid } from '../sortable/Sortable';

/** Google reviews: panel on the Bewertungen page and the connection settings. */

const stars = (n: number) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
const formatNumber = (n: number, digits = 1) => n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Small trend line: history in the muted ink, the latest value in the accent; every point has a hover title. */
function Sparkline({ points, label, format }: { points: { day: string; v: number }[]; label: string; format: (v: number) => string }) {
  if (points.length < 2) return <div className="muted small">History starts after the next sync</div>;
  const w = 160;
  const h = 34;
  const pad = 4;
  const vs = points.map((p) => p.v);
  const min = Math.min(...vs);
  const max = Math.max(...vs);
  const x = (i: number) => pad + (i / (points.length - 1)) * (w - pad * 2);
  const y = (v: number) => (max === min ? h / 2 : h - pad - ((v - min) / (max - min)) * (h - pad * 2));
  const last = points[points.length - 1];
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label={`${label}: ${format(points[0].v)} on ${day(points[0].day)} through ${format(last.v)} on ${day(last.day)}`}>
      <polyline points={points.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')} fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(points.length - 1)} cy={y(last.v)} r="4" fill="var(--brand)" stroke="var(--panel)" strokeWidth="2" />
      {points.map((p, i) => (
        <circle key={p.day} cx={x(i)} cy={y(p.v)} r="8" fill="transparent">
          <title>{`${day(p.day)}: ${format(p.v)}`}</title>
        </circle>
      ))}
    </svg>
  );
}

function Delta({ value, unit, since, digits = 0 }: { value: number | undefined; unit: string; since?: string; digits?: number }) {
  if (value === undefined || since === undefined) return null;
  const up = value > 0;
  const flat = value === 0;
  return (
    <span className={`delta ${flat ? '' : up ? 'up' : 'down'}`}>
      {!flat && <Icon name={up ? 'trendUp' : 'trendDown'} size={13} />} {up ? '+' : ''}
      {formatNumber(value, digits)} {unit} since {day(since)}
    </span>
  );
}

export function GoogleReviewsPanel() {
  const data = useLoad(() => api.get('/api/google-reviews').catch(() => null), []);
  const replyCfg = useReplyCfg();
  const [busy, setBusy] = useState(false);
  const g = data.data;
  if (!g) return null;
  if (!g.configured) {
    return (
      <div className="card google-connect" data-tour="google-panel">
        <Icon name="place" /> <strong>Show Google reviews here:</strong> See the star rating, review count, and latest reviews for your Google Business Profile, updated daily. Connect a profile to reply and publish posts here.{' '}
        <Link to="settings/reviews">Connect now</Link>
      </div>
    );
  }
  const trend = (g.trend ?? []) as { day: string; rating: number; total: number }[];
  const business = !!g.business?.ready;
  const replaced = (r: any) => data.setData({ ...g, reviews: g.reviews.map((x: any) => (x.id === r.id ? r : x)) });
  return (
    <>
    <div className="card google-reviews" data-tour="google-panel">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ marginBottom: 2 }}>
            Google <Badge tone="blue">{g.place?.name || 'Unternehmensprofil'}</Badge>
          </h2>
          <div className="muted small">
            {g.place?.address}
            {g.last_sync_at ? ` · last synced ${dt(g.last_sync_at)}` : ''}
            {g.last_error ? <span style={{ color: 'var(--red)' }}> · {g.last_error}</span> : null}
          </div>
        </div>
        <div className="actions">
          <button
            className="btn small secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await act(() => api.post('/api/google-reviews/sync'));
              setBusy(false);
              if (r) toast(r.new ? `${r.new} new review${r.new === 1 ? '' : 's'}` : 'Up to date – nothing new');
              void data.reload();
            }}
          >
            <Icon name="refresh" size={14} /> Sync now
          </button>
          {g.place && (
            <>
              <a className="btn small secondary" href={g.place.reviews_url} target="_blank" rel="noopener noreferrer">
                <Icon name="external" size={14} /> View on Google
              </a>
              <a className="btn small secondary" href={g.place.manage_url} target="_blank" rel="noopener noreferrer">
                Business Profile
              </a>
            </>
          )}
        </div>
      </div>
      <SortableGrid id="google-reviews.stats" className="stats" style={{ marginTop: 12 }}>
        <Stat
          label="Google rating"
          value={g.rating != null ? `${formatNumber(g.rating)} ★` : '–'}
          sub={
            <>
              <Delta value={g.change?.rating} unit="★" since={g.change?.since} digits={1} />
              <Sparkline points={trend.map((t) => ({ day: t.day, v: t.rating }))} label="Average" format={(v) => `${formatNumber(v)} ★`} />
            </>
          }
        />
        <Stat
          label="Google reviews"
          value={g.total ?? '–'}
          sub={
            <>
              <Delta value={g.change?.total} unit="" since={g.change?.since} />
              <Sparkline points={trend.map((t) => ({ day: t.day, v: t.total }))} label="Count" format={(v) => String(v)} />
            </>
          }
        />
      </SortableGrid>
      <ReplySettingsPanel cfg={replyCfg.data} onSaved={replyCfg.reload} />
      {g.reviews.length ? (
        <div className="g-reviews">
          {g.reviews.map((r: any) => (
            <div key={r.id} className={`g-review${r.rating <= 3 ? ' low' : ''}`}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span>
                  <span className="g-stars" aria-label={`${r.rating} out of 5 stars`}>
                    {stars(r.rating)}
                  </span>{' '}
                  {r.author_url ? (
                    <a href={r.author_url} target="_blank" rel="noopener noreferrer">
                      <strong>{r.author}</strong>
                    </a>
                  ) : (
                    <strong>{r.author}</strong>
                  )}{' '}
                  <span className="muted small">{r.published_at ? day(r.published_at) : r.relative_time}</span>
                </span>
                <span className="actions">
                  <Badge>Google</Badge>
                  {r.contact_id && <Link to={`contacts/${r.contact_id}`}>Contact</Link>}
                  {!(business && String(r.review_key).startsWith('accounts/')) && (
                    <a className="btn small secondary" href={r.link} target="_blank" rel="noopener noreferrer" title="Opens the review on Google, where profile owners can reply">
                      Reply on Google
                    </a>
                  )}
                </span>
              </div>
              {r.text ? <p style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>{r.text}</p> : <p className="muted small" style={{ margin: '6px 0 0' }}>(no text)</p>}
              {business && String(r.review_key).startsWith('accounts/') ? (
                <GoogleReply review={r} onSaved={replaced} cfg={replyCfg.data} />
              ) : r.reply_text ? (
                <div className="g-reply">
                  <div className="muted small">Owner reply</div>
                  <p style={{ margin: '2px 0 0', whiteSpace: 'pre-wrap' }}>{r.reply_text}</p>
                </div>
              ) : (
                <DraftOnly review={r} cfg={replyCfg.data} onSaved={replaced} />
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">No reviews synced yet.</p>
      )}
      <p className="muted small" style={{ marginBottom: 0 }}>
        {business
          ? `Via the connected Business Profile (${g.business.account_email}): all reviews, updated daily. Replies appear publicly on Google right away.`
          : 'Google returns up to five of the most relevant reviews per sync; new reviews are collected here daily. Reply in Google Business Profile, or here after connecting it under Settings → Reviews.'}
      </p>
    </div>
    {business && <GooglePostsPanel />}
    </>
  );
}

export function GoogleReviewSettings() {
  const data = useLoad(() => api.get('/api/google-reviews/settings'), []);
  const [key, setKey] = useState('');
  const [placeId, setPlaceId] = useState('');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<any[] | null>(null);
  const [busy, setBusy] = useState('');
  useEffect(() => {
    if (data.data) {
      setKey(data.data.api_key);
      setPlaceId(data.data.place_id);
    }
  }, [data.data]);
  if (!data.data) return <Spinner />;
  const s = data.data;
  const save = async (extra: Record<string, string> = {}) => {
    setBusy('save');
    const r = await act(() => api.put('/api/google-reviews/settings', { api_key: key, place_id: placeId, ...extra }));
    setBusy('');
    if (!r) return;
    data.setData(r);
    if (r.sync?.error) toast(`Saved, but the sync failed: ${r.sync.error}`);
    else if (r.sync) toast(`Connected: ${String(r.sync.rating ?? '–')} ★ from ${r.sync.total ?? 0} reviews`);
    else toast("Saved");
  };
  return (
    <div className="card" style={{ maxWidth: 720 }} data-tour="google-places">
      <h2>
        <Icon name="place" size={18} /> Google reviews
      </h2>
      <p className="muted small">
        Once a day, the Places API fetches your Google Business Profile’s star rating, review count, and latest reviews. New reviews rated 3 stars or lower are emailed to the team and can trigger workflows (trigger: “New Google review”).
      </p>
      <Field label="Google Places API key" hint={<>In Google Cloud Console, enable “Places API (New),” then create an API key under Credentials and restrict it to the Places API. The key is stored encrypted. <SignupLink id="google_cloud" /></>}>
        <Input type="password" value={key} onChange={setKey} placeholder="AIza…" autoComplete="new-password" />
      </Field>
      <Field label="Place ID" hint={s.place_name ? `${s.place_name}${s.place_address ? ` · ${s.place_address}` : ''}` : 'Search with “Find Place ID” or enter it directly (usually starts with ChIJ).'}>
        <Input value={placeId} onChange={setPlaceId} placeholder="ChIJ…" />
      </Field>
      <div className="row" style={{ alignItems: 'center' }}>
        <div className="grow">
          <Input value={query} onChange={setQuery} placeholder="Business name and location, e.g. Example Painting Berlin" onKeyDown={(e) => e.key === 'Enter' && query && document.getElementById('g-find')?.click()} />
        </div>
        <button
          id="g-find"
          className="btn secondary"
          disabled={!query || busy === 'find'}
          onClick={async () => {
            setBusy('find');
            const r = await act(() => api.post<any[]>('/api/google-reviews/settings/find-place', { query, api_key: key }));
            setBusy('');
            if (r) setFound(r);
          }}
        >
          Find Place ID
        </button>
      </div>
      {found && (
        <div className="g-found">
          {found.map((p) => (
            <div key={p.place_id} className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <span>
                <strong>{p.name}</strong> <span className="muted small">{p.address}</span>
                {p.rating != null && (
                  <span className="muted small">
                    {' '}
                    · {formatNumber(p.rating)} ★ ({p.total})
                  </span>
                )}
              </span>
              <button
                className="btn small"
                onClick={() => {
                  setPlaceId(p.place_id);
                  setFound(null);
                  void save({ place_id: p.place_id, place_name: p.name, place_address: p.address });
                }}
              >
                Apply
              </button>
            </div>
          ))}
          {!found.length && <p className="muted small">No matches. Try a different spelling or add the location.</p>}
        </div>
      )}
      <div className="actions" style={{ marginTop: 12 }}>
        <button className="btn" disabled={busy === 'save'} onClick={() => save()}>
          Save
        </button>
        {s.api_key_set && s.place_id && (
          <button
            className="btn danger"
            onClick={async () => confirmAsk('Disconnect Google reviews? Saved reviews and history will be deleted.') && (await act(() => api.del('/api/google-reviews/settings'), "Disconnected")) && data.reload()}
          >
            Disconnect
          </button>
        )}
        {s.last_sync_at && (
          <span className="muted small">
            Last synced {dt(s.last_sync_at)}
            {s.last_error ? <span style={{ color: 'var(--red)' }}> – {s.last_error}</span> : ' ✓'}
          </span>
        )}
      </div>
      {s.write_review_url && (
        <>
          <hr />
          <Field label="Direct review link" hint="Use this for your public review profile above to take satisfied customers straight to Google’s review form.">
            <ShareLink url={s.write_review_url} title="Write a Google review" />
          </Field>
        </>
      )}
      <p className="muted small" style={{ marginBottom: 0 }}>
        Replying directly and publishing posts requires a connected Google Business Profile (above). Otherwise, “Reply on Google” opens the review on Google.
      </p>
    </div>
  );
}
