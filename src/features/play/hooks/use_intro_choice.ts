import { useState } from "react";

/**
 * Whether the introduction of a puzzle is open. A choice of the player (Play, Rules, About) wins over the setting,
 * for this puzzle only.
 */
export const useIntroChoice = (puzzleId: string | undefined, byDefault: boolean) => {
    const [choice, setChoice] = useState<{ id: string; open: boolean }>();
    const open = puzzleId !== undefined && (choice?.id === puzzleId ? choice.open : byDefault);
    const setOpen = (value: boolean) => puzzleId !== undefined && setChoice({ id: puzzleId, open: value });
    // The popup is on its own when it opens with the puzzle. The player opened it when there is a choice to open.
    const onItsOwn = open && choice?.id !== puzzleId;
    return [open, setOpen, onItsOwn] as const;
};
