/** Bundles the validate-puzzle command into one executable file: dist-tools/validate-puzzle. Needs Node 24 to run. */
import { build } from "esbuild";
import { chmodSync } from "node:fs";

const out = "dist-tools/validate-puzzle";
await build({
    entryPoints: ["src/tools/validate_puzzle_cli.ts"],
    outfile: out,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node24",
    banner: { js: "#!/usr/bin/env node" },
    alias: { "@": "./src" },
    logLevel: "warning",
});
chmodSync(out, 0o755);
console.log(`built ${out}`);
