import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";

// The spring that pulls a card to its place. More stiffness is faster; less damping swings further
// past the place before it settles.
const STIFFNESS = 260;
const DAMPING = 27;
const STEP = 0.002; // seconds. Small steps keep the spring the same on slow and fast screens
const TO_ARROW = 12; // pixels between the card and the arrows beside it
const SHADOW = 60; // room for the card's shadow above and below

export const lessMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Swaps what a popup shows like swiping between photos: the whole card leaves on one side and the
// next one follows right behind it. On a computer they are seen only between the two arrows, as if
// through a window. On a phone the arrows are below, so the window is as wide as the screen.
//
// All cards hang on one strip that a spring pulls into place. Going on during a swipe only makes the
// strip longer: it keeps its place and its speed, so nothing jumps. "strip" is an empty box above
// the popup, for copies of the cards that are leaving.
export function useSwipe() {
  const strip = useRef<HTMLDivElement>(null);
  const move = useRef({ at: 0, speed: 0, frame: 0, copies: [] as { card: HTMLElement; from: number }[] });
  useEffect(() => () => cancelAnimationFrame(move.current.frame), []);

  function swipe(towards: "previous" | "next", change: () => void) {
    const box = strip.current;
    const popup = box?.closest("dialog");
    if (!box || !popup || lessMotion()) return change();
    const now = move.current;
    cancelAnimationFrame(now.frame);

    // Measured without the movement of a swipe that is still going on.
    popup.style.translate = "";
    const { top, left, width, height } = popup.getBoundingClientRect();
    const gap = left < 2 * TO_ARROW ? left : TO_ARROW;
    Object.assign(box.style, { left: `${left - gap}px`, width: `${width + 2 * gap}px` });

    const card = document.createElement("div");
    card.className = "absolute overflow-hidden rounded-xl bg-raised p-5 shadow-xl";
    Object.assign(card.style, { top: `${top}px`, left: `${gap}px`, width: `${width}px`, height: `${height}px` });
    card.append(...[...popup.children].filter((child) => !child.hasAttribute("popover")).map((child) => child.cloneNode(true)));
    for (const copy of card.querySelectorAll("[id]")) copy.removeAttribute("id"); // an id may exist only once
    box.append(card);
    card.scrollTop = popup.scrollTop;

    flushSync(change); // draws the next one now, before anything moves
    popup.scrollTop = 0;

    // Every place is counted from the popup, which is now one card further along the strip.
    const oneCard = (width + gap) * (towards === "next" ? 1 : -1);
    now.at += oneCard;
    now.copies = [...now.copies, { card, from: 0 }].map(({ card, from }) => ({ card, from: from - oneCard }));

    function draw() {
      if (!popup) return;
      popup.style.translate = `${now.at}px`;
      // The clip moves with the popup, so it has to shrink by as much to keep the window in place.
      popup.style.clipPath = `inset(${-SHADOW}px ${now.at - gap}px ${-SHADOW}px ${-now.at - gap}px)`;
      now.copies = now.copies.filter(({ card, from }) => {
        const place = now.at + from;
        const isSeen = from !== 0 && Math.abs(place) < Math.abs(oneCard);
        if (isSeen) card.style.translate = `${place}px`;
        else card.remove();
        return isSeen;
      });
    }

    let before: number | undefined;
    function tick(time: number) {
      // At most 32 ms at once, so a slow moment pauses the swipe instead of skipping a part of it.
      const passed = Math.min(before === undefined ? 16 : time - before, 32) / 1000;
      before = time;
      for (let done = 0; done < passed; done += STEP) {
        now.speed += (-STIFFNESS * now.at - DAMPING * now.speed) * STEP;
        now.at += now.speed * STEP;
      }
      if (Math.abs(now.at) < 0.3 && Math.abs(now.speed) < 10) return rest();
      draw();
      now.frame = requestAnimationFrame(tick);
    }
    function rest() {
      Object.assign(now, { at: 0, speed: 0, copies: [] });
      box?.replaceChildren();
      popup?.style.removeProperty("translate");
      popup?.style.removeProperty("clip-path");
    }
    draw();
    now.frame = requestAnimationFrame(tick);
  }

  return { strip, swipe };
}
