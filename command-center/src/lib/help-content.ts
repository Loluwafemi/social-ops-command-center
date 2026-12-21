export interface PageSubtitleMap {
  [route: string]: string;
}

export const PAGE_SUBTITLES: PageSubtitleMap = {
  "/": "Live overview of your scheduled videos, engagement growth, monetization health, and connected channels.",
  "/queue":
    "Plan, edit, and schedule videos to publish automatically across TikTok, YouTube, Instagram, Facebook Pages, and X.",
  "/moderation":
    "Create automatic keyword replies so your comments stay answered without duplicates or spam.",
  "/channels":
    "Connect your social media accounts here using OAuth—no code edits or server restarts required.",
  "/settings":
    "Manage Postiz and Telegram keys, check service health, replay guides, or activate the Kill Switch.",
};

export interface GuideStep {
  title: string;
  description: string;
  illustration: "status" | "channels" | "help" | "callback" | "encrypt" | "verify" | "match" | "dedup";
}

export interface GuideTourDef {
  id: "tour_dashboard" | "tour_channels" | "tour_moderation";
  route: string;
  title: string;
  steps: GuideStep[];
}

export const GUIDE_TOURS: Record<string, GuideTourDef> = {
  tour_dashboard: {
    id: "tour_dashboard",
    route: "/",
    title: "Welcome to Social Ops",
    steps: [
      {
        title: "Check Your Live Status",
        description:
          "The top bar shows your system health and the emergency Kill Switch. Green means everything is running normally.",
        illustration: "status",
      },
      {
        title: "Connect Accounts First",
        description:
          "Head to Channels to paste your app keys and link TikTok, YouTube, Instagram, Facebook Pages, or X in one click.",
        illustration: "channels",
      },
      {
        title: "Need a Hand Anytime?",
        description:
          "Click [ ? HELP ] in the top bar (or press ?) to search quick step-by-step guides.",
        illustration: "help",
      },
    ],
  },
  tour_channels: {
    id: "tour_channels",
    route: "/channels",
    title: "Connecting Social Accounts",
    steps: [
      {
        title: "Copy Your Callback URL",
        description:
          "Each platform card shows the exact callback URL to paste into its developer portal. (Facebook Pages and Instagram share the same Meta app!)",
        illustration: "callback",
      },
      {
        title: "Save App Credentials",
        description:
          "Paste your Client ID and Secret, then click Save. They are encrypted in PostgreSQL immediately.",
        illustration: "encrypt",
      },
      {
        title: "Sign In & Verify",
        description:
          "Click Connect Account to approve access. Watch for green CONNECTED badges and full scope pills.",
        illustration: "verify",
      },
    ],
  },
  tour_moderation: {
    id: "tour_moderation",
    route: "/moderation",
    title: "Setting Up Keyword Replies",
    steps: [
      {
        title: "EXACT vs WORD_BOUNDARY",
        description:
          "Use EXACT when the entire comment must match the word. Use WORD_BOUNDARY to match the word anywhere in a sentence.",
        illustration: "match",
      },
      {
        title: "Zero Duplicate Replies",
        description:
          "Every replied comment ID is logged in processed_comments so the bot never answers the same comment twice.",
        illustration: "dedup",
      },
    ],
  },
};

export type HelpCategory = "All" | "Channels" | "Queue" | "Security" | "Analytics";

export interface HelpArticle {
  id: string;
  title: string;
  category: Exclude<HelpCategory, "All">;
  summary: string;
  steps: string[];
  keywords: string[];
}

