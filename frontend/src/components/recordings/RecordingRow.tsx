import { useState } from 'react';
import { Play, Download, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { RecordingRow as Recording, recordingsApi } from '../../lib/api';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import dayjs from 'dayjs';

interface RecordingRowProps {
  recording: Recording;
  onDelete: () => void;
}

export function RecordingRow({ recording, onDelete }: RecordingRowProps) {
  const navigate = useNavigate();
  const [showDelete, setShowDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await recordingsApi.deleteFile(recording.date_folder, recording.filename);
      onDelete();
    } catch (err) {
      // Error handled
    } finally {
      setIsDeleting(false);
      setShowDelete(false);
    }
  };

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    const a = document.createElement('a');
    a.href = `/api/recordings/${recording.date_folder}/${recording.filename}`;
    a.download = recording.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <>
      <div 
        className="flex items-center p-4 bg-[#1a1a2e] border border-gray-800 rounded-xl hover:bg-gray-800/50 transition-colors cursor-pointer group"
        onClick={() => navigate(`/recordings/${recording.date_folder}/${recording.filename}`)}
      >
        <div className="relative w-32 h-20 bg-black rounded-lg overflow-hidden flex-shrink-0 border border-gray-700">
          <img 
            src={`/api/snapshots/${recording.date_folder}/thumb_${recording.filename.replace('.mp4', '.jpg')}`}
            alt="Thumbnail"
            className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
            <Play className="h-8 w-8 text-white" />
          </div>
          <div className="absolute bottom-1 right-1 bg-black/80 px-1.5 py-0.5 rounded text-[10px] font-medium text-white">
            {formatDuration(recording.duration_sec)}
          </div>
        </div>

        <div className="ml-4 flex-1 min-w-0">
          <h4 className="text-white font-medium truncate">
            {dayjs(recording.start_time).format('HH:mm:ss')}
          </h4>
          <div className="flex items-center space-x-4 mt-1 text-sm text-gray-400">
            <span>{formatBytes(recording.file_size_bytes)}</span>
            <span className="hidden sm:inline">{recording.filename}</span>
          </div>
        </div>

        <div className="ml-4 flex items-center space-x-2 opacity-0 group-hover:opacity-100 transition-opacity">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={handleDownload}
            className="text-gray-400 hover:text-white"
          >
            <Download className="h-4 w-4" />
          </Button>
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={(e) => { e.stopPropagation(); setShowDelete(true); }}
            className="text-red-400 hover:text-red-300"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showDelete}
        onClose={() => setShowDelete(false)}
        onConfirm={handleDelete}
        loading={isDeleting}
        title="Delete Recording"
        message={`Are you sure you want to delete ${recording.filename}?`}
        confirmText="Delete"
      />
    </>
  );
}
