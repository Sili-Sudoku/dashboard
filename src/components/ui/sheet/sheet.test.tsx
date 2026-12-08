// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import Sheet from "./index.tsx";

afterEach(cleanup);

describe("Sheet", () => {
    it("is a modal dialog with the title as its name", () => {
        render(
            <Sheet title="Rules" onClose={() => undefined}>
                <p>Text</p>
            </Sheet>,
        );
        const dialog = screen.getByRole("dialog", { name: "Rules" });
        expect(dialog.getAttribute("aria-modal")).toBe("true");
        expect(screen.getByText("Text")).toBeTruthy();
    });

    it("closes with the X, with Escape and with a press outside, but not with a press inside", () => {
        const onClose = vi.fn();
        const { container } = render(
            <Sheet title="Rules" onClose={onClose}>
                <p>Text</p>
            </Sheet>,
        );
        fireEvent.click(screen.getByText("Text"));
        expect(onClose).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Close" }));
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
        fireEvent.click(container.querySelector(".sheet-backdrop")!);
        expect(onClose).toHaveBeenCalledTimes(3);
    });

    it("when docked, is not modal, and a press around it does not close it", () => {
        const onClose = vi.fn();
        const { container } = render(
            <Sheet title="Rules" docked onClose={onClose}>
                <p>Text</p>
            </Sheet>,
        );
        expect(screen.getByRole("dialog").getAttribute("aria-modal")).toBe("false");
        fireEvent.click(container.querySelector(".sheet-backdrop")!);
        expect(onClose).not.toHaveBeenCalled();
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("shows an action in the place of the X", () => {
        render(
            <Sheet title="Rules" action={<button type="button">Play</button>} onClose={() => undefined}>
                <p>Text</p>
            </Sheet>,
        );
        expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    });
});
