import { useCallback, useMemo } from 'react';
import { Wifi, HardDrive, Clock, Circle } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { useApi } from '../../hooks/useApi';
import { useWebSocket } from '../../hooks/useWebSocket';
import { systemApi, recordingsApi, recorderApi, schedulerApi, RecorderStatus } from '../../lib/api';
import { Link } from 'react-router-dom';

export function StatusCards() {
  const { data: esp32Status } = useApi(systemApi.esp32Status, { refetchInterval: 5000 });
  const { data: diskStats } = useApi(recordingsApi.getStats, { refetchInterval: 30000 });
  const { data: recorderStatus, refetch: refetchRecorder } = useApi(recorderApi.status, { refetchInterval: 5000 });
  const { data: schedules } = useApi(schedulerApi.list);
  
  const { lastMessage: recorderEvent } = useWebSocket<RecorderStatus>('recorder:state');

  const isRecording = (recorderEvent?.state ?? recorderStatus?.state) === 'recording';
  const activeSchedules = useMemo(() => (schedules ?? []).filter((schedule) => schedule.enabled === 1).length, [schedules]);

  const toggleRecording = async () => {
    try {
      if (isRecording) {
        await recorderApi.stop();
      } else {
        await recorderApi.start();
      }
      refetchRecorder();
    } catch (err) {
      // Error handled by api
    }
  };

  const formatBytes = useCallback((bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }, []);

  const diskUsedMb = diskStats?.total_size_mb ?? 0;
  const diskFreeMb = diskStats?.disk_free_mb ?? 0;
  const diskUsedPercent = diskUsedMb + diskFreeMb > 0 ? (diskUsedMb / (diskUsedMb + diskFreeMb)) * 100 : 0;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
      {/* ESP32 Card */}
      <Card>
        <div className="flex items-start justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-blue-500/10 rounded-lg">
              <Wifi className="h-6 w-6 text-blue-500" />
            </div>
            <div>
              <h3 className="text-lg font-medium text-white">Camera Status</h3>
              <p className="text-sm text-gray-400">{esp32Status?.sensor || 'Unknown Sensor'}</p>
            </div>
          </div>
          <div className={`px-2.5 py-1 rounded-full text-xs font-medium ${esp32Status ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
            {esp32Status ? 'Online' : 'Offline'}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-4">
          <div>
            <p className="text-sm text-gray-400">Signal</p>
            <p className="text-lg font-medium text-white">{esp32Status?.wifi_rssi ?? 0} dBm</p>
          </div>
          <div>
            <p className="text-sm text-gray-400">FPS</p>
            <p className="text-lg font-medium text-white">{esp32Status?.fps ?? 0}</p>
          </div>
          <div>
            <p className="text-sm text-gray-400">Free Heap</p>
            <p className="text-lg font-medium text-white">{formatBytes(esp32Status?.free_heap ?? 0)}</p>
          </div>
        </div>
      </Card>

      {/* Recording Card */}
      <Card>
        <div className="flex items-start justify-between">
          <div className="flex items-center space-x-3">
            <div className={`p-2 rounded-lg ${isRecording ? 'bg-red-500/10' : 'bg-gray-800'}`}>
              <Circle className={`h-6 w-6 ${isRecording ? 'text-red-500 fill-red-500 animate-pulse' : 'text-gray-400'}`} />
            </div>
            <div>
              <h3 className="text-lg font-medium text-white">Recording</h3>
              <p className="text-sm text-gray-400">{isRecording ? 'Active' : 'Idle'}</p>
            </div>
          </div>
          <Button 
            variant={isRecording ? 'danger' : 'primary'} 
            size="sm"
            onClick={toggleRecording}
          >
            {isRecording ? 'Stop' : 'Start'}
          </Button>
        </div>
        <div className="mt-4">
          <p className="text-sm text-gray-400">Current File</p>
          <p className="text-sm font-medium text-white truncate">
            {isRecording ? recorderStatus?.file || 'Recording...' : 'None'}
          </p>
        </div>
      </Card>

      {/* Disk Card */}
      <Card>
        <div className="flex items-start justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-purple-500/10 rounded-lg">
              <HardDrive className="h-6 w-6 text-purple-500" />
            </div>
            <div>
              <h3 className="text-lg font-medium text-white">Storage</h3>
              <p className="text-sm text-gray-400">{diskStats?.total_count ?? 0} files</p>
            </div>
          </div>
        </div>
        <div className="mt-4">
          <div className="flex justify-between text-sm mb-1">
            <span className="text-gray-400">Used: {formatBytes(diskUsedMb * 1024 * 1024)}</span>
            <span className="text-gray-400">Free: {formatBytes(diskFreeMb * 1024 * 1024)}</span>
          </div>
          <div className="w-full bg-gray-800 rounded-full h-2">
            <div 
              className={`h-2 rounded-full ${
                diskUsedPercent > 90 ? 'bg-red-500' : 
                diskUsedPercent > 75 ? 'bg-yellow-500' : 'bg-green-500'
              }`}
              style={{ width: `${Math.min(diskUsedPercent, 100)}%` }}
            ></div>
          </div>
        </div>
      </Card>

      {/* Schedule Card */}
      <Card>
        <div className="flex items-start justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-yellow-500/10 rounded-lg">
              <Clock className="h-6 w-6 text-yellow-500" />
            </div>
            <div>
              <h3 className="text-lg font-medium text-white">Schedules</h3>
              <p className="text-sm text-gray-400">{activeSchedules} active</p>
            </div>
          </div>
          <Link to="/settings" className="text-sm text-blue-500 hover:text-blue-400">
            Manage
          </Link>
        </div>
        <div className="mt-4">
          <p className="text-sm text-gray-400">Next Scheduled</p>
          <p className="text-lg font-medium text-white">
            {activeSchedules > 0 ? 'Check settings' : 'None'}
          </p>
        </div>
      </Card>
    </div>
  );
}
