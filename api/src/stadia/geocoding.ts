import { z } from 'zod';

import { requestStadiaJson } from './client.ts';
import { ApiError } from './errors.ts';
import { rawGeocodingResponseSchema } from './schemas.ts';
import type { SearchQuery } from './schemas.ts';
import type {
  PlaceSearchCandidate,
  PlaceSearchResult,
} from '../search/place-types.ts';

const requestedResultLimit = 15;
// Stadia documents 10 as the default but publishes no maximum; retry that default if 15 is rejected.
const fallbackResultLimit = 10;
const forwardSearchThreshold = 5;
const duplicateDistanceMeters = 50;
const earthRadiusMeters = 6_371_000;

type GeocodeFeature = z.infer<typeof rawGeocodingResponseSchema>['features'][number];
type SearchCandidate = PlaceSearchCandidate;

let forwardSearchFallbackLogged = false;

function parseGeocodingResponse(value: unknown): GeocodeFeature[] {
  const parsed = rawGeocodingResponseSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError(
      502,
      'STADIA_INVALID_RESPONSE',
      'Stadia Maps devolvió resultados de lugar con un formato no válido.',
    );
  }
  return parsed.data.features;
}

function buildGeocodingUrl(
  endpoint: '/geocoding/v1/search' | '/geocoding/v2/autocomplete',
  text: string,
  query: SearchQuery,
  size: number,
): URL {
  const url = new URL(endpoint, 'https://api.stadiamaps.com');
  url.searchParams.set('text', text);
  url.searchParams.set('lang', 'es');
  url.searchParams.set('boundary.country', 'CO');
  url.searchParams.set('size', String(size));
  if (query.lat !== undefined && query.lon !== undefined) {
    url.searchParams.set('focus.point.lat', String(query.lat));
    url.searchParams.set('focus.point.lon', String(query.lon));
  }
  return url;
}

async function requestGeocodingFeatures(url: URL): Promise<GeocodeFeature[]> {
  try {
    return parseGeocodingResponse(
      await requestStadiaJson(`${url.pathname}${url.search}`),
    );
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.upstreamStatus !== 400 ||
      Number(url.searchParams.get('size')) !== requestedResultLimit
    ) {
      throw error;
    }

    const fallbackUrl = new URL(url);
    fallbackUrl.searchParams.set('size', String(fallbackResultLimit));
    return parseGeocodingResponse(
      await requestStadiaJson(`${fallbackUrl.pathname}${fallbackUrl.search}`),
    );
  }
}

function getString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getContextName(properties: Record<string, unknown>, key: string): string | null {
  const direct = getString(properties[key]);
  if (direct) {
    return direct;
  }
  if (!isRecord(properties.context)) {
    return null;
  }

  const context = properties.context;
  const whosOnFirst = context.whosonfirst;
  const nestedContext = isRecord(whosOnFirst) ? whosOnFirst : context;
  const entry = nestedContext[key];
  if (!isRecord(entry)) {
    return null;
  }
  return getString(entry.name);
}

function getContextParts(properties: Record<string, unknown>): string[] {
  const parts: string[] = [];
  for (const key of ['neighbourhood', 'localadmin', 'borough', 'locality', 'county', 'region']) {
    const value = getContextName(properties, key);
    if (value && !parts.some((part) => normalizeName(part) === normalizeName(value))) {
      parts.push(value);
    }
  }
  if (parts.length > 0) {
    return parts;
  }

  const coarseLocation = getString(properties.coarse_location);
  return coarseLocation ? coarseLocation.split(',').map((part) => part.trim()).filter(Boolean) : [];
}

function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function getPoint(feature: GeocodeFeature): SearchCandidate['point'] {
  const coordinates = feature.geometry?.coordinates;
  if (!coordinates) {
    return null;
  }
  const [longitude, latitude] = coordinates;
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }
  return { latitude, longitude };
}

function classifyLayer(layer: string | undefined): PlaceSearchResult['type'] {
  if (layer === 'poi' || layer === 'venue') {
    return 'place';
  }
  if (layer === 'address' || layer === 'street') {
    return 'address';
  }
  return 'zone';
}

function toSearchCandidate(feature: GeocodeFeature): SearchCandidate {
  const properties = feature.properties;
  const contextParts = getContextParts(properties);
  const context = contextParts.length > 0 ? contextParts.join(', ') : null;
  return {
    id: properties.gid,
    name: properties.name,
    type: classifyLayer(properties.layer),
    context,
    provider: 'stadia',
    ...(typeof properties.distance === 'number'
      ? { distanceKm: properties.distance }
      : {}),
    point: getPoint(feature),
    contextDepth: contextParts.length,
  };
}

