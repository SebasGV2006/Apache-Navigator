import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as Location from 'expo-location';
import type { LocationSubscription } from 'expo-location';

import { stopLocationUpdates, subscribeToLocationUpdates } from './location-subscription';

jest.mock('expo-location', () => ({
  Accuracy: { BestForNavigation: 6 },
  watchPositionAsync: jest.fn(),
}));

const watchPositionAsync = jest.mocked(Location.watchPositionAsync);

describe('location subscription', () => {
  beforeEach(() => {
    stopLocationUpdates();
    watchPositionAsync.mockReset();
  });

  it('shares one watcher and removes it when the active screen exits', async () => {
    const remove = jest.fn();
    watchPositionAsync.mockResolvedValue({ remove });

    const firstUnsubscribe = await subscribeToLocationUpdates(jest.fn(), jest.fn());
    const secondUnsubscribe = await subscribeToLocationUpdates(jest.fn(), jest.fn());

    expect(watchPositionAsync).toHaveBeenCalledTimes(1);
    firstUnsubscribe();
    expect(remove).not.toHaveBeenCalled();

    secondUnsubscribe();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('removes a watcher that finishes starting after the screen exits', async () => {
    let resolveSubscription!: (subscription: LocationSubscription) => void;
    watchPositionAsync.mockReturnValue(
      new Promise((resolve) => {
        resolveSubscription = resolve;
      }),
    );

    const startingSubscription = subscribeToLocationUpdates(jest.fn(), jest.fn());
    stopLocationUpdates();

    const remove = jest.fn();
    resolveSubscription({ remove });
    const unsubscribe = await startingSubscription;
    unsubscribe();

    expect(remove).toHaveBeenCalledTimes(1);
  });
});
