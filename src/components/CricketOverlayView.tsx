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
  {
    bg: string;
    bar: string;
    card: string;
    subTile: string;
    accent: string;
    accentBg: string;
    text: string;
    muted: string;
    divider: string;
  }
> = {
  royal_gold: {
    bg: 'bg-[radial-gradient(ellipse_at_top,#132C4E_0%,#081426_55%,#040912_100%)]',
    bar: 'bg-[#091527]/76 backdrop-blur-2xl border-white/20 ring-1 ring-inset ring-white/10 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.75)]',
    card: 'bg-[#0A182D]/78 backdrop-blur-2xl border-[#E5B84B]/30 ring-1 ring-inset ring-white/12 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.8)]',
    subTile: 'bg-white/[0.06] border border-white/[0.09]',
    accent: 'text-[#F5C75B]',
    accentBg: 'bg-gradient-to-r from-[#D49E2A] to-[#F5C75B] text-[#081222]',
    text: 'text-white',
    muted: 'text-slate-300',
    divider: 'border-white/12',
  },
  navy_studio: {
    bg: 'bg-[radial-gradient(ellipse_at_top,#12294A_0%,#081222_58%,#040811_100%)]',
    bar: 'bg-[#0B172A]/78 backdrop-blur-2xl border-white/20 ring-1 ring-inset ring-white/10 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.75)]',
    card: 'bg-[#0C1B33]/80 backdrop-blur-2xl border-sky-300/25 ring-1 ring-inset ring-white/12 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.8)]',
    subTile: 'bg-white/[0.06] border border-white/[0.09]',
    accent: 'text-sky-300',
    accentBg: 'bg-gradient-to-r from-[#0A84FF] to-[#38BDF8] text-white',
    text: 'text-white',
    muted: 'text-slate-300',
    divider: 'border-white/12',
  },
  arctic_light: {
    bg: 'bg-[radial-gradient(ellipse_at_top,#FFFFFF_0%,#EBF3FC_52%,#D5E5F7_100%)]',
    bar: 'bg-white/78 backdrop-blur-2xl border-white/80 ring-1 ring-inset ring-black/[0.06] shadow-[0_20px_50px_-14px_rgba(15,23,42,0.22)]',
    card: 'bg-white/82 backdrop-blur-2xl border-white/90 ring-1 ring-inset ring-black/[0.07] shadow-[0_24px_60px_-14px_rgba(15,23,42,0.22)]',
    subTile: 'bg-slate-900/[0.04] border border-slate-900/[0.07]',
    accent: 'text-[#0066CC]',
    accentBg: 'bg-gradient-to-r from-[#0066CC] to-[#0A84FF] text-white',
    text: 'text-[#0B1626]',
    muted: 'text-slate-600',
    divider: 'border-slate-900/10',
  },
  emerald_pitch: {
    bg: 'bg-[radial-gradient(ellipse_at_top,#0C3E2E_0%,#061E16_58%,#030D0A_100%)]',
    bar: 'bg-[#071D15]/78 backdrop-blur-2xl border-emerald-300/22 ring-1 ring-inset ring-white/10 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.75)]',
    card: 'bg-[#072118]/80 backdrop-blur-2xl border-emerald-300/28 ring-1 ring-inset ring-white/12 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.8)]',
    subTile: 'bg-white/[0.06] border border-white/[0.09]',
    accent: 'text-[#34D399]',
    accentBg: 'bg-gradient-to-r from-[#059669] to-[#10B981] text-[#04140E]',
    text: 'text-white',
    muted: 'text-emerald-100/80',
    divider: 'border-white/12',
  },
};

const STINGER_STYLE: Record<
  Exclude<CricketEventStinger, 'none'>,
  { label: string; bg: string; ring: string }
