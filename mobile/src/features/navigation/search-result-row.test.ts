import { describe, expect, it } from '@jest/globals';

import { formatPlaceSearchContext, getPlaceSearchIcon } from './search-result-row';

describe('search result rows', () => {
  it('formats the context and provider distance without inventing a missing distance', () => {
    expect(
      formatPlaceSearchContext({
        id: 'one',
        name: 'La Tomatera',
        type: 'place',
        context: 'Santa Elena, Medellín, Antioquia',
        provider: 'stadia',
        distanceKm: 12,
      }),
    ).toBe('Santa Elena, Medellín, Antioquia · 12 km');
    expect(
      formatPlaceSearchContext({
        id: 'two',
        name: 'Carrera 1',
        type: 'address',
        context: 'Medellín, Antioquia',
        provider: 'stadia',
      }),
    ).toBe('Medellín, Antioquia');
  });

  it('uses a distinct icon for each result type', () => {
    expect(getPlaceSearchIcon('place')).not.toBe(getPlaceSearchIcon('address'));
    expect(getPlaceSearchIcon('address')).not.toBe(getPlaceSearchIcon('zone'));
  });
});
