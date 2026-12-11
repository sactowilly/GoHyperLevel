#!/usr/bin/env node
/**
 * Generates server/services/canvas-icons.ts – the icon set of the Canvas (icon elements, CRM cards):
 * a curated part of the app's own icon set (Lucide, ISC licence) as plain data, so the server can draw
 * icons in SVG/PDF/PNG exports without the browser package. Dev-only:
 *
 *   node scripts/canvas-icons.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'node_modules/lucide-react/dist/esm/icons');
const version = JSON.parse(readFileSync(join(root, 'node_modules/lucide-react/package.json'), 'utf8')).version;

/** [lucide name, English label, extra search words] */
const ICONS = [
  ['user', 'Person', 'contact customer'],
  ['users', 'Team', 'group contacts'],
  ['user-plus', 'New contact', 'lead'],
  ['users-round', 'Community', 'group'],
  ['building-2', 'Company', 'business office'],
  ['briefcase', 'Deal', 'business job'],
  ['handshake', 'Closed deal', 'partner deal'],
  ['mail', 'Email', 'message letter'],
  ['phone', 'Phone', 'call'],
  ['message-circle', 'Chat', 'message'],
  ['message-square', 'Comment', 'message'],
  ['send', 'Send', 'delivery'],
  ['megaphone', 'Campaign', 'marketing announcement'],
  ['bell', 'Notification', 'alert'],
  ['calendar-days', 'Calendar', 'appointment date'],
  ['clock', 'Clock', 'time'],
  ['timer', 'Timer', 'time stopwatch'],
  ['hourglass', 'Wait', 'time hourglass'],
  ['square-check-big', 'Task', 'todo complete'],
  ['list-checks', 'Checklist', 'list'],
  ['check', 'Check', 'ok yes'],
  ['x', 'Cross', 'no close'],
  ['circle-check', 'Completed', 'ok'],
  ['circle-x', 'Error', 'rejected'],
  ['circle-help', 'Question', 'help'],
  ['circle-alert', 'Notice', 'attention'],
  ['triangle-alert', 'Warning', 'attention risk'],
  ['info', 'Info', 'information'],
  ['star', 'Star', 'rating favorite'],
  ['heart', 'Herz', 'like'],
  ['thumbs-up', 'Thumbs up', 'like good'],
  ['thumbs-down', 'Thumbs down', 'bad'],
  ['smile', 'Happy', 'emoji pleased'],
  ['frown', 'Sad', 'emoji unhappy'],
  ['rocket', 'Launch', 'launch rocket'],
  ['target', 'Target', 'audience'],
  ['zap', 'Trigger', 'lightning trigger'],
  ['lightbulb', 'Idea', 'light bulb'],
  ['sparkles', 'AI', 'magic new'],
  ['bot', 'Bot', 'ki agent'],
  ['flag', 'Milestone', 'flag'],
  ['trophy', 'Success', 'trophy winner'],
  ['award', 'Award', 'prize'],
  ['gift', 'Gift', 'bonus'],
  ['tag', 'Tag', 'label price'],
  ['percent', 'Discount', 'percent'],
  ['euro', 'Euro', 'money price revenue'],
  ['credit-card', 'Payment', 'card pay'],
  ['wallet', 'Wallet', 'money'],
  ['piggy-bank', 'Savings', 'budget'],
  ['receipt', 'Receipt', 'bill'],
  ['shopping-cart', 'Shopping cart', 'shop buy'],
  ['store', 'Store', 'shop business'],
  ['package', 'Product', 'package'],
  ['truck', 'Delivery', 'shipping'],
  ['ticket', 'Ticket', 'support'],
  ['headset', 'Support', 'service'],
  ['chart-column', 'Bar chart', 'statistics report'],
  ['chart-pie', 'Pie chart', 'statistics report'],
  ['trending-up', 'Growth', 'rising'],
  ['trending-down', 'Decline', 'falling'],
  ['layout-dashboard', 'Dashboard', 'overview'],
  ['kanban', 'Kanban', 'board pipeline'],
  ['folder-kanban', 'Projekt', 'board'],
  ['workflow', 'Workflow', 'automation prozess'],
  ['git-branch', 'Branch', 'branch'],
  ['layers', 'Layers', 'stack'],
  ['puzzle', 'Integration', 'puzzle piece'],
  ['settings', 'Settings', 'gear'],
  ['wrench', 'Tool', 'repair'],
  ['hammer', 'Build', 'tool'],
  ['lock', 'Lock', 'secure private'],
  ['key-round', 'Key', 'access'],
  ['shield-check', 'Security', 'protection'],
  ['cloud', 'Cloud', 'wolke'],
  ['database', 'Database', 'data'],
  ['server', 'Server', 'hosting'],
  ['code', 'Code', 'entwicklung'],
  ['terminal', 'Terminal', 'konsole'],
  ['bug', 'Bug', 'error'],
  ['smartphone', 'Smartphone', 'handy mobil'],
  ['laptop', 'Laptop', 'computer'],
  ['monitor', 'Bildschirm', 'desktop'],
  ['globe', 'Website', 'web world'],
  ['wifi', 'Wi-Fi', 'internet'],
  ['link', 'Link', 'connection'],
  ['share-2', 'Teilen', 'social'],
  ['qr-code', 'QR-Code', 'scan'],
  ['mouse-pointer-click', 'Klick', 'cursor'],
  ['search', 'Search', 'magnifying glass'],
  ['filter', 'Filter', 'funnel'],
  ['plus', 'Plus', 'add'],
  ['minus', 'Minus', 'remove'],
  ['arrow-right', 'Arrow right', 'next'],
  ['arrow-left', 'Arrow left', 'back'],
  ['arrow-up', 'Arrow up', 'up'],
  ['arrow-down', 'Arrow down', 'down'],
  ['refresh-cw', 'Refresh', 'reload loop'],
  ['download', 'Download', 'save'],
  ['upload', 'Upload', 'send'],
  ['file-text', 'Document', 'file text'],
  ['folder', 'Folder', 'files'],
  ['image', 'Image', 'photo'],
  ['camera', 'Camera', 'photo'],
  ['video', 'Video', 'film'],
  ['play', 'Play', 'video start'],
  ['pause', 'Pause', 'stop'],
  ['mic', 'Microphone', 'audio podcast'],
  ['book-open', 'Book', 'knowledge read'],
  ['graduation-cap', 'Course', 'learn school'],
  ['house', 'Home', 'home house'],
  ['map-pin', 'Location', 'place map'],
  ['map', 'Map', 'route'],
  ['compass', 'Compass', 'orientation'],
  ['coffee', 'Coffee', 'break meeting'],
  ['sun', 'Sun', 'day light'],
  ['moon', 'Moon', 'night dark'],
  ['pen-tool', 'Design', 'pen vector'],
  ['palette', 'Colors', 'design'],
  ['brush', 'Brush', 'design paint'],
];

