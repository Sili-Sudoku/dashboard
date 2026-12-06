import "./style.css";

/** How the app works, and the list of planned features. */
export default function Roadmap() {
    return (
        <>
            <section className="lp-roadmap lp-thesis">
                <h2>How it works</h2>
                <p>
                    No variant is built into the board. A thermometer is a small definition, the same kind as every
                    other constraint, and they all run on one solver. That is why you can change a rule or add a new
                    one, and share it as plain data.
                </p>
            </section>

            <section className="lp-roadmap">
                <h2>Planned features</h2>
                <ul className="lp-roadmap-list">
                    <li>
                        <span className="lp-stamp">planned</span>
                        Publish your puzzles. Other users can find and play them.
                    </li>
                    <li>
                        <span className="lp-stamp">planned</span>
                        Ratings, difficulty feedback, and comments on puzzles
                    </li>
                    <li>
                        <span className="lp-stamp">planned</span>
                        Creator profiles. Follow the creators you like.
                    </li>
                    <li>
                        <span className="lp-stamp">planned</span>
                        Badges that mark solving milestones
                    </li>
                </ul>
            </section>
        </>
    );
}
