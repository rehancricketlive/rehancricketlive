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
  ChevronRight,
  ExternalLink,
  Gavel,
  Menu,
  Moon,
  Radio,
  Shield,
  Sun,
  Trophy,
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

const PUBLIC_NAV_LINKS = [
  { to: '/live?view=match', matchKey: 'match', label: 'Match', icon: Trophy },
  { to: '/live?view=auction', matchKey: 'auction', label: 'Auction', icon: Gavel },
  { to: '/teams', matchKey: 'teams', label: 'Teams', icon: Users },
];

function getApkSectionTitle(pathname: string, search: string): string {
  if (pathname.startsWith('/teams')) return 'Franchises & Squads';
  if (pathname.startsWith('/broadcast')) return 'Broadcast Studio';
  if (pathname.startsWith('/admin')) return 'Tournament Admin';
  if (pathname.startsWith('/match')) return 'Live Match Center';
  if (search.includes('view=auction')) return 'Auction Floor';
  return 'Live Match Center';
}

function isNavActive(matchKey: string, pathname: string, search: string): boolean {
  if (matchKey === 'teams') return pathname.startsWith('/teams');
  if (matchKey === 'auction') return pathname === '/live' && search.includes('view=auction');
  if (matchKey === 'match') {
    return (
      pathname.startsWith('/match') ||
      (pathname === '/live' && !search.includes('view=auction'))
    );
  }
  return pathname.startsWith('/broadcast');
}

function ShellLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { uiMode } = usePlatformStyle();
  const [offline, setOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Close drawer cleanly on route change
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, location.search]);

  // Capacitor Android hardware back navigation
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (drawerOpen) {
        setDrawerOpen(false);
        return;
      }
      if (canGoBack) {
        navigate(-1);
      } else {
        CapApp.exitApp();
      }
    });
    return () => {
      handle.then((h) => h.remove()).catch(() => {});
    };
  }, [navigate, drawerOpen]);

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
  // APPLE SLIDE NAVIGATION DRAWER (Admin, Studio, Overlays & Settings)
  // =========================================================================
  const slideDrawer = drawerOpen && (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex justify-start no-print"
      onClick={() => setDrawerOpen(false)}
    >
      <aside
        aria-label="Slide navigation"
        className="apple-drawer-enter w-[300px] sm:w-[330px] max-w-[88vw] h-full bg-white/88 dark:bg-[#0D131C]/90 backdrop-blur-2xl border-r border-black/[0.08] dark:border-white/[0.12] shadow-2xl flex flex-col pt-safe pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-4 h-12 border-b border-black/[0.06] dark:border-white/[0.09] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={trophyEmblemUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full object-cover ring-1 ring-emerald-500/35 shrink-0"
            />
            <span className="font-display text-lg font-extrabold tracking-wide text-slate-900 dark:text-white truncate">
              REHAN CRICKET LIVE
            </span>
          </div>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
            className="w-9 h-9 rounded-full flex items-center justify-center bg-black/[0.05] dark:bg-white/[0.08] text-slate-600 dark:text-slate-300 hover:bg-black/[0.1] dark:hover:bg-white/[0.14] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* Control & Admin Section */}
          <div className="space-y-2">
            <p className="px-3 text-[11px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
              Control &amp; Management
            </p>
            <Link
              to="/admin"
              className={`w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                location.pathname.startsWith('/admin')
                  ? 'bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#04140E] shadow-sm'
                  : 'bg-black/[0.04] dark:bg-white/[0.06] text-slate-900 dark:text-white hover:bg-black/[0.08] dark:hover:bg-white/[0.11]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Shield className="w-4 h-4 shrink-0" />
                <span>Tournament Admin</span>
              </span>
              <ChevronRight className="w-4 h-4 opacity-70" />
            </Link>

            <Link
              to="/broadcast"
              className={`w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                location.pathname.startsWith('/broadcast')
                  ? 'bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#04140E] shadow-sm'
                  : 'bg-black/[0.04] dark:bg-white/[0.06] text-slate-900 dark:text-white hover:bg-black/[0.08] dark:hover:bg-white/[0.11]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Radio className="w-4 h-4 shrink-0" />
                <span>OBS &amp; Scorer Studio</span>
              </span>
              <ChevronRight className="w-4 h-4 opacity-70" />
            </Link>
          </div>

          {/* Arena Destinations */}
          <div className="space-y-2">
            <p className="px-3 text-[11px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
              Live Center
            </p>
            {PUBLIC_NAV_LINKS.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.matchKey, location.pathname, location.search);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`w-full min-h-[42px] flex items-center justify-between px-4 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                    active
                      ? 'bg-emerald-500/15 text-[#059669] dark:text-[#10B981] ring-1 ring-emerald-500/30'
                      : 'bg-black/[0.03] dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-black/[0.07] dark:hover:bg-white/[0.09]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-55" />
                </Link>
              );
            })}
          </div>

          {/* Broadcast Overlay Links */}
          <div className="space-y-2">
            <p className="px-3 text-[11px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
              Apple TV Overlays (OBS)
            </p>
            <Link
              to="/cricket-overlay"
              className="w-full min-h-[42px] flex items-center justify-between px-4 py-2 rounded-full text-xs font-medium bg-black/[0.03] dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-black/[0.07] dark:hover:bg-white/[0.09]"
            >
              <span>Cricket Match Overlay</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-60" />
            </Link>
            <Link
              to="/overlay"
              className="w-full min-h-[42px] flex items-center justify-between px-4 py-2 rounded-full text-xs font-medium bg-black/[0.03] dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-black/[0.07] dark:hover:bg-white/[0.09]"
            >
              <span>Auction Stage Overlay</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-60" />
            </Link>
          </div>

          {/* Preferences */}
          <div className="space-y-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
            <p className="px-3 text-[11px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
              Workspace &amp; Display
            </p>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setNotifOpen(true);
              }}
              className="w-full min-h-[42px] flex items-center justify-between px-4 py-2 rounded-full text-xs font-medium bg-black/[0.03] dark:bg-white/[0.04] text-slate-800 dark:text-slate-100 hover:bg-black/[0.07] dark:hover:bg-white/[0.09] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-[#059669] dark:text-[#10B981]" />
                <span>Live Alerts</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {notifications.length}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="w-full min-h-[42px] flex items-center justify-between px-4 py-2 rounded-full text-xs font-medium bg-black/[0.03] dark:bg-white/[0.04] text-slate-800 dark:text-slate-100 hover:bg-black/[0.07] dark:hover:bg-white/[0.09] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5">
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-600" />
                )}
                <span>{theme === 'dark' ? 'Daylight Theme' : 'Dark Floodlight'}</span>
              </span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );

  // =========================================================================
  // STYLE A: APK — Slim Apple Frosted Field App (No Admin in Bottom Dock)
  // =========================================================================
  if (isApk) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F4F6F4] dark:bg-[#060A0F] text-slate-900 dark:text-slate-100">
        {/* Slim Apple Frosted Top Bar (44px) */}
        <header className="sticky top-0 z-30 pt-safe bg-white/80 dark:bg-[#0D131C]/82 backdrop-blur-2xl border-b border-black/[0.06] dark:border-white/[0.1] no-print">
          <div className="px-3 h-11 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                aria-label="Open slide navigation"
                onClick={() => setDrawerOpen(true)}
                className="w-9 h-9 rounded-full flex items-center justify-center bg-black/[0.05] dark:bg-white/[0.08] text-slate-800 dark:text-white active:scale-95 transition-transform cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
              <Link
                to="/live"
                className="font-display text-[17px] font-extrabold tracking-wide text-slate-900 dark:text-white whitespace-nowrap truncate"
              >
                REHAN CRICKET LIVE
              </Link>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Open notifications"
                onClick={() => setNotifOpen(true)}
                className="w-9 h-9 rounded-full flex items-center justify-center bg-black/[0.05] dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 active:scale-95 transition-transform cursor-pointer"
              >
                <Bell className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={theme === 'dark' ? 'Switch to daylight theme' : 'Switch to night theme'}
                onClick={toggleTheme}
                className="w-9 h-9 rounded-full flex items-center justify-center bg-black/[0.05] dark:bg-white/[0.08] text-amber-500 dark:text-amber-300 active:scale-95 transition-transform cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>

        {offline && (
          <div className="bg-amber-50 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-900 px-4 py-1.5 text-center text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2 no-print">
            <WifiOff className="w-3.5 h-3.5" />
            <span>You are offline. Live updates will resume when connected.</span>
          </div>
        )}

        <main className="flex-1 w-full px-4 pt-3.5 pb-20 space-y-4">
          <div className="px-0.5">
            <h1 className="text-[26px] leading-none font-display font-bold tracking-wide text-slate-900 dark:text-white">
              {getApkSectionTitle(location.pathname, location.search)}
            </h1>
          </div>
          {routeContent}
        </main>

        {/* Slim Apple Floating Frosted Dock (NO Admin — Viewer Tabs Only) */}
        <nav
          aria-label="Mobile navigation"
          className="fixed bottom-2 inset-x-0 z-30 px-4 pb-safe no-print pointer-events-none"
        >
          <div className="pointer-events-auto max-w-sm mx-auto p-1 rounded-full bg-white/82 dark:bg-[#0D131C]/86 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.14] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.3)] grid grid-cols-3 gap-1">
            {PUBLIC_NAV_LINKS.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.matchKey, location.pathname, location.search);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`w-full h-10 rounded-full flex items-center justify-center gap-1.5 text-xs font-semibold transition-all active:scale-95 whitespace-nowrap ${
                    active
                      ? 'bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#04140E] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={active ? 2.3 : 1.9} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        {slideDrawer}

        {/* Slide-up Notification Sheet */}
        {notifOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end justify-center"
            onClick={() => setNotifOpen(false)}
          >
            <div
              className="ios-sheet-enter w-full max-w-[430px] bg-white/95 dark:bg-[#111822]/95 backdrop-blur-2xl rounded-t-3xl h-[76vh] border-t border-black/[0.08] dark:border-white/[0.1] flex flex-col pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pt-3 pb-1 flex justify-center">
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
              </div>
              <div className="px-5 py-3 border-b border-stone-200 dark:border-white/[0.08] flex items-center justify-between">
                <h2 className="text-lg font-display font-bold tracking-wide">Match &amp; Auction Alerts</h2>
                <button
                  type="button"
                  aria-label="Close notifications"
                  onClick={() => setNotifOpen(false)}
                  className="w-10 h-10 -mr-1 flex items-center justify-center rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-stone-200/80 dark:divide-white/[0.08]">
                {notifications.length === 0 ? (
                  <p className="p-8 text-xs text-slate-500 text-center">No notifications yet.</p>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="px-5 py-4 text-xs space-y-1">
                      <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{n.message}</p>
                      <p className="text-[11px] font-mono text-slate-400">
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
  // STYLE B: WEB — Slim Apple Frosted Top Bar + Slide Admin Navigation Drawer
  // =========================================================================
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8F6] dark:bg-[#090D14] text-slate-900 dark:text-slate-100">
      {/* Slim Apple Frosted 3-Zone Header (48px) */}
      <header className="sticky top-0 z-30 bg-white/80 dark:bg-[#0D131C]/82 backdrop-blur-2xl border-b border-black/[0.06] dark:border-white/[0.09] no-print">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setDrawerOpen(true)}
              className="w-9 h-9 rounded-full flex items-center justify-center bg-black/[0.05] dark:bg-white/[0.08] text-slate-800 dark:text-white hover:bg-black/[0.09] dark:hover:bg-white/[0.14] transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <Link
              to="/live"
              className="font-display text-xl font-extrabold tracking-wide text-slate-900 dark:text-white whitespace-nowrap shrink-0"
            >
              REHAN CRICKET LIVE
            </Link>
          </div>

          <nav
            aria-label="Primary navigation"
            className="hidden md:grid grid-cols-3 p-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] gap-0.5 min-w-[300px]"
          >
            {PUBLIC_NAV_LINKS.map((item) => {
              const active = isNavActive(item.matchKey, location.pathname, location.search);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`w-full h-8 px-4 rounded-full inline-flex items-center justify-center text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-[#1B2432] text-[#059669] dark:text-[#10B981] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="shrink-0">
            <Link
              to="/broadcast"
              className="h-9 inline-flex items-center justify-center gap-2 px-4 rounded-full text-xs font-semibold bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] text-white dark:text-[#04140E] transition-colors whitespace-nowrap shrink-0"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>OBS Studio</span>
            </Link>
          </div>
        </div>

        {/* Mobile Website Slim Capsule Tabs (only on narrow web viewports) */}
        <nav
          aria-label="Mobile web navigation"
          className="md:hidden px-4 pb-2"
        >
          <div className="grid grid-cols-3 p-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] gap-0.5">
            {PUBLIC_NAV_LINKS.map((item) => {
              const active = isNavActive(item.matchKey, location.pathname, location.search);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`w-full h-8 px-3 rounded-full inline-flex items-center justify-center text-xs font-semibold transition-all whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-[#1B2432] text-[#059669] dark:text-[#10B981] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      {offline && (
        <div className="bg-amber-50 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-900 px-4 py-1.5 text-center text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2 no-print">
          <WifiOff className="w-3.5 h-3.5" />
          <span>You are offline. Live updates will resume when connected.</span>
        </div>
      )}

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-6">
        {routeContent}
      </main>

      <footer className="border-t border-stone-200/80 dark:border-white/[0.08] bg-white/80 dark:bg-[#0D141C]/90 no-print">
        <div className="max-w-[1440px] mx-auto px-6 py-3 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>REHAN CRICKET LIVE · Championship Match &amp; Auction Broadcast Platform</span>
          <div className="flex items-center gap-5">
            <Link to="/cricket-overlay" className="hover:text-[#059669] dark:hover:text-[#10B981]">
              Cricket Overlay
            </Link>
            <Link to="/overlay" className="hover:text-[#059669] dark:hover:text-[#10B981]">
              Auction Overlay
            </Link>
          </div>
        </div>
      </footer>

      {slideDrawer}

      {/* Side Inspector Notification Drawer */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex justify-end"
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white/92 dark:bg-[#111822]/94 backdrop-blur-2xl h-full border-l border-black/[0.08] dark:border-white/[0.1] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-stone-200 dark:border-white/[0.08] flex items-center justify-between">
              <h2 className="text-xl font-display font-bold tracking-wide">Match &amp; Auction Alerts</h2>
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setNotifOpen(false)}
                className="w-9 h-9 flex items-center justify-center rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-slate-500 hover:bg-black/[0.1] dark:hover:bg-white/[0.14] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-stone-200/80 dark:divide-white/[0.08]">
              {notifications.length === 0 ? (
                <p className="p-8 text-xs text-slate-500 text-center">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="px-6 py-4 text-xs space-y-1">
                    <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{n.message}</p>
                    <p className="text-[11px] font-mono text-slate-400">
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
