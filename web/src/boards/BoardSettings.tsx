import { useState } from 'react';
import { api } from '../api';
import { ACCENTS, BOARD_ICONS, accentLabel } from '../../../server/services/boards-consts';
import { Icon, type IconName } from '../icons';
import { Check, Field, Input, Modal, Select, act, confirmAsk, navigate, toast } from '../ui';
import { TemplateSave } from './TemplateSave';
import type { BoardFull } from './types';

/** Name, look, who may see and change the board, start page, the assistant's behaviour – and duplicate, template, delete. */
export function BoardSettings({ board, admin, home, autoApply, onPatch, onReload, onHome, onAutoApply, onClose }: { board: BoardFull; admin: boolean; home: boolean; autoApply: string; onPatch: (ops: Record<string, unknown>[]) => Promise<unknown>; onReload: () => Promise<void>; onHome: (on: boolean) => void; onAutoApply: (v: string) => void; onClose: () => void }) {
  const owner = board.access === 'owner';
  const canEdit = board.access !== 'view';
  const [name, setName] = useState(board.name);
  const [tpl, setTpl] = useState(false);
  const saveName = async () => {
    const n = name.trim();
    if (n && n !== board.name) await onPatch([{ op: 'rename', name: n }]);
  };
  return (
    <>
      <Modal
        title="Board settings"
        onClose={async () => {
          await saveName();
          onClose();
        }}
        footer={
          <button
            className="btn"
            onClick={async () => {
              await saveName();
              onClose();
            }}
          >
            Done
          </button>
        }
      >
        <Field label="Name">
          <Input value={name} onChange={setName} maxLength={80} disabled={!canEdit} onBlur={saveName} />
        </Field>
        <div className="field">
          <span>Icon</span>
          <div className="bd-icons" role="radiogroup" aria-label="Icon">
            {BOARD_ICONS.map((i) => (
              <button key={i} type="button" role="radio" aria-checked={board.icon === i} className={board.icon === i ? 'on' : ''} disabled={!canEdit} onClick={() => onPatch([{ op: 'rename', icon: i }])} title={i}>
                <Icon name={i as IconName} size={18} />
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span>Accent color</span>
          <div className="bd-swatches" role="radiogroup" aria-label="Accent color">
            <button type="button" role="radio" aria-checked={!board.accent} className={`bd-swatch default${!board.accent ? ' on' : ''}`} disabled={!canEdit} onClick={() => onPatch([{ op: 'theme', accent: '' }])} title="Default" />
            {Object.entries(ACCENTS).map(([n, hex]) => (
              <button key={n} type="button" role="radio" aria-checked={board.accent === hex} className={`bd-swatch${board.accent === hex ? ' on' : ''}`} style={{ background: hex }} disabled={!canEdit} onClick={() => onPatch([{ op: 'theme', accent: hex }])} title={accentLabel(n)} aria-label={accentLabel(n)} />
            ))}
          </div>
        </div>

        <h4 className="bd-h4">Who can see this board?</h4>
        <div className="field">
          <div className="chips" role="radiogroup" aria-label="Visibility">
            {(
              [
                ['personal', "Only me"],
                ['shared', 'The team'],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={board.scope === v}
                className={`chip${board.scope === v ? ' on' : ''}`}
                disabled={!owner}
                onClick={async () => {
                  if (board.scope === v) return;
                  if (v === 'personal' && !confirmAsk('This board will become hidden from everyone else. Continue?')) return;
                  if (await act(() => api.patch(`/api/boards/${board.id}`, { scope: v }))) await onReload();
                }}
              >
                {l}
              </button>
            ))}
          </div>
          {board.scope === 'shared' && (
            <Field label="The team can">
              <Select
                value={board.team_access}
                onChange={async (v) => {
                  if (await act(() => api.patch(`/api/boards/${board.id}`, { team_access: v }))) await onReload();
                }}
                options={[['view', 'view only'], ['edit', 'view and edit']]}
              />
            </Field>
          )}
          {!owner && <small className="muted">Only {board.owner_name || 'the owner'} or the agency can change this.</small>}
          <small className="muted">Each person can see only the widget data they are allowed to access on their own pages, regardless of who shared this board.</small>
        </div>

        <h4 className="bd-h4">For me</h4>
        <Check checked={home} onChange={onHome} label="Use as my home page (after signing in)" tour="board-home" />
        <Check checked={autoApply === 'layout'} onChange={(v) => onAutoApply(v ? 'layout' : 'off')} label="Apply small layout requests right away (move, resize, change color); show me everything else first" />

        <h4 className="bd-h4">Weiteres</h4>
        <div className="bd-actions-row">
          <button
            type="button"
            className="btn secondary"
            onClick={async () => {
              const r = await act(() => api.post<BoardFull>(`/api/boards/${board.id}/duplicate`, {}), "Copy created");
              if (r) {
                onClose();
                navigate(`boards/${r.id}`);
              }
            }}
          >
            <Icon name="copy" size={15} /> Duplicate
          </button>
          <button type="button" className="btn secondary" onClick={() => setTpl(true)} disabled={!canEdit}>
            <Icon name="template" size={15} /> Save as template
          </button>
          <button
            type="button"
            className="btn ghost danger-text"
            disabled={!owner}
            onClick={async () => {
              if (!confirmAsk(`Permanently delete “${board.name}”? Its history will also be lost.`)) return;
              if (await act(() => api.del(`/api/boards/${board.id}`), 'Board deleted')) {
                onClose();
                navigate('boards');
              }
            }}
          >
            <Icon name="trash" size={15} /> Delete
          </button>
        </div>
      </Modal>
      {tpl && <TemplateSave board={board} admin={admin} onClose={() => setTpl(false)} onDone={(t) => toast(`“${t.name}” is now available under “Templates”`)} />}
    </>
  );
}
