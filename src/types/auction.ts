export type UserRole = 'super_admin' | 'auction_admin' | 'team_manager' | 'viewer';

export type AccountStatus = 'active' | 'suspended' | 'pending';

export type TournamentStatus = 'draft' | 'scheduled' | 'live' | 'paused' | 'completed';

export type AuctionLiveStatus = 'idle' | 'live' | 'paused' | 'completed';

export type PlayingRole = 'Batsman' | 'Bowler' | 'All-rounder' | 'Wicketkeeper';

export type PlayerRegistrationStatus = 'pending' | 'eligible' | 'ineligible';

export type PlayerAuctionStatus = 'pool' | 'live' | 'sold' | 'unsold';

export type CurrencyCode = 'PKR' | 'INR' | 'USD' | 'PTS';

export type BroadcastScene =
  | 'full_auction'
  | 'player_intro'
  | 'live_bidding'
  | 'sold'
  | 'unsold'
  | 'team_info'
  | 'auction_break'
  | 'announcement';

export type BroadcastTheme = 'royal_gold' | 'navy_studio' | 'arctic_light' | 'emerald_pitch';

export interface UserProfile {
  uid: string;
  email: string | null;
  phoneNumber: string | null;
  displayName: string;
  photoURL: string | null;
  role: UserRole;
  assignedTeamId?: string | null;
  assignedTournamentId?: string | null;
  status: AccountStatus;
  createdAt: number;
  lastLoginAt: number;
  lastProvider: string;
}

export interface LoginActivity {
  id: string;
  uid: string;
  provider: string;
  timestamp: number;
  userAgent: string;
}

export interface PlayerCategory {
  id: string;
  tournamentId: string;
  name: string;
  defaultBasePrice: number;
  minBidIncrement: number;
  maxPerTeam: number;
  sortOrder: number;
  color: string;
}

export interface TournamentRules {
  currency: CurrencyCode;
  currencyUnitLabel: string;
  defaultTeamPurse: number;
  minSquadSize: number;
  maxSquadSize: number;
  defaultBidIncrement: number;
  incrementTiers: Array<{ upTo: number; increment: number }>;
  countdownSeconds: number;
  resetClockOnBidSeconds: number;
  allowReAuctionUnsold: boolean;
}

export interface Tournament {
  id: string;
  name: string;
  season: string;
  description: string;
  logoUrl: string;
  venue: string;
  startDate: string;
  endDate: string;
  status: TournamentStatus;
  rules: TournamentRules;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
}

export interface PlayerStats {
  matches: number;
  runs: number;
  wickets: number;
  highestScore: string;
  bestBowling: string;
  battingAverage: number;
  strikeRate: number;
  economy: number;
}

export interface Player {
  id: string;
  tournamentId: string;
  playerCode: string;
  fullName: string;
  nickname: string;
  photoUrl: string;
  age: number | null;
  city: string;
  role: PlayingRole;
  battingStyle: string;
  bowlingStyle: string;
  previousTeam: string;
  categoryId: string;
  categoryName: string;
  basePrice: number;
  registrationStatus: PlayerRegistrationStatus;
  inAuctionPool: boolean;
  auctionStatus: PlayerAuctionStatus;
  soldPrice: number | null;
  soldToTeamId: string | null;
  soldAt: number | null;
  lotOrder: number;
  stats: PlayerStats;
  createdAt: number;
  updatedAt: number;
}

export interface Team {
  id: string;
  tournamentId: string;
  name: string;
  shortCode: string;
  logoUrl: string;
  ownerName: string;
  managerName: string;
  managerUid: string | null;
  color: string;
  initialPurse: number;
  remainingPurse: number;
  totalSpent: number;
  totalPlayers: number;
  maxSquadSize: number;
  createdAt: number;
  updatedAt: number;
}

