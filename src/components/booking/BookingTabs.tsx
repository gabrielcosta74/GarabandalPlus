"use client";

import { useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import s from './booking.module.css';

export type BookingTabId = 'payments' | 'trip' | 'dietary';

export default function BookingTabs({ tabs, active, onChange, label }: {
    tabs: { id: BookingTabId; label: string }[];
    active: BookingTabId;
    onChange: (id: BookingTabId) => void;
    label: string;
}) {
    const still = useReducedMotion();
    const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

    const handleKeyDown = (event: React.KeyboardEvent) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const offset = event.key === 'ArrowRight' ? 1 : -1;
        const next = tabs[(tabs.findIndex((tab) => tab.id === active) + offset + tabs.length) % tabs.length];
        onChange(next.id);
        buttonRefs.current[next.id]?.focus();
    };

    return (
        <div role="tablist" aria-label={label} onKeyDown={handleKeyDown} className={s.tabs}>
            {tabs.map((tab) => {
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
                    >
                        {isActive && <motion.i layoutId="booking-tab" transition={{ duration: still ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }} />}
                        <span>{tab.label}</span>
                    </button>
                );
            })}
        </div>
    );
}
