import { describe, expect, it } from 'vitest';
import { locate, mapSvg, pointsOf } from '../server/services/community-geo.js';

describe('community map locations', () => {
  it('accepts local and English place names and returns English labels', () => {
    expect(locate('München', 'Deutschland')).toMatchObject({ place: 'Munich', country: 'Germany', precision: 'city' });
    expect(locate('Munich', 'Germany')).toMatchObject({ place: 'Munich', country: 'Germany', precision: 'city' });
    expect(locate('Wien', 'Austria')).toMatchObject({ place: 'Vienna', country: 'Austria', precision: 'city' });
    expect(locate('', 'Österreich')).toMatchObject({ country: 'Austria', precision: 'country' });
    const points = pointsOf([{ city: 'München', country: 'Deutschland' }]);
    expect(points.countries).toEqual([{ country: 'Germany', n: 1, cities: ['Munich'] }]);
    expect(mapSvg('world', points.points)).toContain('<title>Munich: 1 member</title>');
  });
});
