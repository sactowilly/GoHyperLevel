import { describe, expect, it } from 'vitest';
import type { App } from '../server/core/app.js';
import type { Block } from '../server/services/site-blocks.js';
import { cleanBlocks } from '../server/services/site-layout.js';
import { renderPage } from '../server/services/site-render.js';
import type { SiteTemplate } from '../server/services/site-templates-kit.js';
import { SITE_TEMPLATES } from '../server/services/site-templates-sites.js';
import { CATEGORY_LABELS, settingsOf, templateMeta, wireBlocks } from '../server/services/site-templates.js';

const wiring = (template: SiteTemplate) => ({
  firma: 'Example Studio', form_id: 'form-id', calendar_slug: 'calendar-slug', product_id: 'product-id',
  collections: new Map((template.collections ?? []).map(({ preset }) => [preset, `collection-${preset}`])),
  pages: new Map(template.pages.map(({ slug }) => [slug, `page-${slug}`])),
  now: new Date('2026-07-04T12:00:00.000Z'),
});

describe('English starter websites', () => {
  it('renders English coaching copy and links to the existing booking route', () => {
    const template = SITE_TEMPLATES.find(({ id }) => id === 'coach')!;
    const w = wiring(template);
    const pages = template.pages.map((page) => ({ ...page, id: w.pages.get(page.slug) }));
    const home = pages.find(({ slug }) => slug === 'home')!;
    const page = { ...home, blocks: cleanBlocks(wireBlocks(home.blocks as Block[], w)) };
    const app = { baseUrl: () => 'https://example.test', services: {} } as App;
    const html = renderPage(app, { slug: 'coaching', settings: settingsOf(template, w) }, page, true, { pages });
    expect(CATEGORY_LABELS[template.category]).toBe('Services');
    expect(html).toContain('Clarity for your next step');
    expect(html).toContain('Book a discovery call');
    expect(html).toContain('href="https://example.test/p/coaching/termin"');
    expect(html).toContain('© Example Studio');
  });

  it('applies the career page to an existing jobs collection with English labels', () => {
    const template = SITE_TEMPLATES.find(({ id }) => id === 'karriere')!;
    const page = template.pages.find(({ slug }) => slug === 'stellen')!;
    const w = wiring(template);
    expect(page.name).toBe('Open positions');
    expect(template.collections).toEqual([{ preset: 'jobs', slug: 'stellenangebote', samples: true }]);
    const blocks = JSON.stringify(wireBlocks(page.blocks as Block[], w));
    expect(blocks).toContain('"collection_id":"collection-jobs"');
    expect(blocks).toContain('Open positions');
  });

  it('keeps every website page and its links valid after applying the template', () => {
    for (const template of SITE_TEMPLATES) {
      const w = wiring(template);
      const pageIds = new Set(w.pages.values());
      expect(CATEGORY_LABELS[template.category], template.id).toBeTruthy();
      expect(templateMeta(template).category_label, template.id).toBe(CATEGORY_LABELS[template.category]);
      expect(pageIds.size, template.id).toBe(template.pages.length);
      for (const page of template.pages) {
        const blocks = wireBlocks(page.blocks as Block[], w);
        expect(cleanBlocks(blocks).length, `${template.id}/${page.slug}`).toBeGreaterThan(0);
        const json = JSON.stringify(blocks);
        for (const [, link] of json.matchAll(/page:([a-z0-9-]+)/g)) expect(pageIds.has(link), `${template.id}/${page.slug}/${link}`).toBe(true);
        expect(json).not.toMatch(/\{\{(?:firma|in7days|in30days)\}\}/);
      }
    }
  });
});
