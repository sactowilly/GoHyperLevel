import { id, now, token } from '../core/util.js';
import { syncInvoices } from './acc-autopost.js';
import type { Kit } from './demo-seed-extras.js';
import { getOrCreateConversation } from './messaging.js';
import { sealSecret } from '../core/secrets.js';
import { postEntry } from './acc-ledger.js';

/**
 * The rest of the business for the demo seed (services/demo-seed.ts): real conversations over e-mail, SMS, WhatsApp and the
 * website chat, Google reviews with the owner's replies, social media queues and an approval link, a team with vacation and
 * sick days, an NPS survey with answers, a sales sequence, a loyalty programme, inventory with a purchase order, canvas boards,
 * affiliate commissions, credit notes and – after the history is dated – the bookkeeping (chart of accounts, invoices posted,
 * a year of running costs) so the EÜR shows a real year. Pure demo data, everything fictional; failures are collected by the kit.
 */

const DAY = 864e5;
const iso = (ms: number) => new Date(ms).toISOString();
const int = (k: Kit, a: number, b: number) => a + Math.floor(k.aux() * (b - a + 1));
const todayMs = (k: Kit) => Math.min(Date.parse(k.inDays(0, 9)), k.nowMs - 60_000);
const fill = (text: string, c: any) => text.replace(/\{first\}/g, c.first_name ?? '').replace(/\{last\}/g, c.last_name ?? '');

// --- conversations with a real back and forth ---------------------------------------------------------------------------------

type Line = [dir: 'in' | 'out', text: string];
type Thread = { channel: 'email' | 'sms' | 'whatsapp' | 'chat'; subject?: string; lines: Line[] };

const THREADS: Record<string, Thread[]> = {
  agency: [
    { channel: 'email', subject: 'Redesign: feedback on the draft', lines: [
      ['in', 'Hello everyone,\n\nwe reviewed the home page draft—overall, it looks great! Two things: the photo at the top looks a little dark, and could you move the opening hours higher up?\n\nBest,\n{first}'],
      ['out', 'Hi {first},\n\nthanks for the quick feedback! We will brighten the image and move the opening hours right below the headline. The new version will be ready by Thursday.\n\nBest,\nNorthern Lights Digital'],
      ['in', 'Perfect, we will wait until Thursday. Is launch on the first of the month still realistic?'],
      ['out', 'Yes, launch is on schedule. We will move the domain the night before so everything is up in the morning.'],
    ] },
    { channel: 'whatsapp', lines: [
      ['in', 'Quick question: our Google ad has not been running since yesterday. Do you know why?'],
      ['out', 'Good morning! The daily budget ran out. I raised it to €25 for the rest of the week, and the ad is running again.'],
      ['in', 'Great, thank you! 👍'],
    ] },
    { channel: 'chat', lines: [
      ['in', 'Hello, how much do you charge for a website for a small trade business?'],
      ['out', 'Hi! Our Website Package S starts at €2,490 net for up to five pages, including a copy review. Would you like to book a free introductory call?'],
      ['in', 'Yes, preferably in the morning next week.'],
      ['out', 'I reserved Tuesday at 10 a.m. for you. The confirmation will arrive by email.'],
    ] },
    { channel: 'sms', lines: [
      ['in', 'I will be 10 minutes late for the appointment; traffic is backed up on the A100.'],
      ['out', 'No problem, we will wait. See you soon!'],
    ] },
    { channel: 'email', subject: 'December newsletter copy for approval', lines: [
      ['out', 'Hi {first},\n\nattached is the copy for the December newsletter. Unless you have any concerns by Wednesday, we will schedule it for Thursday at 9 a.m.\n\nBest,\nNorthern Lights Digital'],
      ['in', 'Looks good! For the gift voucher, please say “through Dec 24” instead of “through Christmas.”'],
    ] },
  ],
  physio: [
    { channel: 'email', subject: 'Prescription for six physical therapy sessions', lines: [
      ['in', 'Hello,\n\nI received a prescription for six physical therapy sessions for my lower back. Do you have any openings in the next two weeks, preferably after 5 p.m.?\n\nBest regards,\n{first} {last}'],
      ['out', 'Hi {first} {last},\n\nwe would be happy to help! We can offer Tuesdays and Thursdays at 5:30 p.m., starting next week. Please bring your prescription and a towel.\n\nBest,\nSun Path Clinic'],
      ['in', 'That is perfect, thank you! Is there anything I should know beforehand?'],
      ['out', 'Comfortable clothing is all you need. Your first session must be within 28 days of the prescription date, so you are all set.'],
    ] },
    { channel: 'whatsapp', lines: [
      ['in', 'Hello, I am in bed with a fever. Can I cancel tomorrow’s 8 a.m. appointment?'],
      ['out', 'Get well soon! We canceled the appointment, and there is no cancellation fee. Please get in touch when you are feeling better.'],
      ['in', 'Thank you, that is very kind!'],
    ] },
    { channel: 'chat', lines: [
      ['in', 'Do you offer lymphatic drainage?'],
      ['out', 'Yes, we offer manual lymphatic drainage with a prescription or as a self-pay service (€65 for 45 minutes). Would you like to book an appointment?'],
      ['in', 'I will ask my doctor about a prescription first, thanks!'],
    ] },
    { channel: 'sms', lines: [
      ['in', 'Is there still a spot in Wednesday’s back-care class?'],
      ['out', 'There are still two spots available. Would you like me to reserve one?'],
      ['in', 'Yes, please!'],
      ['out', 'Done: Wednesday at 6 p.m., room 2. See you then!'],
    ] },
  ],
  craft: [
    { channel: 'email', subject: 'Solar quote: follow-up questions', lines: [
      ['in', 'Hello,\n\nthank you for the quote for the 9.8 kWp system. Two questions: Can we add a battery later, and how long does the utility registration take?\n\nBest regards,\n{first} {last}'],
      ['out', 'Hello {first} {last},\n\nthe inverter is battery-ready, so you can add one at any time. We will handle the registration; in our experience, the utility takes three to six weeks. Installation could start in week 49.\n\nBest,\nMeyer Electric'],
      ['in', 'Let’s do it. Please send me the order confirmation.'],
      ['out', 'Of course—the order confirmation is on its way. Our team will contact you a week beforehand with the exact time.'],
    ] },
    { channel: 'whatsapp', lines: [
      ['in', 'Hello, the RCD tripped in the basement and will not switch back on. Can you come today?'],
      ['out', 'Please unplug all devices on that circuit and try again. If that does not work, our colleague Jan can be there at 3:30 p.m.'],
      ['in', 'It still does not work. 3:30 is fine!'],
      ['out', 'Jan is on his way. There is no emergency call-out fee because this is during business hours.'],
    ] },
    { channel: 'chat', lines: [
      ['in', 'Are there any rebates available for a home EV charger?'],
      ['out', 'There is no nationwide program right now, but some local utilities offer rebates. We would be happy to check during an on-site visit.'],
    ] },
    { channel: 'sms', lines: [
      ['in', 'Will you be at the Linden Street job site at 7 tomorrow? The screed arrives at 9.'],
      ['out', 'Yes, two people will be there from 7. The ground-floor conduit will be finished by 9.'],
    ] },
  ],
  coach: [
    { channel: 'email', subject: 'Question about 1:1 coaching', lines: [
      ['in', 'Hi!\n\nI attended the masterclass and am thinking about signing up for 1:1 coaching. How much time should I plan for each week? I work full time on rotating shifts.\n\nBest, {first}'],
      ['out', 'Hey {first},\n\ngreat to have you in the masterclass! Three 30–40 minute sessions are plenty to start with—we will build the plan around your shifts. Would you like to book a free strategy call?\n\nBest,\nFitWorks Coaching'],
      ['in', 'Yes, please! Wednesday afternoon would be best.'],
      ['out', 'You are booked for Wednesday at 3 p.m. The call link will arrive by email. See you then! 💪'],
    ] },
    { channel: 'whatsapp', lines: [
      ['in', 'Day 21 of 30 complete!! I ran 5 km without stopping today 🎉'],
      ['out', 'That is amazing! Share it in the community if you like—it will really motivate everyone else.'],
      ['in', 'I will 😊'],
    ] },
    { channel: 'chat', lines: [
      ['in', 'Can I follow “Fit in 30 Days” if I have knee problems?'],
      ['out', 'Yes—there is a low-impact option for every exercise. If you have an active injury, please check with your doctor first.'],
    ] },
    { channel: 'email', subject: 'Invoice to my company', lines: [
      ['in', 'Hello, can you issue the coaching invoice to my company? My employer will cover half.'],
      ['out', 'Sure—send me the company address and I will reissue it.'],
    ] },
  ],
  saas: [
    { channel: 'email', subject: 'CSV import fails on accented names', lines: [
      ['in', 'Hello ShiftWorks team,\n\nwe are testing the product and want to import 46 employees from a CSV file. The import fails for names with accented characters. Any tips?\n\nBest,\n{first}'],
      ['out', 'Hi {first},\n\nthanks for letting us know! Please save the file as “CSV UTF-8” in Excel using “Save As.” I extended your trial by seven days as a precaution.\n\nBest,\nShiftWorks Support'],
      ['in', 'That worked, all 46 are in. And thanks for the extension!'],
      ['out', 'Happy to help! If you like, we can show you shift swaps in a 20-minute call. Just book a time.'],
    ] },
    { channel: 'chat', lines: [
      ['in', 'Does your product integrate with our payroll software?'],
      ['out', 'With the Business plan, you can export hours and pay premiums as a CSV for common payroll systems. A direct integration is planned for the first quarter.'],
      ['in', 'Good to know. We will take a look at the Business plan.'],
    ] },
    { channel: 'email', subject: 'Cancel at the end of the month', lines: [
      ['in', 'Hello,\n\nwe closed our location and would like to cancel ShiftWorks at the end of the month.\n\nBest, {first} {last}'],
      ['out', 'Hi {first},\n\nsorry to see you go, and thank you for your trust! Your cancellation is confirmed. Your access will stay active through the end of the month, and you can export all your data for 90 days after that.\n\nBest,\nShiftWorks Software'],
    ] },
    { channel: 'sms', lines: [
      ['in', 'The status page shows an incident. Does it affect us?'],
      ['out', 'Calendar subscriptions have been briefly unavailable since 9:12 a.m. We are on it. Shift schedules are working normally.'],
      ['in', 'Thanks for the quick update!'],
    ] },
  ],
  shop: [
    { channel: 'email', subject: 'Received the wrong grind size', lines: [
      ['in', 'Hi!\n\nI ordered Fjord View as whole beans, but it arrived ground for a filter. Can I exchange it?\n\nBest, {first}'],
      ['out', 'Hi {first},\n\nsorry about that! We will send you a new bag of whole beans today. You can keep the ground coffee.\n\nBest,\nHarbor Bean Roastery'],
      ['in', 'Wow, thank you! I will definitely order again.'],
    ] },
    { channel: 'whatsapp', lines: [
      ['in', 'Do you still have spots for two in Saturday’s barista class?'],
      ['out', 'Hi! There are exactly two spots left at 10 a.m. Saturday. Would you like me to reserve them?'],
      ['in', 'Yes, please! Can we pay when we arrive?'],
      ['out', 'Yes, you can pay by card or cash when you arrive. You are booked ☕'],
    ] },
    { channel: 'chat', lines: [
      ['in', 'Which espresso do you recommend for an automatic coffee machine?'],
      ['out', 'Our Harbor Bean espresso is a great choice—chocolate notes, low acidity, and not too oily.'],
      ['in', 'I will take two bags, thanks!'],
    ] },
    { channel: 'email', subject: 'Holiday gifts for our team', lines: [
      ['in', 'Hello,\n\nwe need 40 gift sets with coffee and a card by Dec 15. Can you do that, and how much will it cost?\n\nBest,\n{first} {last}'],
      ['out', 'Hi {first},\n\nwe can do that! A set with 250 g of coffee, a card, and ribbon is €14.90 net, or €12.90 each for 30 or more. I will send you a quote with a sample photo.\n\nBest,\nHarbor Bean Roastery'],
      ['in', 'Sounds good. Please send me the quote.'],
    ] },
  ],
};

