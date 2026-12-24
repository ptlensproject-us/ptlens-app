export function Skeleton({
  width = "100%",
  height = 16,
  borderRadius = 8,
  className = "",
}: {
  width?: string | number;
  height?: string | number;
  borderRadius?: number;
  className?: string;
}) {
  return (
    <div
      className={`pt-skeleton ${className}`}
      style={{ width, height, borderRadius }}
      aria-hidden="true"
    />
  );
}
