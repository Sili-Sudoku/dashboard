import { Flag, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { describeError } from "@/services/fetch.ts";
import * as puzzlesApi from "@/services/puzzles.ts";
import { useAuth } from "@/hooks/auth.ts";
import type { MenuItem } from "@/components/ui/overflow-menu/index.tsx";
import { toast } from "@/components/ui/toast/toast.ts";
import { forgetToken, readTokens } from "@/services/delete_tokens.ts";

import type { Remote } from "@/features/play/hooks/use_resolved_puzzle.ts";

/** Menu items for a puzzle that lives on the server: report it, and delete it if it is yours. */
export function useRemoteItems(remote: Remote | undefined): MenuItem[] {
    const { status } = useAuth();
    const navigate = useNavigate();
    if (!remote) return [];

    const fail = (err: unknown) => toast(describeError(err), { kind: "error", key: "remote" });
    const token = readTokens()[remote.id];

    const items: MenuItem[] = [
        {
            label: "Report puzzle",
            icon: <Flag size={16} />,
            confirm: status === "signed-in" ? "Really report this puzzle?" : undefined,
            onSelect: () => {
                if (status !== "signed-in") {
                    toast("Sign in to report a puzzle.", { kind: "info", key: "remote" });
                    void navigate("/login", { state: { from: `/p/${remote.id}` } });
                    return;
                }
                puzzlesApi
                    .reportPuzzle(remote.id)
                    .then(() => toast("Reported. Thank you.", { kind: "success", key: "remote" }), fail);
            },
        },
    ];
    if (remote.mine || token) {
        items.push({
            label: "Delete puzzle",
            icon: <Trash2 size={16} />,
            confirm: "Really delete? This cannot be undone.",
            onSelect: () => {
                puzzlesApi.deletePublished(remote.id, remote.mine ? undefined : token).then(() => {
                    forgetToken(remote.id);
                    toast("Puzzle deleted.", { kind: "success", key: "remote" });
                    void navigate("/puzzles");
                }, fail);
            },
        });
    }
    return items;
}
