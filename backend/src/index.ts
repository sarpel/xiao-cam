import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import staticPlugin from '@fastify/static';
import proxy from '@fastify/http-proxy';
import websocket from '@fastify/websocket';
import { appendFile, stat, truncate, existsSync, mkdirSync } from 'node:fs';
import { promisify } from 'node:util';
import { join } from 'node:path';

const appendFileAsync = promisify(appendFile);
const statAsync = promisify(stat);
const truncateAsync = promisify(truncate);
import { config, ensureDataDirectories } from './config.js';
import { closeDb, initDb } from './db.js';
import { requireAuth } from './middleware/auth.js';
import { authRoutes } from './routes/auth.js';
import { recordingsRoutes } from './routes/recordings.js';
import { schedulerRoutes } from './routes/scheduler.js';
import { recorderRoutes } from './routes/recorder.js';
import { snapshotRoutes } from './routes/snapshots.js';
import { systemRoutes } from './routes/system.js';
import { eventsWsRoute } from './routes/events-ws.js';
import { recorderService } from './services/recorder.js';
import { schedulerService } from './services/scheduler.js';
import { snapshotService } from './services/snapshot.js';
import { healthService } from './services/health.js';
import { cleanupService } from './services/cleanup.js';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { id: string; username: string };
    user: { id: string; username: string };
  }
}

const app = Fastify({
  logger: true,
  ajv: {
    customOptions: {
      strictTypes: false,
    },
  },
});

const sessionCookieOptions = {
  httpOnly: true,
  secure: config.isProduction,
  sameSite: 'strict' as const,
  path: '/',
  maxAge: 86_400,
};

app.setErrorHandler((error, request, reply) => {
  request.log.error({ err: error }, 'Unhandled route error');
  if (!reply.sent) {
    reply.code(500).send({ error: 'Internal server error', statusCode: 500 });
  }
});

async function setupApp(): Promise<void> {
  ensureDataDirectories();
  mkdirSync(config.frontendDir, { recursive: true });
  initDb();
  const logFilePath = join(config.dataDir, 'backend.log');

  const writeLogLine = async (line: string): Promise<void> => {
    try {
      const fileStat = await statAsync(logFilePath).catch(() => null);
      if (fileStat && fileStat.size > 10 * 1024 * 1024) {
        await truncateAsync(logFilePath, 0);
      }
      await appendFileAsync(logFilePath, `${line}\n`, { encoding: 'utf8' });
    } catch {
      // Non-critical: log write failures should not crash the server
    }
  };

  app.addHook('onRequest', async (request) => {
    // Log only the path (not query strings) to avoid capturing sensitive query parameters
    const urlPath = request.url.split('?')[0];
    void writeLogLine(`${new Date().toISOString()} REQUEST ${request.method} ${urlPath}`);
  });

  app.addHook('onResponse', async (request, reply) => {
    const urlPath = request.url.split('?')[0];
    void writeLogLine(
      `${new Date().toISOString()} RESPONSE ${request.method} ${urlPath} ${reply.statusCode}`
    );
  });

  await app.register(cookie, {
    hook: 'onRequest',
  });

  await app.register(cors, {
    origin: config.isProduction ? config.allowedOrigins : config.allowedOrigins,
    credentials: true,
  });

  await app.register(jwt, {
    secret: config.jwtSecret,
    cookie: {
      cookieName: 'session',
      signed: false,
    },
  });

  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
  });

  app.decorateReply('setSessionCookie', function setSessionCookie(token: string): FastifyReply {
    return this.setCookie('session', token, sessionCookieOptions);
  });

  app.decorateReply('clearSessionCookie', function clearSessionCookie(): FastifyReply {
    return this.clearCookie('session', {
      path: '/',
      sameSite: 'strict',
      secure: config.isProduction,
      httpOnly: true,
    });
  });

  await app.register(staticPlugin, {
    root: config.frontendDir,
    prefix: '/',
    wildcard: false,
  });

  await app.register(proxy, {
    upstream: config.go2rtcUrl,
    prefix: '/stream',
    rewritePrefix: '/stream',
    preHandler: requireAuth,
  });

  await app.register(websocket);

  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(recordingsRoutes, { prefix: '/api/recordings' });
  await app.register(schedulerRoutes, { prefix: '/api/scheduler' });
  await app.register(recorderRoutes, { prefix: '/api/recorder' });
  await app.register(snapshotRoutes, { prefix: '/api/snapshots' });
  await app.register(systemRoutes, { prefix: '/api/system' });
  await app.register(eventsWsRoute);

  app.get('*', async (request: FastifyRequest, reply: FastifyReply) => {
    const path = request.url;
    if (path.startsWith('/api') || path.startsWith('/stream') || path.startsWith('/ws')) {
      reply.code(404).send({ error: 'Not found', statusCode: 404 });
      return;
    }

    const indexPath = join(config.frontendDir, 'index.html');
    if (!existsSync(indexPath)) {
      reply.code(404).send({ error: 'Frontend not built', statusCode: 404 });
      return;
    }

    reply.type('text/html').sendFile('index.html');
  });

  recorderService.init(app.log);
  schedulerService.init(app.log);
  snapshotService.init(app.log);
  healthService.init(app.log);
  cleanupService.init(app.log);

  healthService.start();
  cleanupService.start();
  schedulerService.start();
  snapshotService.startPeriodicCapture();
}

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, 'Shutting down backend');
  snapshotService.stopPeriodicCapture();
  schedulerService.stop();
  healthService.stop();
  cleanupService.stop();
  await recorderService.shutdown();
  closeDb();
  await app.close();
  process.exit(0);
}

declare module 'fastify' {
  interface FastifyReply {
    setSessionCookie(token: string): FastifyReply;
    clearSessionCookie(): FastifyReply;
  }
}

try {
  await setupApp();

  await app.listen({
    host: '0.0.0.0',
    port: config.port,
  });

  app.log.info({ port: config.port }, 'Backend server started');

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
} catch (error) {
  app.log.error({ err: error }, 'Failed to start backend');
  process.exit(1);
}
