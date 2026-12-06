import Button from "@/components/ui/button/index.tsx";
import { PALETTES, type Palette } from "@/hooks/use_palette.ts";

import "./style.css";

interface Props {
    value: Palette;
    onChange: (palette: Palette) => void;
}

/** One button for each palette. The chosen palette is pressed. */
export default function StyleChoice({ value, onChange }: Props) {
    return (
        <div className="settings-choice" role="group" aria-label="Style">
            {PALETTES.map((p) => (
                <Button size="sm" key={p.id} type="button" aria-pressed={value === p.id} onClick={() => onChange(p.id)}>
                    {p.label}
                </Button>
            ))}
        </div>
    );
}
