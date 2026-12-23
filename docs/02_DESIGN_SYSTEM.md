# DESIGN SYSTEM: SOPHISTICATED CYBERPUNK UI

## 1. Visual Direction
- Dark-only, high-contrast **sophisticated cyberpunk** aesthetic.
- Sharp or slightly clipped corners (`rounded-none` / `rounded-sm`), subtle CSS dot/grid & faint scanline backdrop overlays, crisp 1px hairlines, and restrained neon-wine glow accents.
- No bubbly SaaS cards, no light mode, no pastel gradients.

## 2. Color Tokens (Tailwind)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `bg-obsidian` | `#09090B` | Primary viewport canvas |
| `bg-tactical` | `#121215` | Cards, sidebars, modals (with optional `bg-tactical/85 backdrop-blur-md`) |
| `bg-elevated` | `#1C1C21` | Inputs, hover states, code blocks |
| `border-grid` | `#27272A` | 1px hairline structural dividers |
| `accent-wine` | `#7F1D1D` | Primary CTAs, active tabs, glowing top modal bar, Kill Switch button |
| `accent-wine-hover` | `#991B1B` | Hover state for wine controls |
| `text-primary` | `#F4F4F5` | Headers, primary telemetry values |
| `text-muted` | `#A1A1AA` | Plain-English subtitles, labels, timestamps |
| `status-nominal` | `#10B981` | `CONNECTED`, `ELIGIBLE`, `ONLINE`, `NOMINAL` |
| `status-warning` | `#F59E0B` | `SCHEDULED`, `LIMITED`, `EXPIRED`, `CONTAINMENT` |

Glow utility: `shadow-[0_0_15px_rgba(127,29,29,0.35)]` (wine), `shadow-[0_0_12px_rgba(16,185,129,0.25)]` (nominal).

## 3. Typography
- UI & Subtitles: `Inter` or `Geist Sans`
- Telemetry / IDs / Timestamps / Badges: `JetBrains Mono` (`font-mono uppercase tracking-wider text-xs`)
- Page Headings: Crisp sans header + plain-English `text-muted` subtitle directly underneath + subtle `"How this works"` chip.

## 4. Mandatory Reusable Components
1. **`<TacticalModal />`**: `bg-black/80` backdrop blur, `1px` `#27272A` border, glowing `#7F1D1D` top accent bar, `Escape` key close.
2. **`<ConfirmDialog />`**: Required before deleting `keyword_rules`, purging queue items, disconnecting social channels, clearing provider secrets, revoking sessions, or toggling the Kill Switch.
3. **`<ToastProvider />`**: Bottom-right stacked cyberpunk alerts with draining wine progress bar, 4s auto-dismiss. Prefixes: `[SYS_OK]`, `[AUTH_ERR]`, `[QUEUE_DEPLOYED]`, `[CHANNEL_LINKED]`, `[KILL_SWITCH]`.
4. **`<GuideTour />`**: Friendly inline SVG-illustrated step-by-step walkthrough card/modal with **`Skip`**, **`Back`**, **`Next / Continue`**, and **`Do not show again`** (persisted to `user_preferences.dismissed_guides` with `localStorage` fallback).
5. **`<HelpButton />` + `<HelpSearchModal />`**: Persistent `[ ? HELP ]` button in top bar (shortcut `?` / `Cmd+K` when not typing). Fast fuzzy search across `04_HELP_CONTENT_SEED.json` articles with copyable callback URLs and a `"Replay Page Tour"` action.
6. **`<KillSwitchBanner />` + `<KillSwitchModal />`**: Persistent wine/red `[ KILL SWITCH ]` button in the top bar; full-width alert banner whenever `security_state.mode !== 'NOMINAL'`. Activation requires `<ConfirmDialog />` + typed confirmation (`CONTAINMENT` or `LOCKDOWN`).
