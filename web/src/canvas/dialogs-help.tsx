import { Modal } from '../ui';
import type { DialogProps } from './dialogs';

/** Keyboard and mouse reference ("?" on the board). */

const SECTIONS: { title: string; rows: [string, string][] }[] = [
  {
    title: 'Werkzeuge',
    rows: [
      ['V', 'Select'],
      ['H or Space + drag', 'Board verschieben'],
      ['Q or Ctrl + drag', 'Lasso-Auswahl'],
      ['R · O · D', 'Rechteck · Ellipse · Raute'],
      ['A · L', 'Pfeil · Linie'],
      ['P', 'Stift'],
      ['T · S', 'Text · Notiz'],
      ['F', 'Rahmen / Artboard'],
      ['I', 'Insert image'],
      ['C', 'Kommentar setzen'],
      ['X', 'Radierer'],
      ['K', 'KI zeichnen lassen'],
    ],
  },
  {
    title: "View",
    rows: [
      ['Mausrad / Zwei Finger', 'Verschieben'],
      ['Strg + Mausrad / Zwei Finger spreizen', "Zoom"],
      ['Strg + 0', 'Zoom 100 %'],
      ['Strg + + / Strg + −', 'Zoom in / out'],
      ['⇧ 1', "Fit everything"],
      ['⇧ 2', 'Auswahl einpassen'],
    ],
  },
  {
    title: "Edit",
    rows: [
      ['Strg + Z / Strg + ⇧ + Z', 'Undo / redo'],
      ['Strg + C / X / V', 'Copy / cut / paste (including images from the clipboard)'],
      ['Ctrl + D or Alt + drag', "Duplicate"],
      ['Strg + A', 'Select all'],
      ['Strg + G / Strg + ⇧ + G', 'Gruppieren / Gruppierung aufheben'],
      ['Strg + L', 'Sperren / Entsperren'],
      ["Del", "Delete"],
      ['Pfeiltasten (⇧ = 10 px)', 'Auswahl verschieben'],
      ['Enter or double-click', 'Edit text'],
      ['] / [ (with Ctrl: full step)', 'Bring forward / send backward'],
      ['⇧ beim Ziehen', 'Keep aspect ratio · constrain lines to 45° increments'],
      ['Alt beim Ziehen', 'Resize from center · disable snapping'],
    ],
  },
];

export function ShortcutsDialog({ onClose }: DialogProps) {
  return (
    <Modal title="Tastenkürzel" onClose={onClose} wide>
      <div className="cv-keys">
        {SECTIONS.map((s) => (
          <section key={s.title}>
            <h3>{s.title}</h3>
            <dl>
              {s.rows.map(([k, v]) => (
                <div key={k}>
                  <dt>
                    <kbd>{k}</kbd>
                  </dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="muted small">On Mac, use ⌘ instead of Ctrl. With a mouse, right-click opens the context menu; double-click an empty area to add text.</p>
    </Modal>
  );
}
