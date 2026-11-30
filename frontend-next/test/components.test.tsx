import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EventCard } from "@/components/EventCard";
import { EventPopover } from "@/components/EventPopover";
import { Sidebar } from "@/components/Sidebar";
import { toDateInput } from "@/lib/dates";
import { DEMO_DATE, loadMockMeetings } from "@/lib/mock";

const meetings = loadMockMeetings(DEMO_DATE);
// cerco per titolo e giorno: gli id cambiano se il file dei dati viene rigenerato
const byId = (title: string, day: string) => meetings.find((m) => m.title === title && toDateInput(m.start) === day)!;

describe("EventCard", () => {
    it("meeting passato: utilità ed effort sotto il titolo", () => {
        render(<EventCard meeting={byId("Allineamento Settimanale Cross-Funzionale", "2026-11-16")} style={{}} selected={false} flashing={false} onOpen={() => {}} />);
        expect(screen.getByText("Allineamento Settimanale Cross-Funzionale")).toBeInTheDocument();
        expect(screen.getByText("Utilità · bassa")).toBeInTheDocument();
        expect(screen.getByText("Effort · alto")).toBeInTheDocument();
        expect(screen.queryByText(/Impact/)).not.toBeInTheDocument();
    });

    it("prepara anche le etichette corte U ed E", () => {
        render(<EventCard meeting={byId("Standup Tech Leads Software", "2026-11-26")} style={{}} selected={false} flashing={false} onOpen={() => {}} />);
        expect(screen.getByText("U alta")).toBeInTheDocument();
        expect(screen.getByText("E basso")).toBeInTheDocument();
    });

    it("meeting futuro: impact al posto di utilità ed effort", () => {
        render(<EventCard meeting={byId("Escalation Performance - FinTech Italia SpA", "2026-11-26")} style={{}} selected={false} flashing={false} onOpen={() => {}} />);
        expect(screen.getByText("Impact 10/10 · vale la pena")).toBeInTheDocument();
        expect(screen.queryByText(/Utilità/)).not.toBeInTheDocument();
        expect(screen.getByText(/da confermare/)).toBeInTheDocument();
    });

    it("mostra l'etichetta quando l'ha modificato Claude e apre il dettaglio al clic", async () => {
        const onOpen = vi.fn();
        render(<EventCard meeting={byId("Raccolta Feedback Funzionalità Onboarding", "2026-11-27")} style={{}} selected={false} flashing onOpen={onOpen} />);
        expect(screen.getByText("Modificato da Claude")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: /Raccolta Feedback/ }));
        expect(onOpen).toHaveBeenCalledOnce();
    });
});

