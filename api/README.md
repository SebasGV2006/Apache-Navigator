# Apache Navigator API

API Next.js 16.5 con App Router y TypeScript. Requiere Node.js 24 y npm.

```powershell
npm install
npm run dev
```

El servidor de desarrollo escucha en `0.0.0.0:3000`. El endpoint `GET /api/health` devuelve el estado y la hora del servidor.

## Stadia Maps

Copia `.env.example` a `.env.local` y configura `STADIA_API_KEY` con una clave privada de Stadia Maps. No la pongas en variables `NEXT_PUBLIC_*`, ni la registres en logs. Los endpoints de búsqueda, detalle y rutas devuelven un error claro si la clave no está configurada.

La búsqueda de Stadia se usa al escribir. Al pulsar **Buscar**, la API consulta también TomTom Places Discover y combina resultados, con TomTom primero. Para habilitarla, crea una API key en el [portal de desarrolladores de TomTom](https://developer.tomtom.com/) y configura `TOMTOM_API_KEY` en `api/.env.local`; nunca la pongas en `mobile` ni en variables `EXPO_PUBLIC_*`. Si no está configurada o el servicio no responde, se conserva la respuesta de Stadia y la app lo indica. El detalle de un resultado TomTom se solicita a TomTom; las rutas continúan usando Stadia.

La cobertura depende de los datos de cada proveedor. No se garantiza que un nombre comercial concreto aparezca en TomTom.

La ruta acepta origen y destino con `lat`/`lon` y preferencias `avoidHighways`, `avoidTolls`, `avoidUnpaved` y `routeType` (`fastest` o `shortest`). Consulta `POST /api/route` con JSON para solicitar una ruta; las distancias se devuelven en metros y la geometría como coordenadas decodificadas.

Comandos de validación:

```powershell
npm run typecheck
npm run lint
```
