import { z } from 'zod';

import { ApiError } from './errors.ts';

const stadiaApiKeySchema = z.string().trim().min(1);
const stadiaBaseUrl = 'https://api.stadiamaps.com';
const requestTimeoutMs = 10_000;

function getApiKey(): string {
  const parsed = stadiaApiKeySchema.safeParse(process.env.STADIA_API_KEY);
  if (!parsed.success) {
    throw new ApiError(
      503,
      'STADIA_API_KEY_MISSING',
      'Falta configurar STADIA_API_KEY en api/.env.local.',
    );
  }
  return parsed.data;
}

function getUpstreamError(status: number, body: unknown): ApiError {
  const detail =
    typeof body === 'object' && body !== null
      ? body as Record<string, unknown>
      : {};
  const errorCode = detail.error_code;
  const message =
    typeof detail.error === 'string'
      ? detail.error
      : typeof detail.message === 'string'
        ? detail.message
        : '';
  const normalizedMessage = message.toLowerCase();

  if (
    status === 400 &&
    (errorCode === 171 ||
      errorCode === '171' ||
      normalizedMessage.includes('no suitable edges') ||
      normalizedMessage.includes('no path could be found'))
  ) {
    return new ApiError(404, 'ROUTE_NOT_FOUND', 'No se encontró una ruta entre esos puntos.');
  }
  if (status === 401) {
    return new ApiError(
      502,
      'STADIA_AUTHENTICATION_FAILED',
      'Stadia Maps rechazó la clave de API configurada.',
      status,
    );
  }
  if (status === 403) {
    return new ApiError(
      502,
      'STADIA_ACCESS_DENIED',
      'La cuenta o clave configurada no tiene acceso a este servicio de Stadia Maps.',
      status,
    );
  }
  if (status === 429) {
    return new ApiError(
      429,
      'STADIA_RATE_LIMITED',
      'Stadia Maps limitó temporalmente las solicitudes. Inténtalo más tarde.',
      status,
    );
  }
  return new ApiError(
    502,
    'STADIA_UNAVAILABLE',
    'Stadia Maps no pudo completar la solicitud.',
    status,
  );
}

export async function requestStadiaJson(
  path: string,
  init?: RequestInit,
): Promise<unknown> {
  const apiKey = getApiKey();
  let response: Response;
  try {
    response = await fetch(`${stadiaBaseUrl}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        Authorization: `Stadia-Auth ${apiKey}`,
        ...init?.headers,
      },
      signal: AbortSignal.timeout(requestTimeoutMs),
      cache: 'no-store',
    });
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new ApiError(
        504,
        'STADIA_TIMEOUT',
        'La solicitud a Stadia Maps superó el límite de 10 segundos.',
      );
    }
    throw new ApiError(
      502,
      'STADIA_UNAVAILABLE',
      'No fue posible conectar con Stadia Maps.',
    );
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(
      502,
      'STADIA_INVALID_RESPONSE',
      'Stadia Maps devolvió una respuesta no válida.',
    );
  }

  if (!response.ok) {
    throw getUpstreamError(response.status, body);
  }
  return body;
}
