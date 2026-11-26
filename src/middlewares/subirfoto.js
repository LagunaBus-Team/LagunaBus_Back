import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

export const directorioAvatares = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../uploads/avatares',
);
fs.mkdirSync(directorioAvatares, { recursive: true });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, directorioAvatares),
    filename: (req, file, cb) => cb(null, `${req.usuario.id}-${randomUUID()}${EXT[file.mimetype]}`),
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (EXT[file.mimetype]) return cb(null, true);
    cb(Object.assign(new Error('Usa una imagen JPG, PNG o WebP.'), { code: 'TIPO_INVALIDO' }));
  },
}).single('foto');

export function subirFoto(req, res, next) {
  upload(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ ok: false, mensaje: 'La imagen no debe pasar de 2 MB.' });
    }
    if (err.code === 'TIPO_INVALIDO') {
      return res.status(400).json({ ok: false, mensaje: err.message });
    }
    next(err);
  });
}

export async function eliminarFoto(ruta) {
  if (typeof ruta !== 'string' || !ruta.startsWith('/uploads/avatares/')) return;

  const archivo = path.join(directorioAvatares, path.basename(ruta));
  try {
    await fs.promises.unlink(archivo);
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('No se pudo eliminar el avatar anterior:', err.message);
  }
}