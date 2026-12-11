import { action, bullets, brand, cards, copy, couponBlock, facts, foot, hero, panel, quoteBlock, scaleBlock, stats, steps, tpl, type GalleryTemplate } from './mk-gallery-kit.js';

/** Template gallery, part 3: B2B and sales, coaching, trades and services, e-commerce, feedback, and re-engagement. */

export const B2B: GalleryTemplate[] = [
  tpl(
    { key: 'b2b-erstkontakt', name: 'First outreach (short and personal)', category: 'b2b', description: 'A simple text-only introduction that ends with one specific question', subject: 'A quick question about {{contact.company|your business}}', preheader: 'Could this be a fit? A two-minute read.', theme: 'slate', formal: 'sie', tags: 'first outreach prospecting sales introduction' },
    (t) => [
      copy(t, 'Hello {{contact.name|there}},\n\nI noticed {{contact.company|your business}} may be dealing with a challenge we have helped other companies in your industry solve: less time on routine work and more time for what matters.\n\nOne customer saved about six hours each week.\n\n**Would a brief 15-minute conversation be useful?** Just reply “Yes” and I’ll suggest a couple of times.\n\nBest regards,\n{{location.name}}', { padY: 30 }),
      foot(t, 'You’re receiving this message as a business contact. If you do not want further messages, unsubscribe here.'),
    ],
  ),
  tpl(
    { key: 'b2b-fallstudie', name: 'Customer case study', category: 'b2b', description: 'A customer success story with three metrics, a quote, and a link to the full story', subject: 'How a company in your industry saved 30% of its time', preheader: 'A three-minute case study.', theme: 'ocean', formal: 'sie', tags: 'case study customer success results reference' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', kicker: 'Case study', title: '30% less time spent in three months', text: 'Hello {{contact.name|there}}, here’s how a mid-sized business streamlined its operations.', align: 'left', padY: 44 }),
      stats(t, [['−30%', 'processing time'], ['+22%', 'customer satisfaction'], ['3 months', 'to see results']]),
      panel(t, [quoteBlock(t, 'plain', 'We didn’t expect to see results this quickly. No one wants to go back to the old process.', 'Leadership, manufacturing company')], 'plain', 16),
      action(t, 'Read the full case study', 'https://example.com/fallstudie', { align: 'left' }),
      foot(t, 'You’re receiving this message as a business contact.'),
    ],
  ),
  tpl(
    { key: 'b2b-angebot-nachfassen', name: 'Follow up on a quote', category: 'b2b', description: 'A friendly, no-pressure follow-up with simple reply options', subject: 'Your quote: any questions?', preheader: 'Just checking whether everything is clear.', theme: 'teal', formal: 'sie', tags: 'quote follow-up sales check-in' },
    (t) => [
      copy(t, 'Hello {{contact.name|there}},\n\nWe sent you a quote a few days ago. I wanted to check that it arrived and see if you have any questions.\n\nThe easiest way to reply is with one of these options:\n\n- **“Looks good”** — I’ll prepare the next steps.\n- **“I have a question”** — I’ll be happy to call you.\n- **“Later”** — I’ll follow up when you say.\n\nBest regards,\n{{location.name}}', { padY: 28 }),
      foot(t, 'You’re receiving this message because we prepared a quote for you.'),
    ],
  ),
  tpl(
    { key: 'b2b-terminanfrage', name: 'Meeting request with booking link', category: 'b2b', description: 'A short invitation with a link to book a time directly', subject: '15 minutes for a conversation?', preheader: 'Choose a time that works for you.', theme: 'violet', formal: 'sie', tags: 'meeting booking conversation calendar sales demo' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', title: '15 minutes well spent', text: 'Hello {{contact.name|there}}, let’s talk about how we could help {{contact.company|your business}} in a short, no-obligation conversation.', button: ['Choose a time', 'https://example.com/appointment'], align: 'left', padY: 38 }),
      bullets(t, ['Discuss your situation in five minutes', 'Get concrete ideas for your case', 'Decide what to do next at your own pace'], { title: 'What to expect', mark: '✓' }),
      foot(t, 'You’re receiving this message as a business contact.'),
    ],
  ),
];

