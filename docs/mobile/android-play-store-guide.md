# ORBIT — Android App & Google Play Store Publishing Guide

ORBIT is engineered to work on Android in **three progressive stages** without duplicating your codebase or filling up your local Ubuntu disk with Android Studio:

1. **Instant Android App Install (Zero Play Store wait — works today):** Installable Android WebAPK via Chrome/Edge/Brave (`manifest.webmanifest` with `192×192` + `512×512` raster & maskable PNG icons, home-screen shortcuts, standalone display, and static-only Service Worker).
2. **Direct Downloadable `.apk` (for sideloading & personal testing):** Compiled in the cloud via GitHub Actions (`.github/workflows/android-release.yml`) using Google's official **Trusted Web Activity (TWA / Bubblewrap)**.
3. **Google Play Store `.aab` (Android App Bundle):** Signed production `.aab` ready for Google Play Console upload, backed by ORBIT's live `/.well-known/assetlinks.json` endpoint for borderless full-screen execution (zero Chrome URL bar).

---

## Step 1 — Deploy ORBIT to HTTPS (Vercel Recommended)

Android Chrome WebAPK installation and Google Play TWA both require an **HTTPS** production URL (e.g. `https://orbit.yourdomain.com` or `https://your-orbit.vercel.app`).

1. Push your latest `main` branch to GitHub.
2. Import the GitHub repo in **Vercel** (`Region: Mumbai / bom1` to co-locate with Supabase `ap-south-1`).
3. Copy your `.env.local` values into Vercel Project Settings → Environment Variables, setting:
   ```env
   NEXT_PUBLIC_SITE_URL=https://YOUR_DEPLOYED_DOMAIN
   ANDROID_APP_PACKAGE_NAME=com.orbitpos.app
   ```
4. Add `https://YOUR_DEPLOYED_DOMAIN/auth/callback` and `https://YOUR_DEPLOYED_DOMAIN/auth/confirm` to Supabase Dashboard → Authentication → URL Configuration → Redirect URLs.

---

## Step 2 — Install on Your Android Phone Immediately (10 Seconds)

1. Open `https://YOUR_DEPLOYED_DOMAIN/download` in **Google Chrome** on your Android phone.
2. Tap **Install ORBIT App** (or Chrome `⋮` menu → **Install app**).
3. Android automatically generates a lightweight **WebAPK** with:
   - Your ORBIT adaptive glassmorphism app icon in your Android App Drawer & Home Screen.
   - Full-screen standalone mode (no browser address bar).
   - Long-press home-screen shortcuts (**Home**, **Finance**, **Planner**, **ORBIT AI**).
   - Offline Quick-Add Tasks & Notes outbox when your network drops.

---

## Step 3 — Generate a Downloadable `.apk` and Play Store `.aab` (Cloud Build — Zero Local Disk Used)

Because your Ubuntu machine has limited ext4 storage, ORBIT includes a ready-to-run **GitHub Actions cloud workflow** (`.github/workflows/android-release.yml`) that uses GitHub's pre-installed JDK 17 + Android SDK to compile both `.apk` and `.aab` in ~3 minutes.

### Option A — Quick Test `.apk` (No Secrets Needed)
1. Go to your GitHub repo → **Actions** tab → **Build Android APK & Play Store AAB (TWA)**.
2. Click **Run workflow** and enter:
   - **host:** `your-orbit.vercel.app` (no `https://`)
   - **package_id:** `com.orbitpos.app` (or your own reverse-domain ID)
   - **version_name:** `1.0.0`
   - **version_code:** `1`
3. When finished, open the run summary:
   - Download the artifact ZIP containing **`orbit-android.apk`** (transfer to your phone and install!) and **`orbit-playstore.aab`**.
   - Copy the printed **SHA-256 fingerprint** into Vercel → `ANDROID_SHA256_CERT_FINGERPRINTS` and redeploy so the Chrome bar disappears!

### Option B — Permanent Production Signing Key (Required Before Google Play Upload)

Before uploading to Google Play, generate **one permanent upload keystore** and keep a safe offline backup (if lost, you must request a key reset in Play Console):

```bash
keytool -genkeypair -v \
  -keystore orbit-upload.keystore \
  -alias orbit \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=ORBIT, OU=Mobile, O=ORBIT, L=India, S=India, C=IN"

# Base64-encode for GitHub Actions secret (copy output)
base64 -w 0 orbit-upload.keystore
```

Add these four secrets in **GitHub Repo → Settings → Secrets and variables → Actions**:
- `ANDROID_KEYSTORE_BASE64` — single-line base64 string from above
- `ANDROID_KEYSTORE_PASSWORD` — your keystore password
- `ANDROID_KEY_ALIAS` — `orbit`
- `ANDROID_KEY_PASSWORD` — your key password

Then run the **Build Android APK & Play Store AAB (TWA)** workflow again — it will produce a permanently signed **`orbit-playstore.aab`** and **`orbit-android.apk`**.

*(Optional)* Upload `orbit-android.apk` to a GitHub Release and set `NEXT_PUBLIC_ANDROID_APK_URL=https://github.com/<user>/<repo>/releases/latest/download/orbit-android.apk` in Vercel so the `/download` page shows a direct **Download Signed APK** button!

---

## Step 4 — Publish to Google Play Store

1. **Create a Google Play Console Developer account** ($25 one-time fee at [play.google.com/console](https://play.google.com/console)).
2. **Create App:**
   - App name: `ORBIT — Personal Operating System`
   - Default language: English (India) or English (United States)
   - Category: Productivity
3. **Configure Mandatory Play Store Compliance URLs (Already Built in ORBIT!):**
   - **Privacy Policy URL:** `https://YOUR_DEPLOYED_DOMAIN/privacy`
   - **Account Deletion URL (mandatory since 2024):** `https://YOUR_DEPLOYED_DOMAIN/settings/data`
   - **Support / Contact URL:** `https://YOUR_DEPLOYED_DOMAIN/contact`
4. **Upload `orbit-playstore.aab`:**
   - Go to **Testing → Closed testing** (Google Play requires personal developer accounts created after Nov 2023 to run a 14-day closed test with ≥ 12 opted-in testers before Production access).
   - Upload `orbit-playstore.aab` and let **Google Play App Signing** manage your final distribution key.
5. **Enable Borderless Full-Screen Mode (Digital Asset Links):**
   - In Play Console → **Setup → App signing**, copy the **App signing key certificate → SHA-256 certificate fingerprint**.
   - In Vercel → Environment Variables, set:
     ```env
     ANDROID_APP_PACKAGE_NAME=com.orbitpos.app
     ANDROID_SHA256_CERT_FINGERPRINTS=<PLAY_APP_SIGNING_SHA256>,<UPLOAD_KEY_SHA256>
     ```
   - Redeploy Vercel and verify `https://YOUR_DEPLOYED_DOMAIN/.well-known/assetlinks.json` returns your package name and both SHA-256 fingerprints.
6. **Important Play Store Monetization Policy Note (Before Enabling Paid Tiers inside Android):**
   - During **R1 Private Beta (Free)**, no in-app purchases exist — Play Store review is straightforward.
   - Before enabling **R2 Paid Subscriptions** inside the Play Store Android app, Google Play Payments Policy requires digital SaaS subscriptions purchased *inside* the Android app to use **Google Play Billing** (or User Choice Billing in India where eligible), OR keep the Play Store build free/cross-platform companion without external checkout buttons until Google Play Billing is wired into `internal_apply_billing_event()`.
