import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { EventToast } from '../dashboard/EventToast';

export function AppLayout() {
  return (
    <div className="flex h-screen bg-[#0f0f0f] text-gray-300 overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-y-auto pb-16 md:pb-0">
        <div className="max-w-7xl mx-auto p-4 md:p-8">
          <Outlet />
        </div>
      </main>
      <EventToast />
    </div>
  );
}
