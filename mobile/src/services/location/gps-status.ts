import type { LocationObject } from 'expo-location';

export type GpsStatus = 'no-permission' | 'searching' | 'precise' | 'weak' | 'ready';

export function getGpsStatus(
  permissionGranted: boolean,
  location: LocationObject | null,
): Exclude<GpsStatus, 'ready'> {
  if (!permissionGranted) {
    return 'no-permission';
  }
  if (!location) {
    return 'searching';
  }

  const accuracy = location.coords.accuracy;
  return accuracy !== null && Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 20
    ? 'precise'
    : 'weak';
}

export function formatGpsSpeed(speed: number | null): string {
  if (speed === null || !Number.isFinite(speed) || speed < 0) {
    return '--';
  }
  return `${(speed * 3.6).toFixed(1)} km/h`;
}
