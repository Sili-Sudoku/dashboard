/** The part of a warning that is the same for every item of one kind: the place and the numbers are cut off. */
const kindOf = (line: string): string =>
    line
        .replace(/ at -?\d[\d.,]*/g, "")
        .replace(/ \((?:width [\d.]+|\d+ points|\{.*?\})\)/g, "")
        .replace(/ \(\d+ points\)/g, "");

/**
 * Joins the warnings of one kind into one line with a count: 32 lines about overlays at 32 places become
 * "an overlay of an unknown kind was drawn without a rule (×32)". The order of first use stays.
 */
export const groupWarnings = (lines: readonly string[]): string[] => {
    const counts = new Map<string, number>();
    for (const line of lines) {
        const kind = kindOf(line);
        counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    return [...counts].map(([kind, n]) => (n > 1 ? `${kind} (×${n})` : kind));
};
