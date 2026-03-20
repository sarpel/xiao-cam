import { useEffect, useState } from 'react';
import { useWebSocketContext } from '../contexts/WebSocketContext';

export function useWebSocket<T>(eventType: string) {
  const { subscribe, connectionStatus } = useWebSocketContext();
  const [lastMessage, setLastMessage] = useState<T | null>(null);

  useEffect(() => {
    const unsubscribe = subscribe(eventType, (payload) => {
      setLastMessage(payload as T);
    });
    return unsubscribe;
  }, [eventType, subscribe]);

  return { lastMessage, connectionStatus };
}
