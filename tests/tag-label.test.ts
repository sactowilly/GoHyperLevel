import { describe, expect, it } from 'vitest';
import { tagLabel } from '../web/src/tag-label';

describe('tagLabel', () => {
  it('translates built-in German webinar tags without changing their stored identifiers', () => {
    expect(tagLabel('webinar-verpasst')).toBe('Webinar missed');
    expect(tagLabel('webinar-teilgenommen')).toBe('Webinar attended');
    expect(tagLabel('webinar-angebot-geklickt')).toBe('Webinar offer clicked');
    expect(tagLabel('webinar-gekauft')).toBe('Webinar purchased');
  });

  it('passes through customer-defined tags', () => {
    expect(tagLabel('VIP')).toBe('VIP');
    expect(tagLabel('webinar-registered')).toBe('webinar-registered');
  });

  it('translates built-in feedback tags while preserving their stored identifiers', () => {
    expect(tagLabel('fehlermeldung')).toBe('Bug report');
    expect(tagLabel('wunsch')).toBe('Feature request');
    expect(tagLabel('frage')).toBe('Question');
    expect(tagLabel('auto-fehler')).toBe('Automatic error');
  });

  it('shows English cloud-bridge labels while preserving integration tag IDs', () => {
    expect(tagLabel('zahlung:offen')).toBe('Payment due');
    expect(tagLabel('kuendigung:vorgemerkt')).toBe('Cancellation scheduled');
    expect(tagLabel('loeschung:geplant')).toBe('Deletion scheduled');
    expect(tagLabel('testphase:endet-bald')).toBe('Trial ending soon');
    expect(tagLabel('partner:agentur')).toBe('Agency partner');
    expect(tagLabel('presse')).toBe('Press');
  });

  it('shows an English label for the legacy app-feedback contact tag', () => {
    expect(tagLabel('GoHigh-Nutzer')).toBe('HyperLevel user');
  });

  it('shows English labels for legacy dialer tags without changing their stored names', () => {
    expect(tagLabel('termin-vereinbart')).toBe('Appointment scheduled');
    expect(tagLabel('falsche-nummer')).toBe('Wrong number');
  });
});
