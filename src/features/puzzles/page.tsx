import { Link, useSearchParams } from "react-router-dom";

import ImportedPuzzles from "@/features/imported/index.ts";
import BundledPuzzles from "./components/bundled";
import CommunityPuzzles from "./components/community";
import PageTabs from "./components/page-tabs";
import { tabOf, type TabId } from "./components/page-tabs/tabs.ts";
import "./style.css";

export default function PuzzleList() {
    const [params, setParams] = useSearchParams();
    const tab = tabOf(params.get("tab"));
    // The tab is in the address, so a link, a reload and the back button keep it.
    const select = (next: TabId) => setParams(next === tabOf(null) ? {} : { tab: next }, { replace: true });

    return (
        <div className="puzzles-page">
            <section className="puzzles-intro">
                <h1>Puzzles</h1>
                <p>
                    Classic Sudoku and variants. Have a puzzle from f-puzzles or SudokuMaker?{" "}
                    <Link to="/new">Import it</Link>.
                </p>
            </section>

            <PageTabs tab={tab} onChange={select} />

            {tab === "community" && <CommunityPuzzles />}
            {tab === "imported" && <ImportedPuzzles />}
            {tab === "bundled" && <BundledPuzzles />}
        </div>
    );
}
