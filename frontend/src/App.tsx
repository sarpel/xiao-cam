import { Routes, Route } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { WebSocketProvider } from './contexts/WebSocketContext';
import { AuthGuard } from './components/auth/AuthGuard';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { RecordingsPage } from './pages/RecordingsPage';
import { DayDetailPage } from './pages/DayDetailPage';
import { PlayerPage } from './pages/PlayerPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  return (
    <AuthProvider>
      <WebSocketProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<AuthGuard><AppLayout /></AuthGuard>}>
            <Route index element={<DashboardPage />} />
            <Route path="recordings" element={<RecordingsPage />} />
            <Route path="recordings/:date" element={<DayDetailPage />} />
            <Route path="recordings/:date/:file" element={<PlayerPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </WebSocketProvider>
    </AuthProvider>
  );
}
