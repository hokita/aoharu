export function uidSource(signIn: () => Promise<string>): () => Promise<string> {
  let pending: Promise<string> | null = null;
  return () => {
    pending ??= signIn().catch((error: unknown) => {
      pending = null;
      throw error;
    });
    return pending;
  };
}
