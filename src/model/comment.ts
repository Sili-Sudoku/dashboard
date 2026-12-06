/** Comments on a published puzzle. The shapes follow contract/openapi.yaml. */

/** Plain text from a stranger. Render it as text only. */
export interface Comment {
    id: number;
    author: string | null;
    text: string;
    createdAt: string;
    mine: boolean;
}

export interface CommentPage {
    items: Comment[];
    nextCursor: string;
}
