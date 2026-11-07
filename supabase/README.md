# Configuración inicial de Supabase (borrador)

El backend todavía no usa un cliente Supabase ni valida tokens o consultas a la base de datos. Estos scripts preparan un esquema candidato; no prueban conectividad desde la API.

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

`02-demo-data.sql` usa UUID fijos y `ON CONFLICT`, por lo que puede repetirse para restablecer los registros de demostración. No borres usuarios de prueba hasta que el equipo determine la retención de reseñas. No asignes roles `route_admin` o `application_admin` a cuentas reales: la API todavía no implementa autorización.

## Seguridad y alcance

- RLS queda habilitado en las diez tablas sin políticas para `anon` ni `authenticated`. El acceso por la API REST de Supabase permanecerá denegado hasta que el equipo diseñe y revise políticas adecuadas.
- No desactives RLS, no añadas políticas abiertas y no uses la clave `service_role` en el frontend. El backend actual no necesita credenciales de Supabase.
- `npm run check:setup` y `npm test` son comprobaciones locales; ninguna se conecta a Supabase. `GET /api/v1/health` comprueba solo que Express responde.
- El script de esquema no es una migración aplicada. No hay CLI de Supabase configurada ni verificación de ejecución remota en esta tarea.
