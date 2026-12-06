/**
 * SudokuPad draws a line in a colour and does not say what the colour means: the setter says it in the rules text.
 * When the text does not settle it, the stored solution can be asked. A rule is a candidate for a colour if every
 * line of that colour satisfies it in the stored solution. That makes the rule possible, not certain, so a guess is
 * made only with enough evidence and is reported.
 */

export type GuessKind =
    | "palindrome"
    | "region"
    | "zipper"
    | "doubleArrow"
    | "entropic"
    | "modular"
    | "parity"
    | "closeWhisper"
    | "whisper"
    | "renban"
    | "nabner"
    | "thermo"
    | "slow";

export type GuessLine = {
    /** The cells along the line, in drawing order. */
    cells: readonly string[];
};

export type GuessOptions = {
    /** The grid size: entropic and modular lines need a size that thirds divide. */
    size: number;
    /** The most that neighbours may differ on a "Chinese whisper", when the rules text says it. */
    closeMax?: number;
    solution: Readonly<Record<string, number>>;
    whisperMin: number;
    /** The box of a cell (a region sum line is cut at box borders). */
    boxOf: (cell: string) => string;
    /** Where thermometer bulbs are drawn. A thermometer starts at its bulb. */
    bulbs: ReadonlySet<string>;
    rulesText: string;
};

export type Guess = { kind: GuessKind; alsoFits: GuessKind[] };

/** In order of strictness: the first candidate that fits is the one that removes the most grids. */
const ORDER: readonly GuessKind[] = [
    "palindrome",
    "region",
    "zipper",
    "doubleArrow",
    "entropic",
    "modular",
    "parity",
    "closeWhisper",
    "whisper",
    "renban",
    "nabner",
    "thermo",
    "slow",
];

const NAMED: Readonly<Record<GuessKind, RegExp>> = {
    palindrome: /palindrom|mirror/i,
    region: /region[- ]?sum|box borders?/i,
    zipper: /zipper/i,
    doubleArrow: /double[- ]arrows?/i,
    parity: /parity/i,
    closeWhisper: /chinese|dutch|close whisper/i,
    entropic: /entropic|entropy/i,
    modular: /modular|mod(ulo)? ?3/i,
    whisper: /whisper/i,
    renban: /renban|consecutive/i,
    nabner: /nabner/i,
    thermo: /thermo/i,
    slow: /\bslow\b/i,
};

const digitsOf = (cells: readonly string[], solution: Readonly<Record<string, number>>): number[] | undefined => {
    const out = cells.map((c) => solution[c]);
    return out.every((d) => d !== undefined) ? out : undefined;
};

/** Does one line satisfy the rule? `undefined` means that the line cannot test it (it proves nothing). */
const fits = (kind: GuessKind, cells: readonly string[], opts: GuessOptions): boolean | undefined => {
    const d = digitsOf(cells, opts.solution);
    if (!d || d.length < 2) return undefined;
    switch (kind) {
        case "palindrome":
            return d.every((v, i) => v === d[d.length - 1 - i]);
        case "zipper": {
            // Pairs equally far from the centre have one sum. On an odd line the centre digit is that sum.
            if (d.length < 4) return undefined;
            const sum = d[0] + d[d.length - 1];
            const pairs = d.slice(0, Math.floor(d.length / 2)).every((v, i) => v + d[d.length - 1 - i] === sum);
            return pairs && (d.length % 2 === 0 || d[(d.length - 1) / 2] === sum);
        }
        case "entropic":
        case "modular": {
            if (opts.size % 3 !== 0 || d.length < 3) return undefined;
            const third = opts.size / 3;
            const group = (v: number) => (kind === "entropic" ? Math.floor((v - 1) / third) : v % 3);
            return d.every((_, i) => i < 2 || new Set([d[i - 2], d[i - 1], d[i]].map(group)).size === 3);
        }
        case "doubleArrow":
            // The two ends are circles. Their sum is the sum of the digits between them.
            return d.length >= 3 && d[0] + d[d.length - 1] === d.slice(1, -1).reduce((a, b) => a + b, 0);
        case "parity":
            return d.every((v, i) => i === 0 || (v + d[i - 1]) % 2 === 1);
        case "closeWhisper":
            return (
                opts.closeMax !== undefined && d.every((v, i) => i === 0 || Math.abs(v - d[i - 1]) <= opts.closeMax!)
            );
        case "whisper":
            return d.every((v, i) => i === 0 || Math.abs(v - d[i - 1]) >= opts.whisperMin);
        case "nabner":
            return (
                new Set(d).size === d.length && d.every((a, i) => d.every((b, j) => j <= i || Math.abs(a - b) !== 1))
            );
        case "renban":
            return new Set(d).size === d.length && Math.max(...d) - Math.min(...d) === d.length - 1;
        case "thermo":
        case "slow": {
            const up = (xs: number[]) =>
                xs.every((v, i) => i === 0 || (kind === "thermo" ? v > xs[i - 1] : v >= xs[i - 1]));
            const first = opts.bulbs.has(cells[0]);
            const last = opts.bulbs.has(cells[cells.length - 1]);
            if (last && !first) return up([...d].reverse());
            if (first && !last) return up(d);
            return up(d) || up([...d].reverse());
        }
        case "region": {
            if (new Set(cells).size !== cells.length) return undefined; // a line that crosses itself
            const sums: number[] = [];
            let box: string | undefined;
            cells.forEach((c, i) => {
                const b = opts.boxOf(c);
                if (b !== box) sums.push(0);
                box = b;
                sums[sums.length - 1] += d[i];
            });
            return sums.length < 2 ? undefined : sums.every((s) => s === sums[0]);
        }
    }
};

/**
 * What the lines of one colour mean, or undefined when the solution cannot say. One colour has one meaning, so a
 * candidate has to fit every line of it, and at least one line has to be able to test it.
 */
export const guessLineKind = (lines: readonly GuessLine[], opts: GuessOptions): Guess | undefined => {
    const survivors = ORDER.filter((kind) => {
        const results = lines.map((l) => fits(kind, l.cells, opts));
        return results.every((r) => r !== false) && results.some((r) => r === true);
    });
    if (survivors.length === 0) return undefined;
    const named = survivors.filter((k) => NAMED[k].test(opts.rulesText));
    if (named.length > 0) return { kind: named[0], alsoFits: survivors.filter((k) => k !== named[0]) };
    // A slow thermometer is only the answer when no strict one fits (a strict one fits the slow rule too).
    return { kind: survivors[0], alsoFits: survivors.slice(1) };
};
