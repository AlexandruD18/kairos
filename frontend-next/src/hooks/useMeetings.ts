"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { diffMeetings } from "@/lib/activity";
import { deleteMeeting, fetchSnapshot, updateMeeting } from "@/lib/api";
import { fmtDayShort, fmtTime } from "@/lib/dates";
import { loadMockMeetings } from "@/lib/mock";
import { LEVEL_LABEL, suggestionsFrom } from "@/lib/scores";
import type { ActivityItem, Ghost, Level, Meeting, MeetingPatch, SourceStatus, Suggestion } from "@/lib/types";

const SOURCE = process.env.NEXT_PUBLIC_DATA_SOURCE === "api" ? "api" : "mock";
const POLL_MS = 3000;
const FLASH_MS = 4000;

export function useMeetings(from: Date, to: Date) {
    const [meetings, setMeetings] = useState<Meeting[]>(() => (SOURCE === "mock" ? loadMockMeetings() : []));
    const [apiSuggestions, setApiSuggestions] = useState<Suggestion[]>([]);
    const [activity, setActivity] = useState<ActivityItem[]>([]);
    const [flashIds, setFlashIds] = useState<Set<string>>(new Set());
    /** meeting evidenziati dalla demo guidata (senza la scritta "Modificato da Claude") */
    const [highlightIds, setHighlightIds] = useState<Set<string>>(new Set());
    /** tracce dei meeting tolti o spostati da Claude, fino al passo successivo della demo */
    const [ghosts, setGhosts] = useState<Ghost[]>([]);
    const [status, setStatus] = useState<SourceStatus>({
        source: SOURCE,
        online: SOURCE === "mock",
        backendMock: false,
        updatedAt: SOURCE === "mock" ? new Date() : null,
        error: null,
    });
    const previous = useRef<Meeting[] | null>(null);
    const deletedByUser = useRef(new Set<string>());

    const flash = useCallback((ids: string[]) => {
        if (!ids.length) return;
        setFlashIds((s) => new Set([...s, ...ids]));
        setTimeout(() => {
            setFlashIds((s) => {
                const next = new Set(s);
                ids.forEach((id) => next.delete(id));
                return next;
            });
        }, FLASH_MS);
    }, []);

    const record = useCallback(
        (items: ActivityItem[]) => {
            if (!items.length) return;
            setActivity((a) => [...items, ...a].slice(0, 6));
            flash(items.map((i) => i.meetingId));
        },
        [flash]
    );

    // polling del backend: le modifiche fatte da Claude compaiono da sole
    const fromKey = from.getTime();
    const toKey = to.getTime();
    useEffect(() => {
        if (SOURCE !== "api") return;
        let alive = true;
        previous.current = null;
        const tick = async () => {
            try {
                const snap = await fetchSnapshot(new Date(fromKey), new Date(toKey));
                if (!alive) return;
                if (previous.current) record(diffMeetings(previous.current, snap.meetings, deletedByUser.current));
                previous.current = snap.meetings;
                setMeetings(snap.meetings);
                setApiSuggestions(snap.suggestions);
                setStatus({ source: "api", online: true, backendMock: snap.backendMock, updatedAt: new Date(), error: null });
            } catch (e) {
                if (alive) setStatus((s) => ({ ...s, online: false, error: e instanceof Error ? e.message : String(e) }));
            }
        };
        tick();
        const id = setInterval(tick, POLL_MS);
        return () => {
            alive = false;
            clearInterval(id);
        };
    }, [fromKey, toKey, record]);

    const remove = useCallback(async (id: string) => {
        deletedByUser.current.add(id);
        if (SOURCE === "api") await deleteMeeting(id);
        setMeetings((list) => list.filter((m) => m.id !== id));
    }, []);

    /**
     * Annulla un'eliminazione fatta dall'utente. Solo con i dati di esempio:
     * con il backend l'evento è già stato cancellato da Google Calendar.
     */
    const restore = useCallback((meeting: Meeting) => {
        if (SOURCE !== "mock") return;
        deletedByUser.current.delete(meeting.id);
        setMeetings((list) => (list.some((m) => m.id === meeting.id) ? list : [...list, meeting]));
    }, []);

    const update = useCallback(async (id: string, patch: MeetingPatch) => {
        if (SOURCE === "api") await updateMeeting(id, patch);
        setMeetings((list) =>
            list.map((m) =>
                m.id !== id
                    ? m
                    : {
                          ...m,
                          title: patch.title ?? m.title,
                          start: patch.start ? new Date(patch.start) : m.start,
                          end: patch.end ? new Date(patch.end) : m.end,
                      }
            )
        );
        // la prossima lettura del backend non deve segnarla come modifica di Claude
        if (previous.current) {
            previous.current = previous.current.map((m) =>
                m.id !== id ? m : { ...m, title: patch.title ?? m.title, start: patch.start ? new Date(patch.start) : m.start, end: patch.end ? new Date(patch.end) : m.end }
            );
        }
    }, []);

    /** Nessun endpoint per rispondere agli inviti nel backend: per ora la conferma resta locale */
    const confirm = useCallback((id: string) => {
        setMeetings((list) => list.map((m) => (m.id === id ? { ...m, myResponse: "accepted" } : m)));
    }, []);

    /** Solo in modalità mock: simula Claude che sposta il meeting futuro con l'impact più basso */
    const simulateClaude = useCallback(() => {
        const target = meetings
            .filter((m) => m.impact !== null && m.start > new Date())
            .sort((a, b) => (a.impact ?? 0) - (b.impact ?? 0))[0];
        if (!target) return;
        // un'ora più tardi nello stesso giorno, così il cambio si vede nella settimana aperta
        const HOUR = 60 * 60_000;
        const moved = { ...target, start: new Date(target.start.getTime() + HOUR), end: new Date(target.end.getTime() + HOUR) };
        setMeetings((list) => list.map((m) => (m.id === target.id ? moved : m)));
        record([
            {
                id: `${target.id}-spostato-${Date.now()}`,
                meetingId: target.id,
                at: new Date(),
                verb: "spostato",
                meetingTitle: target.title,
                detail: `a ${fmtDayShort(moved.start)} alle ${fmtTime(moved.start)}: impact ${target.impact}/10`,
            },
        ]);
    }, [meetings, record]);

    // ---------- demo guidata (solo modalità mock) ----------

    /** Evidenzia i meeting indicati; con una lista vuota toglie anche le tracce del passo precedente */
    const highlight = useCallback((ids: string[]) => {
        setHighlightIds(new Set(ids));
        if (!ids.length) setGhosts([]);
    }, []);

    /** Voto dato da Claude con rate_meeting */
    const rate = useCallback(
        (id: string, utilita: Level, effort: Level) => {
            const target = meetings.find((m) => m.id === id);
            if (!target) return;
            setMeetings((list) => list.map((m) => (m.id === id ? { ...m, utilita, effort, impact: null } : m)));
            record([
                {
                    id: `${id}-valutato-${Date.now()}`,
                    meetingId: id,
                    at: new Date(),
                    verb: "valutato",
                    meetingTitle: target.title,
                    detail: `con utilità ${LEVEL_LABEL.utilita[utilita]} ed effort ${LEVEL_LABEL.effort[effort]}`,
                },
            ]);
        },
        [meetings, record]
    );

    /** Eliminazione fatta da Claude: a differenza di remove() finisce in "Attività di Claude" */
    const removeByClaude = useCallback(
        (id: string) => {
            const target = meetings.find((m) => m.id === id);
            if (!target) return;
            setMeetings((list) => list.filter((m) => m.id !== id));
            setGhosts([{ id, title: target.title, start: target.start, end: target.end, label: "Tolto da Claude" }]);
            setActivity((a) => [
                { id: `${id}-eliminato-${Date.now()}`, meetingId: id, at: new Date(), verb: "eliminato", meetingTitle: target.title, detail: `di ${fmtDayShort(target.start)}` },
                ...a,
            ].slice(0, 6));
        },
        [meetings]
    );

    /** Spostamento fatto da Claude con update_event */
    const moveByClaude = useCallback(
        (id: string, start: Date, end: Date) => {
            const target = meetings.find((m) => m.id === id);
            if (!target) return;
            setMeetings((list) => list.map((m) => (m.id === id ? { ...m, start, end } : m)));
            const sameDay = start.toDateString() === target.start.toDateString();
            setGhosts([
                {
                    id,
                    title: target.title,
                    start: target.start,
                    end: target.end,
                    label: `Spostato ${sameDay ? "alle" : `a ${fmtDayShort(start)} alle`} ${fmtTime(start)}`,
                },
            ]);
            record([
                {
                    id: `${id}-spostato-${Date.now()}`,
                    meetingId: id,
                    at: new Date(),
                    verb: "spostato",
                    meetingTitle: target.title,
                    detail: `a ${fmtDayShort(start)} alle ${fmtTime(start)}`,
                },
            ]);
        },
        [meetings, record]
    );

    /** Ricomincia la demo dai dati iniziali */
    const reset = useCallback(() => {
        setMeetings(loadMockMeetings());
        setActivity([]);
        setFlashIds(new Set());
        setHighlightIds(new Set());
        setGhosts([]);
    }, []);

    const suggestions = SOURCE === "api" ? apiSuggestions : suggestionsFrom(meetings);

    return {
        meetings,
        suggestions,
        activity,
        flashIds,
        highlightIds,
        ghosts,
        status,
        remove,
        restore,
        update,
        confirm,
        simulateClaude,
        demo: { highlight, rate, remove: removeByClaude, move: moveByClaude, reset },
    };
}
