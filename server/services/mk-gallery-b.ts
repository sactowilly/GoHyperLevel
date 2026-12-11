import { action, bullets, brand, cards, copy, couponBlock, facts, figureBlock, foot, hero, letter, panel, social, stats, steps, tpl, type GalleryTemplate } from './mk-gallery-kit.js';

/** Template gallery, part 2: Event, Webinar, Kurs, Rechnung & Zahlung, Feiertage. */

export const EVENT: GalleryTemplate[] = [
  tpl(
    { key: 'event-einladung', name: 'Event invitation', category: 'event', description: 'Date, location, and registration button in two columns for parties, trade shows, and workshops', subject: 'You’re invited by {{location.name}}', preheader: 'Join us — we look forward to seeing you.', theme: 'gold', tags: 'invitation event party trade show workshop registration' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', kicker: 'You’re invited', title: 'Our summer party', text: 'Hi {{contact.first_name|there}}, we’re celebrating, and you’re invited. Join us for great conversations, music, and something delicious to eat.', padY: 48 }),
      facts(t, [['When', 'Saturday, July 12\n4:00–10:00 PM'], ['Where', '{{location.name}}\n{{location.address|Address to come}}']], { tone: 'soft' }),
      action(t, 'Register now', 'https://example.com/registration', { note: 'Please let us know by July 1.' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'event-erinnerung', name: 'Event reminder: tomorrow is the day', category: 'event', description: 'A short reminder the day before with the time, location, and travel details', subject: 'It starts tomorrow — all the details', preheader: 'Time, location, and what to bring.', theme: 'ocean', tags: 'reminder event day before time location tomorrow' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'Tomorrow', title: 'See you there!', text: 'Hi {{contact.first_name|there}}, just one more night to go. Here’s everything you need to know.', padY: 34 }),
      facts(t, [['Start', 'Tomorrow at 10:00 AM\nDoors open at 9:30 AM'], ['Where', '{{location.name}}\n{{location.address|Address to come}}']], { tone: 'plain' }),
      bullets(t, ['Please bring an ID', 'Parking is available at the venue', 'Call us if you have any questions'], { title: 'Good to know', mark: '•' }),
      action(t, 'Get directions', 'https://example.com/directions'),
      foot(t),
    ],
  ),
  tpl(
    { key: 'event-danke', name: 'Thanks for coming', category: 'event', description: 'A post-event thank-you with downloadable materials and a next step', subject: 'Thanks for joining us', preheader: 'Materials and a few photos from the event.', theme: 'teal', tags: 'thanks follow-up materials download photos' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', title: 'Thanks for being there', text: 'Hi {{contact.first_name|there}}, we had a wonderful day with you. Here are a few things you can take away.', padY: 40 }),
      steps(t, [['Download the materials', 'All slides and checklists in one package. [Download](https://example.com/unterlagen)'], ['View the photos', 'Highlights from the day. [Open the gallery](https://example.com/fotos)'], ['Share feedback', 'Two minutes of feedback helps us improve. [Take the survey](https://example.com/umfrage)']], { title: 'What you can do next' }),
      letter(t, 'Until next time,\n{{location.name}}'),
      foot(t),
    ],
  ),
  tpl(
    { key: 'event-offene-tuer', name: 'Open house', category: 'event', description: 'An invitation with a timed schedule for clinics, businesses, and community groups', subject: 'Open house at {{location.name}}', preheader: 'Tours, conversations, and coffee — stop by.', theme: 'forest', tags: 'open house schedule tour community clinic business' },
    (t) => [
      brand(t),
      hero(t, { tone: 'accent', kicker: 'Saturday, September 21', title: 'Open house', text: 'See how we work and meet our team.', padY: 40 }),
      steps(t, [['10:00 AM · Welcome', 'Coffee, tea, and an introductory tour.'], ['11:30 AM · Guided tour', 'A look behind the scenes, with time for questions.'], ['2:00 PM · Try it yourself', 'Give it a try — all ages welcome.']], { title: 'Schedule' }),
      facts(t, [['Admission', 'Free'], ['Registration', 'Not required']], { tone: 'soft' }),
      action(t, 'Find us', 'https://example.com/directions'),
      foot(t),
    ],
  ),
];

