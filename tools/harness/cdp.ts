import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const POLL_MS = 200;
const CONNECT_ATTEMPTS = 50;

interface Reply {
  id?: number;
  method?: string;
  params?: { exceptionDetails?: { text: string; exception?: { description?: string } } };
  result?: Record<string, unknown>;
  error?: { message: string };
}

export interface Browser {
  send(method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>>;
  close(): void;
  pageErrors(): string[];
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function launchChrome(port: number): ChildProcess {
  return spawn(process.env.CHROME ?? MAC_CHROME, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'aoharu-shots-'))}`,
    '--hide-scrollbars',
    '--no-first-run',
    'about:blank',
  ]);
}

async function pageSocketUrl(port: number): Promise<string> {
  for (let attempt = 0; attempt < CONNECT_ATTEMPTS; attempt++) {
    const targets = await fetch(`http://127.0.0.1:${port}/json`)
      .then((res) => res.json() as Promise<{ type: string; webSocketDebuggerUrl: string }[]>)
      .catch(() => []);
    const page = targets.find((target) => target.type === 'page');
    if (page) return page.webSocketDebuggerUrl;
    await sleep(POLL_MS);
  }
  throw new Error(`Chrome did not open a debugging target on port ${port}`);
}

export async function openBrowser(port: number): Promise<Browser> {
  const chrome = launchChrome(port);
  const socket = new WebSocket(await pageSocketUrl(port));
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
  const errors: string[] = [];
  const pending = new Map<number, (reply: Reply) => void>();
  socket.addEventListener('message', (event) => {
    const reply: Reply = JSON.parse(String(event.data));
    if (reply.id !== undefined) pending.get(reply.id)?.(reply);
    const thrown = reply.params?.exceptionDetails;
    if (reply.method === 'Runtime.exceptionThrown' && thrown) {
      errors.push(thrown.exception?.description ?? thrown.text);
    }
  });
  let nextId = 1;
  return {
    send(method, params = {}) {
      const id = nextId++;
      socket.send(JSON.stringify({ id, method, params }));
      return new Promise((resolve, reject) => {
        pending.set(id, (reply) => {
          pending.delete(id);
          if (reply.error) reject(new Error(`${method}: ${reply.error.message}`));
          else resolve(reply.result ?? {});
        });
      });
    },
    pageErrors() {
      return errors;
    },
    close() {
      socket.close();
      chrome.kill();
    },
  };
}
