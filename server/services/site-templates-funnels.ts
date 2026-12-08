import {
  benefits,
  btn,
  calendarBlock,
  card,
  col,
  collectionBlock,
  contact,
  ctaBand,
  faq,
  formBlock,
  h,
  heroCenter,
  heroSplit,
  legalPages,
  p,
  productBlock,
  row,
  section,
  stats,
  steps,
  testimonials,
  twoCols,
  type SiteTemplate,
  type TemplatePage,
} from './site-templates-kit.js';

/**
 * Template gallery, part 2: funnels and campaign pages – lead magnet, webinar, course sales page, event, link in bio, newsletter,
 * podcast, product launch, video sales letter, application and call booking. Funnels have no navigation (nothing leads away from the
 * goal), only the legal links in the footer. After the form the visitor goes to the "Danke" page (set when the template is applied).
 */

const thanks = (title: string, text: string, extra: ReturnType<typeof p>[] = []): TemplatePage => ({
  name: "Thank you",
  slug: 'danke',
  seo: { title: `${title} – {{firma}}`, noindex: true },
  blocks: [heroCenter({ title, lead: text, pad: 96, bg: 'token:surface' }), ...(extra.length ? [section(row([col(12, extra)]), { width: 'narrow', pad_y: 32 })] : [])],
});
const footer = { text: '© {{firma}}' };

