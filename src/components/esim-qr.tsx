import qrcode from "qrcode-generator";

/** Draws the eSIM activation code as a QR code; pure markup, so it also renders on the server. */
export function EsimQr({ value, className }: { value: string; className?: string }) {
  const qr = qrcode(0, "M");
  qr.addData(value);
  qr.make();
  const size = qr.getModuleCount();
  let path = "";
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (qr.isDark(row, col)) path += `M${col + 2} ${row + 2}h1v1h-1z`;
    }
  }
  return (
    <svg viewBox={`0 0 ${size + 4} ${size + 4}`} role="img" aria-label="QR-Code zur Installation deiner eSIM" className={className} shapeRendering="crispEdges">
      <rect width="100%" height="100%" fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
