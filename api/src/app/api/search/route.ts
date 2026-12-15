import { NextResponse } from 'next/server';

import { searchPlaces } from '@/search/places';
import { jsonErrorResponse, parseRequest } from '@/stadia/route-handler';
import { searchQuerySchema } from '@/stadia/schemas';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = parseRequest(searchQuerySchema, {
      q: url.searchParams.get('q') ?? undefined,
      lat: url.searchParams.get('lat') ?? undefined,
      lon: url.searchParams.get('lon') ?? undefined,
      force: url.searchParams.get('force') ?? undefined,
    });
    const response = await searchPlaces(query);
    return NextResponse.json(response, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
