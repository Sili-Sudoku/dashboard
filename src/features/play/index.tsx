import ConfirmDialog from "@/components/ui/confirm-dialog/index.tsx";
import { parseSourceUrl, sourceHost } from "@/runtime/source_link.ts";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useParams } from "react-router-dom";
import { Braces, Copy, ExternalLink, MessageSquare, Share2, User, X } from "lucide-react";

import { solve } from "@/runtime/solver.ts";
import { encodePuzzle } from "@/runtime/serialization.ts";
import type { CompiledPuzzle } from "@/runtime/puzzle.ts";
import PuzzlePlayer from "@/features/player/index.tsx";
import { OverflowMenu } from "@/components/ui/overflow-menu/index.tsx";
import { toast } from "@/components/ui/toast/toast.ts";
import { useSettings } from "@/hooks/use_settings.ts";
import { usePageHeader, usePageActionsSlot } from "@/hooks/page_header.ts";

import Feedback from "@/features/feedback/index.tsx";
import { useResolvedPuzzle } from "./load_puzzle.ts";
import { useRemoteItems } from "./remote_items.tsx";
import Unavailable from "./unavailable.tsx";
import "./style.css";
import Button from "@/components/ui/button/index.tsx";

type JsonView = "off" | "artifact" | "compiled";

/** `imported`: a SudokuPad import (route `/i/:ref`). It is private to this browser, so there is no share link and no
 *  JSON view, and nothing of it goes to the server. */
export default function Play({ imported = false }: { imported?: boolean }) {
    const { ref } = useParams();
    const navigate = useNavigate();
    const [settings, setSetting] = useSettings();
    const resolved = useResolvedPuzzle(ref, imported);
    const { definition, remote } = resolved;
    const [found, setFound] = useState<{ source: CompiledPuzzle; solution: NonNullable<CompiledPuzzle["solution"]> }>();

    // A shared or imported puzzle may carry no solution, and Check needs one. Look for it here, and use it only
    // when it is the single solution, as "correct" would mean nothing otherwise.
    const unsolved = resolved.compiled && !resolved.compiled.solution ? resolved.compiled : undefined;
    useEffect(() => {
        if (!unsolved) return;
        let stale = false;
        void solve(unsolved).then((r) => {
            if (!stale && r.status === "unique" && r.solution) setFound({ source: unsolved, solution: r.solution });
        });
        return () => {
            stale = true;
        };
    }, [unsolved]);
    const compiled = useMemo(
        () =>
            found && found.source === resolved.compiled
                ? { ...found.source, solution: found.solution }
                : resolved.compiled,
        [found, resolved.compiled],
    );
    const [copied, setCopied] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [jsonView, setJsonView] = useState<JsonView>("off");
    const [feedbackFor, setFeedbackFor] = useState<string>();
    const source = definition?.metadata.source ? parseSourceUrl(definition.metadata.source) : undefined;
    const owner = remote?.summary?.owner ?? undefined;
    const byline = definition?.metadata.author
        ? `by ${definition.metadata.author}`
        : source
          ? `from ${sourceHost(source.href)}`
          : owner
            ? `by ${owner}`
            : undefined;
    const askToLeave = useCallback(() => setLeaving(true), []);
    const openProfile = useCallback(() => void navigate(`/u/${owner}`), [navigate, owner]);
    // The byline opens the source link when there is one. Otherwise, for a published puzzle, it opens the creator's page.
    usePageHeader(
        definition?.metadata.title,
        definition?.metadata.description,
        byline,
        source ? askToLeave : owner && !definition?.metadata.author ? openProfile : undefined,
    );
    const actionsSlot = usePageActionsSlot();
    const remoteItems = useRemoteItems(remote);

    // Focus the board, so the keys work at once (digits, arrows) without a click first.
    // The Author page also shows a player, but there the user is busy in other fields, so only Play does this.
    const hasBoard = Boolean(compiled);
    useEffect(() => {
        if (hasBoard) document.querySelector<SVGElement>(".play .board")?.focus({ preventScroll: true });
    }, [hasBoard, ref]);

    // A one-time hint on the first puzzle that this device opens.
    const hintSeen = settings.playHintSeen;
    useEffect(() => {
        if (!hasBoard || hintSeen) return;
        toast("Click a cell, then press a digit. Shortcuts are in the sidebar.", {
            key: "play-hint",
            duration: 12000,
        });
        setSetting("playHintSeen", true);
    }, [hasBoard, hintSeen, setSetting]);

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

    // Nothing here is part of solving, so the header has one menu, not two buttons.
    const actions = (
        <OverflowMenu
            label="Puzzle actions"
            items={[
                ...(imported
                    ? []
                    : [{ label: "Share link", icon: <Share2 size={16} />, onSelect: () => void share() }]),
                ...(source
                    ? [
                          {
                              label: `Original puzzle (${sourceHost(source.href)})`,
                              icon: <ExternalLink size={16} />,
                              onSelect: askToLeave,
                          },
                      ]
                    : []),
                ...(imported
                    ? []
                    : [
                          {
                              label: jsonView === "off" ? "View JSON" : "Hide JSON",
                              icon: <Braces size={16} />,
                              onSelect: () => setJsonView((v) => (v === "off" ? "artifact" : "off")),
                          },
                      ]),
                ...(owner ? [{ label: `Creator: ${owner}`, icon: <User size={16} />, onSelect: openProfile }] : []),
                ...(remote
                    ? [
                          {
                              label: feedbackFor === remote.id ? "Hide ratings and comments" : "Ratings and comments",
                              icon: <MessageSquare size={16} />,
                              onSelect: () => setFeedbackFor((v) => (v === remote.id ? undefined : remote.id)),
                          },
                      ]
                    : []),
                ...remoteItems,
            ]}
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
                    <section className="play-json">
                        <div className="pj-bar">
                            <div className="pj-tabs">
                                <Button
                                    size="sm"
                                    active={jsonView === "artifact"}
                                    onClick={() => setJsonView("artifact")}
                                >
                                    Artifact (authored)
                                </Button>
                                <Button
                                    size="sm"
                                    active={jsonView === "compiled"}
                                    onClick={() => setJsonView("compiled")}
                                >
                                    Compiled (primitives that the runtime reads)
                                </Button>
                            </div>
                            <div className="pj-bar-right">
                                <Button
                                    size="sm"

                                    onClick={() => void copyText(jsonText, setCopied)}
                                    title="Copy JSON"
                                >
                                    <Copy size={14} /> {copied ? "Copied" : "Copy"}
                                </Button>
                                <Button
                                    size="sm"

                                    onClick={() => setJsonView("off")}
                                    title="Close"
                                    aria-label="Close"
                                >
                                    <X size={14} />
                                </Button>
                            </div>
                        </div>
                        <p className="pj-note">
                            {jsonView === "artifact"
                                ? "The serializable puzzle definition. A URL, file, or database row holds this."
                                : "After compile, the runtime expands definition references and resolves selectors. Each constraint is a primitive expression with a tag for its source."}
                        </p>
                        <pre>{jsonText}</pre>
                    </section>
                )}

                {remote && feedbackFor === remote.id && (
                    <Feedback id={remote.id} mine={remote.mine} onClose={() => setFeedbackFor(undefined)} />
                )}

                <div className="play-board">
                    <PuzzlePlayer key={definition.metadata.id} puzzle={compiled} />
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
