import { useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { GO2RTC_API_BASE, STREAM_SOURCE_FULL } from '../../lib/constants';

interface WebRtcStreamProps {
  muted: boolean;
  onFallback: () => void;
}

export function WebRtcStream({ muted, onFallback }: WebRtcStreamProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(false);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  // Store onFallback in a ref to avoid restarting the WebRTC connection when the parent
  // re-renders and passes a new inline arrow function reference.
  const onFallbackRef = useRef(onFallback);
  onFallbackRef.current = onFallback;

  useEffect(() => {
    let mounted = true;

    const initWebRTC = async () => {
      try {
        const pc = new RTCPeerConnection({
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
        });
        pcRef.current = pc;

        pc.addTransceiver('video', { direction: 'recvonly' });
        pc.addTransceiver('audio', { direction: 'recvonly' });

        pc.ontrack = (event) => {
          if (videoRef.current && event.streams[0]) {
            videoRef.current.srcObject = event.streams[0];
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        const url = new URL(`${GO2RTC_API_BASE}/api/webrtc`, window.location.origin);
        url.searchParams.set('src', STREAM_SOURCE_FULL);

        const response = await fetch(url.toString(), {
          method: 'POST',
          body: new URLSearchParams({
            type: offer.type,
            sdp: offer.sdp || ''
          })
        });

        if (!response.ok) throw new Error('WebRTC signaling failed');

        const answer = await response.json();
        if (!mounted) return;

        await pc.setRemoteDescription(new RTCSessionDescription(answer));
      } catch (err) {
        if (mounted) {
          setError(true);
          onFallbackRef.current();
        }
      }
    };

    initWebRTC();

    return () => {
      mounted = false;
      if (pcRef.current) {
        pcRef.current.close();
      }
    };
  }, []); // stable: onFallbackRef.current is always up-to-date without causing reconnects

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center text-gray-500 space-y-2">
        <AlertTriangle className="h-10 w-10 text-red-500/50" />
        <p>WebRTC failed, falling back...</p>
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
