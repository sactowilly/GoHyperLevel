import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sourceLabel } from '../web/src/source-label';

describe('sourceLabel', () => {
  it('translates built-in German source values at the display boundary', () => {
    expect(sourceLabel('manuell')).toBe('Manual');
    expect(sourceLabel('Terminerinnerung')).toBe('Appointment reminder');
    expect(sourceLabel('Kampagnen-Test')).toBe('Campaign test');
    expect(sourceLabel('KI-Buchung')).toBe('AI booking');
    expect(sourceLabel('KI-Telefonagent')).toBe('AI phone agent');
    expect(sourceLabel('KI-Entwurf')).toBe('AI draft');
    expect(sourceLabel('Zahlungslink')).toBe('Payment link');
    expect(sourceLabel('Liste')).toBe('List');
    expect(sourceLabel('Kontaktseite')).toBe('Contact page');
    expect(sourceLabel('Affiliate-Programm')).toBe('Affiliate program');
  });

  it('leaves English and customer-defined source values intact', () => {
    expect(sourceLabel('Google Ads')).toBe('Google Ads');
    expect(sourceLabel('spring launch')).toBe('spring launch');
    expect(sourceLabel(undefined)).toBe('');
  });

  it('formats dashboard lead sources through the display-label helper', () => {
    const dashboard = readFileSync(new URL('../web/src/pages/Dashboard.tsx', import.meta.url), 'utf8');
    expect(dashboard).toContain('sourceLabel(s.source)');
    expect(dashboard).not.toContain('<td>{s.source}</td>');
  });

  it('translates saved AI draft source IDs before showing the draft note', () => {
    const drafts = readFileSync(new URL('../web/src/pages/MsgDrafts.tsx', import.meta.url), 'utf8');
    expect(drafts).toContain('sourceLabel(draft.source || t(\'KI-Agent\'))');
    expect(drafts).not.toContain('source: draft.source || t(\'KI-Agent\')');
  });
});
