import { describe, expect, it } from "vitest";
import { findUnpinnedUses } from "../actionPins.ts";

const sha = "a".repeat(40);

describe("findUnpinnedUses", () => {
  it("flags a tag ref with its line number", () => {
    const yaml = "steps:\n  - uses: actions/checkout@v4\n";
    expect(findUnpinnedUses(yaml)).toEqual([
      { line: 2, ref: "actions/checkout@v4" },
    ]);
  });

  it("accepts a 40 hex sha", () => {
    expect(findUnpinnedUses(`  - uses: actions/checkout@${sha}\n`)).toEqual([]);
  });

  it("accepts a sha on an action with a sub path", () => {
    expect(findUnpinnedUses(`  - uses: o/r/sub/path@${sha}\n`)).toEqual([]);
  });

  it("flags a 39 hex ref", () => {
    const short = "a".repeat(39);
    expect(findUnpinnedUses(`  - uses: o/r@${short}\n`)).toEqual([
      { line: 1, ref: `o/r@${short}` },
    ]);
  });

  it("flags a 41 hex ref", () => {
    const long = "a".repeat(41);
    expect(findUnpinnedUses(`  - uses: o/r@${long}\n`)).toHaveLength(1);
  });

  it("flags an uppercase hex ref", () => {
    expect(findUnpinnedUses(`  - uses: o/r@${"A".repeat(40)}\n`)).toHaveLength(1);
  });

  it("flags a branch ref", () => {
    expect(findUnpinnedUses("  - uses: o/r@main\n")).toEqual([
      { line: 1, ref: "o/r@main" },
    ]);
  });

  it("ignores local actions", () => {
    expect(findUnpinnedUses("  - uses: ./local\n")).toEqual([]);
  });

  it("accepts a docker digest", () => {
    const digest = "b".repeat(64);
    expect(findUnpinnedUses(`  - uses: docker://x@sha256:${digest}\n`)).toEqual(
      [],
    );
  });

  it("flags a docker tag", () => {
    expect(findUnpinnedUses("  - uses: docker://x:1\n")).toEqual([
      { line: 1, ref: "docker://x:1" },
    ]);
  });

  it("strips quotes before judging", () => {
    expect(findUnpinnedUses("  - uses: 'quoted@v1'\n")).toEqual([
      { line: 1, ref: "quoted@v1" },
    ]);
    expect(findUnpinnedUses(`  - uses: "o/r@${sha}"\n`)).toEqual([]);
  });

  it("flags a job level reusable workflow", () => {
    const yaml = "jobs:\n  a:\n    uses: o/r/.github/workflows/w.yml@v1\n";
    expect(findUnpinnedUses(yaml)).toEqual([
      { line: 3, ref: "o/r/.github/workflows/w.yml@v1" },
    ]);
  });

  it("reports a ref with a trailing comment as written", () => {
    expect(findUnpinnedUses("  - uses: o/r@v1 # pinned\n")).toEqual([
      { line: 1, ref: "o/r@v1 # pinned" },
    ]);
  });

  it("flags a valid sha that carries a trailing comment", () => {
    expect(findUnpinnedUses(`  - uses: o/r@${sha} # v4\n`)).toEqual([
      { line: 1, ref: `o/r@${sha} # v4` },
    ]);
  });

  it("flags a quoted valid sha that carries a trailing comment", () => {
    expect(findUnpinnedUses(`  - uses: "o/r@${sha}" # v4\n`)).toEqual([
      { line: 1, ref: `o/r@${sha} # v4` },
    ]);
  });

  it("flags a local action that carries a trailing comment", () => {
    expect(findUnpinnedUses("  - uses: ./local # x\n")).toEqual([
      { line: 1, ref: "./local # x" },
    ]);
  });

  it("returns every offender in order", () => {
    const yaml = `a:\n  - uses: o/r@v1\n  - uses: o/s@${sha}\n  - uses: o/t@v2\n`;
    expect(findUnpinnedUses(yaml).map((u) => u.line)).toEqual([2, 4]);
  });
});
