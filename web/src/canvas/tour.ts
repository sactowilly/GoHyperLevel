import type { Tour } from '../tour/types';

/** Academy tour: the Canvas (boards, tools, live CRM cards, AI drawing, sharing and export). */
export const CANVAS_TOURS: Tour[] = [
  {
    id: 'canvas',
    title: "Canvas: draw, plan, design",
    summary: "Infinite boards with shapes, arrows, notes and designs – with live cards from the CRM, AI drawing and working together.",
    icon: 'canvas',
    group: 'marketing',
    perm: 'canvas',
    minutes: 8,
    routes: ['canvas'],
    practice: true,
    keywords: 'canvas whiteboard zeichnen design mindmap flussdiagramm board miro excalidraw figma skizze wireframe notiz agent ki',
    learned: ['Create a board from scratch, a template, or an AI drawing', 'Draw, attach arrows to shapes, and use frames for layouts', 'Add live CRM cards to boards and turn notes into tasks', 'Collaborate, comment, export, and share boards'],
    docs: { label: 'Canvas', file: 'canvas' },
    steps: [
      { title: 'Canvas', route: 'canvas', target: 'page-head', text: 'Infinite boards for drawing, planning, and designing: keep ideas, workflows, drafts, and live CRM data in one place. Each board belongs to this sub-account.' },
      { title: 'Draw with AI', target: 'canvas-ai-new', text: 'Describe what you need in one sentence, such as “a customer journey for our online course.” AI creates a board with a flowchart, mind map, or wireframe.' },
      { title: 'New board', target: 'canvas-new', kind: 'click', text: 'Start from scratch or choose a template such as a mind map, flowchart, SWOT, Kanban board, wireframe, or social post.', do: 'Click **New board**.' },
      { title: 'Name and template', target: 'canvas-new-name', kind: 'fill', text: 'Name your board. Choose a template below, then set who on the project can view or edit it.', do: 'Enter a name, such as “Fall campaign”.', demo: { fill: 'Fall campaign (demo)' } },
      { title: 'Create', target: 'canvas-new-create', kind: 'wait', wait: { appear: 'canvas-tools' }, text: 'Create a board to open its infinite workspace.', do: 'Click **Create board**.' },
      { title: 'The workspace', target: 'canvas-stage', placement: 'top', text: 'Use the mouse wheel or two fingers to pan. Use Ctrl + mouse wheel or pinch to zoom. Hold Space and drag to pan. Double-click to add text; right-click to open the menu.' },
      { title: 'Tools', target: 'canvas-tools', text: 'Select, draw shapes and arrows, use the pen, add text, notes, frames, images, icons, tables, and charts. Arrows stay attached to shapes as you move them. Press **?** to see all shortcuts.' },
      { title: "Templates", target: 'canvas-tool-templates', text: 'Choose from ready-made starting points: mind map, flowchart, customer journey, funnel plan, sales process, org chart, SWOT, Kanban, wireframe kit, and social post layouts.' },
      { title: 'Live CRM cards', target: 'canvas-tool-crm', text: 'Add contacts, companies, deals, tasks, tickets, appointments, reports, and pipelines as cards that always show current data. Double-click a card to open its record.' },
      { title: 'AI drawing', target: 'canvas-ai', text: 'Create charts, mind maps, and wireframes from a description. With a selection, ask AI to **Explain selection**, **Turn into tasks**, or **Tidy layout**.' },
      { title: 'Style and convert', target: 'canvas-inspector', text: 'Set colors, lines, fonts, and corners, or switch to a hand-drawn look. Turn a note into a CRM task or deal with one click.' },
      { title: 'Collaborate', target: 'canvas-people', text: 'See who is on the board and follow their cursor. AI agents, including HyperLevel Agent, Claude, and ChatGPT, can draw with their own labeled cursors.' },
      { title: 'Export and reuse', target: 'canvas-export', text: 'Export the whole board, a selection, or a frame as PNG, SVG, or PDF. Reuse an image in a social post, email draft, or funnel.' },
      { title: 'Share', target: 'canvas-share', text: 'Give access to your team or individuals, or create a public view-only link with no live data. Revoke the link at any time.' },
      { title: 'Version history', target: 'canvas-history', text: 'Boards save versions automatically. Create a version or restore an earlier one; the current state is saved first.' },
    ],
  },
];
