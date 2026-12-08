export const TABS = [
    { id: "community", label: "Community" },
    { id: "imported", label: "Imported" },
    { id: "bundled", label: "Bundled" },
] as const;

export type TabId = (typeof TABS)[number]["id"];

/** The tab of the address (?tab=…). An unknown value falls back to the first tab. */
export const tabOf = (value: string | null): TabId => TABS.find((t) => t.id === value)?.id ?? TABS[0].id;
