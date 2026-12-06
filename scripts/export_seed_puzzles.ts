/** Prints the bundled puzzles as a JSON array on stdout. `api/tools/seed` publishes them to a dev database. */
import { listPuzzles } from "@/engine/puzzles/index.ts";

process.stdout.write(JSON.stringify(listPuzzles()));
