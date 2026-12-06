import { useMemo, useState } from "react";

import { useSettings, type EditorMode } from "@/hooks/use_settings.ts";
import { solutionViolations } from "@/engine/runtime/compile.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import { listAllPuzzles } from "@/engine/puzzles/index.ts";
import VisualBuilder from "@/features/author/visual-builder/index.tsx";
import { ImportDialog } from "@/features/imported/index.ts";
import { usePageHeader } from "@/hooks/page_header.ts";

import { useAuthorDocument } from "./hooks/use_author_document.ts";
import { useAuthorHistory, useBoardlessUndo } from "./hooks/use_author_history.ts";
import { useAuthorInterop } from "./hooks/use_author_interop.ts";
import { useSolverActions } from "./hooks/use_solver_actions.ts";
import { useVisualBuilder } from "./hooks/use_visual_builder.ts";
import AuthorActions from "./components/author-actions/index.tsx";
import DimsEditor from "./components/dims-editor/index.tsx";
import ModeBar from "./components/mode-bar/index.tsx";
import Preview from "./components/preview/index.tsx";
import PreviewBar from "./components/preview-bar/index.tsx";

import "./style.css";

export default function Author() {
    const { text, setText, submitted, setSubmitted, liveDef, liveError, result } = useAuthorDocument();
    const [settings, setSetting] = useSettings();
    const editorMode = settings.authorEditorMode;
    const tools = settings.builderTools;
    usePageHeader(
        "Author a puzzle",
        "A puzzle is a JSON file. You can make a new variant without a new engine release. Edit the definition below to see a live preview. Each puzzle uses generic constraints and definition references.",
    );

    const { canUndo, canRedo, applyChange, applyText, undo, redo } = useAuthorHistory({
        text,
        tools,
        setText,
        setSubmitted,
        setTools: (next) => setSetting("builderTools", next),
    });
    const parsed = "parsed" in result ? result.parsed : undefined;
    const compiled = "compiled" in result ? result.compiled : undefined;
    useBoardlessUndo(!!compiled, undo, redo);

    const loadExample = (id: string) => {
        const example = listAllPuzzles().find((p) => p.metadata.id === id);
        if (!example) return;
        applyText(JSON.stringify(example, null, 2));
    };

    const invalidConstraintIds = useMemo(
        () => (compiled ? solutionViolations(compiled) : new Set<string>()),
        [compiled],
    );

    const [boardSelection, setBoardSelection] = useState<ReadonlySet<CellId>>(new Set());
    const visualState = useVisualBuilder(parsed, boardSelection, (next) => applyText(JSON.stringify(next, null, 2)), {
        tools,
        onChange: (nextTools, nextDef) =>
            applyChange({ tools: nextTools, text: nextDef && JSON.stringify(nextDef, null, 2) }),
    });
    const [showSolution, setShowSolution] = useState(false);
    // "Test as solver": the preview becomes the plain player that a solver gets.
    // It has none of the author extras. So the author can play their own puzzle. The setting lasts for one session.
    const [testing, setTesting] = useState(false);

    const { solving, runSolve, shareLink, copyShareLink } = useSolverActions(result);
    const interop = useAuthorInterop(parsed, applyText);

    const bar = (
        <PreviewBar
            testing={testing}
            onTesting={setTesting}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
            conflicts={invalidConstraintIds}
            hasSolution={!!compiled?.solution}
            showSolution={showSolution}
            onShowSolution={setShowSolution}
        />
    );

    return (
        <div className="author">
            <div className={`author-grid${testing ? " author-grid--testing" : ""}`}>
                <div className="author-editor">
                    <DimsEditor def={liveDef} onChange={applyText} />
                    <ModeBar
                        mode={editorMode}
                        onMode={(mode: EditorMode) => setSetting("authorEditorMode", mode)}
                        onLoadExample={loadExample}
                    />
                    {editorMode === "json" ? (
                        <textarea
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            spellCheck={false}
                            className={liveError ? "invalid" : undefined}
                        />
                    ) : (
                        <VisualBuilder def={parsed} state={visualState} />
                    )}
                    {liveError && <pre className="author-error">{liveError}</pre>}
                    <AuthorActions
                        canSolve={!!compiled}
                        solving={solving}
                        onSolve={() => void runSolve()}
                        shareLink={shareLink}
                        onShare={() => void copyShareLink()}
                        parsed={parsed}
                        onImport={interop.openImport}
                        onExport={interop.exportTo}
                    />
                </div>
                <Preview
                    compiled={compiled}
                    submittedLength={submitted.length}
                    testing={testing}
                    bar={bar}
                    onSelectionChange={setBoardSelection}
                    history={{ canUndo, canRedo, undo, redo }}
                    visualState={visualState}
                    invalidConstraintIds={invalidConstraintIds}
                    showSolution={showSolution}
                />
            </div>

            {interop.dialog && <ImportDialog {...interop.dialog} />}
        </div>
    );
}
