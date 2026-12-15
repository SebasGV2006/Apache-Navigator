import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';

import { GpsStatusCard } from '@/components/gps-status-card';
import { getGpsStatus } from '@/services/location/gps-status';
import { useLocationStore } from '@/store/location-store';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudo consultar el permiso de ubicación.';
}

function getAccuracyDetail(accuracy: number | null): string {
  if (accuracy === null || !Number.isFinite(accuracy) || accuracy < 0) {
    return 'Última lectura recibida; precisión no disponible.';
  }
  return `Última lectura: precisión de ${accuracy.toFixed(0)} m.`;
}

export function HomeGpsStatusCard() {
  const permissionGranted = useLocationStore((store) => store.permissionGranted);
  const isTracking = useLocationStore((store) => store.isTracking);
  const currentLocation = useLocationStore((store) => store.currentLocation);
  const setPermissionGranted = useLocationStore((store) => store.setPermissionGranted);
  const [permissionError, setPermissionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Location.getForegroundPermissionsAsync().then(
      (permission) => {
        if (active) {
          setPermissionError(null);
          setPermissionGranted(permission.granted);
        }
      },
      (error: unknown) => {
        if (active) {
          setPermissionError(getErrorMessage(error));
        }
      },
    );

    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void Location.getForegroundPermissionsAsync().then(
          (permission) => {
            if (active) {
              setPermissionError(null);
              setPermissionGranted(permission.granted);
            }
          },
          (error: unknown) => {
            if (active) {
              setPermissionError(getErrorMessage(error));
            }
          },
        );
      }
    });

    return () => {
      active = false;
      appStateSubscription.remove();
    };
  }, [setPermissionGranted]);

  const status =
    permissionError || permissionGranted === null
      ? 'searching'
      : permissionGranted
        ? isTracking
          ? getGpsStatus(true, currentLocation)
          : currentLocation
            ? getGpsStatus(true, currentLocation)
            : 'ready'
        : 'no-permission';

  const detail = permissionError
    ? 'No se pudo comprobar el permiso de ubicación.'
    : permissionGranted === null
      ? 'Comprobando el permiso de ubicación…'
      : !permissionGranted
        ? 'Permite la ubicación al usar la app para mostrar tu posición.'
        : isTracking
          ? currentLocation
            ? getAccuracyDetail(currentLocation.coords.accuracy)
            : 'Buscando una posición GPS…'
          : currentLocation
            ? getAccuracyDetail(currentLocation.coords.accuracy)
            : 'Entra en Navegar para iniciar la búsqueda de posición.';

  return (
    <GpsStatusCard
      status={status}
      detail={detail}
      errorMessage={permissionError}
    />
  );
}
