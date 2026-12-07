import { useEffect, useState } from 'react';
import {
  HashRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  Bell,
  Moon,
  Radio,
  Shield,
  Sun,
  Tv,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { Network } from '@capacitor/network';
import { Capacitor } from '@capacitor/core';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { LiveAuctionView } from './components/LiveAuctionView';
import { TeamsView } from './components/TeamsView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { BroadcastStudioView } from './components/BroadcastStudioView';
import { BroadcastOverlayView } from './components/BroadcastOverlayView';
import { subscribeNotifications } from './services/auctionService';
import { firebaseServices } from './services/firebase';
import type { AppNotification } from './types/auction';

const NAV_LINKS = [
  { to: '/live', label: 'Live Auction', icon: Tv },
  { to: '/teams', label: 'Teams', icon: Users },
  { to: '/broadcast', label: 'Broadcast', icon: Radio },
  { to: '/admin', label: 'Admin', icon: Shield },
];

function ShellLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [offline, setOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Capacitor Android hardware back navigation
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) {
        navigate(-1);
      } else {
        CapApp.exitApp();
      }
    });
    return () => {
      handle.then((h) => h.remove()).catch(() => {});
    };
  }, [navigate]);

  // Network connectivity listener (Web + Capacitor Android)
  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    let capCleanup: (() => void) | undefined;
    if (Capacitor.isNativePlatform()) {
      Network.getStatus()
        .then((s) => setOffline(!s.connected))
        .catch(() => {});
      const listener = Network.addListener('networkStatusChange', (s) =>
        setOffline(!s.connected)
      );
      capCleanup = () => {
        listener.then((l) => l.remove()).catch(() => {});
      };
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      capCleanup?.();
    };
  }, []);

  useEffect(() => {
    if (!firebaseServices.configured) return;
    return subscribeNotifications(setNotifications, 25);
  }, []);

  // Clean frameless output for OBS/PRISM browser overlay route
  if (location.pathname === '/overlay') {
    return <BroadcastOverlayView />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-[#081222] text-[#0B1F3A] dark:text-slate-100">
      {/* Top Bar — 3 clean zones */}
      <header className="sticky top-0 z-30 pt-safe bg-white/95 dark:bg-[#0B1F3A]/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-8">
          <Link
            to="/live"
            className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0B1F3A] dark:text-white whitespace-nowrap shrink-0"
          >
            REHAN CRICKET LIVE
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {NAV_LINKS.map((item) => {
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'text-[#1D4ED8] dark:text-[#E5B84B] border-[#C69320] dark:border-[#E5B84B]'
                      : 'text-slate-600 dark:text-slate-300 border-transparent hover:text-[#0B1F3A] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="Open notifications"
              onClick={() => setNotifOpen(true)}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-[#EBF3FC] dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={toggleTheme}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-[#EBF3FC] dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {offline && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-900 px-4 py-2 text-center text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2 no-print">
          <WifiOff className="w-3.5 h-3.5" />
          <span>You are offline. Live auction updates will resume automatically when connected.</span>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-8">
        <Routes>
          <Route path="/" element={<Navigate to="/live" replace />} />
          <Route path="/live" element={<LiveAuctionView />} />
          <Route path="/teams" element={<TeamsView />} />
          <Route
            path="/admin/*"
            element={
              <AuthGate title="Admin Panel Sign In">
                <AdminDashboardView />
              </AuthGate>
            }
          />
          <Route
            path="/broadcast"
            element={
              <AuthGate title="Broadcast Studio Sign In">
                <BroadcastStudioView />
              </AuthGate>
            }
          />
          <Route path="/overlay" element={<BroadcastOverlayView />} />
          <Route path="*" element={<Navigate to="/live" replace />} />
        </Routes>
      </main>

      <footer className="hidden md:block border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1F3A] no-print">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>REHAN CRICKET LIVE · Cricket Auction Management Platform</span>
          <Link to="/overlay" className="hover:text-[#1D4ED8] dark:hover:text-[#E5B84B]">
            Public Overlay URL
          </Link>
        </div>
      </footer>

      {/* Mobile / Capacitor Android Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0B1F3A]/95 backdrop-blur-xs border-t border-slate-200 dark:border-slate-800 pb-safe no-print"
      >
        <div className="grid grid-cols-4 h-14">
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const active = location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  active
                    ? 'text-[#1D4ED8] dark:text-[#E5B84B]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label.split(' ')[0]}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Notification Center Drawer */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex justify-end"
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#0F1D33] h-full border-l border-slate-200 dark:border-slate-800 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-display font-bold">Notifications</h2>
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setNotifOpen(false)}
                className="p-1 text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.length === 0 ? (
                <p className="p-8 text-xs text-slate-500 text-center">
                  No notifications yet.
                </p>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="px-5 py-3.5 text-xs space-y-1">
                    <p className="font-semibold text-[#0B1F3A] dark:text-white">{n.title}</p>
                    <p className="text-slate-600 dark:text-slate-300">{n.message}</p>
                    <p className="text-[10px] font-mono text-slate-400">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <HashRouter>
            <ShellLayout />
          </HashRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