/** Conversations of the last days with several messages each – run after the backdating and dated here: a day each, the answers a little later. */
export async function seedThreads(k: Kit) {
  const db = k.app.db;
  for (const [ti, t] of (THREADS[k.plan.key] ?? []).entries()) {
    const c = k.contact(ti * 6 + 20);
    await k.step('thread', () =>
      db.tx(() => {
        const conv = getOrCreateConversation(k.app, k.L, c.id);
        let at = todayMs(k) - (ti * 2 + int(k, 0, 2)) * DAY - int(k, 60, 300) * 60e3;
        let last = '';
        for (const [dir, text] of t.lines) {
          const when = iso(Math.min(at, k.nowMs - 60_000));
          db.insert('messages', {
            id: id(), location_id: k.L, conversation_id: conv, contact_id: c.id, channel: t.channel, direction: dir,
            subject: t.channel === 'email' ? (dir === 'in' ? t.subject : `Re: ${t.subject}`) : '', body: fill(text, c),
            status: dir === 'in' ? 'received' : 'logged', error: '', source: dir === 'in' ? (t.channel === 'chat' ? "Live chat" : 'eingehend') : 'Demo', created_at: when,
          });
          last = when;
          at += (t.channel === 'chat' ? int(k, 1, 4) : int(k, 12, 150)) * 60e3;
        }
        const end = t.lines[t.lines.length - 1];
        const prev = db.get<{ last_message_at: string | null }>('SELECT last_message_at FROM conversations WHERE id = ?', conv)?.last_message_at;
        if (!prev || prev < last) db.run('UPDATE conversations SET last_message_at = ?, last_message = ?, unread = ? WHERE id = ?', last, fill(end[1], c).slice(0, 120), end[0] === 'in' ? 1 : 0, conv);
        if (t.channel === 'chat') db.insert('chat_visitors', { token: token(16), location_id: k.L, contact_id: c.id, page: `${k.plan.website}/`, created_at: iso(todayMs(k) - (ti * 2 + 1) * DAY) });
      }),
    );
  }
}

// --- Google reviews with replies --------------------------------------------------------------------------------------------------

