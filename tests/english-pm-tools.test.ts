import { describe, expect, it } from 'vitest';
import { TOOLS } from '../server/modules/pm-tools.js';

function descriptions(value: unknown): string[] {
  if (!value || typeof value !== 'object') return [];
  if (Array.isArray(value)) return value.flatMap(descriptions);
  return Object.entries(value).flatMap(([key, child]) =>
    (key === 'title' || key === 'description') && typeof child === 'string'
      ? [child]
      : descriptions(child),
  );
}

describe('English planning tools', () => {
  it('exposes English tool names, descriptions, and parameter help', () => {
    const copy = descriptions(TOOLS);

    expect(copy.length).toBeGreaterThan(40);
    expect(copy.join('\n')).not.toMatch(/[äöüß]/i);
    expect(copy.join('\n')).not.toMatch(/\b(?:Planung|Aufgabe|Nutzer-ID|Stundensatz|Fällig|Starttag|Unteraufgaben|Zuständige|Herkunft|Abgelehnt|Rechnungsempfänger)\b/i);
  });

  it('keeps stable MCP tool names and template identifiers', () => {
    expect(TOOLS.map(({ name }) => name)).toContain('ghl_pm_create_task');
    expect(TOOLS.map(({ name }) => name)).toContain('ghl_pm_invoice_time');
    const createProject = TOOLS.find(({ name }) => name === 'ghl_pm_create_project')!;
    expect(createProject.description).toContain('`kunden-onboarding`');
    expect(createProject.description).toContain('`website-projekt`');
    expect(createProject.description).toContain('customer onboarding');
    expect(createProject.description).toContain('website project');
  });
});
