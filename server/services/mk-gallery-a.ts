import { action, bullets, brand, cards, copy, couponBlock, figureBlock, foot, hero, letter, line, panel, social, stats, steps, tpl, type GalleryTemplate } from './mk-gallery-kit.js';

/** Template gallery, part 1: Newsletter, offers and discounts, and welcome messages. Links are placeholders to replace in the designer. */

export const NEWSLETTER: GalleryTemplate[] = [
  tpl(
    { key: 'newsletter-klassisch', name: 'Classic newsletter', category: 'newsletter', description: 'Feature story, two side-by-side articles, and a button to read more', subject: 'News from {{location.name}}', preheader: 'The highlights from the past few weeks, in brief.', theme: 'ocean', tags: 'monthly news articles blog' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'Newsletter', title: 'What’s new at {{location.name}}', text: 'Hi {{contact.first_name|there}}, here are the biggest updates from the past few weeks, in brief.', button: ['Read all articles', 'https://example.com/blog'], padY: 36 }),
      cards(t, [
        { title: 'Article one', text: 'A couple of sentences about what it covers and why it matters to you.', link: ['Read more', 'https://example.com/article-1'] },
        { title: 'Article two', text: 'Another topic from our day-to-day work — honest, practical, and jargon-free.', link: ['Read more', 'https://example.com/article-2'] },
      ]),
      letter(t, 'Until next time,\n{{location.name}}'),
      social(t),
      foot(t),
    ],
  ),
  tpl(
    { key: 'newsletter-magazin', name: 'Magazine newsletter', category: 'newsletter', description: 'A feature story and three short articles in columns for a blog or editorial team', subject: 'New in the magazine: {{location.name}}', preheader: 'Three stories you won’t want to miss.', theme: 'gold', tags: 'magazine editorial blog articles' },
    (t) => [
      brand(t, 'plain'),
      hero(t, { tone: 'deep', kicker: 'This month’s issue', title: 'A story we couldn’t stop thinking about', text: 'How a small beginning became a bigger story — and what we learned along the way.', button: ['Read the story', 'https://example.com/magazine/feature'], align: 'left', padY: 48 }),
      cards(t, [
        { title: 'Behind the scenes', text: 'A look at our team’s day-to-day work.', link: ['Read', 'https://example.com/magazin/1'] },
        { title: 'Practical tip', text: 'Five minutes to put it into practice; useful for a long time.', link: ['Read', 'https://example.com/magazin/2'] },
        { title: 'From the community', text: 'What readers have been sharing with us.', link: ['Read', 'https://example.com/magazin/3'] },
      ], { cols: 3, title: 'Also in this issue' }),
      line(t),
      copy(t, 'Have a topic you’d like us to cover? Just reply to this e-mail.', { align: 'center' }),
      social(t),
      foot(t),
    ],
  ),
  tpl(
    { key: 'newsletter-kompakt', name: 'The weekly three', category: 'newsletter', description: 'A short newsletter with three numbered points that takes one minute to read', subject: 'Three things that matter this week', preheader: 'Read in one minute.', theme: 'teal', tags: 'short weekly overview list' },
    (t) => [
      brand(t, 'plain', 'left'),
      copy(t, 'Hi {{contact.first_name|there}}, here are this week’s highlights at a glance:', { title: 'Short and sweet', level: 1 }),
      steps(t, [
        ['New offer', 'A quick introduction to spark interest, with a link to learn more. [See details](https://example.com/new)'],
        ['Save the date', 'Join our open office hours Thursday at 6 PM. [Save your spot](https://example.com/appointment)'],
        ['Tip of the week', 'A practical trick that saves time. [Read the tip](https://example.com/tip)'],
      ], { tone: 'soft', title: 'The three highlights' }),
      letter(t, 'Until next week,\n{{location.name}}'),
      foot(t),
    ],
  ),
  tpl(
    { key: 'newsletter-rueckblick', name: 'The month in numbers', category: 'newsletter', description: 'Three metrics, one highlight, and a look ahead to build trust', subject: '{{location.name}} this month in numbers', preheader: 'What we achieved and what comes next.', theme: 'violet', tags: 'recap numbers year in review transparency' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', kicker: 'Monthly recap', title: 'That was our month', text: 'Hi {{contact.first_name|there}}, thanks for being with us. Here’s what we accomplished together.', align: 'center', padY: 40 }),
      stats(t, [['128', 'new customers'], ['4.9', 'average review rating'], ['36', 'projects completed']]),
      copy(t, 'Our highlight was moving into a new space: more room, more light, and finally a meeting table with space for everyone.', { title: 'Highlight of the month' }),
      cards(t, [{ title: 'Coming next', text: 'We’re launching a new offer next month. You’ll be the first to hear about it.', link: ['Join the waitlist', 'https://example.com/warteliste'] }], { tone: 'soft', cols: 2 }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'newsletter-tipp', name: 'Personal tip of the week', category: 'newsletter', description: 'A personal letter with one tip, one story, and one link', subject: 'A tip I share often', preheader: 'Brief, practical, and no sales pressure.', theme: 'slate', tags: 'letter personal advice weekly simple' },
    (t) => [
      copy(t, 'Hi {{contact.first_name|there}},\n\nOne question comes up again and again in conversations with our customers: “Where should I start?” My answer is almost always the same.\n\n**Start with what takes the most time.** Not with what sounds most exciting. For a week, write down where your time goes, then tackle that first.\n\nSee how others approached it: [View examples](https://example.com/beispiele)\n\nBest,\n{{location.name}}', { padY: 28 }),
      foot(t, 'You’re receiving this e-mail because you signed up for our newsletter.'),
    ],
  ),
  tpl(
    { key: 'newsletter-neuheiten', name: 'New products and services', category: 'newsletter', description: 'Two new products or services with a button and availability details', subject: 'New at {{location.name}}: just for you', preheader: 'Be the first to see what’s new.', theme: 'ember', tags: 'new products launch introduction' },
    (t) => [
      brand(t),
      hero(t, { tone: 'accent', kicker: 'Just launched', title: 'Fresh for you', text: 'Here are two new things we’re excited to share with you first.', padY: 36 }),
      cards(t, [
        { title: 'New product one', text: 'What it is, how it helps, and what makes it special — in two sentences.', link: ['View', 'https://example.com/neu-1'] },
        { title: 'New product two', text: 'Another idea that pairs well with it. Available now.', link: ['View', 'https://example.com/neu-2'] },
      ]),
      action(t, 'Explore what’s new', 'https://example.com/neu', { note: 'Available while supplies last.' }),
      letter(t, 'Enjoy,\n{{location.name}}'),
      foot(t),
    ],
  ),
];

