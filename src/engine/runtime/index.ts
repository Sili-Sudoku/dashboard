/**
 * The generic constraint puzzle runtime.
 *
 * Nothing here knows what a thermometer, cage, or arrow is.
 * It gives these capabilities: geometry, a constraint language, evaluation,
 * interactive state, and serialization.
 * Puzzle definitions combine them to make meaning.
 */

export * from "@/engine/runtime/geometry.ts";
export * from "@/engine/runtime/expression.ts";
export {
    OPERATORS,
    evalExpr,
    evalPredicate,
    operatorNames,
    staticCheckExpr,
    type OperatorFn,
} from "@/engine/runtime/operators.ts";
export * from "@/engine/runtime/puzzle.ts";
export { compilePuzzle } from "@/engine/runtime/compile.ts";
export * from "@/engine/runtime/evaluate.ts";
export {
    PuzzleSession,
    progressStorageKey,
    statsStorageKey,
    type CellState,
    type ProgressSnapshot,
    type PuzzleStats,
    type SelectMode,
    type SessionOptions,
} from "@/engine/runtime/session.ts";
export { parsePuzzle, encodePuzzle, decodePuzzle } from "@/engine/runtime/serialization.ts";
