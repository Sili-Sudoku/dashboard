import type { ReactNode } from "react";

import "./style.css";

interface Props {
    title: string;
    description: string;
    /** A row with one checkbox is a `<label>`, so a click on the row toggles it. A row with more controls is a `<div>`. */
    label?: boolean;
    /** A control at the end of the row. */
    action?: ReactNode;
    /** Controls under the description. */
    children?: ReactNode;
}

/** One row of the settings list: a title, a description, and the controls. */
export default function SettingRow({ title, description, label, action, children }: Props) {
    const text = (
        <div>
            <div className="settings-row-title">{title}</div>
            <div className="settings-row-desc">{description}</div>
            {children}
        </div>
    );
    if (label)
        return (
            <label className="settings-row">
                {text}
                {action}
            </label>
        );
    return (
        <div className="settings-row settings-row-static">
            {text}
            {action}
        </div>
    );
}
