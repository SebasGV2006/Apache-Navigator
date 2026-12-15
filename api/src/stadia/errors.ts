export type ApiErrorCode =
  | 'INVALID_REQUEST'
  | 'STADIA_API_KEY_MISSING'
  | 'STADIA_AUTHENTICATION_FAILED'
  | 'STADIA_ACCESS_DENIED'
  | 'STADIA_RATE_LIMITED'
  | 'PLACE_NOT_FOUND'
  | 'ROUTE_NOT_FOUND'
  | 'STADIA_TIMEOUT'
  | 'STADIA_UNAVAILABLE'
  | 'STADIA_INVALID_RESPONSE'
  | 'TOMTOM_API_KEY_MISSING'
  | 'TOMTOM_AUTHENTICATION_FAILED'
  | 'TOMTOM_ACCESS_DENIED'
  | 'TOMTOM_RATE_LIMITED'
  | 'TOMTOM_TIMEOUT'
  | 'TOMTOM_UNAVAILABLE'
  | 'TOMTOM_INVALID_RESPONSE'
  | 'INTERNAL_ERROR';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode;

  constructor(
    status: number,
    code: ApiErrorCode,
    message: string,
    upstreamStatus?: number,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.upstreamStatus = upstreamStatus;
  }

  public readonly upstreamStatus?: number;
}

export function getPublicError(error: unknown): {
  status: number;
  body: { error: { code: ApiErrorCode; message: string } };
} {
  if (error instanceof ApiError) {
    return {
      status: error.status,
      body: { error: { code: error.code, message: error.message } },
    };
  }

  return {
    status: 500,
    body: {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Ocurrió un error interno al procesar la solicitud.',
      },
    },
  };
}
