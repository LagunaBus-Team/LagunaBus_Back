# LagunaBus Back

API REST de LagunaBus: backend en Node.js + Express con base de datos Supabase (Postgres, Auth, Storage). Este repositorio contiene únicamente el backend; el frontend vive en `LagunaBus-Team/LagunaBus_Front` y la documentación académica en `LagunaBus_README`.

- Producción: `https://laguna-bus-back.vercel.app` (healthcheck en `GET /api/v1/health`).
- CI: GitHub Actions ejecuta `npm test` en cada push/PR a `devl` o `prod`.

## Requisitos

- Node.js 24
- npm 11

## Variables de entorno

Copia `.env.example` a `.env` y define:

| Variable | Uso |
|---|---|
| `SUPABASE_URL` | URL del proyecto Supabase (obligatoria) |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de administración; solo en el backend, jamás en el frontend |
| `SUPABASE_ANON_KEY` | Clave pública del proyecto; la usa el cliente de MFA como `apikey` mientras el `Authorization` lleva el token del usuario |
| `JWT_SECRET` | Secreto de la sesión |
| `CORS_ORIGIN` | Origen permitido del frontend (`http://localhost:5173` en local; el dominio de Vercel en producción) |
| `FRONTEND_URL` | Origen del frontend para los enlaces de recuperación de contraseña |
| `NODE_ENV` / `RUTAS_SIN_PROTECCION` | Bypass de autenticación de rutas **solo** en desarrollo (ambos valores exactos) |
| `PORT` | Puerto del servidor (3000 por defecto) |

## Desarrollo local

```bash
npm ci
npm run check:setup   # comprueba Node 24, dependencias y archivos
npm test              # 60 pruebas
npm run dev           # escucha en http://localhost:3000
```

## Arquitectura

Por módulo, en capas:

```
routes/*.routes.js        → define endpoints y aplica middlewares
validations/*.js          → esquemas Zod que validan body/params/query
controllers/*.js           → orquestan la petición y formatean la respuesta
models/*.js / services/*.js → lógica de negocio y acceso a datos
config/database.js         → cliente Supabase service-role (PostgREST)
```

Middlewares transversales: `autenticacion.js` (valida el Bearer token contra Supabase Auth en cada request y carga perfil+rol en `req.usuario`), `autorizacion.js` (`requerirRol`), `validacion.js` (Zod), `errores.js` (manejo central de errores). Las respuestas usan `{ ok: true, data }` / `{ ok: false, mensaje, errores }`.

Roles en `profile_roles`: `user`, `route_admin`, `application_admin`. El rol principal se resuelve en `models/Usuario.js` (`obtenerRolPrincipal`): route_admin y application_admin se presentan como `admin` ante los endpoints que usan `requerirRol('admin')`; el superadmin tiene además `requerirSuperAdmin`.

## Autenticación y cuenta (CM-27, CM-50)

- `POST /auth/registro` — crea cuenta Auth + perfil + rol `user`; usuario único; limpieza de cuenta parcial si falla algo.
- `POST /auth/login` — correo/contraseña contra Supabase Auth. Si el usuario tiene un factor TOTP **verificado**, responde `{ requiereMfa, factorId, accessToken }` (sesión parcial AAL1).
- `POST /auth/mfa/verificar-login` — `challenge` + `verify` con el código de 6 dígitos; devuelve la sesión completa (AAL2, nuevo token), usuario y rol.
- `GET /auth/verificar` — valida el token y devuelve el usuario (rol y perfil).
- `POST /auth/logout` — cierre de sesión.

### MFA / TOTP (2FA)

- `GET /auth/mfa/factores` — lista los factores TOTP del usuario (detecta si ya tiene 2FA activo).
- `POST /auth/mfa/iniciar` — enrola un factor TOTP y devuelve QR + secret + URI.
- `POST /auth/mfa/verificar-enrolamiento` — verifica el código y activa el factor.
- `DELETE /auth/mfa/desactivar` — elimina el factor (schema propio `mfaDesactivarSchema`, solo `factorId`).

Las operaciones MFA usan un cliente Supabase autenticado **como el usuario** (`clienteUsuario(accessToken)`): la `SUPABASE_ANON_KEY` identifica el proyecto en `apikey` y el `Authorization: Bearer` lleva la identidad del usuario. El backend nunca ve el secret después de la verificación.

### Perfil y recuperación

- `PATCH /auth/perfil` — cambia el nombre de usuario.
- `POST /auth/perfil/foto` — sube el avatar al bucket público `Fotos` de Supabase Storage (JPG/PNG/WebP, 2 MB, nombre `{userId}/{uuid}.{ext}` vía Multer); actualiza `user_metadata` y borra el avatar anterior verificando propiedad (`esRutaAvatarPropia`). El backend usa `SUPABASE_SERVICE_ROLE_KEY`; nunca la configures en el frontend.
- `POST /auth/reset/solicitar` — correo de recuperación con `redirectTo = FRONTEND_URL/nueva-contrasena`; no revela si el correo existe (anti-enumeración).
- `POST /auth/reset/confirmar` — valida el token y cambia la contraseña.

