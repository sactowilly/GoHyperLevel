import { useState } from 'react';
import { api } from '../api';
import { act, toast } from '../ui';
import { Icon } from '../icons';
import type { EditorApi } from './Editor';

/** „KI zeichnen lassen“: prompt → diagram/mind map/wireframe; with a selection: explain, tasks, tidy up. */

const KINDS: [string, string][] = [
  ['auto', "Automatic"],
  ['flowchart', 'Flowchart'],
  ['mindmap', 'Mind map'],
  ['orgchart', 'Organization chart'],
  ['diagram', "Chart"],
  ['wireframe', 'Wireframe'],
];

const IDEAS = ['Sales process from lead to close', 'Mind map: fall marketing ideas', 'Wireframe for a webinar landing page', 'New customer onboarding flowchart', 'Small agency organization chart'];

export function AiBar({ api: ed, open, setOpen }: { api: EditorApi; open: boolean; setOpen: (v: boolean) => void }) {
  const [prompt, setPrompt] = useState('');
  const [kind, setKind] = useState('auto');
  const [busy, setBusy] = useState('');
  if (ed.readOnly) return null;
  const sel = ed.selection;
  const run = async (mode: 'draw' | 'explain' | 'tasks' | 'tidy') => {
    if (mode === 'draw' && !prompt.trim()) return;
    setBusy(mode === 'draw' ? 'AI is drawing…' : mode === 'explain' ? 'AI is reading…' : mode === 'tasks' ? 'AI is creating tasks…' : 'Tidying up…');
    await ed.store.flush();
    const r = await act(() => api.post(`/api/canvas/${ed.board.id}/ai`, { mode, prompt: prompt.trim() || undefined, kind, ids: sel, clientId: ed.store.clientId, sketch: !!ed.defaults.sketch }));
    setBusy('');
    if (!r) return;
    if (mode === 'tidy') await ed.store.catchUp();
    else await ed.catchUpCreated();
    if (r.summary) toast(r.summary);
    if (mode === 'draw') {
      setPrompt('');
      setTimeout(() => ed.zoomTo(r.created), 50);
    }
  };
  return (
    <div className={`cv-ai cv-panel${open ? ' open' : ''}`} data-tour="canvas-ai">
      {!open ? (
        <button className="cv-ai-btn" onClick={() => setOpen(true)}>
          <Icon name="ai" /> Draw with AI
        </button>
      ) : (
        <>
          <div className="cv-ai-row">
            <Icon name="ai" />
            <input
              autoFocus
              value={prompt}
              placeholder={sel.length ? 'What should I do with the selection? Or draw something new…' : 'What should I draw? For example, “customer journey for our online course”'}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') void run('draw');
                if (e.key === 'Escape') setOpen(false);
              }}
              disabled={!!busy}
              data-tour="canvas-ai-input"
            />
            <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type" disabled={!!busy}>
              {KINDS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
            <button className="btn small" onClick={() => void run('draw')} disabled={!!busy || !prompt.trim()}>
              {busy || 'Draw'}
            </button>
            <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close">
              ✕
            </button>
          </div>
          <div className="cv-ai-chips">
            {sel.length > 0 ? (
              <>
              <span className="muted small">{sel.length} selected:</span>
                <button className="cv-chip" onClick={() => void run('explain')} disabled={!!busy}>
                  Explain selection
                </button>
                <button className="cv-chip" onClick={() => void run('tasks')} disabled={!!busy}>
                  Turn into tasks
                </button>
                <button className="cv-chip" onClick={() => void run('tidy')} disabled={!!busy}>
                  Tidy layout
                </button>
              </>
            ) : (
              <>
                {IDEAS.slice(0, 3).map((i) => (
                  <button key={i} className="cv-chip" onClick={() => setPrompt(i)} disabled={!!busy}>
                    {i}
                  </button>
                ))}
                <button className="cv-chip" onClick={() => void run('tidy')} disabled={!!busy} title="Automatically arrange connected shapes">
                  Tidy layout
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
