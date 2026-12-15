import type { LocationObject } from 'expo-location';
import { describe, expect, it } from '@jest/globals';

import { formatGpsSpeed, getGpsStatus } from './gps-status';

function createLocation(accuracy: number | null, speed: number | null = 0): LocationObject {
  return {
    coords: {
      latitude: 0,
      longitude: 0,
      altitude: null,
      accuracy,
      altitudeAccuracy: null,
      heading: null,
      speed,
    },
    timestamp: 0,
  };
}

describe('GPS status', () => {
  it('distinguishes permission and missing fixes from precision', () => {
    expect(getGpsStatus(false, null)).toBe('no-permission');
    expect(getGpsStatus(true, null)).toBe('searching');
    expect(getGpsStatus(true, createLocation(20))).toBe('precise');
    expect(getGpsStatus(true, createLocation(20.1))).toBe('weak');
    expect(getGpsStatus(true, createLocation(null))).toBe('weak');
  });

  it('formats GPS speed and marks missing or negative speed as unavailable', () => {
    expect(formatGpsSpeed(null)).toBe('--');
    expect(formatGpsSpeed(-0.1)).toBe('--');
    expect(formatGpsSpeed(0)).toBe('0.0 km/h');
    expect(formatGpsSpeed(10)).toBe('36.0 km/h');
  });
});