function distanceMeters(
  first: SearchCandidate['point'],
  second: SearchCandidate['point'],
): number | null {
  if (!first || !second) {
    return null;
  }
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDifference = radians(second.latitude - first.latitude);
  const longitudeDifference = radians(second.longitude - first.longitude);
  const firstLatitude = radians(first.latitude);
  const secondLatitude = radians(second.latitude);
  const haversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(firstLatitude) *
      Math.cos(secondLatitude) *
      Math.sin(longitudeDifference / 2) ** 2;
  return 2 * earthRadiusMeters * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

function isDuplicate(first: SearchCandidate, second: SearchCandidate): boolean {
  if (first.provider === second.provider && first.id === second.id) {
    return true;
  }
  if (normalizeName(first.name) !== normalizeName(second.name)) {
    return false;
  }
  const distance = distanceMeters(first.point, second.point);
  return distance !== null && distance < duplicateDistanceMeters;
}

export function mergeCandidate(results: SearchCandidate[], candidate: SearchCandidate): void {
  const duplicateIndex = results.findIndex((result) => isDuplicate(result, candidate));
  if (duplicateIndex < 0) {
    results.push(candidate);
    return;
  }

  const existing = results[duplicateIndex];
  results[duplicateIndex] = {
    ...existing,
    ...(candidate.contextDepth > existing.contextDepth
      ? { context: candidate.context, contextDepth: candidate.contextDepth }
      : {}),
    ...(existing.distanceKm === undefined && candidate.distanceKm !== undefined
      ? { distanceKm: candidate.distanceKm }
      : {}),
    ...(existing.type === 'zone' && candidate.type !== 'zone'
      ? { type: candidate.type }
      : {}),
    ...(existing.providerType === undefined && candidate.providerType !== undefined
      ? { providerType: candidate.providerType }
      : {}),
    point: existing.point ?? candidate.point,
  };
}

function mergeFeatures(
  results: SearchCandidate[],
  features: GeocodeFeature[],
): void {
  for (const feature of features) {
    mergeCandidate(results, toSearchCandidate(feature));
  }
}

function logForwardSearchFallback(error: unknown): void {
  if (forwardSearchFallbackLogged) {
    return;
  }
  forwardSearchFallbackLogged = true;
  const code = error instanceof ApiError ? error.code : 'UNKNOWN';
  console.warn(
    `[api/search] Stadia forward search unavailable (${code}); returning autocomplete results.`,
  );
}

async function tryForwardSearch(
  text: string,
  query: SearchQuery,
): Promise<GeocodeFeature[] | null> {
  try {
    return await requestGeocodingFeatures(
      buildGeocodingUrl('/geocoding/v1/search', text, query, requestedResultLimit),
    );
  } catch (error) {
    logForwardSearchFallback(error);
    return null;
  }
}

function removeLeadingArticle(text: string): string | null {
  const withoutArticle = text.replace(/^(?:la|el|los|las)\s+/iu, '').trim();
  return withoutArticle === text.trim() || withoutArticle.length < 3
    ? null
    : withoutArticle;
}

export function publicResults(results: SearchCandidate[]): PlaceSearchResult[] {
  return results.slice(0, requestedResultLimit).map((candidate) => ({
    id: candidate.id,
    name: candidate.name,
    type: candidate.type,
    context: candidate.context,
    provider: candidate.provider,
    ...(candidate.providerType === undefined
      ? {}
      : { providerType: candidate.providerType }),
    ...(candidate.distanceKm === undefined
      ? {}
      : { distanceKm: candidate.distanceKm }),
  }));
}

export async function searchStadiaCandidates(
  query: SearchQuery,
): Promise<SearchCandidate[]> {
  const results: SearchCandidate[] = [];
  const autocompleteFeatures = await requestGeocodingFeatures(
    buildGeocodingUrl(
      '/geocoding/v2/autocomplete',
      query.q,
      query,
      requestedResultLimit,
    ),
  );

  let forwardSearchUnavailable = false;
  let forwardFeatures: GeocodeFeature[] | null = null;
  if (autocompleteFeatures.length < forwardSearchThreshold || query.force) {
    forwardFeatures = await tryForwardSearch(query.q, query);
    if (forwardFeatures) {
      if (query.force) {
        mergeFeatures(results, forwardFeatures);
      }
    } else {
      forwardSearchUnavailable = true;
    }
  }

  mergeFeatures(results, autocompleteFeatures);
  if (!query.force && forwardFeatures) {
    mergeFeatures(results, forwardFeatures);
  }

  const articleFreeQuery = removeLeadingArticle(query.q);
  if (articleFreeQuery && results.length < forwardSearchThreshold) {
    const articleFreeAutocomplete = await requestGeocodingFeatures(
      buildGeocodingUrl(
        '/geocoding/v2/autocomplete',
        articleFreeQuery,
        query,
        requestedResultLimit,
      ),
    );
    let articleFreeForward: GeocodeFeature[] | null = null;
    if (
      !forwardSearchUnavailable &&
      (articleFreeAutocomplete.length < forwardSearchThreshold || query.force)
    ) {
      articleFreeForward = await tryForwardSearch(articleFreeQuery, query);
    }

    if (query.force && articleFreeForward) {
      mergeFeatures(results, articleFreeForward);
    }
    mergeFeatures(results, articleFreeAutocomplete);
    if (!query.force && articleFreeForward) {
      mergeFeatures(results, articleFreeForward);
    }
  }

  return results;
}

export async function searchStadiaPlaces(query: SearchQuery): Promise<{
  results: PlaceSearchResult[];
}> {
  return { results: publicResults(await searchStadiaCandidates(query)) };
}

export function transformPlaceResponse(value: unknown) {
  const [feature] = parseGeocodingResponse(value);
  if (!feature) {
    throw new ApiError(404, 'PLACE_NOT_FOUND', 'No se encontró el lugar solicitado.');
  }

  const coordinates = feature.geometry?.coordinates;
  if (
    !coordinates ||
    !Number.isFinite(coordinates[0]) ||
    !Number.isFinite(coordinates[1]) ||
    coordinates[0] < -180 ||
    coordinates[0] > 180 ||
    coordinates[1] < -90 ||
    coordinates[1] > 90
  ) {
    throw new ApiError(
      502,
      'STADIA_INVALID_RESPONSE',
      'Stadia Maps no devolvió coordenadas válidas para el lugar.',
    );
  }

  return {
    place: {
      id: feature.properties.gid,
      name: feature.properties.name,
      label:
        feature.properties.formatted_address_line ??
        [feature.properties.name, feature.properties.coarse_location]
          .filter(Boolean)
          .join(', '),
      coarseLocation: feature.properties.coarse_location ?? null,
      address: feature.properties.address_components ?? null,
      coordinates: {
        latitude: coordinates[1],
        longitude: coordinates[0],
      },
    },
  };
}
