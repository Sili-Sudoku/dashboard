import { OverflowMenu, type MenuItem } from "@/components/ui/overflow-menu/index.tsx";
import { listAllPuzzles } from "@/engine/puzzles/index.ts";
import type { EditorMode } from "@/hooks/use_settings.ts";

const EDITOR_TABS: { mode: EditorMode; label: string }[] = [
    { mode: "json", label: "JSON" },
    { mode: "visual", label: "Visual" },
];

/** The tabs JSON and Visual, and the menu that loads an example puzzle. */
export default function ModeBar({
    mode,
    onMode,
    onLoadExample,
}: {
    mode: EditorMode;
    onMode: (mode: EditorMode) => void;
    onLoadExample: (id: string) => void;
}) {
    const exampleItems: MenuItem[] = listAllPuzzles().map((p) => ({
        label: p.metadata.title,
        onSelect: () => onLoadExample(p.metadata.id),
    }));
    return (
        <div className="author-mode-bar">
            <div className="segmented" role="tablist">
                {EDITOR_TABS.map((tab) => (
                    <button
                        key={tab.mode}
                        type="button"
                        role="tab"
                        aria-selected={mode === tab.mode}
                        className={mode === tab.mode ? "active" : undefined}
                        onClick={() => onMode(tab.mode)}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>
            <OverflowMenu label="Load example" text="Load example" quiet items={exampleItems} />
        </div>
    );
}
