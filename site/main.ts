import { parse } from "yaml";
import config from "../example/slideguide.config.ts";
import { mount, type Controller } from "../src/player.ts";
import { validateGuide } from "../src/validate.ts";

// Only the example folder's images are served here; a remote image works as it does anywhere.
const AVAILABLE: string[] = await (await fetch("assets/images.json")).json();
for (const el of document.querySelectorAll(".images")) el.textContent = AVAILABLE.join(", ");

/** One demo: an editor with the guide and its stylesheet as tabs, beside the real player. Each demo is independent. */
function setup(root: HTMLElement) {
  const id = root.dataset.demo!;
  const demo = root.querySelector<HTMLElement>(".demo")!;
  const status = root.querySelector<HTMLElement>(".status")!;
  const yaml = root.querySelector<HTMLTextAreaElement>('textarea[data-kind="yaml"]')!;
  const css = root.querySelector<HTMLTextAreaElement>('textarea[data-kind="css"]')!;
  const tabs = [...root.querySelectorAll<HTMLButtonElement>(".tab")];
  const initial = { yaml: yaml.value, css: css.value };

  // The stylesheet applies to this demo only: @scope keeps its selectors (and the player's defaults still lose to them).
  const style = document.head.appendChild(document.createElement("style"));
  const applyCss = () => (style.textContent = `@scope (#${id}-demo) {\n${css.value}\n}`);

  let player: Controller | undefined;
  let playing = "";

  const setStatus = (message: string, error = false) => {
    status.textContent = message;
    status.toggleAttribute("data-error", error);
  };

  let updates = 0;

  async function update(restart = false) {
    const mine = ++updates;
    const text = yaml.value;
    if (text === playing && !restart) return;
    try {
      const guide = validateGuide(parse(text), config);
      const missing = guide.slides.findIndex((s) => !/^https:\/\//.test(s.image) && !AVAILABLE.includes(s.image));
      if (missing >= 0) throw new Error(`slides.${missing}.image: "${guide.slides[missing]!.image}" is not here. Use ${AVAILABLE.join(", ")}, or an https:// URL`);
      // The frame takes the shape of the first screenshot, so none of it is cut off. It has to be set before mounting:
      // the camera steps measure the frame.
      const image = guide.slides[0]!.image;
      const probe = new Image();
      probe.src = /^https:\/\//.test(image) ? image : "assets/" + encodeURI(image);
      await probe.decode().catch(() => {}); // an image that does not load keeps the last shape
      if (mine !== updates) return; // the text changed while it loaded
      if (probe.naturalWidth) demo.style.setProperty("--ar", String(probe.naturalWidth / probe.naturalHeight));
      const at = restart ? 0 : Math.min(player?.index ?? 0, guide.slides.length - 1);
      player?.destroy();
      player = mount(demo, guide, { base: "assets/", config, start: at, playWhenVisible: "playWhenVisible" in root.dataset });
      playing = text;
      setStatus(`Valid: ${guide.slides.length} slide${guide.slides.length === 1 ? "" : "s"}.`);
    } catch (e) {
      // Keep the last good slideshow playing; show what is wrong with the text.
      setStatus(e instanceof Error ? e.message : String(e), true);
    }
  }

  function select(tab: HTMLButtonElement) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      root.querySelector<HTMLTextAreaElement>("#" + t.getAttribute("aria-controls"))!.hidden = !on;
    }
  }
  for (const tab of tabs) {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const next = tabs[(tabs.indexOf(tab) + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]!;
      select(next);
      next.focus();
    });
  }

  let timer: ReturnType<typeof setTimeout>;
  yaml.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => update(), 450);
  });
  css.addEventListener("input", applyCss);

  // Tab inserts two spaces instead of leaving the field, except right after Escape (so keyboard users are not trapped).
  for (const field of [yaml, css]) {
    field.addEventListener("keydown", (e) => {
      if (e.key === "Escape") field.dataset.free = "1";
      else if (e.key === "Tab" && !e.shiftKey && !field.dataset.free) {
        e.preventDefault();
        field.setRangeText("  ", field.selectionStart, field.selectionEnd, "end");
        field.dispatchEvent(new Event("input"));
      } else if (e.key !== "Tab" && e.key !== "Shift") delete field.dataset.free;
    });
  }

  root.querySelector(".reset")!.addEventListener("click", () => {
    yaml.value = initial.yaml;
    css.value = initial.css;
    applyCss();
    update(true);
  });

  applyCss();
  update(true);
}

for (const root of document.querySelectorAll<HTMLElement>("[data-demo]")) setup(root);

// Copy buttons: `data-copy` is a selector for the element whose text is copied.
for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-copy]")) {
  button.addEventListener("click", async () => {
    const text = document.querySelector(button.dataset.copy!)?.textContent ?? "";
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Select and copy";
    }
    setTimeout(() => (button.textContent = "Copy"), 1800);
  });
}
