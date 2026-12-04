import type { Catalog } from '../registry';

/** English – the app shell: menu (labels from main.tsx's NAV), top bar, sidebar, bottom bar, command palette, notifications. */
export default {
  // menu entries
  Dashboard: 'Dashboard',
  Boards: 'Boards',


  Projekt: 'Project',
  Konversationen: 'Conversations',

  Kalender: 'Calendar',
  Kontakte: 'Contacts',


  Opportunities: 'Opportunities',


  Zeiterfassung: 'Time tracking',
  Canvas: 'Canvas',
  Wiki: 'Wiki',
  Office: 'Office',
  'Team-Chat': 'Team chat',
  Tickets: 'Tickets',
  Wissensdatenbank: 'Knowledge base',


  Automationen: 'Automations',
  'Social Planner': 'Social Planner',
  'Video-Studio': 'Video studio',
  'KI-Studio': 'AI studio',
  Attribution: 'Attribution',


  'Kommentar-zu-DM': 'Comment to DM',
  'Funnels & Websites': 'Funnels & websites',
  'AI Studio': 'AI Studio',

  Kurse: 'Courses',

  Community: 'Community',


  Mahnwesen: 'Dunning',
  SEPA: 'SEPA',
  'Online-Shop': 'Online store',

  Affiliates: 'Affiliates',


  Bewertungen: 'Reviews',

  'Lager & Einkauf': 'Inventory & purchasing',
  Personal: 'People',


  Apps: 'Apps',


  Papierkorb: 'Trash',
  Einstellungen: 'Settings',
  // menu headings
  Service: 'Service',
  Marketing: 'Marketing',


  // top bar, pages
  'Suchen: Kontakte, Deals…': 'Search: contacts, deals…',
  'Suchen: Kontakte…': 'Search: contacts…',
  'Suchen: Deals…': 'Search: deals…',
  'Kein Zugriff auf diesen Bereich.': 'No access to this area.',
  'Nur für die Agentur.': 'For the agency only.',
  'Wähle links einen Kontakt.': 'Choose a contact on the left.',
  'Wähle links einen Eintrag.': 'Choose an entry on the left.',
  'Seite nicht gefunden.': 'Page not found.',
  Menü: 'Menu',
  'Projekt, Seite oder Claude-Sitzung (Strg+K)': 'Project, page or Claude session (Ctrl+K)',
  Springen: 'Jump',
  'Melde dich an, um eine KI-App mit deinem Konto zu verbinden.': 'Sign in to connect an AI app to your account.',
  // sidebar
  'Seitenleiste erweitern (Strg B)': 'Expand sidebar (Ctrl B)',
  'Seitenleiste verkleinern (Strg B)': 'Collapse sidebar (Ctrl B)',
  Agentur: 'Agency',
  'Sub-Account': 'Sub-account',
  'Ausgeblendete Bereiche wieder verbergen': 'Hide the hidden areas again',
  'Alle Bereiche anzeigen': 'Show all areas',
  'Ausgeblendete verbergen': 'Hide hidden ones',
  'Alle Bereiche anzeigen ({n} ausgeblendet)': 'Show all areas ({n} hidden)',
  'Alle Bereiche anzeigen ({n})': 'Show all areas ({n})',
  Darstellung: 'Appearance',
  'Darstellung anpassen': 'Customise appearance',
  // project switcher, command palette


  Beta: 'Beta',
  Live: 'Live',


  'Projekt wechseln': 'Switch project',
  'Projekt suchen…': 'Search projects…',
  '{deals} Deals · {tasks} Aufgaben': '{deals} deals · {tasks} tasks',
  '{n} neu': '{n} new',
  'Kein Projekt gefunden.': 'No project found.',
  Archivierte: 'Archived',
  'Alle Projekte →': 'All projects →',
  'Projekt öffnen': 'Open project',
  Eingang: 'Inbox',
  Seite: 'Page',
  Favorit: 'Favourite',
  Favoriten: 'Favourites',
  'Zuletzt geöffnet': 'Recently opened',


  'Live-Chat': 'Live chat',
  'KI-Assistent': 'AI assistant',

  Stimme: 'Voice',


  Import: 'Import',
  Team: 'Team',

  Deal: 'Deal',
  'Fokus-Modus mit {name}': 'Focus mode with {name}',
  'Diese Seite aus den Favoriten nehmen': 'Remove this page from favourites',
  'Diese Seite als Favorit anheften': 'Pin this page as a favourite',
  '{name} fragen: „{q}“': 'Ask {name}: “{q}”',
  '{name} aus den Favoriten nehmen': 'Remove {name} from favourites',
  '{name} als Favorit anheften': 'Pin {name} as a favourite',
  'Aus den Favoriten nehmen': 'Remove from favourites',
  'Als Favorit anheften': 'Pin as a favourite',
  'Verlauf – meine letzten Änderungen': 'History – my latest changes',
  'Rückgängig machen': 'Undo',
  'Gelöschtes wiederherstellen': 'Restore deleted items',


  'Springen zu': 'Jump to',
  'Seite, Einstellung, Kontakt, Deal, Projekt – oder frag {name}…': 'Page, setting, contact, deal, project – or ask {name}…',
  '↑↓ auswählen · Enter öffnen · ☆ Favorit · Esc schließen': '↑↓ select · Enter open · ☆ favourite · Esc close',
  // bottom bar
  Start: 'Home',

  Deals: 'Deals',
  Hauptmenü: 'Main menu',
  '{n} ungelesen': '{n} unread',
  'Mehr: ganzes Menü': 'More: full menu',
  Mehr: 'More',
  'Mehr: alle Bereiche ({n})': 'More: all areas ({n})',
  // timer and notifications
  Zeit: 'Time',
  'Timer läuft: {title}': 'Timer running: {title}',
  'Timer stoppen': 'Stop timer',
  '{n} ungelesene Benachrichtigungen': { one: '{n} unread notification', other: '{n} unread notifications' },
  Benachrichtigungen: 'Notifications',
  'Alle gelesen': 'Mark all read',
  'Nichts Neues. Hier erscheinen Erwähnungen, Zuweisungen und Fristen.': 'Nothing new. Mentions, assignments and deadlines show up here.',
  // top-bar buttons of other areas (undo, AI agent, feedback) and the undo toast
  'Rückgängig gemacht': 'Undone',
  Änderung: 'Change',
  Wiederholen: 'Redo',
  Rückgängig: 'Undo',
  'Hinweis schließen': 'Close notice',
  'Verlauf – meine letzten Änderungen ({key}+Z macht die letzte rückgängig)': 'History – my latest changes ({key}+Z undoes the last one)',
  'Verlauf öffnen': 'Open history',
  Verlauf: 'History',
  Strg: 'Ctrl',
  '{name} öffnen ({key}+J)': 'Open {name} ({key}+J)',
  '{name} öffnen': 'Open {name}',
  // the open page from "Mehr" in its fixed slot (theme/Sidebar.tsx)
  '{name} ins Menü heften': 'Pin {name} to the menu',
  'Ins Menü heften': 'Pin to the menu',
  'Feedback: Fehler melden, Wünsche, Was ist neu': "Feedback: report a bug, wishes, what's new",
  'Fehler melden, Wunschliste, Was ist neu (Strg+Umschalt+F)': "Report a bug, wish list, what's new (Ctrl+Shift+F)",
  Feedback: 'Feedback',
  'Fehler melden': 'Report a bug',
  'Etwas klappt nicht?': 'Something not working?',
  'Wunsch einreichen': 'Submit a wish',
  'Idee für eine neue Funktion': 'An idea for a new feature',
  'Frage stellen': 'Ask a question',
  'Das Team antwortet dir': 'The team answers you',
  'Meine Meldungen': 'My reports',
  '{n} offen': '{n} open',
  'Status und Antworten': 'Status and answers',
  Wunschliste: 'Wish list',
  'Abstimmen, was als Nächstes kommt': 'Vote on what comes next',
  'Was ist neu': "What's new",
  'Neue Funktionen und Fehlerbehebungen': 'New features and fixes',
  neu: 'new',
  // demo
  'Demo – Daten werden täglich zurückgesetzt.': 'Demo – data is reset every day.',
  'Alles ist erfunden; E-Mails, SMS, WhatsApp, Social-Posts und Zahlungen werden nur protokolliert, nie verschickt.': 'Everything is made up; emails, SMS, WhatsApp, social posts and payments are only logged, never sent.',
  'Demo – Daten werden täglich zurückgesetzt': 'Demo – data is reset every day',
  'Demo öffnen': 'Open demo',
  'Felder ausfüllen': 'Fill in the fields',
  'Version dieser Installation': 'Version of this installation',
} satisfies Catalog;
