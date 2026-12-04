import express from 'express';
import cors from 'cors';
import { manejarErrores, rutaNoEncontrada } from './middlewares/errores.js';
import authRoutes    from './routes/auth.routes.js';
import alertasRoutes from './routes/alertas.routes.js';
import reportesRoutes from './routes/reportes.routes.js';
import paradasRoutes from './routes/paradas.routes.js';
import rutasRoutes from './routes/rutas.routes.js';
import superAdminRoutes from './routes/superAdmin.routes.js';
import estadisticasRoutes from './routes/estadisticas.routes.js';
import estadisticasAdminRoutes from './routes/estadisticasAdmin.routes.js';
import resenasRoutes from './routes/resenas.routes.js';

const app = express();

app.disable('x-powered-by');
app.use(cors({
  // En producción el frontend vive en Vercel; .env lo define en local
  origin: process.env.CORS_ORIGIN ?? 'https://lagunabus-front.vercel.app',
  credentials: true,
}));
app.use(express.json({ limit: '100kb' }));

app.get('/api/v1/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/api/v1/auth',    authRoutes);
app.use('/api/v1/alertas', alertasRoutes);
app.use('/api/v1/reportes', reportesRoutes);
app.use('/api/v1/paradas', paradasRoutes);
app.use('/api/v1/rutas', rutasRoutes);
app.use('/api/v1/superadmin', superAdminRoutes);
app.use('/api/v1/estadisticas', estadisticasRoutes);
app.use('/api/v1/admin/estadisticas', estadisticasAdminRoutes);
app.use('/api/v1/resenas', resenasRoutes);

app.use(rutaNoEncontrada);
app.use(manejarErrores);

export default app;
