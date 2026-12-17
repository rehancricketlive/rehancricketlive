import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePlatformStyle } from '../context/PlatformStyleContext';
import {
  COUNTRY_DIAL_CODES,
  buildE164PhoneNumber,
  isValidE164,
} from '../data/countryCodes';
import {
  callBootstrapSuperAdmin,
  consumeGoogleRedirectResult,
  createRecaptchaVerifier,
  formatFirebaseAuthError,
  loginWithEmail,
  loginWithGoogle,
  loginWithGoogleRedirect,
  registerWithEmail,
  requestPasswordReset,
  requestWhatsAppOtp,
  sendSmsOtp,
  verifySmsOtp,
  verifyWhatsAppOtp,
} from '../services/authService';
import { firebaseServices } from '../services/firebase';
import trophyEmblemUrl from '../assets/images/broadcast_trophy_emblem_1797479046758.jpg';
import stadiumBackdropUrl from '../assets/images/stadium_night_backdrop_1797479046703.jpg';
import { FirebaseConfigScreen } from './FirebaseConfigScreen';

type AuthTab = 'google' | 'email' | 'sms' | 'whatsapp';

interface AuthGateProps {
  children: ReactNode;
  requireAdminRole?: boolean;
  title?: string;
}

function evaluatePasswordStrength(pw: string): {
  label: string;
  score: number;
  barCls: string;
  textCls: string;
} {
  if (!pw) {
    return { label: '', score: 0, barCls: 'bg-slate-300', textCls: 'text-[#8E8E93]' };
  }
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[0-9!@#$%^&*]/.test(pw)) score += 1;

  if (score <= 1) {
    return {
      label: 'Weak · Use 8+ chars with numbers',
      score: 1,
      barCls: 'bg-red-500',
      textCls: 'text-red-600 dark:text-red-400',
    };
  }
  if (score === 2) {
    return {
      label: 'Good · Add symbol or uppercase for max security',
      score: 2,
      barCls: 'bg-amber-500',
      textCls: 'text-amber-600 dark:text-amber-400',
    };
  }
  return {
    label: 'Strong password',
    score: 3,
    barCls: 'bg-emerald-500',
    textCls: 'text-emerald-600 dark:text-emerald-400',
  };
}

function OtpDigitBoxes({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, idx) => value[idx] ?? '');

  const setCharAt = (idx: number, char: string) => {
    const clean = char.replace(/\D/g, '');
    if (!clean) {
      const arr = [...digits];
      arr[idx] = '';
      onChange(arr.join(''));
      return;
    }
    if (clean.length > 1) {
      onChange(clean.slice(0, 6));
      const focusIdx = Math.min(5, clean.length - 1);
      inputsRef.current[focusIdx]?.focus();
      return;
    }
    const arr = [...digits];
    arr[idx] = clean;
    onChange(arr.join(''));
    if (idx < 5) {
      inputsRef.current[idx + 1]?.focus();
    }
  };

  return (
    <div className="grid grid-cols-6 gap-2">
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          disabled={disabled}
          aria-label={`OTP digit ${idx + 1}`}
          value={digit}
          onChange={(e) => setCharAt(idx, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
              inputsRef.current[idx - 1]?.focus();
            }
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
            if (pasted) {
              e.preventDefault();
              onChange(pasted);
              inputsRef.current[Math.min(5, pasted.length - 1)]?.focus();
            }
          }}
          className="w-full h-12 sm:h-13 text-center text-lg font-mono font-bold bg-stone-50 dark:bg-[#0B1017] text-slate-900 dark:text-white border border-stone-200 dark:border-white/[0.12] rounded-xl focus:outline-none focus:border-[#059669] dark:focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/25 transition-all"
        />
      ))}
    </div>
  );
}

