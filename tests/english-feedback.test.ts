import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AREAS, AREA_LABELS, cleanArea } from '../server/services/feedback.js';
import { startTestApp } from './helpers.js';

describe('English feedback labels and compatible area identifiers', () => {
  it('keeps Android category identifiers separate from their English display labels', () => {
    expect(AREAS).toContain('Umsatz');
    expect(cleanArea('Umsatz')).toBe('Umsatz');
    expect(cleanArea('Automationen')).toBe('Automationen');
    expect(AREA_LABELS.Umsatz).toBe('Revenue');
    expect(AREA_LABELS.Automationen).toBe('Automations');
  });
});

describe('Android-style feature request areas', () => {
  let app: Awaited<ReturnType<typeof startTestApp>>;
  beforeAll(async () => { app = await startTestApp(); await app.setup(); });
  afterAll(async () => app?.close());

  it('round trips and filters distinct legacy area keys without losing their selection', async () => {
    const revenue = await app.api.post('/api/feedback/wishes', { title: 'Revenue report request', what: 'Add a useful revenue report to the dashboard.', area: 'Umsatz', platform: 'android' });
    const automations = await app.api.post('/api/feedback/wishes', { title: 'Automation request', what: 'Add another useful workflow trigger for the team.', area: 'Automationen', platform: 'android' });
    expect(revenue.status).toBe(200);
    expect(automations.status).toBe(200);
    const revenueList = await app.api.get('/api/feedback/wishes?area=Umsatz');
    const automationList = await app.api.get('/api/feedback/wishes?area=Automationen');
    expect(revenueList.data.map((w: any) => [w.title, w.area, w.area_label])).toEqual([['Revenue report request', 'Umsatz', 'Revenue']]);
    expect(automationList.data.map((w: any) => [w.title, w.area, w.area_label])).toEqual([['Automation request', 'Automationen', 'Automations']]);
  });
});
