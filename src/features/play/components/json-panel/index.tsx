import { Copy, X } from "lucide-react";

import Button from "@/components/ui/button/index.tsx";

import "./style.css";

export type JsonView = "off" | "artifact" | "compiled";

/** The side lane that shows the puzzle as JSON: the authored artifact, or the compiled primitives. */
export default function JsonPanel({
    view,
    text,
    copied,
    onView,
    onCopy,
}: {
    view: Exclude<JsonView, "off">;
    text: string;
    copied: boolean;
    onView: (view: JsonView) => void;
    onCopy: () => void;
}) {
    return (
        <section className="play-json">
            <div className="pj-bar">
                <div className="pj-tabs">
                    <Button size="sm" active={view === "artifact"} onClick={() => onView("artifact")}>
                        Artifact (authored)
                    </Button>
                    <Button size="sm" active={view === "compiled"} onClick={() => onView("compiled")}>
                        Compiled (primitives that the runtime reads)
                    </Button>
                </div>
                <div className="pj-bar-right">
                    <Button size="sm" onClick={onCopy} title="Copy JSON">
                        <Copy size={14} /> {copied ? "Copied" : "Copy"}
                    </Button>
                    <Button size="sm" onClick={() => onView("off")} title="Close" aria-label="Close">
                        <X size={14} />
                    </Button>
                </div>
            </div>
            <p className="pj-note">
                {view === "artifact"
                    ? "The serializable puzzle definition. A URL, file, or database row holds this."
                    : "After compile, the runtime expands definition references and resolves selectors. Each constraint is a primitive expression with a tag for its source."}
            </p>
            <pre>{text}</pre>
        </section>
    );
}
