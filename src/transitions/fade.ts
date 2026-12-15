import { defineTransition } from "../config.ts";

/** The new slide fades in on top of the old one, which stays opaque underneath until it is done. */
export const fade = defineTransition({
  name: "fade",
  animate: ({ to, duration }) => to.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing: "ease" }),
});
