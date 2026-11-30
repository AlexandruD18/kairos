"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { fmtDayLong, fmtTime, toDateInput, toTimeInput } from "@/lib/dates";
import { CALENDAR_OWNER } from "@/lib/mock";
import { impactVerdict, LEVEL_LABEL, LEVEL_STEPS, quadrantOfMeeting, toneOf, type Tone } from "@/lib/scores";
import type { Level, Meeting, MeetingPatch } from "@/lib/types";
import styles from "./EventPopover.module.css";

interface Props {
    meeting: Meeting;
    placement: CSSProperties;
    /** chiude il riquadro: le modifiche non salvate vanno perse */
    onClose: () => void;
    onDelete: () => Promise<void>;
    onConfirm: () => void;
    onSave: (patch: MeetingPatch) => Promise<void>;
    /** dati di esempio: gli indirizzi email sono inventati */
    demoData?: boolean;
}

type Mode = "details" | "edit" | "mail" | "delete";
type Template = "minutes" | "move" | "free";

const TONE_COLOR: Record<Tone, string> = { good: "var(--good)", mid: "var(--mid)", bad: "var(--bad)", none: "var(--mid)" };

const TEMPLATES: { id: Template; label: string }[] = [
    { id: "minutes", label: "Chiedi il verbale" },
    { id: "move", label: "Proponi di spostarlo" },
    { id: "free", label: "Scrivi tu" },
];

/** "marco.rossi@azienda.it" → "Marco" */
function firstName(email: string): string {
    const name = email.split("@")[0].split(/[._]/)[0];
    return name.charAt(0).toUpperCase() + name.slice(1);
}

function messageFor(template: Template, m: Meeting): string {
    const when = `${fmtDayLong(m.start).toLowerCase()} alle ${fmtTime(m.start)}`;
    const signature = `\n\nGrazie,\n${firstName(CALENDAR_OWNER)}`;
    if (template === "minutes") {
        return `Ciao,\n\nnon riesco a partecipare a «${m.title}» di ${when}. Mi mandate il verbale o i punti principali?${signature}`;
    }
    if (template === "move") {
        return `Ciao,\n\npossiamo spostare «${m.title}» di ${when}? Proponetemi voi un altro orario che vada bene a tutti.${signature}`;
    }
    return "";
}

function Steps({ count, on, color, width }: { count: number; on: number; color: string; width: number }) {
    return (
        <span className={styles.steps} aria-hidden="true">
            {Array.from({ length: count }, (_, i) => (
                <span key={i} style={{ width, background: i < on ? color : "#d6e0ee" }} />
            ))}
        </span>
    );
}

function LevelRow({ kind, level }: { kind: "utilita" | "effort"; level: Level }) {
    const color = TONE_COLOR[toneOf(kind, level)];
    return (
        <>
            <span className={styles.levelName}>{kind === "utilita" ? "Utilità" : "Effort"}</span>
            <span className={styles.levelValue}>
                <Steps count={3} on={LEVEL_STEPS[level]} color={color} width={44} />
                <strong style={{ color }}>{LEVEL_LABEL[kind][level]}</strong>
            </span>
        </>
    );
}

const Icon = {
    edit: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 20h4L19 9l-4-4L4 16z" />
            <path d="m13.5 6.5 4 4" />
        </svg>
    ),
    mail: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="m3 7 9 6 9-6" />
        </svg>
    ),
    trash: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
        </svg>
    ),
    close: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
        </svg>
    ),
};

