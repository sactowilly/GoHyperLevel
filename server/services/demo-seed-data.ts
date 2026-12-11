/**
 * The fictional companies of the demo (services/demo-seed.ts): the agency „Northern Lights Digital“ and five client sub-accounts
 * it looks after – a physiotherapy practice, an electrician, an online coach, a small SaaS start-up and a local shop with an
 * online store. Pure data. Names are invented; e-mail addresses use example.com/.org/.net or a `.example` domain, phone
 * numbers the test range +49 30 1234 xxx.
 *
 * Keep the contacts of all sub-accounts (plans plus the form senders) under 400: the background job that scores contacts
 * handles 200 per tick and tests/scheduler-sweep.test.ts gives the demo data two ticks.
 */

export type PlanKey = 'agency' | 'physio' | 'craft' | 'coach' | 'saas' | 'shop';

export interface LocPlan {
  key: PlanKey;
  name: string;
  email: string;
  address: string;
  website: string;
  project: Record<string, any>;
  /** Companies: name, industry, city (contacts get them through their „Firma“ field). */
  companies: [name: string, industry: string, city: string][];
  sources: string[];
  tags: [name: string, color: string][];
  contacts: number;
  /** Contact fields (custom fields) – each contact gets a value from `options` (or a number in `range`). */
  fields: { key: string; label: string; type: 'select' | 'number' | 'text' | 'date'; options?: string[]; range?: [number, number] }[];
  /** Custom values (placeholders like {{custom_values.oeffnungszeiten}}). */
  values: [name: string, value: string][];
  /** Pipeline name to fill (default: the first pipeline). */
  pipeline?: string;
  deals: [name: string, euros: number][];
  calendars: [name: string, minutes: number, description: string][];
  /** Appointments per weekday over the past and the next four weeks. */
  perDay: number;
  /** A weekly recurring appointment (title, RRULE weekday). */
  series: [title: string, day: 'MO' | 'TU' | 'WE' | 'TH' | 'FR'];
  form: string;
  funnel: string;
  posts: [title: string, intro: string][];
  products: [name: string, description: string, cents: number][];
  /** Review platforms besides the own review requests (imported, as for portals without an API). */
  platforms: string[];
  tickets: number;
  script?: string;
  pm?: { name: string; template?: string; tasks?: [title: string, startDay: number, days: number, milestone?: boolean][] };
  /** Office documents: a text (docx, paragraphs split by blank lines) or table rows (xlsx); without content a short placeholder. */
  office?: [kind: 'docx' | 'xlsx', name: string, content?: string | (string | number)[][]][];
  webinar?: string;
  reports: string[];
  /** Load the built-in template „Software- & SaaS-Firma (HQ)“ first (services/hq-template.ts). */
  hq?: boolean;
  store?: boolean;
}

export const AGENCY_NAME = 'Northern Lights Digital';

export const FIRST = ['Lena', 'Jonas', 'Mia', 'Felix', 'Hannah', 'Lukas', 'Emma', 'Paul', 'Sophie', 'Leon', 'Marie', 'Finn', 'Clara', 'Elias', 'Lea', 'Noah', 'Anna', 'Ben', 'Laura', 'Tim', 'Julia', 'David', 'Nora', 'Moritz', 'Sarah', 'Jan', 'Ida', 'Max', 'Frieda', 'Oskar', 'Greta', 'Emil', 'Romy', 'Theo', 'Pia', 'Karl', 'Merle'];
export const LAST = ['Hoffmann', 'Becker', 'Schulte', 'Wagner', 'Krämer', 'Lindner', 'Vogel', 'Brandt', 'Seidel', 'Kühn', 'Albrecht', 'Hartmann', 'Busch', 'Franke', 'Roth', 'Winkler', 'Lorenz', 'Haas', 'Pohl', 'Engel', 'Sommer', 'Frank', 'Graf', 'Kraus', 'Jung', 'Böhm', 'Ludwig', 'Simon', 'Arnold', 'Ernst', "Long", 'Thiel', 'Marx', 'Kessler', 'Brück', 'Wolff', 'Ritter'];

/** A demo phone number in the test range: +49 30 1234 000 … 999. */
export const demoPhone = (n: number) => `+49 30 1234 ${String(n % 1000).padStart(3, '0')}`;

