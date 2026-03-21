import { createContext, useState, useEffect, ReactNode, useCallback, useRef } from 'react';
import { useAuth } from '../hooks/useAuth';

export type ConnectionStatus = 'connected' | 'connecting' | 'disconnected';

export interface WsEvent {
  type: string;
  payload?: unknown;
  timestamp: string;
}

interface WebSocketContextType {
  lastEvent: WsEvent | null;
  connectionStatus: ConnectionStatus;
  subscribe: (type: string, callback: (payload: unknown) => void) => () => void;
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

export function WebSocketProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [lastEvent, setLastEvent] = useState<WsEvent | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const subscribersRef = useRef<Map<string, Set<(payload: unknown) => void>>>(new Map());
  const reconnectAttempts = useRef(0);
  const isManualCloseRef = useRef(false);
  const connectRef = useRef<() => void>(() => undefined);

  const scheduleReconnect = useCallback(() => {
    const timeout = Math.min(1000 * Math.pow(2, reconnectAttempts.current), 30000);
    reconnectAttempts.current += 1;

    reconnectTimeoutRef.current = window.setTimeout(() => {
      connectRef.current();
    }, timeout);
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN || wsRef.current?.readyState === WebSocket.CONNECTING) {
      return;
    }

    setConnectionStatus('connecting');
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/events`;

    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      setConnectionStatus('connected');
      reconnectAttempts.current = 0;
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as WsEvent;
        setLastEvent(message);

        const subs = subscribersRef.current.get(message.type);
        if (subs) {
          subs.forEach(cb => cb(message.payload));
        }
      } catch {
        // Ignore parse errors
      }
    };

    ws.onclose = () => {
      setConnectionStatus('disconnected');
      wsRef.current = null;

      // Don't reconnect if this was a manual close (e.g., logout)
      if (isManualCloseRef.current) {
        isManualCloseRef.current = false;
        return;
      }

      scheduleReconnect();
    };

    ws.onerror = () => {
      ws.close();
    };

    wsRef.current = ws;
  }, [scheduleReconnect]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  useEffect(() => {
    if (!isAuthenticated) {
      // Mark this as a manual close before closing the connection
      isManualCloseRef.current = true;

      // Close any existing connection when logged out
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      reconnectAttempts.current = 0;
      return;
    }
    const connectTimer = window.setTimeout(() => {
      connect();
    }, 0);

    return () => {
      clearTimeout(connectTimer);
      // Mark this as a manual close when cleaning up
      isManualCloseRef.current = true;

      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect, isAuthenticated]);

  const subscribe = useCallback((type: string, callback: (payload: unknown) => void) => {
    if (!subscribersRef.current.has(type)) {
      subscribersRef.current.set(type, new Set());
    }
    subscribersRef.current.get(type)!.add(callback);

    return () => {
      const subs = subscribersRef.current.get(type);
      if (subs) {
        subs.delete(callback);
        if (subs.size === 0) {
          subscribersRef.current.delete(type);
        }
      }
    };
  }, []);

  return (
    <WebSocketContext.Provider value={{ lastEvent, connectionStatus, subscribe }}>
      {children}
    </WebSocketContext.Provider>
  );
}

export { WebSocketContext };
