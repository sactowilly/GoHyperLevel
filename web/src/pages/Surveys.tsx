import { useState } from 'react';
import { api, d, dt, name } from '../api';
import { act, Badge, confirmAsk, Empty, Field, Input, Link, Modal, navigate, PageHead, pressable, Select, Spinner, Stat, Tabs, TagInput, Textarea, useLoad } from '../ui';
import { useTags } from '../tags';
import { MoreFields } from '../areas/fields';
import { SortableGrid } from '../sortable/Sortable';

/** Surveys: CSAT responses after resolved tickets and NPS campaigns. */

const FACES = ['😞', '🙁', '😐', '🙂', '😄'];

function Csat() {
  const [days, setDays] = useState('90');
  const [score, setScore] = useState('');
  const { data } = useLoad(() => api.get(`/api/surveys/csat?days=${days}&score=${score}`), [days, score]);
  if (!data) return <Spinner />;
  const s = data.summary;
  const max = Math.max(1, ...s.distribution);
  return (
    <>
      <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 10 }}>
        <div style={{ width: 170 }}>
          <Select value={score} onChange={setScore} placeholder="All ratings" options={[5, 4, 3, 2, 1].map((n) => [String(n), `${FACES[n - 1]} ${n} of 5`])} />
        </div>
        <div style={{ width: 170 }}>
          <Select value={days} onChange={setDays} aria="Date range" options={[['30', "Last 30 days"], ['90', "Last 90 days"], ['365', "Last year"]]} />
        </div>
      </div>
      <div className="grid2" style={{ gap: 14, alignItems: 'start' }}>
        <SortableGrid id="csat-stats" className="stats" style={{ marginBottom: 0 }} data-tour="csat-stats">
          <Stat label="Average satisfaction" value={s.avg !== null ? `${String(s.avg)} / 5` : '–'} sub={`${s.count} ratings`} />
          <Stat label="Satisfied (4–5)" value={s.satisfied_pct !== null ? `${s.satisfied_pct} %` : '–'} />
          <Stat label="Response rate" value={s.response_rate !== null ? `${s.response_rate}%` : '–'} sub={`${s.sent} surveys sent`} />
        </SortableGrid>
        <div className="card" data-tour="csat-dist">
          <h2>Rating distribution</h2>
          {[5, 4, 3, 2, 1].map((n) => (
            <div key={n} className="row" style={{ alignItems: 'center', flexWrap: 'nowrap', marginBottom: 6 }} title={`${n} of 5: ${s.distribution[n - 1]}`}>
              <span style={{ width: 54 }}>
                {FACES[n - 1]} {n}
              </span>
              <div className="bar grow">
                <div style={{ width: `${(s.distribution[n - 1] / max) * 100}%` }} />
              </div>
              <span className="muted" style={{ width: 30, textAlign: 'right' }}>
                {s.distribution[n - 1]}
              </span>
            </div>
          ))}
        </div>
      </div>
      {data.responses.length ? (
        <div className="table-wrap" style={{ marginTop: 14 }} data-tour="csat-list">
          <table className="t">
            <thead>
              <tr>
                <th>Rating</th>
                <th>Ticket</th>
                <th>Contact</th>
                <th>Zuständig</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {data.responses.map((r: any) => (
                <tr key={r.id} className="click" {...pressable(() => navigate(`tickets/${r.id}`))}>
                  <td>
                    <span style={{ fontSize: 20 }}>{FACES[r.csat_score - 1]}</span> {r.csat_score}/5
                    {r.csat_comment && <div className="small">„{r.csat_comment}“</div>}
                  </td>
                  <td>
                    #{r.number} {r.subject}
                  </td>
                  <td>{r.contact_id ? name(r) : '–'}</td>
                  <td className="muted">{r.owner_name || '–'}</td>
                  <td className="muted small">{dt(r.csat_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No ratings yet. After a ticket is resolved, the contact automatically receives a link (Settings → Service → Satisfaction).</Empty>
      )}
    </>
  );
}

const NPS_QUESTION = 'How likely are you to recommend us to friends or colleagues?';

function CampaignModal({ c, onClose, onSaved }: { c?: any; onClose: () => void; onSaved: () => void }) {
  const tags = useTags();
  const lists = useLoad(() => api.get<any[]>('/api/smart-lists'), []);
  const [f, setF] = useState<any>(
    c ?? {
      name: '',
      channel: 'email',
      tags: [],
      question: NPS_QUESTION,
      subject: 'Quick question: Would you recommend us?',
      body: 'Hi {{contact.first_name|}},\n\nHow likely are you to recommend us? It takes 10 seconds to respond:\n\n{{nps_link}}\n\nThank you!\n{{location.name}}',
    },
  );
  const save = async () => {
    const body = { name: f.name, question: f.question, channel: f.channel, subject: f.subject, body: f.body, tags: f.tags, smart_list_id: f.smart_list_id || '' };
    if (await act(() => (c ? api.patch(`/api/surveys/nps/${c.id}`, body) : api.post('/api/surveys/nps', body)), "Saved")) onSaved();
  };
  return (
    <Modal title={c ? 'Edit NPS survey' : 'New NPS survey'} onClose={onClose} wide footer={<button className="btn" onClick={save}>Save</button>}>
      <div className="grid2">
        <Field label="Name (internal)">
          <Input value={f.name} onChange={(v) => setF({ ...f, name: v })} placeholder="NPS Herbst" autoFocus />
        </Field>
        <Field label="Channel">
          <Select value={f.channel} onChange={(v) => setF({ ...f, channel: v })} options={[['email', 'Email'], ['sms', 'SMS']]} />
        </Field>
      </div>
      <Field label="Send to contacts with any of these tags">
        <TagInput value={f.tags ?? []} onChange={(v) => setF({ ...f, tags: v })} suggestions={tags} />
      </Field>
      {f.channel === 'email' && (
        <Field label="Subject">
          <Input value={f.subject} onChange={(v) => setF({ ...f, subject: v })} />
        </Field>
      )}
      <Field label="Message" hint="{{nps_link}} becomes the recipient's personal survey link. You can also use {{contact.first_name}} and {{location.name}}. Contacts with Do Not Disturb enabled will not receive a message.">
        <Textarea value={f.body} onChange={(v) => setF({ ...f, body: v })} rows={7} />
      </Field>
      <MoreFields id="nps-campaign" values={[f.question !== NPS_QUESTION && f.question, f.smart_list_id]}>
        <Field label="Question (shown on the survey page)">
          <Input value={f.question} onChange={(v) => setF({ ...f, question: v })} />
        </Field>
        <Field label="…or choose a smart list">
          <Select value={f.smart_list_id} onChange={(v) => setF({ ...f, smart_list_id: v })} placeholder="– none –" options={(lists.data ?? []).map((l) => [l.id, l.name])} />
        </Field>
      </MoreFields>
    </Modal>
  );
}

function Responses({ c, onClose }: { c: any; onClose: () => void }) {
  const { data } = useLoad(() => api.get<any[]>(`/api/surveys/nps/${c.id}/responses`), [c.id]);
  return (
    <Modal title={`Antworten: ${c.name}`} onClose={onClose} wide>
      {!data ? (
        <Spinner />
      ) : data.length ? (
        <table className="t">
          <tbody>
            {data.map((r) => (
              <tr key={r.id}>
                <td style={{ width: 70 }}>
                  <Badge tone={r.score >= 9 ? 'green' : r.score >= 7 ? 'gray' : 'red'}>{r.score}/10</Badge>
                </td>
                <td>
                  <Link to={`contacts/${r.contact_id}`}>{name(r)}</Link>
                  {r.comment && <div className="small">„{r.comment}“</div>}
                </td>
                <td className="muted small">{d(r.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">Noch keine Antworten.</p>
      )}
    </Modal>
  );
}

function Nps() {
  const list = useLoad(() => api.get<any[]>('/api/surveys/nps'), []);
  const [modal, setModal] = useState<{ kind: 'edit'; c?: any } | { kind: 'resp'; c: any } | null>(null);
  const send = async (c: any) => {
    if (!confirmAsk(`Send “${c.name}” to all matching contacts now? Anyone who has already received it will not receive it again.`)) return;
    const r = await act(() => api.post(`/api/surveys/nps/${c.id}/send`));
    if (r) {
      alert(`Messages queued for ${r.queued} contacts (${r.audience} in the audience).`);
      list.reload();
    }
  };
  return (
    <>
      <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 10 }}>
        <button className="btn" onClick={() => setModal({ kind: 'edit' })}>
          + NPS survey
        </button>
      </div>
      {!list.data ? (
        <Spinner />
      ) : list.data.length ? (
        <SortableGrid id="nps-list" className="nps-grid" data-tour="nps-list">
          {list.data.map((c) => (
            <div key={c.id} className="card">
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <h2 style={{ margin: 0 }}>{c.name}</h2>
              <div className="muted small">
                    {c.channel === 'sms' ? 'SMS' : 'Email'} · {c.tags.length ? `Tags: ${c.tags.join(', ')}` : c.smart_list_id ? "Smart list" : 'No audience'}
                  </div>
                </div>
                <Badge tone={c.status === 'sent' ? 'green' : c.status === 'sending' ? 'blue' : 'gray'}>{c.status === 'sent' ? 'Sent' : c.status === 'sending' ? "Sending" : 'Draft'}</Badge>
              </div>
              <div className="nps-score">
                <div className="big">{c.stats.score ?? '–'}</div>
                <div className="muted small">NPS</div>
              </div>
              <div className="nps-split" aria-label={`Promotoren ${c.stats.promoters}, Passive ${c.stats.passives}, Kritiker ${c.stats.detractors}`}>
                {c.stats.count > 0 && (
                  <>
                    <i className="pro" style={{ flex: c.stats.promoters }} />
                    <i className="pas" style={{ flex: c.stats.passives }} />
                    <i className="det" style={{ flex: c.stats.detractors }} />
                  </>
                )}
              </div>
              <div className="muted small">
                {c.stats.promoters} promoters (9–10) · {c.stats.passives} passives · {c.stats.detractors} detractors (0–6) · {c.stats.count} of {c.sends?.total ?? 0} responded
              </div>
              <div className="actions" style={{ marginTop: 10 }}>
                <button className="btn small" onClick={() => send(c)}>
                  {c.status === 'draft' ? "Send" : 'Send to new contacts'}
                </button>
                <button className="btn small secondary" onClick={() => setModal({ kind: 'resp', c })}>
                  Responses
                </button>
                <button className="btn small secondary" onClick={() => setModal({ kind: 'edit', c })}>
                  Edit
                </button>
                <button className="btn small ghost" onClick={async () => confirmAsk(`Delete “${c.name}” and all its responses?`) && (await act(() => api.del(`/api/surveys/nps/${c.id}`))) && list.reload()}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </SortableGrid>
      ) : (
        <Empty action={<button className="btn" onClick={() => setModal({ kind: 'edit' })}>Create your first NPS survey</button>}>Net Promoter Score: ask customers by email or SMS how likely they are to recommend you.</Empty>
      )}
      {modal?.kind === 'edit' && <CampaignModal c={modal.c} onClose={() => setModal(null)} onSaved={() => (setModal(null), list.reload())} />}
      {modal?.kind === 'resp' && <Responses c={modal.c} onClose={() => setModal(null)} />}
    </>
  );
}

export function Surveys({ tab }: { tab?: string }) {
  const cur = tab === 'nps' ? 'nps' : 'csat';
  return (
    <>
      <PageHead title="Surveys" sub="Measure satisfaction after resolved tickets (CSAT) and recommendations (NPS)" />
      <Tabs tabs={[['csat', "Satisfaction (CSAT)"], ['nps', "Recommendation (NPS)"]]} value={cur} onChange={(v) => navigate(`surveys/${v}`)} />
      <div style={{ marginTop: 14 }}>{cur === 'csat' ? <Csat /> : <Nps />}</div>
    </>
  );
}
