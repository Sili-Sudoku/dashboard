import { Flag, Trash2 } from "lucide-react";

import type { Comment } from "@/model/comment.ts";
import { OverflowMenu } from "@/components/ui/overflow-menu/index.tsx";

import "./style.css";

interface Props {
    comment: Comment;
    signedIn: boolean;
    onRemove: (comment: Comment) => void;
    onReport: (comment: Comment) => void;
}

/** One comment. A signed-in user can delete their own comment, or report the comment of another person. */
export default function CommentItem({ comment: c, signedIn, onRemove, onReport }: Props) {
    return (
        <li>
            <div className="fb-head">
                <strong>{c.author ?? "a deleted account"}</strong>
                <time dateTime={c.createdAt}>{new Date(c.createdAt).toLocaleDateString()}</time>
                {signedIn && (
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
                                          onSelect: () => onRemove(c),
                                      },
                                  ]
                                : [
                                      {
                                          label: "Report comment",
                                          icon: <Flag size={16} />,
                                          confirm: "Really report?",
                                          onSelect: () => onReport(c),
                                      },
                                  ]
                        }
                    />
                )}
            </div>
            <p className="fb-text">{c.text}</p>
        </li>
    );
}
