import ConfirmDialog from "@/components/ui/confirm-dialog/index.tsx";
import { parseSourceUrl } from "@/engine/runtime/source_link.ts";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useParams } from "react-router-dom";

import { encodePuzzle } from "@/engine/runtime/serialization.ts";
import PuzzlePlayer from "@/features/player/index.tsx";
import { toast } from "@/components/ui/toast/toast.ts";
import { useSettings } from "@/hooks/use_settings.ts";
import { usePageHeader, usePageActionsSlot } from "@/hooks/page_header.ts";

import Feedback from "@/features/feedback/index.tsx";
import { useResolvedPuzzle } from "./hooks/use_resolved_puzzle.ts";
import { useFoundSolution } from "./hooks/use_found_solution.ts";
import { useIntroChoice } from "./hooks/use_intro_choice.ts";
import { bylineOf } from "./hooks/byline.ts";
import { useRemoteItems } from "./hooks/use_remote_items.tsx";
import JsonPanel, { type JsonView } from "./components/json-panel/index.tsx";
import PuzzleActions from "./components/puzzle-actions/index.tsx";
import Unavailable from "./components/unavailable/index.tsx";
import "./style.css";

/** `imported`: a SudokuPad import (route `/i/:ref`). It is private to this browser, so there is no share link and no
 *  JSON view, and nothing of it goes to the server. */
export default function Play({ imported = false }: { imported?: boolean }) {
    const { ref } = useParams();
    const navigate = useNavigate();
    const [settings, setSetting] = useSettings();
    const resolved = useResolvedPuzzle(ref, imported);
    const { definition, remote } = resolved;
    const compiled = useFoundSolution(resolved.compiled);
    const [copied, setCopied] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [jsonView, setJsonView] = useState<JsonView>("off");
    const [feedbackFor, setFeedbackFor] = useState<string>();
    const source = definition?.metadata.source ? parseSourceUrl(definition.metadata.source) : undefined;
    const owner = remote?.summary?.owner ?? undefined;
    const byline = bylineOf(definition?.metadata.author, source, owner);
    const askToLeave = useCallback(() => setLeaving(true), []);
    const openProfile = useCallback(() => void navigate(`/u/${owner}`), [navigate, owner]);
    // The byline opens the source link when there is one. Otherwise, for a published puzzle, it opens the creator's page.
    const onBylineClick = source ? askToLeave : owner && !definition?.metadata.author ? openProfile : undefined;
    usePageHeader(definition?.metadata.title, definition?.metadata.description, byline, onBylineClick);
    // The introduction opens with each puzzle, unless the player turned it off. "Play" closes it for this puzzle.
    const [introOpen, setIntro, introOnItsOwn] = useIntroChoice(definition?.metadata.id, settings.showPuzzleIntro);
    const actionsSlot = usePageActionsSlot();
    const remoteItems = useRemoteItems(remote);

    // Focus the board, so the keys work at once (digits, arrows) without a click first.
    // The Author page also shows a player, but there the user is busy in other fields, so only Play does this.
    const hasBoard = Boolean(compiled);
    useEffect(() => {
        if (hasBoard && !introOpen) document.querySelector<SVGElement>(".play .board")?.focus({ preventScroll: true });
    }, [hasBoard, introOpen, ref]);

    // A one-time hint on the first puzzle that this device opens.
    const hintSeen = settings.playHintSeen;
    useEffect(() => {
        if (!hasBoard || hintSeen || introOpen) return;
        toast("Click a cell, then press a digit. Shortcuts are in the sidebar.", {
            key: "play-hint",
            duration: 12000,
        });
        setSetting("playHintSeen", true);
    }, [hasBoard, hintSeen, introOpen, setSetting]);

    const share = async () => {
        if (!definition) return;
        // A server puzzle has a short link. Anything else carries the whole puzzle in the link.
        const url = `${window.location.origin}/p/${remote ? remote.id : encodePuzzle(definition)}`;
        await copyText(url, () => toast("Link copied", { kind: "success", key: "share" }));
    };

    if (resolved.loading || resolved.pending) {
        return (
            <p className="play-status" role="status">
                {resolved.pending ? "The server is still checking this puzzle…" : "Loading the puzzle…"}
            </p>
        );
    }
    if (resolved.problem && !compiled)
        return <Unavailable problem={resolved.problem} error={resolved.error} imported={imported} />;

    if (!compiled || !definition) return null;

    const jsonText = jsonView === "compiled" ? JSON.stringify(compiled, null, 2) : JSON.stringify(definition, null, 2);

    const actions = (
        <PuzzleActions
            imported={imported}
            sourceHref={source?.href}
            owner={owner}
            remote={remote}
            jsonView={jsonView}
            feedbackOpen={remote !== undefined && feedbackFor === remote.id}
            extra={remoteItems}
            onShare={() => void share()}
            onLeave={askToLeave}
            onToggleJson={() => setJsonView((v) => (v === "off" ? "artifact" : "off"))}
            onOpenProfile={openProfile}
            onShowIntro={() => setIntro(true)}
            onToggleFeedback={() => remote && setFeedbackFor((v) => (v === remote.id ? undefined : remote.id))}
        />
    );

    return (
        <div className="play">
            {/* Portals into the action slot of the navbar (see app/page_header.ts) when
                rendered under AppRouter. Falls back to an inline header when no slot exists
                (for example, the tests of this component render it standalone). */}
            {actionsSlot ? createPortal(actions, actionsSlot) : <header className="play-header">{actions}</header>}

            {leaving && source && (
                <ConfirmDialog
                    title="Be careful with this link"
                    confirmLabel="Open link"
                    cancelLabel="Cancel"
                    onCancel={() => setLeaving(false)}
                    onConfirm={() => {
                        window.open(source.href, "_blank", "noopener,noreferrer");
                        setLeaving(false);
                    }}
                >
                    <p>This opens another website. We have not checked it, so only continue if you trust it.</p>
                    <code>{source.href}</code>
                </ConfirmDialog>
            )}

            <div className="play-body">
                {jsonView !== "off" && (
                    <JsonPanel
                        view={jsonView}
                        text={jsonText}
                        copied={copied}
                        onView={setJsonView}
                        onCopy={() => void copyText(jsonText, setCopied)}
                    />
                )}

                {remote && feedbackFor === remote.id && (
                    <Feedback id={remote.id} mine={remote.mine} onClose={() => setFeedbackFor(undefined)} />
                )}

                <div className="play-board">
                    <PuzzlePlayer
                        key={definition.metadata.id}
                        puzzle={compiled}
                        intro={{
                            open: introOpen,
                            onItsOwn: introOnItsOwn,
                            onOpen: () => setIntro(true),
                            onClose: () => setIntro(false),
                            byline,
                            onBylineClick,
                        }}
                    />
                </div>
            </div>
        </div>
    );
}

const copyText = async (text: string, setCopied: (v: boolean) => void): Promise<void> => {
    try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
    } catch {
        window.prompt("Copy:", text);
    }
};
