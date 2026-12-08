import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { SOLVED_EVENT } from "@/engine/runtime/session_types.ts";
import type { PuzzleSession } from "@/engine/runtime/session.ts";

import { readStats, writeStats } from "./session_storage.ts";

/**
 * Solve timer: a stopwatch that runs while the puzzle is not complete.
 * Only the interval and subscribe callbacks and the effect cleanup drive it. The render body does not,
 * and no ref is read during render (react-hooks lint rules).
 * `elapsedBase` is the running total at the last pause (tick stop, completion, manual reset).
 * `runningTimer` stops a stale cleanup, one that fires after `resetTimer`, from adding a leftover delta to the new zero.
 * Completion comes from `session.subscribe`, not from polling `evaluation.complete` in the tick.
 * A poll would run the clock up to a second past the real solve and inflate the recorded time.
 * While `paused` the clock stops, and it continues from the same total afterwards.
 */
export const useSolveTimer = (session: PuzzleSession, puzzleId: string, paused = false) => {
    const initialStats = useMemo(() => readStats(puzzleId), [puzzleId]);
    const [elapsedMs, setElapsedMs] = useState(() => initialStats?.elapsedMs ?? 0);
    const [bestElapsedMs, setBestElapsedMs] = useState(() => initialStats?.bestElapsedMs);
    const elapsedBase = useRef(initialStats?.elapsedMs ?? 0);
    const resumedAt = useRef(0);
    const runningTimer = useRef(false);
    const [tickGeneration, setTickGeneration] = useState(0);

    useEffect(() => {
        // Nothing to tick when the puzzle is solved already, or while the player reads the introduction.
        if (session.evaluation.complete || paused) return;
        resumedAt.current = Date.now();
        runningTimer.current = true;

        const finish = () => {
            window.clearInterval(id);
            unsubscribe();
            runningTimer.current = false;
            elapsedBase.current += Date.now() - resumedAt.current;
            const finalElapsed = elapsedBase.current;
            setElapsedMs(finalElapsed);
            setBestElapsedMs((prev) => {
                const best = prev === undefined ? finalElapsed : Math.min(prev, finalElapsed);
                const improved = prev === undefined || finalElapsed < prev;
                writeStats(puzzleId, {
                    elapsedMs: finalElapsed,
                    bestElapsedMs: best,
                    ...(improved ? { solvedAt: Date.now() } : {}),
                });
                window.dispatchEvent(new Event(SOLVED_EVENT));
                return best;
            });
        };

        const id = window.setInterval(() => {
            const current = elapsedBase.current + (Date.now() - resumedAt.current);
            setElapsedMs(current);
            // `bestElapsedMs` changes only at completion, which stops this interval.
            // So the value that this closure holds stays accurate while the interval runs.
            writeStats(puzzleId, { elapsedMs: current, bestElapsedMs });
        }, 1000);

        const unsubscribe = session.subscribe(() => {
            if (session.evaluation.complete) finish();
        });

        return () => {
            window.clearInterval(id);
            unsubscribe();
            if (runningTimer.current) {
                runningTimer.current = false;
                elapsedBase.current += Date.now() - resumedAt.current;
            }
        };
    }, [session, puzzleId, tickGeneration, bestElapsedMs, paused]);

    const resetTimer = useCallback(() => {
        runningTimer.current = false;
        elapsedBase.current = 0;
        setElapsedMs(0);
        setTickGeneration((g) => g + 1);
    }, []);

    return { elapsedMs, bestElapsedMs, resetTimer };
};
