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
  profileUrl: string | null;
  refreshUrl: string | null;
  scopes: string[];
  usesPkce: boolean;
  notes: string;
}

export interface OAuthProviderProfile {
  accountName: string;
  accountHandle: string;
  avatarUrl: string | null;
}

export const OAUTH_PROVIDERS: Record<SocialPlatform, OAuthProviderSpec> = {
  youtube: {
    platform: "youtube",
    label: "YouTube",
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    profileUrl:
      "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
    refreshUrl: "https://oauth2.googleapis.com/token",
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
    profileUrl:
      "https://graph.facebook.com/v21.0/me?fields=id,name,username,profile_picture_url",
    refreshUrl: "https://graph.facebook.com/v21.0/oauth/access_token",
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
    profileUrl:
      "https://graph.facebook.com/v21.0/me?fields=id,name,picture",
    refreshUrl: "https://graph.facebook.com/v21.0/oauth/access_token",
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
    profileUrl:
      "https://open.tiktokapis.com/v2/user/info/?fields=open_id,union_id,avatar_url,display_name",
    refreshUrl: "https://open.tiktokapis.com/v2/oauth/token/",
    scopes: ["user.info.basic", "video.upload", "video.publish", "video.list"],
    usesPkce: false,
    notes: "Enable Login Kit + Content Posting API in TikTok Developer Portal.",
  },
  x: {
    platform: "x",
    label: "X (Twitter)",
    authUrl: "https://twitter.com/i/oauth2/authorize",
    tokenUrl: "https://api.twitter.com/2/oauth2/token",
    profileUrl: "https://api.twitter.com/2/users/me?user.fields=profile_image_url,username,name",
    refreshUrl: "https://api.twitter.com/2/oauth2/token",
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

export async function fetchProviderProfile(
  platform: SocialPlatform,
  accessToken: string
): Promise<OAuthProviderProfile> {
  const spec = OAUTH_PROVIDERS[platform];
  if (!spec.profileUrl) {
    throw new Error(`No profile endpoint configured for ${platform}`);
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
  };
  // Facebook and Instagram accept the bearer token as a query parameter.
  let url = spec.profileUrl;
  if (platform === "facebook" || platform === "instagram") {
    url = `${url}&access_token=${encodeURIComponent(accessToken)}`;
  }

  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Profile request failed with HTTP ${response.status}`);
  }
  const json = (await response.json()) as Record<string, unknown>;

  if (platform === "youtube") {
    const items = json.items as
      | Array<{ snippet?: { title?: string; customUrl?: string; thumbnails?: Record<string, { url?: string }> } }>
      | undefined;
    const item = items?.[0];
    return {
      accountName: item?.snippet?.title || "YouTube Account",
      accountHandle:
        item?.snippet?.customUrl ||
        item?.snippet?.title ||
        "YouTube Account",
      avatarUrl:
        item?.snippet?.thumbnails?.default?.url ||
        item?.snippet?.thumbnails?.high?.url ||
        null,
    };
  }
  if (platform === "instagram") {
    const data = (json.data as Record<string, unknown> | undefined) || json;
    return {
      accountName:
        String(data.name || data.username || "Instagram Account"),
      accountHandle: String(data.username ? `@${data.username}` : data.id || "Instagram"),
      avatarUrl: data.profile_picture_url ? String(data.profile_picture_url) : null,
    };
  }
  if (platform === "facebook") {
    const picture = json.picture as
      | { data?: { url?: string } }
      | undefined;
    return {
      accountName: String(json.name || "Facebook Page"),
      accountHandle: String(json.id || "Facebook"),
      avatarUrl: picture?.data?.url || null,
    };
  }
  if (platform === "tiktok") {
    const data = ((json.data as Record<string, unknown> | undefined)?.user ||
      (json.data as Record<string, unknown> | undefined)) as
      | Record<string, unknown>
      | undefined;
    return {
      accountName: String(data?.display_name || "TikTok Account"),
      accountHandle: String(
        data?.union_id || data?.open_id || "TikTok"
      ),
      avatarUrl: data?.avatar_url ? String(data.avatar_url) : null,
    };
  }
  const data = (json.data as Record<string, unknown> | undefined) || json;
  return {
    accountName: String(data.name || "X Account"),
    accountHandle: String(data.username ? `@${data.username}` : data.id || "X"),
    avatarUrl: data.profile_image_url ? String(data.profile_image_url) : null,
  };
}
