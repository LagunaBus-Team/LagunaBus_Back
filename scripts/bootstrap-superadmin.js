import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { crearUsuarioSuperAdminSchema } from '../src/validations/superAdminValidation.js';

const CANTIDAD_MAXIMA_SUPERADMINS = 20;

export function validarCantidadSuperAdmins(valor) {
  const entrada = valor.trim();
  if (!entrada) return 1;

  const cantidad = Number(entrada);
  if (!Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > CANTIDAD_MAXIMA_SUPERADMINS) {
    throw new Error(`Indica una cantidad entera entre 1 y ${CANTIDAD_MAXIMA_SUPERADMINS}.`);
  }
  return cantidad;
}

export async function registrarSuperAdmin({
  cliente,
  nombre,
  correo,
  contrasena,
}) {
  const { data, error: errorAuth } = await cliente.auth.admin.createUser({
    email: correo,
    password: contrasena,
    user_metadata: { nombre },
    email_confirm: true,
  });
  if (errorAuth) throw errorAuth;
  if (!data?.user?.id) {
    throw new Error('Supabase Auth no devolvió el identificador de la cuenta creada.');
  }

  const id = data.user.id;
  const { error: errorPerfil } = await cliente
    .from('profiles')
    .upsert({ id, nombre });

  const errorCreacion = errorPerfil ?? (await cliente
    .from('profile_roles')
    .upsert([
      { profile_id: id, role: 'user' },
      { profile_id: id, role: 'application_admin' },
    ])).error;

  if (errorCreacion) {
    const { error: errorLimpieza } = await cliente.auth.admin.deleteUser(id);
    if (errorLimpieza) {
      throw new AggregateError(
        [errorCreacion, errorLimpieza],
        'Falló la asignación del rol y no se pudo eliminar la cuenta parcial.',
      );
    }
    throw errorCreacion;
  }

  return { id, correo: data.user.email };
}

function preguntar(prompt) {
  const interfaz = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    interfaz.question(prompt, (respuesta) => {
      interfaz.close();
      resolve(respuesta);
    });
  });
}

function preguntarContrasena() {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error('La contraseña requiere una terminal interactiva; no se aceptan argumentos de línea de comandos.');
  }

  process.stdout.write('Contraseña (entrada oculta): ');
  process.stdin.setRawMode(true);
  process.stdin.setEncoding('utf8');
  process.stdin.resume();

  return new Promise((resolve, reject) => {
    let valor = '';
    const terminar = (error) => {
      process.stdin.removeListener('data', recibir);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(valor);
    };
    const recibir = (entrada) => {
      for (const caracter of entrada) {
        if (caracter === '\u0003') return terminar(new Error('Operación cancelada.'));
        if (caracter === '\r' || caracter === '\n') return terminar();
        if (caracter === '\u007f' || caracter === '\b') {
          valor = Array.from(valor).slice(0, -1).join('');
        } else {
          valor += caracter;
        }
      }
    };
    process.stdin.on('data', recibir);
  });
}

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Define SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el entorno.');
  }

  const cantidad = validarCantidadSuperAdmins(
    await preguntar('¿Cuántos SuperAdmins deseas crear? (1-20) [1]: '),
  );
  const cliente = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  for (let indice = 1; indice <= cantidad; indice += 1) {
    console.log(`\nCuenta ${indice} de ${cantidad}`);
    const resultado = crearUsuarioSuperAdminSchema.safeParse({
      nombre: (await preguntar('Nombre: ')).trim(),
      correo: (await preguntar('Correo: ')).trim().toLowerCase(),
      contrasena: await preguntarContrasena(),
    });
    if (!resultado.success) {
      throw new Error(resultado.error.issues[0]?.message ?? 'Datos inválidos.');
    }

    const usuario = await registrarSuperAdmin({
      cliente,
      nombre: resultado.data.nombre,
      correo: resultado.data.correo,
      contrasena: resultado.data.contrasena,
    });
    console.log(`SuperAdmin creado: ${usuario.correo} (${usuario.id}).`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`No se pudo registrar el SuperAdmin: ${error.message}`);
    process.exitCode = 1;
  });
}
