"use client";

import { useEffect, useMemo, useState } from "react";
import { DemoChat } from "@/components/DemoChat";
import { EventPopover } from "@/components/EventPopover";
import { Header } from "@/components/Header";
import { SidePanel, type PanelTab } from "@/components/SidePanel";
import { Sidebar } from "@/components/Sidebar";
import { WeekCalendar } from "@/components/WeekCalendar";
import { useMeetings } from "@/hooks/useMeetings";
import { addDays, startOfWeek } from "@/lib/dates";
import type { DemoAction } from "@/lib/demo";
import type { Meeting } from "@/lib/types";
import styles from "./page.module.css";

export default function Page() {
    // il calendario dipende dall'ora del browser: lo disegno solo lato client
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    return mounted ? <Home /> : <div className={styles.app} aria-busy="true" />;
}

function Home() {
    const [now, setNow] = useState(() => new Date());
    const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [tab, setTab] = useState<PanelTab>("demo");

    // l'ora corrente si aggiorna ogni minuto (linea verde nel calendario)
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), 60_000);
        return () => clearInterval(id);
    }, []);

    // dal backend chiedo la settimana visibile più le due successive, per la lista dell'impact
    const from = weekStart < startOfWeek(now) ? weekStart : startOfWeek(now);
    const to = addDays(weekStart > startOfWeek(now) ? weekStart : startOfWeek(now), 21);
    const { meetings, suggestions, activity, flashIds, highlightIds, ghosts, status, remove, restore, update, confirm, simulateClaude, demo } =
        useMeetings(from, to);
    /** il titolo della settimana lampeggia quando la demo cambia settimana */
    const [weekChanged, setWeekChanged] = useState(0);
    /** avviso in basso dopo un'eliminazione, con "Annulla" quando si può */
    const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);

    useEffect(() => {
        if (!toast) return;
        const id = setTimeout(() => setToast(null), 6000);
        return () => clearTimeout(id);
    }, [toast]);

    /** Chiude il riquadro e riporta il focus sul blocco da cui era partito */
    const closePopover = () => {
        const id = selectedId;
        setSelectedId(null);
        if (!id) return;
        requestAnimationFrame(() =>
            document.querySelector<HTMLElement>(`[data-meeting-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true })
        );
    };

    const deleteMeeting = async (m: Meeting) => {
        await remove(m.id);
        setSelectedId(null);
        setToast({
            text: `«${m.title}» eliminato`,
            undo: status.source === "mock" ? () => restore(m) : undefined,
        });
    };

    /** Dopo il salvataggio il calendario mostra la settimana del nuovo orario */
    const saveMeeting = async (m: Meeting, patch: { title?: string; start?: string; end?: string }) => {
        await update(m.id, patch);
        if (patch.start) setWeekStart(startOfWeek(new Date(patch.start)));
    };

    const upcoming = useMemo(
        () =>
            meetings
                .filter((m) => m.impact !== null && m.end > now)
                .sort((a, b) => a.start.getTime() - b.start.getTime())
                .slice(0, 6),
        [meetings, now]
    );

    const goToWeek = (d: Date) => {
        setWeekStart(d);
        setSelectedId(null);
    };

    const openFromList = (m: Meeting) => {
        setWeekStart(startOfWeek(m.start));
        setSelectedId(m.id);
    };

    // ---------- demo guidata ----------
    const runDemoAction = (action: DemoAction | null) => {
        if (!action) return;
        if (action.kind === "highlight") demo.highlight(action.ids);
        if (action.kind === "rate") {
            demo.rate(action.id, action.utilita, action.effort);
            demo.highlight([action.id]);
        }
        if (action.kind === "delete") demo.remove(action.id);
        if (action.kind === "move") {
            demo.move(action.id, action.start, action.end);
            demo.highlight([action.id]);
        }
    };

    const focusDay = (date: Date | null) => {
        if (!date) return;
        setSelectedId(null);
        const week = startOfWeek(date);
        if (week.getTime() !== weekStart.getTime()) setWeekChanged((n) => n + 1);
        setWeekStart(week);
    };

    /** Porta il meeting in vista: settimana giusta e, su schermi stretti, scroll fino al blocco */
    const showInCalendar = (id: string) => {
        const m = meetings.find((x) => x.id === id);
        if (!m) return;
        setWeekStart(startOfWeek(m.start));
        demo.highlight([id]);
        // dopo il render: scroll fino al blocco e focus, così tastiera e screen reader arrivano lì
        requestAnimationFrame(() => {
            const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            const el = document.querySelector<HTMLElement>(`[data-meeting-id="${CSS.escape(id)}"]`);
            el?.scrollIntoView({ block: "center", inline: "center", behavior: smooth ? "smooth" : "auto" });
            el?.focus({ preventScroll: true });
        });
    };

    const sidebar = (embedded: boolean) => (
        <Sidebar
            activity={activity}
            upcoming={upcoming}
            suggestions={suggestions}
            selectedId={selectedId}
            canSimulate={status.source === "mock"}
            onSimulate={simulateClaude}
            onOpen={openFromList}
            embedded={embedded}
        />
    );

    return (
        <div className={styles.app}>
            <Header
                flashKey={weekChanged}
                weekStart={weekStart}
                status={status}
                onPrev={() => goToWeek(addDays(weekStart, -7))}
                onNext={() => goToWeek(addDays(weekStart, 7))}
                onToday={() => goToWeek(startOfWeek(new Date()))}
            />
            <main className={styles.body}>
                <WeekCalendar
                    weekStart={weekStart}
                    meetings={meetings}
                    now={now}
                    selectedId={selectedId}
                    flashIds={flashIds}
                    highlightIds={highlightIds}
                    ghosts={ghosts}
                    onSelect={setSelectedId}
                    renderPopover={(m, placement) => (
                        <EventPopover
                            key={m.id}
                            meeting={m}
                            placement={placement}
                            onClose={closePopover}
                            onDelete={() => deleteMeeting(m)}
                            onConfirm={() => confirm(m.id)}
                            onSave={(patch) => saveMeeting(m, patch)}
                            demoData={status.source === "mock"}
                        />
                    )}
                />
                {status.source === "mock" ? (
                    <SidePanel
                        tab={tab}
                        onTab={setTab}
                        demo={
                            <DemoChat
                                meetings={meetings}
                                now={now}
                                onAction={runDemoAction}
                                onFocus={focusDay}
                                onShowInCalendar={showInCalendar}
                                onReset={() => {
                                    demo.reset();
                                    setSelectedId(null);
                                    setWeekStart(startOfWeek(new Date()));
                                }}
                            />
                        }
                        overview={sidebar(true)}
                    />
                ) : (
                    sidebar(false)
                )}
            </main>
            <div className={styles.toastArea} role="status" aria-live="polite">
                {toast && (
                    <div className={styles.toast}>
                        <span>{toast.text}</span>
                        {toast.undo && (
                            <button
                                onClick={() => {
                                    toast.undo?.();
                                    setToast(null);
                                }}
                            >
                                Annulla
                            </button>
                        )}
                        <button className={styles.toastClose} onClick={() => setToast(null)} aria-label="Chiudi l'avviso">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                                <path d="M18 6 6 18M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
