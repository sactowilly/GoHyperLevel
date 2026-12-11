import { useEffect, useState } from 'react';
import { api, dt, name } from '../api';
import { Check, CodeBox, Empty, Field, Input, Link, Modal, PageHead, Select, Spinner, Stat, act, useLoad } from '../ui';
import { GoogleReviewsPanel } from './GoogleReviews';
import { Slot } from '../slots';
import { MoreFields } from '../areas/fields';
import { SortableGrid } from '../sortable/Sortable';

export function Reviews() {
  const data = useLoad(() => api.get('/api/reviews'), []);
  const [modal, setModal] = useState(false);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<any[]>([]);
  const [channel, setChannel] = useState('email');
  useEffect(() => {
    if (q.length < 2) return setFound([]);
    const t = setTimeout(() => api.get(`/api/contacts?q=${encodeURIComponent(q)}&limit=6`).then((r) => setFound(r.contacts)), 200);
    return () => clearTimeout(t);
  }, [q]);
  if (!data.data) return <Spinner />;
  const { stats, requests, widget } = data.data;
  const max = Math.max(1, ...stats.distribution);
  return (
    <>
      <PageHead title="Reviews" sub="Happy customers are directed to your Google profile; negative feedback stays private">
        <Link to="settings/reviews" className="btn secondary">
          Settings
        </Link>
        <button className="btn" data-tour="reviews-request" onClick={() => setModal(true)}>
          + Send request
        </button>
      </PageHead>
      <SortableGrid id="reviews-stats" className="stats" data-tour="reviews-stats">
        <Stat label="Average rating" value={stats.average ? `${stats.average} ★` : '–'} />
        <Stat label="Responses" value={stats.responses} sub={`of ${stats.sent} requests`} />
        <div className="card">
          {[5, 4, 3, 2, 1].map((n) => (
            <div key={n} className="row" style={{ alignItems: 'center', gap: 6 }}>
              <span style={{ width: 24 }}>{n}★</span>
              <div className="bar grow">
                <div style={{ width: `${(stats.distribution[n - 1] / max) * 100}%` }} />
              </div>
              <span className="muted small">{stats.distribution[n - 1]}</span>
            </div>
          ))}
        </div>
      </SortableGrid>
      <GoogleReviewsPanel />
      <Slot name="reviews.panel" />
      <MoreFields id="reviews-widget" label="Review widget for your website">
        <div className="card" data-tour="reviews-widget">
          <h2>Review widget for your website</h2>
          <p className="muted">Shows ratings of 4 stars or higher from reviewers who gave permission, including Google and other connected platforms.</p>
          <CodeBox text={widget} />
        </div>
      </MoreFields>
      <div className="table-wrap" style={{ marginTop: 14 }} data-tour="reviews-list">
        <table className="t">
          <thead>
            <tr>
              <th>Contact</th>
              <th>Rating</th>
              <th>Comment</th>
              <th>Public</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {requests.map((r: any) => (
              <tr key={r.id}>
                <td>{r.contact_id ? <Link to={`contacts/${r.contact_id}`}>{name(r)}</Link> : '–'}</td>
                <td>{r.rating ? <span className="g-stars" aria-label={`${r.rating} out of 5 stars`}>{'★'.repeat(r.rating) + '☆'.repeat(5 - r.rating)}</span> : <span className="muted">Pending</span>}</td>
                <td>{r.comment}</td>
                <td>{r.rating ? <Check checked={!!r.public} onChange={(v) => act(() => api.patch(`/api/reviews/${r.id}`, { public: v })).then(data.reload)} label="" aria="Show publicly" /> : null}</td>
                <td className="muted">{dt(r.responded_at || r.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!requests.length && <Empty>No requests yet. Tip: use the “After an appointment: request a review” workflow template.</Empty>}
      </div>
      {modal && (
        <Modal title="Request a review" onClose={() => setModal(false)}>
          <Field label="Channel">
            <Select value={channel} onChange={setChannel} options={[['email', 'Email'], ['sms', 'SMS']]} />
          </Field>
          <Field label="Contact">
            <Input value={q} onChange={setQ} placeholder="Name or email…" autoFocus />
          </Field>
          {found.map((c) => (
            <div key={c.id} className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span>
                {name(c)} <span className="muted">{c.email}</span>
              </span>
              <button className="btn small" onClick={() => act(() => api.post('/api/reviews/request', { contact_id: c.id, channel }), 'Request sent').then(() => (setModal(false), data.reload()))}>
                Send
              </button>
            </div>
          ))}
        </Modal>
      )}
    </>
  );
}
