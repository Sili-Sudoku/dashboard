/**
 * `validate-puzzle`: puzzle JSON on stdin, one Verdict as JSON on stdout.
 * A bad puzzle is a verdict and exit code 0. Exit code 1 means the tool itself failed.
 */
import { MAX_INPUT_BYTES, validatePuzzle } from "@/tools/validate_puzzle.ts";

const readStdin = async (): Promise<string> => {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
        size += chunk.length;
        // Stop reading early. The verdict only needs to know that the input is too large.
        if (size > MAX_INPUT_BYTES) return "x".repeat(MAX_INPUT_BYTES + 1);
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
};

try {
    const verdict = await validatePuzzle(await readStdin());
    process.stdout.write(JSON.stringify(verdict) + "\n");
} catch (err) {
    process.stderr.write(`validate-puzzle failed: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
}
