import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import tailwind from "tailwindcss";
import { loadEnv } from "vite";
export default ({ mode }) => {
  const env = loadEnv(mode, process.cwd(), [
    "VITE_",
    "CLERK_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  ]);
  // The offline Playwright suite explicitly disables Clerk.
  const key =
    process.env.VITE_CLERK_PUBLISHABLE_KEY ??
    (env.VITE_CLERK_PUBLISHABLE_KEY ||
      env.CLERK_PUBLISHABLE_KEY ||
      env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
      "");
  const domain =
    env.VITE_CLERK_DOMAIN ||
    Buffer.from(key.replace(/^pk_(test|live)_/, ""), "base64")
      .toString()
      .replace(/\$$/, "");
  if (key && (!/^pk_(test|live)_/.test(key) || !/^[a-z0-9.-]+$/i.test(domain)))
    throw Error("Check Clerk publishable key and frontend domain");
  return {
    define: {
      "import.meta.env.VITE_CLERK_PUBLISHABLE_KEY": JSON.stringify(key),
      "import.meta.env.VITE_CLERK_DOMAIN": JSON.stringify(domain),
    },
    root: "frontend",
    envDir: "..",
    server: { port: 8000, strictPort: true },
    css: {
      postcss: {
        plugins: [
          tailwind({
            content: ["./frontend/**/*.{html,js}"],
            darkMode: "class",
          }),
        ],
      },
    },
    build: {
      outDir: "../dist",
      emptyOutDir: true,
      rollupOptions: {
        input: readdirSync("frontend")
          .filter((p) => p.endsWith(".html"))
          .map((p) => resolve("frontend", p)),
      },
    },
  };
};