describe("EventPopover", () => {
    const noop = async () => {};

    it("meeting passato: scale di utilità ed effort, niente conferma", () => {
        render(<EventPopover meeting={byId("Allineamento Settimanale Cross-Funzionale", "2026-11-16")} placement={{}} onClose={() => {}} onDelete={noop} onConfirm={() => {}} onSave={noop} />);
        const dialog = screen.getByRole("dialog");
        expect(within(dialog).getByText("Aggiornamento generico sullo stato avanzamento lavori di tutti i reparti aziendali.")).toBeInTheDocument();
        expect(within(dialog).getByText("Utilità")).toBeInTheDocument();
        expect(within(dialog).getByText("bassa")).toBeInTheDocument();
        expect(within(dialog).getByText("alto")).toBeInTheDocument();
        expect(within(dialog).getByText("5 invitati · tutti hanno accettato")).toBeInTheDocument();
        expect(within(dialog).getByText("Si ripete ogni settimana")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Conferma partecipazione" })).not.toBeInTheDocument();
    });

    it("invito futuro: impact, chi manca e pulsante di conferma", async () => {
        const onConfirm = vi.fn();
        render(<EventPopover meeting={byId("Escalation Performance - FinTech Italia SpA", "2026-11-26")} placement={{}} onClose={() => {}} onDelete={noop} onConfirm={onConfirm} onSave={noop} />);
        expect(screen.getByText("Impact 10/10 · vale la pena partecipare")).toBeInTheDocument();
        expect(screen.getByText("4 invitati · 3 hanno accettato, manca la tua risposta")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Conferma partecipazione" }));
        expect(onConfirm).toHaveBeenCalledOnce();
    });

    it("con un solo invitato usa il singolare", () => {
        const solo = { ...byId("Deep-dive Architettura API e Migrazione DB", "2026-11-26"), attendees: [{ email: "giulia.bianchi@azienda.it", status: "accepted" as const }], myResponse: "accepted" as const };
        render(<EventPopover meeting={solo} placement={{}} onClose={() => {}} onDelete={noop} onConfirm={() => {}} onSave={noop} />);
        expect(screen.getByText("1 invitato · tutti hanno accettato")).toBeInTheDocument();
    });

    it("mail: destinatari senza il proprietario, modelli del messaggio e link alla posta", async () => {
        const m = byId("Escalation Performance - FinTech Italia SpA", "2026-11-26");
        render(<EventPopover meeting={m} placement={{}} onClose={() => {}} onDelete={noop} onConfirm={() => {}} onSave={noop} demoData />);
        await userEvent.click(screen.getByRole("button", { name: "Scrivi ai partecipanti" }));
        expect(screen.getByRole("heading", { name: "Scrivi ai partecipanti" })).toBeInTheDocument();
        expect(screen.getByText("r.marino@fintechitalia.it")).toBeInTheDocument();
        expect(screen.queryByText("marco.rossi@azienda.it")).not.toBeInTheDocument();

        const message = screen.getByLabelText("Messaggio") as HTMLTextAreaElement;
        expect(message.value).toContain("verbale");
        expect(message.value).toContain(m.title);
        await userEvent.click(screen.getByRole("radio", { name: "Proponi di spostarlo" }));
        expect(message.value).toContain("possiamo spostare");
        await userEvent.click(screen.getByRole("radio", { name: "Scrivi tu" }));
        expect(message.value).toBe("");
        await userEvent.type(message, "Ci sentiamo domani");

        const href = screen.getByRole("link", { name: "Apri nella posta" }).getAttribute("href")!;
        expect(href).toMatch(/^mailto:/);
        expect(href).toContain("r.marino@fintechitalia.it");
        expect(href).not.toContain("marco.rossi@azienda.it");
        expect(decodeURIComponent(href)).toContain("body=Ci sentiamo domani");
        expect(screen.getByText(/indirizzi della demo sono inventati/)).toBeInTheDocument();
    });

    it("elimina chiede conferma: Annulla torna al dettaglio, Elimina chiama la callback", async () => {
        const onDelete = vi.fn(async () => {});
        render(<EventPopover meeting={byId("Deep-dive Architettura API e Migrazione DB", "2026-11-26")} placement={{}} onClose={() => {}} onDelete={onDelete} onConfirm={() => {}} onSave={noop} />);
        await userEvent.click(screen.getByRole("button", { name: "Elimina evento" }));
        expect(screen.getByRole("heading", { name: "Eliminare questo meeting?" })).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Annulla" }));
        expect(onDelete).not.toHaveBeenCalled();
        expect(screen.getByRole("heading", { name: "Deep-dive Architettura API e Migrazione DB" })).toBeInTheDocument();

        await userEvent.click(screen.getByRole("button", { name: "Elimina evento" }));
        await userEvent.click(screen.getByRole("button", { name: "Elimina" }));
        expect(onDelete).toHaveBeenCalledOnce();
    });

    it("si chiude con la X, con Esc e con un clic fuori, ma non con un clic dentro", async () => {
        const onClose = vi.fn();
        render(
            <div>
                <p>fuori</p>
                <EventPopover meeting={byId("Deep-dive Architettura API e Migrazione DB", "2026-11-26")} placement={{}} onClose={onClose} onDelete={noop} onConfirm={() => {}} onSave={noop} />
            </div>
        );
        await userEvent.click(screen.getByText("Evento singolo"));
        expect(onClose).not.toHaveBeenCalled();
        await userEvent.click(screen.getByRole("button", { name: "Chiudi" }));
        expect(onClose).toHaveBeenCalledTimes(1);
        await userEvent.keyboard("{Escape}");
        expect(onClose).toHaveBeenCalledTimes(2);
        await userEvent.click(screen.getByText("fuori"));
        expect(onClose).toHaveBeenCalledTimes(3);
    });

    it("un clic fuori durante la modifica chiude senza salvare", async () => {
        const onClose = vi.fn();
        const onSave = vi.fn(async () => {});
        render(
            <div>
                <p>fuori</p>
                <EventPopover meeting={byId("Deep-dive Architettura API e Migrazione DB", "2026-11-26")} placement={{}} onClose={onClose} onDelete={noop} onConfirm={() => {}} onSave={onSave} />
            </div>
        );
        await userEvent.click(screen.getByRole("button", { name: "Modifica evento" }));
        await userEvent.type(screen.getByLabelText("Titolo"), " modificato");
        await userEvent.click(screen.getByText("fuori"));
        expect(onClose).toHaveBeenCalledOnce();
        expect(onSave).not.toHaveBeenCalled();
    });

    it("modifica: salva titolo e orari e blocca una fine prima dell'inizio", async () => {
        const onSave = vi.fn(async () => {});
        render(<EventPopover meeting={byId("Deep-dive Architettura API e Migrazione DB", "2026-11-26")} placement={{}} onClose={() => {}} onDelete={noop} onConfirm={() => {}} onSave={onSave} />);
        await userEvent.click(screen.getByRole("button", { name: "Modifica evento" }));

        const title = screen.getByLabelText("Titolo");
        await userEvent.clear(title);
        await userEvent.type(title, "Deep-dive API");
        const end = screen.getByLabelText("Fine");
        await userEvent.clear(end);
        await userEvent.type(end, "14:00");
        await userEvent.click(screen.getByRole("button", { name: "Salva" }));
        expect(screen.getByRole("alert")).toHaveTextContent("La fine deve essere dopo l'inizio");
        expect(onSave).not.toHaveBeenCalled();

        await userEvent.clear(end);
        await userEvent.type(end, "16:00");
        await userEvent.click(screen.getByRole("button", { name: "Salva" }));
        expect(onSave).toHaveBeenCalledWith({
            title: "Deep-dive API",
            start: new Date("2026-11-26T14:30:00+01:00").toISOString(),
            end: new Date("2026-11-26T16:00:00+01:00").toISOString(),
        });
    });

    it("mostra l'errore del backend se l'eliminazione fallisce", async () => {
        const onDelete = vi.fn(async () => {
            throw new Error("Evento non trovato");
        });
        render(<EventPopover meeting={byId("Deep-dive Architettura API e Migrazione DB", "2026-11-26")} placement={{}} onClose={() => {}} onDelete={onDelete} onConfirm={() => {}} onSave={noop} />);
        await userEvent.click(screen.getByRole("button", { name: "Elimina evento" }));
        await userEvent.click(screen.getByRole("button", { name: "Elimina" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Evento non trovato");
    });
});

describe("Sidebar", () => {
    const upcoming = [["Deep-dive Architettura API e Migrazione DB", "2026-11-26"], ["Escalation Performance - FinTech Italia SpA", "2026-11-26"], ["Certificazione EMC & Test Prototipi Hardware", "2026-11-27"]].map(([t, d]) => byId(t, d));

    it("elenca i prossimi meeting con impact e giudizio e li apre al clic", async () => {
        const onOpen = vi.fn();
        render(
            <Sidebar activity={[]} upcoming={upcoming} suggestions={[]} selectedId={null} canSimulate={false} onSimulate={() => {}} onOpen={onOpen} />
        );
        const list = screen.getByRole("region", { name: "Impact dei prossimi meeting" });
        const rows = within(list).getAllByRole("button");
        expect(rows).toHaveLength(3);
        expect(rows.filter((r) => r.textContent?.includes("puoi saltarlo"))).toHaveLength(2);
        await userEvent.click(within(list).getByRole("button", { name: /Escalation Performance/ }));
        expect(onOpen).toHaveBeenCalledWith(byId("Escalation Performance - FinTech Italia SpA", "2026-11-26"));
    });

    it("feed di Claude: frase completa e pulsante di simulazione solo in mock", async () => {
        const onSimulate = vi.fn();
        render(
            <Sidebar
                activity={[{ id: "1", meetingId: "x", at: new Date("2026-11-26T10:42:00+01:00"), verb: "spostato", meetingTitle: "Raccolta Feedback", detail: "a ven 27 alle 11:00" }]}
                upcoming={[]}
                suggestions={[{ title: "Weekly status report", quadrant: "drop", text: "Meglio via email." }]}
                selectedId={null}
                canSimulate
                onSimulate={onSimulate}
                onOpen={() => {}}
            />
        );
        expect(screen.getByText("10:42")).toBeInTheDocument();
        expect(screen.getByText(/Ha spostato/)).toHaveTextContent("Ha spostato Raccolta Feedback a ven 27 alle 11:00");
        expect(screen.getByText("Da eliminare")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Simula una modifica" }));
        expect(onSimulate).toHaveBeenCalledOnce();
    });
});
