export type UnpinnedUse = { line: number; ref: string };

type UsesValue = { ref: string; trailingComment: string };

const USES_LINE = /^\s*(?:-\s+)?uses:\s*(.*)$/;
const SHA_PIN = /^[\w.-]+\/[\w.-]+(?:\/[\w./-]+)?@[0-9a-f]{40}$/;
const DOCKER_DIGEST_PIN = /^docker:\/\/[^\s@]+@sha256:[0-9a-f]{64}$/;
const COMMENT_START = /\s+#/;

function splitComment(rest: string): string {
  const trimmed = rest.trim();
  return trimmed.startsWith("#") ? trimmed : "";
}

function extractValue(raw: string): UsesValue {
  const trimmed = raw.trim();
  const quote = trimmed[0];
  if (quote === '"' || quote === "'") {
    const end = trimmed.indexOf(quote, 1);
    if (end === -1) return { ref: trimmed.slice(1), trailingComment: "" };
    return {
      ref: trimmed.slice(1, end),
      trailingComment: splitComment(trimmed.slice(end + 1)),
    };
  }
  const commentAt = trimmed.search(COMMENT_START);
  if (commentAt === -1) return { ref: trimmed, trailingComment: "" };
  return {
    ref: trimmed.slice(0, commentAt),
    trailingComment: trimmed.slice(commentAt).trim(),
  };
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
    const { ref, trailingComment } = extractValue(match[1]);
    if (trailingComment) {
      offenders.push({ line: index + 1, ref: `${ref} ${trailingComment}` });
    } else if (!isPinned(ref)) {
      offenders.push({ line: index + 1, ref });
    }
  });
  return offenders;
}
