// ============================================================
//  Calendario della demo (backend/example-data/calendario.json).
//  Converte il suo formato in quello comune di types.ts, per il connettore
//  mock del backend (MOCK_DATA_FILE) e per il seed del database (SEED_FILE).
//
//  Il file ha date fisse (novembre 2026): alla lettura i meeting vengono spostati
//  di settimane intere, così la settimana dell'ultimo meeting valutato diventa
//  quella corrente. Giorni della settimana e orari nel fuso restano uguali.
// ============================================================
import { readFileSync } from "node:fs";
import type { CalendarEvent } from "./types.ts";
import { DEFAULT_TZ, toZonedIso, zonedDate } from "./time.ts";

export type DemoLevel = "basso" | "medio" | "alto";

export interface DemoEvent {
    id: string;
    title: string;
    description: string;
    start: string;
    end: string;
    is_recurring: boolean;
    organizer: string;
    attendees: { email: string; response_status: string }[];
    utilita: DemoLevel | null;
    effort: DemoLevel | null;
    likeability: number;
}

export interface DemoCalendar {
    calendar_owner: string;
    events: DemoEvent[];
}

/** Stessa scala dei rating del db: basso 1, medio 3, alto 5 */
export const LEVEL_SCORE: Record<DemoLevel, number> = { basso: 1, medio: 3, alto: 5 };

const DAY = 86_400_000;

/** Lunedì della settimana di un giorno YYYY-MM-DD, in millisecondi */
function mondayOf(day: string): number {
    const noon = Date.parse(`${day}T12:00:00Z`);
    return noon - ((new Date(noon).getUTCDay() + 6) % 7) * DAY;
}

/** Sposta "2026-11-16T09:00:00+01:00" di n giorni, con lo stesso orario locale nel fuso */
function shiftIso(iso: string, days: number, tz: string): string {
    const day = new Date(Date.parse(`${iso.slice(0, 10)}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);
    return toZonedIso(zonedDate(day, iso.slice(11, 16), tz), tz);
}

/** Di quante settimane spostare il calendario perché la settimana della demo sia quella di `now` */
export function demoWeekShift(cal: DemoCalendar, now: Date = new Date(), tz: string = DEFAULT_TZ): number {
    const rated = cal.events.filter((e) => e.utilita).map((e) => e.start).sort();
    const anchor = (rated[rated.length - 1] ?? cal.events[0].start).slice(0, 10);
    const today = toZonedIso(now, tz).slice(0, 10);
    return Math.round((mondayOf(today) - mondayOf(anchor)) / (7 * DAY));
}

/** Legge il calendario della demo spostato sulla settimana di `now` */
export function readDemoCalendar(path: string, now: Date = new Date(), tz: string = DEFAULT_TZ): DemoCalendar {
    const cal = JSON.parse(readFileSync(path, "utf8")) as DemoCalendar;
    const days = demoWeekShift(cal, now, tz) * 7;
    if (days === 0) return cal;
    return {
        ...cal,
        events: cal.events.map((e) => ({ ...e, start: shiftIso(e.start, days, tz), end: shiftIso(e.end, days, tz) })),
    };
}

/** Il proprietario del calendario non compare tra i partecipanti, come con Google */
export function toCalendarEvent(e: DemoEvent, owner: string): CalendarEvent {
    return {
        id: e.id,
        title: e.title,
        start: e.start,
        end: e.end,
        attendees: e.attendees.map((a) => a.email).filter((email) => email !== owner),
        source: "google",
        calendar: "Lavoro",
        readonly: false,
    };
}

/** I meeting già valutati, con i voti nella scala 1-5 del db */
export function demoRatings(cal: DemoCalendar): { event: CalendarEvent; rating: number; effort: number }[] {
    return cal.events
        .filter((e) => e.utilita && e.effort)
        .map((e) => ({
            event: toCalendarEvent(e, cal.calendar_owner),
            rating: LEVEL_SCORE[e.utilita!],
            effort: LEVEL_SCORE[e.effort!],
        }));
}
