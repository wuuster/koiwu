import { defineConfig } from "@playwright/test"

export default defineConfig({
  testDir: ".",
  use: { baseURL: "http://127.0.0.1:4179" },
  webServer: {
    command: "npm run build && npm run preview -- --host 127.0.0.1 --port 4179 --strictPort",
    url: "http://127.0.0.1:4179",
  },
})
