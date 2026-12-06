import { useState } from 'react';
import { Field, Input, Modal, Select } from '../ui';
import { FIELD_TYPE_LABELS, STD_FIELDS, targetLabel } from './umzug-format';

/** Migration field mapping: map each source field to a contact field, custom field, tag, note, or skip. */

export interface SourceField {
  ref: string;
  label: string;
  type: string;
  std?: string;
  sample?: string[];
  options?: string[];
  group?: 'standard' | 'custom';
}
export interface CustomField {
  key: string;
  label: string;
  type: string;
}

const NEW = '__new__';

function NewFieldModal({ field, initial, onSave, onClose }: { field: SourceField; initial: { label: string; type: string }; onSave: (v: { label: string; type: string }) => void; onClose: () => void }) {
  const [label, setLabel] = useState(initial.label);
  const [type, setType] = useState(initial.type);
  const ok = label.trim().length > 0;
  return (
    <Modal
      title="Create a custom field"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={!ok} onClick={() => onSave({ label: label.trim().replace(/:/g, ' ').slice(0, 100), type })} data-tour="um-newfield-save">
            Apply
          </button>
        </>
      }
    >
      <p className="muted small">
        The source field “{field.label}” will be mapped to a new contact field. It will be created during import. Existing fields with the same name will be reused.
      </p>
      <Field label="Field name in HyperLevel">
        <Input value={label} onChange={setLabel} maxLength={100} autoFocus />
      </Field>
      <Field label="Field type">
        <Select value={type} onChange={setType} options={FIELD_TYPE_LABELS} />
      </Field>
    </Modal>
  );
}

export function UmzugMapping({ fields, mapping, custom, onChange, disabled }: { fields: SourceField[]; mapping: Record<string, string>; custom: CustomField[]; onChange: (m: Record<string, string>) => void; disabled?: boolean }) {
  const [editing, setEditing] = useState<SourceField | null>(null);
  const set = (ref: string, v: string) => onChange({ ...mapping, [ref]: v });
  const newCount = Object.values(mapping).filter((t) => t.startsWith('new:')).length;
  const skipped = fields.filter((f) => !mapping[f.ref]).length;
  const samples = fields.some((f) => f.sample?.length);
  return (
    <div data-tour="um-mapping">
      <p className="muted small">
        {fields.length} source fields · {newCount} will be created as custom fields · {skipped} will be skipped. Change mappings where needed.
      </p>
      <div className="table-wrap">
        <table className="t um-map">
          <thead>
            <tr>
              <th>Source field</th>
              {samples && <th>Beispiele</th>}
              <th>Maps to</th>
            </tr>
          </thead>
          <tbody>
            {fields.slice(0, 300).map((f) => {
              const cur = mapping[f.ref] ?? '';
              const isNew = cur.startsWith('new:');
              return (
                <tr key={f.ref}>
                  <td>
                    <strong>{f.label}</strong>
                    {f.group === 'standard' && <span className="muted small"> · Standard field</span>}
                  </td>
                  {samples && <td className="muted small um-sample">{(f.sample ?? []).slice(0, 3).join(' · ') || '–'}</td>}
                  <td className="um-target-cell">
                    <select
                      aria-label={`Mapping for ${f.label}`}
                      value={isNew ? cur : cur.startsWith('tag:') ? 'tag' : cur}
                      disabled={disabled}
                      onChange={(e) => {
                        if (e.target.value === NEW) setEditing(f);
                        else set(f.ref, e.target.value);
                      }}
                    >
                      <option value="">Skip</option>
                      <optgroup label="Standard fields">
                        {STD_FIELDS.map(([k, l]) => (
                          <option key={k} value={k}>
                            {l}
                          </option>
                        ))}
                      </optgroup>
                      {custom.length > 0 && (
                        <optgroup label="Existing custom fields">
                          {custom.map((c) => (
                            <option key={c.key} value={`custom:${c.key}`}>
                              {c.label}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Other">
                        <option value="tag">Import as tag</option>
                        <option value="note">Add as a contact note</option>
                        {isNew && <option value={cur}>{targetLabel(cur, custom)}</option>}
                        <option value={NEW}>Create a custom field…</option>
                      </optgroup>
                    </select>
                    {isNew && !disabled && (
                      <button className="btn small ghost" onClick={() => setEditing(f)}>
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {fields.length > 300 && <p className="muted small">Showing the first 300 fields. The rest will not be imported.</p>}
      {editing && (
        <NewFieldModal
          field={editing}
          initial={(() => {
            const cur = mapping[editing.ref] ?? '';
            if (cur.startsWith('new:')) {
              const [, type, ...label] = cur.split(':');
              return { label: label.join(':'), type };
            }
            return { label: editing.label, type: editing.type };
          })()}
          onClose={() => setEditing(null)}
          onSave={(v) => {
            set(editing.ref, `new:${v.type}:${v.label}`);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
