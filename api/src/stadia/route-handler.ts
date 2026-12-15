import { ZodError, type ZodType } from 'zod';

import { ApiError, getPublicError } from './errors.ts';

export function jsonErrorResponse(error: unknown): Response {
  const mapped =
    error instanceof ZodError
      ? {
          status: 400,
          body: {
            error: {
              code: 'INVALID_REQUEST' as const,
              message: error.issues.map((issue) => issue.message).join('; '),
            },
          },
        }
      : getPublicError(error);
  return Response.json(mapped.body, { status: mapped.status });
}

export function parseRequest<T>(schema: ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw parsed.error;
  }
  return parsed.data;
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, 'INVALID_REQUEST', 'El cuerpo debe ser JSON válido.');
  }
}
