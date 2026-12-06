import "./style.css";

import type { ComponentProps } from "react";

interface Props extends ComponentProps<"button"> {
    variant?: "primary" | "ghost" | "flat";
    size?: "sm";
    /** A square button that holds one icon. */
    icon?: boolean;
    /** The toggled-on look. Set `aria-pressed` too, so the announced state matches. */
    active?: boolean;
}

/**
 * The `.btn` button. A variant is a CSS class (`btn-primary`), so the look stays in the stylesheet.
 * It passes every other prop to the native button. It sets no `type`: a button in a form keeps the native default.
 */
export default function Button({ variant, size, icon, active, className, ...rest }: Props) {
    const classes = [
        "btn",
        size && `btn-${size}`,
        variant && `btn-${variant}`,
        icon && "btn-icon",
        active && "active",
        className,
    ];
    return <button className={classes.filter(Boolean).join(" ")} {...rest} />;
}
