import type { Tour } from '../types';

/** Undo, history and trash (docs/undo.md). */
export const UNDO_TOURS: Tour[] = [
  {
    id: 'undo',
    title: "Undo, history and bin",
    summary: "Every change can be undone: the notice after the change, Ctrl+Z, history and bin.",
    icon: 'undo',
    group: 'start',
    minutes: 3,
    routes: ['trash'],
    practice: true,
    keywords: 'undo ctrl z history trash deleted restore accidentally completed',
    learned: ['Undo a change with the notice below or **Ctrl+Z**', 'See when changes happened in **History** and restore them', 'Restore deleted items from the **Trash** for 30 days', 'Learn what cannot be undone (sent items)'],
    docs: { label: "Undo, history and bin", file: 'undo' },
    steps: [
      { title: 'Nothing is lost', text: 'Every change you make—a completed task, deleted contact or moved deal—is remembered by {brand}. You can undo it, even days later.' },
      { title: 'The notice after each change', target: 'undo-toast', optional: true, missing: 'A notice appears below after each change, such as completing a task, and disappears after 8 seconds.', text: 'A notice might say “Task … completed · Undo.” It stays for 8 seconds; the timer pauses while your pointer or keyboard focus is on it.' },
      { title: 'Ctrl+Z', text: 'Press Ctrl+Z (⌘+Z on Mac) to undo your last change anywhere, unless you are typing in a text field. Press Ctrl+Shift+Z to redo it.' },
      { title: 'History', target: 'history-button', kind: 'click', text: 'Your recent changes are sorted by day and show “before → after.”', do: 'Click **History**.' },
      { title: 'Search and filter', target: 'history-filters', optional: true, missing: 'History is closed again. Click **History** at the top to open it any time.', text: 'Search for a name or filter by type: tasks, contacts, deals, appointments and more. Admins can choose to see everyone’s changes.' },
      { title: 'Restore', target: 'history-restore', optional: true, missing: 'After you make a change, **Restore** appears here.', text: 'One click restores the previous state. If the record has changed since then, {brand} shows the difference and asks whether you still want to restore it.' },
      { title: 'The Trash', route: 'trash', target: 'page-head', text: 'Deleted items—a contact with its notes, tasks and deals, a form or an automation—stay in the Trash for 30 days. Admins can permanently delete items there.' },
      { title: 'What cannot be undone', text: 'Sent emails, SMS messages, payments and published ads cannot be recalled. {brand} resets the status where possible and explains what happened.' },
    ],
  },
];
