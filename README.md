# Nk's Bikers

<img src="assets/logo.png" width="180" alt="Logo de Nk's Bikers">

App web para motociclistas (React Native + Expo para web). El mismo código puede generar la app Android.

## Estado

**Programado** (compila y empaqueta; falta probarlo en un teléfono real con un proyecto Supabase):
versión web probada en navegador con un backend simulado; registro e inicio de sesión, perfil, checklist persistente con copia local, planificación y guardado
de rutas, grabación GPS, historial y detalle de recorridos, búsqueda de lugares, gasolineras, talleres y paradas, seguimiento de una ruta guardada, garaje y mantenimientos, modo claro u oscuro, club privado con ubicación en vivo y buscador de motociclistas, ir a un destino por búsqueda, recuperar contraseña (web), eliminar cuenta, salidas con punto de salida y llegada, nivel, ruta y confirmaciones compartidas por WhatsApp, fotos y calificaciones de salidas, invitación al club por WhatsApp, botón SOS por WhatsApp, pausa de recorrido, tiempo restante en la ruta seguida y pantalla de inicio con estadísticas propias y estado del club en vivo.

**Límite de la web:** el GPS solo se graba con la página abierta y la pantalla encendida.

**Pendiente:** uso sin conexión desde cero (la página necesita red para cargar), revisión legal de la política de privacidad,
navegación giro a giro con voz, GPX.

**Fase 3 (parcial):** ya hay club privado, ubicación compartida y salidas (rodadas). Pendiente: notificaciones sociales.

### Modo rodada (salidas)

Operativo en la web, pendiente de prueba en campo: ubicación del grupo de una salida, líder y cierre, semáforo (en ruta, detenido, SOS, sin señal), check-in, avisos de separación y señal perdida, batería, punto de reagrupamiento y confirmación de llegada o retiro. Límites: los avisos solo llegan con la app abierta; la batería no está disponible en iPhone; solo guarda posiciones para la repetición si cada quien lo autoriza.

Control de la rodada (requiere `0013_ride_control.sql`; sin él no aparece): líder (L) y cierre (C) en el mapa, registro de quién la inició, cierre y reapertura, panel del organizador, mensajes al grupo, "Voy a ayudar" e informe de participación en PDF y CSV. Probado con datos simulados; pendiente de prueba en campo.

Repetición de la rodada con permiso de cada quien y borrado a 30 días (requiere `0016_group_replay.sql`; el borrado diario usa `pg_cron`).

Calificación de rutas con seguridad, servicios y experiencia general, y lugares de hospedaje, turismo y descanso (requiere `0015_ratings_places.sql`).

Editar una salida ya creada, distancia entre dos compañeros y trazo de la ruta (sin mapa de fondo) en el informe del viaje.

Seguridad para la familia (requiere `0014_family_safety.sql`): enlace temporal sin cuenta (`#seguir=…`, 2 a 12 h), hasta cinco contactos de emergencia, aviso de llegada por WhatsApp y registro de incidentes. La ubicación del enlace solo se envía con la app abierta.

### Clima y reportes de carretera

