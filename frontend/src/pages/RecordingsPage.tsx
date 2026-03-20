import { useApi } from '../hooks/useApi';
import { recordingsApi } from '../lib/api';
import { RecordingCalendar } from '../components/recordings/RecordingCalendar';
import { DayCard } from '../components/recordings/DayCard';
import { DiskUsageBar } from '../components/recordings/DiskUsageBar';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';

export function RecordingsPage() {
  const { data: datesData, loading: datesLoading } = useApi(recordingsApi.list);
  const { data: statsData } = useApi(recordingsApi.getStats);

  if (datesLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner className="h-8 w-8 text-blue-500" />
      </div>
    );
  }

  const dates = datesData || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Recordings</h1>
      </div>

      <DiskUsageBar stats={statsData} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <RecordingCalendar availableDates={dates} />
        </div>
        
        <div className="lg:col-span-2 space-y-4">
          <h3 className="text-lg font-medium text-white">Available Days</h3>
          {dates.length === 0 ? (
            <div className="text-center py-12 bg-[#1a1a2e] rounded-xl border border-gray-800 text-gray-500">
              No recordings found.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {dates.map(date => (
                <DayCard key={date.date_folder} date={date.date_folder} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
