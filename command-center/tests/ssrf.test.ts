import { describe, expect, it } from "vitest";
import { isBlockedIp, validateVideoUrlSyntax } from "@/lib/ssrf";

describe("SSRF guard", () => {
  it("blocks RFC1918, loopback, link-local, and cloud metadata IPv4s", () => {
    expect(isBlockedIp("127.0.0.1")).toBe(true);
    expect(isBlockedIp("10.0.0.5")).toBe(true);
    expect(isBlockedIp("172.16.10.2")).toBe(true);
    expect(isBlockedIp("192.168.1.100")).toBe(true);
    expect(isBlockedIp("169.254.169.254")).toBe(true);
    expect(isBlockedIp("0.0.0.0")).toBe(true);
    expect(isBlockedIp("100.64.0.1")).toBe(true);
  });

  it("blocks IPv6 loopback, ULA, link-local, and IPv4-mapped loopback/metadata", () => {
    expect(isBlockedIp("::1")).toBe(true);
    expect(isBlockedIp("fc00::1")).toBe(true);
    expect(isBlockedIp("fe80::1")).toBe(true);
    expect(isBlockedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isBlockedIp("::ffff:169.254.169.254")).toBe(true);
  });

  it("allows public IPv4 and IPv6 addresses", () => {
    expect(isBlockedIp("8.8.8.8")).toBe(false);
    expect(isBlockedIp("1.1.1.1")).toBe(false);
    expect(isBlockedIp("2606:4700:4700::1111")).toBe(false);
  });

  it("rejects non-HTTPS, localhost, internal domains, and embedded credentials", () => {
    expect(validateVideoUrlSyntax("http://cdn.example.com/video.mp4").ok).toBe(
      false
    );
    expect(validateVideoUrlSyntax("file:///etc/passwd").ok).toBe(false);
    expect(validateVideoUrlSyntax("https://localhost/video.mp4").ok).toBe(false);
    expect(validateVideoUrlSyntax("https://postiz.internal/video.mp4").ok).toBe(
      false
    );
    expect(
      validateVideoUrlSyntax("https://169.254.169.254/latest/meta-data").ok
    ).toBe(false);
    expect(
      validateVideoUrlSyntax("https://user:pass@cdn.example.com/v.mp4").ok
    ).toBe(false);
  });

  it("accepts valid public HTTPS video URLs", () => {
    const res = validateVideoUrlSyntax("https://cdn.example.com/media/clip.mp4");
    expect(res.ok).toBe(true);
  });
});