const GOOGLE: Record<string, [rating: number, text: string, reply: string][]> = {
  agency: [
    [5, 'Our new website is faster and brings in noticeably more inquiries. Every deadline was met.', 'Thanks for the great feedback—it was a pleasure working with you!'],
    [5, 'Finally, an agency that explains things without the jargon. Highly recommended!', 'Thank you! That is exactly how we want to work.'],
    [4, 'Great work on the redesign, though communication could have been a little faster at times.', 'Thanks for the honest feedback. We have since streamlined our communication.'],
    [5, 'Excellent Google Ads management: more inquiries on the same budget.', ''],
    [5, 'A very creative team. Everyone loves our new logo.', 'We are delighted—thank you!'],
  ],
  physio: [
    [5, 'After six sessions, my back pain is much better. The team is very compassionate!', 'We are so glad to hear that. Keep moving!—the Sun Path Clinic team'],
    [5, 'I booked an appointment online in two minutes and was seen on time. That is how it should be.', 'Thank you! That is exactly why we introduced online booking.'],
    [4, 'Competent care, but parking is limited in the area.', 'Thanks for letting us know! Tip: You can park for two hours free in the Market Square garage with our validation stamp.'],
    [5, 'Wednesday’s back-care class is great—and even fun.', ''],
    [3, 'Good treatment, but I had to wait 20 minutes.', 'We are sorry. A colleague was unexpectedly out sick that day. We are working to make sure it does not happen again.'],
    [5, 'A very clean clinic and great advice on exercises to do at home.', 'Thank you for the kind words!'],
  ],
  craft: [
    [5, 'The solar system was installed in two days, and everything was left clean. Utility registration went smoothly.', 'Thank you! We hope you enjoy many sunny days.'],
    [5, 'The Sunday emergency call arrived within an hour. Fair price.', 'Thank you—that is what we are here for!'],
    [4, 'Good work, although the quote took a week.', 'Thanks for the feedback. Things can get busy in peak season, and we are working on it.'],
    [5, 'The EV charger was installed, everything was explained, and the team was very friendly.', ''],
    [5, 'A reliable partner for our properties for many years.', 'Thank you for your trust!'],
  ],
  coach: [
    [5, 'I got fitter in 30 days than I did in two years at the gym. The community is priceless.', 'That is wonderful! Thanks for being here 💪'],
    [5, '1:1 coaching completely changed my training. Finally, a plan that works with my rotating shifts.', 'Thank you—that is exactly what we are aiming for!'],
    [4, 'Great videos, though I would have liked more recipes.', 'Thanks! The new nutrition course now includes 20 more recipes.'],
    [5, 'Super motivating while still being realistic.', ''],
  ],
  saas: [
    [5, 'ShiftWorks freed us from planning shifts in spreadsheets. Support responds incredibly fast.', 'Thank you! We are glad to hear that.'],
    [4, 'Very easy to use, though we still need a payroll integration.', 'Thanks for the feedback. The integration is planned for the first quarter.'],
    [5, 'Shift swaps save our managers hours every week.', ''],
    [5, 'Onboarding took one afternoon, and the whole team was up and running.', 'Thank you—we are delighted to hear it!'],
  ],
  shop: [
    [5, 'The best espresso in Kiel! The barista class was great, too.', 'Thanks! See you at the next class ☕'],
    [5, 'Freshly roasted, delivered quickly, and very friendly service.', 'Thank you—we are glad you enjoyed it!'],
    [4, 'Great coffee, but shipping could cost a little less.', 'Thanks! Shipping is free on orders over €40. Hope that helps.'],
    [5, 'Cozy shop with a view of the water and great advice.', ''],
    [5, 'Our corporate gifts were a hit and arrived on time.', 'We are glad to hear it—thanks for your order!'],
    [5, 'Fjord View filter coffee is my new favorite.', ''],
  ],
};

export async function seedGoogleReviews(k: Kit) {
  const list = GOOGLE[k.plan.key];
  if (!list) return;
  const db = k.app.db;
  await k.step('google reviews', () =>
    db.tx(() => {
      const place = `demo-place-${k.plan.key}`;
      const today = todayMs(k);
      // more than the shown reviews: the profile has a history (rating and count over 120 days)
      const total = 38 + list.length * 7;
      db.run(
        `INSERT INTO google_places (location_id, api_key, place_id, place_name, place_address, maps_url, rating, total, connected_at, last_sync_at, last_error, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
         ON CONFLICT(location_id) DO NOTHING`,
        k.L, sealSecret(k.app, 'demo-ohne-verbindung'), place, k.plan.name, k.plan.address, `https://maps.example.org/?q=${encodeURIComponent(k.plan.name)}`, 4.8, total, iso(today - 300 * DAY), iso(k.nowMs), iso(k.nowMs),
      );
      for (let d = 119; d >= 0; d--) {
        const day = k.ymd(-d);
        const n = total - Math.floor((d * list.length * 7) / 120);
        db.run('INSERT OR IGNORE INTO google_review_stats (location_id, day, rating, total) VALUES (?, ?, ?, ?)', k.L, day, Math.round((4.6 + (0.2 * (119 - d)) / 119) * 10) / 10, n);
      }
      for (const [i, [rating, text, reply]] of list.entries()) {
        const c = k.contact(i * 5 + 11);
        const published = today - (2 + i * 9 + int(k, 0, 4)) * DAY;
        db.insert('google_reviews', {
          id: id(), location_id: k.L, place_id: place, review_key: `demo-${k.plan.key}-${i}`, author: `${c.first_name} ${String(c.last_name).slice(0, 1)}.`, author_url: '', author_photo: '',
          rating, text, language: 'en', published_at: iso(published), relative_time: '', link: '', contact_id: c.id, notified: 1,
          first_seen_at: iso(published + 3600e3), updated_at: iso(published + 3600e3), reply_text: reply, reply_at: reply ? iso(Math.min(published + int(k, 3, 30) * 3600e3, today)) : null,
        });
      }
    }),
  );
}

// --- social media: evergreen queues and an approval link ---------------------------------------------------------------------------

