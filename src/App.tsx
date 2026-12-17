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
  Laptop,
  Moon,
  Radio,
  Shield,
  Smartphone,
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
import { PlatformStyleProvider, usePlatformStyle } from './context/PlatformStyleContext';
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
import trophyEmblemUrl from './assets/images/broadcast_trophy_emblem_1797479046758.jpg';

const NAV_LINKS = [
  { to: '/live', label: 'Live Center', mobileLabel: 'Live', icon: Tv },
  { to: '/teams', label: 'Teams', mobileLabel: 'Teams', icon: Users },
  { to: '/broadcast', label: 'Broadcast', mobileLabel: 'Broadcast', icon: Radio },
  { to: '/admin', label: 'Admin', mobileLabel: 'Admin', icon: Shield },
];

function getApkLargeTitle(pathname: string): string {
  if (pathname.startsWith('/teams')) return 'Franchises & Squads';
  if (pathname.startsWith('/broadcast')) return 'Broadcast Studio';
  if (pathname.startsWith('/admin')) return 'Tournament Admin';
  if (pathname.startsWith('/match')) return 'Live Match';
  return 'Live Center';
}

function ShellLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { uiMode, isNativeApk, override, setOverride } = usePlatformStyle();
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

  const isApk = uiMode === 'apk';
  const routeContent = (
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
      <Route path="/broadcast" element={<BroadcastStudioView />} />
      <Route path="/overlay" element={<BroadcastOverlayView />} />
      <Route path="/cricket-overlay" element={<CricketOverlayView />} />
      <Route path="*" element={<Navigate to="/live" replace />} />
    </Routes>
  );

  // =========================================================================
  // STYLE A: APK — Apple iOS / iPhone Native App Shell
  // =========================================================================
  if (isApk) {
    return (
      <div
        className={`min-h-screen flex flex-col bg-[#F2F2F7] dark:bg-black text-[#0B1F3A] dark:text-white ${
          !isNativeApk
            ? 'md:max-w-[430px] md:mx-auto md:shadow-2xl md:border-x md:border-black/[0.08] md:dark:border-white/[0.1]'
            : ''
        }`}
      >
        {/* iOS Translucent Compact Navigation Bar */}
        <header className="sticky top-0 z-30 pt-safe bg-[#F2F2F7]/85 dark:bg-black/85 backdrop-blur-xl border-b border-black/[0.07] dark:border-white/[0.09] no-print">
          <div className="px-4 h-[50px] flex items-center justify-between gap-3">
            <Link
              to="/live"
              className="inline-flex items-center gap-2 font-display text-[15px] font-bold tracking-tight text-[#0B1F3A] dark:text-white whitespace-nowrap shrink-0"
            >
              <img
                src={trophyEmblemUrl}
                alt=""
                aria-hidden="true"
                className="w-6 h-6 rounded-lg object-cover ring-1 ring-black/10 dark:ring-white/15 shrink-0"
              />
              <span>REHAN CRICKET LIVE</span>
            </Link>
            <div className="flex items-center gap-0.5 shrink-0">
              {!isNativeApk && (
                <button
                  type="button"
                  onClick={() => setOverride('web')}
                  className="min-h-[40px] px-2.5 text-[11px] font-semibold text-[#007AFF] dark:text-[#0A84FF] rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer whitespace-nowrap"
                >
                  Web View
                </button>
              )}
              <button
                type="button"
                aria-label="Open notifications"
                onClick={() => setNotifOpen(true)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[#007AFF] dark:text-[#0A84FF] active:scale-95 transition-transform cursor-pointer"
              >
                <Bell className="w-[19px] h-[19px]" />
              </button>
              <button
                type="button"
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                onClick={toggleTheme}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[#007AFF] dark:text-[#0A84FF] active:scale-95 transition-transform cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="w-[19px] h-[19px]" />
                ) : (
                  <Moon className="w-[19px] h-[19px]" />
                )}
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

        {/* iOS Large Title + Mobile Scrollable Canvas */}
        <main className="flex-1 w-full px-4 pt-3 pb-24 space-y-4">
          <div className="px-0.5 pt-1">
            <h1 className="text-[28px] leading-[1.15] font-display font-bold tracking-tight text-[#0B1F3A] dark:text-white">
              {getApkLargeTitle(location.pathname)}
            </h1>
          </div>
          {routeContent}
        </main>

        {/* iOS Frosted Bottom Tab Bar */}
        <nav
          aria-label="APK navigation"
          className={`fixed bottom-0 z-30 bg-white/90 dark:bg-[#161618]/90 backdrop-blur-xl border-t border-black/[0.08] dark:border-white/[0.1] pb-safe no-print ${
            isNativeApk ? 'inset-x-0' : 'inset-x-0 md:left-1/2 md:-translate-x-1/2 md:w-full md:max-w-[430px]'
          }`}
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
                    active ? 'text-[#007AFF] dark:text-[#0A84FF]' : 'text-[#8E8E93]'
                  }`}
                >
                  <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.3 : 1.75} />
                  <span className={`text-[10px] tracking-tight ${active ? 'font-semibold' : 'font-medium'}`}>
                    {item.mobileLabel}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>

        {/* iOS Slide-up Notification Sheet */}
        {notifOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end justify-center"
            onClick={() => setNotifOpen(false)}
          >
            <div
              className="ios-sheet-enter w-full max-w-[430px] bg-white dark:bg-[#1C1C1E] rounded-t-[28px] h-[76vh] border-t border-black/[0.08] dark:border-white/[0.1] flex flex-col pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pt-3 pb-1 flex justify-center">
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
              </div>
              <div className="px-5 py-3 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between">
                <h2 className="text-base font-display font-bold">Notifications</h2>
                <button
                  type="button"
                  aria-label="Close notifications"
                  onClick={() => setNotifOpen(false)}
                  className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                {notifications.length === 0 ? (
                  <p className="p-8 text-xs text-slate-500 text-center">No notifications yet.</p>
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

  // =========================================================================
  // STYLE B: WEB — Apple macOS / Safari Desktop Studio Shell
  // =========================================================================
  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7FB] dark:bg-[#080B11] text-[#0B1F3A] dark:text-white">
      {/* Apple 3-Zone Frosted macOS Top Bar */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-[#10131A]/85 backdrop-blur-xl border-b border-black/[0.08] dark:border-white/[0.09] no-print">
        <div className="max-w-[1380px] mx-auto px-6 h-[58px] flex items-center justify-between gap-8">
          <Link
            to="/live"
            className="inline-flex items-center gap-2.5 font-display text-[17px] font-bold tracking-tight text-[#0B1F3A] dark:text-white whitespace-nowrap shrink-0"
          >
            <img
              src={trophyEmblemUrl}
              alt=""
              aria-hidden="true"
              className="w-7 h-7 rounded-lg object-cover ring-1 ring-black/10 dark:ring-white/15 shrink-0"
            />
            <span>REHAN CRICKET LIVE</span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-7 text-sm font-medium overflow-x-auto no-scrollbar"
          >
            {NAV_LINKS.map((item) => {
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`py-4 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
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

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-label="Open notifications"
              onClick={() => setNotifOpen(true)}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Bell className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={toggleTheme}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-[18px] h-[18px]" />
              ) : (
                <Moon className="w-[18px] h-[18px]" />
              )}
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

      <main className="flex-1 max-w-[1380px] w-full mx-auto px-6 py-7">{routeContent}</main>

      {/* Apple macOS Studio Footer with Platform Preview Switcher */}
      <footer className="border-t border-black/[0.07] dark:border-white/[0.08] bg-white/75 dark:bg-[#12151C]/80 backdrop-blur-md no-print">
        <div className="max-w-[1380px] mx-auto px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>REHAN CRICKET LIVE · Cricket Match &amp; Auction Studio</span>

          <div className="flex flex-wrap items-center gap-5">
            <div className="flex items-center gap-4">
              <Link to="/cricket-overlay" className="hover:text-[#007AFF] dark:hover:text-[#0A84FF]">
                Cricket Overlay
              </Link>
              <Link to="/overlay" className="hover:text-[#007AFF] dark:hover:text-[#0A84FF]">
                Auction Overlay
              </Link>
            </div>

            {!isNativeApk && (
              <div
                aria-label="Preview style switcher"
                className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.06] dark:bg-white/[0.08] gap-0.5"
              >
                <button
                  type="button"
                  onClick={() => setOverride('web')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    override === 'web' || (override === 'auto' && uiMode === 'web')
                      ? 'bg-white dark:bg-[#232834] text-[#007AFF] dark:text-[#0A84FF] shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Laptop className="w-3 h-3" />
                  <span>Web Style</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOverride('apk')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white transition-colors cursor-pointer"
                >
                  <Smartphone className="w-3 h-3" />
                  <span>APK Style</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </footer>

      {/* macOS Side Inspector Notification Drawer */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex justify-end"
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#171A21] h-full border-l border-black/[0.08] dark:border-white/[0.1] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between">
              <h2 className="text-base font-display font-bold">Notifications</h2>
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setNotifOpen(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {notifications.length === 0 ? (
                <p className="p-8 text-xs text-slate-500 text-center">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="px-6 py-4 text-xs space-y-1">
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
        <PlatformStyleProvider>
          <AuthProvider>
            <HashRouter>
              <ShellLayout />
            </HashRouter>
          </AuthProvider>
        </PlatformStyleProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
