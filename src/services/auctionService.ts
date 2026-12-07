import {
  get,
  limitToLast,
  onValue,
  orderByChild,
  push,
  query,
  ref,
  remove,
  runTransaction,
  serverTimestamp,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { firebaseServices } from './firebase';
import type {
  AppNotification,
  AppSettings,
  AuctionHistoryItem,
  AuditLogEntry,
  BidRecord,
  BroadcastConfig,
  LiveAuctionNode,
  Player,
  PlayerCategory,
  Sponsor,
  Team,
  Tournament,
  TournamentRules,
  UserProfile,
  UserRole,
} from '../types/auction';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

function requireDb() {
  if (!firebaseServices.db) {
    throw new Error('Firebase Realtime Database is not configured.');
  }
  return firebaseServices.db;
}

export function subscribeServerTimeOffset(callback: (offsetMs: number) => void): Unsubscribe {
  if (!firebaseServices.db) return () => {};
  const offsetRef = ref(firebaseServices.db, '.info/serverTimeOffset');
  return onValue(offsetRef, (snap) => {
    const val = snap.val();
    callback(typeof val === 'number' ? val : 0);
  });
}

export function subscribeConnectionState(callback: (connected: boolean) => void): Unsubscribe {
  if (!firebaseServices.db) return () => {};
  const connRef = ref(firebaseServices.db, '.info/connected');
  return onValue(connRef, (snap) => {
    callback(snap.val() === true);
  });
}

function recordMapToArray<T extends { id: string }>(raw: Record<string, Omit<T, 'id'>> | null): T[] {
  if (!raw || typeof raw !== 'object') return [];
  return Object.entries(raw).map(([id, value]) => ({
    ...(value as T),
    id,
  }));
}

export function subscribeTournaments(
  onData: (items: Tournament[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!firebaseServices.db) {
    onData([]);
    return () => {};
  }
  return onValue(
    ref(firebaseServices.db, 'tournaments'),
    (snap) => {
      const list = recordMapToArray<Tournament>(snap.val()).sort(
        (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
      );
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAppSettings(onData: (settings: AppSettings | null) => void): Unsubscribe {
  if (!firebaseServices.db) {
    onData(null);
    return () => {};
  }
  return onValue(ref(firebaseServices.db, 'settings/app'), (snap) => {
    onData(snap.exists() ? (snap.val() as AppSettings) : null);
  });
}

export function subscribePlayers(
  tournamentId: string,
  onData: (players: Player[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!firebaseServices.db || !tournamentId) {
    onData([]);
    return () => {};
  }
  return onValue(
    ref(firebaseServices.db, `players/${tournamentId}`),
    (snap) => {
      const list = recordMapToArray<Player>(snap.val()).sort(
        (a, b) => (a.lotOrder ?? 0) - (b.lotOrder ?? 0)
      );
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeTeams(
  tournamentId: string,
  onData: (teams: Team[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!firebaseServices.db || !tournamentId) {
    onData([]);
    return () => {};
  }
  return onValue(
    ref(firebaseServices.db, `teams/${tournamentId}`),
    (snap) => {
      const list = recordMapToArray<Team>(snap.val()).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeCategories(
  tournamentId: string,
  onData: (categories: PlayerCategory[]) => void
): Unsubscribe {
  if (!firebaseServices.db || !tournamentId) {
    onData([]);
    return () => {};
  }
  return onValue(ref(firebaseServices.db, `categories/${tournamentId}`), (snap) => {
    const list = recordMapToArray<PlayerCategory>(snap.val()).sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );
    onData(list);
  });
}

export function subscribeLiveAuction(
  tournamentId: string,
  onData: (node: LiveAuctionNode | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!firebaseServices.db || !tournamentId) {
    onData(null);
    return () => {};
  }
  return onValue(
    ref(firebaseServices.db, `auctions/${tournamentId}`),
    (snap) => {
      onData(snap.exists() ? (snap.val() as LiveAuctionNode) : null);
    },
    (err) => onError?.(err)
  );
}

export function subscribeBids(
  tournamentId: string,
  onData: (bids: BidRecord[]) => void,
  maxItems = 250
): Unsubscribe {
  if (!firebaseServices.db || !tournamentId) {
    onData([]);
    return () => {};
  }
  const q = query(
    ref(firebaseServices.db, `bids/${tournamentId}`),
    orderByChild('placedAt'),
    limitToLast(maxItems)
  );
  return onValue(q, (snap) => {
    const list = recordMapToArray<BidRecord>(snap.val()).sort(
      (a, b) => (b.placedAt ?? 0) - (a.placedAt ?? 0)
    );
    onData(list);
  });
}

export function subscribeAuctionHistory(
  tournamentId: string,
  onData: (items: AuctionHistoryItem[]) => void
): Unsubscribe {
  if (!firebaseServices.db || !tournamentId) {
    onData([]);
    return () => {};
  }
  const q = query(
    ref(firebaseServices.db, `auctionHistory/${tournamentId}`),
    orderByChild('finalizedAt'),
    limitToLast(200)
  );
  return onValue(q, (snap) => {
    const list = recordMapToArray<AuctionHistoryItem>(snap.val()).sort(
      (a, b) => (b.finalizedAt ?? 0) - (a.finalizedAt ?? 0)
    );
    onData(list);
  });
}

export function subscribeSponsors(
  tournamentId: string,
  onData: (items: Sponsor[]) => void
): Unsubscribe {
  if (!firebaseServices.db || !tournamentId) {
    onData([]);
    return () => {};
  }
  return onValue(ref(firebaseServices.db, `sponsors/${tournamentId}`), (snap) => {
    const list = recordMapToArray<Sponsor>(snap.val()).sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );
    onData(list);
  });
}

export function subscribeBroadcastConfig(
  tournamentId: string,
  onData: (config: BroadcastConfig | null) => void
): Unsubscribe {
  if (!firebaseServices.db || !tournamentId) {
    onData(null);
    return () => {};
  }
  return onValue(ref(firebaseServices.db, `broadcast/${tournamentId}`), (snap) => {
    onData(snap.exists() ? (snap.val() as BroadcastConfig) : null);
  });
}

export function subscribeNotifications(
  onData: (items: AppNotification[]) => void,
  maxItems = 50
): Unsubscribe {
  if (!firebaseServices.db) {
    onData([]);
    return () => {};
  }
  const q = query(
    ref(firebaseServices.db, 'notifications'),
    orderByChild('createdAt'),
    limitToLast(maxItems)
  );
  return onValue(q, (snap) => {
    const list = recordMapToArray<AppNotification>(snap.val()).sort(
      (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
    );
    onData(list);
  });
}

export function subscribeAuditLogs(
  onData: (items: AuditLogEntry[]) => void,
  onError?: (err: Error) => void,
  maxItems = 150
): Unsubscribe {
  if (!firebaseServices.db) {
    onData([]);
    return () => {};
  }
  const q = query(
    ref(firebaseServices.db, 'auditLogs'),
    orderByChild('timestamp'),
    limitToLast(maxItems)
  );
  return onValue(
    q,
    (snap) => {
      const list = recordMapToArray<AuditLogEntry>(snap.val()).sort(
        (a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0)
      );
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeRolesList(
  onData: (
    items: Array<{
      uid: string;
      role: UserRole;
      email?: string;
      displayName?: string;
      status: string;
      assignedTeamId?: string | null;
      assignedTournamentId?: string | null;
      updatedAt?: number;
    }>
  ) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!firebaseServices.db) {
    onData([]);
    return () => {};
  }
  return onValue(
    ref(firebaseServices.db, 'roles'),
    (snap) => {
      const raw = snap.val() as Record<string, Record<string, unknown>> | null;
      if (!raw) {
        onData([]);
        return;
      }
      const list = Object.entries(raw).map(([uid, val]) => ({
        uid,
        role: (val.role as UserRole) || 'viewer',
        email: val.email as string | undefined,
        displayName: val.displayName as string | undefined,
        status: (val.status as string) || 'active',
        assignedTeamId: (val.assignedTeamId as string | null) ?? null,
        assignedTournamentId: (val.assignedTournamentId as string | null) ?? null,
        updatedAt: val.updatedAt as number | undefined,
      }));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function writeAuditLog(
  actor: UserProfile,
  action: string,
  targetPath: string,
  summary: string,
  tournamentId: string | null = null
): Promise<void> {
  const db = requireDb();
  const entryRef = push(ref(db, 'auditLogs'));
  await set(entryRef, {
    actorUid: actor.uid,
    actorEmail: actor.email || actor.phoneNumber || actor.uid,
    actorRole: actor.role,
    action,
    targetPath,
    tournamentId,
    summary,
    timestamp: serverTimestamp(),
  });
}

export async function pushNotification(
  actor: UserProfile,
  payload: Omit<AppNotification, 'id' | 'createdAt' | 'createdBy'>
): Promise<void> {
  const db = requireDb();
  const notifRef = push(ref(db, 'notifications'));
  await set(notifRef, {
    ...payload,
    createdAt: serverTimestamp(),
    createdBy: actor.uid,
  });
}

export async function uploadImageAsset(
  folder: 'players' | 'teams' | 'tournaments' | 'sponsors' | 'broadcast',
  tournamentId: string,
  file: File
): Promise<string> {
  if (!firebaseServices.storage) {
    throw new Error('Firebase Storage is not configured.');
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Only JPG, PNG, and WebP images are permitted.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image must be 5 MB or smaller.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const path = `${folder}/${tournamentId}/${Date.now()}_${safeName}`;
  const fileRef = storageRef(firebaseServices.storage, path);
  await uploadBytes(fileRef, file, { contentType: file.type });
  return getDownloadURL(fileRef);
}

export const DEFAULT_TOURNAMENT_RULES: TournamentRules = {
  currency: 'PKR',
  currencyUnitLabel: 'L',
  defaultTeamPurse: 500,
  minSquadSize: 11,
  maxSquadSize: 16,
  defaultBidIncrement: 5,
  incrementTiers: [
    { upTo: 50, increment: 5 },
    { upTo: 150, increment: 10 },
    { upTo: 1000, increment: 20 },
  ],
  countdownSeconds: 30,
  resetClockOnBidSeconds: 20,
  allowReAuctionUnsold: true,
};

export async function createTournament(
  actor: UserProfile,
  input: {
    name: string;
    season: string;
    description: string;
    venue: string;
    startDate: string;
    endDate: string;
    logoUrl?: string;
    rules?: Partial<TournamentRules>;
  }
): Promise<string> {
  const db = requireDb();
  const tRef = push(ref(db, 'tournaments'));
  const id = tRef.key as string;
  const rules: TournamentRules = { ...DEFAULT_TOURNAMENT_RULES, ...input.rules };

  await set(tRef, {
    name: input.name.trim(),
    season: input.season.trim(),
    description: input.description.trim(),
    venue: input.venue.trim(),
    startDate: input.startDate,
    endDate: input.endDate,
    logoUrl: input.logoUrl?.trim() || '',
    status: 'draft',
    rules,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
  });

  // Initialize isolated live auction & broadcast nodes for this tournament
  await set(ref(db, `auctions/${id}`), {
    tournamentId: id,
    status: 'idle',
    currentPlayerId: null,
    basePrice: 0,
    currentBid: 0,
    highestBidderTeamId: null,
    bidIncrement: rules.defaultBidIncrement,
    bidCount: 0,
    timerEndsAt: null,
    pausedRemainingMs: null,
    roundNumber: 1,
    lastEventType: 'none',
    lastEventMessage: 'Auction initialized',
    lastFinalizedPlayerId: null,
    lastFinalizedStatus: null,
    lastFinalizedTeamId: null,
    lastFinalizedAmount: null,
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });

  await set(ref(db, `broadcast/${id}`), {
    tournamentId: id,
    scene: 'full_auction',
    theme: 'royal_gold',
    lowerThirdTitle: input.name.trim(),
    lowerThirdSubtitle: input.season.trim(),
    showLowerThird: true,
    showSponsorBanner: true,
    activeSponsorId: null,
    featuredTeamId: null,
    announcementHeadline: input.name.trim(),
    announcementBody: 'Official Player Auction',
    breakMessage: 'Short Auction Break — Resuming Shortly',
    customBackgroundUrl: '',
    chromaKeyEnabled: false,
    updatedAt: serverTimestamp(),
  });

  // Seed default configurable categories for the tournament
  const defaultCats = [
    { name: 'Marquee', defaultBasePrice: 40, minBidIncrement: 10, maxPerTeam: 2, sortOrder: 1, color: '#C69320' },
    { name: 'Platinum', defaultBasePrice: 30, minBidIncrement: 5, maxPerTeam: 4, sortOrder: 2, color: '#1D4ED8' },
    { name: 'Gold', defaultBasePrice: 20, minBidIncrement: 5, maxPerTeam: 6, sortOrder: 3, color: '#0284C7' },
    { name: 'Silver', defaultBasePrice: 10, minBidIncrement: 2, maxPerTeam: 8, sortOrder: 4, color: '#475569' },
  ];
  for (const cat of defaultCats) {
    const cRef = push(ref(db, `categories/${id}`));
    await set(cRef, { ...cat, tournamentId: id });
  }

  await update(ref(db, 'settings/app'), {
    platformName: 'REHAN CRICKET LIVE',
    activeTournamentId: id,
    updatedAt: serverTimestamp(),
  });

  await writeAuditLog(actor, 'TOURNAMENT_CREATE', `tournaments/${id}`, `Created tournament "${input.name.trim()}"`, id);
  await pushNotification(actor, {
    tournamentId: id,
    type: 'new_tournament',
    title: 'New Tournament Created',
    message: `${input.name.trim()} (${input.season.trim()}) has been scheduled.`,
  });

  return id;
}

export async function updateTournament(
  actor: UserProfile,
  tournamentId: string,
  patch: Partial<Omit<Tournament, 'id' | 'createdAt' | 'createdBy'>>
): Promise<void> {
  const db = requireDb();
  await update(ref(db, `tournaments/${tournamentId}`), {
    ...patch,
    updatedAt: serverTimestamp(),
  });
  await writeAuditLog(
    actor,
    'TOURNAMENT_UPDATE',
    `tournaments/${tournamentId}`,
    `Updated tournament configuration`,
    tournamentId
  );
}

export async function deleteTournament(actor: UserProfile, tournamentId: string, name: string): Promise<void> {
  const db = requireDb();
  const updates: Record<string, null> = {
    [`tournaments/${tournamentId}`]: null,
    [`auctions/${tournamentId}`]: null,
    [`players/${tournamentId}`]: null,
    [`teams/${tournamentId}`]: null,
    [`categories/${tournamentId}`]: null,
    [`bids/${tournamentId}`]: null,
    [`auctionHistory/${tournamentId}`]: null,
    [`sponsors/${tournamentId}`]: null,
    [`broadcast/${tournamentId}`]: null,
  };
  await update(ref(db), updates);
  await writeAuditLog(actor, 'TOURNAMENT_DELETE', `tournaments/${tournamentId}`, `Deleted tournament "${name}"`, tournamentId);
}

export async function saveCategory(
  actor: UserProfile,
  tournamentId: string,
  category: Omit<PlayerCategory, 'id' | 'tournamentId'>,
  categoryId?: string
): Promise<void> {
  const db = requireDb();
  const target = categoryId
    ? ref(db, `categories/${tournamentId}/${categoryId}`)
    : push(ref(db, `categories/${tournamentId}`));
  await set(target, { ...category, tournamentId });
  await writeAuditLog(
    actor,
    categoryId ? 'CATEGORY_UPDATE' : 'CATEGORY_CREATE',
    `categories/${tournamentId}/${target.key}`,
    `${categoryId ? 'Updated' : 'Created'} category "${category.name}"`,
    tournamentId
  );
}

export async function deleteCategory(
  actor: UserProfile,
  tournamentId: string,
  categoryId: string,
  name: string
): Promise<void> {
  const db = requireDb();
  await remove(ref(db, `categories/${tournamentId}/${categoryId}`));
  await writeAuditLog(actor, 'CATEGORY_DELETE', `categories/${tournamentId}/${categoryId}`, `Deleted category "${name}"`, tournamentId);
}

export async function saveTeam(
  actor: UserProfile,
  tournamentId: string,
  input: {
    name: string;
    shortCode: string;
    logoUrl: string;
    ownerName: string;
    managerName: string;
    managerUid: string | null;
    color: string;
    initialPurse: number;
    maxSquadSize: number;
  },
  existingTeam?: Team
): Promise<string> {
  const db = requireDb();
  const target = existingTeam
    ? ref(db, `teams/${tournamentId}/${existingTeam.id}`)
    : push(ref(db, `teams/${tournamentId}`));

  const spent = existingTeam?.totalSpent ?? 0;
  const remaining = Math.max(0, input.initialPurse - spent);

  await set(target, {
    tournamentId,
    name: input.name.trim(),
    shortCode: input.shortCode.trim().toUpperCase().slice(0, 4),
    logoUrl: input.logoUrl.trim(),
    ownerName: input.ownerName.trim(),
    managerName: input.managerName.trim(),
    managerUid: input.managerUid?.trim() || null,
    color: input.color,
    initialPurse: input.initialPurse,
    totalSpent: spent,
    remainingPurse: remaining,
    totalPlayers: existingTeam?.totalPlayers ?? 0,
    maxSquadSize: input.maxSquadSize,
    createdAt: existingTeam?.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await writeAuditLog(
    actor,
    existingTeam ? 'TEAM_UPDATE' : 'TEAM_CREATE',
    `teams/${tournamentId}/${target.key}`,
    `${existingTeam ? 'Updated' : 'Created'} team "${input.name.trim()}"`,
    tournamentId
  );
  return target.key as string;
}

export async function deleteTeam(
  actor: UserProfile,
  tournamentId: string,
  team: Team
): Promise<void> {
  if (team.totalPlayers > 0) {
    throw new Error('Cannot delete a team with purchased players. Revert those lots first.');
  }
  const db = requireDb();
  await remove(ref(db, `teams/${tournamentId}/${team.id}`));
  await writeAuditLog(actor, 'TEAM_DELETE', `teams/${tournamentId}/${team.id}`, `Deleted team "${team.name}"`, tournamentId);
}

export async function savePlayer(
  actor: UserProfile,
  tournamentId: string,
  input: Omit<
    Player,
    | 'id'
    | 'tournamentId'
    | 'auctionStatus'
    | 'soldPrice'
    | 'soldToTeamId'
    | 'soldAt'
    | 'createdAt'
    | 'updatedAt'
  >,
  existingPlayer?: Player
): Promise<string> {
  const db = requireDb();
  const target = existingPlayer
    ? ref(db, `players/${tournamentId}/${existingPlayer.id}`)
    : push(ref(db, `players/${tournamentId}`));

  await set(target, {
    ...input,
    fullName: input.fullName.trim(),
    nickname: input.nickname.trim(),
    city: input.city.trim(),
    playerCode: input.playerCode.trim() || `RCL-${String(input.lotOrder).padStart(3, '0')}`,
    tournamentId,
    auctionStatus: existingPlayer?.auctionStatus ?? 'pool',
    soldPrice: existingPlayer?.soldPrice ?? null,
    soldToTeamId: existingPlayer?.soldToTeamId ?? null,
    soldAt: existingPlayer?.soldAt ?? null,
    createdAt: existingPlayer?.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await writeAuditLog(
    actor,
    existingPlayer ? 'PLAYER_UPDATE' : 'PLAYER_CREATE',
    `players/${tournamentId}/${target.key}`,
    `${existingPlayer ? 'Updated' : 'Registered'} player "${input.fullName.trim()}"`,
    tournamentId
  );
  return target.key as string;
}

export async function bulkImportPlayers(
  actor: UserProfile,
  tournamentId: string,
  rows: Array<
    Omit<
      Player,
      | 'id'
      | 'tournamentId'
      | 'auctionStatus'
      | 'soldPrice'
      | 'soldToTeamId'
      | 'soldAt'
      | 'createdAt'
      | 'updatedAt'
    >
  >
): Promise<number> {
  const db = requireDb();
  const updates: Record<string, unknown> = {};
  for (const row of rows) {
    const newKey = push(ref(db, `players/${tournamentId}`)).key as string;
    updates[`players/${tournamentId}/${newKey}`] = {
      ...row,
      tournamentId,
      auctionStatus: 'pool',
      soldPrice: null,
      soldToTeamId: null,
      soldAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  }
  await update(ref(db), updates);
  await writeAuditLog(
    actor,
    'PLAYER_BULK_IMPORT',
    `players/${tournamentId}`,
    `Imported ${rows.length} players via CSV`,
    tournamentId
  );
  return rows.length;
}

export async function deletePlayer(
  actor: UserProfile,
  tournamentId: string,
  player: Player
): Promise<void> {
  if (player.auctionStatus === 'live' || player.auctionStatus === 'sold') {
    throw new Error('Cannot delete a live or sold player. Undo or switch the active lot first.');
  }
  const db = requireDb();
  await remove(ref(db, `players/${tournamentId}/${player.id}`));
  await writeAuditLog(actor, 'PLAYER_DELETE', `players/${tournamentId}/${player.id}`, `Deleted player "${player.fullName}"`, tournamentId);
}

// ============================================================================
// REAL-TIME AUCTION ENGINE (ATOMIC TRANSACTIONS & SERVER TIME)
// ============================================================================

export async function selectPlayerOnBlock(
  actor: UserProfile,
  tournament: Tournament,
  player: Player,
  serverOffsetMs: number
): Promise<void> {
  if (player.registrationStatus !== 'eligible' || !player.inAuctionPool) {
    throw new Error('Player must be eligible and inside the auction pool.');
  }
  if (player.auctionStatus === 'sold') {
    throw new Error('Player has already been sold.');
  }

  const db = requireDb();
  const auctionSnap = await get(ref(db, `auctions/${tournament.id}`));
  const currentAuction = auctionSnap.val() as LiveAuctionNode | null;
  const nowServer = Date.now() + serverOffsetMs;

  const updates: Record<string, unknown> = {};
  if (currentAuction?.currentPlayerId && currentAuction.currentPlayerId !== player.id) {
    const prevSnap = await get(ref(db, `players/${tournament.id}/${currentAuction.currentPlayerId}`));
    if (prevSnap.exists() && (prevSnap.val() as Player).auctionStatus === 'live') {
      updates[`players/${tournament.id}/${currentAuction.currentPlayerId}/auctionStatus`] = 'pool';
    }
  }

  updates[`players/${tournament.id}/${player.id}/auctionStatus`] = 'live';
  updates[`players/${tournament.id}/${player.id}/updatedAt`] = serverTimestamp();

  const isLive = currentAuction?.status === 'live';
  updates[`auctions/${tournament.id}/currentPlayerId`] = player.id;
  updates[`auctions/${tournament.id}/basePrice`] = player.basePrice;
  updates[`auctions/${tournament.id}/currentBid`] = player.basePrice;
  updates[`auctions/${tournament.id}/highestBidderTeamId`] = null;
  updates[`auctions/${tournament.id}/bidCount`] = 0;
  updates[`auctions/${tournament.id}/bidIncrement`] =
    currentAuction?.bidIncrement || tournament.rules.defaultBidIncrement;
  updates[`auctions/${tournament.id}/timerEndsAt`] = isLive
    ? nowServer + tournament.rules.countdownSeconds * 1000
    : null;
  updates[`auctions/${tournament.id}/pausedRemainingMs`] = isLive
    ? null
    : tournament.rules.countdownSeconds * 1000;
  updates[`auctions/${tournament.id}/lastEventType`] = 'next';
  updates[`auctions/${tournament.id}/lastEventMessage`] = `${player.fullName} called to auction block`;
  updates[`auctions/${tournament.id}/updatedAt`] = serverTimestamp();
  updates[`auctions/${tournament.id}/updatedBy`] = actor.uid;

  await update(ref(db), updates);
  await writeAuditLog(
    actor,
    'AUCTION_CALL_PLAYER',
    `auctions/${tournament.id}`,
    `Called ${player.fullName} (${player.playerCode}) to block`,
    tournament.id
  );
}

export async function setAuctionState(
  actor: UserProfile,
  tournament: Tournament,
  nextStatus: 'live' | 'paused' | 'completed',
  serverOffsetMs: number
): Promise<void> {
  const db = requireDb();
  const auctionRef = ref(db, `auctions/${tournament.id}`);
  const snap = await get(auctionRef);
  const current = snap.val() as LiveAuctionNode | null;
  const nowServer = Date.now() + serverOffsetMs;

  if (nextStatus === 'live') {
    const remainingMs =
      current?.pausedRemainingMs && current.pausedRemainingMs > 0
        ? current.pausedRemainingMs
        : tournament.rules.countdownSeconds * 1000;
    await update(auctionRef, {
      status: 'live',
      timerEndsAt: current?.currentPlayerId ? nowServer + remainingMs : null,
      pausedRemainingMs: null,
      lastEventType: current?.status === 'paused' ? 'resumed' : 'started',
      lastEventMessage:
        current?.status === 'paused' ? 'Auction resumed' : 'Live auction started',
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
    await update(ref(db, `tournaments/${tournament.id}`), { status: 'live', updatedAt: serverTimestamp() });
    await pushNotification(actor, {
      tournamentId: tournament.id,
      type: 'auction_started',
      title: current?.status === 'paused' ? 'Auction Resumed' : 'Live Auction Started',
      message: `${tournament.name} auction is now live.`,
    });
  } else if (nextStatus === 'paused') {
    const remainingMs =
      current?.timerEndsAt ? Math.max(0, current.timerEndsAt - nowServer) : tournament.rules.countdownSeconds * 1000;
    await update(auctionRef, {
      status: 'paused',
      timerEndsAt: null,
      pausedRemainingMs: remainingMs,
      lastEventType: 'paused',
      lastEventMessage: 'Auction paused by administrator',
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
    await update(ref(db, `tournaments/${tournament.id}`), { status: 'paused', updatedAt: serverTimestamp() });
    await pushNotification(actor, {
      tournamentId: tournament.id,
      type: 'auction_paused',
      title: 'Auction Paused',
      message: `${tournament.name} auction has been temporarily paused.`,
    });
  } else {
    await update(auctionRef, {
      status: 'completed',
      timerEndsAt: null,
      pausedRemainingMs: null,
      lastEventType: 'paused',
      lastEventMessage: 'Auction marked completed',
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
    await update(ref(db, `tournaments/${tournament.id}`), { status: 'completed', updatedAt: serverTimestamp() });
    await pushNotification(actor, {
      tournamentId: tournament.id,
      type: 'auction_completed',
      title: 'Auction Completed',
      message: `${tournament.name} auction has concluded.`,
    });
  }

  await writeAuditLog(
    actor,
    `AUCTION_${nextStatus.toUpperCase()}`,
    `auctions/${tournament.id}`,
    `Set auction status to ${nextStatus}`,
    tournament.id
  );
}

export async function updateLiveBidIncrement(
  tournamentId: string,
  increment: number
): Promise<void> {
  const db = requireDb();
  if (!Number.isFinite(increment) || increment <= 0) {
    throw new Error('Bid increment must be greater than zero.');
  }
  await update(ref(db, `auctions/${tournamentId}`), {
    bidIncrement: increment,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Concurrency-safe bid placement.
 * Uses the trusted Cloud Function endpoint if VITE_FUNCTIONS_BASE_URL is configured;
 * otherwise runs an atomic Firebase RTDB transaction with strict validation.
 */
export async function placeValidatedBid(
  actor: UserProfile,
  tournament: Tournament,
  team: Team,
  player: Player,
  requestedAmount: number,
  serverOffsetMs: number
): Promise<{ amount: number }> {
  // Prefer trusted Cloud Function backend when deployed
  if (firebaseServices.functionsBaseUrl && firebaseServices.auth?.currentUser) {
    const idToken = await firebaseServices.auth.currentUser.getIdToken();
    const res = await fetch(
      `${firebaseServices.functionsBaseUrl.replace(/\/$/, '')}/placeBid`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          tournamentId: tournament.id,
          playerId: player.id,
          teamId: team.id,
          amount: requestedAmount,
        }),
      }
    );
    const data = (await res.json().catch(() => ({}))) as { amount?: number; error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Bid rejected by server.');
    }
    return { amount: data.amount ?? requestedAmount };
  }

  // Direct atomic RTDB transaction fallback (still protected by database.rules.json)
  const db = requireDb();

  if (player.registrationStatus !== 'eligible' || player.auctionStatus !== 'live') {
    throw new Error('This player is not currently active for bidding.');
  }
  if (team.totalPlayers >= team.maxSquadSize) {
    throw new Error(`${team.name} has already reached its maximum squad size.`);
  }
  if (requestedAmount > team.remainingPurse) {
    throw new Error(`${team.name} has insufficient remaining purse for this bid.`);
  }

  const nowServer = Date.now() + serverOffsetMs;
  let rejectionReason = '';
  let previousBidAmount = 0;

  const txResult = await runTransaction(ref(db, `auctions/${tournament.id}`), (current) => {
    const node = current as LiveAuctionNode | null;
    if (!node) {
      rejectionReason = 'Auction node not found.';
      return;
    }
    if (node.status !== 'live') {
      rejectionReason = 'Auction must be LIVE to accept bids.';
      return;
    }
    if (node.currentPlayerId !== player.id) {
      rejectionReason = 'Active player changed. Please refresh your selection.';
      return;
    }
    if (node.highestBidderTeamId === team.id) {
      rejectionReason = `${team.name} already holds the highest bid.`;
      return;
    }

    const hasExistingBid = Boolean(node.highestBidderTeamId);
    const minRequired = hasExistingBid ? node.currentBid + node.bidIncrement : node.basePrice;
    if (requestedAmount < minRequired) {
      rejectionReason = `Bid must be at least ${minRequired}.`;
      return;
    }

    previousBidAmount = hasExistingBid ? node.currentBid : 0;

    return {
      ...node,
      currentBid: requestedAmount,
      highestBidderTeamId: team.id,
      bidCount: (node.bidCount ?? 0) + 1,
      timerEndsAt: nowServer + tournament.rules.resetClockOnBidSeconds * 1000,
      lastEventType: 'bid',
      lastEventMessage: `${team.name} bid ${requestedAmount}`,
      updatedAt: nowServer,
      updatedBy: actor.uid,
    };
  });

  if (!txResult.committed) {
    throw new Error(rejectionReason || 'Concurrent bid conflict — please retry.');
  }

  const bidRef = push(ref(db, `bids/${tournament.id}`));
  await set(bidRef, {
    tournamentId: tournament.id,
    playerId: player.id,
    playerName: player.fullName,
    teamId: team.id,
    teamName: team.name,
    teamShortCode: team.shortCode,
    amount: requestedAmount,
    previousAmount: previousBidAmount,
    placedByUid: actor.uid,
    placedAt: serverTimestamp(),
    source: 'admin_console',
  });

  return { amount: requestedAmount };
}

export async function finalizeCurrentPlayerSold(
  actor: UserProfile,
  tournament: Tournament,
  player: Player,
  team: Team,
  finalPrice: number,
  bidCount: number
): Promise<void> {
  const db = requireDb();

  if (finalPrice > team.remainingPurse) {
    throw new Error(`${team.name} does not have enough remaining purse.`);
  }
  if (team.totalPlayers >= team.maxSquadSize) {
    throw new Error(`${team.name} squad is already full.`);
  }

  const historyKey = push(ref(db, `auctionHistory/${tournament.id}`)).key as string;
  const newSpent = team.totalSpent + finalPrice;
  const newRemaining = Math.max(0, team.initialPurse - newSpent);

  const updates: Record<string, unknown> = {
    [`players/${tournament.id}/${player.id}/auctionStatus`]: 'sold',
    [`players/${tournament.id}/${player.id}/soldPrice`]: finalPrice,
    [`players/${tournament.id}/${player.id}/soldToTeamId`]: team.id,
    [`players/${tournament.id}/${player.id}/soldAt`]: serverTimestamp(),
    [`players/${tournament.id}/${player.id}/updatedAt`]: serverTimestamp(),
    [`teams/${tournament.id}/${team.id}/totalSpent`]: newSpent,
    [`teams/${tournament.id}/${team.id}/remainingPurse`]: newRemaining,
    [`teams/${tournament.id}/${team.id}/totalPlayers`]: team.totalPlayers + 1,
    [`teams/${tournament.id}/${team.id}/updatedAt`]: serverTimestamp(),
    [`auctions/${tournament.id}/currentPlayerId`]: null,
    [`auctions/${tournament.id}/highestBidderTeamId`]: null,
    [`auctions/${tournament.id}/timerEndsAt`]: null,
    [`auctions/${tournament.id}/pausedRemainingMs`]: null,
    [`auctions/${tournament.id}/lastEventType`]: 'sold',
    [`auctions/${tournament.id}/lastEventMessage`]: `${player.fullName} SOLD to ${team.name} for ${finalPrice}`,
    [`auctions/${tournament.id}/lastFinalizedPlayerId`]: player.id,
    [`auctions/${tournament.id}/lastFinalizedStatus`]: 'sold',
    [`auctions/${tournament.id}/lastFinalizedTeamId`]: team.id,
    [`auctions/${tournament.id}/lastFinalizedAmount`]: finalPrice,
    [`auctions/${tournament.id}/updatedAt`]: serverTimestamp(),
    [`auctions/${tournament.id}/updatedBy`]: actor.uid,
    [`auctionHistory/${tournament.id}/${historyKey}`]: {
      tournamentId: tournament.id,
      playerId: player.id,
      playerName: player.fullName,
      categoryName: player.categoryName,
      role: player.role,
      outcome: 'sold',
      teamId: team.id,
      teamName: team.name,
      basePrice: player.basePrice,
      finalPrice,
      bidCount,
      finalizedAt: serverTimestamp(),
      finalizedByUid: actor.uid,
    },
  };

  await update(ref(db), updates);
  await writeAuditLog(
    actor,
    'PLAYER_SOLD',
    `players/${tournament.id}/${player.id}`,
    `Sold ${player.fullName} to ${team.name} for ${finalPrice}`,
    tournament.id
  );
  await pushNotification(actor, {
    tournamentId: tournament.id,
    type: 'player_sold',
    title: 'Player Sold',
    message: `${player.fullName} sold to ${team.name} (${finalPrice}${tournament.rules.currencyUnitLabel}).`,
  });
}

export async function finalizeCurrentPlayerUnsold(
  actor: UserProfile,
  tournament: Tournament,
  player: Player
): Promise<void> {
  const db = requireDb();
  const historyKey = push(ref(db, `auctionHistory/${tournament.id}`)).key as string;

  const updates: Record<string, unknown> = {
    [`players/${tournament.id}/${player.id}/auctionStatus`]: 'unsold',
    [`players/${tournament.id}/${player.id}/soldPrice`]: null,
    [`players/${tournament.id}/${player.id}/soldToTeamId`]: null,
    [`players/${tournament.id}/${player.id}/soldAt`]: null,
    [`players/${tournament.id}/${player.id}/updatedAt`]: serverTimestamp(),
    [`auctions/${tournament.id}/currentPlayerId`]: null,
    [`auctions/${tournament.id}/highestBidderTeamId`]: null,
    [`auctions/${tournament.id}/timerEndsAt`]: null,
    [`auctions/${tournament.id}/pausedRemainingMs`]: null,
    [`auctions/${tournament.id}/lastEventType`]: 'unsold',
    [`auctions/${tournament.id}/lastEventMessage`]: `${player.fullName} marked UNSOLD`,
    [`auctions/${tournament.id}/lastFinalizedPlayerId`]: player.id,
    [`auctions/${tournament.id}/lastFinalizedStatus`]: 'unsold',
    [`auctions/${tournament.id}/lastFinalizedTeamId`]: null,
    [`auctions/${tournament.id}/lastFinalizedAmount`]: null,
    [`auctions/${tournament.id}/updatedAt`]: serverTimestamp(),
    [`auctions/${tournament.id}/updatedBy`]: actor.uid,
    [`auctionHistory/${tournament.id}/${historyKey}`]: {
      tournamentId: tournament.id,
      playerId: player.id,
      playerName: player.fullName,
      categoryName: player.categoryName,
      role: player.role,
      outcome: 'unsold',
      teamId: null,
      teamName: null,
      basePrice: player.basePrice,
      finalPrice: null,
      bidCount: 0,
      finalizedAt: serverTimestamp(),
      finalizedByUid: actor.uid,
    },
  };

  await update(ref(db), updates);
  await writeAuditLog(
    actor,
    'PLAYER_UNSOLD',
    `players/${tournament.id}/${player.id}`,
    `Marked ${player.fullName} unsold`,
    tournament.id
  );
  await pushNotification(actor, {
    tournamentId: tournament.id,
    type: 'player_unsold',
    title: 'Player Unsold',
    message: `${player.fullName} went unsold in ${tournament.name}.`,
  });
}

/**
 * Audited correction workflow: reverts a finalized SOLD or UNSOLD player back to the auction pool
 * and restores the buying team's purse & squad count atomically.
 */
export async function revertFinalizedPlayer(
  actor: UserProfile,
  tournamentId: string,
  player: Player,
  reason: string
): Promise<void> {
  if (!reason.trim()) {
    throw new Error('Provide an audit reason before reverting a finalized lot.');
  }
  const db = requireDb();
  const updates: Record<string, unknown> = {
    [`players/${tournamentId}/${player.id}/auctionStatus`]: 'pool',
    [`players/${tournamentId}/${player.id}/soldPrice`]: null,
    [`players/${tournamentId}/${player.id}/soldToTeamId`]: null,
    [`players/${tournamentId}/${player.id}/soldAt`]: null,
    [`players/${tournamentId}/${player.id}/updatedAt`]: serverTimestamp(),
  };

  if (player.auctionStatus === 'sold' && player.soldToTeamId && player.soldPrice !== null) {
    const teamSnap = await get(ref(db, `teams/${tournamentId}/${player.soldToTeamId}`));
    if (teamSnap.exists()) {
      const team = teamSnap.val() as Team;
      const newSpent = Math.max(0, (team.totalSpent ?? 0) - player.soldPrice);
      const newRemaining = Math.max(0, (team.initialPurse ?? 0) - newSpent);
      updates[`teams/${tournamentId}/${player.soldToTeamId}/totalSpent`] = newSpent;
      updates[`teams/${tournamentId}/${player.soldToTeamId}/remainingPurse`] = newRemaining;
      updates[`teams/${tournamentId}/${player.soldToTeamId}/totalPlayers`] = Math.max(
        0,
        (team.totalPlayers ?? 1) - 1
      );
      updates[`teams/${tournamentId}/${player.soldToTeamId}/updatedAt`] = serverTimestamp();
    }
  }

  const historyKey = push(ref(db, `auctionHistory/${tournamentId}`)).key as string;
  updates[`auctionHistory/${tournamentId}/${historyKey}`] = {
    tournamentId,
    playerId: player.id,
    playerName: player.fullName,
    categoryName: player.categoryName,
    role: player.role,
    outcome: 'reverted',
    teamId: player.soldToTeamId,
    teamName: null,
    basePrice: player.basePrice,
    finalPrice: player.soldPrice,
    bidCount: 0,
    finalizedAt: serverTimestamp(),
    finalizedByUid: actor.uid,
    note: reason.trim(),
  };

  updates[`auctions/${tournamentId}/lastEventType`] = 'undo';
  updates[`auctions/${tournamentId}/lastEventMessage`] = `Reverted ${player.fullName} to pool (${reason.trim()})`;
  updates[`auctions/${tournamentId}/updatedAt`] = serverTimestamp();
  updates[`auctions/${tournamentId}/updatedBy`] = actor.uid;

  await update(ref(db), updates);
  await writeAuditLog(
    actor,
    'LOT_REVERT',
    `players/${tournamentId}/${player.id}`,
    `Reverted ${player.fullName} (${player.auctionStatus}) — Reason: ${reason.trim()}`,
    tournamentId
  );
}

export async function requeueAllUnsold(
  actor: UserProfile,
  tournamentId: string,
  players: Player[]
): Promise<number> {
  const unsold = players.filter((p) => p.auctionStatus === 'unsold' && p.registrationStatus === 'eligible');
  if (unsold.length === 0) return 0;
  const db = requireDb();
  const updates: Record<string, unknown> = {};
  for (const p of unsold) {
    updates[`players/${tournamentId}/${p.id}/auctionStatus`] = 'pool';
    updates[`players/${tournamentId}/${p.id}/inAuctionPool`] = true;
    updates[`players/${tournamentId}/${p.id}/updatedAt`] = serverTimestamp();
  }
  await update(ref(db), updates);
  await writeAuditLog(
    actor,
    'REQUEUE_UNSOLD',
    `players/${tournamentId}`,
    `Returned ${unsold.length} unsold players to auction pool`,
    tournamentId
  );
  return unsold.length;
}

export async function saveSponsor(
  actor: UserProfile,
  tournamentId: string,
  sponsor: Omit<Sponsor, 'id' | 'tournamentId' | 'createdAt'>
): Promise<void> {
  const db = requireDb();
  const sRef = push(ref(db, `sponsors/${tournamentId}`));
  await set(sRef, {
    ...sponsor,
    tournamentId,
    createdAt: serverTimestamp(),
  });
  await writeAuditLog(actor, 'SPONSOR_CREATE', `sponsors/${tournamentId}/${sRef.key}`, `Added sponsor "${sponsor.name}"`, tournamentId);
}

export async function deleteSponsor(
  actor: UserProfile,
  tournamentId: string,
  sponsorId: string,
  name: string
): Promise<void> {
  const db = requireDb();
  await remove(ref(db, `sponsors/${tournamentId}/${sponsorId}`));
  await writeAuditLog(actor, 'SPONSOR_DELETE', `sponsors/${tournamentId}/${sponsorId}`, `Removed sponsor "${name}"`, tournamentId);
}

export async function updateBroadcastConfig(
  actor: UserProfile,
  tournamentId: string,
  patch: Partial<Omit<BroadcastConfig, 'tournamentId'>>
): Promise<void> {
  const db = requireDb();
  await update(ref(db, `broadcast/${tournamentId}`), {
    ...patch,
    tournamentId,
    updatedAt: serverTimestamp(),
  });
  await writeAuditLog(
    actor,
    'BROADCAST_UPDATE',
    `broadcast/${tournamentId}`,
    `Updated broadcast overlay${patch.scene ? ` (scene: ${patch.scene})` : ''}`,
    tournamentId
  );
}

export async function assignUserRole(
  actor: UserProfile,
  payload: {
    targetUid: string;
    email: string;
    displayName: string;
    role: UserRole;
    status: 'active' | 'suspended';
    assignedTeamId: string | null;
    assignedTournamentId: string | null;
  }
): Promise<void> {
  const db = requireDb();
  await set(ref(db, `roles/${payload.targetUid.trim()}`), {
    role: payload.role,
    email: payload.email.trim(),
    displayName: payload.displayName.trim(),
    status: payload.status,
    assignedTeamId: payload.assignedTeamId || null,
    assignedTournamentId: payload.assignedTournamentId || null,
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });
  await writeAuditLog(
    actor,
    'ROLE_ASSIGN',
    `roles/${payload.targetUid.trim()}`,
    `Assigned role ${payload.role} (${payload.status}) to ${payload.email || payload.targetUid}`,
    payload.assignedTournamentId
  );
}

export async function updateAppSettings(
  actor: UserProfile,
  patch: Partial<AppSettings>
): Promise<void> {
  const db = requireDb();
  await update(ref(db, 'settings/app'), {
    ...patch,
    updatedAt: serverTimestamp(),
  });
  await writeAuditLog(actor, 'SETTINGS_UPDATE', 'settings/app', 'Updated platform settings', null);
}

export async function fetchTournamentBackup(tournamentId: string): Promise<Record<string, unknown>> {
  const db = requireDb();
  const [tournament, auction, players, teams, categories, bids, history, sponsors, broadcast] =
    await Promise.all([
      get(ref(db, `tournaments/${tournamentId}`)),
      get(ref(db, `auctions/${tournamentId}`)),
      get(ref(db, `players/${tournamentId}`)),
      get(ref(db, `teams/${tournamentId}`)),
      get(ref(db, `categories/${tournamentId}`)),
      get(ref(db, `bids/${tournamentId}`)),
      get(ref(db, `auctionHistory/${tournamentId}`)),
      get(ref(db, `sponsors/${tournamentId}`)),
      get(ref(db, `broadcast/${tournamentId}`)),
    ]);

  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: '1.0.0',
    tournamentId,
    tournament: tournament.val(),
    auction: auction.val(),
    categories: categories.val(),
    teams: teams.val(),
    players: players.val(),
    bids: bids.val(),
    auctionHistory: history.val(),
    sponsors: sponsors.val(),
    broadcast: broadcast.val(),
  };
}