const SOCIAL: Record<string, { tips: string[]; approval: string[] }> = {
  agency: {
    tips: ['💡 Tip: Reply to every Google review, even critical ones. Prospective customers read your responses, too.', 'How quickly does your website load on a phone? More than 3 seconds, and one in two visitors will leave. We will check for free.', 'A contact form with three fields gets more inquiries than one with ten. Less is more!', 'Newsletter subject lines under 40 characters get opened more often. Give it a try.'],
    approval: ['Before and after: Dawn Bakery’s new website is live! 🥐 Faster, mobile-friendly, and with online preorders.', 'We are hiring: Junior web designer in Berlin. Apply today!', 'Our free webinar “Get more inquiries from Google” is Thursday. Link in bio.'],
  },
  physio: {
    tips: ['Exercise of the week: Cat-cow on all fours—10 reps mobilize your whole spine. 🐈', 'Sitting down right now? Stand up and stretch for a moment—your back will thank you.', 'Did you know? Many health insurers cover up to 80% of preventive care classes.', 'Heat or cold for back pain? Heat usually helps with muscle tension.'],
    approval: ['New in January: Saturday morning back-care class! Sign up online.', 'Our team is growing: Welcome, Lena! She is a physical therapist specializing in sports injuries.', 'Open between Christmas and New Year: Dec 27–30, 8 a.m.–2 p.m.'],
  },
  craft: {
    tips: ['Electrical safety inspections every four years: required for landlords and a good idea for everyone else. ⚡', 'Solar panels in winter? They still generate power in cold weather and can even be more efficient than in the heat.', 'Does the breaker keep tripping? Do not just switch it back on—have it inspected.', 'You can add smart home features to an older house, often without opening up the walls.'],
    approval: ['Installed: a 9.8 kWp system on a home in Hannover-List. Thank you to the H. family for your trust! ☀️', 'We are hiring an apprentice electrician for an August start. Apply today!', 'We are available between Christmas and New Year. Call our 24/7 emergency line.'],
  },
  coach: {
    tips: ['Three 20-minute workouts per week are plenty to start. Consistency beats intensity. 💪', 'Drink a glass of water right after you get up—the easiest wellness hack.', 'Sore muscles? Gentle movement helps more than a complete rest.', 'Meal prep on Sunday saves you 30 minutes every day during the week.'],
    approval: ['Our new 30-day challenge starts January 1! Who is in? 🙋', 'Customer story: “I got fitter in 30 days than in two years at the gym.” Thanks, Sophie!', 'Live Q&A on Thursday at 7 p.m. Ask your questions in the comments now.'],
  },
  saas: {
    tips: ['Build a shift schedule in 10 minutes. Use templates for early, late, and overnight shifts to plan the week in a few clicks.', 'Shift swaps let your team trade shifts themselves—you just approve them.', 'Keep an eye on rest periods: ShiftWorks warns you when less than 11 hours fall between shifts.', 'Tip: Subscribe to the calendar to see every shift on your phone.'],
    approval: ['New in ShiftWorks 2.0: shift groups for kitchen, service, and warehouse teams. Join the waitlist!', 'Webinar: Shift planning without spreadsheets, live Wednesday at 11 a.m.', 'Thanks to the 40 teams that already use ShiftWorks every day! 🎉'],
  },
  shop: {
    tips: ['☕ Brewing tip: 60 g of coffee per liter of water is a reliable starting point for filter coffee.', 'Store coffee in an airtight container in a cool, dark place—but not in the refrigerator.', 'Freshly ground tastes best. Grind only as much as you need right now.', 'For filter coffee, use water at 92–96 °C, just below boiling.'],
    approval: ['Roast day! Fresh this week: our new Brazilian espresso with chocolate and hazelnut notes.', '24-coffee advent calendar, while supplies last! 🎄', 'Four spots remain in our January barista class. Book now.'],
  },
};

export async function seedSocial(k: Kit) {
  const s = SOCIAL[k.plan.key];
  if (!s) return;
  const q = await k.call('POST', '/api/social-queues', { name: 'Tips & insights', slots: [{ day: 'tue', time: '09:00' }, { day: 'thu', time: '18:30' }], recycle: true });
  if (q?.id) await k.call('POST', `/api/social-queues/${q.id}/items`, { items: s.tips.map((content) => ({ content })) });
  const reviewsQueue = await k.call('POST', '/api/social-queues', { name: "Testimonials", slots: [{ day: 'fri', time: '12:00' }], recycle: true });
  const quotes = (GOOGLE[k.plan.key] ?? []).filter(([r]) => r === 5).slice(0, 3).map(([, text]) => ({ content: `⭐⭐⭐⭐⭐ „${text}“` }));
  if (reviewsQueue?.id && quotes.length) await k.call('POST', `/api/social-queues/${reviewsQueue.id}/items`, { items: quotes });
  const link = await k.call('POST', '/api/social-approvals', { title: 'Posts for the next two weeks', posts: s.approval.map((content, i) => ({ content, date: k.inDays(3 + i * 4, 10) })) });
  // the client already looked at the link: one approved, one with a change request, one still open
  const ids: string[] = (link?.approvals ?? []).map((a: any) => a.id);
  await k.step('social approvals', () => {
    const [a, b] = ids;
    if (a) k.app.db.run(`UPDATE social_approvals SET status = 'approved', reviewer = 'Customer', updated_at = ? WHERE id = ?`, now(), a);
    if (b) k.app.db.run(`UPDATE social_approvals SET status = 'changes', reviewer = 'Customer', note = 'Please use a team photo instead of a graphic.', updated_at = ? WHERE id = ?`, now(), b);
  });
}

// --- team (HR): employees, vacation and sick days ------------------------------------------------------------------------------------

const TEAM: Record<string, [first: string, last: string, position: string, department: string, type: string, hours: number][]> = {
  agency: [['Sven', 'Petersen', 'Managing director', 'Management', 'full', 40], ['Mara', 'Jensen', 'Web designer', 'Design', 'full', 40], ['Tobias', 'Krüger', 'Developer', 'Development', 'full', 40], ['Ayla', 'Demir', 'Digital marketing', 'Marketing', 'part', 30], ['Nils', 'Hansen', 'Working student', 'Development', 'mini', 10]],
  physio: [['Katrin', 'Sonnleitner', 'Clinic owner', 'Management', 'full', 40], ['Lena', 'Maurer', 'Physical therapist', 'Therapy', 'full', 38], ['Daniel', 'Huber', 'Physical therapist', 'Therapy', 'full', 38], ['Sabine', 'Ostermann', 'Receptionist', 'Administration', 'part', 25], ['Jonas', 'Weiß', 'Massage therapist', 'Therapy', 'part', 20]],
  craft: [['Thomas', 'Meyer', 'Master electrician', 'Management', 'full', 40], ['Jan', 'Kowalski', 'Electrician', 'Installation', 'full', 40], ['Ali', 'Yıldız', 'Electrician', 'Installation', 'full', 40], ['Kevin', 'Brandes', 'Apprentice', 'Installation', 'intern', 40], ['Petra', 'Meyer', 'Office administrator', 'Administration', 'part', 20]],
  coach: [['Nina', 'Falk', 'Coach and founder', 'Management', 'full', 40], ['Robin', 'Albers', 'Community manager', 'Community', 'part', 25], ['Jule', 'Peters', 'Video and social media', 'Marketing', 'freelance', 15]],
  saas: [['Martin', 'Vogt', 'CEO', 'Management', 'full', 40], ['Selin', 'Arslan', 'CTO', 'Development', 'full', 40], ['Felix', "Large", 'Developer', 'Development', 'full', 40], ['Hanna', 'Lehmann', 'Customer Success', 'Support', 'full', 40], ['Erik', 'Schröder', 'Sales', 'Sales', 'full', 40]],
  shop: [['Kai', 'Thomsen', 'Roaster and owner', 'Management', 'full', 40], ['Freya', 'Nielsen', 'Barista', 'Retail', 'part', 30], ['Ole', 'Carstens', 'Shipping associate', 'Warehouse', 'mini', 12]],
};

