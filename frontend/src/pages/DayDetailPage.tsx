import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, Trash2 } from 'lucide-react';
import dayjs from 'dayjs';
import { useApi } from '../hooks/useApi';
import { recordingsApi, type RecordingRow } from '../lib/api';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { RecordingTimeline } from '../components/recordings/RecordingTimeline';
import { RecordingRow as RecordingRowCard } from '../components/recordings/RecordingRow';

export function DayDetailPage() {
  const { date } = useParams<{ date: string }>();
  const navigate = useNavigate();
  const [showDeleteAll, setShowDeleteAll] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const { data, loading, refetch } = useApi(() => recordingsApi.listByDate(date!), {
    enabled: !!date
  });

  if (!date) return null;

  const handleDeleteAll = async () => {
    setIsDeleting(true);
    try {
      await recordingsApi.deleteDate(date);
      navigate('/recordings');
    } catch (err) {
      console.error('Failed to delete date folder:', err);
    } finally {
      setIsDeleting(false);
      setShowDeleteAll(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner className="h-8 w-8 text-blue-500" />
      </div>
    );
  }

  const recordings: RecordingRow[] = data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Button variant="ghost" size="sm" onClick={() => navigate('/recordings')}>
            <ChevronLeft className="h-5 w-5 mr-1" />
            Back
          </Button>
          <h1 className="text-2xl font-bold text-white">
            {dayjs(date).format('MMMM D, YYYY')}
          </h1>
        </div>
        
        {recordings.length > 0 && (
          <Button 
            variant="danger" 
            size="sm" 
            onClick={() => setShowDeleteAll(true)}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Delete All
          </Button>
        )}
      </div>

      {recordings.length > 0 ? (
        <>
          <RecordingTimeline recordings={recordings} date={date} />
          
          <div className="space-y-3">
            {recordings.map(rec => (
              <RecordingRowCard 
                key={rec.filename} 
                recording={rec} 
                onDelete={refetch} 
              />
            ))}
          </div>
        </>
      ) : (
        <div className="text-center py-12 bg-[#1a1a2e] rounded-xl border border-gray-800 text-gray-500">
          No recordings found for this date.
        </div>
      )}

      <ConfirmDialog
        isOpen={showDeleteAll}
        onClose={() => setShowDeleteAll(false)}
        onConfirm={handleDeleteAll}
        loading={isDeleting}
        title="Delete All Recordings"
        message={`Are you sure you want to delete all recordings for ${dayjs(date).format('MMMM D, YYYY')}? This action cannot be undone.`}
        confirmText="Delete All"
      />
    </div>
  );
}
