import type { Tour } from '../types';

/** XR: spatial mode, workspace, boards and canvas in a headset. */
export const XR_TOURS: Tour[] = [
  {
    id: 'xr',
    title: "Spatial mode and XR: working with gaze, pinch and headset",
    summary: "Large targets for Vision Pro, Quest and Android XR, four pages side by side on the headset's giant screen – and boards as floating panels in the room.",
    icon: 'glasses',
    group: 'settings',
    minutes: 5,
    routes: ['settings/appearance', 'workspace'],
    keywords: 'xr vr ar spatial mode headset glasses vision pro quest android xreal viture ultrawide workspace panels webxr 3d gaze pinch controller voice board canvas',
    learned: ['Enable spatial mode for gaze and pinch or let the device detect it automatically', 'Use the workspace to view the inbox, contact, board and agent side by side', 'Open a board or canvas in XR as floating panels and use voice to tell the board what to show'],
    docs: { label: 'XR: Spatial mode, workspace and boards in a headset', file: 'xr' },
    steps: [
      { title: 'Spatial mode', route: 'settings/appearance', target: 'appearance-spatial', text: 'For headsets and glasses: targets are at least 60 px, text is larger, buttons glow softly when you look at them, and every control works without hover. Glass-like surfaces remain readable (AA contrast).' },
      { title: 'Automatic or manual', target: 'spatial-auto', text: '“Automatic” enables spatial mode when an XR device is detected (Apple Vision Pro, Meta Quest, Android XR). Choose “On” to use it with display glasses or a remote phone touchpad too.' },
      { title: 'Open the workspace', target: 'appearance-workspace', text: 'For 21:9 and 32:9 displays, such as Xreal or Viture: view two to four pages side by side. The button opens it directly; you can also find it under “Workspace” in the menu.' },
      { title: 'Pages side by side', route: 'workspace', target: 'ws-panels', text: 'The default panels are Inbox | Contact | Board | AI agent. Each panel is a real app page; use its title to choose another. Below 1000 px wide, pages appear one at a time as usual.' },
      { title: 'Panel count and width', target: 'ws-count', text: 'Choose two, three or four panels. Drag the dividers or move them with the arrow keys (Shift for larger steps, double-click to make them equal width). Your layout is saved.' },
      { title: 'Link the selection', target: 'ws-sync', text: 'Select a conversation or deal to show its contact immediately in the Contact panel. Links open in a panel that already contains that type of page.' },
      { title: 'Open in XR', route: 'boards', target: 'xr-open', optional: true, missing: 'Open a board or canvas. “Open in XR” appears at the top (without WebXR, it says “3D preview”).', text: 'Board widgets float on panels arranged around you; a canvas appears as a large surface in the room. Grab and move panels with controllers or your hand. Your layout is saved.' },
      { title: 'Speak in the headset', text: 'Hold “Speak” in the headset and say, for example, “Show me the open quotes.” Your request is sent to the board as if typed. Review changes with “Apply”; voice alone never confirms them. Allow microphone access on the page first.' },
      { title: "Install app", text: 'On Quest, Vision Pro and Android XR, the installed {brand} app opens in its own window without browser controls. Device-specific steps are in the “Spatial mode” card under “Install the app on your headset.”' },
    ],
  },
];