export const HELP_ARTICLES: HelpArticle[] = [
  {
    id: "connect-social-accounts",
    title: "How to connect TikTok, YouTube, Instagram, Facebook Pages, or X",
    category: "Channels",
    summary:
      "Add your OAuth keys directly in the UI without touching .env or restarting containers.",
    steps: [
      "Open Channels from the navigation menu.",
      "Select a platform card and click Configure App.",
      "Copy the Callback URL shown in the modal and paste it into that platform's developer portal.",
      "Paste your Client ID and Client Secret, click Save, then Test Connection. (Tip: For Facebook Pages, you can reuse your Instagram Meta App ID and Secret—just make sure your Meta App is set to Live mode.)",
      "Click Connect Account to sign in and grant publishing, comment, and analytics permissions.",
    ],
    keywords: [
      "oauth",
      "tiktok",
      "youtube",
      "instagram",
      "facebook",
      "pages",
      "x",
      "twitter",
      "callback",
      "meta",
      "client id",
      "secret",
    ],
  },
  {
    id: "schedule-video",
    title: "How to schedule a video across platforms",
    category: "Queue",
    summary:
      "Drop a secure HTTPS video link, write your caption, and pick your publish time.",
    steps: [
      "Go to Queue and click Deploy Job.",
      "Paste a public HTTPS video URL (private/internal IPs are blocked for security).",
      "Select target platforms, enter your caption, and pick a date/time.",
      "Set status to SCHEDULED. n8n automatically publishes it within 10 minutes of the scheduled time.",
    ],
    keywords: [
      "schedule",
      "video",
      "queue",
      "publish",
      "https",
      "ssrf",
      "caption",
      "n8n",
      "postiz",
    ],
  },
  {
    id: "kill-switch-usage",
    title: "When and how to use the Kill Switch",
    category: "Security",
    summary:
      "Stop automation or lock down the entire stack during suspected attacks, leaks, or malware.",
    steps: [
      "Use CONTAINMENT to pause outgoing publishing and moderation while keeping read-only dashboards online.",
      "Use LOCKDOWN to stop n8n and postiz immediately, log out all users, and fire incident alerts.",
      "Click [ KILL SWITCH ] in the top bar (or run scripts/kill-switch.sh with your break-glass token).",
      "Returning to NOMINAL always requires explicit admin sign-in and a logged reason note.",
    ],
    keywords: [
      "kill switch",
      "containment",
      "lockdown",
      "nominal",
      "emergency",
      "break-glass",
      "security",
      "revoke",
    ],
  },
  {
    id: "monetization-badges",
    title: "Understanding monetization status badges",
    category: "Analytics",
    summary:
      "What ELIGIBLE, LIMITED, INELIGIBLE, and N_A mean in your analytics.",
    steps: [
      "ELIGIBLE (Green): YouTube reports the video is fully monetizable.",
      "LIMITED (Amber): Limited ads—n8n sends a Telegram alert if configured.",
      "INELIGIBLE (Red): Not eligible for monetization.",
      "N_A: Instagram, Facebook Pages, TikTok, and X do not expose creator monetization status via public APIs.",
    ],
    keywords: [
      "monetization",
      "eligible",
      "limited",
      "ineligible",
      "n_a",
      "youtube",
      "analytics",
      "telegram",
    ],
  },
];

export const OAUTH_CALLBACK_PLATFORMS = [
  { id: "tiktok", label: "TikTok" },
  { id: "youtube", label: "YouTube" },
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook Pages" },
  { id: "x", label: "X (Twitter)" },
] as const;

export function getOAuthCallbackUrl(
  platform: string,
  originOrDomain?: string
): string {
  const base = originOrDomain
    ? originOrDomain.startsWith("http")
      ? originOrDomain.replace(/\/$/, "")
      : `https://ops.${originOrDomain}`
    : "https://ops.yourdomain.com";
  return `${base}/api/oauth/${platform}/callback`;
}

export function searchHelpArticles(
  query: string,
  category: HelpCategory = "All"
): HelpArticle[] {
  const normalizedQuery = query.trim().toLowerCase();
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);

  return HELP_ARTICLES.filter((article) => {
    if (category !== "All" && article.category !== category) {
      return false;
    }
    if (tokens.length === 0) return true;
    const haystack = [
      article.title,
      article.summary,
      article.category,
      ...article.steps,
      ...article.keywords,
    ]
      .join(" ")
      .toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  });
}
