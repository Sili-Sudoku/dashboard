import { X } from "lucide-react";

import Comments from "./comments.tsx";
import Ratings from "./ratings.tsx";
import "./style.css";

/** The side lane of a puzzle on the server: stars, felt difficulty, solve times and comments. */
export default function Feedback({ id, mine, onClose }: { id: string; mine: boolean; onClose: () => void }) {
    return (
        <section className="play-feedback" aria-label="Ratings and comments">
            <div className="fb-bar">
                <h2>Ratings and comments</h2>
                <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close" title="Close">
                    <X size={14} />
                </button>
            </div>
            <Ratings id={id} mine={mine} />
            <Comments id={id} />
        </section>
    );
}
