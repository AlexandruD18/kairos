// Calendario della demo (backend/example-data/calendario.json), usato quando
// NEXT_PUBLIC_DATA_SOURCE=mock. La likeability (0-100) diventa l'impact 0-10.
//
// Il file ha date fisse (tre settimane del novembre 2026). Per non mostrare un
// calendario vuoto a chi apre la demo più avanti, i meeting vengono spostati di
// settimane intere: la settimana dell'ultimo meeting valutato diventa quella
// corrente. Giorni della settimana e orari restano uguali.
import raw from "@/data/calendario.json";
import { addDays, startOfWeek } from "./dates";
import type { Level, Meeting, ResponseStatus } from "./types";

interface RawEvent {
    id: string;
    title: string;
    description: string;
    start: string;
    end: string;
    is_recurring: boolean;
    organizer: string;
    attendees: { email: string; response_status: string }[];
    utilita: string | null;
    effort: string | null;
    likeability: number;
}

const data = raw as { calendar_owner: string; events: RawEvent[] };

export const CALENDAR_OWNER = data.calendar_owner;

/** Il "giorno della demo" del file: l'ultimo meeting già valutato. */
export const DEMO_DATE = new Date(
    data.events
        .filter((e) => e.utilita !== null)
        .map((e) => e.start)
        .sort()
        .at(-1) ?? data.events[0].start,
);

const WEEK = 7 * 86_400_000;

/** Di quante settimane spostare i dati perché la settimana della demo sia quella di `now`. */
export function demoWeekShift(now: Date): number {
    return Math.round((startOfWeek(now).getTime() - startOfWeek(DEMO_DATE).getTime()) / WEEK);
}

function toMeeting(e: RawEvent, days: number): Meeting {
    const mine = e.attendees.find((a) => a.email === CALENDAR_OWNER);
    const rated = e.utilita !== null && e.effort !== null;
    return {
        id: e.id,
        title: e.title,
        description: e.description,
        // addDays lavora sull'ora locale: anche col cambio dell'ora legale l'orario resta lo stesso
        start: addDays(new Date(e.start), days),
        end: addDays(new Date(e.end), days),
        organizer: e.organizer,
        attendees: e.attendees.map((a) => ({ email: a.email, status: a.response_status as ResponseStatus })),
        recurring: e.is_recurring,
        readonly: false,
        calendar: "Lavoro",
        myResponse: (mine?.response_status as ResponseStatus) ?? "accepted",
        utilita: e.utilita as Level | null,
        effort: e.effort as Level | null,
        impact: rated ? null : Math.round(e.likeability / 10),
        impactReasons: [],
    };
}

/** I meeting della demo spostati sulla settimana di `now` (nei test si passa DEMO_DATE: date originali). */
export function loadMockMeetings(now: Date = new Date()): Meeting[] {
    const days = demoWeekShift(now) * 7;
    return data.events.map((e) => toMeeting(e, days));
}
