import * as crypto from 'node:crypto';
import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';
import type { Request, Response } from 'firebase-functions/v2/https';

const DATABASE_URL =
  process.env.FIREBASE_DATABASE_URL?.trim() ||
  'https://rehan-cricket-live-default-rtdb.asia-southeast1.firebasedatabase.app';

admin.initializeApp({
  databaseURL: DATABASE_URL,
});

const db = admin.database();
const REGION = 'asia-southeast1';
const VALID_ROLES = new Set(['super_admin', 'auction_admin', 'team_manager', 'viewer']);
const VALID_STATUSES = new Set(['active', 'suspended', 'pending']);

function applyCors(req: Request, res: Response): boolean {
  const allowedRaw =
    process.env.ALLOWED_ORIGINS || 'https://rehancricketlive.github.io,http://localhost:3000';
  const allowlist = new Set(
    allowedRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const origin = req.headers.origin;
  if (origin && allowlist.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return true;
  }
  return false;
}

async function verifyBearerToken(req: Request): Promise<admin.auth.DecodedIdToken> {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    throw new Error('Missing Authorization Bearer token.');
  }
  const token = header.slice('Bearer '.length).trim();
  return admin.auth().verifyIdToken(token, true);
}

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getRequiredOtpPepper(): string | null {
  const pepper = process.env.OTP_HASH_PEPPER?.trim();
  return pepper && pepper.length >= 16 ? pepper : null;
}

function hashOtp(pepper: string, phone: string, code: string): string {
  return crypto.createHash('sha256').update(`${pepper}:${phone}:${code}`).digest('hex');
}

/**
 * One-time safe Super Admin bootstrap.
 * Uses an atomic RTDB transaction lock so concurrent requests cannot both claim Super Admin.
 */
export const bootstrapSuperAdmin = onRequest({ region: REGION }, async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const expectedSecret = process.env.BOOTSTRAP_SECRET?.trim();
    if (!expectedSecret) {
      res.status(503).json({ error: 'BOOTSTRAP_SECRET is not configured on the server.' });
      return;
    }

    const decoded = await verifyBearerToken(req);
    const supplied = String(req.body?.setupSecret || '').trim();
    if (!supplied || !timingSafeEquals(supplied, expectedSecret)) {
      res.status(403).json({ error: 'Invalid bootstrap secret.' });
      return;
    }

    const lockTx = await db.ref('system/bootstrapCompleted').transaction((current) => {
      if (current === true) {
        return; // Abort — already bootstrapped
      }
      return true;
    });

    if (!lockTx.committed) {
      res.status(409).json({ error: 'Super Admin bootstrap has already been completed.' });
      return;
    }

    const rolesSnap = await db.ref('roles').get();
    if (rolesSnap.exists()) {
      const rolesObj = rolesSnap.val() as Record<string, { role?: string }>;
      const hasSuperAdmin = Object.values(rolesObj).some((r) => r?.role === 'super_admin');
      if (hasSuperAdmin) {
        res.status(409).json({ error: 'Super Admin already exists. Bootstrap is locked.' });
        return;
      }
    }

    await admin.auth().setCustomUserClaims(decoded.uid, { role: 'super_admin', status: 'active' });
    await db.ref(`roles/${decoded.uid}`).set({
      role: 'super_admin',
      email: decoded.email || null,
      displayName: decoded.name || decoded.email || decoded.uid,
      status: 'active',
      updatedAt: admin.database.ServerValue.TIMESTAMP,
      updatedBy: 'bootstrap',
    });
    await db.ref('auditLogs').push({
      actorUid: decoded.uid,
      actorEmail: decoded.email || decoded.uid,
      actorRole: 'super_admin',
      action: 'BOOTSTRAP_SUPER_ADMIN',
      targetPath: `roles/${decoded.uid}`,
      tournamentId: null,
      summary: 'Claimed initial Super Admin role via bootstrap endpoint',
      timestamp: admin.database.ServerValue.TIMESTAMP,
    });

    res.json({ ok: true, message: 'Super Admin role granted and custom claim applied.' });
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Unauthorized.' });
  }
});

