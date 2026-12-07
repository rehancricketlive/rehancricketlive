import { useEffect, useMemo, useState } from 'react';
import {
  subscribeAppSettings,
  subscribeAuctionHistory,
  subscribeBids,
  subscribeBroadcastConfig,
  subscribeCategories,
  subscribeConnectionState,
  subscribeLiveAuction,
  subscribeNotifications,
  subscribePlayers,
  subscribeServerTimeOffset,
  subscribeSponsors,
  subscribeTeams,
  subscribeTournaments,
} from '../services/auctionService';
import { firebaseServices } from '../services/firebase';
import type {
  AppNotification,
  AppSettings,
  AuctionHistoryItem,
  BidRecord,
  BroadcastConfig,
  LiveAuctionNode,
  Player,
  PlayerCategory,
  Sponsor,
  Team,
  Tournament,
} from '../types/auction';

export function useTournamentData(requestedTournamentId?: string | null) {
  const [connected, setConnected] = useState(false);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [loading, setLoading] = useState(firebaseServices.configured);
  const [error, setError] = useState<string | null>(null);

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [appSettings, setAppSettings] = useState<AppSettings | null>(null);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('');

  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [categories, setCategories] = useState<PlayerCategory[]>([]);
  const [liveAuction, setLiveAuction] = useState<LiveAuctionNode | null>(null);
  const [bids, setBids] = useState<BidRecord[]>([]);
  const [history, setHistory] = useState<AuctionHistoryItem[]>([]);
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [broadcast, setBroadcast] = useState<BroadcastConfig | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Global subscriptions
  useEffect(() => {
    if (!firebaseServices.configured) {
      setLoading(false);
      return;
    }

    const unsubConn = subscribeConnectionState(setConnected);
    const unsubOffset = subscribeServerTimeOffset(setServerOffsetMs);
    const unsubSettings = subscribeAppSettings(setAppSettings);
    const unsubNotifs = subscribeNotifications(setNotifications);
    const unsubTournaments = subscribeTournaments(
      (list) => {
        setTournaments(list);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    return () => {
      unsubConn();
      unsubOffset();
      unsubSettings();
      unsubNotifs();
      unsubTournaments();
    };
  }, []);

  // Resolve active tournament ID cleanly
  const activeTournamentId = useMemo(() => {
    if (requestedTournamentId && tournaments.some((t) => t.id === requestedTournamentId)) {
      return requestedTournamentId;
    }
    if (selectedTournamentId && tournaments.some((t) => t.id === selectedTournamentId)) {
      return selectedTournamentId;
    }
    if (
      appSettings?.activeTournamentId &&
      tournaments.some((t) => t.id === appSettings.activeTournamentId)
    ) {
      return appSettings.activeTournamentId;
    }
    const liveOne = tournaments.find((t) => t.status === 'live');
    return liveOne?.id || tournaments[0]?.id || '';
  }, [requestedTournamentId, selectedTournamentId, appSettings?.activeTournamentId, tournaments]);

  const activeTournament = useMemo(
    () => tournaments.find((t) => t.id === activeTournamentId) ?? null,
    [tournaments, activeTournamentId]
  );

  // Scoped tournament subscriptions (strict multi-tournament isolation)
  useEffect(() => {
    if (!firebaseServices.configured || !activeTournamentId) {
      setPlayers([]);
      setTeams([]);
      setCategories([]);
      setLiveAuction(null);
      setBids([]);
      setHistory([]);
      setSponsors([]);
      setBroadcast(null);
      return;
    }

    const unsubs = [
      subscribePlayers(activeTournamentId, setPlayers, (e) => setError(e.message)),
      subscribeTeams(activeTournamentId, setTeams, (e) => setError(e.message)),
      subscribeCategories(activeTournamentId, setCategories),
      subscribeLiveAuction(activeTournamentId, setLiveAuction, (e) => setError(e.message)),
      subscribeBids(activeTournamentId, setBids),
      subscribeAuctionHistory(activeTournamentId, setHistory),
      subscribeSponsors(activeTournamentId, setSponsors),
      subscribeBroadcastConfig(activeTournamentId, setBroadcast),
    ];

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [activeTournamentId]);

  const currentPlayer = useMemo(
    () =>
      liveAuction?.currentPlayerId
        ? players.find((p) => p.id === liveAuction.currentPlayerId) ?? null
        : null,
    [liveAuction?.currentPlayerId, players]
  );

  const highestBidderTeam = useMemo(
    () =>
      liveAuction?.highestBidderTeamId
        ? teams.find((t) => t.id === liveAuction.highestBidderTeamId) ?? null
        : null,
    [liveAuction?.highestBidderTeamId, teams]
  );

  return {
    connected,
    serverOffsetMs,
    loading,
    error,
    tournaments,
    appSettings,
    activeTournamentId,
    activeTournament,
    setSelectedTournamentId,
    players,
    teams,
    categories,
    liveAuction,
    currentPlayer,
    highestBidderTeam,
    bids,
    history,
    sponsors,
    broadcast,
    notifications,
  };
}

/**
 * Synchronized countdown hook derived from Firebase server timestamp + offset.
 * Recovers accurately across refreshes, reconnects, and different device clocks.
 */
export function useServerCountdown(
  liveAuction: LiveAuctionNode | null,
  serverOffsetMs: number
): number {
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  useEffect(() => {
    if (!liveAuction) {
      setRemainingSeconds(0);
      return;
    }

    if (liveAuction.status === 'paused' && typeof liveAuction.pausedRemainingMs === 'number') {
      setRemainingSeconds(Math.max(0, Math.ceil(liveAuction.pausedRemainingMs / 1000)));
      return;
    }

    if (liveAuction.status !== 'live' || !liveAuction.timerEndsAt) {
      setRemainingSeconds(0);
      return;
    }

    const compute = () => {
      const serverNow = Date.now() + serverOffsetMs;
      const diff = (liveAuction.timerEndsAt ?? 0) - serverNow;
      setRemainingSeconds(Math.max(0, Math.ceil(diff / 1000)));
    };

    compute();
    const interval = window.setInterval(compute, 250);
    return () => window.clearInterval(interval);
  }, [
    liveAuction?.status,
    liveAuction?.timerEndsAt,
    liveAuction?.pausedRemainingMs,
    serverOffsetMs,
  ]);

  return remainingSeconds;
}
