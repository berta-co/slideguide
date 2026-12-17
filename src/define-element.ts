import type { Config } from "./config.ts";
import { attach, type Controller } from "./player.ts";

/**
 * Registers `<slide-guide>`, which wraps the markup `toHtml` writes and adds the behavior to it while it is on the page.
 * The first call decides the config; later ones do nothing.
 */
export function defineSlideGuide(config: Config) {
  if (typeof customElements === "undefined" || customElements.get("slide-guide")) return;
  customElements.define(
    "slide-guide",
    class extends HTMLElement {
      static observedAttributes = ["guide"];
      #controller?: Controller;
      #waiting?: () => void;

      connectedCallback() {
        this.#start();
      }

      disconnectedCallback() {
        this.#stop();
      }

      attributeChangedCallback(_: string, before: string | null) {
        if (before === null || !this.isConnected) return; // the first value is read when the element connects
        this.#stop();
        this.#start();
      }

      /** The controller, once attached: `go`, `next`, `previous`, `replay`. */
      get controller() {
        return this.#controller;
      }

      #start() {
        // The element can be there before its children are: while the page is being parsed, or when a framework fills it later.
        if (document.readyState === "loading") {
          const listener = () => this.#start();
          document.addEventListener("DOMContentLoaded", listener, { once: true });
          this.#waiting = () => document.removeEventListener("DOMContentLoaded", listener);
        } else if (!this.querySelector(".sg")) {
          const observer = new MutationObserver(() => {
            if (!this.querySelector(".sg")) return;
            observer.disconnect();
            this.#start();
          });
          observer.observe(this, { childList: true, subtree: true });
          this.#waiting = () => observer.disconnect();
        } else {
          try {
            this.#controller = attach(this, { config, playWhenVisible: this.hasAttribute("play-when-visible") });
          } catch (e) {
            console.error("slideguide: could not start <slide-guide>", e);
          }
        }
      }

      #stop() {
        this.#waiting?.();
        this.#controller?.destroy();
        this.#waiting = this.#controller = undefined;
      }
    },
  );
}
