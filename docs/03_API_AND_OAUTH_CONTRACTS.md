# API & OAUTH CONTRACTS

## 1. Postiz Internal Bridge (`${POSTIZ_API_URL}`)
Default internal URL: `http://postiz:4200/api/public/v1`
Auth header: `Authorization: <POSTIZ_API_KEY>` (fetched from `provider_configs` if set, else bootstrap `.env`).
- **Upload media:** `POST /upload` (`multipart/form-data`, field `file`) -> returns `{ id, path }`
- **Create / Schedule post:** `POST /posts` (JSON with upload `id`/`path`, caption, schedule timestamp, target integration IDs; Facebook Pages use `"__type": "facebook"`)
- **Analytics:** `GET /analytics/...`

*(Verify exact field names against your deployed Postiz version during Phase 4/5 smoke tests.)*

## 2. Dynamic OAuth Callback URLs (Command Center)
All callbacks terminate on `command-center` with Redis-backed CSRF `state` (+ PKCE where supported):
- **TikTok:** `https://ops.${DOMAIN}/api/oauth/tiktok/callback`
- **YouTube:** `https://ops.${DOMAIN}/api/oauth/youtube/callback`
- **Instagram:** `https://ops.${DOMAIN}/api/oauth/instagram/callback`
- **Facebook Pages:** `https://ops.${DOMAIN}/api/oauth/facebook/callback`
- **X (Twitter):** `https://ops.${DOMAIN}/api/oauth/x/callback`

*(Note: Facebook Pages and Instagram can reuse the same Meta Developer App credentials. Keep the Meta app in **Live** mode so published posts are public.)*

## 3. Target OAuth Scopes by Platform
| Platform | Minimum Required Scopes | Notes |
| :--- | :--- | :--- |
| **YouTube** | `https://www.googleapis.com/auth/youtube.upload`, `youtube.readonly`, `youtube.force-ssl` | Required for video publishing, `commentThreads.list`/reply, and `videos.list` monetization details |
| **Instagram** | `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments`, `instagram_manage_insights`, `pages_show_list` | Requires Business/Creator IG account linked to a Facebook Page |
| **Facebook Pages** | `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `pages_manage_engagement`, `read_insights`, `business_management` | Supports **Pages only** (not personal profiles). Connected user needs `CREATE_CONTENT` & `MODERATE` Page tasks. Use Page access token for `/{object-id}/comments` |
| **TikTok** | `user.info.basic`, `video.upload`, `video.publish`, `video.list` | Enable Login Kit + Content Posting API in TikTok Developer Portal |
| **X (Twitter)** | `tweet.read`, `tweet.write`, `users.read`, `offline.access` | PKCE required; use `offline.access` for refresh tokens |

## 4. Security API Endpoints
- `GET /api/security/kill-switch` — returns current `security_state` (authenticated admin or break-glass token)
- `POST /api/security/kill-switch` — body: `{ mode: 'NOMINAL' | 'CONTAINMENT' | 'LOCKDOWN', reason: string, confirmPhrase: string }` — accepts either valid admin session OR `Authorization: Bearer ${KILL_SWITCH_BREAKGLASS_TOKEN}`
- `GET /api/security/audit-log` — paginated read-only view of `security_audit_log` (admin session only)
