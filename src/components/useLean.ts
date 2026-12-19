import { useEffect, useRef } from "react";

/** How close the pointer has to be, from the centre of the element */
const REACH_PX = 160;
/** Share of the distance travelled when the pointer is right on top */
const PULL = 0.1;

/**
 * Sets --lean-x and --lean-y on an element as a mouse moves near it. Writes
 * straight to the element, so moving the mouse never re-renders React.
 */
export const useLean = (enabled: boolean) => {
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)");

    const lean = (x: number, y: number) => {
      element.style.setProperty("--lean-x", `${x.toFixed(1)}px`);
      element.style.setProperty("--lean-y", `${y.toFixed(1)}px`);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || still?.matches) return lean(0, 0);
      const box = element.getBoundingClientRect();
      const x = event.clientX - (box.left + box.width / 2);
      const y = event.clientY - (box.top + box.height / 2);
      // Fades to nothing at the edge of reach, so there is no jump
      const pull = PULL * Math.max(0, 1 - Math.hypot(x, y) / REACH_PX);
      lean(x * pull, y * pull);
    };
    const onLeave = () => lean(0, 0);

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      onLeave();
    };
  }, [enabled]);

  return ref;
};
