import { type NavLike, IOS_PUSH_MIN, atLeast, iosVersion, isIosDevice } from './platform';

/**
 * Where a person is on the way to push messages on this device – pure, so the iPhone/iPad rules are tested
 * (tests/ios-logic.test.ts). On iOS push exists only in the app installed on the home screen (iOS/iPadOS 16.4+), and the
 * permission may only be asked from a tap – so the settings page shows an explicit button for the step that is next.
 */

export type PushStep = 'needs-install' | 'ios-too-old' | 'unsupported' | 'blocked' | 'ready' | 'reconnect' | 'on';

export interface PushEnv {
  nav: NavLike;
  standalone: boolean;
  /** serviceWorker + PushManager + Notification exist. */
  hasPushApi: boolean;
  permission: NotificationPermission | 'unsupported';
  /** This device has a subscription the server knows. */
  subscribed: boolean;
}

export function pushStep(e: PushEnv): PushStep {
  const ios = isIosDevice(e.nav);
  // iOS Safari in a tab has no PushManager at all: that is "install first", not "unsupported".
  if (ios && !e.standalone) return 'needs-install';
  if (ios && !atLeast(iosVersion(e.nav), IOS_PUSH_MIN[0], IOS_PUSH_MIN[1])) return 'ios-too-old';
  if (!e.hasPushApi) return 'unsupported';
  if (e.permission === 'denied') return 'blocked';
  if (e.subscribed) return 'on';
  return e.permission === 'granted' ? 'reconnect' : 'ready';
}

export interface PushCopy {
  title: string;
  text: string;
  /** Label of the button for this step ('' = no button). */
  button: string;
}

export function pushCopy(step: PushStep, ios: boolean): PushCopy {
  switch (step) {
    case 'needs-install':
      return { title: "Add to the home screen first", text: "iPhone and iPad only send notifications to apps on the home screen: Share → “Add to Home Screen”, open the app from there and tap “Turn on notifications” here.", button: '' };
    case 'ios-too-old':
      return { title: "This needs iOS 16.4 or newer", text: "iPhone and iPad have notifications for web apps from iOS/iPadOS 16.4. The app works without them too – you then see messages when you open it.", button: '' };
    case 'unsupported':
      return { title: "This browser cannot do that", text: "This browser does not support push notifications. Chrome, Edge, Firefox and Safari (installed) do.", button: '' };
    case 'blocked':
      return {
        title: "Notifications are blocked",
        text: ios ? "Open the iOS settings → Notifications → this app and allow notifications. Then open this page again." : "Allow notifications in the browser's site settings (the lock icon next to the address).",
        button: '',
      };
    case 'ready':
      return { title: "Turn on notifications", text: "New messages, tasks and payments show up on this device – even when the app is closed. A number on the app icon shows what is unread.", button: "Turn on notifications" };
    case 'reconnect':
      return { title: "Reconnect the device", text: "Notifications are allowed, but this device is not (or no longer) registered with HyperLevel – that happens after an iOS update or when you signed in with another account.", button: "Connect device" };
    case 'on':
      return { title: "Notifications are on", text: "This device gets notifications. “Send a test” shows what they look like.", button: '' };
  }
}
