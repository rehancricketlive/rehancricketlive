import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useTheme } from './ThemeContext';

export type PlatformUiMode = 'apk' | 'web';

interface PlatformStyleContextValue {
  /** Effective Apple interface style: 'apk' (downloaded Capacitor APK) or 'web' (Website) */
  uiMode: PlatformUiMode;
  isNativeApk: boolean;
}

const PlatformStyleContext = createContext<PlatformStyleContextValue | null>(null);

export function PlatformStyleProvider({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const isNativeApk = Capacitor.isNativePlatform();
  const uiMode: PlatformUiMode = isNativeApk ? 'apk' : 'web';

  // Apply data-ui attribute to <html> for strict APK vs Website styling
  useEffect(() => {
    document.documentElement.setAttribute('data-ui', uiMode);
  }, [uiMode]);

  // Sync native Capacitor Android StatusBar with Stadium light/dark theme
  useEffect(() => {
    if (!isNativeApk) return;
    StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
    StatusBar.setStyle({
      style: Style.Dark,
    }).catch(() => {});
    StatusBar.setBackgroundColor({
      color: theme === 'dark' ? '#060A0F' : '#091512',
    }).catch(() => {});
  }, [isNativeApk, theme]);

  return (
    <PlatformStyleContext.Provider value={{ uiMode, isNativeApk }}>
      {children}
    </PlatformStyleContext.Provider>
  );
}

export function usePlatformStyle(): PlatformStyleContextValue {
  const ctx = useContext(PlatformStyleContext);
  if (!ctx) throw new Error('usePlatformStyle must be used inside PlatformStyleProvider');
  return ctx;
}
