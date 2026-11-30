# Kairos

**Meno riunioni, più impatto.** Kairos dà a Claude l'accesso al tuo calendario: Claude legge l'agenda, sposta e cancella meeting, registra quanto ti è servito ognuno e ti dice quali vale la pena tenere.

[![Frontend CI](https://github.com/AlexandruD18/kairos/actions/workflows/frontend-next.yml/badge.svg)](https://github.com/AlexandruD18/kairos/actions/workflows/frontend-next.yml)
[![Backend CI](https://github.com/AlexandruD18/kairos/actions/workflows/backend.yml/badge.svg)](https://github.com/AlexandruD18/kairos/actions/workflows/backend.yml)
![Node.js 22.13+](https://img.shields.io/badge/node-22.13%2B-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![MCP](https://img.shields.io/badge/Model_Context_Protocol-server-555)
[![Licenza MIT](https://img.shields.io/badge/licenza-MIT-blue)](LICENSE)

**[Prova la demo online →](https://kairos-meetings.vercel.app)** Un minuto, nel browser, senza account né chiavi.

![Vista settimanale di Kairos: meeting colorati per quadrante, impact dei prossimi meeting e suggerimenti di Claude](docs/img/kairos-settimana.png)

Prototipo realizzato in team in una giornata all'hackathon del Town Hall Invernale di Randstad Digital (26 novembre 2026), sulla traccia *Smart Meeting Assistant*: un assistente AI che analizza il calendario, valuta le richieste di riunione e suggerisce cosa fare.

## Il problema

Chi lavora in un'azienda medio-grande passa buona parte della settimana in riunione, e di molte riunioni a fine giornata non resta niente. Il calendario però non sa distinguere un 1:1 utile da un allineamento di un'ora in cui nessuno decide nulla.

Kairos aggiunge due numeri a ogni meeting, **utilità** ed **effort** da 1 a 5, e li fa raccogliere a Claude mentre ci parli:

> **Tu:** Com'è andato il daily di oggi? Inutile, ma mi ha stancato parecchio.
>
> **Claude:** Ho salvato per il daily di oggi utilità 1 ed effort 4.

Con lo storico dei voti Kairos mette ogni meeting in uno di quattro quadranti e stima in anticipo quanto varranno quelli in agenda.

| | Effort basso | Effort alto |
|---|---|---|
| **Utilità alta** | **Da tenere** | **Da ottimizzare**: preparalo meglio |
| **Utilità bassa** | **Da accorciare** o sostituire con un messaggio scritto | **Da eliminare**: rifiuta e chiedi il verbale |

## Cosa fa

- **Gestisce il calendario da chat.** Claude legge gli eventi di Google Calendar e dei calendari ICS (iCloud e simili), crea, sposta e cancella meeting e trova slot liberi tra le 9 e le 18. Gli eventi ICS sono in sola lettura e il backend blocca le modifiche.
- **Prevede il valore dei meeting futuri.** Per i meeting non ancora valutati Kairos calcola utilità ed effort previsti: usa la media dei ricorrenti con lo stesso titolo, oppure dei meeting con parole del titolo in comune, partendo dalla media generale dell'utente. Due regole correggono il risultato: i meeting con la direzione o con un cliente chiave salgono, quelli a cui sono già invitati molti colleghi del tuo team scendono. Ogni nuovo voto aggiorna subito le previsioni.
- **Suggerisce a chi delegare.** Dall'organigramma propone fino a tre colleghi in base alle competenze sul tema, all'autonomia decisionale se il meeting è critico, alla crescita dei junior se non lo è, e al fatto di essere liberi in quell'orario.
- **Si prova in un minuto, senza Claude.** La web app si apre su una demo guidata: cinque domande già pronte, i tool che Claude userebbe e il calendario che cambia davvero a ogni risposta.
- **Mostra tutto in una web app.** Il calendario settimanale colora i meeting passati per quadrante e mostra l'impact da 0 a 10 di quelli futuri. Quando Claude modifica un evento, il blocco lampeggia e la modifica compare nel pannello "Attività di Claude", aggiornato ogni 3 secondi.

![Dettaglio di un meeting: descrizione, invitati, voti di utilità ed effort e azioni rapide](docs/img/kairos-dettaglio-meeting.png)

## Architettura

```
Claude Desktop ──stdio──┐
                        ├──► mcp/ ──HTTP──► backend/ ──► Google Calendar (lettura e scrittura)
claude.ai, app mobile ──┘                      │  └───► Calendari ICS / iCloud (sola lettura)
   (HTTP via ngrok)                            │
                    frontend-next/ ──/api──────┤
                                               └──► db/ (SQLite: voti e storico)
                    shared/  ←  tipi e regole comuni a tutti i pacchetti
```

| Cartella | Cosa contiene |
|---|---|
| [`mcp/`](mcp/README.md) | Server MCP con 11 tool e il prompt `weekly_review`, in stdio per Claude Desktop o in HTTP per claude.ai e l'app mobile |
| [`backend/`](backend/README.md) | API REST in Express: connettori Google, ICS e mock, slot liberi, previsioni, deleghe |
| [`db/`](db/README.md) | SQLite integrato in Node (`node:sqlite`): schema, accesso ai dati, seed e reset per la demo |
| [`frontend-next/`](frontend-next/README.md) | Web app in Next.js con calendario settimanale, dettaglio evento e attività di Claude |
| `shared/` | Tipi condivisi, regola dei quadranti, gestione delle date con fuso orario |

**Stack:** TypeScript, Node.js 22, Express, SQLite, Model Context Protocol SDK, Next.js, React, CSS Modules, Vitest, Testing Library, GitHub Actions.

Alcune scelte:

- **Il server MCP non parla mai con Google.** Chiama il backend via HTTP, quindi Claude e la web app vedono sempre gli stessi dati e le stesse regole, sola lettura compresa.
- **Gli errori sono scritti per Claude.** Ogni errore del backend è un messaggio in italiano chiaro (`{ "error": "..." }`): Claude lo legge e sa come correggersi.
- **Si lavora senza Google.** Con `MOCK=true` il backend simula i calendari in memoria, scritture comprese. Ognuno ha potuto sviluppare la sua parte senza aspettare l'autenticazione.
- **Il backend resta sul tuo computer.** Non ha login, quindi ascolta solo su `127.0.0.1`, non manda header CORS e rifiuta le richieste con un header Host diverso da localhost. Un sito aperto nel browser non può toccare il calendario.

## Provarlo in locale

Serve **Node.js 22.13 o superiore**, per SQLite integrato.

### La demo guidata (un minuto, senza chiavi)

È online su **[kairos-meetings.vercel.app](https://kairos-meetings.vercel.app)**. Per aprirla in locale:

```bash
cd frontend-next
npm install
cp .env.example .env.local     # Windows: copy .env.example .env.local
npm run dev                    # http://localhost:3000
```

La web app si apre sulla scheda **Demo con Claude**: cinque domande già pronte, da mandare una alla volta.

1. "Cosa ho domani?": Claude legge l'agenda e la previsione dell'impact, e il calendario evidenzia i meeting.
2. "Com'è andato…? Inutile, e mi ha stancato": Claude salva il voto e il meeting diventa rosso, da eliminare.
3. "Quali meeting dovrei eliminare o accorciare?": i suggerimenti, calcolati dai voti passati.
4. "Sì, toglilo": il prossimo meeting da eliminare sparisce, e al suo posto resta la traccia "Tolto da Claude".
5. "Sposta… in un buco libero": Claude trova uno slot e il meeting si sposta.

![Demo guidata: Claude ha appena salvato il voto, il meeting è evidenziato nel calendario e la risposta dice cosa è cambiato](docs/img/kairos-demo-guidata.png)

Sotto ogni domanda si vedono i tool del server MCP che Claude userebbe, con i nomi veri (`list_events`, `rate_meeting`, `update_event`…). I meeting citati restano in primo piano e gli altri si attenuano, e ogni risposta che cambia il calendario dice in una riga cosa è cambiato. La conversazione è ricostruita e la pagina lo dice. Le modifiche al calendario invece sono reali, calcolate sui dati di esempio: 62 meeting di un'azienda inventata, spostati sempre sulla settimana corrente, quindi la demo funziona in qualsiasi giorno la si apra. Ricaricando la pagina o con "Ricomincia" tutto torna allo stato iniziale.

La demo è stata rivista da due revisori indipendenti, uno di design e uno di accessibilità WCAG 2.1 AA: i rapporti sono in [`docs/revisioni/`](docs/revisioni/).

### Tutto il sistema, con Claude

Tre terminali dalla radice del repository:

```bash
# 1. Database con i voti di esempio
cd db && npm install && npm run reset

# 2. Backend in modalità mock, senza account Google
cd backend && npm install && cp .env.example .env && npm run dev   # http://localhost:3001/health

# 3. Web app collegata al backend
cd frontend-next && npm install && cp .env.example .env.local
# in .env.local: NEXT_PUBLIC_DATA_SOURCE=api
npm run dev
```

Poi collega il server MCP:

- **Claude Desktop:** `cd mcp && npm install`, quindi copia [`mcp/claude_desktop_config.example.json`](mcp/claude_desktop_config.example.json) nella configurazione di Claude Desktop (Impostazioni → Sviluppatore → Modifica configurazione), correggi i percorsi e riavvia l'app.
- **claude.ai e app mobile:** `npm run http` dentro `mcp/` più un tunnel ngrok, poi aggiungi Kairos come connettore personalizzato. I passaggi sono in [`mcp/README.md`](mcp/README.md).

Per usare un Google Calendar vero imposta `MOCK=false` e segui la configurazione OAuth in [`backend/README.md`](backend/README.md). Le modifiche agiscono davvero sul calendario autorizzato, ma Kairos non manda inviti né aggiornamenti ai partecipanti (`sendUpdates: "none"`).

### Da chiedere a Claude

Prima di ogni prova `cd db && npm run reset` riporta i dati allo stato iniziale.

1. "Cosa ho domani?"
2. "Com'è andato il daily di oggi? Inutile, ma mi ha stancato parecchio."
3. "Quali meeting dovrei eliminare?"
4. "Cancella il prossimo weekly status report e spostami il daily di domani in uno slot libero."
5. "A chi posso delegare la riunione di giovedì?"

Oppure il prompt `weekly_review`: Claude analizza la settimana e propone cosa tagliare, ma non tocca nulla senza conferma.

## Test e CI

```bash
cd backend && npm test          # API HTTP con SQLite in memoria e calendario mock
cd frontend-next && npm test    # punteggi, date, client API, componenti e hook
npm run typecheck               # in ogni cartella
```

GitHub Actions ha due workflow: typecheck, test e build della web app quando cambiano `frontend-next/` o `shared/`; typecheck di database, backend e server MCP più i test del backend quando cambiano `db/`, `backend/`, `mcp/` o `shared/`. Dependabot propone ogni settimana gli aggiornamenti delle dipendenze.

## Deploy

La demo online è la web app di `frontend-next/` pubblicata su Vercel, con i dati di esempio: nessuna variabile d'ambiente e nessun backend. Il progetto Vercel è collegato a questo repository:

- ogni push su `main` va in produzione su [kairos-meetings.vercel.app](https://kairos-meetings.vercel.app);
- ogni pull request riceve un'anteprima con il suo indirizzo.

Impostazioni del progetto: Root Directory `frontend-next`, framework Next.js, Node.js 22. Backend e server MCP non vanno online: girano sul tuo computer, perché leggono e scrivono il tuo calendario.

## Limiti noti

È un prototipo da hackathon. Cosa manca:

- la previsione è una media pesata dei voti passati, non un modello addestrato;
- dei calendari ICS non vengono lette le eccezioni dei meeting ricorrenti;
- Kairos non accetta e non rifiuta inviti da solo: "Conferma partecipazione" aggiorna solo l'interfaccia e "Contatta i partecipanti" apre una mail da scrivere a mano, invece di mandare un rifiuto motivato con richiesta di verbale;
- `/events` non restituisce descrizione e organizzatore, quindi con i dati reali il dettaglio evento è più povero che con i dati di esempio;
- il server MCP in HTTP si protegge con un segreto nell'URL, non con OAuth.

## Team

Kairos è un progetto realizzato in team.

Il mio contributo: interfaccia e frontend in Next.js, test dell'intera applicazione.

Persone, aziende e meeting dei dati di esempio sono inventati.

## Licenza

Distribuito con licenza [MIT](LICENSE).
