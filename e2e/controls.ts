import type { Page } from "@playwright/test";
import lzString from "lz-string";

// Shared by the phone, feedback and baseline specs.

export const CONTROLS = "button, a[href], input, select, textarea, [role=button], [role=tab], [role=menuitem], summary";

export interface Found {
    covered: string[];
    small: string[];
}

/** Visible controls of the page: the ones covered by something else (not by a sticky bar), and the ones under 44 by 44. */
export const inspect = (page: Page): Promise<Found> =>
    page.evaluate((selector) => {
        const name = (e: Element) =>
            `${e.tagName.toLowerCase()} "${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 30)}"`;
        const covered: string[] = [];
        const small: string[] = [];
        for (const e of Array.from(document.querySelectorAll(selector))) {
            // A checkbox or radio is tapped through its label, so the label is the target.
            const target = e.closest("label") ?? e;
            const r = target.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            // A skip link waits off screen until it gets focus.
            if (r.right <= 0 || r.bottom <= 0) continue;
            const style = getComputedStyle(e);
            if (style.visibility === "hidden" || style.display === "none") continue;
            // A link inside a sentence is exempt from the size rule (WCAG 2.5.8 inline exception).
            const inline = e.tagName === "A" && e.closest("p, li, dd") !== null;
            if (!inline && (r.width < 44 || r.height < 44)) {
                small.push(`${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
            }
            // The centre of the control must hit the control, if it is on screen.
            const x = r.left + r.width / 2;
            const y = r.top + r.height / 2;
            if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
            const top = document.elementFromPoint(x, y);
            // A sticky bar (the keys on a phone) lets the page scroll under it. A control that waits below the bar
            // is not covered: a scroll brings it out. A fixed element (a toast) never lets it out, so it counts.
            const underBar = (e: Element | null): boolean =>
                e !== null && (getComputedStyle(e).position === "sticky" || underBar(e.parentElement));
            if (top && !target.contains(top) && !top.contains(target) && !underBar(top)) {
                covered.push(`${name(e)} is covered by ${name(top)} .${String(top.className).slice(0, 30)}`);
            }
        }
        return { covered, small };
    }, CONTROLS);

const SOLUTION = "123456456123231564564231312645645312";

/** A small valid SudokuPad puzzle (6x6) with the given title, in the compact format. */
export const scl = (title: string): string => {
    const boxes: string[] = [];
    for (let br = 0; br < 3; br++) {
        for (let bc = 0; bc < 2; bc++) {
            const cells: string[] = [];
            for (let r = 2 * br; r < 2 * br + 2; r++)
                for (let c = 3 * bc; c < 3 * bc + 3; c++) cells.push(`[${r},${c}]`);
            boxes.push(`[${cells.join(",")}]`);
        }
    }
    const rows = Array.from({ length: 6 }, () => "[,,,,,]").join(",");
    const compact = `{id:'e2e_${title}',ca:[{v:'title: ${title}'},{v:'solution: ${SOLUTION}'}],ce:[${rows}],re:[${boxes.join(",")}]}`;
    return `scl${lzString.compressToBase64(compact)}`;
};

/** Paste the text into the import dialog and submit it. A phone test taps. A desktop test clicks. */
export const importFromSudokuPad = async (page: Page, pasted: string, how: "tap" | "click" = "tap") => {
    // On the puzzle list the import is in its own tab.
    const tab = page.getByRole("button", { name: "Imported", exact: true });
    const open = page.getByRole("button", { name: "Import a puzzle" });
    await tab.or(open).first().waitFor();
    if (await tab.isVisible()) await tab[how]();
    await open[how]();
    await page.getByRole("dialog").locator("textarea").fill(pasted);
    await page.getByRole("dialog").getByRole("button", { name: "Import", exact: true })[how]();
};
