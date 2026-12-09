import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    sourcemap: false,
  },
  test: {
    coverage: {
      provider: "v8",
      thresholds: { lines: 60 },
      include: ["api/**", "src/lib/**"],
    },
  },
});
