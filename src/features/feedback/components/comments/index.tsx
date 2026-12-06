import { Link } from "react-router-dom";

import { useAuth } from "@/hooks/auth.ts";
import Button from "@/components/ui/button/index.tsx";
import { useComments } from "../../hooks/use_comments.ts";
import CommentForm from "../comment-form";
import CommentList from "../comment-list";

/** Comments are plain text. They are rendered as text nodes, so markup in them shows as characters. */
export default function Comments({ id }: { id: string }) {
    const { status, offline } = useAuth();
    const { current, text, setText, busy, more, post, remove, report } = useComments(id);

    if (!current) return <p role="status">Loading comments…</p>;
    if (current.failed) return <p>Comments are not available right now.</p>;

    return (
        <div className="fb-comments">
            {status === "signed-in" ? (
                <CommentForm text={text} busy={busy} onChange={setText} onSubmit={post} />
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
                <CommentList
                    items={current.items}
                    signedIn={status === "signed-in"}
                    onRemove={remove}
                    onReport={report}
                />
            )}
            {current.next && (
                <Button size="sm" type="button" onClick={() => void more()}>
                    Show more comments
                </Button>
            )}
        </div>
    );
}
