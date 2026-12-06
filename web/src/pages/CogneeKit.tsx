import { useState, type ReactNode } from 'react';
import { api } from '../api';
import { Icon } from '../icons';
import { Badge, Modal, act, toast } from '../ui';
import './cognee.css';

/** Pieces shared by the agency card and the sub-account knowledge memory tab (docs/cognee.md). */

export type Json = Record<string, any>;

export function Note({ level = 'info', children }: { level?: 'critical' | 'warning' | 'ok' | 'info'; children: ReactNode }) {
  return (
    <div className={`cg-note ${level}`} role={level === 'critical' ? 'alert' : undefined}>
      <Icon name={level === 'ok' ? 'shieldOk' : level === 'info' ? 'lock' : 'shield'} size={16} />
      <p>{children}</p>
    </div>
  );
}

/** Where the Cognee server's access control stands, as a badge. */
export function PostureBadge({ state }: { state?: string | null }) {
  if (state === 'closed') return <Badge tone="green">Access control enabled</Badge>;
  if (state === 'open') return <Badge tone="red">Server has no authentication!</Badge>;
  return <Badge tone="yellow">Access control not checked</Badge>;
}

/**
 * "Delete data in Cognee": offered after a type or the whole sub-account was switched off (and on request). The deletion
 * is queued and sent to Cognee in the background; the dialog says what it removes.
 */
export function PurgeDialog({ types, labels, url, onClose }: { types: string[]; labels: Record<string, string>; url: string; onClose: (done?: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title="Delete data in Cognee?"
      onClose={() => onClose()}
      footer={
        <>
          <button className="btn secondary" onClick={() => onClose()}>
            Later
          </button>
          <button
            className="btn danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await act(() => api.post<Json>(url, { types, confirm: true }));
              setBusy(false);
              if (r) {
                toast(`Deletion started (${r.items} ${r.items === 1 ? "entry" : "entries"})`);
                onClose(true);
              }
            }}
          >
            Delete from Cognee now
          </button>
        </>
      }
    >
      <p>
        Sharing has stopped, and no more data will be transferred. Previously shared data is still on the Cognee server:
      </p>
      <ul>
        {types.map((t) => (
          <li key={t}>{labels[t] ?? t}</li>
        ))}
      </ul>
      <p className="muted small">“Delete now” permanently removes this data there (the corresponding dataset, knowledge graph, and vectors). HyperLevel is unchanged. If you choose “Later”, the data stays in Cognee until you delete it from “Status”.</p>
    </Modal>
  );
}
