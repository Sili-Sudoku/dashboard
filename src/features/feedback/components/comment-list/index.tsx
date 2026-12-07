import type { Comment } from "@/model/comment.ts";
import CommentItem from "../comment-item";

import "./style.css";

interface Props {
    items: Comment[];
    signedIn: boolean;
    onRemove: (comment: Comment) => void;
}

export default function CommentList({ items, signedIn, onRemove }: Props) {
    return (
        <ul className="fb-list">
            {items.map((c) => (
                <CommentItem key={c.id} comment={c} signedIn={signedIn} onRemove={onRemove} />
            ))}
        </ul>
    );
}
