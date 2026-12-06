import { X } from "lucide-react";

import Comments from "./components/comments";
import Ratings from "./components/ratings";
import "./style.css";
import Button from "@/components/ui/button/index.tsx";

/** The side lane of a puzzle on the server: stars, felt difficulty, solve times and comments. */
export default function Feedback({ id, mine, onClose }: { id: string; mine: boolean; onClose: () => void }) {
    return (
        <section className="play-feedback" aria-label="Ratings and comments">
            <div className="fb-bar">
                <h2>Ratings and comments</h2>
                <Button size="sm" type="button" onClick={onClose} aria-label="Close" title="Close">
                    <X size={14} />
                </Button>
            </div>
            <Ratings id={id} mine={mine} />
            <Comments id={id} />
        </section>
    );
}
