export type PlaceProvider = 'stadia' | 'tomtom';

export type TomTomDetailsType =
  | 'addresses'
  | 'streets'
  | 'intersections'
  | 'pois'
  | 'areas';

export type PlaceSearchResult = {
  id: string;
  name: string;
  type: 'place' | 'address' | 'zone';
  context: string | null;
  provider: PlaceProvider;
  providerType?: TomTomDetailsType;
  distanceKm?: number;
};

export type PlaceSearchCandidate = PlaceSearchResult & {
  point: { latitude: number; longitude: number } | null;
  contextDepth: number;
};

export type TomTomSearchStatus =
  | 'not-requested'
  | 'not-configured'
  | 'unavailable'
  | 'used';
