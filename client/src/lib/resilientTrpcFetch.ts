const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);

function isEnvelope(value: unknown): boolean {
  return (
    !!value &&
    typeof value === "object" &&
    ("result" in value || "error" in value)
  );
}

export async function hasInvalidTrpcShape(response: Response): Promise<boolean> {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) return true;
  try {
    const payload: unknown = await response.clone().json();
    return Array.isArray(payload)
      ? payload.length === 0 || payload.some(item => !isEnvelope(item))
      : !isEnvelope(payload);
  } catch {
    return true;
  }
}

const delay = (milliseconds: number) =>
  new Promise(resolve => window.setTimeout(resolve, milliseconds));

/** Retry only safe tRPC reads when the proxy returns a transient or malformed response. */
export const resilientTrpcFetch: typeof globalThis.fetch = async (input, init) => {
  const requestInit = { ...(init ?? {}), credentials: "include" as const };
  const method = String(requestInit.method ?? "GET").toUpperCase();
  const first = await globalThis.fetch(input, requestInit);
  if (method !== "GET") return first;

  const invalidShape = first.ok ? await hasInvalidTrpcShape(first) : false;
  if (!RETRYABLE_STATUS.has(first.status) && !invalidShape) return first;

  const retryAfter = Number(first.headers.get("retry-after"));
  await delay(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 2000) : 300);
  return globalThis.fetch(input, requestInit);
};
