import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { type Browser, openBrowser, sleep } from './cdp.ts';
import { preparePage } from './page.ts';

const DEBUG_PORT = 9335;
const SLOPE_LOAD_MS = 2500;
const MENU_SETTLE_MS = 800;
const SAFARI_WITH_TOOLBARS = { width: 393, height: 660, deviceScaleFactor: 3, mobile: true };

interface RootStyle {
  userSelect: string;
  webkitUserSelect: string;
  tapHighlight: string;
}

const READ_ROOT = `(() => {
  const root = window.game.canvas.parentElement;
  const computed = getComputedStyle(root);
  return {
    userSelect: computed.userSelect,
    webkitUserSelect: computed.webkitUserSelect,
    tapHighlight: root.style.getPropertyValue('-webkit-tap-highlight-color'),
  };
})()`;

const ROOT_KEYS = ['userSelect', 'webkitUserSelect', 'tapHighlight'] as const;

function parseRootStyle(value: unknown): RootStyle {
  if (typeof value !== 'object' || value === null) throw new Error('no root style came back');
  const read = (key: (typeof ROOT_KEYS)[number]) => {
    const field: unknown = Reflect.get(value, key);
    return typeof field === 'string' ? field : String(field);
  };
  return {
    userSelect: read('userSelect'),
    webkitUserSelect: read('webkitUserSelect'),
    tapHighlight: read('tapHighlight'),
  };
}

async function readRoot(browser: Browser): Promise<RootStyle> {
  const { result } = await browser.send('Runtime.evaluate', {
    expression: READ_ROOT,
    returnByValue: true,
  });
  const value: unknown =
    typeof result === 'object' && result !== null ? Reflect.get(result, 'value') : undefined;
  return parseRootStyle(value);
}

function compare(name: string, actual: RootStyle, expected: RootStyle): string[] {
  return ROOT_KEYS.filter((key) => actual[key] !== expected[key]).map(
    (key) =>
      `${name}: ${key} is ${JSON.stringify(actual[key])}, expected ${JSON.stringify(expected[key])}`,
  );
}

async function main(): Promise<string[]> {
  const server = await createServer({
    configFile: fileURLToPath(new URL('./vite.config.ts', import.meta.url)),
  });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (url === undefined) throw new Error('the harness server has no local URL');
  const browser = await openBrowser(DEBUG_PORT);
  try {
    await preparePage(browser, SAFARI_WITH_TOOLBARS);
    await browser.send('Page.navigate', { url: `${url}?s=snow-run` });
    await sleep(SLOPE_LOAD_MS);
    const riding = compare('during a run', await readRoot(browser), {
      userSelect: 'none',
      webkitUserSelect: 'none',
      tapHighlight: 'transparent',
    });
    await browser.send('Runtime.evaluate', {
      expression: `void window.game.scene.getScene('Snow').scene.start('Menu')`,
    });
    await sleep(MENU_SETTLE_MS);
    const left = compare('after leaving for the menu', await readRoot(browser), {
      userSelect: 'auto',
      webkitUserSelect: 'auto',
      tapHighlight: '',
    });
    return [...riding, ...left];
  } finally {
    browser.close();
    await server.close();
  }
}

const problems = await main();
for (const problem of problems) process.stdout.write(`FAIL ${problem}\n`);
if (problems.length === 0)
  process.stdout.write(
    'ok   白銀 turns off selection and the tap highlight on its root, and restores them on leaving\n',
  );
process.exitCode = problems.length === 0 ? 0 : 1;
