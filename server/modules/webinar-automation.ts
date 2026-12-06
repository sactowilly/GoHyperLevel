import type { Module } from '../core/app.js';
import { HttpError } from '../core/http.js';
import { registerActions, registerTriggers, type ActionDef, type FieldDef, type TriggerMeta } from '../services/wfx-kit.js';
import { registerContact } from '../services/webinar-register.js';
import { attributePurchase } from '../services/webinar-track.js';
import { getWebinar, linksOf, whenText, webinarTz } from '../services/webinar-store.js';

/**
 * Webinars in the automations: six triggers, the action "Kontakt für Webinar anmelden", forms that register their senders,
 * the link between a purchase and the webinar that led to it, and the background job (reminders, end-of-session booking).
 * The events themselves are emitted where things happen (services/webinar-register.ts, webinar-track.ts) with the data
 * `contactId`, `webinarId`, `webinar {id, title, slug}`, `registrationId`, `session {start, end, kind}`, `join_url`,
 * `replay_url` – plus `percent` / `watched_s` / `left_at` (watched_percent), `offer` (cta_clicked), `offset_s` (attended).
 */

const WEBINAR: FieldDef = { key: 'webinar_id', label: 'Webinar', type: 'webinar', help: 'Leave blank for any webinar' };

const sample = {
  webinarId: 'w1',
  webinar: { id: 'w1', title: 'Get more customers with automated webinars', slug: 'more-customers' },
  registrationId: 'r1',
  session: { start: '2026-11-05T18:00:00.000Z', end: '2026-11-05T19:00:00.000Z', kind: 'fixed' },
  join_url: 'https://example.com/w/mehr-kunden/watch?t=r1.signatur',
  replay_url: 'https://example.com/w/mehr-kunden/replay?t=r1.signatur',
};

export const WEBINAR_TRIGGERS: TriggerMeta[] = [
  { type: 'webinar.registered', label: "Registered for webinar", category: 'marketing', summary: 'Someone registers for a webinar through its registration page, a form, a workflow, or a team member.', doc: 'Runs once for each new registration per contact and session. Available values include {{event.webinar.title}}, {{event.session.start}}, {{event.join_url}} (the personal room link), and {{event.replay_url}}. The webinar sends the confirmation with a calendar file and any reminders (under “Reminders”). Use this trigger to add a tag, create a task, or start a welcome workflow.', fields: [WEBINAR], sample, keywords: 'webinar anmeldung registriert termin' },
  { type: 'webinar.attended', label: "Attended webinar", category: 'marketing', summary: 'A registrant enters the room while the webinar is live.', doc: 'Counts only after the video starts; entering the waiting room does not count. Fires once per registration. {{event.offset_s}} is the second of the video when the person joined; late arrivals start at the current position.', fields: [WEBINAR], sample: { ...sample, offset_s: 0 }, keywords: 'webinar teilgenommen erschienen anwesend' },
  { type: 'webinar.missed', label: "Missed webinar", category: 'marketing', summary: 'A registrant did not join the session.', doc: 'Runs once per registration shortly after the session ends (about five minutes later). {{event.replay_url}} links directly to the recording, which is useful for a follow-up email.', fields: [WEBINAR], sample, keywords: 'webinar verpasst nicht erschienen aufzeichnung' },
  { type: 'webinar.watched_percent', label: "Webinar watched (share)", category: 'marketing', summary: 'After the session, shows how much each attendee watched; filter by a minimum percentage.', doc: 'Runs shortly after the session for each attendee. {{event.percent}} is the percentage watched (0–100), {{event.watched_s}} is the number of seconds watched, and {{event.left_at}} is when the person left. Filter with “At least …% watched,” for example 50% for interested attendees and 90% for the offer.', fields: [WEBINAR, { key: 'min_percent', label: 'At least … percent watched', type: 'number', default: 50, help: '0 = everyone who joined the room' }], sample: { ...sample, percent: 72, watched_s: 2592, left_at: '2026-11-05T18:43:12.000Z' }, keywords: 'webinar prozent angesehen sehdauer watch' },
  { type: 'webinar.cta_clicked', label: "Webinar offer clicked", category: 'marketing', summary: 'Someone clicks the offer button in the webinar room.', doc: 'Runs on the first click per registration (all clicks are included in analytics). {{event.offer.title}} and {{event.offer.url}} identify the offer. A later purchase is attributed to the webinar when the offer is a product.', fields: [WEBINAR], sample: { ...sample, offer: { title: 'Get 20% off the webinar', url: 'https://example.com/buy/course' } }, keywords: 'webinar angebot cta button klick' },
  { type: 'webinar.replay_watched', label: "Webinar replay watched", category: 'marketing', summary: 'Someone watches the webinar recording.', doc: 'Runs once per registration when playback starts. {{event.percent}} is the position in the video at the first playback signal.', fields: [WEBINAR], sample: { ...sample, percent: 0 }, keywords: 'webinar replay aufzeichnung angesehen' },
];

