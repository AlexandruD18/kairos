"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildTurn, DEMO_STEPS, type DemoAction, type DemoTurn } from "@/lib/demo";
import type { Meeting } from "@/lib/types";
import styles from "./DemoChat.module.css";

const REPO = "https://github.com/AlexandruD18/kairos";
const SETUP = `${REPO}#provarlo-in-locale`;

/** Ritardi della risposta: prima i tool, poi il calendario cambia, poi parla Claude */
const TOOLS_MS = 450;
const ACTION_MS = 900;
const REPLY_MS = 1200;

interface Props {
    meetings: Meeting[];
    now: Date;
    onAction: (action: DemoAction | null) => void;
    onFocus: (date: Date | null) => void;
    onShowInCalendar: (meetingId: string) => void;
    onReset: () => void;
}

interface Shown {
    turn: DemoTurn;
    /** 0 = solo la domanda, 1 = anche i tool, 2 = anche la risposta */
    phase: 0 | 1 | 2;
}

/** Il primo passo da `from` in poi che si può costruire con i dati attuali */
function nextTurn(from: number, meetings: Meeting[], now: Date): { index: number; turn: DemoTurn } | null {
    for (let i = from; i < DEMO_STEPS.length; i++) {
        const turn = buildTurn(DEMO_STEPS[i], meetings, now);
        if (turn) return { index: i, turn };
    }
    return null;
}

/** Il meeting toccato da un'azione, per "Guarda nel calendario" (un meeting eliminato non c'è più) */
function meetingOf(action: DemoAction | null): string | null {
    if (!action || action.kind === "delete") return null;
    return action.kind === "highlight" ? (action.ids[0] ?? null) : action.id;
}

function reducedMotion(): boolean {
    return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

function Arrow({ className }: { className?: string }) {
    return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h13M13 6l6 6-6 6" />
        </svg>
    );
}

