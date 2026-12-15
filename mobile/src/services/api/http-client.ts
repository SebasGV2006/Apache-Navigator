import { ApiError } from './api-error';

const requestTimeoutMs = 10_000;

type RequestOptions = {
  signal?: AbortSignal;
};

async function requestJson<T>(
  url: string,
  method: 'GET' | 'POST',
  body: unknown,
  isValidResponse: (value: unknown) => value is T,
  options: RequestOptions,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, requestTimeoutMs);
  const abortFromCaller = () => controller.abort();
  if (options.signal?.aborted) {
    controller.abort();
  } else {
    options.signal?.addEventListener('abort', abortFromCaller, { once: true });
  }

  try {
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
        body: method === 'POST' ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch {
      if (controller.signal.aborted) {
        throw new ApiError(timedOut ? 'timeout' : 'aborted');
      }
      throw new ApiError('network');
    }

    if (!response.ok) {
      throw new ApiError('server', response.status);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      if (controller.signal.aborted) {
        throw new ApiError(timedOut ? 'timeout' : 'aborted');
      }
      throw new ApiError('invalid-response');
    }

    if (!isValidResponse(payload)) {
      throw new ApiError('invalid-response');
    }

    return payload;
  } finally {
    clearTimeout(timeoutId);
    options.signal?.removeEventListener('abort', abortFromCaller);
  }
}

export function getJson<T>(
  url: string,
  isValidResponse: (value: unknown) => value is T,
  options: RequestOptions = {},
): Promise<T> {
  return requestJson(url, 'GET', undefined, isValidResponse, options);
}

export function postJson<T>(
  url: string,
  body: unknown,
  isValidResponse: (value: unknown) => value is T,
  options: RequestOptions = {},
): Promise<T> {
  return requestJson(url, 'POST', body, isValidResponse, options);
}
