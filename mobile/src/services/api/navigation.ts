import { getApiBaseUrl } from './api-url';
import { getJson, postJson } from './http-client';
import {
  isPlaceDetailsResponse,
  isPlaceSearchResponse,
  isRouteResponse,
} from '@/types/api-contracts';
import type {
  PlaceDetailsResponse,
  PlaceSearchResponse,
  RouteRequest,
  RouteResponse,
} from '@/types/api-contracts';

function apiUrl(path: string, query?: Record<string, string>): string {
  const url = new URL(path, getApiBaseUrl());
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }
  }
  return url.toString();
}

export function searchPlaces(
  query: string,
  coordinates: { latitude: number; longitude: number } | null,
  forceSearch: boolean,
  signal: AbortSignal,
): Promise<PlaceSearchResponse> {
  const params: Record<string, string> = { q: query };
  if (forceSearch) {
    params.force = '1';
  }
  if (coordinates) {
    params.lat = String(coordinates.latitude);
    params.lon = String(coordinates.longitude);
  }
  return getJson(apiUrl('/api/search', params), isPlaceSearchResponse, { signal });
}

export function getPlaceDetails(
  id: string,
  signal: AbortSignal,
  provider: 'stadia' | 'tomtom' = 'stadia',
  providerType?: 'addresses' | 'streets' | 'intersections' | 'pois' | 'areas',
): Promise<PlaceDetailsResponse> {
  return getJson(
    apiUrl('/api/place', {
      id,
      provider,
      ...(providerType === undefined ? {} : { providerType }),
    }),
    isPlaceDetailsResponse,
    { signal },
  );
}

export function getRoute(
  request: RouteRequest,
  signal: AbortSignal,
): Promise<RouteResponse> {
  return postJson(apiUrl('/api/route'), request, isRouteResponse, { signal });
}
