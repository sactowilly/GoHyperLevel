import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp } from './helpers.js';

describe('English public review page', () => {
  let app: Awaited<ReturnType<typeof startTestApp>>;
  beforeAll(async () => {
    app = await startTestApp();
    await app.setup();
    const me = await app.api.get('/api/me');
    app.app.db.run('INSERT INTO review_requests (id, location_id, token, created_at) VALUES (?, ?, ?, ?)', 'review-english', me.data.locations[0].id, 'english-review', new Date().toISOString());
  });
  afterAll(async () => app?.close());

  it('renders English labels, accessibility text and network error guidance', async () => {
    const response = await fetch(`${app.base}/r/english-review`);
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).toContain('<html lang="en">');
    expect(body).toContain('Tap the stars.');
    expect(body).toContain('1 out of 5 stars');
    expect(body).toContain('My review may be shown on the website');
    expect(body).toContain('Please enable JavaScript to leave a review.');
    expect(body).toContain('Something went wrong. Please try again.');
    expect(body).not.toMatch(/Tippe|Bewertung|Absenden|Vielen Dank/);
  });
});
