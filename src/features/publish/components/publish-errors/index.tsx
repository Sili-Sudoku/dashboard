import type { PublishState } from "../../hooks/use_publish.ts";

import "./style.css";

/** What went wrong, or that the server is still checking. It shows nothing for the other steps. */
export default function PublishErrors({ state }: { state: PublishState }) {
    return (
        <>
            {state.step === "rejected" && (
                <div className="publish-error" role="alert">
                    <p>The server did not accept the puzzle:</p>
                    <ul>
                        {state.errors.map((e) => (
                            <li key={e}>{e}</li>
                        ))}
                    </ul>
                </div>
            )}
            {state.step === "failed" && (
                <p className="publish-error" role="alert">
                    {state.message}
                    {state.offline && " Your puzzle is not lost: you can keep editing and try again."}
                </p>
            )}
            {state.step === "pending" && <p role="status">Stored. The server is checking the puzzle…</p>}
        </>
    );
}
