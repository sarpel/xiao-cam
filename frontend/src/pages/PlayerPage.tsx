import { useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, Download } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { recordingsApi, type RecordingRow } from '../lib/api';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import dayjs from 'dayjs';

export function PlayerPage() {
  const { date, file } = useParams<{ date: string; file: string }>();
  const navigate = useNavigate();

  const { data } = useApi(() => recordingsApi.listByDate(date!), {
    enabled: !!date
  });

  if (!date || !file) return null;

  const recordings: RecordingRow[] = data ?? [];
  const recording = recordings.find(r => r.filename === file);
  const currentIndex = recordings.findIndex(r => r.filename === file);
  
  const prevRecording = currentIndex > 0 ? recordings[currentIndex - 1] : null;
  const nextRecording = currentIndex !== -1 && currentIndex < recordings.length - 1
    ? recordings[currentIndex + 1]
    : null;

  const recordingUrl = recording
    ? `/api/recordings/${recording.date_folder}/${recording.filename}`
    : `/api/recordings/${date}/${file}`;

  const recordingEndIso = recording
    ? new Date(new Date(recording.start_time).getTime() + recording.duration_sec * 1000).toISOString()
    : null;

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = recordingUrl;
    a.download = recording?.filename ?? file;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => navigate(`/recordings/${date}`)}>
          <ChevronLeft className="h-5 w-5 mr-1" />
          Back to {dayjs(date).format('MMM D')}
        </Button>
        
        <Button variant="secondary" size="sm" onClick={handleDownload}>
          <Download className="h-4 w-4 mr-2" />
          Download
        </Button>
      </div>

      <div className="bg-black rounded-xl overflow-hidden border border-gray-800 aspect-video">
        <video
          src={recordingUrl}
          controls
          autoPlay
          className="w-full h-full"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-2">
          <h3 className="text-lg font-medium text-white mb-4">Recording Details</h3>
          {recording ? (
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-500">File Name</p>
                <p className="text-gray-300 font-medium">{recording.filename}</p>
              </div>
              <div>
                <p className="text-gray-500">Size</p>
                <p className="text-gray-300 font-medium">{formatBytes(recording.file_size_bytes)}</p>
              </div>
              <div>
                <p className="text-gray-500">Start Time</p>
                <p className="text-gray-300 font-medium">{dayjs(recording.start_time).format('HH:mm:ss')}</p>
              </div>
              <div>
                <p className="text-gray-500">End Time</p>
                <p className="text-gray-300 font-medium">{recordingEndIso ? dayjs(recordingEndIso).format('HH:mm:ss') : 'Unknown'}</p>
              </div>
            </div>
          ) : (
            <p className="text-gray-500">Loading details...</p>
          )}
        </Card>

        <Card>
          <h3 className="text-lg font-medium text-white mb-4">Navigation</h3>
          <div className="space-y-3">
            <Button 
              variant="secondary" 
              className="w-full justify-start"
              disabled={!prevRecording}
              onClick={() => prevRecording && navigate(`/recordings/${prevRecording.date_folder}/${prevRecording.filename}`)}
            >
              <ChevronLeft className="h-4 w-4 mr-2" />
              Previous Clip
            </Button>
            <Button 
              variant="secondary" 
              className="w-full justify-start"
              disabled={!nextRecording}
              onClick={() => nextRecording && navigate(`/recordings/${nextRecording.date_folder}/${nextRecording.filename}`)}
            >
              Next Clip
              <ChevronLeft className="h-4 w-4 ml-2 rotate-180" />
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
