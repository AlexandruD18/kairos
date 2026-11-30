// Demo guidata: una conversazione con Claude ricostruita passo per passo.
//
// Ogni passo si costruisce dallo stato attuale del calendario, quindi funziona
// in qualsiasi giorno si apra la demo e tiene conto dei passi precedenti
// (il voto dato al passo 2 cambia i suggerimenti del passo 3, e così via).
// I nomi dei tool sono quelli veri del server MCP (mcp/src/index.ts).
import { addDays, fmtDayShort, fmtTime, sameDay, startOfDay, startOfWeek } from "./dates";
import { impactVerdict, QUADRANT_LABEL, quadrantOfMeeting, suggestionsFrom, type Tone } from "./scores";
import type { Level, Meeting, Quadrant } from "./types";

export const DEMO_STEPS = ["agenda", "rate", "insights", "delete", "move"] as const;
export type DemoStep = (typeof DEMO_STEPS)[number];

export interface ToolCall {
    name: string;
    detail: string;
}

export interface ReplyItem {
    /** orario o etichetta in grassetto prima del titolo */
    lead?: string;
    title: string;
    /** riga di dettaglio sotto il titolo */
    meta?: string;
    meetingId?: string;
    tone?: Tone;
    /** per i suggerimenti: stesso colore della legenda del calendario */
    quadrant?: Quadrant;
}

export type ReplyBlock = { kind: "text"; text: string } | { kind: "list"; items: ReplyItem[] };

export type DemoAction =
    | { kind: "highlight"; ids: string[] }
    | { kind: "rate"; id: string; utilita: Level; effort: Level }
    | { kind: "delete"; id: string }
    | { kind: "move"; id: string; start: Date; end: Date };

export interface DemoTurn {
    step: DemoStep;
    user: string;
    tools: ToolCall[];
    reply: ReplyBlock[];
    action: DemoAction | null;
    /** il giorno da mostrare nel calendario dopo il passo */
    focusDate: Date | null;
    /** cosa è cambiato nel calendario, in una riga ("prima → dopo"); null se il passo legge e basta */
    change: string | null;
}

const WEEKDAYS = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const isWorkday = (d: Date) => d.getDay() >= 1 && d.getDay() <= 5;
const byStart = (a: Meeting, b: Meeting) => a.start.getTime() - b.start.getTime();

/** "oggi", "ieri", "domani" oppure il giorno della settimana */
export function dayLabel(d: Date, now: Date): string {
    if (sameDay(d, now)) return "oggi";
    if (sameDay(d, addDays(now, 1))) return "domani";
    if (sameDay(d, addDays(now, -1))) return "ieri";
    return WEEKDAYS[d.getDay()];
}

export function fmtDuration(min: number): string {
    const h = Math.floor(min / 60);
    const m = min % 60;
    if (h === 0) return `${m} minuti`;
    const hours = h === 1 ? "1 ora" : `${h} ore`;
    return m ? `${hours} e ${m}` : hours;
}

const minutes = (m: Meeting) => Math.round((m.end.getTime() - m.start.getTime()) / 60_000);
const when = (m: Pick<Meeting, "start">) => `${fmtDayShort(m.start)} alle ${fmtTime(m.start)}`;

const monthDay = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long" });

/** " Ti mostro la settimana del 7 dicembre." se il giorno è in un'altra settimana, altrimenti "" */
export function weekNote(day: Date, now: Date): string {
    const week = startOfWeek(day);
    if (week.getTime() === startOfWeek(now).getTime()) return "";
    return ` Ti mostro la settimana del ${monthDay.format(week)}.`;
}
const quoted = (s: string) => `«${s}»`;

// ---------- scelta dei meeting di ogni passo ----------

/** Il primo giorno lavorativo dopo oggi che ha meeting */
export function nextWorkday(meetings: Meeting[], now: Date): Date | null {
    for (let i = 1; i <= 14; i++) {
        const d = startOfDay(addDays(now, i));
        if (isWorkday(d) && meetings.some((m) => sameDay(m.start, d))) return d;
    }
    return null;
}

const UTILITY_RANK: Record<Level, number> = { basso: 1, medio: 2, alto: 3 };

/**
 * Il meeting recente da valutare "inutile e stancante": deve essere credibile.
 * Si guarda l'ultimo giorno con meeting già finiti (di solito oggi), così il calendario
 * non salta di settimana. Lì prima quelli senza voto, poi l'utilità più bassa
 * (mai uno già "da eliminare"), a parità il più recente.
 */
export function rateTarget(meetings: Meeting[], now: Date): Meeting | null {
    const past = meetings.filter((m) => m.end <= now && quadrantOfMeeting(m) !== "drop");
    if (!past.length) return null;
    const lastDay = past.reduce((a, b) => (a.end > b.end ? a : b)).start;
    const pool = past.filter((m) => sameDay(m.start, lastDay));
    const rank = (m: Meeting) => (m.utilita ? UTILITY_RANK[m.utilita] : 0);
    return [...pool].sort((a, b) => rank(a) - rank(b) || b.end.getTime() - a.end.getTime())[0] ?? null;
}

