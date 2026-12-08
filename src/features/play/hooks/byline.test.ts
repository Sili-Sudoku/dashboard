import { describe, expect, it } from "vitest";

import { bylineOf } from "./byline.ts";

describe("bylineOf", () => {
    it("prefers the author, then the source, then the owner", () => {
        const source = new URL("https://sudokupad.app/abc");
        expect(bylineOf("Ann", source, "bob")).toBe("by Ann");
        expect(bylineOf(undefined, source, "bob")).toBe("from sudokupad.app");
        expect(bylineOf(undefined, undefined, "bob")).toBe("by bob");
        expect(bylineOf(undefined, undefined, undefined)).toBeUndefined();
    });
});
