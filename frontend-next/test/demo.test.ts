import { describe, expect, it } from "vitest";
import { sameDay } from "@/lib/dates";
import { buildTurn, DEMO_STEPS, dayLabel, fmtDuration, freeSlot, type DemoAction } from "@/lib/demo";
import { loadMockMeetings } from "@/lib/mock";
import { quadrantOfMeeting } from "@/lib/scores";
import type { Meeting } from "@/lib/types";

/** Applica un'azione della demo come fa la pagina, per far girare i passi in sequenza */
function apply(list: Meeting[], action: DemoAction | null): Meeting[] {
    if (!action || action.kind === "highlight") return list;
    if (action.kind === "rate") {
        return list.map((m) => (m.id === action.id ? { ...m, utilita: action.utilita, effort: action.effort, impact: null } : m));
    }
    if (action.kind === "delete") return list.filter((m) => m.id !== action.id);
    return list.map((m) => (m.id === action.id ? { ...m, start: action.start, end: action.end } : m));
}

function runAll(now: Date) {
    let meetings = loadMockMeetings(now);
    const turns = [];
    for (const step of DEMO_STEPS) {
        const turn = buildTurn(step, meetings, now);
        turns.push(turn);
        if (turn) meetings = apply(meetings, turn.action);
    }
    return { turns, meetings };
}

// tre momenti diversi: lunedì pomeriggio, venerdì sera, mesi dopo con l'ora legale
const MOMENTS = [
    new Date(2026, 10, 30, 14, 0),
    new Date(2026, 11, 4, 19, 0),
    new Date(2027, 5, 16, 10, 0),
];

describe("demo guidata: tutti i passi, in qualsiasi giorno", () => {
    it.each(MOMENTS.map((d) => [d.toString(), d] as const))("%s: cinque passi completi", (_, now) => {
        const { turns } = runAll(now);
        expect(turns.every(Boolean)).toBe(true);
        for (const t of turns) {
            expect(t!.user.length).toBeGreaterThan(5);
            expect(t!.tools.length).toBeGreaterThan(0);
            expect(t!.reply.length).toBeGreaterThan(0);
        }
    });

    it.each(MOMENTS.map((d) => [d.toString(), d] as const))("%s: i tool sono quelli veri del server MCP", (_, now) => {
        const real = new Set([
            "get_current_datetime",
            "list_events",
            "create_event",
            "update_event",
            "delete_event",
            "find_free_slots",
            "rate_meeting",
            "get_meeting_history",
            "get_meeting_insights",
            "predict_meetings",
            "suggest_delegate",
        ]);
        for (const t of runAll(now).turns) for (const tool of t!.tools) expect(real).toContain(tool.name);
    });
});

