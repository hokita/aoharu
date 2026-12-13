import { describe, expect, it } from 'vitest';
import { googleRuntimeRepository, judgeRuntime } from '../runtime.ts';

const securityRelease = { version: 'v24.22.3', security: true };
const productionRelease = { version: 'v24.22.1', security: false };
const tagOld = 'nodejs24_20261118_24_22_1_RC00';
const tagTarget = 'nodejs24_20261120_24_22_3_RC00';
const tagNewer = 'nodejs24_20261125_24_22_4_RC00';

const digest = (n: number) => `sha256:${String(n).padStart(64, '0')}`;
const line = (tag: string, n: number) => `${tag}\t${digest(n)}`;
const listing = (versioned: [string, number][], current?: number, next?: number) => [
  ...versioned.map(([tag, n]) => line(tag, n)),
  ...(current === undefined ? [] : [line('public-image-current', current)]),
  ...(next === undefined ? [] : [line('public-image-next', next)]),
];

describe('judgeRuntime', () => {
  it('fails when public-image-current contains the security release', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: listing(
        [
          [tagOld, 1],
          [tagTarget, 2],
        ],
        2,
      ),
    });
    expect(result.status).toBe('fail');
    expect(result.message).toBe(
      `public-image-current is nodejs24 ${tagTarget} (Node v24.22.3), which includes security release ≥v24.22.3; production runs v24.22.1. Rebuild submitScore: \`gh workflow run deploy.yml -f rebuild_submit_score=true\`.`,
    );
  });

  it('fails when public-image-current is newer than the security release', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: listing(
        [
          [tagOld, 1],
          [tagNewer, 3],
        ],
        3,
      ),
    });
    expect(result.status).toBe('fail');
    expect(result.message).toContain(`nodejs24 ${tagNewer} (Node v24.22.4)`);
  });

  it('warns when only public-image-next contains the security release', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: listing(
        [
          [tagOld, 1],
          [tagTarget, 2],
        ],
        1,
        2,
      ),
    });
    expect(result.status).toBe('warn');
    expect(result.message).toBe(
      `Node v24.22.3 is a security release, but public-image-current is nodejs24 ${tagOld} (Node v24.22.1), so a rebuild would not pick it up; public-image-next is ${tagTarget} (Node v24.22.3, includes ≥v24.22.3). Production runs v24.22.1.`,
    );
  });

  it('warns when no image contains the security release', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: listing([[tagOld, 1]], 1, 1),
    });
    expect(result.status).toBe('warn');
    expect(result.message).toBe(
      `Node v24.22.3 is a security release, but public-image-current is nodejs24 ${tagOld} (Node v24.22.1), so a rebuild would not pick it up; public-image-next is ${tagOld} (Node v24.22.1), which doesn't include it either. Production runs v24.22.1.`,
    );
  });

  it('warns without a next image', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: listing([[tagOld, 1]], 1),
    });
    expect(result.status).toBe('warn');
    expect(result.message).toContain('public-image-next is not published.');
  });

  it('does not fail on a newer listed tag that is not current', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: listing(
        [
          [tagOld, 1],
          [tagNewer, 3],
        ],
        1,
      ),
    });
    expect(result.status).toBe('warn');
  });

  it('is ok when production runs the newest security release', () => {
    const result = judgeRuntime({
      production: 'v24.22.3',
      releases: [securityRelease],
      googleTags: listing([[tagOld, 1]], 1),
    });
    expect(result).toEqual({
      status: 'ok',
      message: 'Production runs v24.22.3; no newer security release in Node 24.',
    });
  });

  it('is ok when production is ahead of every image and release', () => {
    const result = judgeRuntime({
      production: 'v24.23.0',
      releases: [securityRelease, { version: 'v24.23.0', security: false }],
      googleTags: listing([[tagOld, 1]], 1),
    });
    expect(result.status).toBe('ok');
  });

  it('is ok when only non-security releases are newer', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [productionRelease, { version: 'v24.22.2', security: false }],
      googleTags: listing([[tagTarget, 2]], 2),
    });
    expect(result.status).toBe('ok');
  });

  it("matches today's state", () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [
        { version: 'v24.24.0', security: true },
        { version: 'v24.23.0', security: false },
        { version: 'v24.22.3', security: true },
        { version: 'v24.22.2', security: false },
        productionRelease,
      ],
      googleTags: listing(
        [
          ['nodejs24_20261202a_24_22_1_RC00', 1],
          ['nodejs24_20261208_24_23_0_RC00', 2],
        ],
        1,
        2,
      ),
    });
    expect(result.status).toBe('warn');
    expect(result.message).toBe(
      'Node v24.22.3 is a security release, but public-image-current is nodejs24 nodejs24_20261202a_24_22_1_RC00 (Node v24.22.1), so a rebuild would not pick it up; public-image-next is nodejs24_20261208_24_23_0_RC00 (Node v24.23.0, includes ≥v24.22.3). Production runs v24.22.1.',
    );
  });

  it('ignores releases of other majors', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [
        productionRelease,
        { version: 'v25.1.0', security: true },
        { version: 'v22.30.0', security: true },
      ],
      googleTags: listing([[tagOld, 1]], 1),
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
      googleTags: listing([['nodejs24_20261101_24_10_0_RC00', 1]], 1),
    });
    expect(result.status).toBe('fail');
  });

  it('fails naming an intermediate security release in the current image', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [
        productionRelease,
        { version: 'v24.22.2', security: true },
        { version: 'v24.22.3', security: true },
      ],
      googleTags: listing([['nodejs24_20261119_24_22_2_RC00', 1]], 1),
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
      googleTags: listing([[tagTarget, 1]], 1),
    });
    expect(result.status).toBe('fail');
    expect(result.message).toContain(`nodejs24 ${tagTarget} `);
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
      googleTags: listing([[tagOld, 1]], 1),
    });
    expect(result.status).toBe('warn');
    expect(result.message).toContain('Node v24.22.2 is a security release');
  });

  it('ignores a newer non-security image', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [
        productionRelease,
        { version: 'v24.22.2', security: false },
        { version: 'v24.22.3', security: true },
      ],
      googleTags: listing([['nodejs24_20261119_24_22_2_RC00', 1]], 1),
    });
    expect(result.status).toBe('warn');
    expect(result.message).toContain('v24.22.3');
  });

  it('parses a date with a letter suffix', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: listing([['nodejs24_20261202a_24_22_3_RC00', 1]], 1),
    });
    expect(result.status).toBe('fail');
  });

  it('ignores deprecated-public-image tags', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: [
        ...listing([[tagOld, 1]], 1),
        line('deprecated-public-image-nodejs24_20261120_24_22_3_RC00', 9),
        line(`deprecated-public-image-${'9'.repeat(64)}`, 9),
      ],
    });
    expect(result.status).toBe('warn');
    expect(result.message).toContain(`nodejs24 ${tagOld} `);
  });

  it('accepts full image paths as tags', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: [
        `asia-northeast1-docker.pkg.dev/p/r/nodejs24:${tagTarget}\t${digest(2)}`,
        `asia-northeast1-docker.pkg.dev/p/r/nodejs24:public-image-current\t${digest(2)}`,
      ],
    });
    expect(result.status).toBe('fail');
    expect(result.message).toContain(`nodejs24 ${tagTarget} `);
  });

  it('resolves an alias shared with latest', () => {
    const result = judgeRuntime({
      production: 'v24.22.1',
      releases: [securityRelease, productionRelease],
      googleTags: [line('latest', 1), ...listing([[tagOld, 1]], 1)],
    });
    expect(result.status).toBe('warn');
    expect(result.message).toContain(`nodejs24 ${tagOld} `);
  });

  it('throws when public-image-current is missing', () => {
    expect(() =>
      judgeRuntime({
        production: 'v24.22.1',
        releases: [securityRelease, productionRelease],
        googleTags: listing([[tagOld, 1]], undefined, 1),
      }),
    ).toThrow("cannot read Google's nodejs24 run image: no public-image-current tag");
  });

  it('throws when public-image-current is missing even if production is up to date', () => {
    expect(() =>
      judgeRuntime({
        production: 'v24.22.3',
        releases: [securityRelease],
        googleTags: listing([[tagOld, 1]]),
      }),
    ).toThrow('no public-image-current tag');
  });

  it('throws when an alias digest matches no versioned tag', () => {
    expect(() =>
      judgeRuntime({
        production: 'v24.22.1',
        releases: [securityRelease, productionRelease],
        googleTags: [line('latest', 7), ...listing([[tagOld, 1]], 7)],
      }),
    ).toThrow(
      `public-image-current (${digest(7)}) matches no nodejs24_<date>_<maj>_<min>_<patch>_RC<nn> tag`,
    );
  });

  it('throws when an alias digest matches only another major', () => {
    expect(() =>
      judgeRuntime({
        production: 'v24.22.1',
        releases: [securityRelease, productionRelease],
        googleTags: listing([['nodejs22_20261118_22_1_1_RC00', 1]], 1),
      }),
    ).toThrow('public-image-current');
  });

  it('throws on lines without a digest', () => {
    expect(() =>
      judgeRuntime({
        production: 'v24.22.1',
        releases: [securityRelease, productionRelease],
        googleTags: [tagOld, 'public-image-current'],
      }),
    ).toThrow(`tag listing line has no sha256 digest: ${tagOld}`);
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
      googleTags: listing([[tagOld, 1]], 1),
    });
    expect(result.status).toBe('ok');
  });

  it('throws when production is missing from the release index', () => {
    const googleTags = listing([[tagOld, 1]], 1);
    expect(() =>
      judgeRuntime({ production: 'v24.22.1', releases: [securityRelease], googleTags }),
    ).toThrow('index.json has no entry for v24.22.1');
    expect(() => judgeRuntime({ production: 'v24.22.1', releases: [], googleTags })).toThrow(
      'index.json has no entry for v24.22.1',
    );
  });
});

describe('googleRuntimeRepository', () => {
  const base = 'asia-northeast1-docker.pkg.dev/serverless-runtimes/google-24-full/scratch';

  it('names the nodejs24 run-image package for a Node 24 production', () => {
    expect(googleRuntimeRepository('v24.22.1')).toBe(`${base}/nodejs24`);
  });

  it('names the nodejs26 run-image package for a Node 26 production', () => {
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
