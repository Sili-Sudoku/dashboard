import { Link } from "react-router-dom";

import type { Problem } from "@/features/play/hooks/use_resolved_puzzle.ts";

import "@/components/ui/error-boundary/style.css";

const TEXT: Record<Problem, { title: string; body: string }> = {
    invalid: {
        title: "This puzzle could not be opened",
        body: "The link may be cut off or damaged, or a newer version of the app may have made the puzzle. Check the link, or ask the person who sent it for a new one.",
    },
    notfound: {
        title: "This puzzle is not here",
        body: "It may have been deleted by its owner, or the link may have a typo.",
    },
    offline: {
        title: "Cannot reach the server",
        body: "This puzzle lives on the server, and the server cannot be reached now. You may be offline. Bundled puzzles and links that hold the whole puzzle still open without a connection.",
    },
    rejected: {
        title: "This puzzle was not accepted",
        body: "The server checked it and found a problem, so it is not public.",
    },
    failed: {
        title: "The server had a problem",
        body: "Try again in a moment.",
    },
};

const NOT_ON_THIS_DEVICE = {
    title: "This puzzle is not on this device",
    body: "A puzzle imported from SudokuPad stays in the browser that imported it. It cannot be opened from a link or in another browser. Import it again from SudokuPad here.",
};

export default function Unavailable({
    problem,
    error,
    imported = false,
}: {
    problem: Problem;
    error?: string;
    imported?: boolean;
}) {
    const { title, body } = imported && problem === "notfound" ? NOT_ON_THIS_DEVICE : TEXT[problem];
    return (
        <div className="error-page" role="alert">
            <h1>{title}</h1>
            <p className="error-page-message">{body}</p>
            {error && (
                <details className="error-page-details">
                    <summary>Details</summary>
                    <p>{error}</p>
                </details>
            )}
            <div className="error-page-actions">
                <Link to="/puzzles" className="btn btn-primary">
                    Browse puzzles
                </Link>
                <Link to="/" className="btn">
                    Home
                </Link>
            </div>
        </div>
    );
}
