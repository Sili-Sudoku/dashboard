import { createPortal } from "react-dom";

import Sheet from "@/components/ui/sheet/index.tsx";
import type { EvaluationResult } from "@/engine/runtime/evaluate.ts";

import ConstraintPanel from "@/features/player/components/constraint-panel/index.tsx";
import "./style.css";
import Button from "@/components/ui/button/index.tsx";

export interface IntroProps {
    /** The popup is open. The timer waits while it is open. */
    open: boolean;
    /** The popup opened with the puzzle. Then "Play" is in the title bar. Opened by a button, it has the X. */
    onItsOwn: boolean;
    onOpen: () => void;
    onClose: () => void;
    /** For example "by Ann". */
    byline?: string;
    /** When set, the byline is a button (it opens the source of the puzzle, or the page of its creator). */
    onBylineClick?: () => void;
}

interface Props extends Pick<IntroProps, "byline" | "onBylineClick" | "onClose" | "onItsOwn"> {
    title: string;
    description?: string;
    evaluation: EvaluationResult;
}

/** What the player reads when a puzzle opens: the title, the author, the description and the list of constraints, the
 *  same list as the sidebar has. When it opens with the puzzle, "Play" closes it. The Rules bar and the puzzle menu open
 *  it again, and then the X closes it. It is in the body of the page, not in the player, so a key that the player
 *  presses in it cannot enter a digit. */
export default function PuzzleIntro({
    title,
    byline,
    onBylineClick,
    description,
    evaluation,
    onClose,
    onItsOwn,
}: Props) {
    return createPortal(
        <Sheet
            title={title}
            centered
            className="pp-intro"
            onClose={onClose}
            action={onItsOwn ? null : undefined}
            footer={
                // Opened with the puzzle: a clear Play button, in the middle, in sight while the text scrolls.
                onItsOwn ? (
                    <Button type="button" className="pp-intro-play" onClick={onClose}>
                        Play
                    </Button>
                ) : undefined
            }
        >
            {byline &&
                (onBylineClick ? (
                    <button type="button" className="pp-intro-byline pp-intro-link" onClick={onBylineClick}>
                        {byline}
                    </button>
                ) : (
                    <p className="pp-intro-byline">{byline}</p>
                ))}
            <ConstraintPanel evaluation={evaluation} description={description} alwaysOpen />
        </Sheet>,
        document.body,
    );
}
