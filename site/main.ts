import { parse } from "yaml";
import config from "../example/slideguide.config.ts";
import { mount, type Controller } from "../src/player.ts";
import { validateGuide } from "../src/validate.ts";

// The demo: the real player. The guide comes from the editor, validated with the same schema the CLI uses.
const demo = document.getElementById("demo")!;
const editor = document.getElementById("yaml") as HTMLTextAreaElement;
const status = document.getElementById("status")!;
const initial = editor.value;

// Only the example folder's images are served here; a remote image works as it does anywhere.
const AVAILABLE: string[] = await (await fetch("assets/images.json")).json();
for (const el of document.querySelectorAll(".images")) el.textContent = AVAILABLE.join(", ");

let player: Controller | undefined;
let playing = "";

function setStatus(message: string, error = false) {
  status.textContent = message;
  if (error) status.setAttribute("data-error", "");
  else status.removeAttribute("data-error");
}

function update() {
  const text = editor.value;
  if (text === playing) return;
  try {
    const guide = validateGuide(parse(text), config);
    const missing = guide.slides.map((s) => s.image).filter((i) => !/^https:\/\//.test(i) && !AVAILABLE.includes(i));
    if (missing.length) throw new Error(`slides.${guide.slides.findIndex((s) => s.image === missing[0])}.image: "${missing[0]}" is not here. Use ${AVAILABLE.join(", ")}, or an https:// URL`);
    const at = Math.min(player?.index ?? 0, guide.slides.length - 1);
    player?.destroy();
    player = mount(demo, guide, { base: "assets/", config, start: at });
    playing = text;
    setStatus(`Valid: ${guide.slides.length} slide${guide.slides.length === 1 ? "" : "s"}.`);
  } catch (e) {
    // Keep the last good slideshow playing; show what is wrong with the text.
    setStatus(e instanceof Error ? e.message : String(e), true);
  }
}

let timer: ReturnType<typeof setTimeout>;
editor.addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(update, 450);
});
editor.addEventListener("keydown", (e) => {
  // Tab inserts two spaces instead of leaving the field, except with Escape pressed first (so keyboard users are not trapped).
  if (e.key === "Escape") editor.dataset.free = "1";
  else if (e.key === "Tab" && !e.shiftKey && !editor.dataset.free) {
    e.preventDefault();
    editor.setRangeText("  ", editor.selectionStart, editor.selectionEnd, "end");
    editor.dispatchEvent(new Event("input"));
  } else if (e.key !== "Tab" && e.key !== "Shift") delete editor.dataset.free;
});
document.getElementById("reset")!.addEventListener("click", () => {
  editor.value = initial;
  update();
});
update();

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
