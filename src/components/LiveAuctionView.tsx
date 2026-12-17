import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Maximize2, Minimize2, Trophy, Tv, Wifi, WifiOff } from 'lucide-react';
import { usePlatformStyle } from '../context/PlatformStyleContext';
import { useServerCountdown, useTournamentData } from '../hooks/useTournamentData';
import { formatCurrency } from '../types/auction';
import { firebaseServices } from '../services/firebase';
import { FirebaseConfigScreen } from './FirebaseConfigScreen';
import { PublicMatchCenter } from './PublicMatchCenter';
import { SafeImage } from './SafeImage';
import stadiumBackdropUrl from '../assets/images/stadium_night_backdrop_1797479046703.jpg';

export function LiveAuctionView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { uiMode } = usePlatformStyle();
  const isApk = uiMode === 'apk';
  const [fullscreen, setFullscreen] = useState(false);
  const [manualMode, setManualMode] = useState<'match' | 'auction' | null>(null);
  const data = useTournamentData();
  const countdown = useServerCountdown(data.liveAuction, data.serverOffsetMs);
  const requestedView = searchParams.get('view');

  const switchHub = (next: 'match' | 'auction') => {
    setManualMode(next);
    const params = new URLSearchParams(searchParams);
    params.set('view', next);
    setSearchParams(params, { replace: true });
  };

  if (!firebaseServices.configured) {
    return <FirebaseConfigScreen />;
  }

  if (data.loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-20 rounded-[22px] bg-black/[0.06] dark:bg-white/[0.08]" />
        <div className="h-72 rounded-[26px] bg-black/[0.06] dark:bg-white/[0.08]" />
      </div>
    );
  }

  if (data.error) {
    return (
      <div className="p-5 rounded-[22px] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-800 dark:text-red-200">
        Unable to load live auction feed: {data.error}
      </div>
    );
  }

  const effectiveMode: 'match' | 'auction' =
    requestedView === 'match' || requestedView === 'auction'
      ? requestedView
      : (manualMode ?? 'match');
  const auctionIsLive = data.liveAuction?.status === 'live';

  const modeSwitcher = (
    <div className="grid grid-cols-2 p-1 bg-black/[0.06] dark:bg-white/[0.1] rounded-[13px] gap-1 max-w-sm">
      <button
        type="button"
        onClick={() => switchHub('match')}
        className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[10px] transition-all cursor-pointer ${
          effectiveMode === 'match'
            ? 'bg-white dark:bg-[#2C2C2E] text-[#007AFF] dark:text-[#0A84FF] shadow-xs'
            : 'text-[#8E8E93] hover:text-[#0B1F3A] dark:hover:text-white'
        }`}
      >
        <Trophy className="w-3.5 h-3.5" />
        <span>Live Match &amp; OBS</span>
      </button>
      <button
        type="button"
        onClick={() => switchHub('auction')}
        className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[10px] transition-all cursor-pointer ${
          effectiveMode === 'auction'
            ? 'bg-white dark:bg-[#2C2C2E] text-[#007AFF] dark:text-[#0A84FF] shadow-xs'
            : 'text-[#8E8E93] hover:text-[#0B1F3A] dark:hover:text-white'
        }`}
      >
        <Tv className="w-3.5 h-3.5" />
        <span>Live Auction</span>
        {auctionIsLive && (
          <span
            aria-label="Auction is live"
            className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
          />
        )}
      </button>
    </div>
  );

  if (effectiveMode === 'match') {
    return (
      <div className="space-y-5">
        {modeSwitcher}
        <PublicMatchCenter />
      </div>
    );
  }

  if (!data.activeTournament) {
    return (
      <div className="space-y-5">
        {modeSwitcher}
        <div className="bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] rounded-[26px] p-10 sm:p-12 text-center space-y-2">
          <h1 className="text-2xl font-display font-bold text-[#0B1F3A] dark:text-white">
            No Active Tournaments Yet
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Once an administrator creates a tournament in the Admin Panel, the real-time auction
            stage, player pool, and team purses will appear here automatically.
          </p>
        </div>
      </div>
    );
  }

  const t = data.activeTournament;
  const currency = t.rules.currency;
  const unit = t.rules.currencyUnitLabel;
  const live = data.liveAuction;
  const player = data.currentPlayer;
  const leader = data.highestBidderTeam;

  const teamMap = new Map(data.teams.map((tm) => [tm.id, tm]));
  const soldPlayers = data.players
    .filter((p) => p.auctionStatus === 'sold')
    .sort((a, b) => (b.soldAt ?? 0) - (a.soldAt ?? 0));
  const unsoldPlayers = data.players.filter((p) => p.auctionStatus === 'unsold');
  const totalSpent = soldPlayers.reduce((sum, p) => sum + (p.soldPrice ?? 0), 0);
  const highestBuy = soldPlayers.reduce<typeof soldPlayers[number] | null>(
    (best, p) => (!best || (p.soldPrice ?? 0) > (best.soldPrice ?? 0) ? p : best),
    null
  );
  const currentPlayerBids = player
    ? data.bids.filter((b) => b.playerId === player.id).slice(0, 12)
    : [];

  const statusLabel =
    live?.status === 'live'
      ? 'LIVE'
      : live?.status === 'paused'
        ? 'PAUSED'
        : live?.status === 'completed'
          ? 'COMPLETED'
          : 'STANDBY';

  const statusTextColor =
    live?.status === 'live'
      ? 'text-emerald-600 dark:text-emerald-400'
      : live?.status === 'paused'
        ? 'text-[#C69320] dark:text-[#E5B84B]'
        : 'text-slate-500 dark:text-slate-400';

  const content = (
    <div className={`space-y-5 sm:space-y-6 ${fullscreen ? 'p-4 sm:p-10 max-w-7xl mx-auto' : ''}`}>
      {!fullscreen && modeSwitcher}
      {/* iOS Large Title Header & Tournament Picker */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <SafeImage
            src={t.logoUrl}
            alt={t.name}
            fallbackText={t.name}
            accentColor="#0B1F3A"
            className="w-12 h-12 rounded-[14px] shrink-0"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className={`font-semibold ${statusTextColor}`}>{statusLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{t.season}</span>
              {t.venue && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[160px] sm:max-w-none">{t.venue}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                {data.connected ? (
                  <>
                    <Wifi className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    <span>Synced</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3 h-3 text-amber-600" />
                    <span>Reconnecting</span>
                  </>
                )}
              </span>
            </div>
            <h1 className="text-[26px] sm:text-[32px] leading-tight font-display font-bold tracking-tight text-[#0B1F3A] dark:text-white truncate">
              {t.name}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {data.tournaments.length > 1 && (
            <select
              aria-label="Select tournament"
              value={t.id}
              onChange={(e) => data.setSelectedTournamentId(e.target.value)}
              className="flex-1 sm:flex-initial min-h-[44px] px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#1C1C1E] text-[#0B1F3A] dark:text-white border border-black/[0.08] dark:border-white/[0.1] rounded-xl"
            >
              {data.tournaments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.season})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white dark:bg-[#1C1C1E] text-[#007AFF] dark:text-[#0A84FF] border border-black/[0.08] dark:border-white/[0.1] rounded-xl active:scale-95 transition-transform whitespace-nowrap shrink-0 cursor-pointer"
          >
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span>{fullscreen ? 'Done' : 'Full Screen'}</span>
          </button>
        </div>
      </div>

      {/* Apple Stadium Spotlight Card */}
      <section
        className={`bg-white border border-black/[0.06] dark:border-white/[0.08] overflow-hidden ${
          isApk
            ? 'dark:bg-[#1C1C1E] rounded-[26px] apple-apk-card'
            : 'dark:bg-[#171A21] rounded-2xl apple-web-window'
        }`}
      >
        {player ? (
          <>
            <div className="relative overflow-hidden bg-[#061224] text-white px-5 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <img
                src={stadiumBackdropUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover object-center opacity-40 pointer-events-none select-none"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-br from-[#061224]/92 via-[#0A1D3B]/80 to-[#050E1C]/95 pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E5B84B]/60 to-transparent pointer-events-none"
              />

              <div className="relative z-10 lg:col-span-8 flex items-center gap-4 sm:gap-5 min-w-0">
                <SafeImage
                  src={player.photoUrl}
                  alt={player.fullName}
                  fallbackText={player.fullName}
                  accentColor="#0A84FF"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-[20px] border border-white/20 shrink-0"
                />
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-semibold text-[#E5B84B] truncate">
                    {player.playerCode} · {player.categoryName || 'Open'} · {player.role}
                  </p>
                  <h2 className="text-2xl sm:text-4xl font-display font-bold tracking-tight truncate">
                    {player.fullName}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-200 truncate">
                    {[
                      player.nickname ? `"${player.nickname}"` : null,
                      player.battingStyle,
                      player.bowlingStyle,
                      player.city,
                      player.age ? `Age ${player.age}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>

              {/* Synchronized Clock */}
              <div className="relative z-10 lg:col-span-4 lg:text-right flex lg:flex-col items-center lg:items-end justify-between border-t lg:border-t-0 border-white/15 pt-4 lg:pt-0">
                <p className="text-xs text-slate-200">Synchronized Clock</p>
                <p
                  className={`text-3xl sm:text-4xl font-mono font-semibold tabular-nums ${
                    countdown > 0 && countdown <= 5
                      ? 'text-red-400'
                      : countdown > 0 && countdown <= 10
                        ? 'text-[#E5B84B]'
                        : 'text-white'
                  }`}
                >
                  00:{String(countdown).padStart(2, '0')}
                </p>
              </div>
            </div>

            <div className="px-5 sm:px-8 py-5 sm:py-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-5 grid grid-cols-2 gap-4">
                <div className="bg-[#F2F2F7] dark:bg-[#2C2C2E] rounded-2xl p-3.5">
                  <p className="text-[11px] font-medium text-[#8E8E93]">Base Price</p>
                  <p className="mt-1 text-lg sm:text-xl font-mono font-semibold text-[#0B1F3A] dark:text-white tabular-nums">
                    {formatCurrency(player.basePrice, currency, unit)}
                  </p>
                </div>
                <div className="bg-[#EBF3FC] dark:bg-[#0A84FF]/15 rounded-2xl p-3.5">
                  <p className="text-[11px] font-medium text-[#007AFF] dark:text-[#0A84FF]">
                    {leader ? 'Highest Bid' : 'Opening Bid'}
                  </p>
                  <p className="mt-1 text-2xl sm:text-3xl font-mono font-bold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                    {formatCurrency(live?.currentBid ?? player.basePrice, currency, unit)}
                  </p>
                </div>
                <div className="col-span-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <p className="text-xs text-[#8E8E93]">Highest Bidding Team</p>
                  {leader ? (
                    <div className="mt-1.5 flex items-center gap-2.5">
                      <SafeImage
                        src={leader.logoUrl}
                        alt={leader.name}
                        fallbackText={leader.shortCode}
                        accentColor={leader.color}
                        className="w-8 h-8 rounded-lg"
                      />
                      <span className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                        {leader.name} ({leader.shortCode})
                      </span>
                    </div>
                  ) : (
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      Awaiting opening bid
                    </p>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-3 sm:grid-cols-6 gap-2.5 sm:gap-3 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-black/[0.06] dark:border-white/[0.08] lg:pl-6">
                {[
                  ['Matches', player.stats.matches],
                  ['Runs', player.stats.runs],
                  ['Wickets', player.stats.wickets],
                  ['Avg', player.stats.battingAverage.toFixed(1)],
                  ['Strike Rt', player.stats.strikeRate.toFixed(1)],
                  ['Econ', player.stats.economy > 0 ? player.stats.economy.toFixed(2) : '—'],
                ].map(([label, val]) => (
                  <div
                    key={String(label)}
                    className="bg-[#F2F2F7] dark:bg-[#2C2C2E] rounded-2xl px-3 py-2.5 text-center sm:text-left"
                  >
                    <p className="text-[11px] text-[#8E8E93]">{label}</p>
                    <p className="mt-0.5 text-base sm:text-lg font-mono font-semibold tabular-nums text-[#0B1F3A] dark:text-white">
                      {val}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="relative overflow-hidden px-6 py-12 sm:py-16 text-center space-y-2 bg-[#061224] text-white">
            <img
              src={stadiumBackdropUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-35 pointer-events-none select-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-[#061224]/92 via-[#0A1D3B]/84 to-[#050E1C]/95 pointer-events-none"
            />
            <div className="relative z-10 space-y-2">
              <p className="text-xs font-semibold text-[#E5B84B]">{statusLabel}</p>
              <h2 className="text-2xl font-display font-bold">
                {live?.lastEventMessage || 'Waiting for next player lot'}
              </h2>
              <p className="text-sm text-slate-200 max-w-md mx-auto">
                Updates automatically without refreshing when the auctioneer calls the next player.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Real-time Tournament KPIs (2x2 iOS Grouped Tiles on APK, 4-col on Web) */}
      <div
        className={`grid ${
          isApk
            ? 'grid-cols-2 rounded-[22px] dark:bg-[#1C1C1E] divide-y'
            : 'grid-cols-2 lg:grid-cols-4 rounded-2xl dark:bg-[#171A21] apple-web-window divide-y lg:divide-y-0 lg:divide-x'
        } bg-white border border-black/[0.06] dark:border-white/[0.08] divide-black/[0.06] dark:divide-white/[0.08] overflow-hidden`}
      >
        <div
          className={`px-4 sm:px-5 py-4 border-r ${isApk ? '' : 'lg:border-r-0'} border-black/[0.06] dark:border-white/[0.08]`}
        >
          <p className="text-xs text-[#8E8E93]">Sold Players</p>
          <p className="mt-1 text-xl font-mono font-semibold tabular-nums">
            {soldPlayers.length} / {data.players.length}
          </p>
        </div>
        <div className="px-4 sm:px-5 py-4">
          <p className="text-xs text-[#8E8E93]">Unsold Players</p>
          <p className="mt-1 text-xl font-mono font-semibold tabular-nums">
            {unsoldPlayers.length}
          </p>
        </div>
        <div
          className={`px-4 sm:px-5 py-4 border-r ${isApk ? '' : 'lg:border-r-0'} border-black/[0.06] dark:border-white/[0.08]`}
        >
          <p className="text-xs text-[#8E8E93]">Total Spending</p>
          <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#007AFF] dark:text-[#0A84FF]">
            {formatCurrency(totalSpent, currency, unit)}
          </p>
        </div>
        <div className="px-4 sm:px-5 py-4">
          <p className="text-xs text-[#8E8E93]">Highest Purchase</p>
          <p className="mt-1 text-sm font-semibold truncate">
            {highestBuy
              ? `${highestBuy.fullName} · ${formatCurrency(highestBuy.soldPrice ?? 0, currency, unit)}`
              : '—'}
          </p>
        </div>
      </div>

      {/* Lower Split: Team Purse Summary + Live Activity & Sold Lists */}
      <div className={isApk ? 'grid grid-cols-1 gap-5' : 'grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start'}>
        <section
          className={`${
            isApk
              ? 'rounded-[22px] dark:bg-[#1C1C1E]'
              : 'lg:col-span-7 rounded-2xl dark:bg-[#171A21] apple-web-window'
          } bg-white border border-black/[0.06] dark:border-white/[0.08] overflow-hidden`}
        >
          <div className="px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
              Team Purse Summary
            </h3>
            <span className="text-xs text-[#8E8E93] tabular-nums">
              {data.teams.length} teams
            </span>
          </div>
          {data.teams.length === 0 ? (
            <p className="px-5 py-8 text-xs text-[#8E8E93] text-center">No teams registered yet.</p>
          ) : isApk ? (
              <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                {data.teams.map((team) => {
                  const pct =
                    team.initialPurse > 0
                      ? Math.min(100, (team.totalSpent / team.initialPurse) * 100)
                      : 0;
                  return (
                    <li key={team.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <SafeImage
                          src={team.logoUrl}
                          alt={team.name}
                          fallbackText={team.shortCode}
                          accentColor={team.color}
                          className="w-10 h-10 rounded-xl shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0B1F3A] dark:text-white truncate">
                            {team.name}
                          </p>
                          <p className="text-xs text-[#8E8E93] tabular-nums">
                            {team.totalPlayers}/{team.maxSquadSize} players · Spent{' '}
                            {formatCurrency(team.totalSpent, currency, unit)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                          {formatCurrency(team.remainingPurse, currency, unit)}
                        </p>
                        <div className="mt-1 h-1 w-16 ml-auto bg-black/[0.08] dark:bg-white/[0.12] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: team.color }}
                          />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
          ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-black/[0.06] dark:border-white/[0.08] bg-[#F2F2F7]/70 dark:bg-black/40 text-xs text-[#8E8E93]">
                      <th className="py-2.5 px-5">Team</th>
                      <th className="py-2.5 px-3 text-right">Squad</th>
                      <th className="py-2.5 px-3 text-right">Spent</th>
                      <th className="py-2.5 px-5 text-right">Remaining</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {data.teams.map((team) => (
                      <tr key={team.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-2.5">
                            <SafeImage
                              src={team.logoUrl}
                              alt={team.name}
                              fallbackText={team.shortCode}
                              accentColor={team.color}
                              className="w-8 h-8 rounded-lg"
                            />
                            <span className="font-medium text-[#0B1F3A] dark:text-white">
                              {team.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                          {team.totalPlayers}/{team.maxSquadSize}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          {formatCurrency(team.totalSpent, currency, unit)}
                        </td>
                        <td className="py-3 px-5 text-right font-mono text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                          {formatCurrency(team.remainingPurse, currency, unit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
          )}
        </section>

        <div className={isApk ? 'space-y-5' : 'lg:col-span-5 space-y-5'}>
          {/* Current Lot Bids */}
          <section
            className={`bg-white border border-black/[0.06] dark:border-white/[0.08] overflow-hidden ${
              isApk
                ? 'dark:bg-[#1C1C1E] rounded-[22px] apple-apk-card'
                : 'dark:bg-[#171A21] rounded-2xl apple-web-window'
            }`}
          >
            <div className="px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                Live Bid Feed
              </h3>
              <span className="text-xs font-mono text-[#8E8E93] tabular-nums">
                {currentPlayerBids.length} bids
              </span>
            </div>
            {currentPlayerBids.length === 0 ? (
              <p className="px-5 py-6 text-xs text-[#8E8E93] text-center">
                No bids recorded for the active player yet.
              </p>
            ) : (
              <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08] max-h-52 overflow-y-auto text-xs">
                {currentPlayerBids.map((b, idx) => (
                  <li
                    key={b.id}
                    className={`px-5 py-3 flex items-center justify-between ${
                      idx === 0 ? 'bg-[#EBF3FC] dark:bg-[#0A84FF]/15 font-semibold' : ''
                    }`}
                  >
                    <span className="truncate">
                      {b.teamName}{' '}
                      <span className="text-[#8E8E93] font-mono tabular-nums">
                        · {new Date(b.placedAt).toLocaleTimeString()}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-[#007AFF] dark:text-[#0A84FF] shrink-0">
                      {formatCurrency(b.amount, currency, unit)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Latest Sold Players */}
          <section
            className={`bg-white border border-black/[0.06] dark:border-white/[0.08] overflow-hidden ${
              isApk
                ? 'dark:bg-[#1C1C1E] rounded-[22px] apple-apk-card'
                : 'dark:bg-[#171A21] rounded-2xl apple-web-window'
            }`}
          >
            <div className="px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                Latest Sold Players
              </h3>
              <span className="text-xs font-mono text-[#8E8E93] tabular-nums">
                {soldPlayers.length}
              </span>
            </div>
            {soldPlayers.length === 0 ? (
              <p className="px-5 py-6 text-xs text-[#8E8E93] text-center">No players sold yet.</p>
            ) : (
              <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08] max-h-60 overflow-y-auto text-xs">
                {soldPlayers.slice(0, 10).map((p) => {
                  const buyer = p.soldToTeamId ? teamMap.get(p.soldToTeamId) : null;
                  return (
                    <li key={p.id} className="px-5 py-3 flex items-center justify-between gap-2">
                      <div className="min-w-0 truncate">
                        <span className="font-semibold text-[#0B1F3A] dark:text-white">
                          {p.fullName}
                        </span>
                        <span className="text-[#8E8E93]">
                          {' '}· {buyer?.shortCode ?? '—'} · {p.role}
                        </span>
                      </div>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                        {formatCurrency(p.soldPrice ?? 0, currency, unit)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 bg-[#F2F2F7] dark:bg-black overflow-y-auto pt-safe pb-safe">
        {content}
      </div>
    );
  }

  return content;
}
