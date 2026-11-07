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

`npm run check:setup` comprueba Node.js 24, dependencias y archivos necesarios. El servidor escucha por defecto en `http://localhost:3000`; `GET http://localhost:3000/api/v1/health` solo comprueba que la API responde. Este scaffold no carga archivos `.env` y todavía no conecta a Supabase. Si necesitas cambiar el puerto en PowerShell, define `$env:PORT = "3001"` antes de arrancarlo.

## Configuración de Supabase

Los scripts SQL de esquema y datos ficticios, además de los pasos para ejecutarlos desde el panel de Supabase, están en [`supabase/README.md`](supabase/README.md). El modelo canónico del proyecto sigue marcado como propuesto; revisa las decisiones pendientes antes de usarlo con datos reales. Ejecutar esos scripts en Supabase es un paso manual y no forma parte de `npm run check:setup` ni de las pruebas locales.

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