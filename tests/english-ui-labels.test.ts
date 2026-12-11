import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const adsWizard = readFileSync(new URL('../web/src/pages/AdsWizard.tsx', import.meta.url), 'utf8');
const projectProfit = readFileSync(new URL('../web/src/pages/PmProfit.tsx', import.meta.url), 'utf8');
const sepaSettings = readFileSync(new URL('../web/src/pages/Sepa.tsx', import.meta.url), 'utf8');
const calcResults = readFileSync(new URL('../web/src/pages/CalcResults.tsx', import.meta.url), 'utf8');

describe('English-only responsive labels', () => {
  it('keeps the collapsed Ads audience section in English', () => {
    expect(adsWizard).toContain('label="Interests & custom audiences"');
    expect(adsWizard).not.toContain('Interessen & eigene Zielgruppen');
  });

  it('keeps mobile project-period table labels in English', () => {
    expect(projectProfit).toContain('data-label="Available"');
    expect(projectProfit).toContain('data-label="Carried over"');
    expect(projectProfit).toContain('data-label="Invoiced revenue"');
    expect(projectProfit).toContain('data-label="Overage hours"');
    expect(projectProfit).not.toMatch(/data-label="[^"]*[äöüÄÖÜß]/);
    expect(projectProfit).not.toContain('data-label="Stunden"');
    expect(projectProfit).not.toContain('data-label="Mehrstunden"');
  });

  it('keeps optional creditor bank details in English', () => {
    expect(sepaSettings).toContain('label="Your BIC (optional)"');
    expect(sepaSettings).not.toContain('Eigene BIC');
  });

  it('uses an English metric label in the calculator results', () => {
    expect(calcResults).toContain('label="LTV / CAC"');
    expect(calcResults).not.toContain('Kundenwert / Kosten');
  });
});
