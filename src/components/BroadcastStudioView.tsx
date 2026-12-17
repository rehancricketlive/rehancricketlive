import { useEffect, useState } from 'react';
import { Copy, Check, ExternalLink, Gavel, Lock, Radio, Trophy, Upload, X } from 'lucide-react';
import { usePlatformStyle } from '../context/PlatformStyleContext';
import { useAuth } from '../context/AuthContext';
import { useTournamentData } from '../hooks/useTournamentData';
import { updateBroadcastConfig, uploadImageAsset } from '../services/auctionService';
import type { BroadcastScene, BroadcastTheme } from '../types/auction';
import { AuthGate } from './AuthGate';
import { BroadcastOverlayView } from './BroadcastOverlayView';
import { CricketControlPanel } from './CricketControlPanel';
import { CricketOverlayView } from './CricketOverlayView';

const SCENES: Array<{ id: BroadcastScene; label: string }> = [
  { id: 'full_auction', label: 'Full Auction' },
  { id: 'player_intro', label: 'Player Intro' },
  { id: 'live_bidding', label: 'Live Lower-Third' },
  { id: 'sold', label: 'SOLD Card' },
  { id: 'unsold', label: 'UNSOLD Card' },
  { id: 'team_info', label: 'Team Spotlight' },
  { id: 'auction_break', label: 'Auction Break' },
  { id: 'announcement', label: 'Announcement' },
];

const THEMES: Array<{ id: BroadcastTheme; label: string }> = [
  { id: 'royal_gold', label: 'Royal & Gold' },
  { id: 'navy_studio', label: 'Navy Studio' },
  { id: 'arctic_light', label: 'Arctic Light' },
  { id: 'emerald_pitch', label: 'Emerald Pitch' },
];

