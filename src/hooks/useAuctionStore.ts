import { useState, useEffect, useCallback, useMemo } from 'react';
import type {
  AuctionSettings,
  AuctionState,
  Player,
  PlayerRole,
  PlayerTier,
  Team,
} from '../types/auction';
import { INITIAL_AUCTION_STATE } from '../data/seed';

const STORAGE_KEY = 'rehan_cricket_live_auction_v1';

function nowTimeString(): string {
  return new Date().toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function loadInitialState(): AuctionState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_AUCTION_STATE;
    const parsed = JSON.parse(raw) as AuctionState;
    if (!parsed || !Array.isArray(parsed.teams) || !Array.isArray(parsed.players)) {
      return INITIAL_AUCTION_STATE;
    }
    return parsed;
  } catch {
    return INITIAL_AUCTION_STATE;
  }
}

export interface NewPlayerInput {
  name: string;
  role: PlayerRole;
  tier: PlayerTier;
  battingStyle: string;
  bowlingStyle: string;
  city: string;
  age: number;
  basePrice: number;
  matches: number;
  runs: number;
  wickets: number;
  strikeRate: number;
  economy: number;
  average: number;
}

export interface NewTeamInput {
  name: string;
  shortCode: string;
  color: string;
  owner: string;
  homeCity: string;
  totalPurse: number;
  maxSquadSize: number;
}

