import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@content": fileURLToPath(new URL("./content", import.meta.url)),
      // The real package throws on import anywhere but a React Server
      // Component — which is the point of it in the app and the opposite of
      // useful under vitest, where a content loader is exactly what a test
      // wants to call. Node has no `react-server` export condition to make
      // it a no-op, so alias it to one here.
      "server-only": fileURLToPath(new URL("./src/lib/testing/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // .tsx so a component can be rendered to markup and asserted on —
    // the listening review transcript is the first that needed it.
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "scripts/**/*.test.mjs"],
  },
});
