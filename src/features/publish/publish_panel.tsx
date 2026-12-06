import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";

import Published from "./components/published";
import PublishFormView from "./components/publish-form";
import { usePublish } from "./hooks/use_publish.ts";
import { usePublishForm } from "./hooks/use_publish_form.ts";
import "./style.css";

interface Props {
    definition: PuzzleDefinition;
}

/**
 * The Publish step of the Author page. Publishing needs the server. Everything else on the page does not,
 * so a failure here only shows a message in this panel.
 */
export default function PublishPanel({ definition }: Props) {
    const { state, publish, reset } = usePublish();
    const form = usePublishForm(definition);

    if (state.step === "published") return <Published state={state} onReset={reset} />;
    return <PublishFormView state={state} form={form} onPublish={() => void publish(form.withCredit())} />;
}