export function BroadcastStudioView() {
  const { uiMode } = usePlatformStyle();
  const isApk = uiMode === 'apk';
  const { profile, isAuctionAdmin } = useAuth();
  const data = useTournamentData();

  const [studioMode, setStudioMode] = useState<'cricket' | 'auction'>('cricket');
  const [lowerTitle, setLowerTitle] = useState('');
  const [lowerSubtitle, setLowerSubtitle] = useState('');
  const [annHeadline, setAnnHeadline] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [breakMsg, setBreakMsg] = useState('');
  const [bgUrl, setBgUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedCricketKey, setCopiedCricketKey] = useState<string | null>(null);
  const [previewTheme, setPreviewTheme] = useState<BroadcastTheme>('royal_gold');
  const [showSignInSheet, setShowSignInSheet] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const t = data.activeTournament;
  const cfg = data.broadcast;
  const canControl = Boolean(isAuctionAdmin && profile);

  useEffect(() => {
    if (!cfg) return;
    setLowerTitle(cfg.lowerThirdTitle ?? '');
    setLowerSubtitle(cfg.lowerThirdSubtitle ?? '');
    setAnnHeadline(cfg.announcementHeadline ?? '');
    setAnnBody(cfg.announcementBody ?? '');
    setBreakMsg(cfg.breakMessage ?? '');
    setBgUrl(cfg.customBackgroundUrl ?? '');
  }, [cfg]);

  useEffect(() => {
    if (canControl && showSignInSheet) {
      setShowSignInSheet(false);
    }
  }, [canControl, showSignInSheet]);

  const matchId = t?.id || 'live-main';
  const cricketBaseUrl = `${window.location.origin}${window.location.pathname}#/cricket-overlay?match=${encodeURIComponent(matchId)}&theme=${previewTheme}`;
  const cricketTransparentUrl = `${cricketBaseUrl}&transparent=1`;
  const cricketChromaUrl = `${cricketBaseUrl}&chroma=1`;

  const overlayUrl = t
    ? `${window.location.origin}${window.location.pathname}#/overlay?mode=auction&tournament=${encodeURIComponent(t.id)}${cfg?.chromaKeyEnabled ? '&chroma=1' : ''}`
    : `${window.location.origin}${window.location.pathname}#/overlay?mode=auction`;

  const pushPatch = async (patch: Parameters<typeof updateBroadcastConfig>[2], message?: string) => {
    if (!t || !profile) return;
    try {
      await updateBroadcastConfig(profile, t.id, patch);
      if (message) {
        setStatusMsg(message);
        window.setTimeout(() => setStatusMsg(null), 2500);
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleCopyUrl = () => {
    if (!overlayUrl) return;
    navigator.clipboard?.writeText(overlayUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyCricket = (key: string, url: string) => {
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedCricketKey(key);
    window.setTimeout(() => setCopiedCricketKey(null), 1800);
  };

  const handleBgUpload = async (file: File) => {
    if (!t) return;
    setUploading(true);
    try {
      const url = await uploadImageAsset('broadcast', t.id, file);
      setBgUrl(url);
      await pushPatch({ customBackgroundUrl: url }, 'Background uploaded & synced.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#059669] dark:text-[#10B981] font-semibold">
            Broadcast Control Room · {t ? t.name : 'REHAN CRICKET LIVE'}
          </p>
          {!isApk && (
            <h1 className="text-3xl sm:text-4xl leading-tight font-display font-extrabold tracking-wide text-slate-900 dark:text-white">
              Cricket &amp; Auction Studio
            </h1>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
          <div className="w-full sm:w-auto grid grid-cols-2 p-1 rounded-full bg-stone-200/80 dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] gap-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setStudioMode('cricket')}
              className={`w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-full transition-all whitespace-nowrap cursor-pointer ${
                studioMode === 'cricket'
                  ? 'bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#04140E]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              Cricket Overlay
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('auction')}
              className={`w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-full transition-all whitespace-nowrap cursor-pointer ${
                studioMode === 'auction'
                  ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Gavel className="w-3.5 h-3.5" />
              Auction Overlay
            </button>
          </div>

          {data.tournaments.length > 1 && t && (
            <select
              value={t.id}
              onChange={(e) => data.setSelectedTournamentId(e.target.value)}
              className="w-full sm:w-auto min-h-[42px] px-4 py-2 text-xs font-medium bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.1] rounded-full"
            >
              {data.tournaments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {!canControl && (
        <div
          className={`bg-white dark:bg-[#111822] border border-emerald-500/30 p-4 sm:p-5 space-y-3 ${
            isApk ? 'rounded-2xl field-card' : 'rounded-xl desk-panel'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-[#059669] dark:text-[#10B981] flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Broadcast Studio Preview Mode
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Copy OBS / PRISM Browser Source URLs and preview live overlays below. Sign in as a
                Broadcast Operator or Admin to push live scores and scene switches.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowSignInSheet(true)}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white dark:text-[#04140E] bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] rounded-full active:scale-95 transition-transform whitespace-nowrap cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Sign In to Control Live</span>
          </button>
        </div>
      )}

      {studioMode === 'cricket' ? (
        canControl && profile ? (
          <CricketControlPanel
            matchId={matchId}
            defaultSeries={t?.name || 'REHAN CRICKET LIVE'}
            profile={profile}
            auctionTeams={data.teams}
            auctionPlayers={data.players}
          />
        ) : (
          <div className="space-y-5">
            <section
              className={`bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] p-4 sm:p-5 space-y-4 ${
                isApk ? 'rounded-2xl field-card' : 'rounded-xl desk-panel'
              }`}
            >
              <div className="space-y-3">
                <div>
                  <h2 className="text-base font-display font-bold tracking-wide text-slate-900 dark:text-white">
                    Live Cricket Broadcast Feed (16:9)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Preview themes and copy your OBS Studio / PRISM Live Browser Source link.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyCricket('std', cricketBaseUrl)}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-stone-100 dark:bg-[#0B1017] border border-stone-200/70 dark:border-white/[0.08] rounded-full cursor-pointer"
                  >
                    {copiedCricketKey === 'std' ? (
                      <Check className="w-3.5 h-3.5 text-[#059669] dark:text-[#10B981]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCricketKey === 'std' ? 'Copied' : 'OBS Standard'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyCricket('tr', cricketTransparentUrl)}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-stone-100 dark:bg-[#0B1017] border border-stone-200/70 dark:border-white/[0.08] rounded-full cursor-pointer"
                  >
                    {copiedCricketKey === 'tr' ? (
                      <Check className="w-3.5 h-3.5 text-[#059669] dark:text-[#10B981]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCricketKey === 'tr' ? 'Copied' : 'Transparent'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyCricket('ch', cricketChromaUrl)}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-stone-100 dark:bg-[#0B1017] border border-stone-200/70 dark:border-white/[0.08] rounded-full cursor-pointer"
                  >
                    {copiedCricketKey === 'ch' ? (
                      <Check className="w-3.5 h-3.5 text-[#059669] dark:text-[#10B981]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCricketKey === 'ch' ? 'Copied' : 'Chroma'}</span>
                  </button>
                  <a
                    href={cricketBaseUrl}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white dark:text-[#04140E] bg-[#059669] dark:bg-[#10B981] rounded-full"
                  >
                    <span>Open TV Overlay</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <CricketOverlayView matchId={matchId} themeOverride={previewTheme} previewMode />

              <div className="pt-2 border-t border-stone-200/80 dark:border-white/[0.08]">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setPreviewTheme(th.id)}
                      className={`w-full min-h-[42px] px-3 py-2 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                        previewTheme === th.id
                          ? 'bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#04140E]'
                          : 'bg-stone-100 dark:bg-[#0B1017] text-slate-900 dark:text-white'
                      }`}
                    >
                      {th.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )
      ) : !t ? (
        <div className="bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] rounded-2xl p-8 text-center text-sm text-slate-400">
          Create a tournament in the <strong>Admin</strong> drawer to activate the Auction Overlay.
          (Cricket Live Match Overlay works immediately without a tournament!)
        </div>
      ) : !canControl ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.1] rounded-full cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#059669] dark:text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'OBS URL Copied' : 'Copy Auction OBS URL'}
            </button>
            <a
              href={overlayUrl}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white dark:text-[#04140E] bg-[#059669] dark:bg-[#10B981] rounded-full"
            >
              Open Overlay
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          <BroadcastOverlayView tournamentId={t.id} previewMode />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.1] rounded-full hover:border-[#059669] dark:hover:border-[#10B981] cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#059669] dark:text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'OBS URL Copied' : 'Copy OBS Overlay URL'}
            </button>
            <a
              href={overlayUrl}
              target="_blank"
              rel="noreferrer"
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white dark:text-[#04140E] bg-[#059669] dark:bg-[#10B981] hover:opacity-90 rounded-full"
            >
              Open Overlay
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

      {statusMsg && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-xs font-medium text-emerald-900 dark:text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* Live 16:9 Preview */}
      <BroadcastOverlayView tournamentId={t.id} previewMode />

      {/* Control Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section
          className={`lg:col-span-6 bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] p-5 space-y-4 ${
            isApk ? 'rounded-2xl field-card' : 'rounded-xl desk-panel'
          }`}
        >
          <h2 className="text-base font-display font-bold tracking-wide text-slate-900 dark:text-white">
            Scene Switcher
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SCENES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => pushPatch({ scene: s.id }, `Switched to ${s.label}`)}
                className={`w-full min-h-[42px] px-3 py-2 text-xs font-medium rounded-full border transition-all active:scale-95 cursor-pointer ${
                  (cfg?.scene ?? 'full_auction') === s.id
                    ? 'bg-[#059669] dark:bg-[#10B981] border-transparent text-white dark:text-[#04140E] font-semibold'
                    : 'bg-stone-100 dark:bg-[#0B1017] border-transparent hover:border-[#059669] dark:hover:border-[#10B981]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-stone-200/80 dark:border-white/[0.08] space-y-2">
            <h3 className="text-xs font-semibold text-slate-400">Overlay Theme</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {THEMES.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => pushPatch({ theme: th.id }, `Theme set to ${th.label}`)}
                  className={`w-full min-h-[42px] px-3 py-2 text-xs font-medium rounded-full border transition-all active:scale-95 cursor-pointer ${
                    (cfg?.theme ?? 'royal_gold') === th.id
                      ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold border-transparent'
                      : 'bg-stone-100 dark:bg-[#0B1017] border-transparent'
                  }`}
                >
                  {th.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-4 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(cfg?.showLowerThird)}
                onChange={(e) => pushPatch({ showLowerThird: e.target.checked })}
              />
              <span>Show Lower Third</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(cfg?.showSponsorBanner)}
                onChange={(e) => pushPatch({ showSponsorBanner: e.target.checked })}
              />
              <span>Show Sponsor Banner</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(cfg?.chromaKeyEnabled)}
                onChange={(e) => pushPatch({ chromaKeyEnabled: e.target.checked })}
              />
              <span>Chroma Green (#00B140)</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Featured Team (Team Scene)</span>
              <select
                value={cfg?.featuredTeamId ?? ''}
                onChange={(e) => pushPatch({ featuredTeamId: e.target.value || null })}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="">Auto (First team)</option>
                {data.teams.map((tm) => (
                  <option key={tm.id} value={tm.id}>
                    {tm.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Active Sponsor</span>
              <select
                value={cfg?.activeSponsorId ?? ''}
                onChange={(e) => pushPatch({ activeSponsorId: e.target.value || null })}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="">Auto (First active)</option>
                {data.sponsors.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section
          className={`lg:col-span-6 bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] p-5 space-y-4 ${
            isApk ? 'rounded-2xl field-card' : 'rounded-xl desk-panel'
          }`}
        >
          <h2 className="text-base font-display font-bold tracking-wide text-slate-900 dark:text-white">
            Editable Graphics &amp; Custom Text
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Lower Third Title</span>
              <input
                type="text"
                value={lowerTitle}
                onChange={(e) => setLowerTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-[#0B1017] border border-stone-200 dark:border-white/[0.1] rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Lower Third Subtitle</span>
              <input
                type="text"
                value={lowerSubtitle}
                onChange={(e) => setLowerSubtitle(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-[#0B1017] border border-stone-200 dark:border-white/[0.1] rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Announcement Headline</span>
              <input
                type="text"
                value={annHeadline}
                onChange={(e) => setAnnHeadline(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-[#0B1017] border border-stone-200 dark:border-white/[0.1] rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Break Screen Message</span>
              <input
                type="text"
                value={breakMsg}
                onChange={(e) => setBreakMsg(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-[#0B1017] border border-stone-200 dark:border-white/[0.1] rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300 sm:col-span-2">
              <span>Announcement Body</span>
              <input
                type="text"
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-[#0B1017] border border-stone-200 dark:border-white/[0.1] rounded-lg"
              />
            </label>
            <div className="sm:col-span-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Custom Background URL (or upload to Firebase Storage)</span>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={bgUrl}
                  onChange={(e) => setBgUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 px-3 py-2 text-xs bg-stone-50 dark:bg-[#0B1017] border border-stone-200 dark:border-white/[0.1] rounded-lg"
                />
                <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold border border-stone-200 dark:border-white/[0.15] rounded-full cursor-pointer hover:bg-stone-50 dark:hover:bg-white/[0.06]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Upload'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleBgUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              pushPatch(
                {
                  lowerThirdTitle: lowerTitle,
                  lowerThirdSubtitle: lowerSubtitle,
                  announcementHeadline: annHeadline,
                  announcementBody: annBody,
                  breakMessage: breakMsg,
                  customBackgroundUrl: bgUrl,
                },
                'Broadcast text graphics pushed live.'
              )
            }
            className="w-full min-h-[46px] px-5 py-2.5 text-xs font-semibold text-white dark:text-[#04140E] bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] rounded-full cursor-pointer"
          >
            Push Graphics Live
          </button>
        </section>
      </div>
        </>
      )}

      {/* Inline Operator Sign-In Sheet */}
      {showSignInSheet && !canControl && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowSignInSheet(false)}
        >
          <div
            className="ios-sheet-enter w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-[#F4F6F4] dark:bg-[#090D14] rounded-t-3xl sm:rounded-2xl p-4 sm:p-6 pb-safe border border-stone-200 dark:border-white/[0.1]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Broadcast Studio Authentication
              </span>
              <button
                type="button"
                aria-label="Close sign in"
                onClick={() => setShowSignInSheet(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-white dark:bg-[#111822] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <AuthGate title="Broadcast Operator Sign In">
              <div />
            </AuthGate>
          </div>
        </div>
      )}
    </div>
  );
}
