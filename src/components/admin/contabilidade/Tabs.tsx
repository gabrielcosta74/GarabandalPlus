"use client";

/** Underlined tabs with their count beside, the same as in Transações. */
export default function Tabs<Key extends string>({ tabs, tab, counts, onChange }: {
  tabs: { key: Key; label: string }[];
  tab: Key;
  counts: Partial<Record<Key, number>>;
  onChange: (tab: Key) => void;
}) {
  return (
    <nav className="flex max-w-full gap-5 overflow-x-auto [scrollbar-width:none] sm:gap-7" aria-label="Secções da contabilidade">
      {tabs.map(({ key, label }, index) => (
        <button
          key={key} type="button" onClick={() => onChange(key)} aria-current={tab === key ? 'page' : undefined}
          className={`-mb-px h-12 shrink-0 whitespace-nowrap border-b-2 font-semibold! outline-none transition-colors focus-visible:bg-paper ${tab === key ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}
        >
          {label}{counts[key] !== undefined && <span className={`ml-1.5 font-medium text-muted ${index ? 'max-sm:hidden' : ''}`}>{counts[key]}</span>}
        </button>
      ))}
    </nav>
  );
}
