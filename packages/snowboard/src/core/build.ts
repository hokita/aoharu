export type BuildStamp = { sha: string; date: string };

export function buildLabel({ sha, date }: BuildStamp): string {
  return `${sha} ${date}`;
}
