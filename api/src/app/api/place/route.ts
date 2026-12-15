import { NextResponse } from 'next/server';

import { requestStadiaJson } from '@/stadia/client';
import { transformPlaceResponse } from '@/stadia/geocoding';
import { jsonErrorResponse, parseRequest } from '@/stadia/route-handler';
import { placeQuerySchema } from '@/stadia/schemas';
import { getTomTomPlaceDetails } from '@/tomtom/places';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = parseRequest(placeQuerySchema, {
      id: url.searchParams.get('id') ?? undefined,
      provider: url.searchParams.get('provider') ?? undefined,
      providerType: url.searchParams.get('providerType') ?? undefined,
    });
    if (query.provider === 'tomtom') {
      return NextResponse.json(await getTomTomPlaceDetails(query), {
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const stadiaUrl = new URL('/geocoding/v2/place_details', 'https://api.stadiamaps.com');
    stadiaUrl.searchParams.set('ids', query.id);
    stadiaUrl.searchParams.set('lang', 'es');

    const response = await requestStadiaJson(
      `${stadiaUrl.pathname}${stadiaUrl.search}`,
    );
    return NextResponse.json(transformPlaceResponse(response), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