/**
 * Super Admin endpoint to assign user roles & sync Firebase Auth custom claims.
 * Verifies active status, blocks self-role changes, revokes tokens on suspension, and logs audit events.
 */
export const setUserRole = onRequest({ region: REGION }, async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const caller = await verifyBearerToken(req);
    const callerRoleSnap = await db.ref(`roles/${caller.uid}`).get();
    const callerRecord = callerRoleSnap.val() as { role?: string; status?: string } | null;
    if (callerRecord?.role !== 'super_admin' || callerRecord?.status !== 'active') {
      res.status(403).json({ error: 'Active Super Admin privilege required.' });
      return;
    }

    const targetUid = String(req.body?.targetUid || '').trim();
    const role = String(req.body?.role || '').trim();
    const rawStatus = String(req.body?.status || 'active').trim();
    const status = VALID_STATUSES.has(rawStatus) ? rawStatus : null;

    if (!targetUid || !VALID_ROLES.has(role) || !status) {
      res.status(400).json({ error: 'Valid targetUid, role, and status are required.' });
      return;
    }

    if (targetUid === caller.uid) {
      res.status(400).json({ error: 'Users cannot modify or suspend their own role.' });
      return;
    }

    const effectiveClaimRole = status === 'active' ? role : 'viewer';
    await admin.auth().setCustomUserClaims(targetUid, { role: effectiveClaimRole, status });

    if (status !== 'active') {
      await admin.auth().revokeRefreshTokens(targetUid);
    }

    await db.ref(`roles/${targetUid}`).set({
      role,
      status,
      email: req.body?.email || null,
      displayName: req.body?.displayName || null,
      assignedTeamId: req.body?.assignedTeamId || null,
      assignedTournamentId: req.body?.assignedTournamentId || null,
      updatedAt: admin.database.ServerValue.TIMESTAMP,
      updatedBy: caller.uid,
    });

    await db.ref('auditLogs').push({
      actorUid: caller.uid,
      actorEmail: caller.email || caller.uid,
      actorRole: 'super_admin',
      action: 'SET_USER_ROLE',
      targetPath: `roles/${targetUid}`,
      tournamentId: req.body?.assignedTournamentId || null,
      summary: `Set role=${role}, status=${status} for ${targetUid}`,
      timestamp: admin.database.ServerValue.TIMESTAMP,
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Unauthorized.' });
  }
});

/**
 * Concurrency-safe live bid placement using RTDB transactions.
 * Fails closed if the caller's role record is missing or not active.
 */
