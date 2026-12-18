import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { createDisplayRouter } from './routes/display.js';
import { createMenusRouter } from './routes/menus.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { database, checkDatabase, closeDatabase } from './config/db.js';
import { createAuthRouter } from './routes/auth.js';
import { createRestaurantsRouter } from './routes/restaurants.js';
import { createStatsRouter } from './routes/stats.js';
import { createMenuStorageService } from './services/menuStorageService.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { getAuthTokenLifetime, getJwtSecret } from './config/auth.js';
import { validateEnvironment } from './config/env.js';
import { createAuthMiddleware } from './middleware/auth.js';

export function createApp({ db = database, menuStorage } = {}) {
  const app = express();
  const storage = menuStorage || createMenuStorageService();
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0)
  if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops < 0) {
    throw new Error('TRUST_PROXY_HOPS must be a non-negative integer.')
  }

  app.set('trust proxy', trustProxyHops);
  app.use(helmet());
  const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.use(cors({
    origin(origin, callback) {
      if (!origin || corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      const error = new Error('Origin not allowed by CORS.')
      error.statusCode = 403
      callback(error)
    },
    credentials: true,
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const apiAuth = createAuthMiddleware(db).requireAuth;
  app.use('/api', (request, response, next) => {
    const isLogin = request.method === 'POST' && request.path === '/auth/login';
    const isLogout = request.method === 'POST' && request.path === '/auth/logout';
    const isPublicDisplay = request.path.startsWith('/display/') || request.path === '/display';
    if (isLogin || isLogout || isPublicDisplay) {
      next();
      return;
    }
    apiAuth(request, response, next);
  });

  const localMenuDirectory = process.env.MENU_LOCAL_STORAGE_DIR || path.resolve(process.cwd(), 'uploads', 'menus');
  app.use('/uploads/menus', express.static(localMenuDirectory, {
    immutable: true,
    maxAge: '1h',
  }));
  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/restaurants', createRestaurantsRouter(db));
  app.use('/api/stats', createStatsRouter(db));
  app.use('/api/dashboard', createStatsRouter(db));
  app.use('/api/restaurants', createMenusRouter(db, storage));
  app.use('/api/display', createDisplayRouter(db, storage));

  app.get('/health', async (_request, response) => {
    const [databaseResult, storageResult] = await Promise.allSettled([
      checkDatabase(db),
      storage.checkHealth(),
    ])
    const databaseStatus = databaseResult.status === 'fulfilled' ? 'available' : 'unavailable'
    const storageStatus = storageResult.status === 'fulfilled' ? 'available' : 'unavailable'
    const healthy = databaseStatus === 'available' && storageStatus === 'available'
    response.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'error',
      database: databaseStatus,
      storage: storageStatus,
    })
  });

  app.get('/health/database', async (_request, response) => {
    try {
      await checkDatabase(db);
      response.status(200).json({ status: 'ok', database: 'available' });
    } catch {
      if (process.env.NODE_ENV !== 'production') console.error('Database health check failed.')
      response.status(503).json({ status: 'error', database: 'unavailable' });
    }
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

export async function startServer() {
  validateEnvironment()
  getJwtSecret()
  getAuthTokenLifetime()
  await checkDatabase(database);
  const app = createApp();
  const port = Number(process.env.PORT || 5000);
  const host = process.env.HOST?.trim() || '0.0.0.0';
  return app.listen(port, host, () => {
    console.log(`Backend listening on ${host}:${port}`);
  });
}

// Stop accepting requests, drain active connections, then close PostgreSQL.
export function registerShutdownHandlers(server) {
  let shuttingDown = false

  const shutdown = (signal) => {
    if (shuttingDown) return
    shuttingDown = true
    console.log(`Received ${signal}; starting graceful shutdown.`)

    const forceCloseTimer = setTimeout(() => {
      server.closeAllConnections?.()
    }, 10_000)
    forceCloseTimer.unref()

    server.close((serverError) => {
      clearTimeout(forceCloseTimer)
      closeDatabase().then(() => {
        if (serverError) {
          console.error('HTTP server shutdown failed:', serverError)
          process.exitCode = 1
          return
        }
        console.log('HTTP server and database pool closed.')
      }).catch((databaseError) => {
        console.error('Database pool shutdown failed:', databaseError)
        process.exitCode = 1
      })
    })
  }

  process.once('SIGINT', () => shutdown('SIGINT'))
  process.once('SIGTERM', () => shutdown('SIGTERM'))
}

const app = createApp();
export default app;

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  startServer()
    .then(registerShutdownHandlers)
    .catch((error) => {
      console.error('Backend startup failed:', error);
      process.exitCode = 1;
    });
}
