import { defineTransition } from "../config.ts";

/** The old slide leaves sideways while the new one comes in behind it; going back reverses the direction. */
export const slide = defineTransition({
  name: "slide",
  animate: ({ from, to, direction, duration }) => {
    const timing = { duration, easing: "ease", fill: "forwards" } as const; // fill: no flash of the old slide before cleanup
    return [
      from.animate([{ transform: "none" }, { transform: `translateX(${-100 * direction}%)` }], timing),
      to.animate([{ transform: `translateX(${100 * direction}%)` }, { transform: "none" }], timing),
    ];
  },
});
