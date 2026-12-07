import { useState, useEffect } from 'react';
import {
  Gavel,
  Undo2,
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Check,
  X,
} from 'lucide-react';
import {
  formatMoney,
  getTeamInitials,
  type AuctionState,
  type BidEntry,
  type Player,
  type Team,
} from '../types/auction';

interface LiveAuctionViewProps {
  state: AuctionState;
  activePlayer: Player | null;
  leadingTeam: Team | null;
  activeBids: BidEntry[];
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
  onPlaceBid: (teamId: string, customAmount?: number) => { ok: boolean; error?: string };
  onUndoBid: () => void;
  onMarkSold: () => void;
  onMarkUnsold: () => void;
  onBringToBlock: (playerId: string) => void;
  onRequeueUnsold: () => void;
  onDismissDecision: () => void;
  onOpenBroadcast: () => void;
}

const INCREMENT_OPTIONS = [5, 10, 20, 25];

export function LiveAuctionView({
  state,
  activePlayer,
  leadingTeam,
  activeBids,
  teamStatsMap,
  onPlaceBid,
  onUndoBid,
  onMarkSold,
  onMarkUnsold,
  onBringToBlock,
  onRequeueUnsold,
  onDismissDecision,
  onOpenBroadcast,
}: LiveAuctionViewProps) {
  const [selectedIncrement, setSelectedIncrement] = useState(state.settings.defaultIncrement);
  const [secondsLeft, setSecondsLeft] = useState(state.settings.timerSeconds);
  const [timerRunning, setTimerRunning] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedIncrement(state.settings.defaultIncrement);
  }, [state.settings.defaultIncrement]);

  useEffect(() => {
    setSecondsLeft(state.settings.timerSeconds);
    setTimerRunning(false);
    setFeedbackError(null);
  }, [activePlayer?.id, state.settings.timerSeconds]);

  useEffect(() => {
    if (!timerRunning) return;
    if (secondsLeft <= 0) {
      setTimerRunning(false);
      return;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, secondsLeft]);

  const handleTeamBid = (teamId: string) => {
    if (!activePlayer) return;
    const targetAmount = leadingTeam
      ? state.currentBid + selectedIncrement
      : activePlayer.basePrice;
    const result = onPlaceBid(teamId, targetAmount);
    if (!result.ok) {
      setFeedbackError(result.error ?? 'Unable to place bid.');
      return;
    }
    setFeedbackError(null);
    setSecondsLeft(state.settings.timerSeconds);
  };

  const upcomingPlayers = state.players.filter((p) => p.status === 'upcoming');
  const unsoldPlayers = state.players.filter((p) => p.status === 'unsold');
  const soldCount = state.players.filter((p) => p.status === 'sold').length;
  const totalSpent = state.players
    .filter((p) => p.status === 'sold')
    .reduce((sum, p) => sum + (p.soldPrice ?? 0), 0);

  const teamById = new Map(state.teams.map((t) => [t.id, t]));
  const nextBidAmount = activePlayer
    ? leadingTeam
      ? state.currentBid + selectedIncrement
      : activePlayer.basePrice
    : 0;

  return (
    <div className="space-y-6">
      {/* Decision Banner */}
      {state.lastDecision && (
        <div
          className={`flex items-center justify-between gap-4 px-5 py-3.5 rounded-xl border text-sm ${
            state.lastDecision.type === 'sold'
              ? 'bg-[#ECFDF5] border-[#0D6E4F]/25 text-[#064E3B]'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-3">
            {state.lastDecision.type === 'sold' ? (
              <Check className="w-4 h-4 shrink-0 text-[#0D6E4F]" />
            ) : (
              <X className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>
              {state.lastDecision.type === 'sold' ? (
                <>
                  <strong className="font-semibold">{state.lastDecision.playerName}</strong> sold to{' '}
                  <strong className="font-semibold">{state.lastDecision.teamName}</strong> for{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(state.lastDecision.amount ?? 0, state.settings.currency)}
                  </span>
                </>
              ) : (
                <>
                  <strong className="font-semibold">{state.lastDecision.playerName}</strong> passed
                  as unsold.
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={onDismissDecision}
            className="text-xs font-medium opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">Tournament</p>
          <p className="mt-1 text-base font-semibold text-slate-900 truncate">
            {state.settings.tournamentName}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">Players Sold</p>
          <p className="mt-1 text-base font-mono font-semibold text-slate-900 tabular-nums">
            {soldCount} / {state.players.length}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">Total Purse Spent</p>
          <p className="mt-1 text-base font-mono font-semibold text-slate-900 tabular-nums">
            {formatMoney(totalSpent, state.settings.currency)}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">Queue Remaining</p>
          <p className="mt-1 text-base font-mono font-semibold text-slate-900 tabular-nums">
            {upcomingPlayers.length} upcoming · {unsoldPlayers.length} unsold
          </p>
        </div>
      </div>

      {/* Main Split: Auction Block + Right Queue/Log */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: Active Player + Franchise Paddles */}
        <div className="xl:col-span-8 space-y-6">
          {activePlayer ? (
            <>
              {/* Active Lot Stage */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-[#0F172A] text-white px-6 py-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-300">
                      Lot #{activePlayer.lotNumber} · {activePlayer.tier} · {activePlayer.role}
                    </p>
                    <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-white">
                      {activePlayer.name}
                    </h1>
                    <p className="mt-1 text-sm text-slate-300">
                      {activePlayer.battingStyle} · {activePlayer.bowlingStyle} · {activePlayer.city} · Age{' '}
                      <span className="tabular-nums">{activePlayer.age}</span>
                    </p>
                  </div>

                  {/* Shot Clock */}
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-xs text-slate-400">Bid Clock</p>
                      <p
                        className={`text-2xl font-mono font-semibold tabular-nums ${
                          secondsLeft <= 5
                            ? 'text-red-400'
                            : secondsLeft <= 10
                              ? 'text-amber-300'
                              : 'text-white'
                        }`}
                      >
                        00:{String(secondsLeft).padStart(2, '0')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTimerRunning((r) => !r)}
                        aria-label={timerRunning ? 'Pause timer' : 'Start timer'}
                        className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                      >
                        {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSecondsLeft(state.settings.timerSeconds);
                          setTimerRunning(false);
                        }}
                        aria-label="Reset timer"
                        className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bid Readout & Career Numbers */}
                <div className="px-6 py-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center border-b border-slate-200">
                  <div className="md:col-span-5 space-y-1">
                    <p className="text-xs text-slate-500">
                      {leadingTeam ? 'Current Highest Bid' : 'Base Price (Opening Bid)'}
                    </p>
                    <p className="text-4xl font-mono font-semibold tracking-tight text-slate-900 tabular-nums">
                      {formatMoney(state.currentBid, state.settings.currency)}
                    </p>
                    <p className="text-sm text-slate-600 pt-1">
                      {leadingTeam ? (
                        <span>
                          Held by{' '}
                          <strong className="font-semibold text-slate-900">
                            {leadingTeam.name} ({leadingTeam.shortCode})
                          </strong>
                        </span>
                      ) : (
                        <span>Awaiting opening paddle</span>
                      )}
                    </p>
                  </div>

                  <div className="md:col-span-7 grid grid-cols-3 sm:grid-cols-6 gap-4 pt-4 md:pt-0 border-t md:border-t-0 md:border-l border-slate-200 md:pl-6">
                    <div>
                      <p className="text-xs text-slate-500">Matches</p>
                      <p className="mt-0.5 text-base font-mono font-semibold text-slate-900 tabular-nums">
                        {activePlayer.stats.matches}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Runs</p>
                      <p className="mt-0.5 text-base font-mono font-semibold text-slate-900 tabular-nums">
                        {activePlayer.stats.runs}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Wickets</p>
                      <p className="mt-0.5 text-base font-mono font-semibold text-slate-900 tabular-nums">
                        {activePlayer.stats.wickets}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Avg</p>
                      <p className="mt-0.5 text-base font-mono font-semibold text-slate-900 tabular-nums">
                        {activePlayer.stats.average.toFixed(1)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Strike Rt</p>
                      <p className="mt-0.5 text-base font-mono font-semibold text-slate-900 tabular-nums">
                        {activePlayer.stats.strikeRate.toFixed(1)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Econ</p>
                      <p className="mt-0.5 text-base font-mono font-semibold text-slate-900 tabular-nums">
                        {activePlayer.stats.economy > 0
                          ? activePlayer.stats.economy.toFixed(2)
                          : '—'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Action Controls Bar */}
                <div className="px-6 py-4 bg-slate-50/70 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 whitespace-nowrap">Increment</span>
                    <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg gap-1">
                      {INCREMENT_OPTIONS.map((inc) => (
                        <button
                          key={inc}
                          type="button"
                          onClick={() => setSelectedIncrement(inc)}
                          className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            selectedIncrement === inc
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          +{inc}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onUndoBid}
                      disabled={activeBids.length === 0}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Undo Bid
                    </button>
                    <button
                      type="button"
                      onClick={onMarkUnsold}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      Mark Unsold
                    </button>
                    <button
                      type="button"
                      onClick={onMarkSold}
                      disabled={!leadingTeam}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D6E4F] rounded-lg hover:bg-[#09563D] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Gavel className="w-3.5 h-3.5" />
                      Sell Player
                    </button>
                  </div>
                </div>
              </section>

              {/* Franchise Bid Paddles */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Franchise Bidding Paddles</h2>
                    <p className="text-xs text-slate-500">
                      Click a franchise to record{' '}
                      <span className="font-mono font-medium text-slate-700 tabular-nums">
                        {formatMoney(nextBidAmount, state.settings.currency)}
                      </span>{' '}
                      ({leadingTeam ? 'next increment' : 'opening base price'})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenBroadcast}
                    className="text-xs font-medium text-[#0D6E4F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Preview Broadcast Overlay
                  </button>
                </div>

                {feedbackError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2">
                    {feedbackError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {state.teams.map((team) => {
                    const stats = teamStatsMap.get(team.id);
                    const remaining = stats?.remaining ?? 0;
                    const squadCount = stats?.squadCount ?? 0;
                    const isLeading = state.leadingTeamId === team.id;
                    const isFull = squadCount >= team.maxSquadSize;
                    const cannotAfford = nextBidAmount > remaining;
                    const disabled = isLeading || isFull || cannotAfford;

                    return (
                      <button
                        key={team.id}
                        type="button"
                        onClick={() => handleTeamBid(team.id)}
                        disabled={disabled}
                        className={`text-left p-4 rounded-xl border transition-colors cursor-pointer disabled:cursor-not-allowed ${
                          isLeading
                            ? 'bg-[#ECFDF5] border-[#0D6E4F] text-slate-900'
                            : disabled
                              ? 'bg-slate-50 border-slate-200 text-slate-400'
                              : 'bg-white border-slate-200 hover:border-slate-900 text-slate-900'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-mono font-semibold text-white shrink-0"
                              style={{ backgroundColor: team.color }}
                            >
                              {getTeamInitials(team.shortCode)}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">{team.name}</p>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {squadCount}/{team.maxSquadSize} squad
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-mono font-semibold tabular-nums shrink-0">
                            {isLeading
                              ? 'Leading'
                              : isFull
                                ? 'Full'
                                : cannotAfford
                                  ? 'Low purse'
                                  : formatMoney(nextBidAmount, state.settings.currency)}
                          </span>
                        </div>
                        <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex items-center justify-between text-xs text-slate-500">
                          <span>Purse left</span>
                          <span className="font-mono font-medium text-slate-700 tabular-nums">
                            {formatMoney(remaining, state.settings.currency)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          ) : (
            <section className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
              <h2 className="text-xl font-semibold text-slate-900">All scheduled lots completed</h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                There are no active or upcoming players on the auction block. You can bring unsold
                players back for an accelerated round or pick any player from the admin roster.
              </p>
              {unsoldPlayers.length > 0 && (
                <button
                  type="button"
                  onClick={onRequeueUnsold}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6E4F] rounded-lg hover:bg-[#09563D] transition-colors cursor-pointer"
                >
                  Re-queue {unsoldPlayers.length} Unsold Players
                </button>
              )}
            </section>
          )}
        </div>

        {/* Right 4 cols: Bid History & Up Next Queue */}
        <div className="xl:col-span-4 space-y-6">
          {/* Live Bid Ledger */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Bid Log</h2>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {activeBids.length} bids
              </span>
            </div>
            {activeBids.length === 0 ? (
              <p className="px-5 py-8 text-xs text-slate-500 text-center">
                No bids recorded for this lot yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {[...activeBids].reverse().map((bid, idx) => {
                  const team = teamById.get(bid.teamId);
                  return (
                    <li
                      key={bid.id}
                      className={`px-5 py-2.5 flex items-center justify-between text-xs ${
                        idx === 0 ? 'bg-[#ECFDF5]/60 font-medium text-slate-900' : 'text-slate-600'
                      }`}
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-medium text-slate-900">
                          {team?.name ?? bid.teamId}
                        </span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className="font-mono text-slate-400 tabular-nums">
                          {bid.timestamp}
                        </span>
                      </div>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                        {formatMoney(bid.amount, state.settings.currency)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Up Next Queue */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Up Next Queue</h2>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {upcomingPlayers.length} waiting
              </span>
            </div>
            {upcomingPlayers.length === 0 ? (
              <div className="px-5 py-8 text-center space-y-2">
                <p className="text-xs text-slate-500">Queue is empty.</p>
                {unsoldPlayers.length > 0 && (
                  <button
                    type="button"
                    onClick={onRequeueUnsold}
                    className="text-xs font-medium text-[#0D6E4F] hover:underline cursor-pointer"
                  >
                    Return {unsoldPlayers.length} unsold to queue
                  </button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {upcomingPlayers.map((player) => (
                  <li
                    key={player.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        #{player.lotNumber} {player.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {player.role} · {player.tier} · Base{' '}
                        <span className="font-mono tabular-nums">
                          {formatMoney(player.basePrice, state.settings.currency)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onBringToBlock(player.id)}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:border-slate-900 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Call Now
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
