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
import { CricketOverlayView } from './components/CricketOverlayView';
import { PublicMatchCenter } from './components/PublicMatchCenter';
import { subscribeNotifications } from './services/auctionService';
import { firebaseServices } from './services/firebase';
import type { AppNotification } from './types/auction';

const NAV_LINKS = [
  { to: '/live', label: 'Live Center', icon: Tv },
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

  // Clean frameless output for OBS/PRISM browser overlay routes
  if (location.pathname === '/overlay') {
    return <BroadcastOverlayView />;
  }
  if (location.pathname === '/cricket-overlay') {
    return <CricketOverlayView />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F2F7] dark:bg-black text-[#0B1F3A] dark:text-white">
      {/* Frosted iOS Top Bar — 3 clean zones */}
      <header className="sticky top-0 z-30 pt-safe bg-[#F2F2F7]/85 dark:bg-black/80 backdrop-blur-xl border-b border-black/[0.08] dark:border-white/[0.1] no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-[52px] flex items-center justify-between gap-8">
          <Link
            to="/live"
            className="font-display text-[17px] font-bold tracking-tight text-[#0B1F3A] dark:text-white whitespace-nowrap shrink-0"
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
                  className={`py-1.5 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'text-[#007AFF] dark:text-[#0A84FF] border-[#007AFF] dark:border-[#0A84FF] font-semibold'
                      : 'text-slate-600 dark:text-slate-300 border-transparent hover:text-[#0B1F3A] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              aria-label="Open notifications"
              onClick={() => setNotifOpen(true)}
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[#007AFF] dark:text-[#0A84FF] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-95 transition-transform cursor-pointer"
            >
              <Bell className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={toggleTheme}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[#007AFF] dark:text-[#0A84FF] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-95 transition-transform cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {offline && (
        <div className="bg-amber-50 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-900 px-4 py-2 text-center text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2 no-print">
          <WifiOff className="w-3.5 h-3.5" />
          <span>You are offline. Live updates will resume when connected.</span>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4 pb-24 md:py-8">
        <Routes>
          <Route path="/" element={<Navigate to="/live" replace />} />
          <Route path="/live" element={<LiveAuctionView />} />
          <Route path="/match" element={<PublicMatchCenter />} />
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
          <Route path="/cricket-overlay" element={<CricketOverlayView />} />
          <Route path="*" element={<Navigate to="/live" replace />} />
        </Routes>
      </main>

      <footer className="hidden md:block border-t border-black/[0.08] dark:border-white/[0.08] bg-white/80 dark:bg-[#1C1C1E]/80 no-print">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>REHAN CRICKET LIVE · Cricket Match &amp; Auction Platform</span>
          <div className="flex items-center gap-4">
            <Link to="/cricket-overlay" className="hover:text-[#007AFF] dark:hover:text-[#0A84FF]">
              Cricket Overlay
            </Link>
            <Link to="/overlay" className="hover:text-[#007AFF] dark:hover:text-[#0A84FF]">
              Auction Overlay
            </Link>
          </div>
        </div>
      </footer>

      {/* iPhone Frosted Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/85 dark:bg-[#161618]/85 backdrop-blur-xl border-t border-black/[0.08] dark:border-white/[0.1] pb-safe no-print"
      >
        <div className="grid grid-cols-4 h-[54px] max-w-md mx-auto">
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const active = location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] active:scale-95 transition-transform ${
                  active
                    ? 'text-[#007AFF] dark:text-[#0A84FF]'
                    : 'text-[#8E8E93] dark:text-[#8E8E93]'
                }`}
              >
                <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.3 : 1.75} />
                <span className={`text-[10px] tracking-tight ${active ? 'font-semibold' : 'font-medium'}`}>
                  {item.label.split(' ')[0]}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* iPhone Bottom Sheet / Desktop Side Notification Center */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-stretch sm:justify-end"
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="ios-sheet-enter w-full sm:max-w-sm bg-white dark:bg-[#1C1C1E] rounded-t-[28px] sm:rounded-none h-[78vh] sm:h-full border-t sm:border-t-0 sm:border-l border-black/[0.08] dark:border-white/[0.1] flex flex-col pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
            </div>
            <div className="px-5 py-3.5 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between">
              <h2 className="text-base font-display font-bold">Notifications</h2>
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setNotifOpen(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {notifications.length === 0 ? (
                <p className="p-8 text-xs text-slate-500 text-center">
                  No notifications yet.
                </p>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="px-5 py-4 text-xs space-y-1">
                    <p className="font-semibold text-[#0B1F3A] dark:text-white">{n.title}</p>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{n.message}</p>
                    <p className="text-[11px] font-mono text-[#8E8E93]">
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
