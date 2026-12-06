import type { CellId } from "@/engine/runtime/geometry.ts";
import type { ConstraintSpec, PuzzleDefinition, PuzzleRule, VisualObject } from "@/engine/runtime/puzzle.ts";
import type { AuthoringField, AuthoringSchema, FieldValue } from "@/engine/authoring/schema.ts";
import type { Path, RuleNode } from "@/engine/authoring/rule_tree.ts";

/** The undo history of the page holds the list of pinned tools. The hook only reports changes to it. */
export interface Toolbox {
    tools: readonly string[];
    /** Set the pinned tools. Optionally change the puzzle in the same call. This is one undoable step. */
    onChange: (tools: readonly string[], def?: PuzzleDefinition) => void;
}

/** Fog is a tool like the others. It edits a field of the puzzle and does not add a constraint. */
export const FOG_TOOL = "fog";

/** The custom-rule editor is also a tool. It builds one constraint from primitive operators. */
export const RULE_TOOL = "rule";

/** Dynamic rules: "when this holds, then …". The condition uses the custom-rule editor. */
export const DYNAMIC_TOOL = "dynamic";

export interface FogControls {
    /** The fog tool is in use. A drag on the board hides (or reveals) the cells it covers. */
    active: boolean;
    start: () => void;
    hidden: readonly CellId[];
    /** A drag reveals cells and does not hide them. */
    reveal: boolean;
    setReveal: (reveal: boolean) => void;
    /** Fog reveals cells when the player solves them. A puzzle can declare fog only if it has a `solution`. */
    hasSolution: boolean;
    /** Runs the solver and stores the solution in the puzzle. This is one undoable step. */
    findSolution: () => Promise<void>;
    finding: boolean;
    clear: () => void;
}

export interface RuleControls {
    active: boolean;
    /** The tree becomes a constraint or the condition of a dynamic rule. */
    kind: "constraint" | "dynamic";
    start: (kind?: "constraint" | "dynamic") => void;
    /** The rule so far. The live selection of the board is already in the slot that the author fills. */
    tree: RuleNode | null;
    /** The slot that receives the selection of the board. */
    path: Path;
    setPath: (path: Path) => void;
    /** Put a node (or nothing) in the slot at `path`. A cells/cell leaf also becomes the slot that the board fills. */
    set: (path: Path, node: RuleNode | null) => void;
    /** Replace the whole tree (to add or remove the slots of a variadic operator). */
    replace: (tree: RuleNode | null) => void;
    complete: boolean;
    /** The cells that are selected on the board now, for effects that name cells. */
    selected: readonly CellId[];
    /** The name of the rule in the list of the puzzle. If it is blank, the list shows the expression. */
    name: string;
    setName: (name: string) => void;
    add: () => void;
    /** Add the tree as the `when` of a dynamic rule with these effects. The name becomes the id of the rule. */
    addDynamic: (then: PuzzleRule["then"]) => void;
}

export interface VisualBuilderState {
    fog: FogControls;
    rule: RuleControls;
    /** Names of the tools that are pinned to quick access. */
    tools: readonly string[];
    pinTool: (name: string) => void;
    /** Un-pin a tool and delete all its constraints from the puzzle. This is one undoable step. */
    removeTool: (name: string) => void;
    activeSchema: AuthoringSchema | undefined;
    activeCellFields: readonly AuthoringField[];
    /** The cell/cells field that receives the selection of the board now. See the comment of the hook.
     *  It is undefined when a schema has no cell fields. */
    activeFieldKey: string | undefined;
    fieldValues: Readonly<Record<string, FieldValue>>;
    /** The graphics of the constraint in progress (for example the line of a thermometer).
     *  They come from a call to its definition with the cells that are selected so far.
     *  See the comment of the hook. Draw them on top of the board like real, committed objects.
     *  The list is empty when too few cells are selected for the definition to produce anything. */
    previewObjects: readonly VisualObject[];
    startPlacing: (schema: AuthoringSchema) => void;
    cancelPlacing: () => void;
    setField: (key: string, value: FieldValue) => void;
    setActiveField: (key: string) => void;
    /** Call this when a drag or click on the board ends (`onSelectionEnd` of PuzzlePlayer).
     *  It commits the constraint if the selection supplied the last missing value.
     *  Thus a drag onto the grid places a definition with no separate "Add" click.
     *  It does nothing if the schema needs a value that a drag cannot supply
     *  (for example the required target number of xv). The Add button finishes those. */
    onBoardSelectionEnd: () => void;
    addConstraint: () => void;
    removeConstraint: (index: number) => void;
    removeRule: (index: number) => void;
    /** Replace a placed constraint in place (its colour or style, #165). This is one undoable step. */
    updateConstraint: (index: number, spec: ConstraintSpec) => void;
}
