import { describe, expect, it } from "vitest";
import { toYaml } from "./yaml.ts";

describe("toYaml", () => {
    it("writes nested maps and lists", () => {
        const text = toYaml({ a: 1, b: [{ c: "x", d: [] }, "y"], e: {}, "f g": null });
        expect(text).toBe('a: 1\nb:\n  - c: "x"\n    d: []\n  - "y"\ne: {}\n"f g": null\n');
    });
});