## Rutas (CM-28, CM-38) y paradas (CM-29)

Integrados en `devl`.

- `GET /rutas` / `GET /rutas/:id` — lectura; la colección acepta `?activo=true|false`.
- `POST /rutas` — crea la ruta y asigna al `route_admin` autenticado como su administrador.
- `PATCH /rutas/:id` — actualiza (requiere rol y propiedad).
- `DELETE /rutas/:id` — baja lógica (`activo: false`).
- `POST /rutas/:id/desvios` — registra un desvío temporal (geometría GeoJSON + ventana de vigencia, valida solapamientos).
- `GET /paradas` / `:id` / `:id/rutas` — lectura pública (búsqueda, filtro activo).
- `POST/PUT/PATCH/DELETE /paradas...` — gestión con autenticación y rol.
- Relaciones ruta-parada: `GET/POST/PUT/DELETE /rutas/:id/paradas...` con sentido (ida/vuelta) y orden.

Para pruebas locales sin token: `NODE_ENV=development` + `RUTAS_SIN_PROTECCION=true` (solo lectura pública de rutas en desarrollo; nunca en producción).

## Reportes ciudadanos (CM-36/44) y alertas (CM-43)

- `POST /reportes` — incidente con tipo (`bloqueo|choque|desvio|lentitud`), ruta y/o parada, coordenadas opcionales y descripción ≤ 2000 chars. **Límite: 5 reportes por usuario por día** (429 al pasarse). Coordenadas van juntas; checks equivalentes en la BD.
- El servicio de alertas evalúa acumulación de reportes por (ruta, tipo, ventana) y genera `admin_alerts` con estados `pendiente → en_revision → confirmada → resuelta/descartada`; los endpoints de alertas requieren rol admin.

## Reseñas de usuarios (CM-51)

- `GET /resenas?ruta_id=` — lista reseñas (de una ruta o todas) con join a ruta y usuario, total y promedio. Público.
- `POST /resenas` — crea o **actualiza** la reseña del usuario para una ruta (`ruta_id`, `calificacion` 1-5, `comentario` 3-500 chars). Requiere sesión. Una reseña por usuario y ruta (UNIQUE en la tabla `reviews`).
- `DELETE /resenas/:id` — elimina una reseña (rol admin).

Migración: `supabase/scripts/04-reviews-rutas.sql` (tabla `reviews` por ruta).

## Estadísticas (CM-41)

- `/estadisticas/*` (resumen, por-mes, usuarios, reportes, rutas, exportar) — requiere superadmin.
- `/admin/estadisticas/*` (resumen, serie, exportar) — requiere rol admin.

## SuperAdmin (CM-49)

Todos los endpoints requieren rol exacto `application_admin`:

- `GET /superadmin/usuarios`, `POST` (crea `user` o `route_admin`; no permite SuperAdmins desde la API), `PATCH /:id` (nombre/usuario), `PATCH /:id/estado` (activa/desactiva; desactivar bloquea login y archiva reportes), `DELETE /:id` (con protecciones: no borrar SuperAdmins ni a sí mismo).

Los SuperAdmins se crean con `npm run bootstrap:superadmin` (requiere `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`; pregunta las cuentas en la terminal).

## Base de datos (Supabase)

Scripts SQL versionados en `supabase/scripts/`, se ejecutan manualmente desde el SQL Editor en orden:

1. `01-schema.sql` — esquema completo (enums, checks, FKs, índices, RLS).
2. `02-demo-data.sql` — fixtures idempotentes.
3. `04-reviews-rutas.sql` — migración de `reviews` a reseñas por ruta.

Tablas: `profiles`, `profile_roles`, `routes`, `stops`, `route_stops`, `units`, `reviews`, `incident_reports`, `admin_alerts`, `route_changes`. Las reglas de integridad viven en la BD además de la validación Zod (doble capa).

## Pruebas

```bash
npm test
```

11 archivos, 60 pruebas (modelos, API con la app real y dependencias inyectadas, scripts SQL, health). Cobren: auth/perfil/MFA, rutas, paradas, alertas, reportes, superadmin, setup.

## Despliegue

- Vercel sirve el backend en `https://laguna-bus-back.vercel.app` con las variables de entorno del proyecto (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `JWT_SECRET`, `FRONTEND_URL=https://lagunabus-front.vercel.app`, `CORS_ORIGIN`).
- `authService.js` incluye respaldo `FRONTEND_PRODUCCION` al dominio del frontend si `FRONTEND_URL` no está definida.

## Ramas y flujo

- Ramas de tarea `CM-XX-...` → PR a `devl` → PR de `devl` a `prod` para liberar.
- Proteger `prod` (PR, aprobación, chequeo `test`) y `devl` (PR + CI).
