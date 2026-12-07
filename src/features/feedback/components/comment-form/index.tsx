import Button from "@/components/ui/button/index.tsx";

import "./style.css";

const MAX = 2000;

interface Props {
    text: string;
    busy: boolean;
    onChange: (text: string) => void;
    onSubmit: () => void;
}

/** The box to write a comment, with the length count and the post button. */
export default function CommentForm({ text, busy, onChange, onSubmit }: Props) {
    return (
        <form
            className="fb-form"
            onSubmit={(e) => {
                e.preventDefault();
                onSubmit();
            }}
        >
            <label>
                <span className="sr-only">Add a comment (plain text)</span>
                <textarea
                    value={text}
                    maxLength={MAX}
                    rows={1}
                    placeholder="Add a comment"
                    onChange={(e) => onChange(e.target.value)}
                />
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
    );
}