> = {
  four: {
    label: 'FOUR!',
    bg: 'bg-gradient-to-r from-[#0066CC]/92 via-[#0A84FF]/92 to-[#38BDF8]/92 text-white backdrop-blur-2xl',
    ring: 'border-sky-200/70 shadow-[0_14px_40px_-6px_rgba(10,132,255,0.65)]',
  },
  six: {
    label: 'MAXIMUM SIX!',
    bg: 'bg-gradient-to-r from-[#D49E2A]/95 via-[#F5C75B]/95 to-[#F59E0B]/95 text-[#081222] backdrop-blur-2xl',
    ring: 'border-amber-100/90 shadow-[0_14px_40px_-6px_rgba(245,199,91,0.65)]',
  },
  wicket: {
    label: 'WICKET!',
    bg: 'bg-gradient-to-r from-[#B91C1C]/94 via-[#EF4444]/94 to-[#DC2626]/94 text-white backdrop-blur-2xl',
    ring: 'border-red-200/80 shadow-[0_14px_40px_-6px_rgba(239,68,68,0.65)]',
  },
  free_hit: {
    label: 'FREE HIT!',
    bg: 'bg-gradient-to-r from-[#D97706]/94 via-[#F59E0B]/94 to-[#FBBF24]/94 text-[#081222] backdrop-blur-2xl',
    ring: 'border-amber-100/80 shadow-[0_14px_40px_-6px_rgba(245,158,11,0.55)]',
  },
  wide: {
    label: 'WIDE BALL',
    bg: 'bg-slate-800/88 text-white backdrop-blur-2xl',
    ring: 'border-white/30 shadow-xl',
  },
  no_ball: {
    label: 'NO BALL!',
    bg: 'bg-gradient-to-r from-orange-600/92 to-amber-500/92 text-white backdrop-blur-2xl',
    ring: 'border-orange-200/75 shadow-xl',
  },
  drs: {
    label: 'DRS REVIEW',
    bg: 'bg-gradient-to-r from-[#0B1F3A]/92 via-[#0A84FF]/92 to-[#0B1F3A]/92 text-white backdrop-blur-2xl',
    ring: 'border-[#F5C75B]/80 shadow-xl',
  },
  third_umpire: {
    label: 'THIRD UMPIRE · DECISION PENDING',
    bg: 'bg-gradient-to-r from-[#7C2D12]/94 via-[#DC2626]/94 to-[#7C2D12]/94 text-white backdrop-blur-2xl',
    ring: 'border-amber-200/75 shadow-xl',
  },
  fifty: {
    label: '50 · HALF CENTURY!',
    bg: 'bg-gradient-to-r from-[#C69320]/95 via-[#F5C75B]/95 to-[#C69320]/95 text-[#081222] backdrop-blur-2xl',
    ring: 'border-amber-100/90 shadow-xl',
  },
  century: {
    label: '100 · CENTURY!',
    bg: 'bg-gradient-to-r from-[#0B1F3A]/95 via-[#D49E2A]/95 to-[#0B1F3A]/95 text-white backdrop-blur-2xl',
    ring: 'border-[#F5C75B]/85 shadow-xl',
  },
  hat_trick_ball: {
    label: 'HAT-TRICK BALL!',
    bg: 'bg-gradient-to-r from-rose-700/94 via-red-600/94 to-rose-700/94 text-white backdrop-blur-2xl',
    ring: 'border-rose-200/80 shadow-xl',
  },
  powerplay: {
    label: 'POWERPLAY ACTIVE',
    bg: 'bg-gradient-to-r from-[#0284C7]/92 via-[#0A84FF]/92 to-[#0284C7]/92 text-white backdrop-blur-2xl',
    ring: 'border-sky-200/80 shadow-xl',
  },
  drinks: {
    label: 'DRINKS BREAK',
    bg: 'bg-gradient-to-r from-emerald-800/92 via-emerald-600/92 to-emerald-800/92 text-white backdrop-blur-2xl',
    ring: 'border-emerald-200/80 shadow-xl',
  },
};

