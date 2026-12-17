import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { Eye, EyeOff, Lock, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  COUNTRY_DIAL_CODES,
  buildE164PhoneNumber,
  isValidE164,
} from '../data/countryCodes';
import {
  callBootstrapSuperAdmin,
  createRecaptchaVerifier,
  formatFirebaseAuthError,
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
  requestPasswordReset,
  sendSmsOtp,
  verifySmsOtp,
} from '../services/authService';
import { firebaseServices } from '../services/firebase';
import { FirebaseConfigScreen } from './FirebaseConfigScreen';

type AuthTab = 'google' | 'email' | 'sms';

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

  const [tab, setTab] = useState<AuthTab>('google');
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');

  const [countryIso, setCountryIso] = useState('IN');
  const [localPhone, setLocalPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [smsConfirmation, setSmsConfirmation] = useState<ConfirmationResult | null>(null);
  const [sentToPhone, setSentToPhone] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [otpAttempts, setOtpAttempts] = useState(0);
  const [useVisibleCaptcha, setUseVisibleCaptcha] = useState(false);
  const [captchaSolved, setCaptchaSolved] = useState(false);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaHostRef = useRef<HTMLDivElement | null>(null);
  const recaptchaSlotRef = useRef<HTMLDivElement | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Bootstrap Super Admin state
  const [setupSecret, setSetupSecret] = useState('');
  const [showSetupSecret, setShowSetupSecret] = useState(false);
  const [bootstrapMsg, setBootstrapMsg] = useState<string | null>(null);

  const selectedCountry = useMemo(
    () => COUNTRY_DIAL_CODES.find((c) => c.iso === countryIso) ?? COUNTRY_DIAL_CODES[0],
    [countryIso]
  );

  const formattedE164 = useMemo(
    () => buildE164PhoneNumber(selectedCountry.dialCode, localPhone),
    [selectedCountry.dialCode, localPhone]
  );

  const clearRecaptcha = () => {
    const prevVerifier = recaptchaRef.current;
    const prevSlot = recaptchaSlotRef.current;
    recaptchaRef.current = null;
    recaptchaSlotRef.current = null;
    if (prevSlot) {
      prevSlot.style.display = 'none';
    }
    if (prevVerifier) {
      try {
        prevVerifier.clear();
      } catch {
        // Ignore already-cleared widget errors
      }
    }
    if (prevSlot) {
      // Remove detached slot after Google reCAPTCHA finishes any pending frame callbacks
      window.setTimeout(() => {
        if (prevSlot.parentNode) {
          prevSlot.parentNode.removeChild(prevSlot);
        }
      }, 400);
    }
  };

  const mountRecaptchaSlot = (): HTMLElement => {
    const host = recaptchaHostRef.current;
    if (!host) {
      throw new Error('Verification container is not ready. Please try again.');
    }
    const slot = document.createElement('div');
    host.appendChild(slot);
    recaptchaSlotRef.current = slot;
    return slot;
  };

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  useEffect(() => {
    if (tab !== 'sms' || !useVisibleCaptcha || smsConfirmation) return;
    let cancelled = false;
    clearRecaptcha();
    setCaptchaSolved(false);
    try {
      const slot = mountRecaptchaSlot();
      const verifier = createRecaptchaVerifier(slot, 'normal', {
        onSolved: () => {
          if (!cancelled) setCaptchaSolved(true);
        },
        onExpired: () => {
          if (!cancelled) setCaptchaSolved(false);
        },
      });
      recaptchaRef.current = verifier;
      void verifier.render().catch(() => {
        // Rendered lazily or cleared on unmount
      });
    } catch {
      // Ignore if auth/container is not ready
    }
    return () => {
      cancelled = true;
      clearRecaptcha();
    };
  }, [tab, useVisibleCaptcha, smsConfirmation]);

  useEffect(() => {
    return () => {
      clearRecaptcha();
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
        setError(formatFirebaseAuthError(err));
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
        setError(formatFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
    };

    const handleGoogle = async () => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        await loginWithGoogle();
      } catch (err) {
        setError(formatFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
    };

    const sendSmsCode = async () => {
      if (cooldown > 0) return;
      if (!isValidE164(formattedE164)) {
        setError(
          `Enter a valid mobile number for ${selectedCountry.name} (e.g. ${selectedCountry.dialCode} ${selectedCountry.sample}).`
        );
        return;
      }
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        if (!useVisibleCaptcha) {
          clearRecaptcha();
          const slot = mountRecaptchaSlot();
          recaptchaRef.current = createRecaptchaVerifier(slot, 'invisible');
        } else if (!recaptchaRef.current) {
          const slot = mountRecaptchaSlot();
          const verifier = createRecaptchaVerifier(slot, 'normal', {
            onSolved: () => setCaptchaSolved(true),
            onExpired: () => setCaptchaSolved(false),
          });
          recaptchaRef.current = verifier;
          await verifier.render();
        }
        const confirmation = await sendSmsOtp(formattedE164, recaptchaRef.current);
        setSmsConfirmation(confirmation);
        setSentToPhone(formattedE164);
        setOtpCode('');
        setCooldown(60);
        setOtpAttempts(0);
        setNotice(`6-digit SMS OTP sent to ${formattedE164}.`);
      } catch (err) {
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        clearRecaptcha();
        setCaptchaSolved(false);
        if (
          !useVisibleCaptcha &&
          (code === 'auth/captcha-check-failed' || code === 'auth/invalid-app-credential')
        ) {
          setUseVisibleCaptcha(true);
        }
        setError(formatFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
    };

    const handleSendSms = async (e: FormEvent) => {
      e.preventDefault();
      await sendSmsCode();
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
        setError(formatFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
    };

    const renderCountryPhoneInput = (labelText: string) => (
      <div className="space-y-1.5">
        <label className="block text-xs text-slate-600 dark:text-slate-300">{labelText}</label>
        <div className="flex gap-2">
          <select
            aria-label="Country code"
            value={countryIso}
            onChange={(e) => setCountryIso(e.target.value)}
            className="w-[132px] shrink-0 min-h-[44px] px-2.5 py-2 text-xs sm:text-sm bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#0B1F3A] dark:text-white border border-black/[0.06] dark:border-white/[0.1] rounded-xl focus:outline-none focus:border-[#007AFF]"
          >
            {COUNTRY_DIAL_CODES.map((c) => (
              <option key={c.iso} value={c.iso}>
                {c.flag} {c.iso} ({c.dialCode})
              </option>
            ))}
          </select>
          <input
            required
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            value={localPhone}
            onChange={(e) => setLocalPhone(e.target.value)}
            placeholder={selectedCountry.sample}
            className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-sm font-mono bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#0B1F3A] dark:text-white border border-black/[0.06] dark:border-white/[0.1] rounded-xl focus:outline-none focus:border-[#007AFF]"
          />
        </div>
        {localPhone.trim().length > 0 && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            OTP number:{' '}
            <span
              className={`font-mono font-semibold ${
                isValidE164(formattedE164)
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-600 dark:text-amber-300'
              }`}
            >
              {formattedE164 || 'Invalid'}
            </span>
          </p>
        )}
      </div>
    );

    return (
      <div className="max-w-md mx-auto py-4 sm:py-10">
        <div className="bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] rounded-[28px] p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF]">
              <Lock className="w-3.5 h-3.5" />
              <span>Protected Workspace</span>
            </div>
            <h1 className="text-[26px] leading-tight font-display font-bold text-[#0B1F3A] dark:text-white">
              {title}
            </h1>
            <p className="text-xs text-[#8E8E93] leading-relaxed">
              Signing in verifies your identity via Firebase Authentication. Administrative access
              requires an explicitly assigned role.
            </p>
          </div>

          <div className="grid grid-cols-3 p-1 bg-black/[0.06] dark:bg-white/[0.1] rounded-[13px] gap-1 text-xs font-semibold">
            {(
              [
                ['google', 'Google'],
                ['email', 'Email'],
                ['sms', 'SMS OTP'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setError(null);
                  setNotice(null);
                  if (id !== 'sms') {
                    clearRecaptcha();
                  }
                }}
                className={`min-h-[38px] py-1.5 rounded-[10px] transition-all whitespace-nowrap cursor-pointer ${
                  tab === id
                    ? 'bg-white dark:bg-[#2C2C2E] text-[#0B1F3A] dark:text-white shadow-xs'
                    : 'text-[#8E8E93] hover:text-[#0B1F3A] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-200 leading-relaxed">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
              {notice}
            </div>
          )}

          {tab === 'google' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Google Sign-In is ready immediately. Use your verified Google account to access the
                workspace.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogle}
                className="w-full min-h-[48px] py-3 px-4 text-sm font-semibold bg-[#0B1F3A] dark:bg-white text-white dark:text-[#0B1F3A] hover:opacity-90 disabled:opacity-50 rounded-2xl active:scale-[0.98] transition-all cursor-pointer"
              >
                {busy ? 'Opening Google...' : 'Continue with Google'}
              </button>
            </div>
          )}

          {tab === 'email' && (
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {isRegister && (
                <label className="block space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span>Full Name</span>
                  <input
                    required
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Rehan Akhtar"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#0B1F3A] dark:text-white border border-black/[0.06] dark:border-white/[0.1] rounded-xl focus:outline-none focus:border-[#007AFF]"
                  />
                </label>
              )}
              <label className="block space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                <span>Email Address</span>
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#0B1F3A] dark:text-white border border-black/[0.06] dark:border-white/[0.1] rounded-xl focus:outline-none focus:border-[#007AFF]"
                />
              </label>
              <label className="block space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                <span>Password</span>
                <div className="relative">
                  <input
                    required
                    minLength={6}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] px-3.5 py-2 pr-11 text-sm bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#0B1F3A] dark:text-white border border-black/[0.06] dark:border-white/[0.1] rounded-xl focus:outline-none focus:border-[#007AFF]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#8E8E93] hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] py-3 text-sm font-semibold text-white bg-[#007AFF] dark:bg-[#0A84FF] hover:opacity-90 disabled:opacity-50 rounded-2xl active:scale-[0.98] transition-all cursor-pointer"
              >
                {busy ? 'Please wait...' : isRegister ? 'Create Account' : 'Sign In'}
              </button>
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsRegister((v) => !v);
                    setError(null);
                    setNotice(null);
                  }}
                  className="text-[#007AFF] dark:text-[#0A84FF] font-medium hover:underline cursor-pointer min-h-[40px]"
                >
                  {isRegister ? 'Have an account? Sign in' : 'Create new account'}
                </button>
                {!isRegister && (
                  <button
                    type="button"
                    onClick={handleResetPassword}
                    className="text-[#8E8E93] hover:underline cursor-pointer min-h-[40px]"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
            </form>
          )}

          {tab === 'sms' && (
            <div className="space-y-4">
              {!smsConfirmation ? (
                <form onSubmit={handleSendSms} className="space-y-4">
                  {renderCountryPhoneInput('Mobile Number (SMS OTP)')}
                  <button
                    type="submit"
                    disabled={
                      busy ||
                      cooldown > 0 ||
                      !isValidE164(formattedE164) ||
                      (useVisibleCaptcha && !captchaSolved)
                    }
                    className="w-full min-h-[48px] py-3 text-sm font-semibold text-white bg-[#007AFF] dark:bg-[#0A84FF] hover:opacity-90 disabled:opacity-50 rounded-2xl active:scale-[0.98] transition-all cursor-pointer"
                  >
                    {cooldown > 0
                      ? `Resend in ${cooldown}s`
                      : busy
                        ? 'Sending OTP...'
                        : 'Send SMS OTP'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUseVisibleCaptcha((v) => !v);
                      setError(null);
                    }}
                    className="w-full min-h-[40px] text-[11px] text-[#8E8E93] hover:underline cursor-pointer"
                  >
                    {useVisibleCaptcha
                      ? 'Switch to automatic reCAPTCHA'
                      : "OTP not sending? Show \"I'm not a robot\" checkbox"}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifySms} className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 bg-[#F2F2F7] dark:bg-[#2C2C2E] px-3.5 py-2.5 rounded-xl">
                    <span>
                      Code sent to <strong className="font-mono">{sentToPhone}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSmsConfirmation(null);
                        setOtpCode('');
                        setError(null);
                        setNotice(null);
                        clearRecaptcha();
                      }}
                      className="text-[#007AFF] dark:text-[#0A84FF] font-semibold hover:underline cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                  <label className="block space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <span>6-Digit SMS Verification Code</span>
                    <input
                      required
                      maxLength={6}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="w-full min-h-[48px] px-3 py-2 text-center text-lg tracking-widest font-mono bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#0B1F3A] dark:text-white border border-black/[0.06] dark:border-white/[0.1] rounded-xl focus:outline-none focus:border-[#007AFF]"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy || otpCode.length < 6}
                    className="w-full min-h-[48px] py-3 text-sm font-semibold text-white bg-[#007AFF] dark:bg-[#0A84FF] hover:opacity-90 disabled:opacity-50 rounded-2xl active:scale-[0.98] transition-all cursor-pointer"
                  >
                    {busy ? 'Verifying...' : 'Verify & Sign In'}
                  </button>
                  <button
                    type="button"
                    disabled={busy || cooldown > 0}
                    onClick={sendSmsCode}
                    className="w-full min-h-[40px] text-xs text-[#8E8E93] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend SMS OTP'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Persistent host so Google reCAPTCHA never references a detached/null node on tab change */}
          <div
            ref={recaptchaHostRef}
            className={
              tab === 'sms' && useVisibleCaptcha && !smsConfirmation
                ? 'flex justify-center pt-1 overflow-x-auto'
                : 'hidden'
            }
          />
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
        setError(formatFirebaseAuthError(err));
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
              current role{' '}
              <code className="font-mono font-semibold">{profile?.role || 'viewer'}</code>. For
              security, new accounts never receive administrator privileges automatically.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-[#081222] border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
            <p className="text-slate-500 dark:text-slate-400">
              Your Firebase UID (share with Super Admin):
            </p>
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
                Only works once when no Super Admin exists in{' '}
                <code className="font-mono">/roles</code>. Requires the{' '}
                <code className="font-mono">BOOTSTRAP_SECRET</code> configured in Cloud Functions.
              </p>
              {error && <p className="text-xs text-red-600 dark:text-red-300">{error}</p>}
              {bootstrapMsg && (
                <p className="text-xs text-emerald-700 dark:text-emerald-300">{bootstrapMsg}</p>
              )}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    required
                    type={showSetupSecret ? 'text' : 'password'}
                    value={setupSecret}
                    onChange={(e) => setSetupSecret(e.target.value)}
                    placeholder="Enter server bootstrap secret"
                    className="w-full px-3 py-2 pr-10 text-sm bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <button
                    type="button"
                    aria-label={showSetupSecret ? 'Hide secret' : 'Show secret'}
                    onClick={() => setShowSetupSecret((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showSetupSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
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
