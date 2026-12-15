# Apache Navigator

- La raíz usa npm solo para orquestación: no agregar dependencias ni workspaces.
- Usar Node.js 24 para iniciar servicios; `scripts/dev.mjs` rechaza otros majors porque los permisos entrantes de Windows dependen de la ruta del ejecutable.
- Mantener `mobile` y `api` como proyectos independientes; no importar código ni paquetes entre ellos.
- Mantener mobile en Expo SDK 58 para coincidir con el Expo Go instalado en el iPhone; no cambiar de SDK sin que el usuario lo solicite. Usar `npx expo install` para sus dependencias y conservar Expo Go.
- Ejecutar `npm run dev` desde la raíz para iniciar `scripts/dev.mjs`; admite opciones Expo después de `--`, por ejemplo `npm run dev -- --clear`.
- `scripts/dev.mjs` selecciona la IPv4 Wi-Fi/Ethernet, permite `DEV_HOST`, verifica puertos, espera la API, mantiene Expo con stdio heredado y cierra los procesos secundarios al salir.
- `npm run dev:api`, `npm run dev:mobile` y `npm run net:check` permiten iniciar o diagnosticar servicios por separado.
- `scripts/net-check.mjs` es de solo lectura y puede indicar si la inspección de red o Firewall requiere permisos de administrador.
- Resolver los ejecutables de Expo y Next desde los package.json de sus proyectos y ejecutarlos con `process.execPath`; no usar `.cmd` directamente con `spawn`.
- Las rutas móviles viven en `mobile/src/app`; la API Next.js solo contiene endpoints.
