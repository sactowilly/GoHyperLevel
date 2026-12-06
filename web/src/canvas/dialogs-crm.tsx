import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { Check, Field, Input, Modal, Select, act, navigate, toast, useLoad } from '../ui';
import { Icon, type IconName } from '../icons';
import { type CardKind, CARD_KINDS, CARD_LABELS, CARD_SIZE, createElement } from '../../../server/services/canvas-model';
import { newId } from './store';
import type { DialogProps } from './dialogs';

/** CRM on the board: live cards, notes → tasks/deals, workflows as diagrams, flowcharts as workflows, frames as funnel pages. */

const KIND_ICON: Record<CardKind, IconName> = {
  contact: 'contact',
  company: 'company',
  deal: 'deal',
  task: 'tasks',
  ticket: 'ticket',
  appointment: 'calendars',
  project: 'project',
  report: 'reports',
  pipeline: 'opportunities',
};

interface Row {
  id: string;
  title: string;
  sub?: string;
}

const fullName = (c: any) => [c?.first_name, c?.last_name].filter(Boolean).join(' ') || c?.email || c?.phone || "Unknown";
const list = (r: any, ...keys: string[]): any[] => (Array.isArray(r) ? r : (keys.map((k) => r?.[k]).find(Array.isArray) ?? []));

/** Records of one kind for the picker (the caller's own rights apply: the API answers 403 for areas they lack). */
async function load(kind: CardKind, q: string): Promise<Row[]> {
  const needle = q.trim().toLowerCase();
  const match = (...vals: unknown[]) => !needle || vals.some((v) => String(v ?? '').toLowerCase().includes(needle));
  const enc = encodeURIComponent(q.trim());
  switch (kind) {
    case 'contact':
      return list(await api.get(`/api/contacts?limit=25&q=${enc}`), 'contacts').map((c) => ({ id: c.id, title: fullName(c), sub: [c.company, c.email].filter(Boolean).join(' · ') }));
    case 'company':
      return list(await api.get(`/api/companies?limit=25&q=${enc}`), 'companies').map((c) => ({ id: c.id, title: c.name, sub: [c.industry, c.city].filter(Boolean).join(' · ') }));
    case 'deal':
      return list(await api.get(`/api/opportunities?status=open&q=${enc}`))
        .filter((o) => match(o.name))
        .slice(0, 40)
        .map((o) => ({ id: o.id, title: o.name, sub: fullName(o) }));
    case 'task':
      return list(await api.get('/api/tasks?status=all'))
        .filter((t) => match(t.title))
        .slice(0, 40)
        .map((t) => ({ id: t.id, title: t.title, sub: t.done ? 'Completed' : t.due_at ? `Due ${new Date(t.due_at).toLocaleDateString('en-GB')}` : '' }));
    case 'ticket':
      return list(await api.get(`/api/tickets?limit=25&q=${enc}`), 'tickets', 'items', 'rows').map((t) => ({ id: t.id, title: `#${t.number} ${t.subject}`, sub: t.status_kind }));
    case 'appointment':
      return list(await api.get('/api/appointments'))
        .filter((a) => match(a.title, fullName(a)))
        .slice(0, 40)
        .map((a) => ({ id: a.id, title: a.title, sub: `${new Date(a.start_at).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' })} · ${a.calendar_name ?? ''}` }));
    case 'report':
      return list(await api.get('/api/reports/library'))
        .filter((r) => match(r.name))
        .slice(0, 40)
        .map((r) => ({ id: r.id, title: r.name, sub: r.description ?? '' }));
    case 'pipeline':
      return list(await api.get('/api/pipelines')).map((p) => ({ id: p.id, title: p.name, sub: `${p.open_count ?? 0} open deals` }));
    case 'project':
      return [{ id: 'current', title: "This project", sub: 'Sub-account metrics' }];
  }
}