- Clima: pronóstico de [MET Norway](https://api.met.no/) (CC BY 4.0, uso comercial permitido citando la fuente, sin clave). Con mucho tráfico, sus condiciones piden pasar las consultas por un proxy con caché.
- Reportes: bache, accidente, vía cerrada, obstáculo o inundación. Caducan solos, se confirman o descartan entre usuarios y no muestran autor. No tienen moderación manual.

### Retos y logros

Retos del mes (meta de kilómetros a elegir), logros permanentes y rutas completadas, calculados de los recorridos propios; no requiere SQL. La meta elegida y las rutas ya revisadas se guardan en el dispositivo. No premia la velocidad.

### Pasaporte motociclista
Municipios (distritos en El Salvador, cantones en Costa Rica) tocados por los recorridos grabados, por país y departamento, en SV, GT, HN, NI y CR. No requiere SQL. Los límites están en `public/passport/` (licencias en `LICENSES.md`) y se regeneran con `python3 scripts/passport/build.py` (requiere `pip install shapely`); si cambian, subir `DATA_VERSION` en `src/lib/passport.ts`.

### Pasaporte de Rutas (Fases 1 a 3)
100 misiones (`src/lib/tour.ts`): 20 en El Salvador y en Costa Rica, y 15 en Guatemala, Honduras, Nicaragua y Panamá, con colecciones regionales, niveles, sellos con recorrido GPS (90 %) y foto, y ranking voluntario por país y reconocimientos. **Requiere `0017_tour_passport.sql`, `0018_tour_phase2.sql` y `0019_tour_phase3.sql`, en ese orden**; el explorador y las fichas funcionan sin ellos. La distancia y el trazado usan la Edge Function `route`. Los puntos son aproximados (en parte de [GeoNames](https://www.geonames.org), CC BY 4.0) y las rutas **no están validadas en carretera**. Si cambia el catálogo, actualizar también `tour_checkpoints` en una migración nueva (las pruebas comparan ambos). El servidor comprueba propiedad, puntos y foto, pero el recorrido lo envía la app: no sirve como prueba para premios con valor.
Pendiente: fotos representativas, mapas sin conexión, ranking por país, rutas de los demás países. El servidor comprueba los puntos de la ruta y la foto; el 90 % del trazado se comprueba en el dispositivo.

### Comunidad

Operativo en la web, pendiente de prueba con usuarios reales. Requiere `0010_community.sql` y `0011_feed.sql`.

- Muro del club: publicaciones con texto y una foto, más las rutas y lugares que compartan los miembros, de lo más reciente a lo más antiguo, con la última destacada. Reacciones (me encanta, me gusta, fue divertido, que se repita) y comentarios, visibles solo dentro del club. Sin notificaciones. Quien creó el club puede borrar publicaciones y comentarios. Si se cierra un club, los archivos de fotos de otros miembros quedan inaccesibles en Storage hasta borrarlos a mano.

- Clasificación mensual del club, voluntaria y recíproca: solo la ve quien participa. Usa los kilómetros que sube cada app, sin validación contra trampas.
- Rutas compartidas (sin los primeros y últimos 400 m), calificadas en paisaje, carretera y dificultad, y copiables a tus rutas.
- Lugares recomendados (restaurante, gasolinera, mirador, taller, otro) con "me gusta".
- Galería con las fotos de tus salidas (máximo las 10 más recientes); no hay fotos públicas.
- Moderación mínima: con 3 denuncias el contenido se oculta. No hay panel de moderación.

### Garaje, viajes, gastos e historial (Fase 2)
Operativo en la web, probado con datos simulados; pendiente de prueba con usuarios reales. Requiere `0012_phase2.sql`.
- Varias motos, recordatorios por km, historial con costos, vencimiento de documentos y suma de km grabados con confirmación.
- Viajes de varios días con etapas y hospedaje, presupuesto (avisos al 80 % y 100 %), gastos con comprobante, reparto y pagos.
- Informe final en PDF (diálogo de impresión) y CSV para Excel.
- Rutas favoritas, importar y exportar GPX, paradas sugeridas.
- Resumen anual, rutas frecuentes, paradas y reproducción de cada recorrido.
- Pendiente: mapas sin conexión y reproducción del recorrido de todo el grupo (requiere guardar sus posiciones con permiso).

## Arquitectura

```
App React Native (Expo, TypeScript)
  ├─ AsyncStorage: sesión, checklist, recorrido en curso y recorridos sin subir
  ├─ expo-location + expo-task-manager: GPS en segundo plano
  ├─ MapLibre + OpenFreeMap (OpenStreetMap): mapas
  └─ Supabase
       ├─ Auth: correo y contraseña
       ├─ Postgres con Row Level Security
       └─ Edge Function "route" ──> OpenRouteService (clave privada solo aquí)
```

## Estructura

```
App.tsx              arranque
public/              página, manifiesto e icono web
src/components       botones, campos, tarjetas, mapa
src/screens          pantallas
src/navigation       sesión, pestañas y pila
src/services         GPS, recorridos, rutas, checklist
src/lib              cálculos puros y cliente Supabase
supabase/            migración SQL y función de rutas
tests/               pruebas de la lógica
scripts/logo.py      genera el logo
```

## Base de datos

| Tabla | Contenido |
|---|---|
| profiles | nombre y moto (se crea al registrarse) |
| checklists | una lista por usuario (JSON) |
| services | mantenimientos: nombre, km del último e intervalo |
| clubs, club_members | club privado y sus miembros (solo mediante funciones) |
| live_locations | posición y recorrido en curso de quien comparte |
| events, event_rsvps | salidas y confirmaciones (se abren por id mediante funciones) |
| event_ratings | calificaciones de salidas |
| shared_routes, shared_route_ratings | rutas publicadas y sus calificaciones |
| places, place_likes | lugares recomendados |
| club_posts, reactions, comments | muro del club |
| Storage `post-photos` | fotos del muro (privado) |
| content_flags | denuncias |
| Storage `event-photos` | fotos de salidas (privado) |
| routes | rutas guardadas: nombre, distancia, duración, línea |
| rides | recorridos: inicio, fin, distancia, tiempo, velocidad máxima, trazado |

Cada usuario solo accede a sus filas. La ubicación en vivo se lee con `club_riders()`, limitada al propio club.

## API

- Datos: API REST de Supabase sobre las tablas anteriores (`select`, `insert`, `upsert`, `delete`).
- `POST /functions/v1/route` (requiere sesión)
  - Entrada: `{ "points": [[lon, lat], [lon, lat]] }` (2 a 25)
  - Salida: `{ "coordinates": [[lon, lat]], "distance_m": n, "duration_s": n }`
  - Errores: 400, 401, 404, 405, 502, 503

## Instalación

Requisitos: Node 22, cuenta en supabase.com, clave gratuita en openrouteservice.org y cuenta en expo.dev.

1. `npm install`
2. Crea un proyecto en Supabase. En **SQL Editor** ejecuta `supabase/migrations/0001_init.sql` y luego `0002_delete_account.sql` y `0003_garage.sql`, `0004_live.sql`, `0005_events.sql`, `0006_event_destination.sql`, `0007_event_memories.sql`, `0008_ride_mode.sql`, `0009_road_reports.sql`, `0010_community.sql`, `0011_feed.sql`, `0012_phase2.sql`, `0013_ride_control.sql`, `0014_family_safety.sql`, `0015_ratings_places.sql` y `0016_group_replay.sql`.
3. Publica la función de rutas:
   ```
   npx supabase login
   npx supabase link --project-ref TU_REF
   npx supabase secrets set ORS_API_KEY=tu_clave
   npx supabase functions deploy route
   ```
4. `cp .env.example .env` y completa la URL y la clave `anon` (Project Settings > API).

## Probar en tu computadora

`npm run web`

## Publicar en GitHub Pages

En una cuenta gratuita de GitHub, Pages requiere que el repositorio sea público.

1. Sube el código a la rama `main`.
2. **Settings > Pages > Source:** GitHub Actions.
3. **Settings > Secrets and variables > Actions > Variables:** crea `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
4. En **Actions**, ejecuta "Publicar web". La dirección será `https://TU_USUARIO.github.io/nks-bikers/`.
5. En Supabase, **Authentication > URL Configuration**, pon esa dirección en *Site URL* y en *Redirect URLs*.

En el teléfono: abre la dirección y usa "Agregar a pantalla de inicio".

## Android (opcional, graba con la pantalla apagada)

`npx eas-cli@latest build -p android --profile preview` (define antes las dos variables en Expo).

## Pruebas

Automáticas: `npm run typecheck` y `npm test`.

Manuales, en un teléfono:

| # | Prueba | Resultado esperado |
|---|---|---|
| 1 | Crear cuenta, confirmar correo, entrar | Se ven las pestañas |
| 2 | Marcar checklist, cerrar y abrir la app | Se conserva |
| 3 | Marcar en modo avión y volver a conectar | Se sincroniza |
| 4 | Marcar 3 puntos y calcular ruta | Línea, distancia y tiempo |
| 5 | Grabar 10 min con la pantalla encendida | Trazado continuo |
| 6 | Recargar la página durante la grabación | El recorrido continúa |
| 7 | Finalizar sin conexión y reconectar | Aparece pendiente y luego se sube |
| 8 | Negar el permiso de ubicación | Mensaje claro, sin cierre |
| 9 | Entrar con otra cuenta | No ve datos de la primera |

Probar 5 y 6 en Chrome (Android) y Safari (iPhone).

## Antes de publicar

- Revisar `public/privacidad.html` con un abogado.
- Revisar los límites y condiciones de Supabase, OpenRouteService y OpenFreeMap para uso comercial.
- La ruta usa el perfil de automóvil; no considera restricciones propias de motos.
- Ejecutar `npm audit`.
