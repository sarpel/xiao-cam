export async function requireAuth(request, reply) {
    try {
        const payload = await request.jwtVerify({ onlyCookie: true });
        request.user = {
            id: payload.id,
            username: payload.username,
        };
    }
    catch {
        reply.code(401).send({ error: 'Unauthorized', statusCode: 401 });
        return;
    }
}
