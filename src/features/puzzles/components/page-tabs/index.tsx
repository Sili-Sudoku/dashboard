import Button from "@/components/ui/button/index.tsx";
import { TABS, type TabId } from "./tabs.ts";

interface Props {
    tab: TabId;
    onChange: (tab: TabId) => void;
}

/** The lists of the page, one at a time. The bar has a fixed place and height, so a tab never moves the page. */
export default function PageTabs({ tab, onChange }: Props) {
    return (
        <div className="puzzles-page-tabs" role="group" aria-label="Which puzzles">
            {TABS.map((t) => (
                <Button
                    key={t.id}
                    type="button"
                    active={tab === t.id}
                    aria-pressed={tab === t.id}
                    onClick={() => onChange(t.id)}
                >
                    {t.label}
                </Button>
            ))}
        </div>
    );
}
