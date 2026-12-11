import { describe, expect, it } from 'vitest';
import { isValidTz } from '../server/core/time';
import { TIME_ZONE_OPTIONS, timeZoneIds } from '../web/src/time-zones';

describe('company time-zone options', () => {
  it('lists the full runtime IANA set, including UTC and the existing default', () => {
    const ids = timeZoneIds();
    expect(ids.length).toBeGreaterThan(400);
    expect(ids).toContain('UTC');
    expect(ids).toContain('Europe/Berlin');
    expect(TIME_ZONE_OPTIONS).toContainEqual(['America/Los_Angeles', 'America/Los_Angeles']);
  });

  it('only offers IDs that the server accepts', () => {
    for (const id of timeZoneIds()) expect(isValidTz(id), id).toBe(true);
  });
});
