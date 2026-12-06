import { Link } from "react-router-dom";

import { FEEDBACK_EMAIL, FEEDBACK_HREF, SOURCE_HREF } from "@/helpers/feedback.ts";

import "./style.css";

export default function Footer() {
    return (
        <footer className="lp-footer">
            {SOURCE_HREF && (
                <>
                    <a href={SOURCE_HREF}>Source code</a>
                    {" · "}
                </>
            )}
            <Link to="/ownership">Puzzle ownership</Link>
            {" · "}
            <Link to="/ai">AI disclaimer</Link>
            {" · "}
            <a href="/third-party-notices.txt">Third-party licences</a>
            {" · "}
            <a href={FEEDBACK_HREF} data-tip={FEEDBACK_EMAIL} data-tip-align="end">
                Feedback
            </a>
        </footer>
    );
}
