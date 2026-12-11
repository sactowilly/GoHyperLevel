/**
 * Launch landing page: all visible copy is English. `Copy` is one interface, so missing text
 * text is a type error – the landing page's own translation check. `{b}` is the product name (agency branding, see
 * modules/landing.ts). Claims here must be backed by the code or a dated source (docs/landing.md lists them).
 */

export type Lang = 'de' | 'en';

export interface Copy {
  lang: Lang;
  locale: string;
  title: string;
  description: string;
  nav: { agents: string; why: string; features: string; academy: string; calc: string; compare: string; pricing: string; faq: string; switchLang: string; switchLangLabel: string; login: string };
  /** `h1` leads into the `rotate` words (one at a time, in the accent colour); `h1Tail`, who it is for, is a smaller line below. */
  hero: { eyebrow: string; h1: string; rotate: string[]; h1Tail: string; sub: string; subStrong: string; badges: string[]; ctaDemo: string; ctaSelf: string; ctaCloud: string; star: string; starCount: (n: string) => string; mockLabel: string };
  ai: { h2: string; lead: string; items: [string, string][]; tools: (n: string) => string; toolsNote: string; snippetLabel: string; snippetNote: string; docs: string };
  proof: { title: string; tools: string; triggers: string; actions: string; integrations: string; tests: string; note: string };
  calc: {
    h2: string;
    lead: string;
    modes: string;
    modeMix: string;
    modeHl: string;
    mixLead: string;
    mixTools: string;
    mixPerSeat: string;
    resultMix: (eur: string, n: number) => string;
    mixFoot: (date: string, rate: string) => string;
    plan: string;
    plans: { starter: string; unlimited: string; pro: string };
    subs: string;
    wlApp: string;
    wlAppHint: string;
    hosting: string;
    self: string;
    cloud: string;
    submit: string;
    resultHl: (usd: string, plan: string) => string;
    resultUs: (what: string) => string;
    save: (eur: string) => string;
    bumped: string;
    saasSelf: string;
    ourPlan: { self: string; solo: string; team: string; agency: string };
    perMonth: string;
    perYear: string;
    share: string;
    shareText: (eur: string) => string;
    foot: (date: string, rate: string) => string;
  };
  /** The automation card names the live counts of workflow triggers and actions. */
  features: { h2: string; lead: string; items: (n: { triggers: string; actions: string }) => [string, string][]; more: string };
  dach: { h2: string; lead: string; items: [string, string][] };
  move: { h2: string; lead: string; steps: [string, string][]; note: string };
  vsHl: { h2: string; lead: string; colFeature: string; colHl: string; colUs: string; rows: [string, string, string][]; foot: (date: string) => string; appNote: string };
  hlPage: { title: string; description: string; h1: string; lead: string; message: string; messageNote: string; factsH2: string; facts: string[]; importH2: string; cta: string };
  disclaimer: (date: string) => string;
  matrix: { h2: string; lead: string; all: string; asOf: (d: string) => string; sources: string; yes: string; partial: string; no: string; addon: string; unlisted: string; from: string; empty: string; vendorCol: string; pageTitle: string; pageLead: string; priceRow: string; ourPrice: string; priceNote: string; notes: string; more: string; hlMore: string; whyH2: string; whyLead: string };
  choose: { h2: string; lead: string; cloud: { title: string; price: string; items: string[]; verdict: string }; self: { title: string; price: string; items: string[]; verdict: string }; switch: string };
  stack: { h2: string; lead: string; colFeature: string; colReplaces: string; colPrice: string; included: string; partial: string; unique: string; from: string; total: string; totalUs: string; totalUsNote: string; totalCloud: string; perMonth: string; noPrice: string; onRequest: string; about: string; cheapest: string; fullOnly: (rows: number, eur: string) => string; notCounted: string; usage: string; foot: (date: string, priced: number, rows: number) => string; noConversion: string; converted: (rate: string, source: string) => string };
  pricing: {
    h2: string;
    lead: string;
    self: { name: string; price: string; tag: string; items: string[]; cta: string };
    solo: { name: string; tag: string; items: string[] };
    team: { name: string; tag: string; items: string[] };
    agency: { name: string; tag: string; badge: string; items: string[] };
    perMonth: string;
    yearly: (eur: string) => string;
    vat: string;
    allFeatures: string;
    ctaCloud: string;
  };
  wl: { h2: string; lead: string; items: [string, string][]; saas: string; appsLink: string };
  apps: {
    h2: string;
    lead: string;
    android: { title: string; sub: (v: string, mb: string) => string; subNone: string; button: string; sha: string; qr: string; steps: string[]; firstStart: string; none: string };
    ios: { title: string; sub: string; button: string; qr: string; steps: string[]; works: string; worksItems: string[]; note: string };
    xr: { title: string; sub: string; text: string; more: string; docs: string };
    agency: string;
  };
  install: { h2: string; lead: string; copy: string; copied: string; github: string; docs: string; note: string };
  faq: { h2: string; items: [string, string][] };
  foot: { imprint: string; privacy: string; source: string; robot: string; madeIn: string; noTracking: string };
}

