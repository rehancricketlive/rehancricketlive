import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Copy, ExternalLink, Radio, Share2, Tv, Wifi, WifiOff } from 'lucide-react';
import { usePlatformStyle } from '../context/PlatformStyleContext';
import { useTournamentData } from '../hooks/useTournamentData';
import { subscribeCricketMatch } from '../services/cricketService';
import { firebaseServices } from '../services/firebase';
import { formatCurrency, type BroadcastTheme } from '../types/auction';
import {
  calcEconomy,
  calcRunRate,
  calcStrikeRate,
  createDefaultCricketMatch,
  formatOvers,
  totalExtras,
  type CricketMatchState,
} from '../types/cricket';
import { CricketOverlayView } from './CricketOverlayView';
import { FirebaseConfigScreen } from './FirebaseConfigScreen';
import { SafeImage } from './SafeImage';
import stadiumBackdropUrl from '../assets/images/stadium_night_backdrop_1797479046703.jpg';

type MatchTab = 'live' | 'scorecard' | 'xi' | 'standings' | 'obs';

const OVERLAY_THEMES: Array<{ id: BroadcastTheme; label: string; desc: string }> = [
  { id: 'royal_gold', label: 'Royal & Gold', desc: 'Championship Gold' },
  { id: 'navy_studio', label: 'Navy Studio', desc: 'Broadcast Network Blue' },
  { id: 'arctic_light', label: 'Arctic Light', desc: 'Daylight Clean White' },
  { id: 'emerald_pitch', label: 'Emerald Pitch', desc: 'Turf Tournament Green' },
];

function ballStyle(token: string): string {
  const upper = token.toUpperCase();
  if (upper.startsWith('W') && upper !== 'WD' && !upper.startsWith('WD')) {
    return 'bg-red-600 text-white font-bold';
  }
  if (upper === '6') return 'bg-amber-500 text-slate-950 font-bold';
  if (upper === '4') return 'bg-[#059669] dark:bg-[#10B981] text-white dark:text-slate-950 font-bold';
  if (upper.includes('WD') || upper.includes('NB')) {
    return 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-400/40';
  }
  if (upper === '0' || upper === '·') {
    return 'bg-stone-200/80 dark:bg-white/[0.1] text-slate-500 dark:text-slate-400';
  }
  return 'bg-stone-200 dark:bg-white/[0.16] text-slate-900 dark:text-white font-semibold';
}

