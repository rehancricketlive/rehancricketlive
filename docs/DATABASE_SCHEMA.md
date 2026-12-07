# Firebase Realtime Database Schema — REHAN CRICKET LIVE

All tournament entities are strictly isolated under `{tournamentId}` keys so modifying one tournament never affects another.

```text
/
├── users/{uid}                         # Self-owned profile metadata (NO role field writable by user)
├── loginActivity/{uid}/{entryId}       # Append-only login history
├── roles/{uid}                         # Trusted RBAC record (super_admin | auction_admin | team_manager | viewer)
├── settings/app                        # Global platform settings & default activeTournamentId
├── tournaments/{tournamentId}          # Tournament profile, status, rules, currency, timers
├── categories/{tournamentId}/{catId}   # Configurable player categories (base price, increment, max/team)
├── teams/{tournamentId}/{teamId}       # Franchises, logos, owner/manager, purse balances, squad count
├── players/{tournamentId}/{playerId}   # Player profiles, Storage photoUrl, stats, eligibility, auction status
├── auctions/{tournamentId}             # Real-time active lot, currentBid, leader, server timerEndsAt
├── bids/{tournamentId}/{bidId}         # Append-only bid timeline (indexed by placedAt, playerId, teamId)
├── auctionHistory/{tournamentId}/{id}  # Finalized sold/unsold/reverted records with audit notes
├── sponsors/{tournamentId}/{sponsorId} # Sponsor banners for public/broadcast display
├── broadcast/{tournamentId}            # Live OBS overlay scene, theme, lower-thirds, sponsor/team spotlight
├── notifications/{notifId}             # Real-time in-app announcements & auction events
├── auditLogs/{logId}                   # Immutable admin action log (Super Admin read-only)
└── otpChallenges/{base64Phone}         # Server-only hashed WhatsApp OTP challenges (client read/write = false)
```

## Public vs. Private Access

- **Public read-only (no login required)**: `tournaments`, `categories`, `teams`, `players`, `auctions`, `bids`, `auctionHistory`, `sponsors`, `broadcast`, `notifications`, `settings/app`.
- **Private authenticated**: `users/{uid}` (self or Super Admin), `loginActivity/{uid}` (self or Super Admin), `roles/{uid}` (self read, Super Admin write), `auditLogs` (Super Admin read, Admin append-only).
- **Server-only (Cloud Functions Admin SDK)**: `otpChallenges`.
