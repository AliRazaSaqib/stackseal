import type { SimpleIcon } from "simple-icons";

/**
 * Renders a Simple Icons logo (CC0 path data, bundled at build time: no network
 * request). Monochrome: the fill follows the current text colour token.
 */
export function BrandIcon({
  icon,
  className,
  title,
}: {
  icon: Pick<SimpleIcon, "path" | "title">;
  className?: string | undefined;
  title?: string | undefined;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="currentColor"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <path d={icon.path} />
    </svg>
  );
}
