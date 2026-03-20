import S from 'fluent-json-schema';
import cron from 'node-cron';
import { requireAuth } from '../middleware/auth.js';
import { schedulerService } from '../services/scheduler.js';
export async function schedulerRoutes(app) {
    app.addHook('preHandler', requireAuth);
    app.get('/', async (_request, reply) => {
        reply.send(schedulerService.list());
    });
    app.post('/', {
        schema: {
            body: S.object()
                .prop('name', S.string().minLength(1).maxLength(100).required())
                .prop('cron_start', S.string().minLength(1).required())
                .prop('duration_minutes', S.integer().minimum(1).maximum(24 * 60).required())
                .prop('enabled', S.boolean())
                .additionalProperties(false),
        },
    }, async (request, reply) => {
        try {
            if (!cron.validate(request.body.cron_start)) {
                reply.code(400).send({ error: 'Invalid cron expression', statusCode: 400 });
                return;
            }
            const input = {
                name: request.body.name,
                cron_start: request.body.cron_start,
                duration_minutes: request.body.duration_minutes,
                enabled: request.body.enabled === false ? 0 : 1,
            };
            const created = schedulerService.create(input);
            reply.code(201).send(created);
        }
        catch (error) {
            request.log.error({ err: error }, 'Create schedule failed');
            reply.code(500).send({ error: 'Unable to create schedule', statusCode: 500 });
        }
    });
    app.put('/:id', {
        schema: {
            params: S.object().prop('id', S.string().minLength(1).required()),
            body: S.object()
                .prop('name', S.string().minLength(1).maxLength(100).required())
                .prop('cron_start', S.string().minLength(1).required())
                .prop('duration_minutes', S.integer().minimum(1).maximum(24 * 60).required())
                .prop('enabled', S.boolean().required())
                .additionalProperties(false),
        },
    }, async (request, reply) => {
        try {
            if (!cron.validate(request.body.cron_start)) {
                reply.code(400).send({ error: 'Invalid cron expression', statusCode: 400 });
                return;
            }
            const updated = schedulerService.update(request.params.id, {
                name: request.body.name,
                cron_start: request.body.cron_start,
                duration_minutes: request.body.duration_minutes,
                enabled: request.body.enabled ? 1 : 0,
            });
            reply.send(updated);
        }
        catch (error) {
            request.log.error({ err: error }, 'Update schedule failed');
            reply.code(500).send({ error: 'Unable to update schedule', statusCode: 500 });
        }
    });
    app.delete('/:id', {
        schema: {
            params: S.object().prop('id', S.string().minLength(1).required()),
        },
    }, async (request, reply) => {
        try {
            schedulerService.remove(request.params.id);
            reply.send({ ok: true });
        }
        catch (error) {
            request.log.error({ err: error }, 'Delete schedule failed');
            reply.code(500).send({ error: 'Unable to delete schedule', statusCode: 500 });
        }
    });
}
