import { createReadStream, existsSync } from 'node:fs';
import { join, resolve, normalize, sep } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { schemaBuilder as S } from '../lib/fluent-schema.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { snapshotService } from '../services/snapshot.js';

function isPathSafe(filePath: string, baseDir: string): boolean {
  const resolvedBase = resolve(normalize(baseDir)) + sep;
  const resolvedFile = resolve(normalize(filePath));
  return resolvedFile.startsWith(resolvedBase);
}

export async function snapshotRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAuth);

  app.get('/live', async (_request, reply) => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5_000);
      let response: Response;
      try {
        response = await fetch(`http://${config.esp32Ip}/capture`, { signal: controller.signal });
      } finally {
        clearTimeout(timeoutId);
      }
      if (!response.ok || !response.body) {
        reply.code(502).send({ error: 'Failed to capture live snapshot', statusCode: 502 });
        return;
      }

      reply.header('Content-Type', response.headers.get('content-type') || 'image/jpeg');
      const arrayBuffer = await response.arrayBuffer();
      reply.send(Buffer.from(arrayBuffer));
    } catch (error) {
      app.log.error({ err: error }, 'Live snapshot proxy failed');
      reply.code(500).send({ error: 'Unable to proxy live snapshot', statusCode: 500 });
    }
  });

  app.get<{ Params: { date: string; filename: string } }>(
    '/:date/:filename',
    {
      schema: {
        params: S.object()
          .prop('date', S.string().pattern('^\\d{4}-\\d{2}-\\d{2}$'))
          .prop('filename', S.string().pattern('^[a-zA-Z0-9_.-]+\\.jpg$'))
          .required(['date', 'filename'])
          .additionalProperties(false),
      },
    },
    async (request, reply) => {
      const filePath = join(config.snapshotsDir, request.params.date, request.params.filename);
      if (!isPathSafe(filePath, config.snapshotsDir)) {
        reply.code(400).send({ error: 'Invalid filename', statusCode: 400 });
        return;
      }
      if (!existsSync(filePath)) {
        reply.code(404).send({ error: 'Snapshot not found', statusCode: 404 });
        return;
      }

      reply.header('Content-Type', 'image/jpeg');
      reply.send(createReadStream(filePath));
    }
  );

  app.post('/take', async (request, reply) => {
    try {
      const result = await snapshotService.fetchAndSave();
      reply.send(result);
    } catch (error) {
      request.log.error({ err: error }, 'Force snapshot capture failed');
      reply.code(500).send({ error: 'Unable to take snapshot', statusCode: 500 });
    }
  });
}
