import type { FastifyInstance } from 'fastify';
import { schemaBuilder as S } from '../lib/fluent-schema.js';
import { requireAuth } from '../middleware/auth.js';
import { recorderService } from '../services/recorder.js';

export async function recorderRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAuth);

  app.post(
    '/start',
    {
      schema: {
        body: S.object(),
      },
    },
    async (request, reply) => {
    try {
      await recorderService.start();
      reply.send({ ok: true, status: recorderService.status() });
    } catch (error) {
      request.log.error({ err: error }, 'Failed to start recording');
      reply.code(500).send({ error: 'Unable to start recording', statusCode: 500 });
    }
    }
  );

  app.post(
    '/stop',
    {
      schema: {
        body: S.object(),
      },
    },
    async (request, reply) => {
    try {
      await recorderService.stop();
      reply.send({ ok: true, status: recorderService.status() });
    } catch (error) {
      request.log.error({ err: error }, 'Failed to stop recording');
      reply.code(500).send({ error: 'Unable to stop recording', statusCode: 500 });
    }
    }
  );

  app.get('/status', async (_request, reply) => {
    reply.send(recorderService.status());
  });
}
