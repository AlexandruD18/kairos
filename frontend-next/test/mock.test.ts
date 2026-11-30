import { describe, expect, it } from "vitest";
import { dayIndex, startOfWeek } from "@/lib/dates";
import { CALENDAR_OWNER, DEMO_DATE, demoWeekShift, loadMockMeetings } from "@/lib/mock";
import raw from "@/data/calendario.json";

const meetings = loadMockMeetings(DEMO_DATE);
const minutes = (m: { start: Date; end: Date }) => (m.end.getTime() - m.start.getTime()) / 60_000;
const weeks = [16, 23, 30].map((d) => startOfWeek(new Date(`2026-11-${d}T12:00:00+01:00`)));
const inWeek = (w: Date) => meetings.filter((m) => {
    const d = dayIndex(w, m.start);
    return d >= 0 && d < 7;
});

describe("dati della demo (calendario.json)", () => {
    it("appartengono a marco.rossi e coprono tre settimane piene", () => {
        expect(CALENDAR_OWNER).toBe("marco.rossi@azienda.it");
        for (const w of weeks) expect(inWeek(w).length).toBeGreaterThanOrEqual(18);
    });

    it("hanno durate diverse, da mezz'ora a 2 ore", () => {
        const durations = new Set(meetings.map(minutes));
        for (const d of [30, 45, 60, 90, 120]) expect(durations).toContain(d);
        expect(Math.min(...durations)).toBe(30);
    });

    it("nessun meeting si sovrappone: in demo ogni blocco resta largo e leggibile", () => {
        const overlaps = meetings.filter((a) => meetings.some((b) => a.id !== b.id && a.start < b.end && b.start < a.end));
        expect(overlaps.map((m) => `${m.title} ${m.start.toISOString()}`)).toEqual([]);
    });

    it("id unici e sempre fine dopo inizio", () => {
        expect(new Set(meetings.map((m) => m.id)).size).toBe(meetings.length);
        expect(meetings.every((m) => m.end > m.start)).toBe(true);
    });

    it("i passati hanno utilità ed effort, i futuri l'impact e alcuni inviti da confermare", () => {
        const cut = new Date("2026-11-26T13:00:00+01:00");
        const past = meetings.filter((m) => m.end <= cut);
        const future = meetings.filter((m) => m.start >= cut);
        expect(past.every((m) => m.utilita && m.effort && m.impact === null)).toBe(true);
        expect(future.every((m) => m.utilita === null && m.impact !== null)).toBe(true);
        expect(future.some((m) => m.myResponse === "needsAction")).toBe(true);
    });

    it("lo stesso meeting ricorrente ha sempre lo stesso titolo e organizzatore", () => {
        const standups = meetings.filter((m) => m.title === "Standup Tech Leads Software");
        expect(standups.length).toBeGreaterThanOrEqual(10);
        expect(new Set(standups.map((m) => m.organizer)).size).toBe(1);
        expect(standups.every((m) => m.recurring)).toBe(true);
    });
});

describe("dati della demo spostati sulla settimana corrente", () => {
    const original = loadMockMeetings(DEMO_DATE);

    it("con la data della demo le date restano quelle del file", () => {
        expect(demoWeekShift(DEMO_DATE)).toBe(0);
        expect(original[0].start.toISOString()).toBe(new Date(raw.events[0].start).toISOString());
    });

    it("mesi dopo, la settimana della demo diventa quella corrente", () => {
        const now = new Date(2027, 4, 19, 11, 0); // mercoledì 19 maggio 2027, ora locale
        const shifted = loadMockMeetings(now);
        const week = startOfWeek(now);
        const thisWeek = shifted.filter((m) => {
            const d = dayIndex(week, m.start);
            return d >= 0 && d < 7;
        });
        expect(thisWeek.length).toBe(inWeek(weeks[1]).length);
        expect(thisWeek.some((m) => m.utilita !== null)).toBe(true);
        expect(thisWeek.some((m) => m.impact !== null)).toBe(true);
    });

    it("sposta solo di settimane intere: stesso giorno della settimana, stesso orario anche con l'ora legale", () => {
        const shifted = loadMockMeetings(new Date(2027, 6, 14, 12, 0)); // luglio, ora legale
        shifted.forEach((m, i) => {
            const o = original[i];
            expect(m.id).toBe(o.id);
            expect(m.start.getDay()).toBe(o.start.getDay());
            expect([m.start.getHours(), m.start.getMinutes()]).toEqual([o.start.getHours(), o.start.getMinutes()]);
            expect(m.end.getTime() - m.start.getTime()).toBe(o.end.getTime() - o.start.getTime());
        });
    });
});

describe("dati della demo coerenti con il momento in cui si apre la pagina", () => {
    const now = new Date(2026, 10, 30, 14, 0); // lunedì pomeriggio
    const list = loadMockMeetings(now);

    it("i meeting futuri hanno l'impact e nessun voto, anche se nel file erano già valutati", () => {
        const future = list.filter((m) => m.end > now);
        expect(future.length).toBeGreaterThan(0);
        expect(future.every((m) => m.utilita === null && m.effort === null && m.impact !== null)).toBe(true);
    });

    it("i meeting passati non hanno impact e non sono più da confermare", () => {
        const past = list.filter((m) => m.end <= now);
        expect(past.length).toBeGreaterThan(0);
        expect(past.every((m) => m.impact === null && m.myResponse !== "needsAction")).toBe(true);
    });
});
