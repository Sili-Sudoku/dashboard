import { useMemo, useState } from "react";

import { compilePuzzle } from "@/engine/runtime/compile.ts";
import { parsePuzzle } from "@/engine/runtime/serialization.ts";
import { definitions } from "@/engine/definitions/index.ts";
import { demoMixed } from "@/engine/puzzles/index.ts";

/** Parses and compiles the submitted text.
 *  A declared solution that conflicts with a constraint must still show to the user.
 *  But the whole preview must not go blank for it.
 *  That is bad during a drag in the visual builder, because the dragged item would vanish.
 *  validateSolution: false compiles the puzzle anyway.
 *  invalidConstraintIds highlights the constraints that conflict. */
const build = (submitted: string) => {
    const parsed = parsePuzzle(submitted);
    if (parsed instanceof Error) return { error: parsed.message };
    const compiled = compilePuzzle(parsed, definitions, { validateSolution: false });
    if (compiled instanceof Error) return { error: compiled.message, parsed };
    return { compiled, parsed };
};

/** The result of the build: an error, or the parsed and compiled puzzle. */
export type Built = ReturnType<typeof build>;

/** The puzzle text of the author page, and what comes from it.
 *  `text` is what the user edits. `submitted` is the last text that was valid, and the preview uses it.
 *  The result is tagged with the `submitted` string it was computed for.
 *  So an old result from a previous puzzle never shows for the puzzle that is loaded now.
 *  This is simpler than a clear at every call site that can change `submitted`. */
export function useAuthorDocument() {
    const [text, setText] = useState(() => JSON.stringify(demoMixed, null, 2));
    const [submitted, setSubmitted] = useState(text);

    // The text is parsed and compiled on every keystroke.
    // Both steps take less than a millisecond, even for the largest puzzle in the repo (measured).
    // So the border of the textarea can show the validity live.
    // Compiling does not apply anything.
    // `submitted` (and so the board preview) takes `text` only when `text` is valid.
    // The update happens during render, just below. React documents this as the alternative
    // to an effect to "derive state from a change in other state".
    // So an invalid state during an edit never blanks or remounts the last-good preview.
    const liveParsed = useMemo(() => parsePuzzle(text), [text]);
    const liveDef = liveParsed instanceof Error ? undefined : liveParsed;
    const liveError = useMemo(() => {
        if (liveParsed instanceof Error) return liveParsed.message;
        // validateSolution: false here too.
        // A constraint that conflicts with the declared solution must not stop the edit from reaching the preview.
        // (`result` highlights the constraint in red instead.)
        // Only a *structural* problem must still block submission and keep the last-good preview.
        const compiled = compilePuzzle(liveParsed, definitions, { validateSolution: false });
        return compiled instanceof Error ? compiled.message : undefined;
    }, [liveParsed]);

    const [appliedText, setAppliedText] = useState(text);
    if (text !== appliedText) {
        setAppliedText(text);
        if (!liveError) setSubmitted(text);
    }

    const result = useMemo(() => build(submitted), [submitted]);
    return { text, setText, submitted, setSubmitted, liveDef, liveError, result };
}
