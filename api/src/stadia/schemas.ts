import { z } from 'zod';

const optionalCoordinate = (minimum: number, maximum: number) =>
  z.preprocess(
    (value) => (value === undefined || value === '' ? undefined : Number(value)),
    z.number().finite().min(minimum).max(maximum).optional(),
  );

export const searchQuerySchema = z
  .object({
    q: z.string().trim().min(3, 'q debe contener al menos 3 caracteres').max(200),
    lat: optionalCoordinate(-90, 90),
    lon: optionalCoordinate(-180, 180),
    force: z
      .union([z.literal('0'), z.literal('1')])
      .optional()
      .transform((value) => value === '1')
      .default(false),
  })
  .refine((value) => (value.lat === undefined) === (value.lon === undefined), {
    message: 'lat y lon deben enviarse juntos',
  });

export const placeQuerySchema = z.object({
  id: z.string().trim().min(1).max(500),
  provider: z.enum(['stadia', 'tomtom']).default('stadia'),
  providerType: z
    .enum(['addresses', 'streets', 'intersections', 'pois', 'areas'])
    .optional(),
}).superRefine((value, context) => {
  if (value.provider === 'tomtom' && value.providerType === undefined) {
    context.addIssue({
      code: 'custom',
      path: ['providerType'],
      message: 'providerType es obligatorio para lugares de TomTom',
    });
  }
});

const coordinateSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lon: z.number().finite().min(-180).max(180),
});

export const routeRequestSchema = z
  .object({
    origin: coordinateSchema,
    destination: coordinateSchema,
    preferences: z
      .object({
        avoidHighways: z.boolean().default(false),
        avoidTolls: z.boolean().default(false),
        avoidUnpaved: z.boolean().default(false),
        routeType: z.enum(['fastest', 'shortest']).default('fastest'),
      })
      .optional()
      .transform(
        (value) =>
          value ?? {
            avoidHighways: false,
            avoidTolls: false,
            avoidUnpaved: false,
            routeType: 'fastest' as const,
          },
      ),
  })
  .strict();

const coordinatePointSchema = z.tuple([z.number().finite(), z.number().finite()]);

const rawManeuverSchema = z
  .object({
    type: z.number().int(),
    instruction: z.string(),
    verbal_transition_alert_instruction: z.string().optional(),
    verbal_succinct_transition_instruction: z.string().optional(),
    verbal_pre_transition_instruction: z.string().optional(),
    verbal_post_transition_instruction: z.string().optional(),
    begin_shape_index: z.number().int().nonnegative(),
    end_shape_index: z.number().int().nonnegative(),
    length: z.number().finite().nonnegative(),
  })
  .passthrough();

const rawRouteLegSchema = z
  .object({
    shape: z.string().min(1),
    summary: z.object({
      length: z.number().finite().nonnegative(),
      time: z.number().finite().nonnegative(),
    }),
    maneuvers: z.array(rawManeuverSchema).default([]),
  })
  .passthrough();

const rawRouteTripSchema = z
  .object({
    status: z.number().int().optional(),
    status_message: z.string().optional(),
    legs: z.array(rawRouteLegSchema).default([]),
    summary: z
      .object({
        length: z.number().finite().nonnegative(),
        time: z.number().finite().nonnegative(),
      })
      .optional(),
  })
  .passthrough();

export const rawRouteResponseSchema = z
  .object({
    trip: rawRouteTripSchema,
    alternates: z
      .array(z.object({ trip: rawRouteTripSchema }).passthrough())
      .default([]),
  })
  .passthrough();

export const rawGeocodingResponseSchema = z
  .object({
    features: z.array(
      z
        .object({
          geometry: z
            .object({
              type: z.literal('Point').optional(),
              coordinates: coordinatePointSchema.optional(),
            })
            .nullable()
            .optional(),
          properties: z
            .object({
              gid: z.string().min(1),
              name: z.string().min(1),
              layer: z.string().optional(),
              distance: z.number().finite().nonnegative().optional(),
              coarse_location: z.string().optional(),
              neighbourhood: z.string().optional(),
              localadmin: z.string().optional(),
              borough: z.string().optional(),
              locality: z.string().optional(),
              county: z.string().optional(),
              region: z.string().optional(),
              context: z.unknown().optional(),
              formatted_address_line: z.string().optional(),
              formatted_address_lines: z.array(z.string()).optional(),
              address_components: z.record(z.string(), z.unknown()).optional(),
            })
            .passthrough(),
        })
        .passthrough(),
    ),
  })
  .passthrough();

export type SearchQuery = z.infer<typeof searchQuerySchema>;
export type PlaceDetailsQuery = z.infer<typeof placeQuerySchema>;
export type RouteRequest = z.infer<typeof routeRequestSchema>;
export type RawRouteTrip = z.infer<typeof rawRouteTripSchema>;
