import { useEffect, useRef, useState } from "react";

// Shows the camera and calls onRead with the text of every QR it sees, several times a second.
export function QrCamera({ onRead }: { onRead: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState(false);
  // The newest onRead, so the camera does not have to restart whenever the page changes.
  const latest = useRef(onRead);
  useEffect(() => {
    latest.current = onRead;
  });

  useEffect(() => {
    let closed = false;
    let stop = () => {};
    async function start() {
      // Loaded only here, so people who never scan do not download it.
      const { default: QrScanner } = await import("qr-scanner");
      if (closed || !video.current) return;
      const scanner = new QrScanner(video.current, ({ data }) => latest.current(data), {
        returnDetailedScanResult: true,
        maxScansPerSecond: 8,
        // Look at the whole square that is shown. By default only the middle two thirds is read, so
        // a phone held close to the camera would never be recognised.
        calculateScanRegion: ({ videoWidth, videoHeight }) => {
          const side = Math.min(videoWidth, videoHeight);
          return {
            x: Math.round((videoWidth - side) / 2),
            y: Math.round((videoHeight - side) / 2),
            width: side,
            height: side,
            downScaledWidth: Math.min(side, 600),
            downScaledHeight: Math.min(side, 600),
          };
        },
      });
      stop = () => scanner.destroy();
      await scanner.start();
    }
    start().catch(() => {
      if (!closed) setProblem(true);
    });
    return () => {
      closed = true;
      stop(); // also turns the camera light off
    };
  }, []);

  return problem ? (
    <p className="rounded-lg bg-subtle p-4 text-sm text-ink-soft">
      The camera could not be opened. Allow it in the browser, or type the code below.
    </p>
  ) : (
    <video ref={video} muted playsInline aria-label="Camera" className="aspect-square max-h-[45dvh] w-full rounded-lg bg-black object-cover" />
  );
}
