# REHAN CRICKET LIVE

Production-oriented **Cricket Auction Management Platform** with multi-tournament operations, real-time Firebase Realtime Database synchronization, role-based authentication, public live pages, OBS/PRISM broadcast studio & overlays, GitHub Pages deployment, and Capacitor Android APK packaging.

- **Repository**: `rehancricketlive/rehancricketlive`
- **Firebase Project ID**: `rehan-cricket-live`
- **Realtime Database**: `https://rehan-cricket-live-default-rtdb.asia-southeast1.firebasedatabase.app` (`asia-southeast1`)
- **Android Application ID**: `com.rehancricketlive.auction`

## Application Routes (HashRouter — GitHub Pages & Android compatible)

| Route | Access | Description |
|---|---|---|
| `/#/live` | Public (Read-only) | Live auction stage, server-synced countdown, team purses, live bid feed, full-screen mode |
| `/#/teams` | Public (Read-only) | Franchise purse standings, squad rosters, category stats, searchable player directory & profiles |
| `/#/admin` | Private (RBAC) | Multi-tournament Admin Dashboard (15 modules: overview, tournaments, live ops, players, teams, categories, bids, purses, sponsors, notifications, reports, admins, audit logs, settings, backup) |
| `/#/broadcast` | Private (Admin) | Broadcast Control Studio with 8 scenes, 4 themes, editable lower thirds, sponsor banners & OBS URL builder |
| `/#/overlay` | Public (Read-only) | Clean 16:9 OBS/PRISM browser source overlay synced in real time via RTDB |

## Quick Local Setup

```bash
npm install
cp .env.example .env
# Fill in your 6 VITE_FIREBASE_* values from Firebase Console (rehan-cricket-live)
npm run dev
```

For full Firebase Auth, Realtime Database rules, Storage rules, Cloud Functions (atomic bidding + WhatsApp Business Cloud API OTP), and Super Admin bootstrap instructions, read **[docs/FIREBASE_SETUP_GUIDE.md](docs/FIREBASE_SETUP_GUIDE.md)**.

## Build & Type Check

```bash
npm run lint   # TypeScript strict check (tsc --noEmit)
npm run build  # Production bundle in dist/
```

## GitHub Actions Automation

1. **GitHub Pages** (`.github/workflows/deploy-pages.yml`): Automatically builds and deploys `dist/` on pushes to `main`. Add your `VITE_FIREBASE_*` secrets under **Settings → Secrets and variables → Actions** and set **Settings → Pages → Source** to **GitHub Actions**.
2. **Android Debug APK** (`.github/workflows/build-android-apk.yml`): Builds `android/app/build/outputs/apk/debug/app-debug.apk` using Capacitor and uploads downloadable artifact **`REHAN-CRICKET-LIVE-APK`**.

## GitHub Commit & Push Workflow

```bash
git status
git add .
git commit -m "Implement REHAN CRICKET LIVE full platform"
git push origin main
```

> Never commit `.env` or `functions/.env` to GitHub.
