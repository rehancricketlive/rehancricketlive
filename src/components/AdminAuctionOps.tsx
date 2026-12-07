import { useState } from 'react';
import { Gavel, Pause, Play, RotateCcw, SkipForward, CheckCircle2 } from 'lucide-react';
import {
  finalizeCurrentPlayerSold,
  finalizeCurrentPlayerUnsold,
  placeValidatedBid,
  requeueAllUnsold,
  revertFinalizedPlayer,
  selectPlayerOnBlock,
  setAuctionState,
  updateLiveBidIncrement,
} from '../services/auctionService';
import { useServerCountdown } from '../hooks/useTournamentData';
import {
  formatCurrency,
  type BidRecord,
  type LiveAuctionNode,
  type Player,
  type Team,
  type Tournament,
  type UserProfile,
} from '../types/auction';
import { SafeImage } from './SafeImage';

interface AdminAuctionOpsProps {
  actor: UserProfile;
  tournament: Tournament;
  liveAuction: LiveAuctionNode | null;
  currentPlayer: Player | null;
  highestBidderTeam: Team | null;
  players: Player[];
  teams: Team[];
  bids: BidRecord[];
  serverOffsetMs: number;
}

export function AdminAuctionOps({
  actor,
  tournament,
  liveAuction,
  currentPlayer,
  highestBidderTeam,
  players,
  teams,
  bids,
  serverOffsetMs,
}: AdminAuctionOpsProps) {
  const countdown = useServerCountdown(liveAuction, serverOffsetMs);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [customInc, setCustomInc] = useState<string>(
    String(liveAuction?.bidIncrement ?? tournament.rules.defaultBidIncrement)
  );
  const [revertReason, setRevertReason] = useState('');
  const [revertTarget, setRevertTarget] = useState<Player | null>(null);

  const currency = tournament.rules.currency;
  const unit = tournament.rules.currencyUnitLabel;
  const inc = liveAuction?.bidIncrement ?? tournament.rules.defaultBidIncrement;

  const poolPlayers = players.filter(
    (p) => p.registrationStatus === 'eligible' && p.inAuctionPool && p.auctionStatus === 'pool'
  );
  const unsoldPlayers = players.filter(
    (p) => p.registrationStatus === 'eligible' && p.auctionStatus === 'unsold'
  );
  const recentFinalized = players
    .filter((p) => p.auctionStatus === 'sold' || p.auctionStatus === 'unsold')
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    .slice(0, 8);

  const runAction = async (fn: () => Promise<void>, successMsg?: string) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await fn();
      if (successMsg) setFeedback(successMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setBusy(false);
    }
  };

  const nextBidAmount = currentPlayer
    ? highestBidderTeam
      ? (liveAuction?.currentBid ?? currentPlayer.basePrice) + inc
      : currentPlayer.basePrice
    : 0;

  const currentBids = currentPlayer
    ? bids.filter((b) => b.playerId === currentPlayer.id).slice(0, 15)
    : [];

  return (
    <div className="space-y-6">
      {/* Status & Controls Header */}
      <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-Time Engine · Status:{' '}
            <strong className="uppercase text-[#0B1F3A] dark:text-[#E5B84B]">
              {liveAuction?.status ?? 'idle'}
            </strong>
          </p>
          <p className="text-sm font-medium text-[#0B1F3A] dark:text-white mt-0.5">
            {liveAuction?.lastEventMessage || 'Ready to conduct bidding'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {liveAuction?.status !== 'live' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => setAuctionState(actor, tournament, 'live', serverOffsetMs),
                  'Auction is now LIVE.'
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {liveAuction?.status === 'paused' ? 'Resume Auction' : 'Start Auction'}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => setAuctionState(actor, tournament, 'paused', serverOffsetMs),
                  'Auction paused.'
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause Auction
            </button>
          )}

          {poolPlayers[0] && !currentPlayer && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => selectPlayerOnBlock(actor, tournament, poolPlayers[0], serverOffsetMs),
                  `Called ${poolPlayers[0].fullName} to block.`
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
            >
              Call Next Player
            </button>
          )}

          <button
            type="button"
            disabled={busy || liveAuction?.status === 'completed'}
            onClick={() =>
              runAction(
                () => setAuctionState(actor, tournament, 'completed', serverOffsetMs),
                'Auction marked completed.'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Complete
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-200">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: Current Block + Team Paddles */}
        <div className="xl:col-span-8 space-y-5">
          {currentPlayer ? (
            <>
              <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="bg-[#0B1F3A] text-white px-6 py-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <SafeImage
                      src={currentPlayer.photoUrl}
                      alt={currentPlayer.fullName}
                      fallbackText={currentPlayer.fullName}
                      className="w-16 h-16 rounded-xl"
                    />
                    <div className="min-w-0">
                      <p className="text-xs text-[#E5B84B]">
                        {currentPlayer.playerCode} · {currentPlayer.categoryName} · {currentPlayer.role}
                      </p>
                      <h2 className="text-2xl font-display font-bold truncate">
                        {currentPlayer.fullName}
                      </h2>
                      <p className="text-xs text-slate-300">
                        Base {formatCurrency(currentPlayer.basePrice, currency, unit)} ·{' '}
                        {currentPlayer.stats.matches}M / {currentPlayer.stats.runs}R /{' '}
                        {currentPlayer.stats.wickets}W
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-400">Server Clock</p>
                    <p className="text-3xl font-mono font-bold tabular-nums">
                      00:{String(countdown).padStart(2, '0')}
                    </p>
                  </div>
                </div>

                <div className="p-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-xs text-slate-500">
                      {highestBidderTeam ? 'Current Highest Bid' : 'Awaiting Opening Bid'}
                    </p>
                    <p className="text-3xl font-mono font-bold text-[#1D4ED8] dark:text-[#E5B84B] tabular-nums">
                      {formatCurrency(
                        liveAuction?.currentBid ?? currentPlayer.basePrice,
                        currency,
                        unit
                      )}
                    </p>
                    {highestBidderTeam && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        Leading: <strong>{highestBidderTeam.name}</strong>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1.5 mr-2">
                      <span className="text-xs text-slate-500">Increment</span>
                      <input
                        type="number"
                        min={1}
                        value={customInc}
                        onChange={(e) => setCustomInc(e.target.value)}
                        onBlur={() => {
                          const parsed = Number(customInc);
                          if (parsed > 0 && parsed !== inc) {
                            runAction(() => updateLiveBidIncrement(tournament.id, parsed));
                          }
                        }}
                        className="w-16 px-2 py-1.5 text-xs font-mono text-right bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-md"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          () => finalizeCurrentPlayerUnsold(actor, tournament, currentPlayer),
                          `${currentPlayer.fullName} marked UNSOLD.`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      Mark Unsold
                    </button>
                    <button
                      type="button"
                      disabled={busy || !highestBidderTeam}
                      onClick={() => {
                        if (!highestBidderTeam) return;
                        runAction(
                          () =>
                            finalizeCurrentPlayerSold(
                              actor,
                              tournament,
                              currentPlayer,
                              highestBidderTeam,
                              liveAuction?.currentBid ?? currentPlayer.basePrice,
                              liveAuction?.bidCount ?? 1
                            ),
                          `${currentPlayer.fullName} SOLD to ${highestBidderTeam.name}!`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-lg cursor-pointer"
                    >
                      <Gavel className="w-3.5 h-3.5" />
                      Confirm SOLD
                    </button>
                  </div>
                </div>

                {/* Atomic Bidding Paddles */}
                <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {teams.map((team) => {
                    const isLeader = highestBidderTeam?.id === team.id;
                    const isFull = team.totalPlayers >= team.maxSquadSize;
                    const lowPurse = nextBidAmount > team.remainingPurse;
                    const notLive = liveAuction?.status !== 'live';
                    const disabled = busy || isLeader || isFull || lowPurse || notLive;

                    return (
                      <button
                        key={team.id}
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          runAction(
                            async () => {
                              await placeValidatedBid(
                                actor,
                                tournament,
                                team,
                                currentPlayer,
                                nextBidAmount,
                                serverOffsetMs
                              );
                            },
                            `Bid accepted: ${team.shortCode} · ${formatCurrency(nextBidAmount, currency, unit)}`
                          )
                        }
                        className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer disabled:cursor-not-allowed ${
                          isLeader
                            ? 'bg-[#EBF3FC] dark:bg-[#132C4E] border-[#1D4ED8]'
                            : disabled
                              ? 'bg-slate-50 dark:bg-[#081222] border-slate-200 dark:border-slate-800 opacity-55'
                              : 'bg-white dark:bg-[#081222] border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <SafeImage
                              src={team.logoUrl}
                              alt={team.name}
                              fallbackText={team.shortCode}
                              accentColor={team.color}
                              className="w-7 h-7 rounded-md"
                            />
                            <span className="text-sm font-semibold truncate">{team.name}</span>
                          </div>
                          <span className="text-[11px] font-mono font-semibold shrink-0 tabular-nums">
                            {isLeader
                              ? 'Leading'
                              : isFull
                                ? 'Full'
                                : lowPurse
                                  ? 'Low Purse'
                                  : formatCurrency(nextBidAmount, currency, unit)}
                          </span>
                        </div>
                        <p className="mt-2 text-[11px] text-slate-500 flex justify-between font-mono tabular-nums">
                          <span>
                            Squad {team.totalPlayers}/{team.maxSquadSize}
                          </span>
                          <span>Left {formatCurrency(team.remainingPurse, currency, unit)}</span>
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
              <p className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                No player currently on the block
              </p>
              <p className="text-xs text-slate-500">
                Select any eligible player from the Auction Pool queue on the right to start bidding.
              </p>
            </div>
          )}

          {/* Audited Revert / Undo Section */}
          {recentFinalized.length > 0 && (
            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                Audited Lot Correction (Revert Finalized)
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {recentFinalized.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                    <span>
                      <strong>{p.fullName}</strong> ·{' '}
                      <span className="uppercase">{p.auctionStatus}</span>
                      {p.soldPrice !== null
                        ? ` · ${formatCurrency(p.soldPrice, currency, unit)}`
                        : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRevertTarget(p)}
                      className="inline-flex items-center gap-1 text-amber-700 dark:text-[#E5B84B] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Revert
                    </button>
                  </div>
                ))}
              </div>
              {revertTarget && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-2">
                  <p className="text-xs font-medium">
                    Revert <strong>{revertTarget.fullName}</strong> to pool? This restores team
                    purse &amp; writes an immutable audit log entry.
                  </p>
                  <input
                    type="text"
                    value={revertReason}
                    onChange={(e) => setRevertReason(e.target.value)}
                    placeholder="Required audit reason (e.g. accidental gavel click)"
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy || !revertReason.trim()}
                      onClick={() =>
                        runAction(async () => {
                          await revertFinalizedPlayer(
                            actor,
                            tournament.id,
                            revertTarget,
                            revertReason
                          );
                          setRevertTarget(null);
                          setRevertReason('');
                        }, 'Finalized lot reverted and logged.')
                      }
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 rounded-md cursor-pointer disabled:opacity-40"
                    >
                      Confirm Revert
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRevertTarget(null);
                        setRevertReason('');
                      }}
                      className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right 4 cols: Eligible Queue & Current Bids */}
        <div className="xl:col-span-4 space-y-5">
          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#0B1F3A] dark:text-white">
                Eligible Pool Queue ({poolPlayers.length})
              </h3>
              {unsoldPlayers.length > 0 && tournament.rules.allowReAuctionUnsold && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      const count = await requeueAllUnsold(actor, tournament.id, players);
                      setFeedback(`Re-queued ${count} unsold players.`);
                    })
                  }
                  className="text-[11px] font-medium text-[#1D4ED8] dark:text-[#E5B84B] hover:underline cursor-pointer"
                >
                  Re-queue Unsold ({unsoldPlayers.length})
                </button>
              )}
            </div>
            {poolPlayers.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">No eligible players waiting.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto text-xs">
                {poolPlayers.map((p) => (
                  <li key={p.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{p.fullName}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {p.playerCode} · {p.categoryName} · {p.role} ·{' '}
                        {formatCurrency(p.basePrice, currency, unit)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          () => selectPlayerOnBlock(actor, tournament, p, serverOffsetMs),
                          `${p.fullName} is now on the block.`
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:border-[#1D4ED8] shrink-0 cursor-pointer"
                    >
                      Call
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#0B1F3A] dark:text-white">
                Active Lot Bids ({currentBids.length})
              </h3>
            </div>
            {currentBids.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">No bids yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto text-xs">
                {currentBids.map((b) => (
                  <li key={b.id} className="px-4 py-2 flex items-center justify-between">
                    <span>
                      <strong>{b.teamShortCode}</strong> ·{' '}
                      <span className="text-slate-400 font-mono">
                        {new Date(b.placedAt).toLocaleTimeString()}
                      </span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatCurrency(b.amount, currency, unit)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
