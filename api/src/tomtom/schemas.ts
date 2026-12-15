import { z } from 'zod';

const coordinatePairSchema = z.tuple([
  z.number().finite().min(-180).max(180),
  z.number().finite().min(-90).max(90),
]);

const positionSchema = z.object({
  type: z.literal('Point').optional(),
  coordinates: coordinatePairSchema,
});

export const tomTomDiscoverResponseSchema = z.object({
  results: z.array(
    z.object({
      id: z.string().min(1),
      type: z.enum(['poi', 'address', 'street', 'intersection', 'area']),
      title: z.string().min(1),
      subtitles: z.array(z.string()).optional(),
      position: positionSchema,
      distanceInMeters: z.number().finite().nonnegative().optional(),
    }).passthrough(),
  ),
}).passthrough();

export const tomTomPlaceDetailsSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['poi', 'address', 'street', 'intersection', 'area']),
  title: z.string().min(1),
  subtitles: z.array(z.string()).optional(),
  position: positionSchema,
  address: z.record(z.string(), z.unknown()).optional(),
}).passthrough();
