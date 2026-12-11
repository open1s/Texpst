import { build } from "esbuild";

build({
  entryPoints: ["./src/features/zen-editor/webview/bootstrap.ts"],
  bundle: true,
  outfile: "./out/zen-editor.js",
  format: "iife",
  target: ["es2020"],
  loader: { ".wasm": "file" },
  define: {
    global: "globalThis",
  },
}).catch(() => process.exit(1));
