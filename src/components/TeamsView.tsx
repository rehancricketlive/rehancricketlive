import { useMemo, useState } from 'react';
import { ChevronRight, Search, X } from 'lucide-react';
import { usePlatformStyle } from '../context/PlatformStyleContext';
import { useTournamentData } from '../hooks/useTournamentData';
import { formatCurrency, type Player, type PlayingRole } from '../types/auction';
import { firebaseServices } from '../services/firebase';
import { FirebaseConfigScreen } from './FirebaseConfigScreen';
import { SafeImage } from './SafeImage';

export function TeamsView() {
  const { uiMode } = usePlatformStyle();
  const isApk = uiMode === 'apk';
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
    return <div className="h-64 rounded-[24px] bg-black/[0.06] dark:bg-white/[0.08] animate-pulse" />;
  }

  if (!data.activeTournament) {
    return (
      <div className="bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] rounded-[26px] p-10 sm:p-12 text-center">
        <h1 className="text-2xl font-display font-bold text-[#0B1F3A] dark:text-white">
          Teams &amp; Player Portal
        </h1>
        <p className="mt-2 text-sm text-[#8E8E93]">No tournaments published yet.</p>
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
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#8E8E93]">
            {t.name} · {t.season}
          </p>
          {!isApk && (
            <h1 className="text-[28px] sm:text-[32px] leading-tight font-display font-bold tracking-tight text-[#0B1F3A] dark:text-white">
              Teams &amp; Players
            </h1>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {data.tournaments.length > 1 && (
            <select
              aria-label="Select tournament"
              value={t.id}
              onChange={(e) => data.setSelectedTournamentId(e.target.value)}
              className="min-h-[44px] px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] rounded-xl"
            >
              {data.tournaments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}
          {/* iOS UISegmentedControl */}
          <div className="flex-1 sm:flex-initial grid grid-cols-2 p-1 bg-black/[0.06] dark:bg-white/[0.1] rounded-[13px] gap-1">
            <button
              type="button"
              onClick={() => setViewMode('teams')}
              className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-[10px] transition-all whitespace-nowrap cursor-pointer ${
                viewMode === 'teams'
                  ? 'bg-white dark:bg-[#2C2C2E] text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Franchises ({data.teams.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('players')}
              className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-[10px] transition-all whitespace-nowrap cursor-pointer ${
                viewMode === 'players'
                  ? 'bg-white dark:bg-[#2C2C2E] text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All Players ({data.players.length})
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'teams' ? (
        <div className="space-y-5 sm:space-y-6">
          <div
            className={`bg-white border border-black/[0.06] dark:border-white/[0.08] overflow-hidden ${
              isApk
                ? 'dark:bg-[#1C1C1E] rounded-[22px]'
                : 'dark:bg-[#171A21] rounded-2xl apple-web-window'
            }`}
          >
            {data.teams.length === 0 ? (
              <p className="p-10 text-sm text-[#8E8E93] text-center">
                No teams registered in this tournament yet.
              </p>
            ) : isApk ? (
                <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                  {data.teams.map((team) => {
                    const pct =
                      team.initialPurse > 0
                        ? Math.min(100, (team.totalSpent / team.initialPurse) * 100)
                        : 0;
                    const active = selectedTeam?.id === team.id;
                    return (
                      <li key={team.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedTeamId(team.id)}
                          className={`w-full px-4 py-3.5 min-h-[64px] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#EBF3FC] dark:bg-[#0A84FF]/15'
                              : 'active:bg-black/[0.03] dark:active:bg-white/[0.04]'
                          }`}
                        >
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
                                {team.shortCode} · {team.totalPlayers}/{team.maxSquadSize} squad
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right">
                              <p className="font-mono text-sm font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                                {formatCurrency(team.remainingPurse, currency, unit)}
                              </p>
                              <div className="mt-1 h-1 w-14 ml-auto bg-black/[0.08] dark:bg-white/[0.12] rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{ width: `${pct}%`, backgroundColor: team.color }}
                                />
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#C7C7CC]" />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
            ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-black/[0.06] dark:border-white/[0.08] bg-[#F2F2F7]/70 dark:bg-black/40 text-xs text-[#8E8E93]">
                        <th className="py-3 px-5">Franchise</th>
                        <th className="py-3 px-4">Owner / Manager</th>
                        <th className="py-3 px-4 text-right">Squad</th>
                        <th className="py-3 px-4 text-right">Initial Purse</th>
                        <th className="py-3 px-4 text-right">Spent</th>
                        <th className="py-3 px-5 text-right">Remaining</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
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
                                ? 'bg-[#EBF3FC] dark:bg-[#0A84FF]/15'
                                : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                            }`}
                          >
                            <td className="py-3.5 px-5">
                              <div className="flex items-center gap-3">
                                <SafeImage
                                  src={team.logoUrl}
                                  alt={team.name}
                                  fallbackText={team.shortCode}
                                  accentColor={team.color}
                                  className="w-9 h-9 rounded-xl"
                                />
                                <div>
                                  <p className="font-semibold text-[#0B1F3A] dark:text-white">
                                    {team.name}
                                  </p>
                                  <p className="text-xs font-mono text-[#8E8E93]">
                                    {team.shortCode}
                                  </p>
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
                            <td className="py-3.5 px-4 text-right font-mono text-[#8E8E93] tabular-nums">
                              {formatCurrency(team.initialPurse, currency, unit)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                              <div>{formatCurrency(team.totalSpent, currency, unit)}</div>
                              <div className="mt-1 h-1 w-20 ml-auto bg-black/[0.08] dark:bg-white/[0.12] rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{ width: `${pct}%`, backgroundColor: team.color }}
                                />
                              </div>
                            </td>
                            <td className="py-3.5 px-5 text-right font-mono font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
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
            <section className="bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] rounded-[22px] overflow-hidden">
              <div className="px-5 sm:px-6 py-4 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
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
                    <p className="text-xs text-[#8E8E93]">
                      {Object.entries(categoryBreakdown).length > 0
                        ? Object.entries(categoryBreakdown)
                            .map(([cat, count]) => `${cat}: ${count}`)
                            .join(' · ')
                        : 'No players purchased yet'}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-[#8E8E93]">
                  Remaining Purse:{' '}
                  <strong className="font-mono text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                    {formatCurrency(selectedTeam.remainingPurse, currency, unit)}
                  </strong>
                </p>
              </div>

              {selectedTeamRoster.length === 0 ? (
                <p className="p-8 text-sm text-[#8E8E93] text-center">
                  No players acquired by {selectedTeam.name} yet.
                </p>
              ) : isApk ? (
                  <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {selectedTeamRoster.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => setProfilePlayer(p)}
                          className="w-full px-4 py-3.5 min-h-[60px] flex items-center justify-between gap-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.04] cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <SafeImage
                              src={p.photoUrl}
                              alt={p.fullName}
                              fallbackText={p.fullName}
                              accentColor={selectedTeam.color}
                              className="w-10 h-10 rounded-xl shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#0B1F3A] dark:text-white truncate">
                                {p.fullName}
                              </p>
                              <p className="text-xs text-[#8E8E93] truncate">
                                {p.role} · {p.categoryName}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {formatCurrency(p.soldPrice ?? 0, currency, unit)}
                            </span>
                            <ChevronRight className="w-4 h-4 text-[#C7C7CC]" />
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
              ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-black/[0.06] dark:border-white/[0.08] bg-[#F2F2F7]/70 dark:bg-black/40 text-xs text-[#8E8E93]">
                          <th className="py-2.5 px-6">Player</th>
                          <th className="py-2.5 px-4">Role / Category</th>
                          <th className="py-2.5 px-4 text-right">Base Price</th>
                          <th className="py-2.5 px-6 text-right">Sold Price</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                        {selectedTeamRoster.map((p) => (
                          <tr
                            key={p.id}
                            onClick={() => setProfilePlayer(p)}
                            className="cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                          >
                            <td className="py-3 px-6">
                              <div className="flex items-center gap-3">
                                <SafeImage
                                  src={p.photoUrl}
                                  alt={p.fullName}
                                  fallbackText={p.fullName}
                                  accentColor={selectedTeam.color}
                                  className="w-9 h-9 rounded-xl"
                                />
                                <div>
                                  <p className="font-medium text-[#0B1F3A] dark:text-white">
                                    {p.fullName}
                                  </p>
                                  <p className="text-xs text-[#8E8E93]">{p.playerCode}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                              {p.role} · {p.categoryName}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs text-[#8E8E93] tabular-nums">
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
          {/* iOS Spotlight Search + Touch Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px] sm:flex-initial">
              <Search className="w-4 h-4 text-[#8E8E93] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player, ID, city..."
                className="w-full sm:w-72 min-h-[44px] pl-10 pr-3.5 py-2 text-sm bg-black/[0.05] dark:bg-white/[0.1] border border-transparent focus:border-[#007AFF] focus:bg-white dark:focus:bg-[#1C1C1E] rounded-xl focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'All' | PlayingRole)}
              className="min-h-[44px] px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] rounded-xl"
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
              className="min-h-[44px] px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] rounded-xl"
            >
              <option value="all">All Statuses</option>
              <option value="sold">Sold</option>
              <option value="pool">In Pool</option>
              <option value="unsold">Unsold</option>
            </select>
          </div>

          <div
            className={`bg-white border border-black/[0.06] dark:border-white/[0.08] overflow-hidden ${
              isApk
                ? 'dark:bg-[#1C1C1E] rounded-[22px]'
                : 'dark:bg-[#171A21] rounded-2xl apple-web-window'
            }`}
          >
            {filteredPlayers.length === 0 ? (
              <p className="p-10 text-sm text-[#8E8E93] text-center">No matching players found.</p>
            ) : isApk ? (
                <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                  {filteredPlayers.map((p) => {
                    const buyer = p.soldToTeamId ? teamMap.get(p.soldToTeamId) : null;
                    return (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => setProfilePlayer(p)}
                          className="w-full px-4 py-3.5 min-h-[62px] flex items-center justify-between gap-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.04] cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <SafeImage
                              src={p.photoUrl}
                              alt={p.fullName}
                              fallbackText={p.fullName}
                              className="w-10 h-10 rounded-xl shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#0B1F3A] dark:text-white truncate">
                                {p.fullName}
                              </p>
                              <p className="text-xs text-[#8E8E93] truncate">
                                {p.role} ·{' '}
                                {p.auctionStatus === 'sold' && buyer
                                  ? `Sold (${buyer.shortCode})`
                                  : p.auctionStatus}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-xs font-semibold tabular-nums text-[#007AFF] dark:text-[#0A84FF]">
                              {p.soldPrice !== null
                                ? formatCurrency(p.soldPrice, currency, unit)
                                : formatCurrency(p.basePrice, currency, unit)}
                            </span>
                            <ChevronRight className="w-4 h-4 text-[#C7C7CC]" />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
            ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-black/[0.06] dark:border-white/[0.08] bg-[#F2F2F7]/70 dark:bg-black/40 text-xs text-[#8E8E93]">
                        <th className="py-3 px-5">Player</th>
                        <th className="py-3 px-4">Role · Category</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Base</th>
                        <th className="py-3 px-5 text-right">Sold</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                      {filteredPlayers.map((p) => {
                        const buyer = p.soldToTeamId ? teamMap.get(p.soldToTeamId) : null;
                        return (
                          <tr
                            key={p.id}
                            onClick={() => setProfilePlayer(p)}
                            className="cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                          >
                            <td className="py-3 px-5">
                              <div className="flex items-center gap-3">
                                <SafeImage
                                  src={p.photoUrl}
                                  alt={p.fullName}
                                  fallbackText={p.fullName}
                                  className="w-9 h-9 rounded-xl"
                                />
                                <div>
                                  <p className="font-medium text-[#0B1F3A] dark:text-white">
                                    {p.fullName}
                                  </p>
                                  <p className="text-xs text-[#8E8E93]">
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
                            <td className="py-3 px-4 text-right font-mono text-xs text-[#8E8E93] tabular-nums">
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

      {/* iPhone Bottom Sheet / Desktop Modal for Player Profile */}
      {profilePlayer && (
        <div
          className={`fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-center ${
            isApk ? 'items-end' : 'items-center p-4'
          }`}
          onClick={() => setProfilePlayer(null)}
        >
          <div
            className={`ios-sheet-enter max-w-lg w-full bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] overflow-hidden pb-safe ${
              isApk ? 'rounded-t-[28px]' : 'rounded-2xl shadow-2xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`bg-[#0B1F3A] text-white px-6 pb-5 ${isApk ? 'pt-3' : 'pt-5'}`}>
              {isApk && (
                <div className="pb-3 flex justify-center">
                  <div className="w-10 h-1 rounded-full bg-white/30" />
                </div>
              )}
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <SafeImage
                    src={profilePlayer.photoUrl}
                    alt={profilePlayer.fullName}
                    fallbackText={profilePlayer.fullName}
                    className="w-16 h-16 rounded-2xl"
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
                  className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <p className="text-xs text-[#8E8E93]">
                {profilePlayer.battingStyle} · {profilePlayer.bowlingStyle}
              </p>
              <div className="grid grid-cols-3 gap-2.5 text-center">
                {[
                  ['Matches', profilePlayer.stats.matches],
                  ['Runs', profilePlayer.stats.runs],
                  ['Wickets', profilePlayer.stats.wickets],
                  ['Average', profilePlayer.stats.battingAverage.toFixed(1)],
                  ['Strike Rate', profilePlayer.stats.strikeRate.toFixed(1)],
                  [
                    'Economy',
                    profilePlayer.stats.economy > 0 ? profilePlayer.stats.economy.toFixed(2) : '—',
                  ],
                ].map(([label, value]) => (
                  <div
                    key={String(label)}
                    className="bg-[#F2F2F7] dark:bg-[#2C2C2E] rounded-2xl p-3"
                  >
                    <p className="text-[11px] text-[#8E8E93]">{label}</p>
                    <p className="font-mono font-semibold tabular-nums mt-0.5">{value}</p>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-black/[0.06] dark:border-white/[0.08] text-xs">
                <span className="text-[#8E8E93]">
                  Base:{' '}
                  <strong className="font-mono text-[#0B1F3A] dark:text-white">
                    {formatCurrency(profilePlayer.basePrice, currency, unit)}
                  </strong>
                </span>
                <span className="font-semibold text-[#007AFF] dark:text-[#0A84FF] font-mono">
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
