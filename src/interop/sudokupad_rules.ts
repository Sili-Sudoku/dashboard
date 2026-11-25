/**
 * Setters write each rule as a heading ("Skyscrapers: ..."). The importer builds only some rules, so the headings
 * that it has no rule for are the rules to recreate by hand. This reads those names from the rules text.
 */

/** The rules that the importer builds. A heading that matches one of these is not reported. */
const BUILT = [
    /killer|sum cages?|^cages?$/,
    /thermo/,
    /\bgerman\b|^whispers?\b/,
    /renban/,
    /region[- ]?sum/,
    /^arrows?$/,
    /kropki|consecutive pairs?/,
    /between/,
    /^duality$/,
    /entropic/,
    /palindrome/,
    /zipper/,
    /modular/,
    /\bxv\b|^x\/v|^x and v/,
    /diagonal|^sudoku-x$|^x$/,
    /knight/,
    /\bking\b/,
    /quadruple/,
];

/** The outside clue rules, by the name of the rule that the importer built, and the headings they answer to. */
const OUTSIDE_NAMES: Readonly<Record<string, RegExp>> = {
    sum: /little killer|liars?/,
    skyscraper: /skyscraper/,
    numberedRooms: /numbered room/,
    xsum: /x-?\s?sums?/,
    sandwich: /sandwich/,
    "Counting circles": /counting circles?/,
    "Look and say": /look[- ]and[- ]say/,
    "Parity line": /parity lines?/,
    "Double arrow": /double arrows?/,
    "Chinese whispers": /chinese whisper/,
    "Nabner line": /nabner/,
    "Anti-quadruple": /anti-?quadruple/,
    "Different cage totals": /killer[- ]|cages?/,
    disjointgroups: /disjoint/,
    nonconsecutive: /non-?consecutive/,
    "Sum dot": /sum dots?/,
    "Ciphered sum": /sum dots?/,
    "Triple sum": /triple/,
    "Hot cage sum": /hot friendly|friendly/,
    Intersection: /intersection/,
    Search: /search/,
    Hits: /hits?/,
    Clone: /clones?/,
    Coordinates: /coordinates?|cages?/,
    "Index line": /index/,
    Primesweeper: /prime/,
    Zone: /zones?/,
    "Non-repeating arrow": /non-?repeating/,
    "Antagonist lines": /antagonist/,
    Multiple: /multiple/,
    "Same digit": /killer|cages?/,
    Indexing: /index/,
    "Delimited counting": /delimited counting/,
    "Line length": /anti-?referenced|line length/,
    "Line sum": /line sum/,
    "Equal line sums": /line sums?/,
    "Same parity": /parity/,
};

/** Not a rule: the text around the rules. */
const NOT_A_RULE =
    /^(note|example|for clarity|rules?|hints?|tips?|hello|credits?|thanks|solution|puzzle|sudoku|normal|standard)\b|sudoku|\d/i;

const isTitleCase = (name: string): boolean => name.split(/[\s]+/).every((w) => w.length <= 3 || /^[A-Z]/.test(w));

/** The rule names in the text that the importer has no rule for, in the order they appear. */
export const unreadRuleNames = (rulesText: string, builtNames: readonly string[] = []): string[] => {
    const text = rulesText.replace(/\s+/g, " ");
    const seen = new Set<string>();
    const out: string[] = [];
    for (const m of text.matchAll(/(?:^|[.!?)] |\s)([A-Z][\w'’\-/ ]{2,40}):\s/g)) {
        const name = m[1].trim();
        const key = name.toLowerCase();
        if (seen.has(key) || NOT_A_RULE.test(name) || name.split(" ").length > 5 || !isTitleCase(name)) continue;
        seen.add(key);
        // Parity lines are only built on 9x9 grids.
        const built = BUILT.some((p) => p.test(key)) || builtNames.some((n) => OUTSIDE_NAMES[n]?.test(key));
        if (!built) out.push(name);
    }
    return out;
};
