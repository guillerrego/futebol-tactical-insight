import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import viteReact from "@vitejs/plugin-react";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";

// Configuração própria (antes: @lovable.dev/vite-tanstack-config).
// Build para Cloudflare Workers; saída em dist/ (wrangler.jsonc aponta para ela).
export default defineConfig(({ command, mode }) => {
  const envDefine: Record<string, string> = {};
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), "VITE_"))) {
    envDefine[`import.meta.env.${k}`] = JSON.stringify(v);
  }

  return {
    define: envDefine,
    css: { transformer: "lightningcss" },
    resolve: {
      alias: { "@": `${process.cwd()}/src` },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    optimizeDeps: {
      include: ["react", "react-dom", "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime"],
    },
    server: { host: "::", port: 8080 },
    plugins: [
      tailwindcss(),
      tsConfigPaths({ projects: ["./tsconfig.json"] }),
      tanstackStart({
        server: { entry: "server" },
        importProtection: {
          behavior: "error",
          client: { files: ["**/server/**"], specifiers: ["server-only"] },
        },
      }),
      ...(command === "build"
        ? [
            nitro({
              preset: "cloudflare-module",
              output: { dir: "dist", serverDir: "dist/server", publicDir: "dist/client" },
              cloudflare: { nodeCompat: true, deployConfig: true, wrangler: { name: "craque-ia", limits: { subrequests: 10000, cpu_ms: 60000 },
      // Mantém as variáveis criadas no painel da Cloudflare a cada deploy (16/12/2026: as do Telegram sumiram num deploy).
      keep_vars: true, observability: { logs: { enabled: true, invocation_logs: true } } } },
            }),
          ]
        : []),
      viteReact(),
    ],
  };
});
