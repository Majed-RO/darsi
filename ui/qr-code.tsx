import { encode } from "uqr";

type QrCodeProps = {
  /** The text the code holds, such as a link. */
  value: string;
  /** What the code is for, read by screen readers. */
  label: string;
  className?: string;
};

/**
 * Error correction "M" recovers about 15% of a damaged code, enough for a
 * phone's screen photographed by another phone. The 4-module quiet zone is
 * what scanners expect around a code.
 */
const ECC = "M";
const QUIET_ZONE = 4;

/**
 * A QR code as an SVG: black squares on white, whatever the theme, since
 * scanners need that contrast. It's drawn here from the code's grid, so no
 * markup is ever injected.
 */
export function QrCode({ value, label, className }: QrCodeProps) {
  const { data, size } = encode(value, { ecc: ECC, border: QUIET_ZONE });
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={modulesPath(data)} fill="#000" />
    </svg>
  );
}

/** One SVG path with a 1×1 square for each dark module of the grid. */
export function modulesPath(grid: readonly (readonly boolean[])[]): string {
  let path = "";
  grid.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    });
  });
  return path;
}
