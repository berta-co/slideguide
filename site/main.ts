import config from "../example/slideguide.config.ts";
import { mount } from "../src/player.ts";

// The demo: the real player, on the example guide (written to guide.json by the build).
const guide = await (await fetch("guide.json")).json();
mount(document.getElementById("demo")!, guide, { base: "assets/", config });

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
