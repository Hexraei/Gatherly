import { describe, expect, it } from "vitest";
import { cacheGet, cacheSet, rateLimit } from "../api/_lib/limits.js";

describe("rateLimit", () => {
  it("allows 10 requests per window per ip, then blocks with a retry hint", () => {
    const now = 1_000_000;
    const ip = "203.0.113.7";
    for (let i = 0; i < 10; i++) expect(rateLimit(ip, now).allowed).toBe(true);
    const blocked = rateLimit(ip, now);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("resets after the window passes", () => {
    const now = 2_000_000;
    const ip = "203.0.113.8";
    for (let i = 0; i < 10; i++) rateLimit(ip, now);
    expect(rateLimit(ip, now + 61_000).allowed).toBe(true);
  });

  it("tracks ips independently", () => {
    const now = 3_000_000;
    for (let i = 0; i < 10; i++) rateLimit("203.0.113.9", now);
    expect(rateLimit("203.0.113.10", now).allowed).toBe(true);
  });
});

describe("plan cache", () => {
  it("round-trips a body until the ttl passes", () => {
    const now = 7_000_000;
    cacheSet("k-ttl", '{"plan":1}', now);
    expect(cacheGet("k-ttl", now)).toBe('{"plan":1}');
    expect(cacheGet("k-ttl", now + 31 * 60_000)).toBeNull();
  });

  it("evicts the oldest entry when full", () => {
    const now = 8_000_000;
    for (let i = 0; i < 60; i++) cacheSet(`bulk-${i}`, "x", now);
    expect(cacheGet("bulk-0", now)).toBeNull();
    expect(cacheGet("bulk-59", now)).toBe("x");
  });
});
