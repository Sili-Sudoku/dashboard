import { OverflowMenu, type MenuItem } from "@/components/ui/overflow-menu/index.tsx";

import type { ExportTarget, ImportFormat } from "../../hooks/use_author_interop.ts";
import sudokuMakerIcon from "./sudokumaker-icon.png";
import sudokuPadIcon from "./sudokupad-icon.png";

const FPuzzlesIcon = () => (
    <span className="author-icon author-icon-f" aria-hidden="true">
        F
    </span>
);

const SudokuMakerIcon = () => <img className="author-icon" src={sudokuMakerIcon} alt="" width={16} height={16} />;

const SudokuPadIcon = () => <img className="author-icon" src={sudokuPadIcon} alt="" width={16} height={16} />;

/** The Import / Export menu. A puzzle can leave only when it parses. */
export default function InteropMenu({
    canExport,
    onImport,
    onExport,
}: {
    canExport: boolean;
    onImport: (format: ImportFormat) => void;
    onExport: (target: ExportTarget) => void;
}) {
    const items: MenuItem[] = [
        { label: "Other websites, not affiliated with us", info: true, onSelect: () => {} },
        { label: "Import from f-puzzles", icon: <FPuzzlesIcon />, onSelect: () => onImport("fpuzzles") },
        { label: "Import from SudokuMaker", icon: <SudokuMakerIcon />, onSelect: () => onImport("sudokumaker") },
        ...(canExport
            ? [
                  { label: "Open in f-puzzles", icon: <FPuzzlesIcon />, onSelect: () => onExport("fpuzzles") },
                  { label: "Open in SudokuPad", icon: <SudokuPadIcon />, onSelect: () => onExport("sudokupad") },
                  { label: "Open in SudokuMaker", icon: <SudokuMakerIcon />, onSelect: () => onExport("sudokumaker") },
              ]
            : []),
    ];
    return <OverflowMenu label="Import / Export" text="Import / Export" quiet up items={items} />;
}