export async function seedTeam(k: Kit) {
  const team = TEAM[k.plan.key];
  if (!team) return;
  const domain = new URL(k.plan.website).hostname;
  const people: string[] = [];
  for (const [i, [first, last, position, department, type, hours]] of team.entries()) {
    const e = await k.call('POST', '/api/hr/employees', {
      first_name: first, last_name: last, email: `${first.toLowerCase().replace(/ı/g, 'i').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')}@${domain}`, position, department,
      employment_type: type, weekly_hours: hours, start_date: k.ymd(-(1900 - i * 330)), ...(type === 'intern' ? { probation_end: k.ymd(-(1900 - i * 330) + 120) } : {}),
    });
    if (e?.id) people.push(e.id);
  }
  // past vacation, a sick day last week, an approved vacation ahead and an open request
  const plan: [who: number, type: string, from: number, to: number, decide?: 'approved'][] = [
    [1, 'vacation', -60, -51, 'approved'], [2, 'sick', -9, -8], [0, 'vacation', -33, -29, 'approved'], [1, 'vacation', 24, 30, 'approved'], [2, 'vacation', 40, 44], [3, 'sick', -2, -2],
  ];
  for (const [who, type, from, to, decide] of plan) {
    const emp = people[who % Math.max(people.length, 1)];
    if (!emp) continue;
    const [start, end] = [k.ymd(from), k.ymd(to)];
    // weekends hold no working day – move a lone weekend day to the Monday after
    const a = await k.call('POST', '/api/hr/absences', { employee_id: emp, type, start_date: start, end_date: end, note: type === 'sick' ? 'Doctor’s note received' : '' });
    if (a?.id && decide) await k.call('POST', `/api/hr/absences/${a.id}/approve`, { note: 'Enjoy your time off!' });
  }
}

// --- NPS survey with answers ---------------------------------------------------------------------------------------------------------

const NPS_COMMENTS: Record<string, string[]> = {
  promoter: ['Always friendly and fast—I will be back!', 'Excellent advice. I have already recommended you twice.', 'Everything worked perfectly.', '', 'Very reliable.', ''],
  passive: ['Good, but scheduling sometimes takes a while.', 'Fine, though prices are a little high.', ''],
  detractor: ['The callback took three days.', 'The invoice was incorrect at first.'],
};

export async function seedNps(k: Kit) {
  const c = await k.call('POST', '/api/surveys/nps', { name: `Customer satisfaction ${new Date(k.nowMs).getFullYear()}`, question: `How likely are you to recommend ${k.plan.name} to friends or colleagues?` });
  if (!c?.id) return;
  const db = k.app.db;
  await k.step('nps answers', () =>
    db.tx(() => {
      const sentAt = todayMs(k) - 24 * DAY;
      db.run(`UPDATE nps_campaigns SET status = 'sent', sent_at = ?, created_at = ?, updated_at = ? WHERE id = ?`, iso(sentAt), iso(sentAt - 2 * DAY), iso(sentAt), c.id);
      const seen = new Set<string>();
      for (let i = 0; i < 34; i++) {
        const ct = k.contact(i * 2 + 3);
        if (seen.has(ct.id)) continue;
        seen.add(ct.id);
        db.run('INSERT OR IGNORE INTO nps_sends (campaign_id, contact_id, status, error, sent_at) VALUES (?, ?, ?, ?, ?)', c.id, ct.id, 'sent', '', iso(sentAt + i * 60e3));
        if (i % 4 === 3) continue; // not everyone answers
        const roll = k.aux();
        const score = roll < 0.66 ? int(k, 9, 10) : roll < 0.88 ? int(k, 7, 8) : int(k, 3, 6);
        const pool = score >= 9 ? NPS_COMMENTS.promoter : score >= 7 ? NPS_COMMENTS.passive : NPS_COMMENTS.detractor;
        const at = iso(sentAt + int(k, 1, 120) * 3600e3);
        db.insert('nps_responses', { id: id(), location_id: k.L, campaign_id: c.id, contact_id: ct.id, score, comment: pool[i % pool.length], created_at: at, updated_at: at });
      }
    }),
  );
}

// --- a sales sequence -----------------------------------------------------------------------------------------------------------------

const SEQUENCE: Partial<Record<string, { name: string; steps: Record<string, any>[] }>> = {
  agency: { name: 'Follow up after the introductory call', steps: [
    { type: 'email', delay_days: 0, subject: 'Thanks for the call, {{contact.first_name}}', body: 'Hi {{contact.first_name}},\n\nthanks for the great conversation! As discussed, I will send you a quote by Friday.\n\nBest,\n{{user.name}}' },
    { type: 'task', delay_days: 3, title: 'Prepare and send the quote' },
    { type: 'email', delay_days: 4, subject: 'Any questions about the quote?', body: 'Hi {{contact.first_name}},\n\nhave you had a chance to review the quote? We would be happy to walk through it together in 15 minutes.', reply_in_thread: true },
    { type: 'call', delay_days: 5, title: 'Call to discuss the decision' },
  ] },
  craft: { name: 'Solar inquiry: quote and follow-up', steps: [
    { type: 'email', delay_days: 0, subject: 'Your solar inquiry', body: 'Hello {{contact.first_name}} {{contact.last_name}},\n\nthanks for your inquiry! To prepare an accurate quote, we would like to inspect your roof and electrical panel in person. Are you available next week?' },
    { type: 'call', delay_days: 2, title: 'Schedule an on-site visit' },
    { type: 'email', delay_days: 7, subject: 'Your quote: any questions?', body: 'Hello {{contact.first_name}} {{contact.last_name}},\n\ndo you have any questions about the quote? Installation is currently available in about six weeks.', reply_in_thread: true },
  ] },
  saas: { name: 'Trial activation', steps: [
    { type: 'email', delay_days: 0, subject: 'Welcome to ShiftWorks: your first schedule in 10 minutes', body: 'Hi {{contact.first_name}},\n\nwe are glad you are trying ShiftWorks! Start with a shift template and build your first weekly schedule in ten minutes.' },
    { type: 'email', delay_days: 3, subject: 'Tip: Let your team swap shifts', body: 'Hi {{contact.first_name}},\n\nshift swaps let your team trade shifts themselves—you just approve them.' },
    { type: 'call', delay_days: 4, title: 'Trial check-in: questions and next steps' },
    { type: 'email', delay_days: 4, subject: 'Three days left in your trial', body: 'Hi {{contact.first_name}},\n\nyour trial ends in three days. Choose a plan with one click to keep everything running smoothly.' },
  ] },
};

export async function seedSequence(k: Kit) {
  const spec = SEQUENCE[k.plan.key];
  if (!spec) return;
  const s = await k.call('POST', '/api/sequences', { name: spec.name, description: 'Runs step by step and ends automatically when the contact replies.', steps: spec.steps });
  if (!s?.id) return;
  // active, but nobody enrolled: a sequence sends from the user's own mailbox, and the demo has none connected
  await k.call('PATCH', `/api/sequences/${s.id}`, { status: 'active' });
}

// --- loyalty programme ------------------------------------------------------------------------------------------------------------------

