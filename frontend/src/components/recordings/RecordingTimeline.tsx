import { RecordingRow as Recording } from '../../lib/api';
import dayjs from 'dayjs';

interface RecordingTimelineProps {
  recordings: Recording[];
  date: string;
}

export function RecordingTimeline({ recordings, date }: RecordingTimelineProps) {
  const startOfDay = dayjs(date).startOf('day');
  const totalSeconds = 24 * 60 * 60;

  return (
    <div className="bg-[#1a1a2e] rounded-xl border border-gray-800 p-6">
      <h3 className="text-sm font-medium text-gray-400 mb-4">24-Hour Timeline</h3>
      
      <div className="relative h-12 bg-gray-900 rounded-lg overflow-hidden">
        {/* Hour markers */}
        {Array.from({ length: 24 }).map((_, i) => (
          <div 
            key={i}
            className="absolute top-0 bottom-0 border-l border-gray-800"
            style={{ left: `${(i / 24) * 100}%` }}
          >
            <span className="absolute top-1 left-1 text-[10px] text-gray-600">
              {i.toString().padStart(2, '0')}:00
            </span>
          </div>
        ))}

        {/* Recording blocks */}
        {recordings.map(rec => {
          const start = dayjs(rec.start_time);
          const end = start.add(rec.duration_sec, 'second');
          
          const startOffset = start.diff(startOfDay, 'second');
          const duration = end.diff(start, 'second');
          
          const leftPercent = (startOffset / totalSeconds) * 100;
          const widthPercent = (duration / totalSeconds) * 100;

          return (
            <div
              key={rec.filename}
              className="absolute top-0 bottom-0 bg-blue-500/50 border-x border-blue-400/50 hover:bg-blue-400/70 transition-colors cursor-pointer"
              style={{ 
                left: `${Math.max(0, leftPercent)}%`, 
                width: `${Math.max(0.1, widthPercent)}%` 
              }}
              title={`${start.format('HH:mm:ss')} - ${end.format('HH:mm:ss')}`}
            />
          );
        })}
      </div>
    </div>
  );
}
