import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOURS, composeSteps, searchTours, tourById } from '../web/src/tour/catalog';
import { LearnLink } from '../web/src/tour/learn';
import { slug } from '../web/src/tour/slug';
import { handbookDoc, handbookMarkdown, placeLabel, tourText } from '../web/src/tour/handbook';

// The icon subscribes to the browser's global theme and has no server snapshot.
vi.mock('../web/src/icons', () => ({ Icon: () => null }));

afterEach(() => vi.unstubAllGlobals());

describe('English onboarding tours', () => {
  it('prints English handbooks and area names even through legacy German requests', () => {
    expect(handbookDoc('de')).toBe(handbookDoc('en'));
    expect(handbookMarkdown()).toContain('# Handbook:');
    expect(handbookDoc('de')).not.toContain('**Deutsch**');
    expect(placeLabel('settings/telephony', 'de')).toBe('Settings → Telephony');
  });

  it('renders an English label and tooltip for the guided tour entry point', () => {
    vi.stubGlobal('React', React);
    const markup = renderToStaticMarkup(React.createElement(LearnLink, { label: 'guided' }));

    expect(markup).toContain('Start guided tour');
    expect(markup).toContain('title="Take a guided tour of this area"');
  });

  it('shows the Jump button instruction with the shortcut and highlight intact', () => {
    const tour = tourById('start-basics')!;
    const step = composeSteps(tour, { admin: false, can: () => true }).find((step) => step.target === 'jump');

    expect(step).toMatchObject({ kind: 'click', title: 'Jump with Ctrl+K', do: 'Click **Jump** or press Ctrl+K.' });
  });

  it('keeps current CRM tour instructions in English through the handbook renderer', () => {
    expect(tourText('Everything at a glance', 'en')).toBe('Everything at a glance');
    expect(tourText('The dashboard shows how the selected sub-account is doing.', 'en'))
      .toContain('The dashboard shows how the selected sub-account is doing');
  });

  it('offers the Academy tour for an English sandbox search', () => {
    const tour = tourById('start-academy')!;

    expect(searchTours([tour], 'sandbox exercises')).toContain(tour);
  });

  it('matches the Academy search instructions to the prefilled example', () => {
    const tour = tourById('start-academy')!;
    expect(tour.steps.find((step) => step.target === 'academy-search')).toMatchObject({
      do: 'Try typing “Invoice”.',
      demo: { fill: 'Invoice' },
    });
  });

  it('keeps migration and company handover tours in English', () => {
    const deliverability = tourById('deliverability')!;
    const resultStep = deliverability.steps.find((step) => step.target === 'dl-domain')!;
    const indicatorsStep = deliverability.steps.find((step) => step.target === 'dl-badges')!;
    const checklist = tourById('journey-14-checklist')!;

    expect(resultStep).toMatchObject({ title: 'Your results', missing: 'Check a domain first.' });
    expect(indicatorsStep.text).toContain('SPF authorizes your email provider to send');
    expect(checklist.docs?.file).toBe('handbook');
    expect(checklist.keywords).toContain('handover');
    expect(checklist.keywords).not.toMatch(/ü|ä|ö|ß|\b(über|übergabe|checkliste|fertig)\b/i);
  });

  it('keeps every missing-target explanation in English', () => {
    const germanText = /[äöüß]|\b(?:die|der|das|kein\w*|nicht|ist|sind|und|wird|werden|bitte|zu|aus)\b/i;
    for (const tour of TOURS) {
      for (const step of tour.steps) {
        if (step.missing) expect(step.missing, `${tour.id}: ${step.title}`).not.toMatch(germanText);
      }
    }
  });

  it('keeps visible tour titles and instructions in English while allowing German search keywords', () => {
    const germanText = /[äöüß]|\b(?:die|der|das|kein\w*|nicht|ist|sind|und|wird|werden|bitte|zu|aus)\b/i;
    const findings: string[] = [];
    for (const tour of TOURS) {
      const visible = [tour.title, tour.summary, ...tour.steps.flatMap((step) => [step.title, step.text, step.do, step.missing])];
      for (const text of visible) if (text && germanText.test(text)) findings.push(`${tour.id}: ${text}`);
    }
    expect(findings).toEqual([]);
  });

  it('opens legacy tour document links at headings in the English pages', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    const { englishDocAnchor } = await import('../web/src/tour/docs');
    const brokenLinks = new Set<string>();

    for (const { docs } of TOURS) {
      if (!docs?.anchor) continue;
      const page = docs.file.replace(/\.de$/, '');
      const file = new URL(page === 'README' ? '../README.md' : `../docs/${page}.md`, import.meta.url);
      const headings = [...readFileSync(file, 'utf8').matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => slug(m[1]));
      if (!headings.includes(englishDocAnchor(page, docs.anchor))) brokenLinks.add(`${docs.file}#${docs.anchor}`);
    }

    expect([...brokenLinks]).toEqual([]);
  });
});
