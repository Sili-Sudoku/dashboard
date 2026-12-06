import { FEEDBACK_EMAIL, FEEDBACK_HREF } from "@/helpers/feedback.ts";
import { useInstall } from "@/hooks/use_install.ts";
import { PALETTES, usePalette } from "@/hooks/use_palette.ts";
import { useSettings } from "@/hooks/use_settings.ts";
import { DEFAULT_MARK_COLORS } from "@/runtime/mark_colors.ts";

import "./style.css";
import Button from "@/components/ui/button/index.tsx";

export default function Settings() {
    const [settings, setSetting] = useSettings();
    const install = useInstall();
    const [palette, setPalette] = usePalette();

    return (
        <div className="settings-page">
            <h1>Settings</h1>
            <p className="settings-intro">The app saves settings on this device. They apply to every puzzle.</p>

            <section className="settings-list">
                <div className="settings-row settings-row-static">
                    <div>
                        <div className="settings-row-title">Style</div>
                        <div className="settings-row-desc">
                            The look of the app. Slate, Sage and Plum change the colors of the paper. Classic uses the
                            fonts of your system, white and black, and plain buttons. Use the sun or moon button in the
                            header to switch between light and dark.
                        </div>
                        <div className="settings-choice" role="group" aria-label="Style">
                            {PALETTES.map((p) => (
                                <Button
                                    size="sm"
                                    key={p.id}
                                    type="button"

                                    aria-pressed={palette === p.id}
                                    onClick={() => setPalette(p.id)}
                                >
                                    {p.label}
                                </Button>
                            ))}
                        </div>
                    </div>
                </div>

                <label className="settings-row">
                    <div>
                        <div className="settings-row-title">Check notes on leave</div>
                        <div className="settings-row-desc">
                            When you leave a cell, the app flags it in red if its center notes do not include the
                            correct digit.
                        </div>
                    </div>
                    <input
                        type="checkbox"
                        checked={settings.checkNotesOnLeave}
                        onChange={(e) => setSetting("checkNotesOnLeave", e.target.checked)}
                    />
                </label>

                <label className="settings-row">
                    <div>
                        <div className="settings-row-title">Highlight matching numbers</div>
                        <div className="settings-row-desc">
                            Double-click a cell to select every cell with the same digit or colour. The same digits are
                            also tinted, until you move to another cell.
                        </div>
                    </div>
                    <input
                        type="checkbox"
                        checked={settings.highlightSameValue}
                        onChange={(e) => setSetting("highlightSameValue", e.target.checked)}
                    />
                </label>

                <label className="settings-row">
                    <div>
                        <div className="settings-row-title">Dock the control panel at the bottom</div>
                        <div className="settings-row-desc">
                            Put the number pad and controls at the bottom of the window, not the top. This is closer to
                            your thumb on a tablet. On a narrow window, the panel is always below the board.
                        </div>
                    </div>
                    <input
                        type="checkbox"
                        checked={settings.dockControlsBottom}
                        onChange={(e) => setSetting("dockControlsBottom", e.target.checked)}
                    />
                </label>

                <div className="settings-row settings-row-static">
                    <div>
                        <div className="settings-row-title">Mark colors</div>
                        <div className="settings-row-desc">
                            The palette for Color mode on the number pad. Press 1-9 in Color mode to paint with the
                            matching color. Press 0 to paint the board background. The background is always the paper
                            color, so you cannot change it. A cell can have more than one color, for example color 1 and
                            the background. If you change a color, the cells that have it change too.
                        </div>
                        <div className="settings-palette">
                            {settings.markColors.map((color, i) => (
                                <input
                                    key={i}
                                    type="color"
                                    value={color}
                                    aria-label={`Color ${i + 1}`}
                                    onChange={(e) =>
                                        setSetting(
                                            "markColors",
                                            settings.markColors.map((c, j) => (j === i ? e.target.value : c)),
                                        )
                                    }
                                />
                            ))}
                        </div>
                        <Button
                            size="sm"
                            type="button"

                            onClick={() => setSetting("markColors", DEFAULT_MARK_COLORS)}
                        >
                            Reset colors
                        </Button>
                    </div>
                </div>

                <label className="settings-row">
                    <div>
                        <div className="settings-row-title">Lock zoom by default</div>
                        <div className="settings-row-desc">
                            Start each board with the zoom toolbar locked. A locked toolbar ignores the wheel, pinch,
                            and fit-to-screen button until you unlock it.
                        </div>
                    </div>
                    <input
                        type="checkbox"
                        checked={settings.zoomLocked}
                        onChange={(e) => setSetting("zoomLocked", e.target.checked)}
                    />
                </label>

                <label className="settings-row">
                    <div>
                        <div className="settings-row-title">Sync my solve history when signed in</div>
                        <div className="settings-row-desc">
                            Off by default. When it is on and you are signed in, your best time for each puzzle goes to
                            your account, so you can see it on other devices. The times stay in this browser too. You
                            can delete the synced copy on the History page.
                        </div>
                    </div>
                    <input
                        type="checkbox"
                        checked={settings.syncHistory}
                        onChange={(e) => setSetting("syncHistory", e.target.checked)}
                    />
                </label>

                {install && (
                    <div className="settings-row settings-row-static">
                        <div>
                            <div className="settings-row-title">Install app</div>
                            <div className="settings-row-desc">
                                Add this app to your device. It opens without the browser bar. It works offline.
                            </div>
                        </div>
                        <Button size="sm" type="button" onClick={install}>
                            Install
                        </Button>
                    </div>
                )}

                <div className="settings-row settings-row-static">
                    <div>
                        <div className="settings-row-title">Feedback</div>
                        <div className="settings-row-desc">
                            Found a bug, or have an idea? Tell me. This is an early version, and what people say decides
                            what happens next.
                        </div>
                    </div>
                    <a className="btn btn-sm" href={FEEDBACK_HREF} data-tip={FEEDBACK_EMAIL} data-tip-align="end">
                        Send feedback
                    </a>
                </div>

                <div className="settings-row settings-row-static">
                    <div>
                        <div className="settings-row-title">Your data</div>
                        <div className="settings-row-desc">
                            The app has no tracking and no analytics, and signing in is optional. Your settings, saved
                            progress, and solve times stay on this device, in your browser. If you clear your browser
                            data, they are gone. If you sign in or publish a puzzle, the server stores your account and
                            what you publish, rate, comment on or follow. It stores your solve history only if you turn
                            that on. The README lists everything the server stores.
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
}