export async function seedLoyalty(k: Kit) {
  if (!['shop', 'physio', 'coach'].includes(k.plan.key)) return;
  const reward = k.plan.key === 'shop' ? 'Free bag of coffee (500 g)' : k.plan.key === 'physio' ? 'Free massage (30 min)' : 'One free month in the community';
  await k.call('PUT', '/api/loyalty/settings', {
    enabled: true,
    notify: false,
    points_per_euro: 1,
    tiers: [{ name: 'Bronze', min_points: 0 }, { name: 'Silver', min_points: 250 }, { name: 'Gold', min_points: 750 }],
    rewards: [{ name: `€10 gift card`, points: 200, kind: 'gift_card', value: 1000 }, { name: reward, points: 400, kind: 'gift_card', value: k.plan.key === 'shop' ? 1690 : 3900 }],
  });
  const reasons = k.plan.key === 'shop' ? ['In-store purchase', 'Online order', 'Barista class', 'Left a review'] : k.plan.key === 'physio' ? ['Self-pay treatment', 'Preventive care class', 'Referred a friend', 'Left a review'] : ['Purchased a program', 'Completed a challenge', 'Referred a friend', 'Left a review'];
  for (let i = 0; i < 18; i++) {
    const c = k.contact(i * 3 + 1);
    for (let j = 0; j < 1 + (i % 4); j++) await k.call('POST', `/api/loyalty/contacts/${c.id}/adjust`, { points: [40, 85, 120, 25, 160, 60][(i + j) % 6] * (i % 5 === 0 ? 3 : 1), reason: reasons[(i + j) % reasons.length] });
  }
  await k.step('loyalty dates', () => {
    for (const [i, row] of k.app.db.all<{ id: string }>('SELECT id FROM loyalty_ledger WHERE location_id = ? ORDER BY rowid', k.L).entries())
      k.app.db.run('UPDATE loyalty_ledger SET created_at = ? WHERE id = ?', iso(todayMs(k) - ((i * 37) % 170) * DAY - int(k, 0, 600) * 60e3), row.id);
  });
}

// --- inventory ----------------------------------------------------------------------------------------------------------------------------

const STOCK: Partial<Record<string, { places: [string, string][]; supplier: string; articles: [sku: string, name: string, unit: string, qty: number, min: number, costCents: number][] }>> = {
  shop: {
    places: [['Roastery warehouse', 'LAG'], ['Shop', 'LAD']],
    supplier: 'North Green Coffee Imports Ltd.',
    articles: [['RK-BRA-60', 'Brazilian Cerrado green coffee (60 kg bag)', 'bag', 4, 2, 41000], ['RK-ETH-60', 'Ethiopian Sidamo green coffee (60 kg bag)', 'bag', 1, 2, 52000], ['RK-COL-60', 'Colombian Huila green coffee (60 kg bag)', 'bag', 3, 1, 46500], ['VP-500', '500 g kraft valve bag', 'each', 1800, 500, 18], ['VP-250', '250 g kraft valve bag', 'each', 240, 400, 14], ['ET-HB', 'Harbor Bean labels (roll)', 'roll', 6, 2, 2900], ['VK-S', 'Small shipping carton', 'each', 320, 100, 45]],
  },
  craft: {
    places: [['Main workshop warehouse', 'HL'], ['Van 1', 'T1'], ['Van 2', 'T2']],
    supplier: 'Leine Electrical Wholesale Ltd.',
    articles: [['NYM-3x1.5', 'NYM-J 3×1.5 mm² cable (100 m coil)', 'coil', 14, 5, 6900], ['NYM-5x2.5', 'NYM-J 5×2.5 mm² cable (50 m coil)', 'coil', 3, 4, 9800], ['WB-11', '11 kW EV charger', 'each', 3, 2, 62000], ['FI-40', '40 A type A RCD', 'each', 9, 4, 3800], ['LS-B16', 'B16 circuit breaker', 'each', 64, 20, 290], ['SD-UP', 'Flush-mount switch box', 'each', 410, 150, 25], ['STD-R', 'Bright white outlet', 'each', 85, 40, 390]],
  },
  physio: {
    places: [['Clinic storage', 'PL']],
    supplier: 'South Therapy Supplies Ltd.',
    articles: [['TB-M', 'Medium resistance band (5.5 m roll)', 'roll', 12, 4, 1490], ['MO-1L', 'Neutral massage oil (1 L)', 'bottle', 3, 4, 1250], ['KT-5', 'Kinesiology tape (5 cm roll)', 'roll', 24, 10, 690], ['LK-50', 'Treatment table covers (pack of 50)', 'pack', 7, 3, 1990]],
  },
};

export async function seedInventory(k: Kit, products: any[]) {
  const spec = STOCK[k.plan.key];
  if (!spec) return;
  const places: any[] = [];
  for (const [name, code] of spec.places) {
    const p = await k.call('POST', '/api/inventory/places', { name, code });
    if (p?.id) places.push(p);
  }
  const articles: any[] = [];
  for (const [sku, name, unit, qty, min, cost] of spec.articles) {
    const a = await k.call('POST', '/api/inventory/articles', { sku, name, unit, min_stock: min, reorder_qty: min * 3, supplier_name: spec.supplier, initial_qty: qty + min * 2, initial_cost_cents: cost });
    if (a?.id) articles.push({ ...a, qty, min, cost });
  }
  // the shop's own products are stock articles too (sold through the store)
  if (k.plan.key === 'shop')
    for (const p of products) {
      const a = await k.call('POST', '/api/inventory/articles/from-product', { product_id: p.id });
      if (a?.id) await k.call('POST', '/api/inventory/movements', { article_id: a.id, type: 'receipt', qty: 40 + (p.price_cents % 7) * 6, unit_cost_cents: Math.round(p.price_cents * 0.38), note: 'Roast lot' });
    }
  // usage over the last weeks brings some articles under their minimum
  for (const [i, a] of articles.entries()) {
    const used = a.min * 2;
    for (let j = 0; j < 3; j++) await k.call('POST', '/api/inventory/movements', { article_id: a.id, type: 'issue', qty: Math.max(1, Math.round(used / 3)), note: ['Job site / project', 'Usage', 'Withdrawal'][j] });
    if (i === 2 && places[1]) await k.call('POST', '/api/inventory/transfers', { article_id: a.id, from_place_id: places[0].id, to_place_id: places[1].id, qty: 1, note: 'Moved for this week' });
  }
  const low = articles.filter((a) => a.qty < a.min);
  const draft = await k.call('POST', '/api/inventory/orders', { supplier_name: spec.supplier, expected_at: k.ymd(6), notes: 'Reorder at minimum stock', lines: (low.length ? low : articles.slice(0, 2)).map((a) => ({ article_id: a.id, qty: a.min * 3, unit_cost_cents: a.cost })) });
  const placed = await k.call('POST', '/api/inventory/orders', { supplier_name: spec.supplier, expected_at: k.ymd(2), notes: 'Monthly order', lines: articles.slice(-2).map((a) => ({ article_id: a.id, qty: a.min * 2, unit_cost_cents: a.cost })) });
  if (placed?.id) await k.call('POST', `/api/inventory/orders/${placed.id}/place`, {});
  void draft;
  await k.step('inventory dates', () => {
    const db = k.app.db;
    for (const [i, m] of db.all<{ id: string }>('SELECT id FROM inv_movements WHERE location_id = ? ORDER BY rowid', k.L).entries())
      db.run('UPDATE inv_movements SET created_at = ? WHERE id = ?', iso(todayMs(k) - Math.max(0, 40 - i * 2) * DAY - int(k, 0, 480) * 60e3), m.id);
  });
}

// --- canvas boards ----------------------------------------------------------------------------------------------------------------------

