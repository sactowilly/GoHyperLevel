import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('English visible defaults', () => {
  it('labels the personal plugin tab in English', () => {
    const workshop = source('../web/src/werkstatt/Werkstatt.tsx');
    expect(workshop).toContain("['plugins', 'My plugins']");
    expect(workshop).not.toContain('Meine Plugins');
  });

  it('uses English personal section headings and default dashboard names', () => {
    const hr = source('../web/src/pages/Hr.tsx');
    const reports = source('../web/src/pages/ReportBuilder.tsx');
    expect(hr).toContain('My checklists');
    expect(hr).toContain('My documents');
    expect(hr).not.toMatch(/Meine (Checklisten|Unterlagen)/);
    expect(reports).toContain("useState('My dashboard')");
    expect(reports).not.toContain('Mein Dashboard');
  });

  it('uses English bridge and form placeholder defaults', () => {
    const bridge = source('../server/modules/agent-bridge.ts');
    const community = source('../web/src/pages/CommunityJoin.tsx');
    const redirects = source('../web/src/pages/site/Redirects.tsx');
    const workshopAdmin = source('../web/src/werkstatt/Admin.tsx');
    expect(bridge).toContain("|| 'My computer'");
    expect(bridge).not.toContain('Mein Rechner');
    expect(community).toContain('placeholder="my-club"');
    expect(redirects).toContain('placeholder="/blog/my-post"');
    expect(workshopAdmin).toContain('placeholder="core.my-feature"');
  });

  it('uses English model policy guidance and placeholder copy', () => {
    const workshopAdmin = source('../web/src/werkstatt/Admin.tsx');
    const agentTour = source('../web/src/agent/tour.ts');
    expect(workshopAdmin).toContain('“{NAMES.werkstatt}.”');
    expect(workshopAdmin).toContain('placeholder="Pattern + Enter"');
    expect(workshopAdmin).not.toContain('“Werkstatt.”');
    expect(workshopAdmin).not.toContain('Muster + Enter');
    expect(workshopAdmin).not.toContain('Werkstatt: Second opinion');
    expect(agentTour).toContain('the Workshop never requests less than “high.”');
  });
});
