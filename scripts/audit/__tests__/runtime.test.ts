import { describe, expect, it } from 'vitest';
import { googleRuntimeRepository, judgeRuntime } from '../runtime.ts';

const securityRelease = { version: 'v24.22.3', security: true };
const productionRelease = { version: 'v24.22.1', security: false };
const tagOld = 'nodejs24_20261118_24_22_1_RC00';
const tagTarget = 'nodejs24_20261120_24_22_3_RC00';
const tagNewer = 'nodejs24_20261125_24_22_4_RC00';

describe('judgeRuntime', () => {
  it('warns when Google has not published the security target yet', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, { version: 'v24.22.1', security: false }],
      googleTags: [tagOld, 'public-image-current', 'latest'],
    });
    expect(result.status).toBe('warn');
    expect(result.message).toBe(
      "Google hasn't published a nodejs24 image with Node v24.22.3 yet; production runs v24.22.1.",
    );
  });

  it('fails when Google published exactly the target', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: [tagOld, tagTarget],
    });
    expect(result.status).toBe('fail');
    expect(result.message).toBe(
      `Google has published nodejs24 ${tagTarget} with Node ≥v24.22.3; production runs v24.22.1. Force a functions rebuild (\`npx firebase-tools@15.28.2 deploy --only functions:submitScore\`; a plain deploy skips the unchanged function) or confirm the automatic base-image update.`,
    );
  });

  it('fails when Google tag is newer than the target', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: [tagOld, tagNewer],
    });
    expect(result.status).toBe('fail');
    expect(result.message).toContain(tagNewer);
  });

  it('is ok when production already runs the target', () => {
    const result = judgeRuntime({
      production: 'v24.22.3',
      releases: [securityRelease],
      googleTags: [tagOld, tagTarget],
    });
    expect(result.status).toBe('ok');
  });

  it('is ok when production is ahead of every tag and release', () => {
    const result = judgeRuntime({
      production: 'v24.23.0',
      releases: [securityRelease, { version: 'v24.23.0', security: false }],
      googleTags: [tagOld],
    });
    expect(result.status).toBe('ok');
  });

  it('is ok when only non-security releases are newer', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [productionRelease, { version: 'v24.22.2', security: false }],
      googleTags: [tagOld, tagTarget],
    });
    expect(result.status).toBe('ok');
  });

  it('ignores releases of other majors', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [
        productionRelease,
        { version: 'v25.1.0', security: true },
        { version: 'v22.30.0', security: true },
      ],
      googleTags: [tagOld],
    });
    expect(result.status).toBe('ok');
  });

  it('compares versions numerically, not as strings', () => {
    const result = judgeRuntime({
      production: 'v24.9.0',
      releases: [
        { version: 'v24.9.0', security: false },
        { version: 'v24.10.0', security: true },
      ],
      googleTags: ['nodejs24_20261101_24_10_0_RC00'],
    });
    expect(result.status).toBe('fail');
  });

  it('fails when an intermediate security release is already published', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [
        productionRelease,
        { version: 'v24.22.2', security: true },
        { version: 'v24.22.3', security: true },
      ],
      googleTags: ['nodejs24_20261119_24_22_2_RC00'],
    });
    expect(result.status).toBe('fail');
    expect(result.message).toContain('nodejs24 nodejs24_20261119_24_22_2_RC00 ');
    expect(result.message).toContain('≥v24.22.2');
  });

  it('fails naming the newest covered release', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [
        productionRelease,
        { version: 'v24.22.2', security: true },
        { version: 'v24.22.3', security: true },
      ],
      googleTags: ['nodejs24_20261120_24_22_3_RC00'],
    });
    expect(result.status).toBe('fail');
    expect(result.message).toContain('nodejs24 nodejs24_20261120_24_22_3_RC00 ');
    expect(result.message).toContain('≥v24.22.3');
  });

  it('warns naming the lowest missing release', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [
        productionRelease,
        { version: 'v24.22.2', security: true },
        { version: 'v24.22.3', security: true },
      ],
      googleTags: ['nodejs24_20261101_24_22_1_RC00'],
    });
    expect(result.status).toBe('warn');
    expect(result.message).toContain('v24.22.2');
  });

  it('ignores a newer non-security image', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [
        productionRelease,
        { version: 'v24.22.2', security: false },
        { version: 'v24.22.3', security: true },
      ],
      googleTags: ['nodejs24_20261119_24_22_2_RC00'],
    });
    expect(result.status).toBe('warn');
    expect(result.message).toContain('v24.22.3');
  });

  it('accepts full image paths as tags', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: [
        `asia-northeast1-docker.pkg.dev/p/r/nodejs24:${tagTarget}`,
        `asia-northeast1-docker.pkg.dev/p/r/nodejs24/${tagTarget}`,
      ],
    });
    expect(result.status).toBe('fail');
    expect(result.message).toContain(`nodejs24 ${tagTarget} `);
  });

  it('throws on an empty production', () => {
    expect(() => judgeRuntime({ production: '', releases: [], googleTags: [] })).toThrow();
  });

  it('throws on an unparseable production', () => {
    expect(() => judgeRuntime({ production: 'banana', releases: [], googleTags: [] })).toThrow();
  });

  it('treats a release without a security field as not security', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [
        productionRelease,
        { version: 'v24.22.3' } as { version: string; security: boolean },
      ],
      googleTags: [tagOld],
    });
    expect(result.status).toBe('ok');
  });

  it('throws when no tag of production major parses', () => {
    const input = {
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
    };
    const message =
      "cannot read Google's nodejs24 tags: no tag matches nodejs24_<date>_<maj>_<min>_<patch>_RC<nn>";
    expect(() => judgeRuntime({ ...input, googleTags: [] })).toThrow(message);
    expect(() =>
      judgeRuntime({ ...input, googleTags: ['latest', 'nodejs22_20261118_22_1_1_RC00'] }),
    ).toThrow(message);
  });

  it('throws when production is missing from the release index', () => {
    expect(() =>
      judgeRuntime({ production: 'v24.22.1', releases: [securityRelease], googleTags: [tagOld] }),
    ).toThrow('index.json has no entry for v24.22.1');
    expect(() =>
      judgeRuntime({ production: 'v24.22.1', releases: [], googleTags: [tagOld] }),
    ).toThrow('index.json has no entry for v24.22.1');
  });
});

describe('googleRuntimeRepository', () => {
  const base = 'asia-northeast1-docker.pkg.dev/serverless-runtimes/google-24-full/runtimes';

  it('names the nodejs24 repository for a Node 24 production', () => {
    expect(googleRuntimeRepository('v24.22.1')).toBe(`${base}/nodejs24`);
  });

  it('names the nodejs26 repository for a Node 26 production', () => {
    expect(googleRuntimeRepository('v26.13.1')).toBe(`${base}/nodejs26`);
  });

  it('accepts a version without the v prefix and surrounding whitespace', () => {
    expect(googleRuntimeRepository(' 24.22.1\n')).toBe(`${base}/nodejs24`);
  });

  it('throws on a version that is not major.minor.patch', () => {
    expect(() => googleRuntimeRepository('v24')).toThrow('unparseable production version: v24');
    expect(() => googleRuntimeRepository('')).toThrow('unparseable production version');
  });
});
