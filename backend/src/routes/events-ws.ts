import type { FastifyInstance, FastifyRequest } from 'fastify';
import { eventBus, type AppEvent, type EventCallback } from '../services/event-bus.js';

interface WsLike {
  readyState: number;
  send(data: string): void;
  on(event: 'close', listener: () => void): void;
  close(code?: number, reason?: string): void;
}

const clients = new Set<WsLike>();

export async function eventsWsRoute(app: FastifyInstance): Promise<void> {
  const broadcast: EventCallback = (event: AppEvent) => {
    const message = JSON.stringify(event);
    for (const client of clients) {
      if (client.readyState === 1) {
        client.send(message);
      }
    }
  };

  eventBus.subscribe(broadcast);

  app.addHook('onClose', async () => {
    eventBus.unsubscribe(broadcast);
    clients.clear();
  });

  app.get(
    '/ws/events',
    {
      websocket: true,
    },
    async (connection, request: FastifyRequest) => {
      try {
        await request.jwtVerify<{ id: string; username: string }>({ onlyCookie: true });
      } catch {
        connection.socket.close(1008, 'Unauthorized');
        return;
      }

      clients.add(connection.socket);
      connection.socket.on('close', () => {
        clients.delete(connection.socket);
      });
    }
  );
}
