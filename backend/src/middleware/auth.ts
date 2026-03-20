import type { FastifyReply, FastifyRequest } from 'fastify';

export interface AuthUser {
  id: string;
  username: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthUser;
  }
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    const payload = await request.jwtVerify<{ id: string; username: string }>({ onlyCookie: true });
    request.user = {
      id: payload.id,
      username: payload.username,
    };
  } catch {
    reply.code(401).send({ error: 'Unauthorized', statusCode: 401 });
    return;
  }
}
