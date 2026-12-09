import { describe, expect, it } from 'vitest';
import { PLANS } from '../server/services/demo-seed-data.js';
import { seedReviewPlatforms, type Kit } from '../server/services/demo-seed-extras.js';

describe('English demo data', () => {
  it('uses English labels for seeded review sources', () => {
    const platforms = PLANS.flatMap(({ platforms = [] }) => platforms);
    expect(platforms).toContain('Industry directory');
    expect(platforms).toContain('Medical directory');
    expect(platforms).toContain('Contractor directory');
    expect(platforms).not.toContain('Branchenportal');
    expect(platforms).not.toContain('Arztportal');
    expect(platforms).not.toContain('Handwerkerportal');
  });

  it('uses English fictional company and product names in sample data', () => {
    const sampleText = JSON.stringify(PLANS);
    expect(sampleText).toContain('Riedel Auto Group');
    expect(sampleText).toContain('Compass Cafe');
    expect(sampleText).toContain('Night Watch Decaf');
    expect(sampleText).toContain('Leine Valley Property Group');
    expect(sampleText).not.toMatch(/Autohaus|Café Kompass|Nachtwache|Leinetal/);
  });

  it('uses an English sample domain for imported review links', async () => {
    const calls: { path: string; body?: Record<string, any> }[] = [];
    const kit = {
      plan: { key: 'coach', platforms: ['Industry directory'] },
      contact: () => ({ first_name: 'Alex', last_name: 'Demo' }),
      ymd: () => '2026-12-09',
      call: async (_method: string, path: string, body?: Record<string, any>) => {
        calls.push({ path, body });
        return path === '/api/review-sources' ? { id: 'source-1' } : undefined;
      },
    } as unknown as Kit;

    await seedReviewPlatforms(kit);

    expect(calls[0].body?.profile_url).toBe('https://reviews.example.org/coach/0');
  });
});
