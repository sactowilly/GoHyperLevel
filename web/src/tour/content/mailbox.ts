import type { Tour } from '../types';

/** Native mailboxes: Gmail and Outlook / Microsoft 365 over their official APIs. */
export const MAILBOX_TOURS: Tour[] = [
  {
    id: 'mailbox-sync',
    title: "Connecting a mailbox: Gmail & Outlook",
    summary: "Connect Gmail or Outlook directly: e-mails in the inbox, reply from HyperLevel in the same thread, archive, labels, drafts and scheduled sending.",
    icon: 'email',
    group: 'settings',
    perm: 'settings',
    minutes: 5,
    routes: ['settings/messaging'],
    keywords: 'mailbox Gmail Outlook Microsoft 365 Google Mail connect OAuth IMAP SMTP inbox archive label draft thread reply shared mailbox push',
    learned: ['Connect Gmail or Outlook without a password', 'Choose which folders or labels to sync and for how many days', 'Filter the inbox by mailbox, archive, label, and reply in a thread', 'Send workflow emails through the mailbox and set up push'],
    docs: { label: 'Mailbox sync', file: 'mailbox-sync' },
    steps: [
      { title: 'Connect a mailbox', route: 'settings/messaging', target: 'mailbox-card', text: 'Connect Gmail or Outlook through the official APIs. No IMAP password or SMTP is needed. An administrator must configure the Google or Microsoft app first.' },
      { title: 'Choose a provider', target: 'mailbox-provider', text: 'Choose Gmail / Google Workspace or Outlook / Microsoft 365. For Outlook, you can also enter a shared mailbox your account can access.' },
      { title: 'Who can access it?', target: 'mailbox-connect', text: 'A sub-account mailbox is shared with the whole team. A personal mailbox is only for you. Rules determine which sub-account receives each message. Permissions can allow full access, read-only, or send-only.' },
      { title: 'Connected mailboxes', target: 'mailbox-list', optional: true, missing: 'No mailboxes are connected yet. After connecting one, it appears here with its status, last sync, and push settings.', text: 'Review status, last sync, and message count. The first import runs in the background. “Sync now” starts a sync; “Reconnect” appears if access was revoked.' },
      { title: 'Mailbox settings', target: 'mailbox-edit', optional: true, missing: 'Settings are available after you connect a mailbox.', text: 'Set the name, signature, sync period, folders and labels, sender filters, and, for personal mailboxes, rules that route messages to sub-accounts.' },
      { title: 'Sync period', target: 'mailbox-window', optional: true, missing: 'Open “Settings” for a mailbox first.', text: 'Choose how many days to import the first time (30–365). After that, HyperLevel syncs only changes, using history for Gmail and delta queries for Outlook.' },
      { title: 'Folders and labels', target: 'mailbox-folders', optional: true, missing: 'Open “Settings” for a mailbox first.', text: 'Choose which Gmail labels or Outlook folders to sync. The default is Inbox, Sent, and Drafts. Spam and Trash are never added to the CRM.' },
      { title: 'Track opens and clicks', target: 'mailbox-tracking', optional: true, missing: 'Open “Settings” for a mailbox first.', text: 'Off by default: personal one-to-one messages are not tracked. If enabled, HyperLevel emails use a tracking pixel and redirected links, which may require recipient consent. Apple Mail, image proxies, and security scanners are detected and excluded from open and click counts.' },
      { title: 'Send sub-account email through it', target: 'mailbox-transport', optional: true, missing: 'Select “Connected mailbox” as the email provider above.', text: 'Automations, campaigns, and inbox messages can also be sent through the “Connected mailbox” provider and appear in its Sent folder.' },
      { title: 'Filter the inbox', route: 'conversations', target: 'inbox-mailbox', optional: true, missing: 'The filter appears after you connect a mailbox.', perm: 'conversations', text: 'Choose a mailbox and folder (Inbox, Archive, Sent, or Drafts). Folder and label badges show where each conversation is stored.' },
      { title: 'Archive, labels, and replies', target: 'inbox-mail-actions', optional: true, missing: 'Open a conversation that contains a mailbox message.', perm: 'conversations', text: 'Archive and labels sync both ways, as do read status and stars. “Reply from mailbox” sends in the same thread with the signature and supports attachments, drafts, and scheduled sending.' },
      { title: 'Push in seconds', route: 'agency/integrations/setup', target: 'mailbox-agency', admin: true, optional: true, missing: 'Find the push card under Agency → Integrations → Setup.', text: 'Without push, HyperLevel checks for new mail every three minutes. A Pub/Sub topic (Gmail) or public HTTPS address (Outlook) delivers new mail in seconds.' },
    ],
  },
];
