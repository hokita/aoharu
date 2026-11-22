import { appendFileSync, readFileSync } from "node:fs";
import { judgeRuntime, type Release } from "./runtime.ts";

function die(message: string): never {
  console.error(`runtime-check: ${message}`);
  process.exit(2);
}

const [production, indexPath, tagsPath] = process.argv.slice(2);
if (!production || !indexPath || !tagsPath) {
  console.error(
    "usage: runtime-check.ts <production-version> <index.json> <tags.txt>",
  );
  process.exit(2);
}

function readText(path: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    return die(`cannot read ${path}: ${(error as Error).message}`);
  }
}

let releases: Release[];
try {
  const parsed: { version: string; security?: boolean }[] = JSON.parse(
    readText(indexPath),
  );
  releases = parsed.map(({ version, security }) => ({
    version,
    security: security === true,
  }));
} catch (error) {
  die(`invalid ${indexPath}: ${(error as Error).message}`);
}

const googleTags = readText(tagsPath)
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line !== "");

let verdict: ReturnType<typeof judgeRuntime>;
try {
  verdict = judgeRuntime({ production, releases, googleTags });
} catch (error) {
  die((error as Error).message);
}

if (verdict.status === "warn") console.log(`::warning::${verdict.message}`);
if (verdict.status === "fail") console.log(`::error::${verdict.message}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${verdict.message}\n`);
}
process.exit(verdict.status === "fail" ? 1 : 0);
