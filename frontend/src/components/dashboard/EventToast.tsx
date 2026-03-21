import { useEffect, useState } from 'react';
import { useWebSocketContext } from '../../hooks/useWebSocketContext';
import { WsEvent } from '../../contexts/WebSocketContext';
import { X, Info, AlertTriangle, CheckCircle } from 'lucide-react';
import { clsx } from 'clsx';

interface Toast extends WsEvent {
  id: string;
}

const MAX_TOASTS = 5;
const TOAST_DURATION = 5000;

export function EventToast() {
  const { lastEvent } = useWebSocketContext();
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    if (!lastEvent) return;
    
    if (lastEvent.type === 'system:status') return;

    const newToast: Toast = {
      ...lastEvent,
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
    };

    const addTimer = window.setTimeout(() => {
      setToasts((prev) => {
        const updated = [...prev, newToast];
        // Hard limit enforcement - remove oldest if over limit
        if (updated.length > MAX_TOASTS) {
          return updated.slice(-MAX_TOASTS);
        }
        return updated;
      });
    }, 0);

    const timer = setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== newToast.id));
    }, TOAST_DURATION);

    return () => {
      clearTimeout(addTimer);
      clearTimeout(timer);
    };
  }, [lastEvent]);

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col space-y-2">
      {toasts.map(toast => {
        const isError = toast.type.includes('error') || toast.type.includes('fail');
        const isSuccess = toast.type.includes('success') || toast.type.includes('started');
        
        return (
          <div 
            key={toast.id}
            className={clsx(
              'flex items-start p-4 rounded-lg shadow-lg border w-80 transform transition-all duration-300',
              isError ? 'bg-red-900/20 border-red-500/30 text-red-200' :
              isSuccess ? 'bg-green-900/20 border-green-500/30 text-green-200' :
              'bg-[#1a1a2e] border-gray-700 text-gray-200'
            )}
          >
            <div className="flex-shrink-0 mr-3">
              {isError ? <AlertTriangle className="h-5 w-5 text-red-400" /> :
               isSuccess ? <CheckCircle className="h-5 w-5 text-green-400" /> :
               <Info className="h-5 w-5 text-blue-400" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">
                {toast.type}
              </p>
              {toast.payload !== undefined && (
                <p className="text-xs opacity-80 mt-1 truncate">
                  {typeof toast.payload === 'string' ? toast.payload : JSON.stringify(toast.payload)}
                </p>
              )}
            </div>
            <button 
              onClick={() => removeToast(toast.id)}
              className="flex-shrink-0 ml-4 opacity-50 hover:opacity-100 transition-opacity cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
