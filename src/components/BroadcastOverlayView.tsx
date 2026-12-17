import { useSearchParams } from 'react-router-dom';
import { useServerCountdown, useTournamentData } from '../hooks/useTournamentData';
import {
  formatCurrency,
  sanitizeHttpUrl,
  type BroadcastTheme,
} from '../types/auction';
import { SafeImage } from './SafeImage';
import { firebaseServices } from '../services/firebase';
import { CricketOverlayView } from './CricketOverlayView';

const THEME_STYLES: Record<
  BroadcastTheme,
  {
    bg: string;
    panel: string;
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
    panel: 'bg-[#0A182D]/78 backdrop-blur-2xl border-[#E5B84B]/30 ring-1 ring-inset ring-white/12 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.8)]',
    subTile: 'bg-white/[0.06] border border-white/[0.09]',
    accent: 'text-[#F5C75B]',
    accentBg: 'bg-gradient-to-r from-[#D49E2A] to-[#F5C75B] text-[#081222]',
    text: 'text-white',
    muted: 'text-slate-300',
    divider: 'border-white/12',
  },
  navy_studio: {
    bg: 'bg-[radial-gradient(ellipse_at_top,#12294A_0%,#081222_58%,#040811_100%)]',
    panel: 'bg-[#0C1B33]/80 backdrop-blur-2xl border-sky-300/25 ring-1 ring-inset ring-white/12 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.8)]',
    subTile: 'bg-white/[0.06] border border-white/[0.09]',
    accent: 'text-sky-300',
    accentBg: 'bg-gradient-to-r from-[#0A84FF] to-[#38BDF8] text-white',
    text: 'text-white',
    muted: 'text-slate-300',
    divider: 'border-white/12',
  },
  arctic_light: {
    bg: 'bg-[radial-gradient(ellipse_at_top,#FFFFFF_0%,#EBF3FC_52%,#D5E5F7_100%)]',
    panel: 'bg-white/82 backdrop-blur-2xl border-white/90 ring-1 ring-inset ring-black/[0.07] shadow-[0_24px_60px_-14px_rgba(15,23,42,0.22)]',
    subTile: 'bg-slate-900/[0.04] border border-slate-900/[0.07]',
    accent: 'text-[#0066CC]',
    accentBg: 'bg-gradient-to-r from-[#0066CC] to-[#0A84FF] text-white',
    text: 'text-[#0B1626]',
    muted: 'text-slate-600',
    divider: 'border-slate-900/10',
  },
  emerald_pitch: {
    bg: 'bg-[radial-gradient(ellipse_at_top,#0C3E2E_0%,#061E16_58%,#030D0A_100%)]',
    panel: 'bg-[#072118]/80 backdrop-blur-2xl border-emerald-300/28 ring-1 ring-inset ring-white/12 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.8)]',
    subTile: 'bg-white/[0.06] border border-white/[0.09]',
    accent: 'text-[#34D399]',
    accentBg: 'bg-gradient-to-r from-[#059669] to-[#10B981] text-[#04140E]',
    text: 'text-white',
    muted: 'text-emerald-100/80',
    divider: 'border-white/12',
  },
};

interface OverlayCanvasProps {
  tournamentId?: string;
  previewMode?: boolean;
}

