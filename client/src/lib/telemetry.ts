type Metric = { name: string; value: number; path: string };

const queue: Array<Record<string, unknown>> = [];
let flushTimer: number | undefined;

function flush() {
  flushTimer = undefined;
  if (queue.length === 0) return;
  const body = JSON.stringify({ events: queue.splice(0, 20) });
  if (!navigator.sendBeacon("/api/telemetry", new Blob([body], { type: "application/json" }))) {
    void fetch("/api/telemetry", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true });
  }
}

function record(event: Record<string, unknown>) {
  queue.push({ ...event, path: location.pathname, at: new Date().toISOString() });
  if (flushTimer === undefined) flushTimer = window.setTimeout(flush, 1500);
}

export function startTelemetry() {
  window.addEventListener("error", event => record({ type: "error", message: event.message.slice(0, 500) }));
  window.addEventListener("unhandledrejection", event => record({ type: "error", message: String(event.reason).slice(0, 500) }));

  const observe = (entryType: string, map: (entry: PerformanceEntry) => Metric | null) => {
    try {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          const metric = map(entry);
          if (metric) record({ type: "metric", ...metric });
        }
      }).observe({ type: entryType, buffered: true });
    } catch {}
  };

  observe("largest-contentful-paint", entry => ({ name: "LCP", value: Math.round(entry.startTime), path: location.pathname }));
  observe("layout-shift", entry => (entry as PerformanceEntry & { hadRecentInput?: boolean; value?: number }).hadRecentInput
    ? null
    : { name: "CLS", value: Number(((entry as PerformanceEntry & { value?: number }).value ?? 0).toFixed(4)), path: location.pathname });
  window.addEventListener("load", () => {
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (navigation) record({ type: "metric", name: "LOAD", value: Math.round(navigation.loadEventEnd), path: location.pathname });
  }, { once: true });
  window.addEventListener("pagehide", flush);
}
