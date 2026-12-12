export function ProductBadge({
  label,
  attached = false,
  muted = false,
}: {
  label: string;
  attached?: boolean;
  muted?: boolean;
}) {
  return (
    <span className={`product-badge${attached ? " product-badge--attached" : ""}${muted ? " product-badge--muted" : ""}`}>
      {label}
    </span>
  );
}