export const COACH: GalleryTemplate[] = [
  tpl(
    { key: 'coach-erstgespraech', name: 'Free introductory call', category: 'coach', description: 'An invitation to meet with a three-step outline and booking button', subject: 'Let’s meet — free, no obligation', preheader: '30 minutes to help you move forward.', theme: 'berry', tags: 'coaching advice intro call meeting booking' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'Free introductory call', title: 'You don’t have to figure it all out alone', text: 'Hi {{contact.first_name|there}}, in 30 minutes we’ll talk about where you are, where you want to go, and whether I can help you get there.', button: ['Book a call', 'https://example.com/erstgespraech'], padY: 40 }),
      steps(t, [['Choose a time', 'Meet online by video or by phone.'], ['Talk openly', 'You share your story; I listen and ask questions.'], ['You decide', 'No pressure — “No, thank you” is completely fine.']], { title: 'How it works' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'coach-impuls', name: 'Weekly reflection', category: 'coach', description: 'One thought and a small exercise in a calm, personal style', subject: 'A reflection for your week', preheader: 'A question to help you move forward.', theme: 'gold', tags: 'reflection weekly mindfulness exercise coaching newsletter' },
    (t) => [
      brand(t),
      copy(t, '“What would you do today if you knew you would succeed?”', { title: 'This week’s reflection', level: 1, align: 'center', padY: 28 }),
      copy(t, 'Hi {{contact.first_name|there}},\n\nTake ten minutes today to write down your answer without editing or judging it. Often, the next small step becomes clear.\n\nIf you like, tell me what came up. I’ll reply personally.\n\nWarmly,\n{{location.name}}', { padY: 12 }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'coach-kundenstimme', name: 'Client story and offer', category: 'coach', description: 'A client quote followed by a related offer', subject: 'What {{contact.first_name|others}} experienced with our coaching', preheader: 'One client’s experience — and an opportunity for you.', theme: 'teal', tags: 'testimonial client review experience reference offer' },
    (t) => [
      brand(t),
      panel(t, [quoteBlock(t, 'soft', 'For the first time, I feel like I’m following my own path. Our conversations helped me find clarity I never would have found on my own.', 'Anna K., client')], 'soft', 28),
      copy(t, 'If you want the same support, my 12-week program starts next month. I keep enrollment small so I can make time for everyone.', { title: 'The next program', align: 'center' }),
      action(t, 'Learn about the program', 'https://example.com/programm'),
      foot(t),
    ],
  ),
];

export const HANDWERK: GalleryTemplate[] = [
  tpl(
    { key: 'handwerk-termin', name: 'Appointment confirmed', category: 'handwerk', description: 'An appointment confirmation with date, time, and visit details', subject: 'Your appointment with {{location.name}} is confirmed', preheader: 'All the details at a glance.', theme: 'ember', formal: 'sie', service: true, tags: 'trades appointment confirmation technician visit directions' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'Appointment confirmed', title: 'We’ll come to you', text: 'Hello {{contact.name|there}}, we’re glad to help. Here are the details for your appointment.', align: 'left', padY: 34 }),
      facts(t, [['Date', 'Tuesday, October 14'], ['Time', 'Between 8:00 and 10:00 AM'], ['Location', 'At your address'], ['Contact', 'Call our team']], { tone: 'plain' }),
      bullets(t, ['Please make sure the work area is accessible', 'Please secure pets during the visit', 'We’ll call if we’re running late'], { title: 'Before we arrive', mark: '•' }),
      foot(t, 'This e-mail is about your appointment with us.'),
    ],
  ),
  tpl(
    { key: 'handwerk-angebot', name: 'Your quote is ready', category: 'handwerk', description: 'View and accept a quote online, with its validity date and a contact option', subject: 'Your quote from {{location.name}}', preheader: 'View and accept it online.', theme: 'slate', formal: 'sie', service: true, tags: 'trades quote estimate acceptance online' },
    (t) => [
      brand(t, 'plain', 'left'),
      copy(t, 'Hello {{contact.name|there}},\n\nThank you for reaching out. We’ve prepared your quote. View it online, save a PDF, and accept it with one click.', { title: 'Your quote is ready', level: 1 }),
      facts(t, [['Valid until', 'October 31'], ['Work begins', 'By arrangement']], { tone: 'soft' }),
      action(t, 'View quote', 'https://example.com/quote', { align: 'left' }),
      copy(t, 'If you have questions or would like a change, just reply to this e-mail.\n\nBest regards,\n{{location.name}}'),
      foot(t, 'This e-mail is about your request.'),
    ],
  ),
  tpl(
    { key: 'handwerk-wartung', name: 'Maintenance is due', category: 'handwerk', description: 'A friendly reminder for annual maintenance with a booking link', subject: 'Time for your annual maintenance', preheader: 'Keep everything running reliably.', theme: 'forest', formal: 'sie', tags: 'maintenance inspection annual heating reminder customer care' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'Annual maintenance', title: 'It’s time again', text: 'Hello {{contact.name|there}}, it’s been a year since your last maintenance visit. Regular checks help extend equipment life and prevent breakdowns.', button: ['Book maintenance', 'https://example.com/wartung'], align: 'left', padY: 36 }),
      bullets(t, ['Inspection of all key components', 'Cleaning and adjustment', 'A brief report with recommendations'], { title: 'What’s included', mark: '✓' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'handwerk-danke-bewertung', name: 'Thank you after the job', category: 'handwerk', description: 'A thank-you and friendly review request after work is complete', subject: 'Thank you for your business — how did we do?', preheader: 'Your feedback helps us and others.', theme: 'ocean', formal: 'sie', tags: 'thanks job review google rating completion follow-up' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', title: 'Thank you for trusting us', text: 'Hello {{contact.name|there}}, the work is complete. We hope you’re happy with the result.', align: 'left', padY: 38 }),
      copy(t, 'If you are, we’d appreciate a short review. It takes one minute and helps others find us.', { align: 'center' }),
      action(t, 'Leave a review', 'https://example.com/bewertung'),
      copy(t, 'If anything did not go as expected, reply directly to this e-mail and we’ll make it right.', { align: 'center' }),
      foot(t),
    ],
  ),
];

