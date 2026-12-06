import { Link } from "react-router-dom";

import "./style.css";

/** The two main links of the landing page: browse the puzzles, or open the author tool. */
export default function Ctas() {
    return (
        <div className="lp-ctas">
            <Link to="/puzzles" className="btn btn-primary lp-btn">
                Browse the puzzles
            </Link>
            <Link to="/new" className="btn lp-btn">
                Try the author tool
            </Link>
        </div>
    );
}
