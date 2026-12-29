import { describe, expect, it } from 'vitest';
import { OPEN_MOMENTUM_GROUP, poiTypesOf } from './reports';

describe('poiTypesOf', () => {
  it('lists every POI type once, the first POI first', () => {
    expect(
      poiTypesOf({
        poi_type: 'FVG',
        extra_pois: [
          { tf: '5m', type: 'OB' },
          { tf: null, type: 'FVG' },
          { tf: '1h', type: null },
        ],
      }),
    ).toEqual(['FVG', 'OB']);
    expect(poiTypesOf({ poi_type: null, extra_pois: [] })).toEqual([]);
    expect(poiTypesOf({ poi_type: null, extra_pois: [], open_momentum: true })).toEqual([
      OPEN_MOMENTUM_GROUP,
    ]);
  });
});