/** Il prossimo meeting da togliere: il primo futuro del gruppo "da eliminare", altrimenti l'impact più basso */
export function deleteTarget(meetings: Meeting[], now: Date): Meeting | null {
    const future = meetings.filter((m) => m.start > now).sort(byStart);
    const drop = suggestionsFrom(meetings).find((s) => s.quadrant === "drop");
    const fromDrop = drop ? future.find((m) => m.title === drop.title) : undefined;
    return fromDrop ?? lowestImpact(future);
}

function lowestImpact(list: Meeting[]): Meeting | null {
    return [...list].filter((m) => m.impact !== null).sort((a, b) => a.impact! - b.impact! || byStart(a, b))[0] ?? null;
}

/** Il meeting da spostare: il futuro con l'impact più basso */
export function moveTarget(meetings: Meeting[], now: Date): Meeting | null {
    return lowestImpact(meetings.filter((m) => m.start > now));
}

/** Primo slot libero dello stesso giorno (prima il pomeriggio), poi dei giorni lavorativi seguenti */
export function freeSlot(meetings: Meeting[], target: Meeting, now: Date): { start: Date; end: Date } | null {
    const dur = target.end.getTime() - target.start.getTime();
    const others = meetings.filter((m) => m.id !== target.id);
    for (let offset = 0; offset <= 7; offset++) {
        const day = startOfDay(addDays(target.start, offset));
        if (!isWorkday(day)) continue;
        // ogni mezz'ora dalle 14 alle 18, poi dalle 9 alle 14
        const halfHours = [...Array.from({ length: 8 }, (_, i) => 28 + i), ...Array.from({ length: 10 }, (_, i) => 18 + i)];
        for (const h of halfHours) {
            const start = new Date(day.getTime());
            start.setHours(Math.floor(h / 2), (h % 2) * 30, 0, 0);
            const end = new Date(start.getTime() + dur);
            const limit = new Date(day.getTime());
            limit.setHours(18, 0, 0, 0);
            if (end > limit || start <= now || start.getTime() === target.start.getTime()) continue;
            if (others.some((m) => m.start < end && start < m.end)) continue;
            return { start, end };
        }
    }
    return null;
}

// ---------- i passi ----------

function agenda(meetings: Meeting[], now: Date): DemoTurn | null {
    const day = nextWorkday(meetings, now);
    if (!day) return null;
    const list = meetings.filter((m) => sameDay(m.start, day)).sort(byStart);
    const label = dayLabel(day, now);
    const low = lowestImpact(list);
    const reply: ReplyBlock[] = [
        { kind: "text", text: `${label.charAt(0).toUpperCase()}${label.slice(1)} hai ${list.length} meeting:` },
        {
            kind: "list",
            items: list.map((m) => {
                const v = m.impact !== null ? impactVerdict(m.impact) : null;
                return {
                    meetingId: m.id,
                    tone: v?.tone,
                    lead: fmtTime(m.start),
                    title: m.title,
                    meta: v ? `Impact ${m.impact}/10 · ${v.short}` : undefined,
                };
            }),
        },
    ];
    if (low) {
        reply.push({
            kind: "text",
            text: `Quello che vale meno è ${quoted(low.title)} (${low.impact}/10): è il primo candidato da spostare o delegare.`,
        });
    }
    return {
        step: "agenda",
        user: `Cosa ho ${label}?`,
        tools: [
            { name: "get_current_datetime", detail: `oggi è ${WEEKDAYS[now.getDay()]} ${now.getDate()}` },
            { name: "list_events", detail: `${list.length} eventi ${label}` },
            { name: "predict_meetings", detail: "impact previsto dai voti passati" },
        ],
        reply,
        action: { kind: "highlight", ids: list.map((m) => m.id) },
        focusDate: day,
        change: null,
    };
}

function rate(meetings: Meeting[], now: Date): DemoTurn | null {
    const target = rateTarget(meetings, now);
    if (!target) return null;
    const label = dayLabel(target.start, now);
    const earlierWeek = startOfWeek(target.start) < startOfWeek(now);
    const day = label === "oggi" || label === "ieri" || !earlierWeek ? label : `${label} ${label === "domenica" ? "scorsa" : "scorso"}`;
    const verb = target.utilita ? "Ho aggiornato" : "Ho salvato";
    return {
        step: "rate",
        user: `Com'è andato ${quoted(target.title)} di ${day}? Inutile, e mi ha stancato parecchio.`,
        tools: [
            { name: "list_events", detail: `${target.title}, ${when(target)}` },
            { name: "rate_meeting", detail: "rating 1/5 · effort 4/5" },
        ],
        reply: [
            { kind: "text", text: `${verb} il voto: utilità 1/5, effort 4/5.` },
            { kind: "text", text: "Con questi numeri finisce tra i meeting da eliminare: costa molto e serve poco." },
        ],
        action: { kind: "rate", id: target.id, utilita: "basso", effort: "alto" },
        focusDate: target.start,
        change: `${when(target)} · ${target.title} → Da eliminare`,
    };
}

