import type { Lang } from './landing-copy.js';
import type { LogosText } from './landing-logos.js';

/**
 * Launch landing page: the texts of the agentic sections (landing-agentic.ts) – one source of truth, the AI assistant, the reasons that make
 * {b} different, the Academy, designs, XR and open source – plus the screenshots' alt texts and the integrations row, in English.
 * Legacy language keys resolve to this English copy. `{b}` is the product name, every claim backed by the code
 * or the docs. Live numbers (themes, icon packs, MCP tools) come from the running code; the Academy's numbers are written here and
 * checked against web/src/tour/catalog.ts by tests/landing.test.ts. Nothing here speaks of the hosted cloud, so the cloud waitlist
 * mode needs no replacements.
 */

/** The Academy, as the page states it: chapters exactly, module tours (without the course) and lessons at least, in ten groups. */
export const ACADEMY = { chapters: 14, tours: 120, lessons: 10, groups: 10 } as const;

export type ShotKey = 'jarvis' | 'pipeline' | 'inbox' | 'workflow' | 'funnel' | 'academy' | 'themes' | 'xr';
/** Numbers the texts need, already formatted for English display. */
export interface Nums {
  tools: string;
  themes: string;
  iconPacks: string;
}
export type UspIcon = 'seat' | 'db' | 'jarvis' | 'key' | 'xr' | 'palette' | 'cap' | 'code' | 'flag';

export interface AgenticCopy {
  logos: LogosText;
  ssot: { kicker: string; h2: string; lead: string; flowLabel: string; agentsLabel: string; agents: string[]; hub: string; hubSub: string; dataLabel: string; data: string[]; guards: string[]; fine: string; docs: string };
  jarvis: { h2: string; lead: string; items: [string, string][]; demo: { label: string; you: string; who: string; jarvis: string; card: string; run: string; reject: string; note: string }; fine: string; docs: string };
  usp: { h2: string; lead: string; items: (n: Nums) => [UspIcon, string, string][] };
  academy: { h2: string; lead: string; stats: [string, string][]; items: string[]; docs: string };
  designs: { h2: string; lead: string; items: (n: Nums) => string[]; docs: string };
  xr: { h2: string; lead: string; items: string[]; devices: string; note: string; docs: string };
  oss: { h2: string; lead: string; contrib: string; issues: string; star: string; fine: string };
  shots: Record<ShotKey, string>;
  builtWith: string;
}

const A = ACADEMY;

