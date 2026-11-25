/** Runs a TypeScript script that imports from src/ with the `@/` alias, which plain Node cannot resolve. */
import { build } from "esbuild";

const entry = process.argv[2];
if (!entry) throw new Error("usage: node scripts/run_bundled.ts <script.ts> [args]");
const { outputFiles } = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    target: "node24",
    alias: { "@": "./src" },
    outfile: "bundled.mjs",
    logLevel: "warning",
});
const code = outputFiles[0]?.text ?? "";
await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
