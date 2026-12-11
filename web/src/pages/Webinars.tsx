import { useState } from 'react';
import { Icon } from '../icons';
import { api, dt } from '../api';
import { act, Badge, confirmAsk, Copy, Empty, Field, Input, Link, Modal, navigate, PageHead, pressable, Spinner, useLoad } from '../ui';
import { WebinarEditor } from './WebinarEditor';
import { fmtSession } from './WebinarKit';
import './webinar.css';

/**
 * Automated webinars: the video plays at the scheduled time for everyone who registered. Configure each webinar in WebinarEditor.tsx. Docs: docs/webinars.md.
 */

function NewWebinar({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [presenter, setPresenter] = useState('');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    const w = await act(() => api.post('/api/webinars', { title, presenter_name: presenter }), 'Webinar created');
    setBusy(false);
    if (w) {
      onClose();
      navigate(`webinars/${w.id}`);
    }
  };
  return (
    <Modal
      title="New webinar"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={!title.trim() || busy} onClick={create}>
            Create
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim() && !busy) void create();
        }}
      >
        <Field label="Title *" hint="Set up the video, sessions, and copy in the editor. New webinars are drafts and are not visible to anyone.">
          <Input value={title} onChange={setTitle} autoFocus maxLength={160} placeholder="Get more customers with automated webinars" data-tour="webinar-new-title" />
        </Field>
        <Field label="Presenter (optional)">
          <Input value={presenter} onChange={setPresenter} placeholder="Erika Muster" />
        </Field>
      </form>
    </Modal>
  );
}

export function Webinars({ id, tab }: { id?: string; tab?: string }) {
  if (id) return <WebinarEditor id={id} tab={tab} />;
  return <WebinarList />;
}

function WebinarList() {
  const { data, loading, error, reload } = useLoad(() => api.get<any[]>('/api/webinars'), []);
  const [creating, setCreating] = useState(false);
  const duplicate = async (w: any) => {
    const r = await act(() => api.post(`/api/webinars/${w.id}/duplicate`), 'Draft copy created');
    if (r) navigate(`webinars/${r.id}`);
  };
  const remove = async (w: any) => {
    if (!confirmAsk(`Delete “${w.title}” and all registrations and analytics?`)) return;
    if (await act(() => api.del(`/api/webinars/${w.id}`), "Deleted")) reload();
  };
  return (
    <>
      <PageHead title="Webinars" sub="Play a video for all registrants at a scheduled time, with a registration page, reminders, questions, polls, and an offer.">
        <button className="btn" data-tour="webinars-new" onClick={() => setCreating(true)}>
          <Icon name="webinar" /> New webinar
        </button>
      </PageHead>
      {loading && !data ? (
        <Spinner />
      ) : error ? (
        <Empty>{error}</Empty>
      ) : !data?.length ? (
        <Empty
          tour="webinars-empty"
          action={
            <button className="btn" onClick={() => setCreating(true)}>
              Create your first webinar
            </button>
          }
        >
          No webinars yet. Upload a video, choose session times, and let people register on the page.
        </Empty>
      ) : (
        <div className="table-wrap" data-tour="webinars-list">
          <table className="t">
            <thead>
              <tr>
                <th>Webinar</th>
                <th>Status</th>
                <th>Next session</th>
                <th className="num">Registrations</th>
                <th className="num">Attended</th>
                <th>Changed</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((w) => (
                <tr key={w.id} className="click" {...pressable(() => navigate(`webinars/${w.id}`))}>
                  <td>
                    <Link to={`webinars/${w.id}`}>
                      <b>{w.title}</b>
                    </Link>
                    <div className="muted small">{w.presenter_name || '–'}</div>
                  </td>
                  <td>{w.status === 'published' ? <Badge tone="green">Published</Badge> : <Badge>Draft</Badge>}</td>
                  <td>{w.next_session ? fmtSession(w.next_session, '') : w.status === 'published' ? 'On demand / Just in time' : '–'}</td>
                  <td className="num">
                    {w.registrations}
                    {w.upcoming_registrations ? <span className="muted small"> ({w.upcoming_registrations} upcoming)</span> : null}
                  </td>
                  <td className="num">{w.attended}</td>
                  <td className="muted small">{dt(w.updated_at)}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="actions">
                      {w.status === 'published' && <Copy text={w.url} label="Link" />}
                      <button className="btn small secondary" onClick={() => duplicate(w)}>
                        Copy
                      </button>
                      <button className="icon-btn" aria-label={`Delete ${w.title}`} onClick={() => remove(w)}>
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && <NewWebinar onClose={() => setCreating(false)} />}
    </>
  );
}
