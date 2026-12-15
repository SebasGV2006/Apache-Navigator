import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getGpsStatus } from '@/services/location/gps-status';
import { colors } from '@/theme/colors';
import type { PlaceSearchResult } from '@/types/api-contracts';
import type { NavigateScreenProps } from './navigate-screen.types';
import { formatPlaceSearchContext, getPlaceSearchIcon } from './search-result-row';

function getMapStatus(props: NavigateScreenProps) {
  if (props.permissionState === 'denied') {
    return 'no-permission' as const;
  }
  if (props.permissionState !== 'granted') {
    return 'searching' as const;
  }
  return getGpsStatus(true, props.location);
}

function getGpsSummary(
  status: ReturnType<typeof getMapStatus>,
  accuracy: number | null | undefined,
): string {
  if (status === 'precise' || status === 'weak') {
    const detail =
      accuracy !== null && accuracy !== undefined && Number.isFinite(accuracy) && accuracy >= 0
        ? ` · ${Math.round(accuracy)} m`
        : '';
    return `${status === 'precise' ? 'GPS preciso' : 'GPS débil'}${detail}`;
  }
  if (status === 'no-permission') {
    return 'GPS sin permiso';
  }
  return 'Buscando GPS';
}

function getGpsColor(status: ReturnType<typeof getMapStatus>): string {
  if (status === 'precise') {
    return colors.success;
  }
  if (status === 'no-permission') {
    return colors.accent;
  }
  return colors.warning;
}