function insights(meetings: Meeting[], now: Date): DemoTurn | null {
    const suggestions = suggestionsFrom(meetings);
    if (!suggestions.length) return null;
    const rated = meetings.filter((m) => m.utilita && m.effort).length;
    const next = deleteTarget(meetings, now);
    const nextIds = next ? meetings.filter((m) => m.title === next.title && m.start > now).map((m) => m.id) : [];
    const reply: ReplyBlock[] = [
        { kind: "text", text: `Ho guardato i ${rated} meeting che hai valutato, raggruppati per titolo:` },
        {
            kind: "list",
            items: suggestions.map((s) => ({
                lead: QUADRANT_LABEL[s.quadrant],
                title: s.count && s.count > 1 ? `${s.title} · ${s.count} volte` : s.title,
                meta: s.text,
                quadrant: s.quadrant,
            })),
        },
    ];
    if (next) {
        const other = weekNote(next.start, now);
        reply.push({ kind: "text", text: `Il prossimo ${quoted(next.title)} è ${when(next)}.${other} Vuoi che lo tolga?` });
    }
    return {
        step: "insights",
        user: "Quali meeting dovrei eliminare o accorciare?",
        tools: [{ name: "get_meeting_insights", detail: `${rated} meeting valutati, divisi in quadranti` }],
        reply,
        action: nextIds.length ? { kind: "highlight", ids: nextIds } : null,
        focusDate: next?.start ?? null,
        change: null,
    };
}

function remove(meetings: Meeting[], now: Date): DemoTurn | null {
    const target = deleteTarget(meetings, now);
    if (!target) return null;
    return {
        step: "delete",
        user: "Sì, toglilo. Il verbale lo chiedo io.",
        tools: [{ name: "delete_event", detail: `${target.title}, ${when(target)}` }],
        reply: [
            { kind: "text", text: `Fatto: ho tolto ${quoted(target.title)} di ${when(target)}. Ti ho liberato ${fmtDuration(minutes(target))}.` },
            {
                kind: "text",
                text: "Kairos non manda notifiche agli altri partecipanti: avvisa tu l'organizzatore quando chiedi il verbale.",
            },
        ],
        action: { kind: "delete", id: target.id },
        focusDate: target.start,
        change: `${when(target)} · ${target.title} → tolto dal calendario`,
    };
}

function move(meetings: Meeting[], now: Date): DemoTurn | null {
    const target = moveTarget(meetings, now);
    if (!target) return null;
    const slot = freeSlot(meetings, target, now);
    if (!slot) return null;
    const sameDayMove = sameDay(slot.start, target.start);
    const moved = sameDayMove
        ? `Ho spostato ${quoted(target.title)} di ${fmtDayShort(target.start)} dalle ${fmtTime(target.start)} alle ${fmtTime(slot.start)}.`
        : `Ho spostato ${quoted(target.title)} da ${when(target)} a ${when({ ...target, start: slot.start })}.`;
    return {
        step: "move",
        user: `Sposta ${quoted(target.title)} in un buco libero, meglio di pomeriggio.`,
        tools: [
            { name: "find_free_slots", detail: `${fmtDayShort(slot.start)}, slot da ${minutes(target)} minuti` },
            { name: "update_event", detail: `${fmtTime(target.start)} → ${fmtTime(slot.start)}` },
        ],
        reply: [
            { kind: "text", text: moved },
            {
                kind: "text",
                text:
                    target.start.getHours() < 13 && slot.start.getHours() >= 13
                        ? `Era il prossimo meeting con l'impact più basso (${target.impact}/10): così la mattina resta libera per il lavoro che conta.`
                        : `Era il prossimo meeting con l'impact più basso (${target.impact}/10), il primo da spostare quando serve tempo.`,
            },
        ],
        action: { kind: "move", id: target.id, start: slot.start, end: slot.end },
        focusDate: slot.start,
        change: `${target.title}: ${when(target)} → ${sameDayMove ? fmtTime(slot.start) : when({ ...target, start: slot.start })}`,
    };
}

const BUILDERS: Record<DemoStep, (meetings: Meeting[], now: Date) => DemoTurn | null> = {
    agenda,
    rate,
    insights,
    delete: remove,
    move,
};

/** Il turno del passo indicato, calcolato sullo stato attuale; null se i dati non lo permettono */
export function buildTurn(step: DemoStep, meetings: Meeting[], now: Date): DemoTurn | null {
    return BUILDERS[step](meetings, now);
}
