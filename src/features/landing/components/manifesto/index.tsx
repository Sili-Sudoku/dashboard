import "./style.css";

/** Three short cards: solve, make, bring your puzzles. */
export default function Manifesto() {
    return (
        <section className="lp-manifesto">
            <article>
                <span className="lp-num">01</span>
                <h2>Solve</h2>
                <p>
                    Pencil marks, colours, undo and a check against the solution. Everything runs in your browser, with
                    no account and no install.
                </p>
            </article>
            <article>
                <span className="lp-num">02</span>
                <h2>Make your own</h2>
                <p>
                    Use the visual editor or edit the JSON directly. Both give the same puzzle, and the solver tells you
                    whether it has one solution, several, or none.
                </p>
            </article>
            <article>
                <span className="lp-num">03</span>
                <h2>Bring your puzzles</h2>
                <p>
                    Import from f-puzzles or SudokuMaker, and export to SudokuPad. Anything that cannot carry over is
                    reported rather than silently dropped.
                </p>
            </article>
        </section>
    );
}
