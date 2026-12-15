const NS = "http://www.w3.org/2000/svg";

/** Easing of a mark being drawn, and of the camera moving. */
export const EASE_DRAW = "cubic-bezier(.5,0,.3,1)";
export const EASE_VIEW = "cubic-bezier(.6,0,.2,1)";

/** Creates an SVG element with attributes and adds it to `parent`. */
export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  parent.append(el);
  return el;
}

/**
 * Line width of a mark, in image pixels, as an attribute so the page's CSS (`.sg-ellipse { stroke-width }`) can override it.
 * 0.32% of the image width, about 5.5px on a 1720px screenshot.
 */
export const lineWidth = (imageWidth: number) => 0.0032 * imageWidth;

/** Reveals an outline (a shape with `pathLength`) from its start to its end: a dash that slides away. */
export function drawLine(el: SVGGeometryElement, { at, duration }: { at: number; duration: number }): Animation {
  el.setAttribute("pathLength", "1");
  el.style.strokeDasharray = "1";
  // A fully hidden dash still leaves a dot where the line starts when the stroke has round caps, so the mark is also transparent until it begins.
  return el.animate(
    [
      { strokeDashoffset: 1, opacity: 0, offset: 0 },
      { strokeDashoffset: 1, opacity: 1, offset: 0.001, easing: EASE_DRAW },
      { strokeDashoffset: 0, opacity: 1, offset: 1 },
    ],
    { delay: at, duration, fill: "both" },
  );
}
