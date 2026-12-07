import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { firebaseServices } from '../services/firebase';
import { logoutUser, resolveUserProfile } from '../services/authService';
import type { UserProfile, UserRole } from '../types/auction';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isSuperAdmin: boolean;
  isAuctionAdmin: boolean;
  isTeamManager: boolean;
  hasAdminAccess: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(firebaseServices.configured);

  useEffect(() => {
    if (!firebaseServices.auth) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(firebaseServices.auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const resolved = await resolveUserProfile(user);
        setProfile(resolved);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const refreshProfile = async () => {
    if (!firebaseUser) return;
    await firebaseUser.getIdToken(true);
    const resolved = await resolveUserProfile(firebaseUser);
    setProfile(resolved);
  };

  const role: UserRole | null = profile?.status === 'active' ? profile.role : null;
  const isSuperAdmin = role === 'super_admin';
  const isAuctionAdmin = role === 'super_admin' || role === 'auction_admin';
  const isTeamManager = role === 'team_manager';
  const hasAdminAccess = isSuperAdmin || isAuctionAdmin || isTeamManager;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        isSuperAdmin,
        isAuctionAdmin,
        isTeamManager,
        hasAdminAccess,
        refreshProfile,
        signOut: logoutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
