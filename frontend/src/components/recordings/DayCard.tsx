import { useNavigate } from 'react-router-dom';
import { Calendar, Film } from 'lucide-react';
import dayjs from 'dayjs';

interface DayCardProps {
  date: string;
}

export function DayCard({ date }: DayCardProps) {
  const navigate = useNavigate();
  const formattedDate = dayjs(date).format('MMMM D, YYYY');
  const isToday = dayjs(date).isSame(dayjs(), 'day');

  return (
    <div 
      onClick={() => navigate(`/recordings/${date}`)}
      className="bg-[#1a1a2e] rounded-xl border border-gray-800 p-5 hover:border-blue-500/50 transition-colors cursor-pointer group"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-blue-500/10 rounded-lg group-hover:bg-blue-500/20 transition-colors">
            <Calendar className="h-5 w-5 text-blue-500" />
          </div>
          <div>
            <h3 className="text-white font-medium">{formattedDate}</h3>
            {isToday && <span className="text-xs text-blue-400">Today</span>}
          </div>
        </div>
      </div>
      
      <div className="flex items-center space-x-4 text-sm text-gray-400">
        <div className="flex items-center space-x-1.5">
          <Film className="h-4 w-4" />
          <span>View Recordings</span>
        </div>
      </div>
    </div>
  );
}
