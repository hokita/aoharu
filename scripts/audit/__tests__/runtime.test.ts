import { describe, expect, it } from "vitest";
import { judgeRuntime } from "../runtime.ts";

const securityRelease = { version: "v24.22.3", security: true };
const tagOld = "nodejs24_20261118_24_22_1_RC00";
const tagTarget = "nodejs24_20261120_24_22_3_RC00";
const tagNewer = "nodejs24_20261125_24_22_4_RC00";

describe("judgeRuntime", () => {
  it("warns when Google has not published the security target yet", () => {
    const result = judgeRuntime({
      production: "v24.22.1",
      releases: [securityRelease, { version: "v24.22.1", security: false }],
      googleTags: [tagOld, "public-image-current", "latest"],
    });
    expect(result.status).toBe("warn");
    expect(result.message).toBe(
      "Google hasn't published a nodejs24 image with Node v24.22.3 yet; production runs v24.22.1.",
    );
  });

  it("fails when Google published exactly the target", () => {
    const result = judgeRuntime({
      production: "v24.22.1",
      releases: [securityRelease],
      googleTags: [tagOld, tagTarget],
    });
    expect(result.status).toBe("fail");
    expect(result.message).toBe(
      `Google has published nodejs24 ${tagTarget} with Node ≥v24.22.3; production runs v24.22.1. Force a functions rebuild (\`FUNCTIONS_DEPLOY_UNCHANGED=true firebase deploy --only functions\`; a plain deploy skips the unchanged function) or confirm the automatic base-image update.`,
    );
  });

  it("fails when Google tag is newer than the target", () => {
    const result = judgeRuntime({
      production: "v24.22.1",
      releases: [securityRelease],
      googleTags: [tagOld, tagNewer],
    });
    expect(result.status).toBe("fail");
    expect(result.message).toContain(tagNewer);
  });

  it("is ok when production already runs the target", () => {
    const result = judgeRuntime({
      production: "v24.22.3",
      releases: [securityRelease],
      googleTags: [tagOld, tagTarget],
    });
    expect(result.status).toBe("ok");
  });

  it("is ok when production is ahead of every tag and release", () => {
    const result = judgeRuntime({
      production: "v24.23.0",
      releases: [securityRelease],
      googleTags: [tagOld],
    });
    expect(result.status).toBe("ok");
  });

  it("is ok when only non-security releases are newer", () => {
    const result = judgeRuntime({
      production: "v24.22.1",
      releases: [{ version: "v24.22.2", security: false }],
      googleTags: [tagOld, tagTarget],
    });
    expect(result.status).toBe("ok");
  });

  it("ignores releases of other majors", () => {
    const result = judgeRuntime({
      production: "v24.22.1",
      releases: [
        { version: "v25.1.0", security: true },
        { version: "v22.30.0", security: true },
      ],
      googleTags: [],
    });
    expect(result.status).toBe("ok");
  });

  it("compares versions numerically, not as strings", () => {
    const result = judgeRuntime({
      production: "v24.9.0",
      releases: [{ version: "v24.10.0", security: true }],
      googleTags: ["nodejs24_20261101_24_10_0_RC00"],
    });
    expect(result.status).toBe("fail");
  });

  it("picks the newest security release as target", () => {
    const result = judgeRuntime({
      production: "v24.22.1",
      releases: [
        { version: "v24.22.2", security: true },
        { version: "v24.22.3", security: true },
      ],
      googleTags: ["nodejs24_20261119_24_22_2_RC00"],
    });
    expect(result.status).toBe("warn");
    expect(result.message).toContain("v24.22.3");
  });

  it("accepts full image paths as tags", () => {
    const result = judgeRuntime({
      production: "v24.22.1",
      releases: [securityRelease],
      googleTags: [
        `asia-northeast1-docker.pkg.dev/p/r/nodejs24:${tagTarget}`,
        `asia-northeast1-docker.pkg.dev/p/r/nodejs24/${tagTarget}`,
      ],
    });
    expect(result.status).toBe("fail");
    expect(result.message).toContain(`nodejs24 ${tagTarget} `);
  });

  it("throws on an empty production", () => {
    expect(() =>
      judgeRuntime({ production: "", releases: [], googleTags: [] }),
    ).toThrow();
  });

  it("throws on an unparseable production", () => {
    expect(() =>
      judgeRuntime({ production: "banana", releases: [], googleTags: [] }),
    ).toThrow();
  });
});
