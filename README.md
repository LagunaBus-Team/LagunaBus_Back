# LagunaBus Back

API REST de LagunaBus. Este repositorio contiene únicamente el backend; la documentación académica del proyecto permanece en la carpeta workspace madre.

## Requisitos

- Node.js 24
- npm 11

## Desarrollo local

```powershell
npm ci
npm run check:setup
npm test
npm run dev
```

`npm run check:setup` comprueba Node.js 24, dependencias y archivos necesarios. El servidor escucha por defecto en `http://localhost:3000`; `GET http://localhost:3000/api/v1/health` solo comprueba que la API responde. `npm run dev` carga `.env`; el módulo de rutas requiere `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` para leer y escribir en Supabase. Si necesitas cambiar el puerto en PowerShell, define `$env:PORT = "3001"` antes de arrancarlo.

Los avatares se suben desde `POST /api/v1/auth/perfil/foto` al bucket público `Fotos` de Supabase Storage. El backend usa `SUPABASE_SERVICE_ROLE_KEY`; nunca la configures en el Front. Multer mantiene los formatos JPG, PNG y WebP y el límite de 2 MB. Al cambiar una foto, se elimina la anterior del bucket después de actualizar los metadatos de Auth. Los avatares anteriores guardados en `/uploads/avatares/` no se migran automáticamente; cópialos a Storage y actualiza sus metadatos o solicita que se vuelvan a subir.

## Módulo SuperAdmin (CM-49)

Todos los endpoints requieren un token Bearer de Supabase Auth y el rol exacto `application_admin`, comprobado contra `profile_roles` en cada solicitud:

- `GET /api/v1/superadmin/usuarios`: lista perfiles, correo, estado y roles.
- `POST /api/v1/superadmin/usuarios`: crea una cuenta normal (`rol: "user"`) o un administrador de rutas (`rol: "route_admin"`). No permite crear SuperAdmins desde la API.
- `PATCH /api/v1/superadmin/usuarios/:id`: modifica únicamente `nombre` y/o `usuario`.
- `PATCH /api/v1/superadmin/usuarios/:id/estado`: activa o desactiva con `{ "estado_cuenta": "active" }` o `{ "estado_cuenta": "deactivated" }`. Desactivar bloquea login y solicitudes autenticadas; también archiva los reportes no archivados.
- `DELETE /api/v1/superadmin/usuarios/:id`: elimina una cuenta y los reportes asociados según las FK. No permite eliminar o desactivar SuperAdmins ni borrarse a sí mismo; las referencias restrictivas de la base pueden impedir una eliminación.

