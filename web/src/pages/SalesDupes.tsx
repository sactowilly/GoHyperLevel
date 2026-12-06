import { useEffect, useState } from 'react';
import { ApiError, api, d } from '../api';
import { Badge, Check, Empty, Modal, Spinner, act, navigate, toast, toastError, useLoad } from '../ui';

/**
 * Duplicate detection: compare contacts side by side, choose field values, then merge. Activities,
 * deals, tasks, messages, and conversations move with the contact. Undo in Trash or History (Ctrl+Z) restores the merge.
 */

const CONF: Record<string, [string, 'green' | 'yellow']> = { high: ['High confidence', 'green'], medium: ['Possible match', 'yellow'] };
const show = (v: unknown) => (v === null || v === undefined || String(v).trim() === '' ? '–' : String(v));

function Person({ c, keep, onKeep, others }: { c: any; keep: boolean; onKeep?: () => void; others?: React.ReactNode }) {
  return (
    <div className={`dupe-person${keep ? ' keep' : ''}`}>
      <h4>
        <a href={`/app/contacts/${c.id}`}>{c.name}</a> {keep && <Badge tone="blue">Keep</Badge>}
      </h4>
      <div className="small">{show(c.email)}</div>
      <div className="small">{show(c.phone)}</div>
      <div className="small muted">{[c.company, c.city].filter(Boolean).join(' · ') || '–'}</div>
      <div className="small muted">
        created {d(c.created_at)}
        {c.owner_name ? ` · ${c.owner_name}` : ''}
      </div>
      <div className="chips">
        {Object.entries<number>(c.counts ?? {}).map(([k, n]) => (
          <span className="chip" key={k}>
            {n} {k}
          </span>
        ))}
        {!Object.keys(c.counts ?? {}).length && <span className="muted small">Nothing linked</span>}
      </div>
      {onKeep && !keep && (
        <button className="btn small secondary" style={{ marginTop: 8 }} onClick={onKeep}>
          Keep this contact
        </button>
      )}
      {others}
    </div>
  );
}

