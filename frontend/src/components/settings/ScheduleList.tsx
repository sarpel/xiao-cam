import { useState } from 'react';
import { Edit2, Trash2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { ScheduleRow as Schedule, schedulerApi } from '../../lib/api';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ScheduleForm } from './ScheduleForm';
import { parseCron } from '../../lib/cron';

interface ScheduleListProps {
  schedules: Schedule[];
  onRefresh: () => void;
}

export function ScheduleList({ schedules, onRefresh }: ScheduleListProps) {
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleToggle = async (schedule: Schedule) => {
    try {
      await schedulerApi.update(schedule.id, { enabled: schedule.enabled === 1 ? 0 : 1 });
      onRefresh();
    } catch (err) {
      console.error('Failed to toggle schedule:', err);
      toast.error('Zamanlama değiştirilirken hata oluştu');
    }
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await schedulerApi.delete(deletingId);
      onRefresh();
    } catch (err) {
      console.error('Failed to delete schedule:', err);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-medium text-white">Recording Schedules</h3>
        <Button onClick={() => { setEditingSchedule(null); setIsFormOpen(true); }}>
          Add Schedule
        </Button>
      </div>

      {schedules.length === 0 ? (
        <div className="text-center py-8 text-gray-500 bg-[#1a1a2e] rounded-xl border border-gray-800">
          No schedules configured.
        </div>
      ) : (
        <div className="bg-[#1a1a2e] rounded-xl border border-gray-800 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-800/50 text-gray-400">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Time</th>
                <th className="px-4 py-3 font-medium">Duration</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {schedules.map(schedule => (
                <tr key={schedule.id} className="hover:bg-gray-800/20">
                  <td className="px-4 py-3 font-medium text-white">{schedule.name}</td>
                  <td className="px-4 py-3 text-gray-300">{parseCron(schedule.cron_start)?.startTime ?? '-'}</td>
                  <td className="px-4 py-3 text-gray-300">{schedule.duration_minutes} min</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleToggle(schedule)}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                        schedule.enabled === 1 ? 'bg-blue-600' : 'bg-gray-600'
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                          schedule.enabled === 1 ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => { setEditingSchedule(schedule); setIsFormOpen(true); }}
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-400 hover:text-red-300"
                      onClick={() => setDeletingId(schedule.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ScheduleForm
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        schedule={editingSchedule}
        onSuccess={() => {
          setIsFormOpen(false);
          onRefresh();
        }}
      />

      <ConfirmDialog
        isOpen={!!deletingId}
        onClose={() => setDeletingId(null)}
        onConfirm={handleDelete}
        title="Delete Schedule"
        message="Are you sure you want to delete this schedule? This action cannot be undone."
        confirmText="Delete"
      />
    </div>
  );
}
