import { useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { GO2RTC_API_BASE, STREAM_SOURCE_FULL } from '../../lib/constants';

interface MseStreamProps {
  muted: boolean;
}

export function MseStream({ muted }: MseStreamProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const src = `${GO2RTC_API_BASE}/api/stream.mp4?src=${STREAM_SOURCE_FULL}`;
    video.src = src;
    
    video.play().catch(() => {
      // Autoplay might be blocked
    });

    const handleError = () => setError(true);
    video.addEventListener('error', handleError);

    return () => {
      video.removeEventListener('error', handleError);
      video.src = '';
    };
  }, []);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center text-gray-500 space-y-2">
        <AlertTriangle className="h-10 w-10 text-red-500/50" />
        <p>MSE Stream unavailable</p>
      </div>
    );
  }

  return (
    <video
      ref={videoRef}
      className="w-full h-full object-contain"
      autoPlay
      playsInline
      muted={muted}
    />
  );
}
