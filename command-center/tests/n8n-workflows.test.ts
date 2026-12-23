import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const WORKFLOW_DIR = path.resolve(__dirname, "../../n8n/workflows");
const WORKFLOW_FILES = [
  "1_video_publisher.json",
  "2_keyword_moderator.json",
  "3_monetization_auditor.json",
  "4_metrics_collector.json",
] as const;

interface N8nNode {
  id: string;
  name: string;
  type: string;
  parameters?: Record<string, unknown>;
}

interface N8nWorkflow {
  name: string;
  active: boolean;
  settings: Record<string, unknown>;
  nodes: N8nNode[];
  connections: Record<string, { main?: Array<Array<{ node: string }>> }>;
}

function loadWorkflow(file: string): N8nWorkflow {
  const raw = fs.readFileSync(path.join(WORKFLOW_DIR, file), "utf8");
  return JSON.parse(raw) as N8nWorkflow;
}

describe("n8n workflow contracts (Kill-Switch aware)", () => {
  it.each(WORKFLOW_FILES)(
    "%s has valid schema, security_state check, and NOMINAL IF gate before mutations",
    (file) => {
      const wf = loadWorkflow(file);
      expect(wf.name).toBe(file.replace(".json", ""));
      expect(Array.isArray(wf.nodes)).toBe(true);
      expect(wf.nodes.length).toBeGreaterThanOrEqual(5);

      const secNode = wf.nodes.find((n) => n.name === "Check Security State");
      expect(secNode).toBeDefined();
      expect(String(secNode?.parameters?.query)).toContain(
        "SELECT mode FROM security_state WHERE id = 1"
      );

      const gateNode = wf.nodes.find((n) => n.name === "Gate: Mode Is NOMINAL");
      expect(gateNode).toBeDefined();
      expect(gateNode?.type).toBe("n8n-nodes-base.if");
      expect(JSON.stringify(gateNode?.parameters)).toContain("NOMINAL");

      // Ensure trigger -> Check Security State -> Gate: Mode Is NOMINAL
      const secConn = wf.connections["Check Security State"]?.main?.[0] ?? [];
      expect(secConn.some((c) => c.node === "Gate: Mode Is NOMINAL")).toBe(
        true
      );
      // False branch of NOMINAL gate must be empty (halt immediately)
      const falseBranch = wf.connections["Gate: Mode Is NOMINAL"]?.main?.[1] ?? [];
      expect(falseBranch.length).toBe(0);
    }
  );

  it("1_video_publisher covers all 5 platforms, Postiz upload/posts, and Facebook __type", () => {
    const raw = fs.readFileSync(
      path.join(WORKFLOW_DIR, "1_video_publisher.json"),
      "utf8"
    );
    for (const p of ["youtube", "instagram", "facebook", "tiktok", "x"]) {
      expect(raw).toContain(p);
    }
    expect(raw).toContain("POSTIZ_API_URL");
    expect(raw).toContain("/upload");
    expect(raw).toContain("/posts");
    expect(raw).toContain("__type");
    expect(raw).toContain("PROCESSING");
    expect(raw).toContain("PUBLISHED");
    expect(raw).toContain("FAILED");
  });

  it("2_keyword_moderator enforces processed_comments idempotency and Facebook Page comments endpoint", () => {
    const raw = fs.readFileSync(
      path.join(WORKFLOW_DIR, "2_keyword_moderator.json"),
      "utf8"
    );
    expect(raw).toContain("processed_comments");
    expect(raw).toContain("ON CONFLICT (comment_id) DO NOTHING");
    expect(raw).toContain("EXACT");
    expect(raw).toContain("WORD_BOUNDARY");
    expect(raw).toContain("/comments");
    expect(raw).toContain("page_access_token");
  });

  it("2_keyword_moderator has five platform branches converging on shared idempotency and trigger count", () => {
    const wf = loadWorkflow("2_keyword_moderator.json");
    const names = wf.nodes.map((node) => node.name);
    for (const name of [
      "Fetch YouTube Comment Threads",
      "Fetch Instagram Media Comments",
      "Fetch Facebook Page Comments",
      "Fetch TikTok Comments",
      "Fetch X Tweets Replies",
    ]) {
      expect(names).toContain(name);
    }
    expect(names.filter((name) => name === "Claim Comment Idempotency")).toHaveLength(1);
    expect(names.filter((name) => name === "Increment Rule Trigger Count")).toHaveLength(1);

    const switchNode = wf.nodes.find((node) => node.name === "Switch By Platform");
    expect(switchNode).toBeDefined();
    expect(JSON.stringify(switchNode?.parameters)).toContain("youtube");
    expect(JSON.stringify(switchNode?.parameters)).toContain("instagram");
    expect(JSON.stringify(switchNode?.parameters)).toContain("facebook");
    expect(JSON.stringify(switchNode?.parameters)).toContain("tiktok");
    expect(JSON.stringify(switchNode?.parameters)).toContain("x");

    const claimTargets =
      wf.connections["Claim Comment Idempotency"]?.main?.flat() ?? [];
    expect(claimTargets.some((target) => target.node === "Switch Reply Platform")).toBe(true);
  });

  it("3_monetization_auditor handles canonical monetization enums and Telegram alerts", () => {
    const raw = fs.readFileSync(
      path.join(WORKFLOW_DIR, "3_monetization_auditor.json"),
      "utf8"
    );
    for (const status of ["ELIGIBLE", "LIMITED", "INELIGIBLE", "N_A"]) {
      expect(raw).toContain(status);
    }
    expect(raw).toContain("TELEGRAM_BOT_TOKEN");
    expect(raw).toContain("post_metrics");
  });

  it("4_metrics_collector queries Postiz analytics and inserts into post_metrics", () => {
    const raw = fs.readFileSync(
      path.join(WORKFLOW_DIR, "4_metrics_collector.json"),
      "utf8"
    );
    expect(raw).toContain("POSTIZ_API_URL");
    expect(raw).toContain("/analytics/");
    expect(raw).toContain("INSERT INTO post_metrics");
  });
});