export const ANGEBOT: GalleryTemplate[] = [
  tpl(
    { key: 'angebot-rabatt', name: 'Discount offer', category: 'angebot', description: 'A bold discount, promo code, and button for a limited-time offer', subject: '{{contact.first_name|Hi}}, get 20% off through Sunday', preheader: 'Use code FALL20 at checkout.', theme: 'ember', tags: 'discount sale offer percent coupon fall' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', kicker: 'Through Sunday only', title: '20% off everything', text: 'Thanks for being a loyal customer. Save on our entire selection this week.', button: ['Save now', 'https://example.com/shop'], padY: 44 }),
      panel(t, [couponBlock(t, 'soft', 'FALL20', 'Enter at checkout — valid through Sunday at 11:59 PM.')], 'soft', 18),
      bullets(t, ['Free shipping on orders over €50', '30-day returns', 'Personal phone support'], { title: 'Your benefits', mark: '✓' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'angebot-flash', name: 'Flash sale (24 hours)', category: 'angebot', description: 'A dark, urgent design for short promotions with a bold discount', subject: '24 hours only: save up to 40%', preheader: 'The offer ends this time tomorrow.', theme: 'night', tags: 'flash sale 24 hours urgent countdown' },
    (t) => [
      brand(t, 'plain'),
      hero(t, { tone: 'deep', kicker: 'Today only', title: 'Save up to 40%', text: 'Our most popular products are on sale for 24 hours.', button: ['Shop the sale', 'https://example.com/flash'], padY: 48 }),
      panel(t, [figureBlock(t, 'soft', 'Sale ends', 'tomorrow at 10:00 AM', 'Regular prices return after the sale.')], 'soft', 22),
      copy(t, 'Hi {{contact.first_name|there}}, shop now to get your favorites before they’re gone.', { align: 'center' }),
      action(t, 'Shop now', 'https://example.com/flash'),
      foot(t),
    ],
  ),
  tpl(
    { key: 'angebot-paket', name: 'Compare packages', category: 'angebot', description: 'Compare three packages side by side: Basic, Plus, and Premium', subject: 'Which package is right for you?', preheader: 'Three packages, one clear price.', theme: 'violet', tags: 'packages prices comparison plans subscription price list' },
    (t) => [
      brand(t),
      copy(t, 'Hi {{contact.first_name|there}}, we’ve grouped our services into three packages so you can choose exactly what you need.', { title: 'Three packages. One clear price.', level: 1, align: 'center' }),
      stats(t, [['€49', 'Basic — an easy start'], ['€99', 'Plus — for more flexibility'], ['€199', 'Premium — full support']], { tone: 'soft' }),
      bullets(t, ['All packages billed monthly; cancel anytime', 'Setup is always included', 'Switch packages whenever you like'], { title: 'Included with every package', mark: '✓' }),
      action(t, 'Compare packages', 'https://example.com/pakete'),
      foot(t),
    ],
  ),
  tpl(
    { key: 'angebot-vip', name: 'Exclusive offer for loyal customers', category: 'angebot', description: 'A personal thank-you with early access and an extra discount', subject: 'Early access: our loyal-customer offer', preheader: 'See it before everyone else.', theme: 'gold', tags: 'vip loyal customer exclusive early access thank you' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', kicker: 'For loyal customers only', title: 'You matter to us, {{contact.first_name|friend}}', text: 'That’s why you get early access to our new offer, plus an extra 15% off.', button: ['Get early access', 'https://example.com/vip'], padY: 48 }),
      panel(t, [couponBlock(t, 'soft', 'THANKS15', 'Use once on your next order.')], 'soft', 18),
      copy(t, 'Thank you for trusting us. {{location.name}} wouldn’t be here without customers like you.', { align: 'center' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'angebot-gutschein', name: 'Gift coupon', category: 'angebot', description: 'A coupon box with a promo code and redemption instructions, also suitable for a birthday greeting', subject: 'A little gift for you', preheader: 'Your personal coupon is waiting.', theme: 'berry', tags: 'coupon gift birthday code voucher' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'A little gift', title: 'For you, {{contact.first_name|from us}}', text: 'We’re glad you’re here. Enjoy €10 off your next order.', padY: 36 }),
      panel(t, [couponBlock(t, 'plain', 'GIFT10', 'Redeem by the end of this month.')], 'plain', 16),
      steps(t, [['Copy the code', 'Select the code above and copy it.'], ['Shop', 'Choose something you like.'], ['Enter the code', 'Apply it at checkout or in your cart.']], { title: 'How to redeem' }),
      action(t, 'Redeem now', 'https://example.com/shop'),
      foot(t),
    ],
  ),
  tpl(
    { key: 'angebot-letzte-chance', name: 'Last chance', category: 'angebot', description: 'A short, clear reminder on the final day of a promotion with one call to action', subject: 'Today is the last day', preheader: 'Regular prices return tomorrow.', theme: 'ember', tags: 'last chance ends today reminder deadline' },
    (t) => [
      brand(t),
      hero(t, { tone: 'accent', kicker: 'Our offer ends today', title: 'Last chance', text: 'Hi {{contact.first_name|there}}, your offer expires at midnight.', button: ['Claim your offer', 'https://example.com/offer'], padY: 44 }),
      copy(t, 'Still thinking it over? Now is the time. If you have questions, just reply to this e-mail — we’re happy to help.', { align: 'center' }),
      foot(t),
    ],
  ),
];

export const WILLKOMMEN: GalleryTemplate[] = [
  tpl(
    { key: 'willkommen-klassisch', name: 'Welcome in three steps', category: 'willkommen', description: 'A warm welcome with three simple steps to get started', subject: 'Welcome to {{location.name}}, {{contact.first_name|great to have you}}!', preheader: 'Here’s what happens next.', theme: 'ocean', tags: 'welcome getting started signup new customer onboarding' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', kicker: 'We’re glad you’re here', title: 'Welcome, {{contact.first_name|there}}!', text: 'We look forward to working with you. Here’s how to get started:', padY: 44 }),
      steps(t, [['Complete your profile', 'Take two minutes to help us get to know you.'], ['Book an introduction', 'We’ll make time to answer your questions.'], ['Read our newsletter', 'Practical tips once a month.']], { title: 'Get started in three steps' }),
      action(t, "Book appointments", 'https://example.com/appointments'),
      letter(t, 'Questions? Just reply to this e-mail.\n\nBest,\n{{location.name}}'),
      foot(t),
    ],
  ),
  tpl(
    { key: 'willkommen-tag1', name: 'Onboarding day 1: start with the essentials', category: 'willkommen', description: 'A first-day checklist with a clear next step', subject: 'Your first day: three things to get started', preheader: 'A quick getting-started checklist.', theme: 'teal', tags: 'onboarding checklist day one setup software' },
    (t) => [
      brand(t, 'plain', 'left'),
      copy(t, 'Hi {{contact.first_name|there}}, we’re glad you’ve joined. These three steps are all you need to get moving today.', { title: 'Your first day', level: 1 }),
      bullets(t, ['Open your account and set a password', 'Add your business details (two minutes)', 'Upload your first contact list'], { tone: 'soft', title: 'Today’s checklist', mark: '☐' }),
      action(t, 'Get started', 'https://example.com/start', { align: 'left' }),
      copy(t, 'Need help? Just reply to this e-mail — a real person will read it.'),
      foot(t),
    ],
  ),
  tpl(
    { key: 'willkommen-geschenk', name: 'Welcome gift', category: 'willkommen', description: 'A discount code for a first order after signing up for the newsletter', subject: 'Welcome! Here’s a gift to get you started', preheader: 'Get 10% off your first order.', theme: 'forest', tags: 'welcome discount first order newsletter signup code' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'Thanks for signing up', title: 'Welcome to {{location.name}}', text: 'Enjoy 10% off your first order as a thank-you.', padY: 36 }),
      panel(t, [couponBlock(t, 'plain', 'WELCOME10', 'Valid on your first order.')], 'plain', 14),
      action(t, 'Start browsing', 'https://example.com/shop'),
      copy(t, 'We’ll send you updates, tips, and occasional offers about twice a month. You can unsubscribe with one click at any time.', { align: 'center' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'willkommen-brief', name: 'A personal note from the founder', category: 'willkommen', description: 'A simple, personal welcome without images, written like a handwritten note', subject: 'We’re glad you’re here', preheader: 'A few personal words to get started.', theme: 'slate', tags: 'letter personal founder honest simple' },
    (t) => [
      copy(t, 'Hi {{contact.first_name|there}},\n\nI’m so glad you chose {{location.name}}. I started this company because I was frustrated by complicated solutions, and I wanted to make things simpler.\n\nHere’s one favor: if anything feels confusing, incomplete, or just not right, write to me directly. I read every reply myself.\n\nWarmly,\n{{location.name}}', { padY: 32 }),
      foot(t, "You are receiving this email because you signed up with us."),
    ],
  ),
  tpl(
    { key: 'willkommen-erwartung', name: 'Signup confirmed: what to expect', category: 'willkommen', description: 'After newsletter signup: what you’ll receive, how often, and how to unsubscribe', subject: 'You’re subscribed — here’s what to expect', preheader: 'A quick guide to content, frequency, and unsubscribing.', theme: 'berry', tags: 'signup newsletter confirmation expectations frequency' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', title: 'Thanks for signing up', text: 'Hi {{contact.first_name|there}}, you’re now subscribed to our newsletter. Here’s what to expect:', padY: 32 }),
      cards(t, [
        { title: 'What', text: 'Practical tips, news, and the occasional offer.' },
        { title: 'How often', text: 'About twice a month — only when we have something useful to share.' },
        { title: 'Unsubscribe', text: 'Anytime with one click at the bottom of each e-mail.' },
      ], { cols: 3 }),
      action(t, 'Browse the website', 'https://example.com'),
      foot(t),
    ],
  ),
];

