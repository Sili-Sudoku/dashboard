import { FEEDBACK_EMAIL, FEEDBACK_HREF } from "@/helpers/feedback.ts";
import { useInstall } from "@/hooks/use_install.ts";
import { usePalette } from "@/hooks/use_palette.ts";
import { useSettings } from "@/hooks/use_settings.ts";

import "./style.css";
import Button from "@/components/ui/button/index.tsx";
import MarkColors from "./components/mark-colors";
import SettingRow from "./components/setting-row";
import StyleChoice from "./components/style-choice";
import ToggleRow from "./components/toggle-row";

export default function Settings() {
    const [settings, setSetting] = useSettings();
    const install = useInstall();
    const [palette, setPalette] = usePalette();

    return (
        <div className="settings-page">
            <h1>Settings</h1>
            <p className="settings-intro">The app saves settings on this device. They apply to every puzzle.</p>

            <section className="settings-list">
                <SettingRow
                    title="Style"
                    description="The look of the app. Slate, Sage and Plum change the colors of the paper. Classic uses the fonts of your system, white and black, and plain buttons. Use the sun or moon button in the header to switch between light and dark."
                >
                    <StyleChoice value={palette} onChange={setPalette} />
                </SettingRow>

                <ToggleRow
                    title="Check notes on leave"
                    description="When you leave a cell, the app flags it in red if its center notes do not include the correct digit."
                    checked={settings.checkNotesOnLeave}
                    onChange={(v) => setSetting("checkNotesOnLeave", v)}
                />

                <ToggleRow
                    title="Highlight matching numbers"
                    description="Double-click a cell to select every cell with the same digit or colour. The same digits are also tinted, until you move to another cell."
                    checked={settings.highlightSameValue}
                    onChange={(v) => setSetting("highlightSameValue", v)}
                />

                <ToggleRow
                    title="Show the puzzle introduction"
                    description="When a puzzle opens, show a popup with its title, its author, its description and its rules. The timer waits until you press Play. You can open the popup again from the Rules bar or the puzzle menu."
                    checked={settings.showPuzzleIntro}
                    onChange={(v) => setSetting("showPuzzleIntro", v)}
                />

                <ToggleRow
                    title="Dock the control panel at the bottom"
                    description="Put the number pad and controls at the bottom of the window, not the top. This is closer to your thumb on a tablet. On a narrow window, the panel is always below the board."
                    checked={settings.dockControlsBottom}
                    onChange={(v) => setSetting("dockControlsBottom", v)}
                />

                <SettingRow
                    title="Mark colors"
                    description="The palette for Color mode on the number pad. Press 1-9 in Color mode to paint with the matching color. Press 0 to paint the board background. The background is always the paper color, so you cannot change it. A cell can have more than one color, for example color 1 and the background. If you change a color, the cells that have it change too."
                >
                    <MarkColors colors={settings.markColors} onChange={(c) => setSetting("markColors", c)} />
                </SettingRow>

                <ToggleRow
                    title="Lock zoom by default"
                    description="Start each board with the zoom toolbar locked. A locked toolbar ignores the wheel, pinch, and fit-to-screen button until you unlock it."
                    checked={settings.zoomLocked}
                    onChange={(v) => setSetting("zoomLocked", v)}
                />

                <ToggleRow
                    title="Sync my solve history when signed in"
                    description="Off by default. When it is on and you are signed in, your best time for each puzzle goes to your account, so you can see it on other devices. The times stay in this browser too. You can delete the synced copy on the History page."
                    checked={settings.syncHistory}
                    onChange={(v) => setSetting("syncHistory", v)}
                />

                {install && (
                    <SettingRow
                        title="Install app"
                        description="Add this app to your device. It opens without the browser bar. It works offline."
                        action={
                            <Button size="sm" type="button" onClick={install}>
                                Install
                            </Button>
                        }
                    />
                )}

                <SettingRow
                    title="Feedback"
                    description="Found a bug, or have an idea? Tell me. This is an early version, and what people say decides what happens next."
                    action={
                        <a className="btn btn-sm" href={FEEDBACK_HREF} data-tip={FEEDBACK_EMAIL} data-tip-align="end">
                            Send feedback
                        </a>
                    }
                />

                <SettingRow
                    title="Your data"
                    description="The app has no tracking and no analytics, and signing in is optional. Your settings, saved progress, and solve times stay on this device, in your browser. If you clear your browser data, they are gone. If you sign in or publish a puzzle, the server stores your account and what you publish, rate, comment on or follow. It stores your solve history only if you turn that on. The README lists everything the server stores."
                />
            </section>
        </div>
    );
}
