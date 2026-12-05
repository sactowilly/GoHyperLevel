import { useEffect, useMemo, useState } from 'react';
import { api, ago, dt } from '../api';
import { Badge, Check, Copy, Field, Input, Modal, Select, Tabs, act, confirmAsk, navigate, useLoad } from '../ui';
import { Icon } from '../icons';
import { renderSvg, sceneDisplayList } from '../../../server/services/canvas-render';
import { withLocation } from './media';
import type { EditorApi } from './Editor';
import type { DialogProps } from './dialogs';

/** Output and sharing: export (PNG/SVG/PDF) and "use in …", team and public links, versions, board settings. */

// --- export -----------------------------------------------------------------------------------------------

type Format = 'png' | 'svg' | 'pdf';
type Scope = 'board' | 'selection' | 'frame';

function exportQuery(o: { format: Format; scope: Scope; ids: string[]; frameId: string; scale: number; dark: boolean; transparent: boolean; pages: boolean }) {
  const q = new URLSearchParams({ format: o.format });
  if (o.scope === 'selection' && o.ids.length) q.set('ids', o.ids.join(','));
  if (o.scope === 'frame' && o.frameId) q.set('frame_id', o.frameId);
  if (o.format === 'png') q.set('scale', String(o.scale));
  if (o.dark) q.set('theme', 'dark');
  if (o.transparent && o.format !== 'pdf') q.set('transparent', '1');
  if (o.format === 'pdf' && o.pages && o.scope === 'board') q.set('pages', 'frames');
  return q;
}

