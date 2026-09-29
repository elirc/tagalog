#!/usr/bin/env node
/**
 * Copy the compiled content chunks into public/content so Next serves them
 * as plain static files (PERF-01).
 *
 * They deliberately do NOT go through the JS bundle: that is the whole point
 * of the split. public/ is also what a CDN fronts, so the versioned chunk
 * URLs in lib/content.ts can be cached hard.
 *
 * Runs before `dev` and `build`. Copying ~5k small files takes a moment, so
 * an unchanged tree (same course version, same file count) is skipped.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "../../../packages/content/dist/web");
const dest = resolve(here, "../public/content");
const stampFile = join(dest, ".stamp.json");

if (!existsSync(src)) {
  console.error(
    `✗ ${src} is missing — run \`pnpm content:build\` first (Turbo does this for \`pnpm build\`).`,
  );
  process.exit(1);
}

const { version } = JSON.parse(readFileSync(join(src, "index.json"), "utf8"));
const unitCount = readdirSync(join(src, "units")).length;
const stamp = { version, unitCount };

const previous = existsSync(stampFile) ? JSON.parse(readFileSync(stampFile, "utf8")) : null;
if (previous && previous.version === stamp.version && previous.unitCount === stamp.unitCount) {
  console.log(`✓ public/content already at v${version} (${unitCount} units)`);
  process.exit(0);
}

rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
writeFileSync(stampFile, JSON.stringify(stamp));
console.log(`✓ synced public/content at v${version} (${unitCount} units)`);