export const WEBINAR: GalleryTemplate[] = [
  tpl(
    { key: 'webinar-einladung', name: 'Webinar invitation', category: 'webinar', description: 'Topic, date, three learning points, and a registration button', subject: 'Free webinar: {{location.name}} shows you how', preheader: 'Live Thursday at 6 PM, with Q&A.', theme: 'violet', tags: 'webinar invitation online live registration seminar' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', kicker: 'Free live webinar', title: 'Get your first result in 60 minutes', text: 'Hi {{contact.first_name|there}}, we’ll show you how to get started step by step and leave time for your questions.', button: ['Save your seat', 'https://example.com/webinar'], padY: 48 }),
      facts(t, [['When', 'Thursday at 6:00 PM'], ['Where', 'Online — the link will arrive by e-mail']], { tone: 'soft' }),
      bullets(t, ['The three most common mistakes and how to avoid them', 'A template you can use right away', 'Live answers to your questions'], { title: 'What you’ll learn', mark: '✓' }),
      action(t, 'Register for free', 'https://example.com/webinar', { note: 'We’ll also send you the recording if you can’t join live.' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'webinar-erinnerung', name: 'Webinar starts soon', category: 'webinar', description: 'One hour before the start: access link first, followed by a short checklist', subject: 'We start in one hour — here’s your link', preheader: 'Your personal webinar access link.', theme: 'ocean', tags: 'webinar reminder link access starts in one hour' },
    (t) => [
      brand(t),
      hero(t, { tone: 'accent', kicker: 'Starting soon', title: 'Your webinar starts in one hour', text: 'Hi {{contact.first_name|there}}, click the button when it’s time to join.', button: ['Join the webinar', 'https://example.com/webinar/raum'], padY: 44 }),
      bullets(t, ['Grab your headphones', 'Bring a pen and paper for notes', 'Reply to this e-mail with questions in advance'], { title: 'A quick checklist', mark: '☐' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'webinar-aufzeichnung', name: 'Webinar recording available', category: 'webinar', description: 'A recording and slides for anyone who could not attend live', subject: 'Your webinar recording is ready', preheader: 'Watch whenever it works for you.', theme: 'teal', tags: 'webinar recording replay video slides follow-up' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', title: 'The recording is ready', text: 'Hi {{contact.first_name|there}}, thanks for your interest. You can watch the webinar at your own pace, as many times as you like.', button: ['Watch the recording', 'https://example.com/aufzeichnung'], padY: 40 }),
      steps(t, [['Watch the recording', 'About 55 minutes, with chapter links.'], ['Download the slides', 'Review all the content as a PDF. [Download](https://example.com/folien)'], ['Ask a question', 'Just reply to this e-mail.']], { title: 'What’s next' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'webinar-nachfass', name: 'After the webinar: your offer', category: 'webinar', description: 'A follow-up e-mail with a time-limited offer for attendees', subject: 'Thanks for watching — here’s your offer', preheader: 'For webinar attendees, through Sunday only.', theme: 'ember', tags: 'webinar follow-up offer attendee sale discount' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', kicker: 'For attendees only', title: 'Your next step', text: 'Hi {{contact.first_name|there}}, you saw how it works in the webinar. If you’d like our help putting it into practice, take advantage of this special offer through Sunday.', button: ['View the offer', 'https://example.com/offer'], padY: 44 }),
      panel(t, [figureBlock(t, 'soft', 'Webinar price', '−25%', 'Offer ends Sunday at 11:59 PM')], 'soft', 22),
      copy(t, 'Not sure if it’s right for you? Get in touch and we’ll give you an honest recommendation.', { align: 'center' }),
      foot(t),
    ],
  ),
];

export const KURS: GalleryTemplate[] = [
  tpl(
    { key: 'kurs-launch', name: 'New course starting', category: 'kurs', description: 'Course announcement with curriculum, dates, and registration', subject: 'New: our course starts October 1', preheader: 'See the curriculum and dates, then register.', theme: 'violet', tags: 'course launch training registration online' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', kicker: 'Starts October 1', title: 'The course you’ve been waiting for', text: 'Hi {{contact.first_name|there}}, turn your goal into a finished result in six weeks with clear guidance and personal support.', button: ['Enroll now', 'https://example.com/course'], padY: 48 }),
      steps(t, [['Weeks 1–2: The basics', 'Build a strong foundation and learn the essential tools.'], ['Weeks 3–4: Put it into practice', 'Use templates and examples to create your first result.'], ['Weeks 5–6: Refine your work', 'Get feedback, make improvements, and apply what you learned.']], { title: 'What to expect' }),
      stats(t, [['6', 'weeks'], ['24', 'lessons'], ['1×', 'live Q&A each week']]),
      action(t, 'Save your spot', 'https://example.com/course', { note: 'Space is limited.' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'kurs-willkommen', name: 'Welcome to the course', category: 'kurs', description: 'Access details, the first lesson, and help for new students after purchase', subject: 'Welcome to the course, {{contact.first_name|great to have you}}', preheader: 'Your access and first lesson are here.', theme: 'teal', tags: 'course welcome access online membership', service: true },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'Your access is ready', title: 'Welcome to the course', text: 'Hi {{contact.first_name|there}}, you can get started whenever you’re ready and work at your own pace.', button: ['Open the course', 'https://example.com/course/start'], padY: 38 }),
      steps(t, [['Sign in', 'Use the e-mail address you used to place your order.'], ['Watch the first lesson', 'It takes just ten minutes.'], ['Ask a question', 'Use the course area or reply to this e-mail.']], { title: 'Getting started' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'kurs-weitermachen', name: 'Keep going: your next lesson is ready', category: 'kurs', description: 'A gentle reminder for students who have not visited the course in a while', subject: 'You’ve already made great progress', preheader: 'Your next lesson takes just ten minutes.', theme: 'ocean', tags: 'course reminder continue lesson motivation' },
    (t) => [
      brand(t),
      copy(t, 'Hi {{contact.first_name|there}},\n\nIt’s normal for things to slip during a busy week. Your course is right where you left it, and the next lesson takes about ten minutes.', { title: 'Keep your momentum', level: 1 }),
      action(t, 'Pick up where I left off', 'https://example.com/course/next'),
      copy(t, 'If you’re stuck, just reply to this e-mail. We’ll find a way forward together.', { align: 'center' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'kurs-zertifikat', name: 'Congratulations on completing the course', category: 'kurs', description: 'A congratulations message with a certificate link and an invitation to the next course', subject: 'You did it! Your certificate is ready', preheader: 'Congratulations on completing the course.', theme: 'gold', tags: 'course completion certificate congratulations next course', service: true },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', kicker: 'Course complete', title: 'Congratulations, {{contact.first_name|there}}!', text: 'You completed every lesson. Your certificate is ready.', button: ['Download your certificate', 'https://example.com/zertifikat'], padY: 48 }),
      copy(t, 'We’re proud of you. Ready to keep going? Our advanced course takes you deeper into the topic.', { title: 'What’s next?', align: 'center' }),
      action(t, 'Explore the advanced course', 'https://example.com/advanced-course'),
      foot(t),
    ],
  ),
];

export const RECHNUNG: GalleryTemplate[] = [
  tpl(
    { key: 'rechnung-neu', name: 'Your invoice', category: 'rechnung', description: 'A straightforward invoice e-mail with a button to view it online', subject: 'Your invoice {{event.invoice.number|}}', preheader: 'Your invoice is ready to view.', theme: 'slate', formal: 'sie', service: true, tags: 'invoice delivery payment billing' },
    (t) => [
      brand(t, 'plain', 'left'),
      copy(t, 'Hello {{contact.name|there}},\n\nThank you for your order. Your invoice {{event.invoice.number|}} is ready. You can view it, download a PDF, and pay online if that option is enabled.', { title: 'Your invoice is ready', level: 1 }),
      action(t, 'View invoice', 'https://example.com/invoice', { align: 'left' }),
      copy(t, 'If you have questions about the invoice, just reply to this e-mail.\n\nBest regards,\n{{location.name}}'),
      foot(t, 'This e-mail is about your order.'),
    ],
  ),
  tpl(
    { key: 'rechnung-erinnerung', name: 'Friendly payment reminder', category: 'rechnung', description: 'A polite notice about an unpaid invoice, with a button to view it online', subject: 'Quick reminder: invoice {{event.invoice.number|}}', preheader: 'It may have slipped through — no problem.', theme: 'ocean', formal: 'sie', service: true, tags: 'payment reminder unpaid invoice overdue friendly' },
    (t) => [
      brand(t, 'plain', 'left'),
      copy(t, 'Hello {{contact.name|there}},\n\nOur records show that invoice {{event.invoice.number|}} is still unpaid. It can happen easily — it may have slipped through during a busy week.\n\nIf you have already paid, please disregard this message. Otherwise, we would appreciate payment in the next few days.', { title: 'A quick reminder', level: 1 }),
      action(t, 'View and pay invoice', 'https://example.com/invoice', { align: 'left' }),
      copy(t, 'If anything is unclear, please get in touch.\n\nBest regards,\n{{location.name}}'),
      foot(t, 'This e-mail is about an unpaid invoice.'),
    ],
  ),
  tpl(
    { key: 'rechnung-mahnung', name: 'First dunning notice', category: 'rechnung', description: 'A clear, factual overdue invoice notice with a deadline and a contact option', subject: 'Dunning notice: invoice {{event.invoice.number|}} is overdue', preheader: 'Please pay the outstanding amount by the stated deadline.', theme: 'ember', formal: 'sie', service: true, tags: 'dunning notice overdue deadline late payment' },
    (t) => [
      brand(t, 'plain', 'left'),
      copy(t, 'Hello {{contact.name|there}},\n\nWe have not received a response to our payment reminder for invoice {{event.invoice.number|}}, and the amount remains unpaid. Please pay it **within seven days**.\n\nIf your payment crossed with this notice, thank you — please disregard it.', { title: 'Dunning notice', level: 1 }),
      action(t, 'View invoice', 'https://example.com/invoice', { align: 'left' }),
      copy(t, 'If you have questions or would like to arrange installments, please reply to this e-mail.\n\nSincerely,\n{{location.name}}'),
      foot(t, 'This e-mail is about an unpaid invoice.'),
    ],
  ),
  tpl(
    { key: 'rechnung-bezahlt', name: 'Payment received', category: 'rechnung', description: 'Payment confirmation with a brief thank-you', subject: 'Payment received — thank you', preheader: 'We have received your payment.', theme: 'forest', formal: 'sie', service: true, tags: 'payment received confirmation paid thanks receipt' },
    (t) => [
      brand(t, 'plain', 'left'),
      hero(t, { tone: 'soft', kicker: 'Payment received', title: 'Thank you!', text: 'Hello {{contact.name|there}}, we have received your payment for invoice {{event.invoice.number|}}. No further action is needed.', align: 'left', padY: 32 }),
      copy(t, 'We look forward to working with you.\n\nBest regards,\n{{location.name}}'),
      foot(t, 'This e-mail is about your payment.'),
    ],
  ),
];

export const FEIERTAGE: GalleryTemplate[] = [
  tpl(
    { key: 'feiertag-weihnachten', name: 'Merry Christmas', category: 'feiertage', description: 'A festive greeting with thanks and holiday closure dates', subject: 'Merry Christmas from {{location.name}}', preheader: 'Thank you for a wonderful year.', theme: 'festive', tags: 'christmas holiday year end closure thanks' },
    (t) => [
      brand(t),
      hero(t, { tone: 'deep', kicker: 'Merry Christmas', title: 'Thank you for a special year', text: 'Hi {{contact.first_name|there}}, we hope you enjoy a peaceful holiday, good food, and time with the people who matter to you.', padY: 52 }),
      copy(t, 'Our team is away from December 24 through January 1. We’ll be back on January 2.', { align: 'center' }),
      letter(t, 'Happy holidays and a great start to the new year,\n{{location.name}}'),
      social(t),
      foot(t),
    ],
  ),
  tpl(
    { key: 'feiertag-neujahr', name: 'Happy New Year', category: 'feiertage', description: 'A New Year greeting with a look back and a preview of what is ahead', subject: 'Here’s to a great new year', preheader: 'Thank you for your trust — and here’s to what’s next.', theme: 'night', tags: 'new year eve year end preview recap' },
    (t) => [
      brand(t, 'plain'),
      hero(t, { tone: 'deep', kicker: 'Happy New Year', title: 'Here’s to what’s ahead', text: 'Hi {{contact.first_name|there}}, thank you for trusting us this past year. We’re looking forward to the next twelve months with you.', padY: 52 }),
      cards(t, [{ title: 'What’s ahead', text: 'New offerings, a smoother experience, and a few surprises. You’ll hear about them first.', link: ['Learn more', 'https://example.com/ausblick'] }], { tone: 'soft', cols: 2 }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'feiertag-ostern', name: 'Happy Easter', category: 'feiertage', description: 'A cheerful spring greeting with a small Easter offer', subject: 'Happy Easter!', preheader: 'A little holiday greeting.', theme: 'teal', tags: 'easter spring greeting offer holiday' },
    (t) => [
      brand(t),
      hero(t, { tone: 'soft', kicker: 'Happy Easter', title: 'Have a wonderful holiday, {{contact.first_name|there}}', text: 'We hope you enjoy a few relaxing days filled with sunshine, family, and a surprise or two.', padY: 44 }),
      panel(t, [couponBlock(t, 'plain', 'EASTER10', 'A little thank-you: 10% off through Easter Monday.')], 'plain', 14),
      action(t, 'Shop the Easter offer', 'https://example.com/ostern'),
      foot(t),
    ],
  ),
  tpl(
    { key: 'feiertag-sommerpause', name: 'Summer break', category: 'feiertage', description: 'A friendly, clear notice about vacation and availability', subject: 'We’re taking a summer break', preheader: 'We’ll be away August 4–22.', theme: 'ember', tags: 'summer break vacation closure availability' },
    (t) => [
      brand(t),
      hero(t, { tone: 'accent', kicker: 'Summer break', title: 'We’re stepping away for a bit', text: 'Hi {{contact.first_name|there}}, we’ll be taking a break from August 4–22. We’ll be back on August 25.', padY: 44 }),
      facts(t, [['Away', 'August 4–22'], ['Back in the office', 'Monday, August 25']], { tone: 'soft' }),
      copy(t, 'Need help urgently? Get in touch and we’ll reply as soon as we can, no later than after the break.', { align: 'center' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'feiertag-blackfriday', name: 'Black Friday', category: 'feiertage', description: 'A dark promotional design for Black Friday and Cyber Monday', subject: 'Black Friday: through Monday only', preheader: 'Our best prices of the year.', theme: 'night', tags: 'black friday cyber monday discount november sale' },
    (t) => [
      brand(t, 'plain'),
      hero(t, { tone: 'deep', kicker: 'Black Friday', title: 'The best prices of the year', text: 'Through Monday at 11:59 PM on many of our bestsellers.', button: ['Shop the deals', 'https://example.com/blackfriday'], padY: 56 }),
      stats(t, [['−30%', 'on bestsellers'], ['−20%', 'on everything else'], ['4 days', 'to shop']]),
      copy(t, 'Hi {{contact.first_name|there}}, don’t wait too long — our most popular items tend to sell out first.', { align: 'center' }),
      foot(t),
    ],
  ),
  tpl(
    { key: 'feiertag-oeffnungszeiten', name: 'Holiday opening hours', category: 'feiertage', description: 'Updated opening hours for shops, clinics, and restaurants', subject: 'Our holiday opening hours', preheader: 'Check before you stop by.', theme: 'slate', tags: 'opening hours holidays closed shop clinic restaurant' },
    (t) => [
      brand(t),
      copy(t, 'Hi {{contact.first_name|there}}, our hours change during the holidays. Here’s the schedule.', { title: 'Updated opening hours', level: 1 }),
      facts(t, [['December 24', '9:00 AM–1:00 PM'], ['December 25–26', 'Closed'], ['December 27–30', '10:00 AM–4:00 PM'], ['December 31', '9:00 AM–1:00 PM']], { tone: 'soft' }),
      copy(t, 'We’ll return to our regular hours on January 2.', { align: 'center' }),
      foot(t),
    ],
  ),
];

