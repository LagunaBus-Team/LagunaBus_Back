import multer from 'multer';
import { extensionesAvatar } from '../utils/avatares.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (extensionesAvatar[file.mimetype]) return cb(null, true);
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