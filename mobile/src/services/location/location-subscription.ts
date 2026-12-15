import * as Location from 'expo-location';
import type { LocationObject, LocationSubscription } from 'expo-location';

type LocationUpdateHandler = (location: LocationObject) => void;
type LocationErrorHandler = (reason: string) => void;

let subscription: LocationSubscription | null = null;
let pendingSubscription: Promise<LocationSubscription> | null = null;
let locationUpdateHandler: LocationUpdateHandler | null = null;
let locationErrorHandler: LocationErrorHandler | null = null;
let subscriberVersion = 0;

function createSubscription(): Promise<LocationSubscription> {
  const pending = Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.BestForNavigation,
      distanceInterval: 5,
    },
    (location) => locationUpdateHandler?.(location),
    (reason) => locationErrorHandler?.(reason),
  );
  pendingSubscription = pending;

  void pending.then(
    (nextSubscription) => {
      if (pendingSubscription !== pending) {
        nextSubscription.remove();
        return;
      }

      pendingSubscription = null;
      if (locationUpdateHandler) {
        subscription = nextSubscription;
      } else {
        nextSubscription.remove();
      }
    },
    () => {
      if (pendingSubscription === pending) {
        pendingSubscription = null;
      }
    },
  );

  return pending;
}

export async function subscribeToLocationUpdates(
  onLocation: LocationUpdateHandler,
  onError: LocationErrorHandler,
): Promise<() => void> {
  const currentVersion = ++subscriberVersion;
  locationUpdateHandler = onLocation;
  locationErrorHandler = onError;

  try {
    const pending = subscription ? null : pendingSubscription ?? createSubscription();
    if (pending) {
      await pending;
    }
  } catch (error) {
    if (currentVersion === subscriberVersion) {
      locationUpdateHandler = null;
      locationErrorHandler = null;
    }
    throw error;
  }

  if (currentVersion !== subscriberVersion || !locationUpdateHandler) {
    return () => {};
  }

  let active = true;
  return () => {
    if (active && currentVersion === subscriberVersion) {
      active = false;
      stopLocationUpdates();
    }
  };
}

export function stopLocationUpdates(): void {
  subscriberVersion += 1;
  locationUpdateHandler = null;
  locationErrorHandler = null;

  const currentSubscription = subscription;
  subscription = null;
  currentSubscription?.remove();
}
