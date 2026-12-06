import type { ReactNode } from "react";

interface Props {
    /** The id of the input inside. The label points to it. */
    id: string;
    label: string;
    /** The class of the wrapper, for the layout of the form that holds the field. */
    className?: string;
    /** The input, and the hint or the error under it. */
    children: ReactNode;
}

/** A label and the input it names. It keeps the pair together, so the `htmlFor` and the `id` cannot drift apart. */
export default function Field({ id, label, className, children }: Props) {
    return (
        <div className={className}>
            <label htmlFor={id}>{label}</label>
            {children}
        </div>
    );
}
