"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import styles from "./SidePanel.module.css";

export type PanelTab = "demo" | "overview";

const TABS: { id: PanelTab; label: string }[] = [
    { id: "demo", label: "Demo con Claude" },
    { id: "overview", label: "Panoramica" },
];

interface Props {
    tab: PanelTab;
    onTab: (tab: PanelTab) => void;
    demo: ReactNode;
    overview: ReactNode;
}

/** Colonna di destra in modalità demo: due schede, la demo guidata e il pannello di sempre */
export function SidePanel({ tab, onTab, demo, overview }: Props) {
    const refs = useRef<(HTMLButtonElement | null)[]>([]);

    // frecce, Home e Fine come nel pattern ARIA delle schede
    const onKeyDown = (e: KeyboardEvent, i: number) => {
        const keys: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 };
        if (!(e.key in keys)) return;
        e.preventDefault();
        const next = (keys[e.key] + TABS.length) % TABS.length;
        onTab(TABS[next].id);
        refs.current[next]?.focus();
    };

    return (
        <aside className={`${styles.panel} ${tab === "demo" ? styles.demoFirst : ""}`} aria-label="Pannello laterale">
            <div className={styles.tabs} role="tablist" aria-label="Contenuto del pannello">
                {TABS.map((t, i) => (
                    <button
                        key={t.id}
                        ref={(el) => {
                            refs.current[i] = el;
                        }}
                        id={`tab-${t.id}`}
                        role="tab"
                        aria-selected={tab === t.id}
                        aria-controls={`panel-${t.id}`}
                        tabIndex={tab === t.id ? 0 : -1}
                        onClick={() => onTab(t.id)}
                        onKeyDown={(e) => onKeyDown(e, i)}
                    >
                        {t.label}
                    </button>
                ))}
            </div>
            {TABS.map((t) => (
                <div
                    key={t.id}
                    id={`panel-${t.id}`}
                    role="tabpanel"
                    aria-labelledby={`tab-${t.id}`}
                    hidden={tab !== t.id}
                    className={styles.body}
                >
                    {t.id === "demo" ? demo : overview}
                </div>
            ))}
        </aside>
    );
}