export function ExportDialog({ api: ed, data, onClose }: DialogProps) {
  const frames = ed.store.ordered.filter((e) => e.type === 'frame' && !e.hidden);
  const hasSel = ed.selection.length > 0;
  const [format, setFormat] = useState<Format>('png');
  const [scope, setScope] = useState<Scope>(data?.scope === 'frame' ? 'frame' : data?.scope === 'selection' || (hasSel && !data?.scope) ? 'selection' : 'board');
  const [frameId, setFrameId] = useState<string>(data?.frameId ?? frames[0]?.id ?? '');
  const [scale, setScale] = useState(2);
  const [dark, setDark] = useState(false);
  const [transparent, setTransparent] = useState(false);
  const [pages, setPages] = useState(true);
  const [use, setUse] = useState<null | { id: string; src: string; url: string; name: string }>(null);
  const [busy, setBusy] = useState(false);
  const opts = { format, scope, ids: ed.selection, frameId, scale, dark, transparent, pages };
  const preview = useMemo(() => {
    try {
      const o = { cards: ed.store.cards, imageHref: (s: string) => s, background: transparent ? undefined : dark ? '#121212' : '#ffffff', theme: dark ? ('dark' as const) : ('light' as const), maxSize: 420, idPrefix: 'ex' };
      const sel = scope === 'selection' && ed.selection.length ? { ids: ed.selection } : scope === 'frame' && frameId ? { frameId } : {};
      return renderSvg([...ed.store.els.values()], { ...o, ...sel }).svg;
    } catch {
      return '';
    }
  }, [scope, frameId, dark, transparent, ed.selection, ed.store.rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const dims = useMemo(() => {
    try {
      const sel = scope === 'selection' && ed.selection.length ? { ids: ed.selection } : scope === 'frame' && frameId ? { frameId } : {};
      const d = sceneDisplayList([...ed.store.els.values()], sel);
      return { w: Math.round(d.width * (format === 'png' ? scale : 1)), h: Math.round(d.height * (format === 'png' ? scale : 1)) };
    } catch {
      return null;
    }
  }, [scope, frameId, scale, format, ed.selection, ed.store.rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const href = withLocation(`/api/canvas/${ed.board.id}/export?${exportQuery(opts)}`);
  const toLibrary = async () => {
    setBusy(true);
    await ed.store.flush();
    const body: Record<string, unknown> = { format: format === 'pdf' ? 'png' : format, name: ed.board.name, scale, ...(dark ? { theme: 'dark' } : {}), ...(transparent ? { transparent: true } : {}) };
    if (scope === 'selection' && ed.selection.length) body.ids = ed.selection;
    if (scope === 'frame' && frameId) body.frame_id = frameId;
    const r = await act(() => api.post(`/api/canvas/${ed.board.id}/export`, body), 'Saved to media library');
    setBusy(false);
    if (r) setUse({ id: r.id, src: r.src, url: r.url, name: r.name });
  };
  if (use) return <UseDialog ed={ed} media={use} onClose={onClose} onBack={() => setUse(null)} />;
  return (
    <Modal
      title="Exportieren"
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn secondary" onClick={toLibrary} disabled={busy || format === 'pdf'} title={format === 'pdf' ? 'Download first to export as PDF' : 'Saves the image and offers ways to use it in social posts, email, and funnels'} data-tour="canvas-export-use">
            Save to media library / use …
          </button>
          <a className="btn" href={href} download data-tour="canvas-export-download">
            <Icon name="download" /> Download
          </a>
        </>
      }
    >
      <div className="cv-two">
        <div>
          <Field label="Format">
            <div className="cv-seg">
              {(['png', 'svg', 'pdf'] as const).map((f) => (
                <button key={f} className={format === f ? 'on' : ''} onClick={() => setFormat(f)}>
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
          </Field>
          <Field label="What?">
            <Select
              value={scope}
              onChange={(v) => setScope(v as Scope)}
              options={[['board', 'Entire board'], ...(hasSel ? ([['selection', `Selection (${ed.selection.length})`]] as [string, string][]) : []), ...(frames.length ? ([['frame', 'A frame / artboard']] as [string, string][]) : [])]}
            />
          </Field>
          {scope === 'frame' && <Select value={frameId} onChange={setFrameId} options={frames.map((f) => [f.id, `${f.name ?? "Border"} (${Math.round(f.w)}×${Math.round(f.h)})`] as [string, string])} />}
          {format === 'png' && (
            <Field label="Size">
              <div className="cv-seg">
                {[1, 2, 3, 4].map((s) => (
                  <button key={s} className={scale === s ? 'on' : ''} onClick={() => setScale(s)}>
                    {s}×
                  </button>
                ))}
              </div>
            </Field>
          )}
          {format === 'pdf' && scope === 'board' && frames.length > 1 && <Check checked={pages} onChange={setPages} label="One page per frame" />}
          <Check checked={dark} onChange={setDark} label="Dunkles Design" />
          {format !== 'pdf' && <Check checked={transparent} onChange={setTransparent} label="Transparenter Hintergrund" />}
          {dims && (
            <p className="muted small">
              {format === 'pdf' && scope === 'board' && pages && frames.length > 1 ? `${frames.length} Seiten` : `${dims.w} × ${dims.h} px`}
              {format === 'svg' ? ' · Vektor, Text bleibt Text' : format === 'pdf' ? ' · Vektor, druckfertig' : ''}
            </p>
          )}
          <p className="muted small">CRM cards show the latest record data.</p>
        </div>
      <div className={`cv-preview wide${transparent ? ' checker' : ''}${dark ? ' dark' : ''}`} dangerouslySetInnerHTML={{ __html: preview || '<p class="muted" style="padding:20px">Nothing to export.</p>' }} />
      </div>
    </Modal>
  );
}

/** What to do with an exported image: social post, e-mail campaign, funnel page, or just the link. */
function UseDialog({ ed, media, onClose, onBack }: { ed: EditorApi; media: { id: string; src: string; url: string; name: string }; onClose: () => void; onBack: () => void }) {
  const [tab, setTab] = useState('link');
  return (
    <Modal title="Use image" onClose={onClose} wide footer={<button className="btn secondary" onClick={onBack}>Back to export</button>}>
      <div className="cv-use-head">
        <img src={media.src} alt="" />
        <div>
          <b>{media.name}</b>
          <p className="muted small">Saved to the media library. You can use it in social posts, emails, and funnels.</p>
        </div>
      </div>
      <Tabs
        tabs={[
          ['link', 'Link'],
          ['social', 'Social post'],
          ['email', 'Email'],
          ['funnel', 'Funnel page'],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'link' && (
        <div className="codebox">
          <code>{media.url}</code>
          <Copy text={media.url} />
        </div>
      )}
      {tab === 'social' && <UseSocial media={media} board={ed.board.name} onDone={onClose} />}
      {tab === 'email' && <UseEmail media={media} board={ed.board.name} onDone={onClose} />}
      {tab === 'funnel' && <UseFunnel media={media} board={ed.board.name} onDone={onClose} />}
    </Modal>
  );
}

function UseSocial({ media, board, onDone }: { media: { id: string }; board: string; onDone: () => void }) {
  const social = useLoad(() => api.get<any>('/api/social'), []);
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  if (social.loading) return <p className="muted">Loading …</p>;
  if (social.error || !social.data?.configured || !social.data.channels?.length)
    return (
      <p className="muted">
        No social channel is connected yet. <a href="/app/social" onClick={(e) => (e.preventDefault(), onDone(), navigate('social'))}>Open Social Planner</a> to schedule images as drafts.
      </p>
    );
  const channels = (social.data.channels as any[]).filter((c) => c.supported !== false && !c.disabled);
  return (
    <div>
      <Field label="Post text">
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={`e.g. New: ${board}`} />
      </Field>
      <div className="cv-pick-list short">
        {channels.map((c) => (
          <label key={c.id} className={`cv-pick${chosen.includes(c.id) ? ' on' : ''}`}>
            <input type="checkbox" checked={chosen.includes(c.id)} onChange={() => setChosen((x) => (x.includes(c.id) ? x.filter((i) => i !== c.id) : [...x, c.id]))} />
            <span>
              <b>{c.name}</b> <small className="muted">{c.label}</small>
            </span>
          </label>
        ))}
      </div>
      <button
        className="btn"
        disabled={busy || !text.trim() || !chosen.length}
        onClick={async () => {
          setBusy(true);
          const r = await act(() => api.post('/api/social/posts', { content: text.trim(), integration_ids: chosen, type: 'draft', upload_ids: [media.id] }), 'Saved as a draft in Social Planner');
          setBusy(false);
          if (r) onDone();
        }}
      >
        Save as draft
      </button>
    </div>
  );
}

function UseEmail({ media, board, onDone }: { media: { url: string; name: string }; board: string; onDone: () => void }) {
  const [subject, setSubject] = useState(board);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <p className="muted">Creates a new email campaign as a draft with the image already in the message. Choose recipients and schedule delivery in the campaign editor.</p>
      <Field label="Subject">
        <Input value={subject} onChange={setSubject} />
      </Field>
      <button
        className="btn"
        disabled={busy || !subject.trim()}
        onClick={async () => {
          setBusy(true);
          const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
          const c = await act(() => api.post('/api/campaigns', { name: subject.trim(), channel: 'email', subject: subject.trim(), is_html: true, body: `<p>Hello {{contact.first_name}},</p><p><img src="${esc(media.url)}" alt="${esc(media.name)}" style="max-width:100%;height:auto"></p>` }));
          setBusy(false);
          if (c) {
            onDone();
            navigate(`campaigns/${c.id}`);
          }
        }}
      >
        Create email draft
      </button>
    </div>
  );
}

function UseFunnel({ media, board, onDone }: { media: { url: string; name: string }; board: string; onDone: () => void }) {
  const funnels = useLoad(() => api.get<any[]>('/api/funnels'), []);
  const [fid, setFid] = useState('');
  const [page, setPage] = useState('new');
  const detail = useLoad(async () => (fid ? api.get<any>(`/api/funnels/${fid}`) : null), [fid]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!fid && funnels.data?.length) setFid(funnels.data[0].id);
  }, [funnels.data, fid]);
  if (funnels.loading) return <p className="muted">Loading …</p>;
  if (!funnels.data?.length) return <p className="muted">No funnel yet. Create one under “Funnels & Websites,” or design pages as frames and use “Frames → Funnel pages.”</p>;
  const pages: any[] = detail.data?.pages ?? [];
  const block = { type: 'image', src: media.url, alt: media.name };
  return (
    <div>
      <div className="grid2">
        <Field label="Funnel">
          <Select
            value={fid}
            onChange={(v) => {
              setFid(v);
              setPage('new');
            }}
            options={funnels.data.map((f) => [f.id, f.name] as [string, string])}
          />
        </Field>
        <Field label="Page">
          <Select value={page} onChange={setPage} options={[['new', "New page"], ...pages.map((p) => [p.id, `Unten an „${p.name}“`] as [string, string])]} />
        </Field>
      </div>
      <button
        className="btn"
        disabled={busy || !fid}
        onClick={async () => {
          setBusy(true);
          const r = await act(async () => {
            if (page === 'new') return api.post(`/api/funnels/${fid}/pages`, { name: board.slice(0, 100), blocks: [block] });
            const p = pages.find((x) => x.id === page);
            return api.patch(`/api/funnel-pages/${page}`, { blocks: [...(p?.blocks ?? []), block] });
          }, 'Image added to funnel');
          setBusy(false);
          if (r) {
            onDone();
            navigate(`funnels/${fid}`);
          }
        }}
      >
        Insert
      </button>
    </div>
  );
}

// --- sharing ----------------------------------------------------------------------------------------------

interface Person {
  id: string;
  name: string;
  email?: string;
  admin: boolean;
  member: 'edit' | 'view' | null;
  owner: boolean;
}

export function ShareDialog({ api: ed, onClose }: DialogProps) {
  const isOwner = ed.board.access === 'owner';
  const [tab, setTab] = useState('team');
  const people = useLoad(() => api.get<Person[]>(`/api/canvas/${ed.board.id}/people`), [ed.board.id]);
  const shares = useLoad(() => api.get<any[]>(`/api/canvas/${ed.board.id}/shares`).catch(() => []), [ed.board.id]);
  const [label, setLabel] = useState('');
  const team = ed.board.team_access;
  return (
    <Modal title="Share" onClose={onClose} wide>
      <Tabs
        tabs={[
          ['team', 'Team'],
          ['link', 'Public link'],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'team' && (
        <div data-tour="canvas-share-team">
          <Field label="Everyone with access to this project" hint={isOwner ? undefined : 'Only the board owner can change this setting.'}>
            <Select
              value={team}
              onChange={(v) => void ed.saveBoard({ team_access: v as 'edit' | 'view' | 'none' })}
              options={[
                ['edit', 'Can edit'],
                ['view', 'Can view and comment'],
                ['none', 'No access (private)'],
              ]}
            />
          </Field>
          {!isOwner && <p className="muted small">Your role: {ed.board.access === 'edit' ? "Edit" : 'View'}.</p>}
          <h3 style={{ margin: '14px 0 6px' }}>People</h3>
          <div className="cv-people-list">
            {(people.data ?? []).map((p) => (
              <div key={p.id} className="cv-person">
                <span className="cv-avatar" style={{ background: '#4c6ef5' }}>
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
                <span>
                  <b>{p.name}</b> {p.owner && <Badge tone="blue">Owner</Badge>} {p.admin && <Badge tone="purple">Agency</Badge>}
                  <br />
                  <small className="muted">{p.email}</small>
                </span>
                {isOwner && !p.owner ? (
                  <select
                    value={p.member ?? 'default'}
                    onChange={async (e) => {
                      const v = e.target.value;
                      const r = await act(() => api.put(`/api/canvas/${ed.board.id}/members`, { user_id: p.id, role: v === 'default' ? 'none' : v }));
                      if (r) await people.reload();
                    }}
                    aria-label={`Role for ${p.name}`}
                  >
                    <option value="default">Same as team ({team === 'edit' ? 'edit' : team === 'view' ? 'view' : 'no access'})</option>
                    <option value="edit">Edit</option>
                    <option value="view">View only</option>
                  </select>
                ) : (
                  <span className="muted small">{p.owner ? 'Owner' : (p.member ?? 'Team')}</span>
                )}
              </div>
            ))}
            {people.loading && <p className="muted">Loading …</p>}
          </div>
        </div>
      )}
      {tab === 'link' && (
        <div data-tour="canvas-share-link">
          <p className="muted">Anyone with the link can view the board without signing in, zoom, and pan. CRM cards show shapes only, not live data. You can revoke the link at any time.</p>
          {isOwner ? (
            <div className="cv-link-new">
              <Input value={label} onChange={setLabel} placeholder="Label, e.g. “Customer Smith”" />
              <button
                className="btn"
                onClick={async () => {
                  const r = await act(() => api.post(`/api/canvas/${ed.board.id}/shares`, { label }), "Link created");
                  if (r) {
                    setLabel('');
                    await shares.reload();
                  }
                }}
              >
                Create link
              </button>
            </div>
          ) : (
            <p className="muted small">Only the board owner can create links.</p>
          )}
          <div className="cv-share-list">
            {(shares.data ?? []).map((s) => (
              <div key={s.id} className={`cv-share${s.revoked_at ? ' revoked' : ''}`}>
                <div>
                  <b>{s.label || 'Link'}</b> <small className="muted">by {s.created_by} · {ago(s.created_at)} · {s.views} views{s.last_used_at ? ` · last used ${ago(s.last_used_at)}` : ''}</small>
                  {s.url ? (
                    <div className="codebox">
                      <code>{s.url}</code>
                      <Copy text={s.url} />
                    </div>
                  ) : (
                    <div className="muted small">revoked {dt(s.revoked_at)}</div>
                  )}
                </div>
                {s.url && isOwner && (
                  <button
                    className="btn small danger"
                    onClick={async () => {
                      if (!confirmAsk('Revoke this link? It will no longer work.')) return;
                      const r = await act(() => api.del(`/api/canvas/${ed.board.id}/shares/${s.id}`), "Link revoked");
                      if (r) await shares.reload();
                    }}
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
            {!shares.loading && !shares.data?.length && <p className="muted small">No link yet.</p>}
          </div>
        </div>
      )}
    </Modal>
  );
}

// --- versions ---------------------------------------------------------------------------------------------

export function HistoryDialog({ api: ed, onClose }: DialogProps) {
  const snaps = useLoad(() => api.get<any[]>(`/api/canvas/${ed.board.id}/snapshots`), [ed.board.id]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const canEdit = ed.board.access !== 'view';
  const save = async () => {
    setBusy(true);
    await ed.store.flush();
    const r = await act(() => api.post(`/api/canvas/${ed.board.id}/snapshots`, { name: name.trim() }), 'Version saved');
    setBusy(false);
    if (r) {
      setName('');
      await snaps.reload();
    }
  };
  return (
    <Modal title="Versions" onClose={onClose} wide>
      <p className="muted">The board saves a version every 30 minutes while it is being edited. You can create a version at any time or restore an older one without losing anything; the current state is saved first.</p>
      {canEdit && (
        <div className="cv-link-new">
          <Input value={name} onChange={setName} placeholder="Version name, e.g. “Before the client meeting”" />
          <button className="btn" onClick={save} disabled={busy}>
            Save version
          </button>
        </div>
      )}
      <div className="cv-snap-grid" data-tour="canvas-history-list">
        {(snaps.data ?? []).map((s) => (
          <div key={s.id} className="cv-snap">
            <img src={withLocation(`/api/canvas/${ed.board.id}/snapshots/${s.id}/svg`)} alt="" loading="lazy" />
            <b>{s.name || 'Version'}</b>
            <span className="muted small">
              {dt(s.created_at)} · {s.element_count} Elemente {s.auto ? <Badge>automatic</Badge> : null}
            </span>
            {canEdit && (
              <div className="cv-actions">
                <button
                  className="btn small secondary"
                  onClick={async () => {
                    if (!confirmAsk('Restore this version? The current state will be saved as a version first.')) return;
                    await ed.store.flush();
                    const r = await act(() => api.post(`/api/canvas/${ed.board.id}/snapshots/${s.id}/restore`, { clientId: ed.store.clientId }), "Version restored");
                    if (r) {
                      await ed.store.catchUp();
                      onClose();
                      setTimeout(() => ed.zoomTo(), 50);
                    }
                  }}
                >
                  Restore
                </button>
                {ed.board.access === 'owner' && (
                  <button
                    className="icon-btn"
                    title="Delete version"
                    onClick={async () => {
                      if (!confirmAsk('Delete this version?')) return;
                      const r = await act(() => api.del(`/api/canvas/${ed.board.id}/snapshots/${s.id}`));
                      if (r) await snaps.reload();
                    }}
                  >
                    <Icon name="trash" />
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
        {snaps.loading && <p className="muted">Loading …</p>}
        {!snaps.loading && !snaps.data?.length && <p className="muted">No versions yet.</p>}
      </div>
    </Modal>
  );
}

// --- settings ---------------------------------------------------------------------------------------------

export function SettingsDialog({ api: ed, onClose }: DialogProps) {
  const b = ed.board;
  const [name, setName] = useState(b.name);
  const [description, setDescription] = useState(b.description ?? '');
  const [grid, setGrid] = useState<'dots' | 'lines' | 'none'>(b.settings.grid ?? 'dots');
  const [snap, setSnap] = useState(b.settings.snap !== false);
  const [sketch, setSketch] = useState(!!b.settings.sketch);
  const [busy, setBusy] = useState(false);
  const owner = b.access === 'owner';
  const save = async () => {
    setBusy(true);
    await ed.saveBoard({ name: name.trim() || b.name, description, settings: { grid, snap, sketch } } as never);
    ed.setDefaults({ sketch: sketch || undefined });
    setBusy(false);
    onClose();
  };
  return (
    <Modal
      title="Board-Einstellungen"
      onClose={onClose}
      footer={
        <>
          {owner && (
            <button
              className="btn danger"
              style={{ marginRight: 'auto' }}
              onClick={async () => {
                if (!confirmAsk(`Permanently delete board “${b.name}”? All elements, comments, and versions will be lost.`)) return;
                const r = await act(() => api.del(`/api/canvas/${b.id}`), 'Board deleted');
                if (r) navigate('canvas');
              }}
            >
              Delete
            </button>
          )}
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" onClick={save} disabled={busy || b.access === 'view'}>
            Save
          </button>
        </>
      }
    >
      <Field label="Name">
        <Input value={name} onChange={setName} maxLength={200} />
      </Field>
      <Field label="Description">
        <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
      </Field>
      <div className="grid2">
        <Field label="Grid">
          <Select
            value={grid}
            onChange={(v) => setGrid(v as typeof grid)}
            options={[
              ['dots', 'Dots'],
              ['lines', 'Lines'],
              ['none', 'No grid'],
            ]}
          />
        </Field>
        <div style={{ alignSelf: 'end' }}>
          <Check checked={snap} onChange={setSnap} label="Snap to grid" />
        </div>
      </div>
      <Check checked={sketch} onChange={setSketch} label="Draw new shapes by hand" />
      <div className="cv-actions" style={{ marginTop: 14 }}>
        <button
          className="btn small secondary"
          onClick={async () => {
            await ed.store.flush();
            const r = await act(() => api.post(`/api/canvas/${b.id}/duplicate`, {}), 'Board duplicated');
            if (r) {
              onClose();
              navigate(`canvas/${r.id}`);
            }
          }}
        >
          <Icon name="copy" /> Duplicate board
        </button>
      </div>
    </Modal>
  );
}
