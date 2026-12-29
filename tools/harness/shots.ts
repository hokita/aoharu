import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { type Browser, openBrowser, sleep } from './cdp.ts';
import { HARNESS_READY_ATTRIBUTE } from './ready.ts';
import { EVENT_PANEL_SCENARIOS, SCENARIO_NAMES, type ScenarioName } from './scenarioNames.ts';

const VIEWPORT = { width: 420, height: 912, deviceScaleFactor: 2, mobile: true };
const DEBUG_PORT = 9333;
const READY_TIMEOUT_MS = 15_000;
const SETTLE_MS = 3500;
const POLL_MS = 200;

async function waitForScene(browser: Browser, scenario: ScenarioName): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const { result } = await browser.send('Runtime.evaluate', {
      expression: `document.documentElement.hasAttribute('${HARNESS_READY_ATTRIBUTE}')`,
      returnByValue: true,
    });
    if (typeof result === 'object' && result !== null && 'value' in result && result.value) return;
    await sleep(POLL_MS);
  }
  throw new Error(
    `scenario ${scenario} never started its scene\n${browser.pageErrors().join('\n')}`,
  );
}

async function shoot(browser: Browser, url: string, scenario: ScenarioName): Promise<Buffer> {
  await browser.send('Page.navigate', { url: `${url}?s=${scenario}` });
  await waitForScene(browser, scenario);
  await sleep(SETTLE_MS);
  const { data } = await browser.send('Page.captureScreenshot', { format: 'png' });
  if (typeof data !== 'string') throw new Error(`no screenshot data for ${scenario}`);
  return Buffer.from(data, 'base64');
}

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

async function eventLayoutProblems(browser: Browser, scenario: ScenarioName): Promise<string[]> {
  const { result } = await browser.send('Runtime.evaluate', {
    expression: 'window.harnessEventLayout()',
    returnByValue: true,
  });
  const problems: unknown =
    typeof result === 'object' && result !== null && 'value' in result ? result.value : null;
  if (!isTextList(problems)) return [`${scenario}: no event panel on screen`];
  return problems.map((problem) => `${scenario}: ${problem}`);
}

async function main(outDir: string): Promise<void> {
  const server = await createServer({
    configFile: fileURLToPath(new URL('./vite.config.ts', import.meta.url)),
  });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (url === undefined) throw new Error('the harness server has no local URL');
  const browser = await openBrowser(DEBUG_PORT);
  try {
    await browser.send('Page.enable');
    await browser.send('Runtime.enable');
    await browser.send('Emulation.setDeviceMetricsOverride', VIEWPORT);
    mkdirSync(outDir, { recursive: true });
    const problems: string[] = [];
    for (const scenario of SCENARIO_NAMES) {
      const file = join(outDir, `${scenario}.png`);
      writeFileSync(file, await shoot(browser, url, scenario));
      process.stdout.write(`wrote ${file}\n`);
      if (EVENT_PANEL_SCENARIOS.includes(scenario)) {
        problems.push(...(await eventLayoutProblems(browser, scenario)));
      }
    }
    if (problems.length > 0) throw new Error(`event panel layout:\n${problems.join('\n')}`);
  } finally {
    browser.close();
    await server.close();
  }
}

await main(resolve(process.argv[2] ?? 'shots'));
