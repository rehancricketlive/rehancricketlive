import * as crypto from 'node:crypto';
import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';
import type { Request, Response } from 'firebase-functions/v2/https';

admin.initializeApp({
  databaseURL: 'https://rehan-cricket-live-default-rtdb.asia-southeast1.firebasedatabase.app',
});

const db = admin.database();
const REGION = 'asia-southeast1';
const VALID_ROLES = new Set(['super_admin', 'auction_admin', 'team_manager', 'viewer']);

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
  return admin.auth().verifyIdToken(token);
}

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const EPHEMERAL_PEPPER = crypto.randomBytes(32).toString('hex');

function hashOtp(phone: string, code: string): string {
  const pepper = process.env.OTP_HASH_PEPPER?.trim() || EPHEMERAL_PEPPER;
  return crypto.createHash('sha256').update(`${pepper}:${phone}:${code}`).digest('hex');
}

/**
 * One-time safe Super Admin bootstrap.
 * Locks permanently as soon as ANY super_admin record exists in /roles.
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

    const rolesSnap = await db.ref('roles').get();
    if (rolesSnap.exists()) {
      const rolesObj = rolesSnap.val() as Record<string, { role?: string }>;
      const hasSuperAdmin = Object.values(rolesObj).some((r) => r?.role === 'super_admin');
      if (hasSuperAdmin) {
        res.status(409).json({ error: 'Super Admin already exists. Bootstrap is locked.' });
        return;
      }
    }

    await admin.auth().setCustomUserClaims(decoded.uid, { role: 'super_admin' });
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
    const callerRole = caller.role || callerRoleSnap.val()?.role;
    if (callerRole !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin privilege required.' });
      return;
    }

    const targetUid = String(req.body?.targetUid || '').trim();
    const role = String(req.body?.role || '').trim();
    const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
    if (!targetUid || !VALID_ROLES.has(role)) {
      res.status(400).json({ error: 'Valid targetUid and role are required.' });
      return;
    }

    await admin.auth().setCustomUserClaims(targetUid, { role });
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

    res.json({ ok: true });
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Unauthorized.' });
  }
});

/**
 * Concurrency-safe live bid placement using RTDB transactions.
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
    const role = caller.role || roleSnap.val()?.role;
    const status = roleSnap.val()?.status || 'active';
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

    await db.ref(`bids/${tournamentId}`).push({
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
    });

    res.json({ ok: true, amount });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Bid error.' });
  }
});

/**
 * Sends a 6-digit OTP via Meta WhatsApp Business Cloud API.
 * Enforces 60s resend cooldown, 5/hour rate limit, and 5-minute TTL.
 */
export const requestWhatsAppOtp = onRequest({ region: REGION }, async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME || 'auth_otp_code';
  const templateLang = process.env.WHATSAPP_TEMPLATE_LANG || 'en_US';

  if (!accessToken || !phoneNumberId) {
    res.status(503).json({
      error:
        'WhatsApp Business Cloud API credentials are not configured on the server.',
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

  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = hashOtp(phone, code);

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
 * and issues a Firebase Auth custom token.
 */
export const verifyWhatsAppOtp = onRequest({ region: REGION }, async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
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

  const candidateHash = hashOtp(phone, code);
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
  const role = roleSnap.val()?.role || 'viewer';
  const customToken = await admin.auth().createCustomToken(userRecord.uid, { role });

  res.json({ ok: true, customToken });
});
