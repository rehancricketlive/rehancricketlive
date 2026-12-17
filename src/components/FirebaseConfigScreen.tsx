import { useState } from 'react';
import { Copy, Check, ExternalLink, ShieldAlert } from 'lucide-react';
import {
  DEFAULT_DATABASE_URL,
  EXPECTED_PROJECT_ID,
  firebaseServices,
} from '../services/firebase';

const ENV_TEMPLATE = `VITE_FIREBASE_API_KEY=your_web_api_key
VITE_FIREBASE_AUTH_DOMAIN=${EXPECTED_PROJECT_ID}.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=${EXPECTED_PROJECT_ID}
VITE_FIREBASE_STORAGE_BUCKET=${EXPECTED_PROJECT_ID}.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
VITE_FIREBASE_APP_ID=your_web_app_id
VITE_FIREBASE_DATABASE_URL=${DEFAULT_DATABASE_URL}`;

export function FirebaseConfigScreen() {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(ENV_TEMPLATE).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto py-8 sm:py-12 space-y-6">
      <section className="bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] rounded-2xl overflow-hidden desk-panel">
        <div className="bg-[#06120F] text-white px-6 sm:px-8 py-6 flex flex-wrap items-start justify-between gap-4 border-b border-emerald-500/20">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-amber-400">
              Firebase Configuration Required · Project: {EXPECTED_PROJECT_ID}
            </p>
            <h1 className="text-3xl font-display font-bold tracking-wide">
              Connect Your Existing Firebase Project
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              REHAN CRICKET LIVE runs exclusively on real Firebase Authentication, Realtime
              Database, and Storage. Add your web app environment variables to activate live
              synchronization, authentication, and auction operations.
            </p>
          </div>
          <ShieldAlert className="w-8 h-8 text-amber-400 shrink-0" />
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {firebaseServices.initError && (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-800 dark:text-red-200">
              Initialization error: {firebaseServices.initError}
            </div>
          )}

          {firebaseServices.missingVars.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Missing Environment Variables ({firebaseServices.missingVars.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {firebaseServices.missingVars.map((key) => (
                  <div
                    key={key}
                    className="px-3.5 py-2 rounded-lg bg-stone-50 dark:bg-[#0B1017] border border-stone-200/80 dark:border-white/[0.08] font-mono text-xs text-slate-900 dark:text-slate-200"
                  >
                    {key}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Target Realtime Database &amp; .env Template
              </h2>
              <button
                type="button"
                onClick={handleCopy}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#059669] dark:text-[#10B981] bg-emerald-50 dark:bg-emerald-500/15 rounded-full hover:opacity-90 transition-opacity cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Template'}
              </button>
            </div>
            <pre className="p-4 rounded-xl bg-[#060C11] text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
              {ENV_TEMPLATE}
            </pre>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-stone-200/80 dark:border-white/[0.08] text-sm">
            <div className="space-y-2">
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Where to find these values
              </h3>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
                <li>Open Firebase Console and select <strong>{EXPECTED_PROJECT_ID}</strong>.</li>
                <li>Go to <strong>Project Settings → General → Your apps</strong>.</li>
                <li>Select your Web App (or register a new Web App inside the same project).</li>
                <li>Copy each value from <code className="font-mono">firebaseConfig</code> into AI Studio Secrets or local <code className="font-mono">.env</code>.</li>
                <li>For GitHub Pages &amp; Android APK builds, add the same keys under <strong>GitHub → Settings → Secrets → Actions</strong>.</li>
              </ol>
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Included Project Files Ready to Deploy
              </h3>
              <ul className="space-y-1.5 text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
                <li><code className="font-mono text-[#059669] dark:text-[#10B981]">database.rules.json</code> — Role-based Realtime Database rules</li>
                <li><code className="font-mono text-[#059669] dark:text-[#10B981]">storage.rules</code> — Image validation &amp; admin upload rules</li>
                <li><code className="font-mono text-[#059669] dark:text-[#10B981]">functions/src/index.ts</code> — Atomic bidding, bootstrap &amp; WhatsApp OTP API</li>
                <li><code className="font-mono text-[#059669] dark:text-[#10B981]">docs/FIREBASE_SETUP_GUIDE.md</code> — Complete step-by-step setup</li>
                <li><code className="font-mono text-[#059669] dark:text-[#10B981]">docs/DATABASE_SCHEMA.md</code> — Multi-tournament RTDB schema</li>
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-stone-200/80 dark:border-white/[0.08] text-xs text-slate-500 dark:text-slate-400">
            <span>
              Database region: <strong className="text-slate-900 dark:text-slate-200">asia-southeast1 (Singapore)</strong> · No existing data was modified.
            </span>
            <a
              href={`https://console.firebase.google.com/project/${EXPECTED_PROJECT_ID}/settings/general`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#059669] dark:text-[#10B981] hover:underline"
            >
              Open Firebase Console
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
