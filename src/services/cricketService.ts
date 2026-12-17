import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { OperationType, firebaseServices, handleFirestoreError } from './firebase';
import {
  createDefaultCricketMatch,
  formatOvers,
  type BattingCardRow,
  type BowlingCardRow,
  type CricketEventStinger,
  type CricketMatchState,
  type CricketUndoSnapshot,
} from '../types/cricket';
import type { UserProfile } from '../types/auction';

const MAX_UNDO = 12;

function normalizeTimestamp(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val) {
    const fn = (val as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn.call(val);
  }
  return typeof val === 'number' ? val : Date.now();
}

export function subscribeCricketMatch(
  matchId: string,
  onData: (state: CricketMatchState) => void,
  onError?: (err: Error) => void,
  defaultSeries = 'REHAN CRICKET LIVE'
): Unsubscribe {
  const safeId = matchId.trim() || 'live-main';
  if (!firebaseServices.db) {
    onData(createDefaultCricketMatch(safeId, defaultSeries));
    return () => {};
  }
  const path = `cricketMatches/${safeId}`;
  return onSnapshot(
    doc(firebaseServices.db, 'cricketMatches', safeId),
    (snap) => {
      if (!snap.exists()) {
        onData(createDefaultCricketMatch(safeId, defaultSeries));
        return;
      }
      const raw = snap.data() as Partial<CricketMatchState>;
      const base = createDefaultCricketMatch(safeId, defaultSeries);
      onData({
        ...base,
        ...raw,
        matchId: safeId,
        battingTeam: { ...base.battingTeam, ...(raw.battingTeam ?? {}) },
        bowlingTeam: { ...base.bowlingTeam, ...(raw.bowlingTeam ?? {}) },
        extras: { ...base.extras, ...(raw.extras ?? {}) },
        striker: { ...base.striker, ...(raw.striker ?? {}) },
        nonStriker: { ...base.nonStriker, ...(raw.nonStriker ?? {}) },
        bowler: { ...base.bowler, ...(raw.bowler ?? {}) },
        spotlight: { ...base.spotlight, ...(raw.spotlight ?? {}) },
        thisOver: Array.isArray(raw.thisOver) ? raw.thisOver : [],
        recentOvers: Array.isArray(raw.recentOvers) ? raw.recentOvers : [],
        fallOfWickets: Array.isArray(raw.fallOfWickets) ? raw.fallOfWickets : [],
        battingCard: Array.isArray(raw.battingCard) ? raw.battingCard : [],
        bowlingCard: Array.isArray(raw.bowlingCard) ? raw.bowlingCard : [],
        playingXIBatting: Array.isArray(raw.playingXIBatting) ? raw.playingXIBatting : [],
        playingXIBowling: Array.isArray(raw.playingXIBowling) ? raw.playingXIBowling : [],
        undoStack: Array.isArray(raw.undoStack) ? raw.undoStack : [],
        updatedAt: normalizeTimestamp(raw.updatedAt),
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveCricketMatch(
  actor: UserProfile,
  state: CricketMatchState
): Promise<void> {
  if (!firebaseServices.db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  const safeId = state.matchId.trim() || 'live-main';
  const path = `cricketMatches/${safeId}`;
  try {
    await setDoc(doc(firebaseServices.db, 'cricketMatches', safeId), {
      ...state,
      matchId: safeId,
      matchTitle: state.matchTitle.slice(0, 160),
      seriesName: state.seriesName.slice(0, 160),
      venue: state.venue.slice(0, 200),
      totalOvers: Math.max(1, Number(state.totalOvers) || 20),
      innings: state.innings === 2 ? 2 : 1,
      battingTeam: {
        ...state.battingTeam,
        runs: Math.max(0, Math.floor(state.battingTeam.runs || 0)),
        wickets: Math.min(10, Math.max(0, Math.floor(state.battingTeam.wickets || 0))),
        balls: Math.max(0, Math.floor(state.battingTeam.balls || 0)),
      },
      undoStack: state.undoStack.slice(-MAX_UNDO),
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

function captureSnapshot(state: CricketMatchState): CricketUndoSnapshot {
  return {
    battingRuns: state.battingTeam.runs,
    battingWickets: state.battingTeam.wickets,
    battingBalls: state.battingTeam.balls,
    extras: { ...state.extras },
    striker: { ...state.striker },
    nonStriker: { ...state.nonStriker },
    bowler: { ...state.bowler },
    thisOver: [...state.thisOver],
    recentOvers: [...state.recentOvers],
    partnershipRuns: state.partnershipRuns,
    partnershipBalls: state.partnershipBalls,
    freeHit: state.freeHit,
    lastWicket: state.lastWicket,
  };
}

function upsertBowlingCard(card: BowlingCardRow[], bowler: CricketMatchState['bowler']): BowlingCardRow[] {
  const cleanName = bowler.name.trim();
  if (!cleanName) return card;
  const row: BowlingCardRow = {
    name: cleanName,
    overs: formatOvers(bowler.balls),
    maidens: bowler.maidens,
    runs: bowler.runs,
    wickets: bowler.wickets,
  };
  const idx = card.findIndex((r) => r.name.toLowerCase() === cleanName.toLowerCase());
  if (idx >= 0) {
    const next = [...card];
    next[idx] = row;
    return next;
  }
  return [...card, row];
}

function upsertBattingCardLive(
  card: BattingCardRow[],
  batter: CricketMatchState['striker'],
  dismissal = 'not out',
  isNotOut = true
): BattingCardRow[] {
  const cleanName = batter.name.trim();
  if (!cleanName) return card;
  const row: BattingCardRow = {
    name: cleanName,
    dismissal,
    runs: batter.runs,
    balls: batter.balls,
    fours: batter.fours,
    sixes: batter.sixes,
    isNotOut,
  };
  const idx = card.findIndex((r) => r.name.toLowerCase() === cleanName.toLowerCase());
  if (idx >= 0) {
    const next = [...card];
    next[idx] = row;
    return next;
  }
  return [...card, row];
}

export interface BallDeliveryInput {
  type: 'normal' | 'wide' | 'no_ball' | 'bye' | 'leg_bye' | 'penalty';
  runs: number; // off bat for normal/no_ball, extra runs for bye/leg_bye/wide
  autoStinger?: boolean;
}

export function applyBallDelivery(
  state: CricketMatchState,
  input: BallDeliveryInput
): CricketMatchState {
  const snap = captureSnapshot(state);
  const runs = Math.max(0, Math.floor(input.runs));
  const battingTeam = { ...state.battingTeam };
  const extras = { ...state.extras };
  let striker = { ...state.striker };
  let nonStriker = { ...state.nonStriker };
  const bowler = { ...state.bowler };
  let thisOver = [...state.thisOver];
  let recentOvers = [...state.recentOvers];
  let partnershipRuns = state.partnershipRuns;
  let partnershipBalls = state.partnershipBalls;
  let freeHit = state.freeHit;
  let activeStinger: CricketEventStinger = state.activeStinger;
  let stingerSubtext = state.stingerSubtext;
  let isLegalBall = false;
  let badge = String(runs);
  let rotateOnRuns = false;

  if (input.type === 'normal') {
    isLegalBall = true;
    battingTeam.runs += runs;
    battingTeam.balls += 1;
    striker.runs += runs;
    striker.balls += 1;
    if (runs === 4) striker.fours += 1;
    if (runs === 6) striker.sixes += 1;
    bowler.balls += 1;
    bowler.runs += runs;
    partnershipRuns += runs;
    partnershipBalls += 1;
    freeHit = false;
    badge = runs === 0 ? '•' : String(runs);
    rotateOnRuns = runs % 2 === 1;

    if (input.autoStinger !== false) {
      if (runs === 4) {
        activeStinger = 'four';
        stingerSubtext = `${striker.name} · ${striker.runs} (${striker.balls})`;
      } else if (runs === 6) {
        activeStinger = 'six';
        stingerSubtext = `${striker.name} · ${striker.runs} (${striker.balls})`;
      } else if (striker.runs >= 100 && striker.runs - runs < 100) {
        activeStinger = 'century';
        stingerSubtext = `${striker.name} · ${striker.runs}* (${striker.balls})`;
      } else if (striker.runs >= 50 && striker.runs - runs < 50) {
        activeStinger = 'fifty';
        stingerSubtext = `${striker.name} · ${striker.runs}* (${striker.balls})`;
      } else {
        activeStinger = 'none';
        stingerSubtext = '';
      }
    }
  } else if (input.type === 'wide') {
    const total = 1 + runs;
    battingTeam.runs += total;
    extras.wd += total;
    bowler.runs += total;
    partnershipRuns += total;
    badge = runs > 0 ? `${runs}WD` : 'WD';
    rotateOnRuns = runs % 2 === 1;
    if (input.autoStinger !== false) {
      activeStinger = 'wide';
      stingerSubtext = `+${total} run${total > 1 ? 's' : ''}`;
    }
  } else if (input.type === 'no_ball') {
    const total = 1 + runs;
    battingTeam.runs += total;
    extras.nb += 1;
    striker.runs += runs;
    striker.balls += 1;
    if (runs === 4) striker.fours += 1;
    if (runs === 6) striker.sixes += 1;
    bowler.runs += total;
    partnershipRuns += total;
    freeHit = true;
    badge = runs > 0 ? `${runs}NB` : 'NB';
    rotateOnRuns = runs % 2 === 1;
    if (input.autoStinger !== false) {
      activeStinger = 'free_hit';
      stingerSubtext = `NO BALL (+${total}) · FREE HIT NEXT`;
    }
  } else if (input.type === 'bye') {
    isLegalBall = true;
    battingTeam.runs += runs;
    battingTeam.balls += 1;
    extras.b += runs;
    striker.balls += 1;
    bowler.balls += 1;
    partnershipRuns += runs;
    partnershipBalls += 1;
    freeHit = false;
    badge = `${runs}B`;
    rotateOnRuns = runs % 2 === 1;
  } else if (input.type === 'leg_bye') {
    isLegalBall = true;
    battingTeam.runs += runs;
    battingTeam.balls += 1;
    extras.lb += runs;
    striker.balls += 1;
    bowler.balls += 1;
    partnershipRuns += runs;
    partnershipBalls += 1;
    freeHit = false;
    badge = `${runs}LB`;
    rotateOnRuns = runs % 2 === 1;
  } else if (input.type === 'penalty') {
    battingTeam.runs += runs;
    extras.pen += runs;
    badge = `+${runs}P`;
  }

  thisOver.push(badge);

  // Sync live batting & bowling cards
  let battingCard = upsertBattingCardLive(state.battingCard, striker, 'not out', true);
  battingCard = upsertBattingCardLive(battingCard, nonStriker, 'not out', true);
  const bowlingCard = upsertBowlingCard(state.bowlingCard, bowler);

  if (rotateOnRuns) {
    const tmp = striker;
    striker = nonStriker;
    nonStriker = tmp;
  }

  // Auto-complete over when 6 legal balls are bowled
  if (isLegalBall && battingTeam.balls % 6 === 0) {
    const overNum = Math.floor(battingTeam.balls / 6);
    recentOvers = [`Ov ${overNum}: ${thisOver.join(' ')}`, ...recentOvers].slice(0, 8);
    thisOver = [];
    // Rotate strike at end of over
    const tmp = striker;
    striker = nonStriker;
    nonStriker = tmp;
  }

  return {
    ...state,
    battingTeam,
    extras,
    striker,
    nonStriker,
    bowler,
    thisOver,
    recentOvers,
    partnershipRuns,
    partnershipBalls,
    freeHit,
    activeStinger,
    stingerSubtext,
    battingCard,
    bowlingCard,
    undoStack: [...state.undoStack.slice(-(MAX_UNDO - 1)), snap],
  };
}

export function applyWicket(
  state: CricketMatchState,
  opts: {
    dismissal: string;
    newBatterName: string;
    whoOut: 'striker' | 'nonStriker';
    bowlerCredit: boolean;
    runsCompleted?: number;
  }
): CricketMatchState {
  const snap = captureSnapshot(state);
  const runsCompleted = Math.max(0, Math.floor(opts.runsCompleted || 0));
  const battingTeam = {
    ...state.battingTeam,
    runs: state.battingTeam.runs + runsCompleted,
    wickets: Math.min(10, state.battingTeam.wickets + 1),
    balls: state.battingTeam.balls + 1,
  };
  const bowler = {
    ...state.bowler,
    balls: state.bowler.balls + 1,
    runs: state.bowler.runs + runsCompleted,
    wickets: opts.bowlerCredit ? state.bowler.wickets + 1 : state.bowler.wickets,
  };

  let striker = { ...state.striker };
  let nonStriker = { ...state.nonStriker };
  const outBatter = opts.whoOut === 'striker' ? { ...striker, balls: striker.balls + 1 } : { ...nonStriker };
  if (opts.whoOut === 'nonStriker') {
    striker.balls += 1;
    striker.runs += runsCompleted;
  } else {
    outBatter.runs += runsCompleted;
  }

  const dismissalText = opts.dismissal.trim() || `b ${bowler.name}`;
  const lastWicket = `${outBatter.name} ${outBatter.runs} (${outBatter.balls}) · ${dismissalText}`;
  const fowEntry = `${battingTeam.runs}-${battingTeam.wickets} (${outBatter.name}, ${formatOvers(battingTeam.balls)} ov)`;

  let battingCard = upsertBattingCardLive(state.battingCard, outBatter, dismissalText, false);
  const incoming = {
    name: opts.newBatterName.trim() || `Batter ${battingTeam.wickets + 2}`,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
  };
  if (opts.whoOut === 'striker') {
    striker = incoming;
  } else {
    nonStriker = incoming;
  }
  battingCard = upsertBattingCardLive(battingCard, striker, 'not out', true);
  battingCard = upsertBattingCardLive(battingCard, nonStriker, 'not out', true);
  const bowlingCard = upsertBowlingCard(state.bowlingCard, bowler);

  let thisOver = [...state.thisOver, runsCompleted > 0 ? `W+${runsCompleted}` : 'W'];
  let recentOvers = [...state.recentOvers];
  if (battingTeam.balls % 6 === 0) {
    const overNum = Math.floor(battingTeam.balls / 6);
    recentOvers = [`Ov ${overNum}: ${thisOver.join(' ')}`, ...recentOvers].slice(0, 8);
    thisOver = [];
    const tmp = striker;
    striker = nonStriker;
    nonStriker = tmp;
  }

  return {
    ...state,
    battingTeam,
    striker,
    nonStriker,
    bowler,
    thisOver,
    recentOvers,
    partnershipRuns: 0,
    partnershipBalls: 0,
    freeHit: false,
    lastWicket,
    fallOfWickets: [...state.fallOfWickets, fowEntry],
    activeStinger: 'wicket',
    stingerSubtext: `${outBatter.name} ${outBatter.runs} (${outBatter.balls}) · ${dismissalText}`,
    battingCard,
    bowlingCard,
    undoStack: [...state.undoStack.slice(-(MAX_UNDO - 1)), snap],
  };
}

export function applyUndoBall(state: CricketMatchState): CricketMatchState {
  if (!state.undoStack.length) return state;
  const last = state.undoStack[state.undoStack.length - 1];
  return {
    ...state,
    battingTeam: {
      ...state.battingTeam,
      runs: last.battingRuns,
      wickets: last.battingWickets,
      balls: last.battingBalls,
    },
    extras: { ...last.extras },
    striker: { ...last.striker },
    nonStriker: { ...last.nonStriker },
    bowler: { ...last.bowler },
    thisOver: [...last.thisOver],
    recentOvers: [...last.recentOvers],
    partnershipRuns: last.partnershipRuns,
    partnershipBalls: last.partnershipBalls,
    freeHit: last.freeHit,
    lastWicket: last.lastWicket,
    activeStinger: 'none',
    stingerSubtext: '',
    undoStack: state.undoStack.slice(0, -1),
  };
}

export function switchToSecondInnings(state: CricketMatchState): CricketMatchState {
  const firstRuns = state.battingTeam.runs;
  const firstSummary = `${state.battingTeam.shortCode} ${state.battingTeam.runs}/${state.battingTeam.wickets} (${formatOvers(state.battingTeam.balls)} ov)`;
  const nextBatting = {
    ...state.bowlingTeam,
    runs: 0,
    wickets: 0,
    balls: 0,
  };
  const nextBowling = {
    ...state.battingTeam,
  };
  return {
    ...state,
    innings: 2,
    target: firstRuns + 1,
    firstInningsSummary: firstSummary,
    statusText: `Target ${firstRuns + 1} · 2nd Innings`,
    battingTeam: nextBatting,
    bowlingTeam: nextBowling,
    extras: { wd: 0, nb: 0, b: 0, lb: 0, pen: 0 },
    striker: { name: state.playingXIBowling[0] || 'Opener 1', runs: 0, balls: 0, fours: 0, sixes: 0 },
    nonStriker: { name: state.playingXIBowling[1] || 'Opener 2', runs: 0, balls: 0, fours: 0, sixes: 0 },
    bowler: { name: state.playingXIBatting[0] || 'Opening Bowler', balls: 0, maidens: 0, runs: 0, wickets: 0 },
    thisOver: [],
    recentOvers: [],
    partnershipRuns: 0,
    partnershipBalls: 0,
    freeHit: false,
    powerplayActive: true,
    powerplayLabel: 'P1',
    lastWicket: '',
    fallOfWickets: [],
    battingCard: [],
    bowlingCard: [],
    playingXIBatting: [...state.playingXIBowling],
    playingXIBowling: [...state.playingXIBatting],
    activeStinger: 'none',
    stingerSubtext: '',
    undoStack: [],
  };
}
