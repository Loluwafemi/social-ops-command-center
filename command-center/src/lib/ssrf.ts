import dns from "node:dns/promises";
import net from "node:net";

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    num = (num << 8) | n;
  }
  return num >>> 0;
}

function inCidr4(ipInt: number, baseStr: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(baseStr);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

const BLOCKED_IPV4_CIDRS: Array<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

export function isBlockedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const version = net.isIP(ip);
  if (version === 4) {
    const ipInt = ipv4ToInt(ip);
    if (ipInt === null) return true;
    return BLOCKED_IPV4_CIDRS.some(([base, len]) => inCidr4(ipInt, base, len));
  }
  if (version === 6) {
    // Strip zone index if present
    const clean = ip.split("%")[0];
    if (clean === "::" || clean === "::1") return true;
    // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (clean.startsWith("::ffff:")) {
      const tail = clean.slice("::ffff:".length);
      if (net.isIPv4(tail)) {
        return isBlockedIp(tail);
      }
      const hexParts = tail.split(":");
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isBlockedIp(v4);
        }
      }
      return true;
    }
    // Unique Local Addresses fc00::/7 (fc00..fdff)
    if (/^f[cd][0-9a-f]{2}:/i.test(clean)) return true;
    // Link-local fe80::/10 (fe80..febf)
    if (/^fe[89ab][0-9a-f]:/i.test(clean)) return true;
    // Multicast ff00::/8
    if (/^ff[0-9a-f]{2}:/i.test(clean)) return true;
    return false;
  }
  return true;
}

export type VideoUrlSyntaxResult =
  | { ok: true; url: URL }
  | { ok: false; reason: string };

export function validateVideoUrlSyntax(rawUrl: string): VideoUrlSyntaxResult {
  if (typeof rawUrl !== "string" || rawUrl.trim().length === 0) {
    return { ok: false, reason: "video_url is required" };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: "Invalid URL format" };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, reason: "Only HTTPS video URLs are permitted" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: "Embedded URL credentials are not permitted" };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return { ok: false, reason: "Local or internal hostnames are blocked" };
  }

  if (net.isIP(host) !== 0 && isBlockedIp(host)) {
    return { ok: false, reason: "Target IP address is in a blocked range" };
  }

  return { ok: true, url: parsed };
}

export type VideoUrlValidationResult =
  | { ok: true; url: URL; resolvedIps: string[] }
  | { ok: false; reason: string };

export async function validateExternalVideoUrl(
  rawUrl: string
): Promise<VideoUrlValidationResult> {
  const syntax = validateVideoUrlSyntax(rawUrl);
  if (!syntax.ok) return syntax;

  const host = syntax.url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) !== 0) {
    if (isBlockedIp(host)) {
      return { ok: false, reason: "Target IP address is in a blocked range" };
    }
    return { ok: true, url: syntax.url, resolvedIps: [host] };
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) {
      return { ok: false, reason: "Hostname did not resolve to any IP" };
    }
    const ips = records.map((r) => r.address);
    for (const ip of ips) {
      if (isBlockedIp(ip)) {
        return {
          ok: false,
          reason: `Resolved IP (${ip}) is in a blocked private/metadata range`,
        };
      }
    }
    return { ok: true, url: syntax.url, resolvedIps: ips };
  } catch {
    return { ok: false, reason: "DNS resolution failed for target hostname" };
  }
}
