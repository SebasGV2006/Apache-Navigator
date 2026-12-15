const corsMethods = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const corsHeaders = 'Content-Type, Authorization';

export function getAllowedCorsOrigin(origin: string | null): string | null {
  if (!origin) {
    return null;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return null;
  }

  if (
    parsedOrigin.protocol !== 'http:' ||
    parsedOrigin.port !== '8081' ||
    parsedOrigin.origin !== origin ||
    parsedOrigin.username ||
    parsedOrigin.password
  ) {
    return null;
  }

  const { hostname } = parsedOrigin;
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return origin;
  }

  const octets = hostname.split('.');
  if (
    octets.length !== 4 ||
    octets.some((octet) => !/^(0|[1-9]\d{0,2})$/.test(octet) || Number(octet) > 255)
  ) {
    return null;
  }

  const [first, second] = octets.map(Number);
  const isPrivateIPv4 =
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168);

  return isPrivateIPv4 ? origin : null;
}

export function addCorsHeaders<T extends Response>(response: T, origin: string): T {
  response.headers.set('Access-Control-Allow-Origin', origin);
  response.headers.set('Access-Control-Allow-Methods', corsMethods);
  response.headers.set('Access-Control-Allow-Headers', corsHeaders);
  response.headers.append('Vary', 'Origin');
  return response;
}
