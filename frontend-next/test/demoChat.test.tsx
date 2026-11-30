import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoChat } from "@/components/DemoChat";
import { EventCard } from "@/components/EventCard";
import { SidePanel } from "@/components/SidePanel";
import { loadMockMeetings } from "@/lib/mock";

const now = new Date(2026, 10, 30, 14, 0);

function renderChat() {
    const props = {
        meetings: loadMockMeetings(now),
        now,
        onAction: vi.fn(),
        onFocus: vi.fn(),
        onShowInCalendar: vi.fn(),
        onReset: vi.fn(),
    };
    render(<DemoChat {...props} />);
    return props;
}

const sendButton = () => screen.getByRole("button", { name: "Invia la domanda a Claude" });

/** Manda la domanda e aspetta tutta la risposta */
function ask() {
    fireEvent.click(sendButton());
    act(() => vi.advanceTimersByTime(1300));
}

describe("DemoChat", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("dice subito cos'è Kairos, che la conversazione è ricostruita e cosa succederà", () => {
        renderChat();
        expect(screen.getByText(/Conversazione ricostruita, dati inventati/)).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 2, name: "Claude decide quali meeting valgono il tuo tempo" })).toBeInTheDocument();
        expect(screen.getAllByRole("listitem")).toHaveLength(5);
    });

    it("all'avvio il focus va sul pulsante di invio, non sul body", () => {
        renderChat();
        const start = screen.getByRole("button", { name: "Inizia la demo" });
        start.focus();
        fireEvent.click(start);
        expect(sendButton()).toHaveFocus();
        expect(screen.getByText("Domanda 1 di 5")).toBeInTheDocument();
        expect(screen.getByText("0 di 5 risposte")).toBeInTheDocument();
    });

    it("prima i tool, poi il calendario cambia, poi arriva la risposta", () => {
        const props = renderChat();
        fireEvent.click(screen.getByRole("button", { name: "Inizia la demo" }));
        expect(screen.getByText("Cosa ho domani?")).toBeInTheDocument();

        fireEvent.click(sendButton());
        // il nome del pulsante non cambia: lo stato è solo in aria-disabled
        expect(sendButton()).toHaveAttribute("aria-disabled", "true");
        expect(sendButton()).toHaveFocus();
        expect(screen.queryByText("get_current_datetime")).not.toBeInTheDocument();

        act(() => vi.advanceTimersByTime(500));
        expect(screen.getByText("get_current_datetime")).toBeInTheDocument();
        expect(props.onAction).toHaveBeenCalledTimes(1); // solo l'azzeramento delle evidenziazioni

        act(() => vi.advanceTimersByTime(450));
        expect(props.onAction).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "highlight" }));
        expect(props.onFocus).toHaveBeenCalled();
        expect(screen.queryByText(/Domani hai \d+ meeting/)).not.toBeInTheDocument();

        act(() => vi.advanceTimersByTime(400));
        expect(screen.getByText(/Domani hai \d+ meeting/)).toBeInTheDocument();
        expect(screen.getByText("1 di 5 risposte")).toBeInTheDocument();
    });

    it("una sola regione live: tool e indicatore di attesa sono nascosti agli screen reader", () => {
        renderChat();
        fireEvent.click(screen.getByRole("button", { name: "Inizia la demo" }));
        fireEvent.click(sendButton());
        act(() => vi.advanceTimersByTime(500));
        expect(document.querySelectorAll("[aria-live], [role=status], output")).toHaveLength(0);
        expect(screen.getByRole("log")).toBeInTheDocument();
        expect(screen.getByText("get_current_datetime").closest("[aria-hidden=true]")).not.toBeNull();
        expect(screen.getByText(/Claude usa 3 tool del server MCP/)).toBeInTheDocument();
    });

    it("le voci della risposta dicono a parole che portano al calendario", () => {
        const props = renderChat();
        fireEvent.click(screen.getByRole("button", { name: "Inizia la demo" }));
        ask();
        const items = screen.getAllByRole("button", { name: /mostra nel calendario$/ });
        expect(items.length).toBeGreaterThan(0);
        fireEvent.click(items[0]);
        expect(props.onShowInCalendar).toHaveBeenCalledWith(expect.any(String));
    });

    it("le risposte che cambiano il calendario dicono cosa è cambiato", () => {
        renderChat();
        fireEvent.click(screen.getByRole("button", { name: "Inizia la demo" }));
        ask();
        ask(); // voto
        expect(screen.getByText(/→ Da eliminare/)).toBeInTheDocument();
    });

    it("alla fine: riepilogo delle modifiche, focus sul titolo, azione principale verso il repository", () => {
        const props = renderChat();
        fireEvent.click(screen.getByRole("button", { name: "Inizia la demo" }));
        for (let i = 0; i < 5; i++) ask();
        const title = screen.getByRole("heading", { level: 2, name: "Fine della demo" });
        expect(title).toHaveFocus();
        // nella risposta del passo 4 e nel riepilogo finale
        expect(screen.getAllByText(/→ tolto/)).toHaveLength(2);
        expect(screen.getByRole("link", { name: /Come collegarlo a Claude/ })).toHaveAttribute("target", "_blank");
        expect(screen.getByRole("link", { name: /Codice su GitHub/ })).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Ricomincia la demo" }));
        expect(props.onReset).toHaveBeenCalled();
        expect(screen.getByRole("button", { name: "Inizia la demo" })).toHaveFocus();
    });
});

describe("SidePanel", () => {
    it("schede con le frecce della tastiera, come nel pattern ARIA", () => {
        const onTab = vi.fn();
        render(<SidePanel tab="demo" onTab={onTab} demo={<p>demo</p>} overview={<p>panoramica</p>} />);
        const tabs = screen.getAllByRole("tab");
        expect(tabs[0]).toHaveAttribute("aria-selected", "true");
        expect(tabs[1]).toHaveAttribute("tabindex", "-1");
        expect(screen.getByText("panoramica")).not.toBeVisible();
        fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
        expect(onTab).toHaveBeenCalledWith("overview");
        fireEvent.keyDown(tabs[0], { key: "End" });
        expect(onTab).toHaveBeenLastCalledWith("overview");
    });
});

describe("EventCard nella demo", () => {
    const meeting = loadMockMeetings(now)[0];

    it("un meeting passato senza voti lo dice a parole, anche nel nome accessibile", () => {
        const m = { ...meeting, utilita: null, effort: null, impact: null };
        render(<EventCard meeting={m} style={{}} selected={false} flashing={false} past onOpen={() => {}} />);
        expect(screen.getAllByText("Da valutare").length).toBeGreaterThan(0);
        expect(screen.getByRole("button", { name: /da valutare/ })).toBeInTheDocument();
    });

    it("il nome accessibile parte dal testo visibile e aggiunge giorno e stato (WCAG 2.5.3)", () => {
        render(<EventCard meeting={meeting} style={{}} selected={false} flashing={false} highlighted past onOpen={() => {}} />);
        const button = screen.getByRole("button", { name: new RegExp(`^${meeting.title}, lunedì \\d+.*Citato da Claude$`) });
        expect(button).not.toHaveAttribute("aria-label");
        expect(screen.getByText("Citato da Claude")).toBeInTheDocument();
    });
});
