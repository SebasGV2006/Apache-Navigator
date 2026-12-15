import { getHealthCheckUrl } from './api-url';
import { getJson } from './http-client';

export type HealthResponse = {
  status: 'ok';
  serverTime: string;
};

function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const response = value as Record<string, unknown>;
  return (
    response.status === 'ok' &&
    typeof response.serverTime === 'string' &&
    Number.isFinite(Date.parse(response.serverTime))
  );
}

export function checkServerHealth(url = getHealthCheckUrl()): Promise<HealthResponse> {
  return getJson(url, isHealthResponse);
}
