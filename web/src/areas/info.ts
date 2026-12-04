import type { IconName } from '../icons';

/**
 * What each menu area is for, in one line (the "Mehr" panel and the command palette show it), extra search words, and the
 * quick actions the palette and the Start page offer. German message ids of the `simple` catalog (web/src/i18n/en/simple.ts).
 * A quick action's `to` ends in `?new=1`: the page opens and its primary action starts (PageHead in ui.tsx).
 */

export const AREA_DESC: Record<string, string> = {
  agency: "All companies and clients, templates, domains and white label",
  dashboard: "Key figures and next steps at a glance",
  boards: "Build your own overviews from tiles",
  workspace: "Several pages side by side on large screens",
  reports: "Analytics, custom reports and schedules",
  project: "Profile, status and links of this company",
  conversations: "Email, SMS, chat and messengers in one inbox",
  calls: "Phone calls, call log, dialer and scripts",
  calendars: "Appointments, booking pages and availability",
  contacts: "All contacts with history, tags and fields",
  companies: "Companies with their contacts and deals",
  objects: "Your own records such as projects, contracts or vehicles",
  opportunities: "Deals in pipelines from the first call to the close",
  sales: "Quotes, sequences, quotas and leaderboard",
  tasks: "My tasks and reminders",
  pm: "Projects with tasks, board, Gantt and workload",
  time: "Track and bill working time",
  canvas: "Whiteboards and designs",
  wiki: "The team's knowledge and how-tos",
  office: "Documents, spreadsheets, presentations and PDF",
  'team-chat': "Chat with the team in channels",
  tickets: "Support requests with owners and deadlines",
  'help-center': "Help articles for customers",
  surveys: "Surveys and customer satisfaction",
  campaigns: "Email campaigns, templates and deliverability",
  workflows: "Automate processes: when this happens, do that",
  social: "Schedule social media posts",
  'video-studio': "Edit and caption videos",
  'ki-studio': "Create images and texts with AI",
  'ai-studio': "Build and publish apps and websites in a chat with AI",
  attribution: "Where your leads come from",
  ads: "Manage ads and audiences",
  'lead-scoring': "Score interested contacts",
  webinars: "Webinars with registration and reminders",
  'comment-dm': "Answer comments automatically by direct message",
  funnels: "Build websites, landing pages and sales pages",
  forms: "Forms and surveys for enquiries",
  courses: "Online courses with lessons and a members' area",
  quizzes: "Quizzes and certificates for students",
  community: "Groups, posts and events for your members",
  invoices: "Invoices, quotes and credit notes",
  contracts: "Get contracts signed digitally",
  products: "Services and prices",
  'payment-plans': "Let customers pay in instalments",
  dunning: "Payment reminders and dunning",
  sepa: "Collect direct debits",
  affiliates: "Partners refer customers and earn commission",
  calc: "Works out what pays off",
  profit: "What projects and clients really earn",
  reviews: "Collect and answer reviews",
  accounting: "Receipts, bookings and reports",
  inventory: "Stock and purchasing",
  personal: "Employees, absences and documents",
  agents: "AI agents for chat and phone",
  werkstatt: "Build your own extensions",
  marktplatz: "Install extensions",
  apps: "Connect other apps",
  umzug: "Bring over data from GoHighLevel, HubSpot & co.",
  academy: "Tours and how-tos for every area",
  trash: "Restore deleted items",
  settings: "Company, channels, team and appearance",
};

/** Extra words the palette and the "Mehr" search match (English names, synonyms). */
/** A small pill next to the menu label (message id of the shell and simple catalogs). */
export const AREA_BADGE: Record<string, string> = { 'ai-studio': 'Beta' };

export const AREA_KEYWORDS: Record<string, string> = {
  'ai-studio': 'App-Builder Lovable Bolt Vibe-Coding React Website KI Claude OpenAI OpenRouter BYOK veröffentlichen', // i18n-ignore
  opportunities: 'Opportunities Pipeline Verkaufschancen', // i18n-ignore
  conversations: 'Posteingang Inbox Nachrichten', // i18n-ignore
  funnels: 'Website Landingpage Seiten', // i18n-ignore
  workflows: 'Automation Workflow', // i18n-ignore
  invoices: 'Angebot Gutschrift Rechnung', // i18n-ignore
  pm: 'Projektplanung Gantt', // i18n-ignore
  project: 'Projekt Firma', // i18n-ignore
  social: 'Social Planner Instagram Facebook LinkedIn', // i18n-ignore
  umzug: 'Import Migration', // i18n-ignore
  'help-center': 'Knowledge Base FAQ', // i18n-ignore
  attribution: 'Lead-Herkunft UTM', // i18n-ignore
  affiliates: 'Partnerprogramm', // i18n-ignore
};

export interface QuickAction {
  id: string;
  label: string;
  icon: IconName;
  /** The menu area (permission and hidden state come from there). */
  area: string;
  to: string;
}

export const QUICK_ACTIONS: QuickAction[] = [
  { id: 'contact', label: "Add contact", icon: 'contact', area: 'contacts', to: 'contacts?new=1' },
  { id: 'message', label: "New message", icon: 'send', area: 'conversations', to: 'conversations?new=1' },
  { id: 'appointment', label: "Add appointment", icon: 'calendars', area: 'calendars', to: 'calendars?new=1' },
  { id: 'deal', label: "Add deal", icon: 'deal', area: 'opportunities', to: 'opportunities?new=1' },
  { id: 'invoice', label: "Write invoice", icon: 'invoices', area: 'invoices', to: 'invoices?new=1' },
  { id: 'task', label: 'Aufgabe anlegen', icon: 'tasks', area: 'tasks', to: 'tasks?new=1' },
  { id: 'form', label: "Build form", icon: 'forms', area: 'forms', to: 'forms?new=1' },
  { id: 'funnel', label: "Build website or funnel", icon: 'funnels', area: 'funnels', to: 'funnels?new=1' },
  { id: 'campaign', label: "Write email campaign", icon: 'campaigns', area: 'campaigns', to: 'campaigns?new=1' },
  { id: 'workflow', label: "Build automation", icon: 'workflows', area: 'workflows', to: 'workflows?new=1' },
  { id: 'course', label: 'Kurs anlegen', icon: 'courses', area: 'courses', to: 'courses?new=1' },
];