export function useAuctionStore() {
  const [state, setState] = useState<AuctionState>(loadInitialState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted iframe environments
    }
  }, [state]);

  // Sync across browser tabs (useful when Broadcast Overlay is opened in a second window)
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          setState(JSON.parse(e.newValue) as AuctionState);
        } catch {
          // Ignore malformed data
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const teamStatsMap = useMemo(() => {
    const map = new Map<
      string,
      { spent: number; remaining: number; squadCount: number; maxBidAllowed: number; players: Player[] }
    >();

    for (const team of state.teams) {
      const roster = state.players.filter(
        (p) => p.status === 'sold' && p.soldToTeamId === team.id
      );
      const spent = roster.reduce((sum, p) => sum + (p.soldPrice ?? 0), 0);
      const remaining = Math.max(0, team.totalPurse - spent);
      const squadCount = roster.length;
      const slotsLeft = Math.max(0, team.maxSquadSize - squadCount);
      const maxBidAllowed = slotsLeft > 0 ? remaining : 0;
      map.set(team.id, { spent, remaining, squadCount, maxBidAllowed, players: roster });
    }

    return map;
  }, [state.teams, state.players]);

  const activePlayer = useMemo(
    () => state.players.find((p) => p.id === state.activePlayerId) ?? null,
    [state.players, state.activePlayerId]
  );

  const leadingTeam = useMemo(
    () => state.teams.find((t) => t.id === state.leadingTeamId) ?? null,
    [state.teams, state.leadingTeamId]
  );

  const activeBids = useMemo(
    () =>
      state.activePlayerId
        ? state.bidHistory.filter((b) => b.playerId === state.activePlayerId)
        : [],
    [state.bidHistory, state.activePlayerId]
  );

  const placeBid = useCallback(
    (teamId: string, customAmount?: number): { ok: boolean; error?: string } => {
      if (!activePlayer) {
        return { ok: false, error: 'No active player on the block.' };
      }
      if (state.leadingTeamId === teamId) {
        return { ok: false, error: 'This team already holds the highest bid.' };
      }
      const nextAmount =
        customAmount !== undefined
          ? customAmount
          : state.leadingTeamId
            ? state.currentBid + state.settings.defaultIncrement
            : activePlayer.basePrice;

      if (state.leadingTeamId && nextAmount <= state.currentBid) {
        return { ok: false, error: 'Bid must be higher than the current bid.' };
      }
      if (!state.leadingTeamId && nextAmount < activePlayer.basePrice) {
        return { ok: false, error: 'Opening bid cannot be below base price.' };
      }

      const teamInfo = teamStatsMap.get(teamId);
      if (!teamInfo) {
        return { ok: false, error: 'Team not found.' };
      }
      if (teamInfo.squadCount >= (state.teams.find((t) => t.id === teamId)?.maxSquadSize ?? 15)) {
        return { ok: false, error: 'Squad is already full.' };
      }
      if (nextAmount > teamInfo.remaining) {
        return { ok: false, error: 'Insufficient purse remaining for this bid.' };
      }

      setState((prev) => ({
        ...prev,
        currentBid: nextAmount,
        leadingTeamId: teamId,
        lastDecision: null,
        bidHistory: [
          ...prev.bidHistory,
          {
            id: `bid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            playerId: activePlayer.id,
            teamId,
            amount: nextAmount,
            timestamp: nowTimeString(),
          },
        ],
      }));

      return { ok: true };
    },
    [activePlayer, state.currentBid, state.leadingTeamId, state.settings.defaultIncrement, state.teams, teamStatsMap]
  );

  const undoLastBid = useCallback(() => {
    setState((prev) => {
      if (!prev.activePlayerId) return prev;
      const lastIndex = [...prev.bidHistory]
        .reverse()
        .findIndex((b) => b.playerId === prev.activePlayerId);
      if (lastIndex === -1) return prev;
      const realIndex = prev.bidHistory.length - 1 - lastIndex;
      const nextHistory = [
        ...prev.bidHistory.slice(0, realIndex),
        ...prev.bidHistory.slice(realIndex + 1),
      ];
      const remainingForPlayer = nextHistory.filter(
        (b) => b.playerId === prev.activePlayerId
      );
      const lastRemaining = remainingForPlayer[remainingForPlayer.length - 1];
      const currentP = prev.players.find((p) => p.id === prev.activePlayerId);

      return {
        ...prev,
        bidHistory: nextHistory,
        currentBid: lastRemaining ? lastRemaining.amount : (currentP?.basePrice ?? 0),
        leadingTeamId: lastRemaining ? lastRemaining.teamId : null,
      };
    });
  }, []);

  const bringPlayerToBlock = useCallback((playerId: string) => {
    setState((prev) => {
      const target = prev.players.find((p) => p.id === playerId);
      if (!target) return prev;
      const updatedPlayers = prev.players.map((p) => {
        if (p.id === playerId) {
          return {
            ...p,
            status: 'live' as const,
            soldPrice: undefined,
            soldToTeamId: undefined,
          };
        }
        if (p.status === 'live') {
          return { ...p, status: 'upcoming' as const };
        }
        return p;
      });
      return {
        ...prev,
        players: updatedPlayers,
        activePlayerId: playerId,
        currentBid: target.basePrice,
        leadingTeamId: null,
        lastDecision: null,
        bidHistory: prev.bidHistory.filter((b) => b.playerId !== playerId),
      };
    });
  }, []);

  const markSold = useCallback(() => {
    setState((prev) => {
      if (!prev.activePlayerId || !prev.leadingTeamId) return prev;
      const soldPlayer = prev.players.find((p) => p.id === prev.activePlayerId);
      const buyer = prev.teams.find((t) => t.id === prev.leadingTeamId);
      if (!soldPlayer || !buyer) return prev;

      const updatedPlayers = prev.players.map((p) =>
        p.id === soldPlayer.id
          ? {
              ...p,
              status: 'sold' as const,
              soldPrice: prev.currentBid,
              soldToTeamId: buyer.id,
            }
          : p
      );

      const nextUpcoming = updatedPlayers.find((p) => p.status === 'upcoming') ?? null;
      const finalPlayers = nextUpcoming
        ? updatedPlayers.map((p) =>
            p.id === nextUpcoming.id ? { ...p, status: 'live' as const } : p
          )
        : updatedPlayers;

      return {
        ...prev,
        players: finalPlayers,
        activePlayerId: nextUpcoming?.id ?? null,
        currentBid: nextUpcoming?.basePrice ?? 0,
        leadingTeamId: null,
        lastDecision: {
          type: 'sold',
          playerName: soldPlayer.name,
          teamName: buyer.name,
          amount: prev.currentBid,
          timestamp: Date.now(),
        },
      };
    });
  }, []);

  const markUnsold = useCallback(() => {
    setState((prev) => {
      if (!prev.activePlayerId) return prev;
      const current = prev.players.find((p) => p.id === prev.activePlayerId);
      if (!current) return prev;

      const updatedPlayers = prev.players.map((p) =>
        p.id === current.id
          ? { ...p, status: 'unsold' as const, soldPrice: undefined, soldToTeamId: undefined }
          : p
      );

      const nextUpcoming = updatedPlayers.find((p) => p.status === 'upcoming') ?? null;
      const finalPlayers = nextUpcoming
        ? updatedPlayers.map((p) =>
            p.id === nextUpcoming.id ? { ...p, status: 'live' as const } : p
          )
        : updatedPlayers;

      return {
        ...prev,
        players: finalPlayers,
        activePlayerId: nextUpcoming?.id ?? null,
        currentBid: nextUpcoming?.basePrice ?? 0,
        leadingTeamId: null,
        bidHistory: prev.bidHistory.filter((b) => b.playerId !== current.id),
        lastDecision: {
          type: 'unsold',
          playerName: current.name,
          timestamp: Date.now(),
        },
      };
    });
  }, []);

  const dismissDecision = useCallback(() => {
    setState((prev) => ({ ...prev, lastDecision: null }));
  }, []);

  const addPlayer = useCallback((input: NewPlayerInput) => {
    setState((prev) => {
      const nextLot =
        prev.players.reduce((max, p) => Math.max(max, p.lotNumber), 0) + 1;
      const newPlayer: Player = {
        id: `p-${Date.now()}`,
        lotNumber: nextLot,
        name: input.name.trim(),
        role: input.role,
        tier: input.tier,
        battingStyle: input.battingStyle.trim() || 'Right-hand bat',
        bowlingStyle: input.bowlingStyle.trim() || 'None',
        city: input.city.trim() || 'Lahore',
        age: input.age || 24,
        basePrice: input.basePrice,
        status: prev.activePlayerId ? 'upcoming' : 'live',
        stats: {
          matches: input.matches,
          runs: input.runs,
          wickets: input.wickets,
          strikeRate: input.strikeRate,
          economy: input.economy,
          average: input.average,
        },
      };
      return {
        ...prev,
        players: [...prev.players, newPlayer],
        activePlayerId: prev.activePlayerId ?? newPlayer.id,
        currentBid: prev.activePlayerId ? prev.currentBid : newPlayer.basePrice,
      };
    });
  }, []);

  const deletePlayer = useCallback((playerId: string) => {
    setState((prev) => {
      const remaining = prev.players.filter((p) => p.id !== playerId);
      const isDeletingActive = prev.activePlayerId === playerId;
      const nextUpcoming = isDeletingActive
        ? remaining.find((p) => p.status === 'upcoming') ?? null
        : null;
      const updated = nextUpcoming
        ? remaining.map((p) =>
            p.id === nextUpcoming.id ? { ...p, status: 'live' as const } : p
          )
        : remaining;

      return {
        ...prev,
        players: updated,
        activePlayerId: isDeletingActive ? (nextUpcoming?.id ?? null) : prev.activePlayerId,
        currentBid: isDeletingActive ? (nextUpcoming?.basePrice ?? 0) : prev.currentBid,
        leadingTeamId: isDeletingActive ? null : prev.leadingTeamId,
        bidHistory: prev.bidHistory.filter((b) => b.playerId !== playerId),
      };
    });
  }, []);

  const requeueUnsoldPlayers = useCallback(() => {
    setState((prev) => {
      const updated = prev.players.map((p) =>
        p.status === 'unsold' ? { ...p, status: 'upcoming' as const } : p
      );
      if (!prev.activePlayerId) {
        const firstUpcoming = updated.find((p) => p.status === 'upcoming');
        if (firstUpcoming) {
          return {
            ...prev,
            players: updated.map((p) =>
              p.id === firstUpcoming.id ? { ...p, status: 'live' as const } : p
            ),
            activePlayerId: firstUpcoming.id,
            currentBid: firstUpcoming.basePrice,
            leadingTeamId: null,
          };
        }
      }
      return { ...prev, players: updated };
    });
  }, []);

  const addTeam = useCallback((input: NewTeamInput) => {
    setState((prev) => {
      const newTeam: Team = {
        id: `team-${Date.now()}`,
        name: input.name.trim(),
        shortCode: input.shortCode.trim().toUpperCase().slice(0, 3),
        color: input.color,
        owner: input.owner.trim() || 'Franchise Group',
        homeCity: input.homeCity.trim() || 'Lahore',
        totalPurse: input.totalPurse,
        maxSquadSize: input.maxSquadSize,
      };
      return { ...prev, teams: [...prev.teams, newTeam] };
    });
  }, []);

  const updateTeamPurse = useCallback((teamId: string, totalPurse: number) => {
    setState((prev) => ({
      ...prev,
      teams: prev.teams.map((t) =>
        t.id === teamId ? { ...t, totalPurse: Math.max(50, totalPurse) } : t
      ),
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<AuctionSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const resetAuctionToSeed = useCallback(() => {
    setState(INITIAL_AUCTION_STATE);
  }, []);

  const resetAllBids = useCallback(() => {
    setState((prev) => {
      const resetPlayers = prev.players.map((p, idx) => ({
        ...p,
        status: idx === 0 ? ('live' as const) : ('upcoming' as const),
        soldPrice: undefined,
        soldToTeamId: undefined,
      }));
      return {
        ...prev,
        players: resetPlayers,
        activePlayerId: resetPlayers[0]?.id ?? null,
        currentBid: resetPlayers[0]?.basePrice ?? 0,
        leadingTeamId: null,
        bidHistory: [],
        lastDecision: null,
      };
    });
  }, []);

  const exportResultsCsv = useCallback(() => {
    const teamById = new Map(state.teams.map((t) => [t.id, t.name]));
    const headers = [
      'Lot',
      'Player',
      'Role',
      'Tier',
      'City',
      'Base Price',
      'Status',
      'Sold Price',
      'Franchise',
    ];
    const rows = state.players.map((p) => [
      p.lotNumber,
      `"${p.name.replace(/"/g, '""')}"`,
      p.role,
      p.tier,
      `"${p.city.replace(/"/g, '""')}"`,
      p.basePrice,
      p.status,
      p.soldPrice ?? '',
      p.soldToTeamId ? `"${(teamById.get(p.soldToTeamId) ?? '').replace(/"/g, '""')}"` : '',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${state.settings.tournamentName.toLowerCase().replace(/\s+/g, '-')}-auction-results.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }, [state.players, state.teams, state.settings.tournamentName]);

  return {
    state,
    activePlayer,
    leadingTeam,
    activeBids,
    teamStatsMap,
    placeBid,
    undoLastBid,
    bringPlayerToBlock,
    markSold,
    markUnsold,
    dismissDecision,
    addPlayer,
    deletePlayer,
    requeueUnsoldPlayers,
    addTeam,
    updateTeamPurse,
    updateSettings,
    resetAuctionToSeed,
    resetAllBids,
    exportResultsCsv,
  };
}