export const placeBid = onRequest({ region: REGION }, async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const caller = await verifyBearerToken(req);
    const roleSnap = await db.ref(`roles/${caller.uid}`).get();
    const callerRecord = roleSnap.val() as { role?: string; status?: string } | null;
    const role = callerRecord?.role || 'viewer';
    const status = callerRecord?.status || 'pending';
    if (status !== 'active' || (role !== 'super_admin' && role !== 'auction_admin')) {
      res.status(403).json({ error: 'Only active Auction Admins may place bids.' });
      return;
    }

    const tournamentId = String(req.body?.tournamentId || '').trim();
    const playerId = String(req.body?.playerId || '').trim();
    const teamId = String(req.body?.teamId || '').trim();
    const amount = Number(req.body?.amount);

    if (!tournamentId || !playerId || !teamId || !Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Invalid bid parameters.' });
      return;
    }

    const [tSnap, pSnap, teamSnap] = await Promise.all([
      db.ref(`tournaments/${tournamentId}`).get(),
      db.ref(`players/${tournamentId}/${playerId}`).get(),
      db.ref(`teams/${tournamentId}/${teamId}`).get(),
    ]);

    if (!tSnap.exists() || !pSnap.exists() || !teamSnap.exists()) {
      res.status(404).json({ error: 'Tournament, player, or team not found.' });
      return;
    }

    const tournament = tSnap.val();
    const player = pSnap.val();
    const team = teamSnap.val();

    if (player.registrationStatus !== 'eligible' || player.auctionStatus !== 'live') {
      res.status(409).json({ error: 'Player is not currently eligible and live.' });
      return;
    }
    if (team.totalPlayers >= team.maxSquadSize) {
      res.status(409).json({ error: 'Team squad is already full.' });
      return;
    }
    if (amount > team.remainingPurse) {
      res.status(409).json({ error: 'Team has insufficient remaining purse.' });
      return;
    }

    let rejectReason = '';
    let previousAmount = 0;
    const now = Date.now();
    const resetSec = Number(tournament.rules?.resetClockOnBidSeconds) || 20;

    const tx = await db.ref(`auctions/${tournamentId}`).transaction((current) => {
      if (!current) {
        rejectReason = 'Auction not initialized.';
        return;
      }
      if (current.status !== 'live') {
        rejectReason = 'Auction is not live.';
        return;
      }
      if (current.currentPlayerId !== playerId) {
        rejectReason = 'Active player has changed.';
        return;
      }
      if (current.highestBidderTeamId === teamId) {
        rejectReason = 'Team already holds the highest bid.';
        return;
      }
      const hasLeader = Boolean(current.highestBidderTeamId);
      const minRequired = hasLeader
        ? Number(current.currentBid) + Number(current.bidIncrement)
        : Number(current.basePrice);
      if (amount < minRequired) {
        rejectReason = `Bid must be at least ${minRequired}.`;
        return;
      }
      previousAmount = hasLeader ? Number(current.currentBid) : 0;
      return {
        ...current,
        currentBid: amount,
        highestBidderTeamId: teamId,
        bidCount: (Number(current.bidCount) || 0) + 1,
        timerEndsAt: now + resetSec * 1000,
        lastEventType: 'bid',
        lastEventMessage: `${team.name} bid ${amount}`,
        updatedAt: now,
        updatedBy: caller.uid,
      };
    });

    if (!tx.committed) {
      res.status(409).json({ error: rejectReason || 'Concurrent bid conflict.' });
      return;
    }

    await Promise.all([
      db.ref(`bids/${tournamentId}`).push({
        tournamentId,
        playerId,
        playerName: player.fullName,
        teamId,
        teamName: team.name,
        teamShortCode: team.shortCode,
        amount,
        previousAmount,
        placedByUid: caller.uid,
        placedAt: admin.database.ServerValue.TIMESTAMP,
        source: 'cloud_function',
      }),
      db.ref('auditLogs').push({
        actorUid: caller.uid,
        actorEmail: caller.email || caller.uid,
        actorRole: role,
        action: 'PLACE_BID',
        targetPath: `auctions/${tournamentId}`,
        tournamentId,
        summary: `${team.name} bid ${amount} for ${player.fullName}`,
        timestamp: admin.database.ServerValue.TIMESTAMP,
      }),
    ]);

    res.json({ ok: true, amount });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Bid error.' });
  }
});

/**
 * Sends a 6-digit OTP via Meta WhatsApp Business Cloud API.
 * Enforces 60s resend cooldown, 5/hour rate limit, 5-minute TTL, and required OTP_HASH_PEPPER.
 */