export function AuthGate({
  children,
  requireAdminRole = true,
  title = 'Administrator Sign In',
}: AuthGateProps) {
  const { uiMode } = usePlatformStyle();
  const isApk = uiMode === 'apk';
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
  const [waSent, setWaSent] = useState(false);
  const [sentToPhone, setSentToPhone] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [otpAttempts, setOtpAttempts] = useState(0);
  const [useVisibleCaptcha, setUseVisibleCaptcha] = useState(false);
  const [captchaSolved, setCaptchaSolved] = useState(false);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaHostRef = useRef<HTMLDivElement | null>(null);
  const recaptchaSlotRef = useRef<HTMLDivElement | null>(null);

  const [busy, setBusy] = useState(false);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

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

  const pwStrength = useMemo(() => evaluatePasswordStrength(password), [password]);

  useEffect(() => {
    void consumeGoogleRedirectResult();
  }, []);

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
        <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#059669] dark:border-[#10B981] border-t-transparent animate-spin" />
        <p className="text-sm text-stone-600 dark:text-slate-300">Verifying session and role...</p>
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
      setPopupBlocked(false);
      setError(null);
      setNotice(null);
      try {
        await loginWithGoogle();
      } catch (err) {
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (code === 'auth/popup-blocked') {
          setPopupBlocked(true);
        }
        setError(formatFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
    };

    const handleGoogleRedirect = async () => {
      setBusy(true);
      setError(null);
      try {
        await loginWithGoogleRedirect();
      } catch (err) {
        setError(formatFirebaseAuthError(err));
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

    const handleSendWhatsApp = async (e: FormEvent) => {
      e.preventDefault();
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
        const res = await requestWhatsAppOtp(formattedE164);
        setWaSent(true);
        setSentToPhone(formattedE164);
        setOtpCode('');
        setCooldown(res.cooldownSeconds ?? 60);
        setNotice(res.message);
      } catch (err) {
        setError(formatFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
    };

    const handleVerifyWhatsApp = async (e: FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setError(null);
      try {
        await verifyWhatsAppOtp(sentToPhone || formattedE164, otpCode);
      } catch (err) {
        setError(formatFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
    };

    const renderCountryPhoneInput = (labelText: string) => (
      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          {labelText}
        </label>
        <div className="flex gap-2">
          <select
            aria-label="Country code"
            value={countryIso}
            onChange={(e) => setCountryIso(e.target.value)}
            className="w-[132px] shrink-0 min-h-[44px] px-2.5 py-2 text-xs sm:text-sm bg-stone-50 dark:bg-[#0B1017] text-slate-900 dark:text-white border border-stone-200 dark:border-white/[0.12] rounded-xl focus:outline-none focus:border-[#059669] dark:focus:border-[#10B981]"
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
            className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-sm font-mono bg-stone-50 dark:bg-[#0B1017] text-slate-900 dark:text-white border border-stone-200 dark:border-white/[0.12] rounded-xl focus:outline-none focus:border-[#059669] dark:focus:border-[#10B981]"
          />
        </div>
        {localPhone.trim().length > 0 && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            OTP target:{' '}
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

    const authTabs: Array<{ id: AuthTab; label: string; icon: typeof Mail }> = [
      { id: 'google', label: 'Google', icon: ShieldCheck },
      { id: 'email', label: 'Email', icon: Mail },
      { id: 'sms', label: 'SMS', icon: Phone },
      { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
    ];

    const authFormCard = (
      <div className="space-y-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669] dark:text-[#10B981]">
            <Lock className="w-3.5 h-3.5" />
            <span>Verified Operator Access</span>
          </div>
          <h1 className="text-3xl leading-none font-display font-extrabold tracking-wide text-slate-900 dark:text-white">
            {title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Sign in securely with Google, Email, SMS OTP, or WhatsApp OTP. Admin roles are verified server-side.
          </p>
        </div>

        {/* 4-Method Apple Segmented Capsule Switcher */}
        <div className="grid grid-cols-4 p-1 bg-stone-200/80 dark:bg-[#0B1017] border border-stone-200/80 dark:border-white/[0.08] rounded-full gap-1 text-xs font-semibold">
          {authTabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setError(null);
                setNotice(null);
                setPopupBlocked(false);
                if (id !== 'sms') {
                  clearRecaptcha();
                }
              }}
              className={`w-full min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-full transition-all whitespace-nowrap cursor-pointer ${
                tab === id
                  ? 'bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#04140E]'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-200 leading-relaxed">
            {error}
          </div>
        )}

        {notice && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
            {notice}
          </div>
        )}

        {tab === 'google' && (
          <div className="space-y-3.5">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Recommended for tournament owners and broadcast operators. Sign in with one tap using your verified Google account.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full min-h-[48px] py-3 px-5 text-sm font-semibold bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] text-white dark:text-[#04140E] disabled:opacity-50 rounded-full active:scale-[0.98] transition-all cursor-pointer"
            >
              {busy ? 'Opening Google...' : 'Continue with Google'}
            </button>
            {popupBlocked && (
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleRedirect}
                className="w-full min-h-[44px] py-2.5 px-5 text-xs font-semibold text-[#059669] dark:text-[#10B981] bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-full cursor-pointer"
              >
                Popup blocked? Use Full-Page Google Redirect
              </button>
            )}
          </div>
        )}

        {tab === 'email' && (
          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            {isRegister && (
              <label className="block space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                <span>Full Name</span>
                <input
                  required
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Rehan Akhtar"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-stone-50 dark:bg-[#0B1017] text-slate-900 dark:text-white border border-stone-200 dark:border-white/[0.12] rounded-xl focus:outline-none focus:border-[#059669] dark:focus:border-[#10B981]"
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
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-stone-50 dark:bg-[#0B1017] text-slate-900 dark:text-white border border-stone-200 dark:border-white/[0.12] rounded-xl focus:outline-none focus:border-[#059669] dark:focus:border-[#10B981]"
              />
            </label>
            <div className="space-y-1.5">
              <label className="block text-xs text-slate-600 dark:text-slate-300">Password</label>
              <div className="relative">
                <input
                  required
                  minLength={6}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] px-3.5 py-2 pr-11 text-sm bg-stone-50 dark:bg-[#0B1017] text-slate-900 dark:text-white border border-stone-200 dark:border-white/[0.12] rounded-xl focus:outline-none focus:border-[#059669] dark:focus:border-[#10B981]"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {isRegister && password.length > 0 && (
                <div className="space-y-1 pt-0.5">
                  <div className="grid grid-cols-3 gap-1 h-1">
                    {[1, 2, 3].map((step) => (
                      <div
                        key={step}
                        className={`rounded-full transition-colors ${
                          pwStrength.score >= step
                            ? pwStrength.barCls
                            : 'bg-stone-200 dark:bg-white/[0.1]'
                        }`}
                      />
                    ))}
                  </div>
                  <p className={`text-[11px] font-medium ${pwStrength.textCls}`}>
                    {pwStrength.label}
                  </p>
                </div>
              )}
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[48px] py-3 px-5 text-sm font-semibold text-white dark:text-[#04140E] bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] disabled:opacity-50 rounded-full active:scale-[0.98] transition-all cursor-pointer"
            >
              {busy ? 'Please wait...' : isRegister ? 'Create Account' : 'Sign In'}
            </button>
            <div className={`grid gap-2 pt-0.5 ${!isRegister ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="button"
                onClick={() => {
                  setIsRegister((v) => !v);
                  setError(null);
                  setNotice(null);
                }}
                className="w-full min-h-[42px] px-4 py-2 text-xs font-semibold text-[#059669] dark:text-[#10B981] bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25 rounded-full hover:bg-emerald-100/70 dark:hover:bg-emerald-500/20 cursor-pointer transition-colors"
              >
                {isRegister ? 'Have an account? Sign in' : 'Create new account'}
              </button>
              {!isRegister && (
                <button
                  type="button"
                  onClick={handleResetPassword}
                  className="w-full min-h-[42px] px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-stone-100 dark:bg-white/[0.06] border border-stone-200/80 dark:border-white/[0.1] rounded-full hover:bg-stone-200/70 dark:hover:bg-white/[0.1] cursor-pointer transition-colors"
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
                  className="w-full min-h-[48px] py-3 px-5 text-sm font-semibold text-white dark:text-[#04140E] bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] disabled:opacity-50 rounded-full active:scale-[0.98] transition-all cursor-pointer"
                >
                  {cooldown > 0
                    ? `Resend in ${cooldown}s`
                    : busy
                      ? 'Sending OTP...'
                      : 'Send 6-Digit SMS OTP'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUseVisibleCaptcha((v) => !v);
                    setError(null);
                  }}
                  className="w-full min-h-[40px] px-4 py-2 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-stone-100 dark:bg-white/[0.06] border border-stone-200/80 dark:border-white/[0.1] rounded-full hover:bg-stone-200/70 dark:hover:bg-white/[0.1] cursor-pointer"
                >
                  {useVisibleCaptcha
                    ? 'Switch to automatic reCAPTCHA'
                    : 'OTP not sending? Show "I\'m not a robot" checkbox'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifySms} className="space-y-4">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 bg-stone-100 dark:bg-[#0B1017] px-3.5 py-2.5 rounded-2xl">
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
                    className="px-3 py-1 rounded-full bg-white dark:bg-white/[0.08] border border-stone-200 dark:border-white/[0.12] text-[#059669] dark:text-[#10B981] font-semibold cursor-pointer"
                  >
                    Change
                  </button>
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Enter 6-Digit Verification Code
                  </label>
                  <OtpDigitBoxes value={otpCode} onChange={setOtpCode} disabled={busy} />
                </div>
                <button
                  type="submit"
                  disabled={busy || otpCode.length < 6}
                  className="w-full min-h-[48px] py-3 px-5 text-sm font-semibold text-white dark:text-[#04140E] bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] disabled:opacity-50 rounded-full active:scale-[0.98] transition-all cursor-pointer"
                >
                  {busy ? 'Verifying...' : 'Verify & Sign In'}
                </button>
                <button
                  type="button"
                  disabled={busy || cooldown > 0}
                  onClick={sendSmsCode}
                  className="w-full min-h-[42px] px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-stone-100 dark:bg-white/[0.06] border border-stone-200/80 dark:border-white/[0.1] rounded-full disabled:opacity-50 cursor-pointer"
                >
                  {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend SMS OTP'}
                </button>
              </form>
            )}
          </div>
        )}

        {tab === 'whatsapp' && (
          <div className="space-y-4">
            {!firebaseServices.functionsBaseUrl && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                WhatsApp Cloud API requires <code className="font-mono">VITE_FUNCTIONS_BASE_URL</code> and Meta Cloud API secrets configured in Cloud Functions. Use Google, Email, or SMS OTP if your Functions URL is not deployed yet.
              </div>
            )}
            {!waSent ? (
              <form onSubmit={handleSendWhatsApp} className="space-y-4">
                {renderCountryPhoneInput('WhatsApp Mobile Number')}
                <button
                  type="submit"
                  disabled={
                    busy ||
                    cooldown > 0 ||
                    !isValidE164(formattedE164) ||
                    !firebaseServices.functionsBaseUrl
                  }
                  className="w-full min-h-[48px] py-3 px-5 text-sm font-semibold text-white dark:text-[#04140E] bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] disabled:opacity-50 rounded-full active:scale-[0.98] transition-all cursor-pointer"
                >
                  {cooldown > 0
                    ? `Resend in ${cooldown}s`
                    : busy
                      ? 'Sending WhatsApp OTP...'
                      : 'Send 6-Digit WhatsApp OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyWhatsApp} className="space-y-4">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 bg-stone-100 dark:bg-[#0B1017] px-3.5 py-2.5 rounded-2xl">
                  <span>
                    WhatsApp OTP sent to <strong className="font-mono">{sentToPhone}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setWaSent(false);
                      setOtpCode('');
                      setError(null);
                      setNotice(null);
                    }}
                    className="px-3 py-1 rounded-full bg-white dark:bg-white/[0.08] border border-stone-200 dark:border-white/[0.12] text-[#059669] dark:text-[#10B981] font-semibold cursor-pointer"
                  >
                    Change
                  </button>
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Enter 6-Digit WhatsApp Code
                  </label>
                  <OtpDigitBoxes value={otpCode} onChange={setOtpCode} disabled={busy} />
                </div>
                <button
                  type="submit"
                  disabled={busy || otpCode.length < 6}
                  className="w-full min-h-[48px] py-3 px-5 text-sm font-semibold text-white dark:text-[#04140E] bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] disabled:opacity-50 rounded-full active:scale-[0.98] transition-all cursor-pointer"
                >
                  {busy ? 'Verifying...' : 'Verify WhatsApp & Sign In'}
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
    );

    if (isApk) {
      return (
        <div className="py-2 space-y-4">
          <div className="bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] rounded-2xl p-5 field-card space-y-5">
            <div className="flex items-center gap-3.5 pb-4 border-b border-stone-200/80 dark:border-white/[0.08]">
              <img
                src={trophyEmblemUrl}
                alt="REHAN CRICKET LIVE"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-xl object-cover shrink-0 border border-stone-200/80 dark:border-white/[0.12]"
              />
              <div className="min-w-0">
                <p className="text-sm font-display font-bold tracking-wide text-amber-600 dark:text-amber-400">
                  REHAN CRICKET LIVE
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Tournament, Scorer &amp; Broadcast Access
                </p>
              </div>
            </div>
            {authFormCard}
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-4xl mx-auto py-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.09] rounded-2xl overflow-hidden desk-panel">
          {/* Stadium Showcase Left Rail */}
          <div className="relative overflow-hidden lg:col-span-5 bg-[#06120F] text-white p-7 flex flex-col justify-between gap-6">
            <img
              src={stadiumBackdropUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none select-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-[#051410]/92 via-[#091F18]/84 to-[#060C11]/95 pointer-events-none"
            />
            <div className="relative z-10 space-y-4">
              <img
                src={trophyEmblemUrl}
                alt="REHAN CRICKET LIVE Emblem"
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-xl object-cover border border-white/15"
              />
              <div className="space-y-2">
                <p className="text-xs font-semibold text-amber-400">REHAN CRICKET LIVE</p>
                <h2 className="text-3xl font-display font-bold tracking-wide leading-tight">
                  Match Scoring, Auction &amp; OBS Broadcast Control
                </h2>
                <p className="text-xs text-slate-200 leading-relaxed">
                  Role-protected operator access with server-verified bids, real-time score synchronization, and custom broadcast overlays.
                </p>
              </div>
            </div>
            <div className="relative z-10 pt-4 border-t border-white/15 text-[11px] text-slate-300 space-y-1">
              <p>Supported Sign-In Methods</p>
              <p className="text-emerald-300 font-medium">
                Google · Email &amp; Password · SMS OTP · WhatsApp OTP
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8">{authFormCard}</div>
        </div>
      </div>
    );
  }

  // Account suspended check
  if (profile?.status === 'suspended') {
    return (
      <div className="max-w-lg mx-auto py-12">
        <div className="bg-white dark:bg-[#111822] border border-red-200 dark:border-red-900 rounded-2xl p-8 space-y-4 text-center">
          <h1 className="text-2xl font-display font-bold tracking-wide text-red-700 dark:text-red-300">
            Account Suspended
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This account ({profile.email || profile.phoneNumber}) has been suspended by a Super
            Admin.
          </p>
          <button
            type="button"
            onClick={signOut}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#04140E] rounded-full cursor-pointer"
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

    const handleCopyUid = () => {
      navigator.clipboard?.writeText(firebaseUser.uid).catch(() => {});
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 1800);
    };

    return (
      <div className="max-w-xl mx-auto py-8 space-y-6">
        <div className="bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.1] rounded-2xl p-6 sm:p-8 space-y-5 desk-panel">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Role Authorization Required</span>
            </div>
            <h1 className="text-3xl font-display font-bold tracking-wide text-slate-900 dark:text-white">
              Access Pending Role Assignment
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              You are signed in as <strong>{profile?.email || profile?.phoneNumber}</strong> with
              current role{' '}
              <code className="font-mono font-semibold">{profile?.role || 'viewer'}</code>. For
              security, new accounts never receive administrator privileges automatically.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-stone-50 dark:bg-[#0B1017] border border-stone-200/80 dark:border-white/[0.08] space-y-3 text-xs">
            <div className="min-w-0 space-y-1">
              <p className="text-slate-500 dark:text-slate-400">
                Your Firebase UID (share with Super Admin):
              </p>
              <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 break-all select-all">
                {firebaseUser.uid}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyUid}
              className="w-full min-h-[42px] px-4 py-2 inline-flex items-center justify-center gap-1.5 rounded-full bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.1] text-xs font-semibold text-[#059669] dark:text-[#10B981] cursor-pointer"
            >
              {copiedUid ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUid ? 'Copied' : 'Copy UID'}</span>
            </button>
          </div>

          {firebaseServices.functionsBaseUrl && (
            <form
              onSubmit={handleBootstrap}
              className="pt-4 border-t border-stone-200/80 dark:border-white/[0.08] space-y-3"
            >
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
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
              <div className="space-y-2.5">
                <div className="relative">
                  <input
                    required
                    type={showSetupSecret ? 'text' : 'password'}
                    value={setupSecret}
                    onChange={(e) => setSetupSecret(e.target.value)}
                    placeholder="Enter server bootstrap secret"
                    className="w-full min-h-[44px] px-3.5 py-2 pr-10 text-sm bg-stone-50 dark:bg-[#0B1017] border border-stone-200 dark:border-white/[0.1] rounded-xl"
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
                  className="w-full min-h-[46px] px-5 py-2.5 text-xs font-semibold text-white dark:text-[#04140E] bg-[#059669] dark:bg-[#10B981] hover:opacity-90 rounded-full whitespace-nowrap cursor-pointer"
                >
                  Claim Role
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-4 border-t border-stone-200/80 dark:border-white/[0.08]">
            <button
              type="button"
              onClick={refreshProfile}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 dark:text-white border border-stone-200 dark:border-white/[0.15] rounded-full hover:bg-stone-50 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Re-check Role
            </button>
            <button
              type="button"
              onClick={signOut}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-full hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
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
