import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import type { TickAt } from "./FromTick";
import type { HeldAt } from "./HoldButton";

interface PaidMessageProps {
  amount: string;
  details: string;
  after?: string;
  from: HeldAt | null; // the hold button, where the tick starts
  children?: ReactNode; // buttons
  onShown?: (at: TickAt) => void; // when the tick has been there for a moment, unless the popup was closed before
}

const SHOWN_MS = 2600;
const FADE_MS = 300;

// Shown once the server has taken the payment. The tick flies out of the button that was held,
// grows and is drawn, and then the text and the buttons appear. Without animations everything is just there.
export function PaidMessage({ amount, details, after, from, children, onShown }: PaidMessageProps) {
  const circle = useRef<HTMLSpanElement>(null);
  const ring = useRef<HTMLSpanElement>(null);
  const tick = useRef<SVGPathElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const buttons = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const place = circle.current?.getBoundingClientRect();
    if (!place || !from || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = `translate(${from.x - place.x - place.width / 2}px, ${from.y - place.y - place.height / 2}px)`;
    // "backwards": before its turn, each part already looks like its first step.
    const play = (element: Element | null, steps: Keyframe[], duration: number, delay = 0) =>
      element?.animate(steps, { duration, delay, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)", fill: "backwards" });
    const popup = circle.current?.closest("dialog") ?? null;
    const grown = Math.max(0, (popup?.offsetHeight ?? 0) - from.popupHeight) / 2;
    const running = [
      play(popup, [{ clipPath: `inset(${grown}px 0px round 12px)` }, { clipPath: "inset(0px 0px round 12px)" }], 500), // the popup grows too
      play(circle.current, [{ transform: `${start} scale(0.4)` }, { transform: "scale(1.2)", offset: 0.7 }, { transform: "scale(1)" }], 1100),
      play(tick.current, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 550, 750),
      play(ring.current, [{ transform: "scale(1)", opacity: 0.6 }, { transform: "scale(2.4)", opacity: 0 }], 900, 850),
      play(text.current, [{ transform: "translateY(0.75rem)", opacity: 0 }, { transform: "none", opacity: 1 }], 450, 1100),
      play(buttons.current, [{ opacity: 0 }, { opacity: 1 }], 400, 1600), // last, so that nothing distracts from the tick
    ];
    return () => running.forEach((animation) => animation?.cancel());
  }, [from]);

  const shown = useRef(onShown);
  useEffect(() => {
    shown.current = onShown;
  });
  useEffect(() => {
    // The words leave before the tick turns into something else, so that nothing disappears at once.
    const fade = setTimeout(() => {
      if (!shown.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      for (const words of [text.current, circle.current?.closest("dialog")?.querySelector("h2")]) words?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: "forwards" });
    }, SHOWN_MS - FADE_MS);
    const timer = setTimeout(() => {
      const popup = circle.current?.closest("dialog");
      if (circle.current && popup) shown.current?.({ tick: circle.current.getBoundingClientRect(), popup: popup.getBoundingClientRect() });
    }, SHOWN_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(timer);
    };
  }, []);

  return (
    // As tall as the popup was before, so that it does not jump while the tick is on its way.
    <div className="flex flex-col" style={{ minHeight: from ? `calc(${from.popupHeight}px - 4.25rem)` : undefined }}>
      <div role="status" className="my-auto py-4 text-center">
        <span ref={circle} className="relative mx-auto flex size-24 items-center justify-center rounded-full bg-brand text-white">
          <span ref={ring} className="absolute inset-0 rounded-full border-4 border-brand opacity-0" />
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-14 fill-none stroke-current stroke-[2.5]" strokeLinecap="round" strokeLinejoin="round">
            <path ref={tick} pathLength={1} strokeDasharray={1} d="m5 12.500 4.500 4.500L19 7.500" />
          </svg>
        </span>
        <div ref={text}>
          <p className="mt-5 text-4xl font-bold tabular-nums">{amount}</p>
          <p className="mt-1 wrap-break-word">{details}</p>
          {after && <p className="mt-1 text-sm text-ink-soft tabular-nums">{after}</p>}
        </div>
      </div>
      <div ref={buttons}>{children}</div>
    </div>
  );
}
