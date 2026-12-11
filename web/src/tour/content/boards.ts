import type { Tour } from '../types';

/** Living Boards: workspaces put together from widgets – by dragging or by telling the board what you want. */
export const BOARD_TOURS: Tour[] = [
  {
    id: 'boards',
    title: "Living Boards: your workspace, the way you want it",
    summary: "Put together your own start page from building blocks – by dragging, or by telling the board what you want to see – with history and undo.",
    icon: 'boards',
    group: 'crm',
    perm: 'dashboard',
    minutes: 7,
    routes: ['boards'],
    keywords: 'board boards living dashboard home page workspace widget building block tile metric chart pipeline calendar note prompt voice speak template marketplace history undo team',
    learned: ['Create a board from scratch or a template and choose who can see it', 'Move, resize, add, and configure widgets, including with the keyboard', 'Tell the board what to show by text or voice and review the change', 'Undo changes in history and share a board as a template'],
    docs: { label: 'Living Boards', file: 'living-boards' },
    steps: [
      { title: 'Boards', route: 'boards', target: 'nav-boards', text: 'A board is a workspace you build from components such as metrics, lists, pipelines, calendars, and notes. It keeps the information that matters to you in one place.' },
      { title: 'New board', target: 'board-new', text: 'Start with a blank board or a ready-made option: solo dashboard, sales, agency overview, service, or projects. Choose whether it is private or shared with your team.' },
      { title: 'Templates', target: 'tab-vorlagen', text: 'Browse starter templates, your own templates, and boards published to the marketplace. A template contains only layout and settings, never data.' },
      { title: 'Open a board', target: 'board-card', kind: 'wait', wait: { appear: 'board-page' }, optional: true, missing: 'Create a board with “New board” first, then continue here.', do: 'Click a board.', text: 'Each card shows a board preview. Select one to open it.' },
      { title: 'Customize', target: 'board-edit', kind: 'click', optional: true, missing: 'Open a board and select “Customize” in the upper-right corner.', do: 'Click **Customize**.', text: 'In customize mode, every card has a handle, a resize corner, and settings. Changes are saved immediately and can be undone.' },
      { title: 'Move and resize', target: 'board-grid', optional: true, text: 'Drag a card by its handle. Drag the lower-right corner to resize it; other cards move to make room. With a keyboard, select the handle, press Space, use the arrow keys, then press Space again. On mobile, use the arrows to reorder.' },
      { title: 'Add a widget', target: 'board-add', optional: true, text: 'Search and filter the picker by topic. If a component is missing, ask the workshop to build one.' },
      { title: 'Widget settings', target: 'board-widget-settings', optional: true, text: 'Select the gear to open settings for the title, metric, filters, and date range. Every widget uses the permissions of the person viewing the board.' },
      { title: 'Tell the board what you want', target: 'board-prompt', optional: true, text: 'Type or say what you want to see, such as “Show open quotes next to the calendar.” The board checks the request and previews changes before applying them.' },
      { title: 'History and undo', target: 'board-history-btn', optional: true, text: 'Every change creates a version, including changes from prompts or the agent. Review who changed what and when, then restore any version.' },
      { title: 'Board settings', target: 'board-config', optional: true, text: 'Set the name and appearance, choose who can view or edit the board, set it as the home page, duplicate it, or save it as a template or publish it to the marketplace.' },
      { title: 'Collaborate in real time', text: 'See changes from teammates and the agent as they happen, with a note describing each change. The team can work on the same board without reloading.' },
    ],
  },
];
