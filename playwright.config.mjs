export default {
  testDir: "tests",
  testMatch: "**/*.spec.mjs",
  use: {
    baseURL: "http://127.0.0.1:8011",
    ...(process.platform === "win32" ? { channel: "chrome" } : {}),
  },
  webServer: {
    command:
      "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 8011 --bypass-lock",
    url: "http://127.0.0.1:8011",
    env: {
      VITE_API_URL: "http://127.0.0.1:8012",
      VITE_CLERK_DOMAIN: "",
      VITE_CLERK_PUBLISHABLE_KEY: "",
    },
  },
};
