export type PlayerRole = 'Batter' | 'Bowler' | 'All-Rounder' | 'Wicket-Keeper';

export type PlayerTier = 'Marquee' | 'Platinum' | 'Gold' | 'Silver';

export type PlayerStatus = 'upcoming' | 'live' | 'sold' | 'unsold';

export type CurrencyUnit = 'PKR_L' | 'INR_L' | 'USD_K' | 'PTS';

export type ActiveTab = 'live' | 'teams' | 'admin' | 'public' | 'broadcast';

export interface PlayerStats {
  matches: number;
  runs: number;
  wickets: number;
  strikeRate: number;
  economy: number;
  average: number;
}

export interface Player {
  id: string;
  lotNumber: number;
  name: string;
  role: PlayerRole;
  tier: PlayerTier;
  battingStyle: string;
  bowlingStyle: string;
  city: string;
  age: number;
  basePrice: number;
  status: PlayerStatus;
  soldPrice?: number;
  soldToTeamId?: string;
  stats: PlayerStats;
}

export interface Team {
  id: string;
  name: string;
  shortCode: string;
  color: string;
  owner: string;
  homeCity: string;
  totalPurse: number;
  maxSquadSize: number;
}

export interface BidEntry {
  id: string;
  playerId: string;
  teamId: string;
  amount: number;
  timestamp: string;
}

export interface AuctionSettings {
  tournamentName: string;
  seasonLabel: string;
  venue: string;
  currency: CurrencyUnit;
  defaultIncrement: number;
  timerSeconds: number;
  minSquadSize: number;
}

export interface AuctionState {
  settings: AuctionSettings;
  teams: Team[];
  players: Player[];
  activePlayerId: string | null;
  currentBid: number;
  leadingTeamId: string | null;
  bidHistory: BidEntry[];
  lastDecision: {
    type: 'sold' | 'unsold';
    playerName: string;
    teamName?: string;
    amount?: number;
    timestamp: number;
  } | null;
}

export function formatMoney(amount: number, currency: CurrencyUnit): string {
  const formatted = Number.isInteger(amount) ? amount.toString() : amount.toFixed(1);
  switch (currency) {
    case 'PKR_L':
      return `Rs ${formatted}L`;
    case 'INR_L':
      return `₹${formatted}L`;
    case 'USD_K':
      return `$${formatted}K`;
    case 'PTS':
      return `${formatted} pts`;
  }
}

export function getTeamInitials(shortCode: string): string {
  return shortCode.slice(0, 3).toUpperCase();
}
