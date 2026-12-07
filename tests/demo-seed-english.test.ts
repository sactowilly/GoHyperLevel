import { describe, expect, it } from 'vitest';
import { PLANS } from '../server/services/demo-seed-data.js';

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
});
