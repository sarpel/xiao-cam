import { createReadStream, existsSync } from 'node:fs';
import { join } from 'node:path';
import S from 'fluent-json-schema';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { snapshotService } from '../services/snapshot.js';
export async function snapshotRoutes(app) {
    app.addHook('preHandler', requireAuth);
    app.get('/live', async (_request, reply) => {
        try {
            const response = await fetch(`http://${config.esp32Ip}/capture`);
            if (!response.ok || !response.body) {
                reply.code(502).send({ error: 'Failed to capture live snapshot', statusCode: 502 });
                return;
            }
            reply.header('Content-Type', response.headers.get('content-type') || 'image/jpeg');
            const arrayBuffer = await response.arrayBuffer();
            reply.send(Buffer.from(arrayBuffer));
        }
        catch (error) {
            app.log.error({ err: error }, 'Live snapshot proxy failed');
            reply.code(500).send({ error: 'Unable to proxy live snapshot', statusCode: 500 });
        }
    });
    app.get('/:date/:filename', {
        schema: {
            params: S.object()
                .prop('date', S.string().pattern('^\\d{4}-\\d{2}-\\d{2}$').required())
                .prop('filename', S.string().minLength(1).required()),
        },
    }, async (request, reply) => {
        const filePath = join(config.snapshotsDir, request.params.date, request.params.filename);
        if (!existsSync(filePath)) {
            reply.code(404).send({ error: 'Snapshot not found', statusCode: 404 });
            return;
        }
        reply.header('Content-Type', 'image/jpeg');
        reply.send(createReadStream(filePath));
    });
    app.post('/take', async (request, reply) => {
        try {
            const result = await snapshotService.fetchAndSave();
            reply.send(result);
        }
        catch (error) {
            request.log.error({ err: error }, 'Force snapshot capture failed');
            reply.code(500).send({ error: 'Unable to take snapshot', statusCode: 500 });
        }
    });
}
