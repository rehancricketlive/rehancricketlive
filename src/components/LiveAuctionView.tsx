import { useState } from 'react';
import { Maximize2, Minimize2, Wifi, WifiOff } from 'lucide-react';
import { useServerCountdown, useTournamentData } from '../hooks/useTournamentData';
import { formatCurrency } from '../types/auction';
import { firebaseServices } from '../services/firebase';
import { FirebaseConfigScreen } from './FirebaseConfigScreen';
import { SafeImage } from './SafeImage';

export function LiveAuctionView() {
  const [fullscreen, setFullscreen] = useState(false);
  const data = useTournamentData();
  const countdown = useServerCountdown(data.liveAuction, data.serverOffsetMs);

  if (!firebaseServices.configured) {
    return <FirebaseConfigScreen />;
  }

  if (data.loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (data.error) {
    return (
      <div className="p-6 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-800 dark:text-red-200">
        Unable to load live auction feed: {data.error}
      </div>
    );
  }

  if (!data.activeTournament) {
    return (
      <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-2">
        <h1 className="text-xl font-display font-bold text-[#0B1F3A] dark:text-white">
          No Active Tournaments Yet
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Once an administrator creates a tournament in the Admin Panel, the real-time auction
          stage, player pool, and team purses will appear here automatically.
        </p>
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
    <div className={`space-y-6 ${fullscreen ? 'p-6 sm:p-10 max-w-7xl mx-auto' : ''}`}>
      {/* Tournament Header & Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <SafeImage
            src={t.logoUrl}
            alt={t.name}
            fallbackText={t.name}
            accentColor="#0B1F3A"
            className="w-11 h-11 rounded-xl"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className={`font-semibold ${statusTextColor}`}>{statusLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{t.season}</span>
              {t.venue && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{t.venue}</span>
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
            <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[#0B1F3A] dark:text-white truncate">
              {t.name}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {data.tournaments.length > 1 && (
            <select
              aria-label="Select tournament"
              value={t.id}
              onChange={(e) => data.setSelectedTournamentId(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white dark:bg-[#0F1D33] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#0F1D33] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg hover:border-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {fullscreen ? 'Exit Full Screen' : 'Full Screen'}
          </button>
        </div>
      </div>

      {/* Main Spotlight Stage */}
      <section className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        {player ? (
          <>
            <div className="bg-[#0B1F3A] text-white px-6 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-8 flex items-center gap-5 min-w-0">
                <SafeImage
                  src={player.photoUrl}
                  alt={player.fullName}
                  fallbackText={player.fullName}
                  accentColor="#1D4ED8"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border border-white/15"
                />
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-medium text-[#E5B84B]">
                    {player.playerCode} · {player.categoryName || 'Open'} · {player.role}
                  </p>
                  <h2 className="text-2xl sm:text-4xl font-display font-bold tracking-tight truncate">
                    {player.fullName}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 truncate">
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

              {/* Synchronized Countdown */}
              <div className="lg:col-span-4 lg:text-right flex lg:flex-col items-center lg:items-end justify-between border-t lg:border-t-0 border-white/10 pt-4 lg:pt-0">
                <p className="text-xs text-slate-400">Synchronized Clock</p>
                <p
                  className={`text-4xl font-mono font-semibold tabular-nums ${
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

            <div className="px-6 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-5 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Base Price</p>
                  <p className="mt-1 text-xl font-mono font-semibold text-[#0B1F3A] dark:text-slate-200 tabular-nums">
                    {formatCurrency(player.basePrice, currency, unit)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {leader ? 'Current Highest Bid' : 'Opening Bid'}
                  </p>
                  <p className="mt-1 text-3xl font-mono font-bold text-[#1D4ED8] dark:text-[#E5B84B] tabular-nums">
                    {formatCurrency(live?.currentBid ?? player.basePrice, currency, unit)}
                  </p>
                </div>
                <div className="col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Highest Bidding Team</p>
                  {leader ? (
                    <div className="mt-1.5 flex items-center gap-2.5">
                      <SafeImage
                        src={leader.logoUrl}
                        alt={leader.name}
                        fallbackText={leader.shortCode}
                        accentColor={leader.color}
                        className="w-7 h-7 rounded-md"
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

              <div className="lg:col-span-7 grid grid-cols-3 sm:grid-cols-6 gap-4 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 lg:pl-6">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Matches</p>
                  <p className="mt-1 text-lg font-mono font-semibold tabular-nums">
                    {player.stats.matches}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Runs</p>
                  <p className="mt-1 text-lg font-mono font-semibold tabular-nums">
                    {player.stats.runs}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Wickets</p>
                  <p className="mt-1 text-lg font-mono font-semibold tabular-nums">
                    {player.stats.wickets}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Avg</p>
                  <p className="mt-1 text-lg font-mono font-semibold tabular-nums">
                    {player.stats.battingAverage.toFixed(1)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Strike Rt</p>
                  <p className="mt-1 text-lg font-mono font-semibold tabular-nums">
                    {player.stats.strikeRate.toFixed(1)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Econ</p>
                  <p className="mt-1 text-lg font-mono font-semibold tabular-nums">
                    {player.stats.economy > 0 ? player.stats.economy.toFixed(2) : '—'}
                  </p>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="px-6 py-14 text-center space-y-2 bg-[#0B1F3A] text-white">
            <p className="text-xs font-medium text-[#E5B84B]">{statusLabel}</p>
            <h2 className="text-2xl font-display font-bold">
              {live?.lastEventMessage || 'Waiting for next player lot'}
            </h2>
            <p className="text-sm text-slate-300">
              Updates automatically without refreshing when the auctioneer calls the next player.
            </p>
          </div>
        )}
      </section>

      {/* Real-time Tournament KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Sold Players</p>
          <p className="mt-1 text-lg font-mono font-semibold tabular-nums">
            {soldPlayers.length} / {data.players.length}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Unsold Players</p>
          <p className="mt-1 text-lg font-mono font-semibold tabular-nums">
            {unsoldPlayers.length}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Spending</p>
          <p className="mt-1 text-lg font-mono font-semibold tabular-nums">
            {formatCurrency(totalSpent, currency, unit)}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Highest Purchase</p>
          <p className="mt-1 text-sm font-semibold truncate">
            {highestBuy
              ? `${highestBuy.fullName} · ${formatCurrency(highestBuy.soldPrice ?? 0, currency, unit)}`
              : '—'}
          </p>
        </div>
      </div>

      {/* Lower Split: Team Purse Summary + Live Activity & Sold Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
              Team Purse Summary
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {data.teams.length} teams
            </span>
          </div>
          {data.teams.length === 0 ? (
            <p className="px-5 py-8 text-xs text-slate-500 text-center">No teams registered yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-[#081222] text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5">Team</th>
                    <th className="py-2.5 px-3 text-right">Squad</th>
                    <th className="py-2.5 px-3 text-right">Spent</th>
                    <th className="py-2.5 px-5 text-right">Remaining</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.teams.map((team) => (
                    <tr key={team.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2.5">
                          <SafeImage
                            src={team.logoUrl}
                            alt={team.name}
                            fallbackText={team.shortCode}
                            accentColor={team.color}
                            className="w-7 h-7 rounded-md"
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
                      <td className="py-3 px-5 text-right font-mono text-xs font-semibold text-[#1D4ED8] dark:text-[#E5B84B] tabular-nums">
                        {formatCurrency(team.remainingPurse, currency, unit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="lg:col-span-5 space-y-6">
          {/* Current Lot Bids */}
          <section className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                Live Bid Feed
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {currentPlayerBids.length} bids
              </span>
            </div>
            {currentPlayerBids.length === 0 ? (
              <p className="px-5 py-6 text-xs text-slate-500 text-center">
                No bids recorded for the active player yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto text-xs">
                {currentPlayerBids.map((b, idx) => (
                  <li
                    key={b.id}
                    className={`px-5 py-2.5 flex items-center justify-between ${
                      idx === 0 ? 'bg-[#EBF3FC] dark:bg-[#132C4E]/70 font-semibold' : ''
                    }`}
                  >
                    <span>
                      {b.teamName}{' '}
                      <span className="text-slate-400 font-mono tabular-nums">
                        · {new Date(b.placedAt).toLocaleTimeString()}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-[#1D4ED8] dark:text-[#E5B84B]">
                      {formatCurrency(b.amount, currency, unit)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Latest Sold Players */}
          <section className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                Latest Sold Players
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {soldPlayers.length}
              </span>
            </div>
            {soldPlayers.length === 0 ? (
              <p className="px-5 py-6 text-xs text-slate-500 text-center">No players sold yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto text-xs">
                {soldPlayers.slice(0, 10).map((p) => {
                  const buyer = p.soldToTeamId ? teamMap.get(p.soldToTeamId) : null;
                  return (
                    <li key={p.id} className="px-5 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0 truncate">
                        <span className="font-semibold text-[#0B1F3A] dark:text-white">
                          {p.fullName}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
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
      <div className="fixed inset-0 z-50 bg-[#F4F7FB] dark:bg-[#081222] overflow-y-auto">
        {content}
      </div>
    );
  }

  return content;
}
