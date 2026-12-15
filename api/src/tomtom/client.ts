import { z } from 'zod';

import { ApiError } from '../stadia/errors.ts';

const apiKeySchema = z.string().trim().min(1);
const baseUrl = 'https://api.tomtom.com';
const requestTimeoutMs = 10_000;

export function isTomTomConfigured(): boolean {
  return apiKeySchema.safeParse(process.env.TOMTOM_API_KEY).success;
}

function getApiKey(): string {
  const parsed = apiKeySchema.safeParse(process.env.TOMTOM_API_KEY);
  if (!parsed.success) {
    throw new ApiError(
      503,
      'TOMTOM_API_KEY_MISSING',
      'Falta configurar TOMTOM_API_KEY en api/.env.local.',
    );
  }
  return parsed.data;
}

function getUpstreamError(status: number): ApiError {
  if (status === 401) {
    return new ApiError(
      502,
      'TOMTOM_AUTHENTICATION_FAILED',
      'TomTom rechazó la clave de API configurada.',
      status,
    );
  }
  if (status === 403) {
    return new ApiError(
      502,
      'TOMTOM_ACCESS_DENIED',
      'La cuenta o clave configurada no tiene acceso a Places Search de TomTom.',
      status,
    );
  }
  if (status === 429) {
    return new ApiError(
      429,
      'TOMTOM_RATE_LIMITED',
      'TomTom limitó temporalmente las solicitudes de búsqueda.',
      status,
    );
  }
  return new ApiError(
    502,
    'TOMTOM_UNAVAILABLE',
    'TomTom no pudo completar la búsqueda.',
    status,
  );
}

export async function requestTomTomJson(
  path: string,
  init?: RequestInit,
): Promise<unknown> {
  const apiKey = getApiKey();
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        'TomTom-Api-Key': apiKey,
        'TomTom-Api-Version': '3',
        ...init?.headers,
      },
      signal: AbortSignal.timeout(requestTimeoutMs),
      cache: 'no-store',
    });
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new ApiError(
        504,
        'TOMTOM_TIMEOUT',
        'La solicitud a TomTom superó el límite de 10 segundos.',
      );
    }
    throw new ApiError(
      502,
      'TOMTOM_UNAVAILABLE',
      'No fue posible conectar con TomTom.',
    );
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(
      502,
      'TOMTOM_INVALID_RESPONSE',
      'TomTom devolvió una respuesta no válida.',
    );
  }

  if (!response.ok) {
    throw getUpstreamError(response.status);
  }
  return body;
}
