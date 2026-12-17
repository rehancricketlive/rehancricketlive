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
  { bg: string; panel: string; accent: string; text: string; muted: string }
> = {
  royal_gold: {
    bg: 'bg-gradient-to-br from-[#071428] via-[#0B1F3A] to-[#132C4E]',
    panel: 'bg-[#0B1F3A]/95 border-[#E5B84B]/35',
    accent: 'text-[#E5B84B]',
    text: 'text-white',
    muted: 'text-slate-300',
  },
  navy_studio: {
    bg: 'bg-[#081222]',
    panel: 'bg-[#0F1D33]/95 border-blue-400/25',
    accent: 'text-sky-400',
    text: 'text-white',
    muted: 'text-slate-300',
  },
  arctic_light: {
    bg: 'bg-gradient-to-br from-[#EBF3FC] via-white to-[#DCEBFA]',
    panel: 'bg-white/95 border-[#0B1F3A]/15',
    accent: 'text-[#1D4ED8]',
    text: 'text-[#0B1F3A]',
    muted: 'text-slate-600',
  },
  emerald_pitch: {
    bg: 'bg-gradient-to-br from-[#051B14] via-[#082B20] to-[#0D3B2C]',
    panel: 'bg-[#072219]/95 border-emerald-400/30',
    accent: 'text-emerald-300',
    text: 'text-white',
    muted: 'text-emerald-100/75',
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
        previewMode ? 'aspect-video rounded-xl border border-slate-300 dark:border-slate-700 p-6' : 'min-h-screen p-8 sm:p-12'
      } ${isChroma ? 'bg-[#00B140]' : style.bg} ${style.text}`}
      style={
        !isChroma && customBg
          ? { backgroundImage: `url(${customBg})`, backgroundSize: 'cover', backgroundPosition: 'center' }
          : undefined
      }
    >
      {/* Top Broadcast Bar */}
      <div className="flex items-start justify-between gap-4">
        <div className={`px-4 py-2.5 rounded-xl border flex items-center gap-3 shadow-lg ${style.panel}`}>
          <SafeImage
            src={t?.logoUrl}
            alt={t?.name || 'Tournament'}
            fallbackText={t?.name || 'RCL'}
            accentColor="#1D4ED8"
            className="w-9 h-9 rounded-lg"
          />
          <div>
            <p className="text-xs font-display font-bold tracking-wide">
              {t?.name || 'REHAN CRICKET LIVE'}
            </p>
            <p className={`text-[11px] ${style.muted}`}>
              {t?.season || 'Official Auction'} · {live?.status?.toUpperCase() || 'STANDBY'}
            </p>
          </div>
        </div>

        {cfg?.showSponsorBanner && activeSponsor && (
          <div className={`px-4 py-2 rounded-xl border flex items-center gap-3 shadow-lg ${style.panel}`}>
            <span className={`text-[10px] font-medium ${style.muted}`}>
              {activeSponsor.tierLabel || 'Sponsor'}
            </span>
            {sanitizeHttpUrl(activeSponsor.bannerUrl) ? (
              <img
                src={sanitizeHttpUrl(activeSponsor.bannerUrl) ?? ''}
                alt={activeSponsor.name}
                referrerPolicy="no-referrer"
                className="h-7 object-contain max-w-32"
              />
            ) : (
              <span className={`text-xs font-display font-bold ${style.accent}`}>
                {activeSponsor.name}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Center / Primary Scene */}
      <div className="my-auto py-4">
        {(scene === 'full_auction' || scene === 'player_intro') && (
          <div className={`max-w-4xl mx-auto rounded-2xl border overflow-hidden shadow-2xl ${style.panel}`}>
            {player ? (
              <>
                <div className="p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6 border-b border-current/10">
                  <div className="flex items-center gap-5 min-w-0">
                    <SafeImage
                      src={player.photoUrl}
                      alt={player.fullName}
                      fallbackText={player.fullName}
                      accentColor="#1D4ED8"
                      className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-2 border-[#E5B84B]/50"
                    />
                    <div className="min-w-0">
                      <p className={`text-xs font-semibold ${style.accent}`}>
                        {player.playerCode} · {player.categoryName} · {player.role}
                      </p>
                      <h1 className="mt-1 text-3xl sm:text-5xl font-display font-bold tracking-tight truncate">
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
                      <p className={`mt-1 text-xs font-mono tabular-nums ${style.muted}`}>
                        Clock 00:{String(countdown).padStart(2, '0')}
                      </p>
                    </div>
                  )}
                </div>

                <div className="px-6 sm:px-8 py-5 grid grid-cols-5 gap-4 text-center">
                  <div>
                    <p className={`text-[11px] ${style.muted}`}>Matches</p>
                    <p className="text-xl font-mono font-bold tabular-nums">{player.stats.matches}</p>
                  </div>
                  <div>
                    <p className={`text-[11px] ${style.muted}`}>Runs</p>
                    <p className="text-xl font-mono font-bold tabular-nums">{player.stats.runs}</p>
                  </div>
                  <div>
                    <p className={`text-[11px] ${style.muted}`}>Wickets</p>
                    <p className="text-xl font-mono font-bold tabular-nums">{player.stats.wickets}</p>
                  </div>
                  <div>
                    <p className={`text-[11px] ${style.muted}`}>Strike Rate</p>
                    <p className="text-xl font-mono font-bold tabular-nums">
                      {player.stats.strikeRate.toFixed(1)}
                    </p>
                  </div>
                  <div>
                    <p className={`text-[11px] ${style.muted}`}>Base Price</p>
                    <p className="text-xl font-mono font-bold tabular-nums">
                      {formatCurrency(player.basePrice, currency, unit)}
                    </p>
                  </div>
                </div>

                {scene === 'full_auction' && (
                  <div className="px-6 sm:px-8 py-4 bg-black/15 flex items-center justify-between">
                    <span className={`text-xs ${style.muted}`}>Leading Franchise</span>
                    {leader ? (
                      <div className="flex items-center gap-3">
                        <SafeImage
                          src={leader.logoUrl}
                          alt={leader.name}
                          fallbackText={leader.shortCode}
                          accentColor={leader.color}
                          className="w-8 h-8 rounded-lg"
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
          <div className={`max-w-3xl mx-auto rounded-2xl border p-8 text-center space-y-4 shadow-2xl ${style.panel}`}>
            <p className="text-sm font-display font-bold tracking-widest text-emerald-400">SOLD</p>
            <h1 className="text-4xl sm:text-6xl font-display font-bold tracking-tight">
              {lastFinalizedPlayer.fullName}
            </h1>
            <p className={`text-lg ${style.muted}`}>
              {lastFinalizedPlayer.role} · {lastFinalizedPlayer.categoryName}
            </p>
            <div className="pt-4 flex flex-wrap items-center justify-center gap-6">
              {lastFinalizedTeam && (
                <div className="flex items-center gap-3">
                  <SafeImage
                    src={lastFinalizedTeam.logoUrl}
                    alt={lastFinalizedTeam.name}
                    fallbackText={lastFinalizedTeam.shortCode}
                    accentColor={lastFinalizedTeam.color}
                    className="w-12 h-12 rounded-xl"
                  />
                  <span className="text-2xl font-display font-bold">{lastFinalizedTeam.name}</span>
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
          <div className={`max-w-3xl mx-auto rounded-2xl border p-8 text-center space-y-3 shadow-2xl ${style.panel}`}>
            <p className="text-sm font-display font-bold tracking-widest text-red-400">UNSOLD</p>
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
          <div className={`max-w-3xl mx-auto rounded-2xl border p-8 space-y-5 shadow-2xl ${style.panel}`}>
            <div className="flex items-center gap-4">
              <SafeImage
                src={featuredTeam.logoUrl}
                alt={featuredTeam.name}
                fallbackText={featuredTeam.shortCode}
                accentColor={featuredTeam.color}
                className="w-16 h-16 rounded-2xl"
              />
              <div>
                <p className={`text-xs font-semibold ${style.accent}`}>FRANCHISE SPOTLIGHT</p>
                <h1 className="text-3xl font-display font-bold">{featuredTeam.name}</h1>
                <p className={`text-xs ${style.muted}`}>Owner: {featuredTeam.ownerName || '—'}</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 pt-3 border-t border-current/10">
              <div>
                <p className={`text-xs ${style.muted}`}>Squad</p>
                <p className="text-2xl font-mono font-bold tabular-nums">
                  {featuredTeam.totalPlayers}/{featuredTeam.maxSquadSize}
                </p>
              </div>
              <div>
                <p className={`text-xs ${style.muted}`}>Spent</p>
                <p className="text-2xl font-mono font-bold tabular-nums">
                  {formatCurrency(featuredTeam.totalSpent, currency, unit)}
                </p>
              </div>
              <div>
                <p className={`text-xs ${style.muted}`}>Remaining Purse</p>
                <p className={`text-2xl font-mono font-bold tabular-nums ${style.accent}`}>
                  {formatCurrency(featuredTeam.remainingPurse, currency, unit)}
                </p>
              </div>
            </div>
          </div>
        )}

        {scene === 'auction_break' && (
          <div className={`max-w-2xl mx-auto rounded-2xl border p-10 text-center space-y-2 shadow-2xl ${style.panel}`}>
            <p className={`text-xs font-semibold tracking-widest ${style.accent}`}>AUCTION BREAK</p>
            <h1 className="text-3xl sm:text-4xl font-display font-bold">
              {cfg?.breakMessage || 'Resuming Shortly'}
            </h1>
            <p className={`text-sm ${style.muted}`}>{t?.name}</p>
          </div>
        )}

        {scene === 'announcement' && (
          <div className={`max-w-3xl mx-auto rounded-2xl border p-10 text-center space-y-3 shadow-2xl ${style.panel}`}>
            <p className={`text-xs font-semibold tracking-widest ${style.accent}`}>ANNOUNCEMENT</p>
            <h1 className="text-3xl sm:text-5xl font-display font-bold">
              {cfg?.announcementHeadline || t?.name}
            </h1>
            <p className={`text-base ${style.muted}`}>{cfg?.announcementBody}</p>
          </div>
        )}
      </div>

      {/* Bottom Lower-Third / LIVE Bidding Bar */}
      {(scene === 'live_bidding' || cfg?.showLowerThird) && (
        <div className={`rounded-xl border overflow-hidden shadow-2xl ${style.panel}`}>
          {scene === 'live_bidding' && player ? (
            <div className="grid grid-cols-12 items-stretch">
              <div className="col-span-6 px-5 py-3.5 flex items-center gap-3.5">
                <SafeImage
                  src={player.photoUrl}
                  alt={player.fullName}
                  fallbackText={player.fullName}
                  className="w-12 h-12 rounded-lg"
                />
                <div className="min-w-0">
                  <p className={`text-[11px] font-semibold ${style.accent}`}>
                    {player.playerCode} · {player.role} · {player.categoryName}
                  </p>
                  <p className="text-xl font-display font-bold truncate">{player.fullName}</p>
                </div>
              </div>
              <div className="col-span-3 px-4 py-3.5 border-l border-current/10 flex flex-col justify-center">
                <p className={`text-[10px] ${style.muted}`}>Leading Team</p>
                <p className="text-sm font-display font-bold truncate">
                  {leader ? leader.name : 'No Bid'}
                </p>
              </div>
              <div className="col-span-3 px-5 py-3.5 bg-[#1D4ED8] text-white flex flex-col justify-center text-right">
                <p className="text-[10px] text-blue-100">
                  {leader ? 'Current Bid' : 'Base'} · 00:{String(countdown).padStart(2, '0')}
                </p>
                <p className="text-xl font-mono font-bold tabular-nums">
                  {formatCurrency(live?.currentBid ?? player.basePrice, currency, unit)}
                </p>
              </div>
            </div>
          ) : (
            <div className="px-5 py-3 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-display font-bold">
                  {cfg?.lowerThirdTitle || t?.name || 'REHAN CRICKET LIVE'}
                </p>
                <p className={`text-xs ${style.muted}`}>
                  {cfg?.lowerThirdSubtitle || t?.season || ''}
                </p>
              </div>
              <span className={`text-xs font-mono font-semibold tabular-nums ${style.accent}`}>
                Sold: {data.players.filter((p) => p.auctionStatus === 'sold').length}/{data.players.length}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