export function MergeDialog({ keepId, fromId, onClose, onDone }: { keepId: string; fromId: string; onClose: () => void; onDone: (keptId: string) => void }) {
  const [keep, setKeep] = useState(keepId);
  const [from, setFrom] = useState(fromId);
  const p = useLoad(() => api.get<any>(`/api/contact-duplicates/preview?keep_id=${keep}&from_id=${from}`), [keep, from]);
  const [picks, setPicks] = useState<Record<string, 'keep' | 'from'>>({});
  const [detach, setDetach] = useState(false);
  useEffect(() => setPicks({}), [keep, from]);
  const data = p.data;
  if (!data) return <Modal title="Merge contacts" wide className="sales-modal" onClose={onClose}>{p.error ? <p className="error">{p.error}</p> : <Spinner />}</Modal>;
  const side = (r: any): 'keep' | 'from' => picks[r.key] ?? r.pick;
  const rows = [...data.fields, ...data.custom].filter((r: any) => !r.hidden && (r.keep !== '' || r.from !== ''));
  const label = (r: any, which: 'keep' | 'from') => (r.key === 'assigned_to' ? r[`${which}_label`] || '–' : show(r[which]));
  const merge = async () => {
    try {
      const r = await api.post('/api/contact-duplicates/merge', { keep_id: keep, from_id: from, picks, confirm_detach: detach });
      toast('Contacts merged. You can undo this from Trash or History.');
      onDone(r.contact.id);
    } catch (e) {
      if (e instanceof ApiError && e.data?.code === 'frozen_invoices') {
        setDetach(false);
        toast(e.message);
      } else toastError(e);
    }
  };
  return (
    <Modal
      title="Merge contacts"
      wide
      className="sales-modal"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={() => (setKeep(from), setFrom(keep))} data-tour="dupe-swap">
            Swap roles
          </button>
          <button className="btn" disabled={data.frozen_invoices > 0 && !detach} onClick={merge} data-tour="dupe-merge">
            Merge
          </button>
        </>
      }
    >
      <div className="dupe-people">
        <Person c={data.keep} keep />
        <Person c={data.from} keep={false} />
      </div>
      <p className="muted small">
        “{data.keep.name}” will be kept. “{data.from.name}” will be merged into it and deleted. {data.reasons.map((r: any) => r.label).join(' · ')}
      </p>
      <div className="table-wrap" data-tour="dupe-fields">
        <table className="merge-table">
          <thead>
            <tr>
              <th>Field</th>
              <th>Keep ({data.keep.name})</th>
              <th>Use from ({data.from.name})</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: any) => (
              <tr key={r.key} className={r.differs ? '' : 'same'}>
                <td>{r.label}</td>
                {(['keep', 'from'] as const).map((w) => (
                  <td key={w} className={label(r, w) === '–' ? 'empty' : ''}>
                    <label>
                      <input type="radio" name={`pick-${r.key}`} checked={side(r) === w} onChange={() => setPicks({ ...picks, [r.key]: w })} aria-label={`${r.label}: ${w === 'keep' ? data.keep.name : data.from.name}`} />
                      {label(r, w)}
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small">
        <b>Tags:</b> {data.tags.merged.length ? data.tags.merged.join(', ') : '–'} (always combined)
      </p>
      {data.moves.length > 0 && (
        <p className="small">
          <b>Moved to “{data.keep.name}”:</b> {data.moves.map((m: any) => `${m.from} ${m.label}`).join(', ')}
          {data.other_links ? `, ${data.other_links} more links` : ''}. Conversations will be combined.
        </p>
      )}
      {data.notes.map((n: string) => (
        <div className="note-box warn" key={n}>
          {n}
        </div>
      ))}
      {data.frozen_invoices > 0 && <Check checked={detach} onChange={setDetach} label={`I understand that ${data.frozen_invoices} finalized invoice(s) will be unlinked from the contact. Invoice contents will remain unchanged.`} />}
    </Modal>
  );
}

export function SalesDupes() {
  const [min, setMin] = useState('');
  const list = useLoad(() => api.get<any>(`/api/contact-duplicates${min ? `?min=${min}` : ''}`), [min]);
  const [merge, setMerge] = useState<{ keep: string; from: string } | null>(null);
  const [keeps, setKeeps] = useState<Record<string, string>>({});
  const data = list.data;
  return (
    <div data-tour="dupe-list">
      <div className="sales-bar">
        <span className="muted">{data ? `${data.scanned.toLocaleString('en-US')} contacts checked · ${data.total} possible ${data.total === 1 ? 'duplicate' : 'duplicates'}` : ''}</span>
        <span className="grow" />
        <Check checked={min === 'high'} onChange={(v) => setMin(v ? 'high' : '')} label="High confidence only (email, phone, name + company)" />
      </div>
      {!data ? (
        <Spinner />
      ) : data.groups.length === 0 ? (
        <Empty>No duplicates found. The assistant checks email addresses, phone numbers in any format, and names at the same company.</Empty>
      ) : (
        data.groups.map((g: any) => {
          const keepId = keeps[g.key] ?? g.keep;
          return (
            <div className="dupe" key={g.key}>
              <div className="dupe-head">
                <Badge tone={CONF[g.confidence][1]}>{CONF[g.confidence][0]}</Badge>
                <span className="muted small">{g.reasons.map((r: string) => data.reasons[r]).join(' · ')}</span>
                <span style={{ flex: 1 }} />
                <button className="btn small secondary" onClick={async () => (await act(() => api.post('/api/contact-duplicates/ignore', { contact_ids: g.contacts.map((c: any) => c.id) }), 'No longer suggested')) && list.reload()}>
                  Not the same person
                </button>
              </div>
              <div className="dupe-people">
                {g.contacts.map((c: any) => (
                  <Person
                    key={c.id}
                    c={c}
                    keep={c.id === keepId}
                    onKeep={() => setKeeps({ ...keeps, [g.key]: c.id })}
                    others={
                      c.id !== keepId && (
                        <button className="btn small" style={{ marginTop: 8, marginLeft: 6 }} onClick={() => setMerge({ keep: keepId, from: c.id })}>
                          Merge into contact…
                        </button>
                      )
                    }
                  />
                ))}
              </div>
            </div>
          );
        })
      )}
      {merge && <MergeDialog keepId={merge.keep} fromId={merge.from} onClose={() => setMerge(null)} onDone={() => (setMerge(null), list.reload())} />}
    </div>
  );
}

/** The banner on a contact's page: "This looks like a duplicate of …". */
export function ContactDupes({ contactId }: { contactId: string }) {
  const near = useLoad(() => api.get<any[]>(`/api/contact-duplicates/for?contact_id=${contactId}`).catch(() => []), [contactId]);
  const [merge, setMerge] = useState<string | null>(null);
  const list = near.data ?? [];
  if (!list.length) return null;
  const first = list[0];
  return (
    <>
      <div className="dupe-banner" role="status" data-tour="contact-dupes">
        <span className="grow">
          <b>Possible duplicate:</b> <a href={`/app/contacts/${first.id}`}>{first.name}</a> ({first.reason_labels.join(', ')}){list.length > 1 ? ` and ${list.length - 1} more` : ''}
        </span>
        <button className="btn small" onClick={() => setMerge(first.id)}>
          Merge…
        </button>
        <button className="btn small secondary" onClick={async () => (await act(() => api.post('/api/contact-duplicates/ignore', { contact_ids: [contactId, ...list.map((x) => x.id)] }), 'No longer suggested')) && near.reload()}>
          Not the same person
        </button>
      </div>
      {merge && <MergeDialog keepId={contactId} fromId={merge} onClose={() => setMerge(null)} onDone={(kept) => (setMerge(null), kept === contactId ? near.reload() : navigate(`contacts/${kept}`))} />}
    </>
  );
}
