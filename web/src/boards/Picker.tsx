import { useMemo, useState } from 'react';
import { Icon } from '../icons';
import { Modal } from '../ui';
import { openBuild } from '../werkstatt/shared';
import { widgetIcon } from './WidgetCard';
import type { Catalogue, WidgetType } from './types';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** "Add widget": every widget type, searchable, grouped by purpose. */
export function Picker({ catalogue, onPick, onClose, full }: { catalogue: Catalogue; onPick: (t: WidgetType) => void; onClose: () => void; full: boolean }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const found = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return catalogue.widgets.filter((w) => {
      if (cat && w.category !== cat) return false;
      if (!words.length) return true;
      const hay = norm(`${w.label} ${w.description} ${w.category_label} ${w.keywords.join(' ')}`);
      return words.every((x) => hay.includes(x));
    });
  }, [catalogue, q, cat]);
  const groups = catalogue.categories.map((c) => ({ ...c, items: found.filter((w) => w.category === c.key) })).filter((g) => g.items.length);
  const card = (w: WidgetType) => (
    <button key={w.type} type="button" className="bd-pick" onClick={() => onPick(w)} disabled={full} data-type={w.type}>
      <span className="bd-pick-icon">
        <Icon name={widgetIcon(w)} size={20} />
      </span>
      <span className="bd-pick-text">
        <b>{w.label}</b>
        <span>{w.description}</span>
        <span className="bd-pick-tags">
          {w.access_label && <i title="Viewing this widget requires this permission">Permission: {w.access_label}</i>}
          {w.risk === 'high' && <i className="warn">Embeds external content / starts actions</i>}
          {w.source !== 'core' && <i>Module: {w.source}</i>}
        </span>
      </span>
    </button>
  );
  return (
    <Modal title="Add widget" onClose={onClose} wide className="bd-picker-modal">
      <div className="bd-picker" data-tour="board-picker">
        <div className="bd-picker-bar">
          <label className="bd-search">
            <Icon name="search" size={15} />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && found[0] && !full) {
                  e.preventDefault();
                  onPick(found[0]);
                }
              }}
              placeholder="Search: revenue, tasks, pipeline, calendar …"
              aria-label="Widgets durchsuchen"
            />
          </label>
          <div className="chips" role="group" aria-label="Category">
            <button type="button" className={`chip${cat === '' ? ' on' : ''}`} onClick={() => setCat('')}>
              All
            </button>
            {catalogue.categories.map((c) => (
              <button key={c.key} type="button" className={`chip${cat === c.key ? ' on' : ''}`} onClick={() => setCat(cat === c.key ? '' : c.key)}>
                {c.label}
              </button>
            ))}
          </div>
        </div>
        {full && <p className="bd-callout">This board already has {catalogue.limits.widgets} widgets. Remove one to add another.</p>}
        {groups.map((g) => (
          <section key={g.key} className="bd-pick-group">
            <h4>{g.label}</h4>
            <div className="bd-pick-grid">{g.items.map(card)}</div>
          </section>
        ))}
        {!groups.length && (
          <div className="bd-pick-none">
            <p>
              No widgets match “{q}”.
            </p>
            <button type="button" className="btn secondary" onClick={() => openBuild({ title: `Board widget: ${q.slice(0, 60)}`, text: `I would like a Living Boards widget for: ${q}` })}>
              <Icon name="hammer" size={15} /> Request it from the Workshop
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
