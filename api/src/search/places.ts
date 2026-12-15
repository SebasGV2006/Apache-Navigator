import {
  mergeCandidate,
  publicResults,
  searchStadiaCandidates,
} from '../stadia/geocoding.ts';
import type { SearchQuery } from '../stadia/schemas.ts';
import { isTomTomConfigured } from '../tomtom/client.ts';
import { searchTomTomPlaces } from '../tomtom/places.ts';
import type {
  PlaceSearchCandidate,
  TomTomSearchStatus,
} from './place-types.ts';

let tomTomFailureLogged = false;

function logTomTomFailure(error: unknown): void {
  if (tomTomFailureLogged) {
    return;
  }
  tomTomFailureLogged = true;
  const reason = error instanceof Error ? error.name : 'unknown';
  console.warn(`[api/search] TomTom backup search unavailable (${reason}).`);
}

function mergeSearchCandidates(
  first: PlaceSearchCandidate[],
  second: PlaceSearchCandidate[],
): PlaceSearchCandidate[] {
  const results: PlaceSearchCandidate[] = [];
  for (const candidate of first) {
    mergeCandidate(results, candidate);
  }
  for (const candidate of second) {
    mergeCandidate(results, candidate);
  }
  return results;
}

export async function searchPlaces(query: SearchQuery): Promise<{
  results: ReturnType<typeof publicResults>;
  tomtomStatus: TomTomSearchStatus;
}> {
  if (!query.force) {
    const stadiaResults = await searchStadiaCandidates(query);
    return {
      results: publicResults(stadiaResults),
      tomtomStatus: 'not-requested',
    };
  }

  if (!isTomTomConfigured()) {
    const stadiaResults = await searchStadiaCandidates(query);
    return {
      results: publicResults(stadiaResults),
      tomtomStatus: 'not-configured',
    };
  }

  const [stadiaOutcome, tomTomOutcome] = await Promise.allSettled([
    searchStadiaCandidates(query),
    searchTomTomPlaces(query),
  ]);
  if (tomTomOutcome.status === 'rejected') {
    logTomTomFailure(tomTomOutcome.reason);
  }
  if (stadiaOutcome.status === 'rejected' && tomTomOutcome.status === 'rejected') {
    throw stadiaOutcome.reason;
  }

  const tomTomResults =
    tomTomOutcome.status === 'fulfilled' ? tomTomOutcome.value : [];
  const stadiaResults =
    stadiaOutcome.status === 'fulfilled' ? stadiaOutcome.value : [];
  const mergedResults = mergeSearchCandidates(tomTomResults, stadiaResults);
  return {
    results: publicResults(mergedResults),
    tomtomStatus:
      tomTomOutcome.status === 'fulfilled' ? 'used' : 'unavailable',
  };
}
