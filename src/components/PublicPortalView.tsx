import { useState } from 'react';
import {
  formatMoney,
  getTeamInitials,
  type AuctionState,
  type Player,
  type PlayerRole,
  type Team,
} from '../types/auction';

interface PublicPortalViewProps {
  state: AuctionState;
  activePlayer: Player | null;
  leadingTeam: Team | null;
  teamStatsMap: Map<
    string,
    {
      spent: number;
      remaining: number;
      squadCount: number;
      maxBidAllowed: number;
      players: Player[];
    }
  >;
}

export function PublicPortalView({
  state,
  activePlayer,
  leadingTeam,
  teamStatsMap,
}: PublicPortalViewProps) {
  const [roleFilter, setRoleFilter] = useState<'All' | PlayerRole>('All');

  const teamById = new Map(state.teams.map((t) => [t.id, t]));
  const soldPlayers = state.players
    .filter((p) => p.status === 'sold')
    .sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0));

  const topBuy = soldPlayers[0] ?? null;
  const topBuyer = topBuy?.soldToTeamId ? teamById.get(topBuy.soldToTeamId) : null;

  const visibleSold =
    roleFilter === 'All'
      ? soldPlayers
      : soldPlayers.filter((p) => p.role === roleFilter);

  return (
    <div className="space-y-8">
      {/* Public Hero Banner */}
      <section className="bg-[#0F172A] text-white rounded-2xl p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-3">
          <p className="text-xs text-emerald-400 font-medium">
            {state.settings.seasonLabel} · {state.settings.venue}
          </p>
          <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-balance">
            {state.settings.tournamentName} Live Auction
          </h1>
          <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
            Official spectator view for player valuations, completed franchise signings, and
            real-time purse standings.
          </p>
        </div>

        <div className="lg:col-span-5 bg-white/5 border border-white/10 rounded-xl p-5 space-y-2">
          <p className="text-xs text-slate-400">Currently On The Block</p>
          {activePlayer ? (
            <>
              <p className="text-xl font-display font-bold text-white">{activePlayer.name}</p>
              <p className="text-xs text-slate-300">
                Lot #{activePlayer.lotNumber} · {activePlayer.role} · {activePlayer.tier}
              </p>
              <div className="pt-3 mt-3 border-t border-white/10 flex items-baseline justify-between">
                <span className="text-xs text-slate-300">
                  {leadingTeam ? `Leading: ${leadingTeam.name}` : 'Opening Base Price'}
                </span>
                <span className="text-2xl font-mono font-semibold text-emerald-400 tabular-nums">
                  {formatMoney(state.currentBid, state.settings.currency)}
                </span>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-300">Auction session currently paused between lots.</p>
          )}
        </div>
      </section>

      {/* Highlights Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 bg-white rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="px-6 py-5">
          <p className="text-xs text-slate-500">Top Acquisition</p>
          <p className="mt-1 text-lg font-semibold text-slate-900">
            {topBuy ? topBuy.name : 'Pending'}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {topBuy
              ? `${formatMoney(topBuy.soldPrice ?? 0, state.settings.currency)} · ${topBuyer?.shortCode ?? ''}`
              : 'No sales yet'}
          </p>
        </div>
        <div className="px-6 py-5">
          <p className="text-xs text-slate-500">Completed Signings</p>
          <p className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
            {soldPlayers.length} players
          </p>
          <p className="text-xs text-slate-500">Across {state.teams.length} franchises</p>
        </div>
        <div className="px-6 py-5">
          <p className="text-xs text-slate-500">Total Purse Committed</p>
          <p className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
            {formatMoney(
              soldPlayers.reduce((sum, p) => sum + (p.soldPrice ?? 0), 0),
              state.settings.currency
            )}
          </p>
          <p className="text-xs text-slate-500">Verified auction ledger</p>
        </div>
      </div>

      {/* Sold Players Leaderboard */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Sold Players Leaderboard</h2>
          <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1">
            {(['All', 'Batter', 'Bowler', 'All-Rounder', 'Wicket-Keeper'] as const).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  roleFilter === role
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {role}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {visibleSold.length === 0 ? (
            <p className="px-6 py-10 text-sm text-slate-500 text-center">
              No sold players in this category yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">Player</th>
                    <th className="py-3 px-4">Role / Tier</th>
                    <th className="py-3 px-4">Franchise</th>
                    <th className="py-3 px-4 text-right">Base Price</th>
                    <th className="py-3 px-5 text-right">Winning Bid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {visibleSold.map((player) => {
                    const buyer = player.soldToTeamId
                      ? teamById.get(player.soldToTeamId)
                      : undefined;
                    return (
                      <tr key={player.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-5 font-medium text-slate-900">{player.name}</td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          {player.role} · {player.tier}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">
                          {buyer ? (
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="w-5 h-5 rounded text-[9px] font-mono font-semibold text-white flex items-center justify-center"
                                style={{ backgroundColor: buyer.color }}
                              >
                                {getTeamInitials(buyer.shortCode)}
                              </span>
                              {buyer.name}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-slate-500 tabular-nums">
                          {formatMoney(player.basePrice, state.settings.currency)}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono font-semibold text-[#0D6E4F] tabular-nums">
                          {formatMoney(player.soldPrice ?? 0, state.settings.currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Franchise Standings Grid */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Franchise Purse Summary</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {state.teams.map((team) => {
            const stats = teamStatsMap.get(team.id);
            return (
              <div
                key={team.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-10 h-10 rounded-lg flex items-center justify-center text-xs font-mono font-semibold text-white shrink-0"
                    style={{ backgroundColor: team.color }}
                  >
                    {getTeamInitials(team.shortCode)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{team.name}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {stats?.squadCount ?? 0}/{team.maxSquadSize} players signed
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] text-slate-500">Purse left</p>
                  <p className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                    {formatMoney(stats?.remaining ?? team.totalPurse, state.settings.currency)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