describe("demo guidata: ogni passo fa quello che dice", () => {
    const now = MOMENTS[0];
    const start = loadMockMeetings(now);

    it("agenda: il prossimo giorno lavorativo, con tutti i suoi meeting", () => {
        const turn = buildTurn("agenda", start, now)!;
        expect(turn.user).toBe("Cosa ho domani?");
        const ids = turn.action?.kind === "highlight" ? turn.action.ids : [];
        const tomorrow = new Date(2026, 11, 1);
        expect(ids.length).toBe(start.filter((m) => sameDay(m.start, tomorrow)).length);
        expect(ids.length).toBeGreaterThan(0);
    });

    it("voto: un meeting dell'ultimo giorno con meeting finiti, mai uno ad alta utilità se ce n'è uno meno utile", () => {
        const turn = buildTurn("rate", start, now)!;
        const action = turn.action;
        if (action?.kind !== "rate") throw new Error("atteso un voto");
        const target = start.find((m) => m.id === action.id)!;
        expect(sameDay(target.start, now)).toBe(true);
        const sameDayPast = start.filter((m) => sameDay(m.start, now) && m.end <= now && quadrantOfMeeting(m) !== "drop");
        const rank = { basso: 1, medio: 2, alto: 3 } as const;
        const best = Math.min(...sameDayPast.map((m) => (m.utilita ? rank[m.utilita] : 0)));
        expect(target.utilita ? rank[target.utilita] : 0).toBe(best);
    });

    it("voto: un meeting già finito, che diventa da eliminare", () => {
        const turn = buildTurn("rate", start, now)!;
        const action = turn.action!;
        expect(action.kind).toBe("rate");
        if (action.kind !== "rate") return;
        const target = start.find((m) => m.id === action.id)!;
        expect(target.end <= now).toBe(true);
        const after = apply(start, action).find((m) => m.id === action.id)!;
        expect(quadrantOfMeeting(after)).toBe("drop");
    });

    it("eliminazione e spostamento toccano solo meeting futuri, e lo spostamento non si sovrappone a nulla", () => {
        const { turns, meetings } = runAll(now);
        const del = turns[3]!.action!;
        const mov = turns[4]!.action!;
        expect(del.kind).toBe("delete");
        expect(mov.kind).toBe("move");
        if (del.kind !== "delete" || mov.kind !== "move") return;
        expect(start.find((m) => m.id === del.id)!.start > now).toBe(true);
        expect(meetings.find((m) => m.id === del.id)).toBeUndefined();
        expect(mov.start > now).toBe(true);
        const others = meetings.filter((m) => m.id !== mov.id);
        expect(others.some((m) => m.start < mov.end && mov.start < m.end)).toBe(false);
    });

    it("la risposta del passo 4 parla del meeting proposto al passo 3", () => {
        const { turns } = runAll(now);
        const proposed = turns[2]!.reply.at(-1);
        const removed = turns[3]!.reply[0];
        expect(proposed?.kind).toBe("text");
        const title = proposed?.kind === "text" ? proposed.text.match(/«(.+?)»/)?.[1] : undefined;
        expect(title).toBeTruthy();
        expect(removed.kind === "text" && removed.text.includes(`«${title}»`)).toBe(true);
    });
});

describe("demo guidata: utilità", () => {
    it("dayLabel: oggi, domani, ieri, poi il giorno della settimana", () => {
        const now = new Date(2026, 10, 30, 12);
        expect(dayLabel(new Date(2026, 10, 30, 9), now)).toBe("oggi");
        expect(dayLabel(new Date(2026, 11, 1, 9), now)).toBe("domani");
        expect(dayLabel(new Date(2026, 10, 29, 9), now)).toBe("ieri");
        expect(dayLabel(new Date(2026, 11, 3, 9), now)).toBe("giovedì");
    });

    it("fmtDuration in italiano", () => {
        expect(fmtDuration(45)).toBe("45 minuti");
        expect(fmtDuration(60)).toBe("1 ora");
        expect(fmtDuration(90)).toBe("1 ora e 30");
        expect(fmtDuration(120)).toBe("2 ore");
    });

    it("freeSlot preferisce il pomeriggio e salta le ore occupate", () => {
        const day = new Date(2027, 0, 12); // martedì
        const at = (h: number, m = 0) => new Date(2027, 0, 12, h, m);
        const mk = (id: string, s: Date, e: Date): Meeting => ({
            id, title: id, description: "", start: s, end: e, organizer: null, attendees: [], recurring: false,
            readonly: false, calendar: "Lavoro", myResponse: "accepted", utilita: null, effort: null, impact: 3, impactReasons: [],
        });
        const target = mk("t", at(10), at(11));
        const busy = mk("b", at(14), at(15, 30));
        const slot = freeSlot([target, busy], target, new Date(2027, 0, 11))!;
        expect(sameDay(slot.start, day)).toBe(true);
        expect(slot.start.getHours() * 60 + slot.start.getMinutes()).toBe(15 * 60 + 30);
        expect(slot.end.getTime() - slot.start.getTime()).toBe(60 * 60_000);
    });
});
