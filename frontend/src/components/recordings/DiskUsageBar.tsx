import { RecordingStats } from '../../lib/api';
import { formatBytes } from '../../lib/format';

interface DiskUsageBarProps {
  stats: RecordingStats | undefined | null;
}

export function DiskUsageBar({ stats }: DiskUsageBarProps) {
  if (!stats) return null;

  const used = stats.total_size_mb * 1024 * 1024;
  const free = stats.disk_free_mb * 1024 * 1024;
  const total = used + free;
  const percent = total > 0 ? Math.min((used / total) * 100, 100) : 0;
  const colorClass = percent > 90 ? 'bg-red-500' : percent > 75 ? 'bg-yellow-500' : 'bg-green-500';

  return (
    <div className="bg-[#1a1a2e] rounded-xl border border-gray-800 p-4">
      <div className="flex justify-between text-sm mb-2">
        <span className="text-gray-300 font-medium">Storage Usage</span>
        <span className="text-gray-400">
          {formatBytes(used)} / {formatBytes(total)} ({percent.toFixed(1)}%)
        </span>
      </div>
      <div className="w-full bg-gray-900 rounded-full h-3 overflow-hidden">
        <div 
          className={`h-full transition-all duration-500 ${colorClass}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