const BOARDS: Record<string, [name: string, mermaid: string][]> = {
  agency: [
    ['Website redesign customer journey', 'flowchart LR\n  A[Website inquiry] --> B[30-minute intro call]\n  B --> C{Is it a good fit?}\n  C -->|Yes| D[Quote within 48 hours]\n  C -->|No| E[Refer to a partner]\n  D --> F[Kickoff and mood board]\n  F --> G[Draft and feedback]\n  G --> H[Launch]\n  H --> I[Maintenance contract]'],
    ['Q1 content plan', 'flowchart TD\n  J[January: website review offer] --> F[February: Google profile webinar]\n  F --> M[March: customer story series]\n  M --> R[Review inquiries by channel]'],
  ],
  physio: [['New patient journey', 'flowchart LR\n  A[Online booking] --> B[SMS reminder]\n  B --> C[60-minute initial assessment]\n  C --> D{Prescription available?}\n  D -->|Yes| E[Schedule six therapy sessions]\n  D -->|No| F[Self-pay option]\n  E --> G[Follow-up consultation]\n  G --> H[Request a review]']],
  craft: [['Solar project workflow', 'flowchart LR\n  A[Inquiry] --> B[On-site visit]\n  B --> C[Quote]\n  C --> D{Project approved?}\n  D -->|Yes| E[Order materials]\n  E --> F[Two-day installation]\n  F --> G[Utility registration]\n  G --> H[Commissioning and handover]\n  D -->|No| I[Follow up in 14 days]']],
  coach: [['Masterclass funnel', 'flowchart LR\n  A[Instagram reel] --> B[Masterclass landing page]\n  B --> C[Registration]\n  C --> D[Live webinar]\n  D --> E{Offer accepted?}\n  E -->|Yes| F[Fit in 30 Days]\n  E -->|No| G[Five-day email series]\n  F --> H[Community and 1:1 upsell]']],
  saas: [
    ['ShiftWorks 2.0 roadmap', 'flowchart TD\n  Q4[Q4: shift groups] --> Q1[Q1: payroll integration]\n  Q1 --> Q2[Q2: shift swap app]\n  Q2 --> Q3[Q3: AI schedule suggestions]'],
    ['Trial customer journey', 'flowchart LR\n  A[Waitlist] --> B[14-day trial]\n  B --> C[Onboarding emails]\n  C --> D[Day 4 check-in call]\n  D --> E{Plan selected?}\n  E -->|Yes| F[Customer]\n  E -->|No| G[Feedback survey]'],
  ],
  shop: [['Coffee bean journey', 'flowchart LR\n  A[Green coffee import] --> B[Thursday roast day]\n  B --> C[Pack and label]\n  C --> D{Sales channel}\n  D --> E[Shop]\n  D --> F[Online store]\n  D --> G[Cafe wholesale]\n  F --> H[Ship with DHL]']],
};

export async function seedCanvas(k: Kit) {
  for (const [i, [name, mermaid]] of (BOARDS[k.plan.key] ?? []).entries()) {
    const b = await k.call('POST', '/api/canvas', { name, description: 'Demo board—freely editable', mermaid });
    if (b?.id && i === 0) await k.call('POST', `/api/canvas/${b.id}/comments`, { body: 'Looks good—let’s automate the review step, too.' });
  }
  if (k.plan.key === 'agency') await k.call('POST', '/api/canvas', { name: 'SWOT Northern Lights Digital 2027', template: 'swot' });
}

// --- affiliates: clicks, referrals, commissions and a payout ------------------------------------------------------------------------------

export async function seedAffiliateDepth(k: Kit) {
  if (k.plan.key !== 'coach') return;
  const db = k.app.db;
  const affs = db.all<{ id: string; program_id: string }>('SELECT id, program_id FROM affiliates WHERE location_id = ? ORDER BY rowid', k.L);
  if (!affs.length) return;
  await k.step('affiliate history', () =>
    db.tx(() => {
      for (const [ai, a] of affs.entries()) {
        for (let d = 0; d < 60; d++) for (let n = 0; n < (ai === 0 ? 4 : 2) + (d % 3); n++) db.insert('affiliate_clicks', { id: id(), location_id: k.L, affiliate_id: a.id, visitor_id: token(8), ip_hash: '', landing: '/masterclass', referrer: ai === 0 ? 'instagram.com' : 'podcast', counted: 1, reason: '', created_at: iso(todayMs(k) - d * DAY - int(k, 0, 600) * 60e3) });
        for (let r = 0; r < (ai === 0 ? 9 : 5); r++) {
          const c = k.contact(30 + ai * 10 + r);
          const at = todayMs(k) - (3 + r * 9) * DAY;
          db.run('INSERT OR IGNORE INTO affiliate_referrals (location_id, contact_id, affiliate_id, program_id, touch_at, created_at) VALUES (?, ?, ?, ?, ?, ?)', k.L, c.id, a.id, a.program_id, iso(at), iso(at));
          const paid = r >= 4;
          db.insert('affiliate_commissions', { id: id(), location_id: k.L, program_id: a.program_id, affiliate_id: a.id, contact_id: c.id, invoice_id: `demo-${a.id}-${r}`, kind: 'sale', base_cents: 14900, amount_cents: 3725, currency: 'EUR', status: paid ? 'paid' : r < 2 ? 'pending' : 'approved', note: 'Fit in 30 Tagen', created_at: iso(at), approved_at: r < 2 ? null : iso(at + 14 * DAY), paid_at: paid ? iso(at + 30 * DAY) : null });
        }
      }
    }),
  );
}

// --- after the history is dated: credit notes, bookkeeping with a year of costs --------------------------------------------------------------

