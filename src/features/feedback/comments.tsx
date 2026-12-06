import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Flag, Trash2 } from "lucide-react";

import { describeError } from "@/services/fetch.ts";
import * as communityApi from "@/services/community.ts";
import type { Comment } from "@/model/comment.ts";
import { useAuth } from "@/hooks/auth.ts";
import { OverflowMenu } from "@/components/ui/overflow-menu/index.tsx";
import { toast } from "@/components/ui/toast/toast.ts";
import Button from "@/components/ui/button/index.tsx";

const MAX = 2000;

interface Loaded {
    id: string;
    items: Comment[];
    next: string;
    failed?: boolean;
}

/** Comments are plain text. They are rendered as text nodes, so markup in them shows as characters. */
export default function Comments({ id }: { id: string }) {
    const { status, offline } = useAuth();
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
    if (!current) return <p role="status">Loading comments…</p>;
    if (current.failed) return <p>Comments are not available right now.</p>;

    const fail = (err: unknown) => toast(describeError(err), { kind: "error", key: "comment" });

    const more = () =>
        communityApi
            .listComments(id, current.next)
            .then((page) => setLoaded({ id, items: [...current.items, ...page.items], next: page.nextCursor }), fail);

    const post = () => {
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

    const remove = (c: Comment) =>
        communityApi
            .deleteComment(c.id)
            .then(() => setLoaded({ ...current, items: current.items.filter((x) => x.id !== c.id) }), fail);

    return (
        <div className="fb-comments">
            {status === "signed-in" ? (
                <form
                    className="fb-form"
                    onSubmit={(e) => {
                        e.preventDefault();
                        post();
                    }}
                >
                    <label>
                        <span>Add a comment (plain text)</span>
                        <textarea value={text} maxLength={MAX} rows={3} onChange={(e) => setText(e.target.value)} />
                    </label>
                    <div className="fb-form-row">
                        <small>
                            {text.length} / {MAX}
                        </small>
                        <Button size="sm" type="submit" disabled={busy || text.trim() === ""}>
                            Post comment
                        </Button>
                    </div>
                </form>
            ) : (
                !offline && (
                    <p className="fb-note">
                        <Link to="/login" state={{ from: `/p/${id}` }}>
                            Sign in
                        </Link>{" "}
                        to comment.
                    </p>
                )
            )}

            {current.items.length === 0 ? (
                <p className="fb-note">No comments yet.</p>
            ) : (
                <ul className="fb-list">
                    {current.items.map((c) => (
                        <li key={c.id}>
                            <div className="fb-head">
                                <strong>{c.author ?? "a deleted account"}</strong>
                                <time dateTime={c.createdAt}>{new Date(c.createdAt).toLocaleDateString()}</time>
                                {status === "signed-in" && (
                                    <OverflowMenu
                                        label="Comment actions"
                                        quiet
                                        items={
                                            c.mine
                                                ? [
                                                      {
                                                          label: "Delete comment",
                                                          icon: <Trash2 size={16} />,
                                                          confirm: "Really delete?",
                                                          onSelect: () => void remove(c),
                                                      },
                                                  ]
                                                : [
                                                      {
                                                          label: "Report comment",
                                                          icon: <Flag size={16} />,
                                                          confirm: "Really report?",
                                                          onSelect: () =>
                                                              void communityApi.reportComment(c.id).then(
                                                                  () =>
                                                                      toast("Reported. Thank you.", {
                                                                          kind: "success",
                                                                          key: "comment",
                                                                      }),
                                                                  fail,
                                                              ),
                                                      },
                                                  ]
                                        }
                                    />
                                )}
                            </div>
                            <p className="fb-text">{c.text}</p>
                        </li>
                    ))}
                </ul>
            )}
            {current.next && (
                <Button size="sm" type="button" onClick={() => void more()}>
                    Show more comments
                </Button>
            )}
        </div>
    );
}
