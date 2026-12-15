export type PlaceSearchResult = {
  id: string;
  name: string;
  type: 'place' | 'address' | 'zone';
  context: string | null;
  provider: 'stadia' | 'tomtom';
  providerType?: 'addresses' | 'streets' | 'intersections' | 'pois' | 'areas';
  distanceKm?: number;
};

export type TomTomSearchStatus =
  | 'not-requested'
  | 'not-configured'
  | 'unavailable'
  | 'used';

export type PlaceSearchResponse = {
  results: PlaceSearchResult[];
  tomtomStatus: TomTomSearchStatus;
};

export type PlaceDetails = {
  id: string;
  name: string;
  label: string;
  coarseLocation: string | null;
  address: Record<string, unknown> | null;
  coordinates: {
    latitude: number;
    longitude: number;
  };
};

export type PlaceDetailsResponse = {
  place: PlaceDetails;
};

export type RouteCoordinate = {
  latitude: number;
  longitude: number;
};

export type RouteManeuver = {
  beginIndex: number;
  endIndex: number;
  type: number;
  text: string;
  voiceTexts: {
    transitionAlert: string | null;
    succinctTransition: string | null;
    preTransition: string | null;
    postTransition: string | null;
  };
  lengthMeters: number;
};

export type RouteAlternative = {
  distanceMeters: number;
  durationSeconds: number;
  points: RouteCoordinate[];
  maneuvers: RouteManeuver[];
};

export type RouteResponse = {
  alternatives: RouteAlternative[];
};

export type RouteRequest = {
  origin: {
    lat: number;
    lon: number;
  };
  destination: {
    lat: number;
    lon: number;
  };
  preferences: {
    avoidHighways: boolean;
    avoidTolls: boolean;
    avoidUnpaved: boolean;
    routeType: 'fastest' | 'shortest';
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isPlaceSearchResult(value: unknown): value is PlaceSearchResult {
  if (!isRecord(value)) {
    return false;
  }
  const { distanceKm, providerType, type } = value;
  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.name) &&
    (type === 'place' || type === 'address' || type === 'zone') &&
    isNullableString(value.context) &&
    (value.provider === 'stadia' || value.provider === 'tomtom') &&
    (providerType === undefined ||
      providerType === 'addresses' ||
      providerType === 'streets' ||
      providerType === 'intersections' ||
      providerType === 'pois' ||
      providerType === 'areas') &&
    (value.provider !== 'tomtom' || providerType !== undefined) &&
    (distanceKm === undefined ||
      (typeof distanceKm === 'number' && Number.isFinite(distanceKm) && distanceKm >= 0))
  );
}

function isPlaceDetails(value: unknown): value is PlaceDetails {
  return (
    isRecord(value) &&
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.name) &&
    isNonEmptyString(value.label) &&
    isNullableString(value.coarseLocation) &&
    (value.address === null || isRecord(value.address)) &&
    isCoordinate(value.coordinates)
  );
}

function isCoordinate(value: unknown): value is RouteCoordinate {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.latitude === 'number' &&
    Number.isFinite(value.latitude) &&
    value.latitude >= -90 &&
    value.latitude <= 90 &&
    typeof value.longitude === 'number' &&
    Number.isFinite(value.longitude) &&
    value.longitude >= -180 &&
    value.longitude <= 180
  );
}

function isRouteManeuver(value: unknown, pointCount: number): value is RouteManeuver {
  if (!isRecord(value) || !isRecord(value.voiceTexts)) {
    return false;
  }
  const { beginIndex, endIndex, lengthMeters, text, type, voiceTexts } = value;
  return (
    typeof beginIndex === 'number' &&
    Number.isInteger(beginIndex) &&
    beginIndex >= 0 &&
    typeof endIndex === 'number' &&
    Number.isInteger(endIndex) &&
    endIndex >= beginIndex &&
    endIndex < pointCount &&
    typeof type === 'number' &&
    Number.isInteger(type) &&
    isNonEmptyString(text) &&
    typeof lengthMeters === 'number' &&
    Number.isFinite(lengthMeters) &&
    lengthMeters >= 0 &&
    isNullableString(voiceTexts.transitionAlert) &&
    isNullableString(voiceTexts.succinctTransition) &&
    isNullableString(voiceTexts.preTransition) &&
    isNullableString(voiceTexts.postTransition)
  );
}

function isRouteAlternative(value: unknown): value is RouteAlternative {
  if (!isRecord(value) || !Array.isArray(value.points) || !Array.isArray(value.maneuvers)) {
    return false;
  }
  const { distanceMeters, durationSeconds, points, maneuvers } = value;
  return (
    typeof distanceMeters === 'number' &&
    Number.isFinite(distanceMeters) &&
    distanceMeters >= 0 &&
    typeof durationSeconds === 'number' &&
    Number.isFinite(durationSeconds) &&
    durationSeconds >= 0 &&
    points.length > 0 &&
    points.every(isCoordinate) &&
    maneuvers.every((maneuver) => isRouteManeuver(maneuver, points.length))
  );
}

export function isPlaceSearchResponse(value: unknown): value is PlaceSearchResponse {
  return (
    isRecord(value) &&
    Array.isArray(value.results) &&
    value.results.every(isPlaceSearchResult) &&
    (value.tomtomStatus === 'not-requested' ||
      value.tomtomStatus === 'not-configured' ||
      value.tomtomStatus === 'unavailable' ||
      value.tomtomStatus === 'used')
  );
}

export function isPlaceDetailsResponse(value: unknown): value is PlaceDetailsResponse {
  return isRecord(value) && isPlaceDetails(value.place);
}

export function isRouteResponse(value: unknown): value is RouteResponse {
  return (
    isRecord(value) &&
    Array.isArray(value.alternatives) &&
    value.alternatives.length > 0 &&
    value.alternatives.length <= 3 &&
    value.alternatives.every(isRouteAlternative)
  );
}
