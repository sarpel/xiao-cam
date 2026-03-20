import { StreamViewer } from '../components/stream/StreamViewer';
import { StatusCards } from '../components/dashboard/StatusCards';

export function DashboardPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
      </div>
      
      <StreamViewer />
      <StatusCards />
    </div>
  );
}
