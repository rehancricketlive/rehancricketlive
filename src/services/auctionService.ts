import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { OperationType, firebaseServices, handleFirestoreError } from './firebase';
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
const MAX_BATCH_OPS = 420;

function requireDb() {
  if (!firebaseServices.db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  return firebaseServices.db;
}

function normalizeValue(val: unknown): unknown {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  if (val && typeof val === 'object') {
    const maybeTs = val as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') {
      return maybeTs.toMillis();
    }
    if (Array.isArray(val)) {
      return val.map(normalizeValue);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = normalizeValue(v);
    }
    return out;
  }
  return val;
}

function docToModel<T extends { id: string }>(id: string, raw: Record<string, unknown>): T {
  const normalized = normalizeValue(raw) as Record<string, unknown>;
  return {
    ...(normalized as T),
    id,
  };
}

function clip(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function reportListenerError(
  error: unknown,
  operationType: OperationType,
  path: string,
  onError?: (err: Error) => void
): void {
  try {
    handleFirestoreError(error, operationType, path);
  } catch (wrapped) {
    if (onError) {
      onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  }
}

function isFirestorePermissionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  const message = err instanceof Error ? err.message : '';
  return code === 'permission-denied' || message.includes('insufficient permissions');
}

export function subscribeServerTimeOffset(callback: (offsetMs: number) => void): Unsubscribe {
  callback(0);
  return () => {};
}

export function subscribeConnectionState(callback: (connected: boolean) => void): Unsubscribe {
  if (!firebaseServices.db) {
    callback(false);
    return () => {};
  }
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    callback(true);
    return () => {};
  }
  callback(navigator.onLine);
  const handleOnline = () => callback(true);
  const handleOffline = () => callback(false);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}

export function subscribeTournaments(
  onData: (items: Tournament[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!firebaseServices.db) {
    onData([]);
    return () => {};
  }
  const path = 'tournaments';
  const q = query(collection(firebaseServices.db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToModel<Tournament>(d.id, d.data()))
        .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      onData(list);
    },
    (err) => reportListenerError(err, OperationType.LIST, path, onError)
  );
}

export function subscribeAppSettings(onData: (settings: AppSettings | null) => void): Unsubscribe {
  if (!firebaseServices.db) {
    onData(null);
    return () => {};
  }
  const path = 'settings/app';
  return onSnapshot(
    doc(firebaseServices.db, 'settings', 'app'),
    (snap) => {
      onData(snap.exists() ? (normalizeValue(snap.data()) as AppSettings) : null);
    },
    (err) => reportListenerError(err, OperationType.GET, path)
  );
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
  const path = `tournaments/${tournamentId}/players`;
  const q = query(collection(firebaseServices.db, 'tournaments', tournamentId, 'players'), limit(500));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToModel<Player>(d.id, d.data()))
        .sort((a, b) => (a.lotOrder ?? 0) - (b.lotOrder ?? 0));
      onData(list);
    },
    (err) => reportListenerError(err, OperationType.LIST, path, onError)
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
  const path = `tournaments/${tournamentId}/teams`;
  const q = query(collection(firebaseServices.db, 'tournaments', tournamentId, 'teams'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToModel<Team>(d.id, d.data()))
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (err) => reportListenerError(err, OperationType.LIST, path, onError)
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
  const path = `tournaments/${tournamentId}/categories`;
  const q = query(collection(firebaseServices.db, 'tournaments', tournamentId, 'categories'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToModel<PlayerCategory>(d.id, d.data()))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      onData(list);
    },
    (err) => reportListenerError(err, OperationType.LIST, path)
  );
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
  const path = `auctions/${tournamentId}`;
  return onSnapshot(
    doc(firebaseServices.db, 'auctions', tournamentId),
    (snap) => {
      onData(snap.exists() ? (normalizeValue(snap.data()) as LiveAuctionNode) : null);
    },
    (err) => reportListenerError(err, OperationType.GET, path, onError)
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
  const path = `tournaments/${tournamentId}/bids`;
  const q = query(
    collection(firebaseServices.db, 'tournaments', tournamentId, 'bids'),
    limit(Math.max(1, Math.min(maxItems, 500)))
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToModel<BidRecord>(d.id, d.data()))
        .sort((a, b) => (b.placedAt ?? 0) - (a.placedAt ?? 0));
      onData(list);
    },
    (err) => reportListenerError(err, OperationType.LIST, path)
  );
}

export function subscribeAuctionHistory(
  tournamentId: string,
  onData: (items: AuctionHistoryItem[]) => void
): Unsubscribe {
  if (!firebaseServices.db || !tournamentId) {
    onData([]);
    return () => {};
  }
  const path = `tournaments/${tournamentId}/history`;
  const q = query(collection(firebaseServices.db, 'tournaments', tournamentId, 'history'), limit(300));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToModel<AuctionHistoryItem>(d.id, d.data()))
        .sort((a, b) => (b.finalizedAt ?? 0) - (a.finalizedAt ?? 0));
      onData(list);
    },
    (err) => reportListenerError(err, OperationType.LIST, path)
  );
}

