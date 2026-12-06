import Field from "@/components/ui/field/index.tsx";

import "./style.css";

interface Props {
    author: string;
    source: string;
    sourceBad: boolean;
    /** The name of the signed-in user. It is the hint in the author field. */
    username?: string;
    onAuthor: (value: string) => void;
    onSource: (value: string) => void;
}

/** The author credit and the source link. */
export default function CreditFields({ author, source, sourceBad, username, onAuthor, onSource }: Props) {
    return (
        <>
            <Field id="publish-author" label="Author credit" className="publish-field">
                <input
                    id="publish-author"
                    value={author}
                    maxLength={100}
                    onChange={(e) => onAuthor(e.target.value)}
                    placeholder={username ?? "Your name, or the maker's name"}
                />
            </Field>
            <Field id="publish-source" label="Source link (optional)" className="publish-field">
                <input
                    id="publish-source"
                    value={source}
                    maxLength={500}
                    inputMode="url"
                    onChange={(e) => onSource(e.target.value)}
                    aria-invalid={sourceBad}
                    aria-describedby="publish-source-hint"
                    placeholder="https://"
                />
                <small id="publish-source-hint">
                    {sourceBad ? "Use a link that starts with https://." : "Where the puzzle came from. Shown as text."}
                </small>
            </Field>
        </>
    );
}
