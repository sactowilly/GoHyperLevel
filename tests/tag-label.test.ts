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
});
