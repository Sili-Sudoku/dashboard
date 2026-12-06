import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import "./style.css";

type Props =
    | { placeholder: true }
    | {
          placeholder?: false;
          to: string;
          title: ReactNode;
          /** The whole card is the link, and the title is plain text. Without it, the title is the link and it stretches over the card. */
          whole?: boolean;
          /** The tag of the card when the title is the link. A list item goes in a list. */
          as?: "div" | "li";
          /** The classes of a variant, for example `pc-imported`. */
          className?: string;
          /** The description (`p.pc-desc`), the facts (`div.pc-meta`), the chips (`div.pc-sources`), or a button. */
          children?: ReactNode;
      };

/**
 * The card of a puzzle in a list. It owns the shell and the rules of the `.puzzle-card` and `.pc-*` classes.
 * The caller gives the content, so the three kinds of card (bundled, published, imported) keep their own text.
 * A card with a button or a second link must not be a whole link: the stretched title link keeps them clickable.
 */
export default function PuzzleCard(props: Props) {
    if (props.placeholder) return <div className="puzzle-card puzzle-card--placeholder" />;
    const { to, title, whole, as: Tag = "div", className, children } = props;
    if (whole)
        return (
            <Link to={to} className={["puzzle-card", className].filter(Boolean).join(" ")}>
                <div className="pc-title">{title}</div>
                {children}
            </Link>
        );
    return (
        <Tag className={["puzzle-card", className, "pc-stretch"].filter(Boolean).join(" ")}>
            <Link to={to} className="pc-title pc-link">
                {title}
            </Link>
            {children}
        </Tag>
    );
}
