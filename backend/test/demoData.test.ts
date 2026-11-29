import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const FILE = fileURLToPath(new URL("../example-data/calendario.json", import.meta.url));

test("demoData: legge il calendario della demo e lo converte in CalendarEvent", async () => {
    const { readDemoCalendar, toCalendarEvent } = await import("../../shared/demoData.ts");
    const cal = readDemoCalendar(FILE);
    assert.equal(cal.calendar_owner, "marco.rossi@azienda.it");
    assert.ok(cal.events.length > 50);

    const first = cal.events[0];
    const e = toCalendarEvent(first, cal.calendar_owner);
    assert.equal(e.id, first.id);
    assert.equal(e.title, first.title);
    assert.equal(e.start, first.start);
    assert.equal(e.source, "google");
    assert.equal(e.calendar, "Lavoro");
    assert.equal(e.readonly, false);
    // il proprietario del calendario non è tra i partecipanti, come negli altri connettori
    assert.ok(!e.attendees.includes(cal.calendar_owner));
    assert.equal(e.attendees.length, first.attendees.length - 1);
});

test("demoData: i voti basso/medio/alto diventano 1/3/5, solo per i meeting valutati", async () => {
    const { readDemoCalendar, demoRatings } = await import("../../shared/demoData.ts");
    const cal = readDemoCalendar(FILE);
    const ratings = demoRatings(cal);
    const rated = cal.events.filter((e) => e.utilita && e.effort);
    assert.equal(ratings.length, rated.length);
    for (const r of ratings) {
        assert.ok([1, 3, 5].includes(r.rating));
        assert.ok([1, 3, 5].includes(r.effort));
    }
    const first = rated[0];
    const match = ratings.find((r) => r.event.id === first.id)!;
    assert.equal(match.rating, { basso: 1, medio: 3, alto: 5 }[first.utilita!]);
});

test("connettore mock: con MOCK_DATA_FILE usa gli eventi del file", async () => {
    process.env.MOCK = "true";
    process.env.MOCK_DATA_FILE = FILE;
    const { mockConnector } = await import("../src/connectors/mock.ts");
    const { readDemoCalendar } = await import("../../shared/demoData.ts");
    // il connettore usa il calendario spostato sulla settimana corrente: si cerca nella stessa settimana
    const cal = readDemoCalendar(FILE);
    const evt = cal.events.find((e) => e.utilita)!;
    const day = new Date(evt.start);
    const monday = new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * 86_400_000 - 12 * 3_600_000);
    const list = await mockConnector.list(monday, new Date(monday.getTime() + 8 * 86_400_000));
    assert.ok(list.length >= 18);
    assert.ok(list.some((e) => e.title === "Standup Tech Leads Software"));
    assert.ok(list.every((e) => e.id.startsWith("evt_")));
});

test("demoData: con la data della demo le date restano quelle del file", async () => {
    const { readFileSync } = await import("node:fs");
    const { readDemoCalendar, demoWeekShift } = await import("../../shared/demoData.ts");
    const raw = JSON.parse(readFileSync(FILE, "utf8"));
    const demoDay = new Date("2026-11-26T12:00:00+01:00");
    assert.equal(demoWeekShift(raw, demoDay), 0);
    assert.deepEqual(readDemoCalendar(FILE, demoDay).events, raw.events);
});

test("demoData: mesi dopo la demo cade nella settimana corrente, stessi giorni e orari anche con l'ora legale", async () => {
    const { readFileSync } = await import("node:fs");
    const { readDemoCalendar, demoWeekShift } = await import("../../shared/demoData.ts");
    const raw = JSON.parse(readFileSync(FILE, "utf8"));
    const now = new Date("2027-07-14T10:00:00+02:00"); // mercoledì, ora legale
    const weeks = demoWeekShift(raw, now);
    assert.ok(weeks > 0);
    const cal = readDemoCalendar(FILE, now);
    cal.events.forEach((e, i) => {
        const o = raw.events[i];
        assert.equal(e.id, o.id);
        assert.equal(e.start.slice(11, 19), o.start.slice(11, 19), "stesso orario locale");
        assert.equal(e.start.slice(19), "+02:00", "offset dell'ora legale");
        assert.equal(new Date(e.start).getUTCDay(), new Date(o.start).getUTCDay(), "stesso giorno della settimana");
        assert.equal(Date.parse(e.end) - Date.parse(e.start), Date.parse(o.end) - Date.parse(o.start));
    });
    // l'ultimo meeting valutato cade nella settimana di `now` (lunedì 12 - domenica 18 luglio 2027)
    const lastRated = cal.events.filter((e) => e.utilita).map((e) => e.start).sort().at(-1)!;
    assert.ok(lastRated >= "2027-07-12" && lastRated < "2027-07-19", lastRated);
});