export function EventPopover({ meeting: m, placement, onClose, onDelete, onConfirm, onSave, demoData = false }: Props) {
    const [mode, setMode] = useState<Mode>("details");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [template, setTemplate] = useState<Template>("minutes");
    const [body, setBody] = useState(() => messageFor("minutes", m));
    const [copied, setCopied] = useState(false);
    const rootRef = useRef<HTMLElement>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);

    const quadrant = quadrantOfMeeting(m);
    const rated = m.utilita !== null && m.effort !== null;
    const pending = m.myResponse === "needsAction";
    const others = m.attendees.filter((a) => a.email !== CALENDAR_OWNER);
    const recipients = [...new Set([m.organizer, ...others.map((a) => a.email)].filter((e): e is string => Boolean(e) && e !== CALENDAR_OWNER))];
    const accepted = others.filter((a) => a.status === "accepted").length;
    const square = quadrant ? `var(--q-${quadrant})` : "var(--blue)";
    const subject = `Re: ${m.title}`;
    const mailto = `mailto:${recipients.join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    const people =
        m.attendees.length === 0
            ? "Evento personale"
            : `${m.attendees.length} ${m.attendees.length === 1 ? "invitato" : "invitati"} · ` +
              (pending ? `${accepted} ${accepted === 1 ? "ha" : "hanno"} accettato, manca la tua risposta` : "tutti hanno accettato");

    // clic fuori dal riquadro o Esc: si chiude e le modifiche non salvate si perdono.
    // Il clic su un altro meeting lo gestisce il calendario (apre quello).
    useEffect(() => {
        const onPointer = (e: PointerEvent) => {
            const target = e.target as Element | null;
            if (!target || rootRef.current?.contains(target)) return;
            if (target.closest("[data-meeting-id]")) return;
            onClose();
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                onClose();
            }
        };
        document.addEventListener("pointerdown", onPointer);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("pointerdown", onPointer);
            document.removeEventListener("keydown", onKey);
        };
    }, [onClose]);

    // all'apertura e al ritorno sul dettaglio il focus va sul titolo
    useEffect(() => {
        if (mode === "details") headingRef.current?.focus({ preventScroll: true });
    }, [mode]);

    const go = (next: Mode) => {
        setError(null);
        setNotice(null);
        setCopied(false);
        // il messaggio parte sempre dai dati attuali (il titolo può essere appena cambiato)
        if (next === "mail") setBody(messageFor(template, m));
        setMode(next);
    };

    async function run(action: () => Promise<void>) {
        setBusy(true);
        setError(null);
        try {
            await action();
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(false);
        }
    }

    function save(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const title = String(f.get("title")).trim();
        const day = String(f.get("day"));
        const start = new Date(`${day}T${f.get("start")}`);
        const end = new Date(`${day}T${f.get("end")}`);
        if (!title) return setError("Il titolo non può essere vuoto.");
        if (isNaN(start.getTime()) || isNaN(end.getTime())) return setError("Controlla giorno e orari.");
        if (end <= start) return setError("La fine deve essere dopo l'inizio.");
        run(async () => {
            await onSave({ title, start: start.toISOString(), end: end.toISOString() });
            setMode("details");
            setNotice("Modifiche salvate.");
        });
    }

    function pickTemplate(t: Template) {
        setTemplate(t);
        setBody(messageFor(t, m));
        setCopied(false);
    }

    async function copy() {
        const text = `A: ${recipients.join(", ")}\nOggetto: ${subject}\n\n${body}`;
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
        } catch {
            setError("Non riesco a copiare: seleziona il testo e copialo a mano.");
        }
    }

    const toolButton = (target: Mode, label: string, icon: ReactNode) => (
        <button
            onClick={() => go(mode === target ? "details" : target)}
            aria-label={label}
            title={label}
            aria-pressed={mode === target}
            className={mode === target ? styles.active : undefined}
        >
            {icon}
        </button>
    );

    return (
        <section
            ref={rootRef}
            className={`${styles.popover} ${mode !== "details" ? styles.expanded : ""}`}
            style={placement}
            role="dialog"
            aria-label={`Dettaglio: ${m.title}`}
        >
            <div className={styles.box}>
                <div className={styles.toolbar}>
                    {!m.readonly && toolButton("edit", "Modifica evento", Icon.edit)}
                    {recipients.length > 0 && toolButton("mail", "Scrivi ai partecipanti", Icon.mail)}
                    {!m.readonly && toolButton("delete", "Elimina evento", Icon.trash)}
                    <button onClick={onClose} aria-label="Chiudi" title="Chiudi (Esc)">
                        {Icon.close}
                    </button>
                </div>

                {mode === "edit" && (
                    <form className={styles.form} onSubmit={save} noValidate>
                        <h2 className={styles.formTitle}>Modifica il meeting</h2>
                        <label>
                            Titolo
                            <input name="title" defaultValue={m.title} required autoFocus />
                        </label>
                        <label>
                            Giorno
                            <input name="day" type="date" defaultValue={toDateInput(m.start)} required />
                        </label>
                        <div className={styles.formRow}>
                            <label>
                                Inizio
                                <input name="start" type="time" step={300} defaultValue={toTimeInput(m.start)} required />
                            </label>
                            <label>
                                Fine
                                <input name="end" type="time" step={300} defaultValue={toTimeInput(m.end)} required />
                            </label>
                        </div>
                        <div className={styles.formActions}>
                            <button type="button" className={styles.secondary} onClick={() => go("details")}>
                                Annulla
                            </button>
                            <button type="submit" className={styles.primary} disabled={busy}>
                                Salva
                            </button>
                        </div>
                    </form>
                )}

                {mode === "mail" && (
                    <div className={styles.form}>
                        <h2 className={styles.formTitle}>Scrivi ai partecipanti</h2>
                        <div className={styles.field}>
                            <span className={styles.fieldLabel}>A</span>
                            <ul className={styles.recipients}>
                                {recipients.map((r) => (
                                    <li key={r}>{r}</li>
                                ))}
                            </ul>
                        </div>
                        <div className={styles.field}>
                            <span className={styles.fieldLabel}>Oggetto</span>
                            <span className={styles.text}>{subject}</span>
                        </div>
                        <div className={styles.templates} role="radiogroup" aria-label="Modello del messaggio">
                            {TEMPLATES.map((t) => (
                                <button
                                    key={t.id}
                                    role="radio"
                                    aria-checked={template === t.id}
                                    className={template === t.id ? styles.templateOn : undefined}
                                    onClick={() => pickTemplate(t.id)}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>
                        <label>
                            Messaggio
                            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={7} autoFocus={template === "free"} />
                        </label>
                        {demoData && <p className={styles.sub}>Gli indirizzi della demo sono inventati: la mail non arriverà a nessuno.</p>}
                        <div className={styles.formActions}>
                            <button type="button" className={styles.secondary} onClick={copy}>
                                {copied ? "Copiato" : "Copia il testo"}
                            </button>
                            <a className={styles.primary} href={mailto}>
                                Apri nella posta
                            </a>
                        </div>
                        <span className={styles.srOnly} role="status">
                            {copied ? "Messaggio copiato negli appunti" : ""}
                        </span>
                    </div>
                )}

                {mode === "delete" && (
                    <div className={styles.form}>
                        <h2 className={styles.formTitle}>Eliminare questo meeting?</h2>
                        <p className={styles.text}>
                            «{m.title}» di {fmtDayLong(m.start).toLowerCase()}, {fmtTime(m.start)} – {fmtTime(m.end)}, sparisce dal
                            calendario.
                            {m.recurring && " Solo questo appuntamento: le altre date della serie restano."}
                        </p>
                        <div className={styles.formActions}>
                            <button type="button" className={styles.secondary} onClick={() => go("details")} autoFocus>
                                Annulla
                            </button>
                            <button type="button" className={styles.danger} disabled={busy} onClick={() => run(onDelete)}>
                                Elimina
                            </button>
                        </div>
                    </div>
                )}

                {mode === "details" && (
                    <div className={styles.details}>
                        <span className={styles.square} style={{ background: square }} />
                        <div className={styles.heading}>
                            <h2 ref={headingRef} tabIndex={-1}>
                                {m.title}
                            </h2>
                            <span>
                                {fmtDayLong(m.start)} · {fmtTime(m.start)} – {fmtTime(m.end)}
                            </span>
                        </div>

                        {m.description && (
                            <>
                                <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
                                    <path d="M4 7h16M4 12h16M4 17h10" />
                                </svg>
                                <span className={styles.text}>{m.description}</span>
                            </>
                        )}

                        <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
                            <circle cx="9" cy="8" r="3.5" />
                            <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 7M21 20c0-2.6-1.7-4.9-4-5.7" />
                        </svg>
                        <div className={styles.stack}>
                            <span className={styles.text}>{people}</span>
                            {m.organizer && <span className={styles.sub}>Organizza {m.organizer}</span>}
                        </div>

                        <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M5 20V10M12 20V4M19 20v-7" />
                        </svg>
                        <div className={styles.stack}>
                            {rated ? (
                                <>
                                    <div className={styles.levels}>
                                        <LevelRow kind="utilita" level={m.utilita!} />
                                        <LevelRow kind="effort" level={m.effort!} />
                                    </div>
                                    <span className={styles.sub}>Come l&apos;hai valutato dopo il meeting</span>
                                </>
                            ) : m.impact !== null ? (
                                <>
                                    <span className={styles.text} style={{ fontWeight: 600, color: TONE_COLOR[impactVerdict(m.impact).tone] }}>
                                        Impact {m.impact}/10 · {impactVerdict(m.impact).text}
                                    </span>
                                    <Steps count={10} on={m.impact} color={TONE_COLOR[impactVerdict(m.impact).tone]} width={16} />
                                    <span className={styles.sub}>
                                        {m.impactReasons[0] ? `Perché: ${m.impactReasons[0]}` : "Stima dell'IA basata sui meeting passati simili"}
                                    </span>
                                </>
                            ) : (
                                <span className={styles.text}>Da valutare a fine meeting</span>
                            )}
                        </div>

                        <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
                            <rect x="3" y="5" width="18" height="16" rx="2" />
                            <path d="M3 10h18M8 3v4M16 3v4" />
                        </svg>
                        <div className={styles.stack}>
                            <span className={styles.text}>
                                {m.calendar}
                                {m.readonly ? " · sola lettura" : " · Google Calendar"}
                            </span>
                            <span className={styles.sub}>{m.recurring ? "Si ripete ogni settimana" : "Evento singolo"}</span>
                        </div>
                    </div>
                )}

                {error && (
                    <p className={styles.error} role="alert">
                        {error}
                    </p>
                )}
                {notice && mode === "details" && (
                    <p className={styles.notice} role="status">
                        {notice}
                    </p>
                )}

                {mode === "details" && pending && (
                    <div className={styles.footer}>
                        <span>Partecipi?</span>
                        <button className={styles.primary} onClick={onConfirm}>
                            Conferma partecipazione
                        </button>
                    </div>
                )}
                {mode === "details" && !pending && !rated && !m.readonly && (
                    <div className={`${styles.footer} ${styles.confirmed}`}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="m5 12 4 4 10-10" />
                        </svg>
                        Partecipazione confermata
                    </div>
                )}
            </div>
        </section>
    );
}
