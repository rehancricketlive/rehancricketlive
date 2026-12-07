import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useTournamentData } from '../hooks/useTournamentData';
import { formatCurrency, type Player, type PlayingRole } from '../types/auction';
import { firebaseServices } from '../services/firebase';
import { FirebaseConfigScreen } from './FirebaseConfigScreen';
import { SafeImage } from './SafeImage';

export function TeamsView() {
  const data = useTournamentData();
  const [viewMode, setViewMode] = useState<'teams' | 'players'>('teams');
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | PlayingRole>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'sold' | 'pool' | 'unsold'>('all');
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);

  const selectedTeam = useMemo(
    () => data.teams.find((t) => t.id === selectedTeamId) ?? data.teams[0] ?? null,
    [data.teams, selectedTeamId]
  );

  if (!firebaseServices.configured) {
    return <FirebaseConfigScreen />;
  }

  if (data.loading) {
    return <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />;
  }

  if (!data.activeTournament) {
    return (
      <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
        <h1 className="text-xl font-display font-bold text-[#0B1F3A] dark:text-white">
          Team &amp; Player Portal
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          No tournaments published yet.
        </p>
      </div>
    );
  }

  const t = data.activeTournament;
  const currency = t.rules.currency;
  const unit = t.rules.currencyUnitLabel;
  const teamMap = new Map(data.teams.map((tm) => [tm.id, tm]));

  const selectedTeamRoster = selectedTeam
    ? data.players.filter((p) => p.auctionStatus === 'sold' && p.soldToTeamId === selectedTeam.id)
    : [];

  const categoryBreakdown = selectedTeamRoster.reduce<Record<string, number>>((acc, p) => {
    const key = p.categoryName || 'Uncategorized';
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  const filteredPlayers = data.players.filter((p) => {
    const matchesRole = roleFilter === 'All' || p.role === roleFilter;
    const matchesStatus = statusFilter === 'all' || p.auctionStatus === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      p.fullName.toLowerCase().includes(q) ||
      p.city.toLowerCase().includes(q) ||
      p.playerCode.toLowerCase().includes(q) ||
      p.categoryName.toLowerCase().includes(q);
    return matchesRole && matchesStatus && matchesQ;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.name} · {t.season}
          </p>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#0B1F3A] dark:text-white">
            Teams &amp; Player Portal
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {data.tournaments.length > 1 && (
            <select
              aria-label="Select tournament"
              value={t.id}
              onChange={(e) => data.setSelectedTournamentId(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {data.tournaments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}
          <div className="inline-flex p-1 bg-slate-200/70 dark:bg-[#0F1D33] rounded-lg gap-1 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('teams')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'teams'
                  ? 'bg-white dark:bg-[#1D4ED8] text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Franchises ({data.teams.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('players')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'players'
                  ? 'bg-white dark:bg-[#1D4ED8] text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All Players ({data.players.length})
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'teams' ? (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {data.teams.length === 0 ? (
              <p className="p-10 text-sm text-slate-500 text-center">
                No teams registered in this tournament yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-[#081222] text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-5">Franchise</th>
                      <th className="py-3 px-4">Owner / Manager</th>
                      <th className="py-3 px-4 text-right">Squad</th>
                      <th className="py-3 px-4 text-right">Initial Purse</th>
                      <th className="py-3 px-4 text-right">Spent</th>
                      <th className="py-3 px-5 text-right">Remaining</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.teams.map((team) => {
                      const pct =
                        team.initialPurse > 0
                          ? Math.min(100, (team.totalSpent / team.initialPurse) * 100)
                          : 0;
                      const active = selectedTeam?.id === team.id;
                      return (
                        <tr
                          key={team.id}
                          onClick={() => setSelectedTeamId(team.id)}
                          className={`cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#EBF3FC] dark:bg-[#132C4E]'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <SafeImage
                                src={team.logoUrl}
                                alt={team.name}
                                fallbackText={team.shortCode}
                                accentColor={team.color}
                                className="w-8 h-8 rounded-lg"
                              />
                              <div>
                                <p className="font-semibold text-[#0B1F3A] dark:text-white">
                                  {team.name}
                                </p>
                                <p className="text-xs font-mono text-slate-500">{team.shortCode}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                            {team.ownerName || '—'}
                            {team.managerName ? ` · Mgr: ${team.managerName}` : ''}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                            {team.totalPlayers}/{team.maxSquadSize}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-slate-500 tabular-nums">
                            {formatCurrency(team.initialPurse, currency, unit)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                            <div>{formatCurrency(team.totalSpent, currency, unit)}</div>
                            <div className="mt-1 h-1 w-20 ml-auto bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${pct}%`, backgroundColor: team.color }}
                              />
                            </div>
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono font-semibold text-[#1D4ED8] dark:text-[#E5B84B] tabular-nums">
                            {formatCurrency(team.remainingPurse, currency, unit)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {selectedTeam && (
            <section className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <SafeImage
                    src={selectedTeam.logoUrl}
                    alt={selectedTeam.name}
                    fallbackText={selectedTeam.shortCode}
                    accentColor={selectedTeam.color}
                    className="w-10 h-10 rounded-xl"
                  />
                  <div>
                    <h2 className="text-base font-display font-bold text-[#0B1F3A] dark:text-white">
                      {selectedTeam.name} Squad
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {Object.entries(categoryBreakdown).length > 0
                        ? Object.entries(categoryBreakdown)
                            .map(([cat, count]) => `${cat}: ${count}`)
                            .join(' · ')
                        : 'No players purchased yet'}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Remaining Purse:{' '}
                  <strong className="font-mono text-[#0B1F3A] dark:text-white tabular-nums">
                    {formatCurrency(selectedTeam.remainingPurse, currency, unit)}
                  </strong>
                </p>
              </div>

              {selectedTeamRoster.length === 0 ? (
                <p className="p-8 text-sm text-slate-500 text-center">
                  No players acquired by {selectedTeam.name} yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-[#081222] text-xs text-slate-500">
                        <th className="py-2.5 px-6">Player</th>
                        <th className="py-2.5 px-4">Role / Category</th>
                        <th className="py-2.5 px-4 text-right">Base Price</th>
                        <th className="py-2.5 px-6 text-right">Sold Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedTeamRoster.map((p) => (
                        <tr
                          key={p.id}
                          onClick={() => setProfilePlayer(p)}
                          className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-3 px-6">
                            <div className="flex items-center gap-3">
                              <SafeImage
                                src={p.photoUrl}
                                alt={p.fullName}
                                fallbackText={p.fullName}
                                accentColor={selectedTeam.color}
                                className="w-8 h-8 rounded-lg"
                              />
                              <div>
                                <p className="font-medium text-[#0B1F3A] dark:text-white">
                                  {p.fullName}
                                </p>
                                <p className="text-xs text-slate-500">{p.playerCode}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                            {p.role} · {p.categoryName}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-slate-500 tabular-nums">
                            {formatCurrency(p.basePrice, currency, unit)}
                          </td>
                          <td className="py-3 px-6 text-right font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatCurrency(p.soldPrice ?? 0, currency, unit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player, ID, city..."
                className="pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg w-64"
              />
            </div>
            <select
              aria-label="Filter role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'All' | PlayingRole)}
              className="px-3 py-2 text-xs bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="All">All Roles</option>
              <option value="Batsman">Batsman</option>
              <option value="Bowler">Bowler</option>
              <option value="All-rounder">All-rounder</option>
              <option value="Wicketkeeper">Wicketkeeper</option>
            </select>
            <select
              aria-label="Filter status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'sold' | 'pool' | 'unsold')
              }
              className="px-3 py-2 text-xs bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="all">All Statuses</option>
              <option value="sold">Sold</option>
              <option value="pool">In Pool</option>
              <option value="unsold">Unsold</option>
            </select>
          </div>

          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredPlayers.length === 0 ? (
              <p className="p-10 text-sm text-slate-500 text-center">No matching players found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-[#081222] text-xs text-slate-500">
                      <th className="py-3 px-5">Player</th>
                      <th className="py-3 px-4">Role · Category</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Base</th>
                      <th className="py-3 px-5 text-right">Sold</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredPlayers.map((p) => {
                      const buyer = p.soldToTeamId ? teamMap.get(p.soldToTeamId) : null;
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setProfilePlayer(p)}
                          className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-3">
                              <SafeImage
                                src={p.photoUrl}
                                alt={p.fullName}
                                fallbackText={p.fullName}
                                className="w-8 h-8 rounded-lg"
                              />
                              <div>
                                <p className="font-medium text-[#0B1F3A] dark:text-white">
                                  {p.fullName}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {p.playerCode} · {p.city || '—'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                            {p.role} · {p.categoryName}
                          </td>
                          <td className="py-3 px-4 text-xs capitalize">
                            {p.auctionStatus === 'sold' && buyer
                              ? `Sold · ${buyer.shortCode}`
                              : p.auctionStatus}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-slate-500 tabular-nums">
                            {formatCurrency(p.basePrice, currency, unit)}
                          </td>
                          <td className="py-3 px-5 text-right font-mono text-xs font-semibold tabular-nums">
                            {p.soldPrice !== null
                              ? formatCurrency(p.soldPrice, currency, unit)
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Player Profile Modal */}
      {profilePlayer && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setProfilePlayer(null)}
        >
          <div
            className="max-w-lg w-full bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0B1F3A] text-white px-6 py-5 flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <SafeImage
                  src={profilePlayer.photoUrl}
                  alt={profilePlayer.fullName}
                  fallbackText={profilePlayer.fullName}
                  className="w-16 h-16 rounded-xl"
                />
                <div>
                  <p className="text-xs text-[#E5B84B]">
                    {profilePlayer.playerCode} · {profilePlayer.categoryName} · {profilePlayer.role}
                  </p>
                  <h3 className="text-xl font-display font-bold">{profilePlayer.fullName}</h3>
                  <p className="text-xs text-slate-300">
                    {profilePlayer.city}
                    {profilePlayer.age ? ` · Age ${profilePlayer.age}` : ''}
                    {profilePlayer.previousTeam ? ` · Prev: ${profilePlayer.previousTeam}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close profile"
                onClick={() => setProfilePlayer(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {profilePlayer.battingStyle} · {profilePlayer.bowlingStyle}
              </p>
              <div className="grid grid-cols-3 gap-3 text-center bg-[#F4F7FB] dark:bg-[#081222] rounded-xl p-4">
                <div>
                  <p className="text-[11px] text-slate-500">Matches</p>
                  <p className="font-mono font-semibold tabular-nums">{profilePlayer.stats.matches}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Runs</p>
                  <p className="font-mono font-semibold tabular-nums">{profilePlayer.stats.runs}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Wickets</p>
                  <p className="font-mono font-semibold tabular-nums">{profilePlayer.stats.wickets}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Average</p>
                  <p className="font-mono font-semibold tabular-nums">
                    {profilePlayer.stats.battingAverage.toFixed(1)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Strike Rate</p>
                  <p className="font-mono font-semibold tabular-nums">
                    {profilePlayer.stats.strikeRate.toFixed(1)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Economy</p>
                  <p className="font-mono font-semibold tabular-nums">
                    {profilePlayer.stats.economy > 0 ? profilePlayer.stats.economy.toFixed(2) : '—'}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <span className="text-slate-500">
                  Base: <strong className="font-mono">{formatCurrency(profilePlayer.basePrice, currency, unit)}</strong>
                </span>
                <span className="font-semibold text-[#1D4ED8] dark:text-[#E5B84B] font-mono">
                  {profilePlayer.auctionStatus === 'sold'
                    ? `Sold · ${formatCurrency(profilePlayer.soldPrice ?? 0, currency, unit)}`
                    : profilePlayer.auctionStatus.toUpperCase()}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
