export type UnpinnedUse = { line: number; ref: string };

const USES_LINE = /^\s*(?:-\s+)?uses:\s*(.*)$/;
const SHA_PIN = /^[\w.-]+\/[\w.-]+(?:\/[\w./-]+)?@[0-9a-f]{40}$/;
const DOCKER_DIGEST_PIN = /^docker:\/\/[^\s@]+@sha256:[0-9a-f]{64}$/;

function extractValue(raw: string): string {
  const trimmed = raw.trim();
  const quote = trimmed[0];
  if (quote === '"' || quote === "'") {
    const end = trimmed.indexOf(quote, 1);
    return end === -1 ? trimmed.slice(1) : trimmed.slice(1, end);
  }
  return trimmed.replace(/\s+#.*$/, "");
}

function isPinned(ref: string): boolean {
  if (ref.startsWith("./")) return true;
  return SHA_PIN.test(ref) || DOCKER_DIGEST_PIN.test(ref);
}

export function findUnpinnedUses(yaml: string): UnpinnedUse[] {
  const offenders: UnpinnedUse[] = [];
  yaml.split("\n").forEach((text, index) => {
    const match = USES_LINE.exec(text);
    if (!match) return;
    const ref = extractValue(match[1]);
    if (!isPinned(ref)) offenders.push({ line: index + 1, ref });
  });
  return offenders;
}
