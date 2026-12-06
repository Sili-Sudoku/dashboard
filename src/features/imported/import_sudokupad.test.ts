import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/services/fetch.ts";

const fetchSudokuPad = vi.fn();
vi.mock("@/services/puzzles.ts", async (original) => ({
    ...(await original<typeof import("@/services/puzzles.ts")>()),
    fetchSudokuPad: (id: string) => fetchSudokuPad(id),
}));

const importSudokuPad = vi.fn();
vi.mock("@/engine/interop/sudokupad.ts", () => ({
    extractSudokuPadId: (s: string) => (s.startsWith("https://sudokupad.app/") ? s.slice(22) : null),
    importSudokuPad: (data: string, opts?: unknown) => importSudokuPad(data, opts),
}));

const { importSudokuPadLocal } = await import("./import_sudokupad.ts");

describe("a short SudokuPad link goes through the API", () => {
    afterEach(() => vi.clearAllMocks());

    it("imports the data the API returns", async () => {
        fetchSudokuPad.mockResolvedValue({ data: "sclDATA" });
        importSudokuPad.mockReturnValue({ puzzle: {}, warnings: [] });

        await importSudokuPadLocal("https://sudokupad.app/user/abc");

        expect(fetchSudokuPad).toHaveBeenCalledWith("user/abc");
        expect(importSudokuPad).toHaveBeenCalledWith("sclDATA", { sourceId: "user/abc" });
    });

    it("says what to paste when the API is down", async () => {
        fetchSudokuPad.mockRejectedValue(new ApiError("offline", 0, "offline", "Cannot reach the server."));

        const result = await importSudokuPadLocal("https://sudokupad.app/abcd");

        expect(result).toBeInstanceOf(Error);
        expect((result as Error).message).toMatch(/cannot be reached.*sudokupad\.app\/scl/);
    });

    it("passes on the server's reason, such as a limit", async () => {
        fetchSudokuPad.mockRejectedValue(
            new ApiError("http", 429, "busy", "too many imports from everybody right now"),
        );

        const result = await importSudokuPadLocal("https://sudokupad.app/abcd");

        expect((result as Error).message).toMatch(/^too many imports from everybody right now\. Paste/);
    });

    it("needs no network for pasted data", async () => {
        importSudokuPad.mockReturnValue({ puzzle: {}, warnings: [] });

        await importSudokuPadLocal("sclPASTED");

        expect(fetchSudokuPad).not.toHaveBeenCalled();
        expect(importSudokuPad).toHaveBeenCalledWith("sclPASTED", undefined);
    });
});