export const FUNNEL_TEMPLATES: SiteTemplate[] = [
  // ------------------------------------------------------------------------------------------------------------ Lead-Magnet
  {
    id: 'leadmagnet',
    name: 'Lead magnet (checklist or e-book)',
    category: 'Lead-Funnel',
    kind: 'funnel',
    description: 'An opt-in page and a thank-you page for offering a PDF, checklist, template, or short course.',
    tags: ['Opt-in', "Checklist", 'Email list'],
    tokens: { colors: { brand: '#2563eb', accent: '#f59e0b', surface: '#eff6ff' }, fonts: { heading: 'modern', body: 'modern' }, radius: { sm: 8, md: 14, lg: 24 } },
    footer,
    needs: ['form'],
    form: 'optin',
    thanks: 'danke',
    legal: ['impressum', 'datenschutz'],
    pages: [
      {
        name: 'Opt-in',
        slug: 'start',
        seo: { title: 'Free checklist from {{firma}}', description: 'Sign up and get the checklist by email right away.' },
        blocks: [
          heroSplit({ eyebrow: 'Free download', title: 'A 10-point checklist to get you started', lead: 'See what you need, what to do first, and which mistakes to avoid on one page.', aside: [formBlock('Get the free checklist', {})], bg: 'token:surface', note: 'No spam. Unsubscribe at any time.' }),
          benefits('What you will get', [['✅', 'A clear plan', 'Ten steps in the order you need them.'], ['⏱️', 'Save time', 'Start with the right task without having to look it up.'], ['🎯', 'Common mistakes', 'See where most people get stuck and how to avoid it.']]),
          testimonials('What readers say', [['Finally, a plan that feels manageable.', 'Sabine K.'], ['Short, specific, and easy to put into practice.', 'Markus T.']], { bg: 'token:surface' }),
        ],
      },
      thanks('Thanks! Check your inbox', 'Your checklist is on its way. If it does not arrive within a few minutes, check your spam folder.', [p('**Tip:** Add our email address to your contacts so you do not miss future messages.', { align: 'center' })]),
      ...legalPages(),
    ],
  },

  // --------------------------------------------------------------------------------------------------------------- Webinar
  {
    id: 'webinar',
    name: 'Webinar funnel',
    category: 'Events & Webinare',
    kind: 'funnel',
    description: 'Registration with a countdown, a confirmation page, and a replay page with an offer for live or on-demand webinars.',
    tags: ['Webinar', 'Registration', 'Countdown', 'Replay'],
    tokens: { colors: { brand: '#6d28d9', accent: '#f59e0b', surface: '#f5f3ff' }, fonts: { heading: 'geometric', body: 'modern' }, radius: { sm: 8, md: 14, lg: 24 } },
    footer,
    needs: ['form', 'product'],
    form: 'registration',
    thanks: 'bestaetigung',
    legal: ['impressum', 'datenschutz', 'widerruf'],
    pages: [
      {
        name: 'Registration',
        slug: 'anmeldung',
        seo: { title: 'Free live webinar – {{firma}}', description: 'Learn the process step by step in 60 minutes. Register for free.' },
        blocks: [
          heroSplit({ eyebrow: 'Free live webinar', title: 'Get your first result in 60 minutes', lead: 'We will walk through three steps to get started and answer questions at the end. We will email you the recording.', aside: [card([{ type: 'countdown', until: '{{in7days}}', align: 'center', padding: 0 }, p('**Next session:** in 7 days at 19:00', { align: 'center' }), formBlock('Reserve your spot', {})], { bg: 'token:bg', shadow: 'lg' })], bg: 'token:surface' }),
          benefits('What you will learn', [['1️⃣', 'The basics', 'What to focus on and what you can skip.'], ['2️⃣', 'The plan', 'A step-by-step guide you can put into practice right away.'], ['3️⃣', 'Mistakes to avoid', 'Common setbacks and how to avoid them.']]),
          section(row([col(12, [h('Your host', 2), p('I have spent years helping people put these ideas into practice. I will share the methods that work best and answer your questions live.')])]), { width: 'narrow', bg: 'token:surface' }),
          ctaBand('Join the webinar', 'Space is limited. Register now to save your place.', ["Register now", 'page:anmeldung']),
        ],
      },
      {
        name: "Confirmation",
        slug: 'bestaetigung',
        seo: { title: 'You are registered – {{firma}}', noindex: true },
        blocks: [heroCenter({ title: 'You are registered! 🎉', lead: 'We emailed you the webinar link. Add the session to your calendar so you have it handy.', bg: 'token:surface', pad: 80 }), section(row([col(12, [{ type: 'countdown', until: '{{in7days}}', align: 'center', padding: 0 }, p('**How to prepare:** Write down two questions you want answered and have a pen handy.', { align: 'center' })])]), { width: 'narrow', pad_y: 40 })],
      },
      {
        name: 'Replay and offer',
        slug: 'replay',
        seo: { title: 'Webinar recording – {{firma}}', noindex: true },
        blocks: [
          heroCenter({ title: 'The recording', lead: 'Watch the webinar again at your own pace.', pad: 56 }),
          section(row([col(12, [{ type: 'video', url: '', title: 'Webinar recording' }])]), { width: 'normal', pad_y: 8 }),
          section(row([col(12, [h('Your next step', 2, { align: 'center' }), productBlock({ heading: '', badge: 'Available through the end of the week' })])]), { width: 'narrow', bg: 'token:surface' }),
        ],
      },
      ...legalPages(true),
    ],
  },

  // ------------------------------------------------------------------------------------------------------------ Kurs-Verkauf
  {
    id: 'kurs-verkauf',
    name: 'Course sales',
    category: 'Verkauf & Kurse',
    kind: 'funnel',
    description: 'A course sales page with a syllabus, testimonials, pricing, a guarantee, FAQs, and an order confirmation page.',
    tags: ['Online course', 'Sales page', 'Checkout', "Withdrawal"],
    tokens: { colors: { brand: '#1d4ed8', accent: '#f59e0b', surface: '#eff6ff' }, fonts: { heading: 'modern', body: 'modern' }, radius: { sm: 8, md: 14, lg: 24 } },
    footer,
    needs: ['product'],
    legal: ['impressum', 'datenschutz', 'widerruf'],
    pages: [
      {
        name: 'Sales page',
        slug: 'kurs',
        seo: { title: '{{firma}} – A step-by-step online course', description: 'Learn step by step with video lessons, templates, and a community. Includes a 30-day money-back guarantee.' },
        blocks: [
          heroCenter({ eyebrow: 'Online course', title: 'Get your first result in six weeks', lead: 'Follow video lessons and use ready-made templates with support from other learners.', primary: ['Get started', '#angebot'], secondary: ['See what is included', '#inhalt'], bg: 'token:surface', pad: 104, width: 'normal', note: '✔ Instant access   ✔ 30-day money-back guarantee   ✔ Lifetime access' }),
          benefits('Does this sound familiar?', [['😵', 'Too much information', 'You have read plenty of advice and still need a clear plan.'], ['⏳', 'Limited time', 'You need a plan that fits your schedule.'], ['🤷', 'Doubts about your progress', 'You want to know whether you are on the right track.']], { bg: 'token:bg' }),
          section(row([col(12, [{ type: 'steps', heading: 'What the course covers', anchor: 'inhalt', padding: 0, align: 'center', items: [{ title: 'Week 1: Foundations', text: 'Define your goal, audience, and offer.' }, { title: 'Weeks 2–3: Build', text: 'Put each part in place step by step.' }, { title: 'Weeks 4–5: Refine', text: 'Test your work, make improvements, and avoid common mistakes.' }, { title: 'Week 6: Launch', text: 'Plan your launch and find your first customers.' }] }])]), { bg: 'token:surface' }),
          stats([['350+', 'Participants'], ['4.8/5', "Rating"], ['6 weeks', 'to get results']]),
          testimonials('What participants say', [['I achieved more in two weeks than I had in the previous year.', 'Sabine K.'], ['Clearly structured and easy to put into practice.', 'Markus T.'], ['The community kept me motivated.', 'Julia R.']], { bg: 'token:surface' }),
          section(row([col(12, [h('The offer', 2, { align: 'center' }), productBlock({ highlight: true, badge: 'Popular', button_text: "Order now" })])]), { width: 'narrow', anchor: 'angebot' }),
          section(row([col(12, [h('30-day money-back guarantee', 2, { align: 'center' }), p('Try the course for 30 days. If it is not a good fit, contact us for a refund. Your right of withdrawal still applies.', { align: 'center' })])]), { width: 'narrow', bg: 'token:surface' }),
          faq([['Who is the course for?', 'Anyone looking for a structured way to get started. No prior knowledge is required.'], ['How long do I have access?', 'You have lifetime access, including new content at no charge.'], ['How much time should I set aside?', 'Plan for 2 to 3 hours per week.'], ['Will I get an invoice, and can I pay in instalments?', 'You receive an invoice showing VAT. You can pay by card or SEPA.']]),
        ],
      },
      thanks('Thank you for your order!', 'We received your payment. Your access details and invoice will arrive by email in a few minutes.', [p('**Next steps**\n\n1. Open the email and confirm your access.\n\n2. Start with lesson 1.\n\n3. Introduce yourself to the community.', { align: 'center' })]),
      ...legalPages(true),
    ],
  },

  // ---------------------------------------------------------------------------------------------------------------- Event
  {
    id: 'event',
    name: 'Event and conference',
    category: 'Events & Webinare',
    kind: 'funnel',
    description: 'A landing page for conferences, workshops, and meetups with a programme, speakers, tickets, and FAQs.',
    tags: ['Event', 'Tickets', "Programme", 'Countdown'],
    tokens: { colors: { brand: '#c2410c', accent: '#0f172a', surface: '#fff7ed' }, fonts: { heading: 'geometric', body: 'modern' }, radius: { sm: 8, md: 14, lg: 24 }, scale: { base: 17, ratio: 1.32 } },
    footer,
    needs: ['product'],
    legal: ['impressum', 'datenschutz', 'widerruf'],
    pages: [
      {
        name: 'Event',
        slug: 'event',
        seo: { title: '{{firma}} – The event of the year', description: 'A day of talks, practical workshops, and networking. Get your ticket.' },
        blocks: [
          heroCenter({ eyebrow: 'Conference · In person and online', title: 'A day to learn, practise, and meet peers', lead: 'Join practical talks and workshops, and make time to meet people working on similar challenges.', primary: ['Get your ticket', '#tickets'], secondary: ['View the programme', '#programm'], bg: '#0f172a', pad: 120, width: 'normal' }),
          section(row([col(12, [{ type: 'countdown', until: '{{in30days}}', align: 'center', padding: 0 }])]), { pad_y: 32 }),
          stats([['12', 'Speakers'], ['300', 'Participants'], ['6', 'Workshops'], ['1', 'Day of networking']], { bg: 'token:surface' }),
          section(row([col(12, [{ type: 'steps', heading: 'The programme', anchor: 'programm', align: 'center', padding: 0, items: [{ title: '09:00 · Arrival', text: 'Coffee, registration, and introductions.' }, { title: '10:00 · Keynote', text: 'A look at what comes next.' }, { title: '11:30 · Workshops', text: 'Choose from six hands-on sessions.' }, { title: '14:00 · Panel and discussion', text: 'A panel discussion with audience questions.' }] }])]), { pad_y: 72 }),
          benefits('What to expect', [['🎤', 'Practical talks', 'Lessons from real projects, without sales pitches.'], ['🛠️', 'Workshops', 'Work in small groups on ideas you can apply right away.'], ['🤝', "Network", 'Meet people who share your interests.']], { bg: 'token:surface' }),
          section(row([col(12, [h('Tickets', 2, { align: 'center' }), productBlock({ highlight: true, badge: 'Early Bird' })])]), { width: 'narrow', anchor: 'tickets' }),
          faq([['Where is the event?', 'Your ticket email includes the address and travel directions.'], ['Can I transfer my ticket?', 'Yes. Contact us up to seven days before the event to transfer your ticket at no charge.'], ['Will there be a recording?', 'Yes. All attendees receive recordings of the talks.']], 'Questions and answers', { bg: 'token:surface' }),
        ],
      },
      thanks('Your ticket is confirmed!', 'We emailed you the confirmation and your ticket. See you soon!'),
      ...legalPages(true),
    ],
  },

  // ---------------------------------------------------------------------------------------------------------- Link in Bio
  {
    id: 'link-in-bio',
    name: 'Link in bio',
    category: 'Persönlich',
    kind: 'funnel',
    description: 'A page for Instagram, TikTok, or YouTube with a photo, short bio, and buttons for your important links.',
    tags: ["Social media", "Links", 'Creator'],
    tokens: { colors: { brand: '#111827', accent: '#ec4899', bg: '#f8fafc', surface: '#e2e8f0' }, fonts: { heading: 'rounded', body: 'rounded' }, radius: { sm: 12, md: 999, lg: 28 } },
    footer,
    needs: [],
    legal: ['impressum', 'datenschutz'],
    pages: [
      {
        name: "Links",
        slug: 'links',
        seo: { title: '{{firma}} – All links', description: 'Find all my links in one place.' },
        layout: {},
        blocks: [
          section(
            row([
              col(12, [
                h('{{firma}}', 1, { align: 'center' }),
                p('I share practical ideas for making the most of your day. Find my main links below.', { align: 'center', color: 'token:muted' }),
                btn('📘 Get the free guide', '#', { align: 'center' }),
                btn('🎥 Watch the latest video', '#', { align: 'center' }),
                btn('📅 Book a free call', '#', { align: 'center' }),
                btn('🛒 Visit the shop', '#', { align: 'center' }),
                btn('✉️ Subscribe to the newsletter', '#', { align: 'center' }),
              ]),
            ]),
            { width: 'narrow', pad_y: 56 },
          ),
        ],
      },
      ...legalPages(),
    ],
  },

  // ----------------------------------------------------------------------------------------------------------- Newsletter
  {
    id: 'newsletter',
    name: 'Newsletter sign-up',
    category: 'Lead-Funnel',
    kind: 'funnel',
    description: 'A sign-up page that explains what readers will get, shows sample topics, and supports email confirmation.',
    tags: ['Newsletter', 'Opt-in', 'Creator'],
    tokens: { colors: { brand: '#0f766e', accent: '#f59e0b', surface: '#f0fdfa' }, fonts: { heading: 'serif', body: 'humanist' }, radius: { sm: 8, md: 14, lg: 24 } },
    footer,
    needs: ['form'],
    form: 'optin',
    thanks: 'danke',
    legal: ['impressum', 'datenschutz'],
    pages: [
      {
        name: 'Registration',
        slug: 'newsletter',
        seo: { title: 'Newsletter – {{firma}}', description: 'A weekly email with ideas, practical tips, and useful links.' },
        blocks: [
          heroSplit({ eyebrow: 'Every Thursday', title: 'A newsletter you will want to open', lead: 'Get one idea, a practical tip, and three useful links each week. It takes five minutes to read.', aside: [formBlock('Subscribe for free', {})], bg: 'token:surface', note: 'Unsubscribe in one click. We keep your data private.' }),
          benefits('What to expect', [['💡', 'One idea', 'A fresh way to think about a familiar problem.'], ['🛠️', 'One tip', 'Something you can try right away without any prior knowledge.'], ['🔗', 'Three links', 'Useful things from around the web, picked by hand.']]),
          testimonials('What readers say', [['The one newsletter I never delete without reading.', 'Sabine K.'], ['Short, smart, and useful.', 'Markus T.']], { bg: 'token:surface' }),
        ],
      },
      thanks('Almost done!', 'Check your inbox and click the confirmation link to finish subscribing.'),
      ...legalPages(),
    ],
  },

  // ----------------------------------------------------------------------------------------------------------------- Podcast
  {
    id: 'podcast',
    name: 'Podcast',
    category: 'Persönlich',
    kind: 'website',
    description: 'A podcast site with an episode list, subscribe buttons, an about page, and a guest inquiry form.',
    tags: ['Podcast', 'Episodes', "Subscription"],
    tokens: { colors: { brand: '#9333ea', accent: '#f97316', surface: '#faf5ff' }, fonts: { heading: 'rounded', body: 'modern' }, radius: { sm: 10, md: 16, lg: 28 } },
    header: { cta_text: 'Subscribe to the podcast', cta_url: 'home', sticky: true },
    menu: [['Episodes', 'home'], ['About the podcast', 'ueber'], ['Become a guest', 'gast']],
    footer: { text: '© {{firma}}' },
    needs: ['form'],
    form: 'contact',
    collections: [{ preset: 'projects', name: 'Episodes', slug: 'folgen', singular: 'Episode', samples: true }],
    legal: ['impressum', 'datenschutz'],
    search: true,
    pages: [
      {
        name: 'Episodes',
        slug: 'home',
        seo: { title: '{{firma}} – The podcast', description: 'Conversations that stay with you. New episodes every two weeks.' },
        blocks: [
          heroCenter({ eyebrow: 'New episode every two weeks', title: 'Conversations that stay with you', lead: 'We have candid conversations with people making a difference.', primary: ['Listen on Spotify', '#'], secondary: ['Listen on Apple Podcasts', '#'], bg: 'token:surface', pad: 96 }),
          section(row([col(12, [h('Latest episodes', 2, { align: 'center' }), collectionBlock('projects', { limit: 6, layout: 'list', columns: 1 })])]), { width: 'wide' }),
          ctaBand('Get every new episode', 'Subscribe in your favourite podcast app.', ['Subscribe now', '#'], { style: 'dark' }),
        ],
      },
      { name: 'About the podcast', slug: 'ueber', seo: { title: 'About the podcast – {{firma}}' }, blocks: [twoCols([h('What the podcast is about', 1), p('Meet people who have taken their own path. We ask about the decisions that got them there.\n\nEach episode is around 40 minutes, a good fit for a commute.')], [card([h('Your host', 3), p('Add a short introduction to the host here.')], { shadow: 'md' })], { pad_y: 80 }, [7, 5])] },
      { name: 'Become a guest', slug: 'gast', seo: { title: 'Become a guest – {{firma}}' }, blocks: [contact('Have a story to share?', 'Tell us what you would like to talk about. We will get back to you within a week.', formBlock('Suggest a topic'))] },
      ...legalPages(),
    ],
  },

  // -------------------------------------------------------------------------------------------------------- Produkt-Launch
  {
    id: 'produkt-launch',
    name: 'Product launch',
    category: 'Verkauf & Kurse',
    kind: 'funnel',
    description: 'A product launch page with a countdown, benefits, pricing, FAQs, and an order confirmation page.',
    tags: ['Launch', 'Countdown', "Product", 'Checkout'],
    tokens: { colors: { brand: '#047857', accent: '#f59e0b', surface: '#ecfdf5' }, fonts: { heading: 'modern', body: 'modern' }, radius: { sm: 8, md: 14, lg: 24 } },
    footer,
    needs: ['product'],
    legal: ['impressum', 'datenschutz', 'widerruf'],
    pages: [
      {
        name: "Landing page",
        slug: 'launch',
        seo: { title: '{{firma}} – The product you have been waiting for', description: 'Available at an introductory price for a limited time.' },
        blocks: [
          heroSplit({ eyebrow: 'Just launched', title: 'The product you have been waiting for', lead: 'Simple to use and ready right out of the box. Get the introductory price while it lasts.', primary: ["Get the launch price", '#angebot'], secondary: ['See the benefits', '#vorteile'], bg: 'token:surface', aside: [card([{ type: 'countdown', until: '{{in7days}}', align: 'center', padding: 0 }, p('The introductory price ends in…', { align: 'center' })], { bg: 'token:bg', shadow: 'lg' })] }),
          section(row([col(12, [{ type: 'features', heading: 'Why it is worth it', anchor: 'vorteile', align: 'center', padding: 0, items: [{ icon: '⚡', title: 'Ready to use', text: 'Unpack it, plug it in, and get started.' }, { icon: '🧠', title: 'Designed with care', text: 'Developed with feedback from more than 200 tests.' }, { icon: '🌱', title: 'Built to last', text: 'Durable, repairable, and responsibly made.' }] }])]), {}),
          testimonials('What early customers say', [['I wish I had bought it sooner.', 'Sabine K.'], ['It just works.', 'Markus T.'], ['Great value for the price.', 'Julia R.']], { bg: 'token:surface' }),
          section(row([col(12, [h('The offer', 2, { align: 'center' }), productBlock({ highlight: true, badge: 'Introductory price' })])]), { width: 'narrow', anchor: 'angebot' }),
          faq([['When will I get my order?', 'Digital products are available immediately after payment. Physical orders arrive within 3 to 5 business days.'], ['Can I return it?', 'Yes. You have 14 days to withdraw. See the withdrawal policy for details.'], ['Which payment methods can I use?', 'Card, SEPA Direct Debit, Apple Pay, and Google Pay.']], "Frequently asked questions", { bg: 'token:surface' }),
        ],
      },
      thanks('Thank you for your order!', 'We emailed your confirmation with the details.'),
      ...legalPages(true),
    ],
  },

  // ------------------------------------------------------------------------------------------------------------------- VSL
  {
    id: 'vsl',
    name: 'Video sales letter',
    category: 'Verkauf & Kurse',
    kind: 'funnel',
    description: 'A page with a headline, sales video, and offer for consulting, coaching, or digital products.',
    tags: ['Video', "Sale", 'Coaching'],
    tokens: { colors: { brand: '#ef4444', accent: '#facc15', bg: '#0b1020', text: '#f8fafc', muted: '#cbd5e1', surface: '#151b32', line: '#2a3358', success: '#34d399', danger: '#f87171' }, fonts: { heading: 'geometric', body: 'modern' }, radius: { sm: 8, md: 14, lg: 22 } },
    footer,
    needs: ['product'],
    legal: ['impressum', 'datenschutz', 'widerruf'],
    pages: [
      {
        name: 'Video',
        slug: 'video',
        seo: { title: 'Watch the video first – {{firma}}' },
        blocks: [
          heroCenter({ eyebrow: 'Watch the video', title: 'How to get your first result in 30 days', lead: 'Watch the short video to see whether this offer suits you.', pad: 56, width: 'narrow' }),
          section(row([col(12, [{ type: 'video', url: '', title: 'Video: How it works' }])]), { width: 'normal', pad_y: 8 }),
          section(row([col(12, [{ type: 'button', text: 'I want to get started', url: '#angebot', align: 'center' }, p('See how it works in under three minutes.', { align: 'center', color: 'token:muted' })])]), { pad_y: 24 }),
          testimonials("Results", [['I landed my first three customers after four weeks.', 'Sabine K.'], ['The instructions were clear and easy to follow.', 'Markus T.'], ['I wish I had started sooner.', 'Julia R.']]),
          section(row([col(12, [productBlock({ highlight: true })])]), { width: 'narrow', anchor: 'angebot' }),
        ],
      },
      thanks('Welcome aboard!', 'We received your order. We will email you the details.'),
      ...legalPages(true),
    ],
  },

  // -------------------------------------------------------------------------------------------------------- Termin-Funnel
  {
    id: 'termin-funnel',
    name: 'Application and booking funnel',
    category: 'Lead-Funnel',
    kind: 'funnel',
    description: 'Applicants for a consulting or coaching programme fill in a form, book a call, and see a confirmation page.',
    tags: ['Application', 'Consultation', "Appointment booking", 'High-Ticket'],
    tokens: { colors: { brand: '#0f172a', accent: '#d97706', surface: '#f1f5f9' }, fonts: { heading: 'serif', body: 'modern' }, radius: { sm: 6, md: 10, lg: 18 } },
    footer,
    needs: ['form', 'calendar'],
    form: 'application',
    thanks: 'termin',
    legal: ['impressum', 'datenschutz'],
    pages: [
      {
        name: 'Application',
        slug: 'bewerbung',
        seo: { title: 'Apply for a strategy call – {{firma}}' },
        blocks: [
          heroSplit({ eyebrow: 'One-on-one support · Limited availability', title: 'Plan your next step', lead: 'I work closely with a small group of clients. Apply for a free strategy call to discuss whether working together makes sense.', aside: [formBlock('Apply now', {})], bg: 'token:surface', note: 'We will contact you if we think it is a good fit. We keep your information confidential.' }),
          steps("How it works", [['Apply', 'Answer a few questions about what you want to achieve.'], ['Choose a time', 'Pick a time for your call after applying.'], ['Strategy call', 'Spend 45 minutes reviewing where you are and what to do next.']], { bg: 'token:bg' }),
          testimonials('What clients achieved', [['That 45-minute call gave me more clarity than a year of working on my own.', 'Sabine K.'], ['Straightforward, respectful, and specific.', 'Markus T.']], { bg: 'token:surface' }),
        ],
      },
      { name: 'Appointment', slug: 'termin', seo: { title: 'Choose a time – {{firma}}', noindex: true }, blocks: [heroCenter({ title: 'Thank you for applying!', lead: 'Choose a time for your strategy call.', bg: 'token:surface', pad: 56 }), section(row([col(12, [calendarBlock({ title: 'Book your strategy call' })])]), { pad_y: 16, width: 'wide' })] },
      thanks('Your appointment is confirmed', 'We will email you a confirmation with all the details. See you soon!'),
      ...legalPages(),
    ],
  },
];
