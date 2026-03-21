import { useState, useEffect } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { ScheduleRow as Schedule, schedulerApi } from '../../lib/api';
import { parseCron, toCron } from '../../lib/cron';

interface ScheduleFormProps {
  isOpen: boolean;
  onClose: () => void;
  schedule: Schedule | null;
  onSuccess: () => void;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function ScheduleForm({ isOpen, onClose, schedule, onSuccess }: ScheduleFormProps) {
  const [name, setName] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [startTime, setStartTime] = useState('00:00');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (schedule) {
      setName(schedule.name);
      try {
        const { days: parsedDays, startTime: parsedTime } = parseCron(schedule.cron_start);
        setDays(parsedDays);
        setStartTime(parsedTime);
      } catch (error) {
        console.error('Failed to parse cron string:', schedule.cron_start, error);
        // Fall back to default values if parsing fails
        setDays([1, 2, 3, 4, 5]);
        setStartTime('09:00');
      }
      setDurationMinutes(schedule.duration_minutes);
      setEnabled(schedule.enabled === 1);
    } else {
      setName('');
      setDays([1, 2, 3, 4, 5]);
      setStartTime('09:00');
      setDurationMinutes(60);
      setEnabled(true);
    }
    setError('');
  }, [schedule, isOpen]);

  const toggleDay = (dayIndex: number) => {
    setDays(prev => 
      prev.includes(dayIndex) 
        ? prev.filter(d => d !== dayIndex)
        : [...prev, dayIndex].sort()
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Name is required');
      return;
    }
    if (days.length === 0) {
      setError('Select at least one day');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const cron_start = toCron(days, startTime);
      const payload = { 
        name, 
        cron_start, 
        duration_minutes: durationMinutes, 
        enabled: enabled ? 1 : 0 
      };
      if (schedule) {
        await schedulerApi.update(schedule.id, payload);
      } else {
        await schedulerApi.create(payload as typeof payload & { name: string });
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save schedule');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={schedule ? 'Edit Schedule' : 'New Schedule'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-md text-red-400 text-sm">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">Name</label>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g., Work Hours"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">Days</label>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((day, index) => (
              <button
                key={day}
                type="button"
                onClick={() => toggleDay(index)}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                  days.includes(index)
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                }`}
              >
                {day}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Start Time</label>
            <input
              type="time"
              value={startTime}
              onChange={e => setStartTime(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Duration (min)</label>
            <input
              type="number"
              min="1"
              max="1440"
              value={durationMinutes}
              onChange={e => setDurationMinutes(parseInt(e.target.value) || 0)}
              className="w-full bg-gray-800 border border-gray-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex items-center space-x-2 pt-2">
          <input
            type="checkbox"
            id="enabled"
            checked={enabled}
            onChange={e => setEnabled(e.target.checked)}
            className="h-4 w-4 rounded border-gray-700 bg-gray-800 text-blue-600 focus:ring-blue-500 focus:ring-offset-gray-900 cursor-pointer"
          />
          <label htmlFor="enabled" className="text-sm font-medium text-gray-300 cursor-pointer">
            Enable schedule
          </label>
        </div>

        <div className="flex justify-end space-x-3 pt-4 border-t border-gray-800">
          <Button type="button" variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" loading={loading}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
