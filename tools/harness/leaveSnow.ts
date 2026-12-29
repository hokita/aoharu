import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { type Browser, openBrowser, sleep } from './cdp.ts';

const DEBUG_PORT = 9334;
const SLOPE_LOAD_MS = 2500;
const MENU_SETTLE_MS = 800;
const PROBE_ID = 'leave-snow-probe';

interface Check {
  name: string;
  run(browser: Browser): Promise<string | null>;
}

async function evaluate(browser: Browser, expression: string): Promise<unknown> {
  const { result } = await browser.send('Runtime.evaluate', { expression, returnByValue: true });
  return typeof result === 'object' && result !== null && 'value' in result
    ? result.value
    : undefined;
}

async function press(browser: Browser, key: string, code: string, keyCode: number, text?: string) {
  const base = { key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode };
  await browser.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    ...base,
    ...(text ? { text } : {}),
  });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
}

const typesIntoTextFields: Check = {
  name: 'A, D, Space and the arrow keys still type into a text field',
  async run(browser) {
    await evaluate(
      browser,
      `(() => { const input = document.createElement('input'); input.id = '${PROBE_ID}'; document.body.append(input); input.focus(); })()`,
    );
    await press(browser, 'a', 'KeyA', 65, 'a');
    await press(browser, 'd', 'KeyD', 68, 'd');
    await press(browser, ' ', 'Space', 32, ' ');
    await press(browser, 'b', 'KeyB', 66, 'b');
    await press(browser, 'ArrowLeft', 'ArrowLeft', 37);
    await press(browser, 'ArrowRight', 'ArrowRight', 39);
    await press(browser, 'ArrowLeft', 'ArrowLeft', 37);
    await press(browser, 'c', 'KeyC', 67, 'c');
    const typed = await evaluate(browser, `document.getElementById('${PROBE_ID}').value`);
    return typed === 'ad cb' ? null : `typed ${JSON.stringify(typed)}, expected "ad cb"`;
  },
};

const keepsOneTouchPointer: Check = {
  name: 'the game still tracks one touch pointer',
  async run(browser) {
    const total = await evaluate(browser, 'window.game.input.pointersTotal');
    return total === 1 ? null : `pointersTotal is ${String(total)}, expected 1`;
  },
};

const CHECKS: Check[] = [typesIntoTextFields, keepsOneTouchPointer];

async function visitSnowAndLeave(browser: Browser, url: string): Promise<void> {
  await browser.send('Page.navigate', { url: `${url}?s=snow-title` });
  await sleep(SLOPE_LOAD_MS);
  await evaluate(browser, `void window.game.scene.getScene('Snow').scene.start('Menu')`);
  await sleep(MENU_SETTLE_MS);
}

async function main(): Promise<number> {
  const server = await createServer({
    configFile: fileURLToPath(new URL('./vite.config.ts', import.meta.url)),
  });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (url === undefined) throw new Error('the harness server has no local URL');
  const browser = await openBrowser(DEBUG_PORT);
  let failures = 0;
  try {
    await browser.send('Page.enable');
    await browser.send('Runtime.enable');
    for (const check of CHECKS) {
      await visitSnowAndLeave(browser, url);
      const problem = await check.run(browser);
      if (problem !== null) failures += 1;
      process.stdout.write(
        `${problem === null ? 'ok  ' : 'FAIL'} ${check.name}${problem === null ? '' : `: ${problem}`}\n`,
      );
    }
  } finally {
    browser.close();
    await server.close();
  }
  return failures;
}

process.exitCode = (await main()) === 0 ? 0 : 1;
