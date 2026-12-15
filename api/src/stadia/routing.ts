import { z } from 'zod';

import { ApiError } from './errors.ts';
import { decodePolyline6 } from './polyline.ts';
import { rawRouteResponseSchema, type RouteRequest } from './schemas.ts';

const routeRequestOptionsSchema = z.object({
  locations: z.tuple([
    z.object({ lat: z.number(), lon: z.number() }),
    z.object({ lat: z.number(), lon: z.number() }),
  ]),
  costing: z.literal('motorcycle'),
  costing_options: z.object({
    motorcycle: z.object({
      use_highways: z.number().min(0).max(1),
      use_tolls: z.number().min(0).max(1),
      use_trails: z.number().min(0).max(1),
      use_distance: z.number().min(0).max(1),
    }),
  }),
  units: z.literal('kilometers'),
  language: z.literal('es-ES'),
  directions_type: z.literal('instructions'),
  alternates: z.literal(2),
  shape_format: z.literal('polyline6'),
});

export function createStadiaRouteRequest(input: RouteRequest) {
  return routeRequestOptionsSchema.parse({
    locations: [
      { lat: input.origin.lat, lon: input.origin.lon },
      { lat: input.destination.lat, lon: input.destination.lon },
    ],
    costing: 'motorcycle',
    costing_options: {
      motorcycle: {
        use_highways: input.preferences.avoidHighways ? 0 : 0.5,
        use_tolls: input.preferences.avoidTolls ? 0 : 0.5,
        use_trails: input.preferences.avoidUnpaved ? 0 : 0.5,
        use_distance: input.preferences.routeType === 'shortest' ? 1 : 0,
      },
    },
    units: 'kilometers',
    language: 'es-ES',
    directions_type: 'instructions',
    alternates: 2,
    shape_format: 'polyline6',
  });
}

function isNoRouteTrip(status: number | undefined, message: string | undefined): boolean {
  const normalizedMessage = message?.toLowerCase() ?? '';
  return (
    (status !== undefined && status !== 0) ||
    normalizedMessage.includes('no suitable edges') ||
    normalizedMessage.includes('no path could be found')
  );
}

export function transformRouteResponse(value: unknown) {
  const parsed = rawRouteResponseSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError(
      502,
      'STADIA_INVALID_RESPONSE',
      'Stadia Maps devolvió una ruta con un formato no válido.',
    );
  }

  const trips = [
    parsed.data.trip,
    ...parsed.data.alternates.map((alternative) => alternative.trip),
  ];

  return {
    alternatives: trips.map((trip) => {
      if (isNoRouteTrip(trip.status, trip.status_message) || trip.legs.length === 0) {
        throw new ApiError(404, 'ROUTE_NOT_FOUND', 'No se encontró una ruta entre esos puntos.');
      }

      const points = trip.legs.flatMap((leg) => decodePolyline6(leg.shape));
      const summary =
        trip.summary ??
        trip.legs.reduce(
          (total, leg) => ({
            length: total.length + leg.summary.length,
            time: total.time + leg.summary.time,
          }),
          { length: 0, time: 0 },
        );
      const maneuvers = trip.legs.flatMap((leg) =>
        leg.maneuvers.map((maneuver) => {
          if (
            maneuver.begin_shape_index >= points.length ||
            maneuver.end_shape_index >= points.length ||
            maneuver.end_shape_index < maneuver.begin_shape_index
          ) {
            throw new ApiError(
              502,
              'STADIA_INVALID_RESPONSE',
              'Stadia Maps devolvió índices de maniobra fuera de la geometría.',
            );
          }
          return {
            beginIndex: maneuver.begin_shape_index,
            endIndex: maneuver.end_shape_index,
            type: maneuver.type,
            text: maneuver.instruction,
            voiceTexts: {
              transitionAlert: maneuver.verbal_transition_alert_instruction ?? null,
              succinctTransition:
                maneuver.verbal_succinct_transition_instruction ?? null,
              preTransition: maneuver.verbal_pre_transition_instruction ?? null,
              postTransition: maneuver.verbal_post_transition_instruction ?? null,
            },
            lengthMeters: Math.round(maneuver.length * 1000),
          };
        }),
      );

      return {
        distanceMeters: Math.round(summary.length * 1000),
        durationSeconds: Math.round(summary.time),
        points,
        maneuvers,
      };
    }),
  };
}
