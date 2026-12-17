import type { BroadcastTheme } from './auction';

export type CricketFormat = 'T20' | 'T10' | 'ODI' | 'Box' | 'Custom';

export type CricketOverlayScene =
  | 'score_bug'
  | 'mini_bug'
  | 'match_intro'
  | 'toss_card'
  | 'playing_xi'
  | 'batting_card'
  | 'bowling_card'
  | 'partnership'
  | 'projected_score'
  | 'player_profile'
  | 'milestone'
  | 'innings_break'
  | 'match_summary'
  | 'custom_banner';

export type CricketEventStinger =
  | 'none'
  | 'four'
  | 'six'
  | 'wicket'
  | 'free_hit'
  | 'wide'
  | 'no_ball'
  | 'drs'
  | 'third_umpire'
  | 'fifty'
  | 'century'
  | 'hat_trick_ball'
  | 'powerplay'
  | 'drinks';

export interface CricketBatter {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
}

export interface CricketBowler {
  name: string;
  balls: number;
  maidens: number;
  runs: number;
  wickets: number;
}

export interface CricketTeamScore {
  name: string;
  shortCode: string;
  color: string;
  logoUrl: string;
  runs: number;
  wickets: number;
  balls: number;
}

export interface CricketExtras {
  wd: number;
  nb: number;
  b: number;
  lb: number;
  pen: number;
}

export interface BattingCardRow {
  name: string;
  dismissal: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isNotOut?: boolean;
}

export interface BowlingCardRow {
  name: string;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
}

export interface PlayerSpotlightData {
  name: string;
  team: string;
  role: string;
  badge: string;
  photoUrl: string;
  stats: Array<{ label: string; value: string }>;
}

export interface CricketUndoSnapshot {
  battingRuns: number;
  battingWickets: number;
  battingBalls: number;
  extras: CricketExtras;
  striker: CricketBatter;
  nonStriker: CricketBatter;
  bowler: CricketBowler;
  thisOver: string[];
  recentOvers: string[];
  partnershipRuns: number;
  partnershipBalls: number;
  freeHit: boolean;
  lastWicket: string;
}

export interface CricketMatchState {
  matchId: string;
  matchTitle: string;
  seriesName: string;
  venue: string;
  format: CricketFormat;
  totalOvers: number;
  innings: 1 | 2;
  tossText: string;
  statusText: string;
  resultText: string;
  playerOfMatch: string;
  powerplayActive: boolean;
  powerplayLabel: string;
  freeHit: boolean;
  target: number | null;
  firstInningsSummary: string;

  battingTeam: CricketTeamScore;
  bowlingTeam: CricketTeamScore;
  extras: CricketExtras;

  striker: CricketBatter;
  nonStriker: CricketBatter;
  bowler: CricketBowler;

  thisOver: string[];
  recentOvers: string[];
  partnershipRuns: number;
  partnershipBalls: number;
  lastWicket: string;
  fallOfWickets: string[];

  battingCard: BattingCardRow[];
  bowlingCard: BowlingCardRow[];
  playingXIBatting: string[];
  playingXIBowling: string[];

  spotlight: PlayerSpotlightData;

  scene: CricketOverlayScene;
  theme: BroadcastTheme;
  activeStinger: CricketEventStinger;
  stingerSubtext: string;
  showTicker: boolean;
  tickerText: string;
  showSponsor: boolean;
  sponsorName: string;
  sponsorLogoUrl: string;
  chromaKeyEnabled: boolean;
  transparentBg: boolean;
  customBgUrl: string;
  customBannerTitle: string;
  customBannerSubtitle: string;

  undoStack: CricketUndoSnapshot[];
  updatedAt: number;
  updatedBy: string;
}

export function formatOvers(balls: number): string {
  const safe = Math.max(0, Math.floor(balls || 0));
  const completed = Math.floor(safe / 6);
  const rem = safe % 6;
  return `${completed}.${rem}`;
}

export function calcRunRate(runs: number, balls: number): string {
  if (!balls || balls <= 0) return '0.00';
  return ((runs / balls) * 6).toFixed(2);
}

export function calcStrikeRate(runs: number, balls: number): string {
  if (!balls || balls <= 0) return '0.0';
  return ((runs / balls) * 100).toFixed(1);
}

export function calcEconomy(runs: number, balls: number): string {
  if (!balls || balls <= 0) return '0.00';
  return ((runs / balls) * 6).toFixed(2);
}

export function totalExtras(extras: CricketExtras): number {
  return (extras.wd || 0) + (extras.nb || 0) + (extras.b || 0) + (extras.lb || 0) + (extras.pen || 0);
}

export function createDefaultCricketMatch(
  matchId: string,
  seriesName = 'REHAN CRICKET LIVE'
): CricketMatchState {
  return {
    matchId,
    matchTitle: 'Match 1 · League Stage',
    seriesName,
    venue: 'Main Cricket Stadium',
    format: 'T20',
    totalOvers: 20,
    innings: 1,
    tossText: 'Team A won the toss and elected to bat first',
    statusText: '1st Innings · Live',
    resultText: '',
    playerOfMatch: '',
    powerplayActive: true,
    powerplayLabel: 'P1',
    freeHit: false,
    target: null,
    firstInningsSummary: '',

    battingTeam: {
      name: 'Royal Strikers',
      shortCode: 'RST',
      color: '#1D4ED8',
      logoUrl: '',
      runs: 0,
      wickets: 0,
      balls: 0,
    },
    bowlingTeam: {
      name: 'Golden Kings',
      shortCode: 'GKG',
      color: '#C69320',
      logoUrl: '',
      runs: 0,
      wickets: 0,
      balls: 0,
    },
    extras: { wd: 0, nb: 0, b: 0, lb: 0, pen: 0 },

    striker: { name: 'Batter 1', runs: 0, balls: 0, fours: 0, sixes: 0 },
    nonStriker: { name: 'Batter 2', runs: 0, balls: 0, fours: 0, sixes: 0 },
    bowler: { name: 'Bowler 1', balls: 0, maidens: 0, runs: 0, wickets: 0 },

    thisOver: [],
    recentOvers: [],
    partnershipRuns: 0,
    partnershipBalls: 0,
    lastWicket: '',
    fallOfWickets: [],

    battingCard: [],
    bowlingCard: [],
    playingXIBatting: [],
    playingXIBowling: [],

    spotlight: {
      name: 'Batter 1',
      team: 'Royal Strikers',
      role: 'Opening Batter',
      badge: 'PLAYER SPOTLIGHT',
      photoUrl: '',
      stats: [
        { label: 'RUNS', value: '0' },
        { label: 'BALLS', value: '0' },
        { label: '4s / 6s', value: '0 / 0' },
        { label: 'SR', value: '0.0' },
      ],
    },

    scene: 'score_bug',
    theme: 'royal_gold',
    activeStinger: 'none',
    stingerSubtext: '',
    showTicker: true,
    tickerText: 'LIVE ON REHAN CRICKET LIVE · OFFICIAL BROADCAST',
    showSponsor: false,
    sponsorName: 'TITLE SPONSOR',
    sponsorLogoUrl: '',
    chromaKeyEnabled: false,
    transparentBg: false,
    customBgUrl: '',
    customBannerTitle: 'REHAN CRICKET LIVE',
    customBannerSubtitle: 'Official Match Broadcast',

    undoStack: [],
    updatedAt: Date.now(),
    updatedBy: '',
  };
}