export function subscribeSponsors(
  tournamentId: string,
  onData: (items: Sponsor[]) => void
): Unsubscribe {
  if (!firebaseServices.db || !tournamentId) {
    onData([]);
    return () => {};
  }
  const path = `tournaments/${tournamentId}/sponsors`;
  const q = query(collection(firebaseServices.db, 'tournaments', tournamentId, 'sponsors'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToModel<Sponsor>(d.id, d.data()))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      onData(list);
    },
    (err) => reportListenerError(err, OperationType.LIST, path)
  );
}

export function subscribeBroadcastConfig(
  tournamentId: string,
  onData: (config: BroadcastConfig | null) => void
): Unsubscribe {
  if (!firebaseServices.db || !tournamentId) {
    onData(null);
    return () => {};
  }
  const path = `broadcast/${tournamentId}`;
  return onSnapshot(
    doc(firebaseServices.db, 'broadcast', tournamentId),
    (snap) => {
      onData(snap.exists() ? (normalizeValue(snap.data()) as BroadcastConfig) : null);
    },
    (err) => reportListenerError(err, OperationType.GET, path)
  );
}

export function subscribeNotifications(
  onData: (items: AppNotification[]) => void,
  maxItems = 50
): Unsubscribe {
  if (!firebaseServices.db) {
    onData([]);
    return () => {};
  }
  const path = 'notifications';
  const q = query(
    collection(firebaseServices.db, path),
    limit(Math.max(1, Math.min(maxItems, 200)))
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToModel<AppNotification>(d.id, d.data()))
        .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      onData(list);
    },
    (err) => reportListenerError(err, OperationType.LIST, path)
  );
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
  const path = 'auditLogs';
  const q = query(
    collection(firebaseServices.db, path),
    limit(Math.max(1, Math.min(maxItems, 300)))
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToModel<AuditLogEntry>(d.id, d.data()))
        .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
      onData(list);
    },
    (err) => reportListenerError(err, OperationType.LIST, path, onError)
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
  const path = 'roles';
  const q = query(collection(firebaseServices.db, path), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const val = normalizeValue(d.data()) as Record<string, unknown>;
        return {
          uid: d.id,
          role: (val.role as UserRole) || 'viewer',
          email: val.email as string | undefined,
          displayName: val.displayName as string | undefined,
          status: (val.status as string) || 'active',
          assignedTeamId: (val.assignedTeamId as string | null) ?? null,
          assignedTournamentId: (val.assignedTournamentId as string | null) ?? null,
          updatedAt: typeof val.updatedAt === 'number' ? val.updatedAt : undefined,
        };
      });
      onData(list);
    },
    (err) => reportListenerError(err, OperationType.LIST, path, onError)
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
  const path = 'auditLogs';
  try {
    await addDoc(collection(db, path), {
      actorUid: actor.uid,
      actorEmail: clip(actor.email || actor.phoneNumber || actor.uid, 320),
      actorRole: actor.role,
      action: clip(action, 80),
      targetPath: clip(targetPath, 300),
      tournamentId,
      summary: clip(summary, 500),
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function pushNotification(
  actor: UserProfile,
  payload: Omit<AppNotification, 'id' | 'createdAt' | 'createdBy'>
): Promise<void> {
  const db = requireDb();
  const path = 'notifications';
  try {
    await addDoc(collection(db, path), {
      ...payload,
      title: clip(payload.title, 160),
      message: clip(payload.message, 500),
      createdAt: serverTimestamp(),
      createdBy: actor.uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function uploadImageAsset(
  folder: 'players' | 'teams' | 'tournaments' | 'sponsors' | 'broadcast',
  tournamentId: string,
  file: File
): Promise<string> {
  if (!firebaseServices.storage) {
    throw new Error('Firebase Storage is not configured. Paste a direct image URL instead.');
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
  const tRef = doc(collection(db, 'tournaments'));
  const id = tRef.id;
  const rules: TournamentRules = { ...DEFAULT_TOURNAMENT_RULES, ...input.rules };
  const safeName = clip(input.name, 160);
  const safeSeason = clip(input.season, 80);

  try {
    const batch = writeBatch(db);

    batch.set(tRef, {
      name: safeName,
      season: safeSeason,
      description: clip(input.description, 2000),
      venue: clip(input.venue, 200),
      startDate: clip(input.startDate, 40),
      endDate: clip(input.endDate, 40),
      logoUrl: clip(input.logoUrl || '', 1000),
      status: 'draft',
      rules,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actor.uid,
    });

    batch.set(doc(db, 'auctions', id), {
      tournamentId: id,
      status: 'idle',
      currentPlayerId: null,
      basePrice: 0,
      currentBid: 0,
      highestBidderTeamId: null,
      bidIncrement: Math.max(1, rules.defaultBidIncrement || 5),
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

    batch.set(doc(db, 'broadcast', id), {
      tournamentId: id,
      scene: 'full_auction',
      theme: 'royal_gold',
      lowerThirdTitle: safeName,
      lowerThirdSubtitle: safeSeason,
      showLowerThird: true,
      showSponsorBanner: true,
      activeSponsorId: null,
      featuredTeamId: null,
      announcementHeadline: safeName,
      announcementBody: 'Official Player Auction',
      breakMessage: 'Short Auction Break — Resuming Shortly',
      customBackgroundUrl: '',
      chromaKeyEnabled: false,
      updatedAt: serverTimestamp(),
    });

    const defaultCats = [
      { name: 'Marquee', defaultBasePrice: 40, minBidIncrement: 10, maxPerTeam: 2, sortOrder: 1, color: '#C69320' },
      { name: 'Platinum', defaultBasePrice: 30, minBidIncrement: 5, maxPerTeam: 4, sortOrder: 2, color: '#1D4ED8' },
      { name: 'Gold', defaultBasePrice: 20, minBidIncrement: 5, maxPerTeam: 6, sortOrder: 3, color: '#0284C7' },
      { name: 'Silver', defaultBasePrice: 10, minBidIncrement: 2, maxPerTeam: 8, sortOrder: 4, color: '#475569' },
    ];
    for (const cat of defaultCats) {
      const cRef = doc(collection(db, 'tournaments', id, 'categories'));
      batch.set(cRef, { ...cat, tournamentId: id });
    }

    batch.set(
      doc(db, 'settings', 'app'),
      {
        platformName: 'REHAN CRICKET LIVE',
        activeTournamentId: id,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `tournaments/${id}`);
  }

  await writeAuditLog(actor, 'TOURNAMENT_CREATE', `tournaments/${id}`, `Created tournament "${safeName}"`, id);
  await pushNotification(actor, {
    tournamentId: id,
    type: 'new_tournament',
    title: 'New Tournament Created',
    message: `${safeName} (${safeSeason}) has been scheduled.`,
  });

  return id;
}

export async function updateTournament(
  actor: UserProfile,
  tournamentId: string,
  patch: Partial<Omit<Tournament, 'id' | 'createdAt' | 'createdBy'>>
): Promise<void> {
  const db = requireDb();
  const path = `tournaments/${tournamentId}`;
  try {
    await updateDoc(doc(db, 'tournaments', tournamentId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
  await writeAuditLog(
    actor,
    'TOURNAMENT_UPDATE',
    path,
    'Updated tournament configuration',
    tournamentId
  );
}

async function deleteSubcollectionDocs(tournamentId: string, subName: string): Promise<void> {
  const db = requireDb();
  const colRef = collection(db, 'tournaments', tournamentId, subName);
  const snap = await getDocs(query(colRef, limit(500)));
  if (snap.empty) return;
  for (let i = 0; i < snap.docs.length; i += MAX_BATCH_OPS) {
    const chunk = snap.docs.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(db);
    for (const d of chunk) {
      batch.delete(d.ref);
    }
    await batch.commit();
  }
}

export async function deleteTournament(
  actor: UserProfile,
  tournamentId: string,
  name: string
): Promise<void> {
  const db = requireDb();
  const path = `tournaments/${tournamentId}`;
  try {
    const subs = ['categories', 'teams', 'players', 'bids', 'history', 'sponsors'];
    for (const sub of subs) {
      await deleteSubcollectionDocs(tournamentId, sub);
    }
    const batch = writeBatch(db);
    batch.delete(doc(db, 'tournaments', tournamentId));
    batch.delete(doc(db, 'auctions', tournamentId));
    batch.delete(doc(db, 'broadcast', tournamentId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
  await writeAuditLog(actor, 'TOURNAMENT_DELETE', path, `Deleted tournament "${name}"`, tournamentId);
}

export async function saveCategory(
  actor: UserProfile,
  tournamentId: string,
  category: Omit<PlayerCategory, 'id' | 'tournamentId'>,
  categoryId?: string
): Promise<void> {
  const db = requireDb();
  const target = categoryId
    ? doc(db, 'tournaments', tournamentId, 'categories', categoryId)
    : doc(collection(db, 'tournaments', tournamentId, 'categories'));
  const path = `tournaments/${tournamentId}/categories/${target.id}`;
  try {
    await setDoc(target, {
      ...category,
      name: clip(category.name, 80),
      defaultBasePrice: Math.max(0, Number(category.defaultBasePrice) || 0),
      tournamentId,
    });
  } catch (err) {
    handleFirestoreError(err, categoryId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
  await writeAuditLog(
    actor,
    categoryId ? 'CATEGORY_UPDATE' : 'CATEGORY_CREATE',
    path,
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
  const path = `tournaments/${tournamentId}/categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'tournaments', tournamentId, 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
  await writeAuditLog(actor, 'CATEGORY_DELETE', path, `Deleted category "${name}"`, tournamentId);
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
    ? doc(db, 'tournaments', tournamentId, 'teams', existingTeam.id)
    : doc(collection(db, 'tournaments', tournamentId, 'teams'));
  const path = `tournaments/${tournamentId}/teams/${target.id}`;

  const spent = Math.max(0, existingTeam?.totalSpent ?? 0);
  const initialPurse = Math.max(0, Number(input.initialPurse) || 0);
  const remaining = Math.max(0, initialPurse - spent);
  const totalPlayers = Math.max(0, existingTeam?.totalPlayers ?? 0);
  const maxSquadSize = Math.max(totalPlayers || 1, Number(input.maxSquadSize) || 1);

  try {
    await setDoc(target, {
      tournamentId,
      name: clip(input.name, 120),
      shortCode: clip(input.shortCode.toUpperCase(), 4) || 'TM',
      logoUrl: clip(input.logoUrl, 1000),
      ownerName: clip(input.ownerName, 120),
      managerName: clip(input.managerName, 120),
      managerUid: input.managerUid?.trim() || null,
      color: clip(input.color, 32),
      initialPurse,
      totalSpent: spent,
      remainingPurse: remaining,
      totalPlayers,
      maxSquadSize,
      createdAt: existingTeam?.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, existingTeam ? OperationType.UPDATE : OperationType.CREATE, path);
  }

  await writeAuditLog(
    actor,
    existingTeam ? 'TEAM_UPDATE' : 'TEAM_CREATE',
    path,
    `${existingTeam ? 'Updated' : 'Created'} team "${input.name.trim()}"`,
    tournamentId
  );
  return target.id;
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
  const path = `tournaments/${tournamentId}/teams/${team.id}`;
  try {
    await deleteDoc(doc(db, 'tournaments', tournamentId, 'teams', team.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
  await writeAuditLog(actor, 'TEAM_DELETE', path, `Deleted team "${team.name}"`, tournamentId);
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
    ? doc(db, 'tournaments', tournamentId, 'players', existingPlayer.id)
    : doc(collection(db, 'tournaments', tournamentId, 'players'));
  const path = `tournaments/${tournamentId}/players/${target.id}`;

  try {
    await setDoc(target, {
      ...input,
      fullName: clip(input.fullName, 140),
      nickname: clip(input.nickname, 80),
      city: clip(input.city, 100),
      playerCode: clip(input.playerCode, 40) || `RCL-${String(input.lotOrder).padStart(3, '0')}`,
      basePrice: Math.max(0, Number(input.basePrice) || 0),
      tournamentId,
      auctionStatus: existingPlayer?.auctionStatus ?? 'pool',
      soldPrice: existingPlayer?.soldPrice ?? null,
      soldToTeamId: existingPlayer?.soldToTeamId ?? null,
      soldAt: existingPlayer?.soldAt ?? null,
      createdAt: existingPlayer?.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, existingPlayer ? OperationType.UPDATE : OperationType.CREATE, path);
  }

  await writeAuditLog(
    actor,
    existingPlayer ? 'PLAYER_UPDATE' : 'PLAYER_CREATE',
    path,
    `${existingPlayer ? 'Updated' : 'Registered'} player "${input.fullName.trim()}"`,
    tournamentId
  );
  return target.id;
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
  const path = `tournaments/${tournamentId}/players`;
  try {
    for (let i = 0; i < rows.length; i += MAX_BATCH_OPS) {
      const chunk = rows.slice(i, i + MAX_BATCH_OPS);
      const batch = writeBatch(db);
      for (const row of chunk) {
        const pRef = doc(collection(db, 'tournaments', tournamentId, 'players'));
        batch.set(pRef, {
          ...row,
          fullName: clip(row.fullName, 140),
          nickname: clip(row.nickname || '', 80),
          city: clip(row.city || '', 100),
          playerCode: clip(row.playerCode || '', 40) || `RCL-${String(row.lotOrder).padStart(3, '0')}`,
          basePrice: Math.max(0, Number(row.basePrice) || 0),
          tournamentId,
          auctionStatus: 'pool',
          soldPrice: null,
          soldToTeamId: null,
          soldAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }

  await writeAuditLog(
    actor,
    'PLAYER_BULK_IMPORT',
    path,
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
  const path = `tournaments/${tournamentId}/players/${player.id}`;
  try {
    await deleteDoc(doc(db, 'tournaments', tournamentId, 'players', player.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
  await writeAuditLog(actor, 'PLAYER_DELETE', path, `Deleted player "${player.fullName}"`, tournamentId);
}

// ============================================================================
// REAL-TIME AUCTION ENGINE (ATOMIC FIRESTORE TRANSACTIONS)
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
  const auctionPath = `auctions/${tournament.id}`;
  const nowServer = Date.now() + serverOffsetMs;

  try {
    const auctionRef = doc(db, 'auctions', tournament.id);
    const auctionSnap = await getDoc(auctionRef);
    const currentAuction = auctionSnap.exists()
      ? (normalizeValue(auctionSnap.data()) as LiveAuctionNode)
      : null;

    const batch = writeBatch(db);

    if (currentAuction?.currentPlayerId && currentAuction.currentPlayerId !== player.id) {
      const prevRef = doc(
        db,
        'tournaments',
        tournament.id,
        'players',
        currentAuction.currentPlayerId
      );
      const prevSnap = await getDoc(prevRef);
      if (prevSnap.exists() && (prevSnap.data() as Player).auctionStatus === 'live') {
        batch.update(prevRef, { auctionStatus: 'pool', updatedAt: serverTimestamp() });
      }
    }

    batch.update(doc(db, 'tournaments', tournament.id, 'players', player.id), {
      auctionStatus: 'live',
      updatedAt: serverTimestamp(),
    });

    const isLive = currentAuction?.status === 'live';
    batch.set(
      auctionRef,
      {
        tournamentId: tournament.id,
        status: currentAuction?.status ?? 'idle',
        currentPlayerId: player.id,
        basePrice: player.basePrice,
        currentBid: player.basePrice,
        highestBidderTeamId: null,
        bidCount: 0,
        bidIncrement: Math.max(
          1,
          currentAuction?.bidIncrement || tournament.rules.defaultBidIncrement || 5
        ),
        timerEndsAt: isLive ? nowServer + tournament.rules.countdownSeconds * 1000 : null,
        pausedRemainingMs: isLive ? null : tournament.rules.countdownSeconds * 1000,
        roundNumber: currentAuction?.roundNumber ?? 1,
        lastEventType: 'next',
        lastEventMessage: clip(`${player.fullName} called to auction block`, 300),
        updatedAt: serverTimestamp(),
        updatedBy: actor.uid,
      },
      { merge: true }
    );

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, auctionPath);
  }

  await writeAuditLog(
    actor,
    'AUCTION_CALL_PLAYER',
    auctionPath,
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
  const auctionPath = `auctions/${tournament.id}`;
  const auctionRef = doc(db, 'auctions', tournament.id);
  const nowServer = Date.now() + serverOffsetMs;

  let prevStatus: LiveAuctionNode['status'] | undefined;
  try {
    const snap = await getDoc(auctionRef);
    const current = snap.exists() ? (normalizeValue(snap.data()) as LiveAuctionNode) : null;
    prevStatus = current?.status;

    const batch = writeBatch(db);

    if (nextStatus === 'live') {
      const remainingMs =
        current?.pausedRemainingMs && current.pausedRemainingMs > 0
          ? current.pausedRemainingMs
          : tournament.rules.countdownSeconds * 1000;
      batch.set(
        auctionRef,
        {
          tournamentId: tournament.id,
          status: 'live',
          currentBid: current?.currentBid ?? 0,
          bidIncrement: Math.max(
            1,
            current?.bidIncrement || tournament.rules.defaultBidIncrement || 5
          ),
          timerEndsAt: current?.currentPlayerId ? nowServer + remainingMs : null,
          pausedRemainingMs: null,
          lastEventType: current?.status === 'paused' ? 'resumed' : 'started',
          lastEventMessage:
            current?.status === 'paused' ? 'Auction resumed' : 'Live auction started',
          updatedAt: serverTimestamp(),
          updatedBy: actor.uid,
        },
        { merge: true }
      );
      batch.update(doc(db, 'tournaments', tournament.id), {
        status: 'live',
        updatedAt: serverTimestamp(),
      });
    } else if (nextStatus === 'paused') {
      const remainingMs = current?.timerEndsAt
        ? Math.max(0, current.timerEndsAt - nowServer)
        : tournament.rules.countdownSeconds * 1000;
      batch.set(
        auctionRef,
        {
          tournamentId: tournament.id,
          status: 'paused',
          currentBid: current?.currentBid ?? 0,
          bidIncrement: Math.max(
            1,
            current?.bidIncrement || tournament.rules.defaultBidIncrement || 5
          ),
          timerEndsAt: null,
          pausedRemainingMs: remainingMs,
          lastEventType: 'paused',
          lastEventMessage: 'Auction paused by administrator',
          updatedAt: serverTimestamp(),
          updatedBy: actor.uid,
        },
        { merge: true }
      );
      batch.update(doc(db, 'tournaments', tournament.id), {
        status: 'paused',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(
        auctionRef,
        {
          tournamentId: tournament.id,
          status: 'completed',
          currentBid: current?.currentBid ?? 0,
          bidIncrement: Math.max(
            1,
            current?.bidIncrement || tournament.rules.defaultBidIncrement || 5
          ),
          timerEndsAt: null,
          pausedRemainingMs: null,
          lastEventType: 'paused',
          lastEventMessage: 'Auction marked completed',
          updatedAt: serverTimestamp(),
          updatedBy: actor.uid,
        },
        { merge: true }
      );
      batch.update(doc(db, 'tournaments', tournament.id), {
        status: 'completed',
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, auctionPath);
  }

  if (nextStatus === 'live') {
    await pushNotification(actor, {
      tournamentId: tournament.id,
      type: 'auction_started',
      title: prevStatus === 'paused' ? 'Auction Resumed' : 'Live Auction Started',
      message: `${tournament.name} auction is now live.`,
    });
  } else if (nextStatus === 'paused') {
    await pushNotification(actor, {
      tournamentId: tournament.id,
      type: 'auction_paused',
      title: 'Auction Paused',
      message: `${tournament.name} auction has been temporarily paused.`,
    });
  } else {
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
    auctionPath,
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
  const path = `auctions/${tournamentId}`;
  try {
    await updateDoc(doc(db, 'auctions', tournamentId), {
      bidIncrement: increment,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Concurrency-safe atomic bid placement using a Firestore transaction.
 * Verifies live auction state, team remaining purse, squad capacity, and increment rules atomically.
 */
export async function placeValidatedBid(
  actor: UserProfile,
  tournament: Tournament,
  team: Team,
  player: Player,
  requestedAmount: number,
  serverOffsetMs: number
): Promise<{ amount: number }> {
  if (firebaseServices.functionsBaseUrl && firebaseServices.auth?.currentUser) {
    const idToken = await firebaseServices.auth.currentUser.getIdToken();
    const res = await fetch(`${firebaseServices.functionsBaseUrl.replace(/\/$/, '')}/placeBid`, {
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
    });
    const data = (await res.json().catch(() => ({}))) as { amount?: number; error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Bid rejected by server.');
    }
    return { amount: data.amount ?? requestedAmount };
  }

  const db = requireDb();

  if (player.registrationStatus !== 'eligible' || player.auctionStatus !== 'live') {
    throw new Error('This player is not currently active for bidding.');
  }
  if (!Number.isFinite(requestedAmount) || requestedAmount < 0) {
    throw new Error('Invalid bid amount.');
  }

  const auctionRef = doc(db, 'auctions', tournament.id);
  const teamRef = doc(db, 'tournaments', tournament.id, 'teams', team.id);
  const bidRef = doc(collection(db, 'tournaments', tournament.id, 'bids'));
  const nowServer = Date.now() + serverOffsetMs;

  try {
    await runTransaction(db, async (tx) => {
      const [auctionSnap, teamSnap] = await Promise.all([tx.get(auctionRef), tx.get(teamRef)]);
      if (!auctionSnap.exists()) {
        throw new Error('Auction node not found.');
      }
      if (!teamSnap.exists()) {
        throw new Error(`${team.name} was not found.`);
      }

      const node = auctionSnap.data() as LiveAuctionNode;
      const latestTeam = teamSnap.data() as Team;

      if (node.status !== 'live') {
        throw new Error('Auction must be LIVE to accept bids.');
      }
      if (node.currentPlayerId !== player.id) {
        throw new Error('Active player changed. Please refresh your selection.');
      }
      if (node.highestBidderTeamId === team.id) {
        throw new Error(`${latestTeam.name} already holds the highest bid.`);
      }
      if (latestTeam.totalPlayers >= latestTeam.maxSquadSize) {
        throw new Error(`${latestTeam.name} has already reached its maximum squad size.`);
      }
      if (requestedAmount > latestTeam.remainingPurse) {
        throw new Error(`${latestTeam.name} has insufficient remaining purse for this bid.`);
      }

      const hasExistingBid = Boolean(node.highestBidderTeamId);
      const minRequired = hasExistingBid ? node.currentBid + node.bidIncrement : node.basePrice;
      if (requestedAmount < minRequired) {
        throw new Error(`Bid must be at least ${minRequired}.`);
      }

      const previousBidAmount = hasExistingBid ? node.currentBid : 0;

      tx.update(auctionRef, {
        currentBid: requestedAmount,
        highestBidderTeamId: team.id,
        bidCount: (node.bidCount ?? 0) + 1,
        timerEndsAt: nowServer + tournament.rules.resetClockOnBidSeconds * 1000,
        lastEventType: 'bid',
        lastEventMessage: clip(`${latestTeam.name} bid ${requestedAmount}`, 300),
        updatedAt: serverTimestamp(),
        updatedBy: actor.uid,
      });

      tx.set(bidRef, {
        tournamentId: tournament.id,
        playerId: player.id,
        playerName: clip(player.fullName, 140),
        teamId: team.id,
        teamName: clip(latestTeam.name, 120),
        teamShortCode: clip(latestTeam.shortCode, 8),
        amount: requestedAmount,
        previousAmount: previousBidAmount,
        placedByUid: actor.uid,
        placedAt: serverTimestamp(),
        source: 'admin_console',
      });
    });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, `auctions/${tournament.id}`);
    }
    throw err;
  }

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
  const playerRef = doc(db, 'tournaments', tournament.id, 'players', player.id);
  const teamRef = doc(db, 'tournaments', tournament.id, 'teams', team.id);
  const auctionRef = doc(db, 'auctions', tournament.id);
  const historyRef = doc(collection(db, 'tournaments', tournament.id, 'history'));

  try {
    await runTransaction(db, async (tx) => {
      const [teamSnap, playerSnap] = await Promise.all([tx.get(teamRef), tx.get(playerRef)]);
      if (!teamSnap.exists()) {
        throw new Error(`${team.name} not found.`);
      }
      if (!playerSnap.exists()) {
        throw new Error(`${player.fullName} not found.`);
      }

      const latestTeam = teamSnap.data() as Team;
      const latestPlayer = playerSnap.data() as Player;

      if (latestPlayer.auctionStatus === 'sold') {
        throw new Error(`${player.fullName} is already marked sold.`);
      }
      if (finalPrice > latestTeam.remainingPurse) {
        throw new Error(`${latestTeam.name} does not have enough remaining purse.`);
      }
      if (latestTeam.totalPlayers >= latestTeam.maxSquadSize) {
        throw new Error(`${latestTeam.name} squad is already full.`);
      }

      const newSpent = (latestTeam.totalSpent ?? 0) + finalPrice;
      const newRemaining = Math.max(0, (latestTeam.initialPurse ?? 0) - newSpent);

      tx.update(playerRef, {
        auctionStatus: 'sold',
        soldPrice: finalPrice,
        soldToTeamId: team.id,
        soldAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(teamRef, {
        totalSpent: newSpent,
        remainingPurse: newRemaining,
        totalPlayers: (latestTeam.totalPlayers ?? 0) + 1,
        updatedAt: serverTimestamp(),
      });

      tx.update(auctionRef, {
        currentPlayerId: null,
        highestBidderTeamId: null,
        timerEndsAt: null,
        pausedRemainingMs: null,
        lastEventType: 'sold',
        lastEventMessage: clip(`${player.fullName} SOLD to ${latestTeam.name} for ${finalPrice}`, 300),
        lastFinalizedPlayerId: player.id,
        lastFinalizedStatus: 'sold',
        lastFinalizedTeamId: team.id,
        lastFinalizedAmount: finalPrice,
        updatedAt: serverTimestamp(),
        updatedBy: actor.uid,
      });

      tx.set(historyRef, {
        tournamentId: tournament.id,
        playerId: player.id,
        playerName: clip(player.fullName, 140),
        categoryName: player.categoryName,
        role: player.role,
        outcome: 'sold',
        teamId: team.id,
        teamName: clip(latestTeam.name, 120),
        basePrice: player.basePrice,
        finalPrice,
        bidCount,
        finalizedAt: serverTimestamp(),
        finalizedByUid: actor.uid,
      });
    });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, `tournaments/${tournament.id}/players/${player.id}`);
    }
    throw err;
  }

  await writeAuditLog(
    actor,
    'PLAYER_SOLD',
    `tournaments/${tournament.id}/players/${player.id}`,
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
  const playerRef = doc(db, 'tournaments', tournament.id, 'players', player.id);
  const auctionRef = doc(db, 'auctions', tournament.id);
  const historyRef = doc(collection(db, 'tournaments', tournament.id, 'history'));

  try {
    const batch = writeBatch(db);
    batch.update(playerRef, {
      auctionStatus: 'unsold',
      soldPrice: null,
      soldToTeamId: null,
      soldAt: null,
      updatedAt: serverTimestamp(),
    });
    batch.update(auctionRef, {
      currentPlayerId: null,
      highestBidderTeamId: null,
      timerEndsAt: null,
      pausedRemainingMs: null,
      lastEventType: 'unsold',
      lastEventMessage: clip(`${player.fullName} marked UNSOLD`, 300),
      lastFinalizedPlayerId: player.id,
      lastFinalizedStatus: 'unsold',
      lastFinalizedTeamId: null,
      lastFinalizedAmount: null,
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
    batch.set(historyRef, {
      tournamentId: tournament.id,
      playerId: player.id,
      playerName: clip(player.fullName, 140),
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
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `tournaments/${tournament.id}/players/${player.id}`);
  }

  await writeAuditLog(
    actor,
    'PLAYER_UNSOLD',
    `tournaments/${tournament.id}/players/${player.id}`,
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
 * Audited correction workflow: atomically reverts a finalized SOLD or UNSOLD player
 * back to the auction pool and restores the buying team's purse & squad count.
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
  const playerRef = doc(db, 'tournaments', tournamentId, 'players', player.id);
  const auctionRef = doc(db, 'auctions', tournamentId);
  const historyRef = doc(collection(db, 'tournaments', tournamentId, 'history'));
  const cleanReason = clip(reason, 200);

  try {
    await runTransaction(db, async (tx) => {
      const playerSnap = await tx.get(playerRef);
      if (!playerSnap.exists()) {
        throw new Error('Player record not found.');
      }
      const latestPlayer = playerSnap.data() as Player;

      if (
        latestPlayer.auctionStatus === 'sold' &&
        latestPlayer.soldToTeamId &&
        latestPlayer.soldPrice !== null
      ) {
        const teamRef = doc(db, 'tournaments', tournamentId, 'teams', latestPlayer.soldToTeamId);
        const teamSnap = await tx.get(teamRef);
        if (teamSnap.exists()) {
          const team = teamSnap.data() as Team;
          const newSpent = Math.max(0, (team.totalSpent ?? 0) - latestPlayer.soldPrice);
          const newRemaining = Math.max(0, (team.initialPurse ?? 0) - newSpent);
          tx.update(teamRef, {
            totalSpent: newSpent,
            remainingPurse: newRemaining,
            totalPlayers: Math.max(0, (team.totalPlayers ?? 1) - 1),
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(playerRef, {
        auctionStatus: 'pool',
        soldPrice: null,
        soldToTeamId: null,
        soldAt: null,
        updatedAt: serverTimestamp(),
      });

      tx.set(historyRef, {
        tournamentId,
        playerId: player.id,
        playerName: clip(player.fullName, 140),
        categoryName: player.categoryName,
        role: player.role,
        outcome: 'reverted',
        teamId: latestPlayer.soldToTeamId ?? null,
        teamName: null,
        basePrice: player.basePrice,
        finalPrice: latestPlayer.soldPrice ?? null,
        bidCount: 0,
        finalizedAt: serverTimestamp(),
        finalizedByUid: actor.uid,
        note: cleanReason,
      });

      tx.update(auctionRef, {
        lastEventType: 'undo',
        lastEventMessage: clip(`Reverted ${player.fullName} to pool (${cleanReason})`, 300),
        updatedAt: serverTimestamp(),
        updatedBy: actor.uid,
      });
    });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, `tournaments/${tournamentId}/players/${player.id}`);
    }
    throw err;
  }

  await writeAuditLog(
    actor,
    'LOT_REVERT',
    `tournaments/${tournamentId}/players/${player.id}`,
    `Reverted ${player.fullName} (${player.auctionStatus}) — Reason: ${cleanReason}`,
    tournamentId
  );
}

export async function requeueAllUnsold(
  actor: UserProfile,
  tournamentId: string,
  players: Player[]
): Promise<number> {
  const unsold = players.filter(
    (p) => p.auctionStatus === 'unsold' && p.registrationStatus === 'eligible'
  );
  if (unsold.length === 0) return 0;
  const db = requireDb();
  const path = `tournaments/${tournamentId}/players`;
  try {
    for (let i = 0; i < unsold.length; i += MAX_BATCH_OPS) {
      const chunk = unsold.slice(i, i + MAX_BATCH_OPS);
      const batch = writeBatch(db);
      for (const p of chunk) {
        batch.update(doc(db, 'tournaments', tournamentId, 'players', p.id), {
          auctionStatus: 'pool',
          inAuctionPool: true,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
  await writeAuditLog(
    actor,
    'REQUEUE_UNSOLD',
    path,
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
  const sRef = doc(collection(db, 'tournaments', tournamentId, 'sponsors'));
  const path = `tournaments/${tournamentId}/sponsors/${sRef.id}`;
  try {
    await setDoc(sRef, {
      ...sponsor,
      name: clip(sponsor.name, 120),
      tournamentId,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  await writeAuditLog(actor, 'SPONSOR_CREATE', path, `Added sponsor "${sponsor.name}"`, tournamentId);
}

export async function deleteSponsor(
  actor: UserProfile,
  tournamentId: string,
  sponsorId: string,
  name: string
): Promise<void> {
  const db = requireDb();
  const path = `tournaments/${tournamentId}/sponsors/${sponsorId}`;
  try {
    await deleteDoc(doc(db, 'tournaments', tournamentId, 'sponsors', sponsorId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
  await writeAuditLog(actor, 'SPONSOR_DELETE', path, `Removed sponsor "${name}"`, tournamentId);
}

export async function updateBroadcastConfig(
  actor: UserProfile,
  tournamentId: string,
  patch: Partial<Omit<BroadcastConfig, 'tournamentId'>>
): Promise<void> {
  const db = requireDb();
  const path = `broadcast/${tournamentId}`;
  try {
    await setDoc(
      doc(db, 'broadcast', tournamentId),
      {
        ...patch,
        tournamentId,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
  await writeAuditLog(
    actor,
    'BROADCAST_UPDATE',
    path,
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
  const uid = payload.targetUid.trim();
  const path = `roles/${uid}`;
  try {
    await setDoc(doc(db, 'roles', uid), {
      role: payload.role,
      email: clip(payload.email, 320),
      displayName: clip(payload.displayName, 160),
      status: payload.status,
      assignedTeamId: payload.assignedTeamId || null,
      assignedTournamentId: payload.assignedTournamentId || null,
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
  await writeAuditLog(
    actor,
    'ROLE_ASSIGN',
    path,
    `Assigned role ${payload.role} (${payload.status}) to ${payload.email || uid}`,
    payload.assignedTournamentId
  );
}

export async function updateAppSettings(
  actor: UserProfile,
  patch: Partial<AppSettings>
): Promise<void> {
  const db = requireDb();
  const path = 'settings/app';
  try {
    await setDoc(
      doc(db, 'settings', 'app'),
      {
        ...patch,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
  await writeAuditLog(actor, 'SETTINGS_UPDATE', path, 'Updated platform settings', null);
}

export async function fetchTournamentBackup(
  tournamentId: string
): Promise<Record<string, unknown>> {
  const db = requireDb();
  try {
    const [tournament, auction, players, teams, categories, bids, history, sponsors, broadcast] =
      await Promise.all([
        getDoc(doc(db, 'tournaments', tournamentId)),
        getDoc(doc(db, 'auctions', tournamentId)),
        getDocs(query(collection(db, 'tournaments', tournamentId, 'players'), limit(500))),
        getDocs(query(collection(db, 'tournaments', tournamentId, 'teams'), limit(100))),
        getDocs(query(collection(db, 'tournaments', tournamentId, 'categories'), limit(50))),
        getDocs(query(collection(db, 'tournaments', tournamentId, 'bids'), limit(500))),
        getDocs(query(collection(db, 'tournaments', tournamentId, 'history'), limit(500))),
        getDocs(query(collection(db, 'tournaments', tournamentId, 'sponsors'), limit(100))),
        getDoc(doc(db, 'broadcast', tournamentId)),
      ]);

    return {
      exportedAt: new Date().toISOString(),
      schemaVersion: '2.0.0-firestore',
      projectId: firebaseServices.projectId,
      tournamentId,
      tournament: tournament.exists() ? normalizeValue(tournament.data()) : null,
      auction: auction.exists() ? normalizeValue(auction.data()) : null,
      categories: categories.docs.map((d) => ({ id: d.id, ...(normalizeValue(d.data()) as object) })),
      teams: teams.docs.map((d) => ({ id: d.id, ...(normalizeValue(d.data()) as object) })),
      players: players.docs.map((d) => ({ id: d.id, ...(normalizeValue(d.data()) as object) })),
      bids: bids.docs.map((d) => ({ id: d.id, ...(normalizeValue(d.data()) as object) })),
      auctionHistory: history.docs.map((d) => ({ id: d.id, ...(normalizeValue(d.data()) as object) })),
      sponsors: sponsors.docs.map((d) => ({ id: d.id, ...(normalizeValue(d.data()) as object) })),
      broadcast: broadcast.exists() ? normalizeValue(broadcast.data()) : null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `tournaments/${tournamentId}`);
  }
}
