import { ApiError } from './errors.ts';

export type Coordinate = {
  latitude: number;
  longitude: number;
};

function decodeValue(encoded: string, startIndex: number): [number, number] {
  let result = 0;
  let shift = 0;
  let index = startIndex;

  while (true) {
    if (index >= encoded.length || shift > 30) {
      throw new ApiError(
        502,
        'STADIA_INVALID_RESPONSE',
        'La geometría de ruta devuelta por Stadia Maps está incompleta.',
      );
    }

    const byte = encoded.charCodeAt(index) - 63;
    if (byte < 0 || byte > 63) {
      throw new ApiError(
        502,
        'STADIA_INVALID_RESPONSE',
        'La geometría de ruta devuelta por Stadia Maps no es válida.',
      );
    }

    result |= (byte & 0x1f) << shift;
    index += 1;
    if (byte < 0x20) {
      const value = (result & 1) === 1 ? ~(result >> 1) : result >> 1;
      return [value, index];
    }
    shift += 5;
  }
}

export function decodePolyline6(encoded: string): Coordinate[] {
  const coordinates: Coordinate[] = [];
  let latitude = 0;
  let longitude = 0;
  let index = 0;

  while (index < encoded.length) {
    const [latitudeDelta, nextIndex] = decodeValue(encoded, index);
    const [longitudeDelta, finalIndex] = decodeValue(encoded, nextIndex);
    latitude += latitudeDelta;
    longitude += longitudeDelta;
    index = finalIndex;

    const point = {
      latitude: latitude / 1_000_000,
      longitude: longitude / 1_000_000,
    };
    if (
      !Number.isFinite(point.latitude) ||
      !Number.isFinite(point.longitude) ||
      point.latitude < -90 ||
      point.latitude > 90 ||
      point.longitude < -180 ||
      point.longitude > 180
    ) {
      throw new ApiError(
        502,
        'STADIA_INVALID_RESPONSE',
        'La geometría de ruta contiene coordenadas fuera de rango.',
      );
    }
    coordinates.push(point);
  }

  if (coordinates.length === 0) {
    throw new ApiError(
      502,
      'STADIA_INVALID_RESPONSE',
      'Stadia Maps devolvió una geometría de ruta vacía.',
    );
  }
  return coordinates;
}
