import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useTheme } from './ThemeContext';

export type PlatformUiMode = 'apk' | 'web';
export type PlatformOverride = 'auto' | 'apk' | 'web';

interface PlatformStyleContextValue {
  /** Effective Apple interface style: 'apk' (iPhone/iOS native style) or 'web' (macOS desktop style) */
  uiMode: PlatformUiMode;
  isNativeApk: boolean;
  override: PlatformOverride;
  setOverride: (next: PlatformOverride) => void;
}

const PlatformStyleContext = createContext<PlatformStyleContextValue | null>(null);

const STORAGE_KEY = 'rcl_ui_mode_override';

function readInitialOverride(): PlatformOverride {
  if (typeof window === 'undefined') return 'auto';
  try {
    const hashQuery = window.location.hash.includes('?')
      ? window.location.hash.split('?')[1]
      : '';
    const params = new URLSearchParams(window.location.search || hashQuery);
    const paramUi = params.get('ui');
    if (paramUi === 'apk' || paramUi === 'web' || paramUi === 'auto') {
      return paramUi;
    }
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'apk' || saved === 'web' || saved === 'auto') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'auto';
}

export function PlatformStyleProvider({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const isNativeApk = Capacitor.isNativePlatform();
  const [override, setOverrideState] = useState<PlatformOverride>(readInitialOverride);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const setOverride = (next: PlatformOverride) => {
    setOverrideState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  // Native Android APK always uses 'apk' unless explicitly overridden in preview
  const uiMode: PlatformUiMode =
    override === 'apk' || override === 'web'
      ? override
      : isNativeApk || isMobileViewport
        ? 'apk'
        : 'web';

  // Apply data-ui attribute to <html> for CSS differentiation
  useEffect(() => {
    document.documentElement.setAttribute('data-ui', uiMode);
  }, [uiMode]);

  // Sync native Capacitor Android StatusBar with Apple light/dark theme
  useEffect(() => {
    if (!isNativeApk) return;
    StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
    StatusBar.setStyle({
      style: theme === 'dark' ? Style.Dark : Style.Light,
    }).catch(() => {});
    StatusBar.setBackgroundColor({
      color: theme === 'dark' ? '#000000' : '#F2F2F7',
    }).catch(() => {});
  }, [isNativeApk, theme]);

  return (
    <PlatformStyleContext.Provider value={{ uiMode, isNativeApk, override, setOverride }}>
      {children}
    </PlatformStyleContext.Provider>
  );
}

export function usePlatformStyle(): PlatformStyleContextValue {
  const ctx = useContext(PlatformStyleContext);
  if (!ctx) throw new Error('usePlatformStyle must be used inside PlatformStyleProvider');
  return ctx;
}
