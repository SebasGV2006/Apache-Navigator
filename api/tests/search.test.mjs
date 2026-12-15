import assert from 'node:assert/strict';
import test from 'node:test';

import { ApiError } from '../src/stadia/errors.ts';
import { searchStadiaPlaces } from '../src/stadia/geocoding.ts';
import { searchQuerySchema } from '../src/stadia/schemas.ts';

const originalFetch = globalThis.fetch;

function makeFeature({
  gid,
  name,
  layer = 'poi',
  coordinates = [-75.57, 6.24],
  distance,
  coarseLocation,
  neighbourhood,
  locality,
  county,
  region,
}) {
  const properties = { gid, name, layer };
  if (distance !== undefined) {
    properties.distance = distance;
  }
  if (coarseLocation !== undefined) {
    properties.coarse_location = coarseLocation;
  }
  if (neighbourhood !== undefined) {
    properties.neighbourhood = neighbourhood;
  }
  if (locality !== undefined) {
    properties.locality = locality;
  }
  if (county !== undefined) {
    properties.county = county;
  }
  if (region !== undefined) {
    properties.region = region;
  }
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties,
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function withStadiaMock(fetchMock, action) {
  const previousKey = process.env.STADIA_API_KEY;
  process.env.STADIA_API_KEY = 'test-key-not-a-secret';
  globalThis.fetch = fetchMock;
  try {
    await action();
  } finally {
    globalThis.fetch = originalFetch;
    if (previousKey === undefined) {
      delete process.env.STADIA_API_KEY;
    } else {
      process.env.STADIA_API_KEY = previousKey;
    }
  }
}

function searchQuery(q, { force = false, lat, lon } = {}) {
  return searchQuerySchema.parse({
    q,
    force: force ? '1' : '0',
    ...(lat === undefined ? {} : { lat: String(lat) }),
    ...(lon === undefined ? {} : { lon: String(lon) }),
  });
}

function features(count, prefix = 'result') {
  return Array.from({ length: count }, (_, index) =>
    makeFeature({
      gid: `${prefix}:${index}`,
      name: `${prefix} ${index}`,
      coordinates: [-75.57 + index * 0.001, 6.24],
    }),
  );
}

test('sends the focus, country, language, and 15-result request to autocomplete', async () => {
  const urls = [];
  await withStadiaMock(async (input) => {
    const url = new URL(input);
    urls.push(url);
    return jsonResponse({ features: features(5) });
  }, async () => {
    await searchStadiaPlaces(
      searchQuery('la tomatera', { lat: 6.24, lon: -75.57 }),
    );
  });

  assert.equal(urls.length, 1);
  assert.equal(urls[0].pathname, '/geocoding/v2/autocomplete');
  assert.equal(urls[0].searchParams.get('text'), 'la tomatera');
  assert.equal(urls[0].searchParams.get('focus.point.lat'), '6.24');
  assert.equal(urls[0].searchParams.get('focus.point.lon'), '-75.57');
  assert.equal(urls[0].searchParams.get('boundary.country'), 'CO');
  assert.equal(urls[0].searchParams.get('size'), '15');
  assert.equal(urls[0].searchParams.get('lang'), 'es');
  assert.equal(urls[0].searchParams.has('layers'), false);
  assert.equal(urls[0].searchParams.has('boundary.circle.radius'), false);
  assert.equal(urls[0].searchParams.has('boundary.rect.min_lat'), false);
});

test('rejects an incomplete focus pair and coordinates outside valid ranges', () => {
  assert.equal(searchQuerySchema.safeParse({ q: 'tomatera', lat: '6.24' }).success, false);
  assert.equal(
    searchQuerySchema.safeParse({ q: 'tomatera', lat: '91', lon: '-75' }).success,
    false,
  );
});

test('uses forward search only when autocomplete is short or the user requests it', async () => {
  const urls = [];
  await withStadiaMock(async (input) => {
    const url = new URL(input);
    urls.push(url);
    return jsonResponse({ features: features(5, url.pathname.includes('/search') ? 'direct' : 'auto') });
  }, async () => {
    await searchStadiaPlaces(searchQuery('tomatera'));
    assert.equal(urls.length, 1);

    await searchStadiaPlaces(searchQuery('tomatera', { force: true }));
    assert.equal(urls.length, 3);
    assert.equal(urls[2].pathname, '/geocoding/v1/search');
  });
});

test('merges duplicate results without changing Stadia relevance order', async () => {
  const autocompleteFeatures = [
    makeFeature({
      gid: 'stadia:a',
      name: 'La Tomatera',
      coordinates: [-75.57, 6.24],
      distance: 1.2,
      coarseLocation: 'Medellín, Antioquia',
    }),
    makeFeature({
      gid: 'stadia:b',
      name: 'Otro destino',
      coordinates: [-75.56, 6.24],
    }),
    makeFeature({
      gid: 'stadia:near-duplicate',
      name: 'La Tomatera',
      coordinates: [-75.5702, 6.24],
    }),
    makeFeature({
      gid: 'stadia:far-same-name',
      name: 'La Tomatera',
      coordinates: [-75.568, 6.24],
    }),
  ];
  const forwardFeatures = [
    makeFeature({
      gid: 'stadia:a',
      name: 'La Tomatera',
      coordinates: [-75.57, 6.24],
      distance: 1.1,
      neighbourhood: 'Santa Elena',
      locality: 'Medellín',
      region: 'Antioquia',
    }),
    makeFeature({
      gid: 'stadia:e',
      name: 'Zona nueva',
      coordinates: [-75.55, 6.24],
    }),
  ];

  await withStadiaMock(async (input) => {
    const url = new URL(input);
    return jsonResponse({
      features: url.pathname.endsWith('/autocomplete')
        ? autocompleteFeatures
        : forwardFeatures,
    });
  }, async () => {
    const response = await searchStadiaPlaces(searchQuery('tomatera'));
    assert.deepEqual(
      response.results.map((result) => result.id),
      ['stadia:a', 'stadia:b', 'stadia:far-same-name', 'stadia:e'],
    );
    assert.equal(response.results[0].context, 'Santa Elena, Medellín, Antioquia');
    assert.equal(response.results[0].distanceKm, 1.2);
  });
});

test('retries the documented default size when Stadia rejects size 15', async () => {
  const sizes = [];
  await withStadiaMock(async (input) => {
    const url = new URL(input);
    sizes.push(url.searchParams.get('size'));
    if (url.searchParams.get('size') === '15') {
      return jsonResponse({ error: 'Invalid size' }, 400);
    }
    return jsonResponse({ features: features(5) });
  }, async () => {
    const response = await searchStadiaPlaces(searchQuery('tomatera'));
    assert.equal(response.results.length, 5);
  });
  assert.deepEqual(sizes, ['15', '10']);
});

test('searches without a leading article when the combined result set is small', async () => {
  const texts = [];
  await withStadiaMock(async (input) => {
    const url = new URL(input);
    texts.push(`${url.pathname}:${url.searchParams.get('text')}`);
    return jsonResponse({
      features:
        url.searchParams.get('text') === 'la tomatera'
          ? [makeFeature({ gid: 'with-article', name: 'La Tomatera' })]
          : [
              makeFeature({ gid: 'without-article', name: 'Tomatera Santa Elena' }),
              makeFeature({ gid: 'without-article-2', name: 'Tomatera Medellín' }),
            ],
    });
  }, async () => {
    const response = await searchStadiaPlaces(searchQuery('la tomatera'));
    assert.ok(response.results.some((result) => result.id === 'without-article'));
  });
  assert.deepEqual(texts, [
    '/geocoding/v2/autocomplete:la tomatera',
    '/geocoding/v1/search:la tomatera',
    '/geocoding/v2/autocomplete:tomatera',
    '/geocoding/v1/search:tomatera',
  ]);
});

test('returns autocomplete results if forward search is denied and logs the fallback once', async () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);
  try {
    await withStadiaMock(async (input) => {
      const url = new URL(input);
      return url.pathname.endsWith('/autocomplete')
        ? jsonResponse({ features: features(2) })
        : jsonResponse({ error: 'Not available for this plan' }, 403);
    }, async () => {
      const first = await searchStadiaPlaces(searchQuery('tomatera'));
      const second = await searchStadiaPlaces(searchQuery('tomatera', { force: true }));
      assert.equal(first.results.length, 2);
      assert.equal(second.results.length, 2);
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(warnings.length, 1);
});

test('caps the merged response at 15 results', async () => {
  await withStadiaMock(async (input) => {
    const url = new URL(input);
    return jsonResponse({
      features: url.pathname.endsWith('/autocomplete') ? features(15, 'auto') : features(15, 'direct'),
    });
  }, async () => {
    const response = await searchStadiaPlaces(searchQuery('tomatera', { force: true }));
    assert.equal(response.results.length, 15);
  });
});

test('prioritizes direct results on explicit search so autocomplete cannot crowd them out', async () => {
  await withStadiaMock(async (input) => {
    const url = new URL(input);
    return jsonResponse({
      features: url.pathname.endsWith('/autocomplete')
        ? features(15, 'autocomplete')
        : [makeFeature({ gid: 'rose:building', name: 'Edificio Rose' })],
    });
  }, async () => {
    const response = await searchStadiaPlaces(
      searchQuery('edificio rose parque lleras', { force: true }),
    );

    assert.equal(response.results.length, 15);
    assert.equal(response.results[0].name, 'Edificio Rose');
    assert.deepEqual(
      response.results.slice(1, 3).map((result) => result.name),
      ['autocomplete 0', 'autocomplete 1'],
    );
  });
});

test('keeps the missing-key error clear and does not issue a request', async () => {
  const previousKey = process.env.STADIA_API_KEY;
  const previousFetch = globalThis.fetch;
  delete process.env.STADIA_API_KEY;
  globalThis.fetch = async () => {
    throw new Error('fetch should not run when the key is missing');
  };

  try {
    await assert.rejects(searchStadiaPlaces(searchQuery('tomatera')), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 503);
      assert.equal(error.code, 'STADIA_API_KEY_MISSING');
      return true;
    });
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey !== undefined) {
      process.env.STADIA_API_KEY = previousKey;
    }
  }
});
