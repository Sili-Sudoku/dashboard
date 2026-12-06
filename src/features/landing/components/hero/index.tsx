import { Link } from "react-router-dom";

import { SOURCE_HREF } from "@/helpers/feedback.ts";
import Ctas from "../ctas";
import HeroSheet from "../hero-sheet";

import "./style.css";

/** The first screen: the promise, the two main links, and the sample puzzle. */
export default function Hero() {
    return (
        <section className="lp-hero">
            <div className="lp-hero-copy">
                <p className="lp-kicker">sudoku variants, in your browser</p>
                <h1>
                    Solve variant sudoku. <em>Make your own.</em>
                </h1>
                <p className="lp-lede">
                    Thermometers, killer cages, arrows, kropki dots and more. Play puzzles on a clean board that works
                    on a phone, or build one yourself and let the solver check that it has exactly one answer.
                </p>
                <p className="lp-source">
                    Source-available under the Business Source License.
                    {SOURCE_HREF && (
                        <>
                            {" "}
                            <a href={SOURCE_HREF}>Read the code</a>
                        </>
                    )}
                </p>
                <Ctas />
            </div>

            <Link to="/p/first-puzzle" className="lp-hero-side">
                <div className="lp-hero-art" aria-hidden="true">
                    <div className="lp-sheet lp-sheet-back" />
                    <div className="lp-sheet lp-sheet-mid" />
                    <HeroSheet />
                </div>
                <span className="btn btn-primary lp-btn lp-solve">Solve this puzzle</span>
            </Link>
        </section>
    );
}
