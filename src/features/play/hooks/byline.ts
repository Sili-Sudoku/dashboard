import { sourceHost } from "@/engine/runtime/source_link.ts";

/** The line under the title: who made the puzzle, or where it comes from. */
export const bylineOf = (author: string | undefined, source: URL | undefined, owner: string | undefined) =>
    author ? `by ${author}` : source ? `from ${sourceHost(source.href)}` : owner ? `by ${owner}` : undefined;
