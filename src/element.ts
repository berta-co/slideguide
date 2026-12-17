// `import "@berta.co/slideguide/element"` registers <slide-guide> with the default config. For your own steps and transitions,
// call `defineSlideGuide(config)` instead (`slideguide build` does that with your slideguide.config.*).
import { defaultConfig } from "./defaults.ts";
import { defineSlideGuide } from "./define-element.ts";

defineSlideGuide(defaultConfig);
export { defineSlideGuide };
