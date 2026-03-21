import { createReadStream, existsSync, rmSync, statSync } from 'node:fs';
import { join, resolve, normalize, sep } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { schemaBuilder as S } from '../lib/fluent-schema.js';
import { getDb, type RecordingRow } from '../db.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';

interface DateParams {
  date: string;
}

interface FileParams {
  date: string;
  filename: string;
}

interface GroupedDayRow {
  date_folder: string;
  count: number;
  total_size: number;
}

interface StatRow {
  total_count: number;
  total_size: number;
  oldest_date: string | null;
}

function isPathSafe(filePath: string, baseDir: string): boolean {
  const normalizedFile = normalize(resolve(filePath));
  const normalizedBase = normalize(resolve(baseDir));
  
  const baseWithSep = normalizedBase.endsWith(sep) 
    ? normalizedBase 
    : normalizedBase + sep;
  
  return normalizedFile.startsWith(baseWithSep) 
    || normalizedFile === normalizedBase;
}
export async function recordingsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAuth);

  app.get('/', async (_request, reply) => {
    try {
      const db = getDb();
      const rows = db
        .prepare<unknown[], GroupedDayRow>(
          `SELECT date_folder, COUNT(1) AS count, COALESCE(SUM(file_size_bytes), 0) AS total_size
           FROM recordings
           GROUP BY date_folder
           ORDER BY date_folder DESC`
)
        .all();

      reply.send(rows);
    } catch (error) {
      app.log.error({ err: error }, 'Failed to list recording days');
      reply.code(500).send({ error: 'Unable to list recording days', statusCode: 500 });
    }
  });

  app.get('/stats', async (_request, reply) => {
    try {
      const db = getDb();
      const stat = db
        .prepare<unknown[], StatRow>(
          `SELECT
            COUNT(1) AS total_count,
            COALESCE(SUM(file_size_bytes), 0) AS total_size,
            MIN(date_folder) AS oldest_date
           FROM recordings`
)
        .get();

      const totalSizeMb = Number(((stat?.total_size || 0) / (1024 * 1024)).toFixed(2));
      reply.send({
        total_count: stat?.total_count || 0,
        total_size_mb: totalSizeMb,
        oldest_date: stat?.oldest_date || null,
      });
    } catch (error) {
      app.log.error({ err: error }, 'Failed to get recording stats');
      reply.code(500).send({ error: 'Unable to get recording stats', statusCode: 500 });
    }
  });

  app.get<{ Params: DateParams }>(
    '/:date',
    {
      schema: {
        params: S.object()
          .prop('date', S.string().pattern('^\\d{4}-\\d{2}-\\d{2}$'))
          .required(['date'])
          .additionalProperties(false),
      },
    },
    async (request, reply) => {
      try {
        const db = getDb();
        const rows = db
          .prepare<{ date: string }, RecordingRow>(
            'SELECT * FROM recordings WHERE date_folder = @date ORDER BY start_time DESC'
          )
          .all({ date: request.params.date });
        reply.send(rows);
      } catch (error) {
        app.log.error({ err: error }, 'Failed to list recordings by date');
        reply.code(500).send({ error: 'Unable to list recordings', statusCode: 500 });
      }
    }
  );

  app.get<{ Params: FileParams }>(
    '/:date/:filename',
    {
      schema: {
        params: S.object()
          .prop('date', S.string().pattern('^\\d{4}-\\d{2}-\\d{2}$'))
          .prop('filename', S.string().pattern('^[a-zA-Z0-9_.-]+\\.mp4$'))
          .required(['date', 'filename'])
          .additionalProperties(false),
      },
    },
    async (request, reply) => {
      const filePath = join(config.recordingsDir, request.params.date, request.params.filename);
      if (!isPathSafe(filePath, config.recordingsDir)) {
        reply.code(400).send({ error: 'Invalid filename', statusCode: 400 });
        return;
      }

      if (!existsSync(filePath)) {
        reply.code(404).send({ error: 'Recording not found', statusCode: 404 });
        return;
      }

      const stats = statSync(filePath);
      const rangeHeader = request.headers.range;

      if (!rangeHeader) {
        reply.header('Content-Type', 'video/mp4');
        reply.header('Content-Length', stats.size);
        reply.send(createReadStream(filePath));
        return;
      }

      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
      if (!match) {
        reply.code(416).send({ error: 'Invalid range header', statusCode: 416 });
        return;
      }

      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Number(match[2]) : stats.size - 1;

      if (Number.isNaN(start) || Number.isNaN(end) || start > end || end >= stats.size) {
        reply.code(416).send({ error: 'Unsatisfiable range', statusCode: 416 });
        return;
      }

      reply.code(206);
      reply.header('Content-Range', `bytes ${start}-${end}/${stats.size}`);
      reply.header('Accept-Ranges', 'bytes');
      reply.header('Content-Length', end - start + 1);
      reply.header('Content-Type', 'video/mp4');
      reply.send(createReadStream(filePath, { start, end }));
    }
  );

  app.delete<{ Params: FileParams }>(
    '/:date/:filename',
    {
      schema: {
        params: S.object()
          .prop('date', S.string().pattern('^\\d{4}-\\d{2}-\\d{2}$'))
          .prop('filename', S.string().pattern('^[a-zA-Z0-9_.-]+\\.mp4$'))
          .required(['date', 'filename'])
          .additionalProperties(false),
      },
    },
    async (request, reply) => {
      try {
        const filePath = join(config.recordingsDir, request.params.date, request.params.filename);
        if (!isPathSafe(filePath, config.recordingsDir)) {
          reply.code(400).send({ error: 'Invalid filename', statusCode: 400 });
          return;
        }
        if (existsSync(filePath)) {
          rmSync(filePath, { force: true });
        }

        const db = getDb();
        db.prepare('DELETE FROM recordings WHERE date_folder = ? AND filename = ?').run(
          request.params.date,
          request.params.filename
        );

        reply.send({ ok: true });
      } catch (error) {
        app.log.error({ err: error }, 'Failed to delete recording file');
        reply.code(500).send({ error: 'Unable to delete recording', statusCode: 500 });
      }
    }
  );

  app.delete<{ Params: DateParams }>(
    '/:date',
    {
      schema: {
        params: S.object()
          .prop('date', S.string().pattern('^\\d{4}-\\d{2}-\\d{2}$'))
          .required(['date'])
          .additionalProperties(false),
      },
    },
    async (request, reply) => {
      try {
        const dayPath = join(config.recordingsDir, request.params.date);
        if (existsSync(dayPath)) {
          rmSync(dayPath, { recursive: true, force: true });
        }

        const db = getDb();
        db.prepare('DELETE FROM recordings WHERE date_folder = ?').run(request.params.date);

        reply.send({ ok: true });
      } catch (error) {
        app.log.error({ err: error }, 'Failed to delete day recordings');
        reply.code(500).send({ error: 'Unable to delete day recordings', statusCode: 500 });
      }
    }
  );
}