export const requestWhatsAppOtp = onRequest({ region: REGION }, async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME || 'auth_otp_code';
  const templateLang = process.env.WHATSAPP_TEMPLATE_LANG || 'en_US';
  const pepper = getRequiredOtpPepper();

  if (!accessToken || !phoneNumberId || !pepper) {
    res.status(503).json({
      error:
        'WhatsApp Business Cloud API credentials or OTP_HASH_PEPPER are not configured on the server.',
    });
    return;
  }

  const phone = String(req.body?.phoneNumber || '').trim();
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    res.status(400).json({ error: 'Valid E.164 phone number is required.' });
    return;
  }

  const key = Buffer.from(phone).toString('base64url');
  const challengeRef = db.ref(`otpChallenges/${key}`);
  const snap = await challengeRef.get();
  const now = Date.now();
  const prev = snap.val() as {
    lastSentAt?: number;
    hourlyCount?: number;
    windowStart?: number;
  } | null;

  if (prev?.lastSentAt && now - prev.lastSentAt < 60_000) {
    const wait = Math.ceil((60_000 - (now - prev.lastSentAt)) / 1000);
    res.status(429).json({ error: `Please wait ${wait}s before requesting another code.` });
    return;
  }

  const withinHour = prev?.windowStart && now - prev.windowStart < 3_600_000;
  const hourlyCount = withinHour ? (prev?.hourlyCount ?? 0) : 0;
  if (hourlyCount >= 5) {
    res.status(429).json({ error: 'Hourly OTP rate limit reached. Try again later.' });
    return;
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtp(pepper, phone, code);

  const graphRes = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: phone.replace('+', ''),
        type: 'template',
        template: {
          name: templateName,
          language: { code: templateLang },
          components: [
            {
              type: 'body',
              parameters: [{ type: 'text', text: code }],
            },
          ],
        },
      }),
    }
  );

  if (!graphRes.ok) {
    res.status(502).json({ error: 'WhatsApp provider rejected the OTP message request.' });
    return;
  }

  await challengeRef.set({
    phone,
    codeHash,
    expiresAt: now + 300_000,
    attempts: 0,
    lastSentAt: now,
    windowStart: withinHour ? prev?.windowStart : now,
    hourlyCount: hourlyCount + 1,
  });

  res.json({
    ok: true,
    message: 'Verification code sent via WhatsApp. Expires in 5 minutes.',
    cooldownSeconds: 60,
    expiresInSeconds: 300,
  });
});

/**
 * Verifies a WhatsApp OTP code (max 5 attempts, timing-safe hash compare)
 * and issues a Firebase Auth custom token only with active role privileges.
 */
export const verifyWhatsAppOtp = onRequest({ region: REGION }, async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const pepper = getRequiredOtpPepper();
  if (!pepper) {
    res.status(503).json({ error: 'OTP_HASH_PEPPER is not configured on the server.' });
    return;
  }

  const phone = String(req.body?.phoneNumber || '').trim();
  const code = String(req.body?.code || '').trim();
  if (!/^\+[1-9]\d{7,14}$/.test(phone) || !/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Valid phone number and 6-digit code are required.' });
    return;
  }

  const key = Buffer.from(phone).toString('base64url');
  const challengeRef = db.ref(`otpChallenges/${key}`);
  const snap = await challengeRef.get();
  if (!snap.exists()) {
    res.status(400).json({ error: 'No active OTP challenge found.' });
    return;
  }

  const challenge = snap.val() as {
    codeHash: string;
    expiresAt: number;
    attempts: number;
  };

  if (Date.now() > challenge.expiresAt) {
    await challengeRef.remove();
    res.status(400).json({ error: 'Verification code expired. Request a new one.' });
    return;
  }
  if ((challenge.attempts ?? 0) >= 5) {
    await challengeRef.remove();
    res.status(429).json({ error: 'Maximum verification attempts exceeded.' });
    return;
  }

  const candidateHash = hashOtp(pepper, phone, code);
  if (!timingSafeEquals(candidateHash, challenge.codeHash)) {
    await challengeRef.update({ attempts: (challenge.attempts ?? 0) + 1 });
    res.status(401).json({ error: 'Incorrect verification code.' });
    return;
  }

  await challengeRef.remove();

  let userRecord: admin.auth.UserRecord;
  try {
    userRecord = await admin.auth().getUserByPhoneNumber(phone);
  } catch {
    userRecord = await admin.auth().createUser({ phoneNumber: phone });
  }

  const roleSnap = await db.ref(`roles/${userRecord.uid}`).get();
  const roleData = roleSnap.val() as { role?: string; status?: string } | null;
  const isActive = roleData?.status === 'active';
  const effectiveRole =
    isActive && roleData?.role && VALID_ROLES.has(roleData.role) ? roleData.role : 'viewer';
  const effectiveStatus = roleData?.status || 'active';

  const customToken = await admin.auth().createCustomToken(userRecord.uid, {
    role: effectiveRole,
    status: effectiveStatus,
  });

  res.json({ ok: true, customToken });
});