function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toLocaleString('es-CO', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  })} km`;
}

function formatDuration(seconds: number): string {
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) {
    return `${totalMinutes} min`;
  }
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

function getSearchMessage(props: NavigateScreenProps): string | null {
  if (props.searchState === 'details-loading') {
    return 'Consultando el destino…';
  }
  if (props.searchState === 'loading') {
    return 'Buscando destinos…';
  }
  if (props.searchState === 'no-results') {
    return 'No encontramos resultados. Prueba agregar el municipio al texto (por ejemplo, Medellín) o mantén pulsado el mapa para elegir el punto.';
  }
  if (props.searchState === 'network') {
    return 'Sin conexión con el servidor. Revisa la red e inténtalo de nuevo.';
  }
  if (props.searchState === 'rate-limited') {
    return 'Límite de uso alcanzado. Inténtalo más tarde.';
  }
  if (props.searchState === 'error') {
    return props.searchErrorMessage ?? 'No se pudo completar la búsqueda.';
  }
  if (props.query.trim().length > 0 && props.query.trim().length < 3) {
    return 'Escribe al menos 3 caracteres.';
  }
  return null;
}

function getTomTomSearchMessage(props: NavigateScreenProps): string | null {
  if (props.tomtomSearchStatus === 'not-configured') {
    return 'La búsqueda ampliada no está configurada; se muestran los resultados de Stadia Maps.';
  }
  if (props.tomtomSearchStatus === 'unavailable') {
    return 'La búsqueda ampliada no respondió; se muestran los resultados disponibles de Stadia Maps.';
  }
  return null;
}

function getRouteMessage(props: NavigateScreenProps): string | null {
  if (props.routeState === 'waiting-location') {
    if (props.permissionState === 'denied') {
      return 'Permite la ubicación mientras usas la app para calcular la ruta.';
    }
    if (props.permissionState === 'error') {
      return 'No se pudo obtener tu ubicación para calcular la ruta.';
    }
    return 'Esperando una posición GPS para calcular la ruta…';
  }
  if (props.routeState === 'loading') {
    return 'Calculando ruta…';
  }
  if (props.routeState === 'no-route') {
    return 'No se encontró una ruta para este destino.';
  }
  if (props.routeState === 'network') {
    return 'Sin conexión con el servidor. Revisa la red e inténtalo de nuevo.';
  }
  if (props.routeState === 'rate-limited') {
    return 'Límite de uso alcanzado. Inténtalo más tarde.';
  }
  if (props.routeState === 'error') {
    return props.routeErrorMessage ?? 'No se pudo calcular la ruta.';
  }
  return null;
}

export function NavigateScreen(props: NavigateScreenProps) {
  const mapRef = useRef<MapView>(null);
  const inputRef = useRef<TextInputInstance>(null);
  const keyboardVisibleRef = useRef(false);
  const [searchResultsVisible, setSearchResultsVisible] = useState(false);
  const {
    onCenter,
    onClearDestination,
    onMapLongPress,
    onQueryChange,
    onSelectSearchResult,
    onSubmitSearch,
  } = props;
  const status = getMapStatus(props);
  const showSettingsButton =
    props.permissionState === 'denied' || props.permissionState === 'error';
  const selectedAlternative = props.routeAlternatives[props.selectedRouteIndex];
  const routeLines = props.routeAlternatives
    .map((alternative, index) => ({
      alternative,
      index,
      selected: index === props.selectedRouteIndex,
    }))
    .sort((left, right) => Number(left.selected) - Number(right.selected));
  const searchMessage = getSearchMessage(props);
  const tomTomSearchMessage = getTomTomSearchMessage(props);
  const routeMessage = getRouteMessage(props);

  useEffect(() => {
    const keyboardShown = Keyboard.addListener('keyboardDidShow', () => {
      keyboardVisibleRef.current = true;
    });
    const keyboardHidden = Keyboard.addListener('keyboardDidHide', () => {
      keyboardVisibleRef.current = false;
    });
    return () => {
      keyboardShown.remove();
      keyboardHidden.remove();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      Keyboard.dismiss();
      inputRef.current?.blur();
      setSearchResultsVisible(false);
    }, []),
  );

  useEffect(() => {
    if (selectedAlternative && selectedAlternative.points.length > 1) {
      mapRef.current?.fitToCoordinates(selectedAlternative.points, {
        edgePadding: { top: 180, right: 28, bottom: 240, left: 28 },
        animated: true,
      });
    }
  }, [selectedAlternative]);

  const dismissKeyboard = useCallback(() => {
    inputRef.current?.blur();
    Keyboard.dismiss();
  }, []);

  const hideSearchList = useCallback(() => {
    setSearchResultsVisible(false);
    dismissKeyboard();
  }, [dismissKeyboard]);

  const handleQueryChange = useCallback(
    (query: string) => {
      setSearchResultsVisible(true);
      onQueryChange(query);
    },
    [onQueryChange],
  );

  const handleSubmitSearch = useCallback(() => {
    setSearchResultsVisible(true);
    dismissKeyboard();
    onSubmitSearch();
  }, [dismissKeyboard, onSubmitSearch]);

  const handleActivateSearch = useCallback(() => {
    setSearchResultsVisible(false);
    onClearDestination();
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [onClearDestination]);

  const handleSelectResult = useCallback(
    (result: PlaceSearchResult) => {
      setSearchResultsVisible(false);
      const keyboardIsVisible = keyboardVisibleRef.current || Keyboard.isVisible();
      let hideSubscription: ReturnType<typeof Keyboard.addListener> | null = null;
      const requestDetailsAfterHide = () => {
        hideSubscription?.remove();
        requestAnimationFrame(() => onSelectSearchResult(result));
      };

      if (keyboardIsVisible) {
        hideSubscription = Keyboard.addListener('keyboardDidHide', requestDetailsAfterHide);
      }
      dismissKeyboard();
      if (!keyboardIsVisible) {
        requestDetailsAfterHide();
      }
    },
    [dismissKeyboard, onSelectSearchResult],
  );

  const handleCenter = useCallback(() => {
    hideSearchList();
    onCenter();
  }, [hideSearchList, onCenter]);

  const handleMapLongPress = useCallback(
    (coordinate: { latitude: number; longitude: number }) => {
      hideSearchList();
      onMapLongPress(coordinate);
    },
    [hideSearchList, onMapLongPress],
  );

  return (
    <View style={styles.screen}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        region={props.region ?? undefined}
        mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
        userInterfaceStyle="dark"
        showsUserLocation={props.permissionState === 'granted'}
        showsMyLocationButton={false}
        onPress={hideSearchList}
        onPanDrag={hideSearchList}
        onLongPress={(event) => handleMapLongPress(event.nativeEvent.coordinate)}
        onRegionChangeComplete={props.onRegionChangeComplete}>
        {routeLines.map(({ alternative, index, selected }) => (
          <Fragment key={`route-${index}`}>
            <Polyline
              coordinates={alternative.points}
              strokeColor={colors.background}
              strokeWidth={selected ? 12 : 9}
              zIndex={selected ? 2 : 1}
            />
            <Polyline
              coordinates={alternative.points}
              strokeColor={selected ? colors.accent : '#A5AAB3'}
              strokeWidth={selected ? 7 : 4}
              zIndex={selected ? 3 : 1}
            />
          </Fragment>
        ))}
        {props.selectedDestination ? (
          <Marker
            coordinate={props.selectedDestination.coordinates}
            title={props.selectedDestination.name}
            description={props.selectedDestination.label}
          />
        ) : null}
      </MapView>

      <SafeAreaView
        edges={['top', 'left', 'right', 'bottom']}
        pointerEvents="box-none"
        style={styles.overlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          pointerEvents="box-none"
          style={styles.keyboardAvoidingView}>
          <View pointerEvents="box-none" style={styles.overlayContent}>
            <View style={styles.topPanel}>
              <View style={styles.topBar}>
                <View style={styles.gpsBadge}>
                  <View
                    style={[
                      styles.gpsIndicator,
                      { backgroundColor: getGpsColor(status) },
                    ]}
                  />
                  <Text style={styles.gpsSummary}>
                    {getGpsSummary(status, props.location?.coords.accuracy)}
                  </Text>
                </View>
                {showSettingsButton ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={props.onOpenSettings}
                    style={({ pressed }) => [
                      styles.settingsButton,
                      pressed ? styles.buttonPressed : null,
                    ]}>
                    <Text style={styles.settingsLabel}>Ajustes</Text>
                  </Pressable>
                ) : null}
              </View>
              {props.errorMessage ? (
                <Text style={styles.gpsError}>{props.errorMessage}</Text>
              ) : null}

              <View style={styles.searchPanel}>
                {props.selectedDestination ? (
                  <View style={styles.selectedDestinationField}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Cambiar destino"
                      onPress={handleActivateSearch}
                      style={({ pressed }) => [
                        styles.selectedDestinationName,
                        pressed ? styles.buttonPressed : null,
                      ]}>
                      <Text numberOfLines={1} style={styles.selectedDestinationText}>
                        {props.selectedDestination.name}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Borrar destino"
                      onPress={handleActivateSearch}
                      style={({ pressed }) => [
                        styles.clearDestinationButton,
                        pressed ? styles.buttonPressed : null,
                      ]}>
                      <Text style={styles.clearDestinationLabel}>×</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.inputRow}>
                    <TextInput
                      accessibilityLabel="Buscar destino"
                      autoCapitalize="none"
                      autoCorrect={false}
                      onChangeText={handleQueryChange}
                      onFocus={() => setSearchResultsVisible(true)}
                      onSubmitEditing={handleSubmitSearch}
                      placeholder="¿A dónde vamos?"
                      placeholderTextColor={colors.secondary}
                      ref={inputRef}
                      returnKeyType="search"
                      returnKeyLabel="Buscar"
                      style={styles.searchInput}
                      value={props.query}
                    />
                    {props.searchState === 'loading' ? (
                      <ActivityIndicator color={colors.accent} />
                    ) : null}
                  </View>
                )}
                {props.showSearchBiasHint ? (
                  <Text style={styles.biasHint}>
                    Activa la ubicación para ver primero lo más cercano.
                  </Text>
                ) : null}
                {searchMessage ? <Text style={styles.message}>{searchMessage}</Text> : null}
                {tomTomSearchMessage ? (
                  <Text style={styles.message}>{tomTomSearchMessage}</Text>
                ) : null}
                {searchResultsVisible && props.searchResults.length > 0 ? (
                  <ScrollView
                    keyboardShouldPersistTaps="always"
                    keyboardDismissMode="on-drag"
                    onScrollBeginDrag={dismissKeyboard}
                    showsVerticalScrollIndicator
                    style={styles.searchResults}>
                    {props.searchResults.map((result) => {
                      const rowContext =
                        formatPlaceSearchContext(result) ||
                        'Contexto no disponible';
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${result.name}. ${rowContext}`}
                          key={`${result.provider}:${result.id}`}
                          onPress={() => handleSelectResult(result)}
                          style={({ pressed }) => [
                            styles.searchResult,
                            pressed ? styles.buttonPressed : null,
                          ]}>
                          <View
                            accessible={false}
                            style={[
                              styles.resultIcon,
                              result.type === 'place'
                                ? styles.placeIcon
                                : result.type === 'address'
                                  ? styles.addressIcon
                                  : styles.zoneIcon,
                            ]}>
                            <Text style={styles.resultIconText}>
                              {getPlaceSearchIcon(result.type)}
                            </Text>
                          </View>
                          <View style={styles.resultText}>
                            <Text numberOfLines={2} style={styles.resultTitle}>
                              {result.name}
                            </Text>
                            <Text numberOfLines={2} style={styles.resultLabel}>
                              {rowContext}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}
              </View>
            </View>

            <View style={styles.mapControls}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Centrar en mi posición"
                disabled={!props.location}
                onPress={handleCenter}
                style={({ pressed }) => [
                  styles.centerButton,
                  pressed && props.location ? styles.buttonPressed : null,
                  !props.location ? styles.buttonDisabled : null,
                ]}>
                <Text style={styles.controlLabel}>Centrar</Text>
              </Pressable>
              <View style={styles.zoomControls}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Acercar mapa"
                  disabled={!props.region}
                  onPress={props.onZoomIn}
                  style={({ pressed }) => [
                    styles.zoomButton,
                    pressed && props.region ? styles.buttonPressed : null,
                    !props.region ? styles.buttonDisabled : null,
                  ]}>
                  <Text style={styles.zoomLabel}>+</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Alejar mapa"
                  disabled={!props.region}
                  onPress={props.onZoomOut}
                  style={({ pressed }) => [
                    styles.zoomButton,
                    pressed && props.region ? styles.buttonPressed : null,
                    !props.region ? styles.buttonDisabled : null,
                  ]}>
                  <Text style={styles.zoomLabel}>−</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.bottomPanel}>
              {props.selectedDestination ? (
                <ScrollView
                  keyboardShouldPersistTaps="always"
                  keyboardDismissMode="on-drag"
                  showsVerticalScrollIndicator={false}
                  style={styles.routePanelScroll}
                  contentContainerStyle={styles.bottomPanelContent}>
                  <Text style={styles.destinationTitle}>Destino</Text>
                  <Text numberOfLines={2} style={styles.destinationLabel}>
                    {props.selectedDestination.label}
                  </Text>

                  {routeMessage ? (
                    <View style={styles.routeMessageRow}>
                      {props.routeState === 'loading' ||
                      props.routeState === 'waiting-location' ? (
                        <ActivityIndicator color={colors.warning} />
                      ) : null}
                      <Text style={styles.message}>{routeMessage}</Text>
                      {props.routeState === 'network' ||
                      props.routeState === 'rate-limited' ||
                      props.routeState === 'error' ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={props.onRetryRoute}
                          style={({ pressed }) => [
                            styles.retryButton,
                            pressed ? styles.buttonPressed : null,
                          ]}>
                          <Text style={styles.retryLabel}>Reintentar</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}

                  {props.routeAlternatives.length > 0 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.alternatives}>
                      {props.routeAlternatives.map((alternative, index) => {
                        const selected = index === props.selectedRouteIndex;
                        return (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            key={`alternative-${index}`}
                            onPress={() => props.onSelectRoute(index)}
                            style={({ pressed }) => [
                              styles.alternative,
                              selected ? styles.alternativeSelected : null,
                              pressed ? styles.buttonPressed : null,
                            ]}>
                            <Text style={styles.alternativeTitle}>
                              {index === 0 ? 'Principal' : `Alternativa ${index}`}
                            </Text>
                            <Text style={styles.alternativeValue}>
                              {formatDistance(alternative.distanceMeters)}
                            </Text>
                            <Text style={styles.alternativeValue}>
                              {formatDuration(alternative.durationSeconds)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  ) : null}

                  <Text style={styles.warning}>
                    La ruta es orientativa; respeta la señalización.
                  </Text>
                  {props.guidanceNotice ? (
                    <Text style={styles.guidanceNotice}>{props.guidanceNotice}</Text>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    disabled={!selectedAlternative || props.routeState !== 'ready'}
                    onPress={props.onStartGuidance}
                    style={({ pressed }) => [
                      styles.startButton,
                      pressed && selectedAlternative ? styles.buttonPressed : null,
                      !selectedAlternative || props.routeState !== 'ready'
                        ? styles.buttonDisabled
                        : null,
                    ]}>
                    <Text style={styles.startLabel}>Iniciar</Text>
                  </Pressable>
                  <Text style={styles.attribution}>© Stadia Maps, © OpenStreetMap</Text>
                </ScrollView>
              ) : (
                <View style={styles.emptyPanelContent}>
                  <Text style={styles.emptyPanelTitle}>Elige tu destino</Text>
                  <Text style={styles.destinationLabel}>
                    Busca un lugar o mantén pulsado el mapa.
                  </Text>
                  <Text style={styles.attribution}>© Stadia Maps, © OpenStreetMap</Text>
                </View>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  overlayContent: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 8,
  },
  topPanel: {
    gap: 8,
    maxHeight: '60%',
    flexShrink: 1,
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  gpsBadge: {
    minHeight: 44,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#343B46',
    backgroundColor: 'rgba(23, 27, 34, 0.96)',
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  gpsIndicator: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  gpsSummary: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  gpsError: {
    paddingHorizontal: 12,
    color: colors.warning,
    fontSize: 13,
  },
  settingsButton: {
    minWidth: 56,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(23, 27, 34, 0.96)',
  },
  settingsLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  searchPanel: {
    gap: 8,
    padding: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#343B46',
    backgroundColor: 'rgba(23, 27, 34, 0.97)',
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  inputRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 10,
    borderWidth: 1,
    borderColor: '#2A303A',
    borderRadius: 15,
    backgroundColor: colors.background,
  },
  searchInput: {
    flex: 1,
    minHeight: 56,
    paddingHorizontal: 14,
    color: colors.text,
    fontSize: 16,
  },
  selectedDestinationField: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 15,
    backgroundColor: colors.background,
  },
  selectedDestinationName: {
    flex: 1,
    minHeight: 56,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  selectedDestinationText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  clearDestinationButton: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearDestinationLabel: {
    color: colors.secondary,
    fontSize: 30,
    lineHeight: 34,
  },
  biasHint: {
    color: colors.warning,
    fontSize: 13,
    lineHeight: 18,
  },
  searchResults: {
    maxHeight: 300,
    flexGrow: 0,
    borderRadius: 14,
    backgroundColor: 'rgba(9, 11, 15, 0.42)',
  },
  searchResult: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#3A414C',
  },
  resultIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  placeIcon: {
    backgroundColor: '#2A171D',
  },
  addressIcon: {
    backgroundColor: '#222A36',
  },
  zoneIcon: {
    backgroundColor: '#25302D',
  },
  resultIconText: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '700',
  },
  resultText: {
    flex: 1,
    gap: 4,
  },
  resultTitle: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '700',
  },
  resultLabel: {
    color: colors.secondary,
    fontSize: 13,
    lineHeight: 17,
  },
  mapControls: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 'auto',
    marginBottom: 6,
  },
  centerButton: {
    minWidth: 112,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#343B46',
    borderRadius: 18,
    backgroundColor: 'rgba(23, 27, 34, 0.97)',
    shadowColor: '#000000',
    shadowOpacity: 0.24,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  zoomControls: {
    gap: 8,
  },
  zoomButton: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#343B46',
    borderRadius: 18,
    backgroundColor: 'rgba(23, 27, 34, 0.97)',
    shadowColor: '#000000',
    shadowOpacity: 0.24,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  controlLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  zoomLabel: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '700',
  },
  bottomPanel: {
    maxHeight: '42%',
    flexGrow: 0,
    borderWidth: 1,
    borderColor: '#343B46',
    borderRadius: 22,
    backgroundColor: 'rgba(23, 27, 34, 0.98)',
    shadowColor: '#000000',
    shadowOpacity: 0.26,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  routePanelScroll: {
    flexGrow: 0,
  },
  bottomPanelContent: {
    gap: 8,
    padding: 14,
  },
  emptyPanelContent: {
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  emptyPanelTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  destinationTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  destinationLabel: {
    color: colors.secondary,
    fontSize: 14,
  },
  routeMessageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  message: {
    flexShrink: 1,
    color: colors.secondary,
    fontSize: 14,
    lineHeight: 19,
  },
  retryButton: {
    justifyContent: 'center',
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.background,
  },
  retryLabel: {
    color: colors.text,
    fontWeight: '700',
  },
  alternatives: {
    gap: 8,
  },
  alternative: {
    justifyContent: 'center',
    minWidth: 116,
    minHeight: 72,
    gap: 2,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#737A85',
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  alternativeSelected: {
    borderColor: colors.accent,
    backgroundColor: '#2A171D',
  },
  alternativeTitle: {
    color: colors.secondary,
    fontSize: 12,
    fontWeight: '700',
  },
  alternativeValue: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  warning: {
    color: colors.warning,
    fontSize: 13,
    lineHeight: 18,
  },
  guidanceNotice: {
    color: colors.secondary,
    fontSize: 13,
  },
  startButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: colors.accent,
  },
  startLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  attribution: {
    color: colors.secondary,
    fontSize: 11,
    textAlign: 'center',
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
});
