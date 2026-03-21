import { useState } from 'react';
import { useApi } from '../hooks/useApi';
import { schedulerApi, systemApi, type ScheduleRow, type SystemStatus } from '../lib/api';
import { ScheduleList } from '../components/settings/ScheduleList';
import { ChangePasswordForm } from '../components/settings/ChangePasswordForm';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { RefreshCw } from 'lucide-react';

export function SettingsPage() {
  const { data: schedulesData, refetch: refetchSchedules } = useApi(schedulerApi.list);
  const { data: systemStatus } = useApi(systemApi.status);
  const [restarting, setRestarting] = useState(false);
  const schedules: ScheduleRow[] = schedulesData ?? [];
  const status: SystemStatus | null = systemStatus ?? null;

  const handleRestartGo2rtc = async () => {
    setRestarting(true);
    try {
      await systemApi.restartGo2rtc();
    } catch (err) {
      console.error('Failed to restart go2rtc:', err);
    } finally {
      setTimeout(() => setRestarting(false), 2000);
    }
  };

  const formatUptime = (seconds: number) => {
    const d = Math.floor(seconds / (3600 * 24));
    const h = Math.floor((seconds % (3600 * 24)) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return `${d}d ${h}h ${m}m`;
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-white">Settings</h1>
        <p className="text-gray-400 mt-1">Manage your camera system configuration.</p>
      </div>

      <section>
        <h2 className="text-xl font-semibold text-white mb-4">Recording Scheduler</h2>
        <ScheduleList 
          schedules={schedules} 
          onRefresh={refetchSchedules} 
        />
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white mb-4">Account Security</h2>
        <Card>
          <ChangePasswordForm />
        </Card>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white mb-4">System Information</h2>
        <Card>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <h4 className="text-sm font-medium text-gray-500 mb-1">go2rtc Status</h4>
              <p className="text-white">{status ? (status.go2rtc.online ? 'Online' : 'Offline') : 'Unknown'}</p>
            </div>
            <div>
              <h4 className="text-sm font-medium text-gray-500 mb-1">Enabled Schedules</h4>
              <p className="text-white">{status ? `${status.schedules.enabled}/${status.schedules.total}` : 'Unknown'}</p>
            </div>
            <div>
              <h4 className="text-sm font-medium text-gray-500 mb-1">System Uptime</h4>
              <p className="text-white">{status ? formatUptime(status.uptime_sec) : 'Unknown'}</p>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-gray-800">
            <h4 className="text-sm font-medium text-gray-300 mb-3">System Actions</h4>
            <div className="flex flex-wrap gap-3">
              <Button 
                variant="secondary" 
                onClick={handleRestartGo2rtc}
                loading={restarting}
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Restart go2rtc
              </Button>
            </div>
          </div>
        </Card>
      </section>
    </div>
  );
}
