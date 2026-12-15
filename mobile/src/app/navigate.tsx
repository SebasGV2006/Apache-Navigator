import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import type { Region } from 'react-native-maps';

import { NavigateScreen } from '@/features/navigation/navigate-screen';
import type {
  NavigatePermissionState,
  RouteState,
  SearchState,
  SelectedDestination,
} from '@/features/navigation/navigate-screen.types';
import {
  getPlaceDetails,
  getRoute,
  searchPlaces,
} from '@/services/api/navigation';
import { ApiError } from '@/services/api/api-error';
import {
  stopLocationUpdates,
  subscribeToLocationUpdates,
} from '@/services/location/location-subscription';
import type {
  PlaceSearchResult,
  RouteAlternative,
  TomTomSearchStatus,
} from '@/types/api-contracts';
import { useLocationStore } from '@/store/location-store';
import { useSettingsStore } from '@/store/settings-store';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
}

function getNetworkState(error: unknown): 'network' | 'rate-limited' | 'error' {
  if (error instanceof ApiError) {
    if (error.code === 'network' || error.code === 'timeout') {
      return 'network';
    }
    if (error.statusCode === 429) {
      return 'rate-limited';
    }
  }
  return 'error';
}

function getRouteErrorState(error: unknown): RouteState {
  if (error instanceof ApiError && error.statusCode === 404) {
    return 'no-route';
  }
  return getNetworkState(error);
}

function getRegionDelta(value: number, multiplier: number): number {
  return Math.min(1.5, Math.max(0.0005, value * multiplier));
}

