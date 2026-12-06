import { describe, expect, it } from 'vitest';
import { computeValues, interpolate, reachedFields } from '../server/services/form-logic.js';
import { renderForm } from '../server/services/form-render.js';
import { templateById } from '../server/services/form-templates.js';
import { STARTERS as EMAIL_STARTERS } from '../server/services/email-starters.js';
import { TEMPLATES as EMAIL_GALLERY, preview as previewEmail } from '../server/services/mk-gallery.js';
import type { Block } from '../server/services/site-blocks.js';
import { FUNNEL_TEMPLATES } from '../server/services/site-templates-funnels.js';
import { wireBlocks } from '../server/services/site-templates.js';

describe('English starter templates', () => {
  it('keeps the email-builder starter copy in English', () => {
    const copy = JSON.stringify(EMAIL_STARTERS.map(({ key: _key, build, ...starter }) => ({ ...starter, design: build() })));
    expect(copy).not.toMatch(/[äöüß]/i);
    expect(copy).not.toMatch(/\b(?:Hallo|Willkommen|Beitrag|Weiterlesen|Jetzt|Wo|Bitte|Viele Grüße|Frage)\b/i);
  });

  it('keeps campaign gallery names and rendered previews in English', () => {
    for (const template of EMAIL_GALLERY) {
      const copy = `${template.name}\n${template.description}\n${template.subject}\n${template.preheader}\n${previewEmail(template.build()).text}`;
      expect(copy, template.name).not.toMatch(/[äöüß]/i);
      expect(copy, template.name).not.toMatch(/\b(?:Hallo|Willkommen|Beitrag|Weiterlesen|Jetzt|Wo|Bitte|Viele Grüße|Frage|Kunde|Danke|Siehe)\b/i);
    }
  });

  it('renders the contact form in English with the same submission fields', () => {
    const contact = templateById('kontakt')!;
    const html = renderForm({ id: 'contact-test', fields: contact.fields, settings: contact.settings });
    expect(contact.fields.map(({ name }) => name)).toEqual(['first_name', 'last_name', 'email', 'phone', 'message', 'consent']);
    expect(html).toContain('First name');
    expect(html).toContain('Send message');
    expect(html).toContain('privacy policy');
  });

  it('uses English lead options without changing scoring, jumps, or merge fields', () => {
    const lead = templateById('lead-qualifizierung')!;
    const answers = { team: 'Only me', budget: 'No budget' };
    const reached = reachedFields(lead.fields, lead.mode, answers).map(({ name }) => name);
    expect(reached).toContain('first_name');
    expect(reached).not.toContain('start');
    expect(computeValues(lead.fields, lead.settings, { budget: '€1,000 to €5,000' }).values.score).toBe(2);
    const result = lead.settings.endings![0];
    expect(result.tag).toBe('lead:heiss');
    expect(interpolate(result.text, { score: 10 })).toContain('10 out of 12 points');
  });

  it('keeps the ceiling surcharge when visitors choose the English option', () => {
    const painting = templateById('preisrechner-maler')!;
    const measurements = { flaeche: '85', fenster: '4' };
    expect(computeValues(painting.fields, painting.settings, { ...measurements, decke: 'Yes' }).values.richtpreis).toBe(1545);
    expect(computeValues(painting.fields, painting.settings, { ...measurements, decke: 'No' }).values.richtpreis).toBe(1120);
  });

  it('wires an English webinar page while preserving its route and dynamic inputs', () => {
    const webinar = FUNNEL_TEMPLATES.find(({ id }) => id === 'webinar')!;
    const registration = webinar.pages.find(({ slug }) => slug === 'anmeldung')!;
    expect(registration.name).toBe('Registration');
    expect(webinar.thanks).toBe('bestaetigung');
    const wired = JSON.stringify(wireBlocks(registration.blocks as Block[], {
      firma: 'Example Studio', form_id: 'registration-form', calendar_slug: '', product_id: 'example-product',
      collections: new Map(), pages: new Map(), now: new Date('2026-07-04T12:00:00.000Z'),
    }));
    expect(wired).toContain('Reserve your spot');
    expect(wired).toContain('"form_id":"registration-form"');
    expect(wired).toContain('2026-07-11T17:00:00.000Z');
    expect(wired).not.toContain('{{in7days}}');
  });
});
