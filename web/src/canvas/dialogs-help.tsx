import { Modal } from '../ui';
import type { DialogProps } from './dialogs';

/** Keyboard and mouse reference ("?" on the board). */

const SECTIONS: { title: string; rows: [string, string][] }[] = [
  {
    title: 'Tools',
    rows: [
      ['V', 'Select'],
      ['H or Space + drag', 'Pan board'],
      ['Q or Ctrl + drag', 'Lasso selection'],
      ['R · O · D', 'Rectangle · ellipse · diamond'],
      ['A · L', 'Arrow · line'],
      ['P', 'Pen'],
      ['T · S', 'Text · note'],
      ['F', 'Frame / artboard'],
      ['I', 'Insert image'],
      ['C', 'Add comment'],
      ['X', 'Eraser'],
      ['K', 'Draw with AI'],
    ],
  },
  {
    title: "View",
    rows: [
      ['Mouse wheel / two fingers', 'Pan'],
      ['Ctrl + mouse wheel / pinch', "Zoom"],
      ['Ctrl + 0', 'Zoom to 100%'],
      ['Ctrl + + / Ctrl + −', 'Zoom in / out'],
      ['⇧ 1', "Fit everything"],
      ['⇧ 2', 'Fit selection'],
    ],
  },
  {
    title: "Edit",
    rows: [
      ['Ctrl + Z / Ctrl + ⇧ + Z', 'Undo / redo'],
      ['Ctrl + C / X / V', 'Copy / cut / paste (including images from the clipboard)'],
      ['Ctrl + D or Alt + drag', "Duplicate"],
      ['Ctrl + A', 'Select all'],
      ['Ctrl + G / Ctrl + ⇧ + G', 'Group / ungroup'],
      ['Ctrl + L', 'Lock / unlock'],
      ["Del", "Delete"],
      ['Arrow keys (⇧ = 10 px)', 'Move selection'],
      ['Enter or double-click', 'Edit text'],
      ['] / [ (with Ctrl: full step)', 'Bring forward / send backward'],
      ['⇧ while dragging', 'Keep aspect ratio · constrain lines to 45° increments'],
      ['Alt while dragging', 'Resize from center · disable snapping'],
    ],
  },
];

export function ShortcutsDialog({ onClose }: DialogProps) {
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose} wide>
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
