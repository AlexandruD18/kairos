# Kairos · backend

API REST su `http://localhost:3001`, usate dal server MCP e dal frontend.

```powershell
npm install
copy .env.example .env
npm run dev        # riavvio automatico a ogni modifica
npm run auth       # login Google, una volta sola
npm run typecheck
npm test           # test HTTP d'integrazione con SQLite in memoria e calendario mock
```

Con `MOCK=true` (default) usa eventi finti in memoria, **scritture comprese**: la demo funziona anche senza Google e senza rete.

## Dati della demo

Con `MOCK=true` il backend usa eventi finti scritti nel codice. Per avere il calendario completo della demo
(62 meeting su tre settimane, con orari e durate diverse, spostati in modo che la settimana centrale sia quella corrente) aggiungete al `.env`:

```
MOCK_DATA_FILE=./example-data/calendario.json
```

Gli id degli eventi (`evt_001`, ...) sono gli stessi che usa il seed del database con `SEED_FILE`, così
voti e previsioni si collegano ai meeting giusti. La conversione del formato è in `shared/demoData.ts`.

## Endpoint

| Metodo | Path | Descrizione |
|---|---|---|
| GET | `/health` | Stato, modalità mock, fuso |
| GET | `/events?from&to` | Eventi di Google + ICS uniti e ordinati (default: -7 / +14 giorni) |
| GET | `/events/:id` | Un evento |
| POST | `/events` | `{ title, start, end, attendees? }` |
| PATCH | `/events/:id` | Solo `title`, `start`, `end`, `attendees`; la fine deve restare dopo l'inizio. 403 se l'evento è in sola lettura |
| DELETE | `/events/:id` | 403 se l'evento è in sola lettura |
| GET | `/free-slots?date=YYYY-MM-DD&duration=30` | Slot liberi tra 9:00 e 18:00 |
| POST | `/ratings` | `{ event_id, rating 1-5, effort 1-5, note? }` |
| GET | `/ratings` | Rating con titolo, data e partecipanti dell'evento |
| GET | `/ratings/summary` | Medie per meeting + quadrante (keep / optimize / shorten / drop) |
| GET | `/predictions?from&to` | Rating ed effort previsti per i meeting futuri non valutati (default: adesso / +14 giorni) |
| GET | `/events/:id/delegates` | Fino a 3 colleghi del team a cui delegare, da `data/organigramma.json` (utente: `USER_EMAIL`) |

Gli errori sono `{ "error": "messaggio" }`: **li legge Claude**, quindi devono essere chiari.

## Sicurezza

Il backend non ha login e con `MOCK=false` può scrivere sul Google Calendar autorizzato, quindi:

- ascolta solo su `127.0.0.1` (variabile `HOST`): dalla rete locale non è raggiungibile;
- non manda header CORS: un sito aperto nel browser non può leggere né modificare il calendario. La web app passa dal proxy `/api` di Next.js e il server MCP chiama da Node, quindi il CORS non serve;
- accetta solo richieste con header Host `localhost`, `127.0.0.1` o `::1`, più i nomi in `ALLOWED_HOSTS`. Le altre ricevono 403: così un sito esterno non può usare il DNS rebinding per farsi passare per localhost.

## File

- `src/index.ts`: route e validazione
- `src/calendar.ts`: facciata unica (mock oppure Google + ICS), con cache e controllo della sola lettura
- `src/freeSlots.ts`: calcolo degli slot liberi
- `src/connectors/mock.ts | google.ts | ics.ts`
- `src/auth.ts`: login OAuth Google
