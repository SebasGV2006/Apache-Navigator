export type ApiErrorCode = 'network' | 'timeout' | 'invalid-response' | 'server' | 'aborted';

const errorMessages: Record<ApiErrorCode, string> = {
  network: 'No se pudo conectar con el servidor.',
  timeout: 'La solicitud agotó el tiempo de espera.',
  'invalid-response': 'El servidor devolvió una respuesta no válida.',
  server: 'El servidor respondió con un error.',
  aborted: 'La solicitud fue cancelada.',
};

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly statusCode?: number;

  constructor(code: ApiErrorCode, statusCode?: number) {
    super(
      code === 'server' && statusCode
        ? `${errorMessages[code]} (HTTP ${statusCode})`
        : errorMessages[code],
    );
    this.name = 'ApiError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class ApiConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiConfigurationError';
  }
}
