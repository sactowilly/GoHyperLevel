/**
 * Living Boards: the few constants the browser needs as well as the server (no imports, so the web app can use it).
 */

export const LIMITS = {
  widgets: 40,
  boardsPerLocation: 200,
  personalPerUser: 60,
  name: 80,
  title: 80,
  note: 8000,
  specBytes: 256 * 1024,
  versionsPerBoard: 300,
  ops: 25,
  prompt: 1000,
  proposalMinutes: 30,
};

/** Stored accent keys stay stable for existing boards and integrations. */
export const ACCENTS: Record<string, string> = { blau: '#2563eb', grün: '#16a34a', violett: '#7c3aed', orange: '#ea580c', rot: '#dc2626', türkis: '#0891b2', rosa: '#db2777', grau: '#64748b' };

const ACCENT_LABELS: Record<string, string> = { '#2563eb': 'blue', '#16a34a': 'green', '#7c3aed': 'purple', '#ea580c': 'orange', '#dc2626': 'red', '#0891b2': 'teal', '#db2777': 'pink', '#64748b': 'gray' };
export const accentName = (hex: string) => ACCENT_LABELS[hex] ?? hex;
export const accentLabel = (key: string) => ACCENT_LABELS[ACCENTS[key] ?? ''] ?? key;

/** Icons a board can have (keys of the web app's icon map). */
export const BOARD_ICONS = ['boards', 'dashboard', 'project', 'tasks', 'deal', 'contacts', 'ticket', 'calendars', 'sparkles', 'heart', 'trophy', 'goal', 'social', 'products', 'invoices', 'conversations', 'campaigns', 'bot', 'gauge', 'star', 'funnels', 'calculator', 'company', 'courses', 'inbox', 'kanban', 'wiki', 'flag', 'attribution', 'house'] as const;
