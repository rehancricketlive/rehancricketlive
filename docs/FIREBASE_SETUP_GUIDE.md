# Firebase Manual Setup Guide — `rehan-cricket-live`

This guide wires **REHAN CRICKET LIVE** to your existing Firebase project without creating a new project or overwriting existing production data automatically.

- **Project ID**: `rehan-cricket-live`
- **Realtime Database URL**: `https://rehan-cricket-live-default-rtdb.asia-southeast1.firebasedatabase.app`
- **Region**: `asia-southeast1` (Singapore)

---

## Step 1: Collect the 6 Web App Environment Variables

1. Open [Firebase Console](https://console.firebase.google.com/project/rehan-cricket-live/settings/general).
2. Scroll to **Your apps**. Select your Web app (or click **Add app → Web** inside `rehan-cricket-live`).
3. Copy these values into:
   - Local `.env` (copied from `.env.example`, never committed to GitHub)
   - AI Studio **Settings → Secrets**
   - GitHub **Repository Settings → Secrets and variables → Actions**

| Variable | Description |
|---|---|
| `VITE_FIREBASE_API_KEY` | Web API key from `firebaseConfig.apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `rehan-cricket-live.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | `rehan-cricket-live` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `rehan-cricket-live.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Numeric sender ID from `firebaseConfig` |
| `VITE_FIREBASE_APP_ID` | Web App ID (`1:...:web:...`) |
| `VITE_FIREBASE_DATABASE_URL` | `https://rehan-cricket-live-default-rtdb.asia-southeast1.firebasedatabase.app` |

---

## Step 2: Enable Authentication Providers

Go to **Authentication → Sign-in method** in Firebase Console:

1. **Email/Password** → Enable.
2. **Google** → Enable (select support email).
3. **Phone (SMS OTP)** → Enable (add test numbers if testing locally).
4. Under **Authentication → Settings → Authorized domains**, add:
   - `rehancricketlive.github.io`
   - Your AI Studio preview host (e.g. `*.run.app`)
   - `localhost`

---

## Step 3: Backup Existing Database Before Deploying Rules

> **IMPORTANT**: Never delete or overwrite existing Firebase data without exporting a backup first.

1. Open **Realtime Database → Data** in Firebase Console.
2. Click the overflow menu (`⋮`) → **Export JSON** and store the backup safely.
3. Inspect existing root nodes. Our schema uses top-level keys documented in `docs/DATABASE_SCHEMA.md`.

---

## Step 4: Deploy Security Rules (After Review)

Install the Firebase CLI locally and authenticate:

```bash
npm install -g firebase-tools
firebase login
firebase use rehan-cricket-live
```

Deploy Realtime Database and Storage rules:

```bash
firebase deploy --only database,storage
```

---

## Step 5: Deploy Cloud Functions (Trusted Bidding, Bootstrap & WhatsApp OTP)

1. Copy `functions/.env.example` to `functions/.env` and fill in:
   - `BOOTSTRAP_SECRET` (strong random passphrase used once to claim initial Super Admin)
   - `ALLOWED_ORIGINS` (comma-separated origins, e.g. `https://rehancricketlive.github.io,http://localhost:3000`)
   - Optional WhatsApp OTP values from Meta Developer Console:
     - `WHATSAPP_ACCESS_TOKEN`
     - `WHATSAPP_PHONE_NUMBER_ID`
     - `WHATSAPP_TEMPLATE_NAME` (approved Authentication OTP template with 1 body parameter)
     - `OTP_HASH_PEPPER` (random 32+ char string)
2. Install dependencies & deploy:

```bash
cd functions
npm install
npm run build
firebase deploy --only functions
```

3. Set `VITE_FUNCTIONS_BASE_URL=https://asia-southeast1-rehan-cricket-live.cloudfunctions.net` in `.env` and GitHub Secrets.

---

## Step 6: Safe Initial Super Admin Bootstrap

1. Sign in to `/admin` using your email, Google, or phone number.
2. Copy your displayed **Firebase UID**.
3. **Option A (via Cloud Functions)**: Enter your `BOOTSTRAP_SECRET` in the inline First-Time Super Admin Bootstrap form on `/admin`. This locks permanently once one Super Admin exists.
4. **Option B (direct Console)**: In Firebase Realtime Database, manually create:

```json
"roles": {
  "<YOUR_FIREBASE_UID>": {
    "role": "super_admin",
    "email": "rehanakhtar0746@gmail.com",
    "displayName": "Super Admin",
    "status": "active"
  }
}
```

Then click **Re-check Role** on `/admin`.
