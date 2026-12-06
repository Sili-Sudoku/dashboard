import { X } from "lucide-react";

import Button from "@/components/ui/button/index.tsx";
import { OverflowMenu, type MenuItem } from "@/components/ui/overflow-menu/index.tsx";
import { AUTHORING_SCHEMAS, type AuthoringSchema } from "@/engine/authoring/schema.ts";
import { isDefinitionRef, type PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import {
    DYNAMIC_TOOL,
    FOG_TOOL,
    RULE_TOOL,
    isGlobalPlaced,
    type VisualBuilderState,
} from "@/features/author/hooks/use_visual_builder.ts";

/** The sections of the palette, by what the author places: a path, a mark on cells, or a rule for the whole grid. */
const PALETTE_GROUPS: { title: string; names: string[] }[] = [
    {
        title: "Lines & regions",
        names: ["thermometer", "arrow", "killer", "palindrome", "betweenline", "clone", "sandwich", "quadruple"],
    },
    { title: "Cell marks", names: ["kropkiDifference", "kropkiRatio", "odd", "even", "minimum", "maximum", "xv"] },
    { title: "Whole grid", names: ["sudoku", "antiknight", "antiking", "nonconsecutive", "disjointgroups"] },
    { title: "Hidden cells", names: [FOG_TOOL] },
    { title: "Custom", names: [RULE_TOOL, DYNAMIC_TOOL] },
];

/** All tools of the palette: each definition with a builder schema, and fog (which edits the puzzle itself). */
interface PaletteTool {
    name: string;
    label: string;
}
const FOG_ENTRY: PaletteTool = { name: FOG_TOOL, label: "Fog" };
const RULE_ENTRY: PaletteTool = { name: RULE_TOOL, label: "Custom rule" };
const DYNAMIC_ENTRY: PaletteTool = { name: DYNAMIC_TOOL, label: "Dynamic rule" };

/** The tools of the palette, in groups, and the menu that adds a tool to quick access. */
export default function ToolPalette({ def, state }: { def: PuzzleDefinition; state: VisualBuilderState }) {
    const { fog, rule, activeSchema, startPlacing, removeTool } = state;
    // Quick access has the tools that the author pinned and the tools that the JSON of the puzzle already uses.
    // The "Add tool" dropdown has all other tools.
    const pinned = new Set(state.tools);
    const used = new Set([
        ...def.constraints.flatMap((c) => (isDefinitionRef(c) ? [c.use] : [RULE_TOOL])),
        ...(def.fog ? [FOG_TOOL] : []),
        ...(def.rules?.length ? [DYNAMIC_TOOL] : []),
    ]);
    const tools: PaletteTool[] = [...AUTHORING_SCHEMAS, FOG_ENTRY, RULE_ENTRY, DYNAMIC_ENTRY];
    const isQuick = (tool: PaletteTool) => pinned.has(tool.name) || used.has(tool.name);
    const hidden = tools.filter((tool) => !isQuick(tool));
    const quickCount = tools.length - hidden.length;
    const isFog = (tool: PaletteTool) => tool.name === FOG_TOOL;
    const startTool = (tool: PaletteTool) => {
        if (isFog(tool)) fog.start();
        else if (tool.name === RULE_TOOL) rule.start("constraint");
        else if (tool.name === DYNAMIC_TOOL) rule.start("dynamic");
        else startPlacing(AUTHORING_SCHEMAS.find((s) => s.name === tool.name) as AuthoringSchema);
    };
    // The tools that are not in quick access, as items of the shared dropdown.
    // The name of each group is a read-only heading row, followed by its tools.
    // When the author picks a tool, it is pinned and placement starts.
    const removeToolTitle = (tool: PaletteTool): string | undefined => {
        const count = isFog(tool)
            ? (def.fog?.hidden.length ?? 0)
            : tool.name === DYNAMIC_TOOL
              ? (def.rules?.length ?? 0)
              : def.constraints.filter((c) =>
                    tool.name === RULE_TOOL ? !isDefinitionRef(c) : isDefinitionRef(c) && c.use === tool.name,
                ).length;
        const what = isFog(tool) ? "hidden cell" : tool.name === DYNAMIC_TOOL ? "rule" : "placed constraint";
        return count > 0
            ? `Remove from quick access. This deletes its ${count} ${what}${count === 1 ? "" : "s"}. Undo restores them.`
            : undefined;
    };

    const addToolItems: MenuItem[] = PALETTE_GROUPS.flatMap((group) => {
        const rest = hidden.filter((tool) => group.names.includes(tool.name));
        return rest.length === 0
            ? []
            : [
                  { label: group.title, info: true, onSelect: () => undefined },
                  ...rest.map((tool) => ({
                      label: tool.label.replace(/ \(global\)$/, ""),
                      onSelect: () => {
                          state.pinTool(tool.name);
                          startTool(tool);
                      },
                  })),
              ];
    });

    return (
        <>
            {PALETTE_GROUPS.map((group) => {
                const shown = tools.filter((tool) => group.names.includes(tool.name)).filter(isQuick);
                if (shown.length === 0) return null;
                return (
                    <section key={group.title} className="visual-builder-group" aria-label={group.title}>
                        <h3 className="visual-builder-heading">{group.title}</h3>
                        <div className="visual-builder-palette">
                            {shown.map((tool) => {
                                const schema = AUTHORING_SCHEMAS.find((s) => s.name === tool.name);
                                const placed = !!schema && isGlobalPlaced(def, schema);
                                return (
                                    <div key={tool.name} className="visual-builder-tool">
                                        <Button
                                            size="sm"
                                            className="visual-builder-chip"
                                            type="button"

                                            aria-pressed={
                                                isFog(tool)
                                                    ? fog.active
                                                    : tool.name === RULE_TOOL
                                                      ? rule.active && rule.kind === "constraint"
                                                      : tool.name === DYNAMIC_TOOL
                                                        ? rule.active && rule.kind === "dynamic"
                                                        : activeSchema?.name === tool.name
                                            }
                                            disabled={placed}
                                            title={
                                                placed
                                                    ? "Already added. To change it, remove it from the list below."
                                                    : undefined
                                            }
                                            onClick={() => startTool(tool)}
                                        >
                                            {/* "Whole grid" is already the section heading. A tick shows a placed rule. */}
                                            {placed && "✓ "}
                                            {tool.label.replace(/ \(global\)$/, "")}
                                        </Button>
                                        {(pinned.has(tool.name) || used.has(tool.name)) && (
                                            <button
                                                type="button"
                                                className="visual-builder-unpin"
                                                aria-label={`Remove ${tool.label} from quick access`}
                                                title={removeToolTitle(tool)}
                                                onClick={() => removeTool(tool.name)}
                                            >
                                                <X size={12} />
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                );
            })}

            {addToolItems.length > 0 && (
                <OverflowMenu
                    label="Add tool"
                    text={quickCount === 0 ? "Pick a tool to start…" : "Add tool…"}
                    align="start"
                    items={addToolItems}
                />
            )}
        </>
    );
}
