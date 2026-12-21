import { describe, expect, it } from "vitest";
import {
  getOAuthCallbackUrl,
  GUIDE_TOURS,
  HELP_ARTICLES,
  PAGE_SUBTITLES,
  searchHelpArticles,
} from "@/lib/help-content";

describe("help content & guide tours", () => {
  it("contains subtitles for all 5 canonical routes", () => {
    expect(Object.keys(PAGE_SUBTITLES)).toEqual([
      "/",
      "/queue",
      "/moderation",
      "/channels",
      "/settings",
    ]);
  });

  it("defines required guide tours", () => {
    expect(GUIDE_TOURS.tour_dashboard.steps.length).toBeGreaterThanOrEqual(3);
    expect(GUIDE_TOURS.tour_channels.steps.length).toBeGreaterThanOrEqual(3);
    expect(GUIDE_TOURS.tour_moderation.steps.length).toBeGreaterThanOrEqual(2);
  });

  it("filters help articles by query and category", () => {
    expect(searchHelpArticles("", "All").length).toBe(HELP_ARTICLES.length);
    const killSwitchHits = searchHelpArticles("lockdown", "Security");
    expect(killSwitchHits.length).toBe(1);
    expect(killSwitchHits[0].id).toBe("kill-switch-usage");

    expect(searchHelpArticles("lockdown", "Queue").length).toBe(0);
  });

  it("formats OAuth callback URLs dynamically", () => {
    expect(getOAuthCallbackUrl("facebook", "example.com")).toBe(
      "https://ops.example.com/api/oauth/facebook/callback"
    );
    expect(getOAuthCallbackUrl("tiktok", "https://ops.example.com")).toBe(
      "https://ops.example.com/api/oauth/tiktok/callback"
    );
  });
});
