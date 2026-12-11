import type { PlanKey } from './demo-seed-data.js';

/**
 * Content for the history and depth of the demo seed (services/demo-seed-history.ts): invented customers, deal kinds,
 * invoice volumes, courses and landing pages per business. Pure data – every name is fictional.
 */

/** Invented businesses for the many deals and customers of the history (no real companies). */
export const CUSTOMER_POOL = [
  'Kornfield Bakery', 'Lindner Driving School', 'Dr. Brandt Dental Practice', 'Springtime Florist', 'Wiedemann Woodworks', 'Hartwig Tax Services',
  'Sunfield Home Care', 'The Linden Inn', 'Krause Tileworks', 'Bridgeway Auto Repair', 'Lotus Yoga Studio', 'Sunrise Vineyard',
  'Rainbow Daycare', 'Fox Painting Co.', 'Faraway Travel', 'Dr. Ahlers Veterinary Clinic', 'Between the Pages Bookshop', 'Northside Gelato',
  'Reinhardt Plumbing', 'Lenz Property Management', 'Aperture 8 Photo Studio', 'Cut & Style Salon', 'Clearview Optics', 'Vollmer Cabinetry',
  'Heller Roofing', 'Maytree Engineering', 'Radiance Skin Care', 'Firefly Events', 'Meadowfield Farm Shop', 'Roth & Kern Law Office',
  'North Star Taxi', 'Haselbach Butcher Shop', 'Summit Climbing Gym', 'Perfect Pitch Music School', 'Evergreen Garden Center', 'Rose Square Pharmacy',
  'Funke Electric Supply', 'Lakeside Hotel', 'Windrose Sailing School', 'Hops & Happiness Brewery', 'Linden Court Realty', 'Colorpoint Print Shop',
  'Motion Room Physiotherapy', 'Momentum Dance School', 'Spoonful Catering', 'King Crate Movers', 'Bright & Clean Services', 'Lock & Key Express',
];

/** Deal kinds per business: title, lowest and highest value in euros. */
export const DEAL_KINDS: Record<PlanKey, [kind: string, min: number, max: number][]> = {
  agency: [['Website redesign', 4800, 9800], ['SEO package', 2400, 4800], ['Online store', 8900, 16500], ['Landing page', 1200, 2400], ['Logo + brand identity', 2200, 4200], ['Google Ads management', 1800, 3600], ['Maintenance contract', 890, 1600], ['Social media package', 2600, 4400], ['Newsletter setup', 700, 1400], ['CRM setup', 2400, 5200]],
  physio: [['Corporate fitness', 3200, 7400], ['Preventive care course', 900, 1800], ['Sports club support', 1800, 3200], ['Massage gift cards', 400, 1100], ['Back care classes', 1400, 2600], ['Running analysis', 450, 900], ['Corporate wellness days', 2400, 4600]],
  craft: [['Solar panel system', 14500, 24800], ['EV charger installation', 2400, 5200], ['Electrical safety inspection', 450, 1400], ['New-build wiring', 16000, 38000], ['Smart home upgrade', 3800, 8200], ['Meter cabinet upgrade', 1800, 3600], ['LED lighting', 2200, 5800], ['Maintenance contract', 2400, 8800], ['Intercom system', 1400, 3200]],
  coach: [['1:1 coaching for 3 months', 1290, 1690], ['Annual membership', 490, 690], ['Company challenge', 2400, 5200], ['Healthy work-from-home workshop', 900, 1800], ['10-session personal training card', 650, 950], ['Weekend retreat', 1900, 2900]],
  saas: [['Business', 3800, 5800], ['Team', 1100, 1300], ['Starter', 500, 700]],
  shop: [['Coffee subscription', 900, 2200], ['Wholesale delivery', 3200, 8400], ['Corporate gifts', 1100, 2600], ['Barista workshop', 450, 900], ['Team coffee-roasting event', 600, 1400]],
};

/** Deals created in the oldest month (the number grows 8 % per month). */
export const DEAL_RATE: Record<PlanKey, number> = { agency: 4, physio: 3, craft: 4, coach: 4, saas: 0, shop: 3 };

