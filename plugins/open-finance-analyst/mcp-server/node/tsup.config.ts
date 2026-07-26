import { defineConfig } from "tsup";

export default defineConfig({
  banner: { js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);' },
  clean: true,
  entry: ["src/index.ts"],
  external: ["@aws-sdk/client-s3", "@napi-rs/canvas", "canvas", "path2d"],
  format: ["esm"],
  noExternal: [/^(?!@aws-sdk\/client-s3$|@napi-rs\/canvas$|canvas$|path2d$).*/],
  outDir: "dist",
  platform: "node",
  target: "node18",
});
