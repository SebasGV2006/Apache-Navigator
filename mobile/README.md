# Apache Navigator Mobile

Aplicación Expo SDK 58. Requiere Node.js 24 y npm. Se mantiene en SDK 58 para coincidir con el Expo Go instalado en el iPhone; no cambiar de SDK sin que el usuario lo solicite.

```powershell
npm install
npx expo start --clear
```

La app usa Expo Router y se puede abrir con Expo Go. La pantalla inicial muestra el estado base del proyecto.

Comandos de validación:

```powershell
npm run typecheck
npm run lint
npm test
```

La app consulta `GET /api/health`. Puedes definir el origen de la API con `EXPO_PUBLIC_API_URL` en `.env`; si queda vacío, se usa el host de desarrollo de Expo con el puerto `3000`.

Los ajustes y el estado de bienvenida se guardan en SQLite; las migraciones se versionan con `PRAGMA user_version` y no se modifica una migración ya confirmada. Navegar usa Apple Maps y una única suscripción de ubicación en primer plano, cancelada al salir de la pantalla. La ubicación se solicita solo desde la bienvenida o al entrar en Navegar.
