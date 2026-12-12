// Route external CDN images through our proxy to avoid hotlink blocks
export function imgProxy(url: string, width?: number): string {
  if (!url) return url;
  if (url.startsWith("/") || url.startsWith("data:")) return url;
  return `/api/image-proxy?url=${encodeURIComponent(url)}${width ? `&w=${width}` : ""}`;
}

export function imageVariant(url: string, size: "sm" | "md" | "lg"): string {
  if (!url?.startsWith("/uploads/")) return imgProxy(url, size === "sm" ? 300 : size === "md" ? 800 : 1600);
  // Older uploads do not always have every generated variant. Keep the stored
  // URL so legacy stay, ride, and product photos never resolve to a missing file.
  return url;
}

export function ksh(amount: number | string): string {
  const n = parseFloat(String(amount));
  return `KSh ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function discountPct(price: number | string, compareAtPrice: number | string | null | undefined): number {
  if (!compareAtPrice) return 0;
  const p = parseFloat(String(price));
  const c = parseFloat(String(compareAtPrice));
  if (!c || c <= p) return 0;
  return Math.round(((c - p) / c) * 100);
}