export function PublicMatchCenter({ embedded = false }: { embedded?: boolean }) {
  const [searchParams] = useSearchParams();
  const { uiMode } = usePlatformStyle();
  const isApk = uiMode === 'apk';
  const data = useTournamentData();
  const activeTournament = data.activeTournament;
  const matchId = searchParams.get('match') || activeTournament?.id || 'live-main';

  const [match, setMatch] = useState<CricketMatchState>(() =>
    createDefaultCricketMatch(matchId, activeTournament?.name || 'REHAN CRICKET LIVE')
  );
  const [tab, setTab] = useState<MatchTab>('live');
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedObs, setCopiedObs] = useState(false);
  const [previewTheme, setPreviewTheme] = useState<BroadcastTheme | null>(null);
  const [obsOutputMode, setObsOutputMode] = useState<'standard' | 'transparent' | 'chroma'>('transparent');

  useEffect(() => {
    if (!firebaseServices.configured) return;
    return subscribeCricketMatch(
      matchId,
      setMatch,
      undefined,
      activeTournament?.name || 'REHAN CRICKET LIVE'
    );
  }, [matchId, activeTournament?.name]);

  if (!firebaseServices.configured) {
    return <FirebaseConfigScreen />;
  }

  const crr = calcRunRate(match.battingTeam.runs, match.battingTeam.balls);
  const totalBallsAllowed = Math.max(1, match.totalOvers) * 6;
  const ballsRemaining = Math.max(0, totalBallsAllowed - match.battingTeam.balls);
  const runsNeeded =
    match.innings === 2 && match.target !== null
      ? Math.max(0, match.target - match.battingTeam.runs)
      : null;
  const rrr =
    runsNeeded !== null && ballsRemaining > 0
      ? ((runsNeeded / ballsRemaining) * 6).toFixed(2)
      : runsNeeded === 0
        ? '0.00'
        : null;
  const projectedScore = Math.round(
    match.battingTeam.balls > 0
      ? (match.battingTeam.runs / match.battingTeam.balls) * totalBallsAllowed
      : 0
  );
  const extrasTotal = totalExtras(match.extras);

  const shareUrl = `${window.location.origin}${window.location.pathname}#/match?match=${encodeURIComponent(matchId)}`;
  const activePreviewTheme = previewTheme ?? match.theme ?? 'royal_gold';
  const obsBrowserUrl = `${window.location.origin}${window.location.pathname}#/cricket-overlay?match=${encodeURIComponent(matchId)}&theme=${activePreviewTheme}${
    obsOutputMode === 'transparent'
      ? '&transparent=1'
      : obsOutputMode === 'chroma'
        ? '&chroma=1'
        : ''
  }`;

  const handleCopyObs = () => {
    navigator.clipboard?.writeText(obsBrowserUrl).catch(() => {});
    setCopiedObs(true);
    window.setTimeout(() => setCopiedObs(false), 2000);
  };

  const handleShare = async () => {
    const shareTitle = `${match.battingTeam.shortCode} vs ${match.bowlingTeam.shortCode} · ${match.seriesName}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: shareTitle, url: shareUrl });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 2000);
  };

  return (
    <div className="space-y-5">
      {!embedded && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-[#059669] dark:text-[#10B981]">
                Live Match Center
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{match.seriesName}</span>
              {match.venue && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{match.venue}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                {data.connected ? (
                  <>
                    <Wifi className="w-3 h-3 text-[#059669] dark:text-[#10B981]" />
                    <span>Real-time</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3 h-3 text-amber-500" />
                    <span>Reconnecting</span>
                  </>
                )}
              </span>
            </div>
            {!isApk && (
              <h1 className="text-3xl sm:text-4xl leading-tight font-display font-extrabold tracking-wide text-slate-900 dark:text-white truncate">
                {match.battingTeam.name} vs {match.bowlingTeam.name}
              </h1>
            )}
            {isApk && (
              <p className="text-lg font-display font-bold tracking-wide text-slate-900 dark:text-white truncate">
                {match.battingTeam.name} vs {match.bowlingTeam.name}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2 w-full sm:w-auto">
            {data.tournaments.length > 1 && (
              <select
                aria-label="Select tournament match"
                value={activeTournament?.id || ''}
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
            <Link
              to="/broadcast"
              className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] text-white dark:text-[#04140E] rounded-full active:scale-95 transition-transform whitespace-nowrap"
            >
              <Radio className="w-4 h-4" />
              <span>Live Scorer</span>
            </Link>
            <button
              type="button"
              onClick={handleShare}
              className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold bg-white dark:bg-[#111822] text-slate-900 dark:text-white border border-stone-200/80 dark:border-white/[0.1] rounded-full active:scale-95 transition-transform whitespace-nowrap cursor-pointer"
            >
              {copiedShare ? (
                <Check className="w-4 h-4 text-[#059669] dark:text-[#10B981]" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              <span>{copiedShare ? 'Link Copied' : 'Share Score'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Championship Stadium Scoreboard Hero */}
      <section
        className={`bg-white border border-stone-200/80 dark:border-white/[0.08] overflow-hidden ${
          isApk
            ? 'dark:bg-[#111822] rounded-2xl field-card'
            : 'dark:bg-[#111822] rounded-xl desk-panel'
        }`}
      >
        <div className="relative overflow-hidden bg-[#06120F] text-white px-5 sm:px-7 py-6 space-y-5">
          <img
            src={stadiumBackdropUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-35 pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#051410]/94 via-[#091F18]/82 to-[#060C11]/95 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#10B981]/80 via-[#F59E0B]/80 to-[#10B981]/80 pointer-events-none"
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
            <span className="font-semibold text-amber-400">
              {match.matchTitle} · {match.format} ({match.totalOvers} Ov) ·{' '}
              {match.innings === 1 ? '1st Innings' : '2nd Innings'}
              {match.powerplayActive ? ` · ${match.powerplayLabel || 'PP'}` : ''}
              {match.freeHit ? ' · FREE HIT' : ''}
            </span>
            {embedded && (
              <button
                type="button"
                onClick={handleShare}
                className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-full bg-white/14 hover:bg-white/22 backdrop-blur-md text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                {copiedShare ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span>{copiedShare ? 'Link Copied' : 'Share Score'}</span>
              </button>
            )}
          </div>

          <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-7 flex items-center gap-4 min-w-0">
              <SafeImage
                src={match.battingTeam.logoUrl}
                alt={match.battingTeam.name}
                fallbackText={match.battingTeam.shortCode}
                accentColor={match.battingTeam.color}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border border-white/15 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-300 truncate">
                  {match.battingTeam.name}
                </p>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-5xl sm:text-6xl font-display font-extrabold tabular-nums tracking-tight leading-none">
                    {match.battingTeam.runs}/{match.battingTeam.wickets}
                  </span>
                  <span className="text-base sm:text-lg font-mono text-slate-300 tabular-nums">
                    ({formatOvers(match.battingTeam.balls)}/{match.totalOvers} ov)
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-200">
                  {match.resultText
                    ? match.resultText
                    : runsNeeded !== null
                      ? `Target ${match.target} · Need ${runsNeeded} runs from ${ballsRemaining} balls`
                      : match.statusText || match.tossText}
                </p>
              </div>
            </div>

            <div className="md:col-span-5 grid grid-cols-3 gap-2.5 border-t md:border-t-0 md:border-l border-white/12 pt-4 md:pt-0 md:pl-6">
              <div className="bg-black/30 border border-white/10 rounded-xl px-3 py-2.5">
                <p className="text-[11px] text-slate-300">CRR</p>
                <p className="mt-0.5 text-xl font-mono font-bold tabular-nums text-white">{crr}</p>
              </div>
              <div className="bg-black/30 border border-white/10 rounded-xl px-3 py-2.5">
                <p className="text-[11px] text-slate-300">
                  {rrr !== null ? 'RRR' : 'Projected'}
                </p>
                <p className="mt-0.5 text-xl font-mono font-bold tabular-nums text-amber-400">
                  {rrr !== null ? rrr : projectedScore}
                </p>
              </div>
              <div className="bg-black/30 border border-white/10 rounded-xl px-3 py-2.5">
                <p className="text-[11px] text-slate-300">Partnership</p>
                <p className="mt-0.5 text-xl font-mono font-bold tabular-nums text-emerald-300">
                  {match.partnershipRuns}
                  <span className="text-xs text-slate-300">({match.partnershipBalls})</span>
                </p>
              </div>
            </div>
          </div>

          {match.firstInningsSummary && (
            <p className="relative z-10 text-xs text-slate-200 border-t border-white/10 pt-3">
              1st Innings: <strong className="text-white">{match.firstInningsSummary}</strong>
            </p>
          )}
        </div>

        {/* This Over Ball Tracker */}
        <div className="px-5 sm:px-7 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-stone-50/70 dark:bg-[#0D141C] border-t border-stone-200/80 dark:border-white/[0.08]">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              This Over
            </span>
            {match.thisOver.length === 0 ? (
              <span className="text-xs text-slate-400">Waiting for delivery...</span>
            ) : (
              <div className="flex items-center gap-1.5">
                {match.thisOver.map((b, idx) => (
                  <span
                    key={`${b}-${idx}`}
                    className={`min-w-[30px] h-[30px] px-1.5 rounded-full inline-flex items-center justify-center text-xs font-mono tabular-nums ${ballStyle(b)}`}
                  >
                    {b}
                  </span>
                ))}
              </div>
            )}
          </div>
          {match.lastWicket && (
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Last Wicket:{' '}
              <span className="text-slate-900 dark:text-white font-medium">{match.lastWicket}</span>
            </p>
          )}
        </div>
      </section>

      {/* Apple Segmented Capsule Tab Bar */}
      <div className="grid grid-cols-5 p-1 bg-black/[0.05] dark:bg-white/[0.07] rounded-full gap-1">
        {(
          [
            ['live', 'Live'],
            ['scorecard', 'Scorecard'],
            ['xi', 'Squads'],
            ['standings', 'Points'],
            ['obs', 'OBS'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`w-full min-h-[40px] px-2 py-2 text-[11px] sm:text-xs font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${
              tab === id
                ? 'bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#04140E] shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: LIVE BATTERS & BOWLER */}
      {tab === 'live' && (
        <div className={isApk ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 lg:grid-cols-12 gap-5'}>
          <section
            className={`${
              isApk
                ? 'rounded-2xl field-card'
                : 'lg:col-span-7 rounded-xl desk-panel'
            } bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] overflow-hidden`}
          >
            <div className="px-5 py-3.5 border-b border-stone-200/80 dark:border-white/[0.08] flex items-center justify-between">
              <h2 className="text-base font-display font-bold tracking-wide">Batters on Crease</h2>
              <span className="text-xs font-mono text-slate-400">R (B) · 4s · 6s · SR</span>
            </div>
            <div className="divide-y divide-stone-200/80 dark:divide-white/[0.08]">
              {[
                { b: match.striker, onStrike: true },
                { b: match.nonStriker, onStrike: false },
              ].map(({ b, onStrike }, idx) => (
                <div
                  key={`${b.name}-${idx}`}
                  className={`px-5 py-4 flex items-center justify-between gap-3 ${
                    onStrike ? 'bg-emerald-50/70 dark:bg-emerald-500/10' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {b.name || 'TBD'} {onStrike ? '*' : ''}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {onStrike ? 'On strike' : 'Non-striker'} · 4s: {b.fours} · 6s: {b.sixes}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                      {b.runs}
                      <span className="text-xs font-normal text-slate-400"> ({b.balls})</span>
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                      SR {calcStrikeRate(b.runs, b.balls)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className={isApk ? 'space-y-4' : 'lg:col-span-5 space-y-5'}>
            <div
              className={`bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] overflow-hidden ${
                isApk ? 'rounded-2xl field-card' : 'rounded-xl desk-panel'
              }`}
            >
              <div className="px-5 py-3.5 border-b border-stone-200/80 dark:border-white/[0.08] flex items-center justify-between">
                <h2 className="text-base font-display font-bold tracking-wide">Current Bowler</h2>
                <span className="text-xs font-mono text-slate-400">O-M-R-W</span>
              </div>
              <div className="px-5 py-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {match.bowler.name || 'TBD'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Econ {calcEconomy(match.bowler.runs, match.bowler.balls)}
                  </p>
                </div>
                <p className="font-mono text-base font-bold tabular-nums text-[#059669] dark:text-[#10B981] shrink-0">
                  {formatOvers(match.bowler.balls)}-{match.bowler.maidens}-{match.bowler.runs}-
                  {match.bowler.wickets}
                </p>
              </div>
            </div>

            {match.recentOvers.length > 0 && (
              <div
                className={`bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] p-5 space-y-2.5 ${
                  isApk ? 'rounded-2xl field-card' : 'rounded-xl desk-panel'
                }`}
              >
                <h2 className="text-base font-display font-bold tracking-wide">Recent Overs</h2>
                <div className="space-y-1.5 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {match.recentOvers.slice(-4).map((ov, i) => (
                    <p key={`${ov}-${i}`} className="truncate">
                      {ov}
                    </p>
                  ))}
                </div>
              </div>
            )}

            <div
              className={`bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] p-4 space-y-3 ${
                isApk ? 'rounded-2xl field-card' : 'rounded-xl desk-panel'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Live Stream Broadcast Overlay
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Open full-screen Apple TV+ style OBS / PRISM TV graphics
                </p>
              </div>
              <a
                href={`#/cricket-overlay?match=${encodeURIComponent(matchId)}`}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] text-white dark:text-[#04140E] rounded-full whitespace-nowrap"
              >
                <Tv className="w-4 h-4" />
                Open TV View
              </a>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: FULL BATTING & BOWLING SCORECARD */}
      {tab === 'scorecard' && (
        <div className="space-y-5">
          <section
            className={`bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] overflow-hidden ${
              isApk ? 'rounded-2xl field-card' : 'rounded-xl desk-panel'
            }`}
          >
            <div className="px-5 py-3.5 border-b border-stone-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-display font-bold tracking-wide">
                {match.battingTeam.name} Batting
              </h2>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                Extras {extrasTotal} (wd {match.extras.wd}, nb {match.extras.nb}, b {match.extras.b}, lb {match.extras.lb})
              </span>
            </div>
            {match.battingCard.length === 0 ? (
              <p className="p-8 text-xs text-slate-400 text-center">No batting entries yet.</p>
            ) : isApk ? (
              <ul className="divide-y divide-stone-200/80 dark:divide-white/[0.08]">
                {match.battingCard.map((row, idx) => (
                  <li key={`${row.name}-${idx}`} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {row.name}
                        {row.isNotOut ? ' *' : ''}
                      </p>
                      <p className="text-xs text-slate-400 truncate">{row.dismissal}</p>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <p className="text-sm font-bold">
                        {row.runs} <span className="text-xs font-normal text-slate-400">({row.balls})</span>
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {row.fours}×4 · {row.sixes}×6
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-stone-200/80 dark:border-white/[0.08] bg-stone-50 dark:bg-[#0D141C] text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-5">Batter</th>
                      <th className="py-2.5 px-4">Dismissal</th>
                      <th className="py-2.5 px-3 text-right">R</th>
                      <th className="py-2.5 px-3 text-right">B</th>
                      <th className="py-2.5 px-3 text-right">4s</th>
                      <th className="py-2.5 px-3 text-right">6s</th>
                      <th className="py-2.5 px-5 text-right">SR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200/80 dark:divide-white/[0.08]">
                    {match.battingCard.map((row, idx) => (
                      <tr key={`${row.name}-${idx}`}>
                        <td className="py-3 px-5 font-semibold">
                          {row.name}
                          {row.isNotOut ? ' *' : ''}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-400">{row.dismissal}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">{row.runs}</td>
                        <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{row.balls}</td>
                        <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{row.fours}</td>
                        <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{row.sixes}</td>
                        <td className="py-3 px-5 text-right font-mono text-xs text-slate-400 tabular-nums">
                          {calcStrikeRate(row.runs, row.balls)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {match.fallOfWickets.length > 0 && (
              <div className="px-5 py-3 border-t border-stone-200/80 dark:border-white/[0.08] text-xs text-slate-500 dark:text-slate-400">
                <strong className="text-slate-900 dark:text-white">Fall of Wickets:</strong>{' '}
                {match.fallOfWickets.join(' · ')}
              </div>
            )}
          </section>

          <section
            className={`bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] overflow-hidden ${
              isApk ? 'rounded-2xl field-card' : 'rounded-xl desk-panel'
            }`}
          >
            <div className="px-5 py-3.5 border-b border-stone-200/80 dark:border-white/[0.08]">
              <h2 className="text-base font-display font-bold tracking-wide">
                {match.bowlingTeam.name} Bowling
              </h2>
            </div>
            {match.bowlingCard.length === 0 ? (
              <p className="p-8 text-xs text-slate-400 text-center">No bowling entries yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-stone-200/80 dark:border-white/[0.08] bg-stone-50 dark:bg-[#0D141C] text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-5">Bowler</th>
                      <th className="py-2.5 px-3 text-right">O</th>
                      <th className="py-2.5 px-3 text-right">M</th>
                      <th className="py-2.5 px-3 text-right">R</th>
                      <th className="py-2.5 px-3 text-right">W</th>
                      <th className="py-2.5 px-5 text-right">Econ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200/80 dark:divide-white/[0.08]">
                    {match.bowlingCard.map((row, idx) => {
                      const parts = row.overs.split('.');
                      const totalBalls = (Number(parts[0]) || 0) * 6 + (Number(parts[1]) || 0);
                      return (
                        <tr key={`${row.name}-${idx}`}>
                          <td className="py-3 px-5 font-semibold">{row.name}</td>
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{row.overs}</td>
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{row.maidens}</td>
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{row.runs}</td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-[#059669] dark:text-[#10B981] tabular-nums">
                            {row.wickets}
                          </td>
                          <td className="py-3 px-5 text-right font-mono text-xs text-slate-400 tabular-nums">
                            {calcEconomy(row.runs, totalBalls)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: PLAYING XI */}
      {tab === 'xi' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[
            { team: match.battingTeam, players: match.playingXIBatting },
            { team: match.bowlingTeam, players: match.playingXIBowling },
          ].map(({ team, players }, idx) => (
            <section
              key={`${team.name}-${idx}`}
              className={`bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] overflow-hidden ${
                isApk ? 'rounded-2xl field-card' : 'rounded-xl desk-panel'
              }`}
            >
              <div className="px-5 py-3.5 border-b border-stone-200/80 dark:border-white/[0.08] flex items-center gap-3">
                <SafeImage
                  src={team.logoUrl}
                  alt={team.name}
                  fallbackText={team.shortCode}
                  accentColor={team.color}
                  className="w-8 h-8 rounded-lg"
                />
                <h2 className="text-base font-display font-bold tracking-wide">
                  {team.name} Playing XI
                </h2>
              </div>
              {players.length === 0 ? (
                <p className="p-8 text-xs text-slate-400 text-center">Lineup not announced yet.</p>
              ) : (
                <ol className="divide-y divide-stone-200/80 dark:divide-white/[0.08] text-sm">
                  {players.map((pName, i) => (
                    <li key={`${pName}-${i}`} className="px-5 py-3 flex items-center gap-3">
                      <span className="w-5 text-xs font-mono text-slate-400 tabular-nums">
                        {i + 1}.
                      </span>
                      <span className="font-medium">{pName}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          ))}
        </div>
      )}

      {/* TAB 4: TOURNAMENT STANDINGS & SQUAD PURSE */}
      {tab === 'standings' && (
        <section
          className={`bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] overflow-hidden ${
            isApk ? 'rounded-2xl field-card' : 'rounded-xl desk-panel'
          }`}
        >
          <div className="px-5 py-3.5 border-b border-stone-200/80 dark:border-white/[0.08] flex items-center justify-between">
            <h2 className="text-base font-display font-bold tracking-wide">
              {activeTournament ? `${activeTournament.name} Franchises` : 'Tournament Teams'}
            </h2>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {data.teams.length} teams
            </span>
          </div>
          {data.teams.length === 0 || !activeTournament ? (
            <p className="p-8 text-xs text-slate-400 text-center">
              No tournament franchises registered yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-stone-200/80 dark:border-white/[0.08] bg-stone-50 dark:bg-[#0D141C] text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5">Franchise</th>
                    <th className="py-2.5 px-3 text-right">Squad</th>
                    <th className="py-2.5 px-3 text-right">Spent</th>
                    <th className="py-2.5 px-5 text-right">Purse Left</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/80 dark:divide-white/[0.08]">
                  {data.teams.map((tm) => (
                    <tr key={tm.id}>
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2.5">
                          <SafeImage
                            src={tm.logoUrl}
                            alt={tm.name}
                            fallbackText={tm.shortCode}
                            accentColor={tm.color}
                            className="w-8 h-8 rounded-lg"
                          />
                          <span className="font-semibold">{tm.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                        {tm.totalPlayers}/{tm.maxSquadSize}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-slate-400 tabular-nums">
                        {formatCurrency(
                          tm.totalSpent,
                          activeTournament.rules.currency,
                          activeTournament.rules.currencyUnitLabel
                        )}
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-xs font-semibold text-[#059669] dark:text-[#10B981] tabular-nums">
                        {formatCurrency(
                          tm.remainingPurse,
                          activeTournament.rules.currency,
                          activeTournament.rules.currencyUnitLabel
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: OBS BROADCAST THEMES & BROWSER SOURCE */}
      {tab === 'obs' && (
        <div className="space-y-5">
          <section
            className={`bg-white dark:bg-[#111822] border border-stone-200/80 dark:border-white/[0.08] p-4 sm:p-5 space-y-4 ${
              isApk ? 'rounded-2xl field-card' : 'rounded-xl desk-panel'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-bold tracking-wide text-slate-900 dark:text-white">
                  OBS / PRISM Live Stream Scoreboard
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select a broadcast theme and paste the Browser Source URL into OBS Studio or PRISM Live.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleCopyObs}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-stone-100 dark:bg-[#0B1017] border border-stone-200/80 dark:border-white/[0.1] rounded-full cursor-pointer"
                >
                  {copiedObs ? (
                    <Check className="w-3.5 h-3.5 text-[#059669] dark:text-[#10B981]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedObs ? 'OBS URL Copied' : 'Copy OBS URL'}</span>
                </button>
                <a
                  href={`#/cricket-overlay?match=${encodeURIComponent(matchId)}&theme=${activePreviewTheme}${
                    obsOutputMode === 'transparent'
                      ? '&transparent=1'
                      : obsOutputMode === 'chroma'
                        ? '&chroma=1'
                        : ''
                  }`}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#04140E] rounded-full"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Overlay</span>
                </a>
              </div>
            </div>

            <CricketOverlayView
              matchId={matchId}
              stateOverride={{
                ...match,
                theme: activePreviewTheme,
                transparentBg: obsOutputMode === 'transparent',
                chromaKeyEnabled: obsOutputMode === 'chroma',
              }}
              previewMode
            />

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-1">
              <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-2">
                {OVERLAY_THEMES.map((th) => {
                  const selected = activePreviewTheme === th.id;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setPreviewTheme(th.id)}
                      className={`w-full min-h-[52px] text-center px-4 py-2 rounded-full border transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#04140E] border-transparent'
                          : 'bg-stone-100 dark:bg-[#0B1017] border-stone-200/70 dark:border-white/[0.08] text-slate-900 dark:text-white'
                      }`}
                    >
                      <p className="text-xs font-semibold truncate">{th.label}</p>
                      <p
                        className={`text-[10px] truncate ${
                          selected
                            ? 'text-white/85 dark:text-[#04140E]/80'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {th.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="md:col-span-4 grid grid-cols-3 p-1 bg-stone-200/70 dark:bg-white/[0.08] rounded-full gap-1 text-xs font-semibold self-center">
                {(
                  [
                    ['transparent', 'Transparent'],
                    ['chroma', 'Chroma'],
                    ['standard', 'Full BG'],
                  ] as const
                ).map(([mId, mLabel]) => (
                  <button
                    key={mId}
                    type="button"
                    onClick={() => setObsOutputMode(mId)}
                    className={`w-full min-h-[40px] px-2 py-1.5 rounded-full transition-all cursor-pointer ${
                      obsOutputMode === mId
                        ? 'bg-white dark:bg-[#1B2432] text-[#059669] dark:text-[#10B981]'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {mLabel}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
