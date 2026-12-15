import type { LocationObject } from 'expo-location';
import type { Region } from 'react-native-maps';

import type {
  PlaceSearchResult,
  RouteAlternative,
  RouteCoordinate,
  TomTomSearchStatus,
} from '@/types/api-contracts';

export type NavigatePermissionState = 'checking' | 'granted' | 'denied' | 'error';
export type SearchState =
  | 'idle'
  | 'loading'
  | 'details-loading'
  | 'no-results'
  | 'network'
  | 'rate-limited'
  | 'error';
export type RouteState =
  | 'idle'
  | 'waiting-location'
  | 'loading'
  | 'ready'
  | 'no-route'
  | 'network'
  | 'rate-limited'
  | 'error';

export type SelectedDestination = {
  name: string;
  label: string;
  coordinates: RouteCoordinate;
};

export type NavigateScreenProps = {
  permissionState: NavigatePermissionState;
  location: LocationObject | null;
  region: Region | null;
  errorMessage: string | null;
  onRegionChangeComplete: (region: Region) => void;
  onCenter: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onOpenSettings: () => void;
  query: string;
  onQueryChange: (query: string) => void;
  onSubmitSearch: () => void;
  onClearDestination: () => void;
  showSearchBiasHint: boolean;
  searchState: SearchState;
  searchResults: PlaceSearchResult[];
  searchErrorMessage: string | null;
  tomtomSearchStatus: TomTomSearchStatus;
  onSelectSearchResult: (result: PlaceSearchResult) => void;
  selectedDestination: SelectedDestination | null;
  onMapLongPress: (coordinate: RouteCoordinate) => void;
  routeState: RouteState;
  routeErrorMessage: string | null;
  routeAlternatives: RouteAlternative[];
  selectedRouteIndex: number;
  onSelectRoute: (index: number) => void;
  onRetryRoute: () => void;
  onStartGuidance: () => void;
  guidanceNotice: string | null;
};