const out = {};
const missing = [];
for (const [name] of ICONS) {
  let src;
  try {
    src = readFileSync(join(dir, `${name}.mjs`), 'utf8');
    // renamed icons re-export their new name
    for (let hop = 0; hop < 3; hop++) {
      const alias = src.match(/export \{ default \} from '\.\/([a-z0-9-]+)\.mjs'/);
      if (!alias) break;
      src = readFileSync(join(dir, `${alias[1]}.mjs`), 'utf8');
    }
  } catch {
    missing.push(name);
    continue;
  }
  const m = src.match(/const __iconData = (\{[\s\S]*?\n\});/);
  if (!m) {
    missing.push(name);
    continue;
  }
  // The data is a plain JS literal ({name, node: [[tag, {attrs}] …]}) – evaluate it in isolation.
  const { node } = Function(`"use strict"; return (${m[1]});`)();
  out[name] = node.map(([tag, attrs]) => {
    const { key: _k, ...rest } = attrs;
    return [tag, rest];
  });
}
if (missing.length) console.warn('missing:', missing.join(', '));

const lines = [
  '/**',
  ` * Icon set of the Canvas: a curated part of Lucide ${version} (ISC licence, https://lucide.dev – see NOTICE),`,
  ' * generated by scripts/canvas-icons.mjs. Every icon is drawn on a 24×24 grid with round caps, no fill.',
  ' * Static data only – the renderer never draws user-supplied SVG.',
  ' */',
  '',
  'export type IconNode = [tag: string, attrs: Record<string, string | number>][];',
  '',
  '/** name → [English label, search words, shapes] */',
  'export const CANVAS_ICONS: Record<string, [string, string, IconNode]> = {',
  ...ICONS.filter(([n]) => out[n]).map(([n, label, words]) => `  '${n}': [${JSON.stringify(label)}, ${JSON.stringify(words)}, ${JSON.stringify(out[n])}],`),
  '};',
  '',
];
writeFileSync(join(root, 'server/services/canvas-icons.ts'), lines.join('\n'));
console.log(`wrote ${Object.keys(out).length} icons`);
