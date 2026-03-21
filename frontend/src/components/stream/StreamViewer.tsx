import { useState, useEffect, useRef } from 'react';
import { Maximize, Camera, Volume2, VolumeX } from 'lucide-react';
import { clsx } from 'clsx';
import { MjpegStream } from './MjpegStream';
import { MseStream } from './MseStream';
import { WebRtcStream } from './WebRtcStream';
import { snapshotsApi } from '../../lib/api';
import { Button } from '../ui/Button';

type StreamMode = 'mjpeg' | 'mse' | 'webrtc';

function supportsMSE() {
  return 'MediaSource' in window;
}

function supportsWebRTC() {
  return 'RTCPeerConnection' in window;
}

function selectStreamMode(): StreamMode {
  const lanIp = import.meta.env.VITE_LAN_IP || window.location.hostname;
  const isRemote = window.location.hostname !== lanIp
                   && !window.location.hostname.endsWith('.local')
                   && window.location.hostname !== 'localhost'
                   && window.location.hostname !== '127.0.0.1';
  if (!isRemote && supportsWebRTC()) return 'webrtc';
  if (supportsMSE()) return 'mse';
  return 'mjpeg';
}

export function StreamViewer() {
  const [mode, setMode] = useState<StreamMode>(selectStreamMode());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [takingSnapshot, setTakingSnapshot] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const handleSnapshot = async () => {
    try {
      setTakingSnapshot(true);
      await snapshotsApi.take();
    } catch (err) {
      console.error('Failed to take snapshot:', err);
    } finally {
      setTakingSnapshot(false);
    }
  };

  return (
    <div 
      ref={containerRef}
      className={clsx(
        'relative bg-black rounded-xl overflow-hidden border border-gray-800 group',
        isFullscreen ? 'h-screen w-screen rounded-none border-none' : 'aspect-video w-full'
      )}
    >
      {/* Stream Content */}
      <div className="absolute inset-0 flex items-center justify-center">
        {mode === 'mjpeg' && <MjpegStream />}
        {mode === 'mse' && <MseStream muted={isMuted} />}
        {mode === 'webrtc' && <WebRtcStream muted={isMuted} onFallback={() => setMode('mse')} />}
      </div>

      {/* Overlay Top Left */}
      <div className="absolute top-4 left-4 flex items-center space-x-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <div className="bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-lg text-xs font-medium text-white border border-white/10">
          LIVE • {mode.toUpperCase()}
        </div>
      </div>

      {/* Controls Bottom */}
      <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => setIsMuted(!isMuted)}
            className="text-white hover:bg-white/20"
          >
            {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </Button>
          
          <select 
            value={mode}
            onChange={(e) => setMode(e.target.value as StreamMode)}
            className="bg-black/50 text-white text-sm rounded-md border border-white/20 px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="webrtc">WebRTC</option>
            <option value="mse">MSE</option>
            <option value="mjpeg">MJPEG</option>
          </select>
        </div>

        <div className="flex items-center space-x-2">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={handleSnapshot}
            loading={takingSnapshot}
            className="text-white hover:bg-white/20"
          >
            <Camera className="h-5 w-5" />
          </Button>
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={toggleFullscreen}
            className="text-white hover:bg-white/20"
          >
            <Maximize className="h-5 w-5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
