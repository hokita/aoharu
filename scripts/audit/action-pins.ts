import { readFileSync } from "node:fs";
import { findUnpinnedUses } from "./actionPins.ts";

let offenders = 0;
for (const file of process.argv.slice(2)) {
  for (const { line, ref } of findUnpinnedUses(readFileSync(file, "utf8"))) {
    console.log(`${file}:${line} ${ref}`);
    offenders += 1;
  }
}
process.exit(offenders > 0 ? 1 : 0);
