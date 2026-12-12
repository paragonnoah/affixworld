export const HOST_APPROVAL_WINDOW_MS = 24 * 60 * 60 * 1000;

export function approvalDeadlineFromRemaining(
  remainingMs: unknown,
  nowMs = Date.now()
): number | null {
  const remaining = Number(remainingMs);
  if (!Number.isFinite(remaining)) return null;
  return nowMs + Math.max(0, remaining);
}

export function approvalWindowExpired(remainingMs: unknown): boolean | null {
  const remaining = Number(remainingMs);
  return Number.isFinite(remaining) ? remaining <= 0 : null;
}