export const PLANS: LocPlan[] = [
  {
    key: 'agency',
    name: AGENCY_NAME,
    email: 'hello@northernlights-digital.example',
    address: 'Linden Avenue 12, 10115 Berlin',
    website: 'https://northernlights-digital.example',
    project: { status: 'live', category: 'Agency', tagline: 'Websites, campaigns, and CRM for small businesses', description: 'Fictional agency with five client subaccounts (white label). Explore freely—emails and SMS messages are logged but never sent.' },
    companies: [
      ['Dawn Bakery', 'Food and beverage', 'Berlin'],
      ['Brandt Woodworks GmbH', 'Skilled trades', 'Potsdam'],
      ['Seidel & Partners Law', 'Legal services', 'Berlin'],
      ['Sunny Deck Cafe', 'Hospitality', 'Berlin'],
      ['Vogel Studio', 'Design', 'Leipzig'],
      ['Lindner Landscaping', 'Landscaping', 'Cottbus'],
      ['Canal Hotel', 'Hospitality', 'Berlin'],
    ],
    sources: ['Website', 'Google', 'Referral', 'LinkedIn', 'Contact form', 'Trade show', 'Live chat'],
    tags: [['Prospect', '#f59e0b'], ['Customer', '#16a34a'], ['Newsletter', '#0ea5e9'], ['VIP', '#a855f7'], ['Website', '#2563eb'], ['SEO', '#14b8a6']],
    contacts: 52,
    fields: [
      { key: 'branche', label: 'Industry', type: 'select', options: ['Skilled trades', 'Hospitality', 'Healthcare', 'Retail', 'Professional services'] },
      { key: 'monatsbudget', label: 'Monthly budget (€)', type: 'number', range: [300, 4000] },
    ],
    values: [['Support phone', '+49 30 1234 900'], ['Office hours', 'Mon–Fri, 9 a.m.–5 p.m.'], ['Booking link', 'https://northernlights-digital.example/intro-call']],
    deals: [
      ['Dawn Bakery website redesign', 6800],
      ['12-month SEO package', 4200],
      ['Brandt Woodworks online store', 12500],
      ['Spring promotion landing page', 1900],
      ['Logo + Corporate Design', 3200],
      ['Google Ads management', 2400],
      ['Law office maintenance contract', 1068],
      ['Canal Hotel booking system', 8900],
      ['Team photo shoot', 1500],
      ['Newsletter templates', 950],
      ['Social media package', 3600],
      ['Accessibility audit', 2200],
      ['Lindner Landscaping intranet', 7400],
      ['Vogel Studio CRM setup', 2900],
    ],
    calendars: [['Free introductory call', 30, 'A 30-minute video call to discuss your project.']],
    perDay: 1,
    series: ['Weekly Canal Hotel check-in', 'MO'],
    form: "Contact form",
    funnel: 'Free website review',
    posts: [
      ['How slow websites lose customers', 'Every second of load time can reduce conversions. Here is how to find the bottleneck …'],
      ['Checklist: Redesign without losing search rankings', 'Redirects, sitemap, and metadata—the key items to check before launch …'],
      ['Newsletters people want to read', 'One clear subject line, one topic, one goal. Three ways to improve open rates …'],
    ],
    products: [
      ['Website package S', 'Up to five responsive pages, including a copy review', 249000],
      ['Monthly maintenance', 'Updates, backups, and small changes', 8900],
      ['SEO audit', 'Technical review, content, and competitors', 69000],
    ],
    platforms: ['Google', 'Industry directory'],
    tickets: 4,
    script: 'Website introductory call',
    webinar: 'Get more inquiries from Google',
    pm: { name: 'Website redesign for Dawn Bakery', template: 'website-projekt' },
    office: [
      ['docx', 'Dawn Bakery website redesign proposal', 'Website redesign proposal\n\nDawn Bakery, Berlin\n\nCurrent situation: The existing website is not mobile-friendly, loads slowly, and does not support online preorders.\n\nScope: Sitemap and concept; design for the home page and six supporting pages; implementation in the site builder; cake preorders; copy review and basic SEO setup; one-hour training.\n\nSchedule: Kickoff in week 46, first draft after two weeks, launch after six weeks.\n\nInvestment: €6,800 net, 50% due when ordered and 50% at launch. Optional maintenance for €89 per month.'],
      ['xlsx', 'Q4 campaign budget', [['Customer', 'Channel', 'October (€)', 'November (€)', 'December (€)', 'Total (€)'], ['Dawn Bakery', 'Google Ads', 450, 520, 680, 1650], ['Brandt Woodworks', 'Google Ads', 900, 900, 600, 2400], ['Canal Hotel', 'Meta Ads', 600, 750, 1100, 2450], ['Sunny Deck Cafe', 'Instagram', 250, 250, 400, 900], ['Total', '', 2200, 2420, 2780, 7400]]],
      ['docx', 'Weekly Canal Hotel meeting notes', 'Weekly meeting notes\n\nAttendees: Canal Hotel (management, marketing), Northern Lights Digital\n\n1. Booking flow: Drop-off at step two decreased from 48% to 31%.\n\n2. Holiday promotion: Landing page due Friday; campaign launches Monday.\n\n3. Next meeting: Monday at 9:30 a.m.\n\nTasks: Hotel to draft promotion copy and approve images; Northern Lights Digital to build the landing page.'],
    ],
    reports: ['sales', 'marketing', 'revenue'],
  },
  {
    key: 'physio',
    name: 'Sun Path Clinic',
    email: 'team@sunpathclinic.example',
    address: 'Sun Way 4, 80331 München',
    website: 'https://sunpathclinic.example',
    project: { status: 'live', category: 'Healthcare', tagline: 'Physical therapy and preventive care', description: 'Fictional physical therapy clinic offering online appointments, reminders, and reviews.' },
    companies: [
      ['Isar Corporate Fitness', 'Corporate wellness', 'Munich'],
      ['Blue & White Sports Club', 'Sports club', 'Munich'],
    ],
    sources: ['Google', 'Referral', 'Website', 'Doctor referral', 'Instagram'],
    tags: [['Patient', '#16a34a'], ['Back care', '#ef4444'], ['Knee', '#f97316'], ['Preventive care', '#14b8a6'], ['Newsletter', '#0ea5e9']],
    contacts: 58,
    fields: [
      { key: 'krankenkasse', label: 'Health insurance', type: 'select', options: ['Public', 'Private', 'Self-pay'] },
      { key: 'behandlungen_offen', label: 'Open treatment sessions', type: 'number', range: [0, 10] },
    ],
    values: [['Opening hours', 'Mon–Fri, 7 a.m.–8 p.m.; Sat, 9 a.m.–1 p.m.'], ['Cancellation notice', '24 hours before the appointment'], ['Clinic phone', '+49 30 1234 910']],
    deals: [
      ['Isar Corporate Fitness – 10 classes', 5400],
      ['Group back-care course', 1200],
      ['Blue & White Sports Club – wellness support', 2600],
      ['Holiday massage gift cards', 800],
      ['Back-care classes for nurses', 1900],
      ['Running analysis package for the running club', 650],
    ],
    calendars: [
      ['Physical therapy (45 min)', 45, 'Treatment by referral or as a self-pay service.'],
      ['Initial assessment (60 min)', 60, 'A thorough assessment at your first appointment.'],
    ],
    perDay: 4,
    series: ['Group back-care class', 'WE'],
    form: 'Appointment request',
    funnel: 'Back-care course registration',
    posts: [
      ['Five exercises for office back pain', 'Sitting for long periods strains your back. These five exercises take just ten minutes in total …'],
      ['What happens at an initial assessment?', 'We set aside an hour for a conversation and a thorough assessment at your first appointment …'],
    ],
    products: [
      ['Self-pay physical therapy (45 min)', 'One-on-one treatment', 6500],
      ['Eight-session back-care course', 'May be covered in part by health insurance', 16000],
      ['Massage (30 min)', 'Classic massage', 3900],
      ['Monthly preventive care pass', 'Classes and gym access at no extra cost', 3900],
    ],
    platforms: ['Google', 'Medical directory', 'Facebook'],
    tickets: 3,
    webinar: 'Office back pain: What really helps',
    pm: {
      name: 'Open the preventive care studio',
      tasks: [
        ['Request equipment quotes', -30, 5],
        ['Apply for insurance certification for the back-care course', -24, 10],
        ['Paint the studio and install flooring', -12, 6],
        ['Receive the equipment delivery', -3, 1, true],
        ['Set the class schedule and prices', 1, 4],
        ['Announce the website and newsletter', 4, 5],
        ['Open house', 12, 1, true],
      ],
    },
    office: [
      ['docx', 'Clinic hygiene plan', 'Sun Path Clinic hygiene plan\n\nTreatment tables: replace the cover after each treatment and wipe down tables daily.\n\nHands: disinfect before and after each patient interaction.\n\nEquipment: clean after use and disinfect weekly (see the reception checklist).\n\nLaundry: wash towels at 60 °C.\n\nOwner: clinic manager. Review every Friday.'],
      ['xlsx', 'Therapist utilization in November', [['Therapist', 'Appointments', 'Cancellations', 'Utilization (%)'], ['Lena Maurer', 132, 6, 91], ['Daniel Huber', 118, 9, 84], ['Jonas Weiß (Massage)', 54, 2, 78], ['Total', 304, 17, 86]]],
    ],
    reports: ['revenue'],
  },
  {
    key: 'craft',
    name: 'Meyer Electric',
    email: 'info@meyerelectric.example',
    address: 'Workshop Way 7, 30159 Hannover',
    website: 'https://meyerelectric.example',
    project: { status: 'live', category: 'Skilled trades', tagline: 'Electrical work, solar power, and smart homes', description: 'Fictional electrical contractor with six employees handling inquiries, estimates, job sites, and invoices.' },
    companies: [
      ['Leine Valley Property Group', 'Property management', 'Hannover'],
      ['Riedel Auto Group', 'Automotive sales', 'Laatzen'],
      ['Dandelion Childcare', 'Child care', 'Hannover'],
      ['Sample City Council', 'Public administration', 'Sampletown'],
    ],
    sources: ['Google', 'Referral', 'Website', 'Contractor directory', 'Vehicle advertising'],
    tags: [['New build', '#2563eb'], ['Existing building', '#a16207'], ['Solar', '#eab308'], ['Maintenance', '#64748b'], ['Commercial', '#7c3aed']],
    contacts: 48,
    fields: [
      { key: 'objektart', label: 'Property type', type: 'select', options: ['Single-family home', 'Apartment building', 'Commercial property', 'Apartment'] },
      { key: 'baujahr', label: 'Year built', type: 'number', range: [1955, 2024] },
    ],
    values: [['Emergency service', '+49 30 1234 920 (24/7)'], ['Travel fee', '€39 net within the city'], ['Trade qualification', 'Master electrician, registered with the Chamber of Skilled Crafts']],
    deals: [
      ['9.8 kWp solar system for the Hoffmann family', 18900],
      ['EV charger installation at Riedel Auto Group', 4200],
      ['Electrical safety inspection at Dandelion Childcare', 890],
      ['New-build electrical installation on Linden Street', 24600],
      ['Smart home upgrade for an older home', 6300],
      ['Meter cabinet replacement', 2800],
      ['LED workshop lighting', 3500],
      ['Maintenance contract for Leine Valley Property Group', 7200],
      ['Sample City Hall renovation (phase 3)', 31800],
      ['Apartment building intercom system', 2100],
    ],
    calendars: [['On-site appointment', 60, 'We will inspect the system and discuss an estimate.']],
    perDay: 2,
    series: ['Linden Street new-build site meeting', 'TH'],
    form: 'Estimate request',
    funnel: 'Solar savings calculator',
    posts: [
      ['Is an EV charger worth it?', 'Costs, incentives, and what to consider when connecting a charger …'],
      ['Electrical safety checks: Are landlords required to get one?', 'Why regular inspections can prevent trouble and liability …'],
    ],
    products: [
      ['Master electrician, hourly', 'Labor, including tools', 7800],
      ['11 kW EV charger with installation', 'Installation, connection, and utility registration', 149000],
      ['Apartment electrical safety inspection', 'DGUV V3 inspection with a report', 18900],
      ['Monthly electrical system maintenance', 'Annual inspection and priority emergency service', 4900],
    ],
    platforms: ['Google', 'Contractor directory'],
    tickets: 2,
    script: 'Solar inquiry',
    webinar: 'Solar power for homeowners',
    pm: {
      name: 'Linden Street 14 new build',
      tasks: [
        ['Prepare the job site', -12, 2],
        ['Install conduit and electrical boxes', -10, 5],
        ['Install the meter cabinet', -4, 3],
        ['Rough-in complete', -1, 1, true],
        ['Pull the cables', 1, 6],
        ['Install switches and outlets', 9, 4],
        ['Run tests and prepare the inspection report', 14, 2],
        ['Handover to the property owner', 17, 1, true],
      ],
    },
    office: [
      ['docx', 'Electrical inspection report template', 'Inspection report under DIN VDE 0100-600\n\nSystem: ____________________   Customer: ____________________\n\nVisual inspection: equipment selection, protection against direct contact, and circuit labeling.\n\nFunctional tests: residual-current devices, switches, and push buttons.\n\nMeasurements: loop impedance, insulation resistance, RCD trip current, and trip time.\n\nResult: passed / issues listed in the attachment\n\nInspector: ____________________   Date: ____________'],
      ['xlsx', 'Linden Street new-build materials list', [['Item', 'Quantity', 'Unit', 'Unit price (€)', 'Total (€)'], ['NYM-J 3×1.5 mm²', 6, 'coil', 69, 414], ['NYM-J 5×2.5 mm²', 2, 'coil', 98, 196], ['Flush-mount switch boxes', 140, 'each', 0.25, 35], ['Four-section meter cabinet', 1, 'each', 890, 890], ['RCBO combination', 12, 'each', 48, 576], ['Bright-white outlets', 64, 'each', 3.9, 249.6]]],
    ],
    reports: ['sales', 'revenue'],
  },
  {
    key: 'coach',
    name: 'FitWorks Coaching',
    email: 'support@fitworks.example',
    address: 'Harbor Street 8, 20457 Hamburg',
    website: 'https://fitworks.example',
    project: { status: 'live', category: 'Online courses', tagline: 'Online fitness coaching, courses, and community', description: 'Fictional coaching business with courses, a membership area, a community, webinars, and an affiliate program.' },
    companies: [['North Harbor Logistics GmbH', 'Logistics', 'Hamburg']],
    sources: ['Instagram', 'YouTube', 'Podcast', 'Referral', 'Affiliate', 'Webinar'],
    tags: [['Member', '#16a34a'], ['Prospect', '#f59e0b'], ['Newsletter', '#0ea5e9'], ['Challenge', '#ef4444'], ['VIP', '#a855f7']],
    contacts: 54,
    fields: [
      { key: 'ziel', label: 'Goal', type: 'select', options: ['Lose weight', 'Build muscle', 'Stay fit', 'Strengthen your back'] },
      { key: 'trainingstage', label: 'Training days per week', type: 'number', range: [1, 6] },
    ],
    values: [['Community link', 'https://fitworks.example/community'], ['Support hours', 'Mon–Fri, 10 a.m.–4 p.m.'], ['Discount code', 'FALL20']],
    deals: [
      ['1:1 coaching for 3 months', 1490],
      ['Annual membership', 590],
      ['North Harbor Logistics company challenge', 3900],
      ['Healthy work-from-home workshop', 1200],
      ['10-session personal training card', 750],
      ['Baltic Sea weekend retreat', 2400],
    ],
    calendars: [['Strategy call', 45, 'We will find the right program for you.']],
    perDay: 1,
    series: ['Live group training', 'TU'],
    form: 'Apply for 1:1 coaching',
    funnel: '30-day challenge',
    posts: [['Work out with a busy schedule', 'Three 20-minute workouts a week are enough to get started …']],
    products: [
      ['Get fit in 30 days online program', 'Video course with community access', 14900],
      ['Monthly 1:1 coaching', 'Weekly call and personalized plan', 49000],
    ],
    platforms: ['Google', 'Facebook'],
    tickets: 2,
    webinar: 'Masterclass: Get fit despite a desk job',
    pm: {
      name: 'New Year challenge launch',
      tasks: [
        ['Plan the 30-day program', -21, 4],
        ['Film 12 workout videos', -14, 6],
        ['Build the landing page and checkout', -6, 4],
        ['Edit the videos', -1, 1, true],
        ['Write the email series', 1, 5],
        ['Launch the Instagram campaign', 8, 10],
        ['Challenge begins', 18, 1, true],
      ],
    },
    office: [
      ['docx', 'January content plan', 'January content plan\n\nWeek 1: Kick off the New Year challenge with day-one workout reels and a Sunday livestream.\n\nWeek 2: Nutrition—three quick breakfast ideas and a customer story from Sophie.\n\nWeek 3: Motivation—“Why consistency beats intensity,” with a live Q&A.\n\nWeek 4: Results—before-and-after stories (with permission) and a 1:1 coaching offer.'],
      ['xlsx', 'Challenge revenue forecast', [['Channel', 'Visitors', 'Sign-ups', 'Purchases', 'Revenue (€)'], ['Instagram', 4200, 610, 96, 14304], ['Newsletter', 1800, 420, 88, 13112], ['Partner', 950, 140, 31, 4619], ['Total', 6950, 1170, 215, 32035]]],
    ],
    reports: ['marketing'],
  },
  {
    key: 'saas',
    name: 'ShiftWorks Software',
    email: 'hello@shiftworks.example',
    address: 'Warehouse Street 21, 04109 Leipzig',
    website: 'https://shiftworks.example',
    project: { status: 'beta', category: 'Software', tagline: 'Shift planning for small teams—in your browser', description: 'Fictional SaaS startup using the “Software and SaaS company (HQ)” template, with a waitlist, trials, support, and a community.' },
    companies: [
      ['Bright Outlook Home Care', 'Home care', 'Leipzig'],
      ['East Cross Burgers', 'Hospitality', 'Berlin'],
      ['Market Square Cinema', 'Arts and culture', 'Halle'],
      ['Watch Security', 'Security services', 'Dresden'],
    ],
    sources: ['Website', 'Product Hunt', 'Google', 'Referral', 'Partner'],
    tags: [['Trial', '#f59e0b'], ['Customer', '#16a34a'], ['Waitlist', '#64748b'], ['Partner', '#7c3aed'], ['Newsletter', '#0ea5e9']],
    contacts: 64,
    fields: [
      { key: 'teamgroesse', label: 'Team size', type: 'number', range: [3, 120] },
      { key: 'tarif', label: "Plan", type: 'select', options: ['Starter', 'Team', 'Business'] },
    ],
    values: [["Status page", 'https://status.shiftworks.example'], ["Support email", 'support@shiftworks.example'], ["Trial (days)", '14']],
    pipeline: 'Cloud customers',
    deals: [
      ['Bright Outlook Home Care – Business', 4788],
      ['East Cross Burgers – Team', 1188],
      ['Market Square Cinema – Team', 1188],
      ['Watch Security – Business', 9576],
      ['Cornfield Bakery chain – pilot', 2388],
      ['South Park Hospital – inquiry', 14400],
      ['Swift Bike Courier – Starter', 588],
      ['Pulse Events Agency – Team', 1188],
      ['Blank property services – Starter', 588],
      ['Zoo hospitality – Business', 4788],
    ],
    calendars: [['Product demo', 30, 'We will walk you through ShiftWorks and answer your questions.']],
    perDay: 1,
    series: ['Sprint-Review', 'FR'],
    form: 'Request a demo',
    funnel: 'ShiftWorks 2.0 waitlist',
    posts: [['Create a shift schedule in 10 minutes', 'Build your first weekly schedule with templates and shift swaps …']],
    products: [
      ['ShiftWorks Team (monthly)', 'Up to 25 employees', 9900],
      ['ShiftWorks Business (monthly)', 'Unlimited employees, with integrations', 39900],
      ['ShiftWorks Starter (monthly)', 'Up to eight employees at one location', 4900],
      ['ShiftWorks Team (annual)', 'Up to 25 employees, two months free', 99000],
      ['ShiftWorks Business (annual)', 'Unlimited employees, with integrations and two months free', 399000],
    ],
    platforms: ['Google', 'Software review site'],
    tickets: 4,
    script: 'Demo call qualification',
    pm: { name: 'Bright Outlook Home Care onboarding', template: 'kunden-onboarding' },
    webinar: 'Live demo: Shift planning without spreadsheets',
    office: [
      ['docx', 'Release notes 1.8', 'ShiftWorks 1.8 – release notes\n\nNew: Shift groups (kitchen, service, warehouse) with their own colors and templates.\n\nNew: The schedule warns you when a shift leaves less than 11 hours of rest.\n\nImproved: CSV import now recognizes accented characters and delimiters automatically.\n\nFixed: Calendar subscriptions now show shift changes within 15 minutes.'],
      ['xlsx', 'Investor KPI update', [['Month', 'MRR (€)', 'Customers', 'Trials', 'Churn (%)'], ['July', 2380, 24, 6, 2.1], ['August', 2790, 28, 7, 0], ['September', 3150, 32, 9, 3.1], ['October', 3520, 35, 8, 0], ['November', 3890, 37, 8, 2.7]]],
    ],
    reports: ['sales'],
    hq: true,
  },
  {
    key: 'shop',
    name: 'Harbor Bean Roastery',
    email: 'hello@harborbean.example',
    address: 'Fish Market 3, 24103 Kiel',
    website: 'https://harborbean.example',
    project: { status: 'live', category: 'Retail', tagline: 'Coffee roastery, cafe, and online store', description: 'Fictional coffee roastery with a shop, online orders, gift cards, classes, and reviews.' },
    companies: [
      ['Compass Cafe', 'Hospitality', 'Kiel'],
      ['Fjord Coworking', 'Office', 'Kiel'],
    ],
    sources: ['In-store', 'Online store', 'Instagram', 'Google', 'Farmers market'],
    tags: [['Loyal customer', '#16a34a'], ['Subscription', '#2563eb'], ['Hospitality', '#a16207'], ['Newsletter', '#0ea5e9'], ['Barista course', '#db2777']],
    contacts: 50,
    fields: [
      { key: 'lieblingsroestung', label: 'Favorite roast', type: 'select', options: ['Espresso', 'Filter', 'Decaf'] },
      { key: 'zubereitung', label: 'Brewing method', type: 'select', options: ['Portafilter', 'Pour-over', 'Automatic machine', 'French press'] },
    ],
    values: [['Shop hours', 'Tue–Sat, 9 a.m.–6 p.m.'], ['Shipping', '€4.90, free over €40'], ['Roast day', 'Freshly roasted every Thursday']],
    deals: [
      ['Fjord Coworking coffee subscription', 1440],
      ['Compass Cafe wholesale delivery', 6200],
      ['Holiday corporate gifts', 1850],
      ['Team barista workshop', 690],
    ],
    calendars: [['Barista course', 120, 'Two hours of hands-on espresso practice at the roastery.']],
    perDay: 1,
    series: ['Roasting schedule', 'TH'],
    form: 'Newsletter sign-up',
    funnel: 'Coffee subscription',
    posts: [['Cafe-quality filter coffee at home', 'Grind size, water temperature, and brew time: three ways to bring out more flavor …']],
    products: [
      ['Harbor Bean espresso (500 g)', 'Chocolate notes, low acidity—great for espresso machines', 1690],
      ['Fjord View filter coffee (500 g)', 'Fruity with notes of berries', 1590],
      ['Night Watch Decaf (250 g)', 'Gently decaffeinated', 990],
      ['Ceramic pour-over set', 'Dripper, carafe, and 100 paper filters', 3900],
    ],
    platforms: ['Google', 'Facebook'],
    tickets: 2,
    webinar: 'Online tasting: Compare three roasts',
    pm: {
      name: 'Holiday season sales',
      tasks: [
        ['Choose coffee for the advent calendar', -28, 3],
        ['Order packaging and labels', -24, 4],
        ['Take product photos for the shop', -14, 2],
        ['Launch the advent calendar in the shop', -8, 1, true],
        ['Pack corporate gifts', 2, 8],
        ['Prepare for peak shipping (temporary help)', 6, 10],
        ['Last shipping day', 31, 1, true],
      ],
    },
    office: [
      ['xlsx', 'December roast plan', [['Roast', 'Origin', 'Quantity (kg)', 'Roast day'], ['Harbor Bean espresso', 'Brazil', 120, 'Thursday'], ['Fjord View filter', 'Ethiopia', 60, 'Thursday'], ['Night Watch Decaf', 'Colombia', 20, 'Every other Thursday'], ['Advent calendar blend', 'Various', 35, 'One-time']]],
      ['docx', 'Pour-over recipe card', 'Cafe-quality filter coffee\n\n1. Grind 15 g of coffee to a medium-fine setting.\n\n2. Rinse the filter paper and preheat the carafe.\n\n3. Pour 30 g of water at 94 °C and let the coffee bloom for 30 seconds.\n\n4. Pour in circles until you reach 250 g total. Total brew time is about three minutes.'],
    ],
    reports: ['revenue'],
    store: true,
  },
];
