import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { GO2RTC_API_BASE, STREAM_SOURCE } from '../../lib/constants';

export function MjpegStream() {
  const [error, setError] = useState(false);
  const src = `${GO2RTC_API_BASE}/api/stream.mjpeg?src=${STREAM_SOURCE}`;

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center text-gray-500 space-y-2">
        <AlertTriangle className="h-10 w-10 text-red-500/50" />
        <p>Stream unavailable</p>
      </div>
    );
  }

  return (
    <img 
      src={src} 
      alt="Live Stream" 
      className="w-full h-full object-contain"
      onError={() => setError(true)}
    />
  );
}
