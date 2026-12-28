import { type MouseEvent, type PointerEvent, useRef } from "react";

const isOutside = ({ target, currentTarget, clientX, clientY }: MouseEvent<HTMLDialogElement>) => {
  const box = currentTarget.getBoundingClientRect();
  return target === currentTarget && (clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom);
};

// For a <dialog>: the dimmed page around it counts as part of the dialog, so its position decides.
// The press must also start outside. Otherwise selecting text and letting go outside would close it.
export function useOutsideClick(close: () => void) {
  const startedOutside = useRef(false);
  return {
    onPointerDown: (event: PointerEvent<HTMLDialogElement>) => {
      startedOutside.current = isOutside(event);
    },
    onClick: (event: MouseEvent<HTMLDialogElement>) => {
      if (startedOutside.current && isOutside(event)) close();
    },
  };
}
