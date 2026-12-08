import { Braces, ExternalLink, Info, MessageSquare, Share2, User } from "lucide-react";

import { OverflowMenu, type MenuItem } from "@/components/ui/overflow-menu/index.tsx";
import { sourceHost } from "@/engine/runtime/source_link.ts";
import type { Remote } from "@/features/play/hooks/use_resolved_puzzle.ts";

import type { JsonView } from "../json-panel/index.tsx";

/** Nothing here is part of solving, so the header has one menu, not two buttons. */
export default function PuzzleActions({
    imported,
    sourceHref,
    owner,
    remote,
    jsonView,
    feedbackOpen,
    extra,
    onShare,
    onLeave,
    onToggleJson,
    onOpenProfile,
    onToggleFeedback,
    onShowIntro,
}: {
    imported: boolean;
    sourceHref: string | undefined;
    owner: string | undefined;
    remote: Remote | undefined;
    jsonView: JsonView;
    feedbackOpen: boolean;
    extra: MenuItem[];
    onShare: () => void;
    onLeave: () => void;
    onToggleJson: () => void;
    onOpenProfile: () => void;
    onToggleFeedback: () => void;
    /** Opens the introduction popup again (title, author, description, rules). */
    onShowIntro: () => void;
}) {
    return (
        <OverflowMenu
            label="Puzzle actions"
            items={[
                { label: "About this puzzle", icon: <Info size={16} />, onSelect: onShowIntro },
                ...(imported ? [] : [{ label: "Share link", icon: <Share2 size={16} />, onSelect: onShare }]),
                ...(sourceHref
                    ? [
                          {
                              label: `Original puzzle (${sourceHost(sourceHref)})`,
                              icon: <ExternalLink size={16} />,
                              onSelect: onLeave,
                          },
                      ]
                    : []),
                ...(imported
                    ? []
                    : [
                          {
                              label: jsonView === "off" ? "View JSON" : "Hide JSON",
                              icon: <Braces size={16} />,
                              onSelect: onToggleJson,
                          },
                      ]),
                ...(owner ? [{ label: `Creator: ${owner}`, icon: <User size={16} />, onSelect: onOpenProfile }] : []),
                ...(remote
                    ? [
                          {
                              label: feedbackOpen ? "Hide ratings and comments" : "Ratings and comments",
                              icon: <MessageSquare size={16} />,
                              onSelect: onToggleFeedback,
                          },
                      ]
                    : []),
                ...extra,
            ]}
        />
    );
}
