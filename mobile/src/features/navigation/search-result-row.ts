import type { PlaceSearchResult } from '@/types/api-contracts';

export function formatPlaceSearchContext(result: PlaceSearchResult): string {
  const context = result.context?.trim();
  const distance =
    result.distanceKm === undefined
      ? null
      : `${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 }).format(result.distanceKm)} km`;
  return [context, distance].filter(Boolean).join(' · ');
}

export function getPlaceSearchIcon(type: PlaceSearchResult['type']): string {
  if (type === 'place') {
    return '●';
  }
  if (type === 'address') {
    return '⌖';
  }
  return '▦';
}
