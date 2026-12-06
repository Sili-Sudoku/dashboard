import { useState } from "react";

import type { CellId } from "@/engine/runtime/geometry.ts";
import type { PuzzleDefinition, PuzzleRule } from "@/engine/runtime/puzzle.ts";
import { getAt, isComplete, setAt, toExpr, type Path, type RuleNode } from "@/engine/authoring/rule_tree.ts";

import { DYNAMIC_TOOL, RULE_TOOL, type RuleControls } from "./visual_builder_types.ts";

interface Input {
    def: PuzzleDefinition | undefined;
    selection: ReadonlySet<CellId>;
    onChange: (next: PuzzleDefinition) => void;
    tools: readonly string[];
    /** Whether the rule tool was picked. The parent owns it, because the other tools end it. */
    placing: boolean;
    setPlacing: (placing: boolean) => void;
    /** Leaves the other two tools when the rule tool starts. */
    stopOtherTools: () => void;
}

/** Custom rule: the tree in progress and the slot that receives the selection of the board. */
export function useRuleTool({ def, selection, onChange, tools, placing, setPlacing, stopOtherTools }: Input) {
    const [tree, setTree] = useState<RuleNode | null>(null);
    const [path, setPath] = useState<Path>([]);
    const [name, setName] = useState("");
    const [kind, setKind] = useState<"constraint" | "dynamic">("constraint");
    const active = placing && tools.includes(kind === "dynamic" ? DYNAMIC_TOOL : RULE_TOOL);
    const withSelection = (node: RuleNode | null, at: Path): RuleNode | null => {
        const found = getAt(node, at);
        if (found?.k === "cells" && found.selector.trim() === "")
            return setAt(node, at, { ...found, cells: [...selection] });
        if (found?.k === "cell") return setAt(node, at, { ...found, cell: [...selection][0] });
        return node;
    };
    const liveRule = active ? withSelection(tree, path) : tree;
    /** Forgets the rule in progress. */
    const reset = () => {
        setName("");
        setTree(null);
        setPath([]);
    };
    const controls: RuleControls = {
        active,
        kind,
        start: (next = "constraint") => {
            setKind(next);
            stopOtherTools();
            setPlacing(true);
        },
        tree: liveRule,
        path,
        setPath: (next) => {
            setTree(liveRule);
            setPath(next);
        },
        set: (at, node) => {
            setTree(setAt(liveRule, at, node));
            setPath(at);
        },
        replace: setTree,
        complete: isComplete(liveRule),
        selected: [...selection],
        name,
        setName,
        add: () => {
            if (!def || !liveRule || !isComplete(liveRule)) return;
            const trimmed = name.trim();
            const spec = trimmed ? { rule: toExpr(liveRule), name: trimmed } : toExpr(liveRule);
            onChange({ ...def, constraints: [...def.constraints, spec] });
            reset();
        },
        addDynamic: (then) => {
            if (!def || !liveRule || !isComplete(liveRule)) return;
            const id = name.trim();
            const next: PuzzleRule = { ...(id ? { id } : {}), when: toExpr(liveRule), then };
            onChange({ ...def, rules: [...(def.rules ?? []), next] });
            reset();
        },
    };

    /** A drag on the board ends: the live selection stays in the slot that it filled. */
    const onBoardEnd = () => setTree(liveRule);

    return { controls, active, reset, onBoardEnd };
}