export const ECOMMERCE: GalleryTemplate[] = [
  tpl(
    { key: 'shop-bestellung', name: 'Order confirmation', category: 'ecommerce', description: 'A thank-you with order details, delivery information, and contact options', subject: 'Thanks for your order', preheader: 'We’ve received it and are getting it ready.', theme: 'ocean', service: true, tags: 'order confirmation shop purchase' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'Order received', title: 'Thanks, {{contact.first_name|there}}!', text: 'We’re carefully packing your order. You’ll get another e-mail as soon as it ships.', padY: 36 }),
      facts(t, [['Delivery time', '2–4 business days'], ['Shipping', 'Free on orders over €50']], { tone: 'plain' }),
      action(t, 'View your order', 'https://example.com/konto/bestellungen'),
      copy(t, 'Questions about your order? Just reply to this e-mail.', { align: 'center' }),
      foot(t, 'This e-mail is about your order.'),
    ],
  ),
  tpl(
    { key: 'shop-warenkorb-1', name: 'Cart reminder: you left something behind', category: 'ecommerce', description: 'A friendly first reminder after an abandoned checkout with a direct link', subject: 'You left something behind, {{contact.first_name|}}', preheader: 'Your cart is waiting for you.', theme: 'ocean', tags: 'cart checkout reminder abandoned purchase' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'Almost there', title: 'Your cart is waiting', text: 'Hi {{contact.first_name|there}}, you were about to order “{{event.product_name|your item}}”. Pick up where you left off with one click.', button: ['Complete your order', '{{event.recovery_url}}'], padY: 40 }),
      bullets(t, ['Secure payment', 'Ready to use after purchase', 'We’re happy to help if you have questions'], { title: 'Good to know', mark: '✓' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'shop-warenkorb-2', name: 'Cart reminder: still deciding?', category: 'ecommerce', description: 'A second reminder that answers questions and addresses common concerns', subject: 'Questions about “{{event.product_name|your order}}”?', preheader: 'We can help with anything holding you back.', theme: 'teal', tags: 'cart abandoned questions objections faq reminder second' },
    (t) => [
      brand(t),
      copy(t, 'Hi {{contact.first_name|there}}, you may have a question before placing your order. Here are answers to a few common ones.', { title: 'Still deciding?', level: 1 }),
      cards(t, [
        { title: 'Is this right for me?', text: 'If you’re looking for a simple solution, probably. Reply and we’ll give you an honest recommendation.' },
        { title: 'What if it’s not a fit?', text: 'You have 14 days to try it and decide. No hassle.' },
      ], { tone: 'soft' }),
      action(t, 'Return to my order', '{{event.recovery_url}}'),
      foot(t),
    ],
  ),
  tpl(
    { key: 'shop-warenkorb-3', name: 'Cart reminder: last call', category: 'ecommerce', description: 'A brief, clear, no-pressure third and final reminder', subject: 'Last reminder: “{{event.product_name|your item}}”', preheader: 'We won’t send another reminder.', theme: 'ember', tags: 'cart abandoned final reminder third' },
    (t) => [
      brand(t),
      hero(t, { tone: 'accent', title: 'This is our last reminder', text: 'Hi {{contact.first_name|there}}, we don’t want to bother you. This is the last e-mail about “{{event.product_name|your order}}”.', button: ['Complete my order', '{{event.recovery_url}}'], padY: 40 }),
      copy(t, 'If you’re no longer interested, there’s nothing you need to do. Take care!', { align: 'center' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'shop-versand', name: 'Your order is on the way', category: 'ecommerce', description: 'A shipping update with a tracking number and link', subject: 'Your package is on the way', preheader: 'Track your delivery.', theme: 'forest', service: true, tags: 'shipping tracking package delivery' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'On its way to you', title: 'Your package is on the way', text: 'Hi {{contact.first_name|there}}, your order has left our warehouse and should arrive in the next few days.', button: ['Track package', 'https://example.com/tracking'], padY: 38 }),
      facts(t, [['Estimated delivery', '2–3 business days'], ['Tracking number', 'Available at the link above']], { tone: 'plain' }),
      foot(t, 'This e-mail is about your order.'),
    ],
  ),
  tpl(
    { key: 'shop-bewertung', name: 'How do you like your purchase?', category: 'ecommerce', description: 'A product review request a few days after delivery', subject: 'How do you like {{event.product_name|your purchase}}?', preheader: 'Your feedback helps others choose.', theme: 'berry', tags: 'review product rating post-purchase feedback stars' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', title: 'How do you like your purchase?', text: 'Hi {{contact.first_name|there}}, you’ve had your order for a few days. We’d love to hear what you think.', button: ['Leave a review', 'https://example.com/bewertung'], padY: 38 }),
      copy(t, 'Your review helps other customers decide and helps us improve. It only takes a minute.', { align: 'center' }),
      copy(t, 'If something is not as expected, just reply to this e-mail. We’ll make it right.', { align: 'center' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'shop-nachfuellen', name: 'Time to restock', category: 'ecommerce', description: 'A reminder for consumable products shortly before you may run out', subject: 'Running low? Reorder now', preheader: 'Keep your supply ready.', theme: 'gold', tags: 'reorder refill repeat purchase consumable subscription reminder' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', kicker: 'Time to restock', title: 'You may be running low soon', text: 'Hi {{contact.first_name|there}}, your last order usually lasts about four weeks. Now is a good time to restock.', button: ['Reorder now', 'https://example.com/shop'], padY: 44 }),
      panel(t, [couponBlock(t, 'soft', 'RESTOCK5', 'Loyal customers get 5% off every reorder.')], 'soft', 18),
      foot(t),
    ],
  ),
];

export const FEEDBACK: GalleryTemplate[] = [
  tpl(
    { key: 'feedback-empfehlung', name: 'How likely are you to recommend us?', category: 'feedback', description: 'An NPS question with a ten-point scale and room for an open response', subject: 'One question: would you recommend us?', preheader: 'One answer, about 30 seconds.', theme: 'violet', tags: 'nps recommendation survey feedback satisfaction net promoter' },
    (t) => [
      brand(t),
      copy(t, 'Hi {{contact.first_name|there}}, how likely are you to recommend {{location.name}} to a friend or colleague?', { title: 'A quick question', level: 1, align: 'center', padY: 28 }),
      panel(t, [scaleBlock(t, 0, 10, (n) => `https://example.com/nps?s=${n}`)], 'soft', 18),
      copy(t, '0 = not at all · 10 = definitely\n\nOne click is all it takes. You can also tell us what we could do better.', { align: 'center' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'reaktivierung-vermisst', name: 'We miss you', category: 'feedback', description: 'Re-engage inactive contacts with a reason to come back', subject: 'We’ve missed you, {{contact.first_name|}}', preheader: 'A lot has changed — come take a look.', theme: 'ocean', tags: 're-engagement inactive win-back sunset' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'It’s been a while', title: 'We’ve missed you', text: 'Hi {{contact.first_name|there}}, it’s been a while. A lot has changed, and we’d love to show you what’s new.', button: ['See what’s new', 'https://example.com/neu'], padY: 40 }),
      panel(t, [couponBlock(t, 'plain', 'WELCOMEBACK10', 'A little welcome back: get 10% off your next order.')], 'plain', 16),
      foot(t),
    ],
  ),
  tpl(
    { key: 'reaktivierung-bleibst-du', name: 'Would you like to stay subscribed?', category: 'feedback', description: 'A final e-mail before removing inactive contacts, with one click to stay', subject: 'Would you like to keep hearing from us?', preheader: 'One click to stay — otherwise we’ll remove you from the list.', theme: 'slate', tags: 'confirmation inactive list cleanup sunset unsubscribe final' },
    (t) => [
      brand(t),
      copy(t, 'Hi {{contact.first_name|there}},\n\nWe noticed that you haven’t opened our e-mails in a while. That’s completely fine — we don’t want to send messages you’re not interested in.\n\n**If you’d still like to hear from us, click the button below.** Otherwise, we’ll remove you from our list in the next few weeks.', { title: 'Would you like to stay?', level: 1, padY: 24 }),
      action(t, 'Yes, keep me subscribed', 'https://example.com/bleiben'),
      copy(t, 'If you’d rather not stay subscribed, there’s nothing you need to do. Thanks for being with us!', { align: 'center' }),
      foot(t),
    ],
  ),
];

