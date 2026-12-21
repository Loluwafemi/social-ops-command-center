export type SocialPlatform =
  | "tiktok"
  | "youtube"
  | "instagram"
  | "facebook"
  | "x";

export type ProviderName = SocialPlatform | "telegram" | "postiz";

export interface OAuthProviderSpec {
  platform: SocialPlatform;
  label: string;
  authUrl: string;
  tokenUrl: string;
  scopes: string[];
  usesPkce: boolean;
  notes: string;
}

export const OAUTH_PROVIDERS: Record<SocialPlatform, OAuthProviderSpec> = {
  youtube: {
    platform: "youtube",
    label: "YouTube",
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scopes: [
      "https://www.googleapis.com/auth/youtube.upload",
      "https://www.googleapis.com/auth/youtube.readonly",
      "https://www.googleapis.com/auth/youtube.force-ssl",
    ],
    usesPkce: false,
    notes:
      "Required for video publishing, commentThreads.list/reply, and videos.list monetization details.",
  },
  instagram: {
    platform: "instagram",
    label: "Instagram",
    authUrl: "https://www.facebook.com/v21.0/dialog/oauth",
    tokenUrl: "https://graph.facebook.com/v21.0/oauth/access_token",
    scopes: [
      "instagram_basic",
      "instagram_content_publish",
      "instagram_manage_comments",
      "instagram_manage_insights",
      "pages_show_list",
    ],
    usesPkce: false,
    notes:
      "Requires Business/Creator IG account linked to a Facebook Page. Keep Meta App in Live mode.",
  },
  facebook: {
    platform: "facebook",
    label: "Facebook Pages",
    authUrl: "https://www.facebook.com/v21.0/dialog/oauth",
    tokenUrl: "https://graph.facebook.com/v21.0/oauth/access_token",
    scopes: [
      "pages_show_list",
      "pages_read_engagement",
      "pages_manage_posts",
      "pages_manage_engagement",
      "read_insights",
      "business_management",
    ],
    usesPkce: false,
    notes:
      "Supports Pages only (not personal profiles). Connected user needs CREATE_CONTENT & MODERATE Page tasks.",
  },
  tiktok: {
    platform: "tiktok",
    label: "TikTok",
    authUrl: "https://www.tiktok.com/v2/auth/authorize/",
    tokenUrl: "https://open.tiktokapis.com/v2/oauth/token/",
    scopes: ["user.info.basic", "video.upload", "video.publish", "video.list"],
    usesPkce: false,
    notes: "Enable Login Kit + Content Posting API in TikTok Developer Portal.",
  },
  x: {
    platform: "x",
    label: "X (Twitter)",
    authUrl: "https://twitter.com/i/oauth2/authorize",
    tokenUrl: "https://api.twitter.com/2/oauth2/token",
    scopes: ["tweet.read", "tweet.write", "users.read", "offline.access"],
    usesPkce: true,
    notes: "PKCE required; offline.access provides refresh tokens.",
  },
};

export function isSocialPlatform(val: string): val is SocialPlatform {
  return (
    val === "tiktok" ||
    val === "youtube" ||
    val === "instagram" ||
    val === "facebook" ||
    val === "x"
  );
}

export function isProviderName(val: string): val is ProviderName {
  return isSocialPlatform(val) || val === "telegram" || val === "postiz";
}