/** Invoices in the oldest month (growing 7.5 % per month), the quantity range and – instead of the products – own line items in cents. */
export const REVENUE: Record<PlanKey, { perMonth: number; qtyMax: number; custom?: [name: string, cents: number][] }> = {
  agency: { perMonth: 2, qtyMax: 1, custom: [['Website redesign', 680000], ['Website package S', 249000], ['SEO audit', 69000], ['Logo + brand identity', 320000], ['Google Ads setup', 89000], ['Social media package (quarterly)', 180000], ['Annual maintenance & hosting', 106800], ['Newsletter templates', 95000]] },
  physio: { perMonth: 4, qtyMax: 6 },
  craft: { perMonth: 2, qtyMax: 2, custom: [['9.8 kWp solar panel system', 1890000], ['New-build wiring (deposit)', 2460000], ['Smart home upgrade', 630000], ['11 kW EV charger with installation', 149000], ['Meter cabinet upgrade', 280000], ['Apartment building safety inspection', 189000], ['Electrical system maintenance', 72000]] },
  coach: { perMonth: 3, qtyMax: 3, custom: [['Harbor logistics company challenge', 390000], ['Baltic Sea weekend retreat', 240000], ['Healthy work-from-home workshop', 120000]] },
  saas: { perMonth: 1, qtyMax: 1, custom: [['Onboarding & data migration', 29000], ['Shift-planning training (2 hours)', 34000], ['Custom integration', 120000]] },
  shop: { perMonth: 4, qtyMax: 10, custom: [['Kompass Cafe wholesale delivery', 186000], ['Office coffee subscription (quarterly)', 43200], ['Holiday corporate gifts', 92500]] },
};

/** Subscriptions besides the SaaS book: product name, how many customers, quantity. */
export const SUBSCRIPTIONS: Partial<Record<PlanKey, { product: string; n: number; qty?: number }>> = {
  agency: { product: 'Monthly maintenance', n: 12 },
  physio: { product: 'Monthly preventive care pass', n: 9 },
  craft: { product: 'Monthly electrical system maintenance', n: 8 },
  coach: { product: 'Monthly 1:1 coaching', n: 8 },
  shop: { product: 'Harbor Bean espresso (500 g)', n: 9, qty: 4 },
};

/** A course: modules with lessons [title, text, minutes], a quiz on the first lesson of the second module, enrolments and reviews. */
export interface CoursePlan {
  title: string;
  description: string;
  modules: [title: string, lessons: [title: string, text: string, minutes: number][]][];
  quiz?: { title: string; questions: { text: string; options: [string, boolean][] }[] };
  enroll: number;
  reviews?: [rating: number, title: string, text: string][];
}
const L = (title: string, text: string, minutes = 8): [string, string, number] => [title, text, minutes];
const GOOD: [number, string, string][] = [
  [5, 'Very clearly structured', 'Short lessons with ideas I can actually use in everyday life.'],
  [5, 'Exactly what I needed', 'Finally, a course without jargon. Thank you!'],
  [4, 'Useful and practical', 'One or two more examples would be nice, but otherwise excellent.'],
  [5, 'Highly recommended', 'I saw results after the first week.'],
];