export function DemoChat({ meetings, now, onAction, onFocus, onShowInCalendar, onReset }: Props) {
    const [started, setStarted] = useState(false);
    const [shown, setShown] = useState<Shown[]>([]);
    const [stepIndex, setStepIndex] = useState(0);
    const [busy, setBusy] = useState(false);
    const logRef = useRef<HTMLDivElement>(null);
    const sendRef = useRef<HTMLButtonElement>(null);
    const startRef = useRef<HTMLButtonElement>(null);
    const endRef = useRef<HTMLHeadingElement>(null);
    const timers = useRef<number[]>([]);
    /** dove portare il focus dopo il prossimo render (il pulsante di prima sparisce) */
    const focusNext = useRef<"send" | "end" | "start" | null>(null);

    const upcoming = useMemo(() => nextTurn(stepIndex, meetings, now), [stepIndex, meetings, now]);
    const finished = started && !busy && !upcoming;
    const total = DEMO_STEPS.length;
    const done = shown.filter((s) => s.phase === 2).length;
    const changes = shown.map((s) => s.turn.change).filter((c): c is string => Boolean(c));

    useEffect(() => () => timers.current.forEach(clearTimeout), []);

    // il focus non deve mai finire sul body quando un pulsante viene sostituito
    const wasFinished = useRef(false);
    useEffect(() => {
        if (finished && !wasFinished.current) focusNext.current = "end";
        wasFinished.current = finished;
        const target = { send: sendRef, end: endRef, start: startRef }[focusNext.current ?? "send"];
        if (focusNext.current && target.current) {
            target.current.focus({ preventScroll: focusNext.current !== "end" });
            focusNext.current = null;
        }
    });

    // i messaggi nuovi restano in vista
    useEffect(() => {
        const log = logRef.current;
        log?.scrollTo?.({ top: log.scrollHeight, behavior: reducedMotion() ? "auto" : "smooth" });
    }, [shown, finished]);

    const setPhase = (i: number, phase: 1 | 2) => setShown((list) => list.map((s, j) => (j === i ? { ...s, phase } : s)));

    const start = () => {
        focusNext.current = "send";
        setStarted(true);
    };

    const send = () => {
        if (busy || !upcoming) return;
        const { index, turn } = upcoming;
        const position = shown.length;
        const fast = reducedMotion();
        setBusy(true);
        onAction({ kind: "highlight", ids: [] });
        setShown((list) => [...list, { turn, phase: 0 }]);
        timers.current.push(
            window.setTimeout(() => setPhase(position, 1), fast ? 0 : TOOLS_MS),
            // il calendario cambia un attimo prima della risposta: lo sguardo va lì e poi torna alla chat
            window.setTimeout(
                () => {
                    onFocus(turn.focusDate);
                    onAction(turn.action);
                },
                fast ? 0 : ACTION_MS
            ),
            window.setTimeout(
                () => {
                    setPhase(position, 2);
                    setStepIndex(index + 1);
                    setBusy(false);
                },
                fast ? 0 : REPLY_MS
            )
        );
    };

    const restart = () => {
        timers.current.forEach(clearTimeout);
        timers.current = [];
        focusNext.current = "start";
        setShown([]);
        setStepIndex(0);
        setBusy(false);
        setStarted(false);
        onReset();
    };

    return (
        <div className={styles.demo}>
            <p className={styles.notice}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 11v5M12 8h.01" />
                </svg>
                <span>
                    Conversazione ricostruita, dati inventati. Il calendario cambia davvero, ma solo in questa pagina: ricaricando
                    torna com&apos;era.
                </span>
            </p>

            {started && (
                <div className={styles.progress}>
                    <span>
                        {done} di {total} risposte
                    </span>
                    <ol aria-hidden="true">
                        {DEMO_STEPS.map((s, i) => (
                            <li key={s} data-done={i < done} />
                        ))}
                    </ol>
                </div>
            )}

            <div
                className={`${styles.log} ${started ? styles.logActive : ""}`}
                ref={logRef}
                role="log"
                aria-label="Conversazione con Claude"
            >
                {!started ? (
                    <div className={styles.intro}>
                        <h2>Claude decide quali meeting valgono il tuo tempo</h2>
                        <p>
                            Kairos è un server MCP: Claude legge il tuo calendario, valuta ogni meeting per utilità ed effort e lo
                            modifica per te. Qui provi cinque domande già pronte, e il calendario cambia a ogni risposta:
                        </p>
                        <ol className={styles.plan}>
                            <li>l&apos;agenda del prossimo giorno di lavoro</li>
                            <li>il voto a un meeting appena finito</li>
                            <li>quali meeting tagliare</li>
                            <li>un meeting tolto dal calendario</li>
                            <li>un meeting spostato in uno slot libero</li>
                        </ol>
                        <button ref={startRef} className={styles.primary} onClick={start}>
                            Inizia la demo
                            <Arrow />
                        </button>
                    </div>
                ) : (
                    <h2 className={styles.logTitle}>Demo con Claude</h2>
                )}

                {shown.map(({ turn, phase }, i) => {
                    const target = meetingOf(turn.action);
                    const hasLinks = turn.reply.some((b) => b.kind === "list" && b.items.some((it) => it.meetingId));
                    return (
                        <div key={`${turn.step}-${i}`} className={styles.turn}>
                            <p className={styles.user}>
                                <span className={styles.srOnly}>Tu: </span>
                                {turn.user}
                            </p>

                            {phase >= 1 && (
                                <div className={styles.tools}>
                                    <span className={styles.srOnly}>
                                        Claude usa {turn.tools.length} tool del server MCP.
                                    </span>
                                    <div aria-hidden="true">
                                        <span className={styles.toolsLabel}>Tool del server MCP</span>
                                        <ul>
                                            {turn.tools.map((t) => (
                                                <li key={t.name}>
                                                    <code>{t.name}</code>
                                                    <span>{t.detail}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            )}

                            {phase === 1 && (
                                <p className={styles.typing} aria-hidden="true">
                                    <span />
                                    Claude sta rispondendo
                                </p>
                            )}

                            {phase === 2 && (
                                <div className={styles.reply}>
                                    <span className={styles.author}>Claude</span>
                                    {turn.reply.map((block, j) =>
                                        block.kind === "text" ? (
                                            <p key={j}>{block.text}</p>
                                        ) : (
                                            <ul key={j} className={styles.items}>
                                                {block.items.map((item, k) => {
                                                    const content = (
                                                        <span className={styles.itemText}>
                                                            <span className={styles.itemHead}>
                                                                {item.lead && <strong>{item.lead}</strong>} {item.title}
                                                            </span>
                                                            {item.meta && <span className={styles.itemMeta}>{item.meta}</span>}
                                                        </span>
                                                    );
                                                    return (
                                                        <li
                                                            key={k}
                                                            data-tone={item.tone ?? "none"}
                                                            data-quadrant={item.quadrant}
                                                        >
                                                            {item.meetingId ? (
                                                                <button onClick={() => onShowInCalendar(item.meetingId!)}>
                                                                    {content}
                                                                    <span className={styles.srOnly}>, mostra nel calendario</span>
                                                                    <Arrow className={styles.itemArrow} />
                                                                </button>
                                                            ) : (
                                                                <span className={styles.itemBody}>{content}</span>
                                                            )}
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        )
                                    )}
                                    {hasLinks && <p className={styles.hint}>Tocca un meeting per vederlo nel calendario.</p>}
                                    {turn.change && (
                                        <p className={styles.change}>
                                            <span className={styles.changeLabel}>Nel calendario</span>
                                            {turn.change}
                                        </p>
                                    )}
                                    {target && (
                                        <button className={styles.calLink} onClick={() => onShowInCalendar(target)}>
                                            Guarda nel calendario
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}

                {finished && (
                    <div className={styles.end}>
                        <h2 ref={endRef} tabIndex={-1}>
                            Fine della demo
                        </h2>
                        {changes.length > 0 && (
                            <>
                                <p>Claude ha cambiato il calendario così:</p>
                                <ul className={styles.summary}>
                                    {changes.map((c) => (
                                        <li key={c}>{c}</li>
                                    ))}
                                </ul>
                            </>
                        )}
                        <p>
                            Con Kairos installato lo fa sul tuo Google Calendar, da Claude Desktop, da claude.ai o dall&apos;app sul
                            telefono.
                        </p>
                    </div>
                )}
            </div>

            {started && (
                <div className={styles.composer}>
                    {finished ? (
                        <>
                            <a className={styles.primary} href={SETUP} target="_blank" rel="noreferrer">
                                Come collegarlo a Claude
                                <Arrow />
                                <span className={styles.srOnly}> (si apre in una nuova scheda)</span>
                            </a>
                            <div className={styles.endLinks}>
                                <a className={styles.link} href={REPO} target="_blank" rel="noreferrer">
                                    Codice su GitHub
                                    <span className={styles.srOnly}> (si apre in una nuova scheda)</span>
                                </a>
                                <button className={styles.link} onClick={restart}>
                                    Ricomincia la demo
                                </button>
                            </div>
                        </>
                    ) : (
                        <>
                            <span className={styles.nextLabel}>
                                Domanda {Math.min(done + 1, total)} di {total}
                            </span>
                            <button
                                ref={sendRef}
                                className={styles.ask}
                                onClick={send}
                                aria-disabled={busy}
                                aria-label="Invia la domanda a Claude"
                                aria-describedby="demo-next"
                            >
                                <span id="demo-next" className={`${styles.question} ${busy ? styles.waiting : ""}`}>
                                    {busy ? "In attesa della risposta di Claude" : (upcoming?.turn.user ?? "")}
                                </span>
                                <span className={styles.sendIcon} aria-hidden="true">
                                    {busy ? <span className={styles.spinner} /> : <Arrow />}
                                </span>
                            </button>
                            {done > 0 && (
                                <div className={styles.endLinks}>
                                    <button className={styles.link} onClick={restart}>
                                        Ricomincia
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
