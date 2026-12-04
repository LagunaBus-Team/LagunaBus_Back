# Configuración inicial de Supabase (borrador)

El backend usa Supabase Auth para validar tokens y la tabla `routes` para el CRUD de rutas. Estos scripts preparan un esquema candidato; el contrato de la API depende de esa tabla, pero el esquema no se aplica automáticamente ni se prueba conectividad desde las pruebas locales.

`01-schema.sql` implementa las diez tablas del diccionario propuesto en `LagunaBus_README/README.md`, sección 3.8. Ese diccionario no declara el esquema aprobado. Antes de usar datos reales, revisa el modelo y las decisiones de retención con el equipo. En particular, el esquema restringe la eliminación de usuarios con reseñas, deja el acceso público cerrado y no crea permisos administrativos.

## Antes de comenzar

- Usa un proyecto Supabase nuevo y vacío, no uno con datos existentes.
- Confirma con el equipo que el borrador de esquema y la política de retención de reseñas son aceptables.
- No copies claves, contraseñas ni cadenas de conexión a estos archivos.
- No ejecutes el SQL en producción. Los scripts no han sido aplicados ni validados contra un proyecto Supabase real.

## Pasos en el panel de Supabase

1. Crea o selecciona un proyecto de desarrollo vacío en el panel de Supabase.
2. Abre **SQL Editor** y crea una consulta nueva.
3. Copia el contenido completo de [`scripts/01-schema.sql`](scripts/01-schema.sql) y pulsa **Run** una sola vez. Si falla, detente y revisa el error; no vuelvas a ejecutarlo parcialmente ni elimines objetos para forzar una segunda ejecución.
4. Abre **Table Editor** y confirma las tablas `profiles`, `profile_roles`, `routes`, `stops`, `route_stops`, `units`, `reviews`, `incident_reports`, `admin_alerts` y `route_changes`. En **Authentication → Users**, crea una cuenta de prueba después de instalar el esquema. El trigger crea su perfil y únicamente el rol `user`.
5. Si quieres cargar los ejemplos de usuario, reemplaza `REPLACE_WITH_TEST_ACCOUNT_EMAIL` en [`scripts/02-demo-data.sql`](scripts/02-demo-data.sql) por el correo de esa cuenta de prueba. En SQL Editor ejecuta el script completo. Sin una cuenta de prueba, cargará la ruta, paradas, relación y unidad ficticias, e informará que omitió reseña y reporte.
6. Confirma en Table Editor que los registros agregados tienen `estado_dato = demo`; las paradas de prueba no contienen coordenadas. No publiques estos fixtures como rutas reales.

`02-demo-data.sql` usa UUID fijos y `ON CONFLICT`, por lo que puede repetirse para restablecer los registros de demostración. No borres usuarios de prueba hasta que el equipo determine la retención de reseñas.

## API de rutas

Back implementa lectura pública en `GET /api/v1/rutas` y `GET /api/v1/rutas/:id`. Crear (`POST`), actualizar (`PATCH`), dar de baja (`DELETE`) y registrar desvíos (`POST /api/v1/rutas/:id/desvios`) requiere un token válido de Supabase Auth y el rol `route_admin` asignado a esa ruta. Quien crea la ruta queda como su administrador asignado; solo ese perfil puede modificarla o darla de baja. DELETE conserva la fila y sus referencias, marcando `activo = false`. La lista incluye rutas activas e inactivas para que el estado se pueda consultar.

La API consulta `profile_roles` para comprobar el rol vigente y `routes.route_admin_profile_id` para comprobar la propiedad. El rol `route_admin` se asigna desde la API SuperAdmin protegida descrita en el README de Back. Como el cliente administrativo del backend usa la clave de servicio, no expongas `SUPABASE_SERVICE_ROLE_KEY` al frontend ni compartas esa credencial. RLS sin políticas bloquea el acceso directo desde `anon` y `authenticated`, mientras la autorización del endpoint se aplica en Back.

`route_changes` conserva la geometría anterior y la alterna junto con motivo y fechas. Las lecturas públicas añaden `desvio_temporal` cuando la fecha actual está en `[fecha_inicio, fecha_fin)`; el fin excluido evita avisos al llegar exactamente al límite. Los periodos traslapados de una misma ruta se rechazan. El script `01-schema.sql` incluye `fecha_inicio`, `fecha_fin` y su restricción; actualizar este borrador no aplica una migración a una base existente.

En desarrollo local, las mutaciones pueden probarse temporalmente sin token/rol con `NODE_ENV=development` y `RUTAS_SIN_PROTECCION=true`; esa opción omite autenticación, rol y propiedad únicamente en el módulo de rutas. La validación de entradas permanece activa para respetar las restricciones del esquema. No habilites esta opción con datos reales.

## Seguridad y alcance

- RLS queda habilitado en las diez tablas sin políticas para `anon` ni `authenticated`. El acceso directo por la API REST de Supabase permanece denegado; el backend opera mediante su cliente administrativo y aplica autorización en sus endpoints.
- No desactives RLS, no añadas políticas abiertas y no uses la clave `service_role` en el frontend.
- `npm run check:setup` y `npm test` son comprobaciones locales; ninguna se conecta a Supabase. `GET /api/v1/health` comprueba solo que Express responde.
- El script de esquema sigue siendo un borrador y no fue aplicado ni validado contra un proyecto remoto en esta tarea. No hay CLI de Supabase configurada ni verificación de ejecución remota.

## Primer SuperAdmin

Después de confirmar que el proyecto tiene creadas las tablas requeridas por el backend, configura `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en el `.env` local y ejecuta `npm run bootstrap:superadmin` desde la raíz de Back. El comando pregunta cuántos SuperAdmins crear (1 por defecto, máximo 20) y luego pide nombre, correo distinto y contraseña oculta para cada cuenta. Se puede volver a ejecutar aunque ya haya SuperAdmins. No pegues la clave de servicio ni las contraseñas en el frontend, el repositorio o Jira. No modifica el esquema ni aplica migraciones.
