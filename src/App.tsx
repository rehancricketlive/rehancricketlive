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
  ExternalLink,
  Gavel,
  Laptop,
  Moon,
  Radio,
  Shield,
  Smartphone,
  Sun,
  Trophy,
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
  { to: '/broadcast', label: 'Broadcast', mobileLabel: 'Studio', icon: Radio },
  { to: '/admin', label: 'Admin', mobileLabel: 'Admin', icon: Shield },
];

function getApkSectionTitle(pathname: string, search: string): string {
  if (pathname.startsWith('/teams')) return 'Franchises & Squads';
  if (pathname.startsWith('/broadcast')) return 'Broadcast Studio';
  if (pathname.startsWith('/admin')) return 'Tournament Admin';
  if (pathname.startsWith('/match')) return 'Live Match Center';
  if (search.includes('view=auction')) return 'Auction Floor';
  return 'Match & Auction Hub';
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
  // STYLE A: APK — CricScorer Field Mobile App Shell (Emerald & Obsidian)
  // =========================================================================
  if (isApk) {
    return (
      <div
        className={`min-h-screen flex flex-col bg-[#F4F6F4] dark:bg-[#060A0F] text-slate-900 dark:text-slate-100 ${
          !isNativeApk
            ? 'md:max-w-[430px] md:mx-auto md:shadow-2xl md:border-x md:border-stone-200 md:dark:border-emerald-500/15'
            : ''
        }`}
      >
        {/* Stadium Pitch Mobile Top Bar */}
        <header className="sticky top-0 z-30 pt-safe bg-[#091512]/95 text-white backdrop-blur-xl border-b border-emerald-500/20 no-print">
          <div className="px-4 h-[52px] flex items-center justify-between gap-2">
            <Link
              to="/live"
              className="inline-flex items-center gap-2 font-display text-[19px] font-bold tracking-wide text-white whitespace-nowrap shrink-0"
            >
              <img
                src={trophyEmblemUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-lg object-cover ring-1 ring-emerald-400/35 shrink-0"
              />
              <span>REHAN CRICKET LIVE</span>
            </Link>
            <div className="flex items-center gap-0.5 shrink-0">
              {!isNativeApk && (
                <button
                  type="button"
                  onClick={() => setOverride('web')}
                  className="min-h-[40px] px-2.5 text-[11px] font-semibold text-emerald-300 rounded-lg hover:bg-white/10 cursor-pointer whitespace-nowrap"
                >
                  Web Desk
                </button>
              )}
              <button
                type="button"
                aria-label="Open notifications"
                onClick={() => setNotifOpen(true)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-emerald-300 active:scale-95 transition-transform cursor-pointer"
              >
                <Bell className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                aria-label={theme === 'dark' ? 'Switch to daylight theme' : 'Switch to night theme'}
                onClick={toggleTheme}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-amber-300 active:scale-95 transition-transform cursor-pointer"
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

        {/* Sporty Screen Title + Scrollable Feed */}
        <main className="flex-1 w-full px-4 pt-3.5 pb-24 space-y-4">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h1 className="text-[28px] leading-none font-display font-bold tracking-wide text-slate-900 dark:text-white">
              {getApkSectionTitle(location.pathname, location.search)}
            </h1>
          </div>
          {routeContent}
        </main>

        {/* Bottom Field Dock */}
        <nav
          aria-label="Mobile navigation"
          className={`fixed bottom-0 z-30 bg-white/95 dark:bg-[#0B1219]/95 backdrop-blur-xl border-t border-stone-200/90 dark:border-emerald-500/20 pb-safe no-print ${
            isNativeApk
              ? 'inset-x-0'
              : 'inset-x-0 md:left-1/2 md:-translate-x-1/2 md:w-full md:max-w-[430px]'
          }`}
        >
          <div className="grid grid-cols-4 h-[56px] max-w-md mx-auto">
            {NAV_LINKS.map((item) => {
              const Icon = item.icon;
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] active:scale-95 transition-transform ${
                    active
                      ? 'text-[#059669] dark:text-[#10B981]'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 w-9 h-[3px] rounded-b-full bg-[#059669] dark:bg-[#10B981]"
                    />
                  )}
                  <Icon className="w-[21px] h-[21px]" strokeWidth={active ? 2.3 : 1.8} />
                  <span
                    className={`text-[10px] tracking-tight ${active ? 'font-bold' : 'font-medium'}`}
                  >
                    {item.mobileLabel}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>

        {/* Slide-up Notification Sheet */}
        {notifOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end justify-center"
            onClick={() => setNotifOpen(false)}
          >
            <div
              className="ios-sheet-enter w-full max-w-[430px] bg-white dark:bg-[#111822] rounded-t-3xl h-[76vh] border-t border-stone-200 dark:border-white/[0.1] flex flex-col pb-safe"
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
                  className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 cursor-pointer"
                >
                  <X className="w-5 h-5" />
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
  // STYLE B: WEB — Broadcast Command Desk (Top 3-Zone Bar + Left Studio Rail)
  // =========================================================================
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8F6] dark:bg-[#090D14] text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-[#0D141C]/90 backdrop-blur-xl border-b border-stone-200/80 dark:border-white/[0.08] no-print">
        <div className="max-w-[1440px] mx-auto px-6 h-[60px] flex items-center justify-between gap-8">
          <Link
            to="/live"
            className="font-display text-[22px] font-extrabold tracking-wide text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            REHAN CRICKET LIVE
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
                      ? 'text-[#059669] dark:text-[#10B981] border-[#059669] dark:border-[#10B981] font-semibold'
                      : 'text-slate-600 dark:text-slate-300 border-transparent hover:text-slate-900 dark:hover:text-white'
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
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] text-white dark:text-[#04140E] transition-colors whitespace-nowrap shrink-0"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>OBS Studio</span>
            </Link>
          </div>
        </div>
      </header>

      {offline && (
        <div className="bg-amber-50 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-900 px-4 py-2 text-center text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2 no-print">
          <WifiOff className="w-3.5 h-3.5" />
          <span>You are offline. Live updates will resume when connected.</span>
        </div>
      )}

      {/* Tablet / Narrow Desktop Utility Row (< lg) */}
      <div className="lg:hidden max-w-[1440px] w-full mx-auto px-6 pt-4 flex flex-wrap items-center justify-between gap-2 no-print">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.09] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{theme === 'dark' ? 'Daylight Pitch' : 'Night Floodlight'}</span>
          </button>
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.09] cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 text-[#059669] dark:text-[#10B981]" />
            <span>Alerts ({notifications.length})</span>
          </button>
        </div>

        {!isNativeApk && (
          <div className="inline-flex items-center p-0.5 rounded-lg bg-stone-200/70 dark:bg-white/[0.07] gap-0.5">
            <button
              type="button"
              onClick={() => setOverride('web')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                override === 'web' || (override === 'auto' && uiMode === 'web')
                  ? 'bg-white dark:bg-[#1B2432] text-[#059669] dark:text-[#10B981]'
                  : 'text-slate-500'
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>Web</span>
            </button>
            <button
              type="button"
              onClick={() => setOverride('apk')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>APK</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Broadcast Desk: Left Command Rail + Full Arena */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-6 flex flex-col lg:flex-row gap-6 items-start">
        <aside className="hidden lg:flex flex-col gap-4 w-60 shrink-0 sticky top-20 no-print">
          {/* Quick Arena Switcher */}
          <div className="bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] rounded-xl p-3 space-y-1 desk-panel">
            <p className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400">
              Broadcast Desk
            </p>
            <Link
              to="/live?view=match"
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                (location.pathname === '/live' && !location.search.includes('view=auction')) ||
                location.pathname === '/match'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#059669] dark:text-[#10B981]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-white/[0.05]'
              }`}
            >
              <Trophy className="w-4 h-4 shrink-0" />
              <span>Live Match Center</span>
            </Link>
            <Link
              to="/live?view=auction"
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                location.pathname === '/live' && location.search.includes('view=auction')
                  ? 'bg-amber-50 dark:bg-amber-500/15 text-[#D97706] dark:text-[#F59E0B]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-white/[0.05]'
              }`}
            >
              <Gavel className="w-4 h-4 shrink-0" />
              <span>Player Auction Floor</span>
            </Link>
            <Link
              to="/teams"
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                location.pathname.startsWith('/teams')
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#059669] dark:text-[#10B981]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-white/[0.05]'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Franchises &amp; Squads</span>
            </Link>
            <Link
              to="/broadcast"
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                location.pathname.startsWith('/broadcast')
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#059669] dark:text-[#10B981]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-white/[0.05]'
              }`}
            >
              <Radio className="w-4 h-4 shrink-0" />
              <span>OBS &amp; Scorer Control</span>
            </Link>
            <Link
              to="/admin"
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                location.pathname.startsWith('/admin')
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#059669] dark:text-[#10B981]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-white/[0.05]'
              }`}
            >
              <Shield className="w-4 h-4 shrink-0" />
              <span>Tournament Admin</span>
            </Link>
          </div>

          {/* Display & Workspace Controls */}
          <div className="bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] rounded-xl p-3 space-y-2.5 desk-panel">
            <p className="px-2 pt-1 text-[11px] font-semibold text-slate-400">
              Studio Controls
            </p>
            <button
              type="button"
              onClick={toggleTheme}
              className="w-full min-h-[38px] flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium bg-stone-50 dark:bg-[#0B1017] border border-stone-200/70 dark:border-white/[0.07] hover:border-emerald-500/40 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                {theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-slate-600" />
                )}
                <span>{theme === 'dark' ? 'Daylight Pitch' : 'Night Floodlight'}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="w-full min-h-[38px] flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium bg-stone-50 dark:bg-[#0B1017] border border-stone-200/70 dark:border-white/[0.07] hover:border-emerald-500/40 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Bell className="w-3.5 h-3.5 text-[#059669] dark:text-[#10B981]" />
                <span>Live Alerts</span>
              </span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {notifications.length}
              </span>
            </button>

            {!isNativeApk && (
              <div
                aria-label="Preview layout mode"
                className="grid grid-cols-2 p-1 rounded-lg bg-stone-100 dark:bg-[#090D14] gap-1"
              >
                <button
                  type="button"
                  onClick={() => setOverride('web')}
                  className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    override === 'web' || (override === 'auto' && uiMode === 'web')
                      ? 'bg-white dark:bg-[#1A2433] text-[#059669] dark:text-[#10B981]'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Laptop className="w-3 h-3" />
                  <span>Web</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOverride('apk')}
                  className="inline-flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <Smartphone className="w-3 h-3" />
                  <span>APK</span>
                </button>
              </div>
            )}
          </div>

          {/* Direct OBS Browser Overlays */}
          <div className="bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] rounded-xl p-3 space-y-1.5 desk-panel">
            <p className="px-2 pt-1 text-[11px] font-semibold text-slate-400">
              TV / OBS Outputs
            </p>
            <Link
              to="/cricket-overlay"
              className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-white/[0.05]"
            >
              <span>Cricket Score Bug</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </Link>
            <Link
              to="/overlay"
              className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-white/[0.05]"
            >
              <span>Auction Stage Feed</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </Link>
          </div>
        </aside>

        <main className="flex-1 min-w-0 w-full">{routeContent}</main>
      </div>

      <footer className="border-t border-stone-200/80 dark:border-white/[0.08] bg-white/80 dark:bg-[#0D141C]/90 no-print">
        <div className="max-w-[1440px] mx-auto px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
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

      {/* Side Inspector Notification Drawer */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#111822] h-full border-l border-stone-200 dark:border-white/[0.1] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-stone-200 dark:border-white/[0.08] flex items-center justify-between">
              <h2 className="text-xl font-display font-bold tracking-wide">Match &amp; Auction Alerts</h2>
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setNotifOpen(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-stone-100 dark:hover:bg-white/[0.08] cursor-pointer"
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
