import { listFixtures, listPuzzles } from "@/engine/puzzles/index.ts";

import BundledCard from "../bundled-card";

/** The puzzles that ship with the app, and in development the test puzzles. */
export default function BundledPuzzles() {
    const puzzles = listPuzzles();
    // Test puzzles (big boards, the rules demo) are for developers. A visitor of the built app never sees them.
    const fixtures = import.meta.env.DEV ? listFixtures() : [];

    return (
        <>
            <section className="puzzles-list" aria-label="Bundled puzzles">
                {puzzles.map((p) => (
                    <BundledCard key={p.metadata.id} puzzle={p} />
                ))}
            </section>

            {fixtures.length > 0 && (
                <section className="puzzles-fixtures" aria-label="Development fixtures">
                    <h2>Test puzzles</h2>
                    <p>Only in development. They exist to test and measure the app.</p>
                    <div className="puzzles-list">
                        {fixtures.map((p) => (
                            <BundledCard key={p.metadata.id} puzzle={p} />
                        ))}
                    </div>
                </section>
            )}
        </>
    );
}
