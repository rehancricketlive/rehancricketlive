import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { subscribeCricketMatch } from '../services/cricketService';
import {
  calcEconomy,
  calcRunRate,
  calcStrikeRate,
  createDefaultCricketMatch,
  formatOvers,
  totalExtras,
  type CricketEventStinger,
  type CricketMatchState,
} from '../types/cricket';
import { sanitizeHttpUrl, type BroadcastTheme } from '../types/auction';
import { SafeImage } from './SafeImage';

const THEME_MAP: Record<
  BroadcastTheme,
  { bg: string; bar: string; card: string; accent: string; accentBg: string; text: string; muted: string }
> = {
  royal_gold: {
    bg: 'bg-gradient-to-br from-[#051022] via-[#0B1F3A] to-[#132C4E]',
    bar: 'bg-[#08172E]/96 border-[#E5B84B]/50',
    card: 'bg-[#0B1F3A]/95 border-[#E5B84B]/40',
    accent: 'text-[#E5B84B]',
    accentBg: 'bg-[#C69320] text-[#081222]',
    text: 'text-white',
    muted: 'text-slate-300',
  },
  navy_studio: {
    bg: 'bg-[#060E1B]',
    bar: 'bg-[#0C1A30]/96 border-sky-400/40',
    card: 'bg-[#0F1D33]/95 border-sky-400/30',
    accent: 'text-sky-400',
    accentBg: 'bg-[#1D4ED8] text-white',
    text: 'text-white',
    muted: 'text-slate-300',
  },
  arctic_light: {
    bg: 'bg-gradient-to-br from-[#E2EEFB] via-white to-[#CFE3FA]',
    bar: 'bg-white/96 border-[#0B1F3A]/20',
    card: 'bg-white/95 border-[#0B1F3A]/15',
    accent: 'text-[#1D4ED8]',
    accentBg: 'bg-[#1D4ED8] text-white',
    text: 'text-[#0B1F3A]',
    muted: 'text-slate-600',
  },
  emerald_pitch: {
    bg: 'bg-gradient-to-br from-[#041812] via-[#072B20] to-[#0C3F30]',
    bar: 'bg-[#062118]/96 border-emerald-400/45',
    card: 'bg-[#07261C]/95 border-emerald-400/35',
    accent: 'text-emerald-300',
    accentBg: 'bg-emerald-400 text-[#041812]',
    text: 'text-white',
    muted: 'text-emerald-100/75',
  },
};

const STINGER_STYLE: Record<
  Exclude<CricketEventStinger, 'none'>,
  { label: string; bg: string; ring: string }
> = {
  four: {
    label: 'FOUR!',
    bg: 'bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#0284C7] text-white',
    ring: 'border-sky-300/80',
  },
  six: {
    label: 'MAXIMUM SIX!',
    bg: 'bg-gradient-to-r from-[#C69320] via-[#E5B84B] to-[#D97706] text-[#081222]',
    ring: 'border-amber-100',
  },
  wicket: {
    label: 'WICKET!',
    bg: 'bg-gradient-to-r from-[#991B1B] via-[#DC2626] to-[#B91C1C] text-white',
    ring: 'border-red-300/90',
  },
  free_hit: {
    label: 'FREE HIT!',
    bg: 'bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#B45309] text-[#081222]',
    ring: 'border-amber-200',
  },
  wide: {
    label: 'WIDE BALL',
    bg: 'bg-gradient-to-r from-slate-800 to-slate-700 text-white',
    ring: 'border-slate-400/60',
  },
  no_ball: {
    label: 'NO BALL!',
    bg: 'bg-gradient-to-r from-orange-600 to-amber-500 text-white',
    ring: 'border-orange-200',
  },
  drs: {
    label: 'DRS REVIEW',
    bg: 'bg-gradient-to-r from-[#0B1F3A] via-[#1D4ED8] to-[#0B1F3A] text-white',
    ring: 'border-[#E5B84B]',
  },
  third_umpire: {
    label: 'THIRD UMPIRE · DECISION PENDING',
    bg: 'bg-gradient-to-r from-[#7C2D12] via-[#DC2626] to-[#7C2D12] text-white',
    ring: 'border-amber-300',
  },
  fifty: {
    label: '50 · HALF CENTURY!',
    bg: 'bg-gradient-to-r from-[#B45309] via-[#E5B84B] to-[#B45309] text-[#081222]',
    ring: 'border-amber-100',
  },
  century: {
    label: '100 · CENTURY!',
    bg: 'bg-gradient-to-r from-[#0B1F3A] via-[#C69320] to-[#0B1F3A] text-white',
    ring: 'border-[#E5B84B]',
  },
  hat_trick_ball: {
    label: 'HAT-TRICK BALL!',
    bg: 'bg-gradient-to-r from-rose-700 via-red-600 to-rose-700 text-white',
    ring: 'border-rose-200',
  },
  powerplay: {
    label: 'POWERPLAY ACTIVE',
    bg: 'bg-gradient-to-r from-[#0369A1] via-[#1D4ED8] to-[#0369A1] text-white',
    ring: 'border-sky-200',
  },
  drinks: {
    label: 'DRINKS BREAK',
    bg: 'bg-gradient-to-r from-emerald-800 via-teal-700 to-emerald-800 text-white',
    ring: 'border-emerald-300',
  },
};

