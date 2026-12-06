/**
 * The built-in definition registry.
 *
 * This is a plain lookup table that goes to `compilePuzzle`. Nothing in
 * `src/engine/runtime` imports it. To add a variant, write a function and add a line
 * here. If you remove every entry, the runtime still works fully for puzzles
 * written in primitive constraints.
 *
 * A definition can also declare how the visual builder places it (`definition.schema`, see types.ts).
 * The schema is next to the function, so there is no second table to keep in step.
 */

import type { DefinitionRegistry } from "@/engine/definitions/types.ts";
import { sudoku } from "@/engine/definitions/sudoku.ts";
import { thermometer } from "@/engine/definitions/thermometer.ts";
import { killer } from "@/engine/definitions/killer.ts";
import { arrow } from "@/engine/definitions/arrow.ts";
import { kropkiDifference, kropkiRatio } from "@/engine/definitions/kropki.ts";
import { odd, even } from "@/engine/definitions/parity.ts";
import { antiknight } from "@/engine/definitions/antiknight.ts";
import { antiking } from "@/engine/definitions/antiking.ts";
import { nonconsecutive } from "@/engine/definitions/nonconsecutive.ts";
import { disjointgroups } from "@/engine/definitions/disjointgroups.ts";
import { palindrome } from "@/engine/definitions/palindrome.ts";
import { clone } from "@/engine/definitions/clone.ts";
import { quadruple } from "@/engine/definitions/quadruple.ts";
import { minimum, maximum } from "@/engine/definitions/minmax.ts";
import { xv } from "@/engine/definitions/xv.ts";
import { sandwich } from "@/engine/definitions/sandwich.ts";
import { betweenline } from "@/engine/definitions/betweenline.ts";
import { negativeRatio, negativeDifference, negativeXV } from "@/engine/definitions/negative.ts";

export const definitions: DefinitionRegistry = {
    sudoku,
    thermometer,
    killer,
    arrow,
    kropkiDifference,
    kropkiRatio,
    odd,
    even,
    antiknight,
    antiking,
    nonconsecutive,
    disjointgroups,
    palindrome,
    clone,
    quadruple,
    minimum,
    maximum,
    xv,
    sandwich,
    betweenline,
    negativeRatio,
    negativeDifference,
    negativeXV,
};

export {
    sudoku,
    thermometer,
    killer,
    arrow,
    kropkiDifference,
    kropkiRatio,
    odd,
    even,
    antiknight,
    antiking,
    nonconsecutive,
    disjointgroups,
    palindrome,
    clone,
    quadruple,
    minimum,
    maximum,
    xv,
    sandwich,
    betweenline,
    negativeRatio,
    negativeDifference,
    negativeXV,
};
export type { ConstraintDefinition, DefinitionRegistry, CompileContext } from "@/engine/definitions/types.ts";
