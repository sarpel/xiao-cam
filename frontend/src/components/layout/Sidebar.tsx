import { NavLink } from 'react-router-dom';
import { Camera, Home, Film, Settings } from 'lucide-react';
import { clsx } from 'clsx';
import { useWebSocket } from '../../hooks/useWebSocket';
import { useApi } from '../../hooks/useApi';
import { recorderApi, RecorderStatus, systemApi } from '../../lib/api';
import { Badge } from '../ui/Badge';

export function Sidebar() {
  const { lastMessage: recorderState } = useWebSocket<RecorderStatus>('recorder:state');
  const { data: recorderStatus } = useApi(recorderApi.status, { refetchInterval: 5000 });
  const { data: esp32Status } = useApi(systemApi.esp32Status, { refetchInterval: 5000 });

  const navItems = [
    { to: '/', icon: Home, label: 'Dashboard' },
    { to: '/recordings', icon: Film, label: 'Recordings' },
    { to: '/settings', icon: Settings, label: 'Settings' },
  ];

  const isOnline = !!esp32Status;
  const isRecording = (recorderState?.state ?? recorderStatus?.state) === 'recording';

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 bg-[#1a1a2e] border-r border-gray-800">
        <div className="p-6 flex items-center space-x-3">
          <Camera className="h-8 w-8 text-blue-500" />
          <span className="text-xl font-bold text-white tracking-tight">CamApp</span>
        </div>

        <nav className="flex-1 px-4 space-y-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                clsx(
                  'flex items-center space-x-3 px-4 py-3 rounded-lg transition-colors',
                  isActive
                    ? 'bg-blue-600/10 text-blue-500'
                    : 'text-gray-400 hover:bg-gray-800/50 hover:text-gray-200'
                )
              }
            >
              <item.icon className="h-5 w-5" />
              <span className="font-medium">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-gray-800">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm text-gray-400">Camera Status</span>
            <Badge color={isOnline ? 'green' : 'red'}>
              {isOnline ? 'Online' : 'Offline'}
            </Badge>
          </div>
          {isRecording && (
            <div className="flex items-center space-x-2 text-sm text-red-400">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
              </span>
              <span>Recording</span>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-[#1a1a2e] border-t border-gray-800 flex justify-around items-center h-16 z-50">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              clsx(
                'flex flex-col items-center justify-center w-full h-full space-y-1',
                isActive ? 'text-blue-500' : 'text-gray-400'
              )
            }
          >
            <item.icon className="h-5 w-5" />
            <span className="text-[10px] font-medium">{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  );
}
