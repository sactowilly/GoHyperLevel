import type { XrDevice } from './detect';

/**
 * How to put HyperLevel on the home screen of each headset (a PWA: its own window, no browser bars, with push notifications where supported).
 * Only what is stable across releases is written down; menu names differ a little between software versions – docs/xr.md.
 */

export interface InstallHint {
  id: XrDevice | 'glasses';
  title: string;
  steps: string[];
}

export const INSTALL_HINTS: InstallHint[] = [
  {
    id: 'visionos',
    title: 'Apple Vision Pro (Safari)',
    steps: ['Open HyperLevel in Safari and sign in.', 'Tap the Share icon → “Add to Home Screen.”', 'The app opens in its own window. Use gaze and pinch to interact; spatial mode turns on automatically.'],
  },
  {
    id: 'quest',
    title: 'Meta Quest (Meta Horizon Browser)',
    steps: ['Open HyperLevel in the browser and sign in.', 'Open the browser menu (⋮) → “Install app.”', 'The app then launches in its own window from the library. Select “Open in XR” on a board to start the immersive view.'],
  },
  {
    id: 'android-xr',
    title: 'Android XR (Chrome)',
    steps: ['Open HyperLevel in Chrome and sign in.', 'Open the menu (⋮) → “Install app” or “Add to Home screen.”', 'The app opens in a window in your space; “Open in XR” uses WebXR.'],
  },
  {
    id: 'glasses',
    title: 'Display-Brillen (Xreal, Viture …)',
    steps: ['The glasses work like a large external display: use HyperLevel as usual on your phone, Mac, or PC.', 'For 21:9 and 32:9 displays, open Workspace to place your inbox, a contact, a board, and the agent side by side.', 'Turn on spatial mode under Settings → Appearance when using a phone trackpad or mouse from a distance.'],
  },
];

export const hintFor = (device: XrDevice | null) => INSTALL_HINTS.find((h) => h.id === (device === 'pico' || device === 'wolvic' ? 'quest' : device)) ?? null;
