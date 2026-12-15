# Búsqueda de destinos

## Diagnóstico inicial

Observaciones leídas antes de los cambios; cada fila se marca como «leído en el código».

| Área | Comportamiento actual | Estado |
|---|---|---|
| Endpoint de Stadia | `https://api.stadiamaps.com/geocoding/v2/autocomplete` | leído en el código |
| Texto | Envía `text` con `q`, validado y recortado por la API (mínimo 3, máximo 200 caracteres). | leído en el código |
| Posición de sesgo | Envía `focus.point.lat` y `focus.point.lon` solo si recibe ambas coordenadas válidas. Mobile envía la posición GPS; no envía el centro del mapa. | leído en el código |
| País | Envía `boundary.country=CO`. | leído en el código |
| Círculo o rectángulo | No envía parámetros `boundary.circle.*` ni `boundary.rect.*`. | leído en el código |
| Capas | No envía `layers`. | leído en el código |
| Fuentes | No envía `sources`. | leído en el código |
| Cantidad solicitada | Envía `size=10`. | leído en el código |
| Idioma | Envía `lang=es`. | leído en el código |
| Espera de búsqueda | Mobile espera 400 ms antes de buscar y cancela la petición anterior al cambiar el texto. | leído en el código |
| Cantidad mostrada | La API convierte todas las features recibidas y la interfaz renderiza todos los resultados recibidos; Stadia recibe `size=10`. La lista ocupa como máximo 152 puntos y permite desplazamiento. | leído en el código |
| Primera línea | Muestra `result.name`. | leído en el código |
| Segunda línea | Muestra `result.label`; la API usa `formatted_address_line` o, si falta, combina `name` y `coarse_location`. | leído en el código |
| Tipo y distancia | El contrato actual no incluye el tipo ni la distancia y la interfaz no los muestra. | leído en el código |

## Comportamiento implementado

- `GET /api/search` valida texto de 3 a 200 caracteres; `lat` y `lon` son opcionales, pero deben enviarse juntos y estar en rangos válidos. La API los envía a Stadia como `focus.point.lat` y `focus.point.lon`.
- La consulta principal usa `/geocoding/v2/autocomplete`; cuando devuelve menos de 5 resultados, también consulta `/geocoding/v1/search`. La consulta directa usa v1 porque esa es la versión documentada por Stadia para búsqueda forward de lugares y negocios; autocomplete continúa en v2.
- Las consultas usan idioma `es`, país `CO`, sesgo opcional y tamaño solicitado de 15, sin limitar capas ni añadir círculos o rectángulos. La documentación de Stadia indica 10 como tamaño por defecto, pero no publica un máximo. Si Stadia rechaza 15 con HTTP 400, la API reintenta con el tamaño por defecto 10.
- `force=1` solicita la búsqueda directa aunque autocomplete devuelva 5 o más resultados; la pantalla lo usa al pulsar Buscar. En ese caso los resultados directos aparecen primero (sin cambiar su orden de Stadia), para que el límite de 15 no los descarte detrás de una lista completa de autocomplete. Un fallo de la consulta directa no invalida autocomplete y se registra una sola vez por proceso.
- Si el conjunto reunido todavía tiene menos de 5 resultados y el texto empieza por `la`, `el`, `los` o `las`, se consulta también el texto sin el artículo. Las consultas y listas se unen en el orden de Stadia, con deduplicación por identificador o por mismo nombre a menos de 50 m, y la respuesta se limita a 15.
- Cada resultado expone identificador, nombre, tipo (`place`, `address` o `zone`), contexto disponible y distancia en km solo si Stadia la devuelve. La interfaz muestra nombre en la primera línea y contexto y distancia en la segunda, con un icono por tipo; muestra todos los resultados en una lista desplazable.
- Mobile sesga primero con la ubicación GPS; si no está disponible, utiliza el centro visible del mapa y, si tampoco está, omite el sesgo y muestra «Activa la ubicación para ver primero lo más cercano». Los resultados solo se mantienen en memoria; no se guardan en la base de datos ni en disco.
- Al tocar un resultado, la pantalla oculta la lista, quita el foco y cierra el teclado; luego solicita el detalle. `keyboardShouldPersistTaps="always"` permite elegir con el primer toque y arrastrar la lista cierra el teclado. Buscar cierra el teclado y fuerza la consulta directa. Tocar el mapa, mantenerlo pulsado o pulsar Centrar oculta la lista y cierra el teclado. Tras elegir, el destino queda visible con un botón para borrarlo; el teclado no se abre automáticamente al entrar o volver a la pantalla.

## Búsqueda ampliada con TomTom

- Al escribir, la app sigue usando Stadia. Al pulsar **Buscar**, la API consulta además TomTom Places Discover, con idioma español, Colombia y el mismo sesgo GPS/mapa cuando existe. No se añaden coordenadas a la respuesta pública ni se guardan resultados en SQLite o disco.
- Los resultados TomTom aparecen primero; después se agregan los resultados de Stadia, eliminando coincidencias por identificador del mismo proveedor o nombre y ubicación a menos de 50 m. La respuesta sigue limitada a 15.
- Para activarlo, crea una API key en el [portal de desarrolladores de TomTom](https://developer.tomtom.com/) y pon `TOMTOM_API_KEY=` en `api/.env.local`. No se necesita ni se expone una clave en la app móvil. Sin clave o si TomTom falla, Stadia sigue respondiendo; la pantalla informa si la búsqueda ampliada no está configurada o no estuvo disponible.
- Al elegir un resultado TomTom, el detalle se consulta en TomTom. El cálculo de rutas sigue en Stadia.
- La cuenta puede tener límites de uso. Consulta las condiciones y cuotas actuales en el portal de TomTom; no se asume que un lugar específico esté incluido.

## Pruebas y uso manual

Las pruebas de API simulan Stadia y no necesitan red ni una clave: `cd api; npm test`. Mobile verifica los contratos y el formato de la fila con `cd mobile; npm test -- --runInBand`. La prueba automatizada de teclado/foco no está cubierta: el proyecto no tiene una herramienta de montaje de componentes instalada y no se añadió una dependencia para ello.

Para comprobar la búsqueda real, configura `STADIA_API_KEY` y `TOMTOM_API_KEY` en `api/.env.local`, inicia los servicios y busca «la tomatera» con GPS en Medellín. Escribe para consultar Stadia y pulsa **Buscar** para incluir TomTom. Prueba también seleccionar un resultado con el teclado abierto, arrastrar la lista, borrar el destino, tocar el mapa, mantenerlo pulsado y pulsar Centrar. La cobertura depende de los datos de Stadia y TomTom; no se garantiza que esos nombres concretos aparezcan.

## Limitación de cobertura

Stadia y TomTom no son Google Maps. Si un lugar no está en los datos de búsqueda de ninguno de ellos, la app no puede mostrarlo; la alternativa es mantener pulsado el mapa para elegir el punto.
