import type { Page } from "@playwright/test";

// Shared by the phone and feedback specs.

export const CONTROLS = "button, a[href], input, select, textarea, [role=button], [role=tab], [role=menuitem], summary";

export interface Found {
    covered: string[];
    small: string[];
}

/** Visible controls of the page: the ones covered by something else, and the ones under 44 by 44. */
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
            if (top && !target.contains(top) && !top.contains(target)) {
                covered.push(`${name(e)} is covered by ${name(top)} .${String(top.className).slice(0, 30)}`);
            }
        }
        return { covered, small };
    }, CONTROLS);
