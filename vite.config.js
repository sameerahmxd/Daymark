import { defineConfig } from "vite";

// Amplify injects only these public client settings into the build.
export default defineConfig({
  define: {
    __BACKEND_URL__: JSON.stringify(process.env.AMPLIFY_BACKEND_URL || ""),
    __PUBLISHABLE_KEY__: JSON.stringify(
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY || "",
    ),
  },
});
