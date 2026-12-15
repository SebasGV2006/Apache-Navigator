# Apache Navigator

- `mobile` y `api` son proyectos independientes; no compartir paquetes ni importar código entre ellos.
- Las rutas móviles viven en `mobile/src/app`; el resto del código móvil va fuera de esa carpeta.
- Mantener la app en Expo SDK 58 para coincidir con el Expo Go instalado en el iPhone; no cambiar de SDK sin que el usuario lo solicite. Usar `npx expo install` para dependencias móviles.
- `api` es una API Next.js con App Router; no agregar páginas ni interfaz web.
- La raíz no tiene dependencias ni workspaces. Usa Node.js 24 y npm.
- Antes de iniciar servicios, verifica que `node --version` muestre `v24`; el orquestador rechaza otro major porque los permisos de red de Windows dependen del ejecutable concreto.
- `npm run dev` ejecuta `scripts/dev.mjs`: elige una IPv4 Wi-Fi/Ethernet, valida los puertos 3000/8081, levanta API y Expo, y cierra sus árboles de procesos al salir.
- `npm run dev:api`, `npm run dev:mobile` y `npm run net:check` son las variantes de servicio y diagnóstico.
- `scripts/net-check.mjs` solo consulta adaptadores, perfil y Firewall, puertos y endpoints; no debe modificar la configuración de Windows.
- Los binarios de Next y Expo se resuelven desde los package.json de `api` y `mobile` y se ejecutan con Node; no iniciar archivos `.cmd` con `spawn` sin shell.