export function BroadcastOverlayView({ tournamentId, previewMode = false }: OverlayCanvasProps) {
  const [params] = useSearchParams();
  const modeParam = params.get('mode');
  const queryTournament = tournamentId || params.get('tournament') || undefined;
  const queryChroma = params.get('chroma') === '1';

  const data = useTournamentData(queryTournament);
  const countdown = useServerCountdown(data.liveAuction, data.serverOffsetMs);

  if (!previewMode && modeParam === 'cricket') {
    return <CricketOverlayView matchId={params.get('match') || queryTournament || 'live-main'} />;
  }

  if (!firebaseServices.configured) {
    return (
      <div className="min-h-screen bg-[#081222] text-white flex items-center justify-center p-6 text-center text-sm">
        Firebase environment variables are required to load the live broadcast overlay.
      </div>
    );
  }

  const t = data.activeTournament;
  const cfg = data.broadcast;
  const live = data.liveAuction;
  const scene = cfg?.scene || 'full_auction';
  const themeKey: BroadcastTheme =
    (params.get('theme') as BroadcastTheme) || cfg?.theme || 'royal_gold';
  const style = THEME_STYLES[themeKey] ?? THEME_STYLES.royal_gold;
  const isChroma = queryChroma || Boolean(cfg?.chromaKeyEnabled);
  const customBg = sanitizeHttpUrl(cfg?.customBackgroundUrl);

  const currency = t?.rules.currency ?? 'PKR';
  const unit = t?.rules.currencyUnitLabel ?? 'L';
  const player = data.currentPlayer;
  const leader = data.highestBidderTeam;

  const lastFinalizedPlayer = live?.lastFinalizedPlayerId
    ? data.players.find((p) => p.id === live.lastFinalizedPlayerId) ?? player
    : player;
  const lastFinalizedTeam = live?.lastFinalizedTeamId
    ? data.teams.find((tm) => tm.id === live.lastFinalizedTeamId) ?? leader
    : leader;

  const featuredTeam = cfg?.featuredTeamId
    ? data.teams.find((tm) => tm.id === cfg.featuredTeamId) ?? data.teams[0] ?? null
    : data.teams[0] ?? null;

  const activeSponsor = cfg?.activeSponsorId
    ? data.sponsors.find((s) => s.id === cfg.activeSponsorId && s.active) ?? null
    : data.sponsors.find((s) => s.active) ?? null;

  return (
    <div
      className={`relative w-full overflow-hidden flex flex-col justify-between ${
        previewMode
          ? 'aspect-video rounded-3xl border border-black/15 dark:border-white/15 p-5 sm:p-6'
          : 'min-h-screen p-8 sm:p-12'
      } ${isChroma ? 'bg-[#00B140]' : style.bg} ${style.text}`}
      style={
        !isChroma && customBg
          ? { backgroundImage: `url(${customBg})`, backgroundSize: 'cover', backgroundPosition: 'center' }
          : undefined
      }
    >
      {/* Top Apple Frosted Capsules */}
      <div className="flex items-start justify-between gap-4">
        <div className={`px-4 py-2 rounded-full border flex items-center gap-3 ${style.panel}`}>
          <SafeImage
            src={t?.logoUrl}
            alt={t?.name || 'Tournament'}
            fallbackText={t?.name || 'RCL'}
            accentColor="#0A84FF"
            className="w-8 h-8 rounded-full ring-1 ring-white/25"
          />
          <div>
            <p className="text-xs font-display font-bold tracking-wide leading-tight">
              {t?.name || 'REHAN CRICKET LIVE'}
            </p>
            <p className={`text-[10px] ${style.muted}`}>
              {t?.season || 'Official Auction'} · {live?.status?.toUpperCase() || 'STANDBY'}
            </p>
          </div>
        </div>

        {cfg?.showSponsorBanner && activeSponsor && (
          <div className={`px-4 py-2 rounded-full border flex items-center gap-3 ${style.panel}`}>
            <span className={`text-[10px] font-medium ${style.muted}`}>
              {activeSponsor.tierLabel || 'Sponsor'}
            </span>
            {sanitizeHttpUrl(activeSponsor.bannerUrl) ? (
              <img
                src={sanitizeHttpUrl(activeSponsor.bannerUrl) ?? ''}
                alt={activeSponsor.name}
                referrerPolicy="no-referrer"
                className="h-6 object-contain max-w-32"
              />
            ) : (
              <span className={`text-xs font-display font-bold ${style.accent}`}>
                {activeSponsor.name}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Center / Primary Apple Glass Scene */}
      <div className="my-auto py-4">
        {(scene === 'full_auction' || scene === 'player_intro') && (
          <div className={`max-w-4xl mx-auto rounded-[32px] border overflow-hidden ${style.panel}`}>
            {player ? (
              <>
                <div className={`p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6 border-b ${style.divider}`}>
                  <div className="flex items-center gap-5 min-w-0">
                    <SafeImage
                      src={player.photoUrl}
                      alt={player.fullName}
                      fallbackText={player.fullName}
                      accentColor="#0A84FF"
                      className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-white/30 shadow-xl"
                    />
                    <div className="min-w-0">
                      <span className={`inline-block px-3 py-0.5 rounded-full text-[11px] font-semibold ${style.subTile} ${style.accent}`}>
                        {player.playerCode} · {player.categoryName} · {player.role}
                      </span>
                      <h1 className="mt-2 text-3xl sm:text-5xl font-display font-bold tracking-tight truncate">
                        {player.fullName}
                      </h1>
                      <p className={`mt-1 text-sm ${style.muted}`}>
                        {[player.battingStyle, player.bowlingStyle, player.city]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </div>
                  {scene === 'full_auction' && (
                    <div className="text-right shrink-0">
                      <p className={`text-xs ${style.muted}`}>
                        {leader ? 'Current Bid' : 'Base Price'}
                      </p>
                      <p className={`text-4xl sm:text-5xl font-mono font-bold tabular-nums ${style.accent}`}>
                        {formatCurrency(live?.currentBid ?? player.basePrice, currency, unit)}
                      </p>
                      <span className={`inline-block mt-1.5 px-3 py-0.5 rounded-full text-xs font-mono tabular-nums ${style.subTile} ${style.muted}`}>
                        Clock 00:{String(countdown).padStart(2, '0')}
                      </span>
                    </div>
                  )}
                </div>

                <div className="px-6 sm:px-8 py-5 grid grid-cols-5 gap-3 text-center">
                  {[
                    ['Matches', player.stats.matches],
                    ['Runs', player.stats.runs],
                    ['Wickets', player.stats.wickets],
                    ['Strike Rate', player.stats.strikeRate.toFixed(1)],
                    ['Base Price', formatCurrency(player.basePrice, currency, unit)],
                  ].map(([label, value]) => (
                    <div key={String(label)} className={`p-3 rounded-2xl ${style.subTile}`}>
                      <p className={`text-[11px] ${style.muted}`}>{label}</p>
                      <p className="text-xl font-mono font-bold tabular-nums mt-0.5">{value}</p>
                    </div>
                  ))}
                </div>

                {scene === 'full_auction' && (
                  <div className={`px-6 sm:px-8 py-4 bg-black/20 border-t ${style.divider} flex items-center justify-between`}>
                    <span className={`text-xs ${style.muted}`}>Leading Franchise</span>
                    {leader ? (
                      <div className="flex items-center gap-3">
                        <SafeImage
                          src={leader.logoUrl}
                          alt={leader.name}
                          fallbackText={leader.shortCode}
                          accentColor={leader.color}
                          className="w-8 h-8 rounded-full ring-1 ring-white/25"
                        />
                        <span className="text-lg font-display font-bold">{leader.name}</span>
                      </div>
                    ) : (
                      <span className={`text-sm ${style.muted}`}>Awaiting Opening Bid</span>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="p-12 text-center">
                <p className="text-2xl font-display font-bold">
                  {t?.name || 'REHAN CRICKET LIVE'}
                </p>
                <p className={`mt-1 text-sm ${style.muted}`}>Next player lot starting shortly</p>
              </div>
            )}
          </div>
        )}

        {scene === 'sold' && lastFinalizedPlayer && (
          <div className={`max-w-3xl mx-auto rounded-[32px] border p-8 sm:p-10 text-center space-y-4 ${style.panel}`}>
            <span className="inline-block px-5 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-display font-extrabold tracking-widest">
              SOLD
            </span>
            <h1 className="text-4xl sm:text-6xl font-display font-bold tracking-tight">
              {lastFinalizedPlayer.fullName}
            </h1>
            <p className={`text-lg ${style.muted}`}>
              {lastFinalizedPlayer.role} · {lastFinalizedPlayer.categoryName}
            </p>
            <div className="pt-4 flex flex-wrap items-center justify-center gap-6">
              {lastFinalizedTeam && (
                <div className={`px-4 py-2 rounded-full flex items-center gap-3 ${style.subTile}`}>
                  <SafeImage
                    src={lastFinalizedTeam.logoUrl}
                    alt={lastFinalizedTeam.name}
                    fallbackText={lastFinalizedTeam.shortCode}
                    accentColor={lastFinalizedTeam.color}
                    className="w-10 h-10 rounded-full"
                  />
                  <span className="text-xl font-display font-bold">{lastFinalizedTeam.name}</span>
                </div>
              )}
              <span className={`text-4xl font-mono font-bold tabular-nums ${style.accent}`}>
                {formatCurrency(
                  live?.lastFinalizedAmount ?? lastFinalizedPlayer.soldPrice ?? 0,
                  currency,
                  unit
                )}
              </span>
            </div>
          </div>
        )}

        {scene === 'unsold' && lastFinalizedPlayer && (
          <div className={`max-w-3xl mx-auto rounded-[32px] border p-8 sm:p-10 text-center space-y-3 ${style.panel}`}>
            <span className="inline-block px-5 py-1 rounded-full bg-red-500/90 text-white text-xs font-display font-extrabold tracking-widest">
              UNSOLD
            </span>
            <h1 className="text-4xl sm:text-5xl font-display font-bold">
              {lastFinalizedPlayer.fullName}
            </h1>
            <p className={`text-sm ${style.muted}`}>
              {lastFinalizedPlayer.playerCode} · {lastFinalizedPlayer.role} · Base{' '}
              {formatCurrency(lastFinalizedPlayer.basePrice, currency, unit)}
            </p>
          </div>
        )}

        {scene === 'team_info' && featuredTeam && (
          <div className={`max-w-3xl mx-auto rounded-[32px] border p-8 space-y-5 ${style.panel}`}>
            <div className="flex items-center gap-4">
              <SafeImage
                src={featuredTeam.logoUrl}
                alt={featuredTeam.name}
                fallbackText={featuredTeam.shortCode}
                accentColor={featuredTeam.color}
                className="w-16 h-16 rounded-full ring-2 ring-white/25"
              />
              <div>
                <span className={`inline-block px-3 py-0.5 rounded-full text-[11px] font-semibold ${style.subTile} ${style.accent}`}>
                  FRANCHISE SPOTLIGHT
                </span>
                <h1 className="mt-1 text-3xl font-display font-bold">{featuredTeam.name}</h1>
                <p className={`text-xs ${style.muted}`}>Owner: {featuredTeam.ownerName || '—'}</p>
              </div>
            </div>
            <div className={`grid grid-cols-3 gap-4 pt-4 border-t ${style.divider}`}>
              <div className={`p-3.5 rounded-2xl ${style.subTile}`}>
                <p className={`text-xs ${style.muted}`}>Squad</p>
                <p className="text-2xl font-mono font-bold tabular-nums mt-0.5">
                  {featuredTeam.totalPlayers}/{featuredTeam.maxSquadSize}
                </p>
              </div>
              <div className={`p-3.5 rounded-2xl ${style.subTile}`}>
                <p className={`text-xs ${style.muted}`}>Spent</p>
                <p className="text-2xl font-mono font-bold tabular-nums mt-0.5">
                  {formatCurrency(featuredTeam.totalSpent, currency, unit)}
                </p>
              </div>
              <div className={`p-3.5 rounded-2xl ${style.subTile}`}>
                <p className={`text-xs ${style.muted}`}>Remaining Purse</p>
                <p className={`text-2xl font-mono font-bold tabular-nums mt-0.5 ${style.accent}`}>
                  {formatCurrency(featuredTeam.remainingPurse, currency, unit)}
                </p>
              </div>
            </div>
          </div>
        )}

        {scene === 'auction_break' && (
          <div className={`max-w-2xl mx-auto rounded-[32px] border p-10 text-center space-y-2 ${style.panel}`}>
            <span className={`inline-block px-4 py-1 rounded-full text-xs font-semibold tracking-widest ${style.subTile} ${style.accent}`}>
              AUCTION BREAK
            </span>
            <h1 className="text-3xl sm:text-4xl font-display font-bold pt-2">
              {cfg?.breakMessage || 'Resuming Shortly'}
            </h1>
            <p className={`text-sm ${style.muted}`}>{t?.name}</p>
          </div>
        )}

        {scene === 'announcement' && (
          <div className={`max-w-3xl mx-auto rounded-[32px] border p-10 text-center space-y-3 ${style.panel}`}>
            <span className={`inline-block px-4 py-1 rounded-full text-xs font-semibold tracking-widest ${style.subTile} ${style.accent}`}>
              ANNOUNCEMENT
            </span>
            <h1 className="text-3xl sm:text-5xl font-display font-bold">
              {cfg?.announcementHeadline || t?.name}
            </h1>
            <p className={`text-base ${style.muted}`}>{cfg?.announcementBody}</p>
          </div>
        )}
      </div>

      {/* Bottom Apple Capsule Lower-Third Bar */}
      {(scene === 'live_bidding' || cfg?.showLowerThird) && (
        <div className={`rounded-full border overflow-hidden ${style.panel}`}>
          {scene === 'live_bidding' && player ? (
            <div className="grid grid-cols-12 items-stretch">
              <div className="col-span-6 px-5 py-3 flex items-center gap-3.5">
                <SafeImage
                  src={player.photoUrl}
                  alt={player.fullName}
                  fallbackText={player.fullName}
                  className="w-11 h-11 rounded-full ring-1 ring-white/25"
                />
                <div className="min-w-0">
                  <p className={`text-[11px] font-semibold ${style.accent}`}>
                    {player.playerCode} · {player.role} · {player.categoryName}
                  </p>
                  <p className="text-xl font-display font-bold truncate">{player.fullName}</p>
                </div>
              </div>
              <div className={`col-span-3 px-4 py-3 border-l ${style.divider} flex flex-col justify-center`}>
                <p className={`text-[10px] ${style.muted}`}>Leading Team</p>
                <p className="text-sm font-display font-bold truncate">
                  {leader ? leader.name : 'No Bid'}
                </p>
              </div>
              <div className={`col-span-3 px-6 py-3 flex flex-col justify-center text-right ${style.accentBg}`}>
                <p className="text-[10px] opacity-85 font-semibold">
                  {leader ? 'Current Bid' : 'Base'} · 00:{String(countdown).padStart(2, '0')}
                </p>
                <p className="text-xl font-mono font-bold tabular-nums">
                  {formatCurrency(live?.currentBid ?? player.basePrice, currency, unit)}
                </p>
              </div>
            </div>
          ) : (
            <div className="px-6 py-3 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-display font-bold">
                  {cfg?.lowerThirdTitle || t?.name || 'REHAN CRICKET LIVE'}
                </p>
                <p className={`text-xs ${style.muted}`}>
                  {cfg?.lowerThirdSubtitle || t?.season || ''}
                </p>
              </div>
              <span className={`px-3.5 py-1 rounded-full text-xs font-mono font-semibold tabular-nums ${style.subTile} ${style.accent}`}>
                Sold: {data.players.filter((p) => p.auctionStatus === 'sold').length}/{data.players.length}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
