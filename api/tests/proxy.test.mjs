import assert from 'node:assert/strict';
import test from 'node:test';

import { addCorsHeaders, getAllowedCorsOrigin } from '../src/cors.ts';

test('allows only HTTP localhost and private IPv4 origins on port 8081', () => {
  const allowed = [
    'http://localhost:8081',
    'http://127.0.0.1:8081',
    'http://10.20.30.40:8081',
    'http://172.16.0.1:8081',
    'http://172.31.255.254:8081',
    'http://192.168.1.73:8081',
  ];

  for (const origin of allowed) {
    assert.equal(getAllowedCorsOrigin(origin), origin);
  }

  const rejected = [
    null,
    'https://localhost:8081',
    'http://localhost',
    'http://localhost:3000',
    'http://127.0.0.2:8081',
    'http://172.32.0.1:8081',
    'http://192.167.1.1:8081',
    'http://8.8.8.8:8081',
    'http://localhost:8081/path',
    'http://user@localhost:8081',
    'null',
  ];

  for (const origin of rejected) {
    assert.equal(getAllowedCorsOrigin(origin), null);
  }
});

test('adds only explicit CORS response headers for an accepted origin', () => {
  const origin = 'http://192.168.1.73:8081';
  const response = addCorsHeaders(new Response(null, { status: 204 }), origin);

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal(
    response.headers.get('Access-Control-Allow-Methods'),
    'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  );
  assert.equal(response.headers.get('Access-Control-Allow-Headers'), 'Content-Type, Authorization');
  assert.equal(response.headers.get('Vary'), 'Origin');
});
