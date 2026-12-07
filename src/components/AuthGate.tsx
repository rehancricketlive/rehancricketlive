import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { Lock, ShieldCheck, LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  callBootstrapSuperAdmin,
  createInvisibleRecaptcha,
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
  requestPasswordReset,
  requestWhatsAppOtp,
  sendSmsOtp,
  verifySmsOtp,
  verifyWhatsAppOtp,
} from '../services/authService';
import { firebaseServices } from '../services/firebase';
import { FirebaseConfigScreen } from './FirebaseConfigScreen';

type AuthTab = 'email' | 'google' | 'sms' | 'whatsapp';

interface AuthGateProps {
  children: ReactNode;
  requireAdminRole?: boolean;
  title?: string;
}

export function AuthGate({
  children,
  requireAdminRole = true,
  title = 'Administrator Sign In',
}: AuthGateProps) {
  const { firebaseUser, profile, loading, hasAdminAccess, refreshProfile, signOut } = useAuth();

  const [tab, setTab] = useState<AuthTab>('email');
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');

  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [smsConfirmation, setSmsConfirmation] = useState<ConfirmationResult | null>(null);
  const [whatsappSent, setWhatsappSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [otpAttempts, setOtpAttempts] = useState(0);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Bootstrap Super Admin state
  const [setupSecret, setSetupSecret] = useState('');
  const [bootstrapMsg, setBootstrapMsg] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  useEffect(() => {
    return () => {
      recaptchaRef.current?.clear();
      recaptchaRef.current = null;
    };
  }, []);

  if (!firebaseServices.configured) {
    return <FirebaseConfigScreen />;
  }

  if (loading) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-3">
        <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#1D4ED8] border-t-transparent animate-spin" />
        <p className="text-sm text-slate-600 dark:text-slate-300">Verifying session and role...</p>
      </div>
    );
  }

  if (!firebaseUser) {
    const handleEmailSubmit = async (e: FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        if (isRegister) {
          await registerWithEmail(email, password, displayName);
        } else {
          await loginWithEmail(email, password);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Authentication failed.');
      } finally {
        setBusy(false);
      }
    };

    const handleResetPassword = async () => {
      if (!email.trim()) {
        setError('Enter your email address first to send a password reset link.');
        return;
      }
      setBusy(true);
      setError(null);
      try {
        await requestPasswordReset(email);
        setNotice('Password reset link sent to your email address.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not send reset email.');
      } finally {
        setBusy(false);
      }
    };

    const handleGoogle = async () => {
      setBusy(true);
      setError(null);
      try {
        await loginWithGoogle();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      } finally {
        setBusy(false);
      }
    };

    const handleSendSms = async (e: FormEvent) => {
      e.preventDefault();
      if (cooldown > 0) return;
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        if (!recaptchaRef.current) {
          recaptchaRef.current = createInvisibleRecaptcha('rcl-recaptcha-container');
        }
        const confirmation = await sendSmsOtp(phone, recaptchaRef.current);
        setSmsConfirmation(confirmation);
        setCooldown(60);
        setOtpAttempts(0);
        setNotice('SMS verification code sent. Code expires in 5 minutes.');
      } catch (err) {
        recaptchaRef.current?.clear();
        recaptchaRef.current = null;
        setError(err instanceof Error ? err.message : 'Failed to send SMS OTP.');
      } finally {
        setBusy(false);
      }
    };

    const handleVerifySms = async (e: FormEvent) => {
      e.preventDefault();
      if (!smsConfirmation) return;
      if (otpAttempts >= 5) {
        setError('Too many failed verification attempts. Request a new code.');
        return;
      }
      setBusy(true);
      setError(null);
      try {
        await verifySmsOtp(smsConfirmation, otpCode);
      } catch (err) {
        setOtpAttempts((n) => n + 1);
        setError(err instanceof Error ? err.message : 'Invalid SMS verification code.');
      } finally {
        setBusy(false);
      }
    };

    const handleSendWhatsApp = async (e: FormEvent) => {
      e.preventDefault();
      if (cooldown > 0) return;
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const res = await requestWhatsAppOtp(phone);
        setWhatsappSent(true);
        setCooldown(res.cooldownSeconds ?? 60);
        setOtpAttempts(0);
        setNotice(res.message);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to send WhatsApp OTP.');
      } finally {
        setBusy(false);
      }
    };

    const handleVerifyWhatsApp = async (e: FormEvent) => {
      e.preventDefault();
      if (otpAttempts >= 5) {
        setError('Too many failed verification attempts. Request a new WhatsApp code.');
        return;
      }
      setBusy(true);
      setError(null);
      try {
        await verifyWhatsAppOtp(phone, otpCode);
      } catch (err) {
        setOtpAttempts((n) => n + 1);
        setError(err instanceof Error ? err.message : 'Invalid WhatsApp verification code.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="max-w-md mx-auto py-8 sm:py-12">
        <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#C69320] dark:text-[#E5B84B]">
              <Lock className="w-3.5 h-3.5" />
              <span>Protected Workspace</span>
            </div>
            <h1 className="text-2xl font-display font-bold text-[#0B1F3A] dark:text-white">
              {title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Signing in verifies your identity via Firebase Authentication. Administrative access
              requires an explicitly assigned role.
            </p>
          </div>

          <div className="grid grid-cols-4 p-1 bg-[#F4F7FB] dark:bg-[#081222] rounded-lg gap-1 text-xs font-medium">
            {(
              [
                ['email', 'Email'],
                ['google', 'Google'],
                ['sms', 'SMS OTP'],
                ['whatsapp', 'WhatsApp'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setError(null);
                  setNotice(null);
                }}
                className={`py-1.5 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === id
                    ? 'bg-white dark:bg-[#132C4E] text-[#0B1F3A] dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-200">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200">
              {notice}
            </div>
          )}

          {tab === 'email' && (
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {isRegister && (
                <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <span>Full Name</span>
                  <input
                    required
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Rehan Akhtar"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#081222] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </label>
              )}
              <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
                <span>Email Address</span>
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#081222] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </label>
              <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
                <span>Password</span>
                <input
                  required
                  minLength={6}
                  type="password"
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#081222] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                {busy ? 'Please wait...' : isRegister ? 'Create Account' : 'Sign In'}
              </button>
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => setIsRegister((v) => !v)}
                  className="text-[#1D4ED8] dark:text-[#E5B84B] hover:underline cursor-pointer"
                >
                  {isRegister ? 'Have an account? Sign in' : 'Create new account'}
                </button>
                {!isRegister && (
                  <button
                    type="button"
                    onClick={handleResetPassword}
                    className="text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
            </form>
          )}

          {tab === 'google' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Uses Firebase Google Sign-In popup. Ensure Google is enabled under{' '}
                <strong>Authentication → Sign-in method</strong> in Firebase Console and your domain
                is listed under Authorized Domains.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogle}
                className="w-full py-2.5 px-4 text-sm font-semibold bg-[#0B1F3A] dark:bg-white text-white dark:text-[#0B1F3A] hover:opacity-90 disabled:opacity-50 rounded-lg transition-opacity cursor-pointer"
              >
                {busy ? 'Opening Google...' : 'Continue with Google'}
              </button>
            </div>
          )}

          {tab === 'sms' && (
            <div className="space-y-4">
              {!smsConfirmation ? (
                <form onSubmit={handleSendSms} className="space-y-4">
                  <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span>Phone Number (E.164 format)</span>
                    <input
                      required
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+923001234567"
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#081222] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy || cooldown > 0}
                    className="w-full py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {cooldown > 0 ? `Resend in ${cooldown}s` : busy ? 'Sending...' : 'Send SMS Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifySms} className="space-y-4">
                  <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span>6-Digit SMS Verification Code</span>
                    <input
                      required
                      maxLength={6}
                      inputMode="numeric"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="w-full px-3 py-2 text-center text-lg tracking-widest font-mono bg-white dark:bg-[#081222] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy || otpCode.length < 6}
                    className="w-full py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {busy ? 'Verifying...' : 'Verify & Sign In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSmsConfirmation(null);
                      setOtpCode('');
                    }}
                    className="w-full text-xs text-slate-500 hover:underline cursor-pointer"
                  >
                    Change phone number {cooldown > 0 ? `(resend in ${cooldown}s)` : ''}
                  </button>
                </form>
              )}
              <div id="rcl-recaptcha-container" />
            </div>
          )}

          {tab === 'whatsapp' && (
            <div className="space-y-4">
              {!firebaseServices.functionsBaseUrl && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  WhatsApp OTP requires deploying <code className="font-mono">functions/</code> with
                  Meta WhatsApp Business Cloud API credentials and setting{' '}
                  <code className="font-mono">VITE_FUNCTIONS_BASE_URL</code>. See{' '}
                  <code className="font-mono">docs/FIREBASE_SETUP_GUIDE.md</code>.
                </div>
              )}

              {!whatsappSent ? (
                <form onSubmit={handleSendWhatsApp} className="space-y-4">
                  <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span>WhatsApp Number (E.164 format)</span>
                    <input
                      required
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+923001234567"
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#081222] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy || cooldown > 0 || !firebaseServices.functionsBaseUrl}
                    className="w-full py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {cooldown > 0
                      ? `Resend in ${cooldown}s`
                      : busy
                        ? 'Sending...'
                        : 'Send WhatsApp OTP'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyWhatsApp} className="space-y-4">
                  <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span>6-Digit WhatsApp Code (expires in 5 min)</span>
                    <input
                      required
                      maxLength={6}
                      inputMode="numeric"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="w-full px-3 py-2 text-center text-lg tracking-widest font-mono bg-white dark:bg-[#081222] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy || otpCode.length < 6}
                    className="w-full py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {busy ? 'Verifying...' : 'Verify WhatsApp Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWhatsappSent(false);
                      setOtpCode('');
                    }}
                    className="w-full text-xs text-slate-500 hover:underline cursor-pointer"
                  >
                    Use a different number
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Account suspended check
  if (profile?.status === 'suspended') {
    return (
      <div className="max-w-lg mx-auto py-12">
        <div className="bg-white dark:bg-[#0F1D33] border border-red-200 dark:border-red-900 rounded-2xl p-8 space-y-4 text-center">
          <h1 className="text-xl font-display font-bold text-red-700 dark:text-red-300">
            Account Suspended
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This account ({profile.email || profile.phoneNumber}) has been suspended by a Super
            Admin.
          </p>
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0B1F3A] text-white rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // Signed in, but lacking required admin/manager role
  if (requireAdminRole && !hasAdminAccess) {
    const handleBootstrap = async (e: FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setBootstrapMsg(null);
      setError(null);
      try {
        const msg = await callBootstrapSuperAdmin(firebaseUser, setupSecret);
        setBootstrapMsg(msg);
        await refreshProfile();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Bootstrap failed.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="max-w-xl mx-auto py-10 space-y-6">
        <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#C69320] dark:text-[#E5B84B]">
              <ShieldCheck className="w-4 h-4" />
              <span>Role Authorization Required</span>
            </div>
            <h1 className="text-2xl font-display font-bold text-[#0B1F3A] dark:text-white">
              Access Pending Role Assignment
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              You are signed in as <strong>{profile?.email || profile?.phoneNumber}</strong> with
              current role <code className="font-mono font-semibold">{profile?.role || 'viewer'}</code>.
              For security, new accounts never receive administrator privileges automatically.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-[#081222] border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
            <p className="text-slate-500 dark:text-slate-400">Your Firebase UID (share with Super Admin):</p>
            <p className="font-mono font-semibold text-[#0B1F3A] dark:text-slate-100 break-all select-all">
              {firebaseUser.uid}
            </p>
          </div>

          {firebaseServices.functionsBaseUrl && (
            <form
              onSubmit={handleBootstrap}
              className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
            >
              <h2 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                First-Time Super Admin Bootstrap
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Only works once when no Super Admin exists in <code className="font-mono">/roles</code>.
                Requires the <code className="font-mono">BOOTSTRAP_SECRET</code> configured in Cloud Functions.
              </p>
              {error && (
                <p className="text-xs text-red-600 dark:text-red-300">{error}</p>
              )}
              {bootstrapMsg && (
                <p className="text-xs text-emerald-700 dark:text-emerald-300">{bootstrapMsg}</p>
              )}
              <div className="flex gap-2">
                <input
                  required
                  type="password"
                  value={setupSecret}
                  onChange={(e) => setSetupSecret(e.target.value)}
                  placeholder="Enter server bootstrap secret"
                  className="flex-1 px-3 py-2 text-sm bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Claim Role
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={refreshProfile}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Re-check Role
            </button>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