Los SuperAdmins se crean mediante el script local `npm run bootstrap:superadmin`. Configura `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en `.env`; el comando pregunta cuántas cuentas crear (1 por defecto, máximo 20) y solicita nombre, correo y contraseña oculta para cada una. Puede ejecutarse aunque ya existan otros SuperAdmins; cada cuenta debe usar un correo distinto. Si falla el guardado del perfil/rol, elimina la cuenta Auth parcial. El script no se publica como endpoint y no ejecuta migraciones ni SQL.

## API de rutas

- `GET /api/v1/rutas` y `GET /api/v1/rutas/:id`: lectura pública. La colección acepta `?activo=true` o `?activo=false`; sin filtro devuelve todas las rutas.
- `POST /api/v1/rutas`: crea una ruta para el `route_admin` autenticado y asigna ese perfil como administrador de la ruta.
- `POST /api/v1/rutas/:id/desvios`: registra un desvío de una ruta para su `route_admin` asignado, con geometría alterna, motivo y fechas de inicio/fin. Si la ruta aún no tiene administrador, el `route_admin` autenticado puede reclamarla de forma condicional al registrar su primer desvío; no puede modificarla si ya pertenece a otro administrador.
- `PATCH /api/v1/rutas/:id`: actualiza una ruta solo si el usuario autenticado conserva el rol `route_admin` y es su administrador asignado.
- `DELETE /api/v1/rutas/:id`: realiza baja lógica (`activo: false`) con la misma autorización; no elimina filas ni relaciones.

Las mutaciones requieren `Authorization: Bearer <token>` de Supabase Auth. La asignación de `route_admin` se verifica en `profile_roles` en cada mutación; el rol se puede asignar desde la API SuperAdmin protegida. La tabla y el contrato están basados en el esquema candidato documentado en [`supabase/README.md`](supabase/README.md); este cambio no aplica el SQL ni valida conectividad con un proyecto Supabase.

Las lecturas de rutas incluyen `desvio_temporal`: el desvío vigente con `motivo`, `geometria_nueva`, `fecha_inicio` y `fecha_fin`, o `null` fuera de su periodo. El periodo se interpreta como `[fecha_inicio, fecha_fin)`. Registrar el desvío conserva la geometría base en `route_changes`; no reemplaza `routes.geometria_actual` ni calcula una ruta alterna automáticamente.

Para pruebas locales de este módulo, puedes abrir temporalmente las mutaciones sin token ni rol definiendo `$env:NODE_ENV = 'development'` y `$env:RUTAS_SIN_PROTECCION = 'true'` en PowerShell antes de iniciar el servidor. El valor predeterminado es `false`; la apertura solo se habilita con ambos valores exactos y nunca en `production`. Aunque se omite autenticación, rol y propiedad, las validaciones de los datos siguen activas. No habilites esta opción con datos o servicios reales.

### Contrato de request y response

Las respuestas exitosas usan `{ "ok": true, "data": ... }`; los errores incluyen `ok: false` y un mensaje. Cada objeto de ruta devuelve todas las columnas de `routes`, incluyendo `route_admin_profile_id`. No devuelve automáticamente relaciones de `route_stops`, `stops` o `units`; por ahora la API implementa CRUD de la tabla `routes`, no de las diez tablas del esquema.

`POST /api/v1/rutas` requiere `nombre`. Los campos restantes son opcionales o tienen valores por defecto en PostgreSQL. `id`, `route_admin_profile_id` y `fecha_creacion` son administrados por el servidor. Ejemplo completo:

```json
{
  "numero": "TEST-01",
  "nombre": "Ruta de prueba",
  "descripcion": "Ruta ficticia para pruebas",
  "tarifa": 12.5,
  "horario_inicio": "06:00:00",
  "horario_fin": "22:00:00",
  "frecuencia_minutos": 15,
  "color_hex": "#555555",
  "activo": true,
  "estado_dato": "demo",
  "fuente_dato": "Prueba local",
  "verificado_en": null,
  "geometria_original": {
    "type": "LineString",
    "coordinates": [[-103.45, 25.55], [-103.44, 25.56]]
  },
  "geometria_actual": null
}
```

La respuesta de creación y consulta tiene la forma siguiente; las propiedades opcionales pueden ser `null`:

```json
{
  "ok": true,
  "data": {
    "id": "00000000-0000-4000-8000-000000000001",
    "numero": "TEST-01",
    "nombre": "Ruta de prueba",
    "descripcion": "Ruta ficticia para pruebas",
    "tarifa": 12.5,
    "horario_inicio": "06:00:00",
    "horario_fin": "22:00:00",
    "frecuencia_minutos": 15,
    "color_hex": "#555555",
    "activo": true,
    "route_admin_profile_id": null,
    "estado_dato": "demo",
    "fuente_dato": "Prueba local",
    "verificado_en": null,
    "geometria_original": {
      "type": "LineString",
      "coordinates": [[-103.45, 25.55], [-103.44, 25.56]]
    },
    "geometria_actual": null,
    "fecha_creacion": "2026-11-13T18:00:00.000Z"
  }
}
```

`PATCH /api/v1/rutas/{id}` acepta uno o más campos editables con el mismo formato (por ejemplo `{ "nombre": "Ruta actualizada" }`). Los valores se validan contra las restricciones del esquema SQL; esta validación no se desactiva para evitar escrituras incompatibles con la base de datos.

`POST /api/v1/rutas/{id}/desvios` acepta `motivo`, una `geometria_nueva` tipo `LineString` y `fecha_inicio`/`fecha_fin` como fechas ISO 8601 con zona horaria. La fecha de fin debe ser posterior al inicio; no se permiten periodos que se traslapen en la misma ruta. Ejemplo:

```json
{
  "motivo": "Obras en la avenida",
  "geometria_nueva": {
    "type": "LineString",
    "coordinates": [[-103.46, 25.54], [-103.43, 25.57]]
  },
  "fecha_inicio": "2026-11-27T08:00:00-06:00",
  "fecha_fin": "2026-11-27T18:00:00-06:00"
}
```

La respuesta pública de ruta expone `desvio_temporal` solo durante el periodo indicado; al finalizar, deja de mostrar el aviso y la geometría base almacenada permanece intacta. El esquema candidato de Supabase debe estar actualizado y aplicado manualmente para que la escritura funcione.

## API de reportes

- `POST /api/v1/reportes`: crea un incidente ciudadano autenticado.
- Campos: `tipo` obligatorio; `ruta_id` y/o `parada_id`; `latitud` y `longitud` opcionales juntas; `descripcion` opcional hasta 2000 caracteres.
- Tipos reales: `bloqueo`, `choque`, `desvio`, `lentitud`. Estado inicial: `pendiente`.
- Máximo: 5 reportes por usuario por día UTC. El backend consulta y aplica el límite; el Front solo ofrece feedback.
- RLS no tiene políticas en `incident_reports`, por lo que las escrituras del backend deben ejecutarse con la credencial de servicio configurada en el servidor.
- Cuando el reporte incluye `ruta_id`, el backend evalúa automáticamente la generación de alertas: 4 personas distintas en una ventana de 60 minutos.

## API de alertas

- `GET /api/v1/alertas`: lista alertas de las rutas asignadas al `route_admin` autenticado. Acepta `?estado=pendiente|en_revision|confirmada|descartada|resuelta` y `?ruta_id=<uuid>`.
- `PATCH /api/v1/alertas/:id/estado`: actualiza el estado de una alerta propia. El cuerpo es `{ "estado": "en_revision" }`; las transiciones permitidas son pendiente → en revisión/confirmada/descartada, en revisión → confirmada/descartada y confirmada → resuelta.
- Ambos endpoints requieren token Bearer y verifican en el backend la asignación de la ruta; ser administrador global por sí solo no permite revisar alertas de rutas ajenas.
- Cada alerta listada incluye `ruta: { id, numero, nombre }` para identificarla en el panel sin exponer solo el UUID.
- `ALERTAS_UMBRAL` configura el mínimo de reportantes distintos (predeterminado: `4`); `ALERTAS_VENTANA_MINUTOS` configura la ventana (predeterminado: `60`). Ambos valores deben ser enteros positivos.

El servicio `alertasService.evaluarAcumulacion({ rutaId, tipo })` calcula la cantidad de usuarios distintos con reportes no archivados dentro de la ventana y genera o actualiza una alerta al alcanzar el umbral. Tras una alerta descartada o resuelta, requiere el umbral completo de usuarios distintos con reportes posteriores al `ventana_fin` anterior antes de generar otra; así no reactiva la misma evidencia. El módulo de reportes de CM-36 debe invocarlo después de guardar un reporte asociado a una ruta; ese módulo aún no está implementado en esta rama, por lo que la generación automática todavía no está conectada a una petición de usuario. La consulta y revisión también requieren las tablas `incident_reports` y `admin_alerts`; no se aplicó ninguna migración.
## API de paradas (CM-29)

La implementación está publicada en la rama `CM-29-modulo-de-paradas` (commit `a3c853d`); aún no está integrada en `devl`.

- Lectura pública: `GET /api/v1/paradas?activo=true|false&busqueda=...`, `GET /api/v1/paradas/:id` y `GET /api/v1/paradas/:id/rutas`.
- Gestión de paradas: `POST /api/v1/paradas`, `PUT /api/v1/paradas/:id`, `PATCH /api/v1/paradas/:id/activar`, `PATCH /api/v1/paradas/:id/desactivar` y `DELETE /api/v1/paradas/:id`. Las mutaciones requieren autenticación y rol `admin`; eliminar una parada también elimina sus relaciones en `route_stops`.
- Relación ruta-parada: `GET /api/v1/rutas/:id/paradas`, `POST /api/v1/rutas/:id/paradas`, `PUT /api/v1/rutas/:id/paradas/orden` y `DELETE /api/v1/rutas/:id/paradas/:paradaId?sentido=ida|vuelta`. La relación conserva sentido y orden.
- Nombre, descripción y coordenadas se validan en la API; latitud y longitud deben enviarse juntas. La lectura no requiere autenticación.
- Las mutaciones de relaciones requieren token, pero la rama actual no comprueba que quien modifica la relación sea administrador propietario de la ruta. El bypass de autenticación solo aplica en desarrollo cuando se habilita expresamente; revisar la autorización de propiedad antes de usar con datos reales.

Usa esta sección junto con los README de ambos repositorios en la rama CM-29. La información no describe el checkout `devl` hasta que los cambios sean integrados.

## Configuración de Supabase

Los scripts SQL de esquema y datos ficticios, además de los pasos para ejecutarlos desde el panel de Supabase, están en [`supabase/README.md`](supabase/README.md). El modelo canónico del proyecto sigue marcado como propuesto; revisa las decisiones pendientes antes de usarlo con datos reales. Ejecutar esos scripts en Supabase es un paso manual y no forma parte de `npm run check:setup` ni de las pruebas locales. Para inventariar el esquema que ya está aplicado sin modificarlo, usa el diagnóstico de solo lectura [`supabase/diagnostics/inspect-current-schema.sql`](supabase/diagnostics/inspect-current-schema.sql); compara objetos observados con el modelo propuesto del README canónico.

## Pruebas

```powershell
npm test
```

GitHub Actions ejecuta las pruebas en cada pull request dirigido a `devl` o `prod` y en cada push a esas ramas.

## Ramas y primer push

- `devl`: rama de integración para cambios generales.
- `prod`: rama estable y base para despliegues.
- Flujo recomendado: ramas de tarea hacia `devl`; PR de `devl` hacia `prod` para liberar una versión.

Después de crear un repositorio remoto vacío en GitHub y copiar su URL:

```powershell
git remote add origin <URL_DEL_REPO>
git add .
git commit -m "chore: scaffold backend"
git push -u origin prod
git switch -c devl
git push -u origin devl
```

Selecciona `prod` como rama predeterminada en GitHub. El commit inicial lo hará una persona del equipo; este repo local todavía no tiene commits.

## Protección de `prod`

El workflow solo publica un resultado de CI; no activa protecciones por sí mismo. En GitHub, una persona administradora debe configurar una regla para `prod` que exija pull request, al menos una aprobación, aprobación de Code Owners cuando se haya completado `.github/CODEOWNERS`, resolución de conversaciones y el chequeo `test`. Activa también **Require approval of the most recent reviewable push**. GitHub no cuenta la autoaprobación de quien abrió el PR. Conviene proteger también `devl` con PR y CI. Las opciones pueden variar según plan y tipo de repositorio.

## Crear el equipo de Code Owners

En una organización, abre **Organization → Teams → New team**, crea el equipo de revisores, agrega integrantes y dale permiso de escritura (`Write`) en este repositorio. En `.github/CODEOWNERS`, usa `* @organizacion/slug-del-equipo`. En una cuenta personal no hay equipos de organización: usa `* @usuario-github` y dale permiso de escritura a esa cuenta. Cambia los ejemplos antes de activar la exigencia de Code Owners.
_