const en: AgenticCopy = {
  logos: {
    h2: 'Integrates with your favorite tools',
    label: 'Integrations',
    note: 'Logos are trademarks of their owners and show available integrations.',
    more: 'All integrations',
  },
  ssot: {
    kicker: 'Not another AIOS – the business layer under yours',
    h2: 'One single source of truth – kept up to date by your agents',
    lead: "Already run an agent or an AI OS? Keep it – {b} is the universal adapter underneath. Claude, ChatGPT, Codex, Cursor, Hermes, your own agent harness or anything that speaks MCP or REST plugs in within minutes. Then it creates and maintains contacts, deals, notes, tasks, invoices and projects for you – you stop typing data into your CRM. Every agent and every person reads and writes the same database – with the same permissions, the same audit log and the same undo.",
    flowLabel: 'How agents and people work on the same data',
    agentsLabel: 'Who works on it',
    agents: ['Claude', 'ChatGPT', 'Codex', 'Hermes', 'Cursor', 'Your AI assistant', 'Your own agents', 'Your team'],
    hub: 'One database',
    hubSub: 'the same data for everyone',
    dataLabel: 'What they keep up to date',
    data: ['Contacts', 'Deals', 'Notes', 'Tasks', 'Invoices', 'Projects'],
    guards: ['The same permissions as a person', 'Every change in the audit log', 'Undo, history and trash', 'Read-only keys if you want'],
    fine: 'Nothing is sent, deleted or paid behind your back: inside {b} the agent shows a confirmation card first, and every MCP tool tells your AI client whether it reads, writes or sends, so the client can ask you. Agents only reach what their key or login may reach.',
    docs: 'Guide for every AI tool',
  },
  jarvis: {
    h2: 'Your AI assistant: voice companion and business developer',
    lead: 'Give it a name, a face and a tone. Then tap Fokus, say “Hey Max” (or whatever you call it) or hold Alt+J: the menus step aside and one prompt answers with live numbers from your data. As business developer, your assistant looks at the whole business – revenue, pipeline, lead flow, retention – ranks what matters by its impact in euros and ends with one to three steps it prepares for you.',
    items: [
      ['Growth briefing in the morning', 'The top three opportunities and risks with their € amount, and one growth idea with a ready draft – only when there is something new. You switch it on.'],
      ['Weekly review on Mondays', 'Revenue, new leads, won deals, win rate and pipeline against the week before.'],
      ['Check-ins and alerts', 'At the times you choose, with quiet hours – and right away when a lead comes in, a message waits too long, a review is bad or a payment fails.'],
      ['Prepares, never presumes', 'Replies, e-mails, tasks and social posts as drafts. Anything that goes out waits for your click – voice never confirms.'],
      ['Talks like a colleague', 'Conversation mode with barge-in, answers spoken while they are written, tasks that keep running in the background.'],
      ["Helps when models don't", 'If a model fails, the next one in the fallback chain answers; if none does, your assistant answers from your numbers.'],
    ],
    demo: {
      label: 'Example',
      you: '“Hey Max, what needs me today?”',
      who: 'Max',
      jarvis: 'An invoice is overdue and a new lead is still waiting for an answer. Shall I send Anna a reminder about her invoice?',
      card: 'Send e-mail to Anna: payment reminder',
      run: 'Run',
      reject: 'Decline',
      note: 'Nothing is sent until you click.',
    },
    fine: "The name is yours to choose – per person, with a default for the team or the whole agency. Your assistant speaks with your own voice provider (Google, kie.ai with ElevenLabs voices, OpenAI and others) or with the browser's voice. The wake word is opt-in per device and uses the browser's own speech recognition (Chrome, Edge, Safari).",
    docs: 'How focus mode and the AI assistant work',
  },
  usp: {
    h2: 'What makes {b} different',
    lead: 'Nine reasons – each one backed by the code in the repository.',
    items: (n) => [
      ['seat', '€0 per seat, on your server', 'Self-hosted is the full product: every feature, unlimited users, contacts and sub-accounts. You pay for a small server, not per person.'],
      ['db', 'One source of truth for people and agents', 'Agents fill and maintain the CRM over MCP and the REST API; everyone works on the same data – with the same permissions, audit log and undo.'],
      ['jarvis', 'An agentic assistant with your name', 'Briefs you in the morning, speaks up when something happens and prepares the next step – you confirm with one click.'],
      ['key', 'Your own Claude or ChatGPT plan', "For your personal chats: Claude through the official Claude Code CLI on your own computer (the bridge), ChatGPT with “Sign in with ChatGPT” on self-hosted installs. Automations, teams and clients use API keys – that is what the providers' rules ask for."],
      ['xr', 'Made for XR headsets and display glasses', 'A spatial mode with 60 px targets for eyes and pinch, 2–4 pages side by side for giant virtual screens, boards and canvases as floating panels in WebXR. Beta.'],
      ['palette', 'Your design, down to the icons', `${n.themes} themes, each light and dark, any accent colour, ${n.iconPacks} icon packs, your logos and your login domain – full white-label for agencies.`],
      ['cap', 'An academy built into the app', `${A.chapters} chapters and more than ${A.tours} module tours that click through the real interface with you, a practice company and a handbook to print.`],
      ['code', '100 % open, 100 % customizable', 'Every feature is in the repository under AGPL-3.0 – no enterprise edition. Add your own modules; connect anything through the REST API, webhooks and MCP.'],
      ['flag', 'German & English, GDPR, e-invoices', 'Consent records, double opt-in, GDPR access and erasure, XRechnung and ZUGFeRD, SEPA and DATEV export – built for businesses in Germany, Austria and Switzerland.'],
    ],
  },
  academy: {
    h2: 'The Academy: learn {b} inside {b}',
    lead: 'Guided tours in the real interface: the tour highlights the field or button, explains it in a sentence or two, says what to click or type, waits until you have done it – and moves on, across pages.',
    stats: [
      [String(A.chapters), 'chapters in the takeover guide'],
      [`${A.tours}+`, 'module tours'],
      [String(A.lessons), 'lessons in the founders’ course'],
    ],
    items: [
      `Guide “Take over the company”: ${A.chapters} chapters, about five hours in all – each chapter on its own and resumable at any time.`,
      `More than ${A.tours} module tours, one for every area, with 5–15 steps each – in ${A.groups} groups from first steps to agency operations.`,
      `Course “Run your company with {b}”: ${A.lessons} lessons for founders, each with a 10-minute task in the real interface.`,
      'A practice company with made-up data where e-mail and SMS are only saved, never sent.',
      'Progress and badges per person, saved on the server – after a reload you are straight back in the running tour.',
      '“Ready in 10 minutes” on the start page, “Learn” in empty views, the “?” on every page – and a handbook to print or save as PDF.',
    ],
    docs: 'All about the Academy (German)',
  },
  designs: {
    h2: 'Make it look like your business',
    lead: 'The look is data, not code: everyone picks their own, the agency sets defaults and locks, and every client can carry its own brand.',
    items: (n) => [
      `${n.themes} themes, each with a matched light and dark variant – a high-contrast one included.`,
      'Any accent colour: hover, focus ring and the text on the accent derive themselves and stay readable.',
      `${n.iconPacks} icon packs, a colour for every menu area, density, font size and a sidebar that folds to icons.`,
      'Your logos for light and dark, a square mark, favicon, app name and login domain – per agency and per client.',
      'Einfach-Modus shows the essentials first, Profi shows everything; you put tiles and cards in your own order, everywhere.',
    ],
    docs: 'Appearance and themes',
  },
  xr: {
    h2: 'Ready for XR headsets and display glasses',
    lead: "Use {b} with eyes and a pinch, with controllers, or on the huge virtual screen of display glasses – in the headset's browser, without an app store.",
    items: [
      'Raum-Modus (spatial mode): 60 px targets, roomy spacing, a larger type scale and a soft glow where you look – on by itself on a recognised headset, or by hand.',
      'Arbeitsfläche (workspace): 2–4 pages side by side – inbox, contact, board, agent – for 21:9 and 32:9 screens and the virtual screens of display glasses.',
      'In XR öffnen (open in XR): a Living Board as floating panels on a curved wall, a canvas as a large plane; grab, move and talk to the board with push-to-talk. Without WebXR it runs as a 3D preview in the browser.',
      "Installable as an app, right from the headset's browser.",
    ],
    devices: 'Recognised automatically: Apple Vision Pro (Safari), Meta Quest 2, 3 and Pro (Quest Browser), Android XR headsets (Chrome), Pico and Wolvic. Xreal, Viture and other display glasses are external screens – switch the Raum-Modus on by hand there.',
    note: 'Beta: tested in the browser and with a simulated WebXR headset, not yet on real hardware. The manual Raum-Modus and the 3D preview always work.',
    docs: 'How XR works',
  },
  oss: {
    h2: 'Open source – and open for contributions',
    lead: 'Every module, every screen and every workflow step is on GitHub under AGPL-3.0, made to be extended. Fix a typo, add a connector, translate the interface or ship a whole module – contributions are welcome.',
    contrib: 'How to contribute (CONTRIBUTING.md)',
    issues: 'Good first issues',
    star: 'Star it on GitHub',
    fine: 'Pull requests need a one-time signature of the CLA – the CLA Assistant asks on your first one. Please report vulnerabilities privately (SECURITY.md).',
  },
  shots: {
    jarvis: 'Focus mode with the AI assistant',
    pipeline: 'Pipeline with deals in every stage',
    inbox: 'Shared inbox with an e-mail conversation',
    workflow: 'Workflow editor with a trigger and steps',
    funnel: 'Website builder with a page preview',
    academy: 'The Academy with its guided tours',
    themes: 'Several {b} designs side by side',
    xr: '{b} in the spatial mode for XR headsets',
  },
  builtWith: 'Built with Claude',
};

export const AGENTIC: Record<Lang, AgenticCopy> = { de: en, en };