/** Running costs per business: account (SKR03), text, monthly gross in euros (0 = part of the variable budget), tax code, every n months, day of month. */
type Cost = [account: string, text: string, euros: number, tax: string, every: number, day: number];
const COSTS: Record<string, { ratio: number; fixed: Cost[]; variable: [account: string, text: string, weight: number, tax: string][] }> = {
  agency: { ratio: 0.7, fixed: [['4210', 'Office rent, Lindenallee', 1428, 'vst19', 1, 3], ['4240', 'Office electricity', 96, 'vst19', 1, 15], ['4920', 'Phone and internet', 71.4, 'vst19', 1, 8], ['4806', 'Software subscriptions (design, hosting)', 345.1, 'vst19', 1, 1], ['4360', 'Business liability insurance', 61.2, 'none', 1, 1], ['4955', 'Tax advisor', 297.5, 'vst19', 3, 20], ['4970', 'Bank account fees', 14.9, 'none', 1, 30]], variable: [['4120', 'Salaries', 0.78, 'none'], ['4930', 'Office supplies', 0.02, 'vst19'], ['4650', 'Client meeting expenses', 0.02, 'vst19'], ['4610', 'Google Ads (in-house)', 0.06, 'vst19']] },
  physio: { ratio: 0.74, fixed: [['4210', 'Clinic rent, Sonnenweg', 2380, 'none', 1, 3], ['4240', 'Electricity and heating', 214, 'vst19', 1, 15], ['4920', 'Phone and internet', 59.9, 'vst19', 1, 8], ['4806', 'Clinic software', 119, 'vst19', 1, 1], ['4360', 'Professional liability insurance', 48.5, 'none', 1, 1], ['4955', 'Tax advisor', 238, 'vst19', 3, 20], ['4970', 'Bank and card terminal fees', 39.5, 'none', 1, 30]], variable: [['4120', 'Salaries', 0.82, 'none'], ['4930', 'Clinic supplies (tape, oils, bands)', 0.06, 'vst19'], ['4610', 'Marketing', 0.03, 'vst19']] },
  craft: { ratio: 0.8, fixed: [['4210', 'Workshop and warehouse rent', 1785, 'vst19', 1, 3], ['4240', 'Workshop electricity', 248, 'vst19', 1, 15], ['4920', 'Mobile and internet', 129, 'vst19', 1, 8], ['4806', 'Trade business software', 89, 'vst19', 1, 1], ['4360', 'Business and vehicle insurance', 312, 'none', 1, 1], ['4955', 'Tax advisor', 357, 'vst19', 3, 20], ['4970', 'Bank account fees', 19.9, 'none', 1, 30]], variable: [['3400', 'Wholesale materials', 0.55, 'vst19'], ['4120', 'Salaries', 0.36, 'none'], ['4530', 'Van diesel', 0.05, 'vst19']] },
  coach: { ratio: 0.58, fixed: [['4210', 'Studio rental (filming days)', 595, 'vst19', 1, 3], ['4920', 'Phone and internet', 49.9, 'vst19', 1, 8], ['4806', 'Software (video, email, courses)', 214.2, 'vst19', 1, 1], ['4955', 'Tax advisor', 178.5, 'vst19', 3, 20], ['4970', 'Bank account fees', 9.9, 'none', 1, 30]], variable: [['4610', 'Instagram ads', 0.45, 'vst19'], ['4120', 'Salaries', 0.45, 'none'], ['4930', 'Equipment and office supplies', 0.1, 'vst19']] },
  saas: { ratio: 0.96, fixed: [['4210', 'Coworking office', 1190, 'vst19', 1, 3], ['4806', 'Servers and cloud hosting', 642.6, 'vst19', 1, 1], ['4920', 'Phone and internet', 59.9, 'vst19', 1, 8], ['4360', 'Cyber and liability insurance', 98, 'none', 1, 1], ['4955', 'Tax advisor and payroll', 476, 'vst19', 1, 20], ['4970', 'Bank account fees', 19.9, 'none', 1, 30]], variable: [['4120', 'Salaries', 0.85, 'none'], ['4610', 'Advertising and trade shows', 0.1, 'vst19'], ['4650', 'Client entertainment', 0.05, 'vst19']] },
  shop: { ratio: 0.79, fixed: [['4210', 'Shop and roastery rent', 1650, 'none', 1, 3], ['4240', 'Roaster gas and electricity', 386, 'vst19', 1, 15], ['4920', 'Phone and internet', 44.9, 'vst19', 1, 8], ['4806', 'Point-of-sale and online store', 79, 'vst19', 1, 1], ['4360', 'Insurance', 87, 'none', 1, 1], ['4955', 'Tax advisor', 214, 'vst19', 3, 20], ['4910', 'DHL postage', 0, 'vst19', 1, 28]], variable: [['3300', 'Green coffee purchases', 0.6, 'vst7'], ['4120', 'Salaries', 0.32, 'none'], ['4930', 'Packaging', 0.08, 'vst19']] },
};

/** A few credit notes on paid invoices (goodwill, a returned item) – before the bookkeeping, so they are booked too. */
export async function seedCreditNotes(k: Kit) {
  const db = k.app.db;
  const paid = db.all<any>(`SELECT id, items FROM invoices WHERE location_id = ? AND kind = 'invoice' AND status = 'paid' ORDER BY issued_at DESC LIMIT 12`, k.L);
  const reasons = ['Goodwill refund for rescheduled appointment', 'Discount applied after purchase', 'Returned item'];
  for (const [i, inv] of paid.filter((_, j) => j % 5 === 2).slice(0, 2).entries()) {
    const items = JSON.parse(inv.items || '[]');
    const first = items[0];
    if (!first) continue;
    const part = Math.max(100, Math.round(first.price_cents * (i === 0 ? 0.1 : 1)));
    await k.call('POST', `/api/invoices/${inv.id}/credit-note`, { items: [{ name: `${first.name}${i === 0 ? ' – 10% discount' : ''}`, qty: 1, price_cents: part, tax_rate: first.tax_rate ?? 19 }], reason: reasons[(i + k.plan.key.length) % reasons.length] });
  }
}

export async function seedBookkeeping(k: Kit) {
  const spec = COSTS[k.plan.key];
  if (!spec) return;
  const db = k.app.db;
  const setup = await k.call('POST', '/api/accounting/setup', { standard: 'skr03', vat_mode: 'regular' });
  if (!setup?.ok) return;
  await k.step('autopost', () => {
    for (let round = 0; round < 40; round++) {
      const r = syncInvoices(k.app, k.L, { limit: 500 });
      if (r.errors.length) throw new Error(r.errors[0]);
      if (!r.posted && !r.payments && !r.cancelled) break;
    }
  });
  // a year of running costs: about `ratio` of what came in, fixed costs at most 45 % of it, the rest variable
  const revenue = Number(db.get<{ n: number }>(`SELECT COALESCE(SUM(total_cents), 0) n FROM invoices WHERE location_id = ? AND kind = 'invoice' AND status = 'paid' AND paid_at >= ?`, k.L, iso(k.nowMs - 365 * DAY))?.n ?? 0);
  const target = revenue * spec.ratio;
  const fixedYear = spec.fixed.reduce((n, [, , euros, , every]) => n + euros * 100 * (12 / every), 0);
  const f = fixedYear ? Math.min(1, (0.45 * target) / fixedYear) : 1;
  const monthly = Math.max(0, target - fixedYear * f) / 12;
  const entries: { date: string; text: string; account: string; cents: number; tax: string }[] = [];
  const base = new Date(k.nowMs);
  for (let m = 11; m >= 0; m--) {
    const month = new Date(base.getFullYear(), base.getMonth() - m, 1);
    const at = (day: number) => {
      const d = new Date(month.getFullYear(), month.getMonth(), Math.min(day, 28), 12);
      return d.getTime() <= k.nowMs - DAY ? d.toISOString().slice(0, 10) : null;
    };
    const label = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    for (const [account, text, euros, tax, every, day] of spec.fixed) {
      if ((11 - m) % every) continue;
      const date = at(day);
      const cents = euros ? (f < 1 ? Math.round(euros * f) * 100 : Math.round(euros * 100)) : Math.round(monthly * 0.04 * (0.85 + k.aux() * 0.3));
      if (date && cents > 0) entries.push({ date, text: `${text} ${label}`, account, cents, tax });
    }
    for (const [vi, [account, text, weight, tax]] of spec.variable.entries()) {
      const date = at(account === '4120' ? 28 : 6 + vi * 5);
      const cents = Math.round(monthly * weight * (account === '4120' ? 1 : 0.8 + k.aux() * 0.4));
      if (date && cents > 0) entries.push({ date, text: `${text} ${label}`, account, cents, tax });
    }
  }
  entries.sort((a, b) => a.date.localeCompare(b.date));
  await k.step('running costs', () =>
    db.tx(() => {
      for (const [i, e] of entries.entries())
        postEntry(k.app, k.L, {
          date: e.date, doc_date: e.date, due_date: null, text: e.text, doc_ref: `ER-${e.date.slice(0, 7).replace('-', '')}-${String(i + 1).padStart(3, '0')}`, source: 'manual',
          postings: [{ debit: e.account, credit: '1200', amount_cents: e.cents, tax_code: e.tax as any, text: e.text }], party_name: '', contact_id: null, user_id: k.me.id, actor: k.me.name,
        });
    }),
  );
}
