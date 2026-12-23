# Help Content Seed & UX Microcopy

---

## 1. Contextual Page Subtitles

| Route | Subtitle |
| :--- | :--- |
| `/` | Live overview of your scheduled videos, engagement growth, monetization health, and connected channels. |
| `/queue` | Plan, edit, and schedule videos to publish automatically across TikTok, YouTube, Instagram, Facebook Pages, and X. |
| `/moderation` | Create automatic keyword replies so your comments stay answered without duplicates or spam. |
| `/channels` | Connect your social media accounts here using OAuth—no code edits or server restarts required. |
| `/settings` | Manage Postiz and Telegram keys, check service health, replay guides, or activate the Kill Switch. |

---

## 2. Guided Walkthroughs (`<GuideTour />`)

### `tour_dashboard` — Welcome to Social Ops (`/`)
1. **Check Your Live Status:** The top bar shows your system health and the emergency Kill Switch. Green means everything is running normally.
2. **Connect Accounts First:** Head to Channels to paste your app keys and link TikTok, YouTube, Instagram, Facebook Pages, or X in one click.
3. **Need a Hand Anytime?** Click `[ ? HELP ]` in the top bar (or press `?`) to search quick step-by-step guides.

### `tour_channels` — Connecting Social Accounts (`/channels`)
1. **Copy Your Callback URL:** Each platform card shows the exact callback URL to paste into its developer portal. (Facebook Pages and Instagram share the same Meta app!)
2. **Save App Credentials:** Paste your Client ID and Secret, then click Save. They are encrypted in PostgreSQL immediately.
3. **Sign In & Verify:** Click Connect Account to approve access. Watch for green `CONNECTED` badges and full scope pills.

### `tour_moderation` — Setting Up Keyword Replies (`/moderation`)
1. **`EXACT` vs `WORD_BOUNDARY`:** Use `EXACT` when the entire comment must match the word. Use `WORD_BOUNDARY` to match the word anywhere in a sentence.
2. **Zero Duplicate Replies:** Every replied comment ID is logged in `processed_comments` so the bot never answers the same comment twice.

---

## 3. Searchable Help Center Articles (`<HelpSearchModal />`)

### How to connect TikTok, YouTube, Instagram, Facebook Pages, or X
- **Category:** Channels
- **Summary:** Add your OAuth keys directly in the UI without touching `.env` or restarting containers.
- **Steps:**
  1. Open **Channels** from the navigation menu.
  2. Select a platform card and click **Configure App**.
  3. Copy the **Callback URL** shown in the modal and paste it into that platform's developer portal.
  4. Paste your **Client ID** and **Client Secret**, click **Save**, then **Test Connection**. *(Tip: For Facebook Pages, you can reuse your Instagram Meta App ID and Secret—just make sure your Meta App is set to **Live** mode.)*
  5. Click **Connect Account** to sign in and grant publishing, comment, and analytics permissions.

### How to schedule a video across platforms
- **Category:** Queue
- **Summary:** Drop a secure HTTPS video link, write your caption, and pick your publish time.
- **Steps:**
  1. Go to **Queue** and click **Deploy Job**.
  2. Paste a public HTTPS video URL (private/internal IPs are blocked for security).
  3. Select target platforms, enter your caption, and pick a date/time.
  4. Set status to `SCHEDULED`. `n8n` automatically publishes it within 10 minutes of the scheduled time.

### When and how to use the Kill Switch
- **Category:** Security
- **Summary:** Stop automation or lock down the entire stack during suspected attacks, leaks, or malware.
- **Steps:**
  1. Use `CONTAINMENT` to pause outgoing publishing and moderation while keeping read-only dashboards online.
  2. Use `LOCKDOWN` to stop `n8n` and `postiz` immediately, log out all users, and fire incident alerts.
  3. Click `[ KILL SWITCH ]` in the top bar (or run `scripts/kill-switch.sh` with your break-glass token).
  4. Returning to `NOMINAL` always requires explicit admin sign-in and a logged reason note.

### Understanding monetization status badges
- **Category:** Analytics
- **Summary:** What `ELIGIBLE`, `LIMITED`, `INELIGIBLE`, and `N_A` mean in your analytics.
- **Steps:**
  1. **`ELIGIBLE` (Green):** YouTube reports the video is fully monetizable.
  2. **`LIMITED` (Amber):** Limited ads—`n8n` sends a Telegram alert if configured.
  3. **`INELIGIBLE` (Red):** Not eligible for monetization.
  4. **`N_A`:** Instagram, Facebook Pages, TikTok, and X do not expose creator monetization status via public APIs.
