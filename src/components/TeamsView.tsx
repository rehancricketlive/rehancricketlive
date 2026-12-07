import { useState } from 'react';
import {
  formatMoney,
  getTeamInitials,
  type AuctionState,
  type Player,
} from '../types/auction';

interface TeamsViewProps {
  state: AuctionState;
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

export function TeamsView({ state, teamStatsMap }: TeamsViewProps) {
  const [selectedTeamId, setSelectedTeamId] = useState<string>(state.teams[0]?.id ?? '');
  const selectedTeam =
    state.teams.find((t) => t.id === selectedTeamId) ?? state.teams[0] ?? null;
  const selectedStats = selectedTeam ? teamStatsMap.get(selectedTeam.id) : undefined;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Franchise Squads</h1>
        <p className="mt-1 text-sm text-slate-500">
          Live purse utilization, remaining budgets, and acquired rosters across all{' '}
          {state.teams.length} franchises.
        </p>
      </div>

      {/* Franchise Overview Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-5">Franchise</th>
                <th className="py-3 px-4">Owner</th>
                <th className="py-3 px-4 text-right">Squad</th>
                <th className="py-3 px-4 text-right">Total Purse</th>
                <th className="py-3 px-4 text-right">Spent</th>
                <th className="py-3 px-5 text-right">Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {state.teams.map((team) => {
                const stats = teamStatsMap.get(team.id);
                const spent = stats?.spent ?? 0;
                const remaining = stats?.remaining ?? team.totalPurse;
                const squadCount = stats?.squadCount ?? 0;
                const pctSpent = team.totalPurse > 0 ? Math.min(100, (spent / team.totalPurse) * 100) : 0;
                const isSelected = selectedTeam?.id === team.id;

                return (
                  <tr
                    key={team.id}
                    onClick={() => setSelectedTeamId(team.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#ECFDF5]/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-mono font-semibold text-white shrink-0"
                          style={{ backgroundColor: team.color }}
                        >
                          {getTeamInitials(team.shortCode)}
                        </span>
                        <div>
                          <p className="font-semibold text-slate-900">{team.name}</p>
                          <p className="text-xs text-slate-500">{team.homeCity}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{team.owner}</td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-900 tabular-nums">
                      {squadCount}/{team.maxSquadSize}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-600 tabular-nums">
                      {formatMoney(team.totalPurse, state.settings.currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-900 tabular-nums">
                      <div>{formatMoney(spent, state.settings.currency)}</div>
                      <div className="mt-1 h-1 w-20 ml-auto bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pctSpent}%`, backgroundColor: team.color }}
                        />
                      </div>
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-semibold text-[#0D6E4F] tabular-nums">
                      {formatMoney(remaining, state.settings.currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Franchise Roster Detail */}
      {selectedTeam && selectedStats && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span
                className="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-mono font-semibold text-white shrink-0"
                style={{ backgroundColor: selectedTeam.color }}
              >
                {getTeamInitials(selectedTeam.shortCode)}
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {selectedTeam.name} Roster
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedTeam.homeCity} · Owner: {selectedTeam.owner} ·{' '}
                  <span className="font-mono tabular-nums">
                    {selectedStats.squadCount} signed
                  </span>
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-slate-500">
              Remaining Purse:{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatMoney(selectedStats.remaining, state.settings.currency)}
              </span>
            </div>
          </div>

          {selectedStats.players.length === 0 ? (
            <p className="px-6 py-10 text-sm text-slate-500 text-center">
              No players acquired by {selectedTeam.name} yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-6">Lot</th>
                    <th className="py-2.5 px-4">Player</th>
                    <th className="py-2.5 px-4">Role</th>
                    <th className="py-2.5 px-4">Tier</th>
                    <th className="py-2.5 px-4 text-right">Base Price</th>
                    <th className="py-2.5 px-6 text-right">Sold Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {selectedStats.players.map((player) => (
                    <tr key={player.id} className="hover:bg-slate-50">
                      <td className="py-3 px-6 font-mono text-xs text-slate-500 tabular-nums">
                        #{player.lotNumber}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">{player.name}</td>
                      <td className="py-3 px-4 text-slate-600">{player.role}</td>
                      <td className="py-3 px-4 text-slate-600">{player.tier}</td>
                      <td className="py-3 px-4 text-right font-mono text-slate-500 tabular-nums">
                        {formatMoney(player.basePrice, state.settings.currency)}
                      </td>
                      <td className="py-3 px-6 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(player.soldPrice ?? 0, state.settings.currency)}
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
  );
}
