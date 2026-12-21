const requestsByUser = new Map<string, number[]>();

/** Instance-local safety cap; production deployments should also rate-limit at the edge. */
export function consumeAiRequest(userId: string, now = Date.now()): boolean {
  const dayAgo = now - 24 * 60 * 60 * 1_000;
  const recent = (requestsByUser.get(userId) ?? []).filter((requestAt) => requestAt > dayAgo);
  const tenMinutesAgo = now - 10 * 60 * 1_000;
  if (recent.filter((requestAt) => requestAt > tenMinutesAgo).length >= 5 || recent.length >= 30) {
    requestsByUser.set(userId, recent);
    return false;
  }
  recent.push(now);
  requestsByUser.set(userId, recent);
  return true;
}
