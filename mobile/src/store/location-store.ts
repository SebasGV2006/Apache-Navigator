import { create } from 'zustand';
import type { LocationObject } from 'expo-location';

type LocationStore = {
  permissionGranted: boolean | null;
  isTracking: boolean;
  currentLocation: LocationObject | null;
  setPermissionGranted: (granted: boolean) => void;
  resetPermission: () => void;
  startTracking: () => void;
  setCurrentLocation: (location: LocationObject) => void;
  stopTracking: () => void;
};

export const useLocationStore = create<LocationStore>((set) => ({
  permissionGranted: null,
  isTracking: false,
  currentLocation: null,
  setPermissionGranted: (granted) =>
    set(
      granted
        ? { permissionGranted: true }
        : { permissionGranted: false, isTracking: false, currentLocation: null },
    ),
  resetPermission: () =>
    set({ permissionGranted: null, isTracking: false, currentLocation: null }),
  startTracking: () => set({ isTracking: true, currentLocation: null }),
  setCurrentLocation: (currentLocation) => set({ currentLocation }),
  stopTracking: () => set({ isTracking: false }),
}));
