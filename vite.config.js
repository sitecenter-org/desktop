import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(async () => ({
  plugins: [
    sveltekit(),
    // Safety net: if the Svelte plugin's CSS cache is cold (e.g. during startup),
    // its load hook returns nothing for virtual ?svelte&type=style modules, causing
    // Vite to read the raw .svelte file and feed it to PostCSS as CSS. Return empty
    // CSS here so PostCSS never sees <script> content; the real CSS arrives via HMR
    // once the component compiles.
    {
      name: "svelte-css-cold-start-fallback",
      load(/** @type {string} */ id) {
        if (id.includes(".svelte") && /[?&]type=style/.test(id)) {
          return { code: "", map: null };
        }
      },
    },
  ],

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
