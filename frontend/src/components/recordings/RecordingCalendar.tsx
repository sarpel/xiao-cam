import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import dayjs from 'dayjs';
import { clsx } from 'clsx';
import { useNavigate } from 'react-router-dom';
import { GroupedDayRow } from '../../lib/api';

interface RecordingCalendarProps {
  availableDates: GroupedDayRow[];
}

export function RecordingCalendar({ availableDates }: RecordingCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState(dayjs().startOf('month'));
  const navigate = useNavigate();

  const daysInMonth = currentMonth.daysInMonth();
  const firstDayOfMonth = currentMonth.day();
  
  const days = Array.from({ length: daysInMonth }, (_, i) => currentMonth.date(i + 1));
  const blanks = Array.from({ length: firstDayOfMonth }, (_, i) => i);

  const nextMonth = () => setCurrentMonth(prev => prev.add(1, 'month'));
  const prevMonth = () => setCurrentMonth(prev => prev.subtract(1, 'month'));

  return (
    <div className="bg-[#1a1a2e] rounded-xl border border-gray-800 p-6">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-medium text-white">{currentMonth.format('MMMM YYYY')}</h3>
        <div className="flex space-x-2">
          <button onClick={prevMonth} className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-white transition-colors cursor-pointer">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button onClick={nextMonth} className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-white transition-colors cursor-pointer">
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-2 text-center mb-2">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(day => (
          <div key={day} className="text-xs font-medium text-gray-500">{day}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-2">
        {blanks.map(i => (
          <div key={`blank-${i}`} className="aspect-square" />
        ))}
        {days.map(day => {
          const dateStr = day.format('YYYY-MM-DD');
          const hasRecordings = dateFolders.includes(dateStr);
          const isToday = day.isSame(dayjs(), 'day');

          return (
            <button
              key={dateStr}
              disabled={!hasRecordings}
              onClick={() => navigate(`/recordings/${dateStr}`)}
              className={clsx(
                'aspect-square rounded-lg flex flex-col items-center justify-center relative transition-all',
                hasRecordings ? 'hover:bg-blue-600/20 cursor-pointer' : 'opacity-50 cursor-not-allowed',
                isToday && 'border border-blue-500/50'
              )}
            >
              <span className={clsx(
                'text-sm',
                hasRecordings ? 'text-white font-medium' : 'text-gray-500'
              )}>
                {day.date()}
              </span>
              {hasRecordings && (
                <span className="absolute bottom-2 w-1.5 h-1.5 rounded-full bg-blue-500" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
  const dateFolders = availableDates.map((entry) => entry.date_folder);
