# Apache Navigator

- `mobile` y `api` son proyectos independientes; no compartir paquetes ni importar código entre ellos.
- Las rutas móviles viven en `mobile/src/app`; el resto del código móvil va fuera de esa carpeta.
- Mantener la app en Expo SDK 58 y usar `npx expo install` para dependencias móviles.
- `api` es una API Next.js con App Router; no agregar páginas ni interfaz web.
