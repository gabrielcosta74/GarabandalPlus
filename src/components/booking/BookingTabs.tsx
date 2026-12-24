"use client";

import type { LucideIcon } from 'lucide-react';
import { useRef } from 'react';

export type BookingTabId = 'payments' | 'trip' | 'dietary';

type BookingTab = {
    id: BookingTabId;
    label: string;
    icon: LucideIcon;
};

/**
 * Segmented control for the private booking page. Full-width on mobile so all
 * targets stay thumb-sized, centred and narrow on desktop.
 */
export default function BookingTabs({
    tabs,
    active,
    onChange,
}: {
    tabs: BookingTab[];
    active: BookingTabId;
    onChange: (id: BookingTabId) => void;
}) {
    const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

    const handleKeyDown = (event: React.KeyboardEvent) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const currentIndex = tabs.findIndex((tab) => tab.id === active);
        const offset = event.key === 'ArrowRight' ? 1 : -1;
        const next = tabs[(currentIndex + offset + tabs.length) % tabs.length];
        onChange(next.id);
        buttonRefs.current[next.id]?.focus();
    };

    return (
        <div
            role="tablist"
            aria-label="Secções da inscrição"
            onKeyDown={handleKeyDown}
            className="mx-auto grid w-full max-w-md grid-cols-[auto_auto_auto] gap-1 sm:grid-cols-3 rounded-full bg-slate-900/90 p-1 shadow-lg shadow-black/50 ring-1 ring-white/10 backdrop-blur-xl"
        >
            {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = tab.id === active;
                return (
                    <button
                        key={tab.id}
                        ref={(node) => { buttonRefs.current[tab.id] = node; }}
                        type="button"
                        role="tab"
                        id={`booking-tab-${tab.id}`}
                        aria-selected={isActive}
                        aria-controls={`booking-panel-${tab.id}`}
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => onChange(tab.id)}
                        className={`flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-1 text-[11px] min-[360px]:px-2 min-[360px]:text-xs sm:px-4 sm:text-sm font-semibold transition-colors ${isActive
                            ? 'bg-white text-[#0b1220]'
                            : 'text-white/55 hover:bg-white/[0.06] hover:text-white'
                            }`}
                    >
                        <Icon className="hidden h-4 w-4 shrink-0 sm:block" />
                        <span>{tab.label}</span>
                    </button>
                );
            })}
        </div>
    );
}
