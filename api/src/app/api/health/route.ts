export async function GET() {
  return Response.json(
    {
      status: 'ok',
      serverTime: new Date().toISOString(),
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  );
}
