import { type ReactNode, useLayoutEffect, useRef } from "react";
import { MenuIcon } from "./icons";

// Where the tick of the "Paid" popup was in the window, and that popup itself.
export interface TickAt {
  tick: DOMRect;
  popup: DOMRect;
}

const REST_MS = 100; // drawing the QR takes the browser a moment, which would make the start jerky
const GROW_MS = 900; // the same for the popup and the ticket, so that they move as one

// Its content opens out of the tick: the coloured circle stretches into the ticket, and the colour
// fades to show what is on it. The popup grows along with it. Without "from", or for people who
// switched animations off, the content is just there. It has to be a direct child of a Dialog.
export function FromTick({ from, children }: { from?: TickAt; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  const tick = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (!from || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let running: (Animation | undefined)[] = [];
    let stopped = false;
    // A moment later, because the popup around this opens only after its content is ready. The
    // browser has not drawn anything yet then, so nothing flickers.
    queueMicrotask(() => {
      const popup = box.current?.parentElement;
      if (stopped || !box.current || !popup || !tick.current) return;
      const here = box.current.getBoundingClientRect();
      const inset = (inner: DOMRect, outer: DOMRect, round: number) =>
        `inset(${[inner.top - outer.top, outer.right - inner.right, outer.bottom - inner.bottom, inner.left - outer.left].map((gap) => `${Math.max(0, gap)}px`).join(" ")} round ${round}px)`;
      tick.current.style.left = `${from.tick.x - here.x}px`;
      tick.current.style.top = `${from.tick.y - here.y}px`;
      const play = (element: Element, steps: Keyframe[], duration: number, delay = 0) => element.animate(steps, { duration, delay: REST_MS + delay, easing: "cubic-bezier(0.6, 0, 0.2, 1)", fill: "backwards" });
      running = [
        play(popup, [{ clipPath: inset(from.popup, popup.getBoundingClientRect(), 12) }, { clipPath: "inset(0px 0px 0px 0px round 12px)" }], GROW_MS),
        play(box.current, [{ clipPath: inset(from.tick, here, from.tick.width / 2) }, { clipPath: "inset(0px 0px 0px 0px round 16px)" }], GROW_MS),
        play(tick.current, [{ opacity: 1 }, { opacity: 0 }], 300, 100),
        cover.current ? play(cover.current, [{ opacity: 1 }, { opacity: 0 }], 550, 400) : undefined,
        ...[...popup.children].filter((other) => other !== box.current).map((other) => play(other, [{ opacity: 0 }, { opacity: 1 }], 350, 750)),
      ];
    });
    return () => {
      stopped = true;
      for (const animation of running) animation?.cancel();
    };
  }, [from]);

  return (
    <div ref={box} className="relative mt-3">
      {children}
      {from && (
        <div ref={cover} aria-hidden="true" className="pointer-events-none absolute inset-0 bg-brand text-white opacity-0">
          <span ref={tick} className="absolute flex size-24 items-center justify-center opacity-0 [&>svg]:size-14 [&>svg]:stroke-[2.5]">
            <MenuIcon name="tick" />
          </span>
        </div>
      )}
    </div>
  );
}
