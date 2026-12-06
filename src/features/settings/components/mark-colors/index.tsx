import Button from "@/components/ui/button/index.tsx";
import { DEFAULT_MARK_COLORS } from "@/engine/runtime/mark_colors.ts";

import "./style.css";

interface Props {
    colors: readonly string[];
    onChange: (colors: readonly string[]) => void;
}

/** One color input for each mark color, and a button to reset them. */
export default function MarkColors({ colors, onChange }: Props) {
    return (
        <>
            <div className="settings-palette">
                {colors.map((color, i) => (
                    <input
                        key={i}
                        type="color"
                        value={color}
                        aria-label={`Color ${i + 1}`}
                        onChange={(e) => onChange(colors.map((c, j) => (j === i ? e.target.value : c)))}
                    />
                ))}
            </div>
            <Button size="sm" type="button" onClick={() => onChange(DEFAULT_MARK_COLORS)}>
                Reset colors
            </Button>
        </>
    );
}
