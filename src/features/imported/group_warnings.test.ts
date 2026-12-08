import { describe, expect, it } from "vitest";

import { groupWarnings } from "./group_warnings.ts";

describe("groupWarnings", () => {
    it("joins equal lines with a count and keeps the order of first use", () => {
        expect(groupWarnings(["b", "a", "b", "b", "c", "a"])).toEqual(["b (×3)", "a (×2)", "c"]);
    });

    it("joins lines that differ only in the place or the numbers", () => {
        expect(
            groupWarnings([
                "an overlay of an unknown kind at 3.5,0.5 (width 0.84) was drawn without a rule",
                "an overlay of an unknown kind at 5.5,2.5 (width 0.84) was drawn without a rule",
                'an underlay of an unknown kind at 3.2,1.55 ({"width":0.4,"angle":0}) was drawn without a rule',
                'an underlay of an unknown kind at 4.5,1.2 ({"width":0.1,"angle":0}) was drawn without a rule',
                "a line of colour #ff0000 (12 points) has no known meaning and was drawn without a rule",
            ]),
        ).toEqual([
            "an overlay of an unknown kind was drawn without a rule (×2)",
            "an underlay of an unknown kind was drawn without a rule (×2)",
            "a line of colour #ff0000 has no known meaning and was drawn without a rule",
        ]);
    });

    it("returns an empty list for no lines", () => {
        expect(groupWarnings([])).toEqual([]);
    });
});
