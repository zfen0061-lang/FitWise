import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "**/flow.spec.ts",
  workers: 1,
  use: { channel: process.platform === "win32" ? "chrome" : undefined },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
