/**
 * A cage with a number in its corner is a killer cage only when the rules say so. Some puzzles give the number another
 * meaning: "look and say" (13 says one 3), or a sum with digits that may repeat. The stored solution says which rules
 * the numbers obey, and a rule is used only if it fits every cage.
 */

export type CageRule = "sum" | "say" | "zone" | "distinct";

const total = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

/** "3 2" is "three twos": the cage holds exactly that many of that digit. A label is a run of such pairs. */
const say = (label: string, digits: readonly number[]): boolean => {
    if (label.length < 2 || label.length % 2 !== 0) return false;
    for (let i = 0; i < label.length; i += 2) {
        const [count, digit] = [Number(label[i]), Number(label[i + 1])];
        if (digits.filter((d) => d === digit).length !== count) return false;
    }
    return true;
};

/** A zone: every digit in the label appears in the cage. Other digits, and repeats, are allowed. */
const zone = (label: string, digits: readonly number[]): boolean =>
    label.length > 0 && [...label].every((ch) => digits.includes(Number(ch)));

/** The rules that every labelled cage obeys. `zones`: the rules text names zones. */
export const cageRulesFor = (
    cages: readonly { label: string; digits: readonly number[] }[],
    allowRepeats: boolean,
    zones = false,
): CageRule[] => {
    const out: CageRule[] = [];
    if (zones && cages.every((c) => zone(c.label, c.digits))) out.push("zone");
    if (cages.every((c) => total(c.digits) === Number(c.label))) out.push("sum");
    if (cages.every((c) => say(c.label, c.digits))) out.push("say");
    // Different digits alone is too weak to show that the numbers were understood.
    if (out.length === 0) return out;
    if (!allowRepeats && cages.every((c) => new Set(c.digits).size === c.digits.length)) out.push("distinct");
    return out;
};

/** The "say" rule for one cage, as the counts it asks for: [digit, how many]. */
export const sayCounts = (label: string): [number, number][] =>
    Array.from({ length: label.length / 2 }, (_, i): [number, number] => [
        Number(label[2 * i + 1]),
        Number(label[2 * i]),
    ]);
