import { describe, expect, it } from 'vitest';
import { CATEGORIES, CATEGORY_LABELS, formSpec, templateMeta, TEMPLATES } from '../server/services/site-templates.js';
import { legalPages } from '../server/services/site-templates-kit.js';

describe('English site template defaults', () => {
  it('labels categories in English while preserving their existing identifiers', () => {
    expect(CATEGORIES).toContain('Dienstleistung');
    expect(CATEGORY_LABELS.Dienstleistung).toBe('Services');
    for (const template of TEMPLATES) {
      expect(templateMeta(template).category).toBe(template.category);
      expect(templateMeta(template).category_label).toBe(CATEGORY_LABELS[template.category]);
    }
  });

  it('creates English contact and registration forms without renaming fields or user content', () => {
    const contact = formSpec('contact', 'Müller');
    expect(contact.name).toBe('Müller – Contact');
    expect(contact.settings).toMatchObject({ submit_text: 'Send message', thank_you: 'Thank you! We will be in touch soon.' });
    expect(contact.fields.find(f => f.id === 'f1')).toMatchObject({ name: 'first_name', label: 'First name' });
    expect(contact.fields.find(f => f.id === 'f9')).toMatchObject({ name: 'consent', label: 'I agree to the processing of my data under the privacy policy.' });
    expect(formSpec('registration', 'Example').settings.submit_text).toBe('Register for free');
    expect(formSpec('optin', 'Example').settings.submit_text).toBe('Get free access');
    expect(formSpec('application', 'Example').settings.submit_text).toBe('Submit application');
  });

  it('keeps legal page slugs compatible while showing English placeholder text', () => {
    const pages = legalPages(true);
    expect(pages.map(p => p.slug)).toEqual(['impressum', 'datenschutz', 'widerruf']);
    expect(pages.map(p => p.name)).toEqual(['Legal notice', 'Privacy policy', 'Cancellation rights']);
    expect(JSON.stringify(pages)).not.toMatch(/Angaben gemäß|Datenschutzerklärung|Widerrufsbelehrung|Hier deine/);
  });
});
