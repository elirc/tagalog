/**
 * Shared plumbing for the e2e checks (`pnpm --filter @aral/web e2e`).
 *
 * These drive a real Chrome against a real `next start`, because the thing
 * they guard — that a route fetches only the content chunks it needs — is
 * invisible to a unit test. Guest mode keeps them dependency-free: progress
 * lives in localStorage, so no API and no Postgres are involved.
 */
import { existsSync } from "node:fs";
import puppeteer from "puppeteer-core";

export const BASE = process.env.BASE ?? "http://localhost:3100";
export const OUT = process.env.OUT ?? ".";

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);

export function chromePath() {
  const found = CHROME_CANDIDATES.find((p) => existsSync(p));
  if (!found)
    throw new Error(
      `No Chrome found. Set CHROME_PATH. Tried:\n  ${CHROME_CANDIDATES.join("\n  ")}`,
    );
  return found;
}

export function launch() {
  return puppeteer.launch({
    executablePath: chromePath(),
    headless: "new",
    args: ["--no-sandbox"],
  });
}

export async function requireServer() {
  try {
    const res = await fetch(`${BASE}/content/index.json`);
    if (!res.ok) throw new Error(String(res.status));
  } catch {
    console.error(
      `✗ No app at ${BASE}. Start one first:\n` +
        `    pnpm --filter @aral/web build && pnpm --filter @aral/web start -- -p 3100\n` +
        `  or point BASE at a running instance.`,
    );
    process.exit(1);
  }
}

/** Collects results and prints them as they happen. */
export function reporter() {
  const results = [];
  return {
    check(name, ok, detail = "") {
      results.push({ name, ok, detail });
      console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
    },
    finish() {
      const failed = results.filter((r) => !r.ok);
      console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
      if (failed.length) {
        console.log("FAILURES:");
        for (const f of failed) console.log(`  - ${f.name}: ${f.detail}`);
        process.exit(1);
      }
    },
  };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