type Filter = (c: Record<string, any>, d: Record<string, any>) => boolean;
const same: Filter = (c, d) => !c.webinar_id || c.webinar_id === d.webinarId;

export const webinarAutomationModule: Module = {
  name: 'webinar-automation',
  register(app) {
    const { db } = app;
    registerTriggers(app, WEBINAR_TRIGGERS);
    app.services.workflowTriggerFilters = {
      ...(app.services.workflowTriggerFilters ?? {}),
      'webinar.registered': same,
      'webinar.attended': same,
      'webinar.missed': same,
      'webinar.cta_clicked': same,
      'webinar.replay_watched': same,
      'webinar.watched_percent': ((c, d) => same(c, d) && Number(d.percent ?? 0) >= Number(c.min_percent ?? 0)) as Filter,
    };

    const register: ActionDef = {
      meta: {
        type: 'webinar_register',
        label: "Register contact for webinar",
        category: 'content',
        icon: 'webinar',
        summary: 'Register the contact for the next available webinar session and send the confirmation and reminders.',
        doc: 'The contact needs an email address. They receive a confirmation with a calendar file and personal link, plus any reminders configured for the webinar. “Start now” creates an on-demand session starting immediately, if the webinar supports it. Duplicate registrations are ignored. The join link and session time are available as {{var.webinar_join_url}} and {{var.webinar_session}}.',
        fields: [
          { ...WEBINAR, help: 'Only published webinars', required: true },
          { key: 'session', label: 'Session', type: 'select', options: [['next', 'Next available session'], ['ondemand', 'Start now (create an on-demand session)']], default: 'next' },
          { key: 'silent', label: 'Do not send confirmation email', type: 'bool' },
        ],
        provides: ['var.webinar_join_url', 'var.webinar_session'],
        keywords: 'webinar anmelden registrieren termin einladen',
        needs: 'A published webinar (Marketing → Webinars)',
        sample: { webinar_id: '', session: 'next' },
      },
      run: async (run, step) => {
        const id = String(step.webinar_id ?? '').trim();
        if (!id) throw new Error("Please choose a webinar");
        const w = getWebinar(app, { id }, run.location_id);
        if (!w) throw new Error("The webinar does not exist in this sub-account");
        try {
          const r = registerContact(app, w, { contact_id: run.contact_id, session: step.session === 'ondemand' ? 'ondemand' : '', source: 'workflow', silent: step.silent === true || step.silent === 'true' });
          app.services.audit?.({ action: 'webinars.registrations.create', actor: "workflow", locationId: run.location_id, entityId: r.registration.id, summary: `${w.title}: ${r.contact.email}` });
          const join = linksOf(app, w, r.registration.id).join_url;
          return { result: `${r.created ? 'Registered' : 'Already registered'}: “${w.title}”, ${whenText(r.session.start, webinarTz(app, w))}`, vars: { webinar_join_url: join, webinar_session: r.session.start } };
        } catch (e) {
          // A full or missing session is a message for the run log, not a crash.
          if (e instanceof HttpError) throw new Error(e.message);
          throw e;
        }
      },
    };
    registerActions(app, [register]);

    // Forms that register their senders (Anmeldung → „Formulare, die anmelden“): the next free session.
    app.events.on('form.submitted', (e) => {
      const formId = e.data.formId;
      const contactId = e.data.contactId;
      if (!formId || !contactId) return;
      const list = db.all<{ id: string }>(
        `SELECT id FROM webinars WHERE location_id = ? AND status = 'published' AND EXISTS (SELECT 1 FROM json_each(json_extract(settings, '$.registration.form_ids')) WHERE value = ?)`,
        e.locationId,
        formId,
      );
      for (const row of list) {
        const w = getWebinar(app, { id: row.id }, e.locationId);
        if (!w) continue;
        try {
          registerContact(app, w, { contact_id: contactId, source: 'form', consent: true });
        } catch (err) {
          console.warn(`[webinar] form ${formId} → ${w.slug}:`, (err as Error).message);
        }
      }
    });

    // A purchase of the offer's product by somebody who clicked the offer belongs to the webinar.
    app.events.on('product.purchased', (e) => {
      attributePurchase(app, e.locationId, { contactId: e.data.contactId, productId: e.data.productId, amount_cents: e.data.amount_cents });
    });

    // Reminders and the end-of-session bookkeeping; uploads without a row are swept once a day.
    let swept = 0;
    app.onTick(async () => {
      await app.services.webinars.tick();
      if (Date.now() - swept > 86_400_000) {
        swept = Date.now();
        app.services.webinars.sweep();
      }
    });
  },
};
