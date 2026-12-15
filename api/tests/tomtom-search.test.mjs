import assert from 'node:assert/strict';
import test from 'node:test';

import { getTomTomPlaceDetails } from '../src/tomtom/places.ts';
import { ApiError } from '../src/stadia/errors.ts';
import { searchPlaces } from '../src/search/places.ts';
import { searchQuerySchema } from '../src/stadia/schemas.ts';

const originalFetch = globalThis.fetch;

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stadiaFeature(gid, name, coordinates, distance = 1) {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties: {
      gid,
      name,
      layer: 'poi',
      distance,
      neighbourhood: 'El Poblado',
      locality: 'Medellín',
      region: 'Antioquia',
    },
  };
}

function query() {
  return searchQuerySchema.parse({
    q: 'edificio rose',
    lat: '6.21',
    lon: '-75.57',
    force: '1',
  });
}

async function withEnvironment({ stadiaKey = 'test-stadia-key', tomtomKey }, action) {
  const previousStadiaKey = process.env.STADIA_API_KEY;
  const previousTomTomKey = process.env.TOMTOM_API_KEY;
  process.env.STADIA_API_KEY = stadiaKey;
  if (tomtomKey === undefined) {
    delete process.env.TOMTOM_API_KEY;
  } else {
    process.env.TOMTOM_API_KEY = tomtomKey;
  }
  try {
    await action();
  } finally {
    globalThis.fetch = originalFetch;
    if (previousStadiaKey === undefined) {
      delete process.env.STADIA_API_KEY;
    } else {
      process.env.STADIA_API_KEY = previousStadiaKey;
    }
    if (previousTomTomKey === undefined) {
      delete process.env.TOMTOM_API_KEY;
    } else {
      process.env.TOMTOM_API_KEY = previousTomTomKey;
    }
  }
}

test('explicit search adds TomTom with Spanish, country, bias, and merged provider results', async () => {
  const requests = [];
  await withEnvironment({ tomtomKey: 'test-tomtom-key' }, async () => {
    globalThis.fetch = async (input, init = {}) => {
      const url = new URL(input);
      requests.push({ url, init });
      if (url.hostname === 'api.tomtom.com') {
        return jsonResponse({
          results: [
            {
              id: 'tt:rose',
              type: 'poi',
              title: 'Edificio Rose',
              subtitles: ['Parque Lleras', 'El Poblado', 'Medellín'],
              position: { type: 'Point', coordinates: [-75.57, 6.21] },
              distanceInMeters: 120,
            },
          ],
        });
      }
      const direct = url.pathname.endsWith('/search');
      return jsonResponse({
        features: [
          stadiaFeature(
            direct ? 'stadia:rose' : 'stadia:rose-auto',
            'Edificio Rose',
            [-75.57005, 6.21],
          ),
          stadiaFeature(
            direct ? 'stadia:other-direct' : 'stadia:other-auto',
            direct ? 'Otro edificio' : 'Otro lugar',
            [-75.58, 6.22],
          ),
        ],
      });
    };

    const response = await searchPlaces(query());
    assert.equal(response.tomtomStatus, 'used');
    assert.equal(response.results[0].id, 'tt:rose');
    assert.equal(response.results[0].provider, 'tomtom');
    assert.equal(response.results[0].providerType, 'pois');
    assert.equal(response.results[0].context, 'Parque Lleras, El Poblado, Medellín');
    assert.equal(response.results[0].distanceKm, 0.12);
    assert.equal(response.results.some((result) => result.name === 'Edificio Rose'), true);

    const tomtomRequest = requests.find(({ url }) => url.hostname === 'api.tomtom.com');
    assert.ok(tomtomRequest);
    assert.equal(tomtomRequest.url.pathname, '/maps/orbis/places/discover');
    assert.equal(tomtomRequest.init.headers['TomTom-Api-Key'], 'test-tomtom-key');
    assert.equal(tomtomRequest.init.headers['TomTom-Api-Version'], '3');
    assert.equal(tomtomRequest.init.headers['Accept-Language'], 'es-CO,es;q=0.9');
    assert.deepEqual(JSON.parse(tomtomRequest.init.body), {
      query: 'edificio rose',
      limit: 15,
      filters: {
        types: ['poi', 'address', 'street', 'intersection', 'area'],
        countryCodesIso2: ['CO'],
      },
      origin: { type: 'point', coordinates: [-75.57, 6.21] },
      preferences: {
        geometry: { type: 'point', coordinates: [-75.57, 6.21] },
      },
    });
  });
});

test('does not request TomTom without its key and returns Stadia results', async () => {
  await withEnvironment({ tomtomKey: undefined }, async () => {
    globalThis.fetch = async (input) => {
      const url = new URL(input);
      assert.equal(url.hostname, 'api.stadiamaps.com');
      return jsonResponse({
        features: [stadiaFeature('stadia:one', 'Un lugar', [-75.57, 6.21])],
      });
    };

    const response = await searchPlaces(query());
    assert.equal(response.tomtomStatus, 'not-configured');
    assert.equal(response.results.length, 1);
    assert.equal(response.results[0].provider, 'stadia');
  });
});

test('TomTom failure leaves the Stadia response usable and maps provider errors', async () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);
  try {
    await withEnvironment({ tomtomKey: 'test-tomtom-key' }, async () => {
      globalThis.fetch = async (input) => {
        const url = new URL(input);
        if (url.hostname === 'api.tomtom.com') {
          return jsonResponse({ error: 'Forbidden' }, 403);
        }
        return jsonResponse({
          features: [stadiaFeature('stadia:one', 'Un lugar', [-75.57, 6.21])],
        });
      };

      const response = await searchPlaces(query());
      assert.equal(response.tomtomStatus, 'unavailable');
      assert.equal(response.results[0].provider, 'stadia');
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(warnings.length, 1);

  await withEnvironment({ tomtomKey: 'test-tomtom-key' }, async () => {
    globalThis.fetch = async () => jsonResponse({ error: 'Forbidden' }, 403);
    await assert.rejects(
      getTomTomPlaceDetails({
        id: 'tt:rose',
        provider: 'tomtom',
        providerType: 'pois',
      }),
      (error) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.code, 'TOMTOM_ACCESS_DENIED');
        return true;
      },
    );
  });
});

test('TomTom place details use the selected provider type and return normalized coordinates', async () => {
  await withEnvironment({ tomtomKey: 'test-tomtom-key' }, async () => {
    globalThis.fetch = async (input, init) => {
      const url = new URL(input);
      assert.equal(url.pathname, '/maps/orbis/places/details/pois/tt%3Arose');
      assert.equal(init.headers['TomTom-Api-Version'], '3');
      return jsonResponse({
        id: 'tt:rose',
        type: 'poi',
        title: 'Edificio Rose',
        subtitles: ['Parque Lleras', 'Medellín'],
        position: { type: 'Point', coordinates: [-75.57, 6.21] },
        address: { countrySubdivision: 'Antioquia' },
      });
    };

    const response = await getTomTomPlaceDetails({
      id: 'tt:rose',
      provider: 'tomtom',
      providerType: 'pois',
    });
    assert.deepEqual(response.place.coordinates, {
      latitude: 6.21,
      longitude: -75.57,
    });
    assert.equal(response.place.label, 'Edificio Rose, Parque Lleras, Medellín');
  });
});
