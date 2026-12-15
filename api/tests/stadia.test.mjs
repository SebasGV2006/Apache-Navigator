import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { ApiError } from '../src/stadia/errors.ts';
import { decodePolyline6 } from '../src/stadia/polyline.ts';
import { createStadiaRouteRequest, transformRouteResponse } from '../src/stadia/routing.ts';
import { routeRequestSchema, searchQuerySchema } from '../src/stadia/schemas.ts';

const routeResponse = JSON.parse(
  await readFile(new URL('./fixtures/route-response.json', import.meta.url), 'utf8'),
);

test('decodes the official Valhalla polyline6 route example', () => {
  const points = decodePolyline6(routeResponse.trip.legs[0].shape);

  assert.equal(points.length, 27);
  assert.deepEqual(points[0], { latitude: 52.517974, longitude: 13.433305 });
  assert.deepEqual(points.at(-1), { latitude: 52.519604, longitude: 13.434299 });
});

test('transforms a saved Valhalla route response into the stable application schema', () => {
  const route = transformRouteResponse(routeResponse);

  assert.equal(route.alternatives.length, 1);
  assert.equal(route.alternatives[0].distanceMeters, 292);
  assert.equal(route.alternatives[0].durationSeconds, 56);
  assert.equal(route.alternatives[0].points.length, 27);
  assert.deepEqual(route.alternatives[0].maneuvers[1], {
    beginIndex: 3,
    endIndex: 18,
    type: 10,
    text: 'Turn right onto Lebuser Straße.',
    voiceTexts: {
      transitionAlert: 'Turn right onto Lebuser Straße.',
      succinctTransition: 'Turn right.',
      preTransition: 'Turn right onto Lebuser Straße.',
      postTransition: 'Continue for 200 meters.',
    },
    lengthMeters: 204,
  });
});

test('maps preferences to motorcycle costing options and requests polyline6 alternatives', () => {
  const input = routeRequestSchema.parse({
    origin: { lat: 6.2442, lon: -75.5812 },
    destination: { lat: 6.2518, lon: -75.5636 },
    preferences: {
      avoidHighways: true,
      avoidTolls: true,
      avoidUnpaved: true,
      routeType: 'shortest',
    },
  });
  const routeRequest = createStadiaRouteRequest(input);

  assert.equal(routeRequest.costing, 'motorcycle');
  assert.equal(routeRequest.language, 'es-ES');
  assert.equal(routeRequest.units, 'kilometers');
  assert.equal(routeRequest.shape_format, 'polyline6');
  assert.equal(routeRequest.alternates, 2);
  assert.deepEqual(routeRequest.costing_options.motorcycle, {
    use_highways: 0,
    use_tolls: 0,
    use_trails: 0,
    use_distance: 1,
  });
});

test('requires a three-character search and paired location coordinates', () => {
  assert.equal(searchQuerySchema.safeParse({ q: 'ab' }).success, false);
  assert.equal(searchQuerySchema.safeParse({ q: 'Medellín', lat: '6.24' }).success, false);
  assert.deepEqual(searchQuerySchema.parse({ q: ' Medellín ', lat: '6.24', lon: '-75.58' }), {
    q: 'Medellín',
    lat: 6.24,
    lon: -75.58,
    force: false,
  });
});

test('reports a clear missing-key error without making a network request', async () => {
  const { requestStadiaJson } = await import('../src/stadia/client.ts');
  const previousKey = process.env.STADIA_API_KEY;
  delete process.env.STADIA_API_KEY;

  try {
    await assert.rejects(requestStadiaJson('/route/v1'), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 503);
      assert.equal(error.code, 'STADIA_API_KEY_MISSING');
      return true;
    });
  } finally {
    if (previousKey !== undefined) {
      process.env.STADIA_API_KEY = previousKey;
    }
  }
});
