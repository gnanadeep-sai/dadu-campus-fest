import { create } from "qrcode";

// Draws the text as a QR code. Always black on white, also in dark mode: many cameras cannot
// read light squares on a dark background.
export function QrCode({ text, label }: { text: string; label: string }) {
  const { data, size } = create(text, { errorCorrectionLevel: "M" }).modules;
  const squares = Array.from(data, (dark, i) => (dark ? `M${i % size} ${Math.floor(i / size)}h1v1h-1z` : "")).join("");
  return (
    // The white edge of 4 squares is part of the QR standard: scanners need it.
    <svg viewBox={`-4 -4 ${size + 8} ${size + 8}`} role="img" aria-label={label} shapeRendering="crispEdges" className="w-full rounded-lg bg-white">
      <path d={squares} fill="black" />
    </svg>
  );
}