export default function NavigateRoute() {
  const [permissionState, setPermissionState] = useState<NavigatePermissionState>('checking');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [region, setRegion] = useState<Region | null>(null);
  const [query, setQuery] = useState('');
  const [hasVisibleMapCenter, setHasVisibleMapCenter] = useState(false);
  const [searchState, setSearchState] = useState<SearchState>('idle');
  const [searchResults, setSearchResults] = useState<PlaceSearchResult[]>([]);
  const [searchErrorMessage, setSearchErrorMessage] = useState<string | null>(null);
  const [tomtomSearchStatus, setTomtomSearchStatus] =
    useState<TomTomSearchStatus>('not-requested');
  const [selectedDestination, setSelectedDestination] =
    useState<SelectedDestination | null>(null);
  const [routeState, setRouteState] = useState<RouteState>('idle');
  const [routeErrorMessage, setRouteErrorMessage] = useState<string | null>(null);
  const [routeAlternatives, setRouteAlternatives] = useState<RouteAlternative[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [routeRetryCount, setRouteRetryCount] = useState(0);
  const [guidanceNotice, setGuidanceNotice] = useState<string | null>(null);
  const [searchRevision, setSearchRevision] = useState(0);
  const regionRef = useRef<Region | null>(null);
  const mapCenterRef = useRef<{ latitude: number; longitude: number } | null>(null);
  const forceSearchRef = useRef(false);
  const searchAbortRef = useRef<AbortController | null>(null);
  const detailsAbortRef = useRef<AbortController | null>(null);
  const routeAbortRef = useRef<AbortController | null>(null);
  const location = useLocationStore((store) => store.currentLocation);
  const startTracking = useLocationStore((store) => store.startTracking);
  const setCurrentLocation = useLocationStore((store) => store.setCurrentLocation);
  const setPermissionGranted = useLocationStore((store) => store.setPermissionGranted);
  const resetPermission = useLocationStore((store) => store.resetPermission);
  const stopTracking = useLocationStore((store) => store.stopTracking);
  const avoidHighways = useSettingsStore((store) => store.settings.avoidHighways);
  const avoidTolls = useSettingsStore((store) => store.settings.avoidTolls);
  const avoidUnpaved = useSettingsStore((store) => store.settings.avoidUnpaved);
  const routeType = useSettingsStore((store) => store.settings.routeType);
  const hasLocation = location !== null;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      let unsubscribe: (() => void) | null = null;
      if (useLocationStore.getState().currentLocation) {
        regionRef.current = null;
        setRegion(null);
      }

      const requestForegroundLocation = async () => {
        setPermissionState('checking');
        setErrorMessage(null);
        if (Platform.OS === 'web') {
          return;
        }

        let permission: Location.LocationPermissionResponse;
        try {
          permission = await Location.getForegroundPermissionsAsync();
          if (!permission.granted && permission.canAskAgain) {
            permission = await Location.requestForegroundPermissionsAsync();
          }
        } catch (error) {
          if (active) {
            setPermissionState('error');
            setErrorMessage(getErrorMessage(error));
            resetPermission();
          }
          return;
        }

        if (!active) {
          return;
        }

        setPermissionState(permission.granted ? 'granted' : 'denied');
        setPermissionGranted(permission.granted);
        if (!permission.granted) {
          return;
        }

        startTracking();
        try {
          unsubscribe = await subscribeToLocationUpdates(
            (nextLocation) => {
              if (!active) {
                return;
              }
              setCurrentLocation(nextLocation);
              if (!regionRef.current) {
                const initialRegion = {
                  latitude: nextLocation.coords.latitude,
                  longitude: nextLocation.coords.longitude,
                  latitudeDelta: 0.01,
                  longitudeDelta: 0.01,
                };
                regionRef.current = initialRegion;
                setRegion(initialRegion);
              }
              setErrorMessage(null);
            },
            (reason) => {
              if (active) {
                setErrorMessage(reason);
                stopLocationUpdates();
                stopTracking();
              }
            },
          );
          if (!active) {
            unsubscribe();
            unsubscribe = null;
          }
        } catch (error) {
          if (active) {
            setErrorMessage(getErrorMessage(error));
            stopTracking();
          }
        }
      };

      void requestForegroundLocation();
      return () => {
        active = false;
        unsubscribe?.();
        stopLocationUpdates();
        stopTracking();
      };
    }, [
      resetPermission,
      setCurrentLocation,
      setPermissionGranted,
      startTracking,
      stopTracking,
    ]),
  );

  useEffect(
    () => () => {
      searchAbortRef.current?.abort();
      detailsAbortRef.current?.abort();
      routeAbortRef.current?.abort();
    },
    [],
  );

  useEffect(() => {
    searchAbortRef.current?.abort();
    const trimmedQuery = query.trim();
    const forceSearch = forceSearchRef.current;
    forceSearchRef.current = false;
    if (trimmedQuery.length < 3) {
      return;
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;
    const timeoutId = setTimeout(() => {
      setSearchState('loading');
      setSearchErrorMessage(null);
      const currentLocation = useLocationStore.getState().currentLocation;
      const currentRegion = regionRef.current ?? mapCenterRef.current;
      const searchBias = currentLocation
        ? {
            latitude: currentLocation.coords.latitude,
            longitude: currentLocation.coords.longitude,
          }
        : currentRegion
          ? {
              latitude: currentRegion.latitude,
              longitude: currentRegion.longitude,
            }
          : null;
      void searchPlaces(
        trimmedQuery,
        searchBias,
        forceSearch,
        controller.signal,
      ).then(
        (response) => {
          if (!controller.signal.aborted) {
            setSearchResults(response.results);
            setTomtomSearchStatus(response.tomtomStatus);
            setSearchState(response.results.length > 0 ? 'idle' : 'no-results');
          }
        },
        (error: unknown) => {
          if (controller.signal.aborted || (error instanceof ApiError && error.code === 'aborted')) {
            return;
          }
          setSearchResults([]);
          setSearchErrorMessage(getErrorMessage(error));
          setSearchState(getNetworkState(error));
        },
      );
    }, forceSearch ? 0 : 400);

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
      if (searchAbortRef.current === controller) {
        searchAbortRef.current = null;
      }
    };
  }, [query, searchRevision]);

  useEffect(() => {
    routeAbortRef.current?.abort();
    routeAbortRef.current = null;
    if (!selectedDestination) {
      return;
    }
    if (!hasLocation) {
      void Promise.resolve().then(() => {
        setRouteAlternatives([]);
        setRouteState('waiting-location');
        setRouteErrorMessage(null);
      });
      return;
    }

    const currentLocation = useLocationStore.getState().currentLocation;
    if (!currentLocation) {
      void Promise.resolve().then(() => setRouteState('waiting-location'));
      return;
    }

    const controller = new AbortController();
    routeAbortRef.current = controller;
    void Promise.resolve()
      .then(() => {
        if (controller.signal.aborted) {
          return null;
        }
        setRouteState('loading');
        setRouteAlternatives([]);
        setSelectedRouteIndex(0);
        setRouteErrorMessage(null);
        return getRoute(
          {
            origin: {
              lat: currentLocation.coords.latitude,
              lon: currentLocation.coords.longitude,
            },
            destination: {
              lat: selectedDestination.coordinates.latitude,
              lon: selectedDestination.coordinates.longitude,
            },
            preferences: {
              avoidHighways,
              avoidTolls,
              avoidUnpaved,
              routeType,
            },
          },
          controller.signal,
        );
      })
      .then(
        (response) => {
          if (response && !controller.signal.aborted) {
            setRouteAlternatives(response.alternatives);
            setSelectedRouteIndex(0);
            setRouteState('ready');
          }
        },
        (error: unknown) => {
          if (controller.signal.aborted || (error instanceof ApiError && error.code === 'aborted')) {
            return;
          }
          setRouteErrorMessage(getErrorMessage(error));
          setRouteState(getRouteErrorState(error));
        },
      );

    return () => {
      controller.abort();
      if (routeAbortRef.current === controller) {
        routeAbortRef.current = null;
      }
    };
  }, [
    selectedDestination,
    hasLocation,
    avoidHighways,
    avoidTolls,
    avoidUnpaved,
    routeType,
    routeRetryCount,
  ]);

  const handleQueryChange = useCallback((nextQuery: string) => {
    detailsAbortRef.current?.abort();
    detailsAbortRef.current = null;
    setSearchState('idle');
    setSearchResults([]);
    setSearchErrorMessage(null);
    setTomtomSearchStatus('not-requested');
    forceSearchRef.current = false;
    setQuery(nextQuery);
  }, []);

  const handleSubmitSearch = useCallback(() => {
    if (query.trim().length < 3) {
      return;
    }
    forceSearchRef.current = true;
    setSearchRevision((revision) => revision + 1);
  }, [query]);

  const handleClearDestination = useCallback(() => {
    searchAbortRef.current?.abort();
    detailsAbortRef.current?.abort();
    setSelectedDestination(null);
    setQuery('');
    setSearchResults([]);
    setSearchState('idle');
    setSearchErrorMessage(null);
    setTomtomSearchStatus('not-requested');
    setRouteAlternatives([]);
    setSelectedRouteIndex(0);
    setRouteState('idle');
    setRouteErrorMessage(null);
    setGuidanceNotice(null);
  }, []);

  const handleSelectSearchResult = useCallback(async (result: PlaceSearchResult) => {
    searchAbortRef.current?.abort();
    setSearchResults([]);
    setSearchState('details-loading');
    setSearchErrorMessage(null);
    detailsAbortRef.current?.abort();
    const controller = new AbortController();
    detailsAbortRef.current = controller;
    try {
      const response = await getPlaceDetails(
        result.id,
        controller.signal,
        result.provider,
        result.providerType,
      );
      if (controller.signal.aborted) {
        return;
      }
      setSelectedDestination({
        name: response.place.name,
        label: response.place.label,
        coordinates: response.place.coordinates,
      });
      setGuidanceNotice(null);
      setQuery('');
      setSearchState('idle');
      setRouteAlternatives([]);
    } catch (error) {
      if (controller.signal.aborted || (error instanceof ApiError && error.code === 'aborted')) {
        return;
      }
      setSearchErrorMessage(getErrorMessage(error));
      setSearchState(getNetworkState(error));
    } finally {
      if (detailsAbortRef.current === controller) {
        detailsAbortRef.current = null;
      }
    }
  }, []);

  const handleMapLongPress = useCallback((coordinate: { latitude: number; longitude: number }) => {
    searchAbortRef.current?.abort();
    detailsAbortRef.current?.abort();
    detailsAbortRef.current = null;
    setQuery('');
    setSearchResults([]);
    setSearchState('idle');
    setSearchErrorMessage(null);
    setTomtomSearchStatus('not-requested');
    setSelectedDestination({
      name: 'Punto del mapa',
      label: 'Destino elegido en el mapa',
      coordinates: coordinate,
    });
    setRouteAlternatives([]);
    setGuidanceNotice(null);
  }, []);

  const handleRegionChangeComplete = useCallback(
    (nextRegion: Region) => {
      regionRef.current = nextRegion;
      mapCenterRef.current = {
        latitude: nextRegion.latitude,
        longitude: nextRegion.longitude,
      };
      setHasVisibleMapCenter(true);
      setRegion(nextRegion);
    },
    [],
  );

  const centerMap = useCallback(() => {
    if (!location) {
      return;
    }
    const currentRegion = regionRef.current;
    const nextRegion = {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      latitudeDelta: currentRegion?.latitudeDelta ?? 0.01,
      longitudeDelta: currentRegion?.longitudeDelta ?? 0.01,
    };
    regionRef.current = nextRegion;
    setRegion(nextRegion);
  }, [location]);

  const zoomMap = useCallback((multiplier: number) => {
    const currentRegion = regionRef.current;
    if (!currentRegion) {
      return;
    }
    const nextRegion = {
      ...currentRegion,
      latitudeDelta: getRegionDelta(currentRegion.latitudeDelta, multiplier),
      longitudeDelta: getRegionDelta(currentRegion.longitudeDelta, multiplier),
    };
    regionRef.current = nextRegion;
    setRegion(nextRegion);
  }, []);

  const openIosSettings = useCallback(async () => {
    try {
      await Linking.openURL('app-settings:');
    } catch (error) {
      setErrorMessage(`No se pudieron abrir los ajustes de iOS: ${getErrorMessage(error)}`);
    }
  }, []);

  return (
    <NavigateScreen
      permissionState={permissionState}
      location={location}
      region={region}
      errorMessage={errorMessage}
      onRegionChangeComplete={handleRegionChangeComplete}
      onCenter={centerMap}
      onZoomIn={() => zoomMap(0.5)}
      onZoomOut={() => zoomMap(2)}
      onOpenSettings={() => void openIosSettings()}
      query={query}
      onQueryChange={handleQueryChange}
      onSubmitSearch={handleSubmitSearch}
      onClearDestination={handleClearDestination}
      showSearchBiasHint={location === null && !hasVisibleMapCenter}
      searchState={searchState}
      searchResults={searchResults}
      searchErrorMessage={searchErrorMessage}
      tomtomSearchStatus={tomtomSearchStatus}
      onSelectSearchResult={(result) => void handleSelectSearchResult(result)}
      selectedDestination={selectedDestination}
      onMapLongPress={handleMapLongPress}
      routeState={routeState}
      routeErrorMessage={routeErrorMessage}
      routeAlternatives={routeAlternatives}
      selectedRouteIndex={selectedRouteIndex}
      onSelectRoute={setSelectedRouteIndex}
      onRetryRoute={() => setRouteRetryCount((count) => count + 1)}
      onStartGuidance={() => setGuidanceNotice('El guiado todavía no está disponible.')}
      guidanceNotice={guidanceNotice}
    />
  );
}