function ballBadgeClass(token: string): string {
  const up = token.toUpperCase();
  if (up.startsWith('W') && up !== 'WD' && !up.endsWith('WD')) {
    return 'bg-red-600 text-white border-red-400';
  }
  if (up === '6') return 'bg-[#E5B84B] text-[#081222] border-amber-200 font-extrabold';
  if (up === '4') return 'bg-[#1D4ED8] text-white border-sky-300 font-extrabold';
  if (up.includes('WD') || up.includes('NB')) return 'bg-amber-600 text-white border-amber-300';
  if (up === '•' || up === '0') return 'bg-slate-700/80 text-slate-300 border-slate-500/50';
  return 'bg-slate-800 text-white border-slate-500/60';
}

interface CricketOverlayViewProps {
  matchId?: string;
  stateOverride?: CricketMatchState;
  themeOverride?: BroadcastTheme;
  previewMode?: boolean;
}

export function CricketOverlayView({
  matchId,
  stateOverride,
  themeOverride,
  previewMode = false,
}: CricketOverlayViewProps) {
  const [params] = useSearchParams();
  const resolvedId = matchId || params.get('match') || params.get('tournament') || 'live-main';
  const [liveState, setLiveState] = useState<CricketMatchState>(() =>
    createDefaultCricketMatch(resolvedId)
  );

  useEffect(() => {
    if (stateOverride) return;
    return subscribeCricketMatch(resolvedId, setLiveState);
  }, [resolvedId, stateOverride]);

  const m = stateOverride ?? liveState;
  const themeKey: BroadcastTheme =
    themeOverride || (params.get('theme') as BroadcastTheme) || m.theme || 'royal_gold';
  const th = THEME_MAP[themeKey] ?? THEME_MAP.royal_gold;

  const isTransparent =
    !previewMode && (params.get('transparent') === '1' || Boolean(m.transparentBg));
  const isChroma = !isTransparent && (params.get('chroma') === '1' || Boolean(m.chromaKeyEnabled));
  const customBg = sanitizeHttpUrl(m.customBgUrl);

  const crr = calcRunRate(m.battingTeam.runs, m.battingTeam.balls);
  const maxBalls = Math.max(6, (m.totalOvers || 20) * 6);
  const ballsRemaining = Math.max(0, maxBalls - m.battingTeam.balls);
  const runsNeeded =
    m.innings === 2 && m.target !== null ? Math.max(0, m.target - m.battingTeam.runs) : null;
  const rrr =
    runsNeeded !== null && ballsRemaining > 0
      ? ((runsNeeded / ballsRemaining) * 6).toFixed(2)
      : '0.00';

  const currentRRNum = m.battingTeam.balls > 0 ? (m.battingTeam.runs / m.battingTeam.balls) * 6 : 6;
  const projAtCurr = Math.round(m.battingTeam.runs + (currentRRNum * ballsRemaining) / 6);
  const projAtPlus2 = Math.round(m.battingTeam.runs + ((currentRRNum + 2) * ballsRemaining) / 6);
  const projAtPlus4 = Math.round(m.battingTeam.runs + ((currentRRNum + 4) * ballsRemaining) / 6);
  const extrasSum = totalExtras(m.extras);

  const stingerInfo = m.activeStinger !== 'none' ? STINGER_STYLE[m.activeStinger] : null;
  const sponsorLogo = sanitizeHttpUrl(m.sponsorLogoUrl);

  const containerBg = isTransparent
    ? 'bg-transparent'
    : isChroma
      ? 'bg-[#00B140]'
      : previewMode && m.transparentBg
        ? 'bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:14px_14px] bg-[#0a1324]'
        : th.bg;

  const isLowerThirdOnly = m.scene === 'score_bug' || m.scene === 'mini_bug';

  return (
    <div
      className={`relative w-full overflow-hidden flex flex-col justify-between select-none ${
        previewMode
          ? 'aspect-video rounded-xl border border-slate-300 dark:border-slate-700 p-3 sm:p-5'
          : 'min-h-screen p-4 sm:p-8'
      } ${containerBg} ${th.text}`}
      style={
        !isTransparent && !isChroma && !m.transparentBg && customBg
          ? {
              backgroundImage: `url(${customBg})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : undefined
      }
    >
      {/* Top Row: Mini Bug / Series Pill & Sponsor */}
      <div className="flex items-start justify-between gap-3">
        {m.scene === 'mini_bug' ? (
          <div className={`rounded-xl border shadow-2xl overflow-hidden ${th.bar}`}>
            <div className="flex items-center">
              <div
                className="px-3.5 py-2 flex items-center gap-2 text-white font-display font-bold"
                style={{ backgroundColor: m.battingTeam.color || '#1D4ED8' }}
              >
                <span className="text-sm tracking-wide">{m.battingTeam.shortCode}</span>
                {m.powerplayActive && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/30 font-mono">
                    {m.powerplayLabel || 'PP'}
                  </span>
                )}
              </div>
              <div className="px-4 py-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-mono font-extrabold tabular-nums">
                  {m.battingTeam.runs}-{m.battingTeam.wickets}
                </span>
                <span className={`text-xs font-mono tabular-nums ${th.muted}`}>
                  ({formatOvers(m.battingTeam.balls)}/{m.totalOvers})
                </span>
              </div>
              <div className={`px-3 py-1.5 border-l border-current/15 text-[11px] font-mono ${th.accent}`}>
                {runsNeeded !== null ? `NEED ${runsNeeded} (${ballsRemaining}b)` : `CRR ${crr}`}
              </div>
            </div>
            <div className="px-3.5 py-1 bg-black/25 flex items-center justify-between gap-4 text-[11px] font-mono">
              <span>
                {m.striker.name}* {m.striker.runs}({m.striker.balls})
              </span>
              <span className={th.muted}>
                {m.bowler.name} {m.bowler.wickets}-{m.bowler.runs} ({formatOvers(m.bowler.balls)})
              </span>
            </div>
          </div>
        ) : (
          <div className={`px-3.5 py-1.5 rounded-lg border flex items-center gap-2.5 shadow-lg ${th.bar}`}>
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span className="text-[11px] font-display font-bold tracking-wider uppercase">
              {m.seriesName || 'REHAN CRICKET LIVE'}
            </span>
            <span className={`text-[10px] hidden sm:inline ${th.muted}`}>· {m.matchTitle}</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          {m.freeHit && (
            <div className="px-3 py-1.5 rounded-lg bg-amber-400 text-[#081222] text-[11px] font-display font-extrabold tracking-wider shadow-lg animate-pulse">
              FREE HIT
            </div>
          )}
          {m.showSponsor && (m.sponsorName || sponsorLogo) && (
            <div className={`px-3 py-1.5 rounded-lg border flex items-center gap-2 shadow-lg ${th.bar}`}>
              {sponsorLogo ? (
                <img
                  src={sponsorLogo}
                  alt={m.sponsorName || 'Sponsor'}
                  referrerPolicy="no-referrer"
                  className="h-6 max-w-28 object-contain"
                />
              ) : (
                <span className={`text-[11px] font-display font-bold ${th.accent}`}>
                  {m.sponsorName}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Center Stage: Full-Screen Broadcast Cards */}
      <div className="my-auto py-2">
        {m.scene === 'match_intro' && (
          <div className={`max-w-4xl mx-auto rounded-2xl border p-6 sm:p-10 shadow-2xl text-center space-y-5 ${th.card}`}>
            <p className={`text-xs font-display font-bold tracking-[0.2em] uppercase ${th.accent}`}>
              {m.seriesName} · {m.format} ({m.totalOvers} OVERS)
            </p>
            <div className="grid grid-cols-11 items-center gap-2 sm:gap-4">
              <div className="col-span-5 flex flex-col items-center gap-2">
                <SafeImage
                  src={m.battingTeam.logoUrl}
                  alt={m.battingTeam.name}
                  fallbackText={m.battingTeam.shortCode}
                  accentColor={m.battingTeam.color}
                  className="w-16 h-16 sm:w-24 sm:h-24 rounded-2xl border-2 border-white/25 shadow-xl"
                />
                <h2 className="text-lg sm:text-3xl font-display font-extrabold leading-tight">
                  {m.battingTeam.name}
                </h2>
                <span className={`text-xs font-mono ${th.muted}`}>{m.battingTeam.shortCode}</span>
              </div>
              <div className="col-span-1 flex justify-center">
                <span className={`px-2.5 py-1 rounded-lg text-sm sm:text-xl font-display font-black ${th.accentBg}`}>
                  VS
                </span>
              </div>
              <div className="col-span-5 flex flex-col items-center gap-2">
                <SafeImage
                  src={m.bowlingTeam.logoUrl}
                  alt={m.bowlingTeam.name}
                  fallbackText={m.bowlingTeam.shortCode}
                  accentColor={m.bowlingTeam.color}
                  className="w-16 h-16 sm:w-24 sm:h-24 rounded-2xl border-2 border-white/25 shadow-xl"
                />
                <h2 className="text-lg sm:text-3xl font-display font-extrabold leading-tight">
                  {m.bowlingTeam.name}
                </h2>
                <span className={`text-xs font-mono ${th.muted}`}>{m.bowlingTeam.shortCode}</span>
              </div>
            </div>
            <div className={`pt-3 border-t border-current/10 text-xs sm:text-sm ${th.muted}`}>
              <p className="font-semibold">{m.matchTitle} · {m.venue}</p>
              {m.tossText && <p className={`mt-1 text-xs ${th.accent}`}>{m.tossText}</p>}
            </div>
          </div>
        )}

        {m.scene === 'toss_card' && (
          <div className={`max-w-3xl mx-auto rounded-2xl border p-8 sm:p-10 shadow-2xl text-center space-y-4 ${th.card}`}>
            <p className={`text-xs font-display font-bold tracking-[0.25em] uppercase ${th.accent}`}>
              OFFICIAL TOSS UPDATE
            </p>
            <h1 className="text-2xl sm:text-4xl font-display font-extrabold leading-snug">
              {m.tossText || 'Toss coming up shortly'}
            </h1>
            <p className={`text-xs sm:text-sm ${th.muted}`}>
              {m.battingTeam.name} vs {m.bowlingTeam.name} · {m.venue}
            </p>
          </div>
        )}

        {m.scene === 'playing_xi' && (
          <div className={`max-w-5xl mx-auto rounded-2xl border p-5 sm:p-7 shadow-2xl ${th.card}`}>
            <div className="text-center pb-3 mb-4 border-b border-current/15">
              <p className={`text-[11px] font-display font-bold tracking-[0.2em] uppercase ${th.accent}`}>
                PLAYING XI · {m.matchTitle}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-6">
              {[
                { team: m.battingTeam, list: m.playingXIBatting },
                { team: m.bowlingTeam, list: m.playingXIBowling },
              ].map(({ team, list }, idx) => (
                <div key={idx} className="space-y-2">
                  <div
                    className="px-3 py-1.5 rounded-lg text-white font-display font-bold text-xs sm:text-sm flex items-center justify-between"
                    style={{ backgroundColor: team.color || '#1D4ED8' }}
                  >
                    <span>{team.name}</span>
                    <span className="font-mono text-[11px]">{team.shortCode}</span>
                  </div>
                  <ol className="grid grid-cols-1 gap-1 text-xs">
                    {(list.length > 0 ? list.slice(0, 11) : ['Add players in Control Panel → Scorecard & XI']).map(
                      (pName, i) => (
                        <li
                          key={i}
                          className="px-2.5 py-1 rounded bg-black/15 flex items-center gap-2 font-medium"
                        >
                          <span className={`font-mono text-[10px] w-4 ${th.accent}`}>
                            {list.length > 0 ? `${i + 1}.` : '—'}
                          </span>
                          <span className="truncate">{pName}</span>
                        </li>
                      )
                    )}
                  </ol>
                </div>
              ))}
            </div>
          </div>
        )}

        {m.scene === 'batting_card' && (
          <div className={`max-w-4xl mx-auto rounded-2xl border overflow-hidden shadow-2xl ${th.card}`}>
            <div
              className="px-6 py-3.5 flex items-center justify-between text-white"
              style={{ backgroundColor: m.battingTeam.color || '#1D4ED8' }}
            >
              <div>
                <p className="text-[10px] font-bold tracking-widest opacity-85 uppercase">
                  BATTING SCORECARD · {m.innings === 1 ? '1ST' : '2ND'} INNINGS
                </p>
                <h2 className="text-xl font-display font-extrabold">{m.battingTeam.name}</h2>
              </div>
              <div className="text-right font-mono">
                <p className="text-2xl sm:text-3xl font-black tabular-nums">
                  {m.battingTeam.runs}/{m.battingTeam.wickets}
                </p>
                <p className="text-[11px] opacity-90">
                  {formatOvers(m.battingTeam.balls)} ov · CRR {crr}
                </p>
              </div>
            </div>
            <div className="p-4 sm:p-5 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b border-current/15 text-left ${th.muted}`}>
                    <th className="py-1.5 font-semibold">BATTER</th>
                    <th className="py-1.5 font-semibold">STATUS</th>
                    <th className="py-1.5 text-right font-semibold">R</th>
                    <th className="py-1.5 text-right font-semibold">B</th>
                    <th className="py-1.5 text-right font-semibold">4s</th>
                    <th className="py-1.5 text-right font-semibold">6s</th>
                    <th className="py-1.5 text-right font-semibold">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-current/10">
                  {(m.battingCard.length > 0
                    ? m.battingCard.slice(0, 11)
                    : [
                        { ...m.striker, dismissal: 'not out', isNotOut: true },
                        { ...m.nonStriker, dismissal: 'not out', isNotOut: true },
                      ]
                  ).map((row, idx) => (
                    <tr key={idx} className={row.isNotOut ? 'font-bold' : ''}>
                      <td className="py-1.5 pr-2">
                        {row.name}
                        {row.isNotOut ? <span className={`ml-1 ${th.accent}`}>*</span> : ''}
                      </td>
                      <td className={`py-1.5 pr-2 text-[11px] ${th.muted}`}>{row.dismissal}</td>
                      <td className="py-1.5 text-right font-mono tabular-nums">{row.runs}</td>
                      <td className="py-1.5 text-right font-mono tabular-nums">{row.balls}</td>
                      <td className="py-1.5 text-right font-mono tabular-nums">{row.fours}</td>
                      <td className="py-1.5 text-right font-mono tabular-nums">{row.sixes}</td>
                      <td className={`py-1.5 text-right font-mono tabular-nums ${th.muted}`}>
                        {calcStrikeRate(row.runs, row.balls)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className={`mt-3 pt-2 border-t border-current/15 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono ${th.muted}`}>
                <span>
                  Extras: {extrasSum} (WD {m.extras.wd}, NB {m.extras.nb}, B {m.extras.b}, LB {m.extras.lb}
                  {m.extras.pen ? `, P ${m.extras.pen}` : ''})
                </span>
                <span className={`font-bold ${th.accent}`}>
                  TOTAL {m.battingTeam.runs}/{m.battingTeam.wickets} ({formatOvers(m.battingTeam.balls)} ov)
                </span>
              </div>
            </div>
          </div>
        )}

        {m.scene === 'bowling_card' && (
          <div className={`max-w-4xl mx-auto rounded-2xl border overflow-hidden shadow-2xl ${th.card}`}>
            <div
              className="px-6 py-3.5 flex items-center justify-between text-white"
              style={{ backgroundColor: m.bowlingTeam.color || '#C69320' }}
            >
              <div>
                <p className="text-[10px] font-bold tracking-widest opacity-90 uppercase">
                  BOWLING FIGURES &amp; FALL OF WICKETS
                </p>
                <h2 className="text-xl font-display font-extrabold">{m.bowlingTeam.name}</h2>
              </div>
              <span className="font-mono text-sm font-bold">
                vs {m.battingTeam.shortCode} {m.battingTeam.runs}/{m.battingTeam.wickets}
              </span>
            </div>
            <div className="p-4 sm:p-5 space-y-4">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b border-current/15 text-left ${th.muted}`}>
                    <th className="py-1.5 font-semibold">BOWLER</th>
                    <th className="py-1.5 text-right font-semibold">O</th>
                    <th className="py-1.5 text-right font-semibold">M</th>
                    <th className="py-1.5 text-right font-semibold">R</th>
                    <th className="py-1.5 text-right font-semibold">W</th>
                    <th className="py-1.5 text-right font-semibold">ECON</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-current/10">
                  {(m.bowlingCard.length > 0
                    ? m.bowlingCard.slice(0, 8)
                    : [
                        {
                          name: m.bowler.name,
                          overs: formatOvers(m.bowler.balls),
                          maidens: m.bowler.maidens,
                          runs: m.bowler.runs,
                          wickets: m.bowler.wickets,
                        },
                      ]
                  ).map((row, idx) => {
                    const [ovStr, bStr] = String(row.overs).split('.');
                    const totalB = (Number(ovStr) || 0) * 6 + (Number(bStr) || 0);
                    return (
                      <tr key={idx}>
                        <td className="py-1.5 font-semibold">{row.name}</td>
                        <td className="py-1.5 text-right font-mono tabular-nums">{row.overs}</td>
                        <td className="py-1.5 text-right font-mono tabular-nums">{row.maidens}</td>
                        <td className="py-1.5 text-right font-mono tabular-nums">{row.runs}</td>
                        <td className={`py-1.5 text-right font-mono font-bold tabular-nums ${th.accent}`}>
                          {row.wickets}
                        </td>
                        <td className={`py-1.5 text-right font-mono tabular-nums ${th.muted}`}>
                          {calcEconomy(row.runs, totalB)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {m.fallOfWickets.length > 0 && (
                <div className={`pt-2 border-t border-current/15 text-[11px] ${th.muted}`}>
                  <span className={`font-bold mr-2 ${th.accent}`}>FOW:</span>
                  {m.fallOfWickets.join(' · ')}
                </div>
              )}
              {m.recentOvers.length > 0 && (
                <div className={`text-[11px] font-mono ${th.muted}`}>
                  <span className={`font-bold mr-2 ${th.accent}`}>RECENT:</span>
                  {m.recentOvers.slice(0, 4).join('  |  ')}
                </div>
              )}
            </div>
          </div>
        )}

        {m.scene === 'partnership' && (
          <div className={`max-w-3xl mx-auto rounded-2xl border p-6 sm:p-8 shadow-2xl space-y-5 ${th.card}`}>
            <div className="text-center">
              <p className={`text-xs font-display font-bold tracking-[0.2em] uppercase ${th.accent}`}>
                CURRENT PARTNERSHIP
              </p>
              <p className="mt-1 text-4xl sm:text-6xl font-mono font-black tabular-nums">
                {m.partnershipRuns}{' '}
                <span className={`text-lg sm:text-2xl font-semibold ${th.muted}`}>
                  ({m.partnershipBalls} balls)
                </span>
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 pt-3 border-t border-current/15">
              {[m.striker, m.nonStriker].map((b, i) => (
                <div key={i} className="p-4 rounded-xl bg-black/20 flex items-center justify-between">
                  <div>
                    <p className="font-display font-bold text-base sm:text-lg">
                      {b.name} {i === 0 ? <span className={th.accent}>*</span> : ''}
                    </p>
                    <p className={`text-[11px] font-mono ${th.muted}`}>
                      4s: {b.fours} · 6s: {b.sixes} · SR {calcStrikeRate(b.runs, b.balls)}
                    </p>
                  </div>
                  <p className={`text-2xl font-mono font-extrabold tabular-nums ${th.accent}`}>
                    {b.runs}
                    <span className={`text-xs ml-1 ${th.muted}`}>({b.balls})</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {m.scene === 'projected_score' && (
          <div className={`max-w-3xl mx-auto rounded-2xl border p-6 sm:p-8 shadow-2xl space-y-5 text-center ${th.card}`}>
            {m.innings === 2 && runsNeeded !== null ? (
              <>
                <p className={`text-xs font-display font-bold tracking-[0.2em] uppercase ${th.accent}`}>
                  CHASE EQUATION · TARGET {m.target}
                </p>
                <h1 className="text-3xl sm:text-5xl font-display font-extrabold">
                  {m.battingTeam.shortCode} NEED{' '}
                  <span className={th.accent}>{runsNeeded}</span> IN{' '}
                  <span className={th.accent}>{ballsRemaining}</span> BALLS
                </h1>
                <div className="grid grid-cols-3 gap-4 pt-3 border-t border-current/15 font-mono">
                  <div>
                    <p className={`text-xs ${th.muted}`}>Current RR</p>
                    <p className="text-2xl font-bold">{crr}</p>
                  </div>
                  <div>
                    <p className={`text-xs ${th.muted}`}>Required RR</p>
                    <p className={`text-2xl font-bold ${th.accent}`}>{rrr}</p>
                  </div>
                  <div>
                    <p className={`text-xs ${th.muted}`}>Wickets In Hand</p>
                    <p className="text-2xl font-bold">{Math.max(0, 10 - m.battingTeam.wickets)}</p>
                  </div>
                </div>
              </>
            ) : (
              <>
                <p className={`text-xs font-display font-bold tracking-[0.2em] uppercase ${th.accent}`}>
                  PROJECTED SCORE · {m.totalOvers} OVERS
                </p>
                <p className={`text-sm ${th.muted}`}>
                  {m.battingTeam.name}: {m.battingTeam.runs}/{m.battingTeam.wickets} ({formatOvers(m.battingTeam.balls)} ov)
                </p>
                <div className="grid grid-cols-3 gap-4 pt-2 font-mono">
                  <div className="p-4 rounded-xl bg-black/20">
                    <p className={`text-xs ${th.muted}`}>At Current ({crr})</p>
                    <p className="text-3xl sm:text-4xl font-black mt-1">{projAtCurr}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-black/25 border border-current/15">
                    <p className={`text-xs ${th.accent}`}>At {(currentRRNum + 2).toFixed(1)} RPO</p>
                    <p className={`text-3xl sm:text-4xl font-black mt-1 ${th.accent}`}>{projAtPlus2}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-black/20">
                    <p className={`text-xs ${th.muted}`}>At {(currentRRNum + 4).toFixed(1)} RPO</p>
                    <p className="text-3xl sm:text-4xl font-black mt-1">{projAtPlus4}</p>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {(m.scene === 'player_profile' || m.scene === 'milestone') && (
          <div className={`max-w-3xl mx-auto rounded-2xl border overflow-hidden shadow-2xl ${th.card}`}>
            <div className="p-6 sm:p-8 flex flex-wrap items-center gap-6 border-b border-current/15">
              <SafeImage
                src={m.spotlight.photoUrl}
                alt={m.spotlight.name}
                fallbackText={m.spotlight.name}
                accentColor={m.battingTeam.color}
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-2 border-[#E5B84B]/60 shadow-xl"
              />
              <div className="min-w-0 flex-1">
                <p className={`text-xs font-display font-bold tracking-[0.2em] uppercase ${th.accent}`}>
                  {m.scene === 'milestone'
                    ? m.spotlight.badge || 'MILESTONE ACHIEVED!'
                    : m.spotlight.badge || 'PLAYER SPOTLIGHT'}
                </p>
                <h1 className="mt-1 text-3xl sm:text-5xl font-display font-extrabold truncate">
                  {m.spotlight.name || m.striker.name}
                </h1>
                <p className={`text-sm mt-1 ${th.muted}`}>
                  {[m.spotlight.team, m.spotlight.role].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-3 p-5 text-center font-mono">
              {(m.spotlight.stats?.length ? m.spotlight.stats : []).slice(0, 4).map((st, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-black/20">
                  <p className={`text-[10px] font-semibold ${th.muted}`}>{st.label}</p>
                  <p className={`text-xl sm:text-2xl font-extrabold mt-0.5 ${th.accent}`}>{st.value}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {m.scene === 'innings_break' && (
          <div className={`max-w-3xl mx-auto rounded-2xl border p-8 sm:p-10 shadow-2xl text-center space-y-4 ${th.card}`}>
            <p className={`text-xs font-display font-bold tracking-[0.25em] uppercase ${th.accent}`}>
              INNINGS BREAK
            </p>
            <h1 className="text-3xl sm:text-5xl font-display font-extrabold">
              {m.battingTeam.name}: {m.battingTeam.runs}/{m.battingTeam.wickets}
            </h1>
            <p className={`text-base font-mono ${th.muted}`}>
              Overs: {formatOvers(m.battingTeam.balls)}/{m.totalOvers} · CRR {crr}
            </p>
            <div className={`inline-block px-5 py-2 rounded-xl text-sm sm:text-lg font-display font-black ${th.accentBg}`}>
              {m.bowlingTeam.name} NEED {m.battingTeam.runs + 1} RUNS TO WIN
            </div>
          </div>
        )}

        {m.scene === 'match_summary' && (
          <div className={`max-w-4xl mx-auto rounded-2xl border p-6 sm:p-9 shadow-2xl text-center space-y-5 ${th.card}`}>
            <p className={`text-xs font-display font-bold tracking-[0.25em] uppercase ${th.accent}`}>
              MATCH SUMMARY · {m.seriesName}
            </p>
            <h1 className="text-2xl sm:text-4xl font-display font-extrabold">
              {m.resultText || m.statusText || `${m.battingTeam.name} vs ${m.bowlingTeam.name}`}
            </h1>
            <div className="grid grid-cols-2 gap-4 font-mono">
              <div className="p-4 rounded-xl bg-black/20">
                <p className="text-xs font-display font-bold">{m.bowlingTeam.name}</p>
                <p className="text-2xl font-black mt-1">
                  {m.firstInningsSummary || `${m.bowlingTeam.runs}/${m.bowlingTeam.wickets}`}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-black/20">
                <p className="text-xs font-display font-bold">{m.battingTeam.name}</p>
                <p className={`text-2xl font-black mt-1 ${th.accent}`}>
                  {m.battingTeam.runs}/{m.battingTeam.wickets} ({formatOvers(m.battingTeam.balls)})
                </p>
              </div>
            </div>
            {m.playerOfMatch && (
              <p className={`text-sm font-semibold ${th.accent}`}>
                PLAYER OF THE MATCH: <span className={th.text}>{m.playerOfMatch}</span>
              </p>
            )}
          </div>
        )}

        {m.scene === 'custom_banner' && (
          <div className={`max-w-3xl mx-auto rounded-2xl border p-8 sm:p-10 shadow-2xl text-center space-y-3 ${th.card}`}>
            <p className={`text-xs font-display font-bold tracking-[0.25em] uppercase ${th.accent}`}>
              {m.seriesName}
            </p>
            <h1 className="text-3xl sm:text-5xl font-display font-extrabold">
              {m.customBannerTitle || 'REHAN CRICKET LIVE'}
            </h1>
            <p className={`text-sm sm:text-lg ${th.muted}`}>{m.customBannerSubtitle}</p>
          </div>
        )}
      </div>

      {/* Bottom Stack: Instant TV Event Stinger + Pro Live Score Strip */}
      <div className="space-y-2">
        {stingerInfo && (
          <div className="flex justify-center">
            <div
              className={`px-6 sm:px-10 py-2 sm:py-2.5 rounded-xl border-2 shadow-2xl text-center animate-pulse ${stingerInfo.bg} ${stingerInfo.ring}`}
            >
              <p className="text-xl sm:text-3xl font-display font-black tracking-wider leading-none">
                {stingerInfo.label}
              </p>
              {m.stingerSubtext && (
                <p className="text-[11px] sm:text-xs font-mono font-bold mt-1 opacity-95">
                  {m.stingerSubtext}
                </p>
              )}
            </div>
          </div>
        )}

        {m.scene !== 'mini_bug' && (
          <div className={`rounded-xl border overflow-hidden shadow-2xl ${th.bar}`}>
            <div className="grid grid-cols-12 items-stretch">
              {/* Team & Main Score */}
              <div
                className="col-span-4 sm:col-span-3 px-3 sm:px-4 py-2.5 text-white flex items-center justify-between gap-2"
                style={{ backgroundColor: m.battingTeam.color || '#1D4ED8' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <SafeImage
                    src={m.battingTeam.logoUrl}
                    alt={m.battingTeam.name}
                    fallbackText={m.battingTeam.shortCode}
                    accentColor="rgba(0,0,0,0.35)"
                    className="w-8 h-8 rounded-lg hidden sm:flex shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm sm:text-base font-display font-black tracking-wide">
                        {m.battingTeam.shortCode}
                      </span>
                      {m.powerplayActive && (
                        <span className="text-[9px] px-1 py-0.5 rounded bg-black/35 font-mono font-bold">
                          {m.powerplayLabel || 'PP'}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] font-mono opacity-90 truncate">
                      vs {m.bowlingTeam.shortCode}
                    </p>
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <p className="text-xl sm:text-2xl font-black leading-none tabular-nums">
                    {m.battingTeam.runs}-{m.battingTeam.wickets}
                  </p>
                  <p className="text-[10px] opacity-90 mt-0.5 tabular-nums">
                    {formatOvers(m.battingTeam.balls)}/{m.totalOvers}
                  </p>
                </div>
              </div>

              {/* Batters */}
              <div className="col-span-4 sm:col-span-3 px-3 py-2 border-l border-current/15 flex flex-col justify-center gap-0.5 text-[11px] sm:text-xs font-mono">
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span className="truncate">
                    <span className={th.accent}>▸</span> {m.striker.name}
                  </span>
                  <span className="tabular-nums shrink-0">
                    {m.striker.runs}
                    <span className={`text-[10px] ml-0.5 ${th.muted}`}>({m.striker.balls})</span>
                  </span>
                </div>
                <div className={`flex items-center justify-between gap-2 ${th.muted}`}>
                  <span className="truncate pl-2.5">{m.nonStriker.name}</span>
                  <span className="tabular-nums shrink-0">
                    {m.nonStriker.runs}
                    <span className="text-[10px] ml-0.5">({m.nonStriker.balls})</span>
                  </span>
                </div>
              </div>

              {/* Center Status / CRR / Target */}
              <div className="hidden sm:flex sm:col-span-3 px-3 py-2 border-l border-current/15 flex-col items-center justify-center text-center">
                {runsNeeded !== null ? (
                  <>
                    <p className={`text-[11px] font-display font-extrabold ${th.accent}`}>
                      NEED {runsNeeded} IN {ballsRemaining} BALLS
                    </p>
                    <p className={`text-[10px] font-mono ${th.muted}`}>
                      TGT {m.target} · CRR {crr} · RRR {rrr}
                    </p>
                  </>
                ) : (
                  <>
                    <p className={`text-[11px] font-display font-extrabold truncate max-w-full ${th.accent}`}>
                      {m.statusText || `${m.innings === 1 ? '1ST' : '2ND'} INNINGS`}
                    </p>
                    <p className={`text-[10px] font-mono ${th.muted}`}>
                      CRR {crr} · P&apos;SHIP {m.partnershipRuns}({m.partnershipBalls})
                    </p>
                  </>
                )}
              </div>

              {/* Bowler & This Over */}
              <div className="col-span-4 sm:col-span-3 px-3 py-2 border-l border-current/15 flex flex-col justify-center gap-1">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="font-bold truncate">{m.bowler.name}</span>
                  <span className={`tabular-nums shrink-0 ${th.accent}`}>
                    {m.bowler.wickets}-{m.bowler.runs}{' '}
                    <span className={`text-[10px] ${th.muted}`}>
                      ({formatOvers(m.bowler.balls)})
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-1 overflow-hidden">
                  {m.thisOver.length === 0 ? (
                    <span className={`text-[10px] font-mono ${th.muted}`}>New Over</span>
                  ) : (
                    m.thisOver.slice(-8).map((tok, i) => (
                      <span
                        key={i}
                        className={`min-w-5 h-5 px-1 rounded-full border text-[9px] font-mono flex items-center justify-center ${ballBadgeClass(tok)}`}
                      >
                        {tok}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            {m.showTicker && (m.tickerText || m.lastWicket) && isLowerThirdOnly && (
              <div className="px-4 py-1 bg-black/30 border-t border-current/10 flex items-center justify-between gap-4 text-[10px] font-medium">
                <span className="truncate">{m.tickerText}</span>
                {m.lastWicket && (
                  <span className={`shrink-0 font-mono hidden md:inline ${th.muted}`}>
                    LAST WKT: {m.lastWicket}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