export function CrmDialog({ api: ed, onClose }: DialogProps) {
  const [kind, setKind] = useState<CardKind>('contact');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<Row[]>([]);
  useEffect(() => {
    setRows(null);
    setError('');
    let live = true;
    const t = setTimeout(() => {
      load(kind, q)
        .then((r) => live && setRows(r))
        .catch((e) => live && (setError((e as Error).message), setRows([])));
    }, q ? 250 : 0);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [kind, q]);
  const toggle = (r: Row) => setPicked((p) => (p.some((x) => x.id === r.id) ? p.filter((x) => x.id !== r.id) : [...p, r].slice(0, 30)));
  const insert = (rs: Row[]) => {
    const [w, h] = CARD_SIZE[kind];
    const cols = Math.min(rs.length, kind === 'pipeline' || kind === 'report' ? 1 : 3);
    const rowsN = Math.ceil(rs.length / cols);
    const [cx, cy] = ed.center();
    const x0 = cx - (cols * (w + 24) - 24) / 2;
    const y0 = cy - (rowsN * (h + 24) - 24) / 2;
    const els = rs.map((r, i) => createElement({ type: 'card', card: { kind, id: r.id }, x: Math.round(x0 + (i % cols) * (w + 24)), y: Math.round(y0 + Math.floor(i / cols) * (h + 24)), name: r.title.slice(0, 200) }, newId));
    ed.insert(els);
    toast(els.length === 1 ? 'Live card inserted' : `${els.length} live cards inserted`);
    onClose();
  };
  return (
    <Modal
      title="Insert live CRM card"
      onClose={onClose}
      wide
      footer={
        <>
          <span className="muted small" style={{ marginRight: 'auto' }}>
            {picked.length ? `${picked.length} selected` : 'Cards always show the latest record data.'}
          </span>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={!picked.length} onClick={() => insert(picked)}>
            {picked.length > 1 ? `Insert ${picked.length} cards` : "Insert"}
          </button>
        </>
      }
    >
      <div className="cv-kinds" data-tour="canvas-crm-kinds">
        {CARD_KINDS.map((k) => (
          <button
            key={k}
            className={`cv-kind${kind === k ? ' on' : ''}`}
            onClick={() => {
              setKind(k);
              setPicked([]);
              setQ('');
            }}
          >
            <Icon name={KIND_ICON[k]} size={16} /> {CARD_LABELS[k]}
          </button>
        ))}
      </div>
      {kind !== 'project' && ['contact', 'company', 'deal', 'task', 'ticket', 'appointment', 'report'].includes(kind) && <Input value={q} onChange={setQ} placeholder={`Search ${CARD_LABELS[kind]} …`} autoFocus aria-label="Search" />}
      <div className="cv-pick-list">
        {rows === null && <p className="muted">Loading …</p>}
        {error && <p className="cv-error">{error}</p>}
        {rows?.length === 0 && !error && <p className="muted">Nothing found.</p>}
        {rows?.map((r) => (
          <label key={r.id} className={`cv-pick${picked.some((x) => x.id === r.id) ? ' on' : ''}`}>
            <input type="checkbox" checked={picked.some((x) => x.id === r.id)} onChange={() => toggle(r)} />
            <span>
              <b>{r.title}</b>
              {r.sub && <small className="muted"> {r.sub}</small>}
            </span>
            <button
              className="btn small secondary"
              onClick={(e) => {
                e.preventDefault();
                insert([r]);
              }}
            >
              Insert
            </button>
          </label>
        ))}
      </div>
    </Modal>
  );
}

// --- notes → task / deal -------------------------------------------------------------------------------------

function ContactPick({ value, onChange }: { value: { id: string; title: string } | null; onChange: (c: { id: string; title: string } | null) => void }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) return setRows([]);
    const t = setTimeout(() => void load('contact', q).then(setRows).catch(() => setRows([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  if (value)
    return (
      <div className="cv-picked">
        <Icon name="contact" /> {value.title}{' '}
        <button className="icon-btn" onClick={() => onChange(null)} aria-label="Kontakt entfernen">
          ✕
        </button>
      </div>
    );
  return (
    <div>
      <Input value={q} onChange={setQ} placeholder="Search contact (optional)" />
      {rows.length > 0 && (
        <div className="cv-pick-list short">
          {rows.slice(0, 6).map((r) => (
            <button key={r.id} className="cv-pick" onClick={() => onChange({ id: r.id, title: r.title })}>
              <span>
                <b>{r.title}</b> <small className="muted">{r.sub}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ConvertTaskDialog({ api: ed, data, onClose }: DialogProps) {
  const ids: string[] = data?.ids ?? ed.selection;
  const n = ids.filter((id) => (ed.store.els.get(id)?.text ?? '').trim()).length;
  const [due, setDue] = useState('');
  const [contact, setContact] = useState<{ id: string; title: string } | null>(null);
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    await ed.store.flush();
    const r = await act(() => api.post(`/api/canvas/${ed.board.id}/convert`, { element_ids: ids, to: 'task', due_at: due ? new Date(`${due}T00:00:00.000Z`).toISOString() : null, contact_id: contact?.id ?? null, keep, clientId: ed.store.clientId }), n === 1 ? "Task created" : `${n} tasks created`);
    setBusy(false);
    if (r) {
      if (!keep) await ed.catchUpCreated();
      onClose();
    }
  };
  return (
    <Modal
      title="Create task"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" onClick={go} disabled={busy || !n}>
            {n > 1 ? `Create ${n} tasks` : 'Create task'}
          </button>
        </>
      }
    >
      <p className="muted">The first line of each note becomes the title; the rest becomes the description. The note is replaced by a live task card.</p>
      <Field label="Due date (optional)">
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </Field>
      <Field label="Contact">
        <ContactPick value={contact} onChange={setContact} />
      </Field>
      <Check checked={keep} onChange={setKeep} label="Keep the note as well as the card" />
    </Modal>
  );
}

export function DealDialog({ api: ed, data, onClose }: DialogProps) {
  const ids: string[] = data?.ids ?? ed.selection;
  const n = ids.filter((id) => (ed.store.els.get(id)?.text ?? '').trim()).length;
  const pipes = useLoad(() => api.get<any[]>('/api/pipelines'), []);
  const [pipeline, setPipeline] = useState('');
  const [stage, setStage] = useState('');
  const [contact, setContact] = useState<{ id: string; title: string } | null>(null);
  const [create, setCreate] = useState(false);
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const pl = pipes.data?.find((p) => p.id === (pipeline || pipes.data?.[0]?.id));
  const go = async () => {
    if (!pl) return;
    setBusy(true);
    await ed.store.flush();
    const r = await act(
      () => api.post(`/api/canvas/${ed.board.id}/convert`, { element_ids: ids, to: 'deal', pipeline_id: pl.id, stage_id: stage || pl.stages?.[0]?.id, contact_id: contact?.id, create_contact: !contact && create, keep, clientId: ed.store.clientId }),
      n === 1 ? 'Deal created' : `${n} deals created`,
    );
    setBusy(false);
    if (r) {
      if (!keep) await ed.catchUpCreated();
      onClose();
    }
  };
  return (
    <Modal
      title="Create deal"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" onClick={go} disabled={busy || !n || !pl || (!contact && !create)}>
            {n > 1 ? `Create ${n} deals` : "Add deal"}
          </button>
        </>
      }
    >
      <p className="muted">The first line of the note becomes the title. An amount such as “5,000” becomes the deal value. The note is replaced by a live deal card.</p>
      <div className="grid2">
        <Field label="Pipeline">
          <Select
            value={pl?.id ?? ''}
            onChange={(v) => {
              setPipeline(v);
              setStage('');
            }}
            options={(pipes.data ?? []).map((p) => [p.id, p.name] as [string, string])}
          />
        </Field>
        <Field label="Stage">
          <Select value={stage || pl?.stages?.[0]?.id || ''} onChange={setStage} options={(pl?.stages ?? []).map((s: any) => [s.id, s.name] as [string, string])} />
        </Field>
      </div>
      <Field label="Contact" hint="Every deal must belong to a contact.">
        <ContactPick value={contact} onChange={setContact} />
      </Field>
      {!contact && <Check checked={create} onChange={setCreate} label="Create a new contact from the note title" />}
      <Check checked={keep} onChange={setKeep} label="Keep the note as well as the card" />
    </Modal>
  );
}

// --- workflows ---------------------------------------------------------------------------------------------------

export function WorkflowDialog({ api: ed, onClose }: DialogProps) {
  const wfs = useLoad(() => api.get<any[]>('/api/workflows'), []);
  const [id, setId] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    await ed.store.flush();
    const r = await act(() => api.post(`/api/canvas/${ed.board.id}/workflow-diagram`, { workflow_id: id || wfs.data?.[0]?.id, clientId: ed.store.clientId }));
    setBusy(false);
    if (!r) return;
    await ed.catchUpCreated();
    onClose();
    setTimeout(() => ed.zoomTo(r.frame_id ? [r.frame_id] : undefined), 60);
  };
  return (
    <Modal
      title="Workflow diagram"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" onClick={go} disabled={busy || !wfs.data?.length}>
            Zeichnen
          </button>
        </>
      }
    >
      <p className="muted">Draws automation triggers, steps, and branches as a flowchart. The frame links to the workflow.</p>
      {wfs.loading ? <p className="muted">Loading …</p> : wfs.data?.length ? <Select value={id || wfs.data[0].id} onChange={setId} options={wfs.data.map((w) => [w.id, `${w.name}${w.status === 'active' ? '' : ' (Draft)'}`] as [string, string])} /> : <p className="muted">No automations yet.</p>}
    </Modal>
  );
}

export function WorkflowDraftDialog({ api: ed, onClose }: DialogProps) {
  const frames = ed.store.ordered.filter((e) => e.type === 'frame');
  const hasSel = ed.selection.length > 1;
  const [scope, setScope] = useState<'selection' | 'frame' | 'board'>(hasSel ? 'selection' : frames.length ? 'frame' : 'board');
  const [frame, setFrame] = useState(frames[0]?.id ?? '');
  const [name, setName] = useState(`${ed.board.name} (from Canvas)`);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<any>(null);
  const go = async () => {
    setBusy(true);
    await ed.store.flush();
    const body: Record<string, unknown> = { name };
    if (scope === 'selection') body.element_ids = ed.selection;
    if (scope === 'frame') body.frame_id = frame;
    const r = await act(() => api.post(`/api/canvas/${ed.board.id}/workflow-draft`, body));
    setBusy(false);
    if (r) setRes(r);
  };
  if (res)
    return (
      <Modal title="Workflow draft created" onClose={onClose} footer={<button className="btn" onClick={() => (onClose(), navigate(res.url))}>Open workflow</button>}>
        <p>
          <b>{res.workflow_name}</b> with {res.steps} step{res.steps === 1 ? '' : 's'} has been saved as a <b>draft</b>. It will start only after you review and enable it in the editor.
        </p>
        {res.notes?.length > 0 && (
          <ul className="cv-notes">
            {res.notes.map((n: string, i: number) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        )}
      </Modal>
    );
  return (
    <Modal
      title="Flowchart → workflow draft"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" onClick={go} disabled={busy || !name.trim() || (scope === 'frame' && !frame)}>
            Create draft
          </button>
        </>
      }
    >
      <p className="muted">The start node (with no incoming arrow) becomes the trigger. Each shape becomes a step: “Email …”, “SMS …”, “Wait 2 days”, “Tag: …”, or a task. Diamonds become If/Else branches. Review everything in the workflow editor.</p>
      <Field label="Workflow name">
        <Input value={name} onChange={setName} />
      </Field>
      <Field label="Which part of the board?">
        <Select
          value={scope}
          onChange={(v) => setScope(v as typeof scope)}
          options={[...(hasSel ? ([['selection', `Selection (${ed.selection.length})`]] as [string, string][]) : []), ...(frames.length ? ([['frame', 'One frame']] as [string, string][]) : []), ['board', 'Entire board']]}
        />
      </Field>
      {scope === 'frame' && <Select value={frame} onChange={setFrame} options={frames.map((f) => [f.id, f.name ?? "Border"] as [string, string])} />}
    </Modal>
  );
}

// --- frames → funnel pages ----------------------------------------------------------------------------------------

export function FunnelDialog({ api: ed, data, onClose }: DialogProps) {
  const frames = useMemo(() => ed.store.ordered.filter((e) => e.type === 'frame' && !e.hidden).sort((a, b) => a.x - b.x || a.y - b.y), [ed.store.rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const funnels = useLoad(() => api.get<any[]>('/api/funnels'), []);
  const [picked, setPicked] = useState<string[]>(() => (data?.frameIds?.length ? data.frameIds : frames.map((f) => f.id)));
  const [target, setTarget] = useState('new');
  const [name, setName] = useState(ed.board.name);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<any>(null);
  const go = async () => {
    setBusy(true);
    await ed.store.flush();
    const r = await act(() => api.post(`/api/canvas/${ed.board.id}/funnel-pages`, { frame_ids: picked, ...(target === 'new' ? { funnel_name: name } : { funnel_id: target }) }));
    setBusy(false);
    if (!r) return;
    setRes(r);
    void ed.store.catchUp().catch(() => {});
  };
  if (res)
    return (
      <Modal title="Funnel pages created" onClose={onClose} footer={<button className="btn" onClick={() => (onClose(), navigate(res.url))}>Open funnel</button>}>
        <p>{res.pages.length} page{res.pages.length === 1 ? '' : 's'} created from frames. Headings, text, images, and buttons were carried over. Fine-tune them in the funnel editor.</p>
        <ul className="cv-notes">
          {res.pages.map((p: any) => (
            <li key={p.page_id}>{p.name}</li>
          ))}
        </ul>
      </Modal>
    );
  return (
    <Modal
      title="Frames → funnel pages"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" onClick={go} disabled={busy || !picked.length || (target === 'new' && !name.trim())}>
            Create funnel pages
          </button>
        </>
      }
      wide
    >
      {!frames.length ? (
        <p className="muted">This board has no frames yet. Create one frame for each page (for example, “Mobile 390” or “Desktop 1440”) and design it.</p>
      ) : (
        <>
          <p className="muted">Each selected frame becomes a page, from left to right. Text becomes headings and paragraphs, colored shapes with text become buttons, and images stay as images.</p>
          <div className="cv-pick-list short">
            {frames.map((f) => (
              <label key={f.id} className={`cv-pick${picked.includes(f.id) ? ' on' : ''}`}>
                <input type="checkbox" checked={picked.includes(f.id)} onChange={() => setPicked((p) => (p.includes(f.id) ? p.filter((x) => x !== f.id) : [...p, f.id]))} />
                <span>
                  <b>{f.name ?? "Border"}</b> <small className="muted">{Math.round(f.w)}×{Math.round(f.h)}</small>
                </span>
              </label>
            ))}
          </div>
          <div className="grid2">
            <Field label="Ziel">
              <Select value={target} onChange={setTarget} options={[['new', "New funnel"], ...(funnels.data ?? []).map((f) => [f.id, `Add to “${f.name}”`] as [string, string])]} />
            </Field>
            {target === 'new' && (
              <Field label="Funnel name">
                <Input value={name} onChange={setName} />
              </Field>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}
