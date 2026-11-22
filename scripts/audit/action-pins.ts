import { readFileSync } from "node:fs";
import { findUnpinnedUses } from "./actionPins.ts";

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("action-pins: no workflow files given");
  process.exit(1);
}

let offenders = 0;
for (const file of files) {
  for (const { line, ref } of findUnpinnedUses(readFileSync(file, "utf8"))) {
    console.log(`${file}:${line} ${ref}`);
    offenders += 1;
  }
}
process.exit(offenders > 0 ? 1 : 0);
