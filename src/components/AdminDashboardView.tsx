import { useState, type FormEvent } from 'react';
import { Plus, Trash2, Search, RotateCcw } from 'lucide-react';
import {
  formatMoney,
  type AuctionSettings,
  type AuctionState,
  type CurrencyUnit,
  type PlayerRole,
  type PlayerStatus,
  type PlayerTier,
} from '../types/auction';
import type { NewPlayerInput, NewTeamInput } from '../hooks/useAuctionStore';

interface AdminDashboardViewProps {
  state: AuctionState;
  onAddPlayer: (input: NewPlayerInput) => void;
  onDeletePlayer: (playerId: string) => void;
  onBringToBlock: (playerId: string) => void;
  onRequeueUnsold: () => void;
  onAddTeam: (input: NewTeamInput) => void;
  onUpdateTeamPurse: (teamId: string, purse: number) => void;
  onUpdateSettings: (patch: Partial<AuctionSettings>) => void;
  onResetAllBids: () => void;
  onResetToSeed: () => void;
  onGoToLive: () => void;
}

type AdminSection = 'players' | 'franchises' | 'settings';

export function AdminDashboardView({
  state,
  onAddPlayer,
  onDeletePlayer,
  onBringToBlock,
  onRequeueUnsold,
  onAddTeam,
  onUpdateTeamPurse,
  onUpdateSettings,
  onResetAllBids,
  onResetToSeed,
  onGoToLive,
}: AdminDashboardViewProps) {
  const [section, setSection] = useState<AdminSection>('players');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PlayerStatus>('all');
  const [showAddPlayer, setShowAddPlayer] = useState(false);

  const [playerForm, setPlayerForm] = useState<NewPlayerInput>({
    name: '',
    role: 'Batter',
    tier: 'Gold',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm medium',
    city: 'Lahore',
    age: 24,
    basePrice: 20,
    matches: 25,
    runs: 600,
    wickets: 5,
    strikeRate: 135,
    economy: 7.5,
    average: 30,
  });

  const [teamForm, setTeamForm] = useState<NewTeamInput>({
    name: '',
    shortCode: '',
    color: '#0D6E4F',
    owner: '',
    homeCity: '',
    totalPurse: 500,
    maxSquadSize: 15,
  });

  const [confirmReset, setConfirmReset] = useState<'none' | 'bids' | 'seed'>('none');

  const teamById = new Map(state.teams.map((t) => [t.id, t]));

  const filteredPlayers = state.players.filter((p) => {
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.city.toLowerCase().includes(q) ||
      p.role.toLowerCase().includes(q) ||
      p.tier.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const handleCreatePlayer = (e: FormEvent) => {
    e.preventDefault();
    if (!playerForm.name.trim()) return;
    onAddPlayer(playerForm);
    setPlayerForm((prev) => ({ ...prev, name: '' }));
    setShowAddPlayer(false);
  };

  const handleCreateTeam = (e: FormEvent) => {
    e.preventDefault();
    if (!teamForm.name.trim() || !teamForm.shortCode.trim()) return;
    onAddTeam(teamForm);
    setTeamForm({
      name: '',
      shortCode: '',
      color: '#0D6E4F',
      owner: '',
      homeCity: '',
      totalPurse: 500,
      maxSquadSize: 15,
    });
  };

  const unsoldCount = state.players.filter((p) => p.status === 'unsold').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            Register players, adjust franchise budgets, and configure tournament auction rules.
          </p>
        </div>

        <div className="inline-flex p-1 bg-slate-200/70 rounded-lg gap-1">
          {(
            [
              ['players', 'Player Pool'],
              ['franchises', 'Franchises'],
              ['settings', 'Rules & Reset'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {section === 'players' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search player, city, role..."
                  className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900 w-64"
                />
              </div>

              <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1">
                {(['all', 'live', 'upcoming', 'sold', 'unsold'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                      statusFilter === status
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {unsoldCount > 0 && (
                <button
                  type="button"
                  onClick={onRequeueUnsold}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Re-queue Unsold ({unsoldCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAddPlayer((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D6E4F] rounded-lg hover:bg-[#09563D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {showAddPlayer ? 'Close Form' : 'Add Player'}
              </button>
            </div>
          </div>

          {showAddPlayer && (
            <form
              onSubmit={handleCreatePlayer}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-base font-semibold text-slate-900">Register New Player</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <label className="block space-y-1 text-xs text-slate-600">
                  <span>Full Name</span>
                  <input
                    required
                    type="text"
                    value={playerForm.name}
                    onChange={(e) => setPlayerForm({ ...playerForm, name: e.target.value })}
                    placeholder="e.g. Salman Irshad"
                    className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </label>
                <label className="block space-y-1 text-xs text-slate-600">
                  <span>Role</span>
                  <select
                    value={playerForm.role}
                    onChange={(e) =>
                      setPlayerForm({ ...playerForm, role: e.target.value as PlayerRole })
                    }
                    className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-slate-900"
                  >
                    <option value="Batter">Batter</option>
                    <option value="Bowler">Bowler</option>
                    <option value="All-Rounder">All-Rounder</option>
                    <option value="Wicket-Keeper">Wicket-Keeper</option>
                  </select>
                </label>
                <label className="block space-y-1 text-xs text-slate-600">
                  <span>Category Tier</span>
                  <select
                    value={playerForm.tier}
                    onChange={(e) =>
                      setPlayerForm({ ...playerForm, tier: e.target.value as PlayerTier })
                    }
                    className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-slate-900"
                  >
                    <option value="Marquee">Marquee</option>
                    <option value="Platinum">Platinum</option>
                    <option value="Gold">Gold</option>
                    <option value="Silver">Silver</option>
                  </select>
                </label>
                <label className="block space-y-1 text-xs text-slate-600">
                  <span>Base Price</span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={playerForm.basePrice}
                    onChange={(e) =>
                      setPlayerForm({ ...playerForm, basePrice: Number(e.target.value) || 10 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </label>
                <label className="block space-y-1 text-xs text-slate-600">
                  <span>City</span>
                  <input
                    type="text"
                    value={playerForm.city}
                    onChange={(e) => setPlayerForm({ ...playerForm, city: e.target.value })}
                    className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </label>
                <label className="block space-y-1 text-xs text-slate-600">
                  <span>Matches</span>
                  <input
                    type="number"
                    min={0}
                    value={playerForm.matches}
                    onChange={(e) =>
                      setPlayerForm({ ...playerForm, matches: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </label>
                <label className="block space-y-1 text-xs text-slate-600">
                  <span>Runs</span>
                  <input
                    type="number"
                    min={0}
                    value={playerForm.runs}
                    onChange={(e) =>
                      setPlayerForm({ ...playerForm, runs: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </label>
                <label className="block space-y-1 text-xs text-slate-600">
                  <span>Wickets</span>
                  <input
                    type="number"
                    min={0}
                    value={playerForm.wickets}
                    onChange={(e) =>
                      setPlayerForm({ ...playerForm, wickets: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddPlayer(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6E4F] rounded-lg hover:bg-[#09563D] cursor-pointer"
                >
                  Save Player
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">Lot</th>
                    <th className="py-3 px-4">Player</th>
                    <th className="py-3 px-4">Role / Tier</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Base</th>
                    <th className="py-3 px-4 text-right">Sold</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredPlayers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                        No players match your current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredPlayers.map((player) => {
                      const buyer = player.soldToTeamId
                        ? teamById.get(player.soldToTeamId)
                        : undefined;
                      const statusColor =
                        player.status === 'sold'
                          ? 'text-[#0D6E4F]'
                          : player.status === 'live'
                            ? 'text-amber-700 font-semibold'
                            : player.status === 'unsold'
                              ? 'text-red-600'
                              : 'text-slate-500';
                      return (
                        <tr key={player.id} className="hover:bg-slate-50">
                          <td className="py-3 px-5 font-mono text-xs text-slate-500 tabular-nums">
                            #{player.lotNumber}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-900">{player.name}</p>
                            <p className="text-xs text-slate-500">{player.city}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {player.role} · {player.tier}
                          </td>
                          <td className={`py-3 px-4 text-xs capitalize ${statusColor}`}>
                            {player.status === 'sold' && buyer
                              ? `Sold · ${buyer.shortCode}`
                              : player.status}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                            {formatMoney(player.basePrice, state.settings.currency)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                            {player.soldPrice !== undefined
                              ? formatMoney(player.soldPrice, state.settings.currency)
                              : '—'}
                          </td>
                          <td className="py-3 px-5 text-right">
                            <div className="inline-flex items-center gap-2">
                              {player.status !== 'live' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onBringToBlock(player.id);
                                    onGoToLive();
                                  }}
                                  className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:border-slate-900 hover:text-slate-900 transition-colors cursor-pointer"
                                >
                                  Send Live
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeletePlayer(player.id)}
                                aria-label={`Delete ${player.name}`}
                                className="p-1.5 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {section === 'franchises' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">Active Franchises</h2>
            </div>
            <ul className="divide-y divide-slate-100">
              {state.teams.map((team) => (
                <li
                  key={team.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-mono font-semibold text-white"
                      style={{ backgroundColor: team.color }}
                    >
                      {team.shortCode}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{team.name}</p>
                      <p className="text-xs text-slate-500">
                        {team.homeCity} · {team.owner}
                      </p>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-500">
                    <span>Purse</span>
                    <input
                      type="number"
                      min={50}
                      step={25}
                      value={team.totalPurse}
                      onChange={(e) => onUpdateTeamPurse(team.id, Number(e.target.value) || 500)}
                      className="w-24 px-2.5 py-1.5 text-right font-mono text-sm text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                  </label>
                </li>
              ))}
            </ul>
          </div>

          <form
            onSubmit={handleCreateTeam}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900">Add Franchise</h2>
            <label className="block space-y-1 text-xs text-slate-600">
              <span>Franchise Name</span>
              <input
                required
                type="text"
                value={teamForm.name}
                onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
                placeholder="e.g. Faisalabad Wolves"
                className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs text-slate-600">
                <span>Short Code (3 letters)</span>
                <input
                  required
                  maxLength={3}
                  type="text"
                  value={teamForm.shortCode}
                  onChange={(e) =>
                    setTeamForm({ ...teamForm, shortCode: e.target.value.toUpperCase() })
                  }
                  placeholder="FSW"
                  className="w-full px-3 py-2 text-sm font-mono uppercase text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </label>
              <label className="block space-y-1 text-xs text-slate-600">
                <span>Brand Color</span>
                <input
                  type="color"
                  value={teamForm.color}
                  onChange={(e) => setTeamForm({ ...teamForm, color: e.target.value })}
                  className="w-full h-[38px] p-1 border border-slate-200 rounded-lg bg-white cursor-pointer"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs text-slate-600">
                <span>Owner</span>
                <input
                  type="text"
                  value={teamForm.owner}
                  onChange={(e) => setTeamForm({ ...teamForm, owner: e.target.value })}
                  placeholder="Owner name"
                  className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </label>
              <label className="block space-y-1 text-xs text-slate-600">
                <span>Home City</span>
                <input
                  type="text"
                  value={teamForm.homeCity}
                  onChange={(e) => setTeamForm({ ...teamForm, homeCity: e.target.value })}
                  placeholder="Faisalabad"
                  className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs text-slate-600">
                <span>Total Purse</span>
                <input
                  type="number"
                  min={50}
                  value={teamForm.totalPurse}
                  onChange={(e) =>
                    setTeamForm({ ...teamForm, totalPurse: Number(e.target.value) || 500 })
                  }
                  className="w-full px-3 py-2 text-sm font-mono text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </label>
              <label className="block space-y-1 text-xs text-slate-600">
                <span>Max Squad</span>
                <input
                  type="number"
                  min={5}
                  max={30}
                  value={teamForm.maxSquadSize}
                  onChange={(e) =>
                    setTeamForm({ ...teamForm, maxSquadSize: Number(e.target.value) || 15 })
                  }
                  className="w-full px-3 py-2 text-sm font-mono text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </label>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 text-xs font-semibold text-white bg-[#0D6E4F] rounded-lg hover:bg-[#09563D] transition-colors cursor-pointer"
            >
              Create Franchise
            </button>
          </form>
        </div>
      )}

      {section === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Tournament Configuration</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1 text-xs text-slate-600">
                <span>Tournament Name</span>
                <input
                  type="text"
                  value={state.settings.tournamentName}
                  onChange={(e) => onUpdateSettings({ tournamentName: e.target.value })}
                  className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </label>
              <label className="block space-y-1 text-xs text-slate-600">
                <span>Season Label</span>
                <input
                  type="text"
                  value={state.settings.seasonLabel}
                  onChange={(e) => onUpdateSettings({ seasonLabel: e.target.value })}
                  className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </label>
              <label className="block space-y-1 text-xs text-slate-600 sm:col-span-2">
                <span>Venue</span>
                <input
                  type="text"
                  value={state.settings.venue}
                  onChange={(e) => onUpdateSettings({ venue: e.target.value })}
                  className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </label>
              <label className="block space-y-1 text-xs text-slate-600">
                <span>Currency / Point Unit</span>
                <select
                  value={state.settings.currency}
                  onChange={(e) =>
                    onUpdateSettings({ currency: e.target.value as CurrencyUnit })
                  }
                  className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-slate-900"
                >
                  <option value="PKR_L">PKR Lakhs (Rs 50L)</option>
                  <option value="INR_L">INR Lakhs (₹50L)</option>
                  <option value="USD_K">USD Thousands ($50K)</option>
                  <option value="PTS">Auction Points (50 pts)</option>
                </select>
              </label>
              <label className="block space-y-1 text-xs text-slate-600">
                <span>Default Bid Increment</span>
                <input
                  type="number"
                  min={1}
                  value={state.settings.defaultIncrement}
                  onChange={(e) =>
                    onUpdateSettings({ defaultIncrement: Math.max(1, Number(e.target.value) || 5) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </label>
              <label className="block space-y-1 text-xs text-slate-600">
                <span>Shot Clock (seconds)</span>
                <input
                  type="number"
                  min={10}
                  max={180}
                  value={state.settings.timerSeconds}
                  onChange={(e) =>
                    onUpdateSettings({ timerSeconds: Math.max(10, Number(e.target.value) || 30) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </label>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Auction Reset Controls</h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              State is stored locally in your browser and synced live with the Broadcast Overlay.
              Use the options below to restart bidding or restore the default sample tournament.
            </p>

            <div className="space-y-2.5 pt-2">
              {confirmReset === 'bids' ? (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
                  <p className="text-xs text-amber-900 font-medium">
                    Clear all bids and return every player to upcoming?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onResetAllBids();
                        setConfirmReset('none');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 rounded-md hover:bg-amber-800 cursor-pointer"
                    >
                      Confirm Clear Bids
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset('none')}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset('bids')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restart Auction (Keep Players & Teams)
                </button>
              )}

              {confirmReset === 'seed' ? (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg space-y-2">
                  <p className="text-xs text-red-900 font-medium">
                    Restore default sample franchises, players, and bids?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onResetToSeed();
                        setConfirmReset('none');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 cursor-pointer"
                    >
                      Confirm Full Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset('none')}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset('seed')}
                  className="w-full px-4 py-2.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                >
                  Restore Default Sample Data
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
