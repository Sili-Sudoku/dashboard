import SettingRow from "../setting-row";

interface Props {
    title: string;
    description: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}

/** A setting that is on or off. */
export default function ToggleRow({ title, description, checked, onChange }: Props) {
    return (
        <SettingRow
            label
            title={title}
            description={description}
            action={<input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />}
        />
    );
}
