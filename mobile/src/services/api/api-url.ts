import Constants from 'expo-constants';

import { ApiConfigurationError } from './api-error';

const apiPort = 3000;

export function getApiBaseUrl(): string {
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configuredUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(configuredUrl);
    } catch {
      throw new ApiConfigurationError(
        'EXPO_PUBLIC_API_URL debe contener una URL HTTP o HTTPS válida.',
      );
    }

    if (
      (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') ||
      !parsedUrl.hostname
    ) {
      throw new ApiConfigurationError(
        'EXPO_PUBLIC_API_URL debe contener una URL HTTP o HTTPS válida.',
      );
    }

    return parsedUrl.origin;
  }

  const hostUri = Constants.expoConfig?.hostUri;
  if (!hostUri) {
    throw new ApiConfigurationError(
      'No se pudo detectar la dirección del servidor de desarrollo de Expo.',
    );
  }

  let hostname: string;
  try {
    const parsedHost = new URL(
      hostUri.includes('://') ? hostUri : `http://${hostUri}`,
    );
    hostname = parsedHost.hostname;
  } catch {
    throw new ApiConfigurationError(
      'No se pudo detectar la dirección del servidor de desarrollo de Expo.',
    );
  }

  if (!hostname) {
    throw new ApiConfigurationError(
      'No se pudo detectar la dirección del servidor de desarrollo de Expo.',
    );
  }

  return `http://${hostname}:${apiPort}`;
}

export function getHealthCheckUrl(): string {
  return new URL('/api/health', getApiBaseUrl()).toString();
}