export const COURSE_PLANS: Record<PlanKey, CoursePlan[]> = {
  agency: [
    {
      title: 'Online marketing for local businesses',
      description: 'Northern Lights Digital’s customer academy: build visibility, win inquiries, and collect reviews through short lessons.',
      modules: [
        ['Build visibility', [L('Set up your Google Business Profile', 'Name, category, opening hours, and photos: complete your profile and learn why keeping it current matters more than making it perfect.'), L('Find local search terms', 'Three simple questions can reveal what customers in your area are really searching for.'), L('Review your website in five minutes', 'Loading speed, mobile layout, and a clear way to get in touch: a quick-check checklist.', 12)]],
        ['Win inquiries', [L('A contact form people complete', 'Fewer fields, a clear benefit, and a quick reply: three ways to get more inquiries.'), L('Plan your newsletter', 'How often to send, what to write about, and which subject line to use: a year-long plan you can adapt.'), L('Collect reviews consistently', 'Choose the right moment, ask the right question, and use a message template.', 10)]],
      ],
      quiz: { title: 'Knowledge check: Win inquiries', questions: [{ text: 'What belongs in a complete Google Business Profile?', options: [['Opening hours, category, and photos', true], ['Only the business name', false], ['A logo photo is enough', false]] }, { text: 'Why do current opening hours matter?', options: [['Customers rely on them; incorrect details damage trust', true], ['They make no difference', false]] }] },
      enroll: 22,
      reviews: GOOD,
    },
  ],
  physio: [
    {
      title: 'Everyday back health',
      description: 'Ten minutes a day: practical exercises and tips for work, home, and your free time.',
      modules: [
        ['The basics', [L('How your back works', 'A short guide to the spine, discs, and muscles—and why movement helps.', 6), L('Sit well and stand up more often', 'The best sitting position is your next one. Three short breaks each hour can ease back strain.', 7), L('Warm up in two minutes', 'A short morning routine for your shoulders, hips, and upper back.', 5)]],
        ['Build strength', [L('Plank variations', 'Move from beginner to advanced versions while avoiding common mistakes.', 9), L('Mobilize your upper back', 'Gentle rotations can release tension in your upper back.', 8), L('Your four-week plan', 'What to train and when, plus ways to track your progress.', 6)]],
      ],
      quiz: { title: 'Quiz: Keep your back healthy at work', questions: [{ text: 'How often should you get up briefly at the office?', options: [['Several times an hour', true], ['Once a day', false]] }] },
      enroll: 26,
      reviews: GOOD,
    },
  ],
  craft: [
    {
      title: 'Understanding solar power',
      description: 'A course for homeowners and property managers: learn how solar systems work, what they cost, and which incentives may be available.',
      modules: [
        ['The basics', [L('How a solar system works', 'Solar panels, an inverter, and a meter: how sunlight becomes usable electricity.', 9), L('How large should the system be?', 'Roof area, orientation, and energy use determine the right size.', 8), L('Battery storage: yes or no?', 'When battery storage may be worthwhile—and when it may not be.', 10)]],
        ['Planning and operation', [L('From inquiry to installation', 'An overview of the process, timing, and utility registration.', 9), L('Maintenance and monitoring', 'What you can check yourself and when to call a specialist.', 7), L('Incentives and taxes', 'A brief overview—always confirm the details with your tax adviser.', 8)]],
      ],
      quiz: { title: 'Quiz: Solar power basics', questions: [{ text: 'What converts the panels’ direct current into alternating current?', options: [['The inverter', true], ['The meter', false], ['The battery', false]] }] },
      enroll: 18,
      reviews: GOOD,
    },
  ],
  coach: [
    {
      title: 'Get fit in 30 days',
      description: 'Four weeks, twelve videos, and one beginner-friendly plan.',
      modules: [
        ['Week 1: Foundations', [L('Welcome and your plan', 'Learn how to use the course: your weekly schedule, training days, and starting photo.', 6), L('Warm up properly', 'Five minutes that can help prevent injuries.', 7), L('Full-body basics (15 min)', 'Squats, push-ups, and rows: foundational moves with technique tips.', 15)]],
        ['Week 2: Build strength', [L('Full-body workout (20 min)', 'Your first complete workout, with options for beginners and advanced trainees.', 20), L('Morning mobility', 'Gentle movement for a comfortable start to the day.', 10), L('Nutrition: a simple weekly plan', 'A shopping list, three basic recipes, and a weekly checklist.', 12)]],
        ['Week 3: Endurance', [L('Intervals for beginners', 'Short, challenging efforts and easy recovery periods to build endurance.', 14), L('Sleep and recovery', 'Why progress happens while you rest.', 8), L('Stay motivated', 'Small routines to help you keep going.', 7)]],
        ['Week 4: Keep it going', [L('Your final check-in', 'Repeat the basics from week one and compare them with your starting point.', 18), L('What comes next', 'Your plan for the next 90 days.', 6)]],
      ],
      quiz: { title: 'Quiz: Training and warm-ups', questions: [{ text: 'Why should you warm up before training?', options: [['To help prevent injuries', true], ['Because it is mandatory', false]] }, { text: 'How long should a warm-up routine last at minimum?', options: [['About five minutes', true], ['One hour', false]] }] },
      enroll: 34,
      reviews: GOOD,
    },
    {
      title: 'Nutrition made simple',
      description: 'Improve your eating habits step by step, without strict rules or calorie counting.',
      modules: [
        ['The basics', [L('What your body really needs', 'Protein, carbohydrates, and fats explained clearly and without dogma.', 9), L('Use your plate as a guide', 'Build a balanced plate without weighing your food.', 6)]],
        ['Everyday habits', [L('Meal prep for busy people', 'Two hours on Sunday can make for five easier days.', 14), L('Snacks and cravings', 'What can help when hunger strikes.', 8), L('Eating away from home', 'Tips for cafeterias, restaurants, and business trips.', 7)]],
        ['Stay on track', [L('Plan for setbacks', 'One slip is not failure—here is how to move forward.', 7)]],
      ],
      enroll: 21,
      reviews: GOOD,
    },
    {
      title: 'Mobility and back care',
      description: 'Daily routines for comfortable movement in your hips, shoulders, and spine.',
      modules: [
        ['Mobility', [L('Open up your hips', 'Five exercises for stiff hips.', 10), L('Shoulders and neck', 'Ease tension from working at a screen.', 9)]],
        ['Stability', [L('Core strength without equipment', 'A 12-minute routine for your core.', 12), L('Your weekly plan', 'Three short sessions a week are enough.', 6)]],
      ],
      enroll: 16,
      reviews: GOOD,
    },
  ],
  saas: [
    {
      title: 'ShiftWorks Academy: Master shift planning',
      description: 'An onboarding course for new customers: from your first schedule to shift swaps and payroll exports.',
      modules: [
        ['Getting started', [L('Add your team and locations', 'Import employees, assign roles, and set up locations.', 7), L('Build shift templates', 'Create morning, evening, and overnight shift templates once and reuse them.', 9), L('Create your first weekly schedule', 'Go from a blank schedule to a published plan in ten minutes.', 10)]],
        ['Advanced features', [L('Shift swaps and time-off requests', 'Let your team swap shifts, with approval from a manager.', 8), L('Rules and rest periods', 'Set minimum rest periods, maximum hours, and schedule alerts.', 9), L('Reports and exports', 'Review hours and premiums by employee and export payroll data.', 8)]],
        ['Integrations', [L('Calendar subscriptions and reminders', 'Add shifts to a mobile calendar and get reminders by email.', 6), L('Work securely: permissions and privacy', 'See who can access each item and how to review access.', 8)]],
      ],
      quiz: { title: 'Quiz: Your first shift schedule', questions: [{ text: 'What are shift templates for?', options: [['Quickly adding recurring shifts', true], ['Deleting employees', false]] }, { text: 'Who approves a shift swap?', options: [['A manager', true], ['No one', false]] }] },
      enroll: 30,
      reviews: GOOD,
    },
  ],
  shop: [
    {
      title: 'Coffee know-how: From bean to cup',
      description: 'Roasting, grind size, and brewing in a barista course for home.',
      modules: [
        ['The coffee bean', [L('Varieties and growing regions', 'Arabica and Robusta, growing altitude, and how they affect flavor.', 9), L('How roast level affects flavor', 'A hands-on tasting of light, medium, and dark roasts.', 10), L('Keep coffee fresh', 'Light, air, and heat work against freshness—learn how to store coffee well.', 6)]],
        ['Brewing', [L('Understand grind size', 'Why grind size is one of the most important variables.', 8), L('Brew with a pour-over dripper', 'Step by step: water temperature, brew time, and pouring technique.', 12), L('Espresso with a portafilter machine', 'Learn dosing, tamping, and extraction.', 14)]],
      ],
      quiz: { title: 'Quiz: Coffee basics', questions: [{ text: 'What has the greatest effect on flavor?', options: [['Grind size', true], ['The color of the cup', false]] }] },
      enroll: 24,
      reviews: GOOD,
    },
  ],
};