export interface LiveAuctionNode {
  tournamentId: string;
  status: AuctionLiveStatus;
  currentPlayerId: string | null;
  basePrice: number;
  currentBid: number;
  highestBidderTeamId: string | null;
  bidIncrement: number;
  bidCount: number;
  timerEndsAt: number | null;
  pausedRemainingMs: number | null;
  roundNumber: number;
  lastEventType: 'none' | 'started' | 'paused' | 'resumed' | 'bid' | 'sold' | 'unsold' | 'undo' | 'next';
  lastEventMessage: string;
  lastFinalizedPlayerId: string | null;
  lastFinalizedStatus: 'sold' | 'unsold' | null;
  lastFinalizedTeamId: string | null;
  lastFinalizedAmount: number | null;
  updatedAt: number;
  updatedBy: string;
}

export interface BidRecord {
  id: string;
  tournamentId: string;
  playerId: string;
  playerName: string;
  teamId: string;
  teamName: string;
  teamShortCode: string;
  amount: number;
  previousAmount: number;
  placedByUid: string;
  placedAt: number;
  source: 'admin_console' | 'cloud_function';
}

export interface AuctionHistoryItem {
  id: string;
  tournamentId: string;
  playerId: string;
  playerName: string;
  categoryName: string;
  role: PlayingRole;
  outcome: 'sold' | 'unsold' | 'reverted';
  teamId: string | null;
  teamName: string | null;
  basePrice: number;
  finalPrice: number | null;
  bidCount: number;
  finalizedAt: number;
  finalizedByUid: string;
  note?: string;
}

export interface Sponsor {
  id: string;
  tournamentId: string;
  name: string;
  tierLabel: string;
  bannerUrl: string;
  websiteUrl: string;
  active: boolean;
  sortOrder: number;
  createdAt: number;
}

export interface BroadcastConfig {
  tournamentId: string;
  scene: BroadcastScene;
  theme: BroadcastTheme;
  lowerThirdTitle: string;
  lowerThirdSubtitle: string;
  showLowerThird: boolean;
  showSponsorBanner: boolean;
  activeSponsorId: string | null;
  featuredTeamId: string | null;
  announcementHeadline: string;
  announcementBody: string;
  breakMessage: string;
  customBackgroundUrl: string;
  chromaKeyEnabled: boolean;
  updatedAt: number;
}

export interface AppNotification {
  id: string;
  tournamentId: string | null;
  type:
    | 'auction_started'
    | 'auction_paused'
    | 'player_sold'
    | 'player_unsold'
    | 'new_tournament'
    | 'auction_completed'
    | 'announcement';
  title: string;
  message: string;
  createdAt: number;
  createdBy: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetPath: string;
  tournamentId: string | null;
  summary: string;
  timestamp: number;
}

export interface AppSettings {
  platformName: string;
  supportEmail: string;
  activeTournamentId: string | null;
  publicRegistrationNote: string;
  whatsappOtpConfigured: boolean;
  updatedAt: number;
}

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'PKR',
  unitLabel = 'L'
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = Number.isInteger(safe)
    ? safe.toLocaleString('en-US')
    : safe.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  const suffix = unitLabel ? unitLabel : '';
  switch (currency) {
    case 'PKR':
      return `Rs ${formatted}${suffix}`;
    case 'INR':
      return `₹${formatted}${suffix}`;
    case 'USD':
      return `$${formatted}${suffix}`;
    case 'PTS':
      return `${formatted} ${suffix || 'pts'}`.trim();
  }
}

export function sanitizeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function getRequiredEnvStatus() {
  const required = [
    'VITE_FIREBASE_API_KEY',
    'VITE_FIREBASE_AUTH_DOMAIN',
    'VITE_FIREBASE_PROJECT_ID',
    'VITE_FIREBASE_STORAGE_BUCKET',
    'VITE_FIREBASE_MESSAGING_SENDER_ID',
    'VITE_FIREBASE_APP_ID',
  ] as const;

  const env = import.meta.env as Record<string, string | undefined>;
  const missing = required.filter((key) => !env[key] || env[key]?.trim() === '');

  return {
    isConfigured: missing.length === 0,
    missing,
    databaseUrl:
      env.VITE_FIREBASE_DATABASE_URL?.trim() ||
      'https://rehan-cricket-live-default-rtdb.asia-southeast1.firebasedatabase.app',
    functionsBaseUrl: env.VITE_FUNCTIONS_BASE_URL?.trim() || '',
    vapidKey: env.VITE_FIREBASE_VAPID_KEY?.trim() || '',
  };
}
