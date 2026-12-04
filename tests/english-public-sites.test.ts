import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp } from './helpers.js';
import { langOf } from '../server/services/site-render.js';
import { cleanLanguages } from '../server/services/site-settings.js';

describe('English public site defaults', () => {
  it('defaults to English, handles invalid defaults and preserves explicit site language settings', () => {
    expect(langOf({}, {})).toBe('en');
    expect(langOf({ settings: { languages: { default: 'invalid<script>' } } }, {})).toBe('en');
    expect(langOf({}, { layout: { lang: 'fr' } })).toBe('fr');
    expect(cleanLanguages({})).toEqual({ default: 'en', list: [{ code: 'en', label: 'English' }] });
  });
});

describe('English site preview document', () => {
  let app: Awaited<ReturnType<typeof startTestApp>>;
  beforeAll(async () => { app = await startTestApp(); await app.setup(); });
  afterAll(async () => app?.close());

  it('retains the preview JavaScript class after the shared public shell language changes', async () => {
    const response = await app.api.get('/api/site-templates/coach/preview');
    expect(response.status).toBe(200);
    expect(response.data).toContain('<html lang="en" class="js">');
    expect(response.data).toContain('<main id="main">');
  });
});
