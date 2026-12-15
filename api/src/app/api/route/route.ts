import { NextResponse } from 'next/server';

import { requestStadiaJson } from '@/stadia/client';
import { jsonErrorResponse, parseRequest, readJsonBody } from '@/stadia/route-handler';
import { createStadiaRouteRequest, transformRouteResponse } from '@/stadia/routing';
import { routeRequestSchema } from '@/stadia/schemas';

export async function POST(request: Request) {
  try {
    const input = parseRequest(routeRequestSchema, await readJsonBody(request));
    const stadiaRequest = createStadiaRouteRequest(input);
    const response = await requestStadiaJson('/route/v1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(stadiaRequest),
    });
    return NextResponse.json(transformRouteResponse(response), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
