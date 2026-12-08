import type { EvaluationResult } from "@/engine/runtime/evaluate.ts";

/** One line for the state of the puzzle: how far the player is, or that something is wrong, or that it is done. */
export const statusText = (evaluation: EvaluationResult): string =>
    evaluation.complete
        ? "Solved: all constraints satisfied"
        : evaluation.status === "invalid"
          ? "Some constraints are broken"
          : `In progress: ${evaluation.filledCount}/${evaluation.cellCount} cells`;
