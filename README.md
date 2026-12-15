# Apache Navigator

Aplicación de navegación para motociclistas. Requiere Node.js 24 y npm. `mobile` usa Expo SDK 58 para coincidir con el Expo Go instalado en el iPhone; no cambiar de SDK sin que el usuario lo solicite. `mobile` y `api` son proyectos npm independientes, sin workspaces.

En la terminal desde la que inicies los servicios, confirma que `node --version` muestre `v24`. Si hay varias versiones instaladas, coloca primero en `PATH` la carpeta de Node.js 24; el orquestador rechaza otras versiones para evitar incompatibilidades y bloqueos de red.

## Arranque conjunto

Desde la raíz, ejecuta:

```powershell
npm run dev
```

El script elige la IPv4 Wi-Fi (o Ethernet), comprueba los puertos 3000 y 8081, inicia la API y espera a `/api/health`; después inicia Expo manteniendo el QR y los atajos de la terminal. Se puede pasar opciones de Expo, por ejemplo `npm run dev -- --clear` o `npm run dev -- --tunnel`.

Usa `DEV_HOST` para imponer una IPv4 local. Si hay un conflicto de puerto o una selección de red ambigua, el script se detiene y muestra los adaptadores o procesos implicados.

## Comandos separados

```powershell
npm run dev:api
npm run dev:mobile
npm run net:check
```

`dev:api` inicia solo la API; `dev:mobile` inicia Expo y permite pasar opciones con `npm run dev:mobile -- --clear`. `net:check` informa adaptadores, perfil de red, reglas de Firewall, puertos y respuestas HTTP sin cambiar la configuración.

La API está disponible en `http://<IPv4-local>:3000/api/health`. Expo informa `http://<IPv4-local>:8081/status`.

Consulta [la documentación de búsqueda de destinos](docs/BUSQUEDA.md) para configurar la búsqueda Stadia/TomTom, probarla y conocer las limitaciones de cobertura.
