/**
 * The emails of the "Software & SaaS company (HQ)" template (server/services/hq-template.ts): friendly and honest –
 * no fake scarcity, no invented numbers. Plain text with merge fields; the workflows send the same texts the templates hold,
 * so editing one place is enough to start with. `{{location.name}}` is the company's name in the sub-account.
 */

export interface HqMail {
  name: string;
  subject: string;
  body: string;
}

const sign = '\n\nBest regards,\n{{location.name}}';

export const HQ_MAILS = {
  waitlistWelcome: {
    name: 'Waitlist 1 – Welcome',
    subject: 'You are on the waitlist 🎉',
    body: `Hello {{contact.first_name|}},

Thank you for confirming your signup. You are now on the HyperLevel Cloud waitlist.

Here is what to expect:
- We invite people in waves so we can provide good support to everyone.
- You will receive about one email a week from us, no more.
- HyperLevel is open source (AGPL). You can also self-host it at any time, free of charge.

One request: reply to this email and tell me which tool you use today and what frustrates you most about it. I read every reply myself.${sign}`,
  },
  waitlistWhy: {
    name: 'Waitlist 2 – Why we are building this',
    subject: 'Why we are building HyperLevel',
    body: `Hello {{contact.first_name|}},

Many small businesses pay for five different subscriptions for CRM, newsletters, appointments, invoices, and help desk software, and none of them share data with the others.

HyperLevel brings everything into one interface, hosted in Germany or on your own server. We use it to run our own company; every email you receive from us comes from HyperLevel.

We will be honest about what we cannot do yet. Our roadmap is public, and requests from the waitlist get priority.${sign}`,
  },
  waitlistInvite: {
    name: 'Waitlist 3 – Invitation',
    subject: 'Your access to HyperLevel Cloud is ready',
    body: `Hello {{contact.first_name|}},

It is time: you can now try HyperLevel Cloud free for 14 days. No credit card and no automatic contract; you decide what to do after the trial.

Plans (per month):
- Solo: 49,99 €
- Team & Company: 99,99 €
- Agency: 199 €
Self-hosting remains free.

If you have questions, just reply to this email.${sign}`,
  },
  trialDay0: {
    name: 'Trial day 0 – Get started',
    subject: 'Welcome – get started in 10 minutes',
    body: `Hello {{contact.first_name|}},

Thanks for trying HyperLevel! Start with these three steps:
1. Add your company details and logo (Settings → Company).
2. Import your contacts from a CSV file or directly from HighLevel/HubSpot (Migration).
3. Create a pipeline or use one of our templates.

The Academy has a guided tour for each step, right in the app.${sign}`,
  },
  trialDay1: {
    name: 'Trial day 1 – First automation',
    subject: 'Your first automation (takes 5 minutes)',
    body: `Hello {{contact.first_name|}},

Here is a small step with a big impact: let HyperLevel automatically welcome new inquiries.

Automations → New workflow → Trigger "Form submitted" → Action "Send email". Done.

Tip: test it with a dry run before activating it so nothing is sent to real customers.${sign}`,
  },
  trialDay3: {
    name: 'Trial day 3 – Migration',
    subject: 'Are you moving from HighLevel or HubSpot?',
    body: `Hello {{contact.first_name|}},

Migration is often the biggest task. That is why there is a Migration section: it imports contacts, pipelines, appointments, and more from HighLevel, HubSpot, and other tools, with preview and undo.

If something does not look right, write to us. We can help with the migration, including by screen sharing.${sign}`,
  },
  trialDay7: {
    name: 'Trial day 7 – Halfway point',
    subject: 'Halfway through: how is it going?',
    body: `Hello {{contact.first_name|}},

One week has passed. Honestly, does HyperLevel work for your company, or is something missing?

Reply with one sentence, even if it is critical. If you like, we can have a 15-minute call and set up anything that is still getting in the way.${sign}`,
  },
  trialDay12: {
    name: 'Trial day 12 – Final days',
    subject: 'Two days left in your trial',
    body: `Hello {{contact.first_name|}},

Your trial ends in two days. Nothing happens automatically; you decide:
- Continue with Cloud: Solo €49.99, Team & Company €99.99, or Agency €199 per month.
- Self-host for free and take your data with you.
- Or pause: you can export your data at any time beforehand.

Questions? Just reply.${sign}`,
  },
  trialOffer: {
    name: 'Trial ending – Offer',
    subject: 'Your trial is ending soon – our offer',
    body: `Hello {{contact.first_name|}},

Your trial ends in three days. If you switch to a Cloud plan now, we will set up your pipeline and first automation with you in a 30-minute call at no extra charge.

No pressure: if HyperLevel is not a fit, please tell us. That helps us more than any review.${sign}`,
  },
  churnSorry: {
    name: 'Cancellation – Thank you and one question',
    subject: 'Sorry to see you go – one quick question',
    body: `Hello {{contact.first_name|}},

We received your cancellation. Thank you for trying HyperLevel.

May we ask why you are leaving? One line is enough. We read every reply and use the feedback to make real changes.

You can export your data under Settings until your subscription ends. Self-hosting remains free if you prefer.${sign}`,
  },
  winback: {
    name: 'Win-back – What has changed',
    subject: 'What has changed since you left',
    body: `Hello {{contact.first_name|}},

You left HyperLevel a few weeks ago. Since then, we have made several improvements, including thanks to feedback like yours.

If you would like to take another look, reply to this email and we will give you 14 days free. If not, that is completely fine; we will not contact you again.${sign}`,
  },
  supportReceived: {
    name: 'Support – Request received',
    subject: 'We received your request',
    body: `Hello {{contact.first_name|}},

Thank you for your message. We received it as a support ticket. On business days, we usually respond within 8 business hours and faster for urgent issues.

You can also find many answers in the Help Center (Cloud vs. self-hosting, pricing, migration, and privacy).${sign}`,
  },
  featureThanks: {
    name: 'Feature request – Thank you',
    subject: 'Thank you for your suggestion',
    body: `Hello {{contact.first_name|}},

Thank you for your suggestion! It is now on our roadmap. Each week, we review what people need most and will let you know if there is an update on your request.

To be honest, we cannot build every request, but we read them all.${sign}`,
  },
} satisfies Record<string, HqMail>;

export type HqMailKey = keyof typeof HQ_MAILS;
