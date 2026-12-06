import { useEffect, useState } from 'react';
import { api } from '../api';
import { Field, Modal, Spinner, Textarea, act, useLoad } from '../ui';

/** The addresses the embed widget may show: a built-in list plus the agency's own (admins only). Applies to every sub-account. */
export function EmbedHosts({ onClose }: { onClose: () => void }) {
  const { data, error } = useLoad(() => api.get<{ defaults: string[]; custom: string[]; can_edit: boolean }>('/api/boards/embed-hosts'), []);
  const [text, setText] = useState('');
  useEffect(() => {
    if (data) setText(data.custom.join('\n'));
  }, [data]);
  return (
    <Modal
      title="Allowed embed hosts"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Close
          </button>
          {data?.can_edit && (
            <button
              className="btn"
              onClick={async () => {
                const hosts = text.split(/[\s,;]+/).filter(Boolean);
                if (await act(() => api.put('/api/boards/embed-hosts', { hosts }), "Saved")) onClose();
              }}
            >
              Save
            </button>
          )}
        </>
      }
    >
      <p className="muted small">The Embed widget can show pages only from these hosts (always over HTTPS and without credentials). Removing a host disables it immediately on every board.</p>
      {error && <p className="bd-error">{error}</p>}
      {!data && !error && <Spinner />}
      {data && (
        <>
          <h4 className="bd-h4">Always allowed</h4>
          <div className="chips">
            {data.defaults.map((h) => (
              <span key={h} className="chip">
                {h}
              </span>
            ))}
          </div>
          <Field label="Custom hosts (one per line)" hint="For example, reports.example.com. Subpages and subdomains are included.">
            <Textarea value={text} onChange={setText} rows={5} disabled={!data.can_edit} placeholder="berichte.example.org" />
          </Field>
        </>
      )}
    </Modal>
  );
}
