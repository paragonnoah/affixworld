interface AffixLogoMarkProps {
  height?: number;
  className?: string;
  loading?: boolean;
  tone?: "light" | "dark";
}

export default function AffixLogoMark({
  height = 44,
  className = "",
  loading = false,
  tone = "light",
}: AffixLogoMarkProps) {
  return (
    <span
      className={`affix-logo-3d affix-logo-tone-${tone} ${loading ? "affix-logo-loading" : ""} ${className}`}
      style={{ height: `${height}px`, aspectRatio: "700 / 260" }}
      role="img"
      aria-label="Affix"
    >
      <span className="affix-logo-depth" aria-hidden="true" />
      <span className="affix-logo-ink" aria-hidden="true" />
      <span className="affix-logo-orange" aria-hidden="true" />
      <span className="affix-logo-light" aria-hidden="true" />
    </span>
  );
}

export function AffixLoader({
  label = "Loading…",
  height = 82,
}: {
  label?: string;
  height?: number;
}) {
  return (
    <div className="affix-loader" role="status" aria-live="polite">
      <AffixLogoMark height={height} loading />
      <span>{label}</span>
    </div>
  );
}
