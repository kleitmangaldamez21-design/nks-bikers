# Nk's Bikers

<img src="assets/logo.png" width="180" alt="Logo de Nk's Bikers">

App móvil para motociclistas (React Native + Expo).

## Estado

**Programado** (compila y empaqueta; falta probarlo en un teléfono real con un proyecto Supabase):
registro e inicio de sesión, perfil, checklist persistente con copia local, planificación y guardado
de rutas, grabación GPS en segundo plano, historial y detalle de recorridos.

**Pendiente:** recuperar contraseña, eliminar cuenta (exigido por las tiendas), política de privacidad,
búsqueda de direcciones, navegación giro a giro, pausa de recorrido, seguir una ruta mientras se graba.

**Fase 3 (no iniciada):** comunidad, grupos, rodadas, ubicación compartida, calificaciones,
fotografías y notificaciones sociales.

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
| routes | rutas guardadas: nombre, distancia, duración, línea |
| rides | recorridos: inicio, fin, distancia, tiempo, velocidad máxima, trazado |

Cada usuario solo accede a sus filas.

## API

- Datos: API REST de Supabase sobre las tablas anteriores (`select`, `insert`, `upsert`, `delete`).
- `POST /functions/v1/route` (requiere sesión)
  - Entrada: `{ "points": [[lon, lat], [lon, lat]] }` (2 a 25)
  - Salida: `{ "coordinates": [[lon, lat]], "distance_m": n, "duration_s": n }`
  - Errores: 400, 401, 404, 405, 502, 503

## Instalación

Requisitos: Node 22, cuenta en supabase.com, clave gratuita en openrouteservice.org y cuenta en expo.dev.

1. `npm install`
2. Crea un proyecto en Supabase. En **SQL Editor** ejecuta `supabase/migrations/0001_init.sql`.
3. Publica la función de rutas:
   ```
   npx supabase login
   npx supabase link --project-ref TU_REF
   npx supabase secrets set ORS_API_KEY=tu_clave
   npx supabase functions deploy route
   ```
4. `cp .env.example .env` y completa la URL y la clave `anon` (Project Settings > API).

## Generar el APK (Android)

No funciona en Expo Go: usa mapas nativos y GPS en segundo plano.

```
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value TU_URL --visibility plaintext
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value TU_CLAVE_ANON --visibility plaintext
npx eas-cli@latest build -p android --profile preview --environment preview
```

Para iPhone se necesita una cuenta de Apple Developer.

## Pruebas

Automáticas: `npm run typecheck` y `npm test`.

Manuales, en un teléfono:

| # | Prueba | Resultado esperado |
|---|---|---|
| 1 | Crear cuenta, confirmar correo, entrar | Se ven las pestañas |
| 2 | Marcar checklist, cerrar y abrir la app | Se conserva |
| 3 | Marcar en modo avión y volver a conectar | Se sincroniza |
| 4 | Marcar 3 puntos y calcular ruta | Línea, distancia y tiempo |
| 5 | Grabar 10 min con la pantalla apagada | Trazado continuo |
| 6 | Cerrar la app durante la grabación y abrirla | El recorrido sigue |
| 7 | Finalizar sin conexión y reconectar | Aparece pendiente y luego se sube |
| 8 | Negar el permiso de ubicación | Mensaje claro, sin cierre |
| 9 | Entrar con otra cuenta | No ve datos de la primera |

Probar 5 y 6 en varias marcas: algunas detienen apps en segundo plano para ahorrar batería.

## Antes de publicar

- Google Play exige justificar la ubicación en segundo plano y publicar una política de privacidad.
- Revisar los límites y condiciones de Supabase, OpenRouteService y OpenFreeMap para uso comercial.
- La ruta usa el perfil de automóvil; no considera restricciones propias de motos.
- Ejecutar `npm audit`.