/** Landing pages and funnels besides the website: what is on them and how much traffic they get. */
export interface SitePlan {
  name: string;
  template: 'leadmagnet' | 'booking' | 'blank';
  pages?: { name: string; slug: string; blocks: Record<string, any>[] }[];
  /** Visitors per day at the start of the 60 days (it grows to about 1.6×). */
  traffic: number;
  /** Share of the visitors that continue to the next page. */
  flow: number[];
  conversion: 'form' | 'booking' | 'purchase';
}
const hero = (heading: string, subheading: string, extra: Record<string, any> = {}) => ({ type: 'hero', heading, subheading, align: 'center', ...extra });
const webinar = (title: string, sub: string, thanks: string, replay: string): NonNullable<SitePlan['pages']> => [
  { name: 'Registration', slug: 'anmeldung', blocks: [hero(title, sub, { button_text: 'Save my spot', button_url: '#anmeldung' }), { type: 'form', form_id: '', heading: 'Sign up now' }] },
  { name: 'Thank you', slug: 'danke', blocks: [hero('You are in! 🎉', thanks)] },
  { name: 'Replay', slug: 'replay', blocks: [hero('Watch the replay', replay)] },
];
export const SITE_PLANS: Record<PlanKey, SitePlan[]> = {
  agency: [
    { name: 'Introductory call booking page', template: 'booking', traffic: 9, flow: [1], conversion: 'booking' },
    { name: 'SEO check landing page', template: 'leadmagnet', traffic: 14, flow: [0.34, 1], conversion: 'form' },
    { name: 'Webinar: Get more inquiries from Google', template: 'blank', traffic: 11, flow: [0.42, 0.7, 0.5], conversion: 'form', pages: webinar('Get more inquiries from Google', 'Live webinar: Improve your Google profile in 45 minutes.', 'We will email you the webinar link.', 'Download the recording and slides.') },
  ],
  physio: [
    { name: 'Online appointment booking', template: 'booking', traffic: 18, flow: [1], conversion: 'booking' },
    { name: 'Preventive care course landing page', template: 'leadmagnet', traffic: 12, flow: [0.3, 1], conversion: 'form' },
    { name: 'Webinar: Office back pain', template: 'blank', traffic: 8, flow: [0.4, 0.65, 0.45], conversion: 'form', pages: webinar('Back pain at the office?', 'Free live webinar with our physiotherapists.', 'We will email you the access link.', 'Watch the replay and download the exercise sheet.') },
  ],
  craft: [
    { name: 'On-site consultation booking', template: 'booking', traffic: 8, flow: [1], conversion: 'booking' },
    { name: 'EV charger offer landing page', template: 'leadmagnet', traffic: 12, flow: [0.28, 1], conversion: 'form' },
    { name: 'Webinar: Solar power for homeowners', template: 'blank', traffic: 7, flow: [0.38, 0.6, 0.4], conversion: 'form', pages: webinar('Solar power for homeowners', 'A licensed electrician explains costs, incentives, and the process live.', 'We will email you the link.', 'Download the recording and checklist.') },
  ],
  coach: [
    { name: '1:1 coaching application page', template: 'booking', traffic: 16, flow: [1], conversion: 'booking' },
    { name: 'Free workout plan landing page', template: 'leadmagnet', traffic: 26, flow: [0.36, 1], conversion: 'form' },
    { name: 'Webinar funnel: Masterclass', template: 'blank', traffic: 20, flow: [0.45, 0.72, 0.5], conversion: 'purchase', pages: webinar('Masterclass: Get fit despite a desk job', 'Live webinar with Q&A and a bonus for every attendee.', 'Check your inbox for all the details.', 'Watch the replay and get 48 hours of savings on “Get fit in 30 days.”') },
  ],
  saas: [
    { name: 'Free trial landing page', template: 'leadmagnet', traffic: 38, flow: [0.34, 1], conversion: 'form' },
    { name: 'Product demo booking page', template: 'booking', traffic: 14, flow: [1], conversion: 'booking' },
    { name: 'Webinar: Shift planning without spreadsheets', template: 'blank', traffic: 22, flow: [0.44, 0.7, 0.48], conversion: 'form', pages: webinar('Shift planning without spreadsheets', 'Live demo with Q&A: Schedule your team in ten minutes.', 'We will see you at the webinar—the link is on its way.', 'Download the recording, slides, and free-trial voucher.') },
  ],
  shop: [
    { name: 'Coffee sampler landing page', template: 'leadmagnet', traffic: 16, flow: [0.32, 1], conversion: 'purchase' },
    { name: 'Barista course booking', template: 'booking', traffic: 8, flow: [1], conversion: 'booking' },
    { name: 'Online coffee tasting', template: 'blank', traffic: 9, flow: [0.4, 0.66, 0.45], conversion: 'form', pages: webinar('Online coffee tasting', 'Three roasts, one evening—the sampler will arrive by mail first.', 'Your sampler is on its way.', 'Watch the tasting replay.') },
  ],
};
