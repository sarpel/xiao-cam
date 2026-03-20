import { eventBus } from '../services/event-bus.js';
const clients = new Set();
export async function eventsWsRoute(app) {
    const broadcast = (event) => {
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
    app.get('/ws/events', {
        websocket: true,
    }, async (connection, request) => {
        try {
            await request.jwtVerify({ onlyCookie: true });
        }
        catch {
            connection.socket.close(1008, 'Unauthorized');
            return;
        }
        clients.add(connection.socket);
        connection.socket.on('close', () => {
            clients.delete(connection.socket);
        });
    });
}
