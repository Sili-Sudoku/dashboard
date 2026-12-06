import { useEffect, useState } from "react";

import { describeError } from "@/services/fetch.ts";
import * as communityApi from "@/services/community.ts";
import type { Comment } from "@/model/comment.ts";
import { toast } from "@/components/ui/toast/toast.ts";

interface Loaded {
    id: string;
    items: Comment[];
    next: string;
    failed?: boolean;
}

/** The comments of one puzzle: the loaded page, the draft, and the actions. `current` is empty while the first page loads. */
export function useComments(id: string) {
    const [loaded, setLoaded] = useState<Loaded>();
    const [text, setText] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const abort = new AbortController();
        communityApi.listComments(id, "", abort.signal).then(
            (page) => setLoaded({ id, items: page.items, next: page.nextCursor }),
            () => {
                if (!abort.signal.aborted) setLoaded({ id, items: [], next: "", failed: true });
            },
        );
        return () => abort.abort();
    }, [id]);

    const current = loaded?.id === id ? loaded : undefined;

    const fail = (err: unknown) => toast(describeError(err), { kind: "error", key: "comment" });

    const more = () =>
        current &&
        communityApi
            .listComments(id, current.next)
            .then((page) => setLoaded({ id, items: [...current.items, ...page.items], next: page.nextCursor }), fail);

    const post = () => {
        if (!current) return;
        setBusy(true);
        communityApi.postComment(id, text).then(
            (comment) => {
                setLoaded({ ...current, items: [comment, ...current.items] });
                setText("");
                setBusy(false);
            },
            (err: unknown) => {
                setBusy(false);
                fail(err);
            },
        );
    };

    const remove = (c: Comment): void => {
        if (!current) return;
        void communityApi
            .deleteComment(c.id)
            .then(() => setLoaded({ ...current, items: current.items.filter((x) => x.id !== c.id) }), fail);
    };

    const report = (c: Comment): void => {
        void communityApi
            .reportComment(c.id)
            .then(() => toast("Reported. Thank you.", { kind: "success", key: "comment" }), fail);
    };

    return { current, text, setText, busy, more, post, remove, report };
}
