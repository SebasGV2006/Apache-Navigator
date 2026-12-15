import { ApiError } from '../stadia/errors.ts';
import type {
  PlaceDetailsQuery,
  SearchQuery,
} from '../stadia/schemas.ts';
import type {
  PlaceSearchCandidate,
  TomTomDetailsType,
} from '../search/place-types.ts';
import { requestTomTomJson } from './client.ts';
import {
  tomTomDiscoverResponseSchema,
  tomTomPlaceDetailsSchema,
} from './schemas.ts';

const resultLimit = 15;

function parseDiscoverResponse(value: unknown) {
  const parsed = tomTomDiscoverResponseSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError(
      502,
      'TOMTOM_INVALID_RESPONSE',
      'TomTom devolvió resultados con un formato no válido.',
    );
  }
  return parsed.data.results;
}

function getTomTomDetailsType(type: string): TomTomDetailsType {
  switch (type) {
    case 'poi':
      return 'pois';
    case 'address':
      return 'addresses';
    case 'street':
      return 'streets';
    case 'intersection':
      return 'intersections';
    default:
      return 'areas';
  }
}

function getContextParts(subtitles: string[] | undefined): string[] {
  return (subtitles ?? []).map((part) => part.trim()).filter(Boolean);
}

export async function searchTomTomPlaces(
  query: SearchQuery,
): Promise<PlaceSearchCandidate[]> {
  const point =
    query.lat !== undefined && query.lon !== undefined
      ? {
          type: 'point',
          coordinates: [query.lon, query.lat],
        }
      : null;

  const response = await requestTomTomJson('/maps/orbis/places/discover', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': 'es-CO,es;q=0.9',
      Attributes: 'results(id,type,title,subtitles,position,address,distanceInMeters)',
    },
    body: JSON.stringify({
      query: query.q,
      limit: resultLimit,
      filters: {
        types: ['poi', 'address', 'street', 'intersection', 'area'],
        countryCodesIso2: ['CO'],
      },
      ...(point
        ? {
            origin: point,
            preferences: { geometry: point },
          }
        : {}),
    }),
  });
  const results = parseDiscoverResponse(response);

  return results.map((result) => {
    const contextParts = getContextParts(result.subtitles);
    const [longitude, latitude] = result.position.coordinates;
    return {
      id: result.id,
      name: result.title,
      type:
        result.type === 'poi'
          ? 'place'
          : result.type === 'area'
            ? 'zone'
            : 'address',
      context: contextParts.length > 0 ? contextParts.join(', ') : null,
      provider: 'tomtom',
      providerType: getTomTomDetailsType(result.type),
      ...(result.distanceInMeters === undefined
        ? {}
        : { distanceKm: result.distanceInMeters / 1000 }),
      point: { latitude, longitude },
      contextDepth: contextParts.length,
    };
  });
}

export async function getTomTomPlaceDetails(query: PlaceDetailsQuery) {
  if (!query.providerType) {
    throw new ApiError(
      400,
      'INVALID_REQUEST',
      'El tipo del lugar de TomTom es obligatorio.',
    );
  }
  const path = `/maps/orbis/places/details/${query.providerType}/${encodeURIComponent(query.id)}`;
  const response = await requestTomTomJson(path, {
    headers: {
      Attributes: 'id,type,title,subtitles,position,address',
    },
  });
  const parsed = tomTomPlaceDetailsSchema.safeParse(response);
  if (!parsed.success) {
    throw new ApiError(
      502,
      'TOMTOM_INVALID_RESPONSE',
      'TomTom devolvió el detalle con un formato no válido.',
    );
  }

  const place = parsed.data;
  const [longitude, latitude] = place.position.coordinates;
  const contextParts = getContextParts(place.subtitles);
  const address = place.address ?? null;
  return {
    place: {
      id: place.id,
      name: place.title,
      label: [place.title, ...contextParts].join(', '),
      coarseLocation: contextParts.slice(1).join(', ') || null,
      address,
      coordinates: {
        latitude,
        longitude,
      },
    },
  };
}

