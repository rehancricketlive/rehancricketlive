import { useEffect, useState } from 'react';
import { Copy, Check, ExternalLink, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTournamentData } from '../hooks/useTournamentData';
import { updateBroadcastConfig, uploadImageAsset } from '../services/auctionService';
import type { BroadcastScene, BroadcastTheme } from '../types/auction';
import { BroadcastOverlayView } from './BroadcastOverlayView';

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
  const { profile, isAuctionAdmin } = useAuth();
  const data = useTournamentData();

  const [lowerTitle, setLowerTitle] = useState('');
  const [lowerSubtitle, setLowerSubtitle] = useState('');
  const [annHeadline, setAnnHeadline] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [breakMsg, setBreakMsg] = useState('');
  const [bgUrl, setBgUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const t = data.activeTournament;
  const cfg = data.broadcast;

  useEffect(() => {
    if (!cfg) return;
    setLowerTitle(cfg.lowerThirdTitle ?? '');
    setLowerSubtitle(cfg.lowerThirdSubtitle ?? '');
    setAnnHeadline(cfg.announcementHeadline ?? '');
    setAnnBody(cfg.announcementBody ?? '');
    setBreakMsg(cfg.breakMessage ?? '');
    setBgUrl(cfg.customBackgroundUrl ?? '');
  }, [cfg]);

  if (!isAuctionAdmin) {
    return (
      <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-600 dark:text-slate-300">
        Broadcast control studio is restricted to Super Admin and Auction Admin accounts.
      </div>
    );
  }

  if (!t || !profile) {
    return (
      <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
        Create a tournament in the Admin Dashboard to activate Broadcast Studio.
      </div>
    );
  }

  const overlayUrl = `${window.location.origin}${window.location.pathname}#/overlay?tournament=${encodeURIComponent(t.id)}${cfg?.chromaKeyEnabled ? '&chroma=1' : ''}`;

  const pushPatch = async (patch: Parameters<typeof updateBroadcastConfig>[2], message?: string) => {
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
    navigator.clipboard?.writeText(overlayUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleBgUpload = async (file: File) => {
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#C69320] dark:text-[#E5B84B] font-semibold">
            Private Control Room · {t.name}
          </p>
          <h1 className="text-2xl font-display font-bold text-[#0B1F3A] dark:text-white">
            Broadcast Control Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.tournaments.length > 1 && (
            <select
              value={t.id}
              onChange={(e) => data.setSelectedTournamentId(e.target.value)}
              className="px-3 py-2 text-xs bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {data.tournaments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg hover:border-[#1D4ED8] cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'OBS URL Copied' : 'Copy OBS Overlay URL'}
          </button>
          <a
            href={overlayUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
          >
            Open Overlay
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 rounded-lg bg-[#EBF3FC] dark:bg-[#132C4E] text-xs font-medium text-[#0B1F3A] dark:text-slate-100">
          {statusMsg}
        </div>
      )}

      {/* Live 16:9 Preview */}
      <BroadcastOverlayView tournamentId={t.id} previewMode />

      {/* Control Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">Scene Switcher</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SCENES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => pushPatch({ scene: s.id }, `Switched to ${s.label}`)}
                className={`px-3 py-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  (cfg?.scene ?? 'full_auction') === s.id
                    ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                    : 'bg-[#F4F7FB] dark:bg-[#081222] border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <h3 className="text-xs font-semibold text-slate-500">Overlay Theme</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {THEMES.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => pushPatch({ theme: th.id }, `Theme set to ${th.label}`)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    (cfg?.theme ?? 'royal_gold') === th.id
                      ? 'bg-[#0B1F3A] dark:bg-[#E5B84B] text-white dark:text-[#0B1F3A] border-transparent'
                      : 'border-slate-200 dark:border-slate-700'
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

        <section className="lg:col-span-6 bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
            Editable Graphics &amp; Custom Text
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Lower Third Title</span>
              <input
                type="text"
                value={lowerTitle}
                onChange={(e) => setLowerTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Lower Third Subtitle</span>
              <input
                type="text"
                value={lowerSubtitle}
                onChange={(e) => setLowerSubtitle(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Announcement Headline</span>
              <input
                type="text"
                value={annHeadline}
                onChange={(e) => setAnnHeadline(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Break Screen Message</span>
              <input
                type="text"
                value={breakMsg}
                onChange={(e) => setBreakMsg(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300 sm:col-span-2">
              <span>Announcement Body</span>
              <input
                type="text"
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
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
                  className="flex-1 px-3 py-2 text-xs bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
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

          <div className="flex justify-end">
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
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
            >
              Push Graphics Live
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