const en: Copy = {
  lang: 'en',
  locale: 'en-GB',
  title: '{b} – the free, open-source growth OS: CRM, funnels, automations and AI agents',
  description: 'The free, open-source growth OS for agentic solopreneurs, agencies, small businesses and startups: CRM, funnels, inbox, automations and an AI business developer. Free to self-host (AGPL), cloud from €49.99 a month – no per-seat fee.',
  nav: { agents: 'Agents', why: 'Why {b}', features: 'Features', academy: 'Academy', calc: 'Calculator', compare: 'Compare', pricing: 'Pricing', faq: 'FAQ', switchLang: 'EN', switchLangLabel: 'English version', login: 'Sign in' },
  hero: {
    eyebrow: 'Open source · Self-host free · Cloud from €49.99',
    h1: 'Your platform for',
    rotate: ['AI agents', 'sales & CRM', 'funnels & websites', 'email marketing', 'online courses', 'bookings', 'invoicing'],
    h1Tail: 'for agentic solopreneurs, agencies, small businesses & startups',
    sub: 'Your AI agents read your numbers in the morning, spot the deal you forgot and prepare the follow-up – you confirm with one click. CRM, funnels, inbox, automations, courses and invoices in one app that every AI agent can work with.',
    subStrong: 'One single source of truth – yours.',
    badges: ['Open source (AGPL)', 'Plug in your agent or AIOS via MCP & REST', 'Your Claude or ChatGPT plan for your own chats', 'Hosted in Frankfurt', 'GDPR'],
    ctaDemo: 'Try the live demo',
    ctaSelf: 'Self-host in 1 command',
    ctaCloud: 'Start in the cloud',
    star: 'on GitHub',
    starCount: (n) => `${n} ${n === '1' ? 'star' : 'stars'} · public since Nov 1, 2026`,
    mockLabel: 'Real screens from the demo',
  },
  ai: {
    h2: 'Built for AI agents',
    lead: 'The built-in agent, your own agents and every MCP client work with the same tools – with the same permissions and the same audit log as a person.',
    items: [
      ['HyperLevel Agent on every page', 'Ctrl/⌘+J: finds, summarises, creates and updates with your rights. Every step as a card with undo; it asks before it sends, deletes or pays.'],
      ['Your own AI co-workers', 'Role, instructions, tools, knowledge, schedules and inbox auto-replies – or describe the agent and let AI build it as a draft.'],
      ['MCP server built in', 'One endpoint, /mcp, with OAuth 2.1 (PKCE) or API keys – for Claude, ChatGPT, Codex, Cursor, Hermes and any other MCP client.'],
      ['AI steps in every workflow', 'Classify, extract, summarise, translate, detect sentiment, run an agent, generate images, video and speech.'],
      ['A voice agent on the phone', 'Answers calls and makes them (over Twilio), qualifies and books appointments – speaking with your own voice provider.'],
      ['Drafts, not surprises', 'Reply drafts for e-mail, SMS and WhatsApp wait in the inbox – you check them and send with one click.'],
      ['Any model, with a fallback chain', 'Bring your own key for any model (BYOK). If one fails, the agent retries and then moves on to the next model.'],
      ['Your ChatGPT or Claude plan', 'For your own chats: Claude Code on your computer through the bridge, or “Sign in with ChatGPT” on self-hosted installs. Automations use API keys.'],
    ],
    tools: (n) => `${n} MCP tools`,
    toolsNote: 'Counted live. Every tool goes through the regular REST API – permissions, validation and the audit log apply unchanged.',
    snippetLabel: 'Connect Codex or Claude Code',
    snippetNote: 'From the docs (docs/ai-tools.md). Without a key, both sign in via OAuth.',
    docs: 'Guide for every AI tool',
  },
  proof: { title: 'Counted, not claimed', tools: 'MCP tools', triggers: 'workflow triggers', actions: 'workflow actions', integrations: 'integrations', tests: 'automated tests', note: 'Counted in the running code; the tests in the repository at build time.' },
  calc: {
    h2: 'How much do you save?',
    lead: 'The link keeps your result – share it.',
    modes: 'Compare with',
    modeMix: 'Typical tool mix',
    modeHl: 'Coming from HighLevel',
    mixLead: 'Which tools do you pay for today?',
    mixTools: 'Your tools',
    mixPerSeat: 'Prices for one user, monthly; some tools charge for every further user.',
    resultMix: (eur, n) => `Your ${n} tools: about ${eur} a month`,
    mixFoot: (date, rate) => `Entry prices per the vendors' websites, as of ${date}; dollar prices converted at the ECB reference rate (€1 = $${rate}).`,
    plan: 'Your HighLevel plan',
    plans: { starter: 'Starter · $97 (3 sub-accounts)', unlimited: 'Unlimited · $297 (unlimited sub-accounts)', pro: 'Agency Pro · $497 (SaaS mode)' },
    subs: 'Sub-accounts',
    wlApp: 'White-label mobile app',
    wlAppHint: '$497 a month extra at HighLevel',
    hosting: 'How you use {b}',
    self: 'Self-hosted',
    cloud: 'Cloud',
    submit: 'Calculate',
    resultHl: (usd, plan) => `HighLevel ${plan}: ${usd} a month`,
    resultUs: (what) => `{b}: ${what}`,
    save: (eur) => `You save ${eur} a year.`,
    bumped: 'Starter has 3 sub-accounts only – calculated with Unlimited.',
    saasSelf: 'SaaS mode (reselling with your own plans) is part of self-hosting, not of the cloud – calculated with $0.',
    ourPlan: { self: 'self-hosted $0', solo: 'Cloud Solo', team: 'Cloud Team & Company', agency: 'Cloud Agency' },
    perMonth: 'a month',
    perYear: 'a year',
    share: 'Share the result',
    shareText: (eur) => `I save ${eur} a year with {b} instead of HighLevel – open source, free to self-host.`,
    foot: (date, rate) => `HighLevel list prices of ${date} (gohighlevel.com/pricing), monthly; converted at the ECB reference rate of ${date} (€1 = $${rate}). Self-hosted you pay for your server (usually €5–15 a month), no licence.`,
  },
  features: {
    h2: 'Everything you otherwise pay five subscriptions for',
    lead: 'One Node app, one SQLite file, unlimited sub-accounts.',
    items: (n) => [
      ['CRM & smart lists', 'Contacts, companies, deals, custom objects, lead scoring and saved lists with your own columns – private or shared.'],
      ['Unified inbox', 'E-mail, SMS, WhatsApp, Messenger, Instagram, live chat and calls in one list – with team assignment and AI drafts.'],
      ['Funnels & websites', 'Builder with templates, blog, A/B tests, SEO and accessibility checks – or describe the page and let AI draft it.'],
      ['Automations', `${n.triggers} triggers and ${n.actions} actions, AI steps, a visual editor, test runs and versions – or describe it and review the AI's draft.`],
      ['Forms & surveys', 'One question at a time, logic jumps, scoring, payments – and fields that write into the contact, company, deal or your own objects.'],
      ['Calendars & booking', 'Booking pages, team calendars with round robin, pay at booking, recurring appointments, service menus and several reminders.'],
      ['Rentals & event tickets', 'Rent out items by the day or night without overbooking, sell tickets with up to 20 ticket types, QR codes and check-in.'],
      ['Courses & community', 'Member area with your own video, quizzes and certificates, a community with paid tiers, webinars.'],
      ['Client portal', 'Clients see their appointments and the files you share with them – and can upload documents themselves if you allow it.'],
      ['Invoices & light bookkeeping', 'Quotes, invoices with gapless numbers, XRechnung and ZUGFeRD, dunning, SEPA, DATEV export.'],
      ['Helpdesk', 'Tickets with SLAs, knowledge base and help center, CSAT and NPS.'],
      ['Projects & time', 'Lists, boards, Gantt, time tracking and timesheets that turn into invoice drafts.'],
      ['Living Boards & Canvas', 'Dashboards you put together by asking, infinite whiteboards with live CRM cards – and agents that draw along.'],
      ['Agency & white-label', 'Unlimited sub-accounts, client logins, your brand and domains, snapshots, SaaS mode to resell.'],
      ['Telephony & voice', 'Browser phone, call menus and queues, power dialer, call intelligence and an AI phone agent.'],
      ['Apps & sign-in', 'Android app with 13 widgets, a web app for iPhone and iPad; sign in with Google, Microsoft, GitHub, Apple or a passkey.'],
    ],
    more: 'Every feature in the README',
  },
  dach: {
    h2: 'Your CRM belongs to you.',
    lead: 'Built for businesses in Germany, Austria and Switzerland.',
    items: [
      ['GDPR', 'Consent records, double opt-in, access and erasure at a click, a DPA template.'],
      ['GoBD-minded', 'Gapless invoice numbers, frozen invoices, audit log, receipt archive.'],
      ['XRechnung & ZUGFeRD', 'Create e-invoices and read incoming ones exactly.'],
      ['SEPA', 'Direct debit mandates and transfer files – without Stripe, too.'],
      ['DATEV', 'Booking batches and receipts for your tax advisor.'],
      ['Servers in the EU', 'Self-hosted on your server; the cloud runs in Frankfurt am Main.'],
      ['English interface', 'The landing page is English. More in-app copy is being translated.'],
    ],
  },
  move: {
    h2: 'Move from HighLevel in one go',
    lead: 'The built-in HighLevel import brings your sub-account over.',
    steps: [
      ['Create a token', 'In HighLevel, Settings → Private Integrations → create a token.'],
      ['Start the import', 'In {b}, paste it under Settings → Import and pick the sub-account.'],
      ['Done', 'Contacts, custom fields, tags, pipelines, deals, calendars and appointments are there. Running it again creates no duplicates.'],
    ],
    note: 'Funnels and workflows are not imported – templates help you rebuild them. The switching wizard brings data from 25 more tools (HubSpot, Mailchimp, ActiveCampaign, Pipedrive …).',
  },
  vsHl: {
    h2: '{b} and HighLevel side by side',
    lead: 'Monthly list prices, plainly next to each other.',
    colFeature: 'What you need',
    colHl: 'HighLevel',
    colUs: '{b}',
    rows: [
      ['Entry', 'Starter: $97 (3 sub-accounts)', 'Self-hosted $0 · Cloud Solo €49.99'],
      ['Unlimited sub-accounts', 'Unlimited: $297', 'Self-hosted $0 · Cloud Agency €199'],
      ['SaaS mode (reselling under your own brand)', 'Agency Pro: $497', 'Self-hosted $0 · not part of the cloud'],
      ['White-label web app', 'described in the FAQ, no plan named', 'Self-hosted $0 · Cloud Agency €199'],
      ['White-label mobile app', '$497 a month add-on, or in Enterprise (price on request)', 'partly – via PWA install with your name and icon (Android also as an APK), not in the app stores²'],
      ['Phone and e-mail rebilling', 'Unlimited without markup, Agency Pro with markup', 'self-hosted: your own provider keys, paid to the provider directly · cloud: SMS at cost, or your own keys'],
      ['Source code', 'proprietary', 'open (AGPL-3.0)'],
    ],
    foot: (date) => `Source: gohighlevel.com/pricing, retrieved ${date}.`,
    appNote: '² Not in the App Store or Play Store: the web app installs from the browser, the APK downloads from the server. You build your own Android APK with the documented guide.',
  },
  hlPage: {
    title: 'Open-source GoHighLevel alternative: {b} – prices, white-label, switching',
    description: 'The open-source GoHighLevel alternative. HighLevel costs $97 to $497 a month, the white-label app $497 extra. {b} is open source: $0 self-hosted, white-label in the cloud from €199. With a HighLevel import.',
    h1: 'The open-source GoHighLevel alternative',
    lead: 'What HighLevel costs, what {b} costs – and how your sub-account moves over in one go.',
    message: 'White-label in the cloud from €199, SaaS mode self-hosted from $0. At HighLevel, SaaS mode starts at $497 a month, and the white-label mobile app costs another $497 a month.',
    messageNote: 'Our branded app is an installable web app (PWA) plus a self-built Android APK, not an app-store app. SaaS mode (reselling with your own plans and your own Stripe) is part of self-hosting, not of the cloud yet.',
    factsH2: "HighLevel's prices per its pricing page",
    facts: ['Starter $97 a month: 3 sub-accounts.', 'Unlimited $297 a month: unlimited sub-accounts, phone and e-mail rebilling without markup.', 'Agency Pro $497 a month: SaaS mode (reselling under your own brand), rebilling with markup.', 'White-label mobile app: $497 a month on top, or in Enterprise (price on request).', 'White-label of the desktop web app: described in the FAQ without naming a plan.'],
    importH2: 'The HighLevel import',
    cta: 'Open the live demo',
  },
  disclaimer: (date) => `{b} is an independent open-source project and is not affiliated with HighLevel Inc. or the other vendors named. All trademarks belong to their owners. Prices per the vendors' websites, as of ${date}.`,
  matrix: {
    h2: 'Compared with other tools',
    lead: 'Features and entry prices, with a source for every cell.',
    all: 'All',
    asOf: (d) => `As of ${d}`,
    sources: 'Sources',
    yes: 'yes',
    partial: 'partly',
    no: 'no',
    addon: 'paid add-on',
    unlisted: 'not stated',
    from: 'from',
    empty: 'The comparison table is being updated.',
    vendorCol: 'Feature',
    pageTitle: 'Comparison: {b} and other CRM and marketing tools',
    pageLead: 'Features and list prices of HighLevel, HubSpot, ActiveCampaign, ClickFunnels, systeme.io, Kajabi, Keap and more – with source and date for every cell.',
    priceRow: 'Entry price',
    ourPrice: '$0 / from €49.99',
    priceNote: "Prices are shown in the vendor's currency per month. “Not stated” means the vendor's pages do not publish a price.",
    notes: 'Notes',
    more: 'Full comparison table',
    hlMore: 'All about HighLevel',
    whyH2: 'Why switch?',
    whyLead: 'Per vendor: what {b} adds – and where the other one is better today.',
  },
  choose: {
    h2: 'Cloud or self-hosted?',
    lead: 'Same software, every feature. The difference is who runs the server.',
    cloud: {
      title: 'Cloud',
      price: 'Solo €49.99 · Team & Company €99.99 · Agency €199',
      items: [
        'Ready in minutes – no server, Docker or Linux skills needed.',
        'We install updates and security patches.',
        'Daily server backups; your own data export (ZIP) any time, self-service.',
        'We handle TLS certificates and operations; custom domains on the Agency plan.',
        'Hosted in Germany (Frankfurt am Main). Sign the DPA at sign-up and download it as a PDF.',
        'AI allowance, push notifications and the apps work without any setup.',
        'No limits on contacts, funnels or workflows (fair use for e-mails, AI and storage).',
        'Agency plan: white-label and client sub-accounts.',
      ],
      verdict: 'For everyone who wants to work, not maintain servers.',
    },
    self: {
      title: 'Self-hosted',
      price: '$0 · AGPL-3.0',
      items: [
        'Full control: your server, your data, your rules.',
        'Free, no limits, the full source code – customise everything.',
        'SaaS mode included: sell sub-accounts with your own plans through your own Stripe.',
        'Updates, backups, security, TLS and e-mail deliverability are yours – with guides for the Docker install, backups and updates.',
        'Community help through GitHub Issues and Discussions.',
      ],
      verdict: 'For everyone who wants to – or has to – run their own server.',
    },
    switch: 'Switching: export everything from the cloud as a ZIP (JSON, CSV and files) at any time; the CSV import reads contacts back in. A one-click move between the cloud and your own server does not exist yet.',
  },
  stack: {
    h2: 'Replaces your stack',
    lead: 'What you otherwise pay for one by one – and what {b} brings along.',
    colFeature: 'Feature',
    colReplaces: 'Replaces',
    colPrice: 'Other tools (month)',
    included: 'Included',
    partial: 'Partly',
    unique: 'Self-hostable only in {b}',
    from: 'from',
    total: 'Tool stack',
    totalUs: '$0',
    totalUsNote: '(self-hosted)',
    totalCloud: 'Cloud from €49.99/month',
    perMonth: '/ month',
    noPrice: 'no public price on record',
    onRequest: 'price on request',
    about: 'from about',
    cheapest: 'cheapest tool per row, 1 user, net',
    fullOnly: (rows, eur) => `The ${rows} fully covered rows alone: about ${eur} a month.`,
    notCounted: 'Rows marked * are not in the total.',
    usage: 'With {b}, usage costs at your own providers come on top (SMS, e-mail sending, AI, call minutes); some tools include an allowance for that. Tools with “price on request” are not counted.',
    foot: (date, priced, rows) => `Entry prices per the vendors' websites, without VAT, as of ${date}; the cheapest tool per row for one user. The total covers ${priced} of ${rows} rows. Sources:`,
    noConversion: 'USD prices are not converted.',
    converted: (rate, source) => `Dollar prices converted for the total${rate ? ` (€1 = $${rate})` : ''}, rate source: ${source}; the table shows each vendor's own currency.`,
  },
  pricing: {
    h2: 'Pricing',
    lead: 'No per-seat fee, no contact limit. Every feature in every plan – white-label and client accounts on the Agency plan only.',
    self: { name: 'Self-hosted', price: '$0', tag: 'Open source under AGPL-3.0', items: ['Every feature, white-label and SaaS mode included', 'Unlimited users, contacts, sub-accounts', 'Your server, your data'], cta: 'Install' },
    solo: { name: 'Cloud Solo', tag: 'Just you', items: ['1 user', 'Unlimited contacts, funnels, workflows', 'Every feature except white-label and client accounts'] },
    team: { name: 'Cloud Team & Company', tag: 'For teams and companies', items: ['Unlimited users – no per-seat fee', 'Unlimited contacts, funnels, workflows', 'Every feature except white-label and client accounts'] },
    agency: { name: 'Cloud Agency', tag: 'White-label for agencies', badge: 'White-label', items: ['Your brand instead of ours: name, logo, colours', 'Your own login domain and domains for clients', 'App with your name and icon', 'Unlimited users and client sub-accounts'] },
    perMonth: '/ month',
    yearly: (eur) => `or ${eur} a year`,
    vat: 'Prices are net plus VAT; Stripe Tax calculates the tax at checkout for your country (reverse charge for EU businesses with a VAT ID).',
    allFeatures: 'Every feature in every plan – white-label and client accounts on the Agency plan only.',
    ctaCloud: 'Start in the cloud',
  },
  wl: {
    h2: 'White-label on the Agency plan',
    lead: 'For €199 a month your clients see your brand, not ours.',
    items: [
      ['Name, logo, colours', 'In the login, the app and the browser tab – for you and for each client.'],
      ['Login domain', 'crm.your-agency.com instead of our address; the certificate follows by itself.'],
      ['Domains for clients', 'Every client account can get a domain of its own.'],
      ['Branded app', 'The installable web app carries your name and icon. Build your own Android APK with the documented guide.'],
      ['Client sub-accounts', 'Separate accounts with their own logins, no fee per client.'],
    ],
    saas: 'Reselling with your own plans and your own Stripe (SaaS mode) is part of self-hosting – it is not included in the cloud.',
    appsLink: 'See the apps',
  },
  apps: {
    h2: 'Apps for Android, iPhone, iPad and XR',
    lead: 'No app store: the Android app comes straight from our server, iPhone, iPad and XR headsets use the web app.',
    android: {
      title: 'Android',
      sub: (v, mb) => `APK · v${v} · ${mb} MB`,
      subNone: 'APK · coming soon',
      button: 'Get the Android app',
      sha: 'SHA-256',
      qr: 'QR code to the download page',
      steps: [
        'Download the APK on your phone (or scan the QR code).',
        'Open the file. If Android asks, allow “Install unknown apps” for your browser.',
        'Tap “Install”. If Play Protect warns, confirm with “More details” → “Install anyway”.',
        'The app reports updates itself and checks the checksum.',
      ],
      firstStart: 'This APK connects to our cloud. For your own server, build the app with your address or download it from your instance at /android.',
      none: 'The APK has not been uploaded yet.',
    },
    ios: {
      title: 'iPhone & iPad · Web app',
      sub: 'Add to Home Screen',
      button: 'Open the web app',
      qr: 'QR code to the web app',
      steps: ['Open the web app in Safari (scan the QR code).', 'Tap “Share” at the bottom.', 'Choose “Add to Home Screen”, then “Add”.', 'Start it from the home screen and sign in.'],
      works: 'What works',
      worksItems: ['Push notifications from iOS 16.4', 'Badge count on the icon', 'Starts offline with the app shell', 'Full screen without the browser bar'],
      note: 'A web app for iPhone and iPad, not an App Store app – there is no native iOS app yet.',
    },
    xr: {
      title: 'XR headsets and display glasses (beta)',
      sub: "In the headset's browser – no app store",
      text: 'Spatial mode, a workspace with 2–4 pages side by side and boards as floating panels in WebXR.',
      more: 'More about XR',
      docs: 'How XR works',
    },
    agency: 'Agencies get both apps under their own brand: the web app automatically with name and icon; the Android APK you build yourself with the documented script.',
  },
  install: {
    h2: 'Installed with one command',
    lead: 'On any Linux server with Docker and a domain – with automatic HTTPS.',
    copy: 'Copy',
    copied: 'Copied',
    github: 'Source on GitHub',
    docs: 'Guide',
    note: 'The script shows what it does before every step. Prefer doing it by hand: git clone, edit .env, docker compose up.',
  },
  faq: {
    h2: 'FAQ',
    items: [
      ['Is {b} really free?', 'Self-hosted, yes: open source under AGPL-3.0, every feature, no user or contact limits. You pay for your server only. The cloud starts at €49.99 a month plus VAT.'],
      ['How is {b} different from HighLevel?', '{b} covers the core areas – CRM, inbox, funnels, automations, calendars, courses, invoices – and is open source. Not everything is the same: there is no app-store app, and some integrations are missing. The comparison table shows both.'],
      ['Can I move from HighLevel?', 'Yes. The HighLevel import brings contacts, custom fields, tags, pipelines, deals, calendars and appointments. You rebuild funnels and workflows with templates.'],
      ['Where is my data?', 'Self-hosted on your server. In the cloud in Frankfurt am Main, Germany – with a data processing agreement.'],
      ['Is there a per-seat fee?', 'No. Cloud Team & Company and Cloud Agency have unlimited users at the same price.'],
      ['What does the AGPL mean for my agency?', 'You may use, adapt and run {b} for clients freely. If you offer a modified version as a service, you have to make the modified source available to its users.'],
      ['Is there a demo?', 'Yes, with made-up data. It resets every night and sends nothing out.'],
      ['What is the AI assistant?', 'The built-in agent as a voice companion in focus mode – you pick its name, avatar and tone: you ask by voice or text and get answers with live numbers, a growth briefing in the morning if you want one, check-ins and alerts when something happens. It prepares drafts and next steps; anything that is sent, changed or paid waits for your click.'],
      ['Who maintains the data – me or the agents?', 'Both, in the same database. Connect Claude, ChatGPT, Codex, Hermes or your own agents over MCP or the REST API and let them create and update contacts, deals, notes, tasks, invoices and projects – with the rights of the key or login they use, every change in the audit log and undoable.'],
      ['Do I need AI to use {b}?', 'No. Every feature works without an AI provider; the hotspots, briefings and check-ins are computed from your numbers, and AI only phrases them. For AI you bring your own key – or, for your personal chats, your own subscription.'],
      ['Can I use my ChatGPT or Claude subscription?', "For your own chats, yes – the official ways: Claude through the unmodified Claude Code CLI on your own computer (the bridge), ChatGPT with OpenAI's “Sign in with ChatGPT” on self-hosted installs (off on hosted services until OpenAI approves). Automations, scheduled agents and other people always use API keys."],
    ],
  },
  foot: { imprint: 'Legal notice', privacy: 'Privacy', source: 'Source code (AGPL-3.0)', robot: 'The Android robot is reproduced or modified from work created and shared by Google and used according to terms described in the Creative Commons 3.0 Attribution License.', madeIn: 'Open source from Germany', noTracking: 'This page sets no cookies and loads nothing from third parties.' },
};

export const COPY: Record<Lang, Copy> = { de: en, en };
