import { describe, expect, it } from '@jest/globals';

import {
  isPlaceDetailsResponse,
  isPlaceSearchResponse,
  isRouteResponse,
} from './api-contracts';

describe('navigation API response contracts', () => {
  it('accepts valid search and place-detail responses and rejects missing fields', () => {
    const result = {
      id: 'place-id',
      name: 'Parque de Laureles',
      type: 'place',
      context: 'Laureles, Medellín, Antioquia',
      provider: 'stadia',
      distanceKm: 2.4,
    };

    expect(
      isPlaceSearchResponse({ results: [result], tomtomStatus: 'not-requested' }),
    ).toBe(true);
    expect(
      isPlaceSearchResponse({
        results: [{ ...result, id: '' }],
        tomtomStatus: 'not-requested',
      }),
    ).toBe(false);
    expect(
      isPlaceSearchResponse({
        results: [
          {
            id: 'missing-distance',
            name: 'Lugar',
            type: 'zone',
            context: null,
            provider: 'stadia',
          },
        ],
        tomtomStatus: 'used',
      }),
    ).toBe(true);
    expect(
      isPlaceSearchResponse({
        results: [{ ...result, distanceKm: -1 }],
        tomtomStatus: 'used',
      }),
    ).toBe(false);
    expect(
      isPlaceSearchResponse({
        results: [
          {
            ...result,
            provider: 'tomtom',
            providerType: 'pois',
          },
        ],
        tomtomStatus: 'used',
      }),
    ).toBe(true);
    expect(
      isPlaceSearchResponse({
        results: [{ ...result, provider: 'tomtom' }],
        tomtomStatus: 'used',
      }),
    ).toBe(false);
    expect(
      isPlaceDetailsResponse({
        place: {
          id: result.id,
          name: result.name,
          label: 'Parque de Laureles, Medellín',
          coarseLocation: 'Medellín',
          address: null,
          coordinates: { latitude: 6.24, longitude: -75.58 },
        },
      }),
    ).toBe(true);
    expect(
      isPlaceDetailsResponse({
        place: {
          id: result.id,
          name: result.name,
          label: 'Parque de Laureles, Medellín',
          coarseLocation: 'Medellín',
          address: null,
          coordinates: { latitude: 106, longitude: -75.58 },
        },
      }),
    ).toBe(false);
  });

  it('accepts valid route geometry and rejects maneuvers outside that geometry', () => {
    const route = {
      alternatives: [
        {
          distanceMeters: 1200,
          durationSeconds: 240,
          points: [
            { latitude: 6.24, longitude: -75.58 },
            { latitude: 6.25, longitude: -75.57 },
          ],
          maneuvers: [
            {
              beginIndex: 0,
              endIndex: 1,
              type: 10,
              text: 'Continúa',
              voiceTexts: {
                transitionAlert: null,
                succinctTransition: 'Continúa',
                preTransition: null,
                postTransition: null,
              },
              lengthMeters: 1200,
            },
          ],
        },
      ],
    };

    expect(isRouteResponse(route)).toBe(true);
    const invalidRoute = structuredClone(route);
    invalidRoute.alternatives[0].maneuvers[0].endIndex = 2;
    expect(isRouteResponse(invalidRoute)).toBe(false);
  });
});