function ballBadgeClass(token: string): string {
  const up = token.toUpperCase();
  if (up.startsWith('W') && up !== 'WD' && !up.endsWith('WD')) {
    return 'bg-red-500 text-white border-red-300/70 shadow-xs';
  }
  if (up === '6') return 'bg-[#F5C75B] text-[#081222] border-amber-100 font-extrabold shadow-xs';
  if (up === '4') return 'bg-[#0A84FF] text-white border-sky-200/75 font-extrabold shadow-xs';
  if (up.includes('WD') || up.includes('NB')) return 'bg-amber-500 text-slate-950 border-amber-200/75 font-bold';
  if (up === '•' || up === '0') return 'bg-black/25 text-slate-300 border-white/15';
  return 'bg-white/15 text-current border-white/25 font-semibold';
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
        ? 'bg-[radial-gradient(#243247_1px,transparent_1px)] [background-size:14px_14px] bg-[#070E19]'
        : th.bg;

  const isLowerThirdOnly = m.scene === 'score_bug' || m.scene === 'mini_bug';

  return (
    <div
      className={`relative w-full overflow-hidden flex flex-col justify-between select-none ${
        previewMode
          ? 'aspect-video rounded-3xl border border-black/15 dark:border-white/15 p-3 sm:p-5'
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
      {/* Top Row: Apple Translucent Capsule Bug / Series & Sponsor */}
      <div className="flex items-start justify-between gap-3">
        {m.scene === 'mini_bug' ? (
          <div className={`rounded-full border overflow-hidden px-1.5 py-1.5 flex items-center gap-2 ${th.bar}`}>
            <div
              className="px-3.5 py-1.5 rounded-full flex items-center gap-1.5 text-white font-display font-bold shadow-xs"
              style={{ backgroundColor: m.battingTeam.color || '#0A84FF' }}
            >
              <span className="text-sm tracking-wide">{m.battingTeam.shortCode}</span>
              {m.powerplayActive && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/30 font-mono">
                  {m.powerplayLabel || 'PP'}
                </span>
              )}
            </div>
            <div className="px-2 flex items-baseline gap-2">
              <span className="text-xl sm:text-2xl font-mono font-extrabold tabular-nums">
                {m.battingTeam.runs}-{m.battingTeam.wickets}
              </span>
              <span className={`text-xs font-mono tabular-nums ${th.muted}`}>
                ({formatOvers(m.battingTeam.balls)}/{m.totalOvers})
              </span>
            </div>
            <div className={`hidden sm:block pl-3 pr-2 border-l ${th.divider} text-[11px] font-mono ${th.accent}`}>
              {runsNeeded !== null ? `NEED ${runsNeeded} (${ballsRemaining}b)` : `CRR ${crr}`}
            </div>
            <div className={`hidden md:flex items-center gap-3 pl-3 pr-3 border-l ${th.divider} text-[11px] font-mono`}>
              <span>
                {m.striker.name}* {m.striker.runs}({m.striker.balls})
              </span>
              <span className={th.muted}>
                {m.bowler.name} {m.bowler.wickets}-{m.bowler.runs}
              </span>
            </div>
          </div>
        ) : (
          <div className={`px-4 py-1.5 rounded-full border flex items-center gap-2.5 ${th.bar}`}>
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
            <span className="text-[11px] font-display font-bold tracking-wider uppercase">
              {m.seriesName || 'REHAN CRICKET LIVE'}
            </span>
            <span className={`text-[10px] hidden sm:inline ${th.muted}`}>· {m.matchTitle}</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          {m.freeHit && (
            <div className="px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 text-[#081222] text-[11px] font-display font-extrabold tracking-wider shadow-lg ring-1 ring-white/50 animate-pulse">
              FREE HIT
            </div>
          )}
          {m.showSponsor && (m.sponsorName || sponsorLogo) && (
            <div className={`px-4 py-1.5 rounded-full border flex items-center gap-2 ${th.bar}`}>
              {sponsorLogo ? (
                <img
                  src={sponsorLogo}
                  alt={m.sponsorName || 'Sponsor'}
                  referrerPolicy="no-referrer"
                  className="h-5 max-w-28 object-contain"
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

      {/* Center Stage: Apple Glass Broadcast Cards */}
      <div className="my-auto py-2">
        {m.scene === 'match_intro' && (
          <div className={`max-w-4xl mx-auto rounded-[32px] border p-6 sm:p-10 text-center space-y-5 ${th.card}`}>
            <span className={`inline-block px-4 py-1 rounded-full text-[11px] font-display font-bold tracking-[0.2em] uppercase ${th.subTile} ${th.accent}`}>
              {m.seriesName} · {m.format} ({m.totalOvers} OVERS)
            </span>
            <div className="grid grid-cols-11 items-center gap-2 sm:gap-4">
              <div className="col-span-5 flex flex-col items-center gap-2.5">
                <SafeImage
                  src={m.battingTeam.logoUrl}
                  alt={m.battingTeam.name}
                  fallbackText={m.battingTeam.shortCode}
                  accentColor={m.battingTeam.color}
                  className="w-16 h-16 sm:w-24 sm:h-24 rounded-full border-2 border-white/30 shadow-xl"
                />
                <h2 className="text-lg sm:text-3xl font-display font-extrabold leading-tight">
                  {m.battingTeam.name}
                </h2>
                <span className={`text-xs font-mono ${th.muted}`}>{m.battingTeam.shortCode}</span>
              </div>
              <div className="col-span-1 flex justify-center">
                <span className={`px-3.5 py-1.5 rounded-full text-sm sm:text-xl font-display font-black shadow-md ${th.accentBg}`}>
                  VS
                </span>
              </div>
              <div className="col-span-5 flex flex-col items-center gap-2.5">
                <SafeImage
                  src={m.bowlingTeam.logoUrl}
                  alt={m.bowlingTeam.name}
                  fallbackText={m.bowlingTeam.shortCode}
                  accentColor={m.bowlingTeam.color}
                  className="w-16 h-16 sm:w-24 sm:h-24 rounded-full border-2 border-white/30 shadow-xl"
                />
                <h2 className="text-lg sm:text-3xl font-display font-extrabold leading-tight">
                  {m.bowlingTeam.name}
                </h2>
                <span className={`text-xs font-mono ${th.muted}`}>{m.bowlingTeam.shortCode}</span>
              </div>
            </div>
            <div className={`pt-3 border-t ${th.divider} text-xs sm:text-sm ${th.muted}`}>
              <p className="font-semibold">{m.matchTitle} · {m.venue}</p>
              {m.tossText && <p className={`mt-1 text-xs ${th.accent}`}>{m.tossText}</p>}
            </div>
          </div>
        )}

        {m.scene === 'toss_card' && (
          <div className={`max-w-3xl mx-auto rounded-[32px] border p-8 sm:p-10 text-center space-y-4 ${th.card}`}>
            <span className={`inline-block px-4 py-1 rounded-full text-xs font-display font-bold tracking-[0.22em] uppercase ${th.subTile} ${th.accent}`}>
              OFFICIAL TOSS UPDATE
            </span>
            <h1 className="text-2xl sm:text-4xl font-display font-extrabold leading-snug">
              {m.tossText || 'Toss coming up shortly'}
            </h1>
            <p className={`text-xs sm:text-sm ${th.muted}`}>
              {m.battingTeam.name} vs {m.bowlingTeam.name} · {m.venue}
            </p>
          </div>
        )}

        {m.scene === 'playing_xi' && (
          <div className={`max-w-5xl mx-auto rounded-[32px] border p-5 sm:p-7 ${th.card}`}>
            <div className={`text-center pb-3 mb-4 border-b ${th.divider}`}>
              <span className={`inline-block px-4 py-1 rounded-full text-[11px] font-display font-bold tracking-[0.2em] uppercase ${th.subTile} ${th.accent}`}>
                PLAYING XI · {m.matchTitle}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-6">
              {[
                { team: m.battingTeam, list: m.playingXIBatting },
                { team: m.bowlingTeam, list: m.playingXIBowling },
              ].map(({ team, list }, idx) => (
                <div key={idx} className="space-y-2">
                  <div
                    className="px-4 py-1.5 rounded-full text-white font-display font-bold text-xs sm:text-sm flex items-center justify-between shadow-sm"
                    style={{ backgroundColor: team.color || '#0A84FF' }}
                  >
                    <span>{team.name}</span>
                    <span className="font-mono text-[11px]">{team.shortCode}</span>
                  </div>
                  <ol className="grid grid-cols-1 gap-1.5 text-xs">
                    {(list.length > 0 ? list.slice(0, 11) : ['Add players in Control Panel → Scorecard & XI']).map(
                      (pName, i) => (
                        <li
                          key={i}
                          className={`px-3 py-1 rounded-full flex items-center gap-2 font-medium ${th.subTile}`}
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
          <div className={`max-w-4xl mx-auto rounded-[32px] border overflow-hidden ${th.card}`}>
            <div
              className="px-6 py-4 flex items-center justify-between text-white"
              style={{ backgroundColor: m.battingTeam.color || '#0A84FF' }}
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
            <div className="p-4 sm:p-6 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b ${th.divider} text-left ${th.muted}`}>
                    <th className="py-1.5 font-semibold">BATTER</th>
                    <th className="py-1.5 font-semibold">STATUS</th>
                    <th className="py-1.5 text-right font-semibold">R</th>
                    <th className="py-1.5 text-right font-semibold">B</th>
                    <th className="py-1.5 text-right font-semibold">4s</th>
                    <th className="py-1.5 text-right font-semibold">6s</th>
                    <th className="py-1.5 text-right font-semibold">SR</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${th.divider}`}>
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
              <div className={`mt-3 pt-2.5 border-t ${th.divider} flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono ${th.muted}`}>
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
          <div className={`max-w-4xl mx-auto rounded-[32px] border overflow-hidden ${th.card}`}>
            <div
              className="px-6 py-4 flex items-center justify-between text-white"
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
            <div className="p-4 sm:p-6 space-y-4">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b ${th.divider} text-left ${th.muted}`}>
                    <th className="py-1.5 font-semibold">BOWLER</th>
                    <th className="py-1.5 text-right font-semibold">O</th>
                    <th className="py-1.5 text-right font-semibold">M</th>
                    <th className="py-1.5 text-right font-semibold">R</th>
                    <th className="py-1.5 text-right font-semibold">W</th>
                    <th className="py-1.5 text-right font-semibold">ECON</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${th.divider}`}>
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
                <div className={`pt-2 border-t ${th.divider} text-[11px] ${th.muted}`}>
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
          <div className={`max-w-3xl mx-auto rounded-[32px] border p-6 sm:p-8 space-y-5 ${th.card}`}>
            <div className="text-center">
              <span className={`inline-block px-4 py-1 rounded-full text-xs font-display font-bold tracking-[0.2em] uppercase ${th.subTile} ${th.accent}`}>
                CURRENT PARTNERSHIP
              </span>
              <p className="mt-2 text-4xl sm:text-6xl font-mono font-black tabular-nums">
                {m.partnershipRuns}{' '}
                <span className={`text-lg sm:text-2xl font-semibold ${th.muted}`}>
                  ({m.partnershipBalls} balls)
                </span>
              </p>
            </div>
            <div className={`grid grid-cols-2 gap-4 pt-4 border-t ${th.divider}`}>
              {[m.striker, m.nonStriker].map((b, i) => (
                <div key={i} className={`p-4 rounded-2xl flex items-center justify-between ${th.subTile}`}>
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
          <div className={`max-w-3xl mx-auto rounded-[32px] border p-6 sm:p-8 space-y-5 text-center ${th.card}`}>
            {m.innings === 2 && runsNeeded !== null ? (
              <>
                <span className={`inline-block px-4 py-1 rounded-full text-xs font-display font-bold tracking-[0.2em] uppercase ${th.subTile} ${th.accent}`}>
                  CHASE EQUATION · TARGET {m.target}
                </span>
                <h1 className="text-3xl sm:text-5xl font-display font-extrabold">
                  {m.battingTeam.shortCode} NEED{' '}
                  <span className={th.accent}>{runsNeeded}</span> IN{' '}
                  <span className={th.accent}>{ballsRemaining}</span> BALLS
                </h1>
                <div className={`grid grid-cols-3 gap-4 pt-4 border-t ${th.divider} font-mono`}>
                  <div className={`p-3 rounded-2xl ${th.subTile}`}>
                    <p className={`text-xs ${th.muted}`}>Current RR</p>
                    <p className="text-2xl font-bold mt-0.5 tabular-nums">{crr}</p>
                  </div>
                  <div className={`p-3 rounded-2xl ${th.subTile}`}>
                    <p className={`text-xs ${th.muted}`}>Required RR</p>
                    <p className={`text-2xl font-bold mt-0.5 tabular-nums ${th.accent}`}>{rrr}</p>
                  </div>
                  <div className={`p-3 rounded-2xl ${th.subTile}`}>
                    <p className={`text-xs ${th.muted}`}>Wickets In Hand</p>
                    <p className="text-2xl font-bold mt-0.5 tabular-nums">
                      {Math.max(0, 10 - m.battingTeam.wickets)}
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <>
                <span className={`inline-block px-4 py-1 rounded-full text-xs font-display font-bold tracking-[0.2em] uppercase ${th.subTile} ${th.accent}`}>
                  PROJECTED SCORE · {m.totalOvers} OVERS
                </span>
                <p className={`text-sm ${th.muted}`}>
                  {m.battingTeam.name}: {m.battingTeam.runs}/{m.battingTeam.wickets} ({formatOvers(m.battingTeam.balls)} ov)
                </p>
                <div className="grid grid-cols-3 gap-4 pt-2 font-mono">
                  <div className={`p-4 rounded-2xl ${th.subTile}`}>
                    <p className={`text-xs ${th.muted}`}>At Current ({crr})</p>
                    <p className="text-3xl sm:text-4xl font-black mt-1 tabular-nums">{projAtCurr}</p>
                  </div>
                  <div className={`p-4 rounded-2xl ${th.subTile} ring-1 ring-current/15`}>
                    <p className={`text-xs ${th.accent}`}>At {(currentRRNum + 2).toFixed(1)} RPO</p>
                    <p className={`text-3xl sm:text-4xl font-black mt-1 tabular-nums ${th.accent}`}>{projAtPlus2}</p>
                  </div>
                  <div className={`p-4 rounded-2xl ${th.subTile}`}>
                    <p className={`text-xs ${th.muted}`}>At {(currentRRNum + 4).toFixed(1)} RPO</p>
                    <p className="text-3xl sm:text-4xl font-black mt-1 tabular-nums">{projAtPlus4}</p>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {(m.scene === 'player_profile' || m.scene === 'milestone') && (
          <div className={`max-w-3xl mx-auto rounded-[32px] border overflow-hidden ${th.card}`}>
            <div className={`p-6 sm:p-8 flex flex-wrap items-center gap-6 border-b ${th.divider}`}>
              <SafeImage
                src={m.spotlight.photoUrl}
                alt={m.spotlight.name}
                fallbackText={m.spotlight.name}
                accentColor={m.battingTeam.color}
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-white/30 shadow-xl"
              />
              <div className="min-w-0 flex-1">
                <span className={`inline-block px-3.5 py-1 rounded-full text-[11px] font-display font-bold tracking-[0.18em] uppercase ${th.subTile} ${th.accent}`}>
                  {m.scene === 'milestone'
                    ? m.spotlight.badge || 'MILESTONE ACHIEVED!'
                    : m.spotlight.badge || 'PLAYER SPOTLIGHT'}
                </span>
                <h1 className="mt-2 text-3xl sm:text-5xl font-display font-extrabold truncate">
                  {m.spotlight.name || m.striker.name}
                </h1>
                <p className={`text-sm mt-1 ${th.muted}`}>
                  {[m.spotlight.team, m.spotlight.role].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-3 p-5 text-center font-mono">
              {(m.spotlight.stats?.length ? m.spotlight.stats : []).slice(0, 4).map((st, idx) => (
                <div key={idx} className={`p-3 rounded-2xl ${th.subTile}`}>
                  <p className={`text-[10px] font-semibold ${th.muted}`}>{st.label}</p>
                  <p className={`text-xl sm:text-2xl font-extrabold mt-0.5 tabular-nums ${th.accent}`}>{st.value}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {m.scene === 'innings_break' && (
          <div className={`max-w-3xl mx-auto rounded-[32px] border p-8 sm:p-10 text-center space-y-4 ${th.card}`}>
            <span className={`inline-block px-4 py-1 rounded-full text-xs font-display font-bold tracking-[0.22em] uppercase ${th.subTile} ${th.accent}`}>
              INNINGS BREAK
            </span>
            <h1 className="text-3xl sm:text-5xl font-display font-extrabold tabular-nums">
              {m.battingTeam.name}: {m.battingTeam.runs}/{m.battingTeam.wickets}
            </h1>
            <p className={`text-base font-mono ${th.muted}`}>
              Overs: {formatOvers(m.battingTeam.balls)}/{m.totalOvers} · CRR {crr}
            </p>
            <div className={`inline-block px-6 py-2 rounded-full text-sm sm:text-lg font-display font-black shadow-md ${th.accentBg}`}>
              {m.bowlingTeam.name} NEED {m.battingTeam.runs + 1} RUNS TO WIN
            </div>
          </div>
        )}

        {m.scene === 'match_summary' && (
          <div className={`max-w-4xl mx-auto rounded-[32px] border p-6 sm:p-9 text-center space-y-5 ${th.card}`}>
            <span className={`inline-block px-4 py-1 rounded-full text-xs font-display font-bold tracking-[0.22em] uppercase ${th.subTile} ${th.accent}`}>
              MATCH SUMMARY · {m.seriesName}
            </span>
            <h1 className="text-2xl sm:text-4xl font-display font-extrabold">
              {m.resultText || m.statusText || `${m.battingTeam.name} vs ${m.bowlingTeam.name}`}
            </h1>
            <div className="grid grid-cols-2 gap-4 font-mono">
              <div className={`p-4 rounded-2xl ${th.subTile}`}>
                <p className="text-xs font-display font-bold">{m.bowlingTeam.name}</p>
                <p className="text-2xl font-black mt-1 tabular-nums">
                  {m.firstInningsSummary || `${m.bowlingTeam.runs}/${m.bowlingTeam.wickets}`}
                </p>
              </div>
              <div className={`p-4 rounded-2xl ${th.subTile}`}>
                <p className="text-xs font-display font-bold">{m.battingTeam.name}</p>
                <p className={`text-2xl font-black mt-1 tabular-nums ${th.accent}`}>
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
          <div className={`max-w-3xl mx-auto rounded-[32px] border p-8 sm:p-10 text-center space-y-3 ${th.card}`}>
            <span className={`inline-block px-4 py-1 rounded-full text-xs font-display font-bold tracking-[0.22em] uppercase ${th.subTile} ${th.accent}`}>
              {m.seriesName}
            </span>
            <h1 className="text-3xl sm:text-5xl font-display font-extrabold">
              {m.customBannerTitle || 'REHAN CRICKET LIVE'}
            </h1>
            <p className={`text-sm sm:text-lg ${th.muted}`}>{m.customBannerSubtitle}</p>
          </div>
        )}
      </div>

      {/* Bottom Stack: Apple Dynamic Island Event Popup + Floating Capsule Score Strip */}
      <div className="space-y-2.5">
        {stingerInfo && (
          <div className="flex justify-center">
            <div
              className={`px-8 sm:px-12 py-2.5 sm:py-3 rounded-full border text-center animate-pulse ${stingerInfo.bg} ${stingerInfo.ring}`}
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
          <div className={`rounded-[28px] border overflow-hidden ${th.bar}`}>
            <div className="grid grid-cols-12 items-stretch">
              {/* Team Capsule & Primary Score */}
              <div
                className="col-span-4 sm:col-span-3 px-3.5 sm:px-4 py-2.5 text-white flex items-center justify-between gap-2 rounded-r-3xl shadow-md"
                style={{ backgroundColor: m.battingTeam.color || '#0A84FF' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <SafeImage
                    src={m.battingTeam.logoUrl}
                    alt={m.battingTeam.name}
                    fallbackText={m.battingTeam.shortCode}
                    accentColor="rgba(0,0,0,0.35)"
                    className="w-8 h-8 rounded-full hidden sm:flex shrink-0 ring-1 ring-white/30"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm sm:text-base font-display font-black tracking-wide">
                        {m.battingTeam.shortCode}
                      </span>
                      {m.powerplayActive && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-black/30 font-mono font-bold">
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
              <div className={`col-span-4 sm:col-span-3 px-3 py-2 border-l ${th.divider} flex flex-col justify-center gap-0.5 text-[11px] sm:text-xs font-mono`}>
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
              <div className={`hidden sm:flex sm:col-span-3 px-3 py-2 border-l ${th.divider} flex-col items-center justify-center text-center`}>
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
              <div className={`col-span-4 sm:col-span-3 px-3 py-2 border-l ${th.divider} flex flex-col justify-center gap-1`}>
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
              <div className={`px-4 py-1.5 bg-black/25 border-t ${th.divider} flex items-center justify-between gap-4 text-[10px] font-medium`}>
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
