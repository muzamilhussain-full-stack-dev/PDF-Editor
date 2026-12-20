export default function BrandedLoader({ label = "Loading…", compact = false, hideLabel = false }) {
  return (
    <div className={compact ? "dp-loader dp-loader-compact" : "dp-loader"} role="status" aria-label={label}>
      <span className="dp-loader-ring" aria-hidden="true" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="" aria-hidden="true" className="dp-loader-logo" />
      {!hideLabel && !compact ? <p className="dp-loader-label">{label}</p> : null}
    </div>
  );
}
