import { Link } from "react-router-dom";

import type { HistoryEntry } from "@/model/history.ts";

import "./style.css";

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

interface Props {
    items: HistoryEntry[];
    titles: Record<string, string>;
}

/** The best time and the solve date of each puzzle. */
export default function HistoryTable({ items, titles }: Props) {
    return (
        <table className="history-table">
            <thead>
                <tr>
                    <th>Puzzle</th>
                    <th>Best time</th>
                    <th>Solved</th>
                </tr>
            </thead>
            <tbody>
                {items.map((e) => (
                    <tr key={e.puzzleId}>
                        <td>
                            <Link to={`/p/${e.puzzleId}`}>{titles[e.puzzleId] ?? e.puzzleId}</Link>
                        </td>
                        <td>{e.seconds === null ? "" : clock(e.seconds)}</td>
                        <td>{e.solvedAt ? new Date(e.solvedAt).toLocaleDateString() : ""}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
