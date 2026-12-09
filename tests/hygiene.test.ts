import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Repo hygiene: no debug output or dynamic eval in shipped code, no oversized files.
const roots = ["api", "src"];
function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (/\.(ts|tsx)$/.test(path)) yield path;
  }
}

describe("repo hygiene", () => {
  it("has no console.log or eval in source", () => {
    for (const root of roots) {
      for (const file of walk(root)) {
        const text = readFileSync(file, "utf8");
        if (!file.endsWith("api/_lib/log.ts")) {
          expect(text, file).not.toMatch(/\bconsole\.log\(/);
          expect(text, file).not.toMatch(/\beval\(/);
        }
      }
    }
  });
  it("has no source file over 40 kB", () => {
    for (const root of roots) {
      for (const file of walk(root)) {
        expect(statSync(file).size, file).toBeLessThan(40 * 1024);
      }
    }
  });
  it("has no secrets checked in", () => {
    for (const root of roots) {
      for (const file of walk(root)) {
        const text = readFileSync(file, "utf8");
        expect(text, file).not.toMatch(/AIza[0-9A-Za-z_-]{20,}/);
        expect(text, file).not.toMatch(/-----BEGIN [A-Z ]*PRIVATE KEY/);
      }
    }
  });
});
