import { Trash2 } from "lucide-react";

import type { Comment } from "@/model/comment.ts";
import { OverflowMenu } from "@/components/ui/overflow-menu/index.tsx";

import "./style.css";

interface Props {
    comment: Comment;
    signedIn: boolean;
    onRemove: (comment: Comment) => void;
}

/** One comment. A signed-in user can delete their own comment. */
export default function CommentItem({ comment: c, signedIn, onRemove }: Props) {
    return (
        <li>
            <div className="fb-head">
                <strong>{c.author ?? "a deleted account"}</strong>
                <time dateTime={c.createdAt}>{new Date(c.createdAt).toLocaleDateString()}</time>
                {signedIn && c.mine && (
                    <OverflowMenu
                        label="Comment actions"
                        quiet
                        items={[
                            {
                                label: "Delete comment",
                                icon: <Trash2 size={16} />,
                                confirm: "Really delete?",
                                onSelect: () => onRemove(c),
                            },
                        ]}
                    />
                )}
            </div>
            <p className="fb-text">{c.text}</p>
        </li>
    );
}
