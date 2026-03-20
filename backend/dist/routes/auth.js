import S from 'fluent-json-schema';
import bcrypt from 'bcryptjs';
import { getDb } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
export async function authRoutes(app) {
    app.post('/login', {
        schema: {
            body: S.object()
                .prop('username', S.string().minLength(1).maxLength(64).required())
                .prop('password', S.string().minLength(1).maxLength(256).required())
                .additionalProperties(false),
        },
        config: {
            rateLimit: {
                max: 5,
                timeWindow: '1 minute',
            },
        },
    }, async (request, reply) => {
        try {
            const { username, password } = request.body;
            const db = getDb();
            const user = db
                .prepare('SELECT * FROM users WHERE username = @username')
                .get({ username });
            if (!user) {
                reply.code(401).send({ error: 'Invalid credentials', statusCode: 401 });
                return;
            }
            const valid = await bcrypt.compare(password, user.password_hash);
            if (!valid) {
                reply.code(401).send({ error: 'Invalid credentials', statusCode: 401 });
                return;
            }
            const token = await reply.jwtSign({ id: user.id, username: user.username });
            reply.setSessionCookie(token);
            reply.send({ id: user.id, username: user.username });
        }
        catch (error) {
            request.log.error({ err: error }, 'Login failed');
            reply.code(500).send({ error: 'Login failed', statusCode: 500 });
        }
    });
    app.post('/logout', { preHandler: requireAuth }, async (_request, reply) => {
        reply.clearSessionCookie();
        reply.send({ ok: true });
    });
    app.get('/me', { preHandler: requireAuth }, async (request, reply) => {
        reply.send({ id: request.user.id, username: request.user.username });
    });
    app.post('/change-password', {
        preHandler: requireAuth,
        schema: {
            body: S.object()
                .prop('currentPassword', S.string().minLength(1).required())
                .prop('newPassword', S.string().minLength(8).maxLength(256).required())
                .additionalProperties(false),
        },
    }, async (request, reply) => {
        try {
            const db = getDb();
            const existing = db
                .prepare('SELECT * FROM users WHERE id = @id')
                .get({ id: request.user.id });
            if (!existing) {
                reply.code(404).send({ error: 'User not found', statusCode: 404 });
                return;
            }
            const valid = await bcrypt.compare(request.body.currentPassword, existing.password_hash);
            if (!valid) {
                reply.code(400).send({ error: 'Current password is incorrect', statusCode: 400 });
                return;
            }
            const newHash = await bcrypt.hash(request.body.newPassword, 12);
            db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, request.user.id);
            reply.send({ ok: true });
        }
        catch (error) {
            request.log.error({ err: error }, 'Change password failed');
            reply.code(500).send({ error: 'Unable to change password', statusCode: 500 });
        }
    });
}